import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import App from "./App";

beforeEach(() => {
  window.localStorage.clear();
  window.location.hash = "";
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function measurement(overrides: Record<string, unknown> = {}) {
  return {
    schema_version: "1.0",
    timestamp_iso: new Date().toISOString(),
    unit_id: "U1",
    sample_id: "sample-1",
    label: null,
    cycle_no: 1,
    phase: "SAMPLING",
    s1: 0.432,
    s2: null,
    s3: 0.7,
    s4: null,
    s5: 1.1,
    s6: null,
    co2_ppm: null,
    temp_c: null,
    rh_pct: null,
    data_origin: "DEVICE",
    message_id: "msg-1",
    adc_counts: null,
    ...overrides,
  };
}

function stubRows(rows: unknown[]) {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => rows }));
}

function openTab(name: string) {
  fireEvent.click(within(screen.getByRole("navigation", { name: "Halaman" })).getByRole("button", { name }));
}

describe("Ringkasan", () => {
  it("shows empty states when the backend has no measurements", async () => {
    stubRows([]);
    render(<App />);
    expect(await screen.findByText("Belum ada data sensor")).toBeInTheDocument();
    expect(screen.getByText("Belum ada pengukuran")).toBeInTheDocument();
  });

  it("shows the latest volts and marks SIMULATED data clearly", async () => {
    stubRows([measurement({ data_origin: "SIMULATED" })]);
    render(<App />);
    expect(
      await screen.findByText("Data demo dari simulator software — bukan pembacaan sensor fisik."),
    ).toBeInTheDocument();
    expect(screen.getAllByText("SIMULATED").length).toBeGreaterThan(0);
    expect(screen.getByText("0.432 V")).toBeInTheDocument();
  });

  it("switches the averaging interval between 1, 5 and 10 minutes", async () => {
    stubRows([measurement()]);
    render(<App />);
    await screen.findByText("0.432 V");

    expect(screen.getByRole("button", { name: "1 menit" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "5 menit" }));
    expect(screen.getByText("Rata-rata per 5 menit")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "10 menit" }));
    expect(screen.getByText("Rata-rata per 10 menit")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Detik (mentah)" }));
    expect(screen.getByText("Setiap detik, data mentah")).toBeInTheDocument();
  });

  it("filters by data origin and updates the CSV count", async () => {
    stubRows([
      measurement(),
      measurement({ data_origin: "SIMULATED", message_id: "sim-1", timestamp_iso: new Date(Date.now() - 1000).toISOString() }),
    ]);
    render(<App />);
    expect(await screen.findByRole("button", { name: "Unduh CSV (2)" })).toBeEnabled();
    fireEvent.change(screen.getByLabelText("Sumber data"), { target: { value: "DEVICE" } });
    expect(screen.getByRole("button", { name: "Unduh CSV (1)" })).toBeEnabled();
  });

  it("renders an API error state", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Backend API error (503)")));
    render(<App />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Backend tidak dapat dihubungi.");
  });
});

describe("Pengukuran", () => {
  it("shows the three phases with the running one, a countdown and live sensor cards", async () => {
    stubRows([measurement({ phase: "SAMPLING" })]);
    render(<App />);
    await screen.findByText("0.432 V");
    openTab("Pengukuran");

    expect(screen.getByText("Pengukuran sedang berlangsung")).toBeInTheDocument();
    expect(screen.getByText("Tahap 2 dari 3")).toBeInTheDocument();
    expect(screen.getByText("1. Baseline")).toBeInTheDocument();
    expect(screen.getByText("2. Pengambilan uap")).toBeInTheDocument();
    expect(screen.getByText("3. Pembersihan")).toBeInTheDocument();
    expect(screen.getByText("Selesai")).toBeInTheDocument();
    expect(screen.getByText(/^Berjalan · \d+ dari 60 detik$/)).toBeInTheDocument();
    expect(screen.getByText("Menunggu")).toBeInTheDocument();
    expect(screen.getByLabelText("Sisa waktu tahap ini")).toHaveTextContent(/^\d\d:\d\d$/);

    const live = within(screen.getByRole("region", { name: "Pembacaan langsung" }));
    expect(live.getByText("0.432 V")).toBeInTheDocument();
    expect(live.getByText("S6 · MQ-8")).toBeInTheDocument();
  });

  it("says so when the device is not measuring", async () => {
    stubRows([measurement({ phase: "IDLE" })]);
    render(<App />);
    await screen.findByText("0.432 V");
    openTab("Pengukuran");
    expect(screen.getByText("Alat menunggu sampel")).toBeInTheDocument();
    expect(screen.getByLabelText("Sisa waktu tahap ini")).toHaveTextContent("--:--");
  });

  it("saves the sample details to the log and lists them in Riwayat", async () => {
    stubRows([measurement()]);
    render(<App />);
    await screen.findByText("0.432 V");
    openTab("Pengukuran");

    fireEvent.click(screen.getByRole("button", { name: "Simpan ke log sampel" }));
    expect(screen.getByText("Isi nama sampel dulu.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Nama sampel"), { target: { value: "FRESH-U1-01" } });
    fireEvent.change(screen.getByLabelText("Merek / jenis kopi"), { target: { value: "Tuku" } });
    fireEvent.click(screen.getByLabelText("Ruang sensor tertutup rapat"));
    fireEvent.click(screen.getByRole("button", { name: "Simpan ke log sampel" }));
    expect(screen.getByText("Tersimpan di log sampel (di browser ini).")).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem("coffeenose.sampleLog") ?? "[]")).toHaveLength(1);

    openTab("Riwayat");
    const log = within(screen.getByRole("region", { name: "Log sampel" }));
    expect(log.getByText("FRESH-U1-01")).toBeInTheDocument();
    expect(log.getByText("Tuku")).toBeInTheDocument();
    expect(log.getByText("1/4")).toBeInTheDocument();
    expect(log.getByRole("button", { name: "Unduh log sampel (1)" })).toBeEnabled();
  });
});

describe("Riwayat", () => {
  it("shows a table per sensor with average, min, max and count", async () => {
    stubRows([measurement()]);
    render(<App />);
    await screen.findByText("0.432 V");
    openTab("Riwayat");

    const all = within(screen.getByRole("region", { name: "Tabel data" }));
    expect(all.getByRole("columnheader", { name: "S6 · MQ-8 (V)" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "S1 · MQ-135" }));
    const table = within(screen.getByRole("region", { name: "Tabel data" }));
    for (const name of ["Rata-rata (V)", "Min (V)", "Maks (V)", "Jumlah data"]) {
      expect(table.getByRole("columnheader", { name })).toBeInTheDocument();
    }
    expect(table.getAllByText("0.432").length).toBeGreaterThanOrEqual(3);

    fireEvent.click(screen.getByRole("button", { name: "Detik (mentah)" }));
    expect(
      within(screen.getByRole("region", { name: "Tabel data" })).getByRole("columnheader", { name: "Nilai S1 · MQ-135 (V)" }),
    ).toBeInTheDocument();
  });
});

describe("Perangkat", () => {
  it("shows the device status and which sensors have readings", async () => {
    stubRows([measurement()]);
    render(<App />);
    await screen.findByText("0.432 V");
    openTab("Perangkat");

    const status = within(screen.getByRole("region", { name: "Status perangkat" }));
    expect(status.getByText("U1")).toBeInTheDocument();
    expect(status.getAllByText("Terhubung").length).toBeGreaterThan(0);

    const sensors = within(screen.getByRole("region", { name: "Kelengkapan sensor" }));
    expect(sensors.getAllByText("Lengkap").length).toBe(3);
    expect(sensors.getAllByText("Tidak ada pembacaan, cek kabel dan sensor").length).toBe(3);
  });
});
