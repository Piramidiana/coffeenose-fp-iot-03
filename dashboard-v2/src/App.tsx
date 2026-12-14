import { useEffect, useMemo, useState } from "react";
import { bucketMeasurements } from "./aggregate";
import { Device } from "./Device";
import { History } from "./History";
import { Measure } from "./Measure";
import { ONLINE_WINDOW_MS } from "./phases";
import { Overview } from "./Overview";
import { loadSampleLog, saveSampleLog, type SampleEntry } from "./sampleLog";
import { useTelemetry } from "./telemetry";
import { clock, useNow } from "./ui";
import type { Origin, ViewData } from "./viewTypes";

const TABS = [
  { id: "ringkasan", label: "Ringkasan" },
  { id: "pengukuran", label: "Pengukuran" },
  { id: "riwayat", label: "Riwayat" },
  { id: "perangkat", label: "Perangkat" },
] as const;
type TabId = (typeof TABS)[number]["id"];

function tabFromHash(): TabId {
  const hash = window.location.hash.replace(/^#\/?/, "");
  return TABS.find((tab) => tab.id === hash)?.id ?? "ringkasan";
}

export default function App() {
  const { rows, truncated, loading, error, lastRefresh, refresh } = useTelemetry();
  const [tab, setTabState] = useState<TabId>(tabFromHash);
  const [intervalSeconds, setIntervalSeconds] = useState(60);
  const [origin, setOrigin] = useState<Origin>("ALL");
  const [sampleLog, setSampleLog] = useState<SampleEntry[]>(loadSampleLog);

  useEffect(() => {
    const onHash = () => setTabState(tabFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  function setTab(next: TabId) {
    window.location.hash = next;
    setTabState(next);
  }

  function addSample(entry: SampleEntry): boolean {
    const next = [entry, ...sampleLog];
    const saved = saveSampleLog(next);
    if (saved) setSampleLog(next);
    return saved;
  }

  const shownRows = useMemo(
    () => (origin === "ALL" ? rows : rows.filter((row) => row.data_origin === origin)),
    [rows, origin],
  );
  const buckets = useMemo(() => bucketMeasurements(shownRows, intervalSeconds), [shownRows, intervalSeconds]);
  const latest = shownRows[0] ?? null;
  const now = useNow(5_000);
  const isOnline =
    latest !== null && now - new Date(latest.timestamp_iso).getTime() <= ONLINE_WINDOW_MS;

  const data: ViewData = {
    rows,
    shownRows,
    buckets,
    latest,
    isOnline,
    loading,
    truncated,
    intervalSeconds,
    raw: intervalSeconds === 0,
    origin,
    setIntervalSeconds,
    setOrigin,
  };

  return (
    <main className="page">
      <header className="top">
        <h1 className="brand">COFFEENOSE</h1>
        <nav className="nav" aria-label="Halaman">
          {TABS.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${tab === item.id ? "nav-on" : ""}`}
              aria-current={tab === item.id ? "page" : undefined}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="top-right">
          <span className={`pill ${isOnline ? "pill-ok" : "pill-off"}`}>
            <i className="dot" aria-hidden="true" />
            {latest?.unit_id ?? "—"} · {isOnline ? "Terhubung" : "Terputus"}
          </span>
          <Clock />
          <button className="pill pill-button" onClick={() => void refresh()}>
            Muat ulang
          </button>
        </div>
      </header>

      {error && (
        <div className="notice notice-error" role="alert">
          <strong>Backend tidak dapat dihubungi.</strong> {error}. Pastikan backend berjalan.
        </div>
      )}
      {latest?.data_origin === "SIMULATED" && (
        <div className="notice notice-sim" role="status">
          Data demo dari simulator software — bukan pembacaan sensor fisik.
        </div>
      )}
      {truncated && (
        <div className="notice" role="status">
          Data satu jam terlalu banyak, yang ditampilkan hanya sebagian terbaru.
        </div>
      )}

      {tab === "ringkasan" && <Overview data={data} sampleLog={sampleLog} onNavigate={setTab} />}
      {tab === "pengukuran" && <Measure data={data} onSaveSample={addSample} />}
      {tab === "riwayat" && <History data={data} sampleLog={sampleLog} onNavigate={setTab} />}
      {tab === "perangkat" && <Device data={data} />}

      <footer className="foot">
        CoffeeNose · prototipe lokal · diperbarui {lastRefresh ? clock(lastRefresh.getTime(), true) : "—"} · otomatis tiap 5 detik
      </footer>
    </main>
  );
}

function Clock() {
  const now = useNow(1000);
  return <span className="pill pill-clock">{clock(now, true)} WIB</span>;
}
