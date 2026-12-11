"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { HEADER, parseCsv, parseFluxCsv, toCanonicalCsv } = require("./canonical-csv");

test("exports canonical CSV v1 header order exactly", () => {
  assert.equal(
    HEADER.join(","),
    "timestamp_iso,unit_id,sample_id,label,cycle_no,phase,s1,s2,s3,s4,s5,s6,co2_ppm,temp_c,rh_pct,data_origin,message_id,adc_counts",
  );
});

test("preserves zero, blank nulls, volts, origin, and count JSON", () => {
  const csv = toCanonicalCsv([{
    _time: "2026-12-11T00:00:00.000000001Z",
    unit_id: "simulated-device",
    sample_id: "sample,one",
    label: "",
    cycle_no: "1",
    phase: "SAMPLING",
    s1: "0",
    s2: undefined,
    s3: "0.234",
    data_origin: "SIMULATED",
    message_id: "msg-1",
    adc_s1: "0",
    adc_s3: "234",
  }]);
  const lines = csv.trimEnd().split("\r\n");
  assert.equal(lines[0], HEADER.join(","));
  assert.equal(lines.length, 2);
  assert.match(lines[1], /,0,,0\.234,/);
  const parsed = parseCsv(csv);
  assert.equal(parsed[1][6], "0");
  assert.equal(parsed[1][7], "");
  assert.equal(parsed[1][15], "SIMULATED");
  assert.deepEqual(JSON.parse(parsed[1][17]), {
    s1: 0, s2: null, s3: 234, s4: null, s5: null, s6: null,
  });
  assert.match(lines[1], /"sample,one"/);
});

test("parses Flux annotations and quoted cells without fabricating rows", () => {
  const input = [
    "#datatype,string,long,dateTime:RFC3339,string,string,string,string",
    ",result,table,_time,unit_id,sample_id,data_origin,message_id",
    ",_result,0,2026-12-11T00:00:00Z,unit-1,\"sample,one\",SIMULATED,\"id-1\"",
  ].join("\r\n");
  const rows = parseFluxCsv(input);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].sample_id, "sample,one");
  assert.equal(rows[0].message_id, "id-1");
});

test("rejects malformed quoted input", () => {
  assert.throws(() => parseFluxCsv(',_time,unit_id\n,"unterminated,unit'), /unterminated/);
});
