// Run from repository root: node --test app/tests/creature-profiles.test.js
// Creature profiles a campaign pack brings (content/monster-profiles/*.json, engine/creature-profiles.js): the format, the
// numbers at a level, a token's kept level, its pools, used powers and temporary hit points; then a small pack of its own on
// a running server: the monster list, the attack, the level that is kept, the DM's actions and what a player is sent.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const P = require("../engine/creature-profiles.js");
const { apiFixture } = require("./api-test-kit.js");
const { said } = require("./server-test-kit.js");

const band = (levels, more) => ({ levels, ...more });
const beast = () => ({
  version: 1, name: "Snow Beast", type: "Large beast", speed: "40 ft.", abilities: { str: 16, dex: 14, con: 14, int: 3, wis: 12, cha: 6 },
  attacks: [{ name: "Bite", kind: "melee", reach: 5, damageType: "piercing", damage: "Bite", multiattack: true }, { name: "Ice Spit", kind: "ranged", range: 30, damageType: "cold", fixedDamage: "1d4" }],
  powers: [{ name: "Howl", level: 1, kind: "action", uses: 1, per: "encounter", save: "wis", text: "Frightens." }, { name: "Blizzard Breath", level: 5, kind: "action", cost: { Breath: 1 }, save: "dex", onSave: "half", damage: "Breath", damageType: "cold", text: "A cone." },
    { name: "Hide of Rime", level: 3, kind: "passive", text: "It gains temporary hit points." }],
  statLines: [band("1-4", { pb: 2, attack: 4, dc: 12, ac: 12, attacksPerAction: 1, damage: { Bite: "1d6+2", Breath: "2d6" }, pools: { Breath: 1 } }),
    band("5-20", { pb: 3, attack: 6, dc: 14, ac: 14, attacksPerAction: 2, damage: { Bite: "1d8+3", Breath: "4d6" }, pools: { Breath: 2 } }),
    band("1", { hp: 20 }), band("2-4", { hp: 30 }), band("5-20", { hp: { 3: 60, 4: 75, 5: 90 } })],
});
const shifter = () => ({
  version: 1, name: "Shifter", initiative: 2, attacks: [{ name: "Strike", kind: "melee", reach: 5, damage: "Strike" }],
  spellcasting: { pool: "Spell points", costs: [0, 2, 3] },
  forms: {
    fire: { attack: { name: "Burning Strike", damageType: "fire" }, resistance: { type: "fire", level: 5 }, casting: { ability: "int", modifier: 2, maxSpellLevel: 2 },
      powers: [{ name: "Flare", level: 1, kind: "action", cost: { Charges: 1 }, save: "dex", damage: "Sig", text: "Fire." }], spells: [{ name: "Fire Bolt", level: 1, spellLevel: 0 }, { name: "Burning Hands", level: 1, spellLevel: 1 }, { name: "Scorching Ray", level: 3, spellLevel: 2 }] },
    water: { attack: { name: "Freezing Strike", damageType: "cold" }, casting: { modifier: 1 }, powers: [{ name: "Frost", level: 1, kind: "action", cost: { Charges: 1 }, text: "Cold." }], spells: [{ name: "Ray of Frost", level: 1, spellLevel: 0 }] },
    both: { attack: { name: "Mixed Strike" }, influences: ["fire", "water", null], powers: [{ name: "Burst", level: 1, kind: "action", cost: { Charges: 1 }, text: "Both." }] },
  },
  statLines: [band("1-20", { pb: 2, hp: 11, ac: 12, attack: 4, dc: 12, maxSpellLevel: 1, damage: { Strike: "1d6+2", Sig: "2d6" }, pools: { Charges: 1, "Spell points": 2 } }),
    band("5-20", { pb: 3, hp: 27, ac: 13, attack: 5, dc: 13, maxSpellLevel: 2, pools: { Charges: 2, "Spell points": 5 } })],
});

test("a profile is checked whole: a bad one is left out with one warning that names it", () => {
  const good = P.check(beast(), m => assert.fail(m));
  assert.deepEqual([good.name, good.attacks.length, good.powers.length, good.lines.length], ["Snow Beast", 2, 3, 5]);
  const bad = (change, word) => {
    const raw = beast(), said = []; change(raw);
    assert.equal(P.check(raw, m => said.push(m)), null);
    assert.equal(said.length, 1); assert.ok(said[0].includes(word), said[0]);
    if (typeof raw.name === "string") assert.ok(said[0].startsWith('A creature profile ("' + raw.name), said[0]);
  };
  bad(r => { r.version = 2; }, "version");
  bad(r => { r.statLines.pop(); }, "no hit points or armor class at level 5");
  bad(r => { r.attacks[0].damage = "Claw"; }, 'names the damage column "Claw"');
  bad(r => { delete r.attacks[1].fixedDamage; }, "has no damage");
  bad(r => { r.statLines[0].levels = "0-4"; }, "levels");
  bad(r => { r.powers[0].save = "luck"; }, "not an ability");
  bad(r => { r.note = "../secret.md"; }, "path inside the campaign");
  bad(r => { r.name = "<b>"; }, "no name");
  assert.equal(P.check(null, () => {}), null);
  assert.equal(P.check([], () => {}), null);
});

test("the numbers at a level: bands merge in order, hit points by heroes take the nearest column, powers unlock by level", () => {
  const p = P.check(beast()), s1 = P.stats(p, 1), s5 = P.stats(p, 5, { heroes: 4 });
  assert.deepEqual([s1.hp, s1.ac, s1.atk, s1.dc, s1.attacks, s1.init, s1.pb], [20, 12, 4, 12, 1, 2, 2]);
  assert.deepEqual([P.stats(p, 3).hp, s5.hp, s5.ac, s5.atk, s5.dc, s5.attacks], [30, 75, 14, 6, 14, 2]);
  assert.deepEqual([2, 3, 5, 6, undefined].map(h => P.stats(p, 9, { heroes: h }).hp), [60, 60, 90, 90, 60], "off the table: the nearest column; no count: the first one");
  assert.deepEqual(s1.attackList.map(a => [a.name, a.bonus, a.expr]), [["Bite", 4, "1d6+2"], ["Ice Spit", 4, "1d4"]]);
  assert.deepEqual([s1.powers.map(w => w.name), s1.locked.map(w => w.name)], [["Howl"], ["Blizzard Breath", "Hide of Rime"]]);
  assert.deepEqual(s5.powers.find(w => w.name === "Blizzard Breath"), { ...p.powers[1], dc: 14, damageText: "4d6", expr: "4d6" });
  assert.deepEqual([s1.pools, s5.pools], [{ Breath: { start: 1, max: 1 } }, { Breath: { start: 2, max: 2 } }]);
  assert.equal(P.stats(p, 99).L, 20); assert.equal(P.stats(p, 0).L, 1);
});

test("a token keeps the level of its fight: hit points and armor class become the profile's, damage taken stays taken", () => {
  const p = P.check(beast()), t = { name: "Snow Beast", hp: 9, hpMax: 12, ac: 10 };
  assert.equal(P.tracked(t), false);
  const said = P.lock(t, p, { L: 5, heroes: 4 });
  assert.deepEqual(t, { name: "Snow Beast", hp: 72, hpMax: 75, ac: 14, stat: { L: 5, heroes: 4, pools: { Breath: 2 }, max: { Breath: 2 }, used: {} } });
  assert.equal(said, "Snow Beast: level 5 statistics from its profile: HP 72/75, AC 14, Breath 2. The token had HP 9/12, AC 10.");
  assert.equal(P.tokenStats(t, p, 1).L, 5, "the kept level wins over the room's");
  // what it spent stays spent when the DM chooses again
  P.usePower(t, p, "Blizzard Breath");
  assert.match(P.lock(t, p, { L: 9, heroes: 6 }), /chosen again.*Breath 1\..*hit points for 3, 4, 5 heroes: with 6 here the nearest column is used/);
  assert.deepEqual([t.stat.L, t.hpMax, t.hp, t.stat.pools, t.stat.used], [9, 90, 87, { Breath: 1 }, { "Blizzard Breath": 1 }]);
  const down = { name: "Snow Beast", hp: 0, hpMax: 20 }; P.lock(down, p, { L: 1 });
  assert.equal(down.hp, 0, "a fallen creature stays down");
});

test("powers, pools, spells, temporary hit points: checked and kept on the token, through a change of form", () => {
  const p = P.check(shifter(), m => assert.fail(m)), t = { name: "Shifter", hp: 5, hpMax: 5, form: { tag: "fire" } };
  assert.throws(() => P.usePower(t, p, "Flare"), /no level yet/);
  P.lock(t, p, { L: 5 });
  assert.deepEqual([t.hpMax, t.ac, t.stat.pools, P.tokenStats(t, p).init], [27, 13, { Charges: 2, "Spell points": 5 }, 2]);
  let s = P.tokenStats(t, p);
  assert.deepEqual([s.attackList[0].name, s.attackList[0].damageType, s.resistance, s.spells.attack, s.spells.dc, s.spells.maxSpellLevel, s.spells.list.map(x => x.name)],
    ["Burning Strike", "fire", "fire", 5, 13, 2, ["Fire Bolt", "Burning Hands", "Scorching Ray"]]);
  assert.match(P.usePower(t, p, "Flare").text, /Shifter uses Flare \(DEX save DC 13 · 2d6\)\. Charges: 1 left\./);
  assert.match(P.castSpell(t, p, "Scorching Ray").text, /level 2, 3 of Spell points; 2 left\). Spell attack \+5, spell save DC 13/);
  assert.match(P.castSpell(t, p, "Fire Bolt").text, /cantrip, 0 of Spell points; 2 left/);
  assert.throws(() => P.castSpell(t, p, "Scorching Ray"), /costs 3 of Spell points: Shifter has 2 left/);
  assert.throws(() => P.castSpell(t, p, "Wish"), /not a spell/);
  P.adjust(t, p, { temp: 6 });
  // the form changes: nothing comes back, nothing is lost
  t.form = { tag: "water" };
  s = P.tokenStats(t, p);
  assert.deepEqual([s.attackList[0].name, s.resistance, s.powers.map(w => w.name), t.stat.pools, t.stat.used, t.temp], ["Freezing Strike", null, ["Frost"], { Charges: 1, "Spell points": 2 }, { Flare: 1 }, 6]);
  assert.throws(() => P.usePower(t, p, "Flare"), /no power "Flare" in this form/);
  P.usePower(t, p, "Frost");
  assert.throws(() => P.usePower(t, p, "Frost"), /costs 1 of Charges: Shifter has 0 left/);
  assert.match(P.usePower(t, p, "Frost", { undo: true }).text, /taken back\. Charges: 1 left/);
  // a form the caller names wins over the token's own
  assert.equal(P.tokenStats(t, p, undefined, "fire").attackList[0].name, "Burning Strike");
  // a form with influences: by the roll, else by the DM's choice
  t.form = { tag: "both", rolled: { n: 2, result: "Water" } };
  assert.equal(P.tokenStats(t, p).attackList[0].damageType, "cold");
  assert.deepEqual(P.tokenStats(t, p).powers.map(w => w.name), ["Burst", "Frost"]);
  t.form = { tag: "both", rolled: { n: 3, result: "Any" } };
  assert.equal(P.tokenStats(t, p).choosing, true);
  assert.throws(() => P.castSpell(t, p, "Fire Bolt"), /Choose Shifter's influence first/);
  P.adjust(t, p, { influence: "fire" });
  assert.equal(P.tokenStats(t, p).attackList[0].damageType, "fire");
  assert.throws(() => P.adjust(t, p, { influence: "both" }), /not one of the form's influences/);
  // temporary hit points take damage first
  assert.deepEqual([P.absorb(t, 4), t.temp, P.absorb(t, 5), t.temp, P.absorb(t, 3)], [4, 2, 2, undefined, 0]);
  // corrections by hand
  assert.equal(P.adjust(t, p, { pools: { Charges: 2 }, used: { Flare: 0 } }), "Shifter: Charges 2, Flare used 0.");
  assert.deepEqual([t.stat.pools.Charges, t.stat.used], [2, {}]);
  for (const a of [{ pools: { Charges: 3 } }, { pools: { Luck: 1 } }, { used: { Wish: 1 } }, { temp: -1 }, {}]) assert.throws(() => P.adjust(t, p, a));
});

// ---------- a small pack on a running server ----------
async function table(t) {
  const f = await apiFixture(t, { rooms: ["00 Start", "01 Cave"] });
  // the pack is written, then the server is started again on it
  await f.s.stop();
  fs.mkdirSync(path.join(f.content, "content", "monster-profiles"), { recursive: true });
  fs.mkdirSync(path.join(f.content, "Monsters"), { recursive: true });
  fs.writeFileSync(path.join(f.content, "Monsters", "Snow Beast.md"), "---\ntype: monster\n---\n# Snow Beast\n");
  fs.writeFileSync(path.join(f.content, "content", "monster-profiles", "Snow Beast.json"), JSON.stringify(beast()));
  fs.writeFileSync(path.join(f.content, "content", "monster-profiles", "The Hidden One.json"), JSON.stringify({ ...beast(), name: "The Hidden One", tokenNames: ["The Stranger"] }));
  fs.writeFileSync(path.join(f.content, "content", "monster-profiles", "Broken.json"), JSON.stringify({ ...beast(), name: "Broken", version: 7 }));
  fs.writeFileSync(path.join(f.content, "content", "monster-profiles", "Not json.json"), "{");
  await f.s.start();
  f.dm = await f.screen("dm", "Test DM");
  f.state = () => f.dm.messages.filter(m => m.type === "state" || m.type === "hello").at(-1).state;
  f.send = async (a, sc = f.dm) => { const r = await f.post("/api/action", a, { "Content-Type": "application/json", "x-connection": sc.id }); return [r.status, said(await r.text())]; };
  f.ok = async a => { const [status, text] = await f.send(a); assert.ok(status === 200 || status === 204, a.type + ": " + status + " " + text); await new Promise(r => setTimeout(r, 60)); return text; };
  f.secret = () => [...f.dm.hello.state.chat, ...f.dm.messages.filter(m => m.type === "chat").map(m => m.entry)].filter(e => e.secret).map(e => String(e.text || e.label || ""));
  f.place = async (map, name, kind = "monster") => {
    const before = new Set(f.state().tokens.map(x => x.id));
    await f.ok({ type: "add", map, url: "", name, kind, x: 0.4, y: 0.4, hpMax: 9 });
    return f.state().tokens.find(x => !before.has(x.id)).id;
  };
  f.token = id => f.state().tokens.find(x => x.id === id);
  return f;
}

test("a pack's profiles on the server: the list, the attack, the kept level, the DM's actions, and nothing for a player", async t => {
  const f = await table(t), cat = f.dm.hello.catalog, map = cat.maps[0].url, cave = cat.maps[1].url;
  assert.deepEqual(cat.monsters.map(m => [m.name, m.pack, m.tokenName, m.profile]), [
    ["Snow Beast", true, undefined, "/content/content/monster-profiles/Snow%20Beast.json"],
    ["The Hidden One", true, "The Stranger", "/content/content/monster-profiles/The%20Hidden%20One.json"]], "a bad file is left out; a profile with no note joins the list");
  assert.deepEqual(cat.monsters.map(m => m.size), [2, 2], "a profile whose type starts with Large is put down two squares wide");
  assert.match(f.s.output, /Broken\.json: A creature profile \("Broken"\) was left out: its version is not 1/);
  assert.match(f.s.output, /Not json\.json was not used/);
  await f.ok({ type: "sheet", owner: "Ann", sheet: { id: "hero-ann001", name: "Ash", cls: "Fighter", level: 2, hp: 20, hpMax: 20, ac: 15 } });
  await f.ok({ type: "sheet", owner: "Bea", sheet: { id: "hero-bea001", name: "Birch", cls: "Fighter", level: 7, hp: 20, hpMax: 20, ac: 15 } });
  await f.ok({ type: "room", id: "hero-ann001", url: map }); await f.ok({ type: "room", id: "hero-bea001", url: cave });
  const id = await f.place(map, "Snow Beast 2"), plain = await f.place(map, "Mystery Thing"), stranger = await f.place(map, "The Stranger", "villain");
  assert.equal(f.token(id).stat, undefined, "nothing is chosen before the fight");

  // the first attack starts its fight: the level is the highest hero in the room (2), not in the party (7)
  await f.ok({ type: "monsterCombatRoll", map, tokenId: id, sheetId: "hero-ann001", acMode: "final", ac: 0 });
  let rec = f.state().monsterCombatRolls.at(-1);
  assert.deepEqual([rec.L, rec.attack.total - rec.attack.nat, rec.attackName, rec.damageType, f.token(id).stat.L, f.token(id).hpMax, f.token(id).ac], [2, 4, "Bite", "piercing", 2, 30, 12]);
  assert.ok(f.secret().includes("🔒 Snow Beast 2: level 2 statistics from its profile: HP 30/30, AC 12, Breath 1. The token had HP 9/9."), f.secret().join("\n"));
  await f.ok({ type: "monsterCombatRoll", map, tokenId: id, sheetId: "hero-ann001", acMode: "final", ac: 0, attack: "Ice Spit" });
  assert.equal(f.state().monsterCombatRolls.at(-1).attackName, "Ice Spit");
  assert.deepEqual(await f.send({ type: "monsterCombatRoll", map, tokenId: id, sheetId: "hero-ann001", attack: "Tail" }), [400, 'Snow Beast 2 has no attack "Tail".']);
  // a monster with no profile anywhere is still refused, as before
  assert.deepEqual(await f.send({ type: "monsterCombatRoll", map, tokenId: plain, sheetId: "hero-ann001" }), [400, "Monster profile unavailable"]);
  // a villain token that carries a profile's token name rolls with the profile
  await f.ok({ type: "monsterCombatRoll", map, tokenId: stranger, sheetId: "hero-ann001", acMode: "final", ac: 0 });
  rec = f.state().monsterCombatRolls.at(-1);
  assert.deepEqual([rec.monster, rec.attackName, rec.L], ["The Stranger", "Bite", 2]);

  // the hero levels up mid-fight; initiative is rolled: the creature keeps level 2
  await f.ok({ type: "sheet", owner: "Ann", sheet: { ...f.state().sheets.find(s => s.id === "hero-ann001"), level: 6 } });
  await f.ok({ type: "initRoll", map });
  assert.deepEqual([f.token(id).stat.L, f.token(id).hpMax], [2, 30]);
  assert.equal(f.state().init[map].order.find(e => e.tokenId === id).mod, 2, "initiative: its Dexterity modifier");
  await f.ok({ type: "monsterCombatRoll", map, tokenId: id, sheetId: "hero-ann001", acMode: "final", ac: 0 });
  assert.equal(f.state().monsterCombatRolls.at(-1).L, 2);
  // a locked campaign level wins when the DM chooses again; one hero in the room: the three-hero column
  assert.match(await f.ok({ type: "monsterLevel", map, tokenId: id }), /Level chosen for 1 creature/);
  assert.deepEqual([f.token(id).stat.L, f.token(id).hpMax, f.token(id).ac], [6, 60, 14]);
  assert.ok(f.secret().some(x => x.includes("level 6 statistics from its profile (chosen again)") && x.includes("with 1 here the nearest column is used")));

  // powers, pools, temporary hit points
  assert.match(await f.ok({ type: "monsterPower", tokenId: id, power: "Blizzard Breath" }), /Breath: 1 left/);
  assert.ok(f.secret().some(x => x === "Snow Beast 2: Blizzard Breath damage, cold"), "its damage is rolled into the DM's log");
  await f.ok({ type: "monsterPower", tokenId: id, power: "Howl" });
  assert.deepEqual(await f.send({ type: "monsterPower", tokenId: id, power: "Howl" }), [400, "Howl is already used (1 per encounter)."]);
  await f.ok({ type: "monsterPower", tokenId: id, power: "Howl", undo: true });
  await f.ok({ type: "monsterTrack", tokenId: id, temp: 8 });
  await f.ok({ type: "monsterTrack", tokenId: plain, temp: 3 });
  assert.deepEqual([f.token(id).temp, f.token(plain).temp, f.token(id).stat.pools, f.token(id).stat.used], [8, 3, { Breath: 1 }, { "Blizzard Breath": 1 }]);
  assert.equal((await f.send({ type: "monsterTrack", tokenId: plain, pools: { Breath: 1 } }))[0], 400);
  await f.ok({ type: "encounterHP", map, tokenId: id, mode: "damage", amount: 10 });
  assert.deepEqual([f.token(id).hp, f.token(id).temp], [58, undefined], "temporary hit points take damage first");
  assert.ok(f.secret().some(x => x.includes("8 of the damage was taken by temporary hit points")));
  for (const a of [{ type: "monsterPower", tokenId: plain, power: "Howl" }, { type: "monsterPower", tokenId: "nobody", power: "Howl" }, { type: "monsterLevel", map: cave }, { type: "monsterTrack", tokenId: id }])
    assert.equal((await f.send(a))[0], 400, JSON.stringify(a));

  // saved and loaded: the kept level and what it spent are in the game's state
  await new Promise(r => setTimeout(r, 1500)); // the game is written within two seconds of a change
  await f.s.stop(); await f.s.start();
  const again = await f.screen("dm", "Test DM"), kept = again.hello.state.tokens.find(x => x.id === id);
  assert.deepEqual([kept.stat, kept.hp, kept.hpMax], [{ L: 6, heroes: 1, pools: { Breath: 1 }, max: { Breath: 2 }, used: { "Blizzard Breath": 1 } }, 58, 60]);

  // a player: no list, no statistics on a token, no action, no file
  const dm2 = again; f.dm = dm2;
  await f.ok({ type: "update", id, hidden: false }); await f.ok({ type: "monsterTrack", tokenId: id, temp: 4 });
  const player = await f.screen("player", "Ann");
  await new Promise(r => setTimeout(r, 150));
  const seen = player.hello.state.tokens.find(x => x.id === id);
  assert.ok(seen);
  assert.deepEqual([seen.hp, seen.hpMax], [58, 60], "everyone sees a monster's hit points");
  for (const k of ["ac", "stat", "temp"]) assert.equal(seen[k], undefined, k);
  assert.deepEqual(player.hello.catalog.monsters, []);
  const sent = JSON.stringify(player.messages);
  for (const word of ["Breath", "statistics from its profile", "temporary hit points", "\"stat\""]) assert.ok(!sent.includes(word), word);
  for (const a of [{ type: "monsterLevel", map }, { type: "monsterPower", tokenId: id, power: "Howl" }, { type: "monsterTrack", tokenId: id, temp: 1 }]) assert.equal((await f.send(a, player))[0], 403, a.type);
  assert.notEqual((await f.get("/content/content/monster-profiles/Snow%20Beast.json")).status, 200);
  assert.equal((await f.get("/content/content/monster-profiles/Snow%20Beast.json?ck=" + dm2.hello.you.contentKey)).status, 200);
  assert.equal((await f.get("/engine/creature-profiles.js")).status, 200);
});
