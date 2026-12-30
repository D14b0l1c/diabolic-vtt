"use strict";
// Looks through a data folder of today's layout and says what is in it, without changing anything: every file with its size and
// digest, the games, heroes and room setups that can be read, and an issue for each thing that cannot. import.js puts what this
// finds into a database. Nothing here makes up a value: a game that cannot be read is an issue, never an empty game.
//
// An issue is { code, blocking, path, gameId, detail }. detail never repeats what is in a file.
const fs = require("node:fs");
const path = require("node:path");
const GameLibrary = require("../../engine/game-library.js");
const MapConfiguration = require("../../engine/map-configuration.js");
const Rulesets = require("../../engine/rulesets.js");
const Json = require("./json-text.js");
const Documents = require("./documents.js");
const Layout = require("./layout.js");
const { StorageError } = require("../contract.js");
const { measure } = require("../sqlite/assets.js");
const Collections = require("../sqlite/collections.js");
const { SWITCH } = require("../legacy/games-in-database.js");

const RECORD_BYTES = 65536; // the server reads no larger record (storage/legacy/json-file.js)
const TEXT_BYTES = 400000000; // a longer text does not fit in one row
const digestOf = v => "sha256:" + Documents.sha256(v);
const byPath = (a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);

// Every file under a folder: { root, files: [{ path, from, odd, bytes, modifiedAt }], refused: [{ path, why }] }. path is written with "/"; from is
// where it is read, a Buffer when the name is not UTF-8 (odd). Links are not followed. The database itself is not looked into, nor
// is what the server kept of the files from before it (SWITCH).
function look(root) {
  const files = [], refused = [];
  const walk = (dir, rel, odd) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true, encoding: "buffer" }); }
    catch (e) { if (!rel) throw new StorageError("STORAGE_IO", "The folder " + root + " could not be read (" + e.code + ").", { cause: e }); refused.push({ path: rel, why: e.code }); return; }
    for (const e of entries) {
      const text = e.name.toString("utf8"), plain = Buffer.from(text).equals(e.name);
      const name = plain ? text : [...e.name].map(b => (b > 32 && b < 127 && b !== 37 ? String.fromCharCode(b) : "%" + b.toString(16).padStart(2, "0"))).join("");
      const from = plain && typeof dir === "string" ? path.join(dir, text) : Buffer.concat([Buffer.from(dir), Buffer.from(path.sep), e.name]), at = rel ? rel + "/" + name : name;
      if (e.isDirectory()) { if (at === "db") files.push({ path: at, database: true }); else if (at !== SWITCH) walk(from, at, odd || !plain); continue; }
      if (!e.isFile()) { refused.push({ path: at, why: e.isSymbolicLink() ? "link" : "special" }); continue; }
      try { const s = fs.statSync(from); files.push({ path: at, from, odd: odd || !plain, bytes: s.size, modifiedAt: s.mtime.getTime() }); }
      catch (err) { refused.push({ path: at, why: err.code }); }
    }
  };
  walk(root, "", false);
  return { root, files: files.sort(byPath), refused: refused.sort(byPath) };
}
// what changes when somebody writes in the folder
const stamp = ({ root, files, refused }) => JSON.stringify([files.map(f => [f.path, f.bytes, f.modifiedAt]), refused, Collections.stamp(root)]);

// A file that was measured, read once more: the very same bytes, or SOURCE_CHANGED.
function read(file) {
  let bytes;
  try { bytes = fs.readFileSync(file.from); } catch (e) { throw new StorageError("SOURCE_CHANGED", file.path + " (" + e.code + ").", { cause: e }); }
  if (digestOf(bytes) !== file.digest) throw new StorageError("SOURCE_CHANGED", file.path + ".");
  return bytes;
}

// Gives { root, stamp, digest, files, games, active, heroes, collections, issues }.
//   files   [{ path, from, kind, gameId, bytes, digest, modifiedAt, place, same }]. place: "rows" (it becomes rows, and same says how
//           these give it back: "bytes", or "json" for another spacing or order of keys), "file" (it stays one), "left-out"
//   games   [{ gameId, layout, ruleset, record, joinCode, dmKeyHash, state, setups, names, custom, backups }]
//   active  { gameId, note }: which game runs; heroes [{ heroId, removed, picturePath, savedAt, text, seen }]
//   collections  what the Workshop has installed in the folder's own database: { collections, versions, games, digest }, or null
//   digest  the same for the same files and collections, whatever their dates
function discover(folder) {
  const root = path.resolve(folder), seen = look(root), issues = [], files = [], at = new Map();
  const issue = (code, blocking, where, detail, gameId) => issues.push({ code, blocking, path: where, ...(gameId && { gameId }), detail });
  for (const { path: where, why } of seen.refused) {
    if (why === "link") issue("LINK", true, where, "It is a link to another place. Put the files themselves here.");
    else if (why === "special") issue("NO_FILE", false, where, "It is neither a file nor a folder and is left out.");
    else issue("UNREADABLE", true, where, "The disk does not give it out (" + why + ").");
  }
  for (const f of seen.files) {
    if (f.database) { issue("DATABASE_THERE", false, "db", "There is a database in this folder already. Only what the Workshop has installed is taken from it; the games are those in the files."); continue; }
    const about = Layout.classify(f.path);
    let m;
    try { m = measure(f.from); } catch (e) { issue("UNREADABLE", true, f.path, "The disk does not give it out (" + e.code + ").", about.gameId); continue; }
    if (m.bytes !== f.bytes) throw new StorageError("SOURCE_CHANGED", f.path + ".");
    const file = { ...f, ...about, digest: m.digest, place: about.kind === "temporary" ? "left-out" : "file" };
    files.push(file); at.set(file.path, file);
    if (file.odd && file.place === "file") { file.place = "left-out"; issue("NAME_UNREADABLE", true, f.path, "Its name is not UTF-8 text. Its contents are kept, but not under this name.", about.gameId); }
    else if (about.kind === "other") issue("UNKNOWN_FILE", false, f.path, "The server does not know this file. It is kept as it is.", about.gameId);
    else if (about.kind === "unread-state") issue("SET_ASIDE", false, f.path, "The server could not read this save and had set it aside. It is kept as it is.", about.gameId);
  }
  const files_ = files.filter(f => !f.odd); // a file whose name cannot be kept takes no further part
  const bad = (code, file, problem) => issue(code, true, file.path, problem, file.gameId);
  // what a text kept whole still holds, and a reader does not see
  const oddities = (file, r) => {
    if (r.repeated) issue("KEY_TWICE", false, file.path, r.repeated + " keys stand twice in one object. The server reads the last of each; the text is kept as it is.", file.gameId);
    if (r.inexact) issue("NUMBER_INEXACT", false, file.path, r.inexact + " numbers are larger or finer than the server can hold. The text is kept as it is.", file.gameId);
  };
  // a file kept in parts must come back the same. Gives false, and leaves the file whole, when that cannot be promised
  const comesBack = (file, r, text) => {
    if (text === r.text) file.same = "bytes";
    else if (!r.repeated && !r.inexact && text !== null && Json.same(JSON.parse(text), r.value)) file.same = "json";
    else { bad("JSON_AMBIGUOUS", file, "It has a key twice, or a number that cannot be held as it is written, so it could not be given back the same."); return false; }
    file.place = "rows";
    return true;
  };

  // ---------- games ----------
  const ofGame = Map.groupBy(files_.filter(f => f.gameId && f.kind !== "temporary"), f => f.gameId), games = [], unusable = new Set();
  for (const [gameId, own] of [...ofGame].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const layout = gameId === Layout.ROOT_ID ? "root" : "folder", places = Layout.placesOf({ gameId, layout }), of = kind => own.filter(f => f.kind === kind);
    if (layout === "root" && own.every(f => f.kind === "other")) continue;
    const game = { gameId, layout, ruleset: Rulesets.DEFAULT, record: "{}", setups: [], names: [], custom: [], backups: [], state: null };
    // the record. Without a good one the server does not list a game of its own folder, so there is no game here either: every
    // file of it is kept as it is
    const [file] = of("game-record"), r = file && (file.bytes > RECORD_BYTES ? { problem: "It is larger than the server reads." } : Json.parseObject(read(file)));
    let good = false;
    if (!file) { if (layout === "folder") issue("GAME_WITHOUT_RECORD", true, places.record, "There are files of a game here and no record of it, so the server does not list it.", gameId); }
    else if (r.problem) bad("RECORD_UNREADABLE", file, r.problem);
    else if (r.value.id !== gameId) bad("GAME_ID_CONFLICT", file, "The record is of another game than its folder says.");
    else if (r.value.version !== 1) bad("RECORD_UNREADABLE", file, "It is not a record of a kind this version knows.");
    else if (Documents.SECRETS.some(k => ![undefined, null].includes(r.value[k]) && !(typeof r.value[k] === "string" && r.value[k].length <= 1000 && r.value[k].isWellFormed()))) bad("RECORD_UNREADABLE", file, "Its code or key is not text.");
    else {
      const parts = Documents.splitRecord(r.value);
      good = comesBack(file, r, Documents.joinRecord(parts));
      if (good) Object.assign(game, parts);
    }
    if (!good && layout === "folder") { unusable.add(gameId); continue; }
    if (layout === "folder" && !campaignOf(game, r.value, of("pinned-campaign"))) { file.place = "file"; delete file.same; unusable.add(gameId); continue; }
    games.push(game);

    const [state] = of("live-state");
    if (state) {
      const s = state.bytes > TEXT_BYTES ? { problem: "It is too large for one row." } : Json.parseObject(read(state));
      if (s.problem) bad("STATE_UNREADABLE", state, s.problem);
      else {
        Object.assign(state, { place: "rows", same: "bytes" });
        game.state = state;
        oddities(state, s);
        customOf(game, state, s.value);
        picturesOf(places, state, s.text);
      }
    }
    for (const f of of("room-setup")) {
      const s = f.bytes > TEXT_BYTES ? { problem: "It is too large for one row." } : Json.parseObject(read(f)), key = f.path.slice(-69, -5);
      if (s.problem) { bad("SETUP_UNREADABLE", f, s.problem); continue; }
      Object.assign(f, { place: "rows", same: "bytes" });
      oddities(f, s);
      const own = typeof s.value.map === "string" && Documents.setupKey(s.value.map) === key;
      if (!own) issue("SETUP_ELSEWHERE", false, f.path, "The setup does not name the room that its file belongs to. It is kept under its file's name.", gameId);
      if (f.bytes > MapConfiguration.MAX_BYTES) issue("SETUP_TOO_LARGE", false, f.path, "The server does not use a setup this large. It is kept as it is.", gameId);
      game.setups.push({ key, ...(own && s.value.map && s.value.map.length <= 100000 && s.value.map.isWellFormed() && { map: s.value.map }), savedAt: f.modifiedAt, text: s.text });
    }
    for (const f of of("map-names")) {
      const s = f.bytes > TEXT_BYTES ? { problem: "It is too large." } : Json.parseObject(read(f));
      if (!s.problem && !Object.entries(s.value).every(([k, v]) => typeof v === "string" && k.isWellFormed() && v.isWellFormed())) s.problem = "A name in it is not text.";
      if (s.problem) { bad("MAP_NAMES_UNREADABLE", f, s.problem); continue; }
      const names = Documents.splitNames(s.value);
      if (!names.length && !s.repeated) f.place = "left-out"; // an empty list and none are the same to the server
      else if (comesBack(f, s, Documents.joinNames(names))) game.names = names;
    }
    for (const f of [...of("backup"), ...of("reset-copy")]) {
      const b = f.bytes > TEXT_BYTES ? { problem: "too large" } : Json.parseObject(read(f));
      if (b.problem) issue("BACKUP_UNREADABLE", false, f.path, "This backup cannot be read as a game. It is kept as it is. " + b.problem, gameId);
      game.backups.push({ path: f.path, id: f.id, kind: f.backup, madeAt: f.modifiedAt, readable: !b.problem });
    }
  }
  // A game reads the copy of the campaign in its own folder. A collection or campaign that the library no longer has is no loss
  // for it. Answers false when the game cannot be played as it is, or by this version.
  function campaignOf(game, record, pinned) {
    const { gameId } = game, where = Layout.placesOf(game).at("campaign"), about = record.campaign !== null && typeof record.campaign === "object" ? record.campaign : {};
    if (!pinned.length) { if (about.ref) issue("CAMPAIGN_MISSING", true, where, "The game's own copy of its campaign is gone.", gameId); return true; }
    const manifest = at.get(where + "/campaign.json"), m = manifest && Json.parseObject(read(manifest));
    if (m?.problem) issue("CAMPAIGN_UNREADABLE", true, manifest.path, m.problem, gameId);
    else if (m && m.value.ruleset !== undefined && !Rulesets.isSupported(m.value.ruleset)) { issue("RULESET_UNKNOWN", true, manifest.path, "The campaign is for a ruleset that this version does not play.", gameId); return false; }
    if (record.mode !== "authoring" && about.fingerprint && about.fingerprint !== GameLibrary.fingerprint(path.join(root, ...where.split("/")))) issue("CAMPAIGN_CHANGED", false, where, "The game's copy of its campaign is not the one it started with. It is kept as it is.", gameId);
    return true;
  }
  function customOf(game, file, state) {
    const raw = Array.isArray(state.customContent) ? state.customContent : [];
    game.custom = Documents.customEntries(raw);
    if (game.custom.length < raw.length) issue("CUSTOM_ENTRIES_LEFT", false, file.path, (raw.length - game.custom.length) + " custom entries are not in order, and the server leaves them out. They stay in the saved game.", game.gameId);
  }
  function picturesOf(places, file, text) {
    const gone = new Set();
    for (const [, where, name] of text.matchAll(/"\/(uploads|map-uploads)\/([^"\\?#/]+)/g)) {
      let plain; try { plain = decodeURIComponent(name); } catch { continue; }
      if (!at.has(places.at(where + "/" + plain))) gone.add(where + "/" + plain);
    }
    for (const g of [...gone].sort()) issue("PICTURE_MISSING", false, places.at(g), "The saved game names this picture, and it is gone.", file.gameId);
  }

  // ---------- which game runs ----------
  const active = { gameId: null, note: null }, note = at.get(Layout.ACTIVE), there = id => games.some(g => g.gameId === id);
  if (note) {
    const r = note.bytes > RECORD_BYTES ? { problem: "It is larger than the server reads." } : Json.parseObject(read(note));
    if (r.problem || typeof r.value.id !== "string") bad("ACTIVE_UNREADABLE", note, r.problem || "It names no game.");
    else if (!there(r.value.id) && r.value.id !== Layout.ROOT_ID) bad("ACTIVE_MISSING", note, "The game it names is not here, or cannot be read.");
    else {
      if (!there(r.value.id)) games.unshift({ gameId: Layout.ROOT_ID, layout: "root", ruleset: Rulesets.DEFAULT, record: "{}", setups: [], names: [], custom: [], backups: [], state: null });
      Object.assign(active, { gameId: r.value.id, note: r.text });
      Object.assign(note, { place: "rows", same: "bytes" });
      oddities(note, r);
    }
  } else if (there(Layout.ROOT_ID)) active.gameId = Layout.ROOT_ID; // the server opens the first game when nothing says otherwise
  else if (games.length) issue("ACTIVE_NOT_SAID", false, Layout.ACTIVE, "Nothing says which game runs, and there is no first game. The server would open an empty one.");
  if (games.some(g => g.layout === "root")) issue("FIRST_GAME_CAMPAIGN", false, "", "The first game reads its campaign from the server's own content folder, which is not part of the data folder and is not kept here.", Layout.ROOT_ID);

  // ---------- heroes and sign-in ----------
  const heroes = [], heroFiles = files_.filter(f => f.kind === "saved-hero"), ids = new Map();
  const readHeroes = heroFiles.map(f => {
    const r = f.bytes > TEXT_BYTES ? { problem: "It is too large for one row." } : Json.parseObject(read(f)), v = r.value;
    const object = x => x !== null && typeof x === "object" && !Array.isArray(x);
    if (!r.problem && !(v.version === 1 && typeof v.id === "string" && object(v.sheet) && object(v.seen))) r.problem = "It is not a hero of a kind this version knows.";
    if (!r.problem && !(v.id.isWellFormed() && Object.entries(v.seen).every(([k, x]) => k.isWellFormed() && typeof x === "string" && x.isWellFormed()))) r.problem = "Its id, or what the games held of it, is not text.";
    if (!r.problem) ids.set(v.id, (ids.get(v.id) || 0) + 1);
    return [f, r];
  });
  for (const [f, r] of readHeroes) {
    if (r.problem) { bad("HERO_UNREADABLE", f, r.problem); continue; }
    const v = r.value;
    if (Layout.heroFile(Documents.heroName(v.id)) !== f.path) { bad(ids.get(v.id) > 1 ? "HERO_ID_TWICE" : "HERO_FILE_NAME", f, ids.get(v.id) > 1 ? "Another file has a hero with the same id." : "The file's name does not belong to the hero in it."); continue; }
    const parts = Documents.splitHero(v), picture = typeof v.picture === "string" && v.picture ? Layout.heroPicture(v.picture) : "";
    if (!comesBack(f, r, Documents.joinHero(parts))) continue;
    if (picture && !at.has(picture)) issue("PICTURE_MISSING", false, picture.isWellFormed() ? picture : "saved-heroes/pictures", "A saved hero names this picture, and it is gone.");
    heroes.push({ heroId: v.id, removed: v.removed === true, ...(at.get(picture)?.kind === "hero-picture" && { picturePath: picture }), savedAt: f.modifiedAt, ...parts });
  }
  const signIn = at.get("auth.json"), s = signIn && Json.parseObject(read(signIn));
  if (s?.problem) bad("SIGN_IN_UNREADABLE", signIn, s.problem);

  // ---------- what the Workshop has installed ----------
  let collections = null;
  if (seen.files.some(f => f.database)) try { collections = Collections.look(root, games.map(g => g.gameId)); }
  catch (e) { if (["SOURCE_CHANGED", "STORAGE_FULL"].includes(e.code)) throw e; issue("COLLECTIONS_UNREADABLE", true, "db", "The database of installed collections cannot be read. " + e.message); }

  const digest = digestOf(JSON.stringify([files.filter(f => f.kind !== "temporary").map(f => [f.path, f.bytes, f.digest]), seen.refused, ...(collections ? [collections.digest] : [])]));
  for (const f of files) f.usable = !unusable.has(f.gameId); // false: the file belongs to no game that is in the list
  return { root, stamp: stamp(seen), digest, collections, files, games: games.sort((a, b) => (a.gameId < b.gameId ? -1 : 1)), active, heroes, issues };
}

module.exports = { discover, look, stamp, read };
