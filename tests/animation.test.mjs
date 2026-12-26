/* PlantForge motion-system tests. Copyright (c) A.R.J. All rights reserved.
   Guards the A.R.J law: every interaction animated, transform/opacity only,
   no layout thrash, reduced motion respected. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const css = read("style.css");
const js = read("app.js");
const html = read("index.html");

test("transitions never animate layout properties", () => {
  const banned = /\b(width|height|top|left|right|bottom|margin|padding|font-size|all)\b/;
  for (const m of css.matchAll(/transition\s*:\s*([^;}]+)/g)) {
    assert.ok(!banned.test(m[1]), `layout transition: ${m[0]}`);
  }
  assert.ok(!/transition\s*:[^;}]*\bleft\b/.test(css), "switch must not animate left");
});

test("keyframes animate transform/opacity only", () => {
  let i = 0, found = 0;
  while (true) {
    const at = css.indexOf("@keyframes", i);
    if (at < 0) break;
    let depth = 0, j = css.indexOf("{", at);
    const start = j;
    for (; j < css.length; j++) {
      if (css[j] === "{") depth++;
      else if (css[j] === "}" && --depth === 0) break;
    }
    const block = css.slice(start, j);
    for (const decl of block.matchAll(/([a-z-]+)\s*:/g)) {
      assert.ok(["transform", "opacity"].includes(decl[1]),
        `keyframe animates ${decl[1]}: ${css.slice(at, at + 40)}`);
    }
    found++; i = j + 1;
  }
  assert.ok(found >= 12, `expected a full motion system, found ${found} keyframes`);
});

test("every interactive surface has motion states", () => {
  for (const needle of [
    ":active", "button:disabled", ".chip-btn:hover", ".danger-btn:hover", ".icon-btn:hover",
    ".nav-btn.is-active .nav-ico", ".menu-item:hover>span:last-child",
    ".overlay.is-closing", ".confirm-sheet .sheet", ".is-leaving",
    "#toast.is-success", "#toast.is-error", ".error-text", ".success-text", ".shake",
    ".spinner", "button.is-busy", ".status-busy", ".boot-loading",
    ".stagger>.stagger-item", ".view-enter .hero", ".empty img", ".photo-grid figure:hover img",
    "@media(hover:none)", "content-visibility:auto", "touch-action:manipulation",
  ]) assert.ok(css.includes(needle), `missing ${needle}`);
});

test("bars and switches move with transform, not layout", () => {
  assert.match(css, /\.bar-fill\{[^}]*transform:scaleX\(var\(--p/);
  assert.match(css, /switch:checked::after\{transform:translateX\(22px\)/);
  assert.ok(js.includes('style: "--p:"'), "bar value is a scale factor");
  assert.ok(!js.includes('"width:" + pct'), "bar must not set width");
});

test("reduced motion disables animation in CSS and JS", () => {
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{[^}]*animation:none!important;transition:none!important/);
  assert.ok(js.includes('matchMedia("(prefers-reduced-motion: reduce)")'));
  assert.ok(js.includes("function motionDelay"), "JS exit delays collapse under reduced motion");
  assert.ok(js.includes('reducedMotion() ? "auto" : "smooth"'), "smooth scroll respects reduced motion");
});

test("JS motion paths are guarded against double actions", () => {
  assert.ok(js.includes("entry.closing"), "sheet close is single-flight");
  assert.ok(js.includes('classList.add("is-closing")'), "sheet animates out before removal");
  assert.ok(js.includes('classList.add("is-leaving")'), "done/snooze/delete animate out");
  assert.ok(js.includes("b.disabled = true"), "leaving rows disable their buttons first");
  assert.ok(js.includes("function setBusy"), "async work shows a busy state");
  assert.ok(js.includes('setBusy(btn, true, "Processing photo")'));
  assert.ok(js.includes("if (i > 8) return"), "only the first screenful staggers");
  assert.ok(js.includes("renderGrid(false)") && js.includes("draw(false)"),
    "search typing never replays entrance stagger");
  assert.ok(html.includes("boot-loading"), "boot shows a loading state");
  assert.ok(read("sw.js").includes("plantforge-v10"), "cache version bumped for new assets");
});
