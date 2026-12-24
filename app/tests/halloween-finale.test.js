// Run from repository root: node --test app/tests/halloween-finale.test.js
// The end of a Halloween night on a server of its own with the shipped campaign: Essences in the ledger, candy, a death
// and a revival by sacrifice, the Fifth Toll (midnight, the party in the hall, the villain hidden at the altar, trust and
// level frozen, rung once), what each player is told, the victory, and a campaign reset that clears it all.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { serve, sheet, until } = require("./darkness-kit.js");

const content = path.join(__dirname, "..", "..", "campaigns", "halloween-haunted-mansion");

test("a Halloween night from the first Essence to the victory, and the reset", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-finale-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  // the test server removes root once it has stopped (server-test-kit.js); removing it here, before that, raced its writes
  const s = await serve(t, { root, data, content });
  const dm = await s.screen("dm", "Test DM");
  const cat = dm.hello.catalog, hall = cat.maps.find(m => m.name === "00 Start"), lair = cat.maps.find(m => m.name.startsWith("05 "));
  const types = [...new Set(cat.monsters.map(m => m.essence).filter(Boolean))].sort();
  assert.equal(types.length, 20, "twenty Essence types");
  await s.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-a", "Test Hero A", { hpMax: 20 }) });
  await s.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-b", "Test Hero B", { hpMax: 21 }) });
  const one = await s.screen("player", "Player One", "hero-a"), two = await s.screen("player", "Player Two", "hero-b");
  const camp = () => dm.state().campaign;
  const refused = async (a, words) => { const [status, body] = await s.action(a); assert.ok(status >= 400 && new RegExp(words).test(body), a.type + ": " + status + " " + body); };
  // dawnSteps that must be refused: the campaign is as it was and the only new line in the log is the next sync
  const BAD_STEPS = [undefined, 0, 2, -2, "x", "1", null, 1.5, [1], { by: 1 }];
  const dawnRefused = async (steps, words) => {
    await s.sync(dm);
    const before = JSON.stringify(camp()), chat = () => dm.messages.filter(m => m.type === "chat").map(m => m.entry.text), lines = chat().length;
    for (const by of steps) await refused(by === undefined ? { type: "dawnStep" } : { type: "dawnStep", by }, words);
    await s.sync(dm);
    assert.equal(JSON.stringify(camp()), before, "a refused dawnStep changes nothing");
    assert.equal(chat().slice(lines).length, 1, "a refused dawnStep posts no chat line: " + chat().slice(lines).join(" | "));
  };

  // four types bottled, one absorbed; candy in and eaten
  for (const [i, type] of types.slice(0, 4).entries()) await s.dm({ type: "essenceAdd", essence: type, status: "bottled", holder: i % 2 ? "hero-b" : "hero-a" });
  await s.dm({ type: "essenceAdd", essence: types[5], status: "absorbed", holder: "hero-a" });
  await refused({ type: "essenceAdd", essence: types[5], status: "absorbed", holder: "hero-a" }, "already absorbed");
  await s.dm({ type: "candy", heroId: "hero-a", d4: 2, d20: 15 }); // Candy of Protection
  await s.dm({ type: "candy", heroId: "hero-a", source: "discovery", d20: 1 }); // Candy of Strength, no d4
  await s.dm({ type: "candy", heroId: "hero-b", d4: 3, d20: 17 }); // Trick of Weakening, on every monster
  await s.dm({ type: "candy", heroId: "hero-b" }); // dice rolled by the server
  // rolled candy is held: the DM eats hero A's Treats and crushes hero B's Trick for them (the DM can act for anyone)
  await until("four candies held", () => (camp().candyLog || []).length === 4);
  for (const r of camp().candyLog.slice(0, 3)) await s.dm({ type: "candyUse", heroId: r.heroId, id: r.id });
  await until("four types", () => camp().essences.length === 4 && camp().essenceHigh === 4);
  await refused({ type: "fifthToll" }, "needs 5");
  // a player is told its own hero's candy, bottles and powers, nobody else's, and never trust
  await s.dm({ type: "campaign", trust: 3 });
  await until("player one's ledger", () => one.state().campaign.heroes && one.state().campaign.heroes["hero-a"] && one.state().campaign.heroes["hero-a"].candy === 2);
  assert.deepEqual(one.state().campaign.heroes["hero-a"].treats, { ac: 1, str: 1 });
  assert.equal(one.state().campaign.tricks.attack <= -1, true, "the shared Tricks are told to every player");
  assert.ok(one.said("🍬 Test Hero A: d4 2, d20 15 → Candy of Protection (held: eat it, or hand it to a hero within 5 ft)."));
  assert.ok(one.said("🍬 Test Hero A eats Candy of Protection: +1 AC."), "the use is told in the log");
  const mine = one.state().campaign;
  assert.deepEqual(Object.keys(mine.heroes), ["hero-a"]);
  assert.deepEqual(mine.heroes["hero-a"].absorbed, [types[5]]);
  assert.equal(mine.heroes["hero-a"].bottles.length, 2);
  assert.ok(!("trust" in mine) && !JSON.stringify(mine).includes("essenceLedger"));
  assert.deepEqual(Object.keys(two.state().campaign.heroes), ["hero-b"]);

  // hero B dies and is brought back by sacrificing a spare bottle of a type the party already has
  await s.dm({ type: "essenceAdd", essence: types[0], status: "bottled" });
  await s.dm({ type: "heroFell", heroId: "hero-b" });
  await until("B is dead", () => camp().fallen && camp().fallen["hero-b"]);
  const spare = camp().essenceLedger.filter(e => e.type === types[0] && e.status === "bottled").at(-1);
  await s.dm({ type: "heroRevive", heroId: "hero-b", bottleId: spare.id });
  await until("B is back at half hit points", () => !camp().fallen["hero-b"] && dm.state().sheets.find(x => x.id === "hero-b").hp === 10);
  assert.equal(camp().essences.length, 4, "a spare was spent: still four types");

  // the fifth type; the party is in a lair when the toll rings
  await s.dm({ type: "essenceAdd", essence: types[4], status: "bottled", holder: "hero-b" });
  await s.dm({ type: "map", url: lair.url });
  await until("the party is in the lair", () => dm.state().sheets.filter(x => !x.role).every(x => x.room === lair.url));
  // the dawn countdown has not started: every dawnStep, good or bad, is refused in words
  await dawnRefused([1, -1, ...BAD_STEPS], "dawn countdown starts with the Fifth Toll");
  await s.dm({ type: "fifthToll" });
  await until("the toll rang", () => camp().finale && camp().finale.stage === "summoned");
  const f = camp().finale;
  assert.deepEqual(f.types, types.slice(0, 5).sort());
  assert.equal(f.trust, 3);
  assert.equal(camp().round, 10, "midnight");
  assert.ok(camp().lockL >= 1, "the monster level is locked");
  assert.ok(dm.state().sheets.filter(x => !x.role).every(x => x.room === hall.url), "every hero is in the hall");
  const boss = dm.state().tokens.find(k => k.kind === "villain");
  assert.ok(boss && boss.hidden && boss.map === hall.url, "the villain waits hidden in the hall");
  const spot = JSON.parse(fs.readFileSync(path.join(content, "content", "room-scenes.json"), "utf8")).rooms["00 Start"].villain;
  assert.ok(Math.abs(boss.x - spot.x) < 0.001 && Math.abs(boss.y - spot.y) < 0.001, "at the altar, where room-scenes.json puts him");
  assert.ok(!one.state().tokens.some(k => k.kind === "villain"), "players do not see him yet");
  await until("players hear the toll", () => one.state().campaign.finale && one.state().campaign.finale.stage === "summoned");
  assert.ok(one.said("🔔 The Fifth Toll. The Grandfather Clock strikes midnight."));
  await refused({ type: "fifthToll" }, "already rung");
  // after the toll the DM steps the countdown by one round either way, and nothing else
  await dawnRefused([-1], "No final round");
  await dawnRefused(BAD_STEPS, "Step the countdown by one round");
  await s.dm({ type: "dawnStep", by: 1 });
  await until("one final round completed", () => camp().finale.dawn === 1);
  await s.dm({ type: "dawnStep", by: -1 });
  await until("taken back", () => camp().finale.dawn === 0);
  assert.ok(dm.said("🔒 Dawn countdown moved back by hand: 0 of 12 final rounds completed (12:00 AM)."), "a good step is still told to the DM");
  await s.dm({ type: "campaign", trust: -8 });
  await until("trust frozen", () => camp().trust === 3);
  const bottle = camp().essenceLedger.find(e => e.status === "bottled");
  await s.dm({ type: "heroFell", heroId: "hero-a" });
  await refused({ type: "heroRevive", heroId: "hero-a", bottleId: bottle.id }, "summoned");
  await s.dm({ type: "heroRevive", heroId: "hero-a" });

  // victory only once the villain is down
  await refused({ type: "campaignEnd", outcome: "victory" }, "down");
  await s.dm({ type: "update", id: boss.id, hp: 0 });
  await s.dm({ type: "campaignEnd", outcome: "victory" });
  await until("victory", () => camp().finale.stage === "victory");
  assert.deepEqual(camp().essenceLedger.filter(e => e.status === "absorbed"), [], "absorbed powers fade");
  await refused({ type: "candy", heroId: "hero-a" }, "night is over");

  // a reset starts a new night: no ledger, candy, deaths or ending
  await s.dm({ type: "campaignReset", heroes: "keep" });
  await until("a new night", () => !camp().finale);
  const c = camp();
  assert.deepEqual([c.essenceLedger, c.candyLog, c.fallen, c.round, c.essences.length], [undefined, undefined, undefined, 0, 0]);
});

test("midnight with too few types: the DM confirms the failure", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-finale-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  // the test server removes root once it has stopped (server-test-kit.js); removing it here, before that, raced its writes
  const s = await serve(t, { root, data, content });
  const dm = await s.screen("dm", "Test DM");
  const [status, body] = await s.action({ type: "campaignEnd", outcome: "midnight" });
  assert.ok(status >= 400 && /midnight/.test(body));
  await s.dm({ type: "campaign", round: 10 });
  await s.dm({ type: "campaignEnd", outcome: "midnight" });
  await until("the night failed", () => dm.state().campaign.finale && dm.state().campaign.finale.stage === "midnight");
  assert.ok(dm.said("🕛 The twelfth chime falls silent. The altar stays empty."));
});

test("a player uses a bottled Essence of its own hero: told what it gives beforehand, absorbed after, the bottle no longer counted", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-essence-use-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const s = await serve(t, { root, data, content });
  const dm = await s.screen("dm", "Test DM");
  const types = [...new Set(dm.hello.catalog.monsters.map(m => m.essence).filter(Boolean))].sort();
  await s.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-a", "Test Hero A", { hpMax: 20 }) });
  await s.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-b", "Test Hero B", { hpMax: 21 }) });
  const one = await s.screen("player", "Player One", "hero-a"), two = await s.screen("player", "Player Two", "hero-b");
  await s.dm({ type: "essenceAdd", essence: types[0], status: "bottled", holder: "hero-a" });
  await until("the bottle is told", () => (one.state().campaign.found || []).length === 1 && (two.state().campaign.found || []).length === 1);
  const mine = one.state().campaign.found[0];
  assert.equal(mine.use.hero, "hero-a"); assert.ok(mine.use.gives.length > 5, "what using it gives: " + JSON.stringify(mine.use));
  assert.equal(two.state().campaign.found[0].use, undefined, "another hero's bottle is not offered");
  const [no] = await s.action({ type: "essenceUse", heroId: "hero-b", id: mine.id, connection: two.id }, "Player Two", "player");
  assert.ok(no >= 400, "not another hero's bottle");
  const [bad] = await s.action({ type: "essenceUse", heroId: "hero-a", id: mine.id, connection: two.id }, "Player Two", "player");
  assert.ok(bad >= 400, "not another player's hero");
  const [ok, text] = await s.action({ type: "essenceUse", heroId: "hero-a", id: mine.id, connection: one.id }, "Player One", "player");
  assert.ok(ok === 200 || ok === 204, ok + " " + text);
  await until("absorbed", () => one.state().campaign.found[0].status === "absorbed");
  const after = one.state().campaign.found[0];
  assert.equal(after.use, undefined); assert.equal(after.buff, mine.use.gives, "the power is the hero's now");
  assert.deepEqual(dm.state().campaign.essences, [], "the bottle is no longer counted");
  assert.ok(one.said(`🌫 Test Hero A uses the bottled ${types[0]}: it sinks into Test Hero A, and the bottle is gone.`));
});
