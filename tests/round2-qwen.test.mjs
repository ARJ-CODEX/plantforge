/* Round-2 reviewer regressions: duplicate sub-record ids, native-save
   late callbacks, import double-apply/stale preview, newer-version
   stored data, Electron navigation/atomic save, Android version and
   exact-alarm preparation. Copyright (c) A.R.J. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const C = require("../core.js");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const PHOTO = "data:image/jpeg;base64," + "A".repeat(100);

test("duplicate photo/note/log/measure ids keep only the first record", () => {
  const p = C.sanitizePlant({
    id: "p1", name: "Mona",
    photos: [
      { id: "dup", date: "2026-01-01", caption: "first", data: PHOTO },
      { id: "dup", date: "2026-01-02", caption: "second", data: PHOTO },
      { id: "other", date: "2026-01-03", caption: "kept", data: PHOTO }
    ],
    notes: [
      { id: "n", date: "2026-01-01", kind: "general", text: "first" },
      { id: "n", date: "2026-01-02", kind: "general", text: "second" }
    ],
    log: [
      { id: "l", task: "water", date: "2026-01-01", note: "" },
      { id: "l", task: "water", date: "2026-01-02", note: "" }
    ],
    measures: [
      { id: "m", date: "2026-01-01", heightCm: 10 },
      { id: "m", date: "2026-01-02", heightCm: 99 }
    ]
  });
  assert.deepEqual(p.photos.map((x) => x.caption), ["first", "kept"],
    "deleting one photo by id can no longer delete a duplicate copy too");
  assert.deepEqual(p.notes.map((x) => x.text), ["first"]);
  assert.equal(p.log.length, 1);
  assert.deepEqual(p.measures.map((x) => x.heightCm), [10]);
});

test("measures keep the newest 200 without holding a mega-array", () => {
  const p = C.sanitizePlant({
    id: "p1", name: "Mona",
    measures: Array.from({ length: 5000 }, (_, i) => (
      { id: "m" + i, date: "2026-01-01", heightCm: i + 1 }))
  });
  assert.equal(p.measures.length, 200);
  assert.equal(p.measures[0].heightCm, 4801, "newest measures win, as before");
  assert.equal(p.measures[199].heightCm, 5000);
});

test("native bridge: synchronous false/object outcomes settle honestly", async () => {
  const env = { window: {}, setTimeout: () => 0 };
  env.window.ArjoNativeSave = { saveText: () => false };
  let r = await C.saveTextFile(env, "a.json", "application/json", "{}");
  assert.deepEqual([r.ok, r.cancelled], [false, undefined],
    "a bridge refusing synchronously must not hang the export forever");
  env.window.ArjoNativeSave = { saveText: () => ({ ok: false, cancelled: true }) };
  r = await C.saveTextFile(env, "a.json", "application/json", "{}");
  assert.deepEqual([r.ok, r.cancelled], [false, true]);
  env.window.ArjoNativeSave = { saveText: () => ({ ok: true }) };
  r = await C.saveTextFile(env, "a.json", "application/json", "{}");
  assert.equal(r.ok, true);
  assert.equal(C.isSaveBusy(), false, "busy flag clears after every outcome");
});

test("native bridge: a late callback cannot settle the next save", async () => {
  const win = {};
  let resolveFirst;
  win.ArjoNativeSave = { saveText: () => new Promise((res) => { resolveFirst = res; }) };
  const env = { window: win, setTimeout: () => 0 };
  const first = C.saveTextFile(env, "a.json", "application/json", "{}");
  const staleCallback = win.__plantforgeSaved;
  assert.equal(C.isSaveBusy(), true);
  resolveFirst({ ok: true });
  assert.equal((await first).ok, true);
  assert.equal(C.isSaveBusy(), false);

  win.ArjoNativeSave = { saveText: () => {} }; /* callback-driven */
  let secondSettled = false;
  const second = C.saveTextFile(env, "b.json", "application/json", "{}")
    .then((r) => { secondSettled = true; return r; });
  staleCallback(true); /* late outcome of the first save */
  await new Promise((res) => setImmediate(res));
  assert.equal(secondSettled, false,
    "the first save's late callback must not mark the second save saved");
  win.__plantforgeSaved(false);
  const r = await second;
  assert.deepEqual([r.ok, r.cancelled], [false, true]);
});

test("prepare-android stamps version and exact-alarm permission, idempotently", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "plantforge-android-"));
  try {
    fs.mkdirSync(path.join(dir, "app", "src", "main"), { recursive: true });
    fs.writeFileSync(path.join(dir, "app", "build.gradle"),
      "android {\n    defaultConfig {\n        versionCode 1\n        versionName \"1.0\"\n    }\n}\n");
    fs.writeFileSync(path.join(dir, "app", "src", "main", "AndroidManifest.xml"),
      '<manifest xmlns:android="http://schemas.android.com/apk/res/android">\n    <application />\n</manifest>\n');
    const script = path.join(root, "mobile", "scripts", "prepare-android.mjs");
    execFileSync(process.execPath, [script, dir], { encoding: "utf8" });
    execFileSync(process.execPath, [script, dir], { encoding: "utf8" }); /* idempotent */
    const gradle = fs.readFileSync(path.join(dir, "app", "build.gradle"), "utf8");
    const pkg = JSON.parse(read("mobile/package.json"));
    assert.ok(gradle.includes('versionName "' + pkg.version + '"'),
      "APK versionName matches mobile/package.json, not the template 1.0");
    assert.match(gradle, /versionCode 10103/, "versionCode derives from 1.1.3");
    const manifest = fs.readFileSync(
      path.join(dir, "app", "src", "main", "AndroidManifest.xml"), "utf8");
    assert.equal(manifest.split("SCHEDULE_EXACT_ALARM").length - 1, 1,
      "exact-alarm permission declared exactly once");
    const wf = read(".github/workflows/android.yml");
    assert.match(wf, /prepare-android\.mjs/, "CI prepares the generated Android project");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("app guards: newer-version data, stale import preview, double apply", () => {
  const app = read("app.js");
  assert.match(app, /function storedDataProblem\(parsed, clean\)/,
    "load and multi-tab adoption share the stored-data check");
  assert.match(app, /Number\(parsed\.version\) > C\.VERSION/,
    "newer-version stored data is detected, not silently downgraded");
  assert.match(app, /if \(problem === "newer-version"\) corruptPreserved = false;/,
    "saving pauses so unknown newer fields are not destroyed");
  assert.match(app, /rawList\.length > plant\[fields\[j\]\]\.length/,
    "dropped photos/notes/log/measures on load are surfaced, not silent");
  assert.match(app, /if \(storedDataProblem\(parsed, adopted\)\)/,
    "another tab's newer/damaged data is not adopted and overwritten");
  assert.match(app, /if \(importBusy\) return;/,
    "a double tap cannot apply an import twice and destroy the undo backup");
  assert.match(app, /snapshotState\(\) !== previewSnapshot/,
    "a stale import preview is refused instead of applied");
  assert.match(app, /seq !== importSeq/,
    "an out-of-order file read cannot replace a newer preview");
  assert.match(app, /if \(undoBusy\) return;/, "undo import cannot run twice");
  assert.match(app, /corrupt-" \+ raw\.length\.toString\(36\)/,
    "recovery copies are keyed by payload, not duplicated per launch");
  assert.doesNotMatch(app, /corrupt-" \+ Date\.now/,
    "reloading the same damaged data must not fill storage with copies");
});

test("app guards: exit warning, reminder race, cap honesty, bfcache", () => {
  const app = read("app.js");
  assert.match(app, /entry\.isDirty/, "forms expose a dirty probe for the exit prompt");
  assert.match(app, /A form has unsaved changes that will be lost\./,
    "desktop close warns about unsaved work, as the guide claims");
  assert.match(app, /C\.isSaveBusy\(\)/, "exit prompt warns while an export is saving");
  assert.doesNotMatch(app, /return \(null\) \|\| null/, "the exit warning is not a stub");
  assert.match(app, /nativeScheduleSeq/, "overlapping reminder rebuilds are sequenced");
  assert.match(app, /checkExactNotificationSetting/,
    "denied exact alarms are surfaced instead of silently late reminders");
  assert.match(app, /oldest note was removed/, "note cap truncation is told to the user");
  assert.match(app, /oldest measurement was removed/, "measurement cap truncation is told");
  assert.match(app, /oldest care-history entry was removed/, "history cap truncation is told");
  assert.match(app, /Reminder hour must be a whole number/,
    "an empty reminder hour no longer silently becomes midnight");
  assert.match(app, /addEventListener\("pageshow"/,
    "bfcache restore restarts the reminder timer");
});

test("Electron guards: navigation, atomic save, single instance", () => {
  const main = read("desktop/main.js");
  assert.match(main, /const isAppUrl =/, "navigation is pinned to the app page");
  assert.doesNotMatch(main, /url\.startsWith\("file:\/\/"\)/,
    "arbitrary local files must not load with the preload bridge");
  assert.match(main, /github\\\.com\\\/ARJ-CODEX/,
    "only the owner's release page opens externally");
  assert.match(main, /wc === mainWindow\.webContents/,
    "permission requests are checked against the app window");
  assert.match(main, /rename\(tmp, picked\.filePath\)/,
    "export replaces the destination atomically");
  assert.match(main, /unlink\(tmp\)/, "a failed export removes its temp file");
  assert.match(main, /saveInFlight/, "concurrent Save-As dialogs are refused in main");
  assert.match(main, /if \(gotLock\) createWindow\(\)/,
    "a second instance never creates its own window");
});

test("service worker never caches an error page over the offline copy", () => {
  const sw = read("sw.js");
  assert.match(sw, /plantforge-v10/, "cache version bumped for the changed assets");
  assert.match(sw, /if \(res && res\.ok\) \{[^}]*c\.put\("index\.html"/s,
    "only a successful navigation response replaces the offline page");
});

test("docs: signing status is consistent", () => {
  const readme = read("README.md");
  assert.match(readme, /official Android release APK on GitHub Releases is signed/);
  assert.match(readme, /CI workflow or a local build are unsigned\/debug/);
  assert.doesNotMatch(readme, /Release builds are unsigned until/,
    "README no longer contradicts the signed-release download section");
  assert.match(read("guide.js"), /exact alarms are not allowed/,
    "guide explains late Android reminders");
  assert.match(read("GUIDE.md"), /exact alarms are not allowed/,
    "GUIDE.md stays in sync with the in-app guide");
});
