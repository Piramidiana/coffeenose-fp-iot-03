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
import { INTERVAL_OPTIONS } from "./aggregate";
import { Controls } from "./Controls";
import { sensorTitle } from "./sensors";
import { CHANNELS } from "./types";
import { CHANNEL_COLORS, clock, Empty, PHASE_TEXT, volts } from "./ui";
import type { ViewData } from "./viewTypes";

export function Overview({ data }: { data: ViewData }) {
  const { latest, buckets, raw, shownRows } = data;

  const chartData = [...buckets].reverse().map((bucket) => ({
    label: clock(bucket.startMs, raw),
    ...Object.fromEntries(CHANNELS.map((channel) => [channel, bucket.stats[channel].mean])),
  }));
  const hasChartValues = shownRows.some((row) =>
    CHANNELS.some((channel) => row[channel] !== null),
  );
  const intervalLabel =
    INTERVAL_OPTIONS.find((option) => option.seconds === data.intervalSeconds)?.label ?? "";

  return (
    <>
      <section className="status-row" aria-label="Status alat">
        <span className={`chip ${data.isOnline ? "chip-ok" : "chip-off"}`}>
          {data.isOnline ? "Alat online" : "Alat offline / belum ada data baru"}
        </span>
        <span className="chip">{latest ? PHASE_TEXT[latest.phase] : "Belum ada pengukuran"}</span>
        {latest && <span className="chip">Siklus {latest.cycle_no}</span>}
        {latest && <span className="chip">{latest.unit_id}</span>}
        {latest && (
          <span className={`chip ${latest.data_origin === "SIMULATED" ? "chip-sim" : "chip-ok"}`}>
            {latest.data_origin}
          </span>
        )}
      </section>

      <Controls data={data} />

      <section className="card" aria-label="Grafik sensor">
        <div className="card-head">
          <h2>Grafik sensor (Volt)</h2>
          <span className="sub">
            {raw ? "Setiap detik, data mentah" : `Rata-rata per ${intervalLabel}`}
          </span>
        </div>
        {data.loading && data.rows.length === 0 ? (
          <Empty title="Memuat data" detail="Mengambil data dari backend…" />
        ) : !hasChartValues ? (
          <Empty title="Belum ada data sensor" detail="Jalankan alat atau simulator supaya grafik terisi." />
        ) : (
          <div className="chart" role="img" aria-label="Grafik tegangan sensor S1 sampai S6 dalam Volt">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                <CartesianGrid stroke="#e8ebe4" strokeDasharray="3 5" vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "#6b746a", fontSize: 12 }} minTickGap={32} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: "#6b746a", fontSize: 12 }} unit=" V" width={58} />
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
                    name={sensorTitle(channel)}
                    stroke={CHANNEL_COLORS[index]}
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

      <section className="card" aria-label="Nilai terakhir">
        <div className="card-head">
          <h2>Nilai terakhir</h2>
          <span className="sub">
            {latest ? `${latest.sample_id} · ${clock(new Date(latest.timestamp_iso).getTime(), true)}` : "—"}
          </span>
        </div>
        <div className="tiles">
          {CHANNELS.map((channel, index) => (
            <div className="tile" key={channel}>
              <span style={{ color: CHANNEL_COLORS[index] }}>{sensorTitle(channel)}</span>
              <strong>{latest && latest[channel] !== null ? `${volts(latest[channel])} V` : "—"}</strong>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
