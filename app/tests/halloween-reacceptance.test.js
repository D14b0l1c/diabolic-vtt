// Run from repository root: node --test app/tests/halloween-reacceptance.test.js
// The expanded Halloween re-acceptance (docs/halloween-expanded-acceptance-results.md): what the other Halloween tests do
// not already check, each on a server of its own with a copy of the shipped campaign.
//   die numbering  all 20 Devil's Die outcomes lead to their own lair; before a roll a player is told nothing of the table
//                  or of any numbered lair; after it, only the rolled lairs; a lair the DM sends heroes to is named to the
//                  players by its title, without its number
//   merged groups  two groups that roll the same door share one lair and one encounter, a d4 of monsters each
//   held candy     reconnecting shows the same candy once; a repeated request is refused; a campaign reset clears it all
//   candy table    every d20 of both tables gives a row, and all 22 candies can be rolled
//   dawn           a fight in another room never moves it; the hall's own rounds bring dawn by themselves; the DM's
//                  correction reaches the players; the signals are told once, also across a restart; the villain down in
//                  the twelfth round is a victory
//   counterplay    each shipped lair checklist completes as its lair note says (the Ghoul tins count, never complete), kept
//                  per visit
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { serve, sheet, until } = require("./darkness-kit.js");
const { fetchTimed: fetch } = require("./server-test-kit.js");
const CampaignLedger = require("../engine/campaign-ledger.js");
const { CAMPAIGN, lairName } = require("./halloween-lairs.js");

async function night(t, { heroes = 2 } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-reacc-")), data = path.join(root, "data"), content = path.join(root, "campaign");
  fs.mkdirSync(data);
  fs.cpSync(CAMPAIGN, content, { recursive: true });
  // the test server removes root once it has stopped (server-test-kit.js); removing it here, before that, raced its writes
  const s = await serve(t, { root, data, content });
  let dm = await s.screen("dm", "Test DM");
  const ids = ["hero-a", "hero-b"].slice(0, heroes);
  if (ids[0]) await s.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-a", "Test Hero A", { hpMax: 20 }) });
  if (ids[1]) await s.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-b", "Test Hero B", { hpMax: 21 }) });
  const refused = async (a, words, who, role) => { const [status, body] = await s.action(a, who, role); assert.ok(status >= 400 && new RegExp(words).test(body), a.type + ": " + status + " " + body); };
  const f = { s, refused, cat: dm.hello.catalog, data, get dm() { return dm; }, camp: () => dm.state().campaign };
  f.restart = async () => {
    // the game is written a moment after an action: the file is taken away and an action that changes nothing is sent, so
    // the file that comes back holds everything done so far (a test server on Windows cannot be asked to save as it stops)
    const file = path.join(data, "state.json");
    fs.rmSync(file, { force: true });
    await s.dm({ type: "move", id: "no-such-token", x: 0.5, y: 0.5 });
    await until("the game is saved", () => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return false; } });
    await s.stop(); await s.start(); dm = await s.screen("dm", "Test DM");
  };
  return f;
}
const said = (screen, text) => [...screen.hello.state.chat, ...screen.messages.filter(m => m.type === "chat").map(m => m.entry)].filter(e => e.text === text).length;

test("die numbering: 20 outcomes, 20 lairs; nothing of the table reaches a player before the roll, then only the rolled lairs", async t => {
  const { s, dm, cat } = await night(t);
  const table = new Map(cat.doors.map(d => [d.n, d]));
  assert.equal(table.size, 20);
  const lairs = cat.doors.map(d => d.lair), maps = cat.doors.map(d => d.map);
  const one = await s.screen("player", "Player One", "hero-a");
  const leaks = (json, open = new Set()) => lairs.filter((l, i) => !open.has(maps[i]) && (json.includes(JSON.stringify(l).slice(1, -1)) || json.includes(maps[i]) || json.includes(encodeURIComponent(l))));
  // before any roll: no door table, no numbered lair by name, address or title in anything the player has been sent
  assert.equal(one.hello.catalog.doors, undefined, "a player is not sent the door table");
  assert.deepEqual(leaks(JSON.stringify(one.hello)), [], "no numbered lair before the roll");
  const titles = lairs.map(l => l.replace(/^\d\d /, ""));
  assert.deepEqual(one.hello.catalog.maps.filter(m => titles.includes(m.name) || lairs.includes(m.name)).map(m => m.name), [], "the room list holds no lair yet");
  for (const m of maps.slice(0, 3)) assert.equal((await fetch(s.base + m)).status, 404, "a lair's picture is refused before the roll");
  // one roll for six groups: the rolled doors are revealed to the player, every other lair stays out of view
  await s.dm({ type: "expedition", groups: 6 });
  await until("the roll", () => dm.state().expedition && dm.state().expedition.groups.length === 6);
  const ex = dm.state().expedition, rolled = new Set(ex.dest.map(x => x.map));
  await until("the player sees the roll", () => one.state().expedition && one.state().expedition.groups.length === 6);
  assert.deepEqual(leaks(JSON.stringify(one.state()), rolled), [], "only the rolled lairs are named to the player");
  for (const g of one.state().expedition.groups) assert.equal(g.lair, table.get(g.door).lair, "door " + g.door);
  // all 20 outcomes: each door leads to its own lair, map and monster, never another
  const seen = new Set();
  for (let i = 0; i < 400 && seen.size < 20; i++) {
    if (i) { await s.dm({ type: "expedition", groups: 6 }); await s.sync(dm); }
    const e = dm.state().expedition;
    for (const x of e.dest) {
      const d = table.get(x.n);
      assert.deepEqual([x.lair, x.map, x.monster], [d.lair, d.map, d.monster], "door " + x.n);
      for (const g of x.groups) assert.equal(g.d20, x.n);
      seen.add(x.n);
    }
  }
  assert.deepEqual([...seen].sort((a, b) => a - b), Array.from({ length: 20 }, (_, i) => i + 1), "every face of the d20 was rolled");
  assert.equal(new Set(cat.doors.map(d => d.monster)).size, 20, "twenty different monsters");
  // the DM sending the party or one hero to a lair by hand tells the players the lair's title, never its number (its door)
  const five = table.get(5), seven = table.get(7);
  await s.dm({ type: "map", url: five.map });
  await s.dm({ type: "room", id: "hero-b", url: seven.map });
  await s.sync(one);
  assert.ok(one.said(`The whole party moves to ${five.lair.replace(/^\d\d /, "")}.`));
  assert.ok(one.said(`Test Hero B is sent to ${seven.lair.replace(/^\d\d /, "")}.`));
  const lines = [...one.hello.state.chat, ...one.messages.filter(m => m.type === "chat").map(m => m.entry)].map(e => String(e.text));
  assert.deepEqual(lines.filter(l => lairs.some(n => l.includes(n)) && !/^🎲/.test(l)), [], "no lair's number in what the players read");
});

test("merged groups: two groups through the same door are one lair, one encounter, a d4 of monsters for each", async t => {
  const { s, dm } = await night(t);
  let ex;
  for (let i = 0; i < 600; i++) {
    await s.dm({ type: "expedition", teams: [["hero-a"], ["hero-b"]] });
    await s.sync(dm); // the screen has the roll just made, not the one before
    ex = dm.state().expedition;
    if (ex.dest.length === 1) break;
  }
  assert.equal(ex.dest.length, 1, "the two groups rolled the same door");
  const x = ex.dest[0];
  await until("told", () => dm.said(`🎲 The Devil's Die (expedition round 1 of 10): Group 1 → door ${x.n}, Group 2 → door ${x.n}. Matching doors: those groups enter together.`));
  await s.dm({ type: "embark", n: x.n });
  await until("both heroes in the lair", () => dm.state().sheets.filter(h => h.room === x.map).length === 2);
  await s.dm({ type: "lairGroupOpen", map: x.map, monster: x.monster, members: ["hero-a", "hero-b"] });
  const monsters = () => dm.state().tokens.filter(k => k.map === x.map && !k.sheetId);
  await until("the encounter", () => monsters().length === x.groups[0].d4 + x.groups[1].d4);
  assert.ok(monsters().every(k => k.hidden), "placed hidden");
  const [status, body] = await s.action({ type: "lairGroupOpen", map: x.map, monster: x.monster, members: ["hero-a", "hero-b"] });
  assert.ok(status >= 400, "built once: " + status + " " + body);
});

test("held candy: the same candy once after a reconnect, a repeated request refused, a campaign reset clears it", async t => {
  const { s, dm, refused, camp } = await night(t);
  await s.dm({ type: "candy", heroId: "hero-a", d4: 2, d20: 15 }); // Candy of Protection
  await s.dm({ type: "candy", heroId: "hero-a", d4: 1, d20: 15 }); // Trick of the Wrapper
  await s.dm({ type: "candy", heroId: "hero-a", source: "discovery", d20: 3 }); // the hidden opening Treat
  let one = await s.screen("player", "Player One", "hero-a");
  const held = screen => screen.state().campaign.heroes["hero-a"].held;
  await until("three held", () => held(one).length === 3);
  const ids = held(one).map(r => r.id), recent = JSON.stringify(one.state().campaign.recentCandy);
  // reconnect twice (a reload, a second tab): the same three, once each; nothing is rolled or added again
  for (let i = 0; i < 2; i++) {
    const again = await s.screen("player", "Player One", "hero-a");
    assert.deepEqual(held(again).map(r => r.id), ids, "the same candy after a reconnect");
    assert.equal(new Set(held(again).map(r => r.id)).size, 3, "never twice");
    assert.equal(JSON.stringify(again.state().campaign.recentCandy), recent, "the cards to show are the same");
    one = again;
  }
  assert.equal(camp().candyLog.length, 3, "the ledger holds three candies");
  // the same request twice at once (a double click, a resend after a reconnect): one is eaten, the other refused
  const protection = held(one).find(r => r.name === "Candy of Protection");
  const both = await Promise.all([0, 1].map(() => s.action({ type: "candyUse", heroId: "hero-a", id: protection.id }, "Player One", "player")));
  assert.deepEqual(both.map(([st]) => st < 400).sort(), [false, true], JSON.stringify(both));
  await until("eaten once", () => one.state().campaign.heroes["hero-a"].candy === 1);
  assert.deepEqual(one.state().campaign.heroes["hero-a"].treats, { ac: 1 }, "+1 AC once, not twice");
  await refused({ type: "candyUse", heroId: "hero-a", id: protection.id }, "already been eaten", "Player One", "player");
  const trick = held(one).find(r => r.kind === "trick");
  await s.dm({ type: "candyUse", heroId: "hero-a", id: trick.id });
  await until("crushed", () => one.state().campaign.tricks && one.state().campaign.tricks.ac === -1);
  // the reset: no candy held, eaten or crushed; the heroes stay
  await s.dm({ type: "campaignReset", heroes: "keep" });
  await until("a new night", () => (camp().candyLog || []).length === 0);
  await until("the player is told", () => { const v = one.state().campaign; return (!v.heroes || !v.heroes["hero-a"] || (v.heroes["hero-a"].held || []).length === 0) && !(v.tricks && v.tricks.ac); });
  const v = one.state().campaign;
  assert.deepEqual([(v.recentCandy || []).length, Object.keys(v.trickNames || {}).length], [0, 0]);
  if (v.heroes && v.heroes["hero-a"]) assert.deepEqual([v.heroes["hero-a"].candy || 0, v.heroes["hero-a"].treats || {}], [0, {}]);
  assert.deepEqual(dm.state().sheets.filter(h => !h.role).map(h => h.id).sort(), ["hero-a", "hero-b"], "heroes kept");
});

test("the candy table: every d20 of both tables gives a row, and all 22 candies can be rolled", () => {
  const table = JSON.parse(fs.readFileSync(path.join(CAMPAIGN, "content", "candy.json"), "utf8"));
  const names = new Set();
  for (const d4 of [1, 2]) for (let d20 = 1; d20 <= 20; d20++) {
    const c = { candyLog: [] };
    const r = CampaignLedger.candyRoll(c, { heroId: "h", d4, d20, d6: 3, source: "roll" }, { id: "x" + d4 + d20, at: 1, heroes: ["h"], table });
    assert.equal(r.kind, d4 === 1 ? "trick" : "treat", d4 + "/" + d20);
    assert.equal(r.state, "held", "held until used");
    names.add(r.name);
  }
  assert.equal(names.size, 22, [...names].join(", "));
  for (const n of names) assert.ok(fs.existsSync(path.join(CAMPAIGN, "Handouts", "images", "Candy", n + ".webp")), n + " has its card");
});

test("dawn: another room's fight never moves it; the hall's rounds bring dawn; corrections reach players; signals once across a restart", async t => {
  const f = await night(t);
  const { s, refused, cat, camp } = f;
  const types = [...new Set(cat.monsters.map(m => m.essence).filter(Boolean))].sort();
  const hall = cat.maps.find(m => m.name === "00 Start").url, other = cat.doors[0].map;
  for (const type of types.slice(0, 5)) await s.dm({ type: "essenceAdd", essence: type, status: "bottled", holder: "hero-a" });
  await s.dm({ type: "fifthToll" });
  await until("summoned", () => camp().finale && camp().finale.stage === "summoned");
  let one = await s.screen("player", "Player One", "hero-a");
  // a fight in another room: its rounds never move the countdown
  await s.dm({ type: "room", id: "hero-b", url: other });
  await until("hero B elsewhere", () => f.dm.state().sheets.find(h => h.id === "hero-b").room === other);
  await s.dm({ type: "initRoll", map: other });
  await until("the other fight", () => f.dm.state().init[other]);
  const next = async map => { const before = JSON.stringify(f.dm.state().init[map]); await s.dm({ type: "initNext", map }); await until("next", () => JSON.stringify(f.dm.state().init[map]) !== before); };
  while (f.dm.state().init[other].round < 5) await next(other);
  await f.s.dm({ type: "chat", text: "mark other" }); await until("mark", () => f.dm.said("mark other"));
  assert.equal(camp().finale.dawn || 0, 0, "another room's fight is not the final battle");
  await s.dm({ type: "initEnd", map: other });
  await s.dm({ type: "room", id: "hero-b", url: hall });
  // the hall's fight: each completed round once, going back and forth counts nothing twice
  await s.dm({ type: "initRoll", map: hall });
  await until("the hall's fight", () => f.dm.state().init[hall] && f.dm.state().init[hall].round === 1);
  const toRound = async r => { while (f.dm.state().init[hall].round < r) await next(hall); };
  await toRound(3);
  await until("two rounds", () => camp().finale.dawn === 2);
  const turnBack = async () => { const before = JSON.stringify(f.dm.state().init[hall]); await s.dm({ type: "initPrev", map: hall }); await until("back", () => JSON.stringify(f.dm.state().init[hall]) !== before); };
  for (let i = 0; i < 4; i++) await turnBack();
  await toRound(3);
  assert.equal(camp().finale.dawn, 2, "no round counted twice");
  // the DM's correction reaches the players
  await s.dm({ type: "dawnStep", by: 1 });
  await until("player sees 1:30", () => one.state().campaign.finale.dawn.time === "1:30 AM");
  await s.dm({ type: "dawnStep", by: -1 });
  await until("player sees 1:00", () => one.state().campaign.finale.dawn.time === "1:00 AM");
  // a restart keeps the countdown, the fight and what was told; nothing is told again
  await f.restart();
  one = await s.screen("player", "Player One", "hero-a");
  assert.equal(f.camp().finale.dawn, 2, "the countdown survives a restart");
  assert.equal(f.dm.state().init[hall].round, 3, "and the hall's fight");
  assert.equal(one.state().campaign.finale.dawn.time, "1:00 AM");
  const signal = "🕰 1:00 AM. The candles in the hall flicker.";
  assert.equal(said(one, signal), 1, "told once before the restart, not again");
  // the hall's own rounds bring dawn by themselves at the end of round 12
  const toR = async r => { while (f.dm.state().init[hall].round < r) { const before = JSON.stringify(f.dm.state().init[hall]); await s.dm({ type: "initNext", map: hall }); await until("next", () => JSON.stringify(f.dm.state().init[hall]) !== before); } };
  await toR(12);
  await until("eleven rounds", () => f.camp().finale.dawn === 11);
  assert.equal(f.camp().finale.stage, "summoned");
  await s.sync(one); // the player's screen is another connection: every signal sent so far has reached it before they are counted
  for (const [n, text] of Object.entries(CampaignLedger.SIGNALS)) assert.equal(said(one, `🕰 ${CampaignLedger.dawnTime(n)}. ${text}`), Number(n) <= 11 ? 1 : 0, "signal " + n + " once");
  await toR(13);
  await until("dawn", () => f.camp().finale.stage === "dawn");
  await s.sync(one);
  assert.equal(said(one, "🌄 6:00 AM. Dawn breaks with the villain still standing. The souls of the mansion stay trapped."), 1);
  await refused({ type: "campaignEnd", outcome: "victory" }, "over");
  await f.restart();
  assert.equal(f.camp().finale.stage, "dawn", "dawn survives a restart");
});

test("dawn: the villain down in the twelfth round is a victory, and the round's end brings no dawn", async t => {
  const f = await night(t);
  const { s, refused, cat } = f;
  const types = [...new Set(cat.monsters.map(m => m.essence).filter(Boolean))].sort();
  const hall = cat.maps.find(m => m.name === "00 Start").url;
  for (const type of types.slice(0, 5)) await s.dm({ type: "essenceAdd", essence: type, status: "bottled", holder: "hero-a" });
  await s.dm({ type: "fifthToll" });
  await until("summoned", () => f.camp().finale && f.camp().finale.stage === "summoned");
  for (let i = 0; i < 11; i++) await s.dm({ type: "dawnStep", by: 1 });
  await until("the twelfth round", () => f.camp().finale.dawn === 11);
  await s.dm({ type: "initRoll", map: hall });
  await until("the fight", () => f.dm.state().init[hall]);
  const boss = f.dm.state().tokens.find(k => k.kind === "villain");
  await s.dm({ type: "update", id: boss.id, hp: 0 });
  await until("down", () => f.dm.state().tokens.find(k => k.id === boss.id).hp === 0);
  const it = () => f.dm.state().init[hall];
  while (it().round < 3) { const before = JSON.stringify(it()); await s.dm({ type: "initNext", map: hall }); await until("next", () => JSON.stringify(it()) !== before); }
  assert.deepEqual([f.camp().finale.stage, f.camp().finale.dawn], ["summoned", 11], "no dawn while the villain is down");
  await s.dm({ type: "campaignEnd", outcome: "victory" });
  await until("victory", () => f.camp().finale.stage === "victory");
  assert.equal(f.camp().finale.dawn, 11, "won in the twelfth round, before dawn");
  await refused({ type: "dawnStep", by: 1 }, "over");
});

test("counterplay: each shipped lair checklist completes as its note says, the Ghoul tins count and never complete, kept per visit", async t => {
  const { s, dm, refused, cat } = await night(t);
  const raw = JSON.parse(fs.readFileSync(path.join(CAMPAIGN, "content", "counterplay.json"), "utf8"));
  const names = Object.keys(raw.lairs).sort();
  assert.equal(names.length, 8, "seven puzzles and the Ghoul tins");
  await until("the DM sees the boxes", () => dm.state().counterplay && Object.keys(dm.state().counterplay).length === 8);
  const urlOf = name => cat.maps.find(m => m.name === name).url;
  for (const name of names) {
    const def = raw.lairs[name], url = urlOf(name), box = () => dm.state().counterplay[url];
    assert.deepEqual([box().count, box().complete], [0, false], name);
    const later = def.steps.filter(x => x.after && x.after.length);
    for (const x of later) await refused({ type: "counterplay", map: url, step: x.id, on: true }, "first");
    const plain = def.steps.filter(x => !x.round && !(x.after && x.after.length));
    for (const x of plain) await s.dm({ type: "counterplay", map: url, step: x.id, on: true });
    for (const x of later) await s.dm({ type: "counterplay", map: url, step: x.id, on: true });
    const counted = def.counted || def.steps.filter(x => !x.round).map(x => x.id);
    await until(name + " counted", () => box().count === counted.length);
    if (def.complete.length) {
      await until(name + " complete", () => box().complete);
      assert.ok(dm.said(`🔒 ${name}: ${def.title} complete. ${def.done}`.trim()), name + ": told to the DM");
    } else assert.equal(box().complete, false, name + ": counted, never complete");
    for (const x of def.steps.filter(x => x.round)) await refused({ type: "counterplay", map: url, step: x.id, on: true }, "fight");
  }
  // the Ghoul's lair opened for a group: a new visit starts the checklist fresh; the distraction holds for one round only
  const ghoul = names.find(n => /Ghoul/.test(n)), gUrl = urlOf(ghoul), gBox = () => dm.state().counterplay[gUrl];
  const monster = cat.monsters.find(m => m.lair && decodeURIComponent(m.lair).endsWith("/" + ghoul + ".md")).name;
  const hall = cat.maps.find(m => m.name === "00 Start").url;
  const openLair = async () => {
    await s.dm({ type: "lairGroupOpen", map: gUrl, monster, members: ["hero-a"], manual: true });
    await until("the encounter", () => dm.state().tokens.some(k => k.map === gUrl && !k.sheetId));
  };
  const clearLair = async () => {
    for (const k of dm.state().tokens.filter(k => k.map === gUrl && !k.sheetId)) await s.dm({ type: "remove", id: k.id });
    if (dm.state().init[gUrl]) await s.dm({ type: "initEnd", map: gUrl });
    await s.dm({ type: "room", id: "hero-a", url: hall });
    await until("hero A back in the hall", () => dm.state().sheets.find(h => h.id === "hero-a").room === hall && !dm.state().tokens.some(k => k.map === gUrl && !k.sheetId));
  };
  await openLair();
  await until("visit 1 starts fresh", () => gBox().count === 0 && dm.state().visits[ghoul].count === 1);
  await s.dm({ type: "counterplay", map: gUrl, step: "savory", on: true });
  await until("a tin this visit", () => gBox().count === 1);
  await s.dm({ type: "initRoll", map: gUrl });
  await until("the fight", () => dm.state().init[gUrl]);
  await s.dm({ type: "counterplay", map: gUrl, step: "distracted", on: true });
  const dStep = () => gBox().steps.find(x => x.id === "distracted");
  await until("distracted this round", () => dStep().done);
  while (dm.state().init[gUrl].round < 2) { const b = JSON.stringify(dm.state().init[gUrl]); await s.dm({ type: "initNext", map: gUrl }); await until("next", () => JSON.stringify(dm.state().init[gUrl]) !== b); }
  await until("a new round, another Ghoul may be distracted", () => !dStep().done);
  assert.equal(gBox().count, 1, "the tin stays for the visit");
  await clearLair();
  await openLair();
  await until("the repeat visit starts fresh", () => dm.state().visits[ghoul].count === 2 && gBox().count === 0);
  const players = await s.screen("player", "Player One", "hero-a");
  assert.equal(players.state().counterplay, undefined, "never sent to a player");
  assert.equal(lairName("Ghoul Cold Storage"), ghoul);
});
