// Run from repository root: node --test app/tests/reveal-areas-server.test.js
// Areas the DM reveals or hides by hand, on a running server (engine/reveal-areas.js with the server's sight and exploration).
// A hide patch is dark for every player and its tokens are withheld; a reveal patch is explored for every player and shows
// no token by itself. The DM's view, a map with vision off and the stored exploration are left alone.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Exploration = require("../engine/exploration.js");
const { DM, HALL, OTHER, room, sheet, fixture } = require("./darkness-kit.js");

const GRID = { squaresAcross: 20, width: 1000, height: 1000 }, ONE = "hero-00a", TWO = "hero-00b";
const index = (col, row) => row * 20 + col;
// a rectangle of whole squares (50 pixels each) in fractions of the picture
const squares = (col, row, w = 1, h = 1) => ({ x: col / 20, y: row / 20, w: w / 20, h: h / 20 });
const cells = (col, row, w = 1, h = 1) => { const out = []; for (let r = row; r < row + h; r++) for (let c = col; c < col + w; c++) out.push(index(c, r)); return out; };
const patch = (kind, ...at) => ({ kind, rect: squares(...at) });
const set = text => Exploration.decode(text, GRID);
const listed = text => Exploration.fogFor({ explored: set(text), visibleNow: [], grid: GRID }).exploredNotVisible;
const names = screen => screen.state().tokens.filter(k => k.map === HALL).map(k => k.name).sort();
const view = screen => { const { tokens, sheets, sight, explored, init } = screen.state(); return JSON.parse(JSON.stringify({ tokens, sheets, sight, explored, init })); };
const since = (screen, from) => screen.raw.slice(from);

// Hero A stands in the left half of the hall and Hero B in the right half, a closed door between them. Ghoul Left and the
// DM's Built Beast (a monster sheet) stand in squares (2,4) and (3,5), where Hero A sees them; Ghoul Right in (17,4).
async function hall(t, options) {
  const f = await fixture(t, options);
  await f.dm({ type: "autoFight", on: false }); // these tests place their own monsters and run their own turns: nothing comes or starts by itself
  f.add = async (kind, ...at) => f.dm({ type: "revealAreaAdd", map: HALL, patch: patch(kind, ...at) });
  if (options && options.state) return f;
  await f.dm({ type: "sheet", sheet: sheet("beast-01", "Built Beast", { role: "monster" }) });
  await f.dm({ type: "add", name: "Ghoul Left", kind: "monster", map: HALL, x: 0.125, y: 0.225, hpMax: 10, url: "" });
  await f.dm({ type: "add", name: "Built Beast", kind: "monster", map: HALL, x: 0.175, y: 0.275, hpMax: 10, url: "", sheetId: "beast-01" });
  await f.dm({ type: "add", name: "Ghoul Right", kind: "monster", map: HALL, x: 0.875, y: 0.225, hpMax: 10, url: "" });
  await f.sync(f.watcher);
  return f;
}
const DEN = [2, 4, 2, 2]; // the four squares the two monsters on the left stand in

const DM_REFUSED = [403, JSON.stringify({ error: { code: "DM_REQUIRED", message: "Only the DM can do that." } })]; // a DM action from a player

test("a hide patch is dark for a player who would see it, and its tokens, sheets and initiative lines are withheld", async t => {
  const f = await hall(t);
  const { one, two, table } = await f.players();
  await f.dm({ type: "initRoll", map: HALL });
  await f.sync(one, two, table, f.watcher);
  assert.deepEqual(names(one), ["Built Beast", "Ghoul Left", "Hero A"]);
  assert.ok(one.state().sheets.some(s => s.id === "beast-01"));
  assert.equal(one.state().sight.hide, undefined, "no patch: nothing more is sent");
  for (const i of cells(...DEN)) assert.ok(Exploration.has(set(one.state().explored), i));
  assert.deepEqual(one.state().init[HALL].order.map(o => o.name).sort(), ["Built Beast", "Ghoul Left", "Hero A"]);
  const stored = (await f.saved()).exploration;
  await f.sync(one, two, table, f.watcher);
  const before = view(one), marks = [one, two, table].map(c => c.raw.length);

  await f.add("hide", ...DEN);
  await f.sync(one, two, table, f.watcher);
  assert.deepEqual(names(one), ["Hero A"]);
  assert.deepEqual(names(table), ["Ghoul Right", "Hero A", "Hero B"]);
  assert.equal(one.state().sheets.some(s => s.id === "beast-01"), false, "the limited sheet goes with its token");
  assert.deepEqual(one.state().init[HALL].order.map(o => o.name), ["Hero A"], "and so do their places in the initiative");
  assert.deepEqual(listed(one.state().sight.hide), cells(...DEN), "the hidden squares, for the screen to draw dark");
  assert.deepEqual(one.state().sight.see, before.sight.see, "the shape of what the hero sees is the same");
  for (const c of [one, table]) for (const i of cells(...DEN)) assert.equal(Exploration.has(set(c.state().explored), i), false, "not explored either");
  assert.equal(Exploration.count(set(one.state().explored)), 196);
  assert.equal(two.state().sight.hide, one.state().sight.hide, "every player in the room is sent the same hidden squares");
  [one, two, table].forEach((c, i) => {
    const text = since(c, marks[i]);
    for (const word of ["Ghoul Left", "Built Beast", "beast-01", "revealAreas"]) assert.equal(text.includes(word), false, c.name + " is sent nothing of " + word);
  });
  // the DM has everything, and the list
  assert.deepEqual(names(f.watcher), ["Built Beast", "Ghoul Left", "Ghoul Right", "Hero A", "Hero B"]);
  assert.deepEqual(f.watcher.state().revealAreas, { [HALL]: [patch("hide", ...DEN)] });
  assert.equal(f.watcher.state().sight, undefined);
  // the stored exploration is as it was: taking the patch away brings everything back
  assert.deepEqual((await f.saved()).exploration, stored);
  await f.dm({ type: "revealAreaRemove", map: HALL, index: 0 });
  await f.sync(one, f.watcher);
  assert.deepEqual(view(one), before);
  assert.deepEqual(f.watcher.state().revealAreas, {});
});

test("a hero's own token is never withheld from its own player, but it is from the others; what is hidden is not explored meanwhile", async t => {
  const f = await hall(t, { configuration: room("open") });
  const { one, two, table } = await f.players();
  assert.ok(names(two).includes("Hero A"), "through the open door");
  await f.add("hide", 4, 10); // the square Hero A stands in
  await f.sync(one, two, table);
  assert.ok(names(one).includes("Hero A"));
  assert.ok(names(table).includes("Hero A"), "the table view is every hero's own");
  assert.equal(names(two).includes("Hero A"), false);
  // Hero A walks on into the right half; a hidden corner there is never recorded for it
  await f.add("hide", 18, 18, 2, 2);
  await f.move("Hero A", 0.775, 0.725);
  await f.sync(one);
  const saved = Exploration.decode((await f.saved()).exploration.maps[HALL][ONE], GRID);
  for (const i of cells(18, 18, 2, 2)) assert.equal(Exploration.has(saved, i), false);
  assert.ok(Exploration.has(saved, index(17, 17)));
  await f.dm({ type: "revealAreasClear", map: HALL });
  await f.sync(one);
  for (const i of cells(18, 18, 2, 2)) assert.ok(Exploration.has(set(one.state().explored), i), "shown again: seen from now on");
});

test("a reveal patch is explored for a hero that never went there, and shows no token that is not seen", async t => {
  const f = await hall(t);
  const { one, two, table } = await f.players();
  const before = view(one), stored = (await f.saved()).exploration, far = cells(17, 4, 2, 2);
  for (const i of far) assert.equal(Exploration.has(set(one.state().explored), i), false);
  await f.add("reveal", 17, 4, 2, 2);
  await f.sync(one, two, table, f.watcher);
  for (const c of [one, two, table]) for (const i of far) assert.ok(Exploration.has(set(c.state().explored), i), c.name);
  assert.equal(Exploration.count(set(one.state().explored)), 204);
  assert.deepEqual(names(one), ["Built Beast", "Ghoul Left", "Hero A"], "Ghoul Right stands in the revealed area and is still not seen");
  assert.deepEqual(one.state().sight, before.sight, "what the hero sees now is unchanged, and no hidden squares are sent");
  assert.equal(one.raw.includes("Ghoul Right"), false);
  assert.deepEqual((await f.saved()).exploration, stored, "the stored exploration is not rewritten");
  await f.dm({ type: "revealAreasClear", map: HALL });
  await f.sync(one, f.watcher);
  assert.deepEqual(view(one), before);
});

test("the later patch wins; a square that was hidden at all is never seen now", async t => {
  const f = await hall(t);
  const { one } = await f.players();
  // hide, then reveal the same squares: remembered, not dark, but still not seen
  await f.add("hide", ...DEN);
  await f.add("reveal", ...DEN);
  await f.sync(one);
  for (const i of cells(...DEN)) assert.ok(Exploration.has(set(one.state().explored), i));
  assert.deepEqual(listed(one.state().sight.hide), cells(...DEN));
  assert.deepEqual(names(one), ["Hero A"]);
  // reveal, then hide, on the far side: dark
  await f.add("reveal", 17, 4, 2, 2);
  await f.add("hide", 17, 4, 2, 1);
  await f.sync(one);
  const e = set(one.state().explored);
  assert.deepEqual(cells(17, 4, 2, 2).map(i => Exploration.has(e, i)), [false, false, true, true]);
  // taking out the reveal in the middle of the list leaves the others in their order
  await f.dm({ type: "revealAreaRemove", map: HALL, index: 1 });
  await f.sync(one, f.watcher);
  assert.deepEqual(f.watcher.state().revealAreas[HALL], [patch("hide", ...DEN), patch("reveal", 17, 4, 2, 2), patch("hide", 17, 4, 2, 1)]);
  for (const i of cells(...DEN)) assert.equal(Exploration.has(set(one.state().explored), i), false);
});

test("the patches are saved with the game and are there after a restart; what cannot be done is refused in words", async t => {
  const f = await hall(t);
  await f.add("hide", ...DEN);
  await f.add("reveal", 17, 4, 2, 2);
  const list = [patch("hide", ...DEN), patch("reveal", 17, 4, 2, 2)];
  assert.deepEqual((await f.saved()).revealAreas, { [HALL]: list });
  for (const [a, words] of [[{ type: "revealAreaRemove", map: HALL, index: 2 }, /index/], [{ type: "revealAreaRemove", map: HALL }, /index/],
    [{ type: "revealAreaAdd", map: HALL, patch: { kind: "hide", rect: { x: 0.9, y: 0, w: 0.2, h: 0.1 } } }, /inside the picture/],
    [{ type: "revealAreaAdd", map: HALL, patch: { kind: "show", rect: squares(0, 0) } }, /reveal or hide/], [{ type: "revealAreaAdd", map: HALL }, /patch/]]) {
    const [status, text] = await f.action(a);
    assert.equal(status, 400, JSON.stringify(a)); assert.match(text, words);
  }
  assert.deepEqual(await f.action({ type: "revealAreaAdd", map: "/content/no-such-map.png", patch: patch("hide", 0, 0) }), [204, ""], "an unknown map: nothing happens");
  await f.restart();
  assert.deepEqual(f.watcher.state().revealAreas, { [HALL]: list });
  const { one } = await f.players();
  assert.deepEqual(names(one), ["Hero A"]);
  assert.deepEqual(listed(one.state().sight.hide), cells(...DEN));
  assert.ok(Exploration.has(set(one.state().explored), index(17, 4)));
  assert.equal(one.raw.includes("Ghoul Left"), false);
});

test("players are refused, as for the DM's other actions, and are never sent the list", async t => {
  const f = await hall(t);
  const { one } = await f.players();
  await f.add("reveal", 17, 4);
  await f.sync(one, f.watcher);
  const before = view(one), from = f.watcher.raw.length;
  for (const a of [{ type: "revealAreaAdd", map: HALL, patch: patch("reveal", 0, 0, 20, 20) }, { type: "revealAreaRemove", map: HALL, index: 0 }, { type: "revealAreasClear", map: HALL }])
    assert.deepEqual(await f.action(a, "Player One", "player"), DM_REFUSED, a.type);
  await f.sync(one, f.watcher);
  assert.deepEqual(f.watcher.state().revealAreas, { [HALL]: [patch("reveal", 17, 4)] });
  assert.equal(since(f.watcher, from).includes('"type":"state"'), false, "nothing was sent for them");
  assert.deepEqual(view(one), before);
  assert.equal(one.raw.includes("revealAreas"), false);
});

test("with vision off on a map the patches do nothing and nothing of them is sent", async t => {
  const f = await hall(t, { enabled: false });
  const { one, table } = await f.players();
  const before = view(one);
  await f.add("hide", ...DEN);
  await f.add("reveal", 17, 4);
  await f.dm({ type: "revealAreaAdd", map: OTHER, patch: patch("hide", 0, 0, 20, 20) });
  await f.sync(one, table, f.watcher);
  assert.deepEqual(view(one), before);
  assert.deepEqual(names(table), ["Built Beast", "Ghoul Left", "Ghoul Right", "Hero A", "Hero B"]);
  for (const c of [one, table]) for (const word of ['"sight"', '"explored"', '"hide"', "revealAreas"]) assert.equal(c.raw.includes(word), false, word);
  assert.deepEqual(Object.keys(f.watcher.state().revealAreas).sort(), [HALL, OTHER].sort(), "they are kept for when vision is switched on");
  // switched on: they work at once
  await f.config({ type: "toggle", url: HALL, enabled: true });
  await f.sync(one);
  assert.deepEqual(names(one), ["Hero A"]);
  assert.deepEqual(listed(one.state().sight.hide), cells(...DEN));
});

test("the DM's preview of a hero is what that hero's player has", async t => {
  const f = await hall(t, { configuration: room("open") });
  const { one, two } = await f.players();
  await f.add("hide", ...DEN);
  await f.add("reveal", 17, 0, 3, 3);
  await f.add("hide", 4, 10);
  await f.sync(one, two);
  for (const [hero, screen] of [[ONE, one], [TWO, two]]) {
    const r = await fetch(f.base + "/api/hero-preview?map=" + encodeURIComponent(HALL) + "&hero=" + hero, { headers: DM });
    assert.equal(r.status, 200);
    const v = await r.json(), s = screen.state();
    assert.equal(v.ok, true);
    assert.deepEqual([...v.tokenIds].sort(), s.tokens.filter(k => k.map === HALL).map(k => k.id).sort(), hero);
    assert.deepEqual({ map: HALL, ...v.sight }, s.sight);
    assert.deepEqual(listed(v.sight.hide), [...cells(...DEN), index(4, 10)].sort((a, b) => a - b));
    assert.equal(v.explored, s.explored);
    assert.equal(v.exploredCount, Exploration.count(set(v.explored)));
  }
  assert.equal(names(two).includes("Hero A"), false);
});

test("a save from before this loads as it is; a list that cannot be read is left out; a 201st patch is refused", async t => {
  const full = Array.from({ length: 200 }, (_, i) => patch(i % 2 ? "hide" : "reveal", i % 20, Math.floor(i / 20)));
  const old = { map: HALL, tokens: [], chat: [], sheets: [sheet(ONE, "Hero A", { owner: "Player One", room: HALL })], grid: { [HALL]: 20 }, visionEnabled: {} };
  const f = await hall(t, { state: old });
  assert.deepEqual(f.watcher.state().revealAreas, {});
  assert.deepEqual(f.watcher.state().sheets.map(s => s.name), ["Hero A"]);
  assert.equal("revealAreas" in old, false);
  const g = await hall(t, { state: { ...old, revealAreas: { [HALL]: full, [OTHER]: [{ kind: "hide", rect: { x: 0, y: 0, w: 2, h: 1 } }], "/content/gone.png": "what" } } });
  assert.deepEqual(g.watcher.state().revealAreas, { [HALL]: full });
  assert.match(g.output, /hand-made areas for .*01%20Other.* could not be used/);
  const [status, text] = await g.action({ type: "revealAreaAdd", map: HALL, patch: patch("hide", 0, 19) });
  assert.equal(status, 400); assert.match(text, /At most 200/);
  await g.dm({ type: "revealAreaRemove", map: HALL, index: 199 });
  await g.add("hide", 0, 19);
  await g.sync(g.watcher);
  assert.equal(g.watcher.state().revealAreas[HALL].length, 200);
  const h = await hall(t, { state: { ...old, revealAreas: [1, 2] } });
  assert.deepEqual(h.watcher.state().revealAreas, {});
});
