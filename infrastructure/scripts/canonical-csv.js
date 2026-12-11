"use strict";

const HEADER = [
  "timestamp_iso", "unit_id", "sample_id", "label", "cycle_no",
  "phase", "s1", "s2", "s3", "s4", "s5", "s6",
  "co2_ppm", "temp_c", "rh_pct", "data_origin", "message_id", "adc_counts",
];

const CHANNELS = ["s1", "s2", "s3", "s4", "s5", "s6"];
const FIELD_COLUMNS = [
  ...CHANNELS, "co2_ppm", "temp_c", "rh_pct", "cycle_no", "label",
  "message_id", ...CHANNELS.map((channel) => `adc_${channel}`),
];

function parseCsv(text) {
  const records = [];
  let row = [];
  let value = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        value += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        value += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(value);
      value = "";
    } else if (char === "\n") {
      row.push(value.replace(/\r$/, ""));
      if (row.some((cell) => cell !== "")) records.push(row);
      row = [];
      value = "";
    } else {
      value += char;
    }
  }
  if (quoted) throw new Error("Malformed CSV: unterminated quoted field");
  if (row.length || value) {
    row.push(value.replace(/\r$/, ""));
    if (row.some((cell) => cell !== "")) records.push(row);
  }
  return records;
}

function parseFluxCsv(text) {
  const records = parseCsv(text)
    .filter((record) => record.length && !record[0].startsWith("#"));
  if (!records.length) return [];

  const headers = records[0];
  if (!headers.includes("_time") || !headers.includes("unit_id")) {
    throw new Error("Flux result is missing canonical identity/time columns");
  }
  return records.slice(1)
    .filter((record) => record.length === headers.length)
    .map((record) => Object.fromEntries(headers.map((header, index) => [header, record[index]])));
}

function csvCell(value) {
  if (value === null || value === undefined) return "";
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function blankIfMissing(value) {
  return value === null || value === undefined ? "" : value;
}

function canonicalRecord(row) {
  const counts = Object.fromEntries(CHANNELS.map((channel) => [
    channel,
    row[`adc_${channel}`] === undefined || row[`adc_${channel}`] === ""
      ? null
      : Number(row[`adc_${channel}`]),
  ]));
  const hasCounts = CHANNELS.some((channel) => counts[channel] !== null);
  const values = [
    row._time,
    row.unit_id,
    row.sample_id,
    blankIfMissing(row.label),
    blankIfMissing(row.cycle_no),
    blankIfMissing(row.phase),
    ...CHANNELS.map((channel) => row[channel] === undefined ? "" : row[channel]),
    blankIfMissing(row.co2_ppm),
    blankIfMissing(row.temp_c),
    blankIfMissing(row.rh_pct),
    blankIfMissing(row.data_origin),
    blankIfMissing(row.message_id),
    hasCounts ? JSON.stringify(counts) : "",
  ];
  return values.map(csvCell).join(",");
}

function toCanonicalCsv(rows) {
  return [HEADER.join(","), ...rows.map(canonicalRecord)].join("\r\n") + "\r\n";
}

module.exports = { CHANNELS, FIELD_COLUMNS, HEADER, canonicalRecord, parseCsv, parseFluxCsv, toCanonicalCsv };
