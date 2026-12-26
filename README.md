# PlantForge

PlantForge is an installable plant care application for **Android** and **Windows** by **A.R.J**.
It keeps a plant collection with species care profiles, watering, fertilizing, pruning and
repotting schedules, due and overdue tracking, growth photos, health notes, local reminders,
statistics and validated backup/restore. Everything works offline and stays on the device.

![PlantForge icon](icon-512.png)

<!-- download-status:start -->
## Download

**Current version:** 1.1.3 (2026-12-26)

**Official downloads:** [GitHub Releases](https://github.com/ARJ-CODEX/plantforge/releases) (tag `v1.1.3`)

Version 1.1.3 is a native Android release by A.R.J. Download `PlantForge-1.1.3-android.apk` from the official GitHub Releases page above; it is signed with the A.R.J Android release key. There is no Web/PWA release.

### Verify before installing

- Download only from the official GitHub Releases page above.
- Verify the SHA-256 checksum of every downloaded asset against `SHA256SUMS` published with this release before installing or running it; checksum verification does not replace code signing.
- No Pro checkout is configured in this release, and no payment is taken in the app. To support A.R.J, use the coffee (donate) icon in the app or the official donate page: https://arj-donate.pages.dev. The free version is complete.
- See [CHANGELOG.md](CHANGELOG.md) for version history and update notes. Back up or export your data before updating when the app provides an export option.
<!-- download-status:end -->

## Back button and exiting

Back inside PlantForge works immediately: it closes the open panel, sheet, or view and returns to the previous screen. Back on the main (root) screen does not exit silently; it asks **Stay** or **Exit** first. If unsaved changes or a running operation would be lost, the prompt says so clearly, and unsaved edits ask **Discard** or **Keep editing** instead of being lost silently.

## Features

- **Today view** — overdue and due care first, then the next seven days; mark Done or Snooze.
- **Collection** — search, filter (due, overdue, health, location, light) and sort plants.
- **Species library** — 24 care profiles with light, humidity, difficulty, safety notes and tips.
- **Four care schedules per plant** — watering, fertilizing, pruning and repotting, each with its
  own interval, last-done date and on/off switch. Competitors commonly paywall these; in
  PlantForge they are free.
- **Growth tracking** — dated photos (resized and bounded on-device, 12 per plant) and height
  measurements with a growth summary.
- **Health notes** — dated health, growth and general notes plus a health status per plant.
- **Reminders** — local, on-device due-care notifications at a chosen hour;
  Android schedules the next 14 days so they can arrive while the app is
  closed, and Windows/web remind while the app is open. No account, no server.
- **Statistics** — totals, due/overdue counts, care completed in 30 days, breakdowns by health,
  light and location.
- **Backup/restore** — export and import a validated JSON backup with a preview of additions,
  updates and replacements, an automatic pre-import backup, undo, and merge or replace on restore.
- **Polished motion** — every tap, menu, panel, list, loading, success and error state is
  animated with compositor-friendly transform/opacity only, stays smooth under CPU
  throttling, and fully respects the reduced-motion setting.
- **PlantForge Pro** — planned paid tier with license-key activation architecture; no Pro
  checkout is configured. To support A.R.J, use the coffee (donate) icon in the app or the
  official donate page: https://arj-donate.pages.dev. The free version is complete for
  everyday plant care.

## Install

- **Android:** install the APK produced by the Android workflow (`.github/workflows/android.yml`),
  or build locally from `mobile/` with Capacitor (`npm ci`, `npm run stage`,
  `npx cap add android`, `npx cap sync android`, `node scripts/prepare-android.mjs`
  to stamp the real version and exact-alarm permission, then build in Android Studio or Gradle).
- **Windows:** run the NSIS installer or the portable executable produced by the Windows workflow
  (`.github/workflows/windows.yml`), or build locally from `desktop/` (`npm ci`, `npm run dist`).

PlantForge is proprietary software by A.R.J (see LICENSE); it is not published under a
free-software license. The official Android release APK on GitHub Releases is signed with the
A.R.J Android release key; APKs produced by the CI workflow or a local build are unsigned/debug
builds unless signing is configured, and Android may warn about installing those. Windows
SmartScreen may warn about an unsigned installer.

## Privacy and data safety

- No account, no tracking, no network requirement. Data is stored only on the device.
- Imported backups and stored data are validated and sanitized before use; untrusted text is
  rendered as text, never as HTML. A strict Content Security Policy is applied.
- Photos are validated by type, resized on-device and size-bounded.

## Documentation

- [User guide](GUIDE.md) — complete guide, synced with the in-app guide.
- [Research](docs/RESEARCH.md) — competitor and standards research behind the design.
- [Lessons learned](docs/LESSONS_LEARNED.md) — decisions, bugs and reusable lessons.
- [Changelog](CHANGELOG.md)

## Development

```sh
npm test            # automated test suite (Node test runner)
npm run test:browser  # real Chromium workflow, overflow and console checks + screenshots
```

## Bug reports and contributor credit

A person who submits a valid bug report that A.R.J verifies may opt in to public credit as a development contributor. With explicit consent, the contributor's chosen display name and GitHub profile may be listed in `CONTRIBUTORS.md` and linked from the README or guide.

Credit is never added without both verification and consent. Reporters may remain anonymous or use a pseudonym. Do not include passwords, API keys, private files, personal data, or unredacted security details in a public report. Duplicate, spam, self-promotional, abusive, or unverifiable reports are not eligible for credit.

Contributor credit is recognition only. It does not transfer ownership, copyright, licensing rights, payment rights, or project decision authority. A.R.J remains the owner of this app. A credited contributor may request correction or removal of their public credit. See `CONTRIBUTING.md` for the reporting and opt-in process.

## License

Proprietary A.R.J License. Copyright (c) A.R.J. All rights reserved.
Owner: A.R.J — https://github.com/ARJ-CODEX
