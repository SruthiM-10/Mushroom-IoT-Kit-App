import { createHmac, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import mqtt from "mqtt";
import { z } from "zod";
import { parseTelemetry } from "../src/telemetry.js";

export function classAccess(db, secret, mqttConfig, connect = mqtt.connect) {
  db.exec(`CREATE TABLE IF NOT EXISTS classes (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, code_hash TEXT UNIQUE NOT NULL,
    token_version INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );`);
  if (
    !db
      .prepare("PRAGMA table_info(kits)")
      .all()
      .some((c) => c.name === "class_id")
  )
    db.exec(
      "ALTER TABLE kits ADD COLUMN class_id INTEGER REFERENCES classes(id)",
    );
  const hash = (code) =>
    createHmac("sha256", secret)
      .update(code.replace(/[\s-]/g, "").toUpperCase())
      .digest("hex");
  const newCode = () =>
    randomBytes(9).toString("hex").toUpperCase().match(/.{6}/g).join("-");
  const lookup = (id, version) =>
    db
      .prepare(
        "SELECT id,name,token_version FROM classes WHERE id=? AND token_version=?",
      )
      .get(id, version);
  const identity = (c) => ({
    id: c.id,
    name: c.name,
    role: "class",
    is_approved: true,
    class_id: c.id,
  });
  const hubs = new Map();
  function attach(app, auth, admin, kitAccess) {
    app.post("/api/auth/class", (req, res) => {
      const { code } = z
        .object({ code: z.string().trim().min(1).max(100) })
        .parse(req.body);
      const c = db
        .prepare("SELECT id,name,token_version FROM classes WHERE code_hash=?")
        .get(hash(code));
      if (!c)
        return res
          .status(401)
          .json({ error: "Invalid class code. Check with your teacher." });
      res.json({
        user: identity(c),
        token: jwt.sign({ kind: "class", version: c.token_version }, secret, {
          algorithm: "HS256",
          subject: String(c.id),
          expiresIn: "2h",
          issuer: "mushroom-fleet",
          audience: "mushroom-web",
        }),
      });
    });
    app.get("/api/admin/classes", auth, admin, (_req, res) =>
      res.json(
        db
          .prepare(
            "SELECT c.id,c.name,c.created_at,COUNT(k.id) AS kit_count FROM classes c LEFT JOIN kits k ON k.class_id=c.id GROUP BY c.id ORDER BY c.id DESC",
          )
          .all(),
      ),
    );
    app.post("/api/admin/classes", auth, admin, (req, res) => {
      const { name } = z
        .object({ name: z.string().trim().min(1).max(100) })
        .parse(req.body);
      const code = newCode();
      const result = db
        .prepare("INSERT INTO classes(name,code_hash) VALUES(?,?)")
        .run(name, hash(code));
      res.status(201).json({ id: Number(result.lastInsertRowid), name, code });
    });
    app.post("/api/admin/classes/:id/rotate", auth, admin, (req, res) => {
      const code = newCode();
      const result = db
        .prepare(
          "UPDATE classes SET code_hash=?,token_version=token_version+1 WHERE id=?",
        )
        .run(hash(code), req.params.id);
      if (!result.changes)
        return res.status(404).json({ error: "Class not found" });
      res.json({ code });
    });
    app.patch(
      "/api/admin/kits/:label/class",
      auth,
      admin,
      kitAccess,
      (req, res) => {
        const { class_id } = z
          .object({ class_id: z.number().int().positive().nullable() })
          .parse(req.body);
        if (
          class_id !== null &&
          !db.prepare("SELECT id FROM classes WHERE id=?").get(class_id)
        )
          return res.status(404).json({ error: "Class not found" });
        db.prepare("UPDATE kits SET class_id=? WHERE kit_label=?").run(
          class_id,
          req.params.label,
        );
        res.json({ ...req.kit, class_id });
      },
    );
    app.get("/api/class/kits", auth, (req, res) => {
      if (req.user.role !== "class")
        return res.status(403).json({ error: "Class access required" });
      res.json(
        db
          .prepare(
            "SELECT kit_label,co2_threshold,humidity_threshold FROM kits WHERE class_id=? ORDER BY kit_label",
          )
          .all(req.user.class_id),
      );
    });
    app.get("/api/kits/:label/stream", auth, kitAccess, (req, res) => {
      const kit = req.params.label;
      const credential = mqttConfig.kits?.[kit]?.reader;
      if (!mqttConfig.host || !credential?.username || !credential?.password)
        return res
          .status(503)
          .json({
            error:
              "Live readings are not configured for this kit. Ask your teacher.",
          });
      res.set({
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-store",
        "X-Accel-Buffering": "no",
      });
      res.flushHeaders();
      const allowed = () => {
        if (Date.now() >= req.authExpiresAt) return false;
        if (req.user.role === "class")
          return (
            !!lookup(req.user.class_id, req.classVersion) &&
            db.prepare("SELECT class_id FROM kits WHERE kit_label=?").get(kit)
              ?.class_id === req.user.class_id
          );
        const u = db
          .prepare("SELECT role,token_version FROM users WHERE id=?")
          .get(req.user.id);
        return (
          u?.role === "admin" && u.token_version === req.user.token_version
        );
      };
      let closed = false;
      const write = (event, data) => {
        if (closed) return;
        if (!allowed()) {
          res.end();
          return;
        }
        if (!res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`))
          res.end();
      };
      let hub = hubs.get(kit);
      if (!hub) {
        const client = connect(`mqtts://${mqttConfig.host}:8883`, {
          username: credential.username,
          password: credential.password,
          clientId: `class_${randomBytes(12).toString("hex")}`,
          reconnectPeriod: 5000,
          connectTimeout: 10000,
          rejectUnauthorized: true,
        });
        hub = { client, listeners: new Set(), status: "Connecting" };
        hubs.set(kit, hub);
        const broadcast = (event, data) => {
          for (const send of [...hub.listeners]) send(event, data);
        };
        const state = (status) => {
          hub.status = status;
          broadcast("status", status);
        };
        client.on("connect", () =>
          client.subscribe(
            `telemetry/${kit}/sensors`,
            { qos: 0 },
            (err, grants) => {
              state(
                err || !grants?.length || grants.some((g) => g.qos === 128)
                  ? "Disconnected"
                  : "Connected",
              );
            },
          ),
        );
        client.on("message", (topic, payload, packet = {}) => {
          if (
            topic !== `telemetry/${kit}/sensors` ||
            packet.retain ||
            payload.length > 16384
          )
            return;
          const d = parseTelemetry(payload.toString(), kit);
          if (!d) return;
          // Forward only sensor fields, never arbitrary device payload properties.
          broadcast("reading", {
            label: kit,
            co2: d.co2,
            humidity: d.humidity,
            co2_threshold: d.co2_threshold,
            humidity_threshold: d.humidity_threshold,
            status: d.status,
            mock: d.mock === true,
          });
        });
        client.on("offline", () => state("Disconnected"));
        client.on("error", () => state("Disconnected"));
      }
      hub.listeners.add(write);
      const heartbeat = setInterval(() => write("heartbeat", null), 5000);
      res.on("close", () => {
        closed = true;
        clearInterval(heartbeat);
        hub.listeners.delete(write);
        if (!hub.listeners.size) {
          hub.client.end(true);
          hubs.delete(kit);
        }
      });
      write("status", hub.status);
    });
  }
  return { lookup, identity, attach };
}
