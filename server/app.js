import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { classAccess } from "./classes.js";

const label = z.string().regex(/^[A-Za-z0-9_-]{1,48}$/);
const thresholds = {
  co2_threshold: z.number().int().min(250).max(10000).default(800),
  humidity_threshold: z.number().min(1).max(100).default(85),
};
const publicUser = (u) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  is_approved: !!u.is_approved,
  assigned_kit_label: u.assigned_kit_label,
});
export function createApp({
  databasePath = ":memory:",
  secret,
  adminEmail = "admin@mushroom.edu",
  adminPassword = "AdminPassword123!",
  mqttConfig = {},
  production = false,
  trustProxy = false,
  mqttConnect,
} = {}) {
  if (!secret || secret.length < 32 || secret.startsWith("replace-"))
    throw new Error(
      "Set JWT_SECRET to a random value of at least 32 characters",
    );
  if (production && adminPassword === "AdminPassword123!")
    throw new Error("Set a unique ADMIN_PASSWORD in production");
  if (databasePath !== ":memory:")
    mkdirSync(path.dirname(databasePath), { recursive: true });
  const db = new DatabaseSync(databasePath);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','student')), is_approved INTEGER NOT NULL DEFAULT 0, assigned_kit_label TEXT REFERENCES kits(kit_label), token_version INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS kits (id INTEGER PRIMARY KEY, kit_label TEXT UNIQUE NOT NULL, registered_by INTEGER NOT NULL REFERENCES users(id), co2_threshold INTEGER NOT NULL DEFAULT 800, humidity_threshold REAL NOT NULL DEFAULT 85, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);`);
  if (!db.prepare("SELECT id FROM users WHERE role='admin'").get())
    db.prepare(
      "INSERT INTO users(name,email,password_hash,role,is_approved) VALUES(?,?,?,'admin',1)",
    ).run(
      "Fleet Administrator",
      adminEmail.toLowerCase(),
      bcrypt.hashSync(adminPassword, 12),
    );
  const classes = classAccess(db, secret, mqttConfig, mqttConnect);
  const app = express();
  // Enable only for a deployment with this known number of reverse proxies.
  app.set("trust proxy", trustProxy);
  app.disable("x-powered-by");
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          "connect-src": ["'self'", "wss:"],
          "img-src": ["'self'", "data:"],
          "script-src": ["'self'"],
        },
      },
    }),
  );
  app.use(express.json({ limit: "24kb" }));
  app.use("/api", (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  app.get("/api/health", (_req, res) => {
    db.prepare("SELECT 1").get();
    res.json({ status: "ok" });
  });
  app.use(
    [
      "/api/auth/login",
      "/api/auth/class",
      "/api/auth/register",
      "/api/auth/password",
    ],
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 50,
      standardHeaders: "draft-8",
      legacyHeaders: false,
    }),
  );
  const auth = (req, res, next) => {
    try {
      const token = jwt.verify(
        req.headers.authorization?.replace(/^Bearer /, ""),
        secret,
        {
          algorithms: ["HS256"],
          issuer: "mushroom-fleet",
          audience: "mushroom-web",
        },
      );
      req.authExpiresAt = token.exp * 1000;
      if (token.kind === "class") {
        const c = classes.lookup(token.sub, token.version);
        if (!c) throw new Error();
        req.user = classes.identity(c);
        req.classVersion = token.version;
      } else {
        req.user = db.prepare("SELECT * FROM users WHERE id=?").get(token.sub);
        if (
          !req.user ||
          req.user.role !== "admin" ||
          req.user.token_version !== token.version
        )
          throw new Error();
      }
      next();
    } catch {
      res.status(401).json({ error: "Please sign in again" });
    }
  };
  const admin = (req, res, next) =>
    req.user.role === "admin"
      ? next()
      : res.status(403).json({ error: "Admin access required" });
  const kitAccess = (req, res, next) => {
    if (!label.safeParse(req.params.label).success)
      return res.status(400).json({ error: "Invalid kit label" });
    req.kit = db
      .prepare("SELECT * FROM kits WHERE kit_label=?")
      .get(req.params.label);
    if (
      req.user.role !== "admin" &&
      (!req.kit || req.kit.class_id !== req.user.class_id)
    )
      return res.status(403).json({ error: "This kit is not in your class" });
    if (!req.kit) return res.status(404).json({ error: "Kit not found" });
    next();
  };
  app.post("/api/auth/register", (_req, res) =>
    res.status(410).json({ error: "Use your class code to view kits." }),
  );
  app.post("/api/auth/login", async (req, res) => {
    const b = z
      .object({
        email: z.email().transform((s) => s.toLowerCase()),
        password: z.string().max(72),
      })
      .parse(req.body);
    const u = db.prepare("SELECT * FROM users WHERE email=?").get(b.email);
    if (!u || !(await bcrypt.compare(b.password, u.password_hash)))
      return res.status(401).json({ error: "Invalid email or password" });
    if (u.role !== "admin")
      return res
        .status(403)
        .json({ error: "Use your class code to view kits." });
    res.json({
      token: jwt.sign({ version: u.token_version }, secret, {
        algorithm: "HS256",
        subject: String(u.id),
        expiresIn: "2h",
        issuer: "mushroom-fleet",
        audience: "mushroom-web",
      }),
      user: publicUser(u),
    });
  });
  app.get("/api/auth/me", auth, (req, res) =>
    res.json(req.user.role === "class" ? req.user : publicUser(req.user)),
  );
  app.post("/api/auth/password", auth, admin, async (req, res) => {
    const b = z
      .object({
        currentPassword: z.string().max(72),
        newPassword: z.string().min(12).max(72),
      })
      .parse(req.body);
    if (!(await bcrypt.compare(b.currentPassword, req.user.password_hash)))
      return res.status(400).json({ error: "Current password is incorrect" });
    db.prepare(
      "UPDATE users SET password_hash=?,token_version=token_version+1 WHERE id=?",
    ).run(await bcrypt.hash(b.newPassword, 12), req.user.id);
    res.json({ message: "Password changed. Sign in again." });
  });
  app.get("/api/admin/users", auth, admin, (_req, res) =>
    res.json(
      db
        .prepare(
          "SELECT * FROM users WHERE role='student' ORDER BY is_approved,id DESC",
        )
        .all()
        .map(publicUser),
    ),
  );
  app.patch("/api/admin/users/:id/approve", auth, admin, (req, res) => {
    const b = z.object({ assigned_kit_label: label }).parse(req.body);
    if (
      !db
        .prepare("SELECT id FROM kits WHERE kit_label=?")
        .get(b.assigned_kit_label)
    )
      return res.status(404).json({ error: "Register the kit first" });
    const result = db
      .prepare(
        "UPDATE users SET is_approved=1,assigned_kit_label=? WHERE id=? AND role='student'",
      )
      .run(b.assigned_kit_label, req.params.id);
    if (!result.changes)
      return res.status(404).json({ error: "Student not found" });
    res.json(
      publicUser(
        db.prepare("SELECT * FROM users WHERE id=?").get(req.params.id),
      ),
    );
  });
  app.post("/api/admin/kits", auth, admin, (req, res) => {
    const b = z.object({ kit_label: label, ...thresholds }).parse(req.body);
    try {
      db.prepare(
        "INSERT INTO kits(kit_label,registered_by,co2_threshold,humidity_threshold) VALUES(?,?,?,?)",
      ).run(b.kit_label, req.user.id, b.co2_threshold, b.humidity_threshold);
      res
        .status(201)
        .json(
          db.prepare("SELECT * FROM kits WHERE kit_label=?").get(b.kit_label),
        );
    } catch (e) {
      if (String(e).includes("UNIQUE"))
        return res.status(409).json({ error: "Kit label already registered" });
      throw e;
    }
  });
  app.get("/api/admin/kits", auth, admin, (_req, res) =>
    res.json(
      db
        .prepare("SELECT * FROM kits ORDER BY kit_label")
        .all()
        .map((k) => ({
          ...k,
          students: db
            .prepare(
              "SELECT id,name,email FROM users WHERE assigned_kit_label=? AND role='student'",
            )
            .all(k.kit_label),
        })),
    ),
  );
  app.get("/api/kits/:label", auth, kitAccess, (req, res) => res.json(req.kit));
  app.get("/api/kits/:label/mqtt", auth, admin, kitAccess, (req, res) => {
    const c = mqttConfig.kits?.[req.params.label]?.reader;
    if (!c || !mqttConfig.host)
      return res.status(503).json({
        error:
          "Live telemetry is not configured for this kit. Ask the administrator to install its broker credentials.",
      });
    res.json({
      url: `wss://${mqttConfig.host}:8884/mqtt`,
      ...c,
      topic: `telemetry/${req.params.label}/sensors`,
    });
  });
  app.get(
    "/api/kits/:label/device-config",
    auth,
    admin,
    kitAccess,
    (req, res) => {
      const c = mqttConfig.kits?.[req.params.label]?.device;
      if (!c || !mqttConfig.host || !mqttConfig.caCert)
        return res.status(503).json({
          error:
            "Device broker credentials and trusted CA have not been configured",
        });
      res.json({
        cmd: "SET_MQTT",
        label: req.params.label,
        host: mqttConfig.host,
        user: c.username,
        pass: c.password,
        ca: mqttConfig.caCert,
      });
    },
  );
  classes.attach(app, auth, admin, kitAccess);
  app.use("/api", (_req, res) =>
    res.status(404).json({ error: "Endpoint not found" }),
  );
  app.use(express.static(path.resolve("dist")));
  app.get("/{*path}", (_req, res) =>
    res.sendFile(path.resolve("dist/index.html")),
  );
  app.use((err, _req, res, _next) => {
    const bad = err instanceof z.ZodError || err.type === "entity.parse.failed";
    res.status(bad ? 400 : err.status === 413 ? 413 : 500).json({
      error: bad
        ? "Invalid input: check required fields and ranges"
        : err.status === 413
          ? "Request too large"
          : "Internal server error",
    });
    if (!bad) console.error(err.message);
  });
  return { app, db };
}
