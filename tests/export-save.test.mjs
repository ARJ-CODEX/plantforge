/* Android export/save behavioural tests. Copyright (c) A.R.J.
   These drive the real saveTextFile decision logic with mocked native
   bridges and assert the reported outcome; removing a guard (for example
   falling back to a blob download inside the Android shell, or reporting
   success before the bridge answers) fails these tests. */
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

function blobEnv(win) {
  const clicks = [];
  return {
    clicks,
    env: {
      window: win,
      Blob: class { constructor(parts, opts) { this.parts = parts; this.type = opts.type; } },
      URL: { createObjectURL: () => "blob:fake", revokeObjectURL: () => {} },
      document: {
        createElement: () => ({ click() { clicks.push(this.download); }, remove() {} }),
        body: { appendChild() {} }
      },
      setTimeout: () => 0
    }
  };
}

test("native save bridge: success only after the bridge confirms", async () => {
  const win = {};
  let seen = null;
  win.ArjoNativeSave = { saveText(name, mime, text) { seen = [name, mime, text]; } };
  const { env, clicks } = blobEnv(win);
  let settled = false;
  const pending = C.saveTextFile(env, "plantforge-backup.json", "application/json", "{}")
    .then((r) => { settled = true; return r; });
  await new Promise((r) => setImmediate(r));
  assert.equal(settled, false, "must not report success before the native save finishes");
  assert.deepEqual(seen, ["plantforge-backup.json", "application/json", "{}"]);
  win.__plantforgeSaved(true);
  assert.deepEqual(await pending, { ok: true, reason: "native" });
  assert.equal(clicks.length, 0, "no blob download on Android");
});

test("native save bridge: cancel and busy are reported honestly", async () => {
  const win = { ArjoNativeSave: { saveText() {} } };
  const { env } = blobEnv(win);
  const first = C.saveTextFile(env, "a.json", "application/json", "{}");
  const second = await C.saveTextFile(env, "b.json", "application/json", "{}");
  assert.equal(second.ok, false);
  assert.equal(second.busy, true, "a second save must not overwrite the pending callback");
  win.__plantforgeSaved(false);
  const r = await first;
  assert.equal(r.ok, false);
  assert.equal(r.cancelled, true);
});

test("native save bridge: a throwing bridge fails, never toasts success", async () => {
  const win = { ArjoNativeSave: { saveText() { throw new Error("no activity"); } } };
  const { env, clicks } = blobEnv(win);
  const r = await C.saveTextFile(env, "a.json", "application/json", "{}");
  assert.equal(r.ok, false);
  assert.equal(clicks.length, 0);
});

test("Capacitor: writes cache file, shares files:[uri], cleans up after a grace period", async () => {
  const calls = [];
  const timers = [];
  const win = { Capacitor: { Plugins: {
    Filesystem: {
      writeFile: async (o) => { calls.push(["write", o]); return { uri: "file:///cache/a.json" }; },
      deleteFile: async (o) => { calls.push(["delete", o]); }
    },
    Share: { share: async (o) => { calls.push(["share", o]); } }
  } } };
  const { env, clicks } = blobEnv(win);
  env.setTimeout = (fn, ms) => { timers.push([fn, ms]); return timers.length; };
  const r = await C.saveTextFile(env, "a.json", "application/json", "{\"x\":1}");
  assert.equal(r.ok, true);
  const share = calls.find((c) => c[0] === "share")[1];
  assert.deepEqual(share.files, ["file:///cache/a.json"], "file must be shared via files:[uri]");
  assert.equal(share.url, undefined, "Share.share({url:'file://...'}) is forbidden");
  const write = calls.find((c) => c[0] === "write")[1];
  assert.notEqual(write.path, "a.json", "cache copy gets a unique name, not the day-stamped export name");
  assert.ok(!calls.some((c) => c[0] === "delete"),
    "copy must survive Share settling: the recipient may read the URI lazily");
  assert.equal(timers.length, 1, "grace-period cleanup is scheduled");
  assert.ok(timers[0][1] >= 30000, "grace period is long enough for a lazy recipient");
  timers[0][0]();
  await new Promise((res) => setImmediate(res));
  const del = calls.find((c) => c[0] === "delete");
  assert.ok(del, "temporary export copy is cleaned up after the grace period");
  assert.equal(del[1].path, write.path, "cleanup deletes the unique copy it wrote");
  assert.equal(clicks.length, 0);
});

test("Capacitor: share cancel reports unconfirmed, keeps copy for grace period", async () => {
  let deleted = false;
  const timers = [];
  const win = { Capacitor: { Plugins: {
    Filesystem: {
      writeFile: async () => ({ uri: "file:///cache/a.json" }),
      deleteFile: async () => { deleted = true; }
    },
    Share: { share: async () => { throw new Error("Share canceled"); } }
  } } };
  const { env } = blobEnv(win);
  env.setTimeout = (fn, ms) => { timers.push([fn, ms]); return timers.length; };
  const r = await C.saveTextFile(env, "a.json", "application/json", "{}");
  assert.equal(r.ok, false, "a cancel report is never success");
  assert.equal(r.cancelled, true);
  assert.equal(r.unconfirmed, true,
    "Android's chooser can report canceled after a target was picked, so the outcome is unconfirmed, not a definite cancel");
  assert.equal(deleted, false,
    "copy must not be deleted instantly: a recipient may already be reading it");
  assert.equal(timers.length, 1, "grace-period cleanup still removes the copy");
  timers[0][0]();
  await new Promise((res) => setImmediate(res));
  assert.equal(deleted, true, "cancel must not leave the temporary copy behind forever");
});

test("Capacitor: write failure reports failed and never shares", async () => {
  let shared = false;
  const win = { Capacitor: { Plugins: {
    Filesystem: { writeFile: async () => { throw new Error("disk full"); }, deleteFile: async () => {} },
    Share: { share: async () => { shared = true; } }
  } } };
  const { env } = blobEnv(win);
  const r = await C.saveTextFile(env, "a.json", "application/json", "{}");
  assert.equal(r.ok, false);
  assert.equal(r.cancelled, undefined);
  assert.equal(shared, false);
});

test("manual Android shell without a save bridge fails honestly, no blob", async () => {
  const win = { ArjNative: { exitApp() {} } };
  const { env, clicks } = blobEnv(win);
  const r = await C.saveTextFile(env, "a.json", "application/json", "{}");
  assert.equal(r.ok, false);
  assert.equal(r.reason, "no-native-save");
  assert.equal(clicks.length, 0, "blob a[download] saves nothing in the Android WebView");
});

test("web/desktop keeps the real blob download", async () => {
  const { env, clicks } = blobEnv({});
  const r = await C.saveTextFile(env, "plantforge-backup.json", "application/json", "{}");
  assert.equal(r.ok, true);
  assert.deepEqual(clicks, ["plantforge-backup.json"]);
});

test("app wires both exports through saveTextFile and unpauses only on save", () => {
  const app = read("app.js");
  assert.ok(!/a\.download/.test(app), "no direct blob download left in app.js");
  assert.match(app, /C\.saveTextFile\(/);
  assert.match(app, /function \(\) \{ corruptPreserved = true; \}/,
    "damaged-original save must unpause saving only after a real save");
  const mobile = JSON.parse(read("mobile/package.json"));
  assert.ok(mobile.dependencies["@capacitor/filesystem"], "Filesystem plugin is a real dependency");
  assert.ok(mobile.dependencies["@capacitor/share"], "Share plugin is a real dependency");
});

test("reproducible build: lockfiles match manifests, CI uses npm ci", () => {
  for (const dir of [".", "mobile", "desktop"]) {
    const pkg = JSON.parse(read(path.join(dir, "package.json")));
    const lock = JSON.parse(read(path.join(dir, "package-lock.json")));
    assert.equal(lock.name, pkg.name, dir + " lockfile name");
    assert.equal(lock.version, pkg.version, dir + " lockfile version");
    assert.equal(lock.packages[""].version, pkg.version, dir + " lockfile root version");
    for (const dep of Object.keys(pkg.dependencies || {}))
      assert.ok(lock.packages["node_modules/" + dep], dir + " lockfile pins " + dep);
  }
  for (const wf of [".github/workflows/android.yml", ".github/workflows/windows.yml", ".github/workflows/test.yml"]) {
    const y = read(wf);
    assert.match(y, /npm ci/, wf + " installs from the lockfile");
    assert.ok(!/npm install/.test(y), wf + " must not float dependencies");
  }
  const ignore = read(".gitignore");
  for (const rule of ["node_modules/", "*.keystore", "*.jks", ".env"])
    assert.ok(ignore.includes(rule), ".gitignore covers " + rule);
  assert.ok(!/package-lock/.test(ignore), ".gitignore must not hide lockfiles");
});

test("every script index.html loads is staged, packaged and precached", () => {
  const html = read("index.html");
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(scripts.includes("locale-en.js"));
  const stage = read("mobile/scripts/stage-web.mjs");
  const desktop = read("desktop/package.json");
  const sw = read("sw.js");
  for (const s of scripts) {
    assert.ok(stage.includes('"' + s + '"'), "mobile staging includes " + s);
    assert.ok(desktop.includes('"../' + s + '"'), "desktop packaging includes " + s);
    assert.ok(sw.includes('"' + s + '"'), "service worker precaches " + s);
  }
});
