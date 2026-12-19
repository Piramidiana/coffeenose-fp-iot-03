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

  it("lists the six sensors with names and says when there is not enough data for a trend", async () => {
    stubRows([measurement()]);
    render(<App />);
    await screen.findByText("0.432 V");

    const list = within(screen.getByRole("region", { name: "Pembacaan sensor gas" }));
    expect(list.getByText("S1 · MQ-135")).toBeInTheDocument();
    expect(list.getByText("S6 · MQ-8")).toBeInTheDocument();
    expect(list.getByText("Data belum cukup untuk menilai tren pembacaan.")).toBeInTheDocument();
    expect(list.getAllByText("—").length).toBe(3);
  });

  it("does not invent a freshness index before a model is connected", async () => {
    stubRows([measurement()]);
    render(<App />);
    await screen.findByText("0.432 V");
    expect(screen.getByRole("img", { name: "Indeks kesegaran belum tersedia" })).toBeInTheDocument();
    expect(screen.getByText(/Model prediksi \(PCA \+ SVM\) belum terhubung/)).toBeInTheDocument();
  });

  it("switches the chart range between 10 minutes and 1 hour", async () => {
    stubRows([measurement()]);
    render(<App />);
    await screen.findByText("0.432 V");

    expect(screen.getByRole("button", { name: "10 menit" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/Rata-rata per 5 detik/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "1 jam" }));
    expect(screen.getByRole("button", { name: "1 jam" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/Rata-rata per 30 detik/)).toBeInTheDocument();
  });

  it("jumps to the other pages from the buttons on Ringkasan", async () => {
    stubRows([measurement()]);
    render(<App />);
    await screen.findByText("0.432 V");
    fireEvent.click(screen.getByRole("button", { name: "Lihat Pengukuran" }));
    expect(screen.getByText("Pengukuran sedang berlangsung")).toBeInTheDocument();
    openTab("Ringkasan");
    fireEvent.click(screen.getByRole("button", { name: "Lihat Riwayat" }));
    expect(screen.getByRole("heading", { name: "Riwayat Pengukuran" })).toBeInTheDocument();
  });

  it("filters by data origin and updates the CSV count (on Riwayat)", async () => {
    stubRows([
      measurement(),
      measurement({ data_origin: "SIMULATED", message_id: "sim-1", timestamp_iso: new Date(Date.now() - 1000).toISOString() }),
    ]);
    render(<App />);
    await screen.findByText("0.432 V");
    openTab("Riwayat");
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

  it("sends selected coffee type, run number, and sample_id when starting sampling", async () => {
    const fetchMock = vi.fn().mockImplementation(async (input: string) => {
      if (input.includes("/api/v1/sampling/start")) {
        return { ok: true, status: 202, json: async () => ({ status: "started" }) };
      }
      return { ok: true, json: async () => [measurement({ phase: "IDLE" })] };
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);
    await screen.findByText("Alat sedang mengirim data.");
    openTab("Pengukuran");

    fireEvent.change(screen.getByLabelText("Tipe kopi"), { target: { value: "AGING" } });
    fireEvent.change(screen.getByLabelText("Percobaan ke"), { target: { value: "3" } });
    const idInput = screen.getByLabelText("ID sampel dikirim") as HTMLInputElement;
    expect(idInput.value).toMatch(/^AGING-U1-\d{8}-03$/);

    fireEvent.click(screen.getByRole("button", { name: "Mulai sampling" }));
    expect(await screen.findByText(new RegExp(`Perintah terkirim \\(${idInput.value} · AGING\\)`))).toBeInTheDocument();

    const startCall = fetchMock.mock.calls.find(([url]) => String(url).includes("/api/v1/sampling/start"));
    expect(startCall).toBeDefined();
    expect(JSON.parse(String((startCall?.[1] as RequestInit).body))).toEqual({
      sample_id: idInput.value,
      label: "AGING",
    });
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

function logEntry(index: number, condition: string, name: string) {
  return {
    id: `id-${index}`,
    savedAt: new Date(2026, 11, 14, 10, index).toISOString(),
    sampleName: name,
    coffee: "Tuku",
    condition,
    grindTime: "",
    storage: "Wadah tertutup",
    note: "",
    checklistDone: 4,
    checklistTotal: 4,
  };
}

describe("Riwayat", () => {
  it("switches the averaging interval between 1, 5 and 10 minutes", async () => {
    stubRows([measurement()]);
    render(<App />);
    await screen.findByText("0.432 V");
    openTab("Riwayat");

    expect(screen.getByRole("button", { name: "1 menit" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "5 menit" }));
    expect(screen.getByRole("button", { name: "5 menit" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "10 menit" }));
    expect(screen.getByRole("button", { name: "10 menit" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Detik (mentah)" }));
    expect(screen.getByRole("button", { name: "Detik (mentah)" })).toHaveAttribute("aria-pressed", "true");
  });

  it("counts the saved samples per condition and pages the log 8 at a time", async () => {
    const entries = Array.from({ length: 10 }, (_, i) =>
      logEntry(i, i < 5 ? "FRESH" : i < 8 ? "AGING" : "STALE", `Sampel-${i + 1}`),
    );
    window.localStorage.setItem("coffeenose.sampleLog", JSON.stringify(entries));
    stubRows([measurement()]);
    render(<App />);
    await screen.findByText("0.432 V");
    openTab("Riwayat");

    const summary = within(screen.getByRole("region", { name: "Ringkasan sampel" }));
    expect(summary.getByText("Total sampel").nextElementSibling).toHaveTextContent("10");
    expect(summary.getByText("FRESH").nextElementSibling).toHaveTextContent("5");
    expect(summary.getByText("AGING").nextElementSibling).toHaveTextContent("3");
    expect(summary.getByText("STALE").nextElementSibling).toHaveTextContent("2");

    const log = within(screen.getByRole("region", { name: "Log sampel" }));
    expect(log.getByText("Menampilkan 1–8 dari 10 sampel")).toBeInTheDocument();
    fireEvent.click(log.getByRole("button", { name: "Halaman berikutnya" }));
    expect(log.getByText("Menampilkan 9–10 dari 10 sampel")).toBeInTheDocument();
  });

  it("searches and filters the sample log, and shows the details of the picked row", async () => {
    const entries = [
      logEntry(1, "FRESH", "Pagi-A"),
      logEntry(2, "STALE", "Siang-B"),
      logEntry(3, "AGING", "Sore-C"),
    ];
    window.localStorage.setItem("coffeenose.sampleLog", JSON.stringify(entries));
    stubRows([measurement()]);
    render(<App />);
    await screen.findByText("0.432 V");
    openTab("Riwayat");

    const log = within(screen.getByRole("region", { name: "Log sampel" }));
    fireEvent.click(log.getByRole("button", { name: "STALE" }));
    expect(log.getByText("Siang-B")).toBeInTheDocument();
    expect(log.queryByText("Pagi-A")).not.toBeInTheDocument();

    fireEvent.click(log.getByRole("button", { name: "Semua" }));
    fireEvent.change(log.getByLabelText("Cari sampel"), { target: { value: "sore" } });
    expect(log.getByText("Sore-C")).toBeInTheDocument();
    expect(log.queryByText("Siang-B")).not.toBeInTheDocument();

    fireEvent.click(log.getByText("Sore-C"));
    const detail = within(screen.getByRole("region", { name: "Detail sampel terpilih" }));
    expect(detail.getByRole("heading", { name: "Sore-C" })).toBeInTheDocument();
    expect(detail.getByText("4 dari 4")).toBeInTheDocument();

    fireEvent.change(log.getByLabelText("Cari sampel"), { target: { value: "tidak-ada" } });
    expect(log.getByText("Tidak ada sampel yang cocok")).toBeInTheDocument();
  });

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
    expect(sensors.getByText("ADS1115 0x48 · A0")).toBeInTheDocument();
    expect(sensors.getByText("ADS1115 0x49 · A1")).toBeInTheDocument();
    expect(sensors.getAllByText("Lengkap").length).toBe(3);
    expect(sensors.getAllByText("Tidak ada pembacaan, cek kabel dan sensor").length).toBe(3);
  });
});
