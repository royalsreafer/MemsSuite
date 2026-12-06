# MemsSuite

Diagnostic tool for Rover MEMS 1.3/1.6/1.9 engine ECUs. One frontend, two hosts:

- **Hosted web app** (web.memsfcr.co.uk): talks to the cable via Web Serial (`rosco/mems-browser-serial.js`).
- **Tauri v2 desktop app**: the same `app/` folder is the WebView (`frontendDist: ../app`); serial I/O goes through Rust commands in `src-tauri/src/main.rs` (`rosco/mems-tauri-serial.js`).

Any frontend change must work in both. `isLocal` in `view/init.js` tells them apart.

## Layout

- `app/static/scripts/rosco/`: ECU protocol, command queue, dataframe decoding (`mems-dataframe.js`), CSV log (`mems-dataframe-log.js`). Command table in `rosco/mems-1x/`.
- `app/static/scripts/analysis/`: fault rules. Thresholds live in `analysis-constants.js`, fault definitions in `analysis-faults.js`.
- `app/static/scripts/view/`: UI (dashboard gauges, charts, replay, analysis report, theme).
- `app/static/templates/`: HTML partials; `templates/faults/analysis-<fault-id>.html` holds each fault's explanation.
- `app/static/scripts/thirdparty/`: vendored minified Bootstrap, Chart.js, gauge library. Do not edit.
- `e2e/`: Playwright tests served by `e2e/serve.mjs`. Open the app with `openApp`/`reloadApp` from `e2e/app.js`: they wait for `<html data-ready>`, set at the end of `initialise()`. Waiting for a header button is not enough, because the buttons exist before the app is listening.
- `docs/`: the project website (static, GitHub Pages from `main` `/docs`). Its screenshots come from `npm run site:screenshots` (`tools/site-screenshots.mjs`), which replays the sample fixture, never `sample-logs/`.

For protocol, dataframe fields or adding an analysis check, use the `mems-ecu` skill.

## Conventions

- Plain ES modules, no bundler or build step: import with relative paths and the `.js` extension.
- Data from ECUs, imported CSVs, file names and errors is untrusted: render it with `textContent` or DOM APIs, never `innerHTML`.
- Jest tests sit next to the code as `*.test.js`; fixtures are in `app/static/scripts/fixtures/`.
- Rust: edition 2024, minimum Rust 1.95, Clippy runs with `-D warnings`; keep `cargo fmt` clean.
- User-visible changes get an entry under `## [Unreleased]` in `CHANGELOG.md` (Keep a Changelog: Added / Changed / Fixed), written for users, not as commit titles.
- `sample-logs/` holds real ECU recordings that may contain the ECU ID. Never commit or publish them.

## Commands

- Checks matching CI: use the `/verify` skill (or `npm test`, `npm run test:e2e`, `cargo fmt|clippy|test --manifest-path src-tauri/Cargo.toml`).
- Desktop app: `cargo tauri dev`; release build: `cargo tauri build`.
- Releasing: use `/release <version>`. The version lives in 7 places; the skill lists them.
