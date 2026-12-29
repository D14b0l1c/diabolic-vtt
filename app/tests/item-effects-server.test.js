// Run from repository root: node --test app/tests/item-effects-server.test.js
// On a server with a copy of the shipped Halloween campaign: candy that is eaten changes the sheet of the eater and nobody else's, once, also
// after a restart, and goes with the hero's death; crushed Tricks are on the monsters of the next fight; a DM's own thing works on a sheet;
// the lists show the campaign's things under their 5e category.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { serve, sheet, until } = require("./darkness-kit.js");
const { fetchTimed } = require("./server-test-kit.js");

const shipped = path.join(__dirname, "..", "..", "campaigns", "halloween-haunted-mansion");
const build = more => ({ version: 1, ruleset: "5e-2014", race: { id: "human" }, baseAbilities: { str: 14, dex: 12, con: 13, int: 10, wis: 10, cha: 8 }, advancement: [{ classId: "fighter" }, { classId: "fighter" }, { classId: "fighter" }], ...more });

test("candy, Tricks and a DM's own thing in a running game", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-things-")), data = path.join(root, "data"), content = path.join(root, "campaign"); fs.mkdirSync(data);
  for (const f of ["candy.json", "collection.json", "rules-catalog.json"]) { fs.mkdirSync(path.join(content, "content"), { recursive: true }); fs.copyFileSync(path.join(shipped, "content", f), path.join(content, "content", f)); }
  fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true });
  for (const f of fs.readdirSync(path.join(shipped, "Lairs", "images")).filter(f => /^00 Start/.test(f))) fs.copyFileSync(path.join(shipped, "Lairs", "images", f), path.join(content, "Lairs", "images", f));
  const s = await serve(t, { root, data, content }); let dm = await s.screen("dm", "Test DM");
  const hero = id => dm.state().sheets.find(x => x.id === id), camp = () => dm.state().campaign, list = async (kind, more = "") => (await (await fetchTimed(s.base + "/api/rules-catalog?kind=" + kind + more)).json()).options;
  const use = async (id, d4, d20) => { const known = new Set((camp().candyLog || []).map(r => r.id)); await s.dm({ type: "candy", heroId: id, d4, d20 }); const r = await until("rolled", () => camp().candyLog.find(x => !known.has(x.id))); await s.dm({ type: "candyUse", heroId: id, id: r.id }); await until("used", () => camp().candyLog.find(x => x.id === r.id).state === "used"); };

  // the lists
  const magic = await list("magic-item"), items = await list("item");
  assert.ok(magic.some(o => o.name === "Candy of Strength")); assert.equal(items.some(o => /Candy|Trick/.test(o.name)), false); assert.equal(magic.some(o => /Essence of/.test(o.name)), false, "a player is not told");
  assert.ok((await list("item", "&replaced=1")).some(o => o.id === "campaign:item:candy-of-strength" && o.replaced));

  await s.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-a", "Built Hero", { build: build() }) });
  await s.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-b", "Typed Hero", { abil: { str: 10, dex: 10, con: 13, int: 10, wis: 10, cha: 10 }, speed: 30, hp: 18, hpMax: 20 }) });
  const a = structuredClone(await until("the built hero", () => hero("hero-a") && hero("hero-a").abil && hero("hero-a"))), b = structuredClone(await until("the typed hero", () => hero("hero-b")));
  await use("hero-a", 2, 15); await until("+1 AC", () => hero("hero-a").ac === a.ac + 1);
  await use("hero-b", 2, 5); await until("+1 Constitution and its hit points", () => hero("hero-b").abil.con === 14 && hero("hero-b").hpMax === 23 && hero("hero-b").hp === 21);
  assert.equal(hero("hero-b").ac, b.ac); assert.equal(hero("hero-a").abil.con, a.abil.con);
  // a player who saves the sheet as it was before, without the candy, does not lose it
  await s.dm({ type: "sheet", owner: "Player One", sheet: { ...structuredClone(hero("hero-a")), build: a.build } }); await until("it is back", () => hero("hero-a").ac === a.ac + 1);
  await until("saved", () => fs.readFileSync(path.join(data, "state.json"), "utf8").includes("candy:candy-of-protection"));
  await s.stop(); await s.start(); dm = await s.screen("dm", "Test DM"); await s.dm({ type: "chat", text: "hello" });
  await until("the heroes are there", () => dm.state() && hero("hero-a") && hero("hero-b"));
  assert.deepEqual([hero("hero-a").ac, hero("hero-b").abil.con, hero("hero-b").hpMax], [a.ac + 1, 14, 23], "once, also after a start");
  // the saved hero, for other games, has not eaten it
  const kept = fs.readdirSync(path.join(data, "saved-heroes")).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(path.join(data, "saved-heroes", f), "utf8")));
  if (process.env.GAME_STORAGE !== "auto" && kept.length) { assert.equal(JSON.stringify(kept).includes("candy:"), false); assert.equal(kept.find(k => k.sheet.name === "Typed Hero").sheet.abil.con, 13); }

  // Tricks: not on the fight that is going on, on the next one
  await s.dm({ type: "place", id: "hero-a" }); await s.dm({ type: "place", id: "hero-b" }); const token = name => dm.state().tokens.find(x => x.name === name);
  const map = (await until("on the map", () => token("Built Hero"))).map; await s.dm({ type: "add", map, url: "", name: "Ghoul", kind: "monster", x: 0.5, y: 0.5, hpMax: 90 }); const ghoul = await until("the Ghoul", () => token("Ghoul"));
  const blow = async () => { const n = dm.state().monsterCombatRolls.length; await s.dm({ type: "monsterCombatRoll", map, tokenId: ghoul.id, sheetId: "hero-a" }); return until("a blow", () => dm.state().monsterCombatRolls[n]); };
  await s.dm({ type: "initRoll", map }); await until("a fight", () => dm.state().init[map]); await use("hero-a", 1, 17); assert.doesNotMatch(JSON.stringify(await blow()), /effect Tricks/);
  await s.dm({ type: "initEnd", map }); await until("over", () => !dm.state().init[map]); await s.dm({ type: "initRoll", map }); await until("the next fight", () => dm.state().init[map]);
  assert.match(JSON.stringify(await blow()), /-1 effect Tricks/);

  // the hero dies: what it had eaten is gone from its sheet
  await s.dm({ type: "heroFell", heroId: "hero-a" }); await until("the armor of before", () => hero("hero-a").ac === a.ac); assert.deepEqual(hero("hero-a").build, a.build);
  await s.dm({ type: "campaignReset" }); await until("nothing of the other either", () => { const h = hero("hero-b"); return !h || (h.abil.con === 13 && h.hpMax === 20); });
});

test("a thing with effects that a DM makes at the table works on the sheet of whoever wears it, and takes its help to the dice", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-things-")), data = path.join(root, "data"), content = path.join(root, "campaign"); fs.mkdirSync(data); fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true });
  for (const f of fs.readdirSync(path.join(shipped, "Lairs", "images")).filter(f => /^00 Start/.test(f))) fs.copyFileSync(path.join(shipped, "Lairs", "images", f), path.join(content, "Lairs", "images", f));
  const s = await serve(t, { root, data, content }), dm = await s.screen("dm", "Test DM"), hero = () => dm.state().sheets.find(x => x.id === "hero-a");
  await s.dm({ type: "customAdd", entry: { kind: "magic-item", name: "Quiet Ring", text: "It hushes.", effects: [{ kind: "add", stat: "ac", value: 1 }, { kind: "roll-mode", roll: "check.stealth", mode: "advantage" }, { kind: "nonsense" }] } });
  const ring = (await (await fetchTimed(s.base + "/api/rules-catalog?kind=magic-item")).json()).options.find(o => o.name === "Quiet Ring"); assert.equal(ring.effects.length, 2, "what is no effect is left out");
  await s.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-a", "Built Hero", { build: build() }) }); const before = (await until("the hero", () => hero())).ac;
  await s.dm({ type: "sheet", owner: "Player One", sheet: { ...structuredClone(hero()), build: build({ equipment: [{ id: ring.id, equipped: true }] }) } }); await until("+1 AC", () => hero().ac === before + 1);
  await s.dm({ type: "place", id: "hero-a" }); await until("placed", () => dm.state().tokens.length);
  const one = await s.screen("player", "Player One", "hero-a"), roll = async label => { await s.action({ type: "roll", expr: "1d20+1", label, connection: one.id }, "Player One", "player"); return until(label, () => dm.messages.filter(m => m.type === "chat").map(m => m.entry).find(e => String(e.label).startsWith(label) && e.roll)); };
  assert.equal((await roll("Built Hero: Stealth")).roll.adv, "adv"); assert.notEqual((await roll("Built Hero: Arcana")).roll.adv, "adv");
});
