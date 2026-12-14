"""Jembatan CoffeeNose: data dari alat (Serial atau MQTT) -> backend HTTP.

Backend hanya menerima POST /api/v1/measurements, jadi skrip ini membaca
JSON dari alat, melengkapi kolom yang dibutuhkan backend, lalu mengirimnya.

Nilai sensor TIDAK diubah. Yang ditambahkan skrip hanya metadata:
schema_version, timestamp_iso (jam laptop), data_origin=DEVICE, message_id.
co2_ppm, temp_c, rh_pct dikirim null karena PCB ini tidak punya sensornya.

Contoh:
  python bridge.py --serial COM5
  python bridge.py --mqtt 127.0.0.1
  python bridge.py --stdin < contoh.txt        (uji tanpa alat)
"""
from __future__ import annotations

import argparse
import json
import math
import sys
import time
from datetime import datetime, timezone
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

PHASES = {"IDLE", "BASELINE", "SAMPLING", "RECOVERY", "ERROR"}
CHANNELS = ("s1", "s2", "s3", "s4", "s5", "s6")


class Bridge:
    def __init__(self, api, sample_id=None, label=None, cycle_no=None):
        self.url = api.rstrip("/") + "/api/v1/measurements"
        self.sample_id, self.label, self.cycle_no = sample_id, label, cycle_no
        self.counter = 0
        self.sent = 0

    def build(self, raw: dict):
        phase = str(raw.get("phase", "IDLE")).upper()
        if phase not in PHASES:
            raise ValueError(f"phase tidak dikenal: {phase}")
        if all(not isinstance(raw.get(ch), (int, float)) for ch in CHANNELS):
            raise ValueError("semua sensor null (ADS1115 tidak terdeteksi, cek 5V di J1 lalu tekan RST), tidak dikirim")
        unit = str(raw.get("unit_id") or "U1")
        self.counter += 1
        now = datetime.now(timezone.utc)
        payload = {
            "schema_version": "1.0",
            "timestamp_iso": now.isoformat().replace("+00:00", "Z"),
            "unit_id": unit,
            "sample_id": self.sample_id or str(raw.get("sample_id") or "SAMPLE-01"),
            "label": self.label if self.label is not None else raw.get("label"),
            "cycle_no": int(self.cycle_no if self.cycle_no is not None else raw.get("cycle_no", 0)),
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
                print(f"[ok {resp.status}] {payload['phase']} {vals}")
        except HTTPError as exc:
            print(f"[ditolak {exc.code}] {exc.read().decode()[:200]}")
        except URLError as exc:
            print(f"[backend tidak terjangkau] {exc.reason} (cek backend jalan di {self.url})")


def run_serial(bridge, port, baud):
    import serial  # pip install pyserial

    while True:
        try:
            with serial.Serial(port, baud, timeout=2) as ser:
                print(f"Terhubung ke {port}. Menunggu data... (Ctrl+C untuk berhenti)")
                while True:
                    line = ser.readline().decode("utf-8", errors="replace")
                    if line:
                        bridge.handle_line(line)
        except serial.SerialException as exc:
            print(f"Serial terputus: {exc}. Coba lagi 3 detik... (tutup Serial Monitor Arduino!)")
            time.sleep(3)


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
            run_serial(bridge, a.serial, a.baud)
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
