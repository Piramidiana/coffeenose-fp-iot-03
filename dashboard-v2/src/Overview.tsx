import { useMemo, useState } from "react";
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
import { bucketMeasurements } from "./aggregate";
import type { SampleEntry } from "./sampleLog";
import { SENSOR_INFO, sensorTitle } from "./sensors";
import { channelTrend } from "./trend";
import { CHANNELS } from "./types";
import {
  CHANNEL_COLORS_ON_DARK,
  clock,
  CoffeeCup,
  Empty,
  FreshnessGauge,
  PHASE_TEXT,
  useNow,
  volts,
} from "./ui";
import type { ViewData } from "./viewTypes";

type TabTarget = "pengukuran" | "riwayat";

const RANGES = [
  { seconds: 600, label: "10 menit", bucketSeconds: 5, bucketLabel: "5 detik" },
  { seconds: 3600, label: "1 jam", bucketSeconds: 30, bucketLabel: "30 detik" },
] as const;

/** Skala batang = rentang ADS1115 pada gain 1 (±4,096 V). */
const FULL_SCALE_V = 4.096;

export function Overview({
  data,
  sampleLog,
  onNavigate,
}: {
  data: ViewData;
  sampleLog: SampleEntry[];
  onNavigate: (tab: TabTarget) => void;
}) {
  const { latest, shownRows } = data;
  const [rangeSeconds, setRangeSeconds] = useState<number>(600);
  const range = RANGES.find((item) => item.seconds === rangeSeconds) ?? RANGES[0];
  const now = useNow(5_000);

  const windowRows = useMemo(
    () => shownRows.filter((row) => now - Date.parse(row.timestamp_iso) <= range.seconds * 1000),
    [shownRows, now, range.seconds],
  );
  const chartData = useMemo(
    () =>
      [...bucketMeasurements(windowRows, range.bucketSeconds)].reverse().map((bucket) => ({
        label: clock(bucket.startMs, true),
        ...Object.fromEntries(CHANNELS.map((channel) => [channel, bucket.stats[channel].mean])),
      })),
    [windowRows, range.bucketSeconds],
  );
  const hasChartValues = windowRows.some((row) => CHANNELS.some((channel) => row[channel] !== null));

  const trends = CHANNELS.map((channel) => channelTrend(shownRows, channel, now));
  const anyTrend = trends.some((trend) => trend !== null);
  const readable = latest ? CHANNELS.filter((channel) => latest[channel] !== null).length : 0;
  const perMinute = shownRows.filter((row) => now - Date.parse(row.timestamp_iso) <= 60_000).length;
  const latestMs = latest ? Date.parse(latest.timestamp_iso) : null;

  const headline = !latest
    ? "Belum ada hasil pengukuran."
    : data.isOnline
      ? "Alat sedang mengirim data."
      : "Data terakhir sudah lama.";

  return (
    <>
      <section className="hero2" aria-label="Ringkasan">
        <div className="hero2-text">
          <p className="kicker">{latest ? PHASE_TEXT[latest.phase] : "Belum ada pengukuran"}</p>
          <h2 className="display">{headline}</h2>
          <p className="lead">
            Letakkan sampel kopi di ruang sensor, lalu jalankan pengukuran dari alat untuk mengetahui tingkat
            kesegarannya.
          </p>
          <FreshnessGauge value={null} />
          <p className="fine on-dark">
            Model prediksi (PCA + SVM) belum terhubung, jadi indeks belum bisa dihitung. Angka tidak akan diisi sebelum
            ada model yang dilatih dari data asli.
          </p>
          <div className="hero2-actions">
            <button className="btn btn-cream" onClick={() => onNavigate("pengukuran")}>
              Lihat Pengukuran
            </button>
            <button className="btn btn-outline" onClick={() => onNavigate("riwayat")}>
              Lihat Riwayat
            </button>
          </div>
        </div>

        <div className="visual" aria-label="Alat dan sampel">
          <span className="pill pill-cream">{latest ? PHASE_TEXT[latest.phase] : "Belum diukur"}</span>
          <span className="pill pill-cream pill-right">{latest ? latest.data_origin : "Belum ada data"}</span>
          <CoffeeCup />
          <dl className="visual-stats">
            <div>
              <dt>Fase</dt>
              <dd>{latest ? PHASE_TEXT[latest.phase] : "—"}</dd>
            </div>
            <div>
              <dt>Siklus</dt>
              <dd>{latest ? latest.cycle_no : "—"}</dd>
            </div>
            <div>
              <dt>Sampel</dt>
              <dd>{latest ? latest.sample_id : "—"}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="card card-cream" aria-label="Pembacaan sensor gas">
        <div className="card-head">
          <h2 className="title">Pembacaan Sensor Gas</h2>
          <span className="sub">
            Tegangan mentah tiap sensor (Volt). Panjang batang mengikuti skala 0–{FULL_SCALE_V.toString().replace(".", ",")} V.
          </span>
        </div>
        <ol className="sensor-list">
          {CHANNELS.map((channel, index) => {
            const value = latest ? latest[channel] : null;
            const percent = value === null ? 0 : Math.max(0, Math.min(100, (value / FULL_SCALE_V) * 100));
            const trend = trends[index];
            return (
              <li key={channel} className="sensor-row">
                <span className="sensor-no">{String(index + 1).padStart(2, "0")}</span>
                <span className="sensor-name">
                  <strong>{sensorTitle(channel)}</strong>
                  <small>
                    {SENSOR_INFO[channel].gas}
                    {trend ? ` · tegangan ${trend}` : ""}
                  </small>
                </span>
                <span className="meter" aria-hidden="true">
                  <span style={{ width: `${percent}%` }} />
                </span>
                <span className="sensor-value">{value !== null ? `${volts(value)} V` : "—"}</span>
              </li>
            );
          })}
        </ol>
        <p className="fine">
          {anyTrend
            ? "Tren dibandingkan dengan 1 menit sebelumnya."
            : "Data belum cukup untuk menilai tren pembacaan."}
        </p>
      </section>

      <section className="card card-dark" aria-label="Grafik sensor">
        <div className="card-head">
          <h2 className="title">Grafik Pembacaan Real-time</h2>
          <div className="segmented" role="group" aria-label="Rentang waktu grafik">
            {RANGES.map((item) => (
              <button
                key={item.seconds}
                className={`seg seg-dark ${rangeSeconds === item.seconds ? "seg-on-dark" : ""}`}
                aria-pressed={rangeSeconds === item.seconds}
                onClick={() => setRangeSeconds(item.seconds)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <p className="sub on-dark">Rata-rata per {range.bucketLabel} (hanya untuk tampilan, data mentah tidak diubah)</p>
        {data.loading && data.rows.length === 0 ? (
          <Empty title="Memuat data" detail="Mengambil data dari backend…" />
        ) : !hasChartValues ? (
          <Empty title="Belum ada data sensor" detail="Jalankan alat supaya grafik terisi." />
        ) : (
          <div className="chart" role="img" aria-label="Grafik tegangan sensor S1 sampai S6 dalam Volt">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                <CartesianGrid stroke="#5a3a2a" strokeDasharray="3 5" vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "#d9c4a5", fontSize: 12 }} minTickGap={36} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: "#d9c4a5", fontSize: 12 }} unit=" V" width={58} />
                <Tooltip
                  formatter={(value) => [typeof value === "number" ? `${value.toFixed(3)} V` : "—", ""]}
                  contentStyle={{ borderRadius: 10, borderColor: "#5a3a2a", background: "#2b1a12", color: "#f3e8d6" }}
                />
                <Legend />
                {CHANNELS.map((channel, index) => (
                  <Line
                    key={channel}
                    type="monotone"
                    dataKey={channel}
                    name={sensorTitle(channel)}
                    stroke={CHANNEL_COLORS_ON_DARK[index]}
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                    connectNulls={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <div className="two-col">
        <section className="card card-cream" aria-label="Status alat">
          <div className="card-head">
            <h2 className="title">Status Alat</h2>
            <span className={`chip ${data.isOnline ? "chip-ok" : "chip-off"}`}>
              {data.isOnline ? "Alat online" : "Alat offline / belum ada data baru"}
            </span>
          </div>
          <dl className="info info-1">
            <div>
              <dt>Sensor terbaca</dt>
              <dd>{latest ? `${readable} dari ${CHANNELS.length}` : "—"}</dd>
            </div>
            <div>
              <dt>Data masuk 1 menit terakhir</dt>
              <dd>{perMinute}</dd>
            </div>
            <div>
              <dt>Terakhir terlihat</dt>
              <dd>{latestMs === null ? "—" : clock(latestMs, true)}</dd>
            </div>
            <div>
              <dt>ID unit</dt>
              <dd>{latest ? latest.unit_id : "—"}</dd>
            </div>
          </dl>
        </section>

        <section className="card card-cream" aria-label="Sampel terbaru">
          <div className="card-head">
            <h2 className="title">Sampel Terbaru</h2>
            <button className="link" onClick={() => onNavigate("riwayat")}>
              Lihat semua riwayat
            </button>
          </div>
          {sampleLog.length === 0 ? (
            <Empty title="Belum ada sampel tersimpan" detail="Isi Detail sampel di halaman Pengukuran." />
          ) : (
            <ul className="recent">
              {sampleLog.slice(0, 3).map((entry) => (
                <li key={entry.id}>
                  <span>
                    <strong>{entry.sampleName}</strong>
                    <small>{new Date(entry.savedAt).toLocaleString("id-ID")}</small>
                  </span>
                  <span className={`tag tag-${entry.condition.toLowerCase()}`}>{entry.condition}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
