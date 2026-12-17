"use strict";
// Save to library (docs/dm-dashboard.md): an authoring game becomes a campaign template in the library.
// The authoring game's pinned copy of the campaign is the base; to it are added what the game made: its uploaded maps (as
// Lairs/images/<name> map.<ext>), every map setup it saved (content/map-configs/<slug>.json, the map address rewritten), its
// monster and NPC sheets, the tokens it placed on maps (the encounters) and its table rules-catalog entries (all three in
// content/game-start.json, which a new game starts from), a note for each monster and NPC, and the pictures they use.
// What is never written: keys, join codes, chat, exploration, initiative, combat progress or anything else of the live game.
// Everything of the base the builder cannot edit (handouts, notes, unknown campaign.json fields) is kept as it was.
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
// authoring game is not overwritten).
function exportCampaign({ base, gameDir, target, state, expectVersion, startedAs }) {
  const current = readManifest(target);
  if (current.templateVersion !== expectVersion)
    throw Object.assign(new Error("The campaign was saved from another session since this one started (version " + current.templateVersion + "). Start a new Create session from it to edit it again."), { code: "TEMPLATE_CHANGED" });
  const staging = target + ".save-" + crypto.randomBytes(4).toString("hex");
  copyPack(base, staging);
  try {
    const urls = new Map(); // a game address -> its address in the campaign
    // maps
    let names = {};
    try { names = JSON.parse(fs.readFileSync(path.join(gameDir, "map-names.json"), "utf8")) || {}; } catch {}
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
      try { raw = fs.readFileSync(configFile(path.join(gameDir, "map-configs"), url), "utf8"); } catch { continue; }
      const to = urls.get(url) || url, env = JSON.parse(raw);
      env.map = to;
      const checked = MapConfiguration.validateEnvelope(env, to);
      fs.writeFileSync(path.join(configsOut, MapConfiguration.campaignFilename(to)), JSON.stringify(checked, null, 2) + "\n");
    }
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
    // monsters and NPCs: their sheets start every new game; each gets a note unless the base has one of that name
    const sheets = [];
    for (const sh of (state.sheets || []).filter(s => s && (s.role === "monster" || s.role === "npc") && !s.companionOf)) {
      const folder = sh.role === "monster" ? "Monsters" : "NPCs", name = fileName(sh.name, sh.role === "monster" ? "Monster" : "NPC");
      const token = picture(sh.token, folder, name);
      const out = { ...sh, room: room(sh.room) };
      if (token) out.token = token; else delete out.token;
      delete out.owner; delete out.rev;
      sheets.push(out);
      const note = path.join(staging, folder, name + ".md");
      if (!fs.existsSync(note)) {
        fs.mkdirSync(path.dirname(note), { recursive: true });
        const lines = ["---", "type: " + yaml(sh.role === "monster" ? "monster" : "npc")];
        for (const k of ["ac", "hp", "level"]) if (Number.isFinite(sh[k])) lines.push(k + ": " + sh[k]);
        lines.push("---", "# " + name, "", sh.notes ? String(sh.notes).slice(0, 4000) : "");
        fs.writeFileSync(note, lines.join("\n") + "\n");
      }
    }
    // encounters: what the DM placed on the maps (never a hero's token)
    const exported = new Set(sheets.map(s => s.id)), tokens = [];
    for (const t of (state.tokens || []).filter(t => t && t.kind !== "player" && (!t.sheetId || exported.has(t.sheetId)))) {
      const url = picture(t.url, t.kind === "npc" ? "NPCs" : "Monsters", t.name);
      if (!url) continue;
      const out = { name: t.name, kind: t.kind, url, map: room(t.map), x: t.x, y: t.y, size: t.size, hidden: t.kind === "npc" ? t.hidden !== false : true }; // monsters start hidden in every new game
      for (const k of ["hp", "hpMax", "ac"]) if (Number.isFinite(t[k])) out[k] = t[k];
      if (t.sheetId) out.sheetId = t.sheetId;
      tokens.push(out);
    }
    const start = { version: 1, sheets, tokens, ...(state.customContent ? { customContent: state.customContent } : {}) };
    fs.mkdirSync(path.join(staging, "content"), { recursive: true });
    fs.writeFileSync(path.join(staging, "content", "game-start.json"), JSON.stringify(start, null, 2) + "\n");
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
    const old = target + ".old-" + crypto.randomBytes(4).toString("hex");
    fs.renameSync(target, old);
    try { fs.renameSync(staging, target); } catch (e) { fs.renameSync(old, target); throw e; }
    fs.rmSync(old, { recursive: true, force: true });
    return { templateVersion: manifest.templateVersion, maps, sheets: sheets.length, tokens: tokens.length };
  } catch (e) { fs.rmSync(staging, { recursive: true, force: true }); throw e; }
}
function readManifest(dir) {
  const raw = JSON.parse(fs.readFileSync(path.join(dir, "campaign.json"), "utf8"));
  CampaignManifest.normalizeManifest(raw);
  return { raw, templateVersion: Number.isSafeInteger(raw.templateVersion) ? raw.templateVersion : 0 };
}
function listFiles(dir) { try { return fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isFile()).map(d => d.name); } catch { return []; } }
module.exports = { exportCampaign };
