# PlantForge Lessons Learned

Decisions, bugs and reusable lessons. Copyright (c) A.R.J.

## Decisions

- Pure core logic (`core.js`) is shared by the app and Node tests, so scheduling, sanitization,
  statistics and import validation are tested independently of the interface.
- All rendering uses DOM creation with `textContent`; user and imported text is never injected as
  HTML. A strict CSP (`object-src 'none'`, `base-uri 'none'`) backs this up.
- Photos are bounded twice: source type/size checks before decode, then canvas resize plus a
  stored-data length cap validated again on load/import (12 per plant).
- Reminders use one interval timer that is cleared on `pagehide`/`beforeunload`; the Electron
  shell tracks and clears its timers and enforces single-instance, so no zombie work remains.
- Unsaved-change confirmation appears only when the plant form actually changed; Back, Close,
  Escape and browser back otherwise leave panels immediately.
- The icon keeps artwork inside the central safe zone and was proofed under circle, squircle and
  rounded masks plus 96/64/48/32 px sizes before the rest of the app was finished.

## Bugs found during development

- The first icon droplet read as a plain ball at small sizes; it was redrawn as a true teardrop
  and moved away from the leaf tip so it stays distinct in launcher masks.
- A full-canvas per-pixel gradient in the icon generator was too slow; gradients are now rendered
  small and upscaled, with identical visual results.
- The desktop preload bridge name must match what the app checks (`PlantForgeNative`); a mismatch
  silently disables native notifications, so it is covered by inspection in tests.

## Motion audit (reaffirmed A.R.J animation law)

- Gaps found: sheets vanished instantly on close, chip/danger/icon buttons had no motion,
  no press or disabled states, no loading state for photo/backup work, errors appeared
  silently, statistic bars animated `width` and switches animated `left` (both layout).
- Fix pattern: one motion-token layer (`--ease`, durations) plus transform/opacity-only
  keyframes; a static test bans layout-property transitions and non-transform/opacity
  keyframes so regressions fail CI, not users.
- Exit animations need single-flight guards: sheet close, Done/Snooze and photo delete all
  disable their controls before the exit starts, or a fast double tap double-applies.
- Entrance stagger is for view/sheet entry only. Replaying it on every search keystroke or
  in-place rerender feels like lag; typing and refresh paths use no stagger or opacity only.
- Reduced motion must be honored in JS too, not just CSS: exit delays collapse to zero,
  smooth scrolling becomes instant, and shake is skipped.
- Verify smoothness with numbers, but calibrate to the environment: a blank page in this
  headless VM already shows ~67ms p95 frames, so assert median frame and synchronous
  interaction cost during spaced navigation, and report p95/max/long tasks.
- Scrolling after a DOM rebuild forces synchronous layout of the whole new view
  (~67ms per switch here); scroll first, while the old layout is still clean, and only
  when actually scrolled. Date math in hot paths uses UTC day numbers, not Date parsing:
  statistics went from 2.8ms to 0.14ms per call, and is computed once per render.

## Reusable lessons for later FORGE apps

- Generate `GUIDE.md` from the in-app guide data so the two can never drift; test heading sync.
- Sanitize on every boundary: storage load, import, and form save all pass through one validator.
- Keep competitor-paywalled basics free where feasible, and state technical limits in the guide
  and README instead of implying cloud features that do not exist.
- Proof icons early; mask cropping problems are cheapest to fix before screenshots exist.

## Safety/stress pass (second-opinion hypotheses verified against code)

- Verified real: `Date.parse` rolls impossible dates (2026-02-31) into the next month, so
  calendar validation must be explicit; `__proto__`/`constructor` ids and locations silently
  vanished through plain-object maps (use null-prototype maps); a fractional reminder hour
  could never fire; growth change lost its minus sign; health sort ranked recovering above
  struggling; next-7-days included today while the Today list excluded it; the guide promised
  1/3/7-day snooze but the UI offered only 3 days; `sw.js` was missing from Android staging and
  Windows packaging lists; one missing cached asset would fail the whole service-worker install
  (`cache.addAll` is all-or-nothing); corrupted local storage was silently replaced by an empty
  collection; quota failures left in-memory state diverged from disk for most actions.
- Fixes pattern: snapshot-and-rollback commit for every mutation, import preview plus automatic
  pre-import backup plus undo, delete undo via action toast, reminder catch-up with the day key
  written only after dispatch, per-asset service-worker caching with network-first pages.
- Stress numbers (shared VM, wall time inflated vs CPU): 500 maxed plants (12 photos, 200 notes,
  1000 log entries each; 55.6 MB state, far beyond local-storage quota) sanitize in ~6-8 s;
  statistics+due+filter+sort over that collection ~0.4-0.6 s per pass after replacing per-entry
  date math with a lexicographic 30-day window; a 4.1 MB hostile import (3000 plants, hostile
  ids/dates/photos) sanitizes to 334 plants in ~0.1-0.4 s; 10,000 care actions plus 365 daily
  due scans over 100 heavy plants ~3.5-6 s. A 50-heavy-plant export is 10 MB, over the 6 MB
  import cap, so export and import now warn about size instead of failing silently.
- Rejected after checking: binary icons were all present and correctly sized/transparent;
  the in-app guide already rendered structured headings, not raw markdown (now body-synced by
  test); README/license/versions were consistent and no free-license or F-Droid claim existed.
- Re-review pattern: filter-then-cap at every collection boundary, claim the reminder day before dispatch, adopt cross-tab saves via the storage event, and never overwrite a corrupt original whose recovery copy failed to store; verify overflow at 280px and 200% font, not only 390px.

## Contributor credit policy

- Verified bug reporters may opt in to public credit by chosen display name and GitHub profile.
- Never publish contributor credit without both verification and explicit consent; anonymous and pseudonymous reporting must remain available.
- Keep private data, secrets, and sensitive security details out of public reports and contributor entries.
- Credit is recognition only and does not change A.R.J ownership, copyright, licensing, payment, or decision authority.

## Back law (2026-12-17)

- Root-exit prompt was missing: Android Back / desktop close exited silently. The shipped Android shell is the manual WebView shell in `native-build/build-android-shells.py`, not Capacitor, so Capacitor `backButton` listeners never fire in the APK; the shell now delegates Back to `window.__arjBack()` and the web layer asks Stay/Exit at root, with stronger wording for unsaved data or running operations. Desktop close asks through `window.__arjRequestExit()`.
- Lesson: verify which native shell actually ships before trusting framework back handlers; test root Back, dirty-form Back, and window close on a real device/desktop before release.

## Permanent-test audit 2026-12-17 (group A, Android early)

- Evidence grading is mandatory: mock/unit = E1, real Chromium/dex/APK
  tools = E2, packaged artifact = E3, real phone/hardware = E4. This audit
  reached E2 (real Chromium overflow/CSP/focus/Back checks, real
  aapt2/dexdump on the staged APK); real-phone install/launch/Back/icon
  framing is still E4-untested and must be stated upfront.
- Added `tests/permanent-tests.test.mjs` (10 tests): strict CSP with no
  `unsafe-inline`, no inline style attributes or injected `<style>`
  (dynamic widths via CSSOM only — the GameBoostForge 100%-bar trap),
  root Back Stay/Exit + Escape + single-dialog guard + focus restore,
  maskable icon opaque full-bleed verified from real PNG pixels,
  overflow guards, timer cleanup (no `unref`), service-worker precache
  completeness, corrupt-data/busy guards, hostile core inputs.
- Android shell: added adaptive-icon layers (foreground artwork fitted
  inside the 66/108 safe circle), round icons for every density, and
  `android:roundIcon`; removed the unused INTERNET permission (the app
  makes no network requests; external links open in the browser).
  Dex completeness re-verified: 7 classes including anonymous `$1`-`$4`
  and `ArjBridge` (the HabitForge crash lesson).
- Fixed the exact GameBoostForge bar trap: the `h()` helper set `style` via `setAttribute`, which needed CSP `style-src-attr 'unsafe-inline'`; removing that directive silently broke progress bars (`--p` custom property dropped, CSP violation in Chromium). `h()` now assigns `el.style.cssText` (CSSOM), CSP has no `unsafe-inline`, bars verified with 0 CSP violations. Maskable had semi-transparent pixels; composited fully opaque. SW cache bumped.
