/* Round-1 reviewer regressions: export/import cap alignment, Electron
   Save-As cancel, Capacitor share races, autosave/multi-tab/corrupt
   data-loss paths. Copyright (c) A.R.J. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const C = require("../core.js");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const PHOTO = "data:image/jpeg;base64," + "A".repeat(100000);

function heavyState(n) {
  return C.sanitizeState({ plants: Array.from({ length: n }, (_, i) => ({
    id: "p" + i, name: "Plant " + i,
    photos: [{ id: "ph" + i, date: "2026-01-01", caption: "", data: PHOTO }],
    notes: Array.from({ length: 20 }, (_, j) => ({ id: "n" + i + "-" + j, date: "2026-01-01", kind: "general", text: "note ".repeat(40) })),
    log: Array.from({ length: 100 }, (_, j) => ({ id: "l" + i + "-" + j, task: "water", date: "2026-01-01", note: "" }))
  })) });
}

test("own backup is compact and re-importable at heavy scale", () => {
  const state = heavyState(40);
  const info = C.backupExportInfo(state, new Date("2026-12-16T00:00:00Z"));
  assert.ok(!info.text.includes("\n  "), "export must not be pretty-printed");
  assert.equal(info.importable, info.bytes <= C.LIMITS.importBytes);
  if (info.importable)
    assert.equal(C.parseImport(info.text).plants.length, 40, "own backup re-imports");
  /* A state that fits the photo/storage guards must stay importable:
     pretty-printing used to inflate this shape past the 6 MB cap. */
  const stored = heavyState(30);
  assert.ok(C.stateBytes(stored) < 4500000, "fixture fits the storage guard");
  const storedInfo = C.backupExportInfo(stored);
  assert.equal(storedInfo.importable, true, "stored collection exports importably");
  assert.equal(C.parseImport(storedInfo.text).plants.length, 30);
});

test("backupExportInfo flags an over-cap backup before it is written", () => {
  const info = C.backupExportInfo(heavyState(80));
  assert.ok(info.bytes > C.LIMITS.importBytes, "fixture is over the cap");
  assert.equal(info.importable, false);
  assert.throws(() => C.parseImport(info.text), /6 MB/);
  const app = read("app.js");
  assert.match(app, /backupExportInfo\(state\)/, "export checks size first");
  assert.match(app, /This backup is too large to import back/, "warns before exporting");
  assert.match(app, /Export anyway/, "export-anyway stays an explicit choice");
});

test("desktop bridge promise: cancel, failure and success stay distinct", async () => {
  const env = { window: {}, setTimeout: () => 0 };
  env.window.PlantForgeNative = { saveText: async () => ({ ok: false, cancelled: true }) };
  let r = await C.saveTextFile(env, "a.json", "application/json", "{}");
  assert.deepEqual([r.ok, r.cancelled], [false, true], "Save-As cancel is cancelled, not saved");
  env.window.PlantForgeNative = { saveText: async () => ({ ok: false, reason: "failed" }) };
  r = await C.saveTextFile(env, "a.json", "application/json", "{}");
  assert.equal(r.ok, false);
  assert.equal(r.cancelled, undefined, "a write failure must not be reported as a cancel");
  env.window.PlantForgeNative = { saveText: async () => ({ ok: true }) };
  r = await C.saveTextFile(env, "a.json", "application/json", "{}");
  assert.equal(r.ok, true, "success only after the bridge confirms the write");
  env.window.PlantForgeNative = { saveText: async () => { throw new Error("ipc gone"); } };
  r = await C.saveTextFile(env, "a.json", "application/json", "{}");
  assert.equal(r.ok, false, "a rejecting bridge never toasts success");
});

test("Electron shell has a real Save-As IPC, validated in main", () => {
  const main = read("desktop/main.js");
  const preload = read("desktop/preload.js");
  assert.match(preload, /saveText:/, "preload exposes saveText");
  assert.match(preload, /plantforge:save-text/, "preload invokes the save channel");
  assert.match(main, /showSaveDialog/, "main shows the real Save-As dialog");
  assert.match(main, /picked\.canceled/, "dialog cancel is a distinct outcome");
  assert.match(main, /writeFile\(tmp, text/, "export writes a temp file first");
  assert.match(main, /rename\(tmp, picked\.filePath\)/,
    "success only after the temp file is renamed over the picked path");
  assert.match(main, /event\.sender !== mainWindow\.webContents/, "IPC sender is validated");
  assert.match(main, /path\.basename/, "export name cannot traverse directories");
});

test("Capacitor: concurrent exports cannot overwrite each other's copy", async () => {
  const writes = [];
  let releaseShare;
  const win = { Capacitor: { Plugins: {
    Filesystem: {
      writeFile: async (o) => { writes.push(o.path); return { uri: "file:///cache/" + o.path }; },
      deleteFile: async () => {}
    },
    Share: { share: () => new Promise((res) => { releaseShare = res; }) }
  } } };
  const env = { window: win, setTimeout: () => 0 };
  const first = C.saveTextFile(env, "plantforge-backup-2026-12-22.json", "application/json", "{}");
  await new Promise((res) => setImmediate(res));
  const second = await C.saveTextFile(env, "plantforge-backup-2026-12-22.json", "application/json", "{}");
  assert.equal(second.ok, false);
  assert.equal(second.busy, true, "second export is refused while a share is in flight");
  releaseShare({});
  assert.equal((await first).ok, true);
  const third = C.saveTextFile(env, "plantforge-backup-2026-12-22.json", "application/json", "{}");
  await new Promise((res) => setImmediate(res));
  releaseShare({});
  assert.equal((await third).ok, true);
  assert.equal(writes.length, 2);
  assert.notEqual(writes[0], writes[1], "same-day exports use unique cache names");
});

test("app guards: corrupt shape, live plant, undo-import confirm, autosave surface", () => {
  const app = read("app.js");
  assert.match(app, /saved data has an unexpected shape/,
    "valid-JSON wrong-shape data is preserved, not silently emptied");
  assert.match(app, /clean\.plants\.length < parsed\.plants\.length/,
    "dropped plants on load preserve the original and warn");
  assert.match(app, /loadFailed = true/, "unreadable storage pauses saving");
  assert.match(app, /function livePlant\(p\)/, "open sheets re-resolve the live plant");
  assert.match(app, /var live = plantById\(id\)/, "detail sheet redraws from live state");
  assert.match(app, /This plant no longer exists, so it was not saved/,
    "form save for a deleted plant fails honestly");
  assert.match(app, /photos: keep\.photos, notes: keep\.notes/,
    "form save keeps the other tab's photos/notes/log");
  assert.match(app, /Undo the last import\?/, "undo import confirms before replacing interim edits");
  assert.match(app, /including any changes made since the import/,
    "undo-import warning names the interim edits at risk");
  assert.match(app, /nativeReminderWarned/, "reminder scheduling failure surfaces once");
  assert.match(app, /sent\.then\(function \(ok\)/, "desktop notify failure falls back in-app");
  assert.match(app, /Saved data was removed in another tab/,
    "removed storage is adopted, not resurrected by a stale tab");
  assert.doesNotMatch(app, /if \(!plant\) return;/,
    "photo undo for a deleted plant must not fail silently");
});
