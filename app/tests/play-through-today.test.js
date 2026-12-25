// Run from repository root: node --test app/tests/play-through-today.test.js
// What a whole game with nobody running the table still got wrong: a fight that could not end (a monster one square away
// behind a wall), and the last net under every such fight.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { HALL, seg, envelope, fixture, until } = require("./darkness-kit");
const { asDM } = require("./no-dm-kit");
const { actionHeaders, fetchTimed, forgetDM } = require("./server-test-kit");

const FAST = { AUTO_STEP_MS: "60", AUTO_GONE_MS: "200", AUTO_ANSWER_MS: "200", AUTO_TURN_MS: "300", AUTO_WIPE_MS: "800" };
const A = "hero-00a", B = "hero-00b";
const sleep = ms => new Promise(r => setTimeout(r, ms));

// The DM's screen never stays: a scene is set, the server restarted, and only the players come.
async function table(t, { prepare, change, configuration = null, things, env } = {}) {
  const f = await fixture(t, { configuration, env: { ...FAST, ...env } });
  await f.dm({ type: "grid", url: HALL, cols: 20 });
  if (prepare) await prepare(f);
  const saved = await f.saved();
  await f.stop();
  if (change) change(saved);
  fs.writeFileSync(f.file, JSON.stringify(saved));
  if (things) { const dir = path.join(f.data, "..", "content", "content"); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, "map-things.json"), JSON.stringify(things)); }
  forgetDM(f.base);
  await f.start();
  f.one = await f.screen("player", "Player One", A);
  f.two = await f.screen("player", "Player Two", B);
  f.send = async (screen, a) => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", screen.name), body: JSON.stringify({ who: screen.name, role: "player", connection: screen.id, ...a }) });
    return r.status === 200 ? r.json() : { status: r.status };
  };
  f.own = (screen, id) => screen.state().tokens.find(k => k.sheetId === id);
  f.look = () => { const own = f.own(f.one, A); return f.send(f.one, { type: "move", id: own.id, x: own.x, y: own.y }); };
  f.chat = () => [...f.one.hello.state.chat, ...f.one.messages.filter(m => m.type === "chat").map(m => m.entry)].map(e => e.text || e.label || "");
  f.fight = () => (f.one.state().init || {})[HALL];
  f.once = async a => { const [status, text] = await asDM(f.base, a); assert.ok(status === 200 || status === 204, a.type + ": " + status + " " + text); };
  f.all = async () => (await f.saved()); // (through a DM's eyes, for what a player's screen does not show)
  return f;
}
const monster = (f, x, y, extra = {}) => f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x, y, hpMax: 40, ...extra });
const sturdy = saved => { for (const s of saved.sheets) Object.assign(s, { hp: 200, hpMax: 200 }); };
const begin = async f => {
  await f.look();
  await until("the fight starts", () => f.fight(), 20000);
  await f.send(f.one, { type: "initMine", sheetId: A });
  await f.send(f.two, { type: "initMine", sheetId: B });
};
const tokenOf = (saved, name) => saved.tokens.find(k => k.name === name);

test("a monster one square from a hero behind a wall it cannot get round gives up, and the fight ends", async t => {
  // a closed box of walls far from everybody; in the fight the monster ends up inside it, a hero one square outside
  const box = [[0.5, 0.1, 0.55, 0.1], [0.55, 0.1, 0.55, 0.15], [0.55, 0.15, 0.5, 0.15], [0.5, 0.15, 0.5, 0.1]].map(s => seg(...s));
  const f = await table(t, { configuration: envelope(HALL, { walls: box }), prepare: f => monster(f, 0.525, 0.525), change: sturdy });
  await begin(f);
  const before = await f.all();
  await f.once({ type: "move", id: tokenOf(before, "Grumble").id, x: 0.525, y: 0.125 });
  await f.once({ type: "move", id: tokenOf(before, "Hero A").id, x: 0.475, y: 0.125 });
  await f.once({ type: "move", id: tokenOf(before, "Hero B").id, x: 0.425, y: 0.125 });
  await until("it ends by itself", () => !f.fight() && f.chat().some(x => /gives up\.|give up\.|cannot get to anyone\. The fight is over\./.test(x)), 90000);
  await sleep(1500);
  assert.ok(!f.fight(), "and does not start again");
  const after = await f.all(), m = tokenOf(after, "Grumble");
  assert.ok(m, "it stays on the map");
  assert.deepEqual([m.x, m.y, m.lost], [0.525, 0.125, true]);
});

test("six whole rounds in which nobody loses a hit point: the free monsters give up and the fight is over", async t => {
  const f = await table(t, { prepare: f => monster(f, 0.325, 0.525), change: sturdy });
  await begin(f);
  // (both heroes slip out of sight: the monster finds nobody to strike, and nobody strikes it)
  const before = await f.all();
  for (const name of ["Hero A", "Hero B"]) await f.once({ type: "update", id: tokenOf(before, name).id, hidden: true });
  const hp = Object.fromEntries((await f.all()).sheets.map(s => [s.id, s.hp]));
  await until("the monster gives up", () => f.chat().some(x => /^Nobody has been hurt for a long while\. The Grumble gives up\.$/.test(x)), 120000);
  await until("the fight is over", () => !f.fight(), 5000);
  assert.ok(f.chat().includes("The fight is over. You can move on."));
  const after = await f.all(), m = tokenOf(after, "Grumble");
  assert.equal(m.hp === undefined ? 40 : m.hp, 40, "unhurt, and still on the map");
  assert.equal(m.lost, true);
  assert.deepEqual(Object.fromEntries(after.sheets.map(s => [s.id, s.hp])), hp, "nobody lost a hit point in those rounds");
});

test("a room's guardian is never sent away, however long nobody is hurt", async t => {
  const things = { version: 1, maps: {}, guardians: [{ map: "00 Start", names: ["Grumble"], until: ["never-done"], say: "It does not stir." }] };
  const f = await table(t, { things, prepare: f => monster(f, 0.325, 0.525), change: saved => { sturdy(saved); tokenOf(saved, "Grumble").woken = true; } });
  await begin(f);
  const before = await f.all();
  for (const name of ["Hero A", "Hero B"]) await f.once({ type: "update", id: tokenOf(before, name).id, hidden: true });
  await until("nine rounds go by", () => !f.fight() || f.fight().round >= 9, 150000);
  assert.ok(f.fight(), "the fight is still on");
  const after = await f.all(), m = tokenOf(after, "Grumble");
  assert.ok(after.init[HALL].foes.includes(m.id), "the guardian is still in it");
  assert.ok(!m.lost, "and was not sent away");
  assert.ok(!f.chat().some(x => /gives up|give up/.test(x)), JSON.stringify(f.chat().slice(-6)));
});
