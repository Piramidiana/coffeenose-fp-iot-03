# Pinout and Wiring Register

This file separates software-source mapping from physical verification. It is not a wiring instruction until mappings, electrical levels and continuity are verified against the exact PCB schematic and hardware.

| Signal / component | Candidate mapping | Status |
|---|---|---|
| MCU | ESP32-C3 API used by `progress_rifki/sketch_dec10a.ino` | VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE; exact module/revision and fitted part unknown |
| I2C initialization | `Wire.begin()` with no arguments | VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE; selected GPIOs depend on board/core and remain UNKNOWN |
| I2C SDA GPIO | Not specified in Rifky source | UNKNOWN; GPIO6 in older infographic is design-only |
| I2C SCL GPIO | Not specified in Rifky source | UNKNOWN; GPIO7 in older infographic is design-only |
| ADS1115 #1 | Address `0x48`; `Adafruit_ADS1X15.h`; `GAIN_ONE` | VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE; physical presence/address/gain safety unknown |
| ADS1115 #2 | Address `0x49`; `Adafruit_ADS1X15.h`; `GAIN_ONE` | VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE; physical presence/address/gain safety unknown |
| S1 | ADS1115 `0x48`, channel A0 | VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE; PCB net and fitted sensor unknown |
| S2 | ADS1115 `0x48`, channel A1 | VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE; PCB net and fitted sensor unknown |
| S3 | ADS1115 `0x48`, channel A2 | VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE; PCB net and fitted sensor unknown |
| S4 | ADS1115 `0x48`, channel A3 | VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE; PCB net and fitted sensor unknown |
| S5 | ADS1115 `0x49`, channel A0 | VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE; PCB net and fitted sensor unknown |
| S6 | ADS1115 `0x49`, channel A1 | VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE; PCB net and fitted sensor unknown |
| ADC conversion | `computeVolts()` | VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE; not calibration or voltage-limit evidence |
| Sensor sampling interval | `delay(1000)` in main loop | VERIFIED FROM SOURCE / NOT VERIFIED ON HARDWARE; blocking network behavior can lengthen actual interval |
| PCB labels | Headers labelled 3V3/GND/SCL/SDA; six positions and relay circuit shown | CONFIRMED FROM PROVIDED PCB PHOTO as layout only; no pin/net tracing or voltage measurement |
| Relay control/polarity | No confirmed mapping; GPIO10 only appears in prior design infographic | UNKNOWN; keep output disabled |
| Pump / relay contacts | No verified mapping | UNKNOWN; supply/load/wiring must be checked before any actuation |
| Sensor voltage / ADC analog input | No verified circuit or measurement | UNKNOWN; do not connect/power ADC inputs until safe range and grounds verified |

## Required evidence before firmware enables hardware
- Final schematic PDF/source and BOM for PCB E-NOSE 6 MQ V1.0.
- Clear front/back photos of populated PCB.
- Exact ESP32-C3 board/module datasheet or product link.
- Sensor model for each S1–S6 and datasheet.
- ADS1115 population, address straps, and analog input circuit.
- Relay driver schematic and contact wiring.
- Pump nameplate/datasheet and supply.
- Continuity/voltage checks performed by the hardware owner.

Until confirmed, firmware should use a configuration placeholder and safe diagnostics only. Do not instruct the user to connect power based on this candidate table.

The software addresses/channel mapping above do not satisfy these physical-verification requirements.
