// Run from repository root: node --test app/tests/essence-powers-server.test.js
// An absorbed Essence's power applied by the table itself, on a server of its own with a small campaign of its own (an
// Essence note with Power lines, engine/essence-powers.js): advantage on a named check, half damage of a type, more damage on
// an attack, a once-a-day button used and then refused, a skill and a learned spell written on the sheet and taken off when
// the power fades, and a hero with no Essence, who plays as before. Nothing here needs the shipped campaign.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Options = require("../engine/class-options-2014.js");
const { HALL, serve, sheet, until } = require("./darkness-kit");
const { actionHeaders, fetchTimed } = require("./server-test-kit");
const { diceEnv } = require("./seeded-dice");

// the campaign's Essences: each with the words of its Buff and the Power the table applies
const ESSENCES = {
  "Essence of Brass": { buff: "You are frightening and strong.", power: { advantage: { checks: ["Intimidation", "str"], deathSaves: true } } },
  "Essence of Glass": { buff: "Wails do less to you.", power: { resist: ["psychic"], immune: ["frightened"] } },
  "Essence of Coal": { buff: "Your blows burn cold.", power: { damage: { dice: "1d4", type: "necrotic" }, critDice: 1 } },
  "Essence of Flint": { buff: "Once per day, scare an enemy.", power: { button: { kind: "condition", cond: "frightened", rounds: 10, feet: 30 } } },
  "Essence of Salt": { buff: "You lie well and know a spell.", power: { proficient: ["Deception"], button: { kind: "learn", maxLevel: 1 } } },
  "Essence of Iron": { buff: "Once per day, roll a missed attack again.", power: { button: { kind: "reroll" } } },
  "Essence of Ember": { buff: "Once per day, one hit burns.", power: { button: { kind: "damage", dice: "2d6", type: "fire" } } },
  "Essence of Veil": { buff: "Once per day, turn unseen.", power: { button: { kind: "spell", spell: "invisibility" } } },
  "Essence of Mud": { buff: "Nothing the table can apply.", line: '{"fly":30}' },
  "Essence of Fog": { buff: "Only words." }
};
const picture = (() => { const b = Buffer.alloc(33); Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(b); b.writeUInt32BE(13, 8); b.write("IHDR", 12, "ascii"); b.writeUInt32BE(1000, 16); b.writeUInt32BE(1000, 20); return b; })();
function campaign(content) {
  fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true });
  fs.writeFileSync(path.join(content, "Lairs", "images", "00 Start map.png"), picture);
  fs.mkdirSync(path.join(content, "Monsters")); fs.mkdirSync(path.join(content, "Handouts"));
  let note = "# Essence\n";
  Object.entries(ESSENCES).forEach(([type, e], i) => {
    fs.writeFileSync(path.join(content, "Monsters", "Keeper " + (i + 1) + ".md"), `---\ntype: "monster"\nessence:\n  - "${type}"\n---\n# Keeper ${i + 1}\n`);
    note += `\n### ${i + 1}. ${type}\n\nBuff: ${e.buff}\n` + (e.power || e.line ? "\nPower: `" + (e.line || JSON.stringify(e.power)) + "`\n" : "") + "\nVisual Effect: A faint glow.\n";
  });
  fs.writeFileSync(path.join(content, "Handouts", "Essence.md"), note);
}
const build = (cls, level) => ({ version: 1, ruleset: "5e-2014", race: { id: "human", choices: { language: ["Elvish"] } }, backgroundId: "acolyte", background: { languages: ["Giant", "Dwarvish"] },
  baseAbilities: { str: 16, dex: 14, con: 14, int: 14, wis: 14, cha: 14 }, advancement: Array.from({ length: level }, (_, i) => ({ classId: cls, level: i + 1 })),
  subclasses: level >= 3 ? { [cls]: Options.srdSubclasses[cls] } : {}, equipment: ["longsword"], spells: [] });

// One hero (Hero A, a fighter made by the builder, Player One) in the hall, with the Essences given absorbed; a DM screen
// that watches. seed: the server's dice are a known sequence (two tables with the same seed roll the same).
async function table(t, { absorbed = [], seed, hero } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-essence-power-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data); campaign(content);
  const f = await serve(t, { root, data, content, env: seed === undefined ? undefined : diceEnv(seed) });
  f.watcher = await f.screen("dm", "Test DM");
  await f.dm({ type: "grid", url: HALL, cols: 20 });
  await f.dm({ type: "sheet", owner: "Player One", sheet: hero || sheet("hero-00a", "Hero A", { cls: "fighter", level: 3, hp: 400, hpMax: 400, ac: 30, speed: 30, build: build("fighter", 3) }) });
  await f.sync(f.watcher);
  f.token = name => f.watcher.state().tokens.find(k => k.name === name);
  await f.dm({ type: "move", id: f.token("Hero A").id, x: 0.225, y: 0.525 });
  for (const type of absorbed) await f.dm({ type: "essenceAdd", essence: type, status: "absorbed", holder: "hero-00a" });
  f.one = await f.screen("player", "Player One", "hero-00a");
  f.sync2 = () => f.sync(f.watcher, f.one);
  f.reply = async a => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: f.one.id, ...a }) }); return { status: r.status, ...(r.status === 200 ? await r.json() : { text: await r.text() }) }; };
  f.it = () => f.watcher.state().init[HALL];
  f.card = async targetId => { await f.sync2(); return (await f.reply({ type: "fightCard", targetId })).card; };
  f.do = async (key, targetId) => { const out = await f.reply({ type: "fightDo", targetId, key }); await f.sync2(); return out; };
  f.turnTo = async id => { await f.sync2(); const up = () => f.it().order[f.it().turn].tokenId; for (let i = 0; i < 8 && up() !== id; i++) { await f.dm({ type: "initNext", map: HALL }); await f.sync2(); } assert.equal(up(), id); };
  // a monster beside the hero and a fight on the hero's turn
  f.fight = async (name = "Grumble", hp = 300) => {
    await f.dm({ type: "add", map: HALL, url: "", name, kind: "monster", x: 0.275, y: 0.525, hpMax: hp });
    await f.sync2();
    if (!f.it()) { await f.dm({ type: "initRoll", map: HALL }); await f.sync2(); }
    if (f.it().waiting) { await f.reply({ type: "initMine", sheetId: "hero-00a" }); await f.sync2(); }
    await f.turnTo(f.token("Hero A").id);
    return f.token(name);
  };
  f.lines = () => f.watcher.messages.filter(m => m.type === "chat").map(m => m.entry);
  f.mine = () => (f.one.state().campaign.found || []).filter(e => e.holder === "hero-00a");
  return f;
}
const essenceKeys = card => card.choices.filter(c => /^power:essence:/.test(c.key));

test("advantage on a named check: the hero's Scare roll is made with two dice; a hero with no Essence rolls one", async t => {
  const f = await table(t, { absorbed: ["Essence of Brass"] }), m = await f.fight();
  await f.do("trick:scare", m.id);
  const scare = f.lines().find(e => e.label === "Hero A: Scare");
  assert.ok(scare, "the roll is told");
  assert.equal(scare.roll.adv, "adv"); assert.ok(Number.isInteger(scare.roll.dropped), "a second die was rolled and the lower one left out");
  assert.ok(scare.roll.nat >= scare.roll.dropped);
  // told to the hero's player on the Essence's card: what is applied by itself
  const mine = f.mine();
  assert.deepEqual(mine.map(e => [e.type, e.buff, e.power.auto]), [["Essence of Brass", ESSENCES["Essence of Brass"].buff, ["Advantage on Intimidation checks and every Strength check.", "Advantage on death saves."]]]);
  assert.equal(mine[0].power.button, undefined);

  // and on its death saves: down on its own turn, it rolls two dice to hang on
  await f.dm({ type: "initNext", map: HALL }); await f.turnTo(f.token("Hero A").id);
  await f.dm({ type: "sheetHp", id: "hero-00a", mode: "damage", amount: 400 }); await f.sync2();
  const down = await f.card();
  assert.deepEqual(down.choices.map(c => c.key), ["death"]);
  await f.do("death");
  const death = f.lines().find(e => e.label === "Hero A: death save");
  assert.ok(death && death.roll.adv === "adv" && Number.isInteger(death.roll.dropped), "the death save is rolled with advantage");

  const plain = await table(t), m2 = await plain.fight();
  await plain.do("trick:scare", m2.id);
  const one = plain.lines().find(e => e.label === "Hero A: Scare");
  assert.deepEqual([one.roll.adv, one.roll.dropped], [null, null], "no Essence: one die, as before");
  assert.deepEqual(essenceKeys(await plain.card(m2.id)).concat(essenceKeys(await plain.card())), [], "and no button of an Essence");
  assert.equal(plain.one.state().campaign.found, undefined);
});

test("resistance: the same wail with the same dice does half the damage to the hero who absorbed the Essence", async t => {
  const wail = async absorbed => {
    const f = await table(t, { absorbed, seed: 20261 }), m = await f.fight("Banshee");
    for (let i = 0; i < 6; i++) {
      await f.turnTo(m.id);
      await f.dm({ type: "monsterGo", map: HALL }); await f.sync2();
      const told = f.lines().map(e => /Hero A (?:is caught|gets out of the way) and takes (\d+) damage/.exec(e.text || "")).find(Boolean);
      if (told) return Number(told[1]);
      assert.ok(!f.lines().some(e => /Hero A gets out of the way and takes nothing/.test(e.text || "")), "the wail does half on a save");
    }
    assert.fail("the Banshee never wailed: " + f.lines().map(e => e.text).filter(Boolean).slice(-8).join(" | "));
  };
  const full = await wail([]), halved = await wail(["Essence of Glass"]);
  assert.ok(full >= 2, "the wail hurts: " + full);
  assert.equal(halved, Math.floor(full / 2), `psychic damage is halved (${full} without the Essence, ${halved} with it)`);
});

test("more damage on an attack: every hit of the hero adds the Essence's dice, told with the hit; none without the Essence", async t => {
  const hits = async absorbed => {
    const f = await table(t, { absorbed, seed: 7 }), m = await f.fight(), out = [];
    for (let i = 0; i < 10 && out.length < 2; i++) {
      await f.turnTo(f.token("Hero A").id);
      await f.do("atk:0", m.id);
      const told = f.lines().map(e => e.text || "").filter(x => /^Hero A (?:hits|lands a huge hit on) /.test(x));
      out.splice(0, out.length, ...told);
      await f.dm({ type: "initNext", map: HALL });
    }
    assert.ok(out.length >= 1, "the hero hit at least once");
    return out;
  };
  for (const line of await hits(["Essence of Coal"])) {
    const m = /for (\d+) damage!.*\((\d+) of it necrotic\)/.exec(line);
    assert.ok(m, line);
    assert.ok(Number(m[2]) >= 1 && Number(m[2]) <= 8 && Number(m[1]) > Number(m[2]), line);
  }
  for (const line of await hits([])) assert.ok(!/of it/.test(line), line);
});

test("an older game's hero with two Essences has both: a miss made ready is rolled again once, and one hit made ready burns once", async t => {
  const f = await table(t, { absorbed: ["Essence of Iron", "Essence of Ember"], seed: 11 }), m = await f.fight();
  const iron = "power:essence:essence-of-iron", ember = "power:essence:essence-of-ember";
  assert.deepEqual(essenceKeys(await f.card()).map(c => c.key).sort(), [ember, iron], "both on the hero's own moves");
  assert.match((await f.do(iron)).message, /draws on the Essence of Iron/);
  assert.match((await f.do(ember)).message, /draws on the Essence of Ember/);
  assert.equal(f.it().order.find(o => o.tokenId === f.token("Hero A").id).did?.action, undefined, "making them ready takes nothing of the turn");
  await until("both wait for their moment", () => f.mine().every(e => e.power.button.state === "armed"));
  // not used yet: the same button puts it away and the use is back; then it is made ready again
  const away = (await f.card()).choices.find(c => c.key === iron);
  assert.equal(away.label, "Iron: Roll my next miss again (ready: put it away)");
  assert.match((await f.do(iron)).message, /lets the Essence of Iron rest/);
  await until("ready again, not used", () => f.mine().find(e => e.type === "Essence of Iron").power.button.state === "ready");
  await f.do(iron);
  await until("both wait again", () => f.mine().every(e => e.power.button.state === "armed"));
  const fire = () => f.lines().filter(e => /of it fire\)/.test(e.text || "")), again = () => f.lines().filter(e => /to hit \(a miss, rolled again\)$/.test(e.label || ""));
  const hits = () => f.lines().filter(e => /^Hero A (?:hits|lands a huge hit on) /.test(e.text || "")), misses = () => f.lines().filter(e => /^Hero A misses /.test(e.text || ""));
  for (let i = 0; i < 40 && !(hits().length >= 2 && again().length); i++) {
    await f.turnTo(f.token("Hero A").id);
    await f.do("atk:0", m.id);
    await f.dm({ type: "initNext", map: HALL });
  }
  assert.equal(fire().length, 1, "the fire is on one hit only");
  assert.equal(fire()[0], hits()[0], "the first hit after it was made ready");
  assert.equal(again().length, 1, "one miss was rolled again, and only one");
  assert.ok(hits().length >= 2 || misses().length >= 1);
  await until("both told as used", () => f.mine().every(e => e.power.button.state === "used"));
});

test("a once-a-day button: offered on the monster's card, used, told as used, and refused the second time", async t => {
  const f = await table(t, { absorbed: ["Essence of Flint"] }), key = "power:essence:essence-of-flint";
  assert.deepEqual(f.mine()[0].power, { auto: [], button: { kind: "condition", label: "Flint: Make it frightened", hint: "It is frightened for 1 minute", where: "foe", state: "ready" } });
  const m = await f.fight();
  const offered = essenceKeys(await f.card(m.id));
  assert.deepEqual(offered.map(c => [c.key, c.label, c.sub]), [[key, "Flint: Make it frightened", "It is frightened for 1 minute (once a day)"]]);
  assert.deepEqual(essenceKeys(await f.card()), [], "not on the hero's own card: it needs an enemy");
  const done = await f.do(key, m.id);
  assert.equal(done.message, "The Grumble is frightened of Hero A!");
  assert.ok(f.token("Grumble").conds.includes("frightened"));
  assert.ok(f.it().order.find(o => o.tokenId === f.token("Hero A").id).did.action, "it took the hero's action");
  await until("told as used", () => f.mine()[0].power.button.state === "used");
  assert.deepEqual(essenceKeys(await f.card(m.id)), [], "no longer offered");
  // the next turn of the hero: still used, and a second press is refused in words and changes nothing
  await f.dm({ type: "initNext", map: HALL }); await f.turnTo(f.token("Hero A").id);
  const again = await f.do(key, m.id);
  assert.equal(again.message, "Used today. Sleep to get it back.");
  assert.equal(f.lines().filter(e => e.text === "The Grumble is frightened of Hero A!").length, 1, "nothing happened the second time");
  assert.ok(!f.it().order.find(o => o.tokenId === f.token("Hero A").id).did?.action, "and the refused press took no action");
  // a long rest brings it back
  await f.dm({ type: "remove", id: m.id }); await f.sync2();
  if (f.it()) { await f.dm({ type: "initEnd", map: HALL }); await f.sync2(); }
  const rest = (await f.card()).choices.find(c => c.key === "rest:long");
  assert.ok(rest, "the hero can sleep");
  await f.do("rest:long");
  await until("ready again", () => f.mine()[0].power.button.state === "ready");
});

test("a skill and a learned spell are written on the hero's sheet, once, and taken off when the power fades", async t => {
  const hand = sheet("hero-00a", "Hero A", { cls: "Fighter", level: 3, hp: 30, hpMax: 30, classes: [{ classId: "fighter", level: 3 }], abil: { str: 14, dex: 12, con: 12, int: 10, wis: 10, cha: 12 } });
  const f = await table(t, { hero: hand, absorbed: ["Essence of Salt", "Essence of Mud", "Essence of Fog"] });
  const mySheet = () => f.watcher.state().sheets.find(s => s.id === "hero-00a");
  await until("proficient in Deception", () => Number((mySheet().skills || {}).Deception) === 1);
  assert.ok(f.one.said("Hero A is now proficient in Deception: the Essence of Salt gives it."), "told to the hero's player");
  const salt = () => f.mine().find(e => e.type === "Essence of Salt");
  assert.deepEqual(salt().power.auto, ["Proficient in Deception (on your sheet)."]);
  assert.deepEqual([salt().power.button.state, salt().power.button.maxLevel, salt().power.button.where], ["choose", 1, "card"]);
  for (const type of ["Essence of Mud", "Essence of Fog"]) { const e = f.mine().find(x => x.type === type); assert.ok(e.buff, type + " keeps its words"); assert.equal(e.power, undefined, type + ": nothing is applied"); }
  // the list to choose from, then the choice, made once
  const list = (await f.reply({ type: "essenceLearn", heroId: "hero-00a" })).options;
  assert.ok(list.length > 20 && list.every(s => s.level <= 1) && list.some(s => s.level === 0) && list.some(s => s.level === 1), "cantrips and level 1 spells only");
  const pick = list.find(s => s.id === "shield") || list.find(s => s.level === 1);
  assert.equal((await f.reply({ type: "essenceLearn", heroId: "hero-00a", spell: "fireball" })).status, 400, "not a spell above its level");
  const learned = await f.reply({ type: "essenceLearn", heroId: "hero-00a", spell: pick.id });
  assert.deepEqual([learned.status, learned.done], [200, true]);
  await until("the spell is on the sheet", () => ((mySheet().growth || {}).spells || []).some(s => s.id === pick.id));
  await until("told as chosen", () => salt().power.button.state === "chosen" && salt().power.button.spell === pick.name);
  assert.ok(f.one.said(`✨ Hero A learns ${pick.name} from the Essence of Salt.`));
  const twice = await f.reply({ type: "essenceLearn", heroId: "hero-00a", spell: list.find(s => s.id !== pick.id).id });
  assert.equal(twice.status, 400); assert.match(twice.text, /no spell to learn/);
  assert.deepEqual((await f.reply({ type: "essenceLearn", heroId: "hero-00a" })).options, []);
  // another player may not choose for this hero
  const two = await f.screen("player", "Player Two");
  const other = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player Two"), body: JSON.stringify({ who: "Player Two", role: "player", connection: two.id, type: "essenceLearn", heroId: "hero-00a", spell: "light" }) });
  assert.equal(other.status, 403);
  // the hero dies: the power fades, and what it wrote on the sheet goes with it
  await f.dm({ type: "heroFell", heroId: "hero-00a" });
  await until("Deception and the spell are gone", () => !Number((mySheet().skills || {}).Deception) && !((mySheet().growth || {}).spells || []).length);
  assert.deepEqual(f.mine().map(e => e.power), [undefined, undefined, undefined]);
});

test("a hero who was already proficient keeps the skill when the power fades", async t => {
  const hand = sheet("hero-00a", "Hero A", { cls: "Fighter", level: 3, hp: 30, hpMax: 30, classes: [{ classId: "fighter", level: 3 }], skills: { Deception: 1 } });
  const f = await table(t, { hero: hand, absorbed: ["Essence of Salt"] });
  const mySheet = () => f.watcher.state().sheets.find(s => s.id === "hero-00a");
  await f.sync2();
  assert.equal(mySheet().skills.Deception, 1);
  assert.ok(!f.one.said("Hero A is now proficient in Deception: the Essence of Salt gives it."));
  await f.dm({ type: "heroFell", heroId: "hero-00a" }); await f.sync2();
  assert.equal(mySheet().skills.Deception, 1, "its own proficiency stays");
});

test("a hero made by the builder gets the skill in its build, and loses it with the power", async t => {
  const f = await table(t, { absorbed: ["Essence of Salt"] });
  const mySheet = () => f.watcher.state().sheets.find(s => s.id === "hero-00a");
  await until("proficient in Deception", () => Number((mySheet().skills || {}).Deception) >= 1);
  assert.ok((mySheet().build.features || []).some(x => x.added === true && /Deception/.test(x.name)), "kept in the build record, as a skill added from the rulebooks is");
  await f.dm({ type: "heroFell", heroId: "hero-00a" });
  await until("gone again", () => !Number((mySheet().skills || {}).Deception) && !(mySheet().build.features || []).some(x => /Deception/.test(x.name)));
});

test("a spell from an Essence is cast as the spell is: it takes the action and concentration, and being unseen ends with an attack", async t => {
  const f = await table(t, { absorbed: ["Essence of Veil"] }), m = await f.fight(), key = "power:essence:essence-of-veil";
  const offered = (await f.card()).choices.find(c => c.key === key);
  assert.equal(offered.label, "Veil: Cast Invisibility");
  await f.do(key);
  const me = () => f.token("Hero A"), entry = () => f.it().order.find(o => o.tokenId === me().id);
  assert.ok(me().conds.includes("invisible") && me().conds.includes("concentrating"), "unseen, and concentrating on it: " + me().conds);
  assert.ok(entry().did.action, "the casting was the hero's action");
  assert.equal(f.mine()[0].power.button.state, "used");
  await f.dm({ type: "initNext", map: HALL }); await f.turnTo(me().id);
  await f.do("atk:0", m.id);
  assert.ok(!me().conds.includes("invisible"), "the attack ends it");
});
