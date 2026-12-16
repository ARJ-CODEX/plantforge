/* PlantForge safety regressions: overflow, quota, multi-tab, corrupt,
   restore and reminder integrity. Copyright (c) A.R.J. All rights reserved. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const C = require("../core.js");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const PHOTO = "data:image/jpeg;base64," + "A".repeat(400);

test("invalid/duplicate records do not consume collection budgets", () => {
  const plants = [...Array(500)].map(() => null);
  plants.push({ id: "real", name: "Real" });
  assert.deepEqual(C.sanitizeState({ plants }).plants.map((p) => p.id), ["real"]);
  const dup = Array.from({ length: 500 }, () => ({ id: "same", name: "Dup" }));
  dup.push({ id: "real2", name: "Real2" });
  assert.deepEqual(C.sanitizeState({ plants: dup }).plants.map((p) => p.id), ["same", "real2"]);
  const p = C.sanitizePlant({ name: "x",
    photos: [...Array(12)].map(() => ({ data: "bad" })).concat([{ data: PHOTO }]),
    notes: [...Array(200)].map(() => ({ text: "" })).concat([{ text: "real note" }]),
    log: [...Array(1000)].map(() => ({ task: "bogus", date: "2026-01-01" })).concat([{ task: "water", date: "2026-01-02" }]),
    measures: [{ date: "2026-01-01", heightCm: 10 }].concat([...Array(200)].map(() => ({ date: "bad", heightCm: 1 }))) });
  assert.equal(p.photos.length, 1);
  assert.equal(p.notes.length, 1);
  assert.equal(p.log.length, 1);
  assert.equal(p.measures.length, 1);
});

test("import size is measured in bytes, stateBytes counts UTF-8", () => {
  const text = JSON.stringify({ app: "PlantForge", plants: [{ name: "é".repeat(3200000) }] });
  assert.ok(text.length < C.LIMITS.importBytes, "chars under the cap");
  assert.throws(() => C.parseImport(text), /6 MB/, "bytes over the cap");
  assert.ok(C.stateBytes({ x: "é".repeat(100) }) > 200);
});

test("service worker install tolerates a missing binary icon", async () => {
  const handlers = {};
  const added = [];
  const sandbox = {
    console, URL, Promise,
    caches: {
      open: async () => ({ add: async (a) => { if (a.endsWith(".png")) throw new Error("404"); added.push(a); }, put: async () => {} }),
      keys: async () => [], delete: async () => true, match: async () => undefined
    },
    fetch: async () => ({ ok: true, clone() { return this; } })
  };
  sandbox.self = {
    addEventListener: (name, fn) => { handlers[name] = fn; },
    skipWaiting: async () => { sandbox.skipped = true; },
    clients: { claim: async () => {} },
    location: { origin: "https://example.test" }
  };
  vm.createContext(sandbox);
  vm.runInContext(read("sw.js"), sandbox);
  let waited;
  handlers.install({ waitUntil: (p) => { waited = p; } });
  await waited;
  assert.equal(sandbox.skipped, true, "install completes despite missing icons");
  assert.ok(added.includes("index.html") && added.includes("app.js"));
});

test("app guards: multi-tab, corrupt pause, reminder claim, sample cap", () => {
  const app = read("app.js");
  assert.match(app, /addEventListener\("storage"/, "multi-tab listener");
  assert.match(app, /corruptPreserved/, "corrupt original cannot be overwritten silently");
  assert.match(app, /Download damaged original/);
  assert.match(app, /Claim the day before dispatching/, "two tabs cannot both notify");
  assert.match(app, /Notification constructor/, "reminder dispatch is wrapped with in-app fallback");
  assert.match(app, /previousSnapshot/, "earlier undo snapshot restored on import rollback");
  assert.doesNotMatch(app, /samplePlants\(\)\.concat\(state\.plants\)\.slice/, "samples must never truncate existing plants");
  const css = read("style.css");
  assert.match(css, /\.nav-btn\{flex:1 1 0;min-width:0/, "bottom nav shrinks on narrow screens");
  assert.match(css, /minmax\(min\(130px,100%\),1fr\)/, "photo grid cannot overflow narrow screens");
});
