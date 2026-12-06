# MemsSuite

MemsSuite (formerly WebMemsFCR) is a diagnostic tool for Rover MEMS engine control units. It connects to MEMS 1.3, 1.6, and 1.9 ECUs through a compatible SPI diagnostic cable and displays live ECU data, actuator controls, adjustments, charts, and diagnostic analysis.

The project is the successor to the original MemsFCR diagnostic application.

![MemsSuite dashboard showing engine speed, manifold pressure, and throttle position gauges](app/static/images/readmeheader.png)

## Features

- Connects to supported Rover MEMS ECUs over a serial diagnostic cable.
- Displays ECU sensor and operating values.
- Reports potential sensor, idle, lambda/O2, battery, MAP, IAC, and other faults.
- Provides a native dashboard with current-value gauges, min/max limits, and expected operating ranges that adapt to the engine's condition (for example, a higher idle speed while the engine is cold).
- Shows live charts with elapsed time, fault highlighting, and historical scrolling.
- Exports ECU data as CSV.
- Displays live communication health in the footer, including a status LED, frame timing, timeouts, incomplete responses, and gaps.
- Exports a privacy-conscious support log with connection events and communication metrics; it does not include raw ECU data, ECU ID, or selected serial-port name.
- Imports a previously exported CSV log for replay and analysis.
- Provides a light and dark theme that follows the system setting or can be chosen from the header.
- Zooms from 75% to 125% in 10% steps with the buttons in the footer, Ctrl + scroll or Ctrl + + / Ctrl + −; the zoom is remembered.
- Provides actuator and adjustment controls where supported by the ECU.

Analysis results are indications based on recorded ECU values and thresholds. They are not a replacement for mechanical or electrical diagnosis.

## Differences from the original MemsFCR application

MemsSuite keeps the familiar diagnostic concepts from the original application but provides a browser-based interface and a different workflow:

- **Dashboard gauges:** The Dashboard uses radial gauges for RPM, MAP, throttle position, IAC position, battery voltage, coolant and intake-air temperature, lambda voltage, fuel trims, air-fuel ratio, and ignition advance. Gauge scales, coloured operating bands, status LEDs, and hover guidance make the current reading easier to interpret.
- **Adaptive ranges:** The green band on a gauge shows the range expected for the engine's current condition, and the status below the gauge names that condition, for example *Within expected range · idle at 11 °C*.
  - **Engine speed and IAC position:** a cold engine is expected to idle faster with the IAC valve further open (warm-up enrichment). The expected range falls as the coolant warms, reaching the normal warm idle range at operating temperature.
  - **Manifold pressure and battery voltage:** have their own expected ranges with the engine off.
  - **Ignition advance:** is judged differently at idle than on overrun or with the throttle open.
  - **Air-fuel ratio:** allows the richer mixture the ECU runs before closed loop.
  - **No expected range:** a gauge with nothing meaningful to expect, such as engine speed with the engine stopped, shows *No expected range* instead of a warning.
  - **Turning them off:** use the **Adaptive ranges** switch at the top of the Dashboard to return to fixed warm-engine ranges; the choice is remembered. The replay condition bar uses the same ranges.
  - **Where the values come from:** the cold-engine values were derived from a MEMS 1.6 cold-start log and are guidance rather than factory specifications. Fault detection on the Analysis tab uses its own rules and is not affected by this setting.
- **CSV replay:** Use **Download Log** to save ECU data and **Import Log** to replay a CSV without connecting to an ECU. Replay runs through the same analysis, fault reporting, dashboard gauges, and charts used for live data.
- **Charts and history:** Charts use elapsed time starting at zero, retain the imported history, show fault overlays and condition explanations, and support scrolling through older time windows.
- **Browser and local operation:** The hosted application uses browser serial communication; the Tauri desktop application uses native Rust serial transport.
- **Client-side diagnostics:** Fault conditions are derived in the browser from the decoded ECU data. The CSV contains measurements; fault IDs and explanations are produced during live processing or replay.

## Using the online application

The hosted application is available at [web.memsfcr.co.uk](https://web.memsfcr.co.uk).

1. Install the appropriate USB serial driver. FTDI VCP drivers are available from the [FTDI website](https://ftdichip.com/Drivers/VCP.htm).
2. Connect the diagnostic cable to the vehicle diagnostic port.
3. Turn the ignition on. The engine does not need to be running to connect.
4. Connect the cable to the computer.
5. Open MemsSuite and click **Connect**.
6. Select the serial/COM port used by the cable.
7. Use the **Dashboard**, **Charts**, **Analysis**, **Actuators**, and **Adjustments** tabs as required.

Use the **Download Log** button to save a CSV recording. Use **Import Log** to replay a CSV recording without connecting to an ECU.
Use **Support Log** to download communication diagnostics for troubleshooting. The export contains connection and timing summaries, recent diagnostic events, the selected ECU version and browser user-agent; it excludes raw ECU data, ECU ID, and selected serial-port name.

## Repository layout

```text
src-tauri/                 Rust serial transport and Tauri desktop application
app/
  static/                 HTML templates, JavaScript, CSS, and images
app/static/scripts/
  analysis/               Client-side analysis and fault rules
  rosco/                  ECU protocol and dataframe handling
  view/                   Dashboard, chart, import, and report UI
e2e/                      Playwright browser tests
docs/                     Project website (GitHub Pages)
tools/                    Website screenshot script
Make.bat                  Windows Tauri build and launch script
Makefile                  macOS Tauri build targets
package.json              JavaScript test dependencies
```

The desktop application is built with Rust and Tauri. Its native serial connection and MEMS protocol transport are in `src-tauri/`; the established HTML/JavaScript frontend remains the WebView UI and continues to implement dataframe decoding, diagnostics, charts, and CSV replay.

## Development prerequisites

- Rust stable with the platform prerequisites listed in the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).
- Tauri CLI 2 (`cargo install tauri-cli --version "^2" --locked`).
- Node.js and npm for JavaScript tests.
- A compatible serial cable and ECU for hardware testing.
- macOS packaging requires the macOS build tools and signing tools when creating signed releases.

## Run and build the Tauri application

From the repository root, start the desktop app in development mode:

```bash
cargo tauri dev
```

Build the native application and platform bundles with:

```bash
cargo tauri build
```

On Windows, `Make.bat` runs the Tauri production build and opens the resulting executable. macOS developers can use the convenience targets in `Makefile`:

```bash
make build
```

## JavaScript tests

Install the Node dependencies and run Jest:

```bash
npm install
npm test
```

The tests cover dataframe parsing, serial adapters, the client-side analysis modules, and the header markup.

Responsive header behaviour is covered by browser tests that use Playwright. Install the browser once, then run them:

```bash
npx playwright install chromium
npm run test:e2e
```

## GitHub Actions

GitHub Actions runs automatically for:

- Pull requests targeting `main`.
- Pushes to `main`.
- Release tags matching `v*.*.*`, such as `v0.2.0`.

Pull requests and `main` pushes run Rust formatting, tests, builds, JavaScript syntax checks, and Jest. A version tag builds and publishes a Windows ZIP (executable and MSI), macOS DMGs for Apple Silicon and Intel, and Linux x86-64 Debian and AppImage packages to a GitHub Release. All builds must succeed before the release is published. The release notes are taken from the version's section in [CHANGELOG.md](CHANGELOG.md), and the release includes a `SHA256SUMS` file and a build provenance attestation for each package, which can be checked with `gh attestation verify <file> --repo royalsreafer/MemsSuite`. The Linux packages are built on Ubuntu 22.04; older distributions may not be compatible.

The macOS builds are ad-hoc signed, not notarized, so macOS may require users to allow them in Privacy & Security. Linux users may need permission to access their serial device. The release workflow uses GitHub-hosted runners and does not require external deployment credentials.

Dependabot opens weekly pull requests for npm, Cargo and GitHub Actions updates.

## Importing and testing a log

An exported CSV can be imported from the application using **Import Log**. The import replays the data through the analysis and charts without requiring an ECU connection.

To try this without an ECU, import [test.import-log.csv](app/static/scripts/fixtures/test.import-log.csv), a short sample log that the automated import tests also use. It is useful for checking log replay, the charts and the analysis report.

## Project website

The project website is a static page in [docs/](docs/), served by GitHub Pages (Settings → Pages → Deploy from a branch → `main`, `/docs`). It has no build step. The download links and version are filled in from the latest GitHub Release when the page loads; without JavaScript they open the releases page.

To preview it locally at http://127.0.0.1:4180/:

```bash
npm run site:serve
```

The screenshots in `docs/images/` are taken from a replay of the sample log, so they never contain data from a real recording. The same command copies that sample log to `docs/memssuite-sample-log.csv`, which the site offers for download. Retake them after a visible change to the app or the sample log:

```bash
npm run site:screenshots
```

## Safety and diagnostic notes

- Only use actuator and adjustment controls when you understand their effect.
- Follow the guidance shown in the application before changing ECU settings.
- Switch the ignition off when instructed so ECU adjustments are saved.
- Always verify reported faults with appropriate electrical and mechanical tests.

## License

See [LICENSE](LICENSE).
