# Changelog

Official downloads: https://github.com/ARJ-CODEX/plantforge/releases

All notable changes to PlantForge are recorded here. Copyright (c) A.R.J.

## [1.1.1] - 2026-12-17

- Back law: Back on the main screen and closing the desktop window now ask Stay or Exit first, with a clear warning when unsaved work or a running operation would be lost. Internal Back stays immediate unless a form has unsaved changes.

## Unreleased

## 1.1.0 - 2026-12-16

- Completeness audit: Android due-care reminders are now scheduled natively for the next 14 days so they can arrive while the app is closed (Windows/web remind while open, as the guide now states); Android hardware Back closes sheets and returns to Today before exiting; removed the disabled sponsor placeholder button.

- Added a prominent Download section near the top of the README and guide with the current version, honest platform availability, official GitHub Releases link, install steps, checksum guidance, signing status, and changelog link.


- Added an opt-in contributor-credit policy for verified bug reporters, with consent, privacy, and anti-spam safeguards.
- Multi-tab edits are adopted instead of being overwritten by a stale tab; the daily reminder day is claimed before dispatch so two tabs cannot both notify, and a throwing Notification constructor falls back to an in-app message.
- Invalid/duplicate records no longer consume plant/photo/note/log budgets; import size is measured in bytes; loading samples can never truncate existing plants.
- If a recovery copy of damaged data cannot be stored, saving pauses with a persistent banner until the damaged original is downloaded or the warning is dismissed. Narrow-screen and large-font overflow hardening.
- Data-safety pass: strict calendar-date validation, storage-full rollback with a clear
  not-saved message and export action, corrupted-storage recovery copy, import preview with
  overwrite warnings, automatic pre-import backup and undo, delete undo for plants and photos,
  newer-version backup rejection, and merge overflow reporting instead of silent truncation.
- Reminder catch-up later the same day, whole-hour validation, and stale reminder keys pruned.
- Snooze offers 1, 3 or 7 days as documented; growth change shows its sign; health sort puts
  struggling plants first; next-7-days counts exclude today consistently.
- Service worker caches assets independently so one missing binary cannot disable offline
  support, pages are network-first with offline fallback, and `sw.js` is now included in the
  Android staging and Windows packaging file lists.
- Photo processing bounds decoded dimensions, shrinks dimensions as well as quality to fit the
  storage cap, and warns before local storage fills. Small text sizes raised for readability;
  long names and notes wrap inside their frames.

- Complete motion pass: press/hover/disabled states on every control, staggered view, list,
  menu and timeline entrances, animated sheet open/close (including confirm dialogs), animated
  Done/Snooze/photo-delete exits, success and error toasts, field shake on validation errors,
  busy spinners for photo processing and backup import, and a boot loading state.
- All animation uses transform/opacity only; statistic bars and switches no longer animate
  layout properties. Hover lift is disabled on touch pointers, long grids skip off-screen
  rendering, and backdrop blur is reduced on small screens.
- Reduced motion is respected in CSS and JavaScript: no animation, immediate panel close,
  instant scrolling. Frame and interaction-cost performance is verified in Chromium
  (mobile and desktop, overflow and console checks included).

## 1.0.0

- Plant collection with search, filters (due, overdue, health, location, light) and sorting.
- Species library with 24 care profiles (light, humidity, difficulty, safety, tips).
- Watering, fertilizing, pruning and repotting schedules per plant, free in the free version.
- Today view with overdue/due tasks, Done and Snooze actions, and a seven-day outlook.
- Growth photos (validated, resized and bounded on-device) and height measurements.
- Health status and dated health/growth/general notes; care history timeline.
- Local due-care reminders at a chosen hour; no account and no server.
- Statistics by health, light and location, plus 30-day care completion counts.
- Validated JSON backup export/import with merge or replace restore.
- PlantForge Pro section with license-key activation architecture; sponsor/crypto options are
  placeholders until the owner publishes real payment details.
- Distinct FORGE icon (glossy black frame, gold sprout, red pot) with launcher-mask framing proof.
- Capacitor Android configuration and workflow; secure Electron Windows installer/portable builds.
- Heavy automated tests plus real Chromium mobile/desktop workflow checks.
