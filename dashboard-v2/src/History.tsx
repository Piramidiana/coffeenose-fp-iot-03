import { useMemo, useState } from "react";
import type { Bucket } from "./aggregate";
import { Controls } from "./Controls";
import { downloadSampleLogCsv, type SampleEntry } from "./sampleLog";
import { sensorTitle } from "./sensors";
import { CHANNELS, type Channel } from "./types";
import { clock, Empty, volts } from "./ui";
import type { ViewData } from "./viewTypes";

type SensorTab = "ALL" | Channel;
type ConditionFilter = "ALL" | "FRESH" | "AGING" | "STALE";

const ROWS_PER_STEP = 50;
const LOG_PAGE_SIZE = 8;
const CONDITIONS: { id: ConditionFilter; label: string }[] = [
  { id: "ALL", label: "Semua" },
  { id: "FRESH", label: "FRESH" },
  { id: "AGING", label: "AGING" },
  { id: "STALE", label: "STALE" },
];

function when(iso: string): string {
  return new Date(iso).toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function History({
  data,
  sampleLog,
  onNavigate,
}: {
  data: ViewData;
  sampleLog: SampleEntry[];
  onNavigate: (tab: "pengukuran") => void;
}) {
  const [sensor, setSensor] = useState<SensorTab>("ALL");
  const [visibleRows, setVisibleRows] = useState(ROWS_PER_STEP);
  const { buckets, raw } = data;

  return (
    <>
      <div className="page-title">
        <h2 className="display display-sm">Riwayat Pengukuran</h2>
      </div>

      <Controls data={data} />

      <SampleLog sampleLog={sampleLog} onNavigate={onNavigate} />

      <section className="card card-cream" aria-label="Tabel data">
        <div className="card-head">
          <h2 className="title">Tabel data</h2>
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
    </>
  );
}

function SampleLog({
  sampleLog,
  onNavigate,
}: {
  sampleLog: SampleEntry[];
  onNavigate: (tab: "pengukuran") => void;
}) {
  const [query, setQuery] = useState("");
  const [condition, setCondition] = useState<ConditionFilter>("ALL");
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const counts = useMemo(
    () => ({
      FRESH: sampleLog.filter((entry) => entry.condition === "FRESH").length,
      AGING: sampleLog.filter((entry) => entry.condition === "AGING").length,
      STALE: sampleLog.filter((entry) => entry.condition === "STALE").length,
    }),
    [sampleLog],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return sampleLog.filter(
      (entry) =>
        (condition === "ALL" || entry.condition === condition) &&
        (needle === "" ||
          entry.sampleName.toLowerCase().includes(needle) ||
          entry.coffee.toLowerCase().includes(needle)),
    );
  }, [sampleLog, query, condition]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / LOG_PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const visible = filtered.slice(safePage * LOG_PAGE_SIZE, (safePage + 1) * LOG_PAGE_SIZE);
  const selected = sampleLog.find((entry) => entry.id === selectedId) ?? filtered[0] ?? null;

  return (
    <>
      <section className="summary" aria-label="Ringkasan sampel">
        <div className="summary-card">
          <span>Total sampel</span>
          <strong>{sampleLog.length}</strong>
        </div>
        <div className="summary-card summary-fresh">
          <span>FRESH</span>
          <strong>{counts.FRESH}</strong>
        </div>
        <div className="summary-card summary-aging">
          <span>AGING</span>
          <strong>{counts.AGING}</strong>
        </div>
        <div className="summary-card summary-stale">
          <span>STALE</span>
          <strong>{counts.STALE}</strong>
        </div>
      </section>

      <section className="card card-cream" aria-label="Log sampel">
        <div className="card-head">
          <h2 className="title">Log sampel</h2>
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
          <>
            <div className="log-tools">
              <label className="search">
                <span className="control-label">Cari sampel</span>
                <input
                  aria-label="Cari sampel"
                  value={query}
                  placeholder="Nama sampel atau jenis kopi"
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setPage(0);
                  }}
                />
              </label>
              <div className="segmented" role="group" aria-label="Filter kondisi">
                {CONDITIONS.map((item) => (
                  <button
                    key={item.id}
                    className={`seg ${condition === item.id ? "seg-on" : ""}`}
                    aria-pressed={condition === item.id}
                    onClick={() => {
                      setCondition(item.id);
                      setPage(0);
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {filtered.length === 0 ? (
              <Empty title="Tidak ada sampel yang cocok" detail="Ubah kata pencarian atau filter kondisi." />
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
                    {visible.map((entry) => (
                      <tr
                        key={entry.id}
                        className={`row-pick ${selected?.id === entry.id ? "row-on" : ""}`}
                        aria-selected={selected?.id === entry.id}
                        onClick={() => setSelectedId(entry.id)}
                      >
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

            <div className="pager">
              <span className="sub">
                {filtered.length === 0
                  ? "Menampilkan 0 sampel"
                  : `Menampilkan ${safePage * LOG_PAGE_SIZE + 1}–${safePage * LOG_PAGE_SIZE + visible.length} dari ${filtered.length} sampel`}
              </span>
              <span className="pager-buttons">
                <button className="btn" aria-label="Halaman sebelumnya" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>
                  ‹
                </button>
                <button
                  className="btn"
                  aria-label="Halaman berikutnya"
                  disabled={safePage >= pageCount - 1}
                  onClick={() => setPage(safePage + 1)}
                >
                  ›
                </button>
              </span>
            </div>
          </>
        )}
      </section>

      {selected && (
        <section className="card card-sky" aria-label="Detail sampel terpilih">
          <div className="card-head">
            <h2 className="title">{selected.sampleName}</h2>
            <span className={`tag tag-${selected.condition.toLowerCase()}`}>{selected.condition}</span>
          </div>
          <dl className="info">
            <div>
              <dt>Disimpan</dt>
              <dd>{when(selected.savedAt)}</dd>
            </div>
            <div>
              <dt>Jenis kopi</dt>
              <dd>{selected.coffee || "—"}</dd>
            </div>
            <div>
              <dt>Waktu giling</dt>
              <dd>{selected.grindTime ? when(selected.grindTime) : "—"}</dd>
            </div>
            <div>
              <dt>Penyimpanan</dt>
              <dd>{selected.storage}</dd>
            </div>
            <div>
              <dt>Prosedur dilakukan</dt>
              <dd>{selected.checklistDone} dari {selected.checklistTotal}</dd>
            </div>
            <div>
              <dt>Catatan</dt>
              <dd>{selected.note || "—"}</dd>
            </div>
          </dl>
          <div className="card-actions">
            <button className="btn btn-main" onClick={() => onNavigate("pengukuran")}>
              Ukur sampel baru
            </button>
          </div>
        </section>
      )}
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
