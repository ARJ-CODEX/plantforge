# PlantForge

PlantForge is an installable plant care application for **Android** and **Windows** by **A.R.J**.
It keeps a plant collection with species care profiles, watering, fertilizing, pruning and
repotting schedules, due and overdue tracking, growth photos, health notes, local reminders,
statistics and validated backup/restore. Everything works offline and stays on the device.

![PlantForge icon](icon-512.png)

<!-- download-status:start -->
## Download

**Current version:** 1.0.0 (development version on `main`)

**Official downloads:** [GitHub Releases](https://github.com/ARJ-CODEX/plantforge/releases)

No GitHub Release has been published for this app yet, so there is no official installer to download from that page today. The link is kept here so the first official release is easy to find.

| Platform | Availability | Install |
| --- | --- | --- |
| Android | APK build configured; not published as a GitHub Release | When published, download the official APK, open it, and allow installation from that source if Android asks. |
| Windows | NSIS installer and portable builds configured; not published as a GitHub Release | When published, run the installer or portable executable from the official release. |
| Linux | No dedicated Linux package | No Linux installer is currently offered; do not use unofficial packages claiming to be this app. |

### Verify before installing

- Download only from the official GitHub Releases page above.
- When release assets are published, verify the SHA-256 checksum if a checksum file is provided with that release. No checksum is claimed here for an unpublished or older asset.
- Android release signing and Windows code signing require owner signing material. Until a release explicitly states otherwise, treat Android builds as debug-signed or unsigned and Windows builds as unsigned; operating-system warnings may appear.
- See [CHANGELOG.md](CHANGELOG.md) for version history and update notes. Back up or export your data before updating when the app provides an export option.
<!-- download-status:end -->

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
- **Reminders** — local, on-device due-care notifications at a chosen hour. No account, no server.
- **Statistics** — totals, due/overdue counts, care completed in 30 days, breakdowns by health,
  light and location.
- **Backup/restore** — export and import a validated JSON backup with a preview of additions,
  updates and replacements, an automatic pre-import backup, undo, and merge or replace on restore.
- **Polished motion** — every tap, menu, panel, list, loading, success and error state is
  animated with compositor-friendly transform/opacity only, stays smooth under CPU
  throttling, and fully respects the reduced-motion setting.
- **PlantForge Pro** — planned paid tier with license-key activation architecture and sponsor
  options that appear only when the owner publishes real payment details. The free version is
  complete for everyday plant care.

## Install

- **Android:** install the APK produced by the Android workflow (`.github/workflows/android.yml`),
  or build locally from `mobile/` with Capacitor (`npm install`, `npm run stage`,
  `npx cap add android`, `npx cap sync android`, then build in Android Studio or Gradle).
- **Windows:** run the NSIS installer or the portable executable produced by the Windows workflow
  (`.github/workflows/windows.yml`), or build locally from `desktop/` (`npm install`, `npm run dist`).

PlantForge is proprietary software by A.R.J (see LICENSE); it is not published under a
free-software license. Release builds are unsigned until the owner configures signing secrets; Android may warn about
installing an unsigned/debug APK and Windows SmartScreen may warn about an unsigned installer.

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
