# Pinout and Wiring Register

This file separates the current official design/user mapping from firmware source and physical verification. It is not a wiring instruction until mappings, electrical levels and continuity are verified against the exact PCB schematic and hardware. See `hardware/hardware-inventory.md` and `hardware/hardware-unknowns.md`.

| Signal / component | Candidate mapping | Status |
|---|---|---|
| MCU | ESP32-C3 API used by `progress_rifki/sketch_dec10a.ino` | VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE; exact module/revision and fitted part unknown |
| I2C initialization | `Wire.begin()` with no arguments | VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE; selected GPIOs depend on board/core and remain UNKNOWN |
| I2C SDA GPIO | GPIO6 in current user mapping / EasyEDA infographic | VERIFIED FROM USER / VERIFIED FROM DESIGN / VERIFIED FROM SOURCE (gated `Wire.begin(6,7)`); physical route/level UNKNOWN |
| I2C SCL GPIO | GPIO7 in current user mapping / EasyEDA infographic | VERIFIED FROM USER / VERIFIED FROM DESIGN / VERIFIED FROM SOURCE (gated `Wire.begin(6,7)`); physical route/level UNKNOWN |
| ADS1115 #1 | Address `0x48`; `Adafruit_ADS1X15.h`; `GAIN_ONE` | VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE; physical presence/address/gain safety unknown |
| ADS1115 #2 | Address `0x49`; `Adafruit_ADS1X15.h`; `GAIN_ONE` | VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE; physical presence/address/gain safety unknown |
| S1 | MQ-135; ADS1115 `0x48`, A0; RL 10 kΩ | Sensor/RL: VERIFIED FROM USER / DESIGN. ADC mapping: VERIFIED FROM SOURCE / USER / DESIGN. Physical population/net UNKNOWN |
| S2 | MQ-3; ADS1115 `0x48`, A1; RL 200 kΩ | Sensor/RL: VERIFIED FROM USER / DESIGN. ADC mapping: VERIFIED FROM SOURCE / USER / DESIGN. Physical population/net UNKNOWN |
| S3 | MQ-2; ADS1115 `0x48`, A2; RL 20 kΩ | Sensor/RL: VERIFIED FROM USER / DESIGN. ADC mapping: VERIFIED FROM SOURCE / USER / DESIGN. Physical population/net UNKNOWN |
| S4 | MQ-7; ADS1115 `0x48`, A3; RL 10 kΩ | Sensor/RL: VERIFIED FROM USER / DESIGN. ADC mapping: VERIFIED FROM SOURCE / USER / DESIGN. Physical population/net UNKNOWN |
| S5 | MQ-4; ADS1115 `0x49`, A0; RL 10 kΩ | Sensor/RL: VERIFIED FROM USER / DESIGN. ADC mapping: VERIFIED FROM SOURCE / USER / DESIGN. Physical population/net UNKNOWN |
| S6 | MQ-8; ADS1115 `0x49`, A1; RL 10 kΩ | Sensor/RL: VERIFIED FROM USER / DESIGN. ADC mapping: VERIFIED FROM SOURCE / USER / DESIGN. Physical population/net UNKNOWN |
| ADC conversion | `computeVolts()` | VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE; not calibration or voltage-limit evidence |
| Sensor sampling interval | `delay(1000)` in main loop | VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE; blocking network behavior can lengthen actual interval |
| PCB labels | Headers labelled 3V3/GND/SCL/SDA; six positions and relay circuit shown | CONFIRMED FROM PROVIDED PCB PHOTO as layout only; no pin/net tracing or voltage measurement |
| Relay control/polarity | GPIO10 → Q3 NPN active HIGH, 5 V K1 coil in current design | VERIFIED FROM USER / DESIGN; physical behavior UNKNOWN; firmware does not implement it; keep output disabled |
| Pump / relay contacts | No verified mapping | UNKNOWN; supply/load/wiring must be checked before any actuation |
| Sensor voltage / ADC analog input | No verified circuit or measurement | UNKNOWN; do not connect/power ADC inputs until safe range and grounds verified |
| I²C level shifting | Q1/Q2 3.3 V ↔ 5 V in current design | VERIFIED FROM DESIGN; topology, pull-ups and safe levels UNKNOWN |
| J1 / USB power path | J1 5 V powers sensors/ADS/relay/pull-ups/LED; diagram says USB does not power sensors | VERIFIED FROM DESIGN; actual rail/isolation behavior UNKNOWN |
| Board profile | ESP32-C3 SuperMini in current user/design mapping; `esp32-c3-devkitm-1` in PlatformIO | VERIFIED FROM USER / DESIGN and SOURCE respectively; profile compatibility UNKNOWN |
| MQ-7 heater handling | S4 is MQ-7 in user/design mapping; no special handling in firmware | VERIFIED FROM USER / DESIGN and SOURCE respectively; exact fitted datasheet, required cycle and circuit capability UNKNOWN |

## Required evidence before firmware enables hardware
- Final schematic PDF/source and BOM for PCB E-NOSE 6 MQ V1.0.
- Clear front/back photos of populated PCB.
- Exact ESP32-C3 SuperMini board/module datasheet or product link; current PlatformIO profile is generic/provisional.
- Sensor model for each S1–S6 and datasheet.
- Exact MQ-7 manufacturer/revision datasheet and verified heater-drive capability/cycle.
- ADS1115 population, address straps, and analog input circuit.
- Relay driver schematic and contact wiring.
- Pump nameplate/datasheet and supply.
- Continuity/voltage checks performed by the hardware owner.
- Level-shifter/pull-up topology and measured high levels; J1/USB/D1 power-path and current checks.
- Safe ADS input/gain analysis and MQ-7-specific heater-cycle review.

Until confirmed, firmware should use a configuration placeholder and safe diagnostics only. Do not instruct the user to connect power based on this candidate table.

The software addresses/channel mapping above do not satisfy these physical-verification requirements.
