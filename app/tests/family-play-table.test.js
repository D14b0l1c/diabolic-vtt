// Run from repository root: node --test app/tests/family-play-table.test.js
// A family at one table with the DM's screen in use: a heal pressed on the character sheet asks who to heal and heals them.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { HALL, fixture, sheet } = require("./darkness-kit");
const { actionHeaders, fetchTimed } = require("./server-test-kit");

const client = name => fs.readFileSync(path.join(__dirname, "../client", name), "utf8").replace(/\r/g, "");
const between = (source, from, to) => { const a = source.indexOf(from), b = source.indexOf(to, a + 1); assert.ok(a >= 0 && b > a, "the source has: " + from); return source.slice(a, b); };

// a hero filled in by hand: no build record, its heals are rows of the attack list
const HEALER = { cls: "Cleric", level: 3, hp: 24, hpMax: 24, ac: 30, abil: { wis: 16 },
  spells: "Spell slots: three level 1, one level 2. Cure Wounds, Healing Word.",
  attacks: [{ name: "Mace", hit: 4, dmg: "1d6+2" }, { name: "Cure Wounds (heal)", hit: 0, dmg: "1d8+7" }, { name: "Healing Word (heal)", hit: 0, dmg: "1d4+7" }, { name: "Berry (heal)", hit: 0, dmg: "1d4" }] };

// A table with the DM's screen connected and at work the whole time (every f.dm action counts as the DM acting).
async function table(t, env) {
  const f = await fixture(t, { configuration: null, env });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A", HEALER) });
  f.one = await f.screen("player", "Player One", "hero-00a");
  f.sync2 = () => f.sync(f.watcher, f.one);
  f.send = async a => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: f.one.id, ...a }) });
    const out = r.status === 200 ? await r.json() : {};
    await f.sync2();
    return out;
  };
  f.hero = id => f.watcher.state().sheets.find(s => s.id === id);
  f.patch = async (id, patch) => { await f.dm({ type: "sheetPatch", id, patch }); await f.sync2(); };
  f.rolls = () => f.watcher.messages.filter(m => m.type === "chat" && m.entry.roll).map(m => m.entry);
  f.heal = (row, targetId) => f.send({ type: "sheetHeal", id: "hero-00a", row, ...(targetId ? { targetId } : {}) });
  await f.sync2();
  return f;
}
const typed = sh => JSON.stringify([sh.hpMax, sh.attacks, sh.spells]);

test("a heal row pressed on the sheet asks who to heal, heals them and spends a slot, with the DM at work", async t => {
  const f = await table(t), me = f.token("Hero A").id, friend = f.token("Hero B").id, before = typed(f.hero("hero-00a"));
  await f.patch("hero-00a", { hp: 8 }); await f.patch("hero-00b", { hp: 3 });
  // the question: the hero itself first, the friend across the hall is too far for a touch
  let ask = (await f.heal(1)).heal;
  assert.equal(ask.text, "Who do you want to heal?");
  assert.equal(ask.name, "Cure Wounds");
  assert.deepEqual(ask.options.map(o => o.label), ["Me (Hero A)", "Hero B"]);
  assert.equal(ask.options[0].targetId, me);
  assert.ok(!ask.options[0].off); assert.match(ask.options[0].sub, /^8 of 24 health$/);
  assert.ok(ask.options[1].off); assert.match(ask.options[1].sub, /Too far/);
  assert.equal(f.rolls().length, 0, "asking rolls nothing");
  // Healing Word reaches across the hall
  ask = (await f.heal(2)).heal;
  assert.ok(!ask.options[1].off, JSON.stringify(ask.options));
  let out = await f.heal(2, friend);
  assert.ok(out.healed); assert.match(out.message, /heals Hero B with Healing Word: \d+ health back/);
  const got = f.hero("hero-00b").hp - 3;
  assert.ok(got >= 8 && got <= 11, "1d4+7 was added: " + got);
  // the hero itself, with Cure Wounds
  out = await f.heal(1, me);
  assert.ok(out.healed);
  assert.ok(f.hero("hero-00a").hp >= 16, "1d8+7 on 8: " + f.hero("hero-00a").hp);
  // healing dice only, never an attack roll; two level 1 slots are spent, as from the map card
  assert.deepEqual(f.rolls().map(r => r.label), ["Hero A: Healing Word healing", "Hero A: Cure Wounds healing"]);
  assert.ok(f.rolls().every(r => !/d20/.test(r.roll.expr)), JSON.stringify(f.rolls().map(r => r.roll.expr)));
  await f.patch("hero-00a", { hp: 8 });
  assert.equal((await f.send({ type: "fightCard", targetId: me })).card.choices.find(c => c.label === "Heal with Cure Wounds").sub, "1 left");
  // nothing a player typed on the sheet was rewritten
  assert.equal(typed(f.hero("hero-00a")), before);
  // a row that is no spell: its own dice, no slot
  out = await f.heal(3, me);
  assert.ok(out.healed); assert.equal(f.rolls().at(-1).label, "Hero A: Berry healing");
  // a weapon is not a heal, and another player's hero is not this screen's
  assert.equal((await f.heal(0)).message, "That does not heal.");
  // at full health the button says so and nothing is spent
  await f.patch("hero-00a", { hp: 24 });
  assert.match((await f.heal(1, me)).message, /full health/);
  assert.equal(f.rolls().length, 3);
});

test("ten presses on a heal row never roll to hit: the first heals, and a page from before is told to press Heal", async t => {
  const f = await table(t), me = f.token("Hero A").id;
  await f.patch("hero-00a", { hp: 8 });
  // what the old Attack button sent: no roll, no line in the chat
  const old = await f.send({ type: "roll", expr: "1d20+0", label: "Hero A: Cure Wounds (heal) to hit" });
  assert.match(old.message, /Press Heal/);
  assert.equal(f.rolls().length, 0);
  const said = [];
  for (let i = 0; i < 10; i++) said.push(await f.heal(1, me));
  assert.ok(said[0].healed, JSON.stringify(said[0]));
  assert.ok(f.hero("hero-00a").hp >= 16);
  assert.ok(f.rolls().length >= 1 && f.rolls().every(r => / healing$/.test(r.label) && !/d20/.test(r.roll.expr)), JSON.stringify(f.rolls().map(r => r.label)));
  // every press that healed spent a slot (three level 1, one level 2); the others said why not
  const healed = said.filter(x => x.healed).length;
  assert.equal(f.rolls().length, healed);
  assert.ok(healed <= 4);
  for (const x of said.filter(x => !x.healed)) assert.match(x.message, /full health|None left until you rest/);
  // a weapon's attack roll is still rolled
  await f.send({ type: "roll", expr: "1d20+4", label: "Hero A: Mace to hit" });
  assert.equal(f.rolls().at(-1).label, "Hero A: Mace to hit");
});

test("in a fight a heal from the sheet takes what the map card's takes, and waits for the hero's turn", async t => {
  const f = await table(t), me = f.token("Hero A").id;
  await f.dm({ type: "autoFight", on: false });
  await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x: 0.125, y: 0.875, hpMax: 300 });
  await f.dm({ type: "initRoll", map: HALL }); await f.sync2();
  if (f.watcher.state().init[HALL].waiting) await f.send({ type: "initMine", sheetId: "hero-00a" });
  const it = () => f.watcher.state().init[HALL];
  await f.patch("hero-00a", { hp: 5 });
  for (let i = 0; i < 8 && it().order[it().turn].tokenId === me; i++) { await f.dm({ type: "initNext", map: HALL }); await f.sync2(); }
  assert.match((await f.heal(2, me)).message, /Wait for your turn/);
  assert.equal(f.hero("hero-00a").hp, 5);
  for (let i = 0; i < 8 && it().order[it().turn].tokenId !== me; i++) { await f.dm({ type: "initNext", map: HALL }); await f.sync2(); }
  const out = await f.heal(2, me);
  assert.ok(out.healed, JSON.stringify(out));
  assert.ok(f.hero("hero-00a").hp >= 13);
  const mine = it().order.find(o => o.tokenId === me);
  assert.ok(mine.did && mine.did.bonus && !mine.did.action, "Healing Word is the quick extra, not the big thing: " + JSON.stringify(mine.did));
  assert.ok(f.rolls().every(r => !/to hit/.test(r.label)));
});

test("the sheet, the My hero tab and the token card all send a heal row to the same question", t => {
  const StandardSheet = require("../client/standard-sheet.js");
  globalThis.StandardSheet = StandardSheet;
  t.after(() => { delete globalThis.StandardSheet; });
  const HealAsk = require("../client/heal-ask.js");
  assert.equal(HealAsk.heals({ name: "Cure Wounds (heal)", hit: 0, dmg: "1d8+7" }), true);
  assert.equal(HealAsk.heals({ name: "Healing Word", dmg: "1d4+7" }), true);
  assert.equal(HealAsk.heals({ name: "Mace", hit: 4, dmg: "1d6+2" }), false);
  // the question: big buttons, the one that cannot be healed is off and says why; every text is escaped
  const html = HealAsk.html({ text: "Who do you want to heal?", name: "Cure Wounds", cost: "2 left", options: [{ targetId: "t1", label: "Me (Hero A)", sub: "8 of 24 health" }, { targetId: "t2", label: "Hero <B>", sub: "Too far away. Move closer first.", off: true }] });
  assert.match(html, /<h2>Who do you want to heal\?<\/h2>/);
  assert.match(html, /<button type="button" class="mh-big go" data-heal="t1"><b>Me \(Hero A\)<\/b><small>8 of 24 health<\/small>/);
  assert.match(html, /data-heal="t2" disabled><b>Hero &lt;B&gt;<\/b><small>Too far away/);
  assert.match(html, /id="healCancel"/);
  // the sheet: a Heal (or any roll) button of a heal row is a heal, by its row
  const sheetJs = client("sheet.js"), healKey = new Function("HealAsk", between(sheetJs, "function healKey(s, key)", "function sheetRoll(") + " return healKey;")(HealAsk);
  const s = { id: "h", name: "Hero A", level: 3, attacks: HEALER.attacks };
  assert.equal(healKey(s, "dmg:1"), 1); assert.equal(healKey(s, "atk:2"), 2);
  assert.equal(healKey(s, "dmg:0"), null); assert.equal(healKey(s, "skill:Stealth"), null);
  assert.match(sheetJs, /const heal = healKey\(s, t\.dataset\.roll\);\n    if \(heal !== null\) \{ flush\(\); return HealAsk\.open\(s, \{ row: heal \}\); \}/);
  // My hero: a heal row has one Heal button and no Attack or Damage button; a weapon keeps both
  const playerJs = client("player.js");
  const heroAttack = new Function("HealAsk", "HeroCues", "esc", "sg", between(playerJs, "function heroAttack(a, i, s)", "function heroPic(") + " return heroAttack;")(HealAsk, require("../client/hero-cues.js"), x => String(x), n => (n >= 0 ? "+" : "") + n);
  const row = heroAttack(HEALER.attacks[1], 1, s);
  assert.match(row, /data-heal-row="1"/); assert.match(row, />Heal 1d8\+7</);
  assert.ok(!/data-atk|data-dmg/.test(row), row);
  assert.match(heroAttack(HEALER.attacks[0], 0, s), /data-atk="0".*data-dmg="0"/s);
  assert.match(playerJs, /if \(healRow !== undefined\) return HealAsk\.open\(s, \{ row: Number\(healRow\) \}\);\n  if \(d\.atk\)/);
  // the token card: one Heal button for the row
  assert.match(client("token-quick-actions.js"), /if \(heal !== null\) return HealAsk\.open\(sh, \{ row: heal \}\);/);
  // a healing spell of the Spells block asks too, and has no separate Cast button to spend a second slot
  assert.match(client("spell-buttons.js"), /w\.roll\.heal && typeof HealAsk === "object"\) \{ HealAsk\.open\(s, \{ spell: spell\.id, way: w\.way \}\); return true; \}/);
  assert.match(client("index.html"), /<script src="heal-ask\.js"><\/script>/);
});
