"use strict";

const crypto = require("node:crypto");

const STORE = "default";
const MAX_QUEUE = 1000;
const MAX_LEDGER_ENTRIES = 100000;
const DEVICE_ID = /^[A-Za-z0-9_-]{1,64}$/;
const PHASES = new Set(["IDLE", "BASELINE", "SAMPLING", "RECOVERY", "ERROR"]);
const ORIGINS = new Set(["DEVICE", "SIMULATED"]);
const REQUIRED = [
    "schema_version", "device_id", "timestamp_iso", "unit_id", "sample_id",
    "cycle_no", "phase", "s1", "s2", "s3", "s4", "s5", "s6",
    "data_origin", "message_id"
];
const ALLOWED = new Set([
    ...REQUIRED, "label", "co2_ppm", "temp_c", "rh_pct", "adc_counts"
]);
const CHANNELS = ["s1", "s2", "s3", "s4", "s5", "s6"];
const OPTIONAL_NUMBERS = ["co2_ppm", "temp_c", "rh_pct"];
const STATUS_FIELDS = new Set([
    "schema_version", "device_id", "timestamp_iso", "availability",
    "phase", "firmware_version"
]);

let diagnosticCounts = Object.create(null);

function diagnostic(context, node, kind, reason, payload) {
    const count = (diagnosticCounts[kind] || 0) + 1;
    diagnosticCounts[kind] = count;
    const entry = {
        at: new Date().toISOString(),
        outcome: kind,
        reason,
        device_id: payload && payload.device_id,
        message_id: payload && payload.message_id
    };
    const records = context.get("recentDiagnostics", STORE) || [];
    records.push(entry);
    if (records.length > 100) records.splice(0, records.length - 100);
    context.set("recentDiagnostics", records, STORE);
    if (count === 1 || count % 100 === 0) {
        node.warn(`telemetry ${kind}: ${reason} (occurrence ${count})`);
    }
}

function canonical(value) {
    if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
    if (value && typeof value === "object") {
        return `{${Object.keys(value).sort().map(
            key => `${JSON.stringify(key)}:${canonical(value[key])}`
        ).join(",")}}`;
    }
    return JSON.stringify(value);
}

function isFiniteNumberOrNull(value) {
    return value === null || (typeof value === "number" && Number.isFinite(value));
}

function boundedText(value, maximum) {
    return typeof value === "string" && value.length > 0 &&
        value.length <= maximum && !/[\u0000-\u001f\u007f]/.test(value);
}

function parseTimestamp(value) {
    if (typeof value !== "string") return null;
    const match = value.match(
        /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}:\d{2})$/
    );
    if (!match) return null;
    const [datePart, timePart] = match[1].split("T");
    const [year, month, day] = datePart.split("-").map(Number);
    const [hour, minute, second] = timePart.split(":").map(Number);
    const offset = match[3];
    const offsetHour = offset === "Z" ? 0 : Number(offset.slice(1, 3));
    const offsetMinute = offset === "Z" ? 0 : Number(offset.slice(4, 6));
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    if (month < 1 || month > 12 || day < 1 || day > daysInMonth ||
        hour > 23 || minute > 59 || second > 59 ||
        offsetHour > 23 || offsetMinute > 59) return null;
    const milliseconds = Date.parse(value);
    if (!Number.isFinite(milliseconds)) return null;
    const fraction = (match[2] || "").padEnd(9, "0");
    const subMillisecondNanos = fraction ? Number(fraction.slice(3)) : 0;
    const epochNanos = BigInt(milliseconds) * 1000000n + BigInt(subMillisecondNanos);
    return { iso: new Date(milliseconds).toISOString(), epochNanos: epochNanos.toString() };
}

function validate(msg) {
    let payload = msg.payload;
    if (Buffer.isBuffer(payload)) payload = payload.toString("utf8");
    if (typeof payload === "string") {
        try {
            payload = JSON.parse(payload);
        } catch {
            return { error: "malformed_json" };
        }
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        return { error: "payload_not_object" };
    }
    const topicParts = typeof msg.topic === "string" ? msg.topic.split("/") : [];
    if (topicParts.length !== 3 || topicParts[0] !== "coffeenose" ||
        topicParts[2] !== "telemetry" || !DEVICE_ID.test(topicParts[1])) {
        return { error: "invalid_topic" };
    }
    for (const key of Object.keys(payload)) {
        if (!ALLOWED.has(key)) return { error: "unknown_field" , payload };
    }
    for (const key of REQUIRED) {
        if (!Object.prototype.hasOwnProperty.call(payload, key)) {
            return { error: "missing_" + key, payload };
        }
    }
    if (payload.schema_version !== "1.0") return { error: "unsupported_schema_version", payload };
    const topicDeviceId = topicParts[1];
    if (!DEVICE_ID.test(payload.device_id) || payload.device_id !== topicDeviceId ||
        payload.unit_id !== payload.device_id) {
        return { error: "identity_mismatch", payload };
    }
    if (!boundedText(payload.sample_id, 256)) {
        return { error: "invalid_sample_id", payload };
    }
    if (!boundedText(payload.message_id, 256)) {
        return { error: "invalid_message_id", payload };
    }
    const timestamp = parseTimestamp(payload.timestamp_iso);
    if (!timestamp) return { error: "invalid_timestamp", payload };
    if (!Number.isSafeInteger(payload.cycle_no) || payload.cycle_no < 0) {
        return { error: "invalid_cycle_no", payload };
    }
    if (!PHASES.has(payload.phase)) return { error: "invalid_phase", payload };
    if (!ORIGINS.has(payload.data_origin)) return { error: "invalid_data_origin", payload };
    for (const channel of CHANNELS) {
        if (!isFiniteNumberOrNull(payload[channel])) return { error: "invalid_" + channel, payload };
    }
    for (const field of OPTIONAL_NUMBERS) {
        if (Object.prototype.hasOwnProperty.call(payload, field) &&
            !isFiniteNumberOrNull(payload[field])) {
            return { error: "invalid_" + field, payload };
        }
    }
    if (Object.prototype.hasOwnProperty.call(payload, "label") &&
        payload.label !== null && !boundedText(payload.label, 256)) {
        return { error: "invalid_label", payload };
    }
    if (Object.prototype.hasOwnProperty.call(payload, "adc_counts") &&
        payload.adc_counts !== null) {
        if (!payload.adc_counts || typeof payload.adc_counts !== "object" ||
            Array.isArray(payload.adc_counts)) return { error: "invalid_adc_counts", payload };
        for (const key of Object.keys(payload.adc_counts)) {
            const count = payload.adc_counts[key];
            if (!CHANNELS.includes(key) ||
                !(count === null || (Number.isSafeInteger(count) && count >= 0))) {
                return { error: "invalid_adc_counts", payload };
            }
        }
    }
    return { payload, timestamp };
}

function validateStatus(msg) {
    let payload = msg.payload;
    if (Buffer.isBuffer(payload)) payload = payload.toString("utf8");
    if (typeof payload === "string") {
        try {
            payload = JSON.parse(payload);
        } catch {
            return { error: "malformed_json" };
        }
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        return { error: "payload_not_object" };
    }
    const topicParts = typeof msg.topic === "string" ? msg.topic.split("/") : [];
    if (topicParts.length !== 3 || topicParts[0] !== "coffeenose" ||
        topicParts[2] !== "status" || !DEVICE_ID.test(topicParts[1])) {
        return { error: "invalid_status_topic", payload };
    }
    if (Object.keys(payload).some(key => !STATUS_FIELDS.has(key))) {
        return { error: "unknown_status_field", payload };
    }
    for (const key of STATUS_FIELDS) {
        if (!Object.prototype.hasOwnProperty.call(payload, key)) {
            return { error: "missing_status_" + key, payload };
        }
    }
    if (payload.schema_version !== "1.0") {
        return { error: "unsupported_status_schema", payload };
    }
    if (!DEVICE_ID.test(payload.device_id) || payload.device_id !== topicParts[1]) {
        return { error: "status_identity_mismatch", payload };
    }
    const timestamp = parseTimestamp(payload.timestamp_iso);
    if (!timestamp) return { error: "invalid_status_timestamp", payload };
    if (payload.availability !== "online" && payload.availability !== "offline") {
        return { error: "invalid_availability", payload };
    }
    if (!PHASES.has(payload.phase)) return { error: "invalid_status_phase", payload };
    if (!boundedText(payload.firmware_version, 64)) {
        return { error: "invalid_firmware_version", payload };
    }
    return { payload, timestamp };
}

function status(msg, context, node, env) {
    const checked = validateStatus(msg);
    if (checked.error) {
        diagnostic(context, node, "invalid_status", checked.error, checked.payload);
        return null;
    }
    const payload = checked.payload;
    const token = env.get("INFLUXDB_TOKEN");
    const org = env.get("INFLUXDB_ORG");
    const bucket = env.get("INFLUXDB_BUCKET");
    if (!token || !org || !bucket) {
        diagnostic(context, node, "status_write_failure", "influx_environment_unavailable", payload);
        return null;
    }
    const observedNs = (BigInt(Date.now()) * 1000000n).toString();
    const fields = [
        `availability="${escapeString(payload.availability)}"`,
        `phase="${escapeString(payload.phase)}"`,
        `firmware_version="${escapeString(payload.firmware_version)}"`,
        `device_timestamp="${escapeString(payload.timestamp_iso)}"`,
        `retained_delivery=${msg.retain === true}`
    ];
    msg.url = "http://influxdb:8086/api/v2/write?org=" +
        encodeURIComponent(org) + "&bucket=" +
        encodeURIComponent(bucket) + "&precision=ns";
    msg.payload = `device_status,device_id=${escapeTag(payload.device_id)},unit_id=${escapeTag(payload.device_id)} ${fields.join(",")} ${observedNs}`;
    msg.headers = {
        Authorization: `Token ${token}`,
        "Content-Type": "text/plain; charset=utf-8"
    };
    msg._coffeeNoseStatus = true;
    msg._statusPayload = payload;
    return [msg];
}

function statusComplete(msg, context, node) {
    if (msg && msg._coffeeNoseStatus === true) {
        const statusCode = Number(msg.statusCode);
        const succeeded = statusCode >= 200 && statusCode < 300 && !msg.error;
        diagnostic(context, node, succeeded ? "status_accepted" : "status_write_failure",
            succeeded ? "influx_status_write_succeeded" :
                (Number.isFinite(statusCode) ? `influx_http_${statusCode}` : "influx_transport_error"),
            msg._statusPayload);
    }
    return null;
}

function escapeTag(value) {
    return String(value).replace(/([\\ ,=])/g, "\\$1");
}

function escapeString(value) {
    return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n");
}

function point(payload, timestamp) {
    const tags = ["device_id", "unit_id", "sample_id", "data_origin", "phase"]
        .map(key => `${key}=${escapeTag(payload[key])}`).join(",");
    const fields = [
        `cycle_no=${payload.cycle_no}i`,
        `message_id="${escapeString(payload.message_id)}"`,
        `schema_version="${escapeString(payload.schema_version)}"`
    ];
    if (payload.label !== undefined && payload.label !== null) {
        fields.push(`label="${escapeString(payload.label)}"`);
    }
    for (const channel of CHANNELS) {
        if (typeof payload[channel] === "number") fields.push(`${channel}=${payload[channel]}`);
    }
    for (const field of OPTIONAL_NUMBERS) {
        if (typeof payload[field] === "number") fields.push(`${field}=${payload[field]}`);
    }
    if (payload.adc_counts && typeof payload.adc_counts === "object") {
        for (const channel of CHANNELS) {
            const count = payload.adc_counts[channel];
            if (Number.isSafeInteger(count)) fields.push(`adc_${channel}=${count}i`);
        }
    }
    return `sensor_telemetry,${tags} ${fields.join(",")} ${timestamp.epochNanos}`;
}

function ledgerKey(deviceId, messageId) {
    return "ledger:" + crypto.createHash("sha256")
        .update(deviceId + "\u0000" + messageId).digest("hex");
}

function releaseNext(context, node) {
    const queue = context.get("queue", STORE) || [];
    if (queue.length === 0) {
        context.set("busy", false, STORE);
        return null;
    }
    const next = queue.shift();
    context.set("queue", queue, STORE);
    context.set("busy", false, STORE);
    return next;
}

function gate(msg, context, node, env) {
    if (msg && msg._coffeeNoseCompletion === true) {
        const stateKey = msg._ledgerKey;
        const prior = context.get(stateKey, STORE);
        if (msg._writeSucceeded && prior && prior.hash === msg._payloadHash) {
            prior.state = "committed";
            prior.committed_at = new Date().toISOString();
            context.set(stateKey, prior, STORE);
            diagnostic(context, node, "accepted", "influx_write_succeeded", msg._sourcePayload);
        } else {
            context.set(stateKey, undefined, STORE);
            const status = Number(msg.statusCode);
            const reason = Number.isFinite(status) ? `influx_http_${status}` : "influx_transport_error";
            diagnostic(context, node, "write_failure", reason, msg._sourcePayload);
        }
        const next = releaseNext(context, node);
        return next ? gate(next, context, node, env) : null;
    }

    const checked = validate(msg);
    if (checked.error) {
        diagnostic(context, node, "invalid", checked.error, checked.payload);
        return null;
    }
    const payload = checked.payload;
    const key = ledgerKey(payload.device_id, payload.message_id);
    const hash = crypto.createHash("sha256").update(canonical(payload)).digest("hex");
    if (context.get("busy", STORE)) {
        const queue = context.get("queue", STORE) || [];
        if (queue.length >= MAX_QUEUE) {
            diagnostic(context, node, "queue_full", "bounded_queue_limit", payload);
            return null;
        }
        queue.push(msg);
        context.set("queue", queue, STORE);
        return null;
    }

    const prior = context.get(key, STORE);
    if (prior && prior.hash !== hash) {
        diagnostic(context, node, "conflict", "message_id_payload_changed", payload);
        return null;
    }
    if (prior && prior.state === "committed") {
        diagnostic(context, node, "duplicate", "identical_replay", payload);
        return null;
    }
    const ledger = context.keys(STORE).filter(item => item.startsWith("ledger:"));
    if (!prior && ledger.length >= MAX_LEDGER_ENTRIES) {
        diagnostic(context, node, "ledger_full", "manual_retention_review_required", payload);
        return null;
    }
    context.set(key, { hash, state: "pending", device_id: payload.device_id,
        message_id: payload.message_id }, STORE);
    context.set("busy", true, STORE);

    const line = point(payload, checked.timestamp);
    const token = env.get("INFLUXDB_TOKEN");
    const org = env.get("INFLUXDB_ORG");
    const bucket = env.get("INFLUXDB_BUCKET");
    if (!token || !org || !bucket) {
        context.set(key, undefined, STORE);
        context.set("busy", false, STORE);
        diagnostic(context, node, "write_failure", "influx_environment_unavailable", payload);
        return null;
    }
    msg.url = "http://influxdb:8086/api/v2/write?org=" +
        encodeURIComponent(org) + "&bucket=" + encodeURIComponent(bucket) + "&precision=ns";
    msg.payload = line;
    msg.headers = {
        Authorization: `Token ${token}`,
        "Content-Type": "text/plain; charset=utf-8"
    };
    msg._coffeeNoseCompletion = false;
    msg._ledgerKey = key;
    msg._payloadHash = hash;
    msg._sourcePayload = payload;
    return [msg];
}

function complete(msg) {
    const status = Number(msg.statusCode);
    msg._writeSucceeded = status >= 200 && status < 300 && !msg.error;
    msg._coffeeNoseCompletion = true;
    return msg;
}

function initialize(context, node, env) {
    const queue = context.get("queue", STORE) || [];
    context.set("queue", [], STORE);
    context.set("busy", false, STORE);
    for (const msg of queue) {
        const output = gate(msg, context, node, env);
        if (output) node.send(output);
    }
}

module.exports = {
    gate, complete, validate, point, canonical, initialize,
    status, statusComplete, validateStatus
};
