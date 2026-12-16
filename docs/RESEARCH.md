# PlantForge Research

Research performed before building PlantForge 1.0.0. Copyright (c) A.R.J.

## Competitors

- **Planta** builds per-plant schedules for watering, fertilizing, misting, repotting and pruning
  that adapt to home environment, weather and plant type; watering reminders are free while other
  schedules, identification and diagnosis are premium. Sources:
  https://bestplantcareapp.com/blog/planta-vs-greg/ and https://fruitpunch.ai/best/best-plant-care-apps
- **Greg** focuses on how much water each pot needs (pot size, light, weather) with free
  identification and community; smart reminders are paid (Super Greg). Sources:
  https://bestplantcareapp.com/ and https://elevenapril.com/blog/planta-vs-greg.html
- **PictureThis / Pl@ntNet** center on photo identification; Pl@ntNet identification is free.
  Source: https://apppick.ai/best/best-plant-care-apps/

### Decisions from competitor research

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
