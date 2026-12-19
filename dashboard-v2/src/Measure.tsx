import { useEffect, useMemo, useState, type FormEvent } from "react";
import { startSampling, type SampleLabel } from "./api";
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

const SAMPLE_LABELS: readonly SampleLabel[] = ["FRESH", "AGING", "STALE"];
const DRAFT_KEY = "coffeenose.samplingDraft";

interface SamplingDraft {
  label: SampleLabel;
  runByLabel: Record<SampleLabel, number>;
}

const DEFAULT_DRAFT: SamplingDraft = {
  label: "FRESH",
  runByLabel: { FRESH: 1, AGING: 1, STALE: 1 },
};

function loadDraft(): SamplingDraft {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return DEFAULT_DRAFT;
    const parsed = JSON.parse(raw) as Partial<SamplingDraft>;
    const label = SAMPLE_LABELS.includes(parsed.label as SampleLabel) ? (parsed.label as SampleLabel) : "FRESH";
    const runs = parsed.runByLabel ?? ({} as Partial<Record<SampleLabel, number>>);
    return {
      label,
      runByLabel: {
        FRESH: clampRun(runs.FRESH),
        AGING: clampRun(runs.AGING),
        STALE: clampRun(runs.STALE),
      },
    };
  } catch {
    return DEFAULT_DRAFT;
  }
}

function saveDraft(draft: SamplingDraft): void {
  try {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Abaikan jika storage penuh atau diblokir.
  }
}

function clampRun(value: unknown): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return 1;
  return Math.max(1, Math.min(999, Math.trunc(num)));
}

function localDateStamp(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}${m}${day}`;
}

function buildSampleId(label: SampleLabel, unitId: string, dateStamp: string, runNo: number): string {
  const safeUnit = unitId.trim() || "U1";
  return `${label}-${safeUnit}-${dateStamp}-${String(runNo).padStart(2, "0")}`;
}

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
  const [draft, setDraft] = useState<SamplingDraft>(loadDraft);
  const [customSampleId, setCustomSampleId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [startMessage, setStartMessage] = useState<string | null>(null);
  const canStart = progress.reason === "idle" && latest?.data_origin === "DEVICE";
  const unitId = latest?.unit_id || "U1";
  const runNo = draft.runByLabel[draft.label];
  const sampleId = customSampleId ?? buildSampleId(draft.label, unitId, localDateStamp(now), runNo);

  useEffect(() => {
    saveDraft(draft);
  }, [draft]);

  function selectLabel(nextLabel: SampleLabel) {
    setDraft((current) => ({ ...current, label: nextLabel }));
    setCustomSampleId(null);
  }

  function changeRunNo(nextValue: string) {
    const parsed = clampRun(nextValue);
    setDraft((current) => ({
      ...current,
      runByLabel: { ...current.runByLabel, [current.label]: parsed },
    }));
    setCustomSampleId(null);
  }

  async function handleStartSampling() {
    const trimmedId = sampleId.trim();
    if (!trimmedId) {
      setStartMessage("Isi ID sampel dulu sebelum memulai.");
      return;
    }
    setStarting(true);
    setStartMessage(null);
    try {
      await startSampling({ sample_id: trimmedId, label: draft.label });
      setStartMessage(`Perintah terkirim (${trimmedId} · ${draft.label}). Menunggu fase Baseline.`);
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
          <div className="sampling-fields">
            <label className="sampling-field">
              <span>Tipe kopi</span>
              <select
                value={draft.label}
                onChange={(event) => selectLabel(event.target.value as SampleLabel)}
                disabled={!canStart || starting}
              >
                <option value="FRESH">FRESH</option>
                <option value="AGING">AGING</option>
                <option value="STALE">STALE</option>
              </select>
            </label>
            <label className="sampling-field sampling-field-run">
              <span>Percobaan ke</span>
              <input
                type="number"
                min={1}
                max={999}
                value={runNo}
                onChange={(event) => changeRunNo(event.target.value)}
                disabled={!canStart || starting}
              />
            </label>
            <label className="sampling-field sampling-field-id">
              <span>ID sampel dikirim</span>
              <input
                type="text"
                maxLength={128}
                value={sampleId}
                onChange={(event) => setCustomSampleId(event.target.value)}
                disabled={!canStart || starting}
              />
            </label>
          </div>
          <div className="sampling-actions">
            <button
              className="btn btn-main"
              type="button"
              onClick={() => void handleStartSampling()}
              disabled={!canStart || starting || !sampleId.trim()}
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
