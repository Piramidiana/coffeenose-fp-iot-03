export interface SampleEntry {
  id: string;
  savedAt: string;
  sampleName: string;
  coffee: string;
  condition: string;
  grindTime: string;
  storage: string;
  note: string;
  checklistDone: number;
  checklistTotal: number;
}

const STORAGE_KEY = "coffeenose.sampleLog";

export const SAMPLE_CSV_COLUMNS = [
  "saved_at",
  "sample_name",
  "coffee",
  "condition",
  "grind_time",
  "storage",
  "note",
  "procedure_done",
] as const;

/** Browser storage can be empty or blocked, so every access is guarded. */
export function loadSampleLog(): SampleEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SampleEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveSampleLog(entries: SampleEntry[]): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    return true;
  } catch {
    return false;
  }
}

function cell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

export function sampleLogToCsv(entries: SampleEntry[]): string {
  const lines = entries.map((entry) =>
    [
      entry.savedAt,
      entry.sampleName,
      entry.coffee,
      entry.condition,
      entry.grindTime,
      entry.storage,
      entry.note,
      `${entry.checklistDone}/${entry.checklistTotal}`,
    ]
      .map(cell)
      .join(","),
  );
  return [SAMPLE_CSV_COLUMNS.join(","), ...lines].join("\r\n") + "\r\n";
}

export function downloadSampleLogCsv(entries: SampleEntry[]): void {
  const blob = new Blob([sampleLogToCsv(entries)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "coffeenose-log-sampel.csv";
  link.click();
  URL.revokeObjectURL(url);
}
