import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { attachStreams } from "./classes.js";

const label = z.string().regex(/^[A-Za-z0-9_-]{1,48}$/);
const thresholds = {
  co2_threshold: z.number().int().min(250).max(10000).default(800),
  humidity_threshold: z.number().min(1).max(100).default(85),
};
const publicUser = (u) => ({
  id: u.id,
  name: u.name,
  email: u.email,
});
export function createApp({
  databasePath = ":memory:",
  secret,
  adminEmail = "admin@mushroom.edu",
  adminPassword = "AdminPassword123!",
  mqttConfig = {},
  supportMailer,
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
  // Backfill only once. A released kit must stay released after restarts.
  if (
    !db
      .prepare("PRAGMA table_info(kits)")
      .all()
      .some((c) => c.name === "owner_id")
  ) {
    db.exec(`BEGIN IMMEDIATE;
    ALTER TABLE kits ADD COLUMN owner_id INTEGER REFERENCES users(id);
    ALTER TABLE kits ADD COLUMN label_code TEXT;
    ALTER TABLE kits ADD COLUMN issued INTEGER DEFAULT 0;
    CREATE UNIQUE INDEX kit_codes ON kits(label_code);
    UPDATE kits SET owner_id=registered_by;
    CREATE INDEX kits_by_owner ON kits(owner_id);
    COMMIT;`);
  }
  // Generate once per physical kit. Keep MQTT topic names independent of registration labels.
  const original = db
    .prepare("SELECT id FROM users WHERE role='admin' ORDER BY id LIMIT 1")
    .get();
  for (const kit of Object.keys(mqttConfig.kits || {})) {
    if (label.safeParse(kit).success)
      db.prepare(
        "INSERT OR IGNORE INTO kits(kit_label,registered_by) VALUES(?,?)",
      ).run(kit, original.id);
  }
  // Keep already printed labels valid, including for released kits.
  db.exec("BEGIN IMMEDIATE");
  try {
    if (
      !db
        .prepare("PRAGMA table_info(kits)")
        .all()
        .some((c) => c.name === "legacy_code")
    ) {
      db.exec(`ALTER TABLE kits ADD COLUMN legacy_code TEXT;
        CREATE UNIQUE INDEX legacy_codes ON kits(legacy_code);
        UPDATE kits SET legacy_code=label_code, label_code=NULL WHERE length(label_code)>4;`);
    }
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const assign = db.prepare(
      "UPDATE OR IGNORE kits SET label_code=? WHERE id=?",
    );
    for (const { id } of db
      .prepare("SELECT id FROM kits WHERE label_code IS NULL")
      .all()) {
      for (let attempt = 0; ; attempt++) {
        if (attempt === 100) throw new Error("No unique kit label available");
        const code = Array.from(randomBytes(4), (b) => alphabet[b % 32]).join(
          "",
        );
        if (assign.run(code, id).changes) break;
      }
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  if (
    !db
      .prepare("PRAGMA table_info(kits)")
      .all()
      .some((c) => c.name === "mushroom_type")
  )
    db.exec(
      "ALTER TABLE kits ADD COLUMN mushroom_type TEXT NOT NULL DEFAULT ''",
    );
  db.exec(
    "CREATE TABLE IF NOT EXISTS support_requests(id INTEGER PRIMARY KEY, email TEXT NOT NULL, message TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP)",
  );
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
    ["/api/auth/login", "/api/auth/register", "/api/auth/password"],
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
      if (token.kind !== "personal") throw new Error();
      req.user = db.prepare("SELECT * FROM users WHERE id=?").get(token.sub);
      if (!req.user || req.user.token_version !== token.version)
        throw new Error();
      next();
    } catch {
      res.status(401).json({ error: "Please sign in again" });
    }
  };
  const columns =
    "id,label_code,kit_label,mushroom_type,co2_threshold,humidity_threshold,created_at";
  const kitAccess = (req, res, next) => {
    req.kit = db
      .prepare(
        "SELECT " + columns + " FROM kits WHERE kit_label=? AND owner_id=?",
      )
      .get(req.params.label, req.user.id);
    if (!req.kit)
      return res
        .status(404)
        .json({ error: "This kit is not on your account." });
    next();
  };
  const password = z
    .string()
    .min(12)
    .max(72)
    .refine((s) => Buffer.byteLength(s) <= 72);
  app.post("/api/auth/register", async (req, res) => {
    const b = z.object({ email: z.email().max(254), password }).parse(req.body);
    const email = b.email.toLowerCase();
    // Legacy role is required by the original SQLite schema and grants no privileges.
    const result = db
      .prepare(
        "INSERT INTO users(name,email,password_hash,role,is_approved) VALUES(?,?,?,'student',1) ON CONFLICT(email) DO NOTHING",
      )
      .run(email, email, await bcrypt.hash(b.password, 12));
    if (!result.changes)
      return res
        .status(409)
        .json({ error: "This email already has an account. Sign in instead." });
    res.status(201).json({ email });
  });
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
    res.json({
      token: jwt.sign({ kind: "personal", version: u.token_version }, secret, {
        algorithm: "HS256",
        subject: String(u.id),
        expiresIn: "2h",
        issuer: "mushroom-fleet",
        audience: "mushroom-web",
      }),
      user: publicUser(u),
    });
  });
  app.get("/api/auth/me", auth, (req, res) => res.json(publicUser(req.user)));
  app.post("/api/auth/password", auth, async (req, res) => {
    const b = z
      .object({
        currentPassword: z.string().max(72),
        newPassword: password,
      })
      .parse(req.body);
    if (!(await bcrypt.compare(b.currentPassword, req.user.password_hash)))
      return res.status(400).json({ error: "Current password is incorrect" });
    db.prepare(
      "UPDATE users SET password_hash=?,token_version=token_version+1 WHERE id=?",
    ).run(await bcrypt.hash(b.newPassword, 12), req.user.id);
    res.json({ message: "Password changed. Sign in again." });
  });
  app.get("/api/kits", auth, (req, res) =>
    res.json(
      db
        .prepare(
          "SELECT " +
            columns +
            " FROM kits WHERE owner_id=? ORDER BY kit_label",
        )
        .all(req.user.id),
    ),
  );
  app.post(
    "/api/kits",
    auth,
    rateLimit({ windowMs: 600000, limit: 10, skipSuccessfulRequests: true }),
    (req, res) => {
      const b = z
        .object({
          kit_label: label,
          mushroom_type: z.string().trim().min(1).max(80).optional(),
          ...thresholds,
        })
        .parse(req.body);
      const raw = b.kit_label.toUpperCase().replaceAll("-", "");
      const code = raw.length === 16 ? raw.match(/.{4}/g).join("-") : raw;
      const kit = db
        .prepare(
          "UPDATE kits SET owner_id=?,mushroom_type=?,co2_threshold=?,humidity_threshold=? WHERE (label_code=? OR legacy_code=?) AND owner_id IS NULL RETURNING kit_label,label_code",
        )
        .get(
          req.user.id,
          b.mushroom_type || "",
          b.co2_threshold,
          b.humidity_threshold,
          code,
          code,
        );
      if (!kit)
        return res.status(409).json({
          error:
            "Check the label or remove the kit from its current account first.",
        });
      res.status(201).json(kit);
    },
  );
  // The original registrant can find the labels of their unused hardware.
  app.get("/api/unused", auth, (req, res) =>
    res.json(
      db
        .prepare(
          "SELECT kit_label,label_code FROM kits WHERE registered_by=? AND owner_id IS NULL AND issued=0",
        )
        .all(req.user.id),
    ),
  );
  app.delete("/api/kits/:label", auth, kitAccess, (req, res) => {
    db.prepare(
      "UPDATE kits SET owner_id=NULL,issued=1 WHERE kit_label=? AND owner_id=?",
    ).run(req.params.label, req.user.id);
    streams.disconnect(req.params.label);
    res.json({ removed: true });
  });
  app.get("/api/kits/:label", auth, kitAccess, (req, res) => res.json(req.kit));
  app.get("/api/kits/:label/device-config", auth, kitAccess, (req, res) => {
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
  });
  const streams = attachStreams(
    app,
    db,
    auth,
    kitAccess,
    mqttConfig,
    mqttConnect,
  );
  app.get("/api/workbench", auth, (req, res) => {
    if (req.user.id !== original.id) return res.json(null);
    res.set("Cache-Control", "no-store").json({
      labels: db
        .prepare("SELECT kit_label,label_code FROM kits ORDER BY kit_label")
        .all(),
      requests: db
        .prepare("SELECT * FROM support_requests ORDER BY id DESC LIMIT 100")
        .all(),
    });
  });
  app.post(
    "/api/support",
    rateLimit({ windowMs: 3600000, limit: 6 }),
    async (req, res) => {
      const entry = z
        .object({
          email: z.string().trim().email().max(254),
          message: z.string().trim().min(5).max(3000),
        })
        .parse(req.body);
      db.prepare("INSERT INTO support_requests(email,message) VALUES(?,?)").run(
        entry.email,
        entry.message,
      );
      try {
        if (supportMailer) await supportMailer(entry);
        else if (
          process.env.RESEND_API_KEY &&
          process.env.SUPPORT_FROM &&
          process.env.SUPPORT_TO
        ) {
          const result = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: "Bearer " + process.env.RESEND_API_KEY,
            },
            signal: AbortSignal.timeout(8000),
            body: JSON.stringify({
              from: process.env.SUPPORT_FROM,
              to: [process.env.SUPPORT_TO],
              reply_to: entry.email,
              subject: "Mushroom kit support request",
              text: entry.message,
            }),
          });
          if (!result.ok) throw new Error();
        }
      } catch {
        console.warn(
          "Support notification failed. Request saved in Account settings.",
        );
      }
      res.status(201).json({ saved: true });
    },
  );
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
