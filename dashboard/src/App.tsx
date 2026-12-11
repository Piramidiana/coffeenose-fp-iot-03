import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fetchMeasurements } from "./api";
import { downloadMeasurementsCsv } from "./csv";
import { CHANNELS, type Channel, type Measurement } from "./types";

const CHANNEL_COLORS = ["#4c7656", "#cb8f47", "#537f9f", "#a75f4f", "#8872a5", "#6c8581"];
const ACTIVE_PHASES = new Set(["BASELINE", "SAMPLING", "RECOVERY"]);
const ONLINE_WINDOW_MS = 60_000;

function formatTime(timestamp: string | null): string {
  if (!timestamp) return "Belum tersedia";
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime())
    ? "Timestamp tidak valid"
    : new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium",
        timeStyle: "medium",
      }).format(date);
}

function formatVoltage(value: number | null): string {
  return value === null ? "—" : `${value.toFixed(3)} V`;
}

function originLabel(origin: Measurement["data_origin"]): string {
  return origin === "SIMULATED" ? "SIMULATED · data demo" : "DEVICE";
}

export default function App() {
  const [measurements, setMeasurements] = useState<Measurement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [originFilter, setOriginFilter] = useState<"ALL" | Measurement["data_origin"]>("ALL");

  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      const rows = await fetchMeasurements(signal);
      setMeasurements(rows);
      setError(null);
      setLastRefresh(new Date());
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      setError(cause instanceof Error ? cause.message : "Tidak dapat memuat data");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    const timer = window.setInterval(() => void refresh(), 5_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [refresh]);

  const displayedMeasurements = useMemo(
    () =>
      originFilter === "ALL"
        ? measurements
        : measurements.filter((measurement) => measurement.data_origin === originFilter),
    [measurements, originFilter],
  );
  const latest = displayedMeasurements[0] ?? null;
  const isOnline =
    latest !== null &&
    Date.now() - new Date(latest.timestamp_iso).getTime() <= ONLINE_WINDOW_MS;
  const statusText = latest
    ? ACTIVE_PHASES.has(latest.phase)
      ? "Pengukuran berlangsung"
      : latest.phase === "ERROR"
        ? "Perangkat melaporkan error"
        : "Tidak ada siklus aktif"
    : "Belum ada pengukuran";

  const chartData = useMemo(
    () =>
      [...displayedMeasurements]
        .reverse()
        .map((measurement) => ({
          timestamp: new Date(measurement.timestamp_iso).toLocaleTimeString(
            "id-ID",
            { hour: "2-digit", minute: "2-digit", second: "2-digit" },
          ),
          ...Object.fromEntries(
            CHANNELS.map((channel) => [channel, measurement[channel]]),
          ),
        })),
    [displayedMeasurements],
  );
  const hasChartValues = displayedMeasurements.some((measurement) =>
    CHANNELS.some((channel) => measurement[channel] !== null),
  );

  return (
    <main className="page-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="CoffeeNose overview">
          <span className="brand-mark" aria-hidden="true">CN</span>
          <span>
            <strong>CoffeeNose</strong>
            <small>Telemetry workspace</small>
          </span>
        </a>
        <div className="topbar-meta">
          <span className="live-dot" aria-hidden="true" />
          <span>LOCAL API</span>
          <button className="refresh-button" onClick={() => void refresh()}>
            Refresh
          </button>
        </div>
      </header>

      <section className="intro">
        <div>
          <p className="eyebrow">MONITORING · PROTOTYPE</p>
          <h1>Device overview</h1>
          <p className="intro-copy">
            Telemetry dan siklus pengukuran CoffeeNose dari backend lokal.
          </p>
        </div>
        <div className="updated-at" aria-live="polite">
          <span>PEMBARUAN TERAKHIR</span>
          <strong>{lastRefresh ? formatTime(lastRefresh.toISOString()) : "—"}</strong>
        </div>
      </section>

      {error && (
        <div className="notice notice-error" role="alert">
          <strong>Backend tidak dapat dihubungi.</strong> {error}
          <span>Pastikan backend berjalan di URL yang dikonfigurasi.</span>
        </div>
      )}

      <section className="overview-grid" aria-label="Ringkasan perangkat">
        <article className="summary-card device-card">
          <div className="card-heading">
            <span className="card-icon">01</span>
            <span className="eyebrow">DEVICE</span>
          </div>
          <strong className="card-main-value">{latest?.unit_id ?? "—"}</strong>
          <div className="card-foot">
            <span className={`status-pill ${isOnline ? "is-online" : "is-offline"}`}>
              <span className="status-dot" />
              {isOnline ? "Online · inferred" : "Offline / no recent data"}
            </span>
          </div>
          <p className="fine-print">Status disimpulkan dari telemetry ≤ 60 detik.</p>
        </article>

        <article className="summary-card">
          <div className="card-heading">
            <span className="card-icon">02</span>
            <span className="eyebrow">MEASUREMENT</span>
          </div>
          <strong className="card-main-value card-main-small">
            {loading && !latest ? "Memuat…" : statusText}
          </strong>
          <div className="card-foot">
            <span className={`phase-pill phase-${latest?.phase?.toLowerCase() ?? "none"}`}>
              {latest?.phase ?? "NO DATA"}
            </span>
            <span className="muted">Cycle {latest?.cycle_no ?? "—"}</span>
          </div>
        </article>

        <article className="summary-card">
          <div className="card-heading">
            <span className="card-icon">03</span>
            <span className="eyebrow">LAST MEASUREMENT</span>
          </div>
          <strong className="card-main-value card-main-small">
            {formatTime(latest?.timestamp_iso ?? null)}
          </strong>
          <div className="card-foot">
            {latest ? (
              <OriginBadge origin={latest.data_origin} />
            ) : (
              <span className="muted">Origin belum tersedia</span>
            )}
          </div>
        </article>

        <article className="summary-card prediction-card">
          <div className="card-heading">
            <span className="card-icon">04</span>
            <span className="eyebrow">CLASSIFICATION</span>
          </div>
          <strong className="card-main-value card-main-small">Belum tersedia</strong>
          <p className="fine-print">
            Menunggu integrasi model dari anggota ML. Tidak ada prediksi ditampilkan.
          </p>
        </article>
      </section>

      {latest?.data_origin === "SIMULATED" && (
        <div className="notice notice-simulated" role="status">
          <span className="simulated-tag">SIMULATED</span>
          Data demo dari simulator software — bukan pembacaan sensor fisik.
        </div>
      )}

      <section className="content-grid">
        <article className="panel chart-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">LIVE CHANNELS</p>
              <h2>Sensor response</h2>
              <p className="panel-subtitle">Raw channel voltage · Volt</p>
            </div>
          <span className="panel-count">{displayedMeasurements.length} records</span>
          </div>
          {loading && measurements.length === 0 ? (
            <EmptyState title="Memuat telemetry" detail="Mengambil data dari backend…" />
          ) : !hasChartValues ? (
            <EmptyState
              title="Belum ada data sensor"
              detail="Kirim telemetry melalui backend untuk mengisi grafik."
            />
          ) : (
            <div className="chart-wrap" role="img" aria-label="Grafik tegangan sensor S1 sampai S6 dalam Volt">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 12, right: 12, left: -14, bottom: 0 }}>
                  <CartesianGrid stroke="#e8ebe4" strokeDasharray="3 5" vertical={false} />
                  <XAxis dataKey="timestamp" tickLine={false} axisLine={false} tick={{ fill: "#7b837a", fontSize: 11 }} minTickGap={28} />
                  <YAxis tickLine={false} axisLine={false} tick={{ fill: "#7b837a", fontSize: 11 }} unit=" V" width={54} />
                  <Tooltip
                    formatter={(value) => [typeof value === "number" ? `${value.toFixed(3)} V` : "—", ""]}
                    contentStyle={{ borderRadius: 10, borderColor: "#e3e8df" }}
                  />
                  <Legend />
                  {CHANNELS.map((channel, index) => (
                    <Line
                      key={channel}
                      type="monotone"
                      dataKey={channel}
                      name={channel.toUpperCase()}
                      stroke={CHANNEL_COLORS[index]}
                      strokeWidth={2}
                      dot={false}
                      connectNulls={false}
                      activeDot={{ r: 4 }}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="channel-legend" aria-label="Kanal dan satuan">
            {CHANNELS.map((channel, index) => (
              <span key={channel}>
                <i style={{ backgroundColor: CHANNEL_COLORS[index] }} />
                {channel.toUpperCase()} <small>V</small>
              </span>
            ))}
          </div>
        </article>

        <article className="panel latest-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">LATEST SAMPLE</p>
              <h2>Latest values</h2>
            </div>
            {latest && <OriginBadge origin={latest.data_origin} />}
          </div>
          {!latest ? (
            <EmptyState title="Belum ada pengukuran" detail="Nilai kanal akan muncul setelah telemetry diterima." />
          ) : (
            <>
              <p className="sample-meta">
                {latest.sample_id} <span>·</span> Cycle {latest.cycle_no}
              </p>
              <div className="channel-values">
                {CHANNELS.map((channel) => (
                  <ChannelValue key={channel} channel={channel} value={latest[channel]} />
                ))}
              </div>
              <p className="timestamp-note">Waktu: {formatTime(latest.timestamp_iso)}</p>
            </>
          )}
        </article>
      </section>

      <section className="panel history-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">RECENT ACTIVITY</p>
            <h2>Measurement history</h2>
          </div>
          <div className="history-controls">
            <label>
              <span className="sr-only">Filter history by data origin</span>
              <select
                aria-label="Filter history by data origin"
                value={originFilter}
                onChange={(event) =>
                  setOriginFilter(event.target.value as typeof originFilter)
                }
              >
                <option value="ALL">All origins</option>
                <option value="DEVICE">DEVICE</option>
                <option value="SIMULATED">SIMULATED</option>
              </select>
            </label>
            <button
              className="export-button"
              onClick={() => downloadMeasurementsCsv(displayedMeasurements)}
              disabled={displayedMeasurements.length === 0}
            >
              Export CSV ({displayedMeasurements.length})
            </button>
          </div>
        </div>
        {loading && measurements.length === 0 ? (
          <EmptyState title="Memuat riwayat" detail="Mengambil pengukuran…" />
          ) : displayedMeasurements.length === 0 ? (
            <EmptyState title="Riwayat masih kosong" detail="Belum ada record di backend." />
          ) : (
            <div className="history-list">
              {displayedMeasurements.map((measurement) => (
              <HistoryItem key={measurement.message_id} measurement={measurement} />
            ))}
          </div>
        )}
      </section>

      <footer className="page-footer">
        <span>CoffeeNose · Local prototype</span>
        <span>{error ? "API unavailable" : "Backend API"} · {lastRefresh ? "Auto-refresh 5s" : "Connecting…"}</span>
      </footer>
    </main>
  );
}

function OriginBadge({ origin }: { origin: Measurement["data_origin"] }) {
  return (
    <span className={`origin-badge origin-${origin.toLowerCase()}`}>
      <span className="status-dot" />
      {originLabel(origin)}
    </span>
  );
}

function ChannelValue({ channel, value }: { channel: Channel; value: number | null }) {
  return (
    <div className="channel-value">
      <span>{channel.toUpperCase()}</span>
      <strong>{formatVoltage(value)}</strong>
    </div>
  );
}

function HistoryItem({ measurement }: { measurement: Measurement }) {
  return (
    <article className="history-item">
      <div className="history-leading">
        <strong>{formatTime(measurement.timestamp_iso)}</strong>
        <span>{measurement.unit_id} · {measurement.sample_id} · Cycle {measurement.cycle_no}</span>
      </div>
      <span className={`phase-pill phase-${measurement.phase.toLowerCase()}`}>
        {measurement.phase}
      </span>
      <OriginBadge origin={measurement.data_origin} />
      <div className="history-channels">
        {CHANNELS.map((channel) => (
          <span key={channel}>{channel.toUpperCase()} <strong>{formatVoltage(measurement[channel])}</strong></span>
        ))}
      </div>
    </article>
  );
}

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="empty-state">
      <span className="empty-mark" aria-hidden="true">∅</span>
      <strong>{title}</strong>
      <p>{detail}</p>
    </div>
  );
}
