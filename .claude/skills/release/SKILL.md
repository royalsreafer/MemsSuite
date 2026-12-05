---
name: release
description: Release a new MemsSuite version - bump every version reference, write the changelog section, verify, commit, tag and push so GitHub Actions builds and publishes it.
argument-hint: <version, e.g. 0.1.1>
disable-model-invocation: true
---

Release MemsSuite version `$ARGUMENTS`.

If no version was given, look at the commits since the last tag and propose one (semver: Fixed only → patch, Added/Changed → minor), then ask before continuing.

## 1. Preconditions

- On `main`, working tree clean, up to date with `origin/main` (`git fetch` first). Stop and report if not.
- Tag `v<version>` must not already exist locally or on the remote.
- Find the previous tag: `git describe --tags --abbrev=0`.

## 2. Bump the version in all 7 places

| File | What to change |
|---|---|
| `package.json` | `"version"` |
| `package-lock.json` | the two root `"version"` fields (top level and `packages[""]`), nothing else |
| `src-tauri/Cargo.toml` | `version` in `[package]` |
| `src-tauri/Cargo.lock` | `version` of the `name = "memssuite"` package only |
| `src-tauri/tauri.conf.json` | `"version"` |
| `app/static/templates/footer.html` | `Version x.y.z ©` |
| `README.md` | the example tag in the GitHub Actions section (`such as \`vX.Y.Z\``) |

Afterwards grep for the old version (excluding `node_modules`, `target`, `CHANGELOG.md`) and confirm nothing was missed.

## 3. Changelog

In `CHANGELOG.md`:

1. Review `git log <previous-tag>..HEAD` and the diffs, not just commit titles.
2. Merge anything already under `## [Unreleased]` with what the commits show, and put it under a new `## [<version>] - <today, YYYY-MM-DD>` heading right below an empty `## [Unreleased]`.
3. Use `### Added`, `### Changed`, `### Fixed` (only those that apply), one bullet per user-visible change, written for users: what changed and why it matters, not file or function names.
4. Update the link references at the bottom:
   - `[unreleased]: https://github.com/royalsreafer/MemsSuite/compare/v<version>...HEAD`
   - add `[<version>]: https://github.com/royalsreafer/MemsSuite/compare/v<previous>...v<version>`

The release workflow publishes this section as the GitHub Release notes, so keep the heading format exact.

## 4. Verify

Run the `/verify` checks. Do not release on a failure; report it instead.

## 5. Commit, tag, push

Show the user the changelog section and the diff summary, then:

```
git add <the changed files>
git commit -m "Release <version>" -m "- Bump the version to <version> in ...\n- Add the <version> changelog section and its compare links"
git tag -a v<version> -m "Release <version>"
git push origin main
git push origin v<version>
```

The tag push starts `.github/workflows/release.yml`, which builds Windows, macOS and Linux packages and publishes the GitHub Release. If `gh` is available, show the run with `gh run list --workflow release.yml --limit 1`; otherwise point the user to the Actions tab.
