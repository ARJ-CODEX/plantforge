# PlantForge Research

Research performed before building PlantForge 1.0.0. Copyright (c) A.R.J.

## Market patterns reviewed

- Schedule-first plant care apps build per-plant schedules for watering, fertilizing, misting,
  repotting and pruning that adapt to home environment, weather and plant type; watering
  reminders are commonly free while other schedules, identification and diagnosis are premium.
- Water-amount-focused apps estimate how much water each pot needs from pot size, light and
  weather, with free identification and community features; smart reminders are paid.
- Photo-identification apps center on identifying species from photos; some identification
  services are free.

### Decisions from market research

- Fertilizing, pruning and repotting schedules are commonly paywalled. PlantForge keeps all four
  care schedules free and high quality, per the owner's rule.
- Photo identification and diagnosis require models/services and are out of scope for an offline
  app; PlantForge instead ships a curated 24-species care library and honest safety notes.
- University extension guidance warns that watering strictly on a schedule can over- or
  under-water; PlantForge therefore frames reminders as a prompt to check the soil and offers
  Snooze when the soil is still moist.

## Platform and security standards

- Capacitor security guidance: never embed secrets in the app bundle, prefer HTTPS, restrict
  cleartext and navigation, and treat local storage as non-secret.
  Source: https://capacitorjs.com/docs/guides/security
- Electron security: sandboxing, context isolation, no Node integration, least-privilege IPC,
  navigation and window-open restrictions, single-instance behavior.
- Web platform: strict Content Security Policy, text-only rendering of untrusted data (XSS),
  validated imports, bounded photo storage, reduced-motion support, WCAG-oriented focus and
  touch targets, offline service-worker cache for the installable shell.
- Android launcher icons: artwork inside the maskable safe zone, verified under circle,
  squircle and rounded-square masks at 96/64/48/32 px (see `docs/icon-framing.png`).

## Technical limits stated honestly

- No cloud sync, plant identification, diagnosis, weather adaptation or household sharing in 1.0.0.
- Reminders are local and depend on OS notification permission and the app being installed/run.
- Android/Windows release builds are unsigned until the owner provides signing credentials.
- Pro payment, sponsor and crypto options are architecture and placeholders only; no prices,
  checkout or wallet addresses are invented.
