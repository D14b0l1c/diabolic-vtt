"use strict";
// Diabolic VTT - the saved heroes of this server (docs/saved-heroes.md): every hero and its token picture, kept in the data
// folder (<DATA_DIR>/saved-heroes), so that any game can load them. It is the server's own: never part of a campaign, a
// saved-game backup, a campaign export or the repository.
//   <key>.json          one hero: { version, id, player, gameName, updatedAt, picture, token, sheet, seen, waiting?, removed? }
//   pictures/<sha256>.<ext>   the token pictures, named by their contents (the name is the only way to ask for one)
// A hero enters or is updated by itself, from sync(): after each save of a game. seen: { <game id>: <hash> } is what each game
// last held of the hero, so that only a change made in a game writes its hero here: a game first looked at (a copy, an old
// game whose hero is already saved) never puts its older sheet over the saved one.
// The Character Builder page (docs/character-builder.md) makes and changes heroes here with no game running. What it does for a
// game that is not open waits in waiting: { <game id>: { what: "add" | "change", player?, sheet?, picture?, token? } } until that
// game is opened (a change holds the hero as it was saved then): nothing is written into a closed game.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const PartyLedger = require("./party-ledger.js");
const SafeWrite = require("./safe-write.js");

const LIMIT = 500;                  // heroes kept
const PICTURE_BYTES = 5e6;          // one token picture (the upload limit)
const PICTURE_FILE = /^[a-f0-9]{64}\.(png|jpg|jpeg|webp|gif)$/;
// Play state (damage, used slots), where the hero stands and whose it is, and the party's loot and coins: none of it is kept.
// A loaded hero starts rested, and what the party gave it in one game is not there a second time in another.
const LEFT_OUT = ["hp", "temp", "conditions", "insp", "death", "play", "rev", "room", "gearRev", "owner", "role", "companionOf", "token", "coins", "carried", "loot"];

const sha = v => crypto.createHash("sha256").update(v).digest("hex");
const clone = v => JSON.parse(JSON.stringify(v));
// the same hero whatever order its fields were written in
const stable = v => Array.isArray(v) ? "[" + v.map(stable).join(",") + "]" : v && typeof v === "object"
  ? "{" + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ":" + stable(v[k])).join(",") + "}" : JSON.stringify(v === undefined ? null : v);

// The sheet as it travels to another game (a copy).
function travel(sheet) {
  const out = clone(sheet);
  for (const k of LEFT_OUT) delete out[k];
  const equipment = out.build && out.build.equipment;
  if (Array.isArray(equipment) && Array.isArray(sheet.loot)) out.build.equipment = PartyLedger.withoutLoot(equipment, sheet.loot);
  return out;
}

// keptIn: where the heroes are kept instead of in a file each (storage/play.js): { load() gives them all, save(entry), afterwards(fn) runs
// fn once what was saved is safe }. The pictures are files either way.
// alsoIn(entry): told of every hero right after its file is written (storage/heroes-beside.js).
function create({ dir, warn = () => {}, keptIn = null, alsoIn = null }) {
  const PICTURES = path.join(dir, "pictures");
  const fileOf = id => path.join(dir, sha(String(id)).slice(0, 32) + ".json");
  let entries = null;
  const seenPictures = new Map(); // file -> { size, time, name }: a picture that has not changed is not read again at every save

  function all() {
    if (entries) return entries;
    if (keptIn) { entries = new Map(); for (const e of keptIn.load()) entries.set(e.id, e); return entries; }
    let names = [];
    try { names = fs.readdirSync(dir).filter(f => /^[a-f0-9]{32}\.json$/.test(f)); } catch { return new Map(); } // no folder yet: looked at again next time
    entries = new Map();
    for (const f of names.sort()) {
      try {
        const e = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
        if (e && e.version === 1 && typeof e.id === "string" && e.sheet && typeof e.sheet === "object" && e.seen && typeof e.seen === "object") entries.set(e.id, e);
      } catch (e) { warn("A saved hero could not be read (" + f + "): " + e.message); }
    }
    return entries;
  }
  function keep(entry) {
    if (keptIn) { keptIn.save(entry); all().set(entry.id, entry); return; }
    fs.mkdirSync(dir, { recursive: true });
    SafeWrite.replaceFile(fileOf(entry.id), JSON.stringify(entry), { retries: 20 });
    all().set(entry.id, entry);
    if (alsoIn) alsoIn(entry);
  }
  // a picture no saved hero uses any more is deleted
  function sweep(name) {
    if (!PICTURE_FILE.test(name || "") || [...all().values()].some(e => e.picture === name || Object.values(e.waiting || {}).some(w => w.picture === name))) return;
    const gone = () => { try { fs.unlinkSync(path.join(PICTURES, name)); } catch {} };
    if (keptIn) keptIn.afterwards(gone); else gone();
  }

  // heroes: [{ sheet, player, picture }] of the running game. picture: { url } (a built-in one, kept as its address),
  // { file, ext } (a picture on disk, copied here) or null. pack (optional): what else is kept with the sheet, a function of the
  // sheet that travels; it does not count as a change of the hero. game: { id, name }.
  function sync(heroes, game, now = new Date()) {
    for (const h of heroes) {
      try { one(h, game, now); } catch (e) { warn("The hero " + h.sheet.id + " was not saved to the saved heroes: " + e.message); }
    }
  }
  function one({ sheet, player, picture, pack = x => x }, game, now) {
    const carried = travel(sheet);
    let name = "", token = "";
    if (picture && picture.file) name = pictureName(picture);
    else if (picture && picture.url) token = picture.url;
    const hash = sha(stable([carried, name, token]));
    const old = all().get(sheet.id);
    if (old && old.seen[game.id] === hash) return;
    if (old && old.waiting && old.waiting[game.id]) return; // the hero changed on the builder page goes into this game first
    if (old && !(game.id in old.seen)) return keep({ ...old, seen: { ...old.seen, [game.id]: hash } });
    if (!old && [...all().values()].filter(e => !e.removed).length >= LIMIT) return;
    if (name && !fs.existsSync(path.join(PICTURES, name))) { fs.mkdirSync(PICTURES, { recursive: true }); SafeWrite.replaceFile(path.join(PICTURES, name), fs.readFileSync(picture.file), { retries: 20 }); }
    keep({ version: 1, id: sheet.id, player: String(player || ""), gameName: String(game.name || ""), updatedAt: now.toISOString(),
      picture: name, token, sheet: pack(carried, old && old.sheet), seen: { ...(old && old.seen), [game.id]: hash }, ...(old && old.waiting ? { waiting: old.waiting } : {}) });
    if (old && old.picture !== name) sweep(old.picture);
  }

  // the name a picture file is saved under, or "" for one that is gone or too large (the hero is saved without it)
  function pictureName({ file, ext }) {
    try {
      const { size, mtimeMs } = fs.statSync(file), had = seenPictures.get(file);
      if (size > PICTURE_BYTES) return "";
      if (had && had.size === size && had.time === mtimeMs) return had.name;
      const name = sha(fs.readFileSync(file)) + "." + ext.toLowerCase();
      seenPictures.set(file, { size, time: mtimeMs, name });
      return name;
    } catch { return ""; }
  }

  // A hero from a hero file (engine/hero-file.js), checked by the server. picture: { bytes, ext } or null; token: the address of
  // a picture every server has, or "". Nothing saved is replaced: a hero whose id is taken (here, or by taken(id)) comes in under
  // an id of its own, and the very same hero is not saved twice. Answers { entry, state: "new" | "copy" | "same" }.
  function add({ sheet, player, picture, token = "" }, { newId, same = v => v, taken = () => false, now = new Date() }) {
    const name = picture ? sha(picture.bytes) + "." + picture.ext : "", old = get(sheet.id);
    const alike = e => stable([same(e.sheet), e.picture, e.token]) === stable([same(sheet), name, token]);
    const twin = old && alike(old) ? old : list().find(e => e.from === sheet.id && alike(e)); // from: the id it had in its file
    if (twin) return { entry: twin, state: "same" };
    if (list().length >= LIMIT) throw new Error(`The saved heroes are full (${LIMIT}). Ask the DM to remove some first.`);
    const copy = !!old || taken(sheet.id), id = copy ? newId() : sheet.id, gone = all().get(id);
    if (name && !fs.existsSync(path.join(PICTURES, name))) { fs.mkdirSync(PICTURES, { recursive: true }); SafeWrite.replaceFile(path.join(PICTURES, name), picture.bytes); }
    const entry = { version: 1, id, player: String(player || ""), gameName: "", updatedAt: now.toISOString(), picture: name, token, sheet: { ...travel(sheet), id },
      ...(copy ? { from: sheet.id } : {}), imported: true, seen: gone ? gone.seen : {} };
    try { keep(entry); } catch (e) { sweep(name); throw e; }
    return { entry, state: copy ? "copy" : "new" };
  }

  // A saved hero as the Character Builder page changed it (checked by the server). base: the updatedAt the page began from; when
  // the hero has changed since, nothing is written. picture, token: as for add; undefined keeps the picture it has.
  // Answers { entry } or { changed: the entry as it is now }.
  function change(id, { sheet, picture, token }, { base, now = new Date() } = {}) {
    const old = get(id); if (!old) return null;
    if (base !== undefined && base !== old.updatedAt) return { changed: old };
    const keeps = picture === undefined, name = keeps ? old.picture : picture ? sha(picture.bytes) + "." + picture.ext : "";
    if (!keeps && name && !fs.existsSync(path.join(PICTURES, name))) { fs.mkdirSync(PICTURES, { recursive: true }); SafeWrite.replaceFile(path.join(PICTURES, name), picture.bytes); }
    const at = new Date(Math.max(now.getTime(), Date.parse(old.updatedAt) + 1 || 0)).toISOString(); // two saves in one moment are still two
    const entry = { ...old, updatedAt: at, sheet: { ...travel(sheet), id }, picture: name, token: keeps ? old.token : token || "" };
    keep(entry); if (old.picture !== name) sweep(old.picture);
    return { entry };
  }
  // What a game that is not open gets when it is opened. what: "add" (player) or "change" (the hero as it is now).
  function wait(id, gameId, what, player = "") {
    const e = get(id); if (!e) return false;
    if (what === "change" && e.waiting && e.waiting[gameId] && e.waiting[gameId].what === "add") return true; // it goes in as it is then
    const was = ((e.waiting || {})[gameId] || {}).picture;
    keep({ ...e, waiting: { ...e.waiting, [gameId]: what === "add" ? { what, player } : { what, sheet: e.sheet, picture: e.picture, token: e.token } } });
    if (was) sweep(was);
    return true;
  }
  // [{ entry, what, player, sheet, picture, token }] for a game that has just been opened
  const waitingFor = gameId => list().filter(e => e.waiting && Object.hasOwn(e.waiting, gameId)).map(entry => ({ entry, ...entry.waiting[gameId] }));
  // It has gone in (or cannot). forget(id, gameId) alone: the game's hero was made the same as this one just now, so what it
  // holds is noted at the next save and is not taken for a change made in play.
  function settle(id, gameId) {
    const e = get(id); if (!e || !e.waiting || !e.waiting[gameId]) return;
    const { [gameId]: gone, ...left } = e.waiting, { waiting: _w, ...rest } = e;
    keep(Object.keys(left).length ? { ...rest, waiting: left } : rest);
    if (gone.picture) sweep(gone.picture);
  }
  function forget(id, gameId) {
    const e = typeof id === "string" ? all().get(id) : null; if (!e || !(gameId in e.seen)) return; // a removed hero too: it stays removed
    const { [gameId]: _hash, ...seen } = e.seen; keep({ ...e, seen });
  }

  const get = id => { const e = typeof id === "string" ? all().get(id) : null; return e && !e.removed ? e : null; };
  const list = () => [...all().values()].filter(e => !e.removed);
  // The sheet and picture are deleted. What each game held stays, so the hero comes back only if it is changed again.
  function remove(id) {
    const e = get(id); if (!e) return false;
    keep({ version: 1, id: e.id, player: "", gameName: "", updatedAt: new Date().toISOString(), picture: "", token: "", sheet: {}, seen: e.seen, removed: true });
    for (const name of new Set([e.picture, ...Object.values(e.waiting || {}).map(w => w.picture)])) sweep(name);
    return true;
  }
  // the file of a saved picture, or null
  const pictureFile = name => PICTURE_FILE.test(name || "") ? path.join(PICTURES, name) : null;
  const reload = () => { entries = null; }; // what is kept is read again
  // for the copy in the database: every hero with the removed ones, and one that has no file any more
  const everyone = () => [...all().values()];
  const bringBack = entry => { if (!all().has(entry.id)) keep(entry); };
  return { sync, add, change, wait, waitingFor, settle, forget, get, list, remove, reload, pictureFile, everyone, bringBack };
}

module.exports = { create, travel, LIMIT, LEFT_OUT };
