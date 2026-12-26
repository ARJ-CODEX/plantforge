/* PlantForge application. Copyright (c) A.R.J. All rights reserved. */
(function () {
  "use strict";
  var C = window.PlantForgeCore;
  var GUIDE = window.PlantForgeGuide || [];
  var STORE_KEY = "plantforge.v1";
  var PRE_IMPORT_KEY = "plantforge.v1.pre-import";
  var loadWarning = "";
  var corruptRaw = null;
  var corruptPreserved = true;
  var loadFailed = false;
  var state = load();
  var view = "today";
  var ui = { query: "", filter: "all", speciesQuery: "" };
  var overlayStack = [];
  var suppressPop = false;
  var toastTimer = null;
  var reminderTimer = null;
  var viewEnterTimer = null;
  var motionQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  function reducedMotion() { return !!(motionQuery && motionQuery.matches); }
  function motionDelay(ms) { return reducedMotion() ? 0 : ms; }
  /* Stagger entrance for a list/grid/menu: transform+opacity, delay capped so
     long lists never feel slow. Only applied on view/sheet entry, never while
     typing in search (that would replay on every keystroke and feel like lag). */
  function stagger(container) {
    if (!container) return container;
    container.classList.add("stagger");
    Array.prototype.forEach.call(container.children, function (child, i) {
      if (i > 8) return; /* only the first screenful animates; the rest is instant */
      child.classList.add("stagger-item");
      child.style.setProperty("--i", String(i));
    });
    return container;
  }
  function showStatus(el, msg, kind) {
    el.className = kind === "error" ? "error-text" : kind === "success" ? "success-text" : "";
    el.textContent = "";
    void el.offsetWidth; /* restart the entrance animation for the new message */
    el.textContent = msg;
  }
  function shake(el) {
    if (!el || reducedMotion()) return;
    el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake");
    setTimeout(function () { el.classList.remove("shake"); }, 380);
  }
  function setBusy(btn, busy, label) {
    if (!btn) return;
    if (busy) {
      if (btn.dataset.label == null) btn.dataset.label = btn.textContent;
      btn.disabled = true; btn.classList.add("is-busy"); btn.setAttribute("aria-busy", "true");
      if (label) btn.textContent = label;
    } else {
      btn.disabled = false; btn.classList.remove("is-busy"); btn.removeAttribute("aria-busy");
      if (btn.dataset.label != null) { btn.textContent = btn.dataset.label; delete btn.dataset.label; }
    }
  }

  function preserveCorrupt(raw) {
    corruptRaw = raw;
    /* Recovery key is derived from the payload itself: reloading the
       same damaged data reuses one copy instead of filling storage
       with a fresh duplicate on every launch, while a different
       damaged payload still gets its own key. */
    var hash = 5381;
    for (var i = 0; i < raw.length; i++) hash = ((hash << 5) + hash + raw.charCodeAt(i)) >>> 0;
    try { localStorage.setItem(STORE_KEY + ".corrupt-" + raw.length.toString(36) + "-" + hash.toString(36), raw); corruptPreserved = true; }
    catch (e) { corruptPreserved = false; }
    return corruptPreserved;
  }
  /* Sanitizing must never silently shrink stored data: a newer data
     version, dropped plants, or dropped photos/notes/log/measurements
     (invalid, duplicated or over a limit) all mean the next save would
     destroy records this build could not keep. */
  function storedDataProblem(parsed, clean) {
    if (parsed.version != null && (!isFinite(Number(parsed.version)) || Number(parsed.version) > C.VERSION))
      return "newer-version";
    if (clean.plants.length < parsed.plants.length) return "dropped-records";
    for (var i = 0; i < clean.plants.length; i++) {
      var rawPlant = parsed.plants[i], plant = clean.plants[i];
      if (!rawPlant || typeof rawPlant !== "object") return "dropped-records";
      var fields = ["photos", "notes", "log", "measures"];
      for (var j = 0; j < fields.length; j++) {
        var rawList = rawPlant[fields[j]];
        if (Array.isArray(rawList) && rawList.length > plant[fields[j]].length)
          return "dropped-records";
      }
    }
    return "";
  }
  function load() {
    var raw = null;
    try { raw = localStorage.getItem(STORE_KEY); }
    catch (e) {
      /* Storage unreadable is not "empty collection": pause saving so a
         later successful write cannot overwrite data we never read. */
      loadFailed = true;
      loadWarning = "Saved data could not be read (storage unavailable), so saving is paused to protect it. Check storage access, then dismiss this warning to resume saving.";
      return C.sanitizeState(null);
    }
    if (!raw) return C.sanitizeState(null);
    try {
      var parsed = JSON.parse(raw);
      /* Valid JSON with the wrong shape is still damaged data. Sanitizing
         it to an empty collection and saving over it would silently
         destroy the original, so treat it exactly like unparseable data. */
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || !Array.isArray(parsed.plants))
        throw new Error("saved data has an unexpected shape");
      var clean = C.sanitizeState(parsed);
      var problem = storedDataProblem(parsed, clean);
      if (problem) {
        var kept = preserveCorrupt(raw);
        loadWarning = problem === "newer-version"
          ? (kept
            ? "Saved data was made by a newer PlantForge version, so some of it may not be shown here. The original data was kept for recovery; update PlantForge before editing, or export a backup first."
            : "Saved data was made by a newer PlantForge version and a recovery copy could not be stored (storage full). Saving is paused so the original is not overwritten. Download the original, then dismiss this warning to resume saving.")
          : (kept
            ? "Some saved plants or records could not be read and were left out. The original data was kept for recovery; export a backup after checking your collection."
            : "Some saved plants or records could not be read, and a recovery copy could not be stored (storage full). Saving is paused so the damaged original is not overwritten. Download the damaged original, then dismiss this warning to resume saving.");
        /* A newer version's unknown fields would be destroyed by the
           first save here even with a recovery copy, so pause saving
           until the user downloads it or dismisses the warning. */
        if (problem === "newer-version") corruptPreserved = false;
      }
      return clean;
    } catch (e) {
      /* Never silently discard unreadable data: keep the original bytes under
         a recovery key so a later save cannot destroy the only copy. If the
         copy cannot be stored, save() refuses to overwrite the only copy
         until the user downloads it or dismisses the warning. */
      preserveCorrupt(raw);
      loadWarning = corruptPreserved
        ? "Saved data could not be read. The original was kept for recovery; export a backup after checking your collection."
        : "Saved data could not be read, and a recovery copy could not be stored (storage full). Saving is paused so the damaged original is not overwritten. Download the damaged original, then dismiss this warning to resume saving.";
      return C.sanitizeState(null);
    }
  }
  function save() {
    if (loadFailed || (corruptRaw && !corruptPreserved)) {
      toast("Saving is paused so the damaged original data is not overwritten. Download it or dismiss the warning first.", "error");
      return false;
    }
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); return true; }
    catch (e) {
      toast("Storage is full or unavailable, so that change was not saved. Export a backup and remove old photos.", "error",
        { label: "Export backup", fn: exportBackup });
      return false;
    }
  }
  function snapshotState() { return JSON.stringify(state); }
  /* Persist a mutation; on quota failure roll memory back to the snapshot so
     the screen never shows data that a reload would lose. */
  function commit(snapshot) {
    if (save()) { scheduleNativeReminders(false); return true; }
    try { state = C.sanitizeState(JSON.parse(snapshot)); } catch (e) { /* keep current */ }
    return false;
  }
  /* Export through the real platform save path; success is toasted only
     after the file was actually saved/shared/downloaded. On Android a
     blob a[download] saves nothing, so it is never used there. */
  function saveExport(name, text, successMsg, onSaved) {
    var bytes = typeof TextEncoder !== "undefined" ? new TextEncoder().encode(text).length : text.length;
    C.saveTextFile({ window: window, document: document, URL: URL, Blob: Blob, setTimeout: setTimeout },
      name, "application/json", text).then(function (r) {
      if (r.ok) {
        if (onSaved) onSaved();
        if (bytes > C.LIMITS.importBytes)
          toast(successMsg + " But it is larger than the 6 MB import limit. Remove old photos or history before relying on it for restore.", "error");
        else toast(successMsg, "success");
      } else if (r.cancelled && r.unconfirmed)
        toast("Export was cancelled or could not be confirmed, so PlantForge did not mark it saved. Check the destination app before relying on it.", "error");
      else if (r.cancelled) toast("Export cancelled. Nothing was saved.", "error");
      else if (r.busy) toast("Finish the current save first.", "error");
      else if (r.reason === "no-native-save")
        toast("Export is not available in this Android build, so nothing was saved. Update PlantForge and try again.", "error");
      else if (r.reason === "too-large") toast("This export is too large to save on this device. Remove old photos first.", "error");
      else toast("Export failed, so nothing was saved. Please try again.", "error");
    });
  }
  function exportBackup() {
    var info = C.backupExportInfo(state);
    var doExport = function () {
      saveExport("plantforge-backup-" + C.todayStr() + ".json", info.text, "Backup exported.");
    };
    /* Warn before writing a backup this app itself would refuse to
       import back; exporting anyway stays possible for safekeeping. */
    if (info.importable) { doExport(); return; }
    confirmSheet("This backup is too large to import back",
      "This backup is about " + (info.bytes / 1000000).toFixed(1) + " MB, over the 6 MB import limit, so PlantForge would refuse to import it back. Export anyway for safekeeping, or keep editing and remove old photos or history first so the backup stays importable.",
      "Export anyway", doExport);
  }
  /* Re-resolve a plant captured by an open sheet/row against current
     state. Another tab (or a storage-full rollback) replaces state, so
     mutating the captured object would save nothing yet toast success. */
  function livePlant(p) {
    var live = p ? plantById(p.id) : null;
    if (!live) {
      toast("That plant no longer exists, so nothing was changed. The latest data is shown.", "error");
      render(true);
    }
    return live;
  }
  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === "class") el.className = attrs[k];
      else if (k === "text") el.textContent = attrs[k];
      else if (k === "style") el.style.cssText = attrs[k]; // CSSOM: CSP style-src stays strict, bars keep their width
      else if (k.indexOf("on") === 0) el.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] != null) el.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c != null) el.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return el;
  }
  function toast(msg, kind, action) {
    var t = document.getElementById("toast");
    t.textContent = "";
    t.appendChild(document.createTextNode(msg));
    if (action && action.label && action.fn) {
      t.appendChild(h("button", { class: "toast-action", type: "button", text: action.label, onclick: function () {
        t.classList.remove("show"); if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
        action.fn();
      } }));
    }
    t.className = (kind === "error" ? "is-error" : kind === "success" ? "is-success" : "") + (action ? " has-action" : "");
    void t.offsetWidth; /* restart shake/pop when a toast replaces another */
    t.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("show"); toastTimer = null; }, action ? 8000 : 3200);
  }
  function fmtDate(d) {
    if (!d) return "Not scheduled";
    return new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }
  function dueText(s) {
    if (s.state === "off") return "Off";
    if (s.days < 0) return Math.abs(s.days) + (Math.abs(s.days) === 1 ? " day overdue" : " days overdue");
    if (s.days === 0) return "Due today";
    if (s.days === 1) return "Tomorrow";
    return "In " + s.days + " days (" + fmtDate(s.due) + ")";
  }
  function plantById(id) { return state.plants.filter(function (p) { return p.id === id; })[0] || null; }
  function speciesName(p) { var sp = C.speciesById(p.speciesId); return sp ? sp.common : (p.speciesName || "Custom species"); }

  /* ---------- Overlay / navigation ---------- */
  function openSheet(title, meta, build, opts) {
    var root = document.getElementById("overlay-root");
    var sheet = h("div", { class: "sheet", role: "dialog", "aria-modal": "true", "aria-label": title });
    var entry = { el: null, onCloseRequest: null, isDirty: null, closing: false, returnFocus: document.activeElement };
    var head = h("div", { class: "sheet-head" }, [
      h("div", null, [h("h2", { text: title }), meta ? h("div", { class: "meta", text: meta }) : null]),
      h("button", { class: "icon-btn", type: "button", "aria-label": "Close", text: "\u2715", onclick: function () { requestClose(entry); } })
    ]);
    sheet.appendChild(head);
    var body = h("div", { class: "sheet-body" }); sheet.appendChild(body);
    var overlay = h("div", { class: "overlay" + (opts && opts.confirm ? " confirm-sheet" : "") }, [sheet]);
    overlay.addEventListener("mousedown", function (e) { if (e.target === overlay) requestClose(entry); });
    entry.el = overlay; entry.body = body; entry.sheet = sheet;
    overlay.addEventListener("keydown", function (e) {
      if (e.key !== "Tab") return;
      var focusable = sheet.querySelectorAll("button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href]");
      if (!focusable.length) return;
      var firstEl = focusable[0], lastEl = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus(); }
    });
    overlayStack.push(entry);
    root.appendChild(overlay);
    var appEl = document.getElementById("app");
    if (appEl) appEl.inert = true;
    document.body.style.overflow = "hidden";
    try { history.pushState({ pf: overlayStack.length }, ""); } catch (e) { /* file protocol */ }
    build(body, entry);
    var first = sheet.querySelector("input,select,textarea,button:not(.icon-btn)") || sheet.querySelector(".icon-btn");
    if (first) first.focus();
    return entry;
  }
  function requestClose(entry) {
    if (entry.closing) return;
    if (entry.onCloseRequest && entry.onCloseRequest() === false) return;
    closeSheet(entry, false);
  }
  function closeSheet(entry, fromPop) {
    if (entry.closing) return;
    var i = overlayStack.indexOf(entry);
    if (i < 0) return;
    entry.closing = true;
    overlayStack.splice(i, 1);
    entry.el.classList.add("is-closing");
    entry.el.setAttribute("aria-hidden", "true");
    var finish = function () {
      entry.el.remove();
      if (!overlayStack.length) {
        var appEl = document.getElementById("app");
        if (appEl) appEl.inert = false;
        document.body.style.overflow = "";
      }
      var back = entry.returnFocus;
      if (back && back !== document.body && document.contains(back) && !overlayStack.length) back.focus({ preventScroll: true });
    };
    var wait = motionDelay(190);
    if (wait) setTimeout(finish, wait); else finish();
    if (!fromPop) { suppressPop = true; try { history.back(); } catch (e) { suppressPop = false; } }
  }
  window.addEventListener("popstate", function () {
    if (suppressPop) { suppressPop = false; return; }
    var top = overlayStack[overlayStack.length - 1];
    if (top) {
      if (top.onCloseRequest && top.onCloseRequest(true) === false) {
        try { history.pushState({ pf: overlayStack.length }, ""); } catch (e) {}
        return;
      }
      closeSheet(top, true);
    }
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      var top = overlayStack[overlayStack.length - 1];
      if (top) requestClose(top);
    }
  });
  function confirmSheet(title, message, confirmLabel, onConfirm) {
    openSheet(title, null, function (body, entry) {
      body.appendChild(h("p", { text: message }));
      body.appendChild(h("div", { class: "sheet-actions" }, [
        h("button", { class: "ghost-btn", type: "button", text: "Keep editing", onclick: function () { closeSheet(entry, false); } }),
        h("button", { class: "danger-btn", type: "button", text: confirmLabel, onclick: function () { closeSheet(entry, false); onConfirm(); } })
      ]));
    }, { confirm: true });
  }

  /* ---------- Shared pieces ---------- */
  function badge(text, cls) { return h("span", { class: "badge " + (cls || ""), text: text }); }
  function plantThumb(p) {
    if (p.photos.length) return h("img", { class: "plant-thumb", src: p.photos[0].data, alt: "", loading: "lazy", decoding: "async" });
    return h("div", { class: "plant-avatar", "aria-hidden": "true", text: (p.name || "P").trim().charAt(0).toUpperCase() });
  }
  function taskRow(p, s, rerender) {
    var actions = h("div", { class: "task-actions" });
    var row;
    function leaveThen(apply) {
      /* Guard first: the exit animation must never allow a double completion. */
      actions.querySelectorAll("button").forEach(function (b) { b.disabled = true; });
      apply();
      if (row) row.classList.add("is-leaving");
      var wait = motionDelay(190);
      if (wait) setTimeout(rerender, wait); else rerender();
    }
    if (s.state !== "off") {
      actions.appendChild(h("button", { class: "small-btn done", type: "button", text: "Done", "aria-label": "Mark " + C.TASK_LABEL[s.task] + " done for " + p.name, onclick: function (e) {
        e.stopPropagation();
        var live = livePlant(p); if (!live) return;
        leaveThen(function () {
          var snap = snapshotState(), droppedOldestLog = live.log.length >= C.LIMITS.logPerPlant;
          C.completeTask(live, s.task, C.todayStr());
          if (commit(snap)) toast(C.TASK_LABEL[s.task] + " recorded for " + live.name + "." +
            (droppedOldestLog ? " The oldest care-history entry was removed to stay within the history limit." : ""), "success");
        });
      } }));
      actions.appendChild(h("button", { class: "small-btn", type: "button", text: "Snooze", "aria-label": "Snooze " + C.TASK_LABEL[s.task] + " for " + p.name, onclick: function (e) {
        e.stopPropagation();
        openSheet("Snooze " + C.TASK_LABEL[s.task] + " for " + p.name, "Use this when the soil is still moist. The schedule itself does not change.", function (body, entry) {
          body.appendChild(h("div", { class: "sheet-actions" }, [1, 3, 7].map(function (d) {
            return h("button", { class: "gold-btn", type: "button", text: d + (d === 1 ? " day" : " days"), onclick: function () {
              var live = livePlant(p);
              if (!live) { closeSheet(entry, false); return; }
              var snap = snapshotState();
              var until = C.snoozeTask(live, s.task, d);
              var ok = commit(snap);
              closeSheet(entry, false);
              if (ok) toast("Snoozed until " + fmtDate(until) + ".", "success");
              rerender();
            } });
          }).concat([h("button", { class: "ghost-btn", type: "button", text: "Back", onclick: function () { closeSheet(entry, false); } })])));
        }, { confirm: true });
      } }));
    }
    row = h("div", { class: "task-row" }, [
      h("div", null, [h("strong", { text: C.TASK_LABEL[s.task] }), h("div", { class: "when", text: dueText(s) })]),
      badge(s.state === "off" ? "Off" : s.state === "ok" ? "Scheduled" : s.state, s.state),
      actions
    ]);
    return row;
  }
  function emptyState(title, text, actions) {
    return h("div", { class: "empty" }, [
      h("img", { src: "icon-192.png", alt: "", width: "84", height: "84", style: "border-radius:22px" }),
      h("h2", { text: title }), h("p", { text: text }),
      h("div", { class: "row" }, actions)
    ]);
  }
  function addPlantButton(label) { return h("button", { class: "primary-btn", type: "button", text: label || "+ Add Plant", onclick: function () { openPlantForm(null, null); } }); }
  function sampleButton() {
    return h("button", { class: "gold-btn", type: "button", text: "Load sample collection", onclick: function () {
      var room = Math.max(0, C.LIMITS.plants - state.plants.length);
      if (!room) { toast("Collection limit reached (" + C.LIMITS.plants + " plants), so samples were not added. Your plants are unchanged.", "error"); return; }
      var snap = snapshotState();
      var samples = C.samplePlants().slice(0, room);
      state.plants = samples.concat(state.plants);
      if (commit(snap)) toast(samples.length < 6
        ? "Added " + samples.length + " sample plant(s); the collection limit left no room for the rest. Your plants are unchanged."
        : "Sample collection loaded. Edit or delete any plant.", "success");
      render(true);
    } });
  }

  /* ---------- Views ---------- */
  function render(animate) {
    ["today", "collection", "species", "stats", "more"].forEach(function (v) {
      var section = document.getElementById("view-" + v);
      section.hidden = v !== view;
      section.classList.remove("view-enter");
    });
    if (animate && !reducedMotion()) {
      var active = document.getElementById("view-" + view);
      active.classList.add("view-enter");
      if (viewEnterTimer) clearTimeout(viewEnterTimer);
      /* Remove after entry so later in-place rerenders do not replay it. */
      viewEnterTimer = setTimeout(function () { active.classList.remove("view-enter"); viewEnterTimer = null; }, 620);
    }
    document.querySelectorAll(".nav-btn").forEach(function (b) { b.classList.toggle("is-active", b.dataset.view === view); });
    var stats = C.statistics(state.plants);
    var chip = document.getElementById("btn-reminder-state");
    chip.textContent = stats.dueNow ? stats.dueNow + " care due" : "All caught up";
    ({ today: renderToday, collection: renderCollection, species: renderSpecies, stats: renderStats, more: renderMore })[view](!!animate, stats);
    /* Banner after the view render, which rebuilds the section. */
    var oldBanner = document.getElementById("corrupt-banner");
    if (oldBanner) oldBanner.remove();
    if (loadWarning) {
      var banner = h("div", { id: "corrupt-banner", class: "notice", role: "alert" }, [
        h("strong", { text: "Data safety warning. " }),
        h("span", { text: loadWarning }),
        h("div", { class: "sheet-actions" }, [
          corruptRaw ? h("button", { class: "gold-btn", type: "button", text: "Download damaged original", onclick: function () {
            /* Saving stays paused until the damaged original is really
               saved; a cancelled/failed export must not unpause it. */
            saveExport("plantforge-damaged-" + C.todayStr() + ".json", corruptRaw,
              "Damaged original saved. Saving can resume after you dismiss this warning.",
              function () { corruptPreserved = true; });
          } }) : null,
          h("button", { class: "ghost-btn", type: "button", text: "Export backup", onclick: exportBackup }),
          h("button", { class: "ghost-btn", type: "button", text: "Dismiss", onclick: function () {
            loadWarning = ""; corruptRaw = null; corruptPreserved = true; loadFailed = false; render(true);
          } })
        ])
      ]);
      var activeSection = document.getElementById("view-" + view);
      activeSection.insertBefore(banner, activeSection.firstChild);
    }
  }
  function hero(title, text, stats) {
    var pills = (stats || []).map(function (s) {
      return h("div", { class: "stat-pill" + (s.alert ? " alert" : "") }, [h("b", { text: String(s.value) }), h("span", { text: s.label })]);
    });
    return h("div", { class: "hero" }, [h("h1", { text: title }), h("p", { text: text }), pills.length ? stagger(h("div", { class: "hero-stats" }, pills)) : null]);
  }
  function renderToday(animate, stats) {
    var el = document.getElementById("view-today"); el.textContent = "";
    el.appendChild(hero("Today in the greenhouse", "Care that is due or overdue, then the week ahead. A reminder is a prompt to check the pot: always check the soil before watering.", [
      { value: stats.total, label: "Plants" }, { value: stats.overdue, label: "Overdue", alert: stats.overdue > 0 },
      { value: stats.dueToday, label: "Due today" }, { value: stats.upcoming7, label: "Next 7 days" }
    ]));
    if (!state.plants.length) {
      el.appendChild(emptyState("Your collection is empty", "Add your first plant and PlantForge will build its watering, fertilizing, pruning and repotting schedules. Or load the sample collection to explore first.", [addPlantButton("Add your first plant"), sampleButton()]));
      return;
    }
    var due = C.dueList(state.plants);
    el.appendChild(h("h2", { class: "section" }, ["Needs care now", h("span", { class: "sub", text: due.length ? due.length + " task(s) due or overdue" : "Nothing is due. Well kept." })]));
    if (!due.length) el.appendChild(h("div", { class: "notice", text: "All caught up. The next tasks are listed below." }));
    var grid = h("div", { class: "grid" });
    due.forEach(function (d) {
      var card = h("article", { class: "card" }, [
        h("div", { class: "plant-head" }, [plantThumb(d.plant), h("div", null, [h("h3", { text: d.plant.name }), h("div", { class: "meta", text: speciesName(d.plant) + (d.plant.location ? " \u00B7 " + d.plant.location : "") })])]),
        h("div", { class: "task-rows" }, [taskRow(d.plant, d.status, render)])
      ]);
      card.addEventListener("click", function () { openPlantDetail(d.plant.id); });
      grid.appendChild(card);
    });
    el.appendChild(animate ? stagger(grid) : grid);
    var up = C.upcoming(state.plants, C.todayStr(), 7).filter(function (u) { return u.status.days > 0; });
    el.appendChild(h("h2", { class: "section" }, ["Coming up this week", h("span", { class: "sub", text: up.length + " scheduled task(s)" })]));
    var list = h("div", { class: "timeline" });
    up.slice(0, 20).forEach(function (u) {
      list.appendChild(h("div", { class: "entry" }, [
        h("strong", { text: u.plant.name + " \u2014 " + C.TASK_LABEL[u.status.task] }),
        h("div", { class: "meta", text: dueText(u.status) + (u.plant.location ? " \u00B7 " + u.plant.location : "") })
      ]));
    });
    if (!up.length) list.appendChild(h("div", { class: "entry", text: "Nothing scheduled in the next seven days." }));
    el.appendChild(animate ? stagger(list) : list);
  }
  function renderCollection(animate, stats) {
    var el = document.getElementById("view-collection"); el.textContent = "";
    el.appendChild(hero("Plant collection", "Search, filter and sort every plant. Tap a plant for schedules, growth photos, health notes and history.", [
      { value: state.plants.length, label: "Plants" }, { value: stats.species, label: "Species" }
    ]));
    var locations = Array.from(new Set(state.plants.map(function (p) { return p.location; }).filter(Boolean))).sort();
    var search = h("input", { type: "search", placeholder: "Search name, species or location", value: ui.query, "aria-label": "Search plants" });
    search.addEventListener("input", function () { ui.query = search.value; renderGrid(false); });
    var filter = h("select", { "aria-label": "Filter plants" });
    [["all", "All plants"], ["due", "Due or overdue"], ["overdue", "Overdue only"]]
      .concat(C.HEALTH.map(function (x) { return ["health:" + x, C.HEALTH_LABEL[x]]; }))
      .concat(locations.map(function (l) { return ["loc:" + l, "Location: " + l]; }))
      .concat(C.LIGHTS.map(function (l) { return ["light:" + l, C.LIGHT_LABEL[l]]; }))
      .forEach(function (o) { filter.appendChild(h("option", { value: o[0], text: o[1] })); });
    filter.value = ui.filter;
    filter.addEventListener("change", function () { ui.filter = filter.value; renderGrid(false); });
    var sort = h("select", { "aria-label": "Sort plants" });
    [["due", "Sort: next due"], ["name", "Sort: name"], ["acquired", "Sort: newest"], ["health", "Sort: needs attention"]].forEach(function (o) { sort.appendChild(h("option", { value: o[0], text: o[1] })); });
    sort.value = state.settings.sort;
    sort.addEventListener("change", function () { var snap = snapshotState(); state.settings.sort = sort.value; commit(snap); sort.value = state.settings.sort; renderGrid(false); });
    el.appendChild(h("div", { class: "toolbar" }, [search, filter, sort, addPlantButton()]));
    var holder = h("div"); el.appendChild(holder);
    function renderGrid(animateGrid) {
      holder.textContent = "";
      if (!state.plants.length) {
        holder.appendChild(emptyState("No plants yet", "Add your first plant, or load the sample collection to see how schedules, photos and notes work.", [addPlantButton("Add your first plant"), sampleButton()]));
        return;
      }
      var plants = C.sortPlants(C.filterPlants(state.plants, ui.query, ui.filter), state.settings.sort);
      if (!plants.length) {
        holder.appendChild(emptyState("No plants match", "Try a different search or clear the filter.", [
          h("button", { class: "gold-btn", type: "button", text: "Clear search and filter", onclick: function () { ui.query = ""; ui.filter = "all"; render(true); } })
        ]));
        return;
      }
      var grid = h("div", { class: "grid" });
      plants.forEach(function (p) {
        var next = C.plantTasks(p).filter(function (s) { return s.due; }).sort(function (a, b) { return a.days - b.days; })[0];
        var card = h("button", { class: "card plant-card", type: "button", "aria-label": "Open " + p.name }, [
          h("div", { class: "plant-head" }, [plantThumb(p), h("div", null, [
            h("h3", { text: p.name }),
            h("div", { class: "meta", text: speciesName(p) + (p.location ? " \u00B7 " + p.location : "") })
          ])]),
          h("div", { class: "task-rows" }, [
            h("div", null, [badge(C.HEALTH_LABEL[p.health], "health-" + p.health), " ", badge(C.LIGHT_LABEL[p.light])]),
            next ? h("div", { class: "meta", text: "Next: " + C.TASK_LABEL[next.task] + " \u2014 " + dueText(next).toLowerCase() }) : h("div", { class: "meta", text: "No active schedules" })
          ])
        ]);
        card.addEventListener("click", function () { openPlantDetail(p.id); });
        grid.appendChild(card);
      });
      holder.appendChild(animateGrid ? stagger(grid) : grid);
    }
    renderGrid(animate);
  }
  function renderSpecies(animate) {
    var el = document.getElementById("view-species"); el.textContent = "";
    el.appendChild(hero("Species library", "24 care profiles with light, humidity, difficulty and safety notes. Intervals are starting points; adjust them to your home.", [
      { value: C.SPECIES.length, label: "Profiles" }
    ]));
    var search = h("input", { type: "search", placeholder: "Search species", value: ui.speciesQuery, "aria-label": "Search species" });
    var holder = h("div");
    search.addEventListener("input", function () { ui.speciesQuery = search.value; draw(false); });
    el.appendChild(h("div", { class: "toolbar" }, [search]));
    el.appendChild(holder);
    function draw(animateGrid) {
      holder.textContent = "";
      var q = ui.speciesQuery.trim().toLowerCase();
      var list = C.SPECIES.filter(function (s) { return !q || (s.common + " " + s.latin).toLowerCase().indexOf(q) >= 0; });
      if (!list.length) { holder.appendChild(emptyState("No species match", "Try another name, or add the plant with a custom species name.", [addPlantButton()])); return; }
      var grid = h("div", { class: "grid" });
      list.forEach(function (sp) {
        grid.appendChild(h("article", { class: "card" }, [
          h("h3", { text: sp.common, style: "margin:0" }),
          h("div", { class: "meta", text: sp.latin, style: "color:var(--muted);font-style:italic" }),
          h("div", { class: "kv" }, [
            h("div", null, [h("span", { text: "Light" }), h("b", { text: C.LIGHT_LABEL[sp.light] })]),
            h("div", null, [h("span", { text: "Water" }), h("b", { text: "Every " + sp.waterDays + " days" })]),
            h("div", null, [h("span", { text: "Fertilize" }), h("b", { text: "Every " + sp.fertilizeDays + " days" })]),
            h("div", null, [h("span", { text: "Difficulty" }), h("b", { text: sp.difficulty })])
          ]),
          h("p", { text: sp.tip }),
          h("p", { class: "meta", text: "Safety: " + sp.safety, style: "color:var(--muted);font-size:.88rem" }),
          h("button", { class: "gold-btn", type: "button", text: "Use profile", onclick: function () { openPlantForm(null, sp); } })
        ]));
      });
      holder.appendChild(animateGrid ? stagger(grid) : grid);
    }
    draw(animate);
  }
  function bar(label, value, max, red) {
    var pct = max ? value / max : 0;
    return h("div", { class: "bar-row" }, [
      h("span", { text: label }),
      h("div", { class: "bar-track" }, [h("div", { class: "bar-fill" + (red ? " red" : ""), style: "--p:" + pct.toFixed(3) })]),
      h("b", { text: String(value) })
    ]);
  }
  function renderStats(animate, s) {
    var el = document.getElementById("view-stats"); el.textContent = "";
    el.appendChild(hero("Statistics", "Collection health, care rhythm and where your plants live.", [
      { value: s.total, label: "Plants" }, { value: s.completions30, label: "Care in 30 days" },
      { value: s.photos, label: "Growth photos" }, { value: s.overdue, label: "Overdue", alert: s.overdue > 0 }
    ]));
    if (!state.plants.length) { el.appendChild(emptyState("No statistics yet", "Add plants and complete care tasks; your statistics will grow here.", [addPlantButton(), sampleButton()])); return; }
    var maxHealth = Math.max.apply(null, C.HEALTH.map(function (x) { return s.byHealth[x]; }).concat([1]));
    var maxLight = Math.max.apply(null, C.LIGHTS.map(function (x) { return s.byLight[x]; }).concat([1]));
    var locs = Object.keys(s.byLocation).sort(function (a, b) { return s.byLocation[b] - s.byLocation[a]; });
    var maxLoc = locs.length ? s.byLocation[locs[0]] : 1;
    var statsGrid = h("div", { class: "grid" }, [
      h("article", { class: "card" }, [h("h3", { text: "By health" })].concat(C.HEALTH.map(function (x) { return bar(C.HEALTH_LABEL[x], s.byHealth[x], maxHealth, x === "struggling" || x === "watch"); }))),
      h("article", { class: "card" }, [h("h3", { text: "By light" })].concat(C.LIGHTS.map(function (x) { return bar(C.LIGHT_LABEL[x], s.byLight[x], maxLight); }))),
      h("article", { class: "card" }, [h("h3", { text: "By location" })].concat(locs.map(function (l) { return bar(l, s.byLocation[l], maxLoc); }))),
      h("article", { class: "card" }, [
        h("h3", { text: "Care rhythm" }),
        h("div", { class: "kv" }, [
          h("div", null, [h("span", { text: "Completed (30 days)" }), h("b", { text: String(s.completions30) })]),
          h("div", null, [h("span", { text: "Completed (all time)" }), h("b", { text: String(s.completionsTotal) })]),
          h("div", null, [h("span", { text: "Due today" }), h("b", { text: String(s.dueToday) })]),
          h("div", null, [h("span", { text: "Next 7 days" }), h("b", { text: String(s.upcoming7) })])
        ])
      ])
    ]);
    el.appendChild(animate ? stagger(statsGrid) : statsGrid);
  }
  function renderMore(animate) {
    var el = document.getElementById("view-more"); el.textContent = "";
    el.appendChild(hero("More", "Guide, reminders, backup, PlantForge Pro and settings. Your data stays on this device.", []));
    var items = [
      ["User guide", "Complete guide to every feature, data safety and troubleshooting.", openGuide],
      ["Reminders and settings", "Local due-care reminders, reminder hour and measurement units.", openSettings],
      ["Backup and restore", "Export or import your full collection as a validated JSON file.", openBackup],
      ["PlantForge Pro", state.entitlement.tier === "pro" ? "Pro is active on this device." : "Planned paid tier, license activation and support.", openPro],
      ["About PlantForge", "Version, ownership and privacy summary.", openAbout]
    ];
    var list = h("div", { class: "menu-list" });
    items.forEach(function (it) {
      list.appendChild(h("button", { class: "menu-item", type: "button", onclick: it[2] }, [
        h("div", null, [h("h3", { text: it[0] }), h("p", { text: it[1] })]),
        h("span", { "aria-hidden": "true", text: "\u203A" })
      ]));
    });
    el.appendChild(animate ? stagger(list) : list);
    var arjFoot = h("div", { class: "arj-menu-foot" });
    var arjNav = h("nav", { class: "arj-links", "aria-label": "A.R.J links" });
    [["https://github.com/ARJ-CODEX", "A.R.J on GitHub", "GitHub", null],
     ["https://arj-apps.pages.dev", "A.R.J apps", "A.R.J apps", "arj-home.webp"],
     ["https://arj-donate.pages.dev", "Support A.R.J", "Support A.R.J", "arj-donate.webp"]].forEach(function (l) {
      var a = h("a", { href: l[0], target: "_blank", rel: "noopener noreferrer", "aria-label": l[1], title: l[2] });
      if (l[3]) a.appendChild(h("img", { src: l[3], alt: "" }));
      else {
        var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("viewBox", "0 0 16 16"); svg.setAttribute("aria-hidden", "true");
        var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("d", "M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z");
        svg.appendChild(path); a.appendChild(svg);
      }
      arjNav.appendChild(a);
    });
    arjFoot.appendChild(arjNav); arjFoot.appendChild(h("p", { class: "arj-copy", text: "\u00A9 A.R.J" })); el.appendChild(arjFoot);
  }

  /* ---------- Plant detail ---------- */
  function openPlantDetail(id) {
    var p = plantById(id); if (!p) return;
    var sp = C.speciesById(p.speciesId);
    openSheet(p.name, speciesName(p) + (sp ? " \u00B7 " + sp.latin : "") + (p.location ? " \u00B7 " + p.location : ""), function (body, entry) {
      var firstDraw = true;
      function draw() {
        body.textContent = "";
        /* Another tab or a storage-full rollback may have replaced state
           since this sheet opened; always draw (and mutate) the live
           plant, never the captured orphan. */
        var live = plantById(id);
        if (!live) {
          body.appendChild(h("p", { text: "This plant no longer exists. It may have been deleted in another tab." }));
          body.appendChild(h("div", { class: "sheet-actions" }, [
            h("button", { class: "gold-btn", type: "button", text: "Back", onclick: function () { closeSheet(entry, false); render(true); } })
          ]));
          return;
        }
        p = live; sp = C.speciesById(p.speciesId);
        body.className = firstDraw ? "sheet-body" : "sheet-body sheet-body-refresh";
        var animateSections = firstDraw; firstDraw = false;
        body.appendChild(h("div", null, [badge(C.HEALTH_LABEL[p.health], "health-" + p.health), " ", badge(C.LIGHT_LABEL[p.light]), p.potCm ? h("span", null, [" ", badge("Pot " + formatSize(p.potCm))]) : null]));
        if (sp) body.appendChild(h("div", { class: "notice", text: sp.tip + " Safety: " + sp.safety }));
        if (p.notesText) body.appendChild(h("p", { text: p.notesText }));
        body.appendChild(h("h3", { text: "Care schedules" }));
        var rows = h("div", { class: "task-rows" });
        C.plantTasks(p).forEach(function (s) {
          var row = taskRow(p, s, function () { draw(); render(); });
          row.appendChild(h("span", { class: "when", text: "Every " + p.schedules[s.task].intervalDays + "d \u00B7 last " + fmtDate(p.schedules[s.task].lastDone) }));
          rows.appendChild(row);
        });
        body.appendChild(animateSections ? stagger(rows) : rows);

        var growth = C.growthSummary(p);
        body.appendChild(h("h3", { text: "Growth" }));
        if (growth) body.appendChild(h("div", { class: "kv" }, [
          h("div", null, [h("span", { text: "Latest height" }), h("b", { text: formatSize(growth.last.heightCm) })]),
          h("div", null, [h("span", { text: "Change" }), h("b", { text: (growth.changeCm > 0 ? "+" : growth.changeCm < 0 ? "-" : "") + formatSize(Math.abs(growth.changeCm)) + " in " + growth.days + " days" })]),
          h("div", null, [h("span", { text: "Measurements" }), h("b", { text: String(growth.count) })])
        ]));
        else body.appendChild(h("p", { class: "meta", text: "No measurements yet. Add a height to track growth over time.", style: "color:var(--muted)" }));
        var heightInput = h("input", { type: "number", min: "0", step: "0.1", placeholder: state.settings.units === "in" ? "Height (in)" : "Height (cm)", "aria-label": "Height" });
        body.appendChild(h("div", { class: "toolbar" }, [heightInput, h("button", { class: "ghost-btn", type: "button", text: "Add measurement", onclick: function () {
          var v = Number(heightInput.value);
          if (!isFinite(v) || v <= 0 || v > 10000) { toast("Enter a height greater than zero.", "error"); shake(heightInput); heightInput.focus(); return; }
          if (state.settings.units === "in" && v * 2.54 > 10000) { toast("Enter a height greater than zero.", "error"); shake(heightInput); heightInput.focus(); return; }
          var live = livePlant(p); if (!live) { draw(); return; }
          var snap = snapshotState(), droppedOldest = live.measures.length >= 200;
          live.measures.push({ id: C.uid("m"), date: C.todayStr(), heightCm: state.settings.units === "in" ? v * 2.54 : v });
          live.measures = live.measures.slice(-200);
          /* On save failure keep the typed value on screen; redrawing
             would silently discard it while showing a phantom record. */
          if (!commit(snap)) return;
          toast(droppedOldest
            ? "Measurement recorded. The oldest measurement was removed to stay within the 200-measurement limit."
            : "Measurement recorded.", "success");
          draw();
        } })]));

        body.appendChild(h("h3", { text: "Growth photos (" + p.photos.length + "/" + C.LIMITS.photosPerPlant + ")" }));
        if (p.photos.length) {
          var grid = h("div", { class: "photo-grid" });
          p.photos.forEach(function (photo) {
            grid.appendChild(h("figure", null, [
              h("img", { src: photo.data, alt: photo.caption || ("Photo of " + p.name), loading: "lazy", decoding: "async" }),
              h("figcaption", { text: fmtDate(photo.date) + (photo.caption ? " \u00B7 " + photo.caption : "") }),
              h("button", { class: "small-btn", type: "button", text: "Delete photo", onclick: function (e) {
                var live = livePlant(p); if (!live) { draw(); return; }
                e.target.disabled = true;
                var figure = e.target.closest ? e.target.closest("figure") : null;
                if (figure) figure.classList.add("is-leaving");
                var index = live.photos.findIndex(function (x) { return x.id === photo.id; }), snap = snapshotState();
                live.photos = live.photos.filter(function (x) { return x.id !== photo.id; });
                if (commit(snap)) toast("Photo deleted.", "success", { label: "Undo", fn: function () {
                  var plant = plantById(live.id);
                  if (!plant) { toast("That plant no longer exists, so the photo could not be restored.", "error"); render(true); return; }
                  if (plant.photos.some(function (x) { return x.id === photo.id; })) { toast("That photo is already back, so nothing was changed.", "error"); return; }
                  if (plant.photos.length >= C.LIMITS.photosPerPlant) { toast("Photo limit reached, so the deleted photo could not be restored.", "error"); return; }
                  var snap2 = snapshotState();
                  plant.photos.splice(Math.min(Math.max(index, 0), plant.photos.length), 0, photo);
                  if (commit(snap2)) toast("Photo restored.", "success");
                  render(true);
                } });
                var wait = motionDelay(190);
                if (wait) setTimeout(function () { draw(); render(); }, wait); else { draw(); render(); }
              } })
            ]));
          });
          body.appendChild(animateSections ? stagger(grid) : grid);
        } else body.appendChild(h("p", { text: "No photos yet. Add one to watch this plant grow.", style: "color:var(--muted)" }));
        var file = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", class: "sr-only", "aria-label": "Choose a growth photo" });
        var photoBtn = h("button", { class: "gold-btn", type: "button", text: "Add growth photo", onclick: function () { file.click(); } });
        file.addEventListener("change", function () { if (file.files[0]) addPhoto(p, file.files[0], function () { draw(); render(); }, photoBtn); });
        body.appendChild(h("div", { class: "toolbar" }, [photoBtn, file]));

        body.appendChild(h("h3", { text: "Health and growth notes" }));
        var noteKind = h("select", { "aria-label": "Note type" }, [["health", "Health"], ["growth", "Growth"], ["general", "General"]].map(function (o) { return h("option", { value: o[0], text: o[1] }); }));
        var noteText = h("textarea", { rows: "3", maxlength: "2000", placeholder: "Example: New leaf unfurling; checked for pests, none found.", "aria-label": "Note text" });
        body.appendChild(h("label", { class: "field" }, ["Note type", noteKind]));
        body.appendChild(h("label", { class: "field" }, ["Note", noteText]));
        body.appendChild(h("button", { class: "gold-btn", type: "button", text: "Add note", onclick: function () {
          if (!noteText.value.trim()) { toast("Write a note first.", "error"); shake(noteText); noteText.focus(); return; }
          var live = livePlant(p); if (!live) { draw(); return; }
          var snap = snapshotState(), droppedOldestNote = live.notes.length >= C.LIMITS.notesPerPlant;
          live.notes.unshift({ id: C.uid("note"), date: C.todayStr(), kind: noteKind.value, text: noteText.value.trim() });
          live.notes = live.notes.slice(0, C.LIMITS.notesPerPlant);
          /* Keep the typed note on screen if saving failed. */
          if (!commit(snap)) return;
          toast(droppedOldestNote
            ? "Note added. The oldest note was removed to stay within the " + C.LIMITS.notesPerPlant + "-note limit."
            : "Note added.", "success");
          draw();
        } }));
        var timeline = h("div", { class: "timeline", style: "margin-top:14px" });
        p.notes.slice(0, 30).forEach(function (n) {
          timeline.appendChild(h("div", { class: "entry" }, [h("div", { class: "meta", text: fmtDate(n.date) + " \u00B7 " + n.kind }), h("div", { text: n.text })]));
        });
        body.appendChild(animateSections ? stagger(timeline) : timeline);

        body.appendChild(h("h3", { text: "Care history" }));
        var hist = h("div", { class: "timeline" });
        if (!p.log.length) hist.appendChild(h("div", { class: "entry", text: "No care recorded yet." }));
        p.log.slice(0, 30).forEach(function (e) {
          hist.appendChild(h("div", { class: "entry" }, [h("strong", { text: C.TASK_LABEL[e.task] }), h("div", { class: "meta", text: fmtDate(e.date) + (e.note ? " \u00B7 " + e.note : "") })]));
        });
        body.appendChild(animateSections ? stagger(hist) : hist);

        body.appendChild(h("div", { class: "sheet-actions" }, [
          h("button", { class: "primary-btn", type: "button", text: "Edit plant", onclick: function () {
            var live = livePlant(p); if (!live) { draw(); return; }
            closeSheet(entry, false); setTimeout(function () { openPlantForm(live, null); }, 60);
          } }),
          h("button", { class: "ghost-btn", type: "button", text: "Back", onclick: function () { closeSheet(entry, false); } }),
          h("button", { class: "danger-btn", type: "button", text: "Delete plant", onclick: function () {
            var live = livePlant(p); if (!live) { draw(); return; }
            confirmSheet("Delete " + live.name + "?", "The plant, its schedules, notes and photos will be removed from this device. You can undo right after deleting, or export a backup first.", "Delete plant", function () {
              var current = plantById(live.id);
              if (!current) { toast("That plant no longer exists, so nothing was deleted.", "error"); closeSheet(entry, false); render(true); return; }
              var index = state.plants.indexOf(current), snap = snapshotState(), removed = current;
              state.plants = state.plants.filter(function (x) { return x.id !== removed.id; });
              var ok = commit(snap);
              closeSheet(entry, false);
              if (ok) toast(removed.name + " deleted.", "success", { label: "Undo", fn: function () {
                if (plantById(removed.id)) { toast(removed.name + " is already back, so nothing was changed.", "error"); render(true); return; }
                if (state.plants.length >= C.LIMITS.plants) { toast("Collection limit reached, so " + removed.name + " could not be restored.", "error"); return; }
                var snap2 = snapshotState();
                state.plants.splice(Math.min(index, state.plants.length), 0, removed);
                if (commit(snap2)) toast(removed.name + " restored.", "success");
                render(true);
              } });
              render(true);
            });
          } })
        ]));
      }
      draw();
    });
  }
  function formatSize(cm) {
    return state.settings.units === "in" ? (cm / 2.54).toFixed(1) + " in" : Math.round(cm * 10) / 10 + " cm";
  }
  function addPhoto(p, file, done, btn) {
    if (p.photos.length >= C.LIMITS.photosPerPlant) { toast("Photo limit reached for this plant. Delete an old photo first.", "error"); return; }
    if (["image/jpeg", "image/png", "image/webp"].indexOf(file.type) < 0) { toast("Use a JPEG, PNG or WebP image.", "error"); shake(btn); return; }
    if (file.size > 12 * 1024 * 1024) { toast("That image is larger than 12 MB.", "error"); shake(btn); return; }
    setBusy(btn, true, "Processing photo");
    function finish() { setBusy(btn, false); }
    /* Encode a decoded source down to the bounded stored size: at most
       photoMaxSide pixels and the photoStoreBytes target, shrinking
       quality first and dimensions next. The full-resolution original
       is never written to local storage; if even the smallest attempt
       cannot fit the hard cap, fail honestly and store nothing. */
    function storePhoto(source, srcWidth, srcHeight) {
      var data = "";
      var maxSide = C.LIMITS.photoMaxSide;
      for (var attempt = 0; attempt < 4; attempt++) {
        var scale = Math.min(1, maxSide / Math.max(srcWidth, srcHeight));
        var canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(srcWidth * scale));
        canvas.height = Math.max(1, Math.round(srcHeight * scale));
        canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
        var quality = 0.82; data = canvas.toDataURL("image/jpeg", quality);
        while (data.length > C.LIMITS.photoStoreBytes && quality > 0.35) { quality -= 0.12; data = canvas.toDataURL("image/jpeg", quality); }
        if (data.length <= C.LIMITS.photoStoreBytes) break;
        maxSide = Math.round(maxSide * 0.7); /* shrink dimensions too, not only quality */
      }
      if (!C.validPhoto(data)) { toast("That photo could not be stored safely, so nothing was added.", "error"); return; }
      /* Decoding took time: the plant may have changed or been deleted
         in another tab meanwhile. Mutate only the live plant. */
      var live = livePlant(p); if (!live) { done(); return; }
      if (live.photos.length >= C.LIMITS.photosPerPlant) { toast("Photo limit reached for this plant. Delete an old photo first.", "error"); done(); return; }
      if (C.stateBytes(state) + data.length > 4500000) {
        toast("Local storage is nearly full. Export a backup and remove old photos before adding more.", "error",
          { label: "Export backup", fn: exportBackup });
        return;
      }
      var snap = snapshotState();
      live.photos.unshift({ id: C.uid("photo"), date: C.todayStr(), caption: "", data: data });
      if (commit(snap)) toast("Growth photo added.", "success");
      done();
    }
    function decodeFullSize() {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          /* The header guard already bounded this decode; re-check the
             real bitmap in case header and image disagree. */
          if (!C.photoDecodePlan(img.naturalWidth, img.naturalHeight, false).ok) {
            toast("That image is too large to process safely. Use a smaller photo.", "error"); return;
          }
          storePhoto(img, img.naturalWidth, img.naturalHeight);
        } finally { URL.revokeObjectURL(url); finish(); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); finish(); toast("That image could not be read.", "error"); };
      img.src = url;
    }
    /* Guard decode memory from the header BEFORE decoding: a small file
       can still expand to a huge bitmap, and checking naturalWidth
       after load is too late on a phone. Large images decode straight
       to the stored size; past the hard caps they are refused. */
    function onHeader(buffer) {
      var head = C.imageHeaderSize(new Uint8Array(buffer));
      var canScale = typeof createImageBitmap === "function";
      var plan = head ? C.photoDecodePlan(head.width, head.height, canScale) : { ok: false, reason: "unreadable" };
      if (!plan.ok) {
        finish(); shake(btn);
        toast(plan.reason === "too-large"
          ? "That image is too large to process safely. Use a smaller photo."
          : "That image could not be read.", "error");
        return;
      }
      if (plan.pixels > C.LIMITS.photoDecodePixels && canScale) {
        /* Only one resize dimension: the other follows the (possibly
           EXIF-rotated) aspect ratio instead of distorting the photo. */
        var opts = head.width >= head.height
          ? { resizeWidth: C.LIMITS.photoMaxSide, resizeQuality: "high", imageOrientation: "from-image" }
          : { resizeHeight: C.LIMITS.photoMaxSide, resizeQuality: "high", imageOrientation: "from-image" };
        createImageBitmap(file, opts).then(function (bitmap) {
          try { storePhoto(bitmap, bitmap.width, bitmap.height); }
          finally { if (bitmap.close) bitmap.close(); finish(); }
        }, function () {
          /* Never fall back to a full-size decode of a huge image. */
          finish(); toast("That image could not be read.", "error");
        });
      } else decodeFullSize();
    }
    if (file.arrayBuffer) file.arrayBuffer().then(onHeader, function () { finish(); toast("That image could not be read.", "error"); });
    else {
      var reader = new FileReader();
      reader.onload = function () { onHeader(reader.result); };
      reader.onerror = function () { finish(); toast("That image could not be read.", "error"); };
      reader.readAsArrayBuffer(file);
    }
  }

  /* ---------- Plant form ---------- */
  function openPlantForm(existing, species) {
    var base = existing || C.sanitizePlant({ speciesId: species ? species.id : "", acquired: C.todayStr() });
    openSheet(existing ? "Edit plant" : "Add plant", species ? "Profile: " + species.common : "Schedules can be adjusted at any time.", function (body, entry) {
      var fields = {};
      function field(label, input) { fields[label] = input; return h("label", { class: "field" }, [label, input]); }
      var name = h("input", { type: "text", maxlength: "80", value: existing ? base.name : "", placeholder: "Example: Mona" });
      var speciesSel = h("select");
      speciesSel.appendChild(h("option", { value: "", text: "Custom species" }));
      C.SPECIES.forEach(function (sp) { speciesSel.appendChild(h("option", { value: sp.id, text: sp.common })); });
      speciesSel.value = base.speciesId;
      var speciesNameInput = h("input", { type: "text", maxlength: "80", value: base.speciesName || "", placeholder: "Custom species name (if not listed)" });
      var location = h("input", { type: "text", maxlength: "60", value: base.location || "", placeholder: "Example: Living room" });
      var light = h("select"); C.LIGHTS.forEach(function (l) { light.appendChild(h("option", { value: l, text: C.LIGHT_LABEL[l] })); }); light.value = base.light;
      var pot = h("input", { type: "number", min: "0", max: "500", step: "0.5", value: base.potCm || "", placeholder: "Pot diameter (cm)" });
      var acquired = h("input", { type: "date", value: base.acquired });
      var health = h("select"); C.HEALTH.forEach(function (x) { health.appendChild(h("option", { value: x, text: C.HEALTH_LABEL[x] })); }); health.value = base.health;
      var notes = h("textarea", { rows: "3", maxlength: "2000", placeholder: "Soil mix, source, anything worth remembering." }); notes.value = base.notesText || "";
      body.appendChild(h("div", { class: "form-grid" }, [
        field("Plant name *", name), field("Species profile", speciesSel),
        field("Custom species name", speciesNameInput), field("Location", location),
        field("Light", light), field("Pot diameter (cm)", pot),
        field("Acquired date", acquired), field("Health", health)
      ]));
      body.appendChild(field("Notes", notes));
      body.appendChild(h("h3", { text: "Care intervals (days)" }));
      var intervalInputs = {}, enabledInputs = {}, lastInputs = {};
      var grid = h("div", { class: "form-grid" });
      C.TASKS.forEach(function (t) {
        intervalInputs[t] = h("input", { type: "number", min: "1", max: "3650", step: "1", value: base.schedules[t].intervalDays });
        lastInputs[t] = h("input", { type: "date", value: base.schedules[t].lastDone });
        enabledInputs[t] = h("input", { type: "checkbox", class: "switch" }); enabledInputs[t].checked = base.schedules[t].enabled;
        grid.appendChild(field(C.TASK_LABEL[t] + " every (days)", intervalInputs[t]));
        grid.appendChild(field(C.TASK_LABEL[t] + " last done", lastInputs[t]));
        var row = h("div", { class: "switch-row" }, [h("div", null, [h("strong", { text: C.TASK_LABEL[t] + " schedule" }), h("p", { text: "Turn off if this plant does not need it." })]), enabledInputs[t]]);
        grid.appendChild(row);
      });
      body.appendChild(grid);
      speciesSel.addEventListener("change", function () {
        var sp = C.speciesById(speciesSel.value);
        if (!sp) return;
        light.value = sp.light;
        intervalInputs.water.value = sp.waterDays; intervalInputs.fertilize.value = sp.fertilizeDays;
        intervalInputs.prune.value = sp.pruneDays; intervalInputs.repot.value = sp.repotDays;
        toast(sp.common + " profile applied. Adjust any interval you like.", "success");
      });
      function snapshot() {
        return JSON.stringify([name.value, speciesSel.value, speciesNameInput.value, location.value, light.value, pot.value, acquired.value, health.value, notes.value]
          .concat(C.TASKS.map(function (t) { return intervalInputs[t].value + "|" + lastInputs[t].value + "|" + enabledInputs[t].checked; })));
      }
      var initial = snapshot();
      entry.isDirty = function () { return snapshot() !== initial; };
      entry.onCloseRequest = function () {
        if (snapshot() === initial) return true;
        confirmSheet("Discard unsaved changes?", "This plant form has changes that have not been saved.", "Discard changes", function () {
          initial = snapshot(); closeSheet(entry, false);
        });
        return false;
      };
      var error = h("p", { class: "error-text", role: "alert" });
      body.appendChild(error);
      body.appendChild(h("div", { class: "sheet-actions" }, [
        h("button", { class: "primary-btn", type: "button", text: existing ? "Save changes" : "Add plant", onclick: function () {
          if (!name.value.trim()) { showStatus(error, "Give the plant a name.", "error"); shake(name); name.focus(); return; }
          var today = C.todayStr(), invalid = null;
          if (acquired.value && (!C.isDateStr(acquired.value) || acquired.value > today)) invalid = ["Acquired date cannot be in the future.", acquired];
          if (!invalid && pot.value !== "" && (!isFinite(Number(pot.value)) || Number(pot.value) < 0 || Number(pot.value) > 500)) invalid = ["Pot diameter must be between 0 and 500 cm.", pot];
          C.TASKS.forEach(function (t) {
            if (invalid) return;
            var iv = Number(intervalInputs[t].value);
            if (!Number.isInteger(iv) || iv < 1 || iv > 3650) invalid = [C.TASK_LABEL[t] + " interval must be a whole number of days from 1 to 3650.", intervalInputs[t]];
            else if (lastInputs[t].value && (!C.isDateStr(lastInputs[t].value) || lastInputs[t].value > today)) invalid = [C.TASK_LABEL[t] + " last-done date cannot be in the future.", lastInputs[t]];
          });
          if (invalid) { showStatus(error, invalid[0], "error"); shake(invalid[1]); invalid[1].focus(); return; }
          /* The form may have been open while another tab edited or
             deleted this plant. Saving the captured base would silently
             overwrite that tab's photos/notes/log, and saving a deleted
             plant would toast success for a plant that is gone. */
          var live = existing ? plantById(base.id) : null;
          if (existing && !live) {
            showStatus(error, "This plant no longer exists, so it was not saved. The latest data is shown behind this form.", "error");
            shake(error); render(true); return;
          }
          var keep = live || base;
          var schedules = {};
          C.TASKS.forEach(function (t) {
            schedules[t] = { enabled: enabledInputs[t].checked, intervalDays: Number(intervalInputs[t].value), lastDone: lastInputs[t].value, snoozedUntil: existing ? keep.schedules[t].snoozedUntil : "" };
          });
          var clean = C.sanitizePlant({
            id: existing ? base.id : C.uid("plant"), name: name.value, speciesId: speciesSel.value,
            speciesName: speciesNameInput.value, location: location.value, light: light.value,
            potCm: Number(pot.value), acquired: acquired.value, health: health.value, notesText: notes.value,
            schedules: schedules, photos: keep.photos, notes: keep.notes, log: keep.log, measures: keep.measures, createdAt: keep.createdAt
          });
          if (!existing && state.plants.length >= C.LIMITS.plants) { showStatus(error, "Collection limit reached (" + C.LIMITS.plants + " plants).", "error"); shake(error); return; }
          var snap = snapshotState();
          if (existing) state.plants = state.plants.map(function (p) { return p.id === clean.id ? clean : p; });
          else state.plants.unshift(clean);
          if (!commit(snap)) { showStatus(error, "Storage is full, so the plant was not saved. Export a backup and remove old photos.", "error"); return; }
          initial = snapshot();
          closeSheet(entry, false);
          toast(existing ? "Plant saved." : clean.name + " added to your collection.", "success");
          view = "collection"; render(true);
        } }),
        h("button", { class: "ghost-btn", type: "button", text: "Back", onclick: function () { requestClose(entry); } })
      ]));
    });
  }

  /* ---------- More sheets ---------- */
  function openGuide() {
    openSheet("PlantForge user guide", "Synced with GUIDE.md in the repository.", function (body, entry) {
      var wrap = h("div", { class: "guide-body" });
      GUIDE.forEach(function (g) { wrap.appendChild(h("h3", { text: g[0] })); wrap.appendChild(h("p", { text: g[1] })); });
      stagger(wrap);
      body.appendChild(wrap);
      body.appendChild(h("div", { class: "sheet-actions" }, [h("button", { class: "gold-btn", type: "button", text: "Close guide", onclick: function () { closeSheet(entry, false); } })]));
    });
  }
  function openSettings() {
    openSheet("Reminders and settings", "Reminders are generated locally on this device.", function (body, entry) {
      var rem = h("input", { type: "checkbox", class: "switch", "aria-label": "Enable reminders" }); rem.checked = state.settings.reminders;
      var hour = h("input", { type: "number", min: "0", max: "23", step: "1", value: state.settings.reminderHour, "aria-label": "Reminder hour" });
      var units = h("select", { "aria-label": "Measurement units" }, [h("option", { value: "cm", text: "Centimeters" }), h("option", { value: "in", text: "Inches" })]);
      units.value = state.settings.units;
      var settingsInitial = JSON.stringify([rem.checked, hour.value, units.value]);
      entry.isDirty = function () { return JSON.stringify([rem.checked, hour.value, units.value]) !== settingsInitial; };
      entry.onCloseRequest = function () {
        if (JSON.stringify([rem.checked, hour.value, units.value]) === settingsInitial) return true;
        confirmSheet("Discard unsaved changes?", "These settings have not been saved.", "Discard changes", function () {
          settingsInitial = JSON.stringify([rem.checked, hour.value, units.value]);
          closeSheet(entry, false);
        });
        return false;
      };
      body.appendChild(h("div", { class: "switch-row" }, [h("div", null, [h("strong", { text: "Due-care reminders" }), h("p", { text: "Notify once a day when care is due, at the hour below." })]), rem]));
      body.appendChild(h("label", { class: "field" }, ["Reminder hour (0-23)", hour]));
      body.appendChild(h("label", { class: "field" }, ["Measurement units", units]));
      body.appendChild(h("div", { class: "sheet-actions" }, [
        h("button", { class: "primary-btn", type: "button", text: "Save settings", onclick: function () {
          if (hour.value === "" || !Number.isInteger(Number(hour.value)) || Number(hour.value) < 0 || Number(hour.value) > 23) {
            toast("Reminder hour must be a whole number from 0 to 23.", "error"); shake(hour); hour.focus(); return;
          }
          var snap = snapshotState();
          state.settings.reminders = rem.checked;
          state.settings.reminderHour = Math.round(C.clamp(hour.value, 0, 23));
          state.settings.units = units.value;
          if (!commit(snap)) return;
          settingsInitial = JSON.stringify([rem.checked, hour.value, units.value]);
          closeSheet(entry, false); toast("Settings saved.", "success"); render(true);
          reminderAttemptDay = "";
          if (rem.checked) { requestNotificationPermission(); scheduleNativeReminders(true); checkReminders(); }
          else scheduleNativeReminders(false);
        } }),
        h("button", { class: "ghost-btn", type: "button", text: "Back", onclick: function () { requestClose(entry); } })
      ]));
    });
  }
  var nativeScheduleTimer = null;
  var nativeReminderWarned = false;
  var nativeExactWarned = false;
  var nativeScheduleSeq = 0;
  function nativeNotifications() {
    var cap = window.Capacitor;
    return cap && cap.Plugins && cap.Plugins.LocalNotifications
      ? cap.Plugins.LocalNotifications : null;
  }
  /* Android: schedule the next 14 days of due-care reminders with the
     native local-notifications plugin so they fire while the app is
     closed. Every state change cancels and rebuilds the schedule, so
     completed or deleted care cannot fire later. On Windows and the web
     there is no background scheduler; checkReminders covers those while
     the app is open, which the guide states plainly. */
  function scheduleNativeReminders(requestPermission) {
    var plugin = nativeNotifications();
    if (!plugin) return;
    if (nativeScheduleTimer) clearTimeout(nativeScheduleTimer);
    var seq = ++nativeScheduleSeq;
    nativeScheduleTimer = setTimeout(function () {
      nativeScheduleTimer = null;
      /* A newer rebuild supersedes this one: two overlapping
         cancel/schedule runs could otherwise land out of order and
         resurrect reminders for care that was just completed. */
      var current = function () { return seq === nativeScheduleSeq; };
      var ids = [];
      for (var i = 0; i < 14; i++) ids.push({ id: 4100 + i });
      var build = function () {
        if (!state.settings.reminders) return plugin.cancel({ notifications: ids });
        var notifications = [];
        for (var d = 0; d < 14; d++) {
          var day = new Date(); day.setDate(day.getDate() + d);
          var dateStr = C.todayStr(day);
          var due = C.dueList(state.plants, dateStr);
          if (!due.length) continue;
          var at = new Date(day.getFullYear(), day.getMonth(), day.getDate(),
            state.settings.reminderHour, 0, 0, 0);
          if (at <= new Date()) continue;
          notifications.push({
            id: 4100 + d,
            title: "PlantForge: " + due.length + " care task(s) due",
            body: due.slice(0, 3).map(function (x) {
              return x.plant.name + " (" + C.TASK_LABEL[x.status.task] + ")";
            }).join(", "),
            schedule: { at: at }
          });
        }
        return plugin.cancel({ notifications: ids }).then(function () {
          if (!current()) return null;
          return notifications.length
            ? plugin.schedule({ notifications: notifications }) : null;
        });
      };
      var exactCheck = function () {
        /* Without the exact-alarm setting Android may deliver the
           reminder late; say so once instead of promising the hour. */
        if (!state.settings.reminders || !plugin.checkExactNotificationSetting) return Promise.resolve();
        return Promise.resolve(plugin.checkExactNotificationSetting()).then(function (setting) {
          if (setting && setting.exact_alarm && setting.exact_alarm !== "granted" && !nativeExactWarned) {
            nativeExactWarned = true;
            toast("Exact alarms are not allowed for PlantForge, so Android may deliver reminders later than the chosen hour. Allow exact alarms in system settings for on-time reminders.", "error");
          } else if (setting && setting.exact_alarm === "granted") nativeExactWarned = false;
        }).catch(function () { /* older plugin: scheduling result still surfaces below */ });
      };
      var run = (requestPermission && plugin.requestPermissions
        ? plugin.requestPermissions().then(function (perm) {
            if (perm && perm.display && perm.display !== "granted")
              toast("Notification permission was not granted, so reminders will only appear while PlantForge is open.", "error");
          }) : Promise.resolve())
        .then(function () { return current() ? exactCheck() : null; })
        .then(function () { return current() ? build() : null; });
      if (run && run.then) run.then(function () { nativeReminderWarned = false; });
      if (run && run.catch) run.catch(function () {
        /* Surface scheduling failure once, not on every save: silently
           dropping it would leave the user trusting reminders that
           will never fire while the app is closed. */
        if (requestPermission || !nativeReminderWarned) {
          nativeReminderWarned = true;
          toast("Native reminders could not be scheduled, so reminders will only appear while PlantForge is open.", "error");
        }
      });
    }, 250);
  }
  function requestNotificationPermission() {
    if (window.PlantForgeNative && window.PlantForgeNative.notify) return;
    if ("Notification" in window && Notification.permission === "default") {
      try { var req = Notification.requestPermission(); if (req && req.catch) req.catch(function () {}); } catch (e) { /* optional */ }
    }
  }
  var reminderAttemptDay = "";
  function checkReminders() {
    if (!state.settings.reminders) return;
    var now = new Date();
    /* Catch up later the same day if the app was closed at the reminder hour. */
    if (now.getHours() < state.settings.reminderHour) return;
    var today = C.todayStr();
    if (reminderAttemptDay === today) return;
    var due = C.dueList(state.plants);
    if (!due.length) return;
    var key = "plantforge.reminded." + today;
    try {
      if (localStorage.getItem(key)) { reminderAttemptDay = today; return; }
      /* Claim the day before dispatching, so two tabs cannot both notify.
         Prune stale day keys so they cannot accumulate for years. */
      localStorage.setItem(key, "1");
      for (var i = localStorage.length - 1; i >= 0; i--) {
        var k = localStorage.key(i);
        if (k && k.indexOf("plantforge.reminded.") === 0 && k !== key) localStorage.removeItem(k);
      }
    } catch (e) { /* storage unavailable: fall through to in-memory guard */ }
    var title = "PlantForge: " + due.length + " care task(s) due";
    var text = due.slice(0, 3).map(function (d) { return d.plant.name + " (" + C.TASK_LABEL[d.status.task] + ")"; }).join(", ");
    reminderAttemptDay = today; /* one attempt per day in this session either way */
    try {
      if (window.PlantForgeNative && window.PlantForgeNative.notify) {
        var sent = window.PlantForgeNative.notify(title, text);
        /* The desktop bridge resolves false when notifications are
           unsupported; the day is already claimed, so fall back to the
           in-app message instead of dropping the reminder silently. */
        if (sent && sent.then) sent.then(function (ok) { if (!ok) toast(title + ": " + text, "success"); })
          .catch(function () { toast(title + ": " + text, "success"); });
      }
      else if ("Notification" in window && Notification.permission === "granted") new Notification(title, { body: text, icon: "icon-192.png" });
      else toast(title + ": " + text, "success");
    } catch (e) {
      /* Some platforms reject the Notification constructor; the in-app
         message is the reliable fallback and must never break startup. */
      toast(title + ": " + text, "success");
    }
  }
  function openBackup() {
    openSheet("Backup and restore", "Backups include plants, schedules, notes, measurements and photos.", function (body, entry) {
      body.appendChild(h("div", { class: "notice", text: "Keep backups somewhere safe. Anyone with the backup file can read your collection. Import shows a preview first, saves an automatic backup of your current collection, and can be undone." }));
      var file = h("input", { type: "file", accept: "application/json,.json", class: "sr-only", "aria-label": "Choose a backup file" });
      var status = h("p", { role: "status" });
      var previewHolder = h("div");
      var importBusy = false, undoBusy = false, importSeq = 0;
      function hasPreImport() { try { return !!localStorage.getItem(PRE_IMPORT_KEY); } catch (e) { return false; } }
      function undoImport() {
        var raw = null;
        try { raw = localStorage.getItem(PRE_IMPORT_KEY); } catch (e) { /* ignore */ }
        if (!raw) { toast("No pre-import backup is available to undo to.", "error"); return; }
        var parsed;
        try {
          parsed = JSON.parse(raw);
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || !Array.isArray(parsed.plants)) throw new Error("bad shape");
        } catch (e) { toast("The pre-import backup could not be read, so nothing was changed.", "error"); return; }
        /* Undo replaces the whole collection, including any edits made
           since the import (in this tab or another). Never do that
           silently: confirm first, naming what will be lost. */
        confirmSheet("Undo the last import?",
          "Your current collection (" + state.plants.length + " plant(s)), including any changes made since the import, will be replaced by the collection from before the import (" + parsed.plants.length + " plant(s)).",
          "Undo import", function () {
            if (undoBusy) return;
            undoBusy = true;
            var snap = snapshotState();
            state = C.sanitizeState(parsed);
            if (!commit(snap)) { undoBusy = false; return; }
            try { localStorage.removeItem(PRE_IMPORT_KEY); } catch (e) { /* ignore */ }
            toast("Import undone. Your previous collection is back.", "success");
            closeSheet(entry, false); render(true);
          });
      }
      function applyImport(imported, mode, previewSnapshot) {
        /* A double tap must not apply twice: the second apply would
           overwrite the pre-import backup with post-import state and
           destroy the way back. */
        if (importBusy) return;
        /* The preview counts were computed against an earlier state;
           another tab (or an edit behind this sheet) may have changed
           the collection since. Never apply a stale preview. */
        if (previewSnapshot != null && snapshotState() !== previewSnapshot) {
          importSeq++;
          previewHolder.textContent = "";
          file.value = "";
          showStatus(status, "Your collection changed since this preview, so nothing was imported. Choose the backup file again to see a fresh preview.", "error");
          shake(status);
          return;
        }
        importBusy = true;
        /* Automatic backup first; if it cannot be stored and there is data to
           lose, stop rather than overwrite without a way back. */
        var previousSnapshot = null;
        try { previousSnapshot = localStorage.getItem(PRE_IMPORT_KEY); } catch (e) { /* ignore */ }
        try { localStorage.setItem(PRE_IMPORT_KEY, snapshotState()); }
        catch (e) {
          if (state.plants.length) {
            importBusy = false;
            showStatus(status, "An automatic backup could not be stored (storage full), so nothing was changed. Export a backup first, then import again.", "error");
            shake(status); return;
          }
        }
        var snap = snapshotState(), result = null;
        if (mode === "merge") { result = C.mergeImport(state, imported); state = result.state; }
        else state = C.sanitizeState({ plants: imported.plants, settings: imported.settings, entitlement: state.entitlement });
        if (!commit(snap)) {
          try {
            if (previousSnapshot) localStorage.setItem(PRE_IMPORT_KEY, previousSnapshot);
            else localStorage.removeItem(PRE_IMPORT_KEY);
          } catch (e) { /* keep the snapshot that exists */ }
          importBusy = false;
          showStatus(status, "Storage is full, so the import was rolled back. Your collection is unchanged.", "error");
          shake(status); return;
        }
        toast(mode === "merge"
          ? "Merged: " + result.added + " added, " + result.updated + " updated" + (result.dropped ? ", " + result.dropped + " skipped (collection full)" : "") + "."
          : "Collection restored from backup.", "success", { label: "Undo import", fn: undoImport });
        closeSheet(entry, false); render(true);
      }
      file.addEventListener("change", function () {
        var f = file.files[0]; if (!f) return;
        var seq = ++importSeq;
        previewHolder.textContent = "";
        if (f.size > C.LIMITS.importBytes) { showStatus(status, "That file is larger than 6 MB and was rejected.", "error"); shake(status); return; }
        status.className = "status-busy"; status.setAttribute("aria-busy", "true");
        status.textContent = "Reading and validating backup";
        f.text().then(function (text) {
          if (seq !== importSeq) return; /* a newer file choice superseded this read */
          status.removeAttribute("aria-busy");
          var imported;
          try { imported = C.parseImport(text); }
          catch (e) { showStatus(status, e.message, "error"); shake(status); return; }
          var pv = C.previewImport(state, imported);
          var previewSnapshot = snapshotState();
          showStatus(status, "Valid backup. Review the preview before restoring.", "success");
          var lines = [
            "Backup contains " + pv.total + " plant(s), " + pv.photos + " photo(s) and " + pv.notes + " note(s)" +
              (pv.exportedAt ? ", exported " + pv.exportedAt.slice(0, 10) : "") + ".",
            "Merge would add " + pv.added + " new plant(s) and update " + pv.updated + " existing plant(s)" +
              (pv.overwriteNames.length ? " (" + pv.overwriteNames.join(", ") + (pv.updated > pv.overwriteNames.length ? ", and more" : "") + ")" : "") + ".",
            "Replace would remove your current " + state.plants.length + " plant(s) and use the backup settings instead.",
            "Either way, an automatic backup of your current collection is saved first and the import can be undone."
          ];
          if (pv.droppedInFile) lines.push("Warning: " + pv.droppedInFile + " plant(s) in the file were invalid or over the limit and will be skipped.");
          /* Never drop photos/records silently: name exactly what the
             file contains that cannot be imported, before the user
             chooses Merge or Replace. Nothing has changed yet. */
          var droppedParts = [];
          if (pv.droppedPhotos) droppedParts.push(pv.droppedPhotos + " photo(s)");
          if (pv.droppedNotes) droppedParts.push(pv.droppedNotes + " note(s)");
          if (pv.droppedLog) droppedParts.push(pv.droppedLog + " care-history entr" + (pv.droppedLog === 1 ? "y" : "ies"));
          if (pv.droppedMeasures) droppedParts.push(pv.droppedMeasures + " measurement(s)");
          if (droppedParts.length) lines.push("Warning: " + droppedParts.join(", ") + " in the file are too large, invalid, duplicated or over a per-plant limit and will NOT be imported. Cancel to keep your current collection exactly as it is.");
          if (pv.droppedOnMerge) lines.push("Warning: merging would skip " + pv.droppedOnMerge + " new plant(s) because the collection limit is " + C.LIMITS.plants + ".");
          if (C.stateBytes(imported) > 4500000) lines.push("Warning: this backup is very large and may exceed local storage. If it cannot be saved, the import is rolled back and your collection stays unchanged.");
          previewHolder.appendChild(h("div", { class: "notice" }, lines.map(function (l) { return h("p", { text: l, style: "margin:4px 0" }); })));
          previewHolder.appendChild(h("div", { class: "sheet-actions" }, [
            h("button", { class: "gold-btn", type: "button", text: "Merge with my collection", onclick: function () { applyImport(imported, "merge", previewSnapshot); } }),
            h("button", { class: "danger-btn", type: "button", text: "Replace my collection", onclick: function () {
              confirmSheet("Replace your collection?", "Your current " + state.plants.length + " plant(s) will be replaced by the " + pv.total + " plant(s) in the backup. An automatic backup is saved first, so you can undo.", "Replace collection", function () { applyImport(imported, "replace", previewSnapshot); });
            } }),
            h("button", { class: "ghost-btn", type: "button", text: "Cancel import", onclick: function () { importSeq++; previewHolder.textContent = ""; showStatus(status, "Import cancelled. Nothing changed.", ""); file.value = ""; } })
          ]));
        }).catch(function () {
          if (seq !== importSeq) return;
          status.removeAttribute("aria-busy");
          showStatus(status, "That file could not be read.", "error"); shake(status);
        });
      });
      body.appendChild(h("div", { class: "sheet-actions" }, [
        h("button", { class: "primary-btn", type: "button", text: "Export backup", onclick: exportBackup }),
        h("button", { class: "gold-btn", type: "button", text: "Import backup", onclick: function () { file.click(); } }),
        file,
        hasPreImport() ? h("button", { class: "ghost-btn", type: "button", text: "Undo last import", onclick: undoImport }) : null,
        h("button", { class: "ghost-btn", type: "button", text: "Back", onclick: function () { closeSheet(entry, false); } })
      ]));
      body.appendChild(status);
      body.appendChild(previewHolder);
    });
  }
  function openPro() {
    openSheet("PlantForge Pro", state.entitlement.tier === "pro" ? "Pro is active on this device." : "Free version stays complete for everyday plant care.", function (body, entry) {
      body.appendChild(h("p", { text: "Pro is a planned paid tier for advanced features such as larger photo history, seasonal schedule adjustment and household sharing. No payment is taken in this build." }));
      body.appendChild(h("div", { class: "notice", text: "No Pro checkout is configured. To support A.R.J, use the coffee (donate) icon in the menu or at the bottom of the app — it opens the official donate page. Only trust donation details on that official page." }));
      var key = h("input", { type: "text", placeholder: "PF-XXXX-XXXX-XXXX", maxlength: "40", "aria-label": "License key", value: state.entitlement.licenseKey || "" });
      var status = h("p", { role: "status" });
      body.appendChild(h("label", { class: "field" }, ["License key", key]));
      body.appendChild(status);
      body.appendChild(h("div", { class: "sheet-actions" }, [
        h("button", { class: "gold-btn", type: "button", text: "Activate license", onclick: function () {
          if (C.validLicenseKey(key.value)) {
            var snap = snapshotState();
            state.entitlement = { tier: "pro", licenseKey: key.value.trim().toUpperCase() };
            if (!commit(snap)) return;
            showStatus(status, "License accepted. Pro is active on this device.", "success"); toast("PlantForge Pro activated.", "success"); render();
          } else { showStatus(status, "That key format is not valid. Check the key and try again.", "error"); shake(key); key.focus(); }
        } }),
        h("button", { class: "ghost-btn", type: "button", text: "Back", onclick: function () { closeSheet(entry, false); } })
      ]));
    });
  }
  function openAbout() {
    openSheet("About PlantForge", "FORGE plant care by A.R.J.", function (body, entry) {
      body.appendChild(h("div", { class: "kv" }, [
        h("div", null, [h("span", { text: "Version" }), h("b", { text: "1.1.3" })]),
        h("div", null, [h("span", { text: "Owner" }), h("b", { text: "A.R.J" })]),
        h("div", null, [h("span", { text: "Platforms" }), h("b", { text: "Android and Windows" })]),
        h("div", null, [h("span", { text: "Data" }), h("b", { text: "Local only, offline" })])
      ]));
      body.appendChild(h("p", { text: "PlantForge keeps your plant collection, care schedules, growth photos and health notes on your device. There is no account and no tracking." }));
      body.appendChild(h("div", { class: "sheet-actions" }, [h("button", { class: "gold-btn", type: "button", text: "Close", onclick: function () { closeSheet(entry, false); } })]));
    });
  }

  /* ---------- Boot / lifecycle ---------- */
  document.querySelectorAll(".nav-btn").forEach(function (b) {
    b.addEventListener("click", function () {
      if (view === b.dataset.view) { document.getElementById("main").scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" }); return; }
      view = b.dataset.view;
      /* Scroll before rendering: scrolling after a DOM rebuild forces a
         synchronous layout of the whole new view and janks the transition. */
      var mainEl = document.getElementById("main"); if (mainEl.scrollTop > 0) mainEl.scrollTo({ top: 0, behavior: "instant" });
      render(true);
      document.getElementById("main").focus({ preventScroll: true });
    });
  });
  document.getElementById("btn-add-top").addEventListener("click", function () { openPlantForm(null, null); });
  document.getElementById("btn-reminder-state").addEventListener("click", function () { view = "today"; var mainEl = document.getElementById("main"); if (mainEl.scrollTop > 0) mainEl.scrollTo({ top: 0, behavior: "instant" }); render(true); });
  reminderTimer = setInterval(checkReminders, 60000);
  /* Multi-tab: adopt another tab's save instead of overwriting it with this
     tab's stale state on the next change. Open forms keep their fields and
     save by plant id into the adopted state. */
  window.addEventListener("storage", function (e) {
    if (e.key && e.key.indexOf("plantforge.reminded.") === 0 && e.newValue) {
      reminderAttemptDay = C.todayStr();
      return;
    }
    if (e.key !== STORE_KEY) return;
    if (!e.newValue) {
      /* The stored collection was removed elsewhere; keeping this tab's
         stale copy would resurrect it on the next save. */
      state = C.sanitizeState(null);
      toast("Saved data was removed in another tab, so this tab now shows an empty collection.", "error");
      render(true);
      return;
    }
    try {
      var parsed = JSON.parse(e.newValue);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || !Array.isArray(parsed.plants))
        throw new Error("unexpected shape");
      var adopted = C.sanitizeState(parsed);
      if (storedDataProblem(parsed, adopted)) {
        toast("Data changed in another tab but could not be read safely here (newer version or damaged records). This tab kept its current data.", "error");
        return;
      }
      state = adopted;
    }
    catch (err) { toast("Data changed in another tab but could not be read. This tab kept its current data.", "error"); return; }
    toast("Data updated from another tab.", "success");
    render(true);
    checkReminders();
  });
  function cleanup() {
    if (reminderTimer) { clearInterval(reminderTimer); reminderTimer = null; }
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
    if (viewEnterTimer) { clearTimeout(viewEnterTimer); viewEnterTimer = null; }
    if (nativeScheduleTimer) { clearTimeout(nativeScheduleTimer); nativeScheduleTimer = null; }
  }
  document.addEventListener("visibilitychange", function () {
    document.body.classList.toggle("is-hidden", document.hidden);
  });
  window.addEventListener("pagehide", cleanup);
  window.addEventListener("beforeunload", cleanup);
  /* A page restored from the back/forward cache never re-runs boot, so
     restart the reminder timer cleanup() stopped on pagehide. */
  window.addEventListener("pageshow", function (e) {
    if (!e.persisted) return;
    if (!reminderTimer) reminderTimer = setInterval(checkReminders, 60000);
    checkReminders();
  });
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register("sw.js").catch(function () { /* offline cache is optional */ });
  }
  try {
    var capApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
    if (capApp && capApp.addListener) {
      capApp.addListener("backButton", function () {
        var top = overlayStack[overlayStack.length - 1];
        if (top) requestClose(top);
        else if (view !== "today") { view = "today"; render(true); }
        else if (window.__arjRequestExit) window.__arjRequestExit(); else if (capApp.exitApp) capApp.exitApp();
      });
    }
  } catch (e) { /* native bridge unavailable; in-app Back still works */ }
  render(true);
  scheduleNativeReminders(false);
  checkReminders();
  if (loadWarning) toast(loadWarning, "error", { label: "Export backup", fn: exportBackup });

/* ---- Back law (2026-12-17) by A.R.J ----
   Internal Back is immediate unless unsaved data or a running operation
   would be lost. Back on the root screen (Android) and closing the desktop
   window ask Stay/Exit first. The Android shell calls __arjBack(); the
   desktop shell calls __arjRequestExit() and closes only if it resolves
   true. */
(function () {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  var NAME = "PlantForge", RED_DOMINANT = false;
  var open = false, settle = null, backdropEl = null, lastFocus = null;

  function warning() {
    try {
      var parts = [];
      if (overlayStack.some(function (entry) { return entry.isDirty && entry.isDirty(); }))
        parts.push("A form has unsaved changes that will be lost.");
      if (C.isSaveBusy && C.isSaveBusy())
        parts.push("An export is still being saved and may not finish.");
      return parts.length ? parts.join(" ") : null;
    } catch (e) { return null; }
  }
  function flush() { try {  } catch (e) { /* best effort before exit */ } }
  function closeDialog(result) {
    if (!open) return;
    open = false;
    if (backdropEl) { backdropEl.remove(); backdropEl = null; }
    if (lastFocus && lastFocus.focus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
    var s = settle; settle = null;
    if (s) s(result);
  }
  function exitNow() {
    flush();
    closeDialog(true);
    try {
      if (window.ArjNative && window.ArjNative.exitApp) { window.ArjNative.exitApp(); return; }
      var cap = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
      if (cap && cap.exitApp) { cap.exitApp(); return; }
    } catch (e) { /* desktop shell closes via the resolved promise */ }
  }
  function showDialog(title, body, stayLabel, exitLabel, onExit) {
    if (open) return Promise.resolve(false);
    open = true;
    lastFocus = document.activeElement;
    return new Promise(function (resolve) {
      settle = resolve;
      var gold = "#f5c542", red = "#e8102e";
      backdropEl = document.createElement("div");
      backdropEl.setAttribute("role", "alertdialog");
      backdropEl.setAttribute("aria-modal", "true");
      backdropEl.setAttribute("aria-label", title);
      backdropEl.style.cssText = "position:fixed;inset:0;z-index:2147483000;display:flex;" +
        "align-items:center;justify-content:center;padding:20px;box-sizing:border-box;" +
        "background:rgba(0,0,0,.66);backdrop-filter:blur(3px)";
      var panel = document.createElement("div");
      panel.style.cssText = "max-width:420px;width:100%;box-sizing:border-box;border-radius:18px;" +
        "padding:24px;color:#fff;font:inherit;border:1px solid " + gold + ";" +
        "box-shadow:0 24px 60px rgba(0,0,0,.65),inset 0 1px 0 rgba(255,255,255,.25);" +
        "background:" + (RED_DOMINANT
          ? "linear-gradient(150deg,#5c0a12 0%,#a30d20 34%,#160507 72%,#0b0b0f 100%)"
          : "linear-gradient(150deg,#26262e 0%,#0b0b0f 55%,#1a0508 100%)");
      var h = document.createElement("h2");
      h.textContent = title;
      h.style.cssText = "margin:0 0 10px;font-size:1.35rem;line-height:1.25;color:" + gold;
      var p = document.createElement("p");
      p.textContent = body;
      p.style.cssText = "margin:0 0 20px;line-height:1.55;font-size:1rem";
      var row = document.createElement("div");
      row.style.cssText = "display:flex;gap:12px;flex-wrap:wrap;justify-content:flex-end";
      function button(label, primary) {
        var b = document.createElement("button");
        b.type = "button"; b.textContent = label;
        b.style.cssText = "min-height:48px;padding:12px 26px;border-radius:999px;cursor:pointer;" +
          "font:inherit;font-weight:700;font-size:1rem;" +
          (primary
            ? "border:1px solid " + gold + ";color:#fff;background:linear-gradient(180deg,#ff3350," + red + " 55%,#8f0a1d);box-shadow:0 8px 22px rgba(232,16,46,.45),inset 0 1px 0 rgba(255,255,255,.5)"
            : "border:1px solid " + gold + ";color:" + gold + ";background:linear-gradient(180deg,#2c2c34,#0b0b0f);box-shadow:inset 0 1px 0 rgba(255,255,255,.25)");
        return b;
      }
      var stay = button(stayLabel, false), exit = button(exitLabel, true);
      stay.addEventListener("click", function () { closeDialog(false); });
      exit.addEventListener("click", function () { onExit(); });
      backdropEl.addEventListener("mousedown", function (e) { if (e.target === backdropEl) closeDialog(false); });
      backdropEl.addEventListener("keydown", function (e) {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeDialog(false); }
        if (e.key === "Tab") {
          e.preventDefault();
          (document.activeElement === stay ? exit : stay).focus();
        }
      });
      row.appendChild(stay); row.appendChild(exit);
      panel.appendChild(h); panel.appendChild(p); panel.appendChild(row);
      backdropEl.appendChild(panel);
      document.body.appendChild(backdropEl);
      stay.focus();
    });
  }
  function showExit() {
    var w = warning();
    return showDialog("Exit " + NAME + "?",
      w ? w + " Exit anyway, or stay?" : "You are on the main screen. Exit " + NAME + ", or stay?",
      "Stay", "Exit", exitNow);
  }
  function showDiscard(onDiscard) {
    return showDialog("Discard unsaved changes?",
      "These settings have not been saved. Discard them, or keep editing?",
      "Keep editing", "Discard changes", function () { closeDialog(true); onDiscard(); });
  }
  window.__arjRequestExit = function () { return showExit(); };
  window.__arjBack = function () {
    if (open) { closeDialog(false); return true; }
    if (document.querySelector(".arj-guide-backdrop")) { try { history.back(); } catch (e) {} return true; }
    var top = overlayStack[overlayStack.length - 1];
    if (top) { requestClose(top); return true; }
    if (view !== "today") { view = "today"; render(true); return true; }
    showExit();
    return true;
  };
})();

})();
