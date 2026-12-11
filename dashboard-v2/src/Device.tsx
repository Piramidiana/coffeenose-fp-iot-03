import { CHANNELS } from "./types";
import { sensorTitle } from "./sensors";
import { clock, PHASE_TEXT, useNow } from "./ui";
import type { ViewData } from "./viewTypes";

export function Device({ data }: { data: ViewData }) {
  const now = useNow(1000);
  const { latest, shownRows } = data;
  const latestMs = latest ? new Date(latest.timestamp_iso).getTime() : null;
  const ageSeconds = latestMs === null ? null : Math.max(0, Math.round((now - latestMs) / 1000));
  const perMinute = shownRows.filter((row) => now - new Date(row.timestamp_iso).getTime() <= 60_000).length;

  const info: [string, string][] = [
    ["ID unit", latest?.unit_id ?? "—"],
    ["Status", data.isOnline ? "Terhubung" : "Offline / belum ada data baru"],
    ["Data terakhir", latestMs === null ? "—" : `${clock(latestMs, true)} (${ageSeconds} detik lalu)`],
    ["Sumber data", latest?.data_origin ?? "—"],
    ["Fase saat ini", latest ? PHASE_TEXT[latest.phase] : "—"],
    ["Siklus / sampel", latest ? `${latest.cycle_no} · ${latest.sample_id}` : "—"],
    ["Data masuk 1 menit terakhir", String(perMinute)],
    ["Total data 1 jam terakhir", String(shownRows.length)],
  ];

  return (
    <>
      <section className="card" aria-label="Status perangkat">
        <div className="card-head">
          <h2>Status perangkat</h2>
          <span className={`chip ${data.isOnline ? "chip-ok" : "chip-off"}`}>
            {data.isOnline ? "Terhubung" : "Offline"}
          </span>
        </div>
        <dl className="info">
          {info.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="card" aria-label="Kelengkapan sensor">
        <div className="card-head">
          <h2>Kelengkapan sensor</h2>
          <span className="sub">Berapa data yang terisi dalam 1 jam terakhir</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Sensor</th>
                <th>Data terisi</th>
                <th>Data kosong</th>
                <th>Keterangan</th>
              </tr>
            </thead>
            <tbody>
              {CHANNELS.map((channel) => {
                const filled = shownRows.filter((row) => row[channel] !== null).length;
                const empty = shownRows.length - filled;
                return (
                  <tr key={channel}>
                    <td>{sensorTitle(channel)}</td>
                    <td className="num">{filled}</td>
                    <td className="num">{empty}</td>
                    <td>
                      {shownRows.length === 0
                        ? "Belum ada data"
                        : empty === 0
                          ? "Lengkap"
                          : filled === 0
                            ? "Tidak ada pembacaan, cek kabel dan sensor"
                            : "Ada data kosong"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
