import { sensorTitle } from "./sensors";
import { useState } from "react";
import type { Bucket } from "./aggregate";
import { Controls } from "./Controls";
import { downloadSampleLogCsv, type SampleEntry } from "./sampleLog";
import { CHANNELS, type Channel } from "./types";
import { clock, Empty, volts } from "./ui";
import type { ViewData } from "./viewTypes";

type SensorTab = "ALL" | Channel;
const ROWS_PER_STEP = 50;

export function History({ data, sampleLog }: { data: ViewData; sampleLog: SampleEntry[] }) {
  const [sensor, setSensor] = useState<SensorTab>("ALL");
  const [visibleRows, setVisibleRows] = useState(ROWS_PER_STEP);
  const { buckets, raw } = data;

  return (
    <>
      <Controls data={data} />

      <section className="card" aria-label="Tabel data">
        <div className="card-head">
          <h2>Tabel data</h2>
          <span className="sub">{buckets.length} baris</span>
        </div>
        <div className="tabs" role="group" aria-label="Pilih sensor">
          <button
            className={`seg ${sensor === "ALL" ? "seg-on" : ""}`}
            aria-pressed={sensor === "ALL"}
            onClick={() => setSensor("ALL")}
          >
            Semua sensor
          </button>
          {CHANNELS.map((channel) => (
            <button
              key={channel}
              className={`seg ${sensor === channel ? "seg-on" : ""}`}
              aria-pressed={sensor === channel}
              onClick={() => setSensor(channel)}
            >
              {sensorTitle(channel)}
            </button>
          ))}
        </div>
        {buckets.length === 0 ? (
          <Empty title="Tabel masih kosong" detail="Belum ada data dalam 1 jam terakhir." />
        ) : (
          <>
            <div className="table-wrap">
              <DataTable buckets={buckets.slice(0, visibleRows)} sensor={sensor} raw={raw} />
            </div>
            {visibleRows < buckets.length && (
              <button className="btn more" onClick={() => setVisibleRows((count) => count + ROWS_PER_STEP)}>
                Tampilkan {Math.min(ROWS_PER_STEP, buckets.length - visibleRows)} baris lagi
              </button>
            )}
          </>
        )}
      </section>

      <section className="card" aria-label="Log sampel">
        <div className="card-head">
          <h2>Log sampel</h2>
          <button
            className="btn"
            onClick={() => downloadSampleLogCsv(sampleLog)}
            disabled={sampleLog.length === 0}
          >
            Unduh log sampel ({sampleLog.length})
          </button>
        </div>
        {sampleLog.length === 0 ? (
          <Empty title="Log sampel masih kosong" detail="Isi form Detail sampel di halaman Pengukuran lalu simpan." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Disimpan</th>
                  <th>Sampel</th>
                  <th>Kopi</th>
                  <th>Kondisi</th>
                  <th>Waktu giling</th>
                  <th>Penyimpanan</th>
                  <th>Prosedur</th>
                  <th>Catatan</th>
                </tr>
              </thead>
              <tbody>
                {sampleLog.map((entry) => (
                  <tr key={entry.id}>
                    <td>{new Date(entry.savedAt).toLocaleString("id-ID")}</td>
                    <td>{entry.sampleName}</td>
                    <td>{entry.coffee || "—"}</td>
                    <td>{entry.condition}</td>
                    <td>{entry.grindTime ? new Date(entry.grindTime).toLocaleString("id-ID") : "—"}</td>
                    <td>{entry.storage}</td>
                    <td>{entry.checklistDone}/{entry.checklistTotal}</td>
                    <td>{entry.note || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function DataTable({ buckets, sensor, raw }: { buckets: Bucket[]; sensor: SensorTab; raw: boolean }) {
  if (sensor === "ALL") {
    return (
      <table>
        <thead>
          <tr>
            <th>Waktu</th>
            <th>Fase</th>
            {CHANNELS.map((channel) => (
              <th key={channel}>{sensorTitle(channel)} (V)</th>
            ))}
            <th>Sumber</th>
          </tr>
        </thead>
        <tbody>
          {buckets.map((bucket) => (
            <tr key={bucket.startMs}>
              <td>{clock(bucket.startMs, raw)}</td>
              <td>{bucket.phases.join(" → ")}</td>
              {CHANNELS.map((channel) => (
                <td key={channel} className="num">{volts(bucket.stats[channel].mean)}</td>
              ))}
              <td>{bucket.origins.join(" / ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  return (
    <table>
      <thead>
        <tr>
          <th>Waktu</th>
          <th>Fase</th>
          {raw ? (
            <th>Nilai {sensorTitle(sensor)} (V)</th>
          ) : (
            <>
              <th>Rata-rata (V)</th>
              <th>Min (V)</th>
              <th>Maks (V)</th>
              <th>Jumlah data</th>
            </>
          )}
        </tr>
      </thead>
      <tbody>
        {buckets.map((bucket) => {
          const stat = bucket.stats[sensor];
          return (
            <tr key={bucket.startMs}>
              <td>{clock(bucket.startMs, raw)}</td>
              <td>{bucket.phases.join(" → ")}</td>
              {raw ? (
                <td className="num">{volts(stat.mean)}</td>
              ) : (
                <>
                  <td className="num">{volts(stat.mean)}</td>
                  <td className="num">{volts(stat.min)}</td>
                  <td className="num">{volts(stat.max)}</td>
                  <td className="num">{stat.count}</td>
                </>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

