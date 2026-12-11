import { INTERVAL_OPTIONS } from "./aggregate";
import { downloadMeasurementsCsv } from "./csv";
import type { Origin, ViewData } from "./viewTypes";

export function Controls({ data }: { data: ViewData }) {
  return (
    <section className="controls" aria-label="Pengaturan tampilan">
      <div className="control">
        <span className="control-label">Rata-rata tiap</span>
        <div className="segmented">
          {INTERVAL_OPTIONS.map((option) => (
            <button
              key={option.seconds}
              className={`seg ${data.intervalSeconds === option.seconds ? "seg-on" : ""}`}
              aria-pressed={data.intervalSeconds === option.seconds}
              onClick={() => data.setIntervalSeconds(option.seconds)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
      <label className="control">
        <span className="control-label">Sumber data</span>
        <select
          aria-label="Sumber data"
          value={data.origin}
          onChange={(event) => data.setOrigin(event.target.value as Origin)}
        >
          <option value="ALL">Semua</option>
          <option value="DEVICE">DEVICE (alat asli)</option>
          <option value="SIMULATED">SIMULATED (demo)</option>
        </select>
      </label>
      <button
        className="btn btn-main"
        onClick={() => downloadMeasurementsCsv(data.shownRows)}
        disabled={data.shownRows.length === 0}
      >
        Unduh CSV ({data.shownRows.length})
      </button>
    </section>
  );
}
