// Run from repository root: node --test app/tests/campaign-integrity.test.js
// The campaign integrity gate for the shipped Halloween campaign: new art, renumbered lairs, moved folders or a new
// publication must not silently break play. On a server of its own with the shipped campaign, every Devil's Die door leads
// to a lair whose map and monster resolve; every room setup loads and its picture exists and is served; every candy row of
// content/candy.json and every Essence has its card picture, and the server sends it. The rest of the gate is in CI's
// campaign-integrity job (docs/halloween-test-plan.md): halloween-maps, halloween-game-concepts, die-numbered-lairs and
// shipped-room-setups, tools/validate_public.py on the campaign folder (links) and the repeat-export tests of
// tools/tests/test_export_public.py. This file only adds what those do not check.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Configuration = require("../engine/map-configuration.js");
const { serve } = require("./darkness-kit.js");
const { CAMPAIGN } = require("./halloween-lairs.js");

const DOORS = 20, ROOMS = 21;
const content = (...p) => path.join(CAMPAIGN, ...p);
const served = url => decodeURIComponent(new URL(url, "http://x").pathname.replace(/^\/content\//, ""));

async function night(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-integrity-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  // the test server removes root once it has stopped (server-test-kit.js); removing it here, before that, raced its writes
  const s = await serve(t, { root, data, content: CAMPAIGN });
  const dm = await s.screen("dm", "Test DM");
  const key = dm.hello.you.contentKey; // the DM's content key, told to the DM's screen only (client/content-key.js)
  assert.match(key, /^[0-9a-f]{64}$/);
  // the status of a campaign file for the DM (asDm) or for a player's screen
  const status = async (url, asDm) => { const r = await fetch(s.base + url + (asDm ? "?ck=" + key : "")); await r.arrayBuffer(); return r.status; };
  return { s, cat: dm.hello.catalog, status };
}

test("campaign integrity: the Halloween campaign's doors, rooms and cards all resolve", async t => {
  const { cat, status } = await night(t);

  await t.test("all 20 Devil's Die doors lead to a lair with its map and monster", async () => {
    assert.deepEqual(cat.doors.map(d => d.n).sort((a, b) => a - b), Array.from({ length: DOORS }, (_, i) => i + 1), "doors 1 to 20, once each");
    const broken = [];
    for (const d of cat.doors) {
      if (!fs.existsSync(content("Lairs", d.lair + ".md"))) broken.push(`door ${d.n}: no lair note ${d.lair}`);
      if (!d.map) broken.push(`door ${d.n}: no map picture for ${d.lair}`);
      else if (await status(d.map, true) !== 200) broken.push(`door ${d.n}: ${d.map} is not served`);
      if (!d.monster) broken.push(`door ${d.n}: no monster names ${d.lair} as its lair`);
      else if (!cat.monsters.some(m => m.name === d.monster && m.essence)) broken.push(`door ${d.n}: ${d.monster} has no Essence`);
    }
    assert.deepEqual(broken, []);
    assert.equal(new Set(cat.doors.map(d => d.lair)).size, DOORS, "twenty different lairs");
  });

  await t.test("all 21 room setups load and their pictures exist and are served", async () => {
    const files = fs.readdirSync(content("content", "map-configs")).filter(f => f.endsWith(".json")).sort();
    assert.equal(files.length, ROOMS);
    const rooms = cat.maps.filter(m => m.url.startsWith("/content/Lairs/images/"));
    assert.equal(rooms.length, ROOMS, "the catalog lists 21 rooms");
    const broken = [], named = new Set();
    for (const f of files) {
      let setup;
      try { setup = Configuration.validateEnvelope(JSON.parse(fs.readFileSync(content("content", "map-configs", f), "utf8"))); }
      catch (e) { broken.push(`${f}: does not load (${e.message})`); continue; }
      named.add(setup.map);
      if (Configuration.campaignFilename(setup.map) !== f) broken.push(`${f}: the server looks for it as ${Configuration.campaignFilename(setup.map)}`);
      if (!fs.existsSync(content(served(setup.map)))) broken.push(`${f}: its picture ${served(setup.map)} is missing`);
      else if (await status(setup.map, true) !== 200) broken.push(`${f}: ${setup.map} is not served`);
    }
    for (const m of rooms) if (!named.has(m.url)) broken.push(`${m.name}: no room setup names its picture`);
    assert.deepEqual(broken, []);
  });

  await t.test("every candy row of content/candy.json has its card, and it is served", async () => {
    const candy = JSON.parse(fs.readFileSync(content("content", "candy.json"), "utf8"));
    const rows = [...candy.treats, ...candy.tricks];
    assert.ok(rows.length >= 2 && rows.every(r => typeof r.name === "string" && r.name), "every row has a name");
    const broken = [];
    for (const name of new Set(rows.map(r => r.name))) {
      const url = "/content/Handouts/images/Candy/" + encodeURIComponent(name) + ".webp"; // client/card-reveal.js candyPicture
      if (!fs.existsSync(content("Handouts", "images", "Candy", name + ".webp"))) broken.push(`${name}: no card picture`);
      else if (await status(url) !== 200) broken.push(`${name}: ${url} is not served to a player`);
    }
    assert.deepEqual(broken, []);
  });

  await t.test("every Essence has its card and its handout section, and the DM is sent the card", async () => {
    const types = [...new Set(cat.monsters.map(m => m.essence).filter(Boolean))].sort();
    assert.equal(types.length, DOORS, "one Essence for each lair's monster");
    const handout = [...fs.readFileSync(content("Handouts", "Essence.md"), "utf8").matchAll(/^###\s+\d+\.\s+(.+?)\s*$/gm)].map(m => m[1]).sort();
    assert.deepEqual(handout, types, "the Essence handout has a section for each Essence, and no other");
    const broken = [];
    for (const type of types) {
      const url = "/content/Handouts/images/Essences/" + encodeURIComponent(type) + ".webp"; // client/card-reveal.js essencePicture
      if (!fs.existsSync(content("Handouts", "images", "Essences", type + ".webp"))) broken.push(`${type}: no card picture`);
      else if (await status(url, true) !== 200) broken.push(`${type}: ${url} is not served to the DM`);
    }
    assert.deepEqual(broken, []);
  });
});
