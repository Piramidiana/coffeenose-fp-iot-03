"""Jembatan CoffeeNose: data dari alat (Serial atau MQTT) -> backend HTTP.

Backend hanya menerima POST /api/v1/measurements, jadi skrip ini membaca
JSON dari alat, melengkapi kolom yang dibutuhkan backend, lalu mengirimnya.

Nilai sensor TIDAK diubah. Yang ditambahkan skrip hanya metadata:
schema_version, timestamp_iso (jam laptop), data_origin=DEVICE, message_id.
co2_ppm, temp_c, rh_pct dikirim null karena PCB ini tidak punya sensornya.

Contoh:
  python bridge.py --serial COM5
  python bridge.py --mqtt 127.0.0.1
"""
from __future__ import annotations

import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import math
import sys
import threading
import time
from datetime import datetime, timezone
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

PHASES = {"IDLE", "BASELINE", "SAMPLING", "RECOVERY", "ERROR"}
LABELS = {"FRESH", "AGING", "STALE"}
CHANNELS = ("s1", "s2", "s3", "s4", "s5", "s6")
MAX_SAMPLE_ID_LEN = 128


def parse_start_payload(raw_body: bytes) -> tuple[str | None, str | None]:
    if not raw_body or not raw_body.strip():
        return None, None
    try:
        data = json.loads(raw_body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValueError("Body JSON tidak valid.") from exc
    if not isinstance(data, dict):
        raise ValueError("Body JSON harus berupa objek.")

    sample_id = data.get("sample_id")
    if sample_id is not None:
        if not isinstance(sample_id, str):
            raise ValueError("sample_id harus berupa teks.")
        sample_id = sample_id.strip()
        if not sample_id or len(sample_id) > MAX_SAMPLE_ID_LEN or any(ord(ch) < 32 for ch in sample_id):
            raise ValueError(f"sample_id tidak valid (1-{MAX_SAMPLE_ID_LEN} karakter tanpa karakter kontrol).")

    label = data.get("label")
    if label is not None:
        if not isinstance(label, str):
            raise ValueError("label harus berupa teks.")
        label = label.strip().upper()
        if label not in LABELS:
            raise ValueError("label harus salah satu dari: FRESH, AGING, STALE.")

    return sample_id, label


class Bridge:
    def __init__(self, api, sample_id=None, label=None, cycle_no=None):
        self.url = api.rstrip("/") + "/api/v1/measurements"
        self.sample_id, self.label, self.cycle_no = sample_id, label, cycle_no
        self.meta_lock = threading.Lock()
        self.counter = 0
        self.sent = 0
        self.control = None

    def set_sample_metadata(self, sample_id=None, label=None):
        with self.meta_lock:
            if sample_id is not None:
                self.sample_id = sample_id
            if label is not None:
                self.label = label

    def get_sample_metadata(self):
        with self.meta_lock:
            return self.sample_id, self.label, self.cycle_no

    def build(self, raw: dict):
        phase = str(raw.get("phase", "IDLE")).upper()
        if phase not in PHASES:
            raise ValueError(f"phase tidak dikenal: {phase}")
        if all(not isinstance(raw.get(ch), (int, float)) for ch in CHANNELS):
            raise ValueError("semua sensor null (ADS1115 tidak terdeteksi, cek 5V di J1 lalu tekan RST), tidak dikirim")
        unit = str(raw.get("unit_id") or "U1")
        sample_id, label, cycle_no = self.get_sample_metadata()
        self.counter += 1
        now = datetime.now(timezone.utc)
        payload = {
            "schema_version": "1.0",
            "timestamp_iso": now.isoformat().replace("+00:00", "Z"),
            "unit_id": unit,
            "sample_id": sample_id or str(raw.get("sample_id") or "SAMPLE-01"),
            "label": label if label is not None else raw.get("label"),
            "cycle_no": int(cycle_no if cycle_no is not None else raw.get("cycle_no", 0)),
            "phase": phase,
            "co2_ppm": None,
            "temp_c": None,
            "rh_pct": None,
            "data_origin": "DEVICE",
            "message_id": f"{unit}-{int(now.timestamp() * 1000)}-{self.counter}",
        }
        for ch in CHANNELS:
            v = raw.get(ch)
            payload[ch] = float(v) if isinstance(v, (int, float)) and math.isfinite(v) else None
        return payload

    def handle_line(self, line: str):
        start, end = line.find("{"), line.rfind("}")
        if start < 0 or end <= start:
            return  # bukan JSON (log biasa), abaikan
        try:
            raw = json.loads(line[start : end + 1])
            if self.control is not None:
                self.control.record_phase(raw.get("phase"))
            payload = self.build(raw)
        except (ValueError, TypeError) as exc:
            print(f"[lewati] {exc}: {line.strip()[:80]}")
            return
        self.post(payload)

    def post(self, payload: dict):
        req = Request(
            self.url,
            data=json.dumps(payload).encode(),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urlopen(req, timeout=5) as resp:
                self.sent += 1
                vals = " ".join(f"{c}={payload[c]}" for c in CHANNELS)
                lbl = f" ({payload['label']})" if payload.get("label") else ""
                print(f"[ok {resp.status}] {payload['phase']} {payload['sample_id']}{lbl} {vals}")
        except HTTPError as exc:
            print(f"[ditolak {exc.code}] {exc.read().decode()[:200]}")
        except URLError as exc:
            print(f"[backend tidak terjangkau] {exc.reason} (cek backend jalan di {self.url})")


class SerialControl:
    def __init__(self, bridge=None):
        self.bridge = bridge
        self.serial = None
        self.phase = None
        self.lock = threading.Lock()
        self.ack_event = threading.Event()
        self.command_ack = None
        self.pending_sample_id = None
        self.pending_label = None

    def attach(self, serial_port):
        with self.lock:
            self.serial = serial_port
            self.phase = None

    def detach(self, serial_port):
        with self.lock:
            if self.serial is serial_port:
                self.serial = None
                self.phase = None
                self.pending_sample_id = None
                self.pending_label = None

    def record_phase(self, phase):
        if isinstance(phase, str) and phase in PHASES:
            with self.lock:
                if self.phase != "START_PENDING":
                    self.phase = phase

    def record_command_ack(self, acknowledgement):
        commit_meta = None
        with self.lock:
            self.command_ack = acknowledgement
            if acknowledgement == "CONTROL_STARTED":
                self.phase = "BASELINE"
                if self.pending_sample_id is not None or self.pending_label is not None:
                    commit_meta = (self.pending_sample_id, self.pending_label)
            elif acknowledgement == "CONTROL_ADC_UNAVAILABLE":
                self.phase = "IDLE"
            else:
                self.phase = None
            self.pending_sample_id = None
            self.pending_label = None
            self.ack_event.set()
        if commit_meta is not None and self.bridge is not None:
            self.bridge.set_sample_metadata(*commit_meta)

    def start(self, sample_id=None, label=None):
        with self.lock:
            if self.phase is None:
                return 503, {"detail": "Belum menerima status fase dari ESP32."}
            if self.phase != "IDLE":
                return 409, {"detail": f"Siklus tidak bisa dimulai saat fase {self.phase}."}
            if self.serial is None or not self.serial.is_open:
                return 503, {"detail": "ESP32 belum terhubung melalui serial bridge."}
            self.ack_event.clear()
            self.command_ack = None
            self.pending_sample_id = sample_id
            self.pending_label = label
            self.phase = "START_PENDING"
            try:
                self.serial.write(b"START\n")
                self.serial.flush()
            except Exception:
                self.pending_sample_id = None
                self.pending_label = None
                self.phase = "IDLE"
                return 503, {"detail": "Perintah gagal dikirim ke ESP32."}
        if not self.ack_event.wait(timeout=2):
            with self.lock:
                self.pending_sample_id = None
                self.pending_label = None
                if self.phase == "START_PENDING":
                    self.phase = None
            return 504, {"detail": "ESP32 tidak mengonfirmasi perintah START."}
        with self.lock:
            acknowledgement = self.command_ack
        if acknowledgement == "CONTROL_STARTED":
            response = {"status": "started", "message": "ESP32 memulai fase BASELINE."}
            if sample_id is not None:
                response["sample_id"] = sample_id
            if label is not None:
                response["label"] = label
            return 202, response
        if acknowledgement == "CONTROL_ADC_UNAVAILABLE":
            return 409, {"detail": "ESP32 belum mendeteksi kedua ADS1115; sampling tidak dimulai."}
        return 409, {"detail": "ESP32 sedang menjalankan siklus sampling."}


def run_control_server(control, host, port):
    allowed_origins = {"http://localhost:5173", "http://127.0.0.1:5173"}

    class Handler(BaseHTTPRequestHandler):
        def _json(self, code, payload):
            body = json.dumps(payload).encode("utf-8")
            self.send_response(code)
            origin = self.headers.get("Origin", "")
            if origin in allowed_origins:
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Vary", "Origin")
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_OPTIONS(self):
            origin = self.headers.get("Origin", "")
            if origin not in allowed_origins:
                self._json(403, {"detail": "Origin tidak diizinkan."})
                return
            self.send_response(204)
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Vary", "Origin")
            self.end_headers()

        def do_POST(self):
            if self.path != "/api/v1/sampling/start":
                self._json(404, {"detail": "Endpoint tidak ditemukan."})
                return
            origin = self.headers.get("Origin", "")
            if origin not in allowed_origins:
                self._json(403, {"detail": "Origin tidak diizinkan."})
                return
            length = int(self.headers.get("Content-Length", "0"))
            if length > 1024:
                self._json(413, {"detail": "Request terlalu besar."})
                return
            raw_body = self.rfile.read(length) if length else b""
            try:
                sample_id, label = parse_start_payload(raw_body)
            except ValueError as exc:
                self._json(400, {"detail": str(exc)})
                return
            code, payload = control.start(sample_id=sample_id, label=label)
            self._json(code, payload)

        def log_message(self, fmt, *args):
            print("[control] " + (fmt % args))

    server = ThreadingHTTPServer((host, port), Handler)
    server.daemon_threads = True
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    print(f"Control API aktif di http://{host}:{port} (loopback saja).")
    return server


def run_serial(bridge, port, baud, control_port):
    import serial  # pip install pyserial

    bridge.control = SerialControl(bridge)
    run_control_server(bridge.control, "127.0.0.1", control_port)
    while True:
        try:
            with serial.Serial(port, baud, timeout=2) as ser:
                bridge.control.attach(ser)
                print(f"Terhubung ke {port}. Menunggu data... (Ctrl+C untuk berhenti)")
                while True:
                    line = ser.readline().decode("utf-8", errors="replace")
                    if line:
                        if line.strip().startswith("CONTROL_") and bridge.control is not None:
                            bridge.control.record_command_ack(line.strip())
                            print(f"[control] ESP32: {line.strip()}")
                        else:
                            bridge.handle_line(line)
        except serial.SerialException as exc:
            print(f"Serial terputus: {exc}. Coba lagi 3 detik... (tutup Serial Monitor Arduino!)")
            time.sleep(3)
        finally:
            if "ser" in locals():
                bridge.control.detach(ser)


def run_mqtt(bridge, host, port, topic):
    import paho.mqtt.client as mqtt  # pip install paho-mqtt

    try:
        client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    except AttributeError:
        client = mqtt.Client()
    client.on_connect = lambda c, *a: (c.subscribe(topic), print(f"Terhubung ke broker {host}, topic {topic}"))
    client.on_message = lambda c, u, m: bridge.handle_line(m.payload.decode("utf-8", "replace"))
    client.connect(host, port)
    client.loop_forever()


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    src = ap.add_mutually_exclusive_group(required=True)
    src.add_argument("--serial", metavar="PORT", help="contoh COM5")
    src.add_argument("--mqtt", metavar="HOST", help="alamat broker, contoh 127.0.0.1")
    src.add_argument("--stdin", action="store_true", help="baca baris JSON dari input (untuk uji)")
    ap.add_argument("--baud", type=int, default=115200)
    ap.add_argument("--control-port", type=int, default=8765)
    ap.add_argument("--mqtt-port", type=int, default=1883)
    ap.add_argument("--topic", default="coffeenose/U1/data")
    ap.add_argument("--api", default="http://127.0.0.1:8000")
    ap.add_argument("--sample-id", help="timpa sample_id dari alat, contoh FRESH-U1-20261211-01")
    ap.add_argument("--label", help="timpa label: FRESH / AGING / STALE")
    ap.add_argument("--cycle-no", type=int, help="timpa nomor siklus")
    a = ap.parse_args()

    bridge = Bridge(a.api, a.sample_id, a.label, a.cycle_no)
    try:
        if a.serial:
            run_serial(bridge, a.serial, a.baud, a.control_port)
        elif a.mqtt:
            run_mqtt(bridge, a.mqtt, a.mqtt_port, a.topic)
        else:
            for line in sys.stdin:
                bridge.handle_line(line)
            print(f"Selesai, terkirim: {bridge.sent}")
    except KeyboardInterrupt:
        print(f"\nBerhenti. Terkirim: {bridge.sent}")


if __name__ == "__main__":
    main()
