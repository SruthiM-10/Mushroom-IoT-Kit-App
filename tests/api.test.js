import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { EventEmitter } from "node:events";
import { createApp } from "../server/app.js";
const secret = "test-only-secret-with-at-least-32-characters";

test("class isolation, reassignment, rotation, and admin-only configuration", async () => {
  const { app, db } = createApp({ secret });
  try {
    const login = await request(app)
      .post("/api/auth/login")
      .send({ email: "admin@mushroom.edu", password: "AdminPassword123!" })
      .expect(200);
    const auth = { Authorization: "Bearer " + login.body.token };
    const post = (path, body) =>
      request(app)
        .post("/api" + path)
        .set(auth)
        .send(body);
    await request(app).post("/api/auth/register").send({}).expect(410);
    await request(app)
      .post("/api/auth/class")
      .send({ code: "wrong" })
      .expect(401);
    const a = (await post("/admin/classes", { name: "Class A" }).expect(201))
      .body;
    const b = (await post("/admin/classes", { name: "Class B" }).expect(201))
      .body;
    for (const kit_label of ["KIT_01", "KIT_02", "KIT_03"])
      await post("/admin/kits", { kit_label }).expect(201);
    await post("/admin/kits", { kit_label: "+" }).expect(400);
    await post("/admin/kits", { kit_label: "KIT_01" }).expect(409);
    const assign = (label, id) =>
      request(app)
        .patch("/api/admin/kits/" + label + "/class")
        .set(auth)
        .send({ class_id: id });
    await assign("KIT_01", a.id).expect(200);
    await assign("KIT_02", b.id).expect(200);
    const student = (
      await request(app)
        .post("/api/auth/class")
        .send({ code: a.code.toLowerCase().replaceAll("-", " ") })
        .expect(200)
    ).body;
    const viewer = { Authorization: "Bearer " + student.token };
    assert.equal(student.user.role, "class");
    const list = await request(app)
      .get("/api/class/kits")
      .set(viewer)
      .expect(200);
    assert.deepEqual(
      list.body.map((k) => k.kit_label),
      ["KIT_01"],
    );
    await request(app).get("/api/kits/KIT_01").set(viewer).expect(200);
    for (const label of ["KIT_02", "KIT_03", "MISSING"])
      for (const suffix of ["", "/stream"])
        await request(app)
          .get("/api/kits/" + label + suffix)
          .set(viewer)
          .expect(403);
    for (const path of [
      "/admin/users",
      "/admin/kits",
      "/admin/classes",
      "/kits/KIT_01/mqtt",
      "/kits/KIT_01/device-config",
    ])
      await request(app)
        .get("/api" + path)
        .set(viewer)
        .expect(403);
    await request(app)
      .post("/api/admin/classes")
      .set(viewer)
      .send({ name: "hack" })
      .expect(403);
    await request(app)
      .post("/api/auth/password")
      .set(viewer)
      .send({})
      .expect(403);
    await request(app)
      .patch("/api/admin/kits/KIT_01/class")
      .set(viewer)
      .send({ class_id: b.id })
      .expect(403);
    const classes = (await request(app).get("/api/admin/classes").set(auth))
      .body;
    assert.equal(JSON.stringify(classes).includes("code"), false);
    await assign("KIT_01", b.id).expect(200);
    await request(app).get("/api/kits/KIT_01").set(viewer).expect(403);
    await post("/admin/classes/" + a.id + "/rotate", {}).expect(200);
    await request(app).get("/api/auth/me").set(viewer).expect(401);
    await request(app)
      .post("/api/auth/class")
      .send({ code: a.code })
      .expect(401);
    await post("/auth/password", {
      currentPassword: "AdminPassword123!",
      newPassword: "NewAdminPassword456!",
    }).expect(200);
    await request(app).get("/api/admin/classes").set(auth).expect(401);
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
    const c = (
      await request(app)
        .post("/api/admin/classes")
        .set(auth)
        .send({ name: "Test" })
    ).body;
    await request(app)
      .post("/api/admin/kits")
      .set(auth)
      .send({ kit_label: "KIT_01" });
    await request(app)
      .patch("/api/admin/kits/KIT_01/class")
      .set(auth)
      .send({ class_id: c.id });
    const viewer = (
      await request(app).post("/api/auth/class").send({ code: c.code })
    ).body;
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
    await request(app)
      .patch("/api/admin/kits/KIT_01/class")
      .set(auth)
      .send({ class_id: null });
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
