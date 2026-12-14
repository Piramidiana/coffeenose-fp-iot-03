import { CHANNELS, type Channel } from "./types";
import { SENSOR_INFO, sensorTitle } from "./sensors";
import { clock, PHASE_TEXT, useNow } from "./ui";
import type { ViewData } from "./viewTypes";

/** Slot ADC dan resistor beban (RL) tiap sensor, dari desain PCB "E-NOSE 6 MQ V1.0". */
const SLOT: Record<Channel, { slot: string; rl: string }> = {
  s1: { slot: "ADS1115 0x48 · A0", rl: "10 kΩ" },
  s2: { slot: "ADS1115 0x48 · A1", rl: "200 kΩ" },
  s3: { slot: "ADS1115 0x48 · A2", rl: "20 kΩ" },
  s4: { slot: "ADS1115 0x48 · A3", rl: "10 kΩ" },
  s5: { slot: "ADS1115 0x49 · A0", rl: "10 kΩ" },
  s6: { slot: "ADS1115 0x49 · A1", rl: "10 kΩ" },
};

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
    ["Mikrokontroler", "ESP32-C3 SuperMini"],
    ["Pengubah analog ke digital", "2 × ADS1115 (alamat 0x48 dan 0x49)"],
  ];

  return (
    <>
      <div className="page-title">
        <h2 className="display display-sm">Perangkat dan Sensor</h2>
      </div>

      <section className="card card-cream" aria-label="Status perangkat">
        <div className="card-head">
          <h2 className="title">Status perangkat</h2>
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

      <section className="card card-cream" aria-label="Kelengkapan sensor">
        <div className="card-head">
          <h2 className="title">Kelengkapan sensor</h2>
          <span className="sub">Berapa data yang terisi dalam 1 jam terakhir</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Slot</th>
                <th>Sensor</th>
                <th>Gas target</th>
                <th>RL</th>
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
                    <td>{SLOT[channel].slot}</td>
                    <td>{sensorTitle(channel)}</td>
                    <td>{SENSOR_INFO[channel].gas}</td>
                    <td>{SLOT[channel].rl}</td>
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
        <p className="fine">
          Dashboard ini hanya menampilkan data dari alat. Kalibrasi R0, interval kirim, dan notifikasi belum tersedia
          karena alat belum menerima perintah dari dashboard.
        </p>
      </section>
    </>
  );
}
