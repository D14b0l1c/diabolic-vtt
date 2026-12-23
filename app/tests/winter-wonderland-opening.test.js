// Run from repository root: node --test app/tests/winter-wonderland-opening.test.js
// The Winter Wonderland pack's opening room, as the tabletop reads it: map 00 with its grid line, room setup, scene, starting
// sheets, Eldrivar's token, the two pinned notes (the opening shown, the five-relic mission hidden until the DM shows it) and
// the list of pictures kept for the DM. The same map is the finale's: what the pack pins or places there for later chapters must
// start hidden (a hidden token and an unshown note are never sent to a player; winter-wonderland-first-session.test.js looks at
// a player's screen on a running server). Skipped while the pack has no opening room yet.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const MapConfiguration = require("../engine/map-configuration.js");
const MapPins = require("../engine/map-pins.js");
const Authz = require("../engine/authorization.js");
const Manifest = require("../engine/campaign-manifest.js");

const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
const NAME = "00 Sanctum of the First Star", MAP = "/content/" + encodeURI("Lairs/images/" + NAME + " map.webp");
const there = (...p) => fs.existsSync(path.join(pack, ...p));
const readJson = (...p) => JSON.parse(fs.readFileSync(path.join(pack, ...p), "utf8"));
const skip = !there("content", "game-start.json") && "the pack has no opening room yet";
const fileOf = url => path.join(pack, ...decodeURI(url.replace(/^\/content\//, "")).split("/"));
const N = 28, square = v => Math.floor(v * N) + 1; // the column or row (from 1) a fraction of the picture is in

test("map 00 is found by the catalog's rules: the picture, the room note and its 28 x 28 grid line", { skip }, () => {
  assert.ok(there("Lairs", "images", NAME + " map.webp"));
  const note = fs.readFileSync(path.join(pack, "Lairs", NAME + ".md"), "utf8");
  assert.match(note, /^Size: 28 x 28 squares\s*$/m);
  assert.match(note, /^visibility: dm-only$/m);
});

test("the room setup: closed unlocked village doors with no exit seal, dim light, six lanterns and two candle stands", { skip }, () => {
  const env = readJson("content", "map-configs", "00-sanctum-of-the-first-star.json");
  const checked = MapConfiguration.validateEnvelope(env);
  assert.equal(checked.map, MAP);
  const v = env.vision;
  assert.equal(v.ambient, "dim");
  assert.equal(v.doors.length, 1);
  assert.deepEqual([v.doors[0].state, !!v.doors[0].locked, !!v.doors[0].secret, !!v.doors[0].exitSealed], ["closed", false, false, false]);
  assert.equal(v.lights.length, 8);
  assert.ok(v.walls.some(w => w.blocksSight === false), "the pedestals and the balustrade stop movement, not sight");
  assert.ok(v.walls.filter(w => w.blocksSight !== false).length >= 20, "the chamber's walls stop sight");
});

test("heroes arrive on the dais, Eldrivar stands north of it, and Solstice is not on the map", { skip }, () => {
  const scene = readJson("content", "room-scenes.json").rooms[NAME], start = readJson("content", "game-start.json");
  assert.deepEqual(scene.arrival.x.map(square).sort((a, b) => a - b), [13, 14, 15, 16]);
  assert.deepEqual(scene.arrival.y.map(square), [14, 15]);
  assert.deepEqual(start.sheets.map(s => [s.name, s.role]), [["Eldrivar", "npc"], ["Solstice", "npc"]]);
  // the opening map's own tokens (later maps add theirs to the same file): Eldrivar is the one token shown at the start. A
  // token of a later chapter may wait on this map, hidden: a token starts hidden unless the file says "hidden": false.
  const here = start.tokens.filter(t => t.map === MAP);
  assert.deepEqual(here.filter(t => t.hidden === false).map(t => [t.name, t.map, square(t.x), square(t.y)]), [["Eldrivar", MAP, 14, 11]]);
  assert.ok(here.filter(t => t.name !== "Eldrivar").every(t => t.hidden === true && !t.sheetId), "any other token on the opening map starts hidden and is nobody's sheet");
  for (const url of [...start.sheets.map(s => s.token), ...start.tokens.map(t => t.url)].filter(u => !u.startsWith("/letter/"))) assert.ok(fs.existsSync(fileOf(url)), url);
});

test("the pinned notes: the opening is shown, the five-relic mission waits for the DM, and neither gives a secret away", { skip }, () => {
  const start = readJson("content", "game-start.json"), own = start.pins.filter(p => p.map === MAP); // later maps pin their own notes
  const pins = MapPins.validate(own.map((p, i) => ({ id: "p" + i, x: p.x, y: p.y, title: p.title, note: p.note, shown: p.shown })));
  // the two opening notes come first; any other note pinned here is the DM's
  assert.deepEqual(pins.slice(0, 2).map(p => [p.title, p.shown]), [["The Last Christmas Wish", true], ["Five Relics, One Hope", false]]);
  assert.ok(pins.slice(2).every(p => p.shown === false));
  assert.ok(start.pins.every(p => typeof p.map === "string" && p.map.startsWith("/content/")));
  const mission = pins[1].note;
  for (const pair of [["Star of Hope", "Archives of Eternal Winter"], ["Bell of Joy", "Hall of Silent Bells"], ["Lantern of Warmth", "House of the Hearth"],
    ["Gift of Generosity", "Grand Workshop"], ["Heart of Love", "Starlit Reindeer Barn"]])
    assert.match(mission, new RegExp("^" + pair[0] + " \\([^)]*\\): " + pair[1] + "$", "m"));
  // what the players are given in this room: the room's player line and the two opening notes (the mission once the DM shows
  // it). The notes kept for the DM (the hub, the finale) are written plainly and are never a player's.
  const players = pins.slice(0, 2).map(p => p.title + "\n" + p.note).join("\n") + "\n" + readJson("content", "room-scenes.json").rooms[NAME].player;
  assert.doesNotMatch(players, /Morvanna|Forsaken|Cursed|Despair|Sorrow|Wrath|Greed|Hatred|corrupt|Rite|Awakening|betray|ritual/i);
  assert.ok(pins.slice(2).every(p => /^Kept for the DM\./.test(p.note)), "a note pinned here for later says in its first words that it is the DM's");
  // a note any map shows the players from the start names neither the witch nor the true final enemy
  assert.doesNotMatch(start.pins.filter(p => p.shown === true).map(p => p.title + "\n" + p.note).join("\n"), /Morvanna|Forsaken|Cursed Santa/i);
});

test("the final scenes, the bosses, the corrupted relics and the monsters are kept for the DM; the opening's pictures are not", { skip }, () => {
  const file = readJson("content", "dm-only-pictures.json"), dmOnly = Authz.dmOnlyPictures(file);
  const arrival = (file.arrival || []).flatMap(e => e.paths); // pictures kept only until the party has been on a map
  assert.equal(dmOnly.length, new Set([...file.paths, ...arrival]).size);
  for (const p of [...file.paths, ...arrival]) assert.ok(there(...p.split("/")), p);
  for (const e of file.arrival || []) assert.ok(there("Lairs", "images", e.map + " map.webp"), "the arrival map " + e.map);
  const need = rel => Authz.contentNeed("/content/" + encodeURI(rel), { dmOnly });
  for (const rel of ["Artwork/Scenes/The Rite.png", "Artwork/Scenes/The Awakening.png", "Artwork/Morvanna.png", "Artwork/Cursed Santa.png",
    "Artwork/Relics/Star of Despair.png", "Artwork/Tokens/Characters/Morvanna - Token - 512.webp"]) assert.equal(need(rel), "dm", rel);
  // Eldrivar stands in the Sanctum when the game begins: his pictures and the Sanctum's are the players' from the start
  for (const rel of ["Artwork/Tokens/Characters/Eldrivar - Token - 512.webp", "Artwork/Head Elf summoning.png",
    "Artwork/Scenes/Sanctum of the First Star - Concept.png"]) assert.equal(need(rel), "player", rel);
  // once the pack classifies its remaining artwork (an "arrival" list): the uncorrupted relics and Solstice wait for the DM,
  // the village's navigation pictures and each district's concept art for the party's arrival
  if (file.arrival) {
    for (const rel of ["Artwork/Relics/Star of Hope.png", "Artwork/Solstice.png", "Artwork/Tokens/Characters/Solstice - Token - 512.webp",
      "Artwork/Village overview labeled.png", "Artwork/Library concept.png"]) assert.equal(need(rel), "dm", rel);
    const village = Authz.arrivalPictures(file).find(e => e.map === "01 winter wonderland village");
    assert.ok(village && village.paths.includes("artwork/village overview labeled.png"), "the village overview opens on arrival in the village");
    assert.equal(Authz.contentNeed("/content/" + encodeURI("Artwork/Village overview labeled.png"), { dmOnly, shown: new Set(village.paths) }), "player");
  }
});

test("the Opening scene is a handout the DM shows: listed with reveal \"dm\" once the pack says so, and player-open by its own front matter", { skip }, () => {
  const entry = Manifest.normalizeManifest(readJson("campaign.json")).extraNotes.find(e => e.path === "Storyline/Opening scene.md");
  assert.ok(entry, "the Opening scene is an extra note");
  assert.equal(entry.audience, "dm", "never the players' from the start");
  const note = fs.readFileSync(path.join(pack, "Storyline", "Opening scene.md"), "utf8");
  assert.match(note, /^visibility: player-open\r?$/m, "so the DM can show it");
  assert.doesNotMatch(note, /Morvanna|Forsaken|Cursed Santa/i);
  assert.ok(entry.reveal === undefined || entry.reveal === "dm");
});

test("the winter game has no Halloween clock, Devil's Die, candy, Essences or final progression", { skip }, () => {
  const f = Manifest.normalizeManifest(readJson("campaign.json")).features;
  for (const k of ["campaignClock", "devilsDie", "tricksOrTreats", "essence", "finalProgression"]) assert.equal(f[k], false, k);
});
