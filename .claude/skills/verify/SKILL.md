---
name: verify
description: Run the same checks as MemsSuite CI (Rust fmt, Clippy, tests; JavaScript syntax, Jest, Playwright) locally. Use before committing, before a release, or when asked whether a change is safe to push.
---

Run the checks CI runs (`.github/workflows/ci.yml`) from the repository root. Run independent groups in parallel where possible and report each as pass/fail. On a failure, show the relevant output and the likely cause; do not hide or skip failing checks.

## Rust

```
cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml
```

Skip this group (and say so) if nothing under `src-tauri/` changed and the user asked for a quick check.

## JavaScript

```
find app/static/scripts -name '*.js' -print0 | xargs -0 -n1 node --check
npm test -- --runInBand
```

`npm test` already sets `--experimental-vm-modules`; do not call `jest` directly.

## Browser tests

```
npm run test:e2e
```

If Chromium is missing, run `npx playwright install chromium` once. Playwright starts its own server on port 4173 (`e2e/serve.mjs`).

## Summary

End with one line per group (Rust, JavaScript, Browser) saying passed, failed or skipped.
