"use strict";
// The campaign library and the game instances of one server (docs/dm-dashboard.md).
//
// A campaign is a template: a campaign pack in the layout the tabletop reads (docs/campaign-framework.md), never changed by
// play. A game is one group's run of a campaign: its own id, join code, DM key, saved state and a pinned copy of the campaign
// as it was when the game started, so a later template update never changes a game already running.
//
//   <data>/campaigns/prebuilt/<id>/   packs installed into the data volume (read as templates)
//   <data>/campaigns/custom/<id>/     packs made with Create (the campaign builder)
//   <content>                         the deployment's own pack (CONTENT_DIR): listed as a prebuilt campaign
//   <data>/games/<game-id>/game.json  a game's record; its state, uploads, map setups and backups beside it,
//                                     and campaign/ (the pinned copy of the template)
//   <data>/games/active.json          which game the server is running
//
// The game that existed before game instances (state.json and the folders at the root of the data folder) is the root game:
// its record is <data>/games/main/game.json with layout "root", its files stay exactly where they were and it reads the
// deployment's pack live, as it always did. Nothing is moved, so an older server version still opens it unchanged.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const CampaignManifest = require("./campaign-manifest.js");
const CampaignTheme = require("./campaign-theme.js");

const ROOT_ID = "main";
const GAME_ID = /^(main|g-[a-z0-9]{10})$/;
const CAMPAIGN_ID = /^[a-z0-9][a-z0-9-]{0,79}$/;
const KINDS = ["prebuilt", "custom"];
const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O or 1/I: read aloud at the table
const CODE = /^[A-HJ-NP-Z2-9]{6}$/;
const RECORD_BYTES = 65536;
const SCHEMA_VERSION = 1; // the campaign pack layout this server reads (campaign.json schemaVersion; none means 1)

const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
// A campaign's colours, read by engine/campaign-theme.js (content/theme.json, else campaign.json "theme"). A theme that
// cannot be used is left out here (the default palette); the server reports it when it binds the game.
function themeOf(dir) { try { return CampaignTheme.loadTheme(dir); } catch { return null; } }
const text = (v, n) => String(v ?? "").replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, n);
const slug = v => String(v || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
const sha256 = v => crypto.createHash("sha256").update(String(v)).digest("hex");
const isoNow = () => new Date().toISOString();

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + "." + crypto.randomBytes(4).toString("hex") + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + "\n", { flag: "wx" });
  for (let tries = 0; ; tries++) {
    try { return fs.renameSync(tmp, file); }
    catch (e) { if (tries >= 20 || !["EPERM", "EBUSY", "EACCES"].includes(e.code)) { try { fs.unlinkSync(tmp); } catch {} throw e; } }
  }
}
function readJson(file) {
  const raw = fs.readFileSync(file);
  if (raw.length > RECORD_BYTES) throw new RangeError("file too large");
  return JSON.parse(raw.toString("utf8"));
}
// Every regular file under a folder (dot entries and links left out), as relative paths with "/".
function walk(root, rel = "", out = []) {
  let entries = [];
  try { entries = fs.readdirSync(path.join(root, rel), { withFileTypes: true }); } catch { return out; }
  for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (e.name.startsWith(".")) continue;
    const r = rel ? rel + "/" + e.name : e.name;
    if (e.isDirectory()) walk(root, r, out);
    else if (e.isFile()) out.push(r);
  }
  return out;
}
// What a pack holds, as one hash of its file names and contents, in a fixed order (times do not count): two packs with the
// same fingerprint are the same content.
function fingerprint(dir) {
  const h = crypto.createHash("sha256");
  for (const rel of walk(dir)) {
    let bytes; try { bytes = fs.readFileSync(path.join(dir, ...rel.split("/"))); } catch { continue; }
    h.update(rel + "\0" + bytes.length + "\0"); h.update(bytes); h.update("\n");
  }
  return h.digest("hex").slice(0, 32);
}
// A copy of a pack, made beside the target and put in its place in one step. Dot entries and links are not copied.
function copyPack(from, to) {
  const tmp = to + ".copy-" + crypto.randomBytes(4).toString("hex");
  fs.mkdirSync(tmp, { recursive: true });
  try {
    for (const rel of walk(from)) {
      const dst = path.join(tmp, ...rel.split("/"));
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(path.join(from, ...rel.split("/")), dst);
    }
    fs.renameSync(tmp, to);
  } catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); throw e; }
}

function create({ dataDir, contentDir, packsDir = "", title = "Diabolic VTT", warn = () => {} }) {
  const DATA = path.resolve(dataDir), CONTENT = path.resolve(contentDir), PACKS = packsDir ? path.resolve(packsDir) : "";
  const GAMES = path.join(DATA, "games"), CAMPAIGNS = path.join(DATA, "campaigns"), ACTIVE = path.join(GAMES, "active.json");
  const warned = new Set(), warnOnce = m => { if (!warned.has(m)) { warned.add(m); warn(m); } };

  // ---------- campaigns ----------
  function manifestOf(dir, where) {
    try { return CampaignManifest.loadManifest(dir); }
    catch (e) { warnOnce("The campaign at " + where + " has a campaign.json that cannot be used: " + e.message); return undefined; }
  }
  // Extra fields of campaign.json the manifest loader does not keep: description and templateVersion.
  function extrasOf(dir) {
    try { const raw = readJson(path.join(dir, "campaign.json")); return record(raw) ? raw : {}; } catch { return {}; }
  }
  function entry(kind, source, dir, fallbackId, fallbackTitle) {
    const m = manifestOf(dir, source === "deployment" ? (dir === CONTENT ? "CONTENT_DIR" : "CONTENT_PACKS_DIR/" + path.basename(dir)) : kind + "/" + fallbackId);
    if (m === undefined && source !== "deployment") return null; // a library pack must have a usable campaign.json
    const x = extrasOf(dir), id = m ? m.id : fallbackId;
    if (!CAMPAIGN_ID.test(id)) return null;
    const version = Number.isSafeInteger(x.templateVersion) && x.templateVersion >= 0 ? x.templateVersion : null;
    const schemaVersion = Number.isSafeInteger(x.schemaVersion) && x.schemaVersion >= 1 ? x.schemaVersion : 1;
    if (schemaVersion > SCHEMA_VERSION) { warnOnce("The campaign " + id + " needs a newer Diabolic VTT (pack schema " + schemaVersion + "): it is not listed."); return null; }
    // Source-qualified references: the deployment's mounted pack is mounted/<id>, a library pack prebuilt/<id> or custom/<id>,
    // so the same id in two places is two entries, each shown with its source. Only a custom campaign can be a draft.
    const status = kind === "custom" && x.status === "draft" ? "draft" : "published";
    return { ref: (source === "deployment" ? "mounted" : kind) + "/" + id, id, kind, source, title: m ? m.title : fallbackTitle, description: text(x.description, 500),
      schemaVersion, templateVersion: version, status, features: m ? { ...m.features } : null, theme: themeOf(dir), dir };
  }
  function campaigns() {
    const out = [], seen = new Set();
    // the deployment's pack: listed whenever the content folder exists, with or without campaign.json
    if (fs.existsSync(CONTENT) && fs.statSync(CONTENT).isDirectory()) {
      const e = entry("prebuilt", "deployment", CONTENT, slug(title) || "campaign", text(title, 120) || "Campaign");
      if (e) { out.push(e); seen.add(e.ref); }
    }
    // CONTENT_PACKS_DIR: a folder of campaign packs, each a subfolder (a deployment that mounts several); each is listed like the
    // deployment's own pack and read-only. Their id is the pack's campaign.json id, else the folder's name; a title without
    // campaign.json is the folder's name in words.
    if (PACKS) {
      let dirs = []; try { dirs = fs.readdirSync(PACKS, { withFileTypes: true }).filter(d => d.isDirectory() && !d.name.startsWith(".")).map(d => d.name).sort(); } catch {}
      for (const name of dirs) {
        const words = name.replace(/[-_]+/g, " ").replace(/\b[a-z]/g, c => c.toUpperCase());
        const e = entry("prebuilt", "deployment", path.join(PACKS, name), slug(name), text(words, 120) || name);
        if (e && !seen.has(e.ref)) { out.push(e); seen.add(e.ref); }
      }
    }
    for (const kind of KINDS) {
      recoverPublish(path.join(CAMPAIGNS, kind));
      let names = [];
      try { names = fs.readdirSync(path.join(CAMPAIGNS, kind), { withFileTypes: true }).filter(d => d.isDirectory() && CAMPAIGN_ID.test(d.name)).map(d => d.name).sort(); } catch {}
      for (const name of names) {
        const e = entry(kind, "library", path.join(CAMPAIGNS, kind, name), name, name);
        if (!e) continue;
        if (e.id !== name) { warnOnce("The campaign folder " + kind + "/" + name + " says its id is " + e.id + ": it is listed under its folder name only when they match."); continue; }
        seen.add(e.ref); out.push(e);
      }
    }
    return out;
  }
  const campaign = ref => campaigns().find(c => c.ref === ref) || null;
  // A Save to library that stopped half way (the server stopped between its two renames) is finished or undone here: a
  // folder whose place is empty gets its previous version back; a previous version left beside a complete folder is removed;
  // an unfinished new version is removed. The library is never left without the campaign.
  function recoverPublish(dir) {
    let names = [];
    try { names = fs.readdirSync(dir); } catch { return; }
    for (const n of names) {
      const old = n.match(/^([a-z0-9][a-z0-9-]{0,79})\.old-[0-9a-f]{8}$/), staging = /^[a-z0-9][a-z0-9-]{0,79}\.(save|new)-[0-9a-f]{8}$/.test(n);
      try {
        if (old && !fs.existsSync(path.join(dir, old[1]))) { fs.renameSync(path.join(dir, n), path.join(dir, old[1])); warnOnce("Campaign " + old[1] + ": an interrupted save was undone."); }
        else if (old || staging) fs.rmSync(path.join(dir, n), { recursive: true, force: true });
      } catch (e) { warnOnce("Campaign folder " + n + " could not be tidied: " + e.message); }
    }
  }
  // A new custom campaign: a pack with campaign.json and the folders the tabletop reads, templateVersion 0 until first saved.
  function createCustomCampaign({ title: t, description = "", ruleset, features, theme, visionAtStart }) {
    const name = text(t, 120);
    if (!name) throw new TypeError("A campaign needs a title.");
    const base = slug(name) || "campaign";
    let id = base;
    const used = new Set(campaigns().map(c => c.id));
    for (let i = 2; fs.existsSync(path.join(CAMPAIGNS, "custom", id)) || used.has(id); i++) id = (base.slice(0, 74) + "-" + i);
    const dir = path.join(CAMPAIGNS, "custom", id);
    const tmp = dir + ".new-" + crypto.randomBytes(4).toString("hex");
    for (const sub of ["Lairs/images", "Monsters/images", "NPCs/images", "Handouts", "content/map-configs"]) fs.mkdirSync(path.join(tmp, ...sub.split("/")), { recursive: true });
    const manifest = { version: 1, ruleset: "5e-2014", id, title: name, description: text(description, 500), schemaVersion: SCHEMA_VERSION, templateVersion: 0, status: "draft", createdAt: isoNow(), updatedAt: isoNow(),
      features: { dynamicLighting: true, individualFog: true, interactiveDoors: true, dynamicScaling: true, splitParty: true } };
    // the Campaign Creator's wizard: ruleset, feature switches and colours, checked as the manifest and the theme are everywhere
    if (ruleset !== undefined && ruleset !== "5e-2014") throw new TypeError('The ruleset must be "5e-2014".');
    if (features !== undefined) {
      if (!record(features)) throw new TypeError("The features must be a list of switches.");
      for (const [k, v] of Object.entries(features)) { if (!CampaignManifest.FEATURES.includes(k) || typeof v !== "boolean") throw new TypeError("Invalid campaign feature: " + text(k, 40)); manifest.features[k] = v; }
    }
    if (visionAtStart === true) manifest.visionAtStart = true;
    if (theme !== undefined && theme !== null) { const t2 = CampaignTheme.normalizeTheme({ version: 1, name: theme.name, colors: theme.colors }); if (Object.keys(t2.colors).length) manifest.theme = t2; }
    CampaignManifest.normalizeManifest(manifest);
    writeJson(path.join(tmp, "campaign.json"), manifest);
    fs.writeFileSync(path.join(tmp, "00 Campaign Home.md"), "# " + name + "\n\n" + (manifest.description || "") + "\n");
    fs.mkdirSync(path.dirname(dir), { recursive: true });
    fs.renameSync(tmp, dir);
    return campaign("custom/" + id);
  }

  // ---------- games ----------
  const gameFolder = id => path.join(GAMES, id);
  const recordFile = id => path.join(gameFolder(id), "game.json");
  function cleanRecord(raw, id) {
    if (!record(raw) || raw.version !== 1 || raw.id !== id) throw new TypeError("not a game record");
    const c = record(raw.campaign) ? raw.campaign : {};
    return { version: 1, id, name: text(raw.name, 80) || "Game", layout: id === ROOT_ID ? "root" : "folder", mode: raw.mode === "authoring" ? "authoring" : "play",
      campaign: { ref: text(c.ref, 100), title: text(c.title, 120), schemaVersion: Number.isSafeInteger(c.schemaVersion) ? c.schemaVersion : 1, templateVersion: Number.isSafeInteger(c.templateVersion) ? c.templateVersion : null, fingerprint: text(c.fingerprint, 64) || null },
      joinCode: CODE.test(raw.joinCode) ? raw.joinCode : null, dmKeyHash: /^[0-9a-f]{64}$/.test(raw.dmKeyHash) ? raw.dmKeyHash : null,
      createdAt: text(raw.createdAt, 40) || null, lastPlayedAt: text(raw.lastPlayedAt, 40) || null };
  }
  function readRecord(id) {
    if (!GAME_ID.test(id)) return null;
    try { return cleanRecord(readJson(recordFile(id)), id); }
    catch (e) { if (e.code !== "ENOENT") warnOnce("The game record " + id + " cannot be read and is left out: " + e.message); return null; }
  }
  const saveRecord = r => writeJson(recordFile(r.id), r);
  const newCode = () => { const taken = new Set(games().map(g => g.joinCode)); for (;;) { let c = ""; for (let i = 0; i < 6; i++) c += CODE_LETTERS[crypto.randomInt(CODE_LETTERS.length)]; if (!taken.has(c)) return c; } };
  const newId = () => { for (;;) { const id = "g-" + crypto.randomBytes(5).toString("hex"); if (!fs.existsSync(gameFolder(id))) return id; } };
  const newKey = () => crypto.randomBytes(18).toString("base64url");
  // The root game's record, made the first time something asks for it: the game at the root of the data folder, on the
  // deployment's pack read live. Nothing of the game itself is touched.
  function rootGame() {
    const have = readRecord(ROOT_ID);
    if (have) return have;
    const deployment = campaigns().find(c => c.source === "deployment" && c.dir === CONTENT);
    let started = null;
    try { started = fs.statSync(path.join(DATA, "state.json")).birthtime.toISOString(); } catch {}
    const r = { version: 1, id: ROOT_ID, name: text(title, 80) || "Game", layout: "root", mode: "play",
      campaign: { ref: deployment ? deployment.ref : "", title: deployment ? deployment.title : text(title, 120), templateVersion: null, fingerprint: "live" },
      joinCode: null, dmKeyHash: null, createdAt: started || isoNow(), lastPlayedAt: null };
    r.joinCode = newCode();
    saveRecord(r);
    return readRecord(ROOT_ID) || r;
  }
  function games() {
    let names = [];
    try { names = fs.readdirSync(GAMES, { withFileTypes: true }).filter(d => d.isDirectory() && GAME_ID.test(d.name)).map(d => d.name); } catch {}
    return names.map(readRecord).filter(Boolean).sort((a, b) => String(b.lastPlayedAt || b.createdAt).localeCompare(String(a.lastPlayedAt || a.createdAt)));
  }
  const game = id => (typeof id === "string" && GAME_ID.test(id) ? (id === ROOT_ID ? rootGame() : readRecord(id)) : null);
  // Where a game's files are: its folder (the data root for the root game) and the pack it reads.
  const gameDir = r => (r.layout === "root" ? DATA : gameFolder(r.id));
  const packDir = r => (r.layout === "root" ? CONTENT : path.join(gameFolder(r.id), "campaign"));
  // The game the server runs: the one active.json names, else the root game. Read without writing anything, so a server that
  // never uses the dashboard keeps the data folder exactly as it was.
  function activeId() {
    try { const a = readJson(ACTIVE); if (record(a) && typeof a.id === "string" && a.id !== ROOT_ID && readRecord(a.id)) return a.id; } catch {}
    return ROOT_ID;
  }
  function setActive(id) { writeJson(ACTIVE, { id, at: isoNow() }); }
  // A new game of a campaign: a pinned copy of the template, a join code and a DM key (answered once, only its hash is kept).
  function createGame({ campaignRef, name, mode = "play" }) {
    const c = campaign(campaignRef);
    if (!c) throw new RangeError("There is no campaign " + campaignRef + ".");
    const id = newId(), dir = gameFolder(id), dmKey = newKey();
    const tmp = path.join(GAMES, ".new-" + id);
    fs.mkdirSync(tmp, { recursive: true });
    try {
      // the copy must be one version of the template: a template that changed while it was copied is copied again, once
      let pinned;
      for (let tries = 0; ; tries++) {
        fs.rmSync(path.join(tmp, "campaign"), { recursive: true, force: true });
        copyPack(c.dir, path.join(tmp, "campaign"));
        pinned = fingerprint(path.join(tmp, "campaign"));
        if (pinned === fingerprint(c.dir)) break;
        if (tries >= 1) throw new Error("The campaign changed while it was being copied. Try again.");
      }
      const r = { version: 1, id, name: text(name, 80) || c.title, layout: "folder", mode: mode === "authoring" ? "authoring" : "play",
        campaign: { ref: c.ref, title: c.title, schemaVersion: c.schemaVersion, templateVersion: c.templateVersion, fingerprint: pinned },
        joinCode: newCode(), dmKeyHash: sha256(dmKey), createdAt: isoNow(), lastPlayedAt: null };
      writeJson(path.join(tmp, "game.json"), r);
      fs.renameSync(tmp, dir);
      return { game: readRecord(id), dmKey };
    } catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); throw e; }
  }
  // A game's DM key: true when it is the one given at the start (constant time). A game without one (the root game) has none to match.
  function dmKeyMatches(r, key) {
    if (!r || !r.dmKeyHash || typeof key !== "string" || !key) return false;
    return crypto.timingSafeEqual(Buffer.from(sha256(key), "hex"), Buffer.from(r.dmKeyHash, "hex"));
  }
  // A new DM key for a game (the root game gets its first one this way); answered once.
  function newDmKey(id) { const r = game(id); if (!r) throw new RangeError("There is no game " + id + "."); const dmKey = newKey(); r.dmKeyHash = sha256(dmKey); saveRecord(r); return dmKey; }
  // After Save to library: the authoring game now stands for the version it saved.
  function repin(id, templateVersion) { const r = game(id); if (r) { r.campaign.templateVersion = templateVersion; saveRecord(r); } return r; }
  function touch(id) { const r = game(id); if (r) { r.lastPlayedAt = isoNow(); saveRecord(r); } return r; }
  function rename(id, name) { const r = game(id); if (!r) return null; r.name = text(name, 80) || r.name; saveRecord(r); return r; }
  const byCode = code => { const c = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); return CODE.test(c) ? games().find(g => g.joinCode === c) || null : null; };

  return { ROOT_ID, campaigns, campaign, createCustomCampaign, games, game, rootGame, gameDir, contentDir: packDir, activeId, setActive,
    createGame, dmKeyMatches, newDmKey, repin, touch, rename, byCode, fingerprint: dir => fingerprint(dir), campaignsDir: CAMPAIGNS, gamesDir: GAMES };
}
// What a screen may be told of a game (never the DM key's hash or a folder).
function publicGame(r, { withCode = false } = {}) {
  return { id: r.id, name: r.name, mode: r.mode, campaign: { ref: r.campaign.ref, title: r.campaign.title, schemaVersion: r.campaign.schemaVersion, templateVersion: r.campaign.templateVersion, fingerprint: r.campaign.fingerprint },
    createdAt: r.createdAt, lastPlayedAt: r.lastPlayedAt, protected: !!r.dmKeyHash, ...(withCode ? { joinCode: r.joinCode } : {}) };
}
function publicCampaign(c) {
  return { ref: c.ref, id: c.id, kind: c.kind, source: c.source, title: c.title, description: c.description, schemaVersion: c.schemaVersion, templateVersion: c.templateVersion, status: c.status, features: c.features, theme: c.theme };
}
module.exports = { create, publicGame, publicCampaign, themeOf, SCHEMA_VERSION, ROOT_ID, GAME_ID, CODE, fingerprint, walk, copyPack };
