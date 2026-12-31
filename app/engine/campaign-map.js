"use strict";
// A map of the Map Builder put into a custom campaign of the library (docs/map-library.md, "Add to a campaign or game"): its rooms become
// maps of the campaign, with their setups, and the drawing goes with them so that a game of the campaign can go on with it. Games that
// were started before keep their own copy of the campaign and are not changed.
// The new version is staged beside the folder and put in its place by two renames, as Save to library does (campaign-export.js); a stop
// between them is undone when the library is next read. Pure file work: the caller checks who asks.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const MapConfiguration = require("./map-configuration.js");
const CampaignManifest = require("./campaign-manifest.js");
const Pack = require("./map-atlas-pack.js");
const { copyPack } = require("./game-library.js");

const fileName = v => String(v || "").replace(/[^\w ()'-]/g, "").replace(/\s+/g, " ").trim().slice(0, 60) || "Map";
const EXT = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

// target: the campaign's folder. map: { project, rooms } of map-drafts.js forCampaign(). Answers { templateVersion, maps: [names] }; one whose
// project the campaign has already changes nothing (repeated: true). own: the folder is a Create session's own copy of its campaign
// (docs/campaign-creator.md, "Beside a game"): it gets the maps and keeps its version and its state, which Save to library decides.
function addMap({ target, map, own = false }) {
  const manifest = JSON.parse(fs.readFileSync(path.join(target, "campaign.json"), "utf8")), version = Number.isSafeInteger(manifest.templateVersion) ? manifest.templateVersion : 0;
  const there = Pack.read(target); // what cannot be read is not written over
  const had = there.find(p => p.id === map.project.id);
  if (had) return { templateVersion: version, maps: had.boards.filter(b => b.published).map(b => b.published.name), repeated: true };
  const travel = Pack.travel(target), staging = target + ".save-" + crypto.randomBytes(4).toString("hex");
  try {
    copyPack(target, staging);
    const lairs = path.join(staging, "Lairs", "images"), setups = path.join(staging, "content", "map-configs"); fs.mkdirSync(lairs, { recursive: true }); fs.mkdirSync(setups, { recursive: true });
    const taken = new Set(fs.readdirSync(lairs).map(f => f.replace(/ map\.\w+$/i, "").toLowerCase())), published = new Map();
    for (const room of map.rooms) {
      let name = fileName(room.name); for (let i = 2; taken.has(name.toLowerCase()); i++) name = fileName(room.name).slice(0, 55) + " " + i;
      taken.add(name.toLowerCase());
      const rel = "Lairs/images/" + name + " map." + EXT[room.picture.mime], url = "/content/" + encodeURI(rel);
      fs.writeFileSync(path.join(staging, ...rel.split("/")), room.picture.bytes);
      fs.writeFileSync(path.join(setups, MapConfiguration.campaignFilename(url)), JSON.stringify(MapConfiguration.validateEnvelope(room.configurationFor(url), url), null, 2) + "\n");
      published.set(room.boardId, { releaseId: room.releaseId, version: 1, name, map: url, current: true });
    }
    Pack.write(staging, [...there, { ...map.project, boards: map.project.boards.map(b => ({ ...b, published: published.get(b.id) })) }], travel);
    if (!own) {
      const next = { ...manifest, templateVersion: version + 1, status: "published", updatedAt: new Date().toISOString() }; CampaignManifest.normalizeManifest(next);
      fs.writeFileSync(path.join(staging, "campaign.json"), JSON.stringify(next, null, 2) + "\n");
    }
    Pack.read(staging); // it opens as it will be read
    swap(target, staging);
    return { templateVersion: own ? version : version + 1, maps: [...published.values()].map(p => p.name) };
  } catch (e) { fs.rmSync(staging, { recursive: true, force: true }); throw e; }
}
// the staged folder takes the place of the campaign's, by two renames
function swap(target, staging) {
  const old = target + ".old-" + crypto.randomBytes(4).toString("hex"); fs.renameSync(target, old);
  try { fs.renameSync(staging, target); } catch (e) { fs.renameSync(old, target); throw e; }
  try { fs.rmSync(old, { recursive: true, force: true }); } catch {} // the library tidies it when it is next read
}
const refuse = (status, code, message) => { throw Object.assign(new Error(message), { refused: true, status, code }); };
const mapFiles = dir => { try { return fs.readdirSync(path.join(dir, "Lairs", "images")).filter(f => / map\.(png|jpe?g|webp|gif)$/i.test(f)).sort(); } catch { return []; } };
const addressOf = f => "/content/" + encodeURI("Lairs/images/" + f);

// The maps of a Create session's own copy of its campaign, while the session is not open (docs/campaign-creator.md, "Beside a game").
// A picture becomes a map with no setup: one file, written beside the others. Answers { name, url }.
function addPicture({ target, name, picture, limit = 100 }) {
  const lairs = path.join(target, "Lairs", "images"), files = mapFiles(target);
  if (files.length >= limit) refuse(507, "MAP_COUNT_LIMIT", "A campaign holds " + limit + " maps at most. Remove one first.");
  const wanted = fileName(name);
  if (files.some(f => f.replace(/ map\.\w+$/i, "").toLowerCase() === wanted.toLowerCase())) refuse(409, "NAME_TAKEN", "A map of this campaign already has that name.");
  const file = wanted + " map." + EXT[picture.mime], tmp = path.join(lairs, "." + crypto.randomBytes(6).toString("hex") + ".tmp");
  fs.mkdirSync(lairs, { recursive: true });
  try { fs.writeFileSync(tmp, picture.bytes, { flag: "wx" }); fs.renameSync(tmp, path.join(lairs, file)); } catch (e) { fs.rmSync(tmp, { force: true }); throw e; }
  return { name: wanted, url: addressOf(file) };
}
// A map goes: its picture and its setup. A room of a drawing stays a drawing, which is no longer played as this map. used: the addresses
// the campaign's start or the session's saved game still stand on; such a map stays.
function removeMap({ target, url, used = [] }) {
  const file = mapFiles(target).find(f => addressOf(f) === url) || refuse(404, "NO_MAP", "This campaign has no such map.");
  if (used.includes(url)) refuse(409, "MAP_IN_USE", "Something stands on this map, or the game starts there. Open the session at the table to take it away.");
  let start = null; try { start = JSON.parse(fs.readFileSync(path.join(target, "content", "game-start.json"), "utf8")); } catch {}
  if (start && JSON.stringify(start).includes(JSON.stringify(url).slice(1, -1))) refuse(409, "MAP_IN_USE", "The campaign's start has something on this map. Open the session at the table to take it away.");
  const there = Pack.read(target), drawn = there.some(p => p.boards.some(b => b.published && b.published.map === url));
  if (!drawn) { fs.rmSync(path.join(target, "content", "map-configs", MapConfiguration.campaignFilename(url)), { force: true }); fs.rmSync(path.join(target, "Lairs", "images", file)); return { removed: true }; }
  const travel = Pack.travel(target), staging = target + ".save-" + crypto.randomBytes(4).toString("hex");
  try {
    copyPack(target, staging);
    fs.rmSync(path.join(staging, "content", "map-configs", MapConfiguration.campaignFilename(url)), { force: true }); fs.rmSync(path.join(staging, "Lairs", "images", file));
    Pack.write(staging, there.map(p => ({ ...p, boards: p.boards.map(({ published, ...b }) => (published && published.map !== url ? { ...b, published } : b)) })), travel);
    Pack.read(staging); swap(target, staging);
    return { removed: true };
  } catch (e) { fs.rmSync(staging, { recursive: true, force: true }); throw e; }
}

module.exports = { addMap, addPicture, removeMap, mapFiles, addressOf };
