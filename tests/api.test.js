import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { EventEmitter } from "node:events";
import { createApp } from "../server/app.js";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const secret = "test-only-secret-with-at-least-32-characters";

test("Developer mapping, support inbox and mushroom types", async () => {
  let delivered;
  const { app, db } = createApp({
    secret,
    mqttConfig: { kits: { KIT_06: {} } },
    supportMailer: async (entry) => {
      delivered = entry;
    },
  });
  try {
    const person = {
      email: "grower@example.org",
      password: "a-test-password-123",
    };
    await request(app).post("/api/auth/register").send(person).expect(201);
    const login = async (data) =>
      "Bearer " +
      (await request(app).post("/api/auth/login").send(data).expect(200)).body
        .token;
    const owner = await login({
        email: "admin@mushroom.edu",
        password: "AdminPassword123!",
      }),
      grower = await login(person);
    const support = { email: person.email, message: "My screen is blank." };
    await request(app).post("/api/support").send(support).expect(201);
    assert.deepEqual(delivered, support);
    await request(app).get("/api/workbench").expect(401);
    const read = async (token) =>
      (
        await request(app)
          .get("/api/workbench")
          .set("Authorization", token)
          .expect(200)
      ).body;
    assert.equal(await read(grower), null);
    const { labels, requests } = await read(owner);
    assert.equal(requests[0].message, support.message);
    assert.equal(labels[0].kit_label, "KIT_06");
    await request(app)
      .post("/api/kits")
      .set("Authorization", grower)
      .send({ kit_label: labels[0].label_code, mushroom_type: "Shiitake" })
      .expect(201);
    const kit = (
      await request(app).get("/api/kits").set("Authorization", grower)
    ).body[0];
    assert.equal(kit.mushroom_type, "Shiitake");
    assert.equal(kit.label_code, labels[0].label_code);
    assert.deepEqual((await read(owner)).labels, labels);
  } finally {
    db.close();
  }
});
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
    assert.match(kit_label, /^[A-Z2-9]{4}$/);
    await claim(a, kit_label.toLowerCase()).expect(201);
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
test("existing labels survive migration, reassignment and restart", async () => {
  const folder = mkdtempSync(join(tmpdir(), "kit-test-"));
  const config = {
    secret,
    databasePath: join(folder, "state.db"),
    mqttConfig: { kits: { KIT_01: {}, KIT_02: {} } },
  };
  let state = createApp(config);
  try {
    state.db
      .exec(`DROP INDEX legacy_codes; ALTER TABLE kits DROP COLUMN legacy_code;
      UPDATE kits SET label_code='1234-ABCD-5678-EFAB',issued=1 WHERE kit_label='KIT_01';
      UPDATE kits SET label_code='1234-ABCD-5678-EEEE',owner_id=registered_by WHERE kit_label='KIT_02';`);
    state.db.close();
    state = createApp(config);
    const read = () =>
      state.db
        .prepare(
          "SELECT label_code,owner_id,co2_threshold,humidity_threshold FROM kits ORDER BY kit_label",
        )
        .all();
    const before = read();
    assert.equal(before[0].owner_id, null);
    assert.ok(before[1].owner_id);
    assert.equal(new Set(before.map((k) => k.label_code)).size, 2);
    const login = await request(state.app)
      .post("/api/auth/login")
      .send({ email: "admin@mushroom.edu", password: "AdminPassword123!" })
      .expect(200);
    await request(state.app)
      .post("/api/kits")
      .set("Authorization", "Bearer " + login.body.token)
      .send({
        kit_label: "1234abcd5678efab",
        co2_threshold: 950,
        humidity_threshold: 97,
      })
      .expect(201);
    assert.equal(read()[0].co2_threshold, 800);
    assert.equal(read()[0].humidity_threshold, 85);
    // Simulate an existing kit registered with the former 80% minimum.
    state.db
      .prepare("UPDATE kits SET humidity_threshold=80 WHERE label_code=?")
      .run(read()[0].label_code);
    state.db.close();
    state = createApp(config);
    assert.equal(read()[0].co2_threshold, 800);
    assert.equal(read()[0].humidity_threshold, 85);
    assert.deepEqual(
      read().map((k) => k.label_code),
      before.map((k) => k.label_code),
    );
  } finally {
    state.db.close();
    rmSync(folder, { recursive: true, force: true });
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
        humidity: 82,
        co2_threshold: 800,
        humidity_threshold: 80,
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
    assert.match(chunk, /"humidity_threshold":85/);
    assert.match(chunk, /"device_humidity_threshold":80/);
    assert.match(chunk, /"status":"WARNING"/);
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
