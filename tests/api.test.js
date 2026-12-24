import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { EventEmitter } from "node:events";
import { createApp } from "../server/app.js";
const secret = "test-only-secret-with-at-least-32-characters";

test("Personal accounts can release and reclaim a kit with one stable label", async () => {
  const { app, db } = createApp({
    secret,
    mqttConfig: {
      kits: { KIT_01: { device: { username: "test", password: "test" } } },
      host: "test",
      caCert: "test",
    },
  });
  try {
    const owner = {
        email: "admin@mushroom.edu",
        password: "AdminPassword123!",
      },
      other = { email: "second@example.com", password: "test-password-123" };
    await request(app).post("/api/auth/register").send(other).expect(201);
    const sign = async (body) => ({
      Authorization:
        "Bearer " +
        (await request(app).post("/api/auth/login").send(body).expect(200)).body
          .token,
    });
    const a = await sign(owner),
      b = await sign(other);
    const kit_label = (await request(app).get("/api/unused").set(a)).body[0]
      .label_code;
    const claim = (auth, label = kit_label) =>
      request(app).post("/api/kits").set(auth).send({ kit_label: label });
    await claim(b, "KIT_01").expect(409);
    await claim(a).expect(201);
    await claim(b).expect(409);
    await request(app).delete("/api/kits/KIT_01").set(b).expect(404);
    await request(app).delete("/api/kits/KIT_01").set(a).expect(200);
    await claim(b).expect(201);
    assert.deepEqual((await request(app).get("/api/kits").set(a)).body, []);
    assert.equal(
      (await request(app).get("/api/kits").set(b)).body[0].label_code,
      kit_label,
    );
    for (const suffix of ["", "/stream", "/device-config"])
      await request(app)
        .get("/api/kits/KIT_01" + suffix)
        .set(a)
        .expect(404);
    await request(app).get("/api/kits/KIT_01/device-config").set(b).expect(200);
    await request(app).post("/api/auth/class").send({}).expect(404);
  } finally {
    db.close();
  }
});
test("live stream filters topics, hides credentials, and stops on reassignment", async () => {
  let client;
  const { app, db } = createApp({
    secret,
    mqttConfig: {
      host: "broker.example",
      kits: {
        KIT_01: { reader: { username: "reader", password: "broker-secret" } },
      },
    },
    mqttConnect: () => {
      client = new EventEmitter();
      client.subscribe = (topic, opts, cb) => {
        assert.equal(topic, "telemetry/KIT_01/sensors");
        cb(null, [{ qos: 0 }]);
      };
      client.end = () => {};
      return client;
    },
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  try {
    const login = await request(app)
      .post("/api/auth/login")
      .send({ email: "admin@mushroom.edu", password: "AdminPassword123!" });
    const auth = { Authorization: "Bearer " + login.body.token };
    const kit_label = (await request(app).get("/api/unused").set(auth)).body[0]
      .label_code;
    await request(app)
      .post("/api/kits")
      .set(auth)
      .send({ kit_label })
      .expect(201);
    const viewer = login.body;
    const response = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api/kits/KIT_01/stream",
      { headers: { Authorization: "Bearer " + viewer.token } },
    );
    assert.equal(response.status, 200);
    const reader = response.body.getReader();
    await reader.read();
    client.emit("connect");
    await reader.read();
    const payload = Buffer.from(
      JSON.stringify({
        label: "KIT_01",
        co2: 750,
        humidity: 90,
        co2_threshold: 800,
        humidity_threshold: 85,
        password: "not-forwarded",
      }),
    );
    client.emit("message", "telemetry/KIT_02/sensors", payload, {});
    client.emit("message", "telemetry/KIT_01/sensors", payload, {
      retain: true,
    });
    client.emit("message", "telemetry/KIT_01/sensors", payload, {});
    const chunk = new TextDecoder().decode((await reader.read()).value);
    assert.match(chunk, /event: reading/);
    assert.match(chunk, /750/);
    assert.doesNotMatch(chunk, /password|broker-secret|not-forwarded/);
    await request(app).delete("/api/kits/KIT_01").set(auth).expect(200);
    client.emit("message", "telemetry/KIT_01/sensors", payload, {});
    assert.equal((await reader.read()).done, true);
  } finally {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    db.close();
  }
});

test("startup refuses unsafe production settings", () => {
  assert.throws(() => createApp({ secret: "short" }));
  assert.throws(() => createApp({ secret, production: true }));
});
