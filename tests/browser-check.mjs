/* PlantForge Chromium workflow check via CDP. Copyright (c) A.R.J. */
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROME || [
  path.join(process.env.HOME || "", ".cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell"),
  "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium", "/usr/bin/chromium-browser", "/opt/google/chrome/chrome",
].find((p) => fs.existsSync(p));
if (!CHROME) { console.error("No Chromium/Chrome executable found. Set CHROME=/path/to/chrome."); process.exit(1); }
const MIME = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon" };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split("?")[0]);
  const file = path.join(root, url === "/" ? "index.html" : url);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const profile = fs.mkdtempSync("/tmp/plantforge-chrome-");
const chrome = spawn(CHROME, ["--headless", "--disable-gpu", "--no-sandbox", "--remote-debugging-port=0",
  "--user-data-dir=" + profile, "about:blank"], { stdio: ["ignore", "pipe", "pipe"] });
let wsUrl = null;
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error("Chrome DevTools timeout")), 20000);
  chrome.stderr.on("data", (d) => {
    const m = String(d).match(/DevTools listening on (ws:\/\/\S+)/);
    if (m) { wsUrl = m[1]; clearTimeout(timer); resolve(); }
  });
});
const httpPort = new URL(wsUrl).port;
const target = await (await fetch(`http://127.0.0.1:${httpPort}/json/new?http://127.0.0.1:${port}/`, { method: "PUT" })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let id = 0; const pending = new Map(); const consoleErrors = [];
ws.addEventListener("message", (e) => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error")
    consoleErrors.push(msg.params.args.map((a) => a.value || a.description || "").join(" "));
  if (msg.method === "Runtime.exceptionThrown")
    consoleErrors.push("EXCEPTION: " + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
});
const send = (method, params = {}) => new Promise((resolve) => {
  const mid = ++id; pending.set(mid, resolve);
  ws.send(JSON.stringify({ id: mid, method, params }));
});
const evalJs = async (expr) => {
  const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 600));
  return r.result.result.value;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/* Poll instead of fixed sleeps: fixed waits flake on a loaded shared VM. */
async function waitFor(expr, timeout = 12000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try { if (await evalJs(expr)) return true; } catch (e) { /* page still loading */ }
    await wait(150);
  }
  return false;
}
/* Reload and wait for the new document's load event. Without this, waitFor
   can match the old document's text before navigation swaps the DOM. */
async function reloadPage() {
  const loaded = new Promise((resolve) => {
    const onMessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.method === "Page.loadEventFired") {
        ws.removeEventListener("message", onMessage);
        resolve();
      }
    };
    ws.addEventListener("message", onMessage);
  });
  await send("Page.reload");
  await Promise.race([loaded, wait(8000)]);
}
async function shot(name) {
  const r = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(path.join(root, "docs", name), Buffer.from(r.result.data, "base64"));
}
const checks = [];
const check = (name, cond) => { checks.push([name, !!cond]); console.log((cond ? "PASS " : "FAIL ") + name); };

await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send("Page.navigate", { url: `http://127.0.0.1:${port}/` });
await waitFor(`document.body.innerText.includes("Your collection is empty")`);
check("mobile loads with empty state", await evalJs(`document.body.innerText.includes("Your collection is empty")`));
check("mobile no horizontal overflow", await evalJs(`document.documentElement.scrollWidth <= 391`));
// The bottom nav slides up with nav-in (translateY 22px) for .45s; a rect read
// mid-animation sticks out below the viewport and fails the containment check.
await waitFor(`(()=>{const n=document.querySelector(".canopy-nav");return !!n && [...n.getAnimations()].every(a=>a.playState==="finished");})()`);
check("menu-only: no footer bar stacked on bottom nav, content ends above nav", await evalJs(`(()=>{
  const m=document.querySelector('#main').getBoundingClientRect();
  const n=document.querySelector('.canopy-nav').getBoundingClientRect();
  return getComputedStyle(document.querySelector('.arj-footer')).display==='none' &&
    m.bottom<=n.top && n.bottom<=window.innerHeight &&
    document.body.scrollHeight<=window.innerHeight;})()`));
await evalJs(`[...document.querySelectorAll("button")].find(b=>b.textContent.includes("Load sample")).click()`);
await wait(500);
check("sample collection loads due tasks", await evalJs(`document.body.innerText.includes("Needs care now") && document.body.innerText.includes("Mona")`));
await wait(3400);
await shot("screenshot-mobile.png");
// Complete a due task
const dueBefore = await evalJs(`JSON.parse(localStorage.getItem("plantforge.v1")).plants.length`);
await evalJs(`document.querySelector(".task-row .small-btn.done").click()`);
await wait(400);
check("done action records care", await evalJs(`JSON.parse(localStorage.getItem("plantforge.v1")).plants.some(p=>p.log.length>1)`));
check("plant count stable", dueBefore === 6);
// Collection + search
await evalJs(`document.querySelector('[data-view="collection"]').click()`);
await wait(400);
check("collection shows plants", await evalJs(`document.body.innerText.includes("Pearl")`));
await evalJs(`(()=>{const i=document.querySelector('input[type=search]');i.value="fern";i.dispatchEvent(new Event("input",{bubbles:true}));})()`);
await wait(300);
check("search filters collection", await evalJs(`document.body.innerText.includes("Fernie") && !document.body.innerText.includes("Pearl")`));
await evalJs(`(()=>{const i=document.querySelector('input[type=search]');i.value="";i.dispatchEvent(new Event("input",{bubbles:true}));})()`);
await wait(300);
// Detail sheet + Escape
await evalJs(`document.querySelector(".plant-card").click()`);
await wait(500);
check("plant detail opens with schedules and photos section", await evalJs(`document.body.innerText.includes("Care schedules") && document.body.innerText.includes("Growth photos")`));
await evalJs(`document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))`);
await wait(400);
check("Escape closes detail", await evalJs(`!document.querySelector(".overlay")`));
// Add plant form + unsaved confirm
await evalJs(`document.getElementById("btn-add-top").click()`);
await wait(400);
await evalJs(`(()=>{const i=document.querySelector(".sheet input[type=text]");i.value="Testy";i.dispatchEvent(new Event("input",{bubbles:true}));})()`);
await evalJs(`[...document.querySelectorAll(".sheet button")].find(b=>b.textContent==="Back").click()`);
await wait(400);
check("unsaved changes ask for confirmation", await evalJs(`document.body.innerText.includes("Discard unsaved changes?")`));
await evalJs(`[...document.querySelectorAll("button")].find(b=>b.textContent==="Keep editing").click()`);
await wait(300);
await evalJs(`[...document.querySelectorAll(".sheet .primary-btn")].find(b=>b.textContent==="Add plant").click()`);
await wait(500);
check("new plant is added", await evalJs(`document.body.innerText.includes("Testy")`));
// Species, stats, more/guide/pro
await evalJs(`document.querySelector('[data-view="species"]').click()`); await wait(400);
check("species library renders", await evalJs(`document.body.innerText.includes("Monstera") && document.body.innerText.includes("Use profile")`));
await evalJs(`document.querySelector('[data-view="stats"]').click()`); await wait(400);
check("statistics render", await evalJs(`document.body.innerText.includes("By health") && document.body.innerText.includes("Care rhythm")`));
await evalJs(`document.querySelector('[data-view="more"]').click()`); await wait(400);
await evalJs(`[...document.querySelectorAll(".menu-item")].find(b=>b.textContent.includes("User guide")).click()`); await wait(400);
check("in-app guide opens", await evalJs(`document.body.innerText.includes("Getting started") && document.body.innerText.includes("Troubleshooting")`));
await evalJs(`document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))`); await wait(300);
await evalJs(`[...document.querySelectorAll(".menu-item")].find(b=>b.textContent.includes("PlantForge Pro")).click()`); await wait(400);
check("pro section honest: no checkout, donate icon", await evalJs(`document.body.innerText.includes("No Pro checkout is configured") && document.body.innerText.includes("coffee (donate) icon")`));
await evalJs(`document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))`); await wait(300);

// ---- Motion system: entry stagger, sheet exit, error shake, success toast ----
await evalJs(`document.querySelector('[data-view="collection"]').click()`);
check("view entry animates with stagger", await evalJs(
  `document.getElementById("view-collection").classList.contains("view-enter") && !!document.querySelector(".grid.stagger")`));
await wait(700);
await evalJs(`document.querySelector(".plant-card").click()`); await wait(450);
await evalJs(`document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))`);
check("sheet animates out before removal", await evalJs(`!!document.querySelector(".overlay.is-closing")`));
await wait(450);
check("sheet removed after exit animation", await evalJs(`!document.querySelector(".overlay")`));
await evalJs(`document.getElementById("btn-add-top").click()`); await wait(450);
await evalJs(`[...document.querySelectorAll(".sheet .primary-btn")].find(b=>b.textContent==="Add plant").click()`);
check("empty name shows animated error and shakes field", await evalJs(
  `document.querySelector(".error-text").textContent.includes("Give the plant a name") && document.querySelector(".sheet input.shake") !== null`));
await evalJs(`document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))`); await wait(450);
// Statistics bars scale with transform, not width
await evalJs(`document.querySelector('[data-view="stats"]').click()`); await wait(700);
check("stat bars use transform scaleX", await evalJs(
  `(()=>{const f=document.querySelector(".bar-fill");return f && getComputedStyle(f).transform.startsWith("matrix") && !f.style.width;})()`));
check("switch knob transitions transform", await evalJs(
  `(()=>{const s=document.createElement("input");s.type="checkbox";s.className="switch";document.body.appendChild(s);
    const t=getComputedStyle(s,"::after").transitionProperty;s.remove();return t.includes("transform") && !t.includes("left");})()`));

// ---- Frame performance: spaced navigation, mobile viewport ----
// Headless software rendering on a shared VM cannot prove 60fps (a blank page
// already shows ~67ms p95 frames here), so assert the median frame and the
// synchronous interaction cost, and report p95/max/long tasks for the record.
await evalJs(`window.__frames=[];window.__lt=[];window.__clickMs=[];
  try{new PerformanceObserver(l=>{for(const e of l.getEntries())window.__lt.push(Math.round(e.duration))}).observe({entryTypes:["longtask"]})}catch(e){}
  (()=>{let last=performance.now();const step=t=>{window.__frames.push(t-last);last=t;
    if(window.__frames.length<600)requestAnimationFrame(step)};requestAnimationFrame(step);
    ["collection","species","stats","more","today"].forEach((v,i)=>
      setTimeout(()=>{const t=performance.now();
        document.querySelector('[data-view="'+v+'"]').click();
        window.__clickMs.push(Math.round(performance.now()-t))},i*550));
    setTimeout(()=>{const b=document.querySelector(".task-row .small-btn.done");if(b)b.click()},2950);
  })()`);
await wait(3600);
const perf = await evalJs(`(()=>{const f=window.__frames.slice(2).sort((a,b)=>a-b);
  const q=p=>Math.round(f[Math.min(f.length-1,Math.floor(f.length*p))]*10)/10;
  const clicks=window.__clickMs.slice().sort((a,b)=>a-b);
  return {frames:f.length,median:q(.5),p95:q(.95),max:Math.round(f[f.length-1]),
    clickMs:window.__clickMs,clickMedian:clicks[Math.floor(clicks.length/2)],
    longTasksOver100:window.__lt.filter(d=>d>100).length,
    toastSuccess:document.getElementById("toast").classList.contains("is-success")};})()`);
console.log("PERF mobile spaced navigation:", JSON.stringify(perf));
check("frames keep flowing during navigation", perf.frames >= 25);
check("median frame within environment sanity bound (<=100ms)", perf.median <= 100);
check("median view-switch interaction cost <=120ms", perf.clickMedian <= 120);
check("done action shows success toast", perf.toastSuccess);

// ---- Reduced motion: no animation, sheets close immediately ----
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
await reloadPage();
await waitFor(`document.body.innerText.includes("Today in the greenhouse") && !!document.querySelector(".hero")`);
check("reduced motion disables card animation", await evalJs(
  `(()=>{const c=document.querySelector(".card,.empty,.hero");const s=getComputedStyle(c);
    return s.animationName==="none" && (s.transitionDuration==="0s"||s.transitionDuration==="");})()`));
await evalJs(`document.getElementById("btn-add-top").click()`); await wait(250);
check("sheet opens under reduced motion", await evalJs(`!!document.querySelector(".overlay")`));
await evalJs(`document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))`); await wait(60);
check("sheet closes immediately under reduced motion", await evalJs(`!document.querySelector(".overlay")`));
check("reduced motion no horizontal overflow", await evalJs(`document.documentElement.scrollWidth <= 391`));
await send("Emulation.setEmulatedMedia", { features: [] });
await reloadPage();
await waitFor(`document.body.innerText.includes("Today in the greenhouse") && !!document.querySelector(".hero")`);


// ---- Safety pass: snooze options, quota rollback, import preview/undo, delete undo, long names ----
await evalJs(`document.querySelector('[data-view="today"]').click()`); await wait(500);
await evalJs(`[...document.querySelectorAll(".task-row .small-btn")].find(b=>b.textContent==="Snooze").click()`); await wait(450);
check("snooze offers 1, 3 and 7 days", await evalJs(
  `["1 day","3 days","7 days"].every(t=>[...document.querySelectorAll(".sheet button")].some(b=>b.textContent===t))`));
await evalJs(`[...document.querySelectorAll(".sheet button")].find(b=>b.textContent==="7 days").click()`); await wait(600);
check("snooze 7 days records snoozedUntil", await evalJs(
  `JSON.parse(localStorage.getItem("plantforge.v1")).plants.some(p=>Object.values(p.schedules).some(x=>x.snoozedUntil))`));
await evalJs(`(()=>{const s=JSON.parse(localStorage.getItem("plantforge.v1"));
  s.plants.forEach(pl=>{pl.schedules.water.enabled=true;pl.schedules.water.lastDone="2020-01-01";pl.schedules.water.snoozedUntil="";});
  localStorage.setItem("plantforge.v1",JSON.stringify(s));})()`);
await reloadPage(); await waitFor(`document.body.innerText.includes("Needs care now")`); await wait(400);
const logBefore = await evalJs(`JSON.parse(localStorage.getItem("plantforge.v1")).plants.reduce((a,p)=>a+p.log.length,0)`);
await evalJs(`window.__origSetItem=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){ if(k==="plantforge.v1") throw new DOMException("quota","QuotaExceededError"); return window.__origSetItem.call(this,k,v); };`);
await evalJs(`document.querySelector(".task-row .small-btn.done").click()`); await wait(700);
check("quota failure shows not-saved message", await evalJs(
  `document.getElementById("toast").textContent.includes("was not saved")`));
await evalJs(`Storage.prototype.setItem=window.__origSetItem;`);
check("quota failure rolls back in-memory change", await evalJs(
  `JSON.parse(localStorage.getItem("plantforge.v1")).plants.reduce((a,p)=>a+p.log.length,0)===${logBefore}`));
await evalJs(`document.querySelector('[data-view="more"]').click()`); await wait(400);
await evalJs(`[...document.querySelectorAll(".menu-item")].find(b=>b.textContent.includes("Backup")).click()`); await wait(450);
const plantsBeforeImport = await evalJs(`JSON.parse(localStorage.getItem("plantforge.v1")).plants.length`);
await evalJs(`(()=>{const backup=JSON.stringify({app:"PlantForge",version:1,exportedAt:"2026-12-01T00:00:00Z",
  plants:[{id:"import-test-1",name:"Imported Fern",speciesId:"boston-fern",acquired:"2026-12-01"}]});
  const input=document.querySelector('.sheet input[type=file]');
  const dt=new DataTransfer(); dt.items.add(new File([backup],"backup.json",{type:"application/json"}));
  input.files=dt.files; input.dispatchEvent(new Event("change",{bubbles:true}));})()`);
await wait(700);
check("import preview shows merge impact before changing anything", await evalJs(
  `document.body.innerText.includes("Merge would add 1 new plant") && document.body.innerText.includes("automatic backup")`));
check("preview alone does not change collection", await evalJs(
  `JSON.parse(localStorage.getItem("plantforge.v1")).plants.length===${plantsBeforeImport}`));
await evalJs(`[...document.querySelectorAll(".sheet button")].find(b=>b.textContent==="Merge with my collection").click()`); await wait(700);
check("merge adds imported plant and offers undo", await evalJs(
  `JSON.parse(localStorage.getItem("plantforge.v1")).plants.some(p=>p.id==="import-test-1") &&
   document.getElementById("toast").textContent.includes("Undo import")`));
await evalJs(`document.querySelector("#toast .toast-action").click()`); await wait(700);
/* Undo import confirms first: it would also replace interim edits. */
check("undo import asks before replacing interim edits", await evalJs(
  `document.body.innerText.includes("Undo the last import?") &&
   document.body.innerText.includes("changes made since the import")`));
await evalJs(`[...document.querySelectorAll(".sheet button")].filter(b=>b.textContent==="Undo import").pop().click()`); await wait(700);
check("undo import restores previous collection", await evalJs(
  `!JSON.parse(localStorage.getItem("plantforge.v1")).plants.some(p=>p.id==="import-test-1") &&
   JSON.parse(localStorage.getItem("plantforge.v1")).plants.length===${plantsBeforeImport}`));
await evalJs(`(()=>{const s=JSON.parse(localStorage.getItem("plantforge.v1"));
  s.plants[0].name="A".repeat(80); s.plants[0].location="B".repeat(60);
  localStorage.setItem("plantforge.v1",JSON.stringify(s));})()`);
await reloadPage(); await waitFor(`document.body.innerText.includes("Today in the greenhouse") && !!document.querySelector(".hero")`);
await evalJs(`document.querySelector('[data-view="collection"]').click()`); await wait(500);
check("long name/location do not overflow mobile", await evalJs(`document.documentElement.scrollWidth <= 391`));
const countBeforeDelete = await evalJs(`JSON.parse(localStorage.getItem("plantforge.v1")).plants.length`);
await evalJs(`document.querySelector(".plant-card").click()`); await wait(500);
await evalJs(`[...document.querySelectorAll(".sheet button")].find(b=>b.textContent==="Delete plant").click()`); await wait(500);
await evalJs(`[...document.querySelectorAll(".sheet button")].filter(b=>b.textContent==="Delete plant").pop().click()`); await wait(700);
check("delete removes plant and offers undo", await evalJs(
  `JSON.parse(localStorage.getItem("plantforge.v1")).plants.length===${countBeforeDelete - 1} &&
   document.getElementById("toast").textContent.includes("Undo")`));
await evalJs(`document.querySelector("#toast .toast-action").click()`); await wait(700);
check("undo restores deleted plant", await evalJs(
  `JSON.parse(localStorage.getItem("plantforge.v1")).plants.length===${countBeforeDelete}`));
await evalJs(`localStorage.setItem("plantforge.v1","{corrupt-json")`);
await reloadPage(); await waitFor(`document.body.innerText.includes("Your collection is empty")`);
check("corrupt storage kept under recovery key with warning", await evalJs(
  `Object.keys(localStorage).some(k=>k.includes(".corrupt-")) &&
   document.getElementById("toast").textContent.includes("could not be read")`));
await evalJs(`Object.keys(localStorage).filter(k=>k.includes(".corrupt-")).forEach(k=>localStorage.removeItem(k))`);
await evalJs(`localStorage.removeItem("plantforge.v1")`);
await reloadPage();
await waitFor(`document.body.innerText.includes("Your collection is empty")`);
await evalJs(`[...document.querySelectorAll("button")].find(b=>b.textContent.includes("Load sample")).click()`); await wait(500);

// Hostile stored data must not execute
await evalJs(`(()=>{const s=JSON.parse(localStorage.getItem("plantforge.v1"));s.plants[0].name="<img src=x onerror=window.__xss=1>";localStorage.setItem("plantforge.v1",JSON.stringify(s));})()`);
await reloadPage();
await waitFor(`document.body.innerText.includes("Needs care now")`);
check("hostile plant name does not execute", await evalJs(`!window.__xss && document.body.innerText.includes("<img src=x")`));
// Clean screenshots: restore sample-only state, desktop + mobile
await evalJs(`localStorage.removeItem("plantforge.v1")`);
await reloadPage();
await waitFor(`document.body.innerText.includes("Your collection is empty")`);
await evalJs(`[...document.querySelectorAll("button")].find(b=>b.textContent.includes("Load sample")).click()`); await wait(500);
await evalJs(`document.querySelector('[data-view="collection"]').click()`); await wait(400);
await wait(3400);
await shot("screenshot-mobile-collection.png");
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
await evalJs(`document.querySelector('[data-view="today"]').click()`); await wait(800);
check("desktop no horizontal overflow", await evalJs(`document.documentElement.scrollWidth <= 1441`));
await shot("screenshot-desktop.png");
check("no console errors", consoleErrors.length === 0);
if (consoleErrors.length) console.error(consoleErrors.join("\n"));

ws.close(); chrome.kill("SIGTERM"); server.close();
await wait(300);
try {
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 });
} catch { /* Chrome can still hold the profile briefly on Windows; temp dir is disposable */ }
const failed = checks.filter((c) => !c[1]);
console.log(`\nBrowser checks: ${checks.length - failed.length}/${checks.length} passed`);
process.exit(failed.length ? 1 : 0);
