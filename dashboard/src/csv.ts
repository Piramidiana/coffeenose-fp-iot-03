import type { Measurement } from "./types";

export const CSV_COLUMNS = [
  "timestamp_iso",
  "unit_id",
  "sample_id",
  "label",
  "cycle_no",
  "phase",
  "s1",
  "s2",
  "s3",
  "s4",
  "s5",
  "s6",
  "co2_ppm",
  "temp_c",
  "rh_pct",
  "data_origin",
  "message_id",
  "adc_counts",
] as const;

function escapeCsvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

export function measurementsToCsv(measurements: Measurement[]): string {
  const rows = measurements.map((measurement) =>
    CSV_COLUMNS.map((column) => {
      const value = measurement[column];
      if (value === null || value === undefined) return "";
      return escapeCsvCell(
        column === "adc_counts" ? JSON.stringify(value) : String(value),
      );
    }).join(","),
  );

  return [CSV_COLUMNS.join(","), ...rows].join("\r\n") + "\r\n";
}

export function downloadMeasurementsCsv(measurements: Measurement[]): void {
  const blob = new Blob([measurementsToCsv(measurements)], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "coffeenose-measurements.csv";
  link.click();
  URL.revokeObjectURL(url);
}
