// Run from repository root: node --test app/tests/die-numbered-lairs.test.js
// The Halloween lair notes are numbered by their Devil's Die door ("04 Mummy Cursed Tomb" is door 4), so the number in a
// lair's name gives the door table away. The DM's room list keeps the names and the file order (the die order); a player's
// lists the Devil's Die lairs by title, without the number, in title order, while name and url, which rooms, visits and room
// scenes are keyed by, stay the same. A campaign with no door table looks exactly as before, and the hall comes first. A
// Devil's Die lair is in a player's list only once it is revealed (the table has been in it, here): before, nothing of it.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { serve } = require("./darkness-kit.js");
const { CAMPAIGN, lairName } = require("./halloween-lairs.js");

async function catalogs(t, content) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-die-lairs-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  // the test server removes root once it has stopped (server-test-kit.js); removing it here, before that, raced its writes
  if (typeof content === "function") { const dir = path.join(root, "campaign"); content(dir); content = dir; }
  const s = await serve(t, { root, data, content });
  const dm = await s.screen("dm", "Test DM"), first = await s.screen("player", "Player One");
  // the table visits every room, so every lair is revealed; then the hall again
  const maps = dm.hello.catalog.maps;
  for (const m of [...maps.slice(1), maps[0]]) await s.dm({ type: "map", url: m.url });
  const one = await s.screen("player", "Player Two");
  return { dm: dm.hello.catalog, player: one.hello.catalog, before: first.hello.catalog };
}
const doorOf = (cat, name) => (cat.doors.find(d => d.lair === name) || {}).n;

test("the shipped Halloween lairs: the DM sees them by name in door order, a player by title only", async t => {
  const { dm, player, before } = await catalogs(t, CAMPAIGN);
  assert.equal(dm.doors.length, 20, "the door table has its twenty lairs");
  assert.deepEqual(before.maps.map(m => m.name), ["00 Start"], "before any lair is revealed, a player's list is the hall alone");
  assert.equal(player.doors, undefined, "the door table stays the DM's");
  // the DM: names as the files have them, the hall first, then the lairs, no title
  assert.equal(dm.maps[0].name, "00 Start");
  assert.ok(dm.maps.every(m => m.title === undefined));
  const lairs = dm.maps.filter(m => doorOf(dm, m.name));
  assert.equal(lairs.length, 20);
  // every lair note carries its door number in its front matter, and the door table agrees with it
  for (const m of lairs) {
    const note = fs.readFileSync(path.join(CAMPAIGN, "Lairs", m.name + ".md"), "utf8");
    assert.equal(Number((note.match(/^door:\s*(\d+)/m) || [])[1]), doorOf(dm, m.name), m.name);
  }
  // when the file numbers are the door numbers (the renumbered campaign), the DM's list runs in die order
  if (lairs.every(m => Number(m.name.slice(0, 2)) === doorOf(dm, m.name)))
    assert.deepEqual(lairs.map(m => doorOf(dm, m.name)), Array.from({ length: 20 }, (_, i) => i + 1));
  // a player: the same rooms, the same names and addresses, the hall first and untouched
  assert.deepEqual(player.maps.map(m => m.url).sort(), dm.maps.map(m => m.url).sort());
  // (a player is also sent each shown room's player line from room-scenes.json, which the DM's page reads from the file itself)
  const { scene: hallLine, ...hall } = player.maps[0];
  assert.deepEqual(hall, dm.maps[0]);
  assert.equal(typeof hallLine, "string", "the hall's player line");
  for (const m of player.maps) {
    const own = dm.maps.find(x => x.url === m.url);
    assert.equal(m.name, own.name, "the name rooms are keyed by is kept");
    if (doorOf(dm, m.name)) assert.equal(m.title, m.name.replace(/^\d\d /, ""), m.name);
    else assert.equal(m.title, undefined, m.name);
  }
  const titles = player.maps.filter(m => m.title).map(m => m.title);
  assert.deepEqual(titles, [...titles].sort((a, b) => a.localeCompare(b)), "the lairs are listed by title");
  assert.ok(titles.includes("Mummy Cursed Tomb") && titles.includes("Banshee Phantom Courtyard"));
  assert.ok(!titles.some(x => /^\d/.test(x)), "no number shows");
  // the lair's monster still links to its note under the current name
  const mummy = dm.monsters.find(x => x.name === "Mummy");
  assert.equal(mummy.lair, "/content/Lairs/" + encodeURIComponent(lairName("Mummy Cursed Tomb")) + ".md");
});

// a small campaign: the hall and two rooms, a door table when doors are given
const tiny = doors => dir => {
  const png = Buffer.from("89504e470d0a1a0a0000000d4948445200000064000000640806000000", "hex");
  fs.mkdirSync(path.join(dir, "Lairs", "images"), { recursive: true });
  fs.mkdirSync(path.join(dir, "Handouts"), { recursive: true });
  for (const name of ["00 Start", "01 Ice Hall", "02 Frozen Lake"]) {
    fs.writeFileSync(path.join(dir, "Lairs", "images", name + " map.png"), png);
    fs.writeFileSync(path.join(dir, "Lairs", name + ".md"), "# " + name.slice(3) + "\n");
  }
  if (doors) fs.writeFileSync(path.join(dir, "Handouts", "Monster-List.md"), "| d20 | Lair |\n|---|---|\n" + doors.map(([n, lair]) => `| ${n} | [[${lair}]] |`).join("\n") + "\n");
};

test("a campaign without a door table: a player's room list is the DM's, unchanged", async t => {
  const { dm, player } = await catalogs(t, tiny(null));
  assert.deepEqual(dm.doors, []);
  assert.deepEqual(player.maps, dm.maps);
  assert.deepEqual(dm.maps.map(m => m.name), ["00 Start", "01 Ice Hall", "02 Frozen Lake"]);
});

test("old and new numbering alike: only the door table's lairs lose their number, the rest keep place and name", async t => {
  const { dm, player, before } = await catalogs(t, tiny([[2, "01 Ice Hall"]]));
  assert.deepEqual(before.maps.map(m => m.name), ["00 Start", "02 Frozen Lake"], "a lair of the door table only once revealed");
  assert.deepEqual(dm.maps.map(m => m.name), ["00 Start", "01 Ice Hall", "02 Frozen Lake"]);
  assert.deepEqual(player.maps.map(m => [m.name, m.title]), [["00 Start", undefined], ["01 Ice Hall", "Ice Hall"], ["02 Frozen Lake", undefined]]);
});
