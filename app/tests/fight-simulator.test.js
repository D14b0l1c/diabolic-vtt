"use strict";
// The fight simulator: the order of combat, what creatures do on the app's table and by the rules, creatures of any origin,
// how many come, and the measures. Every fight here is seeded, so nothing depends on luck.
const test = require("node:test"), assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs"), { execFileSync } = require("node:child_process");
const S = require("../engine/fight-simulator.js");
const SRD = require("../catalogs/srd-5.1/monsters.json"), ROOT = path.join(__dirname, "..", ".."), srd = id => SRD.find(m => m.id === id);
const winter = name => JSON.parse(fs.readFileSync(path.join(ROOT, "campaigns/winter-wonderland/content/monster-profiles", name + ".json"), "utf8"));
const dice = seed => S.rng(S.hashSeed(seed));
const target = (more = {}) => ({ ...S.creature(srd("commoner"), 1).template, ac: 5, hp: 1e6, max: 1e6, attacks: [], ...more });
const strong = more => target({ hp: 1, max: 1, ac: 5, init: -20, ...more });
const once = (party, foes, opts = {}) => { const stats = S.newStats(); return { stats, party, foes, ...S.fight(party, foes.map(S.fresh), { R: dice("one"), stats, ...opts }) }; };

test("the same question has the same answer, another seed another one", () => {
  const ask = seed => S.measure({ party: { size: 4, level: 5, state: "tired" }, foes: () => [S.creature(srd("ogre"), 5).make(), S.creature(srd("ogre"), 5).make()], fights: 200, seed });
  assert.deepEqual(ask("a"), ask("a")); assert.notDeepEqual(ask("a"), ask("b"));
});
test("initiative: one roll for all creatures of a name, so they act one after another; the highest goes first", () => {
  const hero = () => S.party(1, 1), seen = new Set();
  for (let i = 0; i < 60; i++) { // each creature notes its turns by the attacks it makes
    const order = [], spy = (name, k) => S.fresh(target({ name, init: 0, speed: 40, count: 1, attacks: [{ name: "x", terms: [{ k: 0 }], get atk() { order.push(name); return -99; }, ranged: false, reach: 1 }], id: k }));
    const h = hero(); h[0].hp = h[0].max = 1e6;
    S.fight(h, [spy("Rat", 1), spy("Bat", 2), spy("Rat", 3), spy("Bat", 4)], { R: dice("i" + i), maxRounds: 1 });
    const turns = order.filter((n, k) => n !== order[k - 1]); seen.add(turns.join());
    assert.ok(turns.length <= 2, order.join());
  }
  assert.deepEqual([...seen].sort(), ["Bat,Rat", "Rat,Bat"]);
  assert.equal(once(S.party(1, 1), [strong({ init: 99, count: 1, speed: 40, attacks: [{ name: "x", terms: [{ k: 999 }], atk: 99, ranged: false, reach: 1 }] })]).outcome, "defeat");
});
test("surprise: whoever is surprised loses the first turn and has no reaction before it", () => {
  const foe = () => target({ hp: 40, max: 40, speed: 40, attacks: [{ name: "x", terms: [{ k: 3 }], atk: 5, ranged: false, reach: 1 }] });
  const won = surprise => S.measure({ party: { size: 1, level: 1 }, foes: () => [S.fresh(foe())], fights: 400, seed: "s", surprise });
  const [mine, none, theirs] = [won("foes"), won(null), won("heroes")];
  assert.ok(mine.hpLost < none.hpLost && none.hpLost < theirs.hpLost, [mine.hpLost, none.hpLost, theirs.hpLost].join());
  const wizard = S.party(1, 9, { mix: "casters" }); const r = once(wizard, [target()], { surprise: "heroes", maxRounds: 1 }); assert.equal(r.dealt, 0);
});
test("places: a creature that cannot walk far enough does not strike, and one swing follows whoever leaves its reach", () => {
  const h = S.party(1, 1); assert.equal(once(h, [target({ speed: 0, attacks: [{ name: "x", terms: [{ k: 1 }], atk: 99, ranged: false, reach: 1 }] })], { maxRounds: 1, surprise: "heroes" }).taken, 0);
  const shot = once(S.party(1, 1), [target({ speed: 0, attacks: [{ name: "x", terms: [{ k: 1 }], atk: 99, ranged: true, reach: 24 }] })], { maxRounds: 1, surprise: "heroes" }); assert.ok(shot.taken > 0);
  let swings = 0; for (let i = 0; i < 60; i++) { const stats = S.newStats(); S.fight(S.party(4, 5), Array.from({ length: 5 }, () => S.creature(srd("ogre"), 5).make()), { R: dice("oa" + i), stats }); swings += stats.opportunity; }
  assert.ok(swings > 0);
});
test("at the app's table a creature strikes one hero and loses what is left when that hero falls; by the rules it goes on to the next", () => {
  const foe = () => S.fresh(target({ init: 99, speed: 40, count: 6, attacks: [{ name: "x", terms: [{ k: 40 }], atk: 99, ranged: false, reach: 1 }] }));
  const fallen = play => { const p = S.party(3, 3), stats = S.newStats(); S.fight(p, [foe()], { R: dice("m"), stats, maxRounds: 1, play }); return stats.drops; };
  assert.equal(fallen("app"), 1); assert.ok(fallen("rules") > 1);
});
test("a power is used as soon as it reaches somebody, once, and only one creature of a kind uses it in a round at the app's table", () => {
  const move = { name: "Gas", abil: "con", dc: 30, terms: [{ k: 1 }], half: false, cond: "", rounds: 2, area: true, range: 99, once: true, targets: 0, magic: true, fury: 0, recharge: 0 };
  const run = (play, maxRounds) => once(S.party(4, 9), Array.from({ length: 3 }, () => target({ name: "Gasbag", moves: [move] })), { play, maxRounds }).stats.powers;
  assert.equal(run("app", 1), 1); assert.equal(run("app", 6), 3); assert.equal(run("rules", 1), 3);
});
test("legendary actions and Legendary Resistance only count when played by the rules", () => {
  const dragon = S.creature(srd("adult-red-dragon"), 17, { heroes: 4 }), plain = { ...dragon.template, plan: null, moves: [], struck: [] };
  assert.ok(dragon.notes.some(n => /^Legendary actions/.test(n)));
  const r = play => S.measure({ party: { size: 4, level: 12 }, foes: () => [S.fresh(plain)], fights: 200, seed: "d", play }); assert.ok(r("rules").damageToHeroes > r("app").damageToHeroes);
  const saved = play => { const m = S.fresh({ ...plain, attacks: [], legend: null, imm: new Set(), lr: 3, save: {} }), stats = S.newStats(); S.fight(S.party(4, 12, { mix: "casters" }), [m, S.fresh(target({ hp: 500, max: 500 }))], { R: dice("lr"), stats, play }); return stats.lrUsed; };
  assert.equal(saved("app"), 0); assert.ok(saved("rules") > 0);
});
test("every monster of the free rules can be played both ways, and says what is left out", () => {
  let told = 0;
  for (const m of SRD) {
    const c = S.creature(m, 1); told += c.notes.length > 0;
    for (const play of ["app", "rules"]) { const r = S.measure({ party: { size: 4, level: 8 }, foes: () => [c.make()], fights: 3, seed: m.id, play }); assert.ok(Number.isFinite(r.win + r.rounds + r.hpLost + r.damageToHeroes), m.name); }
    assert.equal(c.template.hp, m.hp, m.name); assert.equal(c.template.ac, m.ac, m.name);
  }
  assert.ok(told > 100);
});
test("homebrew, campaign and Halloween creatures are read from their own fields", () => {
  const brew = { kind: "monster", id: "x", name: "Bog Thing", data: { size: "Large", type: "plant", ac: 13, hp: 45, cr: "2", speed: "30 ft.", abilities: { str: 16, dex: 8, con: 14, int: 5, wis: 10, cha: 5 }, actions: [{ name: "Slam", text: "Melee Weapon Attack: +5 to hit, reach 5 ft., one target. Hit: 10 (2d6 + 3) bludgeoning damage." }] } };
  const c = S.creature(brew, 3); assert.deepEqual([c.name, c.template.hp, c.template.attacks[0].atk], ["Bog Thing", 45, 5]);
  const elf = S.creature(winter("Gift Mimic"), 13, { heroes: 4 }).template; assert.equal(elf.count, 2); assert.ok(elf.hp > 40);
  const ghoul = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "monster-profiles", "ghoul.json"), "utf8")); assert.equal(S.creature(ghoul, 7).template.hp, require("../client/scaling.js").build(ghoul, 7).hp);
  assert.throws(() => S.creature({ name: "Nothing" }, 1), /cannot be read/); assert.throws(() => S.creature(null), /no creature/);
});
test("every creature walks at its own speed: a Halloween creature at the one its note names, and one that only flies at that", () => {
  const { speedIn } = require("../../tools/fight_simulator.js"), dir = path.join(__dirname, "..", "monster-profiles"), pace = {};
  for (const f of fs.readdirSync(dir).filter(x => x.endsWith(".json"))) { const p = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")), line = speedIn(p.name); assert.ok(line, p.name + " has a note with a speed"); pace[p.name] = S.creature(p, 5, { speed: line }).template.speed; }
  assert.deepEqual([pace.Zombie, pace.Mummy, pace["Haunted Doll"], pace.Ghoul, pace["Black Cat"], pace.Banshee, pace.Ghost], [4, 4, 5, 6, 8, 8, 8]);
  const zombie = JSON.parse(fs.readFileSync(path.join(dir, "zombie.json"), "utf8"));
  assert.equal(S.creature(zombie, 5).template.speed, 6, "30 feet when nobody says"); assert.deepEqual(S.lairGroup(zombie, 5, 3, 2, { speed: "20 ft." }).map(m => m.speed), [4, 4]);
  const ghost = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "catalogs", "srd-5.1", "monsters.json"), "utf8")).find(m => m.id === "ghost"); assert.equal(S.creature(ghost, 5).template.speed, 8);
});
test("a lair's group makes at most one attack on each hero in a round, and one power in the whole fight", () => {
  const ghoul = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "monster-profiles", "ghoul.json"), "utf8")), group = S.lairGroup(ghoul, 5, 3, 4), stats = S.newStats();
  for (const m of group) { m.hp = m.max = 1e6; m.speed = 40; m.moves = []; m.attacks = [{ ...m.attacks[0], atk: 99, terms: [{ k: 1 }] }]; }
  const p = S.party(3, 5).map(h => ({ ...h, melee: false, cls: "Fighter" })), r = S.fight(p, group, { R: dice("g"), stats, maxRounds: 1, surprise: "heroes" }); assert.ok(r.taken <= 3 && r.taken > 0, String(r.taken));
});
test("one or two heroes with no Dungeon Master meet a third or two thirds of a campaign's creature", () => {
  const whole = S.creature(winter("Gift Mimic"), 10, { heroes: 2 }).template, two = S.creature(winter("Gift Mimic"), 10, { heroes: 2, noDM: true }).template;
  assert.equal(two.hp, Math.round(whole.hp * 2 / 3)); assert.equal(two.ease, 2 / 3); assert.equal(S.creature(winter("Gift Mimic"), 10, { heroes: 3, noDM: true }).template.ease, undefined);
});
test("tired and depleted heroes, parties of one to six, and the three mixes", () => {
  for (const mix of Object.keys(S.MIXES)) for (let n = 1; n <= 6; n++) assert.equal(S.party(n, 7, { mix }).length, n);
  const [t] = S.party(1, 7, { mix: "casters", state: "tired" }), [d] = S.party(1, 7, { state: "depleted" }); assert.equal(t.hp, Math.ceil(t.max * 0.6)); assert.equal(S.slotLevels(t), 0); assert.equal(d.hp, Math.ceil(d.max * 0.3));
  assert.throws(() => S.party(7, 1), /No such party/);
});
test("how many come: today's dice, and what a limit does", () => {
  const R = dice("n"), some = rule => Array.from({ length: 4000 }, () => S.population(R, 4, rule)), avg = l => l.reduce((a, b) => a + b, 0) / l.length;
  const now = some(); assert.ok(Math.min(...now) === 4 && Math.max(...now) === 8 && Math.abs(avg(now) - 6) < 0.1);
  const half = some({ schemaVersion: 1, spawn: { mode: "dice", dice: { count: 1, sides: 4 }, rollPer: "hero", divisor: 2, divide: "total", rounding: "floor", minimum: 1, maximum: { type: "perHero", count: 1.5 } } }); assert.ok(Math.abs(avg(half) - 4.69) < 0.08 && Math.max(...half) === 6);
});
test("fights one after another: without rest fewer come through than with it, and rests are counted", () => {
  const foes = () => Array.from({ length: 3 }, () => S.creature(srd("ogre"), 4).make()), run = rests => S.series({ party: { size: 4, level: 4 }, fights: [{ foes }, { foes }, { foes }, { foes, major: true }], rests, runs: 150, seed: "r" });
  const none = run("none"), major = run("major"); assert.ok(none.through < major.through); assert.equal(none.shortRests + none.longRests, 0); assert.ok(major.longRests > 0 && major.shortRests > 0);
  for (let i = 1; i < 4; i++) assert.ok(none.after[i] <= none.after[i - 1]);
});
test("the command line plays ordinary monsters and a campaign's places", () => {
  const run = (...args) => execFileSync(process.execPath, [path.join(ROOT, "tools/fight_simulator.js"), ...args, "--fights", "20"], { encoding: "utf8" });
  assert.match(run("--monster", "srd:ogre", "--count", "2", "--level", "4", "--heroes", "all"), /\| Ogre \| 6 \| 2\.0 \|/);
  assert.match(run("--campaign", "winter-wonderland", "--level", "9", "--per-hero", "1"), /13 Grand Workshop \| 4 \| 4\.0/);
  const { groupAt } = require("../../tools/fight_simulator.js"), rule = { schemaVersion: 1, spawn: { ...S.SPAWN.now.spawn, maximum: { type: "perHero", count: 1.5, levels: { 17: 1 } } } };
  const most = level => { const g = groupAt({ who: [{ creature: "Gift Mimic", die: 4 }] }, new Map([["Gift Mimic", winter("Gift Mimic")]]), level, 4, { rule }), R = dice("lv"); return Math.max(...Array.from({ length: 200 }, () => g(R).length)); };
  assert.deepEqual([most(16), most(17)], [6, 4], "a limit by level follows the level of the fight");
});
test("a party rests only where the way there has a place for it", () => {
  const foes = () => Array.from({ length: 3 }, () => S.creature(srd("ogre"), 4).make());
  const run = (...rest) => S.series({ party: { size: 4, level: 4 }, fights: [undefined, ...rest].map(r => ({ foes, rest: r })), rests: "places", runs: 100, seed: "p" });
  const none = run(undefined, undefined), short = run("short", undefined), long = run("long", undefined);
  assert.deepEqual([none.shortRests, none.longRests, short.longRests, long.shortRests], [0, 0, 0, 0]);
  assert.ok(short.shortRests > 0 && long.longRests > 0 && none.through < long.through);
});
test("a long rest gives all Hit Dice back in the app and half of them by the rules", () => {
  for (const [play, left] of [["app", 8], ["rules", 4]]) { const p = S.party(1, 8, {}); p[0].hd = 0; S.longRest(p, play); assert.equal(p[0].hd, left); }
});
test("a creature that reaches nobody dashes", () => {
  const stats = S.newStats(), foes = [S.creature(srd("zombie"), 1).make()];
  S.fight(S.party(1, 1, { mix: "casters" }), foes, { R: S.rng(3), stats, room: [40, 12], surprise: "heroes" });
  assert.ok(stats.dashes > 0);
});
