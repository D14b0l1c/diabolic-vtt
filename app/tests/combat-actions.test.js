// Run from repository root: node --test app/tests/combat-actions.test.js
// The actions in combat (SRD 5.1, p. 93 and 94) and the order of combat (p. 90 and 91), played on a running server by a DM's
// screen and a player's: Attack, Cast a Spell, Dash, Disengage, Dodge, Help, Hide, Ready, Search and Use an Object, each for a
// hero (fightCard, fightDo) and for a monster (monsterAct and the monster's own turn), then surprise and the shared initiative
// roll with the DM's two buttons. combat-in-every-campaign.test.js plays them in each kind of campaign.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const { HALL, fixture, room, sheet } = require("./darkness-kit.js");
const { actionHeaders, fetchTimed } = require("./server-test-kit.js");
const { diceEnv } = require("./seeded-dice.js");

const ALL = { concurrency: 2 };
const HERO = { level: 5, hp: 90, hpMax: 90, ac: 14, speed: 30, abil: { str: 16, dex: 14, con: 14, int: 10, wis: 10, cha: 10 }, attacks: [{ name: "Longsword", hit: 7, dmg: "1d8+3 slashing" }, { name: "Longbow", hit: 5, dmg: "1d8+2 piercing" }] };
const CLUMSY = { ...HERO, abil: { ...HERO.abil, dex: 1 } }, NIMBLE = { ...HERO, abil: { ...HERO.abil, dex: 30 }, skills: { Stealth: 2 } };

// Hero A stands at the left (0.225, 0.525), Hero B at the right (0.775, 0.525); a square is 0.05 wide.
async function table(t, { hero = HERO, die, dice, auto = true, walls = null, notes } = {}) {
  const f = await fixture(t, { configuration: walls, notes, ...(die ? { env: diceEnv(1, { 20: die, ...dice }) } : {}) });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A", hero) });
  f.one = await f.screen("player", "Player One", "hero-00a");
  f.now = () => f.sync(f.watcher, f.one);
  f.as = async a => { await f.dm({ map: HALL, ...a }); await f.now(); };
  f.send = async a => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: f.one.id, ...a }) });
    const out = r.status === 200 ? await r.json() : { status: r.status };
    await f.now(); return out;
  };
  f.card = async name => (await f.send({ type: "fightCard", targetId: f.token(name).id })).card;
  f.do = (key, name = "Hero A") => f.send({ type: "fightDo", key, targetId: f.token(name).id });
  f.choice = async (key, name = "Hero A") => (await f.card(name)).choices.find(c => c.key === key);
  f.it = () => f.watcher.state().init[HALL];
  f.entry = name => f.it().order.find(o => o.name === name);
  f.monster = async (name, x, y, more = {}) => { await f.as({ type: "add", url: "", name, kind: "monster", x, y, hpMax: 900, ...more }); return f.token(name); };
  f.turn = async name => { const id = f.token(name).id; for (let i = 0; i < 12 && f.it().order[f.it().turn].tokenId !== id; i++) await f.as({ type: "initNext" }); assert.equal(f.it().order[f.it().turn].tokenId, id); };
  f.lines = () => f.watcher.messages.filter(m => m.type === "chat").map(m => m.entry);
  f.said = re => f.lines().some(e => re.test(e.text || e.label || ""));
  f.monsterDoes = (key, more) => f.as({ type: "monsterAct", key, ...more });
  f.strike = async (name, id = "hero-00a") => { await f.as({ type: "monsterCombatRoll", tokenId: f.token(name).id, sheetId: id, ac: 14 }); return f.watcher.state().monsterCombatRolls.at(-1); };
  if (!auto) await f.as({ type: "autoFight", on: false });
  await f.now();
  return f;
}
const adv = r => (r.attack || r.roll || r).adv || null;

test("a hero's cards name every action in combat, and the action is spent once", ALL, async t => {
  const f = await table(t, { auto: false });
  await f.monster("Grumble", 0.275, 0.525); await f.as({ type: "initRoll" }); await f.turn("Hero A");
  const own = (await f.card("Hero A")).choices.filter(c => c.group === "combat");
  assert.deepEqual(own.map(c => c.key).sort(), ["trick:dash", "trick:disengage", "trick:dodge", "trick:object", "trick:ready", "trick:ready:shot", "trick:search:Perception"]);
  assert.deepEqual(own.filter(c => c.off), [], "all of them can be chosen");
  assert.ok((await f.card("Hero A")).choices.some(c => c.key === "trick:hide"));
  const foe = (await f.card("Grumble")).choices;
  assert.ok(foe.some(c => c.key === "atk:0" && !c.off) && foe.some(c => c.key === "trick:help" && !c.off));
  assert.ok(await f.choice("trick:help", "Hero B"));
  await f.do("trick:object"); assert.ok(f.said(/^Hero A uses an object or tries something else/));
  for (const c of (await f.card("Hero A")).choices.filter(c => c.group === "combat")) assert.ok(c.off, c.key + " after the action is used");
  await f.do("trick:dodge"); assert.equal(f.entry("Hero A").dodge, undefined, "a second action is not taken");
});

test("Dodge: attacks have disadvantage and Dexterity saves advantage until the hero's next turn, not at speed 0", ALL, async t => {
  const f = await table(t, { auto: false });
  await f.monster("Ghoul", 0.275, 0.525); await f.as({ type: "initRoll" }); await f.turn("Hero A");
  const save = async () => { await f.send({ type: "roll", expr: "1d20+2", label: "Hero A: Dexterity save" }); return adv(f.lines().filter(e => e.roll && /Dexterity save/.test(e.label)).at(-1)); };
  assert.equal(adv(await f.strike("Ghoul")), null); assert.equal(await save(), null);
  await f.do("trick:dodge");
  assert.equal(adv(await f.strike("Ghoul")), "dis"); assert.equal(await save(), "adv");
  await f.as({ type: "update", id: f.token("Hero A").id, conds: ["grappled"] });
  assert.equal(adv(await f.strike("Ghoul")), null, "held to a speed of 0"); assert.equal(await save(), null);
  await f.as({ type: "update", id: f.token("Hero A").id, conds: [] });
  await f.as({ type: "initNext" }); await f.turn("Hero A");
  assert.equal(adv(await f.strike("Ghoul")), null, "over when the next turn starts");
});

test("Dash and Disengage: twice the speed, and no swing at a hero who leaves", ALL, async t => {
  const f = await table(t);
  await f.monster("Grumble", 0.275, 0.525); await f.as({ type: "initRoll" }); await f.turn("Hero A");
  await f.do("trick:disengage");
  await f.send({ type: "move", id: f.token("Hero A").id, x: 0.075, y: 0.525 });
  assert.ok(Math.abs(f.token("Hero A").x - 0.075) < 0.01); assert.equal(f.said(/as Hero A moves away|on the way out/), false);
  await f.as({ type: "initNext" }); await f.turn("Hero A"); await f.do("trick:dash");
  await f.send({ type: "move", id: f.token("Hero A").id, x: 0.075, y: 0.075 }); await f.send({ type: "move", id: f.token("Hero A").id, x: 0.175, y: 0.075 });
  assert.ok(Math.abs(f.token("Hero A").x - 0.175) < 0.01 && Math.abs(f.token("Hero A").y - 0.075) < 0.01, "45 and 10 feet in one turn");
});

test("Help: it outlasts the monster's own turn, serves the next friend only, and ends with the helper's next turn", ALL, async t => {
  const f = await table(t, { auto: false });
  await f.monster("Grumble", 0.275, 0.525); await f.as({ type: "initRoll" }); await f.turn("Hero A");
  await f.do("trick:help", "Grumble");
  const helper = f.token("Hero A").id;
  assert.equal(f.entry("Grumble").helped, helper);
  await f.turn("Grumble"); assert.equal(f.entry("Grumble").helped, helper, "still there in the monster's turn");
  await f.turn("Hero A"); assert.equal(f.entry("Grumble").helped, undefined, "gone at the helper's next turn");
  // a friend's task
  await f.do("trick:help", "Hero B");
  const boons = async () => ((await f.saved()).boons || {})["hero-00b"] || [];
  assert.deepEqual((await boons()).map(b => [b.name, b.checkAdv]), [["Help", true]]);
  await f.as({ type: "initNext" }); await f.turn("Hero A");
  assert.deepEqual(await boons(), []);
});

test("Ready: the reaction is offered when the monster comes, also when the DM moves it, and ends with the next turn", ALL, async t => {
  const f = await table(t);
  await f.monster("Grumble", 0.475, 0.525); await f.as({ type: "initRoll" }); await f.turn("Hero A");
  await f.do("trick:ready"); assert.equal(f.entry("Hero A").readied, "near");
  await f.turn("Grumble"); await f.as({ type: "move", id: f.token("Grumble").id, x: 0.275, y: 0.525 });
  const { react } = f.one.state().fightAsk || {};
  assert.match(react.text, /^The Grumble moves\. You were waiting for this!/); assert.ok(react.options.some(o => /Longsword/.test(o.label)), JSON.stringify(react));
  await f.send({ type: "fightReact", id: react.id, key: react.options.find(o => /Longsword/.test(o.label)).key });
  assert.equal(f.entry("Hero A").did.reaction !== undefined, true, "it is the hero's reaction");
  await f.turn("Hero A"); assert.equal(f.entry("Hero A").readied, undefined);
});

test("a monster has the same actions on the DM's buttons, and pressing again takes back what only lasts", ALL, async t => {
  const f = await table(t);
  await f.monster("Ghoul", 0.275, 0.525); await f.monster("Skeleton", 0.225, 0.575); await f.as({ type: "initRoll" }); await f.turn("Ghoul");
  for (const [key, field] of [["dash", "dash"], ["disengage", "disengaged"], ["dodge", "dodge"], ["ready", "readied"]]) {
    await f.monsterDoes(key); assert.equal(f.entry("Ghoul")[field], true, key); assert.equal(f.entry("Ghoul").did.action, key);
    await f.monsterDoes(key); assert.equal(f.entry("Ghoul")[field], undefined, key + " taken back");
  }
  await f.monsterDoes("help"); assert.equal(f.entry("Hero A").helped, f.token("Ghoul").id);
  await f.turn("Skeleton"); assert.equal(adv(await f.strike("Skeleton")), "adv", "the other monster has advantage"); assert.equal(adv(await f.strike("Skeleton")), null, "once");
  await f.monsterDoes("search"); assert.ok(f.said(/Skeleton searches: Perception/));
  await f.monsterDoes("object"); assert.ok(f.said(/uses an object/));
  await f.monsterDoes("hide"); assert.equal(!!f.token("Skeleton").hidden, false, "not in front of a hero");
  await f.turn("Ghoul"); await f.monsterDoes("dodge", { quick: true }); assert.deepEqual(f.entry("Ghoul").did, { bonus: "dodge" }, "as a bonus action its action is still there");
  await f.turn("Hero A"); await f.do("atk:0", "Ghoul");
  assert.equal(adv(f.lines().filter(e => e.roll && /to hit|Longsword/.test(e.label || "")).at(-1)), "dis");
});

test("a monster's Ready strikes the hero who comes within its reach", ALL, async t => {
  const f = await table(t);
  await f.monster("Grumble", 0.425, 0.525); await f.as({ type: "initRoll" }); await f.turn("Grumble"); await f.monsterDoes("ready");
  await f.turn("Hero A"); await f.send({ type: "move", id: f.token("Hero A").id, x: 0.375, y: 0.525 });
  assert.ok(f.said(/was waiting/)); assert.equal(f.entry("Grumble").readied, undefined);
});

test("a monster hides behind a wall, is off the players' screens, and strikes out of hiding with advantage", ALL, async t => {
  const f = await table(t, { auto: false, die: 18, walls: room("closed") });
  await f.dm({ type: "remove", id: f.token("Hero B").id });
  await f.monster("Ghoul", 0.775, 0.525); await f.as({ type: "initRoll" }); await f.turn("Ghoul"); await f.monsterDoes("hide");
  assert.deepEqual([f.token("Ghoul").hidden, f.entry("Ghoul").unseen], [true, true]);
  assert.equal(f.one.state().tokens.some(k => k.name === "Ghoul"), false);
  await f.as({ type: "move", id: f.token("Ghoul").id, x: 0.275, y: 0.525 });
  assert.equal(adv(await f.strike("Ghoul")), "adv"); assert.equal(!!f.token("Ghoul").hidden, false, "its attack shows where it is");
  assert.equal(adv(await f.strike("Ghoul")), null, "once");
});

test("a monster that sees nobody because the hero hides searches by itself", ALL, async t => {
  const f = await table(t, { hero: NIMBLE, die: 15 });
  await f.dm({ type: "remove", id: f.token("Hero B").id }); await f.do("trick:hide");
  await f.monster("Grumble", 0.725, 0.525); if (!f.it()) await f.as({ type: "initRoll" });
  for (const o of f.it().order.filter(o => o.pending)) await f.as({ type: "initFill" });
  await f.turn("Grumble"); assert.equal(f.entry("Hero A").unseen, true);
  await f.as({ type: "monsterGo" }); await new Promise(r => setTimeout(r, 300)); await f.now();
  assert.ok(f.said(/Grumble searches: Perception/)); assert.ok(f.said(/searches, and finds nobody|moves about, searching/));
});

test("a monster that reaches nobody dashes by itself", ALL, async t => {
  const f = await table(t);
  await f.dm({ type: "remove", id: f.token("Hero B").id });
  await f.monster("Grumble", 0.825, 0.525); await f.as({ type: "initRoll" }); await f.turn("Grumble");
  await f.as({ type: "monsterGo" }); await new Promise(r => setTimeout(r, 300)); await f.now();
  assert.ok(f.token("Grumble").x < 0.4, "about 55 feet: " + f.token("Grumble").x); assert.ok(f.said(/dashes toward Hero A/));
});

for (const button of ["initRoll", "initAsk"]) {
  test(button + ": a defeated monster on the map rolls nothing and gets no turn", ALL, async t => {
    const f = await table(t, { auto: false });
    await f.monster("Ghoul 1", 0.275, 0.525); await f.monster("Ghoul 2", 0.325, 0.525);
    await f.as({ type: "update", id: f.token("Ghoul 1").id, hp: 0 });
    await f.as({ type: button });
    assert.equal(f.entry("Ghoul 1"), undefined); assert.ok(f.entry("Ghoul 2")); assert.ok(f.entry("Hero A"));
  });
  test(button + ": identical monsters share a roll, others do not", ALL, async t => {
    const f = await table(t, { auto: false }), names = ["Goblin 1", "Goblin 2", "Goblin 3", "Goblin 4", "Goblin 5", "Goblin 6"];
    for (const [i, n] of names.entries()) await f.monster(n, 0.525 + i * 0.05, 0.125);
    await f.as({ type: button });
    const rolls = names.map(n => [f.entry(n).die, f.entry(n).value]);
    assert.deepEqual(rolls, names.map(() => rolls[0]), "one roll for the group");
    const order = f.it().order.map(o => o.name), at = names.map(n => order.indexOf(n));
    assert.equal(Math.max(...at) - Math.min(...at), 5, "they act together: " + order);
  });
  test(button + ": a sneaking hero surprises the monster, once", ALL, async t => {
    const f = await table(t, { hero: NIMBLE, die: 15 });
    await f.dm({ type: "remove", id: f.token("Hero B").id });
    await f.do("trick:hide"); assert.ok((await f.saved()).sneak["hero-00a"], "the hero sneaks");
    await f.as({ type: "autoFight", on: false });
    await f.monster("Grumble", 0.725, 0.525);
    await f.as({ type: button }); if (button === "initAsk") { assert.equal(f.entry("Grumble").surprised, true); await f.send({ type: "initMine", sheetId: "hero-00a" }); }
    assert.ok(f.said(/^Surprise! Grumble is caught off guard/)); assert.equal(f.entry("Hero A").unseen, true);
    await f.turn("Hero A"); await f.as({ type: "initNext" });
    assert.equal(f.it().order[f.it().turn].name, "Hero A", "the monster's first turn is passed over"); assert.equal(f.it().round, 2);
    assert.ok(f.said(/^Grumble is surprised and misses this turn/)); await f.as({ type: "initNext" });
    assert.equal(f.it().order[f.it().turn].name, "Grumble", "only its first");
    await f.as({ type: "initRoll" }); assert.equal(f.it().order.some(o => o.surprised), false, "rolling again in a fight surprises nobody");
  });
  test(button + ": nobody is surprised by a hero in plain sight, or by one who sneaks badly", ALL, async t => {
    const f = await table(t, { hero: CLUMSY, die: 2 });
    await f.do("trick:hide"); await f.as({ type: "autoFight", on: false }); await f.monster("Grumble", 0.725, 0.525);
    await f.as({ type: button }); assert.equal(f.said(/^Surprise!/), false); assert.equal(f.it().order.some(o => o.surprised), false);
  });
}

test("a monster farther off that comes into a fight at its start is surprised with the others, and acts on their roll", ALL, async t => {
  const f = await table(t, { hero: NIMBLE, die: 15 });
  await f.dm({ type: "remove", id: f.token("Hero B").id }); await f.do("trick:hide");
  await f.monster("Goblin 1", 0.125, 0.525); await f.monster("Goblin 2", 0.825, 0.525); // (70 feet apart: only the first is near the attack)
  assert.equal(f.it(), undefined, "nobody has noticed the hero");
  await f.do("atk:0", "Goblin 1");
  assert.equal(f.it().waiting, true); const [one, two] = ["Goblin 1", "Goblin 2"].map(f.entry);
  assert.deepEqual([one.surprised, two.surprised], [true, true]); assert.deepEqual([two.die, two.value], [one.die, one.value]);
  assert.ok(f.said(/^Surprise! Goblin 2 is caught off guard/));
  await f.send({ type: "initMine", sheetId: "hero-00a" }); await f.turn("Hero A"); await f.as({ type: "initNext" });
  assert.deepEqual([f.it().order[f.it().turn].name, f.it().round], ["Hero A", 2], "both miss their first turn");
});
test("a monster that comes into a fight at its start is not surprised by a hero in plain sight", ALL, async t => {
  const f = await table(t, { die: 15 }); await f.as({ type: "autoFight", on: false });
  await f.monster("Goblin 1", 0.125, 0.525); await f.monster("Goblin 2", 0.825, 0.525);
  await f.as({ type: "autoFight", on: true }); await f.now();
  assert.ok(f.entry("Goblin 1") && f.entry("Goblin 2")); assert.equal(f.it().order.some(o => o.surprised), false); assert.equal(f.said(/^Surprise!/), false);
});

// SRD 5.1, "Damage Resistance and Vulnerability": half of the damage of a type the creature resists, whoever deals it and when.
const NOTES = ["Zombie", "Ghost", "Black Cat"].map(n => path.join(__dirname, "../../campaigns/halloween-haunted-mansion/Monsters", n + ".md"));
test("a monster that plays its own turn moves at the speed its stat block gives", ALL, async t => {
  // dashing is twice the speed: Zombie 20 ft., Black Cat 40 ft., Ghost 0 ft. on foot and 40 ft. in the air, a name without a note 30 ft.
  for (const [name, feet] of [["Zombie 1", 40], ["Ghost", 80], ["Black Cat", 80], ["Grumble", 60]]) {
    const f = await table(t, { notes: NOTES });
    await f.as({ type: "remove", id: f.token("Hero B").id });
    await f.as({ type: "move", id: f.token("Hero A").id, x: 0.025, y: 0.525 });
    await f.monster(name, 0.975, 0.525); await f.as({ type: "initRoll" }); await f.turn(name);
    await f.as({ type: "monsterGo" }); await new Promise(r => setTimeout(r, 300)); await f.now();
    const walked = Math.round((0.975 - f.token(name).x) / 0.05) * 5;
    assert.equal(walked, feet, name + " walked " + walked + " feet");
  }
});

test("a creature whose note is gone moves at the usual speed again", ALL, async t => {
  const f = await table(t, { notes: NOTES }), note = path.join(path.dirname(f.data), "content", "Monsters", "Zombie.md");
  await f.as({ type: "remove", id: f.token("Hero B").id });
  await f.as({ type: "move", id: f.token("Hero A").id, x: 0.025, y: 0.525 });
  fs.rmSync(note);
  await new Promise(r => setTimeout(r, 10100)); // the campaign's folder is read again after ten seconds
  await f.monster("Zombie", 0.975, 0.525); await f.as({ type: "initRoll" }); await f.turn("Zombie");
  await f.as({ type: "monsterGo" }); await new Promise(r => setTimeout(r, 300)); await f.now();
  assert.equal(Math.round((0.975 - f.token("Zombie").x) / 0.05) * 5, 60);
});

test("a swing at a hero who walks away is halved by what the hero resists, like any other blow", ALL, async t => {
  const build = { version: 1, ruleset: "5e-2014", race: { id: "dragonborn", choices: { ancestry: ["red"] } }, backgroundId: "acolyte", background: { languages: ["Elvish", "Dwarvish"] }, baseAbilities: { str: 14, dex: 14, con: 14, int: 16, wis: 16, cha: 16 },
    advancement: Array.from({ length: 5 }, (_, i) => ({ classId: "fighter", level: i + 1 })), subclasses: { fighter: require("../engine/class-options-2014.js").srdSubclasses.fighter }, equipment: [], spells: [] };
  const f = await table(t, { die: 15, dice: { 6: 3 }, hero: { cls: "Fighter", level: 5, hp: 90, hpMax: 90, ac: 10, build } }); // (a red dragonborn takes half of fire)
  await f.as({ type: "encounterBuild", hidden: false, entries: [{ monster: "srd-5-1:monster:fire-elemental", count: 1 }] });
  await f.as({ type: "move", id: f.token("Fire Elemental").id, x: 0.275, y: 0.525 }); await f.as({ type: "initRoll" });
  const hp = () => f.watcher.state().sheets.find(s => s.id === "hero-00a").hp;
  await f.turn("Fire Elemental"); let had = hp(); await f.as({ type: "monsterGo" });
  assert.equal(had - hp(), 8, "its two touches on its own turn: 2d6+3 fire is 9, halved to 4 each");
  await f.turn("Hero A"); had = hp(); await f.send({ type: "move", id: f.token("Hero A").id, x: 0.125, y: 0.525 });
  assert.ok(f.said(/^The Fire Elemental hits Hero A on the way out for 4 damage\./), f.lines().slice(-3).map(e => e.text).join(" | "));
  assert.equal(had - hp(), 4, "and the touch as the hero leaves is halved too");
});

// SRD 5.1, "Multiattack": an owlbear strikes once with its beak and once with its claws, a young dragon bites once and claws twice.
test("a monster's turn uses the attacks its Multiattack names, and comes near enough for them", ALL, async t => {
  const f = await table(t, { die: 15, dice: { 6: 3, 8: 3, 10: 3 } }); // every attack hits
  const swings = async (id, name, x, turns = 1) => {
    await f.as({ type: "encounterBuild", hidden: false, entries: [{ monster: "srd-5-1:monster:" + id, count: 1 }] });
    await f.as({ type: "move", id: f.token(name).id, x, y: 0.525 }); await f.as({ type: "initRoll" });
    let before = 0; for (let i = 0; i < turns; i++) { await f.turn(name); before = f.lines().length; await f.as({ type: "monsterGo" }); }
    const dice = f.lines().slice(before).map(e => (/a hit for .*\((\d+d\d+)/.exec(e.text || "") || [])[1]).filter(Boolean);
    const at = f.token(name).x; await f.as({ type: "remove", id: f.token(name).id }); await f.as({ type: "initEnd" });
    return { dice, at };
  };
  assert.deepEqual((await swings("owlbear", "Owlbear", 0.3)).dice, ["1d10", "2d8"], "beak, then claws");
  const dragon = await swings("young-red-dragon", "Young Red Dragon", 0.4, 2); // (its first turn is its breath) its bite reaches 10 feet, its claws 5
  assert.deepEqual(dragon.dice.map(d => d.split("+")[0]), ["2d10", "2d6", "2d6"], "one bite, two claws");
  assert.ok(dragon.at < 0.4, "it walked up to use its claws too");
});

test("what a creature has done on its turn stays done when the DM steps back and forward again", ALL, async t => {
  const f = await table(t, { auto: false });
  await f.monster("Ghoul", 0.275, 0.525); await f.as({ type: "initRoll" }); await f.turn("Hero A");
  await f.do("trick:dodge"); await f.turn("Ghoul"); await f.monsterDoes("dodge");
  const hero = JSON.stringify(f.entry("Hero A").did), ghoul = JSON.stringify(f.entry("Ghoul").did); assert.ok(f.entry("Ghoul").dodge);
  await f.as({ type: "initPrev" }); await f.as({ type: "initNext" });
  assert.equal(JSON.stringify(f.entry("Ghoul").did), ghoul, "the Ghoul's action is still used"); assert.ok(f.entry("Ghoul").dodge, "and it still dodges");
  assert.equal(JSON.stringify(f.entry("Hero A").did), hero); assert.ok(f.entry("Hero A").dodge);
  // a new round is a new turn
  await f.as({ type: "initNext" }); await f.turn("Ghoul");
  assert.equal(f.entry("Ghoul").did, undefined); assert.equal(f.entry("Ghoul").dodge, undefined);
});
