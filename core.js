/* PlantForge core logic. Copyright (c) A.R.J. All rights reserved. */
(function (global) {
  "use strict";
  var VERSION = 1;
  var TASKS = ["water", "fertilize", "prune", "repot"];
  var TASK_LABEL = { water: "Water", fertilize: "Fertilize", prune: "Prune", repot: "Repot" };
  var LIGHTS = ["low", "medium", "bright-indirect", "direct"];
  var LIGHT_LABEL = { low: "Low light", medium: "Medium light", "bright-indirect": "Bright indirect", direct: "Direct sun" };
  var HEALTH = ["thriving", "healthy", "watch", "struggling", "recovering"];
  var HEALTH_LABEL = { thriving: "Thriving", healthy: "Healthy", watch: "Watch closely", struggling: "Struggling", recovering: "Recovering" };
  /* photoBytes is the hard cap a stored/imported photo data URL may
     reach (kept for backups made by older builds); newly added photos
     are encoded to the tighter photoStoreBytes target and at most
     photoMaxSide pixels so local storage stays bounded. Decode budgets:
     a full-size bitmap decode is only allowed up to photoDecodePixels;
     larger images must go through a scaled decode, and anything past
     the hard side/pixel caps is refused before any decode happens. */
  var LIMITS = { plants: 500, photosPerPlant: 12, photoBytes: 420000, photoStoreBytes: 300000,
    photoMaxSide: 900, photoDecodePixels: 25000000, photoHardPixels: 80000000, photoHardSide: 16000,
    notesPerPlant: 200, logPerPlant: 1000, importBytes: 6000000, name: 80, text: 2000 };

  /* Species care profiles. Intervals are starting points; the app always
     prompts the owner to check the soil before watering. */
  var SPECIES = [
    ["monstera", "Monstera deliciosa", "Monstera", "bright-indirect", 7, 30, 90, 540, "medium", "Easy", "Toxic to pets if eaten.", "Give it a moss pole and room to climb; wipe leaves so they can photosynthesize."],
    ["snake-plant", "Dracaena trifasciata", "Snake Plant", "medium", 21, 60, 180, 720, "low", "Very easy", "Toxic to pets if eaten.", "Err on the dry side; rot from overwatering is the main risk."],
    ["pothos", "Epipremnum aureum", "Golden Pothos", "medium", 7, 30, 60, 540, "medium", "Very easy", "Toxic to pets if eaten.", "Trim trailing stems above a node to keep it bushy; cuttings root in water."],
    ["fiddle-leaf", "Ficus lyrata", "Fiddle-Leaf Fig", "bright-indirect", 7, 30, 90, 540, "medium", "Demanding", "Toxic to pets if eaten.", "Keep it in one bright spot; it dislikes being moved and cold drafts."],
    ["peace-lily", "Spathiphyllum wallisii", "Peace Lily", "medium", 5, 30, 90, 540, "high", "Easy", "Toxic to pets if eaten.", "Drooping leaves usually mean thirst; it recovers quickly after watering."],
    ["spider-plant", "Chlorophytum comosum", "Spider Plant", "bright-indirect", 7, 30, 60, 540, "medium", "Very easy", "Generally pet-safe.", "Brown tips often come from salts in tap water; flush the soil occasionally."],
    ["zz-plant", "Zamioculcas zamiifolia", "ZZ Plant", "low", 21, 60, 180, 720, "low", "Very easy", "Toxic if eaten.", "Stores water in rhizomes; water sparingly and use a free-draining mix."],
    ["philodendron", "Philodendron hederaceum", "Heartleaf Philodendron", "medium", 7, 30, 60, 540, "medium", "Easy", "Toxic to pets if eaten.", "Pinch tips to encourage branching; tolerates lower light with slower growth."],
    ["calathea", "Goeppertia orbifolia", "Calathea Orbifolia", "medium", 5, 30, 90, 540, "high", "Demanding", "Generally pet-safe.", "Prefers distilled or rain water and steady humidity; avoid direct sun."],
    ["echeveria", "Echeveria elegans", "Echeveria", "direct", 14, 60, 180, 720, "low", "Easy", "Generally pet-safe.", "Water the soil, not the rosette; needs gritty, fast-draining mix."],
    ["aloe", "Aloe vera", "Aloe Vera", "direct", 14, 90, 180, 720, "low", "Very easy", "Toxic to pets if eaten.", "Let soil dry fully between waterings; bright light prevents stretching."],
    ["jade", "Crassula ovata", "Jade Plant", "direct", 14, 60, 120, 720, "low", "Easy", "Toxic to pets if eaten.", "Prune to shape a trunk; fallen leaves can root into new plants."],
    ["boston-fern", "Nephrolepis exaltata", "Boston Fern", "medium", 3, 30, 60, 540, "high", "Moderate", "Generally pet-safe.", "Keep soil evenly moist and humidity high; misting alone is not enough."],
    ["orchid", "Phalaenopsis amabilis", "Moth Orchid", "bright-indirect", 7, 14, 180, 720, "medium", "Moderate", "Generally pet-safe.", "Soak bark briefly, then drain fully; never let roots sit in water."],
    ["rubber-plant", "Ficus elastica", "Rubber Plant", "bright-indirect", 10, 30, 90, 540, "medium", "Easy", "Toxic to pets if eaten.", "Dust the large leaves monthly; prune the top to encourage branching."],
    ["bird-of-paradise", "Strelitzia nicolai", "Bird of Paradise", "direct", 7, 30, 90, 540, "medium", "Moderate", "Toxic to pets if eaten.", "Needs the brightest spot available and space; leaves split naturally."],
    ["lavender", "Lavandula angustifolia", "Lavender", "direct", 7, 60, 90, 540, "low", "Moderate", "Toxic to pets if eaten.", "Full sun and lean, gritty soil; prune after flowering, not into old wood."],
    ["basil", "Ocimum basilicum", "Basil", "direct", 2, 14, 14, 365, "medium", "Easy", "Edible herb.", "Pinch above leaf pairs often; removing flower buds keeps leaves coming."],
    ["mint", "Mentha spicata", "Mint", "bright-indirect", 3, 30, 30, 365, "medium", "Very easy", "Edible herb; keep away from pets in quantity.", "Grow in its own pot; runners spread aggressively."],
    ["tomato", "Solanum lycopersicum", "Tomato", "direct", 2, 14, 14, 365, "medium", "Moderate", "Leaves toxic; fruit edible.", "Water at the base, stake early, and remove suckers on indeterminate types."],
    ["cactus", "Echinopsis species", "Barrel Cactus", "direct", 21, 90, 365, 1080, "low", "Very easy", "Spines; handle with tongs.", "Almost no water in winter rest; maximum sun keeps the shape compact."],
    ["bonsai-juniper", "Juniperus procumbens", "Juniper Bonsai", "direct", 2, 30, 60, 720, "medium", "Demanding", "Toxic if eaten.", "An outdoor tree; check moisture daily in summer and never let it dry out fully."],
    ["air-plant", "Tillandsia ionantha", "Air Plant", "bright-indirect", 7, 30, 180, 720, "medium", "Easy", "Generally pet-safe.", "Soak 20 minutes weekly, then dry upside down so the base does not rot."],
    ["string-of-pearls", "Senecio rowleyanus", "String of Pearls", "bright-indirect", 14, 60, 90, 540, "low", "Moderate", "Toxic to pets if eaten.", "Top light matters most; water sparingly and let strands trail undisturbed."]
  ].map(function (r) {
    return { id: r[0], latin: r[1], common: r[2], light: r[3], waterDays: r[4], fertilizeDays: r[5], pruneDays: r[6], repotDays: r[7], humidity: r[8], difficulty: r[9], safety: r[10], tip: r[11] };
  });

  function speciesById(id) { for (var i = 0; i < SPECIES.length; i++) if (SPECIES[i].id === id) return SPECIES[i]; return null; }
  function clamp(n, lo, hi) { n = Number(n); if (!isFinite(n)) return lo; return Math.min(hi, Math.max(lo, n)); }
  function str(v, max) { return typeof v === "string" ? v.slice(0, max || LIMITS.text) : ""; }
  function isDateStr(v) {
    /* Strict calendar check: Date.parse rolls 2026-02-31 over to March, which
       would silently move a care schedule. Reject impossible dates instead. */
    if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
    var y = +v.slice(0, 4), m = +v.slice(5, 7), d = +v.slice(8, 10);
    if (y < 1 || m < 1 || m > 12 || d < 1) return false;
    var leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    return d <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
  }
  function todayStr(now) { var d = now ? new Date(now) : new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function utcDay(dateStr) { return Date.UTC(+dateStr.slice(0, 4), +dateStr.slice(5, 7) - 1, +dateStr.slice(8, 10)) / 86400000; }
  function addDays(dateStr, days) {
    var d = new Date((utcDay(dateStr) + Math.round(days)) * 86400000);
    return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") + "-" + String(d.getUTCDate()).padStart(2, "0");
  }
  function diffDays(a, b) { return utcDay(b) - utcDay(a); }
  function uid(prefix) { return (prefix || "id") + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 9); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  function defaultSchedules(species, fromDate) {
    var base = isDateStr(fromDate) ? fromDate : todayStr();
    var iv = species ? { water: species.waterDays, fertilize: species.fertilizeDays, prune: species.pruneDays, repot: species.repotDays }
                     : { water: 7, fertilize: 30, prune: 90, repot: 540 };
    var out = {};
    TASKS.forEach(function (t) { out[t] = { enabled: true, intervalDays: iv[t], lastDone: base, snoozedUntil: "" }; });
    return out;
  }
  function sanitizeSchedule(raw, fallback) {
    var s = raw && typeof raw === "object" ? raw : {};
    return {
      enabled: s.enabled !== false,
      intervalDays: Math.round(clamp(s.intervalDays != null ? s.intervalDays : (fallback ? fallback.intervalDays : 7), 1, 3650)),
      lastDone: isDateStr(s.lastDone) ? s.lastDone : (fallback ? fallback.lastDone : todayStr()),
      snoozedUntil: isDateStr(s.snoozedUntil) ? s.snoozedUntil : ""
    };
  }
  function validPhoto(v) {
    if (typeof v !== "string" || v.length > LIMITS.photoBytes) return false;
    var m = v.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
    /* Canonical base64 only: whole 4-char groups, padding only at the end. */
    return !!m && m[2].length >= 4 && m[2].length % 4 === 0;
  }
  /* Read pixel dimensions from the image header only, without decoding
     the bitmap: a small, highly compressible file can still expand to
     a huge bitmap that exhausts memory on a phone, so the size guard
     must run before decode, not after it. Returns {width, height,
     format} or null when the header is not a readable JPEG/PNG/WebP. */
  function imageHeaderSize(bytes) {
    if (!bytes || typeof bytes.length !== "number") return null;
    var b = bytes, n = b.length;
    function be32(i) { return ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0; }
    function le24(i) { return b[i] | (b[i + 1] << 8) | (b[i + 2] << 16); }
    function dims(w, h, format) { return w > 0 && h > 0 ? { width: w, height: h, format: format } : null; }
    if (n >= 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 &&
        b[12] === 0x49 && b[13] === 0x48 && b[14] === 0x44 && b[15] === 0x52)
      return dims(be32(16), be32(20), "png");
    if (n >= 30 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
        b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) {
      var chunk = String.fromCharCode(b[12], b[13], b[14], b[15]);
      if (chunk === "VP8X") return dims(le24(24) + 1, le24(27) + 1, "webp");
      if (chunk === "VP8L" && b[20] === 0x2f)
        return dims(1 + (((b[22] & 0x3f) << 8) | b[21]),
          1 + (((b[24] & 0x0f) << 10) | (b[23] << 2) | (b[22] >> 6)), "webp");
      if (chunk === "VP8 " && b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a)
        return dims((b[26] | (b[27] << 8)) & 0x3fff, (b[28] | (b[29] << 8)) & 0x3fff, "webp");
      return null;
    }
    if (n >= 4 && b[0] === 0xff && b[1] === 0xd8) {
      var pos = 2;
      while (pos + 4 <= n) {
        if (b[pos] !== 0xff) return null;
        var marker = b[pos + 1];
        while (marker === 0xff && pos + 2 < n) { pos++; marker = b[pos + 1]; }
        if (marker === 0xd9 || marker === 0xda) return null; /* EOI/SOS before any frame header */
        if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) { pos += 2; continue; }
        var segLen = (b[pos + 2] << 8) | b[pos + 3];
        if (segLen < 2 || pos + 2 + segLen > n) return null;
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
          if (segLen < 7) return null;
          return dims((b[pos + 7] << 8) | b[pos + 8], (b[pos + 5] << 8) | b[pos + 6], "jpeg");
        }
        pos += 2 + segLen;
      }
      return null;
    }
    return null;
  }
  /* Decide, from header dimensions alone, whether a photo may be
     decoded and at what size it will be stored. scaledDecode means the
     platform can decode straight to the stored size
     (createImageBitmap resize); without it, images over the full-decode
     pixel budget are refused honestly instead of risking an
     out-of-memory crash, and images past the hard caps are always
     refused before decode. */
  function photoDecodePlan(width, height, scaledDecode) {
    width = Math.floor(Number(width)); height = Math.floor(Number(height));
    if (!isFinite(width) || !isFinite(height) || width < 1 || height < 1)
      return { ok: false, reason: "unreadable", pixels: 0, width: 0, height: 0 };
    var pixels = width * height;
    if (width > LIMITS.photoHardSide || height > LIMITS.photoHardSide || pixels > LIMITS.photoHardPixels)
      return { ok: false, reason: "too-large", pixels: pixels, width: 0, height: 0 };
    if (pixels > LIMITS.photoDecodePixels && !scaledDecode)
      return { ok: false, reason: "too-large", pixels: pixels, width: 0, height: 0 };
    var scale = Math.min(1, LIMITS.photoMaxSide / Math.max(width, height));
    return { ok: true, reason: "", pixels: pixels,
      width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
  }
  function sanitizePlant(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    var species = speciesById(str(raw.speciesId, 60));
    var acquired = isDateStr(raw.acquired) ? raw.acquired : todayStr();
    var defaults = defaultSchedules(species, acquired);
    var schedules = {};
    TASKS.forEach(function (t) { schedules[t] = sanitizeSchedule(raw.schedules && raw.schedules[t], defaults[t]); });
    /* Filter-then-cap: invalid rows must not consume a collection budget
       and push valid photos/notes/log entries out of a restore. */
    /* Duplicate sub-record ids are dropped (first wins): deleting one
       photo by a duplicated id used to delete every copy while Undo
       restored only one. */
    var photos = [], seenPhoto = Object.create(null);
    if (Array.isArray(raw.photos)) raw.photos.forEach(function (p) {
      if (photos.length >= LIMITS.photosPerPlant || !p || typeof p !== "object" || !validPhoto(p.data)) return;
      var pid = str(p.id, 60) || uid("photo");
      if (seenPhoto[pid]) return; seenPhoto[pid] = 1;
      photos.push({ id: pid, date: isDateStr(p.date) ? p.date : todayStr(), caption: str(p.caption, 140), data: p.data });
    });
    var notes = [], seenNote = Object.create(null);
    if (Array.isArray(raw.notes)) raw.notes.forEach(function (n) {
      if (notes.length >= LIMITS.notesPerPlant || !n || typeof n !== "object" || !str(n.text, LIMITS.text).trim()) return;
      var nid = str(n.id, 60) || uid("note");
      if (seenNote[nid]) return; seenNote[nid] = 1;
      notes.push({ id: nid, date: isDateStr(n.date) ? n.date : todayStr(), kind: ["health", "growth", "general"].indexOf(n.kind) >= 0 ? n.kind : "general", text: str(n.text, LIMITS.text) });
    });
    var log = [], seenLog = Object.create(null);
    if (Array.isArray(raw.log)) raw.log.forEach(function (e) {
      if (log.length >= LIMITS.logPerPlant || !e || typeof e !== "object" || TASKS.indexOf(e.task) < 0 || !isDateStr(e.date)) return;
      var lid = str(e.id, 60) || uid("log");
      if (seenLog[lid]) return; seenLog[lid] = 1;
      log.push({ id: lid, task: e.task, date: e.date, note: str(e.note, 300) });
    });
    var measures = [], seenMeasure = Object.create(null);
    if (Array.isArray(raw.measures)) raw.measures.forEach(function (m) {
      if (!m || typeof m !== "object" || !isDateStr(m.date) || !isFinite(Number(m.heightCm)) || Number(m.heightCm) <= 0) return;
      var mid = str(m.id, 60) || uid("m");
      if (seenMeasure[mid]) return; seenMeasure[mid] = 1;
      measures.push({ id: mid, date: m.date, heightCm: clamp(m.heightCm, 0, 10000) });
      /* Keep the newest 200 without ever holding a hostile mega-array. */
      if (measures.length > 400) measures = measures.slice(-200);
    });
    measures = measures.slice(-200);
    return {
      id: str(raw.id, 60) || uid("plant"),
      name: str(raw.name, LIMITS.name).trim() || "Unnamed plant",
      speciesId: species ? species.id : "",
      speciesName: str(raw.speciesName, LIMITS.name),
      location: str(raw.location, 60),
      light: LIGHTS.indexOf(raw.light) >= 0 ? raw.light : (species ? species.light : "medium"),
      potCm: clamp(raw.potCm || 0, 0, 500),
      acquired: acquired,
      health: HEALTH.indexOf(raw.health) >= 0 ? raw.health : "healthy",
      notesText: str(raw.notesText, LIMITS.text),
      schedules: schedules, photos: photos, notes: notes, log: log, measures: measures,
      createdAt: isDateStr(raw.createdAt) ? raw.createdAt : acquired
    };
  }
  function sanitizeState(raw) {
    var s = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    var seen = Object.create(null), plants = [];
    if (Array.isArray(s.plants)) s.plants.forEach(function (p) {
      if (plants.length >= LIMITS.plants) return;
      var clean = sanitizePlant(p);
      if (clean && !seen[clean.id]) { seen[clean.id] = 1; plants.push(clean); }
    });
    var settings = s.settings && typeof s.settings === "object" ? s.settings : {};
    var ent = s.entitlement && typeof s.entitlement === "object" ? s.entitlement : {};
    return {
      version: VERSION, plants: plants,
      settings: {
        reminders: settings.reminders === true,
        reminderHour: Math.round(clamp(settings.reminderHour != null ? settings.reminderHour : 9, 0, 23)),
        units: settings.units === "in" ? "in" : "cm",
        sort: ["due", "name", "acquired", "health"].indexOf(settings.sort) >= 0 ? settings.sort : "due"
      },
      entitlement: { tier: ent.tier === "pro" && validLicenseKey(ent.licenseKey) ? "pro" : "free", licenseKey: validLicenseKey(ent.licenseKey) ? str(ent.licenseKey, 40) : "" }
    };
  }
  function nextDue(schedule) {
    if (!schedule || !schedule.enabled) return "";
    var due = addDays(schedule.lastDone, schedule.intervalDays);
    if (schedule.snoozedUntil && schedule.snoozedUntil > due) due = schedule.snoozedUntil;
    return due;
  }
  function taskStatus(plant, task, today) {
    var due = nextDue(plant.schedules[task]);
    if (!due) return { task: task, due: "", state: "off", days: null };
    var days = diffDays(today || todayStr(), due);
    return { task: task, due: due, days: days, state: days < 0 ? "overdue" : days === 0 ? "due" : days <= 2 ? "soon" : "ok" };
  }
  function plantTasks(plant, today) { return TASKS.map(function (t) { return taskStatus(plant, t, today); }); }
  function dueList(plants, today) {
    today = today || todayStr(); var out = [];
    plants.forEach(function (p) { plantTasks(p, today).forEach(function (s) { if (s.state === "overdue" || s.state === "due") out.push({ plant: p, status: s }); }); });
    return out.sort(function (a, b) { return a.status.days - b.status.days || a.plant.name.localeCompare(b.plant.name); });
  }
  function upcoming(plants, today, horizonDays) {
    today = today || todayStr(); var out = [];
    plants.forEach(function (p) { plantTasks(p, today).forEach(function (s) { if (s.due && s.days >= 0 && s.days <= (horizonDays || 7)) out.push({ plant: p, status: s }); }); });
    return out.sort(function (a, b) { return a.status.days - b.status.days; });
  }
  function completeTask(plant, task, date, note) {
    date = isDateStr(date) ? date : todayStr();
    plant.schedules[task].lastDone = date;
    plant.schedules[task].snoozedUntil = "";
    plant.log.unshift({ id: uid("log"), task: task, date: date, note: str(note, 300) });
    plant.log = plant.log.slice(0, LIMITS.logPerPlant);
    return plant;
  }
  function snoozeTask(plant, task, days, today) {
    var base = nextDue(plant.schedules[task]) || (today || todayStr());
    var from = base > (today || todayStr()) ? base : (today || todayStr());
    plant.schedules[task].snoozedUntil = addDays(from, Math.round(clamp(days, 1, 90)));
    return plant.schedules[task].snoozedUntil;
  }
  function filterPlants(plants, query, filter, today) {
    var q = str(query, 120).trim().toLowerCase(); today = today || todayStr();
    return plants.filter(function (p) {
      var sp = speciesById(p.speciesId);
      var hay = (p.name + " " + p.speciesName + " " + (sp ? sp.common + " " + sp.latin : "") + " " + p.location).toLowerCase();
      if (q && hay.indexOf(q) < 0) return false;
      if (!filter || filter === "all") return true;
      if (filter === "due") return plantTasks(p, today).some(function (s) { return s.state === "due" || s.state === "overdue"; });
      if (filter === "overdue") return plantTasks(p, today).some(function (s) { return s.state === "overdue"; });
      if (filter.indexOf("health:") === 0) return p.health === filter.slice(7);
      if (filter.indexOf("loc:") === 0) return p.location === filter.slice(4);
      if (filter.indexOf("light:") === 0) return p.light === filter.slice(6);
      return true;
    });
  }
  function sortPlants(plants, sort, today) {
    var arr = plants.slice(); today = today || todayStr();
    function earliest(p) { var d = plantTasks(p, today).filter(function (s) { return s.due; }).map(function (s) { return s.days; }); return d.length ? Math.min.apply(null, d) : 99999; }
    if (sort === "name") arr.sort(function (a, b) { return a.name.localeCompare(b.name); });
    else if (sort === "acquired") arr.sort(function (a, b) { return b.acquired.localeCompare(a.acquired); });
    else if (sort === "health") {
      var rank = { struggling: 0, watch: 1, recovering: 2, healthy: 3, thriving: 4 };
      arr.sort(function (a, b) { return rank[a.health] - rank[b.health] || a.name.localeCompare(b.name); });
    }
    else {
      var keys = {}; arr.forEach(function (p) { keys[p.id] = earliest(p); });
      arr.sort(function (a, b) { return keys[a.id] - keys[b.id] || a.name.localeCompare(b.name); });
    }
    return arr;
  }
  function statistics(plants, today) {
    today = today || todayStr();
    var byHealth = {}, byLight = {}, byLocation = Object.create(null), completions30 = 0, completionsTotal = 0, photos = 0;
    var dueNow = 0, overdue = 0, dueToday = 0, upcoming7 = 0;
    HEALTH.forEach(function (h) { byHealth[h] = 0; }); LIGHTS.forEach(function (l) { byLight[l] = 0; });
    var speciesCount = Object.create(null);
    var cutoff30 = addDays(today, -30);
    plants.forEach(function (p) {
      byHealth[p.health]++; byLight[p.light]++;
      var loc = p.location || "Unassigned"; byLocation[loc] = (byLocation[loc] || 0) + 1;
      photos += p.photos.length;
      if (p.speciesId) speciesCount[p.speciesId] = 1;
      plantTasks(p, today).forEach(function (s) {
        if (s.state === "overdue") { dueNow++; overdue++; }
        else if (s.state === "due") { dueNow++; dueToday++; }
        if (s.due && s.days >= 1 && s.days <= 7) upcoming7++; /* next 7 days excludes today, matching the Today view */
      });
      p.log.forEach(function (e) { completionsTotal++; if (e.date >= cutoff30 && e.date <= today) completions30++; });
    });
    return {
      total: plants.length, dueNow: dueNow, overdue: overdue, dueToday: dueToday, upcoming7: upcoming7,
      byHealth: byHealth, byLight: byLight, byLocation: byLocation,
      completions30: completions30, completionsTotal: completionsTotal,
      photos: photos, species: Object.keys(speciesCount).length
    };
  }
  function growthSummary(plant) {
    if (!plant.measures.length) return null;
    var sorted = plant.measures.slice().sort(function (a, b) { return a.date.localeCompare(b.date); });
    var first = sorted[0], last = sorted[sorted.length - 1];
    return { first: first, last: last, changeCm: Math.round((last.heightCm - first.heightCm) * 10) / 10, days: diffDays(first.date, last.date), count: sorted.length };
  }
  /* License keys: format PF-XXXX-XXXX-XXXX with a checksum character set.
     This validates format only; entitlement is granted by the owner's
     future payment provider, never invented by the app. */
  function licenseChecksum(body) {
    var sum = 0; for (var i = 0; i < body.length; i++) sum = (sum * 31 + body.charCodeAt(i)) % 1296;
    var alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    return alphabet[Math.floor(sum / 36) % 32] + alphabet[sum % 32];
  }
  function validLicenseKey(key) {
    if (typeof key !== "string") return false;
    var m = key.trim().toUpperCase().match(/^PF-([A-Z2-9]{4})-([A-Z2-9]{4})-([A-Z2-9]{2})([A-Z2-9]{2})$/);
    if (!m) return false;
    return licenseChecksum(m[1] + m[2] + m[3]) === m[4];
  }
  function makeExport(state, now) {
    /* Compact JSON, never pretty-printed: indentation alone inflated a
       photo-heavy backup from ~5.5 MB to ~10 MB, past this app's own
       6 MB import cap, so the backup could not be restored. Compact
       output is no larger than the stored state it came from. */
    return JSON.stringify({ app: "PlantForge", version: VERSION, exportedAt: (now || new Date()).toISOString(), plants: state.plants, settings: state.settings });
  }
  function backupExportInfo(state, now) {
    var text = makeExport(state, now);
    var bytes = typeof TextEncoder !== "undefined" ? new TextEncoder().encode(text).length : text.length;
    return { text: text, bytes: bytes, importable: bytes <= LIMITS.importBytes };
  }
  function parseImport(text) {
    if (typeof text !== "string" || (typeof TextEncoder !== "undefined" ? new TextEncoder().encode(text).length : text.length) > LIMITS.importBytes) throw new Error("Backup file is missing or larger than 6 MB.");
    var raw;
    try { raw = JSON.parse(text); } catch (e) { throw new Error("Backup file is not valid JSON."); }
    if (!raw || typeof raw !== "object" || Array.isArray(raw) || !Array.isArray(raw.plants)) throw new Error("Backup file does not contain a PlantForge plant list.");
    if (raw.app && raw.app !== "PlantForge") throw new Error("Backup file belongs to a different app.");
    if (raw.version != null && (!isFinite(Number(raw.version)) || Number(raw.version) > VERSION))
      throw new Error("Backup file was made by a newer PlantForge version. Update the app first.");
    var clean = sanitizeState(raw);
    /* Count records sanitizing had to leave out (oversized, invalid,
       duplicated or over a per-plant limit) so the import preview can
       warn about them: dropping photos silently would look exactly
       like the import deleted them. */
    function rawCount(field) {
      var total = 0;
      raw.plants.forEach(function (p) { if (p && Array.isArray(p[field])) total += p[field].length; });
      return total;
    }
    function cleanCount(field) {
      var total = 0;
      clean.plants.forEach(function (p) { total += p[field].length; });
      return total;
    }
    /* meta is informational for the import preview; sanitizeState drops it on save. */
    clean.meta = { rawPlants: raw.plants.length, droppedPlants: Math.max(0, raw.plants.length - clean.plants.length),
      droppedPhotos: Math.max(0, rawCount("photos") - cleanCount("photos")),
      droppedNotes: Math.max(0, rawCount("notes") - cleanCount("notes")),
      droppedLog: Math.max(0, rawCount("log") - cleanCount("log")),
      droppedMeasures: Math.max(0, rawCount("measures") - cleanCount("measures")),
      version: raw.version == null ? null : Number(raw.version),
      exportedAt: typeof raw.exportedAt === "string" ? raw.exportedAt.slice(0, 40) : "" };
    return clean;
  }
  function mergeImport(current, imported) {
    var byId = Object.create(null), order = [];
    current.plants.forEach(function (p) { byId[p.id] = p; order.push(p.id); });
    var added = 0, updated = 0, dropped = 0;
    imported.plants.forEach(function (p) {
      if (byId[p.id]) { byId[p.id] = p; updated++; }
      else if (order.length < LIMITS.plants) { byId[p.id] = p; order.push(p.id); added++; }
      else dropped++; /* collection full: report it, never truncate silently */
    });
    var plants = order.map(function (k) { return byId[k]; });
    return { state: sanitizeState({ plants: plants, settings: current.settings, entitlement: current.entitlement }), added: added, updated: updated, dropped: dropped };
  }
  function previewImport(current, imported) {
    var ids = Object.create(null), photos = 0, notes = 0;
    current.plants.forEach(function (p) { ids[p.id] = p.name; });
    var added = 0, updated = 0, overwriteNames = [];
    imported.plants.forEach(function (p) {
      photos += p.photos.length; notes += p.notes.length;
      if (ids[p.id] != null) { updated++; if (overwriteNames.length < 5) overwriteNames.push(ids[p.id]); }
      else added++;
    });
    var room = Math.max(0, LIMITS.plants - current.plants.length);
    return { total: imported.plants.length, added: added, updated: updated, overwriteNames: overwriteNames,
      photos: photos, notes: notes, droppedOnMerge: Math.max(0, added - room),
      droppedInFile: imported.meta ? imported.meta.droppedPlants : 0,
      droppedPhotos: imported.meta ? imported.meta.droppedPhotos || 0 : 0,
      droppedNotes: imported.meta ? imported.meta.droppedNotes || 0 : 0,
      droppedLog: imported.meta ? imported.meta.droppedLog || 0 : 0,
      droppedMeasures: imported.meta ? imported.meta.droppedMeasures || 0 : 0,
      exportedAt: imported.meta ? imported.meta.exportedAt : "" };
  }
  function stateBytes(state) {
    try {
      var text = JSON.stringify(state);
      return typeof TextEncoder !== "undefined" ? new TextEncoder().encode(text).length : text.length;
    } catch (e) { return 0; }
  }
  function samplePlants(today) {
    today = today || todayStr();
    function mk(name, speciesId, location, pot, acquiredAgo, health, offsets, measures) {
      var sp = speciesById(speciesId); var acquired = addDays(today, -acquiredAgo);
      var p = sanitizePlant({ id: uid("plant"), name: name, speciesId: speciesId, location: location, potCm: pot, acquired: acquired, health: health, light: sp.light, schedules: defaultSchedules(sp, acquired) });
      TASKS.forEach(function (t) { if (offsets[t] != null) p.schedules[t].lastDone = addDays(today, -offsets[t]); });
      (measures || []).forEach(function (m) { p.measures.push({ id: uid("m"), date: addDays(today, -m[0]), heightCm: m[1] }); });
      p.notes.push({ id: uid("note"), date: addDays(today, -6), kind: "health", text: "Checked leaves and soil. Growth looks steady; no pests found." });
      p.log.unshift({ id: uid("log"), task: "water", date: p.schedules.water.lastDone, note: "" });
      return p;
    }
    return [
      mk("Mona", "monstera", "Living room", 24, 210, "thriving", { water: 8, fertilize: 20, prune: 40, repot: 210 }, [[90, 62], [45, 74], [5, 86]]),
      mk("Spike", "snake-plant", "Bedroom", 18, 400, "healthy", { water: 12, fertilize: 45, prune: 120, repot: 400 }, [[60, 48], [10, 52]]),
      mk("Pearl", "string-of-pearls", "Kitchen shelf", 14, 95, "watch", { water: 14, fertilize: 30, prune: 30, repot: 95 }, [[40, 30], [4, 38]]),
      mk("Fernie", "boston-fern", "Bathroom", 20, 150, "healthy", { water: 3, fertilize: 12, prune: 25, repot: 150 }, [[50, 34], [6, 41]]),
      mk("Basil Pot", "basil", "Balcony", 16, 40, "thriving", { water: 1, fertilize: 7, prune: 5, repot: 40 }, [[30, 12], [3, 26]]),
      mk("Goldie", "pothos", "Office desk", 15, 300, "recovering", { water: 6, fertilize: 28, prune: 55, repot: 300 }, [[80, 45], [8, 58]])
    ];
  }


  /* Save a text file through the real platform path and report what
     actually happened. Android WebView has no blob-download handling, so
     a[download] there silently saves nothing: never use it when a native
     shell is present without a save bridge. Result: {ok, cancelled, busy,
     reason}. Success is only reported after the native save/share or the
     browser download has really been handed off. */
  var nativeSavePending = null;
  var capacitorSaveBusy = false;
  var capacitorExportSeq = 0;
  function saveTextFile(env, name, mime, text) {
    env = env || {};
    var win = env.window || {};
    var bridge = null;
    if (win.ArjoNativeSave && typeof win.ArjoNativeSave.saveText === "function") bridge = win.ArjoNativeSave;
    else if (win.PlantForgeNative && typeof win.PlantForgeNative.saveText === "function") bridge = win.PlantForgeNative;
    if (bridge) {
      if (nativeSavePending || capacitorSaveBusy) return Promise.resolve({ ok: false, busy: true, reason: "busy" });
      if (text.length > 40 * 1024 * 1024) return Promise.resolve({ ok: false, reason: "too-large" });
      return new Promise(function (resolve) {
        /* Identity-checked settle: a late callback/promise from an
           earlier save must never settle a later save as saved. */
        var settle = function (result) {
          if (nativeSavePending !== settle) return;
          nativeSavePending = null;
          resolve(result);
        };
        nativeSavePending = settle;
        /* Native shell reports the real outcome (saved / cancelled /
           failed) through this callback, like NoteForge's bridge. */
        win.__plantforgeSaved = function (ok) {
          settle(ok ? { ok: true, reason: "native" } : { ok: false, cancelled: true, reason: "cancelled" });
        };
        try {
          var r = bridge.saveText(name, mime, text);
          if (r && typeof r.then === "function") r.then(function (v) {
            /* A desktop Save-As cancel, a write failure and a real save
               are three different outcomes; never collapse a failure
               into "cancelled" or either one into success. */
            if (v && (v.canceled || v.cancelled)) settle({ ok: false, cancelled: true, reason: "cancelled" });
            else if (v && v.ok === false) settle({ ok: false, reason: "failed" });
            else settle({ ok: true, reason: "native" });
          }, function () { settle({ ok: false, reason: "failed" }); });
          else if (r === false) settle({ ok: false, reason: "failed" });
          else if (r && typeof r === "object" && (r.canceled || r.cancelled))
            settle({ ok: false, cancelled: true, reason: "cancelled" });
          else if (r && typeof r === "object" && r.ok === false)
            settle({ ok: false, reason: "failed" });
          else if (r && typeof r === "object" && r.ok === true)
            settle({ ok: true, reason: "native" });
          /* Otherwise the bridge is callback-driven: wait for
             __plantforgeSaved instead of guessing an outcome. */
        } catch (e) {
          settle({ ok: false, reason: "failed" });
        }
      });
    }
    var plugins = win.Capacitor && win.Capacitor.Plugins;
    if (plugins && plugins.Filesystem && plugins.Share) {
      if (capacitorSaveBusy || nativeSavePending) return Promise.resolve({ ok: false, busy: true, reason: "busy" });
      capacitorSaveBusy = true;
      var fs = plugins.Filesystem, share = plugins.Share, uri = null, written = false;
      /* Unique CACHE name per export: backup names carry only a day
         stamp, so a second same-day export used to overwrite the first
         copy and the first cleanup could delete the second copy while
         its recipient was still reading it. */
      var unique = Date.now().toString(36) + "-" + (++capacitorExportSeq).toString(36) +
        "-" + Math.random().toString(36).slice(2, 8);
      var cacheName = /\.[^.]+$/.test(name)
        ? name.replace(/\.[^.]+$/, "-" + unique + "$&") : name + "-" + unique;
      var cleanupNow = function () {
        if (!written || !fs.deleteFile) return Promise.resolve();
        return Promise.resolve(fs.deleteFile({ path: cacheName, directory: "CACHE" })).catch(function () {});
      };
      /* The recipient app may read the granted URI lazily, and Android's
         chooser can report "Share canceled" even after the user picked
         a target. Deleting the CACHE copy the instant Share settles
         can therefore destroy a backup that was really handed off:
         keep it for a grace period after success or a cancel report,
         delete immediately only when nothing was handed off. */
      var cleanupLater = function () {
        (env.setTimeout || setTimeout)(function () { cleanupNow(); }, 60000);
      };
      var finish = function (result) { capacitorSaveBusy = false; return result; };
      return Promise.resolve()
        .then(function () { return fs.writeFile({ path: cacheName, data: text, directory: "CACHE", encoding: "utf8" }); })
        .then(function (w) {
          written = true;
          uri = w && w.uri;
          if (!uri) throw new Error("no uri");
          return share.share({ title: name, dialogTitle: "Save " + name, files: [uri] });
        })
        .then(function () { cleanupLater(); return finish({ ok: true, reason: "share" }); })
        .catch(function (e) {
          var cancelled = /cancel|abort/i.test(String((e && (e.message || e.code)) || e || ""));
          if (cancelled) {
            cleanupLater();
            return finish({ ok: false, cancelled: true, unconfirmed: true, reason: "cancelled" });
          }
          return cleanupNow().then(function () { return finish({ ok: false, reason: "failed" }); });
        });
    }
    if (win.ArjNative && typeof win.ArjNative.exitApp === "function") {
      /* Manual Android shell without a save bridge: a blob download would
         save nothing, so fail honestly instead of toasting success. */
      return Promise.resolve({ ok: false, reason: "no-native-save" });
    }
    try {
      var blob = new env.Blob([text], { type: mime + ";charset=utf-8" });
      var url = env.URL.createObjectURL(blob);
      var a = env.document.createElement("a");
      a.href = url; a.download = name;
      env.document.body.appendChild(a); a.click(); a.remove();
      (env.setTimeout || setTimeout)(function () { env.URL.revokeObjectURL(url); }, 4000);
      return Promise.resolve({ ok: true, reason: "download" });
    } catch (e) {
      return Promise.resolve({ ok: false, reason: "failed" });
    }
  }

  var api = { VERSION: VERSION, TASKS: TASKS, TASK_LABEL: TASK_LABEL, LIGHTS: LIGHTS, LIGHT_LABEL: LIGHT_LABEL,
    HEALTH: HEALTH, HEALTH_LABEL: HEALTH_LABEL, LIMITS: LIMITS, SPECIES: SPECIES, speciesById: speciesById,
    clamp: clamp, str: str, isDateStr: isDateStr, todayStr: todayStr, addDays: addDays, diffDays: diffDays, uid: uid, esc: esc,
    defaultSchedules: defaultSchedules, sanitizePlant: sanitizePlant, sanitizeState: sanitizeState, validPhoto: validPhoto,
    imageHeaderSize: imageHeaderSize, photoDecodePlan: photoDecodePlan,
    nextDue: nextDue, taskStatus: taskStatus, plantTasks: plantTasks, dueList: dueList, upcoming: upcoming,
    completeTask: completeTask, snoozeTask: snoozeTask, filterPlants: filterPlants, sortPlants: sortPlants,
    statistics: statistics, growthSummary: growthSummary, validLicenseKey: validLicenseKey, licenseChecksum: licenseChecksum,
    makeExport: makeExport, backupExportInfo: backupExportInfo, saveTextFile: saveTextFile,
    isSaveBusy: function () { return !!(nativeSavePending || capacitorSaveBusy); }, parseImport: parseImport, mergeImport: mergeImport, previewImport: previewImport, stateBytes: stateBytes, samplePlants: samplePlants };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.PlantForgeCore = api;
})(typeof window !== "undefined" ? window : globalThis);
