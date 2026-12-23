// Diabolic VTT - keeping one character sheet in step between several screens.
// A screen sends only the fields its user changed (a patch); the server applies them to the sheet as it is now. Hit points lost
// or healed with a button are sent as an amount, so two taps at the same moment both count. An open sheet takes in what others
// changed while its user types, except the field being typed in. Every stored sheet has a revision number (rev) that goes up
// with each change: a whole-sheet save made from an older revision keeps the play state that is on the server.
// Shared by the browser, the server and the tests; pure, no DOM.
(function (root) {
  const ABIL = ["str", "dex", "con", "int", "wis", "cha"];
  // What changes during play, by anyone at the table. A whole-sheet save from an older revision never writes these.
  const PLAY_FIELDS = ["hp", "temp", "death", "conditions", "insp", "play"];
  const SCALAR = ["name", "cls", "race", "level", "ac", "hp", "hpMax", "temp", "speed", "hitDice", "conditions", "insp", "spellAbil",
    "features", "spells", "inventory", "notes", "token"];
  // The boxes of the standard sheet layout that are plain text somebody types: who the hero is and what they look like. Each
  // is optional, with the most characters it keeps. A sheet saved before these boxes existed simply has none of them.
  const STORY = { background: 40, alignment: 40, traits: 600, ideals: 600, bonds: 600, flaws: 600, profs: 1500,
    age: 20, height: 20, weight: 20, eyes: 20, skin: 20, hair: 20, backstory: 6000, allies: 3000, features2: 6000, treasure: 3000 };
  // The story boxes of any sheet-shaped object, cleaned: only the ones with something in them.
  function storyFields(v) {
    const out = {};
    if (!isObj(v)) return out;
    for (const [k, max] of Object.entries(STORY)) { const t = typeof v[k] === "string" ? v[k].slice(0, max) : ""; if (t.trim()) out[k] = t; }
    return out;
  }
  // On a sheet with a build, a number typed into one of these boxes is stored as an override of the worked-out number.
  const OVERRIDE = { ac: "ac", hpMax: "hpMax", speed: "speed", "abil.str": "abilities.str", "abil.dex": "abilities.dex", "abil.con": "abilities.con",
    "abil.int": "abilities.int", "abil.wis": "abilities.wis", "abil.cha": "abilities.cha" };
  const FLAT = Object.fromEntries(Object.entries(OVERRIDE).map(([flat, key]) => [key, flat]));
  const UNSAFE = new Set(["__proto__", "constructor", "prototype"]);
  const MAX_PATCH = 80; // fields in one patch
  const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);

  function getPath(obj, path) {
    let o = obj;
    for (const k of String(path).split(".")) { if (o == null) return undefined; o = o[k]; }
    return o;
  }
  function setPath(obj, path, v) {
    const ks = String(path).split("."); let o = obj;
    while (ks.length > 1) { const k = ks.shift(); if (UNSAFE.has(k)) return; o = o[k] = isObj(o[k]) || Array.isArray(o[k]) ? o[k] : {}; }
    if (!UNSAFE.has(ks[0])) o[ks[0]] = v;
  }

  // The patch path of a form field (its data-k): "attacks.2.hit" -> "attacks" (attack rows are sent together, since rows can be
  // added and removed); on a built sheet "ac" -> "override.ac"; everything else is its own path.
  function pathOf(k, sheet) {
    k = String(k);
    if (k === "attacks" || k.startsWith("attacks.")) return "attacks";
    if (sheet && sheet.build && OVERRIDE[k]) return "override." + OVERRIDE[k];
    return k;
  }
  const kindOf = path => {
    if (SCALAR.includes(path) || Object.hasOwn(STORY, path)) return "scalar";
    if (path === "attacks") return "attacks";
    if (path === "casting") return "casting"; // the spells of a quick-made hero (engine/hero-spells.js)
    if (path === "role" || path === "companionOf") return "assign";
    const m = /^(abil|saves)\.(\w+)$/.exec(path);
    if (m && ABIL.includes(m[2])) return m[1];
    if (path === "death.s" || path === "death.f") return "death";
    if (path.startsWith("skills.")) return "skill";
    if (path.startsWith("play.used.")) return "used";
    if (path.startsWith("override.")) return "override";
    return null;
  };

  // The patch for the paths a user changed, read from that user's copy of the sheet.
  function buildPatch(sheet, paths) {
    const patch = {};
    for (const p of paths || []) {
      const kind = kindOf(p);
      if (!kind) continue;
      if (kind === "override") { const v = ((sheet.build || {}).overrides || {})[p.slice(9)]; patch[p] = Number.isFinite(v) ? v : null; }
      else if (kind === "used") patch[p] = Number(((sheet.play || {}).used || {})[p.slice(10)]) || 0;
      else if (kind === "assign") patch[p] = sheet[p] || "";
      else if (kind === "attacks") patch[p] = clone(sheet.attacks || []);
      else if (kind === "casting") patch[p] = clone(sheet.casting || { spells: [] });
      else { const v = getPath(sheet, p); patch[p] = v === undefined ? (kind === "saves" ? false : kind === "skill" ? 0 : "") : clone(v); }
    }
    return patch;
  }

  // The sheet with a patch applied, as plain data for the server's usual cleaning. `sheet` is not changed.
  // role and companionOf are the DM's to set: from anyone else they are left as they are. An unknown field is an error.
  function applyPatch(sheet, patch, opts) {
    if (!isObj(patch)) throw new TypeError("Invalid sheet patch");
    const entries = Object.entries(patch), dm = !!(opts && opts.dm);
    if (entries.length > MAX_PATCH) throw new RangeError("Too many fields in one sheet patch");
    const out = clone(sheet) || {};
    for (const part of ["abil", "saves", "skills", "death"]) if (!isObj(out[part])) out[part] = {};
    for (const [p, v] of entries) {
      const kind = kindOf(p);
      if (!kind) throw new RangeError("Unknown sheet field: " + String(p).slice(0, 60));
      if (kind === "scalar") out[p] = v;
      else if (kind === "attacks") { if (!Array.isArray(v)) throw new TypeError("Invalid attacks"); out.attacks = clone(v); }
      else if (kind === "casting") { if (!isObj(v)) throw new TypeError("Invalid spells"); if (!out.build) out.casting = clone(v); }
      else if (kind === "abil" || kind === "saves" || kind === "death") setPath(out, p, v);
      else if (kind === "skill") {
        const name = p.slice(7);
        if (!name || name.length > 20 || name.includes(".") || UNSAFE.has(name)) throw new RangeError("Unknown sheet field: " + p.slice(0, 60));
        out.skills[name] = v;
      } else if (kind === "assign") { if (!dm) continue; if (v) out[p] = v; else delete out[p]; }
      else if (kind === "used") {
        const key = p.slice(10), n = Math.round(Number(v));
        if (!(out.build || out.casting || out.growth) || !key || key.length > 80 || UNSAFE.has(key)) continue;
        const used = { ...(isObj(out.play) && isObj(out.play.used) ? out.play.used : {}) };
        if (Number.isFinite(n) && n > 0) used[key] = n; else delete used[key];
        out.play = { used };
      } else if (kind === "override") {
        const key = p.slice(9), n = Number(v);
        if (!out.build) continue;
        if (!/^[A-Za-z][\w .'-]{0,59}$/.test(key) || UNSAFE.has(key)) throw new RangeError("Unknown sheet field: " + p.slice(0, 60));
        const overrides = { ...(isObj(out.build.overrides) ? out.build.overrides : {}) };
        if (v === null || v === "" || !Number.isFinite(n)) delete overrides[key]; else overrides[key] = Math.round(n);
        if (Object.keys(overrides).length) out.build.overrides = overrides; else delete out.build.overrides;
      }
    }
    return out;
  }

  // ----- revisions -----
  // A whole-sheet save carries the revision its sender last received (sheet.rev). It is stale when the server's sheet has moved on.
  // A save without a revision (a new sheet, or a client from before revisions) is taken as it is.
  function isStale(sentRev, storedRev) {
    const sent = Number(sentRev), stored = Number(storedRev) || 0;
    return sentRev !== undefined && sentRev !== null && Number.isFinite(sent) && sent < stored;
  }
  // A stale save keeps the play state the server has. Returns the sheet to store; neither argument is changed.
  function keepPlay(sent, stored) {
    const out = { ...sent };
    for (const k of PLAY_FIELDS) { if (stored[k] === undefined) delete out[k]; else out[k] = clone(stored[k]); }
    return out;
  }

  // ----- hit points by amount -----
  // mode "damage": temporary hit points go first. mode "heal": never above the maximum; a hero brought above 0 has the death
  // saves cleared. The sheet is changed in place; returns { before, after, absorbed }.
  function hpChange(sheet, mode, amount) {
    const n = Math.round(Number(amount));
    if (!Number.isFinite(n) || n < 1 || n > 999 || (mode !== "damage" && mode !== "heal")) throw new RangeError("Invalid HP change");
    const before = Number(sheet.hp) || 0, max = Number(sheet.hpMax) || 1;
    let absorbed = 0;
    if (mode === "heal") {
      sheet.hp = Math.min(Math.max(max, before), Math.max(before, 0) + n);
      if (sheet.hp > 0) sheet.death = { s: 0, f: 0 };
    } else {
      absorbed = Math.min(Number(sheet.temp) || 0, n);
      sheet.temp = (Number(sheet.temp) || 0) - absorbed;
      sheet.hp = Math.max(-999, before - (n - absorbed));
    }
    return { before, after: sheet.hp, absorbed };
  }
  // A long rest: full hit points, no temporary ones, death saves cleared, and on a built sheet everything used comes back.
  function longRest(sheet) {
    if (Number.isFinite(sheet.hpMax)) sheet.hp = sheet.hpMax;
    sheet.temp = 0; sheet.death = { s: 0, f: 0 };
    if (sheet.build || sheet.casting || sheet.growth) sheet.play = { used: {} };
    return sheet;
  }

  // ----- an open sheet -----
  // What an open sheet shows after an update from the server: the server's sheet, with this screen's own value put back for
  // every path in `keep` (the field being typed in, and fields changed here that the server has not confirmed yet).
  function mergeOpen(local, server, keep) {
    const out = clone(server);
    for (const p of new Set(keep || [])) {
      const kind = kindOf(p);
      if (!kind || !local) continue;
      if (kind === "override") {
        const key = p.slice(9), v = ((local.build || {}).overrides || {})[key];
        if (!out.build) continue;
        const overrides = { ...(isObj(out.build.overrides) ? out.build.overrides : {}) };
        if (v === undefined) delete overrides[key]; else overrides[key] = v;
        if (Object.keys(overrides).length) out.build.overrides = overrides; else delete out.build.overrides;
        if (FLAT[key] && getPath(local, FLAT[key]) !== undefined) setPath(out, FLAT[key], getPath(local, FLAT[key]));
      } else if (kind === "used") {
        const key = p.slice(10), v = ((local.play || {}).used || {})[key];
        const used = { ...(isObj(out.play) && isObj(out.play.used) ? out.play.used : {}) };
        if (v === undefined) delete used[key]; else used[key] = v;
        out.play = { ...(isObj(out.play) ? out.play : {}), used };
      } else if (kind === "assign") { if (local[p] === undefined) delete out[p]; else out[p] = local[p]; }
      else { const v = getPath(local, p); if (v !== undefined) setPath(out, p, clone(v)); }
    }
    return out;
  }
  // Two sheets with the same key have the same form on screen (the same rows, buttons and read-only parts), so an update can be
  // written into the fields that are there. A different key means the form has to be drawn again.
  function structKey(s) {
    if (!s) return "";
    return JSON.stringify([s.id, (s.attacks || []).length, s.classes || null, s.classes ? [s.cls, s.level, s.hitDice] : 0, s.role || "", s.companionOf || "",
      s.owner || "", s.build ? s.build : 0, ...(s.casting ? [s.casting] : [])]);
  }
  // The value each form field should show, for every field except the ones in `skip` (the field with the cursor in it).
  // fields: the data-k of every field of the form. Returns [{ k, value }].
  function fieldValues(sheet, fields, skip) {
    const not = new Set(skip || []);
    return (fields || []).filter(k => !not.has(k)).map(k => ({ k, value: getPath(sheet, k) }));
  }

  const api = { ABIL, PLAY_FIELDS, OVERRIDE, STORY, storyFields, getPath, setPath, pathOf, buildPatch, applyPatch, isStale, keepPlay, hpChange, longRest, mergeOpen, structKey, fieldValues };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.SheetSync = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
