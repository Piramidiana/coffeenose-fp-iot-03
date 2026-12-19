import json
import threading
import unittest

import bridge


class FakeSerial:
    def __init__(self, on_write):
        self.is_open = True
        self.written = []
        self._on_write = on_write

    def write(self, data):
        self.written.append(data)
        self._on_write(data)

    def flush(self):
        pass


class BridgeControlMetadataTest(unittest.TestCase):
    def test_parse_start_payload_accepts_empty_and_valid_values(self):
        self.assertEqual(bridge.parse_start_payload(b""), (None, None))
        self.assertEqual(bridge.parse_start_payload(b"{}"), (None, None))
        self.assertEqual(
            bridge.parse_start_payload(
                json.dumps({"sample_id": " AGING-U1-20261219-03 ", "label": "aging"}).encode("utf-8")
            ),
            ("AGING-U1-20261219-03", "AGING"),
        )

    def test_parse_start_payload_rejects_invalid_values(self):
        with self.assertRaises(ValueError):
            bridge.parse_start_payload(b"not-json")
        with self.assertRaises(ValueError):
            bridge.parse_start_payload(b"[]")
        with self.assertRaises(ValueError):
            bridge.parse_start_payload(b'{"sample_id": "   "}')
        with self.assertRaises(ValueError):
            bridge.parse_start_payload(b'{"label": "BURNT"}')
        with self.assertRaises(ValueError):
            bridge.parse_start_payload(b'{"sample_id": "BAD\\nID"}')

    def test_start_updates_bridge_metadata_on_control_started(self):
        b = bridge.Bridge("http://127.0.0.1:8000", sample_id="OLD-01", label="FRESH")
        control = bridge.SerialControl(b)
        b.control = control

        def ack_started(_data):
            threading.Timer(0.01, lambda: control.record_command_ack("CONTROL_STARTED")).start()

        ser = FakeSerial(ack_started)
        control.attach(ser)
        control.record_phase("IDLE")

        code, body = control.start(sample_id="STALE-U1-20261219-04", label="STALE")
        self.assertEqual(code, 202)
        self.assertEqual(body["sample_id"], "STALE-U1-20261219-04")
        self.assertEqual(body["label"], "STALE")
        self.assertEqual(ser.written, [b"START\n"])

        payload = b.build(
            {
                "unit_id": "U1",
                "sample_id": "FIRMWARE-DEFAULT",
                "label": "FRESH",
                "cycle_no": 2,
                "phase": "BASELINE",
                "s1": 0.42,
                "s2": 3.81,
                "s3": 0.61,
                "s4": 0.51,
                "s5": 0.25,
                "s6": 0.72,
            }
        )
        self.assertEqual(payload["sample_id"], "STALE-U1-20261219-04")
        self.assertEqual(payload["label"], "STALE")
        self.assertEqual(payload["cycle_no"], 2)
        self.assertEqual(payload["s2"], 3.81)

    def test_start_does_not_change_metadata_when_rejected(self):
        b = bridge.Bridge("http://127.0.0.1:8000", sample_id="KEEP-01", label="FRESH")
        control = bridge.SerialControl(b)
        b.control = control

        def ack_no_adc(_data):
            threading.Timer(0.01, lambda: control.record_command_ack("CONTROL_ADC_UNAVAILABLE")).start()

        ser = FakeSerial(ack_no_adc)
        control.attach(ser)
        control.record_phase("IDLE")

        code, _body = control.start(sample_id="AGING-U1-20261219-02", label="AGING")
        self.assertEqual(code, 409)
        self.assertEqual(b.get_sample_metadata(), ("KEEP-01", "FRESH", None))


if __name__ == "__main__":
    unittest.main()
