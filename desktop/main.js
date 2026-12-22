/* PlantForge for Windows (Electron). Copyright (c) A.R.J. All rights reserved. */
"use strict";
const { app, BrowserWindow, shell, Menu, Notification, ipcMain, dialog } = require("electron");
const path = require("node:path");
const fs = require("node:fs/promises");
const { pathToFileURL } = require("node:url");
const crypto = require("node:crypto");

app.enableSandbox();
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) { app.quit(); }

let mainWindow = null;
const timers = new Set();
function later(fn, ms) { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; }
function clearTimers() { for (const t of timers) clearTimeout(t); timers.clear(); }

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1180, height: 820, minWidth: 380, minHeight: 560,
    backgroundColor: "#0b0b0f",
    icon: path.join(__dirname, "..", "icon-512.png"),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      webviewTag: false,
      allowRunningInsecureContent: false
    }
  });
  Menu.setApplicationMenu(null);
  const indexPath = path.join(__dirname, "..", "index.html");
  mainWindow.loadFile(indexPath);
  // Navigation and window-open restrictions: the app is fully local.
  // Only the app's own page may load in this window (the preload bridge
  // must never be exposed to an arbitrary local file), and only the
  // owner's release page may open externally.
  const indexUrl = pathToFileURL(indexPath).href;
  const isAppUrl = (url) => url === indexUrl || url.startsWith(indexUrl + "#") || url.startsWith(indexUrl + "?");
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!isAppUrl(url)) event.preventDefault();
  });
  mainWindow.webContents.on("will-redirect", (event, url) => {
    if (!isAppUrl(url)) event.preventDefault();
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\/github\.com\/ARJ-CODEX(\/|$)/.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  mainWindow.webContents.session.setPermissionRequestHandler((wc, permission, callback) => {
    callback(permission === "notifications" && mainWindow && wc === mainWindow.webContents);
  });
  mainWindow.on("closed", () => { mainWindow = null; });

  /* Back law (2026-12-17): closing the window asks Stay/Exit in-app first,
     with a warning when unsaved work or a running operation would be lost. */
  {
    const w = mainWindow;
    let allowClose = false, exitPromptOpen = false;
    w.on("close", (event) => {
      if (allowClose) return;
      event.preventDefault();
      if (exitPromptOpen) return;
      exitPromptOpen = true;
      w.webContents.executeJavaScript(
        "window.__arjRequestExit ? window.__arjRequestExit() : true")
        .then((ok) => {
          exitPromptOpen = false;
          if (ok) { allowClose = true; if (!w.isDestroyed()) w.close(); }
        })
        .catch(() => {
          exitPromptOpen = false; allowClose = true;
          if (!w.isDestroyed()) w.close();
        });
    });
    w.webContents.on("will-prevent-unload", (event) => {
      if (allowClose) event.preventDefault();
    });
  }

}

app.on("second-instance", () => {
  if (mainWindow) { if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.focus(); }
});

// Narrow, validated IPC: only a reminder notification with bounded text.
ipcMain.handle("plantforge:notify", (event, payload) => {
  if (!mainWindow || event.sender !== mainWindow.webContents) return false;
  const title = typeof payload?.title === "string" ? payload.title.slice(0, 80) : "PlantForge";
  const body = typeof payload?.body === "string" ? payload.body.slice(0, 240) : "";
  if (!Notification.isSupported()) return false;
  new Notification({ title, body, icon: path.join(__dirname, "..", "icon-192.png") }).show();
  return true;
});

// Export save: real Save-As dialog, success only after the write lands.
// Cancel and write failure resolve as distinct non-success outcomes so
// the renderer can never toast "exported" for a file that does not exist.
let saveInFlight = false;
ipcMain.handle("plantforge:save-text", async (event, payload) => {
  if (!mainWindow || event.sender !== mainWindow.webContents) return { ok: false, reason: "failed" };
  if (saveInFlight) return { ok: false, reason: "failed" };
  saveInFlight = true;
  try {
    return await saveTextDialog(payload);
  } finally {
    saveInFlight = false;
  }
});
async function saveTextDialog(payload) {
  const rawName = typeof payload?.name === "string" ? payload.name : "";
  const name = path.basename(rawName).replace(/[\\/:*?"<>|]/g, "_").slice(0, 120) || "plantforge-backup.json";
  const text = typeof payload?.text === "string" ? payload.text : null;
  if (text === null || text.length > 40 * 1024 * 1024) return { ok: false, reason: "failed" };
  const picked = await dialog.showSaveDialog(mainWindow, {
    title: "Save " + name,
    defaultPath: name,
    filters: [{ name: "JSON", extensions: ["json"] }]
  });
  if (picked.canceled || !picked.filePath) return { ok: false, cancelled: true, reason: "cancelled" };
  /* Write to a temporary file in the same folder and rename over the
     destination: a failed or interrupted write must never truncate an
     existing backup the user picked to overwrite. */
  const dir = path.dirname(picked.filePath);
  const tmp = path.join(dir, ".plantforge-save-" + process.pid + "-" + crypto.randomBytes(6).toString("hex") + ".tmp");
  try {
    await fs.writeFile(tmp, text, "utf8");
    await fs.rename(tmp, picked.filePath);
    return { ok: true, reason: "native" };
  } catch {
    try { await fs.unlink(tmp); } catch { /* already gone */ }
    return { ok: false, reason: "failed" };
  }
}

/* A second instance must never create its own window: it only focuses
   the first instance through the single-instance lock above. */
app.whenReady().then(() => { if (gotLock) createWindow(); });
app.on("activate", () => { if (gotLock && !mainWindow) createWindow(); });
app.on("window-all-closed", () => { clearTimers(); app.quit(); });
app.on("before-quit", clearTimers);
