/* PlantForge preload: narrow functions only, no raw IPC. Copyright (c) A.R.J. */
"use strict";
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("PlantForgeNative", Object.freeze({
  notify: (title, body) => ipcRenderer.invoke("plantforge:notify", {
    title: String(title ?? "").slice(0, 80),
    body: String(body ?? "").slice(0, 240)
  }),
  /* Real Save-As dialog in the main process: resolves {ok:true} only
     after the file is written, {ok:false,cancelled:true} when the user
     cancels, {ok:false} on a write failure. A blob a[download] click
     cannot report any of that, so exports must never use it here. */
  saveText: (name, mime, text) => ipcRenderer.invoke("plantforge:save-text", {
    name: String(name ?? "").slice(0, 120),
    mime: String(mime ?? "").slice(0, 80),
    text: String(text ?? "")
  })
}));
