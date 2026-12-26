/* PlantForge safety regressions and heavy-volume stress tests.
   Copyright (c) A.R.J. All rights reserved. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const C = require("../core.js");
const GUIDE = require("../guide.js");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TODAY = "2026-12-16";
const PHOTO = "data:image/jpeg;base64," + "A".repeat(400);

test("strict calendar dates: impossible dates rejected, leap years exact", () => {
  assert.equal(C.isDateStr("2026-02-31"), false);
  assert.equal(C.isDateStr("2026-02-29"), false);
  assert.equal(C.isDateStr("2024-02-29"), true);
  assert.equal(C.isDateStr("2000-02-29"), true);
  assert.equal(C.isDateStr("1900-02-29"), false);
  assert.equal(C.isDateStr("2026-04-31"), false);
  assert.equal(C.isDateStr("0000-01-01"), false);
  assert.equal(C.isDateStr("2026-12-16"), true);
  const p = C.sanitizePlant({ name: "x", acquired: "2026-02-31", schedules: { water: { intervalDays: 7, lastDone: "2026-02-31" } } });
  assert.notEqual(p.acquired, "2026-02-31");
  assert.notEqual(p.schedules.water.lastDone, "2026-02-31");
});

test("timezone/DST-safe schedule math for all four care tasks", () => {
  // DST transitions (US 2026-03-08, EU 2026-03-29, southern hemisphere) must not shift due dates.
  for (const [from, days, want] of [["2026-03-07", 1, "2026-03-08"], ["2026-03-08", 7, "2026-03-15"],
    ["2026-10-31", 1, "2026-11-01"], ["2026-12-31", 540, "2028-06-23"], ["2024-02-28", 365, "2025-02-27"]])
    assert.equal(C.addDays(from, days), want, `${from}+${days}`);
  const p = C.sanitizePlant({ name: "x", acquired: "2026-01-01", schedules: {
    water: { intervalDays: 7, lastDone: "2026-12-09" }, fertilize: { intervalDays: 30, lastDone: "2026-11-16" },
    prune: { intervalDays: 90, lastDone: "2026-09-17" }, repot: { intervalDays: 540, lastDone: "2025-06-24" } } });
  assert.deepEqual(C.plantTasks(p, TODAY).map((s) => [s.task, s.due, s.state]),
    [["water", "2026-12-16", "due"], ["fertilize", "2026-12-16", "due"],
     ["prune", "2026-12-16", "due"], ["repot", "2026-12-16", "due"]]);
  // Snooze from overdue counts from today; snooze from future counts from due date.
  const q = C.sanitizePlant({ name: "y", schedules: { water: { intervalDays: 7, lastDone: "2026-12-01" } } });
  assert.equal(C.snoozeTask(q, "water", 3, TODAY), "2026-12-19");
  assert.equal(C.taskStatus(q, "water", TODAY).state, "ok");
  C.completeTask(q, "water", TODAY);
  assert.equal(C.snoozeTask(q, "water", 1, TODAY), "2026-12-24");
  assert.equal(C.snoozeTask(q, "water", 9999, TODAY), "2027-03-24"); // clamped to 90 more days
});

test("hostile ids and locations cannot break dedupe, merge or statistics", () => {
  const s = C.sanitizeState({ plants: [
    { id: "__proto__", name: "a", location: "__proto__" },
    { id: "__proto__", name: "dup" },
    { id: "constructor", name: "c", location: "constructor" },
    { id: "toString", name: "t" }] });
  assert.deepEqual(s.plants.map((p) => p.name), ["a", "c", "t"]);
  const stats = C.statistics(s.plants, TODAY);
  assert.equal(stats.byLocation["__proto__"], 1);
  assert.equal(stats.byLocation["constructor"], 1);
  const merged = C.mergeImport(s, C.parseImport(JSON.stringify(
    { app: "PlantForge", version: 1, plants: [{ id: "__proto__", name: "a2" }, { id: "new", name: "n" }] })));
  assert.equal(merged.updated, 1); assert.equal(merged.added, 1); assert.equal(merged.dropped, 0);
  assert.equal(merged.state.plants.find((p) => p.id === "__proto__").name, "a2");
});

test("photo validation requires canonical base64 and bounded size", () => {
  assert.ok(C.validPhoto(PHOTO));
  for (const bad of ["data:image/png;base64,====", "data:image/png;base64,A",
    "data:image/png;base64,AAAA====", "data:image/png;base64,AA=A",
    "data:image/gif;base64," + "A".repeat(400),
    "data:image/jpeg;base64," + "A".repeat(C.LIMITS.photoBytes)])
    assert.equal(C.validPhoto(bad), false, bad.slice(0, 40));
});

test("import preview, newer-version rejection and merge overflow reporting", () => {
  assert.throws(() => C.parseImport(JSON.stringify({ app: "PlantForge", version: 99, plants: [] })), /newer PlantForge/);
  const current = C.sanitizeState({ plants: C.samplePlants(TODAY) });
  const imported = C.parseImport(JSON.stringify({ app: "PlantForge", version: 1, exportedAt: "2026-12-01T00:00:00Z",
    plants: [{ id: current.plants[0].id, name: "Renamed", photos: [{ data: PHOTO }] }, { id: "brand-new", name: "New" }] }));
  const pv = C.previewImport(current, imported);
  assert.deepEqual([pv.total, pv.added, pv.updated, pv.photos], [2, 1, 1, 1]);
  assert.deepEqual(pv.overwriteNames, [current.plants[0].name]);
  assert.equal(pv.droppedOnMerge, 0);
  // Full collection: extra plants are reported dropped, never silently truncated.
  const full = C.sanitizeState({ plants: Array.from({ length: 500 }, (_, i) => ({ id: "p" + i, name: "P" + i })) });
  const extra = C.parseImport(JSON.stringify({ app: "PlantForge", plants: [{ id: "x1", name: "X" }, { id: "p0", name: "P0b" }] }));
  const res = C.mergeImport(full, extra);
  assert.deepEqual([res.added, res.updated, res.dropped, res.state.plants.length], [0, 1, 1, 500]);
  assert.equal(C.previewImport(full, extra).droppedOnMerge, 1);
});

test("statistics next-7-days excludes today; health sort needs-attention first", () => {
  const plants = ["thriving", "healthy", "recovering", "watch", "struggling"].map((h) =>
    C.sanitizePlant({ name: h, health: h, schedules: { water: { intervalDays: 7, lastDone: "2026-12-09" },
      fertilize: { enabled: false, intervalDays: 30, lastDone: TODAY },
      prune: { enabled: false, intervalDays: 90, lastDone: TODAY },
      repot: { enabled: false, intervalDays: 540, lastDone: TODAY } } }));
  const s = C.statistics(plants, TODAY);
  assert.equal(s.dueToday, 5); assert.equal(s.upcoming7, 0);
  assert.deepEqual(C.sortPlants(plants, "health", TODAY).map((p) => p.health),
    ["struggling", "watch", "recovering", "healthy", "thriving"]);
  // Future log entries never inflate the 30-day completion count.
  plants[0].log.push({ id: "f", task: "water", date: "2027-01-01", note: "" });
  assert.equal(C.statistics(plants, TODAY).completions30, 0);
});

test("guide bodies are fully synced, not only headings", () => {
  const md = fs.readFileSync(path.join(root, "GUIDE.md"), "utf8");
  for (const [title, body] of GUIDE) {
    assert.ok(md.includes("## " + title), title);
    assert.ok(md.includes(body), "GUIDE.md body drift: " + title);
    assert.ok(!/[#*`[\]]/.test(body), "in-app guide must not contain raw markdown: " + title);
  }
});

test("every referenced binary/text asset exists; packaging lists include sw.js", () => {
  const refs = new Set();
  for (const f of ["index.html", "sw.js", "manifest.webmanifest", "mobile/scripts/stage-web.mjs"]) {
    const text = fs.readFileSync(path.join(root, f), "utf8");
    for (const m of text.matchAll(/["']([A-Za-z0-9._-]+\.(?:png|ico|svg|js|css|html|webmanifest))["']/g)) refs.add(m[1]);
  }
  for (const r of refs) assert.ok(fs.existsSync(path.join(root, r)), "missing referenced asset: " + r);
  const desk = JSON.parse(fs.readFileSync(path.join(root, "desktop/package.json"), "utf8"));
  assert.ok(desk.build.files.includes("../sw.js"));
  const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
  assert.match(sw, /allSettled/, "one missing asset must not fail SW install");
  assert.match(sw, /plantforge-v10/);
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.webmanifest"), "utf8"));
  for (const icon of manifest.icons) assert.ok(fs.existsSync(path.join(root, icon.src)), icon.src);
});

test("README, license and versions are consistent; no free-license claim", () => {
  const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
  const license = fs.readFileSync(path.join(root, "LICENSE"), "utf8");
  assert.match(readme, /Proprietary A\.R\.J License/);
  assert.match(readme, /github\.com\/ARJ-CODEX/);
  assert.match(license, /A\.R\.J Proprietary License/);
  assert.ok(!/F-Droid|fdroid/i.test(readme), "proprietary app must not claim F-Droid availability");
  const versions = ["package.json", "desktop/package.json", "mobile/package.json"]
    .map((f) => JSON.parse(fs.readFileSync(path.join(root, f), "utf8")).version);
  assert.deepEqual([...new Set(versions)], ["1.1.3"]);
  for (const f of ["package.json", "desktop/package.json", "mobile/package.json"]) {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
    assert.equal(pkg.author, "A.R.J"); assert.equal(pkg.license, "UNLICENSED");
  }
});

/* ---------- Heavy volume / stress ---------- */

const LOG_DATES = Array.from({ length: 400 }, (_, j) => C.addDays(TODAY, -j));
function heavyPlant(i) {
  return {
    id: "heavy-" + i, name: "Heavy Plant Number " + i + " With A Long Name",
    speciesId: C.SPECIES[i % 24].id, location: "Room " + (i % 17),
    acquired: "2024-01-01", health: C.HEALTH[i % 5],
    schedules: { water: { intervalDays: 3 + (i % 14), lastDone: C.addDays(TODAY, -(i % 30)) },
      fertilize: { intervalDays: 30, lastDone: C.addDays(TODAY, -(i % 60)) },
      prune: { intervalDays: 90, lastDone: C.addDays(TODAY, -(i % 120)) },
      repot: { intervalDays: 540, lastDone: C.addDays(TODAY, -(i % 700)) } },
    photos: Array.from({ length: 20 }, (_, j) => ({ id: "ph" + i + "-" + j, date: "2026-01-01", caption: "c" + j, data: PHOTO })),
    notes: Array.from({ length: 250 }, (_, j) => ({ id: "n" + i + "-" + j, date: "2026-01-01", kind: "health", text: "Note " + j + " " + "x".repeat(80) })),
    log: Array.from({ length: 1200 }, (_, j) => ({ id: "l" + i + "-" + j, task: C.TASKS[j % 4], date: LOG_DATES[j % 400], note: "" })),
    measures: Array.from({ length: 250 }, (_, j) => ({ id: "m" + i + "-" + j, date: C.addDays("2024-01-01", j), heightCm: 10 + j / 10 }))
  };
}

test("stress: 500 maxed plants sanitize bounded, stats/filter/sort stay fast", () => {
  const raw = Array.from({ length: 500 }, (_, i) => heavyPlant(i));
  const t0 = Date.now();
  const state = C.sanitizeState({ plants: raw });
  const sanitizeMs = Date.now() - t0;
  assert.equal(state.plants.length, 500);
  for (const p of [state.plants[0], state.plants[499]]) {
    assert.equal(p.photos.length, 12);
    assert.equal(p.notes.length, 200);
    assert.equal(p.log.length, 1000);
    assert.equal(p.measures.length, 200);
  }
  const bytes = C.stateBytes(state);
  const t1 = Date.now();
  let due = 0;
  for (let k = 0; k < 5; k++) {
    const s = C.statistics(state.plants, TODAY);
    due = C.dueList(state.plants, TODAY).length;
    assert.equal(s.total, 500); assert.equal(s.photos, 6000);
    assert.equal(Object.values(s.byHealth).reduce((a, b) => a + b, 0), 500);
    C.sortPlants(C.filterPlants(state.plants, "heavy", "due", TODAY), "due", TODAY);
    C.upcoming(state.plants, TODAY, 7);
  }
  const loopMs = Date.now() - t1;
  console.log(`STRESS sanitize500=${sanitizeMs}ms stateBytes=${bytes} stats+due+filter+sort x5=${loopMs}ms dueTasks=${due}`);
  assert.ok(sanitizeMs < 10000, "sanitize too slow: " + sanitizeMs);
  assert.ok(loopMs < 10000, "hot paths too slow: " + loopMs);
  assert.ok(due > 0);
});

test("stress: hostile mega-import is bounded and sanitized", () => {
  const hostile = { app: "PlantForge", version: 1, plants: Array.from({ length: 3000 }, (_, i) => ({
    id: i % 3 ? "h" + (i % 700) : "__proto__",
    name: "<script>alert(1)</script>" + "y".repeat(500),
    acquired: "2026-02-31", health: "evil", light: "laser", potCm: 1e9,
    schedules: { water: { intervalDays: -5, lastDone: "2026-13-01", snoozedUntil: "junk" } },
    photos: [{ data: "data:text/html;base64,PHNjcmlwdD4=" }, { data: PHOTO }],
    notes: [{ text: "ok" }], log: [{ task: "hack", date: TODAY }],
    measures: [{ date: TODAY, heightCm: -3 }, { date: TODAY, heightCm: 50 }]
  })) };
  const text = JSON.stringify(hostile);
  assert.ok(text.length < C.LIMITS.importBytes, "fixture must pass the size gate: " + text.length);
  const t0 = Date.now();
  const imported = C.parseImport(text);
  const ms = Date.now() - t0;
  console.log(`STRESS hostileImport bytes=${text.length} kept=${imported.plants.length} dropped=${imported.meta.droppedPlants} ms=${ms}`);
  assert.ok(imported.plants.length <= 500);
  assert.ok(imported.meta.droppedPlants > 0);
  for (const p of imported.plants.slice(0, 50)) {
    assert.ok(p.name.length <= 80); assert.equal(p.photos.length, 1);
    assert.equal(p.log.length, 0); assert.equal(p.measures.length, 1);
    assert.ok(p.schedules.water.intervalDays >= 1);
    assert.ok(C.isDateStr(p.schedules.water.lastDone));
  }
  assert.ok(ms < 10000);
});

test("stress: long session - 10,000 care actions and a simulated year", () => {
  const plants = C.sanitizeState({ plants: Array.from({ length: 100 }, (_, i) => heavyPlant(i)) }).plants;
  const t0 = Date.now();
  let day = TODAY;
  for (let step = 0; step < 10000; step++) {
    const p = plants[step % plants.length];
    const task = C.TASKS[step % 4];
    if (step % 7 === 0) C.snoozeTask(p, task, 3, day);
    else C.completeTask(p, task, day);
    if (step % 28 === 0) day = C.addDays(day, 1);
    assert.ok(p.log.length <= 1000);
  }
  // Simulated year of daily due checks over the same collection.
  let dueTotal = 0;
  for (let d = 0; d < 365; d++) dueTotal += C.dueList(plants, C.addDays(TODAY, d)).length;
  const ms = Date.now() - t0;
  console.log(`STRESS longSession 10000 actions + 365 due scans=${ms}ms endDay=${day} dueTotal=${dueTotal}`);
  assert.ok(ms < 10000, "long session too slow: " + ms);
  assert.ok(dueTotal > 0);
  for (const p of plants) for (const t of C.TASKS) assert.ok(C.isDateStr(C.nextDue(p.schedules[t])));
});

test("stress: export size accounting vs import/storage caps", () => {
  const state = C.sanitizeState({ plants: Array.from({ length: 50 }, (_, i) => heavyPlant(i)) });
  const text = C.makeExport(state, new Date("2026-12-16T00:00:00Z"));
  console.log(`STRESS export50heavy bytes=${text.length} importCap=${C.LIMITS.importBytes} stateBytes=${C.stateBytes(state)}`);
  if (text.length <= C.LIMITS.importBytes) assert.equal(C.parseImport(text).plants.length, 50);
  else assert.throws(() => C.parseImport(text), /6 MB/);
  // A realistic photo-heavy collection can exceed local storage long before the
  // plant cap; the app must warn (checked in app.js) rather than fail silently.
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  assert.match(app, /Local storage is nearly full/);
  assert.match(app, /rolled back/);
});
