# CoffeeNose Hardware Unknowns and Discrepancy Register

## Evidence labels

Use **VERIFIED BY USER / DESIGN**, **VERIFIED FROM SOURCE**, **VERIFIED FROM PHOTO**, **VERIFIED ON HARDWARE**, **UNKNOWN**, and **BLOCKED** literally. The user confirms the received PCB configuration, mapping, I²C routing/addresses and power-distribution configuration match the provided design. No independent numeric measurements have been reported; do not label user confirmation as independent measurement.

## Hardware facts still unknown

- Independent inspection of exact EasyEDA/PCB revision, fitted part markings, ADS identities/address straps, and physical continuity. User confirms overall received PCB configuration matches design, but no independent measurement is recorded.
- Actual I²C voltage, pull-up values/rails, level-shifter topology/direction, signal levels and transient behavior. User confirms design conformity, not measured numeric results.
- Independent resistor value/tolerance/topology measurements and channel continuity. User confirms intended S1–S6 mapping.
- Numeric ADS supply, analog signal maximum/transients, sensor front-end protection, and whether `GAIN_ONE` is electrically safe. The user confirms voltage configuration follows design, but supplied no readings or component limits.
- Whether J4 0–5 V spare inputs have any divider/protection. The ADS1115's supply-relative analog input limits must be checked; the drawing label alone is not a protection circuit.
- J1 supply rating/current capacity, polarity/protection and measured rail behavior; user confirms power-distribution design conformity only.
- Independent D1/backfeed/USB-J1 behavior measurement; user confirms the intended power arrangement matches design, not test results.
- Heater current, simultaneous load, warm-up/stabilization, thermal limits and required operating profile for each fitted sensor.
- Exact MQ-7 manufacturer/revision datasheet and required heater cycle, sampling timing and valid measurement procedure. Firmware does not control the heater.
- Q3 driver details, GPIO10 reset/boot state and active-HIGH behavior on the assembled board; K1 coil suppression; J3 isolation, ratings and actual load wiring.
- Pump supply/voltage/current/polarity and relay contact wiring. No actuator test is authorized.
- Calibration and sensor-specific conversion method. No MQ ppm conversion is established.

## Discrepancies: firmware vs official user/design mapping

1. **I²C pins:** Gated firmware calls `Wire.begin(6, 7)` once and passes the same `Wire` bus to both ADC objects (**VERIFIED FROM SOURCE**). User confirms the received design routes SDA/SCL accordingly (**VERIFIED BY USER / DESIGN**). Independent logic-level/pull-up measurement remains UNKNOWN.
2. **Board profile:** Official board is ESP32-C3 SuperMini (**VERIFIED FROM USER / DESIGN**); `platformio.ini` selects generic `esp32-c3-devkitm-1` (**VERIFIED FROM SOURCE**) and calls itself provisional. Board-profile compatibility is UNKNOWN.
3. **Sensor models:** User confirms the received PCB sensor mapping follows MQ-135/MQ-3/MQ-2/MQ-7/MQ-4/MQ-8 at S1–S6 (**VERIFIED BY USER / DESIGN**). Gated firmware mirrors names/RL values (**VERIFIED FROM SOURCE**) but does not independently detect them or verify sensor response.
4. **Channel/address order:** Firmware uses ADS indices `{0,0,0,0,1,1}`, addresses `0x48/0x49`, and channels `{0,1,2,3,0,1}`. This matches the official S1–S6 ADC mapping at design level. Physical correspondence is UNKNOWN.
5. **RL values:** Official values are 10 kΩ, 200 kΩ, 20 kΩ, 10 kΩ, 10 kΩ, 10 kΩ (**VERIFIED FROM USER / DESIGN**) and are recorded as firmware metadata. Actual resistors/topology remain UNKNOWN; metadata is not circuit validation and is not used for ppm.
6. **Relay:** Official design specifies GPIO10, active-HIGH Q3 NPN driving a 5 V relay (**VERIFIED FROM USER / DESIGN**). Firmware contains no relay GPIO/output code (**VERIFIED FROM SOURCE**). This is intentionally not implemented; no output may be enabled.
7. **MQ-7:** Official mapping identifies S4 as MQ-7 (**VERIFIED FROM USER / DESIGN**). Firmware records the label but treats acquisition generically and contains no MQ-7 heater cycling/special timing. Exact sensor manufacturer/revision datasheet was not available for verification; the diagram shows J1 5 V heater supply but no separate heater control. Required cycle and circuit capability remain UNKNOWN; do not claim concentration-measurement readiness.
8. **ADC gain/range:** Firmware sets `GAIN_ONE` (±4.096 V PGA full-scale) and calls `computeVolts()` (**VERIFIED FROM SOURCE**). The design depicts sensor/heater and ADS power from 5 V and spare inputs labeled 0–5 V (**VERIFIED FROM DESIGN**). PGA full-scale is not an allowable-input guarantee: pin voltage must also remain within the ADS1115 supply-relative input/absolute limits. Actual ADS supply, conditioning, transients and measured signal maximum are unknown. `computeVolts()` is a scale conversion, not protection or calibration. ADC remains disabled.
9. **Null behavior:** Source emits null for unavailable/non-finite readings and preserves successful zero (**VERIFIED FROM SOURCE**). This is contract-consistent software behavior; physical ADC failure/zero response remains untested.

## Design vs physical documentation discrepancies

- The supplied PDF defines the official design/user mapping; inventory and pinout docs have been refreshed, and gated firmware metadata/I²C-pin source configuration now aligns with it. That does not verify the assembled board.
- Existing PCB-photo evidence is layout/footprint evidence only. User confirmation supplements design evidence but is not independent measurement of nets, component values, rails or device response.
- PDF wording says all six channels are read over I²C via external ADS devices; firmware's ADC implementation remains off in the default environment with an explicit opt-in build environment. Both branches compile, but no physical ADC reads have been tested.
- The drawing says USB does not power sensors and depicts J1 powering heaters/ADS/relay/pull-ups/LED, but this has not been measured on an assembled board.

## No architecture or contract change

User/design-confirmed configuration is no longer globally UNKNOWN/BLOCKED. Remaining numeric electrical limits, ADC input maxima, independent component verification, sensor response and calibration are still UNKNOWN. ADC remains off by default and must only be built/uploaded for testing after the user explicitly says ready; relay/pump/heater operation remains out of scope. MQTT v1, canonical meanings and CSV v1 are unchanged.
