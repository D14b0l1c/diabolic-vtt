// Run from repository root: node --test app/tests/storage/play-screens.test.js
// What the screens are told while the server plays from the database, where that once was not what had been saved. Every server that this
// file starts plays from the database (app/tests/on-database/hook.js).
"use strict";
require("../on-database/hook.js");
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { DM, OTHER, fixture, until } = require("../darkness-kit.js");
const { stocked } = require("./storage-kit.js");

const TIME = { timeout: 170000 };
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
// The table of darkness-kit.js, with what can go wrong at a commit (commit-faults.js): f.next(what), f.well()
async function table(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-play-")), fault = path.join(dir, "fault");
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const f = await fixture(t, { configuration: null, env: { NODE_OPTIONS: "--require " + JSON.stringify(path.join(__dirname, "commit-faults.js")), FAULT_FILE: fault } }); await stocked(f.data);
  f.next = what => fs.writeFileSync(fault, what); f.well = () => fs.rmSync(fault, { force: true });
  return f;
}

test("a deleted map is gone from every list with the answer, although its picture goes only when the change is saved; if it is not saved the map stays", TIME, async t => {
  const f = await table(t), { one } = await f.players(), h = { ...DM, "Content-Type": "application/json" };
  const map = await (await fetch(f.base + "/api/map-upload", { method: "POST", headers: { ...h, "X-Map-Name": "Cellar" }, body: PNG })).json();
  const remove = () => fetch(f.base + "/api/map-manage", { method: "POST", headers: h, body: JSON.stringify({ type: "delete", url: map.url }) });
  const listed = async () => (await (await fetch(f.base + "/api/catalog")).json()).maps.some(m => m.url === map.url), picture = path.join(f.data, "map-uploads", decodeURIComponent(map.url.slice(13)));
  const told = () => one.messages.filter(m => m.type === "catalog").at(-1)?.catalog.maps.some(m => m.url === map.url);
  await until("the player has the new map", told);
  f.next("full");
  assert.equal((await remove()).status, 503);
  assert.deepEqual([await listed(), fs.existsSync(picture)], [true, true]);
  f.well();
  await until("it is saved", async () => (await remove()).status === 204);
  assert.deepEqual([await listed(), fs.existsSync(picture)], [false, false]);
  await until("the player's list is without it", () => told() === false, 3000);
});

test("the line that says which creatures came is told also when the disk is full just at that moment", TIME, async t => {
  const f = await table(t), rules = path.join(f.data, "..", "content", "content");
  fs.mkdirSync(rules, { recursive: true });
  fs.writeFileSync(path.join(rules, "encounters.json"), JSON.stringify({ version: 1, level: "campaign", tables: [{ name: "Grumbles", creature: "Grumble", token: "/g.png", dice: { encounter: 20, count: 4, behaviour: 6 },
    outcomes: [{ from: 1, to: 20, kind: "none" }], behaviours: [{ text: "Waiting", group: "guarding" }], maps: { "01 Other": { once: true } } }] }));
  await f.restart();
  const { one } = await f.players(), lines = async () => (await f.saved()).chat.filter(c => c.appeared).length;
  f.next("slow");
  const going = f.dm({ type: "map", url: OTHER });
  await new Promise(r => setTimeout(r, 200));
  f.next("full"); // the creatures are saved, and the line is not
  await going;
  await until("the line could not be saved", () => /THE CHANGE WAS NOT SAVED/.test(f.output));
  f.well();
  await until("it is told", () => one.messages.some(m => m.type === "chat" && m.entry.appeared), 20000);
  assert.equal(await lines(), 1);
});
