// Run from repository root: node --test app/tests/family-play-table.test.js
// A family at one table with the DM's screen in use: a heal pressed on the character sheet asks who to heal and heals them;
// everyone sees a monster's hit points unless the DM switches that off; every hero is asked what to do in a room and whether to come along;
// a story asked for again opens for the whole room and the table's shared screen, and so does what one hero finds.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { HALL, OTHER, fixture, sheet, until } = require("./darkness-kit");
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

// ----- everyone at the table sees a monster's hit points -----
test("players and the shared table screen see a monster's hit points as numbers, live; a hidden monster's never; the DM can switch it off", async t => {
  const f = await table(t), tv = await f.screen("player", "Table"), sync = () => f.sync(f.watcher, f.one, tv);
  const tok = (c, name) => c.state().tokens.find(k => k.name === name);
  await f.dm({ type: "autoFight", on: false });
  await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x: 0.275, y: 0.525, hpMax: 337 });
  await f.dm({ type: "add", map: HALL, url: "", name: "Lurker", kind: "monster", x: 0.325, y: 0.525, hpMax: 283, hidden: true });
  await f.dm({ type: "sheet", sheet: sheet("mon-00a", "Sheet Beast", { role: "monster", hp: 277, hpMax: 277 }) });
  await f.dm({ type: "add", map: HALL, url: "", name: "Sheet Beast", kind: "monster", sheetId: "mon-00a", x: 0.375, y: 0.525 });
  await sync();
  const grumble = f.token("Grumble");
  for (const [name, c] of [["a player", f.one], ["the table screen", tv]]) {
    assert.deepEqual([tok(c, "Grumble").hp, tok(c, "Grumble").hpMax], [337, 337], name);
    assert.equal(tok(c, "Grumble").ac, undefined, name + " is not sent its armour");
    assert.equal(tok(c, "Lurker"), undefined, name + " is not sent a hidden monster");
    assert.ok(!/(?<![\w.])283(?![\w.])/.test(c.raw), name + " is sent nothing of the hidden monster's hit points");
    assert.equal(c.state().sheets.find(s => s.id === "mon-00a").hp, 277, name + ": a monster with a sheet");
  }
  // the card a hero gets for the monster carries the numbers, and they follow the damage at once
  let card = (await f.send({ type: "fightCard", targetId: grumble.id })).card;
  assert.deepEqual([card.hp, card.hpMax], [337, 337]);
  await f.dm({ type: "update", id: grumble.id, hp: 291 }); await sync();
  assert.equal(tok(f.one, "Grumble").hp, 291); assert.equal(tok(tv, "Grumble").hp, 291);
  card = (await f.send({ type: "fightCard", targetId: grumble.id })).card;
  assert.equal(card.hp, 291);
  const Fight = require("../client/fight.js"), html = Fight.cardHtml(card, "", false);
  assert.match(html, /<small>291 \/ 337 HP<\/small><progress class="fc-hp" value="291" max="337"><\/progress>/);
  // the hidden one steps out: now it is everybody's to see
  await f.dm({ type: "update", id: f.token("Lurker").id, hidden: false }); await sync();
  assert.equal(tok(f.one, "Lurker").hpMax, 283); assert.equal(tok(tv, "Lurker").hpMax, 283);
  // the DM keeps it secret: no numbers leave from then on, only the health word and whether it is down
  await f.dm({ type: "monsterHp", on: false }); await sync();
  const from = [f.one.raw.length, tv.raw.length];
  await f.dm({ type: "update", id: grumble.id, hp: 211 }); await sync();
  card = (await f.send({ type: "fightCard", targetId: grumble.id })).card;
  assert.equal(card.hp, undefined); assert.equal(card.hpMax, undefined);
  assert.equal(typeof card.health, "string"); assert.ok(card.health.length > 0 && !/\d/.test(card.health), card.health);
  assert.ok(!/HP<\/small>/.test(Fight.cardHtml(card, "", false)));
  await f.dm({ type: "update", id: grumble.id, hp: 0 }); await sync();
  for (const [i, c] of [f.one, tv].entries()) {
    assert.equal(c.state().monsterHp, false);
    assert.equal(tok(c, "Grumble").hp, undefined); assert.equal(tok(c, "Grumble").hpMax, undefined); assert.equal(tok(c, "Grumble").down, true);
    assert.equal(c.state().sheets.find(s => s.id === "mon-00a").hp, undefined);
    assert.ok(!/(?<![\w.])(211|337|283|277)(?![\w.])/.test(c.raw.slice(from[i])), "no number after the switch went off");
    assert.equal(c.state().sheets.find(s => s.id === "hero-00b").hpMax, 20, "the heroes' own health is still everybody's");
  }
  assert.equal(f.token("Grumble").hpMax, 337, "the DM's screen keeps the numbers");
  // on again
  await f.dm({ type: "monsterHp", on: true }); await sync();
  assert.equal(tok(f.one, "Lurker").hp, 283); assert.equal(f.one.state().monsterHp, undefined);
  // the token, the turn list and the DM's switch on the page
  assert.match(client("app.js"), /if \(!sh && t\.hpMax\) \{ const b = document\.createElement\("div"\); b\.className = "tbar mon";/);
  assert.match(client("initiative.js"), /<small class="ini-hp">\$\{esc\(t\.hp\)\} \/ \$\{esc\(t\.hpMax\)\} HP<\/small>/);
  assert.match(client("index.html"), /<input type="checkbox" id="monsterHp" checked> Players see monster HP<\/label>/);
  assert.match(client("fight.js"), /send\(\{ type: "monsterHp", on: seeHp\.checked \}\)/);
});

// ----- the players' questions do not depend on the DM sitting still -----
const FAST = { AUTO_STEP_MS: "100", AUTO_GONE_MS: "300", AUTO_ANSWER_MS: "1500", AUTO_TURN_MS: "600000" };
const EXITS = { version: 1, exits: [{ map: "00 Start", name: "North way", area: [0, 0, 1, 0.15], to: "01 Other" }, { map: "01 Other", name: "South way", area: [0, 0.85, 1, 1], to: "00 Start" }] };
// Two players with a hero each, and a DM's screen that keeps pressing things: the DM is never idle here.
async function guidedTable(t, files = {}) {
  const f = await fixture(t, { configuration: null, env: FAST });
  const dir = path.join(path.dirname(f.data), "content", "content");
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, data] of Object.entries({ "map-exits.json": EXITS, ...files })) fs.writeFileSync(path.join(dir, name), JSON.stringify(data));
  await f.restart();
  f.one = await f.screen("player", "Player One", "hero-00a");
  f.two = await f.screen("player", "Player Two", "hero-00b");
  f.all = () => f.sync(f.watcher, f.one, f.two);
  f.send = async (a, screen) => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", screen.name), body: JSON.stringify({ who: screen.name, role: "player", connection: screen.id, ...a }) });
    const out = r.status === 200 ? await r.json() : {};
    await f.all();
    return out;
  };
  // the DM does something (a token nudged to where it is): from here on the DM has been at work a moment ago
  f.busy = async () => { await f.dm({ type: "move", id: "no-such-token", x: 0.5, y: 0.5 }); await f.all(); };
  f.ask = screen => screen.state().fightAsk || {};
  f.room = id => f.watcher.state().sheets.find(s => s.id === id).room;
  f.lines = () => f.watcher.messages.filter(m => m.type === "chat").map(m => m.entry.text || "");
  await f.busy();
  return f;
}

test("every hero in the room is asked what to do, with the DM at work; the DM's switch turns the questions off and on", async t => {
  const f = await guidedTable(t);
  await f.busy();
  for (const screen of [f.one, f.two]) {
    const ask = await until(screen.name + " is asked", () => f.ask(screen).explore);
    assert.match(ask.text, /What would you like to do\?/);
    assert.ok(ask.options.some(o => o.label === "Keep exploring"));
  }
  // one hero puts it away and looks around: the table answers the roll itself, with the DM still at work
  await f.busy();
  const look = f.ask(f.one).explore.options.find(o => /Look/.test(o.label));
  assert.ok(look, JSON.stringify(f.ask(f.one).explore.options));
  const out = await f.send({ type: "exploreDo", id: f.ask(f.one).explore.id, key: look.key }, f.one);
  assert.ok(!/DM has/.test(out.message || ""), JSON.stringify(out));
  // the DM runs it all by hand: the switch is off, the questions go, and nobody new is asked
  await f.dm({ type: "autoFight", on: false }); await f.all();
  assert.equal(f.ask(f.one).explore, undefined); assert.equal(f.ask(f.two).explore, undefined);
  await f.dm({ type: "room", id: "hero-00b", url: OTHER }); await f.all();
  assert.equal(f.ask(f.two).explore, undefined);
  // switched on again: the hero who came in meanwhile is asked too, without having to walk in again
  await f.dm({ type: "autoFight", on: true }); await f.busy();
  const late = await until("the hero who arrived while it was off is asked", () => f.ask(f.two).explore);
  assert.match(late.text, /What would you like to do\?/);
});

test("a hero who walks out asks the others along with the DM at work, and nobody is left waiting for an answer", async t => {
  const f = await guidedTable(t), id = n => f.watcher.state().tokens.find(k => k.name === n).id;
  await f.busy();
  let out = await f.send({ type: "move", id: id("Hero A"), x: 0.225, y: 0.05 }, f.one);
  assert.match(out.message, /how do you want to leave/);
  const how = await until("the leaver is asked how", () => f.ask(f.one).exit);
  await f.busy();
  out = await f.send({ type: "exitAnswer", id: how.id, key: "ask" }, f.one);
  assert.match(out.message, /Who's with you/);
  const asked = await until("the other hero is asked", () => f.ask(f.two).exit);
  assert.match(asked.text, /Hero A is going to .*Go together\?/);
  assert.ok(f.lines().some(x => /Hero A asks: who's with me/.test(x)));
  await f.busy();
  out = await f.send({ type: "exitAnswer", id: asked.id, key: "join" }, f.two);
  await until("both went", () => f.room("hero-00a") === OTHER && f.room("hero-00b") === OTHER);
  assert.ok(f.lines().some(x => x === "Hero B goes with Hero A."));
  // back again, and this time the friend does not answer: after a short while they go together anyway, DM at work or not
  out = await f.send({ type: "move", id: id("Hero B"), x: 0.5, y: 0.95 }, f.two);
  const again = await until("asked how", () => f.ask(f.two).exit);
  await f.send({ type: "exitAnswer", id: again.id, key: "ask" }, f.two);
  await until("the first hero is asked", () => f.ask(f.one).exit);
  const keepBusy = setInterval(() => { f.dm({ type: "move", id: "no-such-token", x: 0.5, y: 0.5 }).catch(() => {}); }, 400);
  t.after(() => clearInterval(keepBusy));
  await until("they went back together", () => f.room("hero-00a") === HALL && f.room("hero-00b") === HALL);
  clearInterval(keepBusy);
  // the switch off: the DM moves the party by hand, and a hero who walks out is not asked how
  await f.dm({ type: "autoFight", on: false }); await f.all();
  out = await f.send({ type: "move", id: id("Hero A"), x: 0.225, y: 0.05 }, f.one);
  assert.ok(!/how do you want to leave|Who's with/.test(out.message || ""), JSON.stringify(out));
  assert.equal(f.ask(f.two).exit, undefined);
});

// ----- what one hero is told or finds, the room sees -----
const STORY = {
  "area-events.json": { version: 1, areas: [{ id: "hall", title: "The hall", events: [{ id: "old-tale", title: "The old tale", type: "Story", readAloud: "Long ago a bell rang under the hill." }] }] },
  "map-things.json": { version: 1, maps: { "00 Start": [{ item: "Brass Lantern", col: 9, row: 11 }] },
    npcs: { Butler: { about: "The butler of the house.", choices: [{ key: "tale", label: "Hear the old tale", event: "old-tale" }] } } },
  "room-materials.json": { version: 1, rooms: {}, itemCards: { "Brass Lantern": { text: "It burns without oil.", art: "Artwork/lantern.png" } } },
  "room-checks.json": { version: 1, rooms: { "00 Start": [{ label: "Glowing runes", kind: "check", ability: "wis", skills: ["Perception"], dc: 1, trigger: "A hero looks", success: "Glowing runes are understood", failure: "Nothing", say: "Runes glow under the dust" }] } } };
// two heroes with a screen each, a third hero in the room with none, the table's shared screen, and the DM at work
async function storyTable(t) {
  const f = await guidedTable(t, STORY);
  const art = path.join(path.dirname(f.data), "content", "Artwork"), png = Buffer.alloc(33);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(png); png.writeUInt32BE(13, 8); png.write("IHDR", 12, "ascii"); png.writeUInt32BE(1000, 16); png.writeUInt32BE(1000, 20);
  fs.mkdirSync(art, { recursive: true }); fs.writeFileSync(path.join(art, "lantern.png"), png);
  await f.dm({ type: "grid", url: HALL, cols: 20 });
  await f.dm({ type: "sheet", owner: "Player Three", sheet: sheet("hero-00c", "Hero C") });
  await f.dm({ type: "add", kind: "npc", name: "Butler", map: HALL, x: 0.175, y: 0.525 });
  f.tv = await f.screen("player", "Table");
  f.all = () => f.sync(f.watcher, f.one, f.two, f.tv);
  await f.all();
  f.cards = screen => screen.state().granted || [];
  f.opened = screen => screen.messages.filter(m => m.type === "openGiven").map(m => m.id);
  f.secret = () => f.watcher.messages.filter(m => m.type === "chat" && m.entry.secret).map(m => m.entry.text);
  return f;
}

test("a story asked for again opens on every screen in the room and on the shared screen, and the DM's log names who saw it", async t => {
  const f = await storyTable(t), butler = f.token("Butler").id;
  assert.equal(f.watcher.state().sheets.find(s => s.id === "hero-00c").name, "Hero C");
  const card = (await f.send({ type: "npcCard", npcId: butler }, f.one)).npc, tale = card.options.find(o => o.label === "Hear the old tale");
  assert.ok(tale, JSON.stringify(card));
  // the first telling: a card for each hero in the room, and the shared screen reads along
  let out = await f.send({ type: "npcDo", npcId: butler, key: tale.key }, f.one);
  const mine = f.cards(f.one).find(g => g.kind === "story");
  assert.equal(out.open, mine.id);
  for (const screen of [f.one, f.two, f.tv]) {
    const g = f.cards(screen).find(g => g.kind === "story");
    assert.ok(g && g.unread, screen.name + " has the story to read");
    assert.equal(g.words, "Long ago a bell rang under the hill.");
  }
  assert.ok(f.secret().includes('🔒 Hero A chose "Hear the old tale" with Butler. The story is shown to Hero A, Hero B. No screen is open for Hero C.'), f.secret().join(" | "));
  // both read it: the shared screen's card goes with them
  for (const screen of [f.one, f.two]) await f.send({ type: "storyRead", id: f.cards(screen).find(g => g.kind === "story").id }, screen);
  await f.busy();
  for (const screen of [f.one, f.two, f.tv]) assert.ok(!f.cards(screen).find(g => g.kind === "story").unread, screen.name);
  const before = [f.one, f.two, f.tv].map(screen => f.opened(screen).length);
  assert.deepEqual(before, [0, 1, 1], "the first telling opened it for the friend and the shared screen; the asker's by the answer");
  // the other hero asks for it again: it opens again on every screen, the asker's by the answer itself
  await f.dm({ type: "move", id: f.token("Hero B").id, x: 0.225, y: 0.575 }); await f.all(); // (beside the butler)
  const again = (await f.send({ type: "npcCard", npcId: butler }, f.two)).npc.options.find(o => o.label === "Hear the old tale");
  assert.ok(again, "it can be asked for again");
  out = await f.send({ type: "npcDo", npcId: butler, key: again.key }, f.two);
  assert.equal(out.open, f.cards(f.two).find(g => g.kind === "story").id);
  await until("it opens on the first hero's screen", () => f.opened(f.one).length === 1);
  await until("it opens on the shared screen", () => f.opened(f.tv).length === 2);
  assert.deepEqual(f.opened(f.one), [mine.id]);
  assert.ok(f.cards(f.tv).some(g => g.id === f.opened(f.tv)[1] && g.kind === "story"), "the shared screen has the card it is told to open");
  assert.equal(f.opened(f.two).length, 1, "the asker's opens by the answer, once");
  assert.equal(f.secret().filter(x => x === '🔒 Hero B chose "Hear the old tale" with Butler. The story is shown to Hero B, Hero A. No screen is open for Hero C.' || x === '🔒 Hero B chose "Hear the old tale" with Butler. The story is shown to Hero A, Hero B. No screen is open for Hero C.').length, 1, f.secret().join(" | "));
  // a hero whose player has closed the screen is not said to have seen it
  f.one.res.destroy();
  await until("the screen is gone", () => !f.watcher.messages.filter(m => m.type === "presence").at(-1).users.some(u => u.name === "Player One"));
  f.all = () => f.sync(f.watcher, f.two, f.tv);
  await f.send({ type: "npcDo", npcId: butler, key: again.key }, f.two);
  assert.ok(f.secret().some(x => /The story is shown to Hero B\. No screen is open for Hero A, Hero C\.$/.test(x)), f.secret().join(" | "));
});

test("what one hero finds pops up for the others in the room and on the shared screen: a clue as a card, an item with its picture", async t => {
  const f = await storyTable(t);
  await f.busy();
  // a search: the finder's own card says what was rolled, the friend's and the shared screen's say who found it
  const ask = await until("the hero is asked", () => f.ask(f.one).explore);
  const look = ask.options.find(o => o.key === "look");
  const out = await f.send({ type: "exploreDo", id: ask.id, key: look.key }, f.one);
  assert.equal(out.found, 1, JSON.stringify(out));
  const own = f.cards(f.one).filter(g => g.kind === "said");
  assert.equal(own.length, 1); assert.match(own[0].name, /^You rolled \d+ for Perception\. Success!$/); assert.equal(own[0].words, "Runes glow under the dust.");
  for (const screen of [f.two, f.tv]) {
    const got = f.cards(screen).filter(g => g.kind === "said");
    assert.deepEqual(got.map(g => [g.name, g.words, g.unread]), [["Hero A found a clue", "Runes glow under the dust.", true]], screen.name);
  }
  // an item with a picture (out of the search's reach above): the taker has it under Items, everybody else is shown its card
  await f.dm({ type: "move", id: f.token("Hero A").id, x: 0.375, y: 0.525 }); await f.all();
  const things = (await f.send({ type: "playerDoorMarkers" }, f.one)).playerThings; // (asked as the page asks)
  const near = ((things || {}).markers || []).find(m => m.name === "Brass Lantern");
  assert.ok(near && near.tokenId, JSON.stringify(things));
  const took = await f.send({ type: "thingTake", map: HALL, handle: near.handle, tokenId: near.tokenId }, f.one);
  assert.match(took.message, /yours/);
  await f.busy();
  for (const screen of [f.two, f.tv]) {
    const shown = f.cards(screen).find(g => g.kind === "card");
    assert.ok(shown && shown.peek, screen.name + " is shown the item");
    assert.deepEqual([shown.name, shown.words, shown.files.pictures.length], ["Brass Lantern", "It burns without oil.", 1]);
    assert.equal((await fetch(f.base + shown.files.pictures[0])).status, 200);
  }
  assert.equal(f.cards(f.one).find(g => g.kind === "card"), undefined, "the taker has the item itself, not a second card");
  assert.ok(f.one.state().itemCards["brass lantern"].art);
  // the page: a thing that is shown opens as its picture and words with one button
  const Given = require("../client/given.js"), shown = f.cards(f.two).find(g => g.kind === "card");
  const html = Given.cardHtml({ id: "thing:" + shown.id, thing: { k: shown.id, key: shown.id, title: shown.name, shown } }, 0);
  assert.match(html, /^<h3>Brass Lantern<\/h3><img class="tell-img" src="[^"]+" alt="Brass Lantern"><div class="tell-words"><p>It burns without oil\.<\/p><\/div><button type="button" class="tell-ok" data-gv="card-ok" data-id="thing:[^"]+">OK<\/button>$/);
});

test("Show to everyone: the hero who carries a pictured item, or the DM, opens its card on the other screens, again and again", async t => {
  const f = await storyTable(t);
  await f.dm({ type: "partyLoot", op: "add", name: "Brass Lantern", qty: 1 });
  await f.all();
  await f.dm({ type: "partyTake", id: f.watcher.state().party.items.at(-1).id, sheetId: "hero-00a" });
  await f.all();
  assert.deepEqual(f.watcher.state().heldShows, ["Brass Lantern"]);
  assert.match((await f.send({ type: "itemShow", name: "Brass Lantern" }, f.two)).message, /cannot show/);
  const card = screen => f.cards(screen).find(g => g.kind === "card");
  assert.equal(card(f.two), undefined);
  assert.equal((await f.send({ type: "itemShow", name: "Brass Lantern" }, f.one)).message, "Everyone can see it now.");
  const first = card(f.two).id;
  assert.ok(card(f.tv) && !card(f.one), "the holder keeps the item, the others are shown it");
  assert.ok(f.lines().includes("Hero A shows Brass Lantern to everyone."));
  await f.send({ type: "itemShow", name: "Brass Lantern" }, f.one);
  assert.notEqual(card(f.two).id, first, "shown again: it opens again");
  await f.dm({ type: "itemShow", name: "Brass Lantern" }); await f.all();
  assert.ok(card(f.one) && card(f.two), "the DM shows it to everybody");
});

test("the box \"Monsters and fights come by themselves\" shows what is set, on every DM's screen, also after a restart", async t => {
  const f = await table(t), one = f.one;
  assert.equal(f.watcher.state().autoFight, undefined, "on, as it is when nothing was chosen");
  await f.dm({ type: "autoFight", on: false }); await f.sync2();
  assert.equal(f.watcher.state().autoFight, false);
  assert.ok(!("autoFight" in one.state()), "a player's screen is not told");
  await f.restart();
  assert.equal(f.watcher.state().autoFight, false, "a DM who joins later sees it too");
  await f.dm({ type: "autoFight", on: true }); await f.sync(f.watcher);
  assert.equal(f.watcher.state().autoFight, undefined);
  assert.match(client("fight.js"), /auto\.checked = state\.autoFight !== false/);
});

test("a timed condition loses one round for each turn, also when the DM steps back and forward again", async t => {
  const f = await table(t);
  await f.dm({ type: "autoFight", on: false });
  await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x: 0.125, y: 0.875, hpMax: 300 });
  await f.dm({ type: "initRoll", map: HALL }); await f.sync2();
  if (f.watcher.state().init[HALL].waiting) await f.send({ type: "initMine", sheetId: "hero-00a" });
  await f.sync2();
  const it = () => f.watcher.state().init[HALL];
  const api = async (path, body) => (await fetchTimed(f.base + "/api/v1/game/backups" + path, { method: body === undefined ? "GET" : "POST", headers: await actionHeaders(f.base, "dm", "Test DM"), body })).json();
  const saved = async () => api("/" + (await api("", "{}")).id);
  // ten rounds of "restrained" on the creature whose turn it is, with no saving throw to end it sooner
  const who = it().order[it().turn].tokenId, game = await saved();
  game.timed = [{ tokenId: who, map: HALL, cond: "restrained", rounds: 10, keep: true }];
  game.tokens.find(k => k.id === who).conds = ["restrained"];
  const { id } = await api("/import", JSON.stringify(game));
  await api("/" + id + "/restore", "{}"); await f.sync2();
  const left = async () => (await saved()).timed.map(x => x.rounds);
  await f.dm({ type: "initNext", map: HALL }); await f.sync2();
  assert.deepEqual(await left(), [9], "its turn ended once");
  const at = [it().turn, it().round];
  for (let i = 0; i < 4; i++) { await f.dm({ type: "initPrev", map: HALL }); await f.dm({ type: "initNext", map: HALL }); await f.sync2(); }
  assert.deepEqual([it().turn, it().round], at, "the same turn of the same round");
  assert.deepEqual(await left(), [9], "back and forward took no round off it");
  for (let i = 0; i < it().order.length; i++) await f.dm({ type: "initNext", map: HALL });
  await f.sync2();
  assert.deepEqual(await left(), [8], "the next round's turn takes one more");
});
