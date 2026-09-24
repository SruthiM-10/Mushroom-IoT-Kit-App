import { test } from "node:test";
import assert from "node:assert/strict";
import { KitSerial, USB_FILTERS } from "../src/serial.js";
import { parseTelemetry } from "../src/telemetry.js";
test("serial sends exact newline-delimited configuration and waits for fragmented acknowledgment", async () => {
  const s = new KitSerial();
  let sent = "";
  s.writer = {
    write: async (bytes) => {
      sent = new TextDecoder().decode(bytes);
    },
  };
  const p = s.send(
    {
      cmd: "SET_CONFIG",
      ssid: "Lab",
      pass: "not-logged",
      label: "KIT_01",
      co2: 800,
      humidity: 85,
    },
    "CONFIG_SAVED",
  );
  s.accept('boot log\n{"status":"CONFIG_');
  s.accept('SAVED"}\r\n');
  assert.equal((await p).status, "CONFIG_SAVED");
  assert.equal(JSON.parse(sent).humidity, 85);
  assert.ok(sent.endsWith("\n"));
  assert.equal(s.pending, null);
  assert.equal(USB_FILTERS.length, 3);
});
test("serial handles rejection, timeout, write errors and ignores unrelated acknowledgments", async () => {
  const s = new KitSerial();
  s.writer = { write: async () => {} };
  const failed = s.send({}, "CONFIG_SAVED");
  s.accept('{"status":"ERROR","error":"NVS_WRITE_FAILED"}\n');
  await assert.rejects(failed, /NVS_WRITE_FAILED/);
  const timeout = s.send({}, "CONFIG_SAVED", 20);
  s.accept('{"status":"MQTT_SAVED"}\n');
  await assert.rejects(timeout, /No acknowledgment/);
  s.writer = {
    write: async () => {
      throw new Error("Cable removed");
    },
  };
  await assert.rejects(s.send({}, "CONFIG_SAVED"), /Cable removed/);
});
test("telemetry rejects invalid data and derives warnings from thresholds", () => {
  const d = {
    label: "KIT_01",
    co2: 750,
    humidity: 84,
    co2_threshold: 800,
    humidity_threshold: 85,
    status: "OPTIMAL",
  };
  assert.equal(parseTelemetry(JSON.stringify(d), "KIT_01").status, "WARNING");
  assert.equal(
    parseTelemetry(JSON.stringify({ ...d, humidity: 86 }), "KIT_01").status,
    "OPTIMAL",
  );
  assert.equal(parseTelemetry(JSON.stringify(d), "KIT_02"), null);
  assert.equal(
    parseTelemetry(JSON.stringify({ ...d, co2: "750" }), "KIT_01"),
    null,
  );
  assert.equal(
    parseTelemetry(JSON.stringify({ ...d, humidity: 105 }), "KIT_01"),
    null,
  );
  assert.equal(parseTelemetry("bad json", "KIT_01"), null);
});
test("serial timeout remains effective when USB write stalls", async () => {
  const s = new KitSerial();
  s.writer = { write: () => new Promise(() => {}) };
  await assert.rejects(s.send({}, "CONFIG_SAVED", 20), /No acknowledgment/);
  assert.equal(s.pending, null);
});
test("serial ignores unsolicited and primitive JSON without closing the reader", () => {
  const s = new KitSerial();
  assert.doesNotThrow(() => s.accept('null\n{}\n123\n{"status":"READY"}\n'));
});
