"use strict";
// Save to library (docs/dm-dashboard.md): an authoring game becomes a campaign template in the library.
// The authoring game's pinned copy of the campaign is the base; to it are added what the game made: its uploaded maps (as
// Lairs/images/<name> map.<ext>), every map setup it saved (content/map-configs/<slug>.json, the map address rewritten), its
// monster and NPC sheets, the tokens it placed on maps (the encounters) and its table rules-catalog entries (all three in
// content/game-start.json, which a new game starts from), a note for each monster and NPC, and the pictures they use.
// The things it put on the maps by hand go into content/map-things.json.
// What is never written: keys, join codes, chat, exploration, initiative, combat progress or anything else of the live game.
// Everything of the base the builder cannot edit (handouts, notes, unknown campaign.json and game-start.json fields) is kept as
// it was, and a save that changed nothing gives back the campaign it started from (docs/campaign-creator.md, "Round trip"): the
// map pins the game started with stay in game-start.json, a sheet the campaign brought keeps its own fields (the empty ones a
// game fills in are not added), and a person the campaign brought gets no second note.
// The new version is staged beside the campaign folder, checked, and put in place by two renames; a stop between them is
// finished or undone when the library is next read (game-library.js recoverPublish). Synchronous from the version check to
// the last rename, so two saves cannot interleave. Pure file work: the caller checks authority and passes the game's state.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const MapConfiguration = require("./map-configuration.js");
const CampaignManifest = require("./campaign-manifest.js");
const { copyPack } = require("./game-library.js");

const UPLOADED_MAP = /^[a-f0-9]{24}-(.+)\.(png|jpg|webp)$/;
const UPLOADED_PICTURE = /^\/uploads\/([^/]+)$/;
const fileName = (v, fallback) => String(v || "").replace(/[^\w ()'-]/g, "").replace(/\s+/g, " ").trim().slice(0, 60) || fallback;
const enc = rel => "/content/" + encodeURI(rel);
const configFile = (dir, url) => path.join(dir, crypto.createHash("sha256").update(url).digest("hex") + ".json");
const yaml = v => JSON.stringify(String(v)); // a double-quoted scalar is valid YAML

// One campaign folder from an authoring game. Answers { templateVersion, maps, sheets, tokens } (counts) or throws.
// base: the game's pinned copy; gameDir: its folder (map-uploads/, map-configs/, map-names.json, uploads/); target: the
// campaign folder in the library; expectVersion: the templateVersion the game was pinned to (a later save from another
// authoring game is not overwritten). drawings(folder, addressOf): writes the rooms being drawn into the folder; without it the
// base's own are kept as they are.
// names and setup(url): the map names and the text of a room setup, when they are not files of gameDir. aside(staging, version): where the
// earlier version is put while it is not sure that this one stays; whoever gives it takes it away.
// things: what the DM did by hand with the things on the maps (content/map-things.json): { added: [{ map: its address in the game,
// kind, ref, col, row, hidden }], removed: [{ map: its name, kind, ref, col, row }] of the campaign's own }.
function exportCampaign({ base, gameDir, target, state: game, expectVersion, startedAs, drawings, names: given, setup, aside, things }) {
  // state null: a session that was never at the table has no game. What its campaign starts a game with stays as the base has it.
  const state = game || {};
  const current = readManifest(target);
  if (current.templateVersion !== expectVersion)
    throw Object.assign(new Error("The campaign was saved from another session since this one started (version " + current.templateVersion + "). Start a new Create session from it to edit it again."), { code: "TEMPLATE_CHANGED" });
  const staging = target + ".save-" + crypto.randomBytes(4).toString("hex");
  copyPack(base, staging);
  try {
    require("./campaign-heroes.js").carryOver(target, staging); // ready-made heroes added from the Character Builder meanwhile stay
    const urls = new Map(); // a game address -> its address in the campaign
    // maps
    let names = given || {};
    if (!given) try { names = JSON.parse(fs.readFileSync(path.join(gameDir, "map-names.json"), "utf8")) || {}; } catch {}
    const lairs = path.join(staging, "Lairs", "images");
    fs.mkdirSync(lairs, { recursive: true });
    const taken = new Set(fs.readdirSync(lairs).map(f => f.replace(/ map\.\w+$/i, "").toLowerCase()));
    let maps = 0;
    for (const f of listFiles(path.join(gameDir, "map-uploads")).filter(f => UPLOADED_MAP.test(f)).sort()) {
      const [, stem, ext] = f.match(UPLOADED_MAP);
      let name = fileName(typeof names[f] === "string" ? names[f] : stem, "Map");
      for (let i = 2; taken.has(name.toLowerCase()); i++) name = fileName(stem, "Map").slice(0, 55) + " " + i;
      taken.add(name.toLowerCase());
      const rel = "Lairs/images/" + name + " map." + ext;
      fs.copyFileSync(path.join(gameDir, "map-uploads", f), path.join(staging, ...rel.split("/")));
      urls.set("/map-uploads/" + encodeURIComponent(f), enc(rel));
      maps++;
    }
    // map setups: the base's own maps keep their address; uploaded ones take their new one
    const configsOut = path.join(staging, "content", "map-configs");
    fs.mkdirSync(configsOut, { recursive: true });
    const baseMaps = listFiles(path.join(base, "Lairs", "images")).filter(f => / map\.(png|jpe?g|webp|gif)$/i.test(f)).map(f => enc("Lairs/images/" + f));
    for (const url of [...baseMaps, ...urls.keys()]) {
      let raw;
      try { raw = setup ? setup(url) : fs.readFileSync(configFile(path.join(gameDir, "map-configs"), url), "utf8"); } catch { continue; }
      if (raw === null) continue;
      const to = urls.get(url) || url, env = JSON.parse(raw);
      env.map = to;
      const checked = MapConfiguration.validateEnvelope(env, to);
      fs.writeFileSync(path.join(configsOut, MapConfiguration.campaignFilename(to)), JSON.stringify(checked, null, 2) + "\n");
    }
    if (drawings) drawings(staging, url => urls.get(url) || (baseMaps.includes(url) ? url : null));
    // pictures from the table's uploads, copied next to the character that uses them
    const picture = (url, folder, name) => {
      const m = typeof url === "string" && url.match(UPLOADED_PICTURE);
      if (!m) return url;
      if (urls.has(url)) return urls.get(url);
      let file; try { file = decodeURIComponent(m[1]); } catch { return null; }
      const src = path.join(gameDir, "uploads", path.basename(file)), ext = (file.match(/\.(png|jpe?g|webp|gif)$/i) || [])[1];
      if (!ext || !fs.existsSync(src)) return null;
      const rel = folder + "/images/" + fileName(name, "Token") + " token." + ext.toLowerCase();
      fs.mkdirSync(path.join(staging, folder, "images"), { recursive: true });
      fs.copyFileSync(src, path.join(staging, ...rel.split("/")));
      urls.set(url, enc(rel));
      return enc(rel);
    };
    const room = u => (typeof u === "string" ? urls.get(u) || u : u);
    // what the base's own game-start.json brought, so the sheets and pins it gave come back as they were written
    let baseStart = {}; try { const v = JSON.parse(fs.readFileSync(path.join(base, "content", "game-start.json"), "utf8")); if (record(v)) baseStart = v; } catch {}
    const baseSheets = new Map((Array.isArray(baseStart.sheets) ? baseStart.sheets : []).filter(s => record(s) && typeof s.id === "string").map(s => [s.id, s]));
    // monsters and NPCs: their sheets start every new game; each gets a note unless the base has one of that name
    const sheets = [];
    for (const sh of (state.sheets || []).filter(s => s && (s.role === "monster" || s.role === "npc") && !s.companionOf)) {
      const folder = sh.role === "monster" ? "Monsters" : "NPCs", name = fileName(sh.name, sh.role === "monster" ? "Monster" : "NPC");
      const token = picture(sh.token, folder, name);
      const out = { ...sh, room: room(sh.room) };
      if (token) out.token = token; else delete out.token;
      delete out.owner; delete out.rev;
      const was = baseSheets.get(sh.id);
      sheets.push(was ? withoutFilledIn(out, was) : out);
      const note = path.join(staging, folder, name + ".md");
      if (!was && !fs.existsSync(note)) { // a sheet the campaign brought has its notes where the campaign keeps them
        fs.mkdirSync(path.dirname(note), { recursive: true });
        const lines = ["---", "type: " + yaml(sh.role === "monster" ? "monster" : "npc")];
        for (const k of ["ac", "hp", "level"]) if (Number.isFinite(sh[k])) lines.push(k + ": " + sh[k]);
        lines.push("---", "# " + name, "", sh.notes ? String(sh.notes).slice(0, 4000) : "");
        fs.writeFileSync(note, lines.join("\n") + "\n");
      }
    }
    // encounters: what the DM placed on the maps (never a hero's token)
    const exported = new Set(sheets.map(s => s.id)), tokens = [];
    // the monsters the campaign brought in view (a guardian standing in its hall) stay in view while they still are; every other
    // monster starts hidden in a new game, whatever it was in the Create session (where no player looks)
    const inView = (Array.isArray(baseStart.tokens) ? baseStart.tokens : []).filter(t => record(t) && t.kind !== "npc" && t.hidden === false).map(t => t.name + "\n" + t.map + "\n" + t.url);
    for (const t of (state.tokens || []).filter(t => t && t.kind !== "player" && (!t.sheetId || exported.has(t.sheetId)))) {
      const url = picture(t.url, t.kind === "npc" ? "NPCs" : "Monsters", t.name);
      if (!url) continue;
      const out = { name: t.name, kind: t.kind, url, map: room(t.map), x: t.x, y: t.y, size: t.size, hidden: true };
      if (t.kind === "npc") out.hidden = t.hidden !== false;
      else if (t.hidden === false) { const i = inView.indexOf(t.name + "\n" + t.map + "\n" + t.url); if (i >= 0) { inView.splice(i, 1); out.hidden = false; } }
      for (const k of ["hp", "hpMax", "ac"]) if (Number.isFinite(t[k])) out[k] = t[k];
      if (t.sheetId) out.sheetId = t.sheetId;
      // what a start token says of when it is in the game (server.js seedTokens reads them back)
      if (t.story && out.hidden) out.hidden = "story";
      if (Array.isArray(t.heroes)) out.heroes = t.heroes;
      if (typeof t.fades === "string" && t.fades) out.fades = t.fades;
      tokens.push(out);
    }
    // the notes the DM pinned on the maps (state.pins: map address -> its pins), in the order of the base's maps first
    const pins = [], pinMaps = Object.keys(record(state.pins) ? state.pins : {});
    const order = [...new Set((Array.isArray(baseStart.pins) ? baseStart.pins : []).map(p => record(p) && p.map))];
    pinMaps.sort((a, b) => (order.includes(a) ? order.indexOf(a) : order.length) - (order.includes(b) ? order.indexOf(b) : order.length));
    for (const url of pinMaps) for (const p of Array.isArray(state.pins[url]) ? state.pins[url] : []) if (record(p)) pins.push({ map: room(url), x: p.x, y: p.y, shown: p.shown === true, title: p.title, note: typeof p.note === "string" ? p.note : "" });
    const custom = Array.isArray(state.customContent) && !state.customContent.length && baseStart.customContent === undefined ? null : state.customContent;
    const start = { ...baseStart, version: 1, sheets, tokens, ...(pins.length || baseStart.pins !== undefined ? { pins } : {}), ...(custom ? { customContent: custom } : {}) };
    if (!custom) delete start.customContent;
    if (game) {
      fs.mkdirSync(path.join(staging, "content"), { recursive: true });
      fs.writeFileSync(path.join(staging, "content", "game-start.json"), JSON.stringify(start, null, 2) + "\n");
    }
    // the things the DM put on the maps by hand, and without those of the campaign the DM took away; the rest of the file is kept
    if (things && (things.added.length || things.removed.length)) {
      const file = path.join(staging, "content", "map-things.json");
      let had = { version: 1 }; try { had = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { if (e.code !== "ENOENT") had = null; }
      if (record(had) && had.version === 1) { // a file that cannot be read is left as it is
        const on = record(had.maps) ? { ...had.maps } : {}, nameOf = url => decodeURI(room(url)).replace(/^.*\//, "").replace(/ map\.\w+$/i, "");
        for (const d of things.removed) if (Array.isArray(on[d.map])) on[d.map] = on[d.map].filter(e => !(record(e) && typeof e[d.kind] === "string" && e[d.kind].trim() === d.ref && e.col === d.col && e.row === d.row));
        for (const t of things.added) { const name = nameOf(t.map); on[name] = [...(Array.isArray(on[name]) ? on[name] : []), { [t.kind]: t.ref, col: t.col, row: t.row, ...(t.hidden ? { hidden: true } : {}) }]; }
        for (const k of Object.keys(on)) if (Array.isArray(on[k]) && !on[k].length) delete on[k];
        fs.writeFileSync(file, JSON.stringify({ ...had, maps: on }, null, 2) + "\n");
      }
    }
    // the manifest: the session's (the Creator edits it), with the library's id and the next version
    // what the Campaign Creator changed (title, description, features, colours, handout notes...) is in the session's own campaign.json
    let own = {}; try { own = readManifest(base).raw; } catch {}
    const manifest = { ...current.raw, ...own, id: current.raw.id, createdAt: current.raw.createdAt, schemaVersion: Number.isSafeInteger(current.raw.schemaVersion) ? current.raw.schemaVersion : 1, templateVersion: expectVersion + 1, status: "published", updatedAt: new Date().toISOString() };
    // a campaign renamed in the library since this session was started (startedAs: its title then) keeps its new title, unless the
    // session was given a title of its own
    if (startedAs && own.title === startedAs && current.raw.title !== startedAs) {
      manifest.title = current.raw.title;
      const home = path.join(staging, "00 Campaign Home.md");
      try { const note = fs.readFileSync(home, "utf8"), old = "# " + startedAs + "\n"; if (note.startsWith(old)) fs.writeFileSync(home, "# " + manifest.title + "\n" + note.slice(old.length)); } catch (e) { if (e.code !== "ENOENT") throw e; }
    }
    CampaignManifest.normalizeManifest(manifest);
    fs.writeFileSync(path.join(staging, "campaign.json"), JSON.stringify(manifest, null, 2) + "\n");
    // in its place in one step; the previous version is removed (games keep their own pinned copies)
    const old = aside ? aside(staging, manifest.templateVersion) : target + ".old-" + crypto.randomBytes(4).toString("hex");
    fs.renameSync(target, old);
    try { fs.renameSync(staging, target); } catch (e) { fs.renameSync(old, target); throw e; }
    if (!aside) fs.rmSync(old, { recursive: true, force: true });
    const count = v => (Array.isArray(v) ? v.length : 0);
    return { templateVersion: manifest.templateVersion, maps, sheets: game ? sheets.length : count(baseStart.sheets), tokens: game ? tokens.length : count(baseStart.tokens) };
  } catch (e) { fs.rmSync(staging, { recursive: true, force: true }); throw e; }
}
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
// A value a game fills in where nothing was written: "", 0, false, an empty list, or a record of only such values.
const filledIn = v => v === "" || v === 0 || v === false || (Array.isArray(v) && !v.length) || (record(v) && Object.values(v).every(filledIn));
// A sheet as the game holds it, without what the game only filled in where the campaign's own sheet had nothing written.
function withoutFilledIn(v, was) {
  if (!record(v) || !record(was)) return v;
  const out = {};
  for (const [k, x] of Object.entries(v)) { if (!(k in was) && filledIn(x)) continue; out[k] = record(x) && record(was[k]) ? withoutFilledIn(x, was[k]) : x; }
  return out;
}
function readManifest(dir) {
  const raw = JSON.parse(fs.readFileSync(path.join(dir, "campaign.json"), "utf8"));
  CampaignManifest.normalizeManifest(raw);
  return { raw, templateVersion: Number.isSafeInteger(raw.templateVersion) ? raw.templateVersion : 0 };
}
function listFiles(dir) { try { return fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isFile()).map(d => d.name); } catch { return []; } }
module.exports = { exportCampaign };
