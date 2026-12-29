// Run from repository root: node --test app/tests/improvised-actions.test.js
// The rules of an improvised action with no table round them (engine/improvised-actions.js), its form and card (client/improvised.js),
// and the way into a campaign.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const I = require("../engine/improvised-actions.js");
const View = require("../client/improvised.js");
const Creator = require("../engine/campaign-creator.js");

const good = { name: "Flip the table", kind: "check", skill: "Athletics", dc: "medium", target: "object", success: [{ do: "condition", cond: "prone", to: "area" }], repeat: "once" };

test("a ruling is read whole, and what is missing or wrong is said", () => {
  const a = I.readAction(good).action;
  assert.deepEqual([a.id, a.ability, a.cost, a.range, a.area, a.areaSave, a.areaDc, a.mode], ["flip-the-table", "str", "action", 5, 5, "dex", 12, "normal"]);
  for (const [change, words] of [[{ name: "" }, /needs a name/], [{ success: [] }, /what a success does/], [{ skill: "Juggling" }, /no skill of that name/], [{ success: [{ do: "damage", dice: "lots" }] }, /without dice/], [{ success: [{ do: "condition", cond: "sleepy" }] }, /condition it does not know/], [{ success: [{ do: "win" }] }, /effect it does not know/], [{ kind: "none" }, /switched off/], [{ kind: "save", save: "luck" }, /saving throw/], [{ target: "self", success: [{ do: "shaky" }] }, /no target/]]) {
    const r = I.readAction({ ...good, ...change }); assert.equal(r.action, null, JSON.stringify(change)); assert.match(r.errors.join(" "), words);
  }
  assert.ok(I.readAction({ ...good, kind: "none" }, { ...I.DEFAULTS, autoSuccess: true }).action);
  assert.equal(I.readAction({ ...good, constructor: 1, __proto__: { cost: "free" }, cost: "toString" }).action.cost, "action");
  assert.equal(I.readAction(null).action, null);
  for (const b of I.BUILT) assert.ok(I.readAction(b).action, b.id);
});

test("difficulty, danger by level, falls, jumps and exact chances", () => {
  assert.deepEqual(Object.values(I.GRADES), [5, 10, 15, 20, 25, 30]);
  assert.equal(I.dcOf({ dc: "hard" }, I.settingsOf({ grades: { hard: 18 } })), 18); assert.equal(I.dcOf({ dc: "hero" }, I.DEFAULTS, 14), 14);
  assert.deepEqual([1, 4, 5, 10, 11, 16, 17].map(l => I.dangerDice("dangerous", l)), ["2d10", "2d10", "4d10", "4d10", "10d10", "10d10", "18d10"]); assert.equal(I.dangerDice("2d6", 9), "2d6");
  assert.deepEqual([9, 10, 35, 400].map(I.fallDice), [0, 1, 3, 20]); assert.deepEqual([I.jumpFeet(15, true), I.jumpFeet(15, false)], [15, 7]);
  assert.equal(I.chance(5, 15), 0.55); assert.equal(I.chance(5, 15, "dis"), 0.55 ** 2); assert.equal(I.chance(0, 30), 0); assert.equal(I.chance(20, 5), 1);
  // counted by hand: every pair of two dice, a tie changes nothing
  let won = 0; for (let a = 1; a <= 20; a++) for (let b = 1; b <= 20; b++) if (a + 3 > b + 1) won++;
  assert.ok(Math.abs(I.contestChance(3, 1) - won / 400) < 1e-9); assert.equal(I.attackChance(50, 10), 0.95); assert.equal(I.attackChance(-50, 10), 0.05);
});

test("words find a ruling, never invent one; class features are not given away", () => {
  const thing = I.readThing({ id: "c", kind: "swing", name: "Old chandelier", x: 0.5, y: 0.5 }).thing, all = [...I.BUILT, ...I.actionsOfThing(thing)];
  assert.equal(I.match("I'm swinging on the chandelier!", all, [thing])[0].key, "thing:c:swing");
  assert.equal(I.match("I shove him back", all, [thing])[0].key, "built:push-away");
  assert.equal(I.match("throw a chair at it", all, [thing])[0].key, "built:throw");
  for (const s of ["", "I negotiate a truce", "???", "I become king"]) assert.deepEqual(I.match(s, all, [thing]), [], s);
  for (const s of ["I sneak attack it", "I cast fireball", "I turn invisible", "I stun it", "I kill it instantly"]) assert.ok(I.wordsOfPower(s), s);
  for (const s of ["I swing from the rope", "I throw my mug", "I jump on its back"]) assert.equal(I.wordsOfPower(s), null, s);
  assert.match(I.readAction({ ...good, success: [{ do: "condition", cond: "stunned" }] }).action.guarded, /stunned/); assert.equal(I.readAction(good).action.guarded, undefined);
  const p = I.propose("I kick the elf off the balcony"); assert.deepEqual([p.kind, p.skill, p.success[0].do], ["contest", "Athletics", "push"]); assert.ok(I.readAction(p).action);
  assert.ok(I.readAction(I.propose("I balance", "self")).action); assert.ok(I.readAction(I.propose("", "object")).action);
});

test("every kind of thing gives rulings that are complete, and a campaign's file leaves out what is broken", () => {
  for (const kind of Object.keys(I.THINGS)) {
    const r = I.readThing({ id: kind, kind, name: "The Thing", x: 0.1, y: 0.2, ...(kind === "custom" ? { actions: [good] } : {}) }); assert.deepEqual(r.errors, [], kind);
    const made = I.actionsOfThing(r.thing); assert.ok(made.length, kind); for (const a of made) { assert.ok(a.key.startsWith(`thing:${kind}:`)); assert.ok(I.describe(a).success); }
  }
  assert.match(I.readThing({ kind: "swing", name: "Rope", x: 2, y: 0 }).errors[0], /no place/); assert.match(I.readThing({ kind: "custom", name: "X", x: 0, y: 0 }).errors[0], /Write what/);
  const { data, errors } = I.readFile({ version: 1, settings: { on: false, approval: "maybe" }, actions: [good, good, { name: "Bad" }], things: { Hall: [{ kind: "fire", name: "Brazier", x: 0.5, y: 0.5 }, { kind: "fire", name: "Brazier", x: 0.6, y: 0.5 }, { kind: "?" }] } });
  assert.deepEqual(data.settings, { on: false }); assert.equal(data.actions.length, 1); assert.deepEqual(data.things.Hall.map(t => t.id), ["brazier", "brazier-2"]); assert.equal(errors.length, 3);
  assert.equal(I.readFile({ version: 9 }).errors.length, 1); assert.deepEqual(I.readFile(I.readFile(data).data).data, data, "reading it again changes nothing");
});

test("the form changes a ruling field by field, and everything on the card is escaped", () => {
  let a = { ...good }; const put = (k, v) => { a = View.change(a, k, v).action; };
  put("kind", "save"); assert.equal(a.save, "dex"); assert.equal(a.target, "creature"); put("grade", "own"); assert.equal(a.dc, 15); put("dc", "13"); put("success.0.do", "damage"); put("success.0.dice", "2d6"); put("success.1.do", "push"); put("failure.0.do", "tell"); put("failure.0.text", "It laughs.");
  const r = I.readAction(a); assert.deepEqual(r.errors, []); assert.equal(r.action.dc, 13); assert.deepEqual(r.action.success.map(e => e.do), ["damage", "push"]); assert.equal(r.action.failure[0].text, "It laughs.");
  put("success.1.do", ""); assert.equal(a.success.length, 1); assert.match(View.formHtml(a), /Saving throw/); assert.match(View.oddsText(a, null, () => 4), /in 100 that it works/);
  const bad = "<img src=x onerror=1>", ui = { said: bad, targetId: "", targets: [[bad, bad]], open: "k", told: bad, all: false }, c = { key: "k", name: bad, say: bad, roll: bad, cost: bad, success: bad, failure: bad, hits: [bad] };
  const html = View.cardHtml({ on: true, dm: true, freeText: true, said: bad, matched: [], note: bad, choices: [c], asks: [{ id: bad, said: bad, status: "no", note: bad }, { id: "2", said: bad, status: "ruled", ruling: c }] }, ui) + View.formHtml({ ...a, name: bad, success: [{ do: "tell", text: bad }] });
  assert.ok(!html.includes("<img")); assert.match(View.cardHtml({ on: false }, ui), /switched off/);
});

test("the Campaign Creator writes the file, checks it and takes it away", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-improv-")); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); fs.mkdirSync(path.join(dir, "content"));
  const file = path.join(dir, "content", "improvised-actions.json");
  Creator.putImprovised(dir, { version: 1, actions: [good] }); assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).actions[0].name, "Flip the table");
  assert.throws(() => Creator.putImprovised(dir, { version: 1, actions: [{ name: "Bad" }] }), /Bad:/); assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).actions.length, 1);
  Creator.putImprovised(dir, null); assert.equal(fs.existsSync(file), false); Creator.putImprovised(dir, null);
});

test("a ruling written in lines reads the same back, and what the lines cannot say is kept whole", () => {
  const rulings = [...I.BUILT, good, { name: "All of it", kind: "save", save: "dex", dc: 13, mode: "dis", cost: "bonus", feet: 10, target: "creature", range: 30, success: [{ do: "damage", dice: "2d6", type: "fire", to: "area", half: true }, { do: "condition", cond: "prone", rounds: 3 }, { do: "push", feet: 10 }], failure: [{ do: "fall", feet: 10, to: "self" }, { do: "tell", text: "It laughs." }], repeat: "encounter", words: ["tip", "flip"] },
    { name: "Half", kind: "check", ability: "str", success: [{ do: "opening" }], partial: { within: 3, effects: [{ do: "shaky" }] } }, { name: "Walk", kind: "check", skill: "Acrobatics", cost: "movement", feet: 15, target: "terrain", success: [{ do: "move" }] }];
  for (const raw of rulings) { const a = I.readAction(raw).action, { action, errors } = I.actionFrom(I.actionText(a), a.name), same = ({ id, say, guarded, ...r }) => r; assert.deepEqual(errors, [], a.name); assert.deepEqual(same(action), same(a), a.name); }
  assert.ok(I.actionText(I.readAction(rulings.at(-1)).action).startsWith("Roll: Acrobatics, DC medium\nCosts: 15 feet of movement")); assert.ok(I.actionText(I.readAction(rulings.at(-2)).action).startsWith("{"));
  const typed = I.actionFrom("Roll: athletics, DC 15\nWorks: Prone; 1d6 fire damage; Everybody cheers.\nFails: hero prone").action; assert.deepEqual(typed.success.map(e => e.do), ["condition", "damage", "tell"]); assert.equal(typed.failure[0].to, "self");
  for (const [t, words] of [["Roll: Juggling, DC 5\nWorks: prone", /not a skill/], ["Jump up", /not a line of a ruling/], ["Roll: Athletics", /what a success does/], ["{", /cannot be read/], ["Roll: Athletics\nWorks: prone\nOften: sometimes", /not once/]]) { const r = I.actionFrom(t); assert.equal(r.action, null, t); assert.match(r.errors.join(" "), words); }
});

test("what is drawn in a room goes along with it, by its name alone, and nothing else does", () => {
  const { compile } = require("../engine/scene-compile.js"), Config = require("../engine/map-configuration.js"), T = require("../engine/scene-geometry.js").TICKS;
  const scene = things => ({ schemaVersion: 1, boardId: "b", role: "tactical", grid: { columns: 10, rows: 10, squareFt: 5, pixelsPerSquare: 50 }, frame: { datumId: "d", originElevationFt: 0, axisSign: 1 }, packRefs: [{ id: "harbor-kit", version: "1.0.0" }, { id: "my-pictures", version: "1.0.0" }], layers: [{ id: "l", order: 0 }], entities: things.map(([asset, x], i) => ({ id: "p" + i, kind: "prop", layerId: "l", asset, at: [x * T, 2 * T] })) });
  const base = require("./fixtures/scenes/" + fs.readdirSync(path.join(__dirname, "fixtures/scenes")).find(n => n.endsWith(".json"))), s = { ...scene([["harbor-kit/barrel", 1], ["harbor-kit/chair", 2], ["my-pictures/p1", 3], ["harbor-kit/torch", 4]]), schemaVersion: base.schemaVersion, grid: { ...base.grid, ...(base.grid.columns >= 5 ? {} : { columns: 10, rows: 10 }) }, frame: base.frame };
  const map = "/map-uploads/x.png", c = compile(s, { map, names: new Map([["my-pictures/p1", "Grand <Chandelier>"], ["harbor-kit/torch", "Wall torch"]]) }).configuration;
  assert.deepEqual(c.usable.map(u => [u.id, u.kind, u.name]), [["drawn-p0", "slippery", "barrel"], ["drawn-p2", "swing", "Grand Chandelier"], ["drawn-p3", "fire", "Wall torch"]]);
  assert.deepEqual(Config.validateEnvelope(JSON.parse(JSON.stringify(c)), map), c); assert.equal(I.drawnThing(c.usable[2]).dice, "1d4", "a torch is a small fire");
  assert.ok(!("usable" in compile(scene2(s), { map }).configuration), "a room without any is made as before");
  for (const bad of [{}, [{ ...c.usable[0], kind: "custom" }], [{ ...c.usable[0], x: 2 }], [c.usable[0], c.usable[0]], [{ ...c.usable[0], name: "<b>" }], [{ ...c.usable[0], more: 1 }], Array(61).fill(0)]) assert.throws(() => Config.validateEnvelope({ ...c, usable: bad }, map));
  for (const n of ["Table", "Barreled", "Bellows", "Notorious", ""]) assert.equal(I.kindOfName(n), null, n);
  function scene2(x) { return { ...x, entities: x.entities.filter(e => e.asset.endsWith("chair")) }; }
});

test("the cards over the map are not part of the page's menu, which slides away on a phone and is hidden while it is closed", () => {
  const fs = require("node:fs"), path = require("node:path"), at = f => fs.readFileSync(path.join(__dirname, "../client", f), "utf8");
  assert.match(at("style.css"), /body\.menu-closed aside:not\(#scene\)/); for (const f of ["improvised.js", "interact.js"]) assert.doesNotMatch(at(f), /createElement\("aside"\)/, f);
});
