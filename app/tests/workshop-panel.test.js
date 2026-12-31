// Run from repository root: node --test app/tests/workshop-panel.test.js
// The DM's Homebrew panel (client/workshop.js) without a page: against a running server, a table is explained, corrected, installed
// and used; refusals are worded, a lost answer is asked for again with the same key, and nothing a file says becomes markup.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const UI = require("../client/workshop.js");
const { game } = require("./auth-kit.js");

const file = (name, text) => Object.assign(new Blob([text]), { name });
const pack = (version, entries, author = "Harbor Lab") => file("harbor.json", JSON.stringify({ format: "diabolic-vtt-homebrew", schemaVersion: 1, source: { id: "harbor-lab", author }, packVersion: version, ruleset: "5e-2014", license: { id: "CC0-1.0", redistribution: "allowed" }, entries }));
const item = (id, acBonus) => ({ kind: "item", id, name: id, data: { text: "x", acBonus } });
async function panel(t, env = { WORKSHOP: "1", WORKSHOP_STORE: "1" }, role = "dm") {
  const s = await game(t, { mode: "trusted", env }), screen = await s.screen(null, "role=" + role + "&name=Someone"), asked = [], sent = []; let n = 0;
  const host = { yes: true, lose: null, headers: () => ({ "X-Connection": screen.id }), confirm: q => { asked.push(q); return host.yes; }, wait: ms => new Promise(r => setTimeout(r, ms)), newKey: () => "key-" + crypto.randomUUID(), render: () => { n++; },
    fetch: async (url, o) => { sent.push([o.method || "GET", url, (o.headers || {})["Idempotency-Key"]]); const r = await fetch(s.base + url, o); if (host.lose && host.lose(o.method, url)) { host.lose = null; throw Error("The connection was lost."); } return r; } };
  return { s, screen, host, asked, sent, c: UI.controller(host) };
}

test("a table is explained, its error named by row, the good rows installed and used in the game", async t => {
  const { c, sent, s, screen } = await panel(t);
  await c.refresh(); assert.deepEqual([c.sources, c.changed()], [[], false]);
  await c.send(file("shop.csv", "Item Name,Wt.,Price\nTide Cloak,3,50 gp\nOil,2,5 zz\n"));
  assert.equal(c.file.state, "needs_mapping");
  const form = UI.HTML(c); for (const word of ["Item Name", "Tide Cloak", ">casting time<", "Check the table"]) assert.ok(form.includes(word), word);
  const columns = c.file.table.proposal.columns, mapping = { source: { id: "tide-shop", author: "Ann" }, packVersion: "1.0.0", kind: "item", units: { weight: "lb" }, columns };
  await c.map({ ...mapping, packVersion: "" }); assert.ok(!c.file.preview || !c.file.preview.usable);
  await c.map(mapping);
  let html = UI.HTML(c); assert.match(html, /Row 3, Price:/); assert.match(html, /data-w="install" disabled/);
  await c.choose("valid"); assert.equal(c.file.preview.usable, true); assert.match(UI.HTML(c), /data-w="install">Install 1 entry</);
  assert.equal(await c.install(), true, c.message); assert.equal(c.file, null);
  assert.deepEqual([c.sources[0].inGame === c.sources[0].releases[0].releaseId, c.changed()], [true, false], "installed, and in the game at once");
  assert.match(c.message, /Every game has it now/);
  assert.equal(await c.use(), true); assert.equal(c.sources[0].inGame, c.sources[0].releases[0].releaseId); assert.equal(c.changed(), false);
  const list = await s.req("/api/rules-catalog?kind=item&role=dm", { headers: { "x-connection": screen.id } }); assert.ok(list[1].options.some(o => o.id === "hb-tide-shop:item:tide-cloak"));
  assert.ok(sent.every(([, url]) => url.startsWith("/api/v1/workshop/")));
});

test("a lost answer is asked for again with the same key; heroes who would lose something are named first; a clash asks which one counts", async t => {
  const { c, host, sent, asked, s, screen } = await panel(t); await c.refresh();
  await c.send(pack("1", [item("cloak", 1)])); host.lose = (m, url) => m === "POST" && /install$/.test(url);
  assert.equal(await c.install(), false); assert.match(c.message, /lost/); assert.equal(await c.install(), true, c.message);
  const keys = sent.filter(([, url]) => /install$/.test(url)).map(x => x[2]); assert.equal(keys.length, 2); assert.equal(keys[0], keys[1]); assert.equal(c.sources[0].releases.length, 1);
  await c.use();
  const build = { version: 1, ruleset: "5e-2014", race: { id: "human" }, classes: [{ classId: "fighter", level: 1 }], advancement: [{ classId: "fighter" }], baseAbilities: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 }, equipment: [{ id: "hb-harbor-lab:item:cloak", equipped: true }] };
  assert.equal((await s.act(null, { type: "sheet", sheet: { id: "hero-0001", name: "Mara", build } }, screen.id))[0], 204);
  const key = c.sources[0].sourceKey, one = c.picked[key];
  host.yes = false; c.pick(key, ""); await c.use(); assert.match(asked[0], /cloak: Mara/); assert.equal(c.sources[0].inGame, one, "said no: as it was");
  // the same collection id from somebody else
  c.pick(key, one); await c.send(pack("1", [item("cloak", 5)], "Somebody <b>Else</b>")); assert.equal(await c.install(), true, c.message);
  assert.equal(await c.use(), false); assert.deepEqual(c.clash.keys, ["hb-harbor-lab:item:cloak"]);
  const html = UI.HTML(c); assert.match(html, /1 entry is in two collections/); assert.ok(!html.includes("<b>Else"));
  const other = Object.values(c.picked).find(r => r !== one); assert.equal(await c.use(other), true, c.message); assert.equal(c.clash, null);
  host.yes = true; for (const k of Object.keys(c.picked)) c.pick(k, ""); assert.equal(await c.use(), true); assert.match(c.message, /no homebrew/);
});

test("without the Workshop, or on a player's screen, there is no panel; with checking alone nothing can be installed", async t => {
  const off = await panel(t, {}); assert.equal(await off.c.look(), false);
  const player = await panel(t, { WORKSHOP: "1" }, "player"); assert.equal(await player.c.look(), false);
  const { c } = await panel(t, { WORKSHOP: "1" }); await c.refresh(); assert.equal(c.sources, null);
  await c.send(pack("1", [item("cloak", 1), item("bad", "much")]));
  assert.match(UI.HTML(c), /WORKSHOP_STORE is off/); assert.match(UI.HTML(c), /<b>bad, ac bonus:<\/b>/);
  await c.send(file("notes.txt", "hello")); assert.ok(UI.HTML(c).includes("to put right in the file"));
  await c.close(); assert.equal(c.file, null);
});

test("the page has the panel for the DM only, hidden until the server says there is a Workshop", () => {
  const read = f => fs.readFileSync(path.join(__dirname, "../client", f), "utf8"), html = read("index.html");
  assert.match(html, /<details id="workshop" class="dm-only" hidden><\/details>/); assert.match(html, /<script src="workshop\.js"><\/script>/); assert.match(read("app.js"), /WorkshopPanel\.joined\(\)/);
});

test("a file is taken though the panel was drawn again while it was being looked for, and waits while the lists are read", () => {
  const field = () => ({ files: [], on: null, addEventListener(type, f) { assert.equal(type, "change"); this.on = f; } }), old = field(), now = field(), sent = [], later = [];
  const c = { busy: "Reading...", send: f => sent.push(f) };
  UI.listenForFile({ querySelector: () => old }, c, f => later.push(f)); UI.listenForFile({ querySelector: () => now }, c, f => later.push(f)); // drawn twice
  old.on(); assert.deepEqual([sent, later], [[], []], "nothing was chosen"); old.files = ["lamps.json"]; old.on(); assert.deepEqual(sent, []); later.shift()(); assert.deepEqual(sent, []);
  c.busy = ""; later.shift()(); assert.deepEqual([sent, later], [["lamps.json"], []]);
  now.files = ["more.csv"]; now.on(); assert.deepEqual(sent, ["lamps.json", "more.csv"]);
  UI.listenForFile({ querySelector: () => null }, c); // while something is being checked there is no such field
});
