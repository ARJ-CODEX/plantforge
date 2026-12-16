# Changelog

All notable changes to PlantForge are recorded here. Copyright (c) A.R.J.

## Unreleased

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
