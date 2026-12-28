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
// project the campaign has already changes nothing (repeated: true).
function addMap({ target, map }) {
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
    const next = { ...manifest, templateVersion: version + 1, status: "published", updatedAt: new Date().toISOString() }; CampaignManifest.normalizeManifest(next);
    fs.writeFileSync(path.join(staging, "campaign.json"), JSON.stringify(next, null, 2) + "\n");
    Pack.read(staging); // it opens as it will be read
    const old = target + ".old-" + crypto.randomBytes(4).toString("hex"); fs.renameSync(target, old);
    try { fs.renameSync(staging, target); } catch (e) { fs.renameSync(old, target); throw e; }
    try { fs.rmSync(old, { recursive: true, force: true }); } catch {} // the library tidies it when it is next read
    return { templateVersion: version + 1, maps: [...published.values()].map(p => p.name) };
  } catch (e) { fs.rmSync(staging, { recursive: true, force: true }); throw e; }
}

module.exports = { addMap };
