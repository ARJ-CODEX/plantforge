# PlantForge User Guide

PlantForge is an installable plant care app for Android and Windows by A.R.J. This guide is synced with the in-app guide (More > User guide).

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
Current version 1.1.3 (2026-12-26). Official downloads are on GitHub Releases at https://github.com/ARJ-CODEX/plantforge/releases (tag v1.1.3). Version 1.1.3 is a native Android release by A.R.J. Download PlantForge-1.1.3-android.apk from the official GitHub Releases page; it is signed with the A.R.J Android release key. There is no Web/PWA release. Verify the SHA-256 checksum of every downloaded asset against SHA256SUMS before installing. No Pro checkout is configured in this release, and no payment is taken in the app. To support A.R.J, use the coffee (donate) icon in the app or the official donate page: https://arj-donate.pages.dev. See CHANGELOG.md for version history.
<!-- download-status:end -->

## Getting started

Open Today to see care that is due or overdue. Open Collection and tap Add Plant to add your first plant, or load the sample collection from the empty state to explore. Everything works offline and stays on your device.

## Adding a plant

Give the plant a name, pick a species profile to prefill light and care intervals, then set its location, pot size, acquired date and health. You can adjust every interval. Custom species names are supported when your plant is not in the library.

## Care schedules

Each plant has four schedules: watering, fertilizing, pruning and repotting. Intervals are starting points, not orders. Always check the soil before watering; a reminder is a prompt to check the pot, because light, season and pot size change how fast soil dries.

## Today, due and overdue

Today lists overdue tasks first, then tasks due today, then the next seven days. Mark a task Done to record it and start the next interval, or Snooze it by 1, 3 or 7 days when the soil is still moist.

## Species library

The Species view lists 24 care profiles with light, humidity, difficulty, safety notes and a practical tip. Tap Use profile to start a new plant with those intervals. Safety notes are general information, not veterinary or medical advice.

## Growth photos and measurements

Open a plant and add dated growth photos and height measurements. Photos are resized on your device to at most 900 pixels on the longest side before storing, stored locally only, and limited to 12 per plant so storage stays bounded. The full-resolution original is never stored. Compare the first and latest measurement in the growth summary.

## Health notes

Record dated health, growth and general notes on each plant, and set its health status from Thriving to Struggling. Filter the collection by health to find plants that need attention.

## Search, filter and sort

Search by plant name, species or location. Filter by due, overdue, health, location or light. Sort by next due date, name, acquired date or health.

## Reminders

Enable reminders in More to receive a local notification when care is due, at the hour you choose. On Android the next 14 days are scheduled on the device, so reminders can arrive while the app is closed; opening the app refreshes the schedule. On Windows and the web, reminders are sent while the app is open, including later the same day if it was closed at the chosen hour. Reminders are generated on your device; no account and no server are involved. Your operating system may ask for notification permission.

## Backup, export and import

In More, export a JSON backup that includes plants, schedules, notes, measurements and photos. Import validates the file and shows a preview of what would be added, updated or replaced before anything changes. If the file contains photos or records that are too large, invalid, duplicated or over a per-plant limit, the preview warns exactly how many will not be imported, and a backup over the 6 MB import limit is rejected without changing your collection. An automatic backup of your current collection is saved first, and the import can be undone. Keep backups somewhere safe; anyone with the file can read it. Backups are compact so a stored collection stays importable; if a very large collection would still produce a backup over the 6 MB import limit, PlantForge warns you before exporting and lets you cancel or export anyway for safekeeping.

## Statistics

The Stats view shows totals, due and overdue counts, care completed in the last 30 days, and breakdowns by health, light and location.

## PlantForge Pro

The free version is complete for everyday plant care. Pro is a planned paid tier for advanced features. License-key activation is prepared in the app and no Pro checkout is configured. To support A.R.J, use the coffee (donate) icon in the menu or at the bottom of the app, which opens the official donate page: https://arj-donate.pages.dev. Only trust donation details on that official page.

## Data safety and privacy

Your collection is stored only on this device. There is no account, no tracking and no network requirement. Export a backup before changing devices or clearing app data. Imported files are validated and untrusted text is never executed.

## Troubleshooting

If a reminder does not appear, check notification permission and the reminder hour in More. On Android, reminders can also arrive later than the chosen hour if exact alarms are not allowed for PlantForge in system settings. If a photo is rejected, use a JPEG, PNG or WebP image; very large images are resized automatically, and images too large to process safely are refused with a message instead of being stored. If storage is full, the change is rolled back and you are told it was not saved; remove old photos or export a backup and trim the collection. Deleted plants and photos can be undone from the message that appears after deleting. Use Back, Close or Escape to leave any panel; you are only asked to confirm when unsaved changes could be lost.

## Accessibility and motion

Every button, menu, panel and list animates smoothly when it opens, closes or changes, and loading, success and error states are animated too. If you enable reduced motion in your operating system, PlantForge turns these animations off and panels open and close immediately. All controls are reachable by keyboard, and focus returns to the button that opened a panel when it closes.

## Android and Windows

PlantForge is an installable app for Android and Windows. On Android, use the system back gesture or button to close panels. On Windows, the installer and portable builds store data locally for the signed-in user. Keep the app updated from the owner's release page at github.com/ARJ-CODEX.

---

Copyright (c) A.R.J. All rights reserved. Owner: A.R.J (github.com/ARJ-CODEX).

## Bug reports and contributor credit

A person who submits a valid bug report that A.R.J verifies may opt in to public credit as a development contributor. With explicit consent, the chosen display name and GitHub profile may be listed in CONTRIBUTORS.md and linked from the README or guide. Credit is never added without both verification and consent. Reporters may remain anonymous or use a pseudonym. Do not include passwords, API keys, private files, personal data, or unredacted security details in a public report. Duplicate, spam, self-promotional, abusive, or unverifiable reports are not eligible for credit. Contributor credit is recognition only. It does not transfer ownership, copyright, licensing rights, payment rights, or project decision authority. A.R.J remains the owner of this app. A credited contributor may request correction or removal of their public credit. See CONTRIBUTING.md for the reporting and opt-in process.

## Back button and exiting

Back inside the app returns to the previous screen or closes the open dialog immediately. If a form has unsaved changes, or an operation is running, Back first asks whether to discard or keep editing. On the main (root) screen, the Android Back button and closing the desktop window ask Stay or Exit before the app closes, with a clear warning when unsaved work or a running operation would be lost.
