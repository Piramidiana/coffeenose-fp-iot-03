"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const telemetry = require("../telemetry-gate");

const fixture = JSON.parse(fs.readFileSync(
    path.join(__dirname, "../fixtures/telemetry-simulated.json"), "utf8"
));

function harness() {
    const values = new Map();
    const warnings = [];
    const context = {
        get: key => values.get(key),
        set: (key, value) => value === undefined ? values.delete(key) : values.set(key, value),
        keys: () => [...values.keys()]
    };
    const node = { warn: value => warnings.push(value) };
    return { context, node, warnings, env: { get: name => ({
        INFLUXDB_TOKEN: "test-token", INFLUXDB_ORG: "coffeenose", INFLUXDB_BUCKET: "coffeenose_raw"
    })[name] } };
}

test("valid simulated payload maps device_id to unit_id and encodes raw values/counts", () => {
    const h = harness();
    const msg = { topic: "coffeenose/simulator-phase1b/telemetry", payload: fixture };
    const [out] = telemetry.gate(msg, h.context, h.node, h.env);
    assert.match(out.payload, /^sensor_telemetry,/);
    assert.match(out.payload, /device_id=simulator-phase1b/);
    assert.match(out.payload, /data_origin=SIMULATED/);
    assert.match(out.payload, /s1=0\.125/);
    assert.doesNotMatch(out.payload, /s2=/);
    assert.match(out.payload, /adc_s1=123i/);
    assert.match(out.payload, /cycle_no=1i/);
    assert.match(out.payload, / 1796886000123456789$/);
    assert.equal(out.headers.Authorization, "Token test-token");
    assert.equal(out.url, "http://influxdb:8086/api/v2/write?org=coffeenose&bucket=coffeenose_raw&precision=ns");
    assert.equal(telemetry.validate({ topic: msg.topic, payload: fixture }).payload.unit_id, fixture.device_id);
});

test("malformed, wrong identity, unsupported and non-finite messages are rejected", () => {
    const cases = [
        [{ topic: "coffeenose/a/telemetry", payload: "{" }, "malformed_json"],
        [{ topic: "coffeenose/other/telemetry", payload: fixture }, "identity_mismatch"],
        [{ topic: "coffeenose/simulator-phase1b/telemetry", payload: { ...fixture, schema_version: "2.0" } }, "unsupported_schema_version"],
        [{ topic: "coffeenose/simulator-phase1b/telemetry", payload: { ...fixture, s1: Infinity } }, "invalid_s1"],
        [{ topic: "coffeenose/simulator-phase1b/telemetry", payload: { ...fixture, surprise: true } }, "unknown_field"]
    ];
    for (const [msg, expected] of cases) assert.equal(telemetry.validate(msg).error, expected);
});

test("unavailable ADC channels remain null and are omitted from Influx fields", () => {
    const h = harness();
    const payload = {
        ...fixture,
        s1: null,
        s2: null,
        s3: 0,
        adc_counts: { s1: null, s2: null, s3: 0, s4: null, s5: null, s6: null }
    };
    const [out] = telemetry.gate({
        topic: "coffeenose/simulator-phase1b/telemetry",
        payload
    }, h.context, h.node, h.env);
    assert.doesNotMatch(out.payload, /(?:^|[ ,])s1=/);
    assert.doesNotMatch(out.payload, /(?:^|[ ,])s2=/);
    assert.match(out.payload, /s3=0(?:,| )/);
    assert.doesNotMatch(out.payload, /adc_s1=/);
    assert.match(out.payload, /adc_s3=0i/);
});

test("valid online and offline status validates and stores broker observation time", () => {
    const h = harness();
    const payload = {
        schema_version: "1.0",
        device_id: "device-01",
        timestamp_iso: "2026-12-10T07:00:00.123456Z",
        availability: "online",
        phase: "IDLE",
        firmware_version: "0.1.0"
    };
    const msg = {
        topic: "coffeenose/device-01/status",
        payload,
        retain: true
    };
    const [out] = telemetry.status(msg, h.context, h.node, h.env);
    assert.match(out.payload, /^device_status,device_id=device-01,unit_id=device-01 /);
    assert.match(out.payload, /availability="online"/);
    assert.match(out.payload, /device_timestamp="2026-12-10T07:00:00\.123456Z"/);
    assert.match(out.payload, /retained_delivery=true/);
    assert.match(out.url, /bucket=coffeenose_raw&precision=ns$/);
    assert.equal(telemetry.validateStatus({
        ...msg,
        payload: { ...payload, availability: "offline" }
    }).payload.availability, "offline");
    telemetry.statusComplete({ ...out, statusCode: 204 }, h.context, h.node);
    assert.ok(h.context.get("recentDiagnostics").some(item => item.outcome === "status_accepted"));
});

test("invalid status identity, schema, timestamp and availability are rejected without writes", () => {
    const payload = {
        schema_version: "1.0",
        device_id: "device-01",
        timestamp_iso: "2026-12-10T07:00:00Z",
        availability: "online",
        phase: "IDLE",
        firmware_version: "0.1.0"
    };
    const cases = [
        [{ topic: "coffeenose/other/status", payload }, "status_identity_mismatch"],
        [{ topic: "coffeenose/device-01/status", payload: { ...payload, schema_version: "2.0" } }, "unsupported_status_schema"],
        [{ topic: "coffeenose/device-01/status", payload: { ...payload, timestamp_iso: "not-a-time" } }, "invalid_status_timestamp"],
        [{ topic: "coffeenose/device-01/status", payload: { ...payload, availability: "maybe" } }, "invalid_availability"]
    ];
    for (const [msg, expected] of cases) {
        assert.equal(telemetry.validateStatus(msg).error, expected);
        const h = harness();
        assert.equal(telemetry.status(msg, h.context, h.node, h.env), null);
        assert.equal(h.context.get("recentDiagnostics")[0].outcome, "invalid_status");
    }
});

test("contract IDs may contain ordinary punctuation and whitespace", () => {
    const h = harness();
    const payload = { ...fixture, sample_id: "sample.001 with spaces", message_id: "msg:1.2" };
    const msg = { topic: "coffeenose/simulator-phase1b/telemetry", payload };
    const [out] = telemetry.gate(msg, h.context, h.node, h.env);
    assert.match(out.payload, /sample_id=sample\.001\\ with\\ spaces/);
    assert.match(out.payload, /message_id="msg:1\.2"/);
});

test("same message is a no-op after successful write; changed payload is conflict", () => {
    const h = harness();
    const topic = "coffeenose/simulator-phase1b/telemetry";
    const [first] = telemetry.gate({ topic, payload: fixture }, h.context, h.node, h.env);
    const completed = telemetry.complete({ ...first, statusCode: 204 });
    assert.equal(completed._writeSucceeded, true);
    telemetry.gate(completed, h.context, h.node, h.env);
    assert.equal(telemetry.gate({ topic, payload: fixture }, h.context, h.node, h.env), null);
    const changed = { ...fixture, s1: 0.126 };
    assert.equal(telemetry.gate({ topic, payload: changed }, h.context, h.node, h.env), null);
    assert.ok(h.warnings.some(message => message.includes("conflict")));
});

test("queued message is dispatched after successful write completion", () => {
    const h = harness();
    const topic = "coffeenose/simulator-phase1b/telemetry";
    const [first] = telemetry.gate({ topic, payload: fixture }, h.context, h.node, h.env);
    const secondPayload = { ...fixture, message_id: "fixture-message-002", cycle_no: 2 };
    assert.equal(telemetry.gate({ topic, payload: secondPayload }, h.context, h.node, h.env), null);
    const next = telemetry.gate(telemetry.complete({ ...first, statusCode: 204 }), h.context, h.node, h.env);
    assert.match(next[0].payload, /cycle_no=2i/);
});
