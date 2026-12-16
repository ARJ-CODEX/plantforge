/* PlantForge preload: one narrow function, no raw IPC. Copyright (c) A.R.J. */
"use strict";
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("PlantForgeNative", Object.freeze({
  notify: (title, body) => ipcRenderer.invoke("plantforge:notify", {
    title: String(title ?? "").slice(0, 80),
    body: String(body ?? "").slice(0, 240)
  })
}));
