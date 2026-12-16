/* PlantForge tests. Copyright (c) A.R.J. All rights reserved. */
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

test("species library is complete and valid", () => {
  assert.equal(C.SPECIES.length, 24);
  const ids = new Set();
  for (const sp of C.SPECIES) {
    assert.ok(!ids.has(sp.id), sp.id); ids.add(sp.id);
    assert.ok(sp.common && sp.latin && sp.tip && sp.safety);
    assert.ok(C.LIGHTS.includes(sp.light));
    for (const k of ["waterDays", "fertilizeDays", "pruneDays", "repotDays"]) assert.ok(sp[k] >= 1 && sp[k] <= 3650);
  }
});

test("date math handles month and leap boundaries", () => {
  assert.equal(C.addDays("2026-01-31", 1), "2026-02-01");
  assert.equal(C.addDays("2024-02-28", 1), "2024-02-29");
  assert.equal(C.diffDays("2026-12-10", TODAY), 6);
  assert.equal(C.diffDays(TODAY, "2026-12-10"), -6);
});

test("due, overdue, soon and off states", () => {
  const p = C.sanitizePlant({ name: "A", acquired: "2026-12-01", schedules: {
    water: { enabled: true, intervalDays: 7, lastDone: "2026-12-01" },
    fertilize: { enabled: true, intervalDays: 30, lastDone: "2026-11-16" },
    prune: { enabled: true, intervalDays: 90, lastDone: "2026-12-01" },
    repot: { enabled: false, intervalDays: 540, lastDone: "2026-12-01" } } });
  assert.equal(C.taskStatus(p, "water", TODAY).state, "overdue");
  assert.equal(C.taskStatus(p, "water", TODAY).days, -8);
  assert.equal(C.taskStatus(p, "fertilize", TODAY).state, "due");
  assert.equal(C.taskStatus(p, "repot", TODAY).state, "off");
  assert.equal(C.dueList([p], TODAY).length, 2);
});

test("complete and snooze reschedule correctly", () => {
  const p = C.sanitizePlant({ name: "A", speciesId: "monstera", acquired: "2026-12-01" });
  C.completeTask(p, "water", TODAY);
  assert.equal(C.nextDue(p.schedules.water), "2026-12-23");
  assert.equal(p.log[0].task, "water");
  const until = C.snoozeTask(p, "water", 3, TODAY);
  assert.equal(until, "2026-12-26");
  assert.equal(C.taskStatus(p, "water", TODAY).due, "2026-12-26");
  C.completeTask(p, "water", TODAY);
  assert.equal(p.schedules.water.snoozedUntil, "");
});

test("hostile plant data is sanitized, never trusted", () => {
  const p = C.sanitizePlant({
    id: "x", name: "<script>alert(1)</script>" + "y".repeat(200), speciesId: "nope",
    light: "laser", health: "dead", potCm: -50, acquired: "not-a-date",
    schedules: { water: { enabled: "yes", intervalDays: 0, lastDone: "2026-13-99" } },
    photos: [{ data: "data:text/html;base64,PHNjcmlwdD4=" }, { data: "data:image/png;base64,iVBORw0KGgo=" }],
    notes: [{ text: "" }, { text: "ok", kind: "evil" }],
    log: [{ task: "hack", date: TODAY }, { task: "water", date: TODAY }],
    measures: [{ date: TODAY, heightCm: "tall" }, { date: TODAY, heightCm: 42 }]
  });
  assert.ok(p.name.length <= 80);
  assert.equal(p.speciesId, ""); assert.equal(p.light, "medium"); assert.equal(p.health, "healthy");
  assert.equal(p.potCm, 0);
  assert.ok(p.schedules.water.intervalDays >= 1);
  assert.equal(p.photos.length, 1);
  assert.equal(p.notes.length, 1); assert.equal(p.notes[0].kind, "general");
  assert.equal(p.log.length, 1); assert.equal(p.measures.length, 1);
  assert.equal(C.esc("<img src=x onerror=1>"), "&lt;img src=x onerror=1&gt;");
});

test("photo validation bounds type and size", () => {
  assert.ok(C.validPhoto("data:image/jpeg;base64,/9j/4AAQ"));
  assert.ok(!C.validPhoto("data:image/svg+xml;base64,PHN2Zz4="));
  assert.ok(!C.validPhoto("https://example.com/x.png"));
  assert.ok(!C.validPhoto("data:image/png;base64," + "A".repeat(C.LIMITS.photoBytes)));
});

test("state sanitization dedupes and bounds collections", () => {
  const many = Array.from({ length: 600 }, (_, i) => ({ id: "p" + (i % 550), name: "P" + i }));
  const s = C.sanitizeState({ plants: many, settings: { reminderHour: 99, units: "yards" }, entitlement: { tier: "pro", licenseKey: "fake" } });
  assert.ok(s.plants.length <= C.LIMITS.plants);
  assert.equal(new Set(s.plants.map((p) => p.id)).size, s.plants.length);
  assert.equal(s.settings.reminderHour, 23); assert.equal(s.settings.units, "cm");
  assert.equal(s.entitlement.tier, "free");
  assert.deepEqual(C.sanitizeState(null).plants, []);
  assert.deepEqual(C.sanitizeState("junk").plants, []);
});

test("search, filter and sort", () => {
  const plants = C.samplePlants(TODAY);
  assert.ok(C.filterPlants(plants, "mona", "all", TODAY).length === 1);
  assert.ok(C.filterPlants(plants, "monstera", "all", TODAY).length === 1);
  assert.ok(C.filterPlants(plants, "", "loc:Balcony", TODAY).length === 1);
  assert.ok(C.filterPlants(plants, "", "health:watch", TODAY).length === 1);
  assert.ok(C.filterPlants(plants, "", "overdue", TODAY).length >= 1);
  const byName = C.sortPlants(plants, "name", TODAY);
  assert.equal(byName[0].name, "Basil Pot");
  const byDue = C.sortPlants(plants, "due", TODAY);
  const first = Math.min(...C.plantTasks(byDue[0], TODAY).filter((s) => s.due).map((s) => s.days));
  assert.ok(first <= 0);
});

test("statistics and growth summary", () => {
  const plants = C.samplePlants(TODAY);
  const s = C.statistics(plants, TODAY);
  assert.equal(s.total, 6);
  assert.ok(s.overdue >= 1); assert.ok(s.completions30 >= 1);
  assert.equal(Object.values(s.byHealth).reduce((a, b) => a + b, 0), 6);
  const g = C.growthSummary(plants[0]);
  assert.equal(g.changeCm, 24); assert.equal(g.count, 3);
  assert.equal(C.growthSummary(C.sanitizePlant({ name: "x" })), null);
});

test("export/import round trip, hostile import rejected", () => {
  const state = C.sanitizeState({ plants: C.samplePlants(TODAY) });
  const text = C.makeExport(state, new Date("2026-12-16T00:00:00Z"));
  const back = C.parseImport(text);
  assert.equal(back.plants.length, 6);
  assert.throws(() => C.parseImport("not json"), /not valid JSON/);
  assert.throws(() => C.parseImport('{"app":"Other","plants":[]}'), /different app/);
  assert.throws(() => C.parseImport('{"plants":{}}'), /plant list/);
  assert.throws(() => C.parseImport("x".repeat(C.LIMITS.importBytes + 1)), /6 MB/);
  const merged = C.mergeImport(state, back);
  assert.equal(merged.added, 0); assert.equal(merged.updated, 6);
  const merged2 = C.mergeImport(C.sanitizeState(null), back);
  assert.equal(merged2.added, 6);
});

test("license key checksum format", () => {
  const body = "ABCD2345EF";
  const key = "PF-ABCD-2345-EF" + C.licenseChecksum(body);
  assert.ok(C.validLicenseKey(key));
  assert.ok(C.validLicenseKey(key.toLowerCase()));
  assert.ok(!C.validLicenseKey("PF-ABCD-2345-EFZZ") || C.licenseChecksum(body) === "ZZ");
  assert.ok(!C.validLicenseKey("PF-XXXX-XXXX-XXXX"));
  assert.ok(!C.validLicenseKey("")); assert.ok(!C.validLicenseKey(null));
});

test("large collection stays correct and bounded", () => {
  const plants = Array.from({ length: 500 }, (_, i) =>
    C.sanitizePlant({ id: "p" + i, name: "Plant " + i, speciesId: C.SPECIES[i % 24].id, acquired: "2026-01-01", location: "Room " + (i % 9) }));
  const started = Date.now();
  const s = C.statistics(plants, TODAY);
  const due = C.dueList(plants, TODAY);
  assert.equal(s.total, 500); assert.ok(due.length > 0);
  assert.ok(Date.now() - started < 2000, "statistics too slow");
});

test("guide covers required topics and matches GUIDE.md headings", () => {
  assert.ok(GUIDE.length >= 14);
  const md = fs.readFileSync(path.join(root, "GUIDE.md"), "utf8");
  for (const [title] of GUIDE) assert.ok(md.includes(title), "GUIDE.md missing: " + title);
});

test("brand, language, license and security invariants", () => {
  const files = ["index.html", "app.js", "core.js", "style.css", "README.md", "GUIDE.md", "LICENSE"];
  for (const f of files) {
    const text = fs.readFileSync(path.join(root, f), "utf8");
    assert.ok(!new RegExp("AR"+"JO").test(text), f + " must be FORGE only");
    assert.ok(!/[\u0600-\u06FF]/.test(text), f + " must be English only");
  }
  const license = fs.readFileSync(path.join(root, "LICENSE"), "utf8");
  assert.match(license, /A\.R\.J Proprietary License/);
  assert.ok(!/MIT License/.test(license));
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /object-src 'none'/);
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  assert.ok(!/\.innerHTML\s*=/.test(app), "app must not inject HTML");
  assert.ok(!/eval\(|new Function/.test(app + fs.readFileSync(path.join(root, "core.js"), "utf8")));
});

test("icon files exist with correct dimensions and transparency", () => {
  const pngSize = (f) => { const b = fs.readFileSync(path.join(root, f)); assert.equal(b.toString("ascii", 1, 4), "PNG"); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  assert.deepEqual(pngSize("icon-512.png"), [512, 512]);
  assert.deepEqual(pngSize("icon-192.png"), [192, 192]);
  assert.deepEqual(pngSize("icon-maskable-512.png"), [512, 512]);
  assert.deepEqual(pngSize("apple-touch-icon.png"), [180, 180]);
  assert.ok(fs.existsSync(path.join(root, "favicon.ico")));
  assert.ok(fs.existsSync(path.join(root, "icon.svg")));
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.webmanifest"), "utf8"));
  assert.equal(manifest.icons.length, 3);
  assert.equal(manifest.display, "standalone");
});

test("android and windows packaging is configured securely", () => {
  const cap = JSON.parse(fs.readFileSync(path.join(root, "mobile/capacitor.config.json"), "utf8"));
  assert.equal(cap.appId, "com.arj.plantforge");
  assert.equal(cap.server.cleartext, false);
  assert.equal(cap.android.allowMixedContent, false);
  const desk = JSON.parse(fs.readFileSync(path.join(root, "desktop/package.json"), "utf8"));
  assert.deepEqual(desk.build.win.target, ["nsis", "portable"]);
  const main = fs.readFileSync(path.join(root, "desktop/main.js"), "utf8");
  for (const needle of ["contextIsolation: true", "nodeIntegration: false", "sandbox: true", "requestSingleInstanceLock", "setWindowOpenHandler"])
    assert.ok(main.includes(needle), "desktop missing " + needle);
  for (const wf of ["android.yml", "windows.yml", "test.yml"])
    assert.ok(fs.existsSync(path.join(root, ".github/workflows", wf)), wf);
});
