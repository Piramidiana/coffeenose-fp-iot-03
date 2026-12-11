# CoffeeNose Hardware Specification

Status key:
- `CONFIRMED FROM USER INVENTORY/PHOTO`: explicitly supplied or visible.
- `DESIGN REFERENCE ONLY`: shown in a design/infographic, not independently verified on assembled hardware.
- `VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE`: stated/configured in Rifky's firmware or setup evidence; not proof of assembled hardware, electrical connections, or runtime readings.
- `UNKNOWN / NEEDS CONFIRMATION`: evidence is insufficient; do not assume.

## Confirmed inventory / visual evidence
| Item | Status | Notes |
|---|---|---|
| ESP32-C3 | VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE | `progress_rifki/sketch_dec10a.ino` includes ESP32 Arduino Wi-Fi APIs. Exact module/board variant and physical connection remain unverified. |
| PCB E-NOSE 6 MQ V1.0 | CONFIRMED FROM USER PHOTO | Provided PCB photo evidence identifies the board. It does not verify the final schematic/BOM or net connections. |
| Six sensor positions S1–S6 | CONFIRMED FROM USER PHOTO | Six PCB positions/footprints are visible; occupancy and sensor models are not confirmed. |
| ESP32-C3 PCB footprint | CONFIRMED FROM USER PHOTO | Footprint/layout evidence only; exact module fitted and pin mapping remain unverified. |
| PCB headers labelled 3V3/GND/SCL/SDA | CONFIRMED FROM USER PHOTO | Labels do not establish voltage at runtime, pin numbers, wiring continuity, pull-ups, or safe I/O levels. |
| Relay circuit/footprint | CONFIRMED FROM USER PHOTO | Presence of circuit/footprint only; driver, active polarity, contacts, load wiring and operation are unknown. |
| ADS1115 software configuration | VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE | Sketch calls `begin(0x48)` and `begin(0x49)` and selects `GAIN_ONE`; physical population/ACK/identity and safe input configuration are not established. |
| S1–S6 ADC channel mapping | VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE | Source mapping: S1 `0x48/A0`, S2 `0x48/A1`, S3 `0x48/A2`, S4 `0x48/A3`, S5 `0x49/A0`, S6 `0x49/A1`. No schematic/continuity evidence proves these are the assembled PCB nets. |
| Voltage conversion and sample interval | VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE | Source calls `computeVolts()` and waits 1000 ms per loop. This establishes software intent, not measured accuracy or actual wall-clock cadence under blocking conditions. |
| Taffware black pump | CONFIRMED FROM USER INVENTORY | Exact model, voltage, current, flow rate, and polarity unknown. |
| Songle SRD-05VDC-SL-C relay | CONFIRMED FROM USER INVENTORY | Coil is marked 5 V; PCB driver wiring and contact/load arrangement need verification. |
| 3D-printed chamber casing | CONFIRMED FROM USER INVENTORY | Dimensions and air path unknown. |
| 30 ml beaker | CONFIRMED FROM USER INVENTORY | Sample container. |
| Silicone tubing | CONFIRMED FROM USER INVENTORY | Inner/outer diameter unknown. |
| Push-in pneumatic fittings | CONFIRMED FROM USER INVENTORY | Thread/tube dimensions unknown. |
| USB-C 16-pin breakout + headers | CONFIRMED FROM USER INVENTORY | Exact use and wiring unknown. |
| Two-wire jumper cables | CONFIRMED FROM USER INVENTORY | Gauge/current rating unknown. |
| 8-contact sensor socket | CONFIRMED FROM USER INVENTORY | Pin mapping and compatible sensor models unknown. |
| Green 2-pin screw terminal | CONFIRMED FROM USER INVENTORY | Net assignment unknown. |

The current firmware source now contains the above source-derived ADS1115 mapping behind `COFFEENOSE_ENABLE_ADC=0`. This is software integration only: it does not upgrade any evidence status or authorize enabling acquisition.

## Design references only
An earlier PCB infographic depicts:
- ESP32-C3 SuperMini.
- Two ADS1115 ADCs at I2C addresses `0x48` and `0x49`.
- SDA GPIO6 and SCL GPIO7.
- Relay control GPIO10.
- Six sensor channels, with proposed load resistors shown as 10 kΩ, 200 kΩ, 20 kΩ, 10 kΩ, 10 kΩ, 10 kΩ.
These values are NOT verified against the physical PCB photo, schematic, BOM, or assembled board. Do not hardcode them as confirmed configuration.

The earlier infographic's SDA GPIO6, SCL GPIO7, relay GPIO10, dual-ADS1115 addresses and load-resistor values remain design references, not confirmation. Rifky's sketch calls `Wire.begin()` with no explicit pins; that does not identify which GPIOs the board core selected or prove PCB routing.

The concept presentation mentions TGS2602, MQ-135, MQ-3, MH-Z19 CO2, and BME280. Their physical availability and installation are not confirmed by the user's inventory.

## Unknown components / facts
- Exact six gas sensor models and whether each S1–S6 position is populated: `UNKNOWN`. Source channel-to-ADS mapping is recorded above but physical sensor-to-channel mapping remains `UNKNOWN`.
- ADS1115 presence, population, I²C ACK/identity and address straps on assembled board: `UNKNOWN`; only source-requested addresses `0x48`/`0x49` are known.
- Actual ESP32-C3 module/board revision, USB interface and whether the source's board settings match: `UNKNOWN`.
- Final schematic, BOM, and PCB revision correspondence: `NEEDS CONFIRMATION`.
- Actual SDA/SCL GPIOs (implicit `Wire.begin()` source call), I²C voltage/pull-ups and board-core defaults: `UNKNOWN`.
- ADC-to-sensor wiring, analog front-end, common ground, ADS1115 supply/reference, safe input voltage and whether `GAIN_ONE` is electrically safe for the connected signals: `UNKNOWN`.
- Sensor/heater working voltage, current, warm-up and stabilization: `UNKNOWN`.
- Relay driver, GPIO mapping, active level, isolation, contact wiring and whether it is populated/functional: `UNKNOWN`.
- Pump model, voltage/current/polarity, supply rating and relay-to-pump wiring: `UNKNOWN`.
- Solenoid valve: not listed in inventory; availability `UNKNOWN`.
- Activated-carbon filter and clean-air inlet arrangement: not listed; availability `UNKNOWN`.
- MH-Z19 CO2 sensor: not listed; availability `UNKNOWN`.
- BME280 temperature/humidity sensor: not listed; availability `UNKNOWN`.
- Chamber inlet/outlet and pneumatic routing: `UNKNOWN`.
- Sensor warm-up and stabilization time: `UNKNOWN`.
- Calibration method and calibration data: `UNKNOWN`.

## Rules
1. Never infer a component is fitted from a PCB footprint or concept slide.
2. Obtain exact datasheets before choosing voltage, current, ADC gain, heater power, calibration, or gas-concentration calculations.
3. Do not report MQ readings as ppm without a documented sensor-specific calibration.
4. Do not power pump or sensor heaters from ESP32 GPIO or assume USB can supply their load.
5. Do not operate outputs until relay driver and load wiring are verified.
6. Keep unknown hardware configurable and disabled by default.
7. Update this document only when supported by a photo, schematic/BOM, datasheet, measurement, or explicit team confirmation.

## Rifky evidence references and limits

- Source: `progress_rifki/sketch_dec10a.ino` and its accompanying `step_by_step.md`. Software configuration is classified **VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE**.
- Board photos: `progress_rifki/PCB E-NOSE 6 MQ V1.0.HEIC` and `progress_rifki/Bukti alat menyala.HEIC`. PCB layout/label/footprint observations are not electrical verification. A photo described as equipment powered does not establish safe rail voltages, sensor readings, MQTT correctness, or continuous operation.
- CSV and dashboard artifacts are discussed in `docs/migration-plan.md`; they do not establish sensor identity, ADC calibration, or ground-truth sample labels.
- The source/setup folder includes plaintext Wi-Fi credentials. They are deliberately not reproduced here; treat them as exposed and rotate them.
