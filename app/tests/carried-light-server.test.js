// Run from repository root: node --test app/tests/carried-light-server.test.js
// A hero carrying a light on a running server: the "carryLight" action, who may send it, and what it does to the sight the
// players are sent where vision is applied to a dark room. The choice is saved with the game.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const CarriedLight = require("../engine/carried-light.js");
const { DM, HALL, OTHER, seg, envelope, sheet, until, fixture } = require("./darkness-kit.js");

const ONE = "hero-00a", TWO = "hero-00b", THREE = "hero-00c";
// A dark hall with a wall down the middle and no light of its own. Hero A and Hero C stand in the left half, 40 feet apart;
// Hero B stands in the right half, behind the wall.
const DARK = envelope(HALL, { ambient: "dark", walls: [seg(0.5, 0, 0.5, 1)] });
const xs = poly => poly.map(p => p.x);
const see = screen => screen.state().sight.see;
// the lit areas a screen's one hero is sent; none while it sees nothing
const lit = screen => see(screen).flatMap(r => r.lit);
const names = screen => screen.state().tokens.filter(k => k.map === HALL).map(k => k.name).sort();
const told = screen => screen.state().carriedLights ?? {}; // the key is sent only when there is something in it
const carry = (f, id, source, who, role) => f.action({ type: "carryLight", id, source }, who, role);
async function hall(t, options = {}) {
  const f = await fixture(t, { configuration: DARK, ...options });
  if (!options.state) {
    await f.dm({ type: "sheet", owner: "Player Three", sheet: sheet(THREE, "Hero C") });
    await f.sync(f.watcher);
    await f.move("Hero C", 0.225, 0.125);
  }
  f.three = async () => {
    const screens = await f.players(), three = await f.screen("player", "Player Three", THREE);
    await f.sync(three);
    return { ...screens, three };
  };
  return f;
}
async function preview(f, hero) {
  const r = await fetch(f.base + "/api/hero-preview?map=" + encodeURIComponent(HALL) + "&hero=" + hero, { headers: DM });
  assert.equal(r.status, 200);
  return r.json();
}


test("a torch lights a dark room for every hero with a line of sight to it, moves with its bearer, and goes out again", async t => {
  const f = await hall(t);
  const { one, two, three, table } = await f.three();
  const dark = [one, two, three, table].map(s => s.state().sight);
  for (const s of [one, two, three, table]) assert.deepEqual(s.state().sight, { map: HALL, ambient: "dark", see: [] }, s.name + ": nothing is seen in the dark");
  assert.deepEqual([names(one), names(two), names(three)], [["Hero A"], ["Hero B"], ["Hero C"]], "each hero has its own token only");
  for (const s of [one, two, three, table, f.watcher]) assert.equal(s.raw.includes("carriedLights"), false, s.name + ": nobody carries a light, nothing is sent of it");
  const explored = three.state().explored;

  // Player One lights a torch for their own hero
  assert.deepEqual(await carry(f, ONE, "torch", "Player One", "player"), [204, ""]);
  await until("the torch is seen", () => lit(one).length === 1 && lit(three).length === 1);
  await f.sync(one, two, three, table);
  const area = lit(one)[0];
  assert.ok(Math.min(...xs(area)) < 0.1 && Math.max(...xs(area)) <= 0.5, "40 feet around Hero A, stopped by the wall");
  assert.deepEqual(lit(three), [area], "Hero C, with a line of sight to it, is sent the same lit area");
  assert.deepEqual(names(three), ["Hero A", "Hero C"], "and now sees the hero carrying it");
  assert.deepEqual(names(one), ["Hero A", "Hero C"], "who sees Hero C at the edge of the light");
  assert.notEqual(three.state().explored, explored, "what the torch shows counts as explored");
  // behind the wall: Hero B's line of sight stays on its own side, the light on the other, and no token is gained
  assert.ok(see(two).every(r => Math.min(...xs(r.los)) >= 0.5) && lit(two).every(a => Math.max(...xs(a)) <= 0.5));
  assert.deepEqual(names(two), ["Hero B"]);
  assert.equal(two.state().explored, two.hello.state.explored, "and nothing more is explored there");
  // who is told of the choice: the DM, and the player whose hero it is
  assert.deepEqual(told(f.watcher), { [ONE]: "torch" });
  assert.deepEqual([one, two, three, table].map(told), [{ [ONE]: "torch" }, {}, {}, {}]);
  for (const s of [one, two, three, table]) assert.equal(/"(lights|brightFeet|dimFeet|position)"/.test(s.raw), false, s.name + ": no light is named");
  // the DM's hero preview is made with the same lights
  const seen = await preview(f, THREE);
  assert.equal(seen.ok, true);
  assert.deepEqual(seen.sight.see, see(three));
  assert.equal(seen.tokenIds.length, 2);

  // the bearer walks to the far end: the light goes with it, and Hero C is left in the dark
  await f.move("Hero A", 0.225, 0.925);
  await until("the lit area moved", () => { assert.notDeepEqual(lit(three), [area]); return lit(three).length === 1; });
  await f.sync(one, two, three);
  assert.ok(Math.min(...lit(three)[0].map(p => p.y)) > Math.min(...area.map(p => p.y)));
  assert.deepEqual(lit(one), lit(three));
  assert.deepEqual(names(three), ["Hero A", "Hero C"], "the bearer is seen from afar, standing in its own light");
  assert.deepEqual(names(one), ["Hero A"], "but no longer sees Hero C, 80 feet away in the dark");

  // put out: everything is as it was before the torch
  await f.move("Hero A", 0.225, 0.525);
  assert.deepEqual(await carry(f, ONE, "", "Player One", "player"), [204, ""]);
  await until("dark again", () => see(one).length === 0);
  await f.sync(one, two, three, table);
  assert.deepEqual([one, two, three, table].map(s => s.state().sight), dark);
  assert.deepEqual([names(one), names(two), names(three)], [["Hero A"], ["Hero B"], ["Hero C"]]);
  for (const s of [one, two, three, table, f.watcher]) assert.deepEqual(told(s), {}, s.name);
  assert.deepEqual((await f.saved()).carriedLights, {});
  assert.equal(f.output.includes("Carried lights"), false, "nothing was logged");
});

test("the DM chooses for any hero, a player for their own hero only, and only a known light", async t => {
  const f = await hall(t);
  const { one, two } = await f.three();
  const kept = async (expected, why) => { await f.sync(f.watcher, one, two); assert.deepEqual(told(f.watcher), expected, why); };
  const refused = (r, text) => assert.deepEqual(r, [400, text]);
  const NOT_YOURS = "Only the DM or this hero's own player can change the light it carries.", UNKNOWN = "That is not a light a hero can carry.", GONE = "That hero is no longer in the game.";
  refused(await carry(f, ONE, "torch", "Player Two", "player"), NOT_YOURS);
  refused(await carry(f, ONE, "torch", "Table", "player"), NOT_YOURS);
  await kept({}, "another player's hero is not lit");
  assert.equal(see(one).length, 0);
  // every known source, by the hero's own player
  for (const key of Object.keys(CarriedLight.sources())) {
    assert.deepEqual(await carry(f, ONE, key, "Player One", "player"), [204, ""], key);
    await kept({ [ONE]: key });
  }
  for (const bad of ["bonfire", "Torch", "toString", "__proto__", 7, true, ["torch"], { key: "torch" }, undefined]) {
    refused(await carry(f, ONE, bad, "Player One", "player"), UNKNOWN);
    refused(await carry(f, ONE, bad), UNKNOWN);
  }
  await kept({ [ONE]: "light" }, "a refused choice changes nothing");
  // the DM for any hero; a player cannot put out another hero's light either
  assert.deepEqual(await carry(f, TWO, "lamp"), [204, ""]);
  refused(await carry(f, TWO, null, "Player One", "player"), NOT_YOURS);
  await kept({ [ONE]: "light", [TWO]: "lamp" });
  assert.deepEqual([told(one), told(two)], [{ [ONE]: "light" }, { [TWO]: "lamp" }], "each player is told of their own hero's");
  assert.deepEqual(await carry(f, ONE, null), [204, ""], "null clears as well");
  await kept({ [TWO]: "lamp" });
  // not a hero: an NPC, a companion, no sheet at all
  await f.dm({ type: "sheet", sheet: sheet("wolf-001", "Wolf", { role: "npc", companionOf: ONE }) });
  for (const id of ["wolf-001", "no-such-hero", "", undefined, "__proto__"]) {
    refused(await carry(f, id, "torch"), GONE);
    refused(await carry(f, id, "torch", "Player One", "player"), GONE);
  }
  await kept({ [TWO]: "lamp" });
  // a deleted hero's light goes with it
  await f.dm({ type: "sheetDelete", id: TWO });
  await kept({});
  assert.deepEqual((await f.saved()).carriedLights, {});
});

test("the choice is saved with the game, comes back after a restart and goes with the hero into another room", async t => {
  const f = await hall(t);
  let { one, three } = await f.three();
  await f.dm({ type: "carryLight", id: ONE, source: "hooded-lantern" });
  await until("lit", () => lit(three).length === 1);
  const before = see(three);
  assert.deepEqual((await f.saved()).carriedLights, { [ONE]: "hooded-lantern" });
  await f.restart();
  one = await f.screen("player", "Player One", ONE); three = await f.screen("player", "Player Three", THREE);
  assert.deepEqual(see(three), before, "the first view after the start is lit as before");
  assert.deepEqual([told(f.watcher), told(one), told(three)], [{ [ONE]: "hooded-lantern" }, { [ONE]: "hooded-lantern" }, {}]);
  // the bearer is sent to a room without vision: the hall is dark again, and lit again when it comes back
  await f.dm({ type: "room", id: ONE, url: OTHER });
  await until("dark", () => see(three).length === 0);
  assert.equal("sight" in one.state(), false, "the room without vision is sent as ever");
  await f.dm({ type: "room", id: ONE, url: HALL });
  await until("lit again", () => lit(three).length === 1);
  // a hero the DM hides gives no light away
  await f.dm({ type: "update", id: f.token("Hero A").id, hidden: true });
  await until("dark", () => see(three).length === 0);
  await f.dm({ type: "update", id: f.token("Hero A").id, hidden: false });
  await until("lit again", () => lit(three).length === 1);
  // a token removed and placed again is a new token: the light is the hero's, not the token's
  const was = f.token("Hero A").id;
  await f.dm({ type: "remove", id: was });
  await until("dark", () => see(three).length === 0);
  await f.dm({ type: "place", id: ONE });
  await until("lit again", () => lit(three).length === 1);
  await f.sync(f.watcher);
  assert.notEqual(f.token("Hero A").id, was);
});

test("where vision is off, and in a room in bright light, a carried light changes nothing that is sent", async t => {
  for (const options of [{ enabled: false }, { configuration: envelope(HALL, { walls: [seg(0.5, 0, 0.5, 1)] }) }]) {
    const f = await hall(t, options);
    const { one, two, three, table } = await f.three();
    const screens = [one, two, three, table], view = s => { const { carriedLights, chat, ...rest } = s.state(); return rest; };
    const before = screens.map(view);
    await f.dm({ type: "carryLight", id: ONE, source: "torch" });
    await f.dm({ type: "carryLight", id: THREE, source: "candle" });
    await until("told", () => told(one)[ONE] === "torch");
    await f.sync(...screens);
    assert.deepEqual(screens.map(view), before);
    assert.equal("sight" in one.state(), options.enabled !== false);
    assert.deepEqual(told(f.watcher), { [ONE]: "torch", [THREE]: "candle" });
  }
});

test("a saved game from before carried lights loads as it was, and one with a damaged entry is not harmed by it", async t => {
  const first = await hall(t);
  const old = await first.saved();
  await first.stop();
  assert.deepEqual(old.carriedLights, {});
  delete old.carriedLights;
  const strip = game => { const { carriedLights, chat, exploration, guided, ...rest } = game; return rest; };
  for (const [carriedLights, expected] of [[undefined, {}], [["torch"], {}], ["torch", {}], [null, {}],
    [{ [ONE]: "bonfire", [TWO]: 7, "no-such-hero": "torch", [THREE]: "candle" }, { [THREE]: "candle" }]]) {
    const f = await fixture(t, { configuration: DARK, state: carriedLights === undefined ? old : { ...old, carriedLights } });
    const three = await f.screen("player", "Player Three", THREE);
    assert.deepEqual(told(f.watcher), expected, JSON.stringify(carriedLights));
    assert.deepEqual(f.watcher.state().tokens, old.tokens);
    assert.deepEqual(f.watcher.state().sheets, old.sheets);
    assert.deepEqual(strip(await f.saved()), strip(old), "everything else is saved as it was loaded");
    const own = THREE in expected ? 1 : 0; // Hero C's candle, the one entry that could be used
    assert.deepEqual([three.state().sight.ambient, lit(three).length], ["dark", own], "vision is still on for the hall, and it is dark");
    await f.dm({ type: "carryLight", id: ONE, source: "torch" });
    await until("lit", () => lit(three).length === own + 1);
    assert.equal(f.output.includes("Carried lights"), false);
    await f.stop();
  }
});

test("a room with no place left for another light: the carried one is left out and the DM alone is told, once", async t => {
  // 64 lights is all a room holds (engine/vision.js LIMITS.lights): small lamps along the right-hand edge
  const lights = Array.from({ length: 64 }, (_, i) => ({ position: { x: 0.975, y: (i + 0.5) / 64 }, brightFeet: 0, dimFeet: 1 }));
  const f = await hall(t, { configuration: envelope(HALL, { ambient: "dark", walls: [seg(0.5, 0, 0.5, 1)], lights }, { lightIds: lights.map((_, i) => "lamp-" + i) }) });
  const { one, three } = await f.three();
  const NOTE = /^🔒 .* has no place left for 1 carried light: it is not shown\./, notes = s => [...s.hello.state.chat, ...s.messages.filter(m => m.type === "chat").map(m => m.entry)].filter(e => NOTE.test(e.text));
  const before = see(three);
  await f.dm({ type: "carryLight", id: ONE, source: "torch" });
  await f.move("Hero A", 0.225, 0.475);
  await f.move("Hero A", 0.225, 0.525);
  await f.sync(f.watcher, one, three);
  assert.deepEqual(see(three), before, "the torch is not shown");
  assert.equal(notes(f.watcher).length, 1, "said once, however often the views are made");
  assert.equal(notes(one).length + notes(three).length, 0, "and not to the players");
  assert.deepEqual(told(f.watcher), { [ONE]: "torch" }, "the choice itself is kept");
  // put out and lit again: said again
  await f.dm({ type: "carryLight", id: ONE, source: "" });
  await f.dm({ type: "carryLight", id: ONE, source: "torch" });
  await f.sync(f.watcher);
  assert.equal(notes(f.watcher).length, 2);
});

test("the list on the token card offers exactly the lights the server knows", () => {
  const page = fs.readFileSync(path.join(__dirname, "..", "client", "app.js"), "utf8");
  const list = JSON.parse(page.match(/const CARRIED_LIGHTS = (\[\[.*?\]\]);/)[1]);
  assert.deepEqual(list.map(e => e[0]), ["", ...Object.keys(CarriedLight.sources())]);
  assert.deepEqual(list.map(e => e[1]), ["None", "Candle", "Torch", "Lamp", "Hooded lantern", "Light spell"]);
  assert.match(page, /Carrying a light: <select data-a="light">/);
  assert.match(page, /sendTold\(\{ type: "carryLight", id: t\.sheetId, source: list\.value \}\)/);
});
