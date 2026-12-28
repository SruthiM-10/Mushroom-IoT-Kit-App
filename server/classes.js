import { randomBytes } from "node:crypto";
import mqtt from "mqtt";
import { parseTelemetry } from "../src/telemetry.js";
export function attachStreams(
  app,
  db,
  auth,
  kitAccess,
  mqttConfig,
  connect = mqtt.connect,
) {
  const hubs = new Map();
  app.get("/api/kits/:label/stream", auth, kitAccess, (req, res) => {
    const kit = req.params.label;
    const credential = mqttConfig.kits?.[kit]?.reader;
    if (!mqttConfig.host || !credential?.username || !credential?.password)
      return res.status(503).json({
        error: "Live readings are not configured for this kit.",
      });
    res.set({
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders();
    const allowed = () => {
      if (Date.now() >= req.authExpiresAt) return false;
      return !!db
        .prepare(
          "SELECT 1 FROM kits k JOIN users u ON u.id=k.owner_id WHERE k.kit_label=? AND u.id=? AND u.token_version=?",
        )
        .get(kit, req.user.id, req.user.token_version);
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
        clientId: `kit_${randomBytes(12).toString("hex")}`,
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
          humidity_threshold: req.kit.humidity_threshold,
          device_humidity_threshold: d.humidity_threshold,
          status:
            d.co2 > d.co2_threshold || d.humidity < req.kit.humidity_threshold
              ? "WARNING"
              : "OPTIMAL",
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
  return {
    disconnect(kit) {
      for (const send of hubs.get(kit)?.listeners || []) send("revoked", null);
    },
  };
}
