import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../server/app.js";

test("registration, RBAC, assignment isolation, password rotation and validation", async () => {
  const { app, db } = createApp({
    secret: "test-only-secret-with-at-least-32-characters",
    mqttConfig: {
      host: "test.hivemq.cloud",
      caCert: "test-ca",
      kits: {
        KIT_01: {
          reader: { username: "reader1", password: "secret1" },
          device: { username: "device1", password: "device-secret" },
        },
      },
    },
  });
  try {
    await request(app)
      .get("/api/health")
      .expect(200)
      .then((r) => {
        assert.deepEqual(r.body, { status: "ok" });
      });
    const admin = await request(app)
      .post("/api/auth/login")
      .send({ email: "admin@mushroom.edu", password: "AdminPassword123!" })
      .expect(200);
    const adminAuth = { Authorization: `Bearer ${admin.body.token}` };
    await request(app).get("/api/admin/users").expect(401);
    const registered = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Ada",
        email: "ada@example.com",
        password: "StudentPassword123!",
        role: "admin",
        is_approved: true,
      })
      .expect(201);
    assert.equal(registered.body.role, "student");
    assert.equal(registered.body.is_approved, false);
    assert.equal(registered.body.password_hash, undefined);
    await request(app)
      .post("/api/auth/register")
      .send({
        name: "Ada",
        email: "ADA@example.com",
        password: "StudentPassword123!",
      })
      .expect(409);
    const student = await request(app)
      .post("/api/auth/login")
      .send({ email: "ada@example.com", password: "StudentPassword123!" })
      .expect(200);
    const studentAuth = { Authorization: `Bearer ${student.body.token}` };
    await request(app).get("/api/admin/users").set(studentAuth).expect(403);
    await request(app)
      .post("/api/admin/kits")
      .set(studentAuth)
      .send({ kit_label: "HACK" })
      .expect(403);
    await request(app)
      .get("/api/kits/KIT_01/mqtt")
      .set(studentAuth)
      .expect(403);
    await request(app)
      .post("/api/admin/kits")
      .set(adminAuth)
      .send({ kit_label: "KIT_01" })
      .expect(201)
      .then((r) => assert.equal(r.body.humidity_threshold, 85));
    await request(app)
      .post("/api/admin/kits")
      .set(adminAuth)
      .send({ kit_label: "KIT_02" })
      .expect(201);
    await request(app)
      .post("/api/admin/kits")
      .set(adminAuth)
      .send({ kit_label: "KIT_01" })
      .expect(409);
    await request(app)
      .post("/api/admin/kits")
      .set(adminAuth)
      .send({ kit_label: "+" })
      .expect(400);
    await request(app)
      .post("/api/admin/kits")
      .set(adminAuth)
      .send({ kit_label: "KIT_03", humidity_threshold: 101 })
      .expect(400);
    await request(app)
      .patch(`/api/admin/users/${registered.body.id}/approve`)
      .set(adminAuth)
      .send({ assigned_kit_label: "MISSING" })
      .expect(404);
    await request(app)
      .patch(`/api/admin/users/${registered.body.id}/approve`)
      .set(adminAuth)
      .send({ assigned_kit_label: "KIT_01" })
      .expect(200);
    // Existing JWT gets current approval from the database; no stale role claims.
    await request(app)
      .get("/api/auth/me")
      .set(studentAuth)
      .expect(200)
      .then((r) => assert.equal(r.body.is_approved, true));
    await request(app).get("/api/kits/KIT_01").set(studentAuth).expect(200);
    await request(app).get("/api/kits/KIT_02").set(studentAuth).expect(403);
    await request(app)
      .get("/api/kits/KIT_02/mqtt")
      .set(studentAuth)
      .expect(403);
    await request(app)
      .get("/api/kits/KIT_02/device-config")
      .set(studentAuth)
      .expect(403);
    await request(app)
      .get("/api/kits/KIT_01/mqtt")
      .set(studentAuth)
      .expect(200)
      .then((r) => {
        assert.equal(r.body.topic, "telemetry/KIT_01/sensors");
        assert.equal(r.body.username, "reader1");
        assert.equal(r.headers["cache-control"], "no-store");
      });
    await request(app)
      .get("/api/kits/KIT_01/device-config")
      .set(studentAuth)
      .expect(200)
      .then((r) => assert.equal(r.body.cmd, "SET_MQTT"));
    await request(app).get("/api/kits/KIT_02/mqtt").set(adminAuth).expect(503);
    await request(app)
      .get("/api/admin/kits")
      .set(adminAuth)
      .expect(200)
      .then((r) => assert.equal(r.body[0].students[0].name, "Ada"));
    await request(app)
      .post("/api/auth/password")
      .set(adminAuth)
      .send({
        currentPassword: "AdminPassword123!",
        newPassword: "NewAdminPassword456!",
      })
      .expect(200);
    await request(app).get("/api/admin/users").set(adminAuth).expect(401);
    await request(app)
      .post("/api/auth/login")
      .send({ email: "admin@mushroom.edu", password: "AdminPassword123!" })
      .expect(401);
    await request(app)
      .post("/api/auth/login")
      .send({ email: "admin@mushroom.edu", password: "NewAdminPassword456!" })
      .expect(200);
  } finally {
    db.close();
  }
});
test("startup refuses placeholder secrets and default production password", () => {
  assert.throws(() => createApp({ secret: "short" }));
  assert.throws(() =>
    createApp({ secret: "replace-with-a-long-random-secret-before-running" }),
  );
  assert.throws(() =>
    createApp({
      secret: "test-secret-long-enough-for-production-validation",
      production: true,
    }),
  );
});
