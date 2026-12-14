# CoffeeNose Hardware Verification Checklist

**Evidence state: USER/DESIGN CONFIRMED; independent measurements not recorded.** The user confirms the received PCB configuration matches the supplied EasyEDA design, including sensor map, I²C routing and power-distribution configuration. This is not **VERIFIED BY INDEPENDENT MEASUREMENT**. Do not infer numeric rails, safe ADC input range, current capacity, or sensor performance from that confirmation.

Record each check with date/time, hardware revision, operator, instruments and calibrated status, procedure, measured values, pass/fail, and photo/schematic reference. Do not publish secrets or personal data.

## Current evidence gate

| Item | Current status | Evidence |
|---|---|---|
| PCB identity/configuration, intended board and design conformity | VERIFIED BY USER / DESIGN | User confirms received PCB matches the provided design; no independent marking/revision measurement recorded |
| S1–S6 sensor/channel/RL map | VERIFIED BY USER / DESIGN; VERIFIED FROM SOURCE (metadata) | User confirms mapping; no independent continuity or resistor measurement recorded |
| SDA/SCL GPIO6/7 and ADS addresses 0x48/0x49 | VERIFIED BY USER / DESIGN; VERIFIED FROM SOURCE (gated configuration) | User confirms configuration; no independent continuity, chip marking or ACK measurement recorded |
| Voltage/power-distribution configuration | VERIFIED BY USER / DESIGN | User confirms it matches design; actual numeric rail/input readings and current capacity remain UNKNOWN |
| ADC activation / physical telemetry | NOT YET AUTHORIZED FOR TEST | Await explicit user readiness and resolve/check analog input range, ADS supply and signal limits; default remains off |
| Relay/pump/heater operation | BLOCKED / OUT OF SCOPE | Must remain unoperated |
| Independent measurement / VERIFIED ON HARDWARE | None recorded | User confirmation is not independent measurement |

## Before power

- [x] User confirms the received PCB configuration follows the supplied EasyEDA design. Record exact EasyEDA/PCB revision and BOM if available; no independent inspection is claimed.
- [ ] If a future service/debug record requires visual part identification, photograph both board sides and record fitted/unpopulated parts. This is not a prerequisite to treating user-confirmed design mapping as known.
- [ ] Obtain exact datasheets for the fitted ESP32-C3 board, ADS1115 modules/chips, all six MQ sensor models, level shifter, NPN/relay, D1 and power supply.
- [x] User confirms I²C routing, ADS addresses and S1–S6 design mapping match the PCB design. No continuity meter or ACK result has been reported.
- [x] User confirms voltage/power-distribution configuration matches the design. No numeric rail/input readings, current-capacity result or safety margin has been reported.
- [ ] If independent verification is desired before ADC testing, trace I²C/channel continuity and identify actual RL/topology/tolerance with power disconnected.
- [ ] Before applying sensor/ADC power, obtain/confirm supply source rating, J1 polarity/protection, current capacity, wiring ratings and grounding. User/design conformity alone does not establish actual numeric or transient limits.
- [ ] If independently validating the design power claim, check USB/J1 power-path behavior around D1 and whether USB can energize sensor heaters. No such measurement is recorded.
- [ ] Before enabling ADC, identify Q1/Q2 topology and pull-up rails/values; confirm actual I²C levels are within device limits.
- [ ] Before enabling ADC, establish ADS1115 supply and maximum sensor-output/transient voltage against exact datasheet limits and the actual input circuit. User confirmation that rails follow the design is not a measured ADC-safe input-range result.
- [ ] Verify J4 spare A2/A3 routes and ensure they cannot be accidentally connected to an unsafe signal.
- [ ] Inspect relay driver Q3, base resistor, flyback protection, coil rail, GPIO10 active-HIGH behavior, contact isolation/clearance, and J3 COM/NO ratings and wiring. Keep the load disconnected.

## Controlled, supervised electrical checks

- [ ] Hardware owner approves a staged, current-limited power-up procedure. Measure J1 input and each rail (5 V, 3V3, ADC supply, sensor heater rail, pull-ups) before connecting sensor outputs to ADCs.
- [ ] Measure idle and startup current; check temperature/abnormal heating. Confirm sensor heater current is not drawn from USB/ESP32 GPIO.
- [ ] Verify GPIO6/7 I²C waveforms and high levels on both sides of Q1/Q2; verify bus pull-ups and clock/data behavior at the intended bus speed.
- [ ] If independently validating the ADC modules, confirm ADS1115 identities by component markings plus bus behavior. User confirms intended addresses; ACK alone does not establish chip identity.
- [ ] Verify the actual sensor-to-channel map with safe, isolated stimulus/measurement; do not infer channel identity from the firmware array.
- [ ] With inputs disconnected from potentially unsafe sensor circuits, apply only documented safe test voltages and verify ADS gain/voltage conversion against a calibrated meter/reference across the intended range.
- [ ] Confirm failure/null handling using a controlled disconnected/unavailable channel test; confirm valid zero is distinguishable from failure without exceeding ratings.
- [ ] Determine MQ-7 heater drive/cycle requirements from the exact fitted sensor datasheet and circuit. No heater-control test is authorized; do not run the heater.
- [ ] Verify sensor warm-up/stabilization requirements and current/thermal budget for all heaters operating together.
- [ ] Verify relay logic only with the load disconnected and under hardware-owner supervision. Confirm GPIO10 active-HIGH and default/reset/boot state before considering an output test.
- [ ] Keep pump and all external loads disconnected until voltage, current, polarity, suppression, relay contact rating and wiring are independently verified.
- [ ] Record calibration requirements and sensor-specific calibration plan. Do not report MQ output as ppm without validated sensor-specific calibration.

## Firmware release gates (documentation audit only; not an authorization)

- [ ] User confirms the intended ESP32-C3 SuperMini; PlatformIO builds with generic `esp32-c3-devkitm-1`. Confirm upload/USB behavior only when the device is connected; compile success does not prove board identity.
- [x] Firmware source requests GPIO6/7 explicitly in the opt-in ADC path and both ADS objects share `Wire`; this is source verification, not measured continuity.
- [ ] Review `GAIN_ONE`, ADS full-scale/usable input range, sensor circuit maximum, startup transients and fault cases before enabling `COFFEENOSE_ENABLE_ADC`.
- [ ] Verify firmware S1–S6 index/address/channel array against continuity-verified physical channels.
- [ ] Obtain exact fitted MQ-7 manufacturer/revision datasheet and define heater cycle/measurement semantics against an owner-approved circuit; current firmware has no MQ-7-specific handling and the infographic does not show a dedicated heater switch.
- [ ] Keep GPIO10 and relay disabled unless a separately approved safety review and test plan exist.
- [ ] Run host/unit tests and compile-only checks separately from physical tests. Upload is a user action; do not claim it occurred from a successful build.
- [ ] Preserve MQTT v1, canonical data meanings, volts, null-vs-zero semantics, and CSV v1.
- [ ] Before any device MQTT test, obtain owner-approved physical device credentials and a device-reachable, explicitly secured broker configuration. Local SIMULATED test credentials are not device credentials; do not widen the current loopback listener as part of this checklist.

## Evidence outcome

User/design-confirmed configuration is not globally BLOCKED: PCB design conformity, intended mapping, I²C pins/addresses and power-distribution configuration are **VERIFIED BY USER / DESIGN**. Independent measurements, actual numeric rails/input maxima/current capacity, exact ADS identity, sensor response and gas calibration remain **UNKNOWN**. ADC testing is pending explicit user readiness and safe input-range review; relay, pump and MQ-7 heater operation remain blocked. No result is **VERIFIED ON HARDWARE** by independent measurement.
