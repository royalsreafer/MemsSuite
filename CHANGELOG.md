# Changelog

All notable changes to MemsSuite are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]
### Added

- Zoom: make everything in MemsSuite smaller or larger, from 75% to 125% in 10% steps. Use the − and + buttons at the bottom right of the window, Ctrl + scroll (or pinch on a trackpad), or Ctrl + + and Ctrl + − (⌘ on a Mac). Click the percentage or press Ctrl + 0 to return to 100%. The zoom is remembered, and the buttons stay visible when the communication footer is collapsed.

## [0.2.0] - 2026-12-06
### Added

- Adaptive gauge ranges: the expected range on each gauge now follows the engine's condition instead of assuming a warm idle. A cold engine is expected to idle faster with the IAC valve further open (warm-up enrichment), falling as the coolant warms; manifold pressure and battery voltage have their own expectations with the engine off; ignition advance distinguishes idle from overrun and open throttle; air-fuel ratio allows the richer mixture of open loop; and gauges with nothing meaningful to expect, such as engine speed with the engine stopped, say so instead of reporting "outside expected range". The gauge status names the condition it was judged against, and the replay condition bar uses the same ranges.
- An **Adaptive ranges** switch on the dashboard turns this off to return to the fixed warm-engine ranges. The choice is remembered.

### Changed

- The ignition advance gauge now reads up to 40° so overrun and open-throttle timing stays on the scale.

## [0.1.3] - 2026-12-06
### Fixed

- In the dark theme, the adjustment names on ECU Data & Tuning (such as Idle Speed Offset and STFT) and the component names on Test Components (such as Fuel Pump) were invisible, and the − and + buttons were faint. They are now readable.

## [0.1.2] - 2026-12-05
### Changed

- During log replay, the small history charts under the dashboard gauges now follow the replayed frame, showing the readings leading up to it, instead of always showing the end of the log. Live data still shows the newest readings.
- Updated the GitHub Actions used for builds and releases to their current major versions, and the test tooling to Jest 30 and Playwright 1.65.2; removed unused test dependencies.

### Fixed

- GitHub Releases no longer include stray files from the old MemsFCR packaging (`dmgspec.json`, icons and plists) alongside the packages, as happened in 0.1.1.
- The log replay condition bar no longer runs off the side of the screen for long logs. Consecutive frames with the same condition are drawn as one segment, so the bar always fits, and clicking it still jumps to the frame under the pointer.

## [0.1.1] - 2026-12-05
### Added

- Each GitHub Release now includes a `SHA256SUMS` file and a build provenance attestation for every package, so downloads can be verified.
- Dependabot keeps npm, Cargo and GitHub Actions dependencies up to date.

### Changed

- GitHub Release notes are taken from this changelog instead of being generated from commit titles.
- Release builds install a prebuilt Tauri CLI instead of compiling it, and CI caches Rust builds, so both finish faster.

### Fixed

- The idle switch (ECU data, Charts) always showed 0. It now reads the closed-throttle bit the ECU reports.
- Idle speed deviation was built from the wrong byte, mixing in the fuel pump and throttle pot fault flags. It now reads the correct value from the ECU.

## [0.1.0] - 2026-12-05
### Changed

- Log replay is smoother: gauges now ease between frames during playback instead of jumping, while seeking, importing and starting playback still snap straight to the frame.
- The replay condition bar and its Normal, Warnings and Faults summary are built once when a log is imported rather than on every frame, so playback of long logs no longer stutters.

### Fixed

- Outline buttons in the header (such as Connect, Disconnect, Pause and the session and log buttons) are now readable in the dark theme.

## [0.0.5] - 2026-12-01
### Added

- Dark theme with a header toggle (Auto, Light, Dark). Auto follows the system setting and the choice is remembered. Charts and gauges restyle immediately when the theme changes.
- Screenshot of the dashboard in the README.
- Jest tests for the header markup and theme logic, and Playwright browser tests (`npm run test:e2e`) for startup, the responsive header, tab switching, theme switching, offline fonts and importing untrusted logs.
- Brian Baas credited as co-author in the licence, footer and page metadata.

### Changed

- Redesigned the header: tabs use an underline style, and the actions are grouped (Connect, Disconnect and Pause; session and log buttons) with a compact Console Debug switch. Actions sit beside the tabs on wide screens and wrap below them, left-aligned, on narrower screens.
- The header stays pinned on desktop and scrolls away on phones, where the tabs scroll sideways. Content is no longer hidden under the header.
- Updated Bootstrap from 5.2.2 to 5.3.8.
- Bundled the Barlow font locally instead of loading it from Google Fonts, so the interface renders the same offline, including in the desktop application.
- Updated the copyright year to 2026.
- Updated Rust and JavaScript dependencies, moved to Rust edition 2024 (minimum Rust 1.95), and replaced the Tauri dialog plugin with the `rfd` crate for native file dialogs.
- CI now runs Clippy with warnings denied and the Playwright browser tests, and installs npm packages without `--force`.

### Fixed

- Values from imported CSV logs, ECU data, file names and error messages are now shown as text rather than parsed as HTML, so a crafted log can no longer inject script into the application.
- Serial communication in the desktop application no longer runs on the window's main thread, so the interface stays responsive during ECU reads and the MEMS 1.9 wake-up.
- The desktop application can only save a log to the location chosen in the save dialog.
- MEMS 1.9 K-line initialisation over Web Serial no longer fails with an undefined-property error and now passes the command and response size in the correct order.
- The serial port list in the desktop application reports when no ports are found or the list cannot be read, and builds the list safely from port names.
- The ECU connection error dialog no longer stacks reload handlers when it is shown more than once.
- The analysis report shows fault titles even if a fault description fails to load, and no longer displays an error page as report content.
- The dataframe interval warning now reports the requested interval, and a response that does not match the command is logged.
- Tab accessibility: each tab now controls the correct panel, panels have the `tabpanel` role, and the Dashboard tab is active in the initial markup.
- Removed duplicate viewport meta tags and the obsolete `X-UA-Compatible` tag.
- Guide text and modal header colours no longer rely on fixed light backgrounds.

### Removed

- Unused `appdmg` and `macos-alias` packages. They were not used by any build, caused `npm install` to fail on Windows and Linux without `--force`, and carried two high-severity audit findings.
- Unused front-end files: the module shims, import map, standalone Popper and Bootstrap ES module copies, empty tooltip setup, and an unreferenced version-tracking script.

## [0.0.4] - 2026-11-30

### Added

- Release packages for macOS (Apple Silicon and Intel) and Linux x86-64 (Debian and AppImage).

### Fixed

- Fixed the first frame loading incorrectly and gauges locking to the wrong frame.

## [0.0.3] - 2026-11-17

### Added

- Start a new diagnostic session without restarting the application.
- Use a native save dialog when downloading ECU logs.

## [0.0.2] - 2026-10-24

### Added

- Renamed the application from WebMemsFCR to MemsSuite.
- Added the Tauri desktop runtime and native serial transport foundation.

## [0.0.1] - 2026-10-24

### Added

- Added circuit and sensor status gauges to the live dashboard.

[unreleased]: https://github.com/royalsreafer/MemsSuite/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/royalsreafer/MemsSuite/compare/v0.1.3...v0.2.0
[0.1.3]: https://github.com/royalsreafer/MemsSuite/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/royalsreafer/MemsSuite/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/royalsreafer/MemsSuite/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/royalsreafer/MemsSuite/compare/v0.0.5...v0.1.0
[0.0.5]: https://github.com/royalsreafer/MemsSuite/compare/v0.0.4...v0.0.5
[0.0.4]: https://github.com/royalsreafer/MemsSuite/releases/tag/v0.0.4
[0.0.3]: https://github.com/royalsreafer/MemsSuite/releases/tag/v0.0.3
[0.0.2]: https://github.com/royalsreafer/MemsSuite/releases/tag/v0.0.2
[0.0.1]: https://github.com/royalsreafer/MemsSuite/releases/tag/v0.0.1
