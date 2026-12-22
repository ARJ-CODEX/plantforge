/* Round-3 reviewer regressions: silent photo drops on import, image
   decode memory guard, and bounded photo storage in local storage. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const C = require("../core.js");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const app = fs.readFileSync(path.join(root, "app.js"), "utf8");

const PHOTO = "data:image/jpeg;base64," + "A".repeat(400);
const OVERSIZED_PHOTO = "data:image/jpeg;base64," + "A".repeat(C.LIMITS.photoBytes);

function pngHeader(width, height) {
  const b = new Uint8Array(24);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
  b.set([0x49, 0x48, 0x44, 0x52], 12); // IHDR
  const v = new DataView(b.buffer);
  v.setUint32(16, width); v.setUint32(20, height);
  return b;
}
function jpegHeader(width, height) {
  // SOI, APP0 segment, then SOF0 with the frame dimensions.
  return new Uint8Array([
    0xff, 0xd8,
    0xff, 0xe0, 0x00, 0x04, 0x00, 0x00,
    0xff, 0xc0, 0x00, 0x0b, 0x08,
    (height >> 8) & 0xff, height & 0xff, (width >> 8) & 0xff, width & 0xff,
    0x01, 0x01, 0x11, 0x00
  ]);
}
function webpHeader(width, height) {
  const b = new Uint8Array(30);
  b.set([... "RIFF"].map((c) => c.charCodeAt(0)), 0);
  b.set([... "WEBP"].map((c) => c.charCodeAt(0)), 8);
  b.set([... "VP8X"].map((c) => c.charCodeAt(0)), 12);
  const w = width - 1, h = height - 1;
  b[24] = w & 0xff; b[25] = (w >> 8) & 0xff; b[26] = (w >> 16) & 0xff;
  b[27] = h & 0xff; b[28] = (h >> 8) & 0xff; b[29] = (h >> 16) & 0xff;
  return b;
}

test("M2: dimensions are read from the header without decoding", () => {
  assert.deepEqual(C.imageHeaderSize(pngHeader(4000, 3000)),
    { width: 4000, height: 3000, format: "png" });
  assert.deepEqual(C.imageHeaderSize(jpegHeader(8000, 6000)),
    { width: 8000, height: 6000, format: "jpeg" });
  assert.deepEqual(C.imageHeaderSize(webpHeader(12000, 9000)),
    { width: 12000, height: 9000, format: "webp" });
  assert.equal(C.imageHeaderSize(new Uint8Array([1, 2, 3])), null);
  assert.equal(C.imageHeaderSize(pngHeader(0, 100)), null, "zero width is unreadable");
  assert.equal(C.imageHeaderSize(jpegHeader(100, 100).slice(0, 6)), null, "truncated JPEG");
  assert.equal(C.imageHeaderSize(null), null);
});

test("M2: decode plan rejects oversized images before decode, downscales the rest", () => {
  const normal = C.photoDecodePlan(4000, 3000, false); // 12 MP phone photo
  assert.equal(normal.ok, true);
  assert.deepEqual([normal.width, normal.height], [900, 675], "stored at most 900px");

  const huge = C.photoDecodePlan(8000, 6000, false); // 48 MP, full decode
  assert.equal(huge.ok, false, "48 MP full-size decode is refused, not attempted");
  assert.equal(huge.reason, "too-large");
  const scaled = C.photoDecodePlan(8000, 6000, true); // createImageBitmap resize
  assert.equal(scaled.ok, true, "48 MP is fine when decoded straight to stored size");
  assert.deepEqual([scaled.width, scaled.height], [900, 675]);

  assert.equal(C.photoDecodePlan(20000, 20000, true).ok, false,
    "past the hard caps even a scaled decode is refused");
  assert.equal(C.photoDecodePlan(16001, 100, true).ok, false, "hard side cap");
  assert.equal(C.photoDecodePlan(0, 100, true).ok, false);
  assert.equal(C.photoDecodePlan(NaN, 100, true).ok, false);

  const small = C.photoDecodePlan(400, 300, false);
  assert.deepEqual([small.width, small.height], [400, 300], "small photos are not upscaled");
});

test("M2/M3: app guards the header before any decode and stores bounded photos", () => {
  const addPhoto = app.slice(app.indexOf("function addPhoto"), app.indexOf("function openPlantForm"));
  assert.match(addPhoto, /file\.arrayBuffer\(\)\.then\(onHeader/,
    "the header is read before any decode is started");
  assert.equal((addPhoto.match(/decodeFullSize\(\)/g) || []).length, 2,
    "full-size decode is only reached from the header-guarded path");
  assert.match(addPhoto, /var head = C\.imageHeaderSize\(new Uint8Array\(buffer\)\)/);
  assert.match(addPhoto, /createImageBitmap\(file, opts\)/, "large photos use a scaled decode");
  assert.match(addPhoto, /resizeWidth: C\.LIMITS\.photoMaxSide/);
  assert.match(addPhoto, /Never fall back to a full-size decode/,
    "a failed scaled decode never retries at full size");
  assert.match(addPhoto, /data\.length > C\.LIMITS\.photoStoreBytes/,
    "encoding shrinks quality/dimensions to the store target");
  assert.match(addPhoto, /full-resolution original\s+is never written to local storage/);
  assert.match(addPhoto, /stateBytes\(state\) \+ data\.length > 4500000/,
    "nearly-full storage still refuses before adding");
});

test("M3: stored photo size is bounded well under the import cap", () => {
  assert.ok(C.LIMITS.photoStoreBytes < C.LIMITS.photoBytes,
    "new photos target a tighter bound than the legacy hard cap");
  assert.equal(C.validPhoto(OVERSIZED_PHOTO), false, "over the hard cap never validates");
  assert.ok(C.validPhoto(PHOTO));
  for (const [w, h] of [[10000, 7500], [900, 4000], [901, 901], [300, 300]]) {
    const plan = C.photoDecodePlan(w, h, true);
    assert.equal(plan.ok, true);
    assert.ok(Math.max(plan.width, plan.height) <= C.LIMITS.photoMaxSide,
      `${w}x${h} stores within ${C.LIMITS.photoMaxSide}px`);
  }
});

test("M1: an over-cap backup is refused and existing photos are untouched", () => {
  const current = C.sanitizeState({ plants: [{ id: "keep", name: "Keep",
    photos: [{ id: "ph1", date: "2026-01-01", caption: "", data: PHOTO }] }] });
  const before = JSON.stringify(current);
  const overCap = JSON.stringify({ app: "PlantForge", version: 1, plants: [
    { id: "keep", name: "Keep", photos: [{ id: "ph2", data: PHOTO }], notesText: "x".repeat(C.LIMITS.importBytes) }
  ] });
  assert.ok(overCap.length > C.LIMITS.importBytes);
  assert.throws(() => C.parseImport(overCap), /6 MB/, "refused, not partially imported");
  assert.equal(JSON.stringify(current), before, "current collection is unchanged");
  assert.equal(current.plants[0].photos[0].id, "ph1", "existing photo not deleted");
  assert.match(app, /f\.size > C\.LIMITS\.importBytes.*rejected/,
    "the file picker path rejects over-cap files before reading them");
});

test("M1: photos that cannot be imported are counted and warned, never silent", () => {
  const photos = [];
  for (let i = 0; i < C.LIMITS.photosPerPlant + 2; i++)
    photos.push({ id: "ph" + i, date: "2026-01-01", caption: "", data: PHOTO });
  photos.push({ id: "too-big", date: "2026-01-01", caption: "", data: OVERSIZED_PHOTO });
  photos.push({ id: "ph0", date: "2026-01-01", caption: "duplicate", data: PHOTO });
  const imported = C.parseImport(JSON.stringify({ app: "PlantForge", version: 1, plants: [
    { id: "p1", name: "One", photos,
      notes: [{ id: "n1", text: "kept" }, { id: "n1", text: "duplicate" }, { id: "n2", text: "  " }] }
  ] }));
  assert.equal(imported.plants[0].photos.length, C.LIMITS.photosPerPlant);
  assert.equal(imported.meta.droppedPhotos, 4,
    "2 over the per-plant limit + 1 oversized + 1 duplicate are all reported");
  assert.equal(imported.meta.droppedNotes, 2);
  const pv = C.previewImport(C.sanitizeState(null), imported);
  assert.equal(pv.droppedPhotos, 4, "preview carries the dropped-photo count");
  assert.equal(pv.droppedNotes, 2);
  assert.match(app, /will NOT be imported/,
    "the preview warns the user before Merge/Replace is chosen");
  assert.match(app, /Cancel to keep your current collection exactly as it is/);
});

test("M1 neighbors: a clean backup reports zero drops and merge keeps existing photos", () => {
  const current = C.sanitizeState({ plants: [{ id: "keep", name: "Keep",
    photos: [{ id: "ph1", date: "2026-01-01", caption: "", data: PHOTO }] }] });
  const imported = C.parseImport(JSON.stringify({ app: "PlantForge", version: 1, plants: [
    { id: "new", name: "New", photos: [{ id: "ph9", date: "2026-01-02", caption: "", data: PHOTO }] }
  ] }));
  assert.equal(imported.meta.droppedPhotos, 0);
  assert.equal(C.previewImport(current, imported).droppedPhotos, 0);
  const merged = C.mergeImport(current, imported);
  assert.equal(merged.added, 1);
  const keep = merged.state.plants.find((p) => p.id === "keep");
  assert.deepEqual(keep.photos.map((x) => x.id), ["ph1"], "merge does not delete existing photos");
  // Round trip of the app's own export stays drop-free.
  const back = C.parseImport(C.makeExport(merged.state));
  assert.equal(back.meta.droppedPhotos, 0);
  assert.equal(back.plants.length, 2);
});
