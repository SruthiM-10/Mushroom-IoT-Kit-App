import "dotenv/config";
import { readFileSync } from "node:fs";
import { createApp } from "./app.js";
let mqttConfig = {};
if (process.env.MQTT_CONFIG_JSON) {
  try {
    mqttConfig = JSON.parse(process.env.MQTT_CONFIG_JSON);
  } catch {
    throw new Error(
      "MQTT_CONFIG_JSON must contain valid JSON; see config/mqtt.example.json",
    );
  }
} else if (process.env.MQTT_CONFIG_PATH) {
  try {
    mqttConfig = JSON.parse(readFileSync(process.env.MQTT_CONFIG_PATH, "utf8"));
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
    console.warn(
      "MQTT configuration missing; telemetry unavailable until configured.",
    );
  }
}
const { app, db } = createApp({
  databasePath: process.env.DATABASE_PATH || "./data/mushroom.sqlite",
  secret: process.env.JWT_SECRET,
  adminEmail: process.env.ADMIN_EMAIL,
  adminPassword: process.env.ADMIN_PASSWORD,
  mqttConfig,
  production: process.env.NODE_ENV === "production",
  trustProxy: process.env.TRUST_PROXY_HOPS === "1" ? 1 : false,
});
const host = process.env.HOST || "127.0.0.1";
const server = app.listen(Number(process.env.PORT) || 3001, host, () =>
  console.log(
    "Mushroom Fleet API listening on " +
      host +
      ":" +
      (process.env.PORT || 3001),
  ),
);
for (const event of ["SIGINT", "SIGTERM"])
  process.on(event, () =>
    server.close(() => {
      db.close();
      process.exit(0);
    }),
  );
