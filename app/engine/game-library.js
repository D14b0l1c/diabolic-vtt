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
const CampaignCollections = require("./campaign-collections.js");
const Rulesets = require("./rulesets.js");
const CampaignTheme = require("./campaign-theme.js");
const Creator = require("./campaign-creator.js");
const GameState = require("../storage/legacy/game-state.js"); // where the live games and the games' records are kept
const GameRecords = require("../storage/legacy/game-records.js"); // (docs/engineering/storage-inventory.md)
const { readJson, writeJson } = require("../storage/legacy/json-file.js");

const ROOT_ID = "main";
const GAME_ID = /^(main|g-[a-z0-9]{10})$/;
const CAMPAIGN_ID = /^[a-z0-9][a-z0-9-]{0,79}$/;
const KINDS = ["prebuilt", "custom"];
const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O or 1/I: read aloud at the table
const CODE = /^[A-HJ-NP-Z2-9]{6}$/;
const SCHEMA_VERSION = 1; // the campaign pack layout this server reads (campaign.json schemaVersion; none means 1)

const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
// A campaign's colours, read by engine/campaign-theme.js (content/theme.json, else campaign.json "theme"). A theme that
// cannot be used is left out here (the default palette); the server reports it when it binds the game.
function themeOf(dir) { try { return CampaignTheme.loadTheme(dir); } catch { return null; } }
const text = (v, n) => String(v ?? "").replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, n);
const slug = v => String(v || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
const sha256 = v => crypto.createHash("sha256").update(String(v)).digest("hex");
const isoNow = () => new Date().toISOString();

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
// Every file of a folder with its size and time: another text as soon as one was changed.
const printOf = (name, s) => name + "\n" + [s.size, s.mtimeMs, s.ino].join(" ");
const printsOf = dir => walk(dir).map(rel => printOf(rel, fs.statSync(path.join(dir, ...rel.split("/"))))).join("\n");
const changedMeanwhile = () => refusal(409, "CHANGED", "The campaign was changed meanwhile. Look at it again and try once more.");
// The same copy a file at a time, while the game goes on: { dir, prints }. dir is on the same disk and in no list of the library. Whoever uses it
// looks first whether the pack is still as it was (prints); whoever asked for it takes the folder away afterwards, also when this fails.
async function copyOf(from, dir) {
  const prints = printsOf(from);
  try {
    for (const rel of walk(from)) { const dst = path.join(dir, ...rel.split("/")); await fs.promises.mkdir(path.dirname(dst), { recursive: true }); await fs.promises.copyFile(path.join(from, ...rel.split("/")), dst); }
  } catch (e) { throw e.code === "ENOENT" ? changedMeanwhile() : e; }
  return { dir, prints };
}
// A folder put somewhere else on the same disk in one step. Windows refuses it for as long as another program has a file of
// it open (a backup, a virus scanner): tried again for about half a second.
function moveFolder(from, to) {
  for (let tries = 0; ; tries++) {
    try { return fs.renameSync(from, to); }
    catch (e) { if (tries >= 20 || !["EPERM", "EBUSY", "EACCES"].includes(e.code)) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25); }
  }
}
// What the library will not do, with the status, the code and the sentence the dashboard shows.
const refusal = (status, code, message) => Object.assign(new Error(message), { refused: true, status, code });
// "Copy of X", or "Copy of X 2" when that name is taken too.
function copyName(name, taken, max) {
  const used = new Set(taken.map(t => String(t).toLowerCase())), base = "Copy of " + String(name).replace(/^Copy of /, "");
  for (let i = 1; ; i++) { const end = i > 1 ? " " + i : "", n = base.slice(0, max - end.length).trim() + end; if (!used.has(n.toLowerCase())) return n; }
}
// What a saved game is, beside its record, its state and its pinned campaign: what a duplicate takes with it. Its backups are
// the original's and stay there.
const GAME_FILES = ["map-names.json", "map-releases.json", "map-atlas.json"], GAME_FOLDERS = ["uploads", "map-uploads", "map-configs"];

function create({ dataDir, contentDir, packsDir = "", title = "Diabolic VTT", warn = () => {}, storage = null }) {
  const DATA = path.resolve(dataDir), CONTENT = path.resolve(contentDir), PACKS = packsDir ? path.resolve(packsDir) : "";
  const GAMES = path.join(DATA, "games"), CAMPAIGNS = path.join(DATA, "campaigns");
  const warned = new Set(), warnOnce = m => { if (!warned.has(m)) { warned.add(m); warn(m); } };
  // What a stopped server left of a game being made or deleted (never a game: a game's folder is only its id) is removed at start.
  const LEFTOVER = /^\.(new-g-[a-z0-9]{10}|deleted-g-[a-z0-9]{10}-[0-9a-f]{8})$/;
  function discard(dir) { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch (e) { warn("The leftover folder " + path.basename(dir) + " could not be removed now (" + (e.code || "error") + "); it is tried again later."); } }
  try { for (const n of fs.readdirSync(DATA)) if (/^\.(campaign-copy-[0-9a-f]{12}|export-[0-9a-f]{12}\.zip(\.[0-9a-f]{8}\.tmp)?)$/.test(n)) discard(path.join(DATA, n)); } catch {} // copies and exports of server.js
  try { for (const n of fs.readdirSync(GAMES)) if (LEFTOVER.test(n)) discard(path.join(GAMES, n)); } catch {}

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
      schemaVersion, templateVersion: version, status, features: m ? { ...m.features } : null, theme: themeOf(dir), dir,
      ...(m && m.collections ? { names: { collections: m.collections, ruleset: m.ruleset } } : {}) };
  }
  // The content collections of this server, for a list of campaigns: those that come with the application. One whose files lie in a
  // campaign's folder is there when that campaign came with the server too.
  const collectionsWith = list => CampaignCollections.builtIn(id => list.some(c => c.id === id && c.kind === "prebuilt" && fs.existsSync(path.join(c.dir, ...Creator.PROFILES.split("/")))));
  const collections = () => collectionsWith(listCampaigns());
  // Every campaign; one that names collections says for each whether it is there.
  function campaigns() {
    const list = listCampaigns();
    if (!list.some(c => c.names)) return list;
    const available = collectionsWith(list);
    return list.map(({ names, ...c }) => names ? { ...c, collections: CampaignCollections.resolve(names.collections, names.ruleset, available).collections } : c);
  }
  function listCampaigns() {
    const out = [], seen = new Set();
    // the deployment's pack: listed whenever the content folder exists, with or without campaign.json
    if (fs.existsSync(CONTENT) && fs.statSync(CONTENT).isDirectory()) {
      const e = entry("prebuilt", "deployment", CONTENT, slug(title) || "campaign", text(title, 120) || "Campaign");
      if (e) { out.push(e); seen.add(e.ref); }
    }
    // CONTENT_PACKS_DIR: a folder of campaign packs, each a subfolder (a deployment that mounts several); each is listed like the
    // deployment's own pack and read-only. Their id is the pack's campaign.json id, else the folder's name; a title without
    // campaign.json is the folder's name in words. A folder with nothing in it is no campaign: a container makes one for a mount
    // whose campaign is not there.
    if (PACKS) {
      let dirs = []; try { dirs = fs.readdirSync(PACKS, { withFileTypes: true }).filter(d => d.isDirectory() && !d.name.startsWith(".")).map(d => d.name).sort(); } catch {}
      const empty = dir => { try { return !fs.readdirSync(dir).some(n => !n.startsWith(".")); } catch { return false; } };
      for (const name of dirs) {
        if (empty(path.join(PACKS, name))) continue;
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
  // an unfinished new version, and what is left of a deleted campaign, is removed. The library is never left without the campaign.
  function recoverPublish(dir) {
    let names = [];
    try { names = fs.readdirSync(dir); } catch { return; }
    for (const n of names) {
      const old = n.match(/^([a-z0-9][a-z0-9-]{0,79})\.old-[0-9a-f]{8}$/), staging = /^[a-z0-9][a-z0-9-]{0,79}\.(save|new|deleted)-[0-9a-f]{8}(\.copy-[0-9a-f]{8})?$/.test(n);
      try {
        if (old && !fs.existsSync(path.join(dir, old[1]))) { fs.renameSync(path.join(dir, n), path.join(dir, old[1])); warnOnce("Campaign " + old[1] + ": an interrupted save was undone."); }
        else if (old || staging) fs.rmSync(path.join(dir, n), { recursive: true, force: true });
      } catch (e) { warnOnce("Campaign folder " + n + " could not be tidied: " + e.message); }
    }
  }
  // an id for a new custom campaign, made from its title, that no campaign has
  function freeCampaignId(name) {
    const base = slug(name) || "campaign", used = new Set(campaigns().map(c => c.id));
    let id = base;
    for (let i = 2; fs.existsSync(path.join(CAMPAIGNS, "custom", id)) || used.has(id); i++) id = (base.slice(0, 74) + "-" + i);
    return id;
  }
  // A new custom campaign: a pack with campaign.json and the folders the tabletop reads, templateVersion 0 until first saved.
  function createCustomCampaign({ title: t, description = "", ruleset, features, theme, visionAtStart }) {
    const name = text(t, 120);
    if (!name) throw new TypeError("A campaign needs a title.");
    const id = freeCampaignId(name);
    const dir = path.join(CAMPAIGNS, "custom", id);
    const tmp = dir + ".new-" + crypto.randomBytes(4).toString("hex");
    for (const sub of ["Lairs/images", "Monsters/images", "NPCs/images", "Handouts", "content/map-configs"]) fs.mkdirSync(path.join(tmp, ...sub.split("/")), { recursive: true });
    const manifest = { version: 1, ruleset: Rulesets.DEFAULT, id, title: name, description: text(description, 500), schemaVersion: SCHEMA_VERSION, templateVersion: 0, status: "draft", createdAt: isoNow(), updatedAt: isoNow(),
      features: { dynamicLighting: true, individualFog: true, interactiveDoors: true, dynamicScaling: true, splitParty: true } };
    // the Campaign Creator's wizard: ruleset, feature switches and colours, checked as the manifest and the theme are everywhere
    if (ruleset !== undefined) { if (!Rulesets.isSupported(ruleset)) throw new TypeError(`The ruleset must be "${Rulesets.DEFAULT}".`); manifest.ruleset = ruleset; }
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
  // ---------- managing campaigns: rename, duplicate, delete (docs/dm-dashboard.md, Managing the library) ----------
  // A campaign is only ever found in the list by its reference, so a reference can never name a folder outside the library.
  function found(ref) { const c = typeof ref === "string" ? campaign(ref) : null; if (!c) throw refusal(404, "NO_CAMPAIGN", "There is no such campaign in the library."); return c; }
  function own(ref, what) {
    const c = found(ref);
    if (c.kind !== "custom") throw refusal(409, "READ_ONLY_CAMPAIGN", c.title + " came with this server and cannot be " + what + ". Duplicate it to get a copy of your own.");
    return c;
  }
  // The title in campaign.json, and in the home note while that is still the one the Creator wrote. Both, or neither.
  function renameCampaign(ref, title) {
    const c = own(ref, "renamed"), name = text(title, 120);
    if (!name) throw refusal(400, "BAD_NAME", "Give the campaign a title.");
    const before = fs.readFileSync(path.join(c.dir, "campaign.json"));
    try { Creator.putSettings(c.dir, { title: name }); }
    catch (e) { const back = path.join(c.dir, "campaign.json"); if (!fs.readFileSync(back).equals(before)) fs.writeFileSync(back, before); throw e; }
    return campaign(ref);
  }
  // A copy of any campaign of the library as a custom campaign with its own id. A pack without campaign.json has every feature
  // on and starts with vision on (as it plays), so the copy's campaign.json says so. A draft's copy is a draft.
  // copy: a copy of it that copyOf() made, which becomes the new campaign. fill(dir): puts more into it before it is in the library
  function duplicateCampaign(ref, title, { copy, fill } = {}) {
    const c = found(ref), name = text(title, 120) || copyName(c.title, campaigns().map(x => x.title), 120), id = freeCampaignId(name);
    const custom = path.join(CAMPAIGNS, "custom"), stage = path.join(custom, id + ".new-" + crypto.randomBytes(4).toString("hex"));
    fs.mkdirSync(custom, { recursive: true });
    try {
      if (copy && copy.prints !== printsOf(c.dir)) throw changedMeanwhile();
      if (copy) moveFolder(copy.dir, stage); else pinCopy(c.dir, stage);
      let raw = null;
      try { raw = readJson(path.join(stage, "campaign.json")); CampaignManifest.normalizeManifest(raw); }
      catch (e) {
        if (e.code !== "ENOENT") throw refusal(409, "BAD_CAMPAIGN", "This campaign's campaign.json cannot be used, so it cannot be duplicated.");
        raw = CampaignManifest.unwritten({ ...c, schemaVersion: SCHEMA_VERSION });
      }
      const { importedAt: _importedAt, ...rest } = raw, now = isoNow();
      writeJson(path.join(stage, "campaign.json"), { ...rest, id, status: c.status, templateVersion: c.status === "draft" ? 0 : 1, createdAt: now, updatedAt: now });
      if (fill) fill(stage);
      Creator.putSettings(stage, { title: name });
      moveFolder(stage, path.join(custom, id));
    } catch (e) { discard(stage); throw e; }
    return campaign("custom/" + id);
  }
  const gamesOf = ref => games().filter(g => g.campaign.ref === ref);
  // Taken out of the library in one step, then removed: a delete that stops halfway leaves nothing in the list, and what is
  // left of the folder is removed the next time the library is read.
  function deleteCampaign(ref) {
    const c = own(ref, "deleted"), using = gamesOf(c.ref);
    if (using.length) {
      const names = using.slice(0, 5).map(g => g.name).join(", ") + (using.length > 5 ? " and " + (using.length - 5) + " more" : "");
      throw refusal(409, "CAMPAIGN_IN_USE", using.length + (using.length === 1 ? " saved game uses " : " saved games use ") + c.title + " (" + names + "). Delete " + (using.length === 1 ? "that game" : "those games") + " first, under Join.");
    }
    const gone = c.dir + ".deleted-" + crypto.randomBytes(4).toString("hex");
    moveFolder(c.dir, gone);
    discard(gone);
    return c;
  }

  // ---------- games ----------
  const gameFolder = id => path.join(GAMES, id);
  // A game being made stands in a folder of its own beside the games until it is whole: inStage(id, fn) has fn save there.
  const making = new Map(), stageOf = id => path.join(GAMES, ".new-" + id);
  const inStage = (id, fn) => { making.set(id, stageOf(id)); try { return fn(); } finally { making.delete(id); } };
  const stateFolder = id => making.get(id) || (id === ROOT_ID ? DATA : gameFolder(id));
  // storage: another way of keeping the records and the live games, with the same functions (storage/play.js); without it, today's files
  const records = storage ? storage.records : GameRecords.create({ dir: GAMES, folder: id => making.get(id) || gameFolder(id) });
  const states = storage ? storage.states : GameState.create({ folder: stateFolder });
  function cleanRecord(raw, id) {
    if (!record(raw) || raw.version !== 1 || raw.id !== id) throw new TypeError("not a game record");
    const c = record(raw.campaign) ? raw.campaign : {};
    return { version: 1, id, name: text(raw.name, 80) || "Game", layout: id === ROOT_ID ? "root" : "folder", mode: raw.mode === "authoring" ? "authoring" : "play",
      campaign: { ref: text(c.ref, 100), title: text(c.title, 120), schemaVersion: Number.isSafeInteger(c.schemaVersion) ? c.schemaVersion : 1, templateVersion: Number.isSafeInteger(c.templateVersion) ? c.templateVersion : null, fingerprint: text(c.fingerprint, 64) || null },
      joinCode: CODE.test(raw.joinCode) ? raw.joinCode : null, dmKeyHash: /^[0-9a-f]{64}$/.test(raw.dmKeyHash) ? raw.dmKeyHash : null,
      createdAt: text(raw.createdAt, 40) || null, lastPlayedAt: text(raw.lastPlayedAt, 40) || null, ...(raw.openDm === true ? { openDm: true } : {}) };
  }
  function readRecord(id) {
    if (!GAME_ID.test(id)) return null;
    try { const raw = records.load(id); return raw === undefined ? null : cleanRecord(raw, id); }
    catch (e) { warnOnce("The game record " + id + " cannot be read and is left out: " + e.message); return null; }
  }
  const saveRecord = r => records.save(r.id, r);
  const newCode = () => { const taken = new Set(games().map(g => g.joinCode)); for (;;) { let c = ""; for (let i = 0; i < 6; i++) c += CODE_LETTERS[crypto.randomInt(CODE_LETTERS.length)]; if (!taken.has(c)) return c; } };
  const newId = () => { for (;;) { const id = "g-" + crypto.randomBytes(5).toString("hex"); if (!fs.existsSync(gameFolder(id))) return id; } };
  const newKey = () => crypto.randomBytes(18).toString("base64url");
  // The root game's record, made the first time something asks for it: the game at the root of the data folder, on the
  // deployment's pack read live. Nothing of the game itself is touched.
  function rootGame() {
    const have = readRecord(ROOT_ID);
    if (have) return have;
    const deployment = campaigns().find(c => c.source === "deployment" && c.dir === CONTENT);
    const started = states.date(ROOT_ID);
    const r = { version: 1, id: ROOT_ID, name: text(title, 80) || "Game", layout: "root", mode: "play",
      campaign: { ref: deployment ? deployment.ref : "", title: deployment ? deployment.title : text(title, 120), templateVersion: null, fingerprint: "live" },
      joinCode: null, dmKeyHash: null, createdAt: started || isoNow(), lastPlayedAt: null };
    r.joinCode = newCode();
    saveRecord(r);
    return readRecord(ROOT_ID) || r;
  }
  function games() {
    let names = [];
    try { names = records.list().filter(id => GAME_ID.test(id)); } catch {}
    return names.map(readRecord).filter(Boolean).sort((a, b) => String(b.lastPlayedAt || b.createdAt).localeCompare(String(a.lastPlayedAt || a.createdAt)));
  }
  const game = id => (typeof id === "string" && GAME_ID.test(id) ? (id === ROOT_ID ? rootGame() : readRecord(id)) : null);
  // Where a game's files are: its folder (the data root for the root game) and the pack it reads.
  const gameDir = r => (r.layout === "root" ? DATA : gameFolder(r.id));
  const packDir = r => (r.layout === "root" ? CONTENT : path.join(gameFolder(r.id), "campaign"));
  // The game the server runs: the one active.json names, else the root game. Read without writing anything, so a server that
  // never uses the dashboard keeps the data folder exactly as it was.
  function activeId() {
    try { const a = records.loadActive(); if (record(a) && typeof a.id === "string" && a.id !== ROOT_ID && readRecord(a.id)) return a.id; } catch {}
    return ROOT_ID;
  }
  // A write that reports a failure although the file names the game now (a network disk can do that) has done its work.
  function setActive(id) {
    try { records.saveActive({ id, at: isoNow() }); }
    catch (e) { let named = null; try { named = records.loadActive(); } catch {} if (!record(named) || named.id !== id) throw e; }
  }
  // A copy of a pack that is one version of it: a pack that changed while it was copied is copied again, once. Its fingerprint.
  function pinCopy(from, to) {
    for (let tries = 0; ; tries++) {
      fs.rmSync(to, { recursive: true, force: true });
      copyPack(from, to);
      const pinned = fingerprint(to);
      if (pinned === fingerprint(from)) return pinned;
      if (tries >= 1) throw new Error("The campaign changed while it was being copied. Try again.");
    }
  }
  // A new game of a campaign: a pinned copy of the template, a join code and a DM key (answered once, only its hash is kept).
  // openDm: the game was started by a player to be played with no DM: whoever has its join code may sit down as its DM
  function createGame({ campaignRef, name, mode = "play", openDm = false }) {
    const c = campaign(campaignRef);
    if (!c) throw new RangeError("There is no campaign " + campaignRef + ".");
    const id = newId(), dir = gameFolder(id), dmKey = newKey();
    const tmp = stageOf(id);
    fs.mkdirSync(tmp, { recursive: true });
    try {
      const pinned = pinCopy(c.dir, path.join(tmp, "campaign"));
      const r = { version: 1, id, name: text(name, 80) || c.title, layout: "folder", mode: mode === "authoring" ? "authoring" : "play",
        campaign: { ref: c.ref, title: c.title, schemaVersion: c.schemaVersion, templateVersion: c.templateVersion, fingerprint: pinned },
        joinCode: newCode(), dmKeyHash: sha256(dmKey), createdAt: isoNow(), lastPlayedAt: null, ...(openDm === true && mode !== "authoring" ? { openDm: true } : {}) };
      inStage(id, () => saveRecord(r));
      if (storage) { storage.flushTree(tmp); storage.unsettled({ game: id }, true); } // its record is saved later, or not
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
  // After Save to library: the authoring game now stands for the version it saved, and for the title its own copy has.
  function repin(id, templateVersion, title) { const r = game(id); if (r) { r.campaign.templateVersion = templateVersion; if (title) r.campaign.title = text(title, 120); saveRecord(r); } return r; }
  function touch(id) { const r = game(id); if (r) { r.lastPlayedAt = isoNow(); saveRecord(r); } return r; }

  // ---------- managing saved games: what one holds, rename, duplicate, delete ----------
  function saved(id) { const r = game(id); if (!r) throw refusal(404, "NO_GAME", "There is no game " + text(id, 60) + "."); return r; }
  function renameGame(id, name) {
    const r = saved(id), n = text(name, 80);
    if (!n) throw refusal(400, "BAD_NAME", "Give the game a name.");
    r.name = n; saveRecord(r);
    return r;
  }
  // What deleting a game takes away, for the question the DM is asked first: as it was last saved. A save that cannot be read
  // (or a game never opened) names no heroes.
  function contents(id) {
    const r = saved(id), dir = gameDir(r), count = (sub, re) => { try { return fs.readdirSync(path.join(dir, sub)).filter(f => !f.startsWith(".") && re.test(f)).length; } catch { return 0; } };
    let heroes = [];
    try { heroes = states.peek(r.id).sheets.filter(h => record(h) && !h.role).map(h => text(h.name, 60) || "A hero without a name"); } catch {}
    return { heroes, pictures: count("uploads", /./), maps: count("map-uploads", /./), backups: count("backups", /\.json$/) };
  }
  // An independent copy: its own id, join code and DM key, its own copy of the saved game, the pictures, the maps and their
  // setups, and the campaign (the root game's is pinned as it is now, as Start does). Every file is copied, none is shared; the
  // copy is made beside the games and put in its place in one step.
  function duplicateGame(id, name) {
    const r = saved(id), from = gameDir(r), nid = newId(), tmp = stageOf(nid), dmKey = newKey();
    fs.mkdirSync(tmp, { recursive: true });
    try {
      const pinned = pinCopy(packDir(r), path.join(tmp, "campaign"));
      if (storage) storage.copyGame(r.id, nid); // with its room setups and map names
      else inStage(nid, () => states.copy(r.id, nid));
      for (const f of GAME_FILES) if (!(storage && f === "map-names.json")) { try { fs.copyFileSync(path.join(from, f), path.join(tmp, f)); } catch (e) { if (e.code !== "ENOENT") throw e; } }
      for (const d of GAME_FOLDERS) if (!(storage && d === "map-configs") && fs.existsSync(path.join(from, d))) copyPack(path.join(from, d), path.join(tmp, d));
      const live = r.layout === "root" ? campaigns().find(c => c.source === "deployment" && c.dir === CONTENT) : null;
      const of = live ? { ref: live.ref, title: live.title, schemaVersion: live.schemaVersion, templateVersion: live.templateVersion } : r.campaign;
      const copy = { version: 1, id: nid, name: text(name, 80) || copyName(r.name, games().map(g => g.name), 80), layout: "folder", mode: r.mode,
        campaign: { ...of, fingerprint: pinned }, joinCode: newCode(), dmKeyHash: sha256(dmKey), createdAt: isoNow(), lastPlayedAt: null };
      inStage(nid, () => saveRecord(copy));
      if (storage) { storage.flushTree(tmp); storage.unsettled({ game: nid }, true); }
      moveFolder(tmp, gameFolder(nid));
    } catch (e) { discard(tmp); throw e; }
    return { game: readRecord(nid), dmKey };
  }
  // Out of the list in one step, then removed for good. The game the server runs, and the root game (what the server opens when
  // there is no other), are never deleted.
  function deleteGame(id, running) {
    const r = saved(id);
    if (r.layout === "root") throw refusal(409, "ROOT_GAME", "This is the server's first game. It is always kept, so it cannot be deleted.");
    if (r.id === running || r.id === activeId()) throw refusal(409, "GAME_OPEN", r.name + " is the open game. Close it first, then delete it.");
    if (storage) { storage.unsettled({ game: r.id }, false); records.remove(r.id); return r; } // its folder goes when that is saved
    const gone = path.join(GAMES, ".deleted-" + r.id + "-" + crypto.randomBytes(4).toString("hex"));
    moveFolder(gameFolder(r.id), gone);
    discard(gone);
    return r;
  }
  const byCode = code => { const c = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); return CODE.test(c) ? games().find(g => g.joinCode === c) || null : null; };

  return { ROOT_ID, states, stateFolder, campaigns, campaign, collections, createCustomCampaign, games, game, rootGame, gameDir, contentDir: packDir, activeId, setActive,
    createGame, dmKeyMatches, newDmKey, repin, touch, byCode, renameGame, contents, duplicateGame, deleteGame, renameCampaign, duplicateCampaign, deleteCampaign, fingerprint: dir => fingerprint(dir), campaignsDir: CAMPAIGNS, gamesDir: GAMES };
}
// What a screen may be told of a game (never the DM key's hash or a folder).
function publicGame(r, { withCode = false } = {}) {
  return { id: r.id, name: r.name, mode: r.mode, campaign: { ref: r.campaign.ref, title: r.campaign.title, schemaVersion: r.campaign.schemaVersion, templateVersion: r.campaign.templateVersion, fingerprint: r.campaign.fingerprint },
    createdAt: r.createdAt, lastPlayedAt: r.lastPlayedAt, protected: !!r.dmKeyHash, ...(r.openDm ? { openDm: true } : {}), ...(withCode ? { joinCode: r.joinCode } : {}) };
}
function publicCampaign(c) {
  return { ref: c.ref, id: c.id, kind: c.kind, source: c.source, title: c.title, description: c.description, schemaVersion: c.schemaVersion, templateVersion: c.templateVersion, status: c.status, features: c.features, theme: c.theme,
    ...(c.collections ? { collections: c.collections } : {}) };
}
module.exports = { create, publicGame, publicCampaign, themeOf, SCHEMA_VERSION, ROOT_ID, GAME_ID, CODE, fingerprint, walk, copyPack, printOf, printsOf, copyOf, moveFolder };
