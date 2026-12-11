"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { FIELD_COLUMNS, parseFluxCsv, toCanonicalCsv } = require("./canonical-csv");

function readEnv(file) {
  const result = {};
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/);
    if (match) result[match[1]] = match[2];
  }
  return result;
}

function arg(name) {
  const index = process.argv.indexOf(`--${name}`);
  return index < 0 ? undefined : process.argv[index + 1];
}

function fluxQuote(value) {
  return JSON.stringify(value);
}

async function main() {
  const envPath = path.resolve(arg("env") || path.join(__dirname, "..", ".env"));
  const env = readEnv(envPath);
  const start = arg("start");
  const stop = arg("stop");
  const sample = arg("sample");
  const origin = arg("origin") || "SIMULATED";
  const output = arg("out");
  const minimum = Number(arg("min-rows") || 0);
  if (!start || !stop || !sample || !output) {
    throw new Error("Usage: export-canonical-csv.js --start <UTC> --stop <UTC> --sample <id> --out <file> [--origin SIMULATED|DEVICE] [--min-rows N]");
  }
  for (const value of [start, stop]) {
    if (Number.isNaN(Date.parse(value)) || !/(Z|[+-]\d\d:\d\d)$/.test(value)) {
      throw new Error("Start/stop must be timezone-qualified ISO-8601 timestamps");
    }
  }
  if (!["DEVICE", "SIMULATED"].includes(origin)) throw new Error("Invalid origin filter");
  const { INFLUXDB_GRAFANA_TOKEN: token, INFLUXDB_ORG: org, INFLUXDB_BUCKET: bucket } = env;
  if (!token || !org || !bucket || token === "CHANGE_ME") {
    throw new Error("Missing local InfluxDB read configuration in the ignored env file");
  }

  const fields = FIELD_COLUMNS
    .map((field) => `r._field == ${fluxQuote(field)}`)
    .join(" or ");
  const flux = `from(bucket: ${fluxQuote(bucket)})
  |> range(start: time(v: ${fluxQuote(start)}), stop: time(v: ${fluxQuote(stop)}))
  |> filter(fn: (r) => r._measurement == "sensor_telemetry")
  |> filter(fn: (r) => r.sample_id == ${fluxQuote(sample)} and r.data_origin == ${fluxQuote(origin)})
  |> filter(fn: (r) => (${fields}))
  |> map(fn: (r) => ({r with _value: string(v: r._value)}))
  |> group()
  |> pivot(rowKey: ["_time", "device_id", "unit_id", "sample_id", "data_origin", "phase"], columnKey: ["_field"], valueColumn: "_value")
  |> sort(columns: ["_time"])`;

  const response = await fetch(`http://127.0.0.1:8086/api/v2/query?org=${encodeURIComponent(org)}`, {
    method: "POST",
    headers: {
      Authorization: `Token ${token}`,
      Accept: "application/csv",
      "Content-Type": "application/vnd.flux",
    },
    body: flux,
  });
  if (!response.ok) throw new Error(`InfluxDB query failed with HTTP ${response.status}`);
  const rows = parseFluxCsv(await response.text());
  if (rows.length < minimum) {
    throw new Error(`Selected export has ${rows.length} rows; minimum ${minimum} was required`);
  }
  const csv = toCanonicalCsv(rows);
  fs.writeFileSync(path.resolve(output), csv, { encoding: "utf8", flag: "wx" });
  process.stdout.write(`csv_rows=${rows.length}\nheader_columns=${18}\noutput=${path.resolve(output)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
