import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import App from "./App";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("dashboard API states", () => {
  it("shows empty states and no prediction when the backend has no measurements", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [],
      }),
    );
    render(<App />);

    expect(await screen.findByText("Belum ada data sensor")).toBeInTheDocument();
    expect(screen.getByText("Riwayat masih kosong")).toBeInTheDocument();
    expect(screen.getAllByText("Belum tersedia")).toHaveLength(2);
  });

  it("renders API telemetry, channel volts, and SIMULATED origin distinctly", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [
          {
            schema_version: "1.0",
            timestamp_iso: new Date().toISOString(),
            unit_id: "SIMULATED-UNIT-01",
            sample_id: "sim-sample-1",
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
            data_origin: "SIMULATED",
            message_id: "sim-msg-1",
            adc_counts: null,
          },
        ],
      }),
    );
    render(<App />);

    expect((await screen.findAllByText("SIMULATED · data demo")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("SIMULATED").length).toBeGreaterThan(0);
    expect(screen.getAllByText("0.432 V").length).toBeGreaterThan(0);
    expect(screen.getAllByText("S2").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Belum tersedia").length).toBeGreaterThan(0);
    expect(screen.getByText("Data demo dari simulator software — bukan pembacaan sensor fisik.")).toBeInTheDocument();
  });

  it("filters chart and history by origin for the selected CSV export set", async () => {
    const device = {
      schema_version: "1.0",
      timestamp_iso: new Date().toISOString(),
      unit_id: "U1",
      sample_id: "device-sample",
      label: null,
      cycle_no: 1,
      phase: "SAMPLING",
      s1: 0.2,
      s2: null,
      s3: null,
      s4: null,
      s5: null,
      s6: null,
      co2_ppm: null,
      temp_c: null,
      rh_pct: null,
      data_origin: "DEVICE",
      message_id: "device-1",
      adc_counts: null,
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [
          device,
          { ...device, data_origin: "SIMULATED", message_id: "sim-1", sample_id: "demo" },
        ],
      }),
    );
    render(<App />);

    expect(await screen.findAllByText(/records/)).toBeDefined();
    expect(screen.getAllByRole("article").filter((node) => node.classList.contains("history-item"))).toHaveLength(2);
    fireEvent.change(screen.getByLabelText("Filter history by data origin"), {
      target: { value: "DEVICE" },
    });

    expect(screen.getAllByRole("article").filter((node) => node.classList.contains("history-item"))).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Export CSV (1)" })).toBeEnabled();
    expect(screen.queryByText("demo")).not.toBeInTheDocument();
  });

  it("renders an API error state", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Backend API error (503)")));
    render(<App />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Backend tidak dapat dihubungi.");
  });
});
