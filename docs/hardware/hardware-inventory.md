# CoffeeNose Hardware Inventory and Evidence Register

## Evidence classifications

- **VERIFIED FROM DESIGN** — explicitly shown in the user-provided `Infografis_E-Nose_6_Sensor_ESP32-C3.pdf` (EasyEDA Schematic1/PCB1). This establishes design intent, not assembled-board state.
- **VERIFIED FROM USER** — directly specified by the user in the hardware mapping accompanying that PDF.
- **VERIFIED FROM PHOTO** — visually established by a photo of the physical item; no current photo-level pin/net tracing or component-population verification is claimed here.
- **VERIFIED FROM SOURCE** — present in checked-in firmware/configuration; not proof of physical wiring.
- **VERIFIED BY USER / DESIGN** — the user confirms the received PCB configuration matches the provided design. This is not independent measurement.
- **VERIFIED ON HARDWARE** — measured/inspected on the assembled hardware under a documented procedure. No such verification is claimed in this register.
- **UNKNOWN** — no sufficient evidence.

For a fact supported by both the user and design, both statuses are listed. User confirmation does not upgrade a fact to VERIFIED ON HARDWARE or VERIFIED BY INDEPENDENT MEASUREMENT.

## User confirmation (2026-12-11)

The user confirms that the received CoffeeNose PCB identity/configuration, S1–S6 mapping, GPIO6/7 I²C routing, ADS1115 addresses, and voltage/power-distribution configuration conform to the lecturer-provided EasyEDA design. Classify these as **VERIFIED BY USER / DESIGN**. No independent measurements, numeric rail/input readings, instrument details, or component-level test results were supplied. Do not invent them.

## User-supplied official mapping

| Position | Sensor model | ADC / channel | Load resistor (RL) | Evidence |
|---|---|---|---:|---|
| S1 | MQ-135 | ADS1, `0x48`, A0 | 10 kΩ | VERIFIED BY USER / DESIGN |
| S2 | MQ-3 | ADS1, `0x48`, A1 | 200 kΩ | VERIFIED BY USER / DESIGN |
| S3 | MQ-2 | ADS1, `0x48`, A2 | 20 kΩ | VERIFIED BY USER / DESIGN |
| S4 | MQ-7 | ADS1, `0x48`, A3 | 10 kΩ | VERIFIED BY USER / DESIGN |
| S5 | MQ-4 | ADS2, `0x49`, A0 | 10 kΩ | VERIFIED BY USER / DESIGN |
| S6 | MQ-8 | ADS2, `0x49`, A1 | 10 kΩ | VERIFIED BY USER / DESIGN |

The user confirms the received board follows this mapping (**VERIFIED BY USER / DESIGN**). Individual resistor values, ADC identity, and net continuity have not been independently measured.

### Per-sensor evidence status

| Sensor | User/design mapping | ADC reading | Sensor response | Gas calibration |
|---|---|---|---|---|
| S1 MQ-135 | VERIFIED BY USER / DESIGN | NOT TESTED | NOT VERIFIED | NOT VERIFIED |
| S2 MQ-3 | VERIFIED BY USER / DESIGN | NOT TESTED | NOT VERIFIED | NOT VERIFIED |
| S3 MQ-2 | VERIFIED BY USER / DESIGN | NOT TESTED | NOT VERIFIED | NOT VERIFIED |
| S4 MQ-7 | VERIFIED BY USER / DESIGN | NOT TESTED | NOT VERIFIED | NOT VERIFIED |
| S5 MQ-4 | VERIFIED BY USER / DESIGN | NOT TESTED | NOT VERIFIED | NOT VERIFIED |
| S6 MQ-8 | VERIFIED BY USER / DESIGN | NOT TESTED | NOT VERIFIED | NOT VERIFIED |

Mapping confirmation does not establish physical sensor response or concentration measurement. No DEVICE-origin ADC telemetry has been observed.

## Controller, buses and connectors

| Item | Design/user mapping | Evidence/status |
|---|---|---|
| Board | ESP32-C3 SuperMini | VERIFIED BY USER / DESIGN; no independent marking/revision inspection recorded |
| I²C SDA / SCL | GPIO6 / GPIO7 | VERIFIED BY USER / DESIGN; VERIFIED FROM SOURCE; no independent continuity/level measurement recorded |
| Relay control | GPIO10, active HIGH through Q3 NPN | VERIFIED FROM USER; VERIFIED FROM DESIGN; firmware does not operate it; physical circuit/polarity UNKNOWN |
| ADS1 / ADS2 | ADS1115 at `0x48` / `0x49` | VERIFIED BY USER / DESIGN; no independent chip marking, address ACK or strap check recorded |
| Sensor conversion path | All six sensor channels use external ADS1115, not ESP32 internal ADC | VERIFIED FROM USER; VERIFIED FROM DESIGN |
| Q1/Q2 | I²C level shifter, 3.3 V ↔ 5 V | VERIFIED FROM DESIGN; exact topology, direction, pull-up rails and assembled behavior UNKNOWN |
| J1 | 5 V input and GND | Configuration VERIFIED BY USER / DESIGN; source rating, actual numeric rail, current capacity and protection UNKNOWN |
| J2 | Additional 3.3 V I²C: 3V3, GND, SCL_3V3, SDA_3V3 | VERIFIED FROM DESIGN; physical pinout/continuity UNKNOWN |
| J3 | Relay COM/NO contacts | VERIFIED FROM DESIGN; contact ratings and external load wiring UNKNOWN |
| J4 | Spare ADS2 A2/A3 analog inputs, diagram labels 0–5 V | VERIFIED FROM DESIGN; electrical safety and actual route UNKNOWN |
| D1 / USB power path | Diagram indicates J1 5 V feeds ESP 5V through D1 and USB does not power sensors | VERIFIED FROM DESIGN; isolation/current direction on assembled board UNKNOWN |
| Power distribution | J1 5 V design distribution to sensor heaters, ADS1115, relay, pull-ups and power LED | VERIFIED BY USER / DESIGN as matching received PCB; no independent rail/current/thermal measurements recorded |

The diagram shows six sensor positions and PCB footprints, but footprints are not evidence of component population. No current physical board photo establishes the official mapping or any voltage.

## Firmware correspondence (source only)

`firmware/src/main.cpp` and `firmware/platformio.ini` currently establish:

- `COFFEENOSE_ENABLE_ADC=0`; acquisition is disabled by default. An explicit opt-in PlatformIO env is available for later supervised tests.
- If enabled, code calls `Wire.begin(6, 7)` exactly once and passes the same `Wire` instance to both ADS1115 objects at `0x48` and `0x49`.
- It uses a source configuration table matching S1–S6 sensor labels, ADC addresses/channels and user/design RL values; RL is metadata only and is not used for ppm/calibration.
- It uses `GAIN_ONE`, reads channels `{0,1,2,3,0,1}`, and converts counts using `computeVolts()`.
- `platformio.ini` selects `esp32-c3-devkitm-1`, not a SuperMini-specific profile. It is marked provisional; exact compatibility is UNKNOWN.
- No relay GPIO initialization or actuation exists. GPIO10 is not configured.
- No MQ-7-specific heater cycle, timing, or measurement handling exists. The exact fitted model datasheet remains unverified.
- Firmware represents failed/unavailable/non-finite channel values as null; a successful numeric zero remains a reading. It does not establish that any physical voltage is safe.

No item in this inventory is VERIFIED ON HARDWARE unless a later dated checklist entry explicitly records the measurement, instrument/procedure, operator and result.
