// Run from repository root: node --test app/tests/essence-powers.test.js
// What an absorbed Essence does for its hero, as data (engine/essence-powers.js): the `Power:` line of a campaign's Essence
// note is read into a power, a power gives a lasting help (for engine/play-powers.js) and a button, and is told in plain
// words. Every kind of power, with a fixture; the shipped campaign's own lines are checked only where they are there.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const P = require("../engine/essence-powers.js");
const Save = require("../engine/save-rules.js");
const PlayPowers = require("../engine/play-powers.js");
const Spells = require("../engine/spell-outcomes.js");

const power = o => { const r = P.read(JSON.stringify(o)); assert.equal(r.error, undefined, JSON.stringify(o)); return r.power; };

test("a Power line: JSON, in a code span or not; no line is no power; a bad one says why and gives nothing", () => {
  assert.deepEqual(P.read(""), {});
  assert.deepEqual(P.read(undefined), {});
  assert.deepEqual(P.read('`{"resist":["necrotic"]}`').power, { resist: ["necrotic"] });
  assert.deepEqual(P.read(' {"resist":["Necrotic "]} ').power, { resist: ["necrotic"] });
  assert.deepEqual(P.read({ immune: ["frightened"] }).power, { immune: ["frightened"] });
  assert.equal(P.parse("not json"), null);
  assert.equal(P.read("not json").error, "it is not JSON");
  for (const [bad, words] of [[{}, /gives nothing/], [{ fly: 30 }, /"fly" is not a part/], [{ resist: ["sadness"] }, /resist: "sadness" is not known/], [{ resist: [] }, /list of 1 to 12/],
    [{ advantage: {} }, /names no roll/], [{ advantage: { checks: ["Juggling"] } }, /not known/], [{ advantage: { attacks: true } }, /advantage.attacks/], [{ damage: { dice: "1d7", type: "fire" } }, /dice/],
    [{ damage: { dice: "1d4", type: "sad" } }, /damage type/], [{ critDice: 9 }, /critDice/], [{ button: { kind: "fly" } }, /button.kind/], [{ button: { kind: "spell" } }, /spell's id/],
    [{ button: { kind: "reroll", per: "turn" } }, /per/], [{ button: { kind: "condition", cond: "sad" } }, /condition/], [{ button: { kind: "regen", dice: "many" } }, /dice/], [[1], /one JSON object/]])
    assert.match(P.read(JSON.stringify(bad)).error, words, JSON.stringify(bad));
});

test("advantage: on a named skill, on every check of an ability, on saves against a condition, on death saves", () => {
  const p = power({ advantage: { checks: ["sleight of hand", "STR"], saves: ["frightened"], deathSaves: true } });
  assert.deepEqual(p.advantage, { checks: ["Sleight of Hand", "str"], saves: ["frightened"], deathSaves: true });
  const b = P.boon("Essence of Tests", p);
  assert.deepEqual(b, { name: "Essence of Tests", lasting: true, until: "always", checkAdvOn: ["Sleight of Hand", "str"], saveAdvCond: ["frightened"], deathAdv: true });
  assert.equal(P.checkAdv([b], "dex", "Sleight of Hand"), true);
  assert.equal(P.checkAdv([b], "dex", "Stealth"), false, "another skill of the same ability");
  assert.equal(P.checkAdv([b], "str", "Athletics"), true, "every Strength check, its skills too");
  assert.equal(P.checkAdv([b], "str", null), true);
  assert.equal(P.checkAdv([b], null, "Athletics"), true, "a skill asked without its ability is its own ability's");
  assert.equal(P.checkAdv([b], "str", "Intimidation"), true, "a skill asked with Strength is a Strength check");
  assert.equal(P.checkAdv([b], "cha", "Intimidation"), false);
  assert.equal(P.checkAdv([], "str", "Athletics"), false);
  assert.equal(P.checkAdv([{ name: "x" }], "str", "Athletics"), false);
  // the save rules read the conditions a lasting help names
  assert.deepEqual(Save.advantages(null, { abil: "wis", cond: "frightened" }, { saveAdvCond: b.saveAdvCond }), ["a lasting power"]);
  assert.deepEqual(Save.advantages(null, { abil: "wis", cond: "charmed" }, { saveAdvCond: b.saveAdvCond }), []);
  assert.deepEqual(Save.advantages(null, { abil: "wis" }, { saveAdvCond: b.saveAdvCond }), [], "a save that puts no condition on the hero");
  assert.deepEqual(P.describe("Essence of Tests", p).auto, ["Advantage on Sleight of Hand checks and every Strength check.", "Advantage on saving throws against being frightened.", "Advantage on death saves."]);
});

test("resistance and immunity are the table's own lasting helps: half damage of the type, the condition never lands", () => {
  const b = P.boon("Essence of Tests", power({ resist: ["necrotic", "poison"], immune: ["frightened"] }));
  assert.deepEqual([b.resist, b.immune], [["necrotic", "poison"], ["frightened"]]);
  assert.equal(Save.resists(null, "Necrotic", { resist: b.resist }), true);
  assert.equal(Save.resists(null, "fire", { resist: b.resist }), false);
  assert.equal(Save.immune(null, "frightened", { boons: b.immune }), true);
  assert.equal(Save.immune(null, "charmed", { boons: b.immune }), false);
});

test("more damage on every hit, more dice on a critical hit, proficiency: what the boon and the words say", () => {
  const p = power({ damage: { dice: "1d4", type: "necrotic" }, critDice: 1, proficient: ["deception"] });
  assert.deepEqual(P.boon("Essence of Tests", p), { name: "Essence of Tests", lasting: true, until: "always", strike: { dice: "1d4", type: "necrotic" }, critDice: 1 });
  assert.deepEqual(p.proficient, ["Deception"]);
  assert.equal(P.boon("Essence of Tests", power({ proficient: ["Deception"] })), null, "a skill is written on the sheet: nothing to apply to a roll");
  assert.deepEqual(P.describe("Essence of Tests", p).auto, ["Proficient in Deception (on your sheet).", "Every attack that hits does 1d4 more necrotic damage.", "A critical hit rolls 1 more of its damage die."]);
  assert.equal(P.buttonOf("Essence of Tests", p), null);
});

test("each kind of button: its key, its words, what it costs of a turn and where it is found", () => {
  const of = b => P.buttonOf("Essence of Tests", power({ button: b })), where = b => P.describe("Essence of Tests", power({ button: b })).button.where;
  const all = { reroll: { kind: "reroll" }, spell: { kind: "spell", spell: "fear" }, stabilize: { kind: "stabilize" }, condition: { kind: "condition", cond: "frightened" },
    damage: { kind: "damage", dice: "2d6", type: "fire" }, regen: { kind: "regen", dice: "1d4" }, learn: { kind: "learn" } };
  assert.deepEqual(Object.keys(all), P.KINDS, "every kind is tried here");
  for (const b of Object.values(all)) { const got = of(b); assert.equal(got.key, "essence:essence-of-tests"); assert.equal(got.source, "Essence of Tests"); assert.match(got.label, /^Tests: /); assert.ok(got.hint.length > 5); }
  assert.deepEqual(Object.values(all).map(b => of(b).cost), ["free", "action", "reaction", "action", "free", "bonus", "free"]);
  assert.deepEqual(Object.values(all).map(where), ["self", "moves", "friend", "foe", "self", "self", "card"]);
  assert.deepEqual(Object.values(all).map(b => of(b).per), ["day", "day", "day", "day", "day", "day", undefined], "a spell is learned once, not daily");
  assert.deepEqual([of(all.stabilize).feet, of(all.condition).rounds, of(all.condition).feet, of(all.regen).rounds, of(all.learn).maxLevel], [30, 10, 30, 10, 1], "what is left out has its usual value");
  assert.equal(of(all.spell).name, "Fear");
  assert.equal(of(all.spell).label, "Tests: Cast Fear");
  assert.equal(of(all.condition).hint, "It is frightened for 1 minute");
  assert.equal(of({ kind: "condition", cond: "prone", rounds: 2, feet: 10 }).hint, "It is prone for 2 rounds");
  assert.equal(of({ kind: "reroll", label: "Second chance", hint: "Try that once more" }).label, "Tests: Second chance");
  assert.equal(of({ kind: "learn", maxLevel: 0 }).hint, "One cantrip");
  for (const id of ["fear", "invisibility"]) assert.ok(Spells.outcome(id), "the table knows what " + id + " does");
});

test("a skill is found in a roll's label, the longest name first", () => {
  assert.equal(P.skillIn("Mira: Sleight of Hand check"), "Sleight of Hand");
  assert.equal(P.skillIn("Mira: intimidation"), "Intimidation");
  assert.equal(P.skillIn("Mira: Longsword to hit"), null);
  assert.equal(P.skillIn(""), null);
});

// ----- the lasting helps and the buttons inside the fight engine, with a stand-in table -----
function table({ lasting = [], granted = [], rolls = [] } = {}) {
  const state = { boons: {}, tokens: [], init: {}, timed: [], fightUses: {} }, said = [], asked = [], held = [];
  const sh = { id: "h1", name: "Hero", hp: 10, hpMax: 30, abil: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } }, token = { id: "t1", map: "m", sheetId: "h1", conds: [] };
  state.tokens.push(token);
  const api = { state: () => state, roll: (expr, mode) => { asked.push([expr, mode || null]); const n = rolls.length ? rolls.shift() : 10; return { total: n, nat: n }; }, d20Plus: n => "1d20+" + n, say: text => said.push(text),
    heroSheetOf: t => (t.sheetId === "h1" ? sh : t.sheetId === "h2" ? api.friend : null), sheetToken: () => token, derived: () => null, featsOf: () => new Set(), holds: () => true, isFoe: t => !!t.foe, standing: t => !(t.hp <= 0),
    feet: () => 5, grid: () => ({}), saveBonus: () => 0, checkBonus: () => 0, conditionRoll: (kind, abil, self, target, requested) => ({ mode: requested, bonus: 0 }), heal: (s, n) => { const got = Math.min(n, s.hpMax - s.hp); s.hp += got; return got; },
    uses: (s, d, id, max) => { const used = (state.fightUses[s.id] || {})[id] || 0; return { left: max - used, spend(n = 1) { (state.fightUses[s.id] = state.fightUses[s.id] || {})[id] = used + n; } }; },
    numbers: () => ({ defenses: {} }), ready() {}, spoken: t => "the " + t.name, capital: s => s[0].toUpperCase() + s.slice(1), monsterSave: () => 1, hurtMonster: () => "", harm: n => ({ amount: n }), spareWeapons: () => [],
    lasting: id => (id === "h1" ? lasting : []), granted: () => granted, concentrate: (s, k, name) => held.push(name) };
  const T = PlayPowers.create(api);
  // the card's context for one target, as server.js gives it to choices()
  const card = (target, it = { order: [] }) => {
    const out = [], spent = [];
    T.choices({ sh, token, target, map: "m", it, entry: {}, up: true, did: {}, derived: null, add: c => out.push(c), power: () => {}, said: text => { said.push(text); return text; }, spend: (cost, how) => spent.push(cost), blockedBy: () => "",
      lv: () => 0, feature: () => null, mod: () => 0, prof: 2, dist: target === token ? 0 : 5, walled: false, foe: !!target.foe, friend: target !== token && !target.foe ? api.heroSheetOf(target) : false, self: target === token,
      has: new Set(), starts: () => false, declare: () => "", strike: () => "", strikeAt: () => "", slotCounters: () => [], targetEntry: () => null, saveDc: 13 });
    return { out, spent, pick: key => out.find(c => c.key === key) };
  };
  return { T, api, state, sh, token, said, asked, held, card };
}

test("in the fight engine: a lasting help is there without being stored, and nothing that ends helps ends it", () => {
  const b = P.boon("Essence of Tests", power({ resist: ["psychic"], immune: ["frightened"], advantage: { checks: ["str"], saves: ["charmed"] } }));
  const { T, sh, token, state, asked } = table({ lasting: [b] });
  assert.deepEqual(T.boons(sh), [b]);
  assert.equal(T.lessen(sh, 9, "psychic"), 4, "half, rounded down");
  assert.equal(T.lessen(sh, 9, "fire"), 9);
  assert.equal(T.save(sh, token, { abil: "wis", dc: 30, cond: "frightened" }).immune, true);
  T.save(sh, token, { abil: "wis", dc: 12, cond: "charmed" });
  assert.equal(asked.at(-1)[1], "adv", "advantage on the save against that condition");
  T.save(sh, token, { abil: "wis", dc: 12, cond: "poisoned" });
  assert.equal(asked.at(-1)[1], null);
  assert.equal(T.checkMode(sh, "str", "Athletics"), "adv");
  assert.equal(T.checkMode(sh, "dex", "Acrobatics"), null);
  T.fightEnd("m"); T.longRest(sh); T.drop(sh, "Essence of Tests");
  assert.deepEqual(T.boons(sh), [b], "a fight's end, a night's sleep and a drop leave it");
  assert.deepEqual(state.boons, {}, "never stored");
  assert.deepEqual(table().T.boons(sh), [], "a hero without one has none");
});

test("in the fight engine: each button does its thing once a day", () => {
  const button = b => P.buttonOf("Essence of Tests", power({ button: b })), key = "power:essence:essence-of-tests";
  const foe = () => ({ id: "m1", map: "m", name: "ghoul", foe: true, hp: 20, conds: [] });
  // reroll and more damage: made ready on the hero, to be used up by the next miss or hit
  for (const [b, field] of [[{ kind: "reroll" }, "rerollMiss"], [{ kind: "damage", dice: "2d6", type: "fire" }, "strikeOnce"]]) {
    const t = table({ granted: [button(b)] }), c = t.card(t.token).pick(key);
    assert.equal(c.off, ""); assert.match(c.sub, /once a day/);
    c.run();
    assert.ok(t.T.first(t.sh, field), field + " waits on the hero");
    assert.equal(t.T.first(t.sh, field).until, "rest", "it outlasts the fight");
    assert.ok(t.card(foe()).pick(key), "offered on a monster's card too");
    // not used yet: the same button puts it away, and the day's use is back
    const away = t.card(t.token).pick(key);
    assert.match(away.label, /\(ready: put it away\)$/); assert.equal(away.off, "");
    away.run();
    assert.equal(t.T.first(t.sh, field), undefined);
    assert.equal(t.card(t.token).pick(key).off, "", "ready to be used again today");
    // used up by its moment (the boon is gone, the use is not back): refused until a long rest
    t.card(t.token).pick(key).run(); t.T.drop(t.sh, t.T.first(t.sh, field).name);
    assert.equal(t.card(t.token).pick(key).off, "Used today. Sleep to get it back.");
  }
  // regeneration: in a fight only, health at the start of each turn, for its turns and only while standing
  {
    const t = table({ granted: [button({ kind: "regen", dice: "1d4", rounds: 2 })], rolls: [3, 4, 2] });
    assert.equal(t.card(t.token, null).pick(key), undefined, "not outside a fight");
    const c = t.card(t.token); c.pick(key).run();
    assert.deepEqual(c.spent, ["bonus"]);
    t.state.init.m = { order: [{ tokenId: "t1" }], turn: 0 };
    t.T.turnStart("m", { tokenId: "t1" }); assert.equal(t.sh.hp, 13);
    t.T.turnStart("m", { tokenId: "t1" }); assert.equal(t.sh.hp, 17);
    t.T.turnStart("m", { tokenId: "t1" }); assert.equal(t.sh.hp, 17, "over after its turns");
  }
  // a condition on an enemy within reach, for its rounds; not on one that cannot have it
  {
    const t = table({ granted: [button({ kind: "condition", cond: "frightened", rounds: 10, feet: 30 })] }), m = foe();
    t.state.tokens.push(m);
    assert.equal(t.card(t.token).pick(key), undefined, "on a monster's card only");
    const c = t.card(m); c.pick(key).run();
    assert.deepEqual([m.conds, c.spent], [["frightened"], ["action"]]);
    assert.deepEqual(t.state.timed.map(x => [x.cond, x.rounds, x.keep]), [["frightened", 10, true]]);
    assert.equal(t.card(m).pick(key).off, "Used today. Sleep to get it back.");
    const never = table({ granted: [button({ kind: "condition", cond: "frightened" })] });
    never.api.numbers = () => ({ defenses: { conditionImmunities: ["charmed", "Frightened"] } });
    assert.equal(never.card(foe()).pick(key).off, "It cannot be frightened.");
  }
  // a dying friend within reach stops dying, as a reaction
  {
    const t = table({ granted: [button({ kind: "stabilize", feet: 30 })] }), friend = { id: "t2", map: "m", sheetId: "h2", conds: [] };
    t.api.friend = { id: "h2", name: "Friend", hp: 0, hpMax: 20, death: { s: 0, f: 2 } };
    const c = t.card(friend); c.pick(key).run();
    assert.deepEqual([t.api.friend.death, c.spent], [{ s: 3, f: 0 }, ["reaction"]]);
    t.api.friend.hp = 5;
    assert.equal(t.card(friend).pick(key), undefined, "nobody to save");
  }
  // a spell the table knows: Fear on the monsters near, Invisibility on the hero
  {
    const t = table({ granted: [button({ kind: "spell", spell: "fear" })] }), m = foe();
    t.state.tokens.push(m);
    t.card(m).pick(key).run();
    assert.deepEqual(m.conds, ["frightened"]);
    assert.deepEqual(t.held, [], "a spell without concentration is not held");
    // one that needs concentration is held as a casting is, and its condition ends with the concentration
    const held = table({ granted: [{ ...button({ kind: "spell", spell: "fear" }), concentration: true }] }), m2 = foe();
    held.state.tokens.push(m2);
    held.card(m2).pick(key).run();
    assert.deepEqual(held.held, ["Fear"]);
    assert.deepEqual(held.state.timed.map(x => x.conc), [{ by: "h1", name: "Fear" }]);
    held.api.holds = () => false;
    held.state.init.m = { order: [{ tokenId: "m1" }], turn: 0 };
    held.T.turnEnd("m", { tokenId: "m1" });
    assert.deepEqual(m2.conds, [], "the concentration broke: the fear is over");
    const inv = table({ granted: [button({ kind: "spell", spell: "invisibility" })] });
    inv.card(inv.token).pick(key).run();
    assert.deepEqual(inv.token.conds, ["invisible"]);
    assert.equal(inv.card(foe()).pick(key), undefined, "not cast on a monster");
    assert.equal(table({ granted: [button({ kind: "spell", spell: "no-such-spell" })] }).card(t.token).pick(key), undefined, "a spell the table does not know is not offered");
  }
});

test("the shipped campaign's Essence note: every Power line that is there can be read, and says what its Buff says", t => {
  const file = path.join(__dirname, "..", "..", "campaigns", "halloween-haunted-mansion", "Handouts", "Essence.md");
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  const parts = text.split(/^###\s+\d+\.\s+/m).slice(1).map(part => ({ type: part.split(/\r?\n/)[0].trim(), line: (part.match(/^Power:[ \t]*(.+)$/m) || [])[1], buff: (part.match(/^Buff:[ \t]*(.+)$/m) || [])[1] || "" }));
  const given = parts.filter(p => p.line !== undefined);
  if (!given.length) return t.skip("the campaign has no Power lines yet");
  for (const p of given) {
    const r = P.read(p.line);
    assert.equal(r.error, undefined, p.type + ": " + r.error);
    const d = P.describe(p.type, r.power);
    assert.ok(d.auto.length || d.button, p.type + " gives something");
    if (r.power.button && r.power.button.kind === "spell") assert.ok(Spells.outcome(r.power.button.spell), p.type + ": the table knows " + r.power.button.spell);
    assert.equal(/once per day/i.test(p.buff), !!(r.power.button && r.power.button.per === "day"), p.type + ": a once-per-day Buff has a daily button, and no other has");
  }
  assert.equal(given.length, parts.length, "every Essence of the note has a Power line");
});
