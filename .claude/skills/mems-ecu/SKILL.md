---
name: mems-ecu
description: Rover MEMS ECU domain reference for MemsSuite - serial protocol and commands, 0x80/0x7D dataframe byte decoding, analysis thresholds, and how to add or change a fault/analysis check. Use when touching rosco/ (protocol, dataframes, CSV log) or analysis/ code, or when interpreting ECU values or logs.
---

# MEMS ECU reference

> Drafted from the code. Sections marked **TODO (expert)** need confirming by someone who knows the ECUs.

## Protocol

- Commands are single bytes; the ECU echoes the command byte first, then any data. `ECUCommand(id, topic, command, responseSize)` in `rosco/mems-1x/mems-commands.js`; `responseSize` includes the echo byte.
- Full command table with known responses: `rosco/mems-1x/README.md`.
- **Initialisation (1.6):** `0xCA` → `0x75` → `0xD0` (ECU ID, 5 bytes). **1.9** first needs a 5-baud K-line wake-up (`MemsEcu19._initialise` → `kLineInitialisation`): in the browser via Web Serial, on desktop via `wake_mems_19` in `src-tauri/src/main.rs`.
- **Polling:** `ECUReader` (`rosco/mems-ecureader.js`) sends at most one command every 250 ms (a 1.6 dataframe round trip takes ~150 ms), requests `0x80` + `0x7D` every 500 ms, a heartbeat (`0xF4`) every 10 s, and caps the command queue at 4.
- **Dangerous commands:** `0xCC` clear faults, `0xFA` clear all adaptations, actuators (fuel pump, injector `0xF7`, coil `0xF8`) and the adjustment commands write to or drive real hardware. Never send them in tests or examples against a real port; tests use fakes (see `mems-bowser-serial.test.js`, `mems-tauri-serial.test.js`).

## Dataframes (`rosco/mems-dataframe.js`)

Field names encode the source: `_80x07_ManifoldAbsolutePressure` is byte `0x07` of the `0x80` response (after dropping the echo byte). `Dataframe` merges `Dataframe80` and `Dataframe7d`; CSV logs use these names as column headers, so **renaming a field breaks importing older logs**.

Notable `0x80` decodings: RPM = bytes 1–2 big-endian; temperatures = byte − 55 (°C); MAP = raw kPa; battery = byte / 10 (V); throttle pot = byte × 0.02 (V); ignition advance = byte / 2 − 24 (°); coil time = 16-bit × 0.002 (ms); fault bits in bytes `0x0D` (coolant bit 0, intake air bit 1) and `0x0E` (fuel pump bit 1, throttle pot bit 7).

Notable `0x7D` decodings: throttle angle = byte × 0.6; AFR = byte / 10; lambda = byte × 5 (mV); LTFT = byte − 128; STFT = byte − 100; ignition advance offset = byte − 48.

Notable flags: `_80x13_IdleSpeedDeviation` is bytes `0x13`–`0x14` big-endian. `_80x0A_IdleSwitch` reads bit 4 (`0x10`) of byte `0x0A`, as the memsfcr protocol wiki documents for a closed throttle, but on the MEMS 1.6 in the sample logs bit 4 is never set and bit 3 (`0x08`) is set whenever the engine is running, so this byte is not a reliable idle signal; the dashboard detects idle from the throttle voltage and MAP instead. Byte `0x0F` (idle set point) is always 0 on that ECU. `mems-dataframe.test.js` decodes raw frames to pin the offsets, so extend it when changing a decoding.

**TODO (expert):** meaning and units of `_7Dx07_LambdaFrequency`, `_7Dx08_LambdaDutycycle`, `_7Dx09_LambdaStatus` values, `_7Dx13_IdleSpeedOffset`, and differences between 1.3, 1.6 and 1.9 frames.

## Analysis pipeline

1. Each new dataframe → `Analysis.analyse()` (`analysis/analysis.js`) → `OperationalStatus.update(dataframes)`, which feeds the sensor classes (`engine.js`, `thermostat.js`, `battery.js`, `lambda.js`, `map.js`; all extend `Sensor`).
2. `OperationalStatus.operationalFaults` maps a dataframe field name (or a pseudo-field such as `ThermostatFaulty`) to `true`/`false`. The dashboard and charts colour a metric by its field name, so use the real field name where one exists.
3. `Analysis._analyseFaultLog()` counts how many frames each key was faulty and raises the `Fault` (from `analysis-faults.js`) once the count reaches `MIN_FAULTS` (10), deduplicated by fault id.
4. The report loads `app/static/templates/faults/analysis-<fault id with _ → ->.html` for the explanation.

All thresholds are in `analysis/analysis-constants.js` (idle RPM ≤ 1300, operating temperature ≥ 78 °C, MAP ≤ 42 kPa running / ≤ 37 kPa warm idle / 100 kPa engine off, battery ≥ 12.8 V healthy and ≥ 13.2 V charging, lambda 10–900 mV, IAC 30–55 steps, coil time ≤ 6 ms at idle, ...). Change values there, not inline.

**TODO (expert):** the reasoning and sources behind each threshold, and which apply only to SPi or MPi engines.

## Dashboard expected ranges

The green band and status on each dashboard gauge come from `view/gauge-expectations.js`. `engineState(df)` classifies each frame (off, starting, idle, overrun, throttle open), and each adaptive gauge maps that, plus coolant or closed loop, to `{label, ranges}`; `ranges: null` means nothing meaningful is expected. The idle RPM and IAC tables are interpolated by coolant temperature and were derived from one MEMS 1.6 cold-start log, so they are the first values to revisit with more logs. The warm end of the IAC table is deliberately the analysis constants (`MIN_IAC_STEPS`–`MAX_IAC_STEPS` at `ECU_ENGINE_OPERATING_TEMPERATURE`), so the gauge and the IAC fault rule agree. With the dashboard's **Adaptive ranges** switch off, every gauge uses its fixed `ranges` and `highlights` in `dashboard.js`. Gauge ranges are display guidance; fault rules live in `analysis/` and are separate.

## Adding or changing a check

1. Add any new threshold to `analysis-constants.js` with a comment giving the unit and why.
2. Put the logic in the relevant sensor class (or a new `Sensor` subclass) and expose it as a getter on `OperationalStatus`.
3. Wire it into `operationalFaults` under the dataframe field it concerns.
4. Define the `Fault` (id, title, level: `StatusFault` / `StatusWarning` / `StatusInfo`) in `analysis-faults.js` and register it with `_isFaulty(<key>, Faults.X)` in `Analysis._analyseFaultLog()`.
5. Add `app/static/templates/faults/analysis-<id>.html` explaining the fault and what to test mechanically. Analysis is an indication, not a diagnosis; say so where relevant.
6. Add Jest tests next to the sensor (`<sensor>.test.js`) with both a faulty and a working profile; fixtures live in `scripts/fixtures/`.
7. Check the result by importing a CSV log (Import Log) and replaying it: replay runs the same analysis as live data.
