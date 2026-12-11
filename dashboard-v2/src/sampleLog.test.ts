import { beforeEach, describe, expect, it } from "vitest";
import { loadSampleLog, sampleLogToCsv, saveSampleLog, type SampleEntry } from "./sampleLog";

const entry: SampleEntry = {
  id: "1",
  savedAt: "2026-12-11T05:00:00.000Z",
  sampleName: "FRESH-U1-01",
  coffee: 'Tuku, "house" blend',
  condition: "FRESH",
  grindTime: "2026-12-11T11:50",
  storage: "Wadah tertutup",
  note: "",
  checklistDone: 3,
  checklistTotal: 4,
};

beforeEach(() => window.localStorage.clear());

describe("sample log", () => {
  it("saves and loads entries", () => {
    expect(loadSampleLog()).toEqual([]);
    expect(saveSampleLog([entry])).toBe(true);
    expect(loadSampleLog()).toEqual([entry]);
  });

  it("ignores broken stored data", () => {
    window.localStorage.setItem("coffeenose.sampleLog", "{not json");
    expect(loadSampleLog()).toEqual([]);
  });

  it("writes CSV with quoted cells and the procedure count", () => {
    const csv = sampleLogToCsv([entry]);
    const [header, line] = csv.split("\r\n");
    expect(header).toBe("saved_at,sample_name,coffee,condition,grind_time,storage,note,procedure_done");
    expect(line).toContain('"Tuku, ""house"" blend"');
    expect(line.endsWith("3/4")).toBe(true);
  });
});
