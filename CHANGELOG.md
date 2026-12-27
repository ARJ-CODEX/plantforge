# Changelog

Official downloads: https://github.com/ARJ-CODEX/plantforge/releases

All notable changes to PlantForge are recorded here. Copyright (c) A.R.J.

## [1.1.4] - 2026-12-27

- Interface cleanup: the redundant author label was removed from the app interface. The © A.R.J line and the GitHub, apps home, and coffee donate icons remain in place.
- Refreshed the app shell cache so the updated pages load cleanly after updating.

## [1.1.3] - 2026-12-26

- Added the A.R.J link icons (GitHub, A.R.J apps home, and the coffee donate icon opening the official donate page) and refreshed the app shell cache.

## [1.1.2] - 2026-12-22

- Round-3 hardening: importing a backup no longer drops photos or
  records silently — the preview now warns exactly how many photos,
  notes, care-history entries or measurements in the file are too
  large, invalid, duplicated or over a per-plant limit and will not be
  imported, and an over-limit backup is rejected without touching the
  current collection. Photo size is checked from the image header
  before decoding, so a small file that expands to a huge bitmap
  cannot exhaust memory: large photos decode straight to the stored
  size, and images past the hard pixel caps are refused with a clear
  message. Newly added photos are stored at most 900 pixels on the
  longest side with a tighter size target; the full-resolution
  original is never written to local storage.
- Round-2 hardening: duplicate photo/note/history/measurement ids in a
  backup keep only the first record, so deleting one photo can no longer
  delete a duplicate copy; a late native-save callback cannot mark the
  next export saved, and a bridge refusing synchronously no longer hangs
  the export. Import cannot be applied twice by a double tap, a preview
  made stale by another tab is refused, and out-of-order file reads
  cannot replace a newer preview. Stored data from a newer PlantForge
  version, or with records this build would drop, is preserved with
  saving paused instead of being silently shrunk on the next save, and
  recovery copies are keyed by payload so relaunching cannot fill
  storage with duplicates. The desktop window only loads the app page,
  only opens the owner's release page externally, writes exports
  atomically so a failed write cannot truncate an existing backup, and
  warns about unsaved forms or a running export before exiting. The
  generated Android project is stamped with the real version and the
  exact-alarm permission before building, denied exact alarms are
  reported, overlapping reminder rebuilds cannot resurrect completed
  care, note/measurement/history limit truncation is told to the user,
  and the offline cache never replaces the good page with an error
  response.
- Android backup export now uses a real native save/share path (native save
  bridge or Capacitor Filesystem + Share with the file URI) and reports
  success only after the file is actually saved; cancelling or failing an
  export is reported honestly and never unpauses saving after damaged data.
  A build without a native save path now says so instead of claiming success.
- Reproducible builds: committed lockfiles for the root, mobile and desktop
  packages, CI installs with `npm ci`, and the Chromium workflow check runs
  in CI. `locale-en.js` is now included in the Android staging, Windows
  packaging and offline cache lists it was missing from.
- Sheets trap keyboard focus, make the background inert and lock page scroll
  while open; undoing a delete respects the plant/photo limits after interim
  edits; denied native-reminder permission is reported instead of silent.
- Backup export is compact JSON so a stored collection stays under the 6 MB
  import limit, with a warning before exporting anything larger. Windows
  export uses a real Save-As dialog and reports cancel/write failure
  honestly; Android share copies use unique cache names and are kept for a
  grace period so a recipient reading lazily cannot lose the file.
- Damaged saved data with a valid-JSON wrong shape is preserved for recovery
  instead of being silently emptied; open sheets re-resolve the live plant
  so multi-tab edits and storage-full rollbacks cannot toast false success;
  undoing an import now confirms before replacing interim edits.

## [1.1.1] - 2026-12-17

- Back law: Back on the main screen and closing the desktop window now ask Stay or Exit first, with a clear warning when unsaved work or a running operation would be lost. Internal Back stays immediate unless a form has unsaved changes.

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
