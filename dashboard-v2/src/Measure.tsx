import { useMemo, useState, type FormEvent } from "react";
import { startSampling } from "./api";
import { computeCycleProgress, formatCountdown, PHASE_PLAN, type InactiveReason } from "./phases";
import type { SampleEntry } from "./sampleLog";
import { SENSOR_INFO, sensorTitle } from "./sensors";
import { CHANNELS } from "./types";
import { CHANNEL_COLORS_ON_DARK, clock, Sparkline, useNow, volts } from "./ui";
import type { ViewData } from "./viewTypes";

const CHECKLIST = [
  "Sampel sudah ditimbang atau diukur takarannya",
  "Ruang sensor tertutup rapat",
  "Sensor sudah warm-up dan stabil",
  "Tidak ada bau lain di sekitar alat",
];

const TOTAL_CYCLE_SECONDS = PHASE_PLAN.reduce((total, step) => total + step.seconds, 0);

const INACTIVE_TEXT: Record<InactiveReason, { title: string; detail: string }> = {
  "no-data": { title: "Belum ada pengukuran", detail: "Jalankan alat atau simulator supaya data masuk." },
  offline: { title: "Alat tidak mengirim data", detail: "Data terakhir sudah lebih dari 1 menit yang lalu." },
  idle: { title: "Alat menunggu sampel", detail: "Belum ada siklus yang berjalan." },
  error: { title: "Perangkat melaporkan error", detail: "Periksa alat sebelum mengulang pengukuran." },
};

export function Measure({
  data,
  onSaveSample,
}: {
  data: ViewData;
  onSaveSample: (entry: SampleEntry) => boolean;
}) {
  const now = useNow(1000);
  const progress = useMemo(() => computeCycleProgress(data.shownRows, now), [data.shownRows, now]);
  const recent = useMemo(() => data.shownRows.slice(0, 60).reverse(), [data.shownRows]);
  const latest = data.latest;
  const inactiveText = progress.reason ? INACTIVE_TEXT[progress.reason] : null;
  const [starting, setStarting] = useState(false);
  const [startMessage, setStartMessage] = useState<string | null>(null);
  const canStart = progress.reason === "idle" && latest?.data_origin === "DEVICE";

  async function handleStartSampling() {
    setStarting(true);
    setStartMessage(null);
    try {
      await startSampling();
      setStartMessage("Perintah terkirim ke alat. Menunggu fase Baseline.");
    } catch (error) {
      setStartMessage(error instanceof Error ? error.message : "Perintah sampling gagal dikirim.");
    } finally {
      setStarting(false);
    }
  }

  return (
    <>
      <section className="card card-cream hero" aria-label="Status pengukuran">
        <p className="sub">
          {progress.active
            ? `Siklus #${progress.cycleNo} · ${progress.sampleId} · dimulai ${clock(progress.startedAtMs ?? now, true)}`
            : (inactiveText?.detail ?? "")}
        </p>
        <h2 className="display display-sm hero-title">
          {progress.active ? "Pengukuran sedang berlangsung" : inactiveText?.title}
        </h2>

        <div className="sampling-control">
          <button
            className="btn btn-main"
            type="button"
            onClick={() => void handleStartSampling()}
            disabled={!canStart || starting}
          >
            {starting ? "Mengirim perintah..." : "Mulai sampling"}
          </button>
          <span className="fine" role="status" aria-live="polite">
            {startMessage ?? (canStart
              ? "Alat siap menerima perintah sampling."
              : latest?.data_origin !== "DEVICE"
                ? "Perlu telemetri DEVICE terbaru dan USB bridge aktif."
                : progress.active
                  ? "Siklus sedang berjalan."
                  : "Perintah hanya tersedia saat alat berada di fase IDLE.")}
          </span>
        </div>

        <div className="hero-grid">
          <div className="timer">
            <span className="sub">
              {progress.active ? `Tahap ${progress.currentIndex + 1} dari ${PHASE_PLAN.length}` : "Tahap — dari 3"}
            </span>
            <strong aria-label="Sisa waktu tahap ini">
              {progress.active ? formatCountdown(progress.remainingSec) : "--:--"}
            </strong>
            <span className="sub">
              {progress.finishAtMs
                ? `Perkiraan siklus selesai pukul ${clock(progress.finishAtMs, false)}`
                : "Perkiraan selesai belum tersedia"}
            </span>
            <span className="sub">Durasi satu siklus {formatCountdown(TOTAL_CYCLE_SECONDS)}</span>
          </div>

          <ol className="steps">
            {progress.steps.map((step, index) => (
              <li key={step.title} className={`step step-${step.state}`}>
                <span className="step-state">
                  {step.state === "done"
                    ? "Selesai"
                    : step.state === "running"
                      ? `Berjalan · ${Math.round(step.elapsedSec)} dari ${step.plannedSec} detik`
                      : "Menunggu"}
                </span>
                <strong>
                  {index + 1}. {step.title}
                </strong>
                {step.state === "running" ? (
                  <span className="bar" aria-hidden="true">
                    <span style={{ width: `${Math.min(100, (step.elapsedSec / step.plannedSec) * 100)}%` }} />
                  </span>
                ) : null}
                <span className="step-desc">{step.desc}</span>
              </li>
            ))}
          </ol>
        </div>
        <p className="fine">
          Tahap siklus mengikuti telemetri alat. Tombol BOOT fisik tetap dapat digunakan untuk membatalkan siklus.
        </p>
      </section>

      <div className="measure-grid">
        <section className="card card-dark" aria-label="Pembacaan langsung">
          <div className="card-head">
            <h2 className="title">Pembacaan langsung</h2>
            <span className="sub on-dark">Tegangan mentah (Volt) · 60 data terakhir</span>
          </div>
          <div className="live-grid">
            {CHANNELS.map((channel, index) => (
              <div className="live-card" key={channel}>
                <div className="live-top">
                  <strong>{sensorTitle(channel)}</strong>
                  {SENSOR_INFO[channel].gas ? <span>{SENSOR_INFO[channel].gas}</span> : null}
                </div>
                <div className="live-value">
                  {latest && latest[channel] !== null ? `${volts(latest[channel])} V` : "—"}
                </div>
                <Sparkline values={recent.map((row) => row[channel])} color={CHANNEL_COLORS_ON_DARK[index]} />
              </div>
            ))}
          </div>
        </section>

        <SampleForm latestSampleId={latest?.sample_id ?? null} onSave={onSaveSample} />
      </div>
    </>
  );
}

function SampleForm({
  latestSampleId,
  onSave,
}: {
  latestSampleId: string | null;
  onSave: (entry: SampleEntry) => boolean;
}) {
  const [sampleName, setSampleName] = useState("");
  const [coffee, setCoffee] = useState("");
  const [condition, setCondition] = useState("FRESH");
  const [grindTime, setGrindTime] = useState("");
  const [storage, setStorage] = useState("Wadah tertutup");
  const [note, setNote] = useState("");
  const [checked, setChecked] = useState<boolean[]>(CHECKLIST.map(() => false));
  const [message, setMessage] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const name = sampleName.trim();
    if (!name) {
      setMessage("Isi nama sampel dulu.");
      return;
    }
    const saved = onSave({
      id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()),
      savedAt: new Date().toISOString(),
      sampleName: name,
      coffee: coffee.trim(),
      condition,
      grindTime,
      storage,
      note: note.trim(),
      checklistDone: checked.filter(Boolean).length,
      checklistTotal: CHECKLIST.length,
    });
    setMessage(saved ? "Tersimpan di log sampel (di browser ini)." : "Gagal menyimpan di browser ini.");
    if (saved) setNote("");
  }

  return (
    <section className="card card-sky" aria-label="Detail sampel">
      <div className="card-head">
        <h2 className="title">Detail sampel</h2>
      </div>
      <form className="form" onSubmit={submit}>
        <label>
          Nama sampel
          <input
            value={sampleName}
            onChange={(event) => setSampleName(event.target.value)}
            placeholder={latestSampleId ?? "contoh: FRESH-U1-20261212-01"}
          />
        </label>
        <label>
          Merek / jenis kopi
          <input value={coffee} onChange={(event) => setCoffee(event.target.value)} placeholder="contoh: Tuku, biji digiling sendiri" />
        </label>
        <label>
          Kondisi sampel
          <select value={condition} onChange={(event) => setCondition(event.target.value)}>
            <option value="FRESH">FRESH (baru digiling)</option>
            <option value="AGING">AGING (agak lama)</option>
            <option value="STALE">STALE (basi)</option>
          </select>
        </label>
        <label>
          Waktu giling
          <input type="datetime-local" value={grindTime} onChange={(event) => setGrindTime(event.target.value)} />
        </label>
        <label>
          Penyimpanan
          <select value={storage} onChange={(event) => setStorage(event.target.value)}>
            <option>Wadah tertutup</option>
            <option>Wadah terbuka</option>
            <option>Kemasan asli</option>
          </select>
        </label>
        <label>
          Catatan
          <textarea rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
        </label>

        <fieldset className="checklist">
          <legend>Prosedur pengukuran</legend>
          {CHECKLIST.map((item, index) => (
            <label key={item} className="check">
              <input
                type="checkbox"
                checked={checked[index]}
                onChange={(event) =>
                  setChecked((current) => current.map((value, position) => (position === index ? event.target.checked : value)))
                }
              />
              {item}
            </label>
          ))}
        </fieldset>

        <button className="btn btn-main" type="submit">
          Simpan ke log sampel
        </button>
        {message && (
          <p className="fine" role="status">
            {message}
          </p>
        )}
      </form>
    </section>
  );
}
