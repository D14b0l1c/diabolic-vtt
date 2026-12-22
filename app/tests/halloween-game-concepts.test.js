// Run from repository root: node --test app/tests/halloween-game-concepts.test.js
// The Halloween concepts at the table, on a server of its own with a copy of the shipped campaign: the Essence cards (a
// player gets a card's picture only once that type is awarded, its own absorbed hero's buff, the names on the cards), the
// candy card data, the dawn countdown after the Fifth Toll (disclosed, counted from the hall's initiative once per round,
// the signals once, the DM's corrections, dawn ending the night, midnight restoring nothing) and the DM's lair counterplay.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { serve, sheet, until } = require("./darkness-kit.js");
const { fetchTimed: fetch } = require("./server-test-kit.js");
const { lairName } = require("./halloween-lairs.js");

const shipped = path.join(__dirname, "..", "..", "campaigns", "halloween-haunted-mansion");
const COUNTERPLAY = { version: 1, lairs: { [lairName("Demon Inferno Pit")]: { title: "Seal the Furnace", noun: "seals disabled", done: "Fiery Aura and Lava Surge are suppressed.",
  complete: [["flame", "wrath", "ruin", "last"]], counted: ["flame", "wrath", "ruin"],
  steps: [{ id: "flame", label: "Flame seal" }, { id: "wrath", label: "Wrath seal" }, { id: "ruin", label: "Ruin seal" }, { id: "last", label: "Final words", after: ["flame", "wrath", "ruin"] }] } } };

async function night(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-concepts-")), data = path.join(root, "data"), content = path.join(root, "campaign");
  fs.mkdirSync(data);
  fs.cpSync(shipped, content, { recursive: true });
  fs.writeFileSync(path.join(content, "content", "counterplay.json"), JSON.stringify(COUNTERPLAY));
  // the test server removes root once it has stopped (server-test-kit.js); removing it here, before that, raced its writes
  const s = await serve(t, { root, data, content });
  const dm = await s.screen("dm", "Test DM");
  await s.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-a", "Test Hero A", { hpMax: 20 }) });
  await s.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-b", "Test Hero B", { hpMax: 21 }) });
  const one = await s.screen("player", "Player One", "hero-a"), two = await s.screen("player", "Player Two", "hero-b");
  const refused = async (a, words) => { const [status, body] = await s.action(a); assert.ok(status >= 400 && new RegExp(words).test(body), a.type + ": " + status + " " + body); };
  return { s, dm, one, two, refused, cat: dm.hello.catalog, camp: () => dm.state().campaign };
}
const picture = type => "/content/Handouts/images/Essences/" + encodeURIComponent(type) + ".webp";

test("Essence cards: pictures only once awarded, the buff only for the hero's own player, names on cards and candy", async t => {
  const { s, dm, one, two } = await night(t);
  const key = dm.hello.you.contentKey; // the DM's content key, told to the DM's screen only
  assert.match(key, /^[0-9a-f]{64}$/); assert.equal(one.hello.you.contentKey, undefined);
  const get = async url => (await fetch(s.base + url)).status, asDm = url => url + "?ck=" + key;
  const dread = "Essence of Dread", madness = "Essence of Madness", fear = "Essence of Fear";
  assert.ok(fs.existsSync(path.join(shipped, "Handouts", "images", "Essences", dread + ".webp")), "the campaign has the Dread card");
  assert.equal(await get(picture(dread)), 404, "a player does not get a card before it is awarded");
  assert.equal(await get(asDm(picture(dread))), 200, "the DM gets every card");
  assert.equal(await get(picture(dread) + "?role=dm"), 404, "role=dm in the address is no pass");
  assert.equal(await get("/content/Handouts/images/Essences/" + encodeURIComponent("essence of dread") + ".WEBP"), 404, "another spelling of the name is no way round");
  await s.dm({ type: "essenceAdd", essence: dread, status: "bottled", holder: "hero-a" });
  await s.dm({ type: "essenceAdd", essence: madness, status: "absorbed", holder: "hero-a" });
  assert.equal(await get(picture(dread)), 200, "awarded: every player may see it");
  assert.equal(await get(asDm(picture(fear))) === 200 || !fs.existsSync(path.join(shipped, "Handouts", "images", "Essences", fear + ".webp")), true);
  assert.equal(await get(picture(fear)), 404, "a type not awarded stays hidden");
  await s.dm({ type: "candy", heroId: "hero-b", d4: 1, d20: 1 });
  await until("players are told", () => (two.state().campaign.recentCandy || []).length === 1 && (two.state().campaign.found || []).length === 2);
  const mine = one.state().campaign, theirs = two.state().campaign;
  const mad = x => x.found.find(e => e.type === madness);
  assert.match(mad(mine).buff, /psychic/i, "its own hero's absorbed power, from the Essence handout");
  assert.ok(mad(mine).visual && mad(theirs).visual, "the visual effect is seen by everyone once absorbed");
  assert.equal(mad(theirs).buff, undefined, "never another hero's power");
  assert.equal(theirs.found.find(e => e.type === dread).visual, undefined, "a bottle shows no effect");
  assert.deepEqual(theirs.names, { "hero-a": "Test Hero A", "hero-b": "Test Hero B" });
  assert.equal(theirs.recentCandy[0].name, "Trick of Weakness");
  assert.deepEqual(theirs.trickNames, {}, "a rolled Trick is held, not yet on the monsters");
  assert.ok(!JSON.stringify(theirs).includes("Umbraeth Buff") && !JSON.stringify(theirs).includes("essenceLedger"));
  assert.ok(dm.state().essenceCards[madness].buff, "the DM has every card's text");
  assert.equal(one.state().essenceCards, undefined);
});

test("the dawn countdown: disclosed at the toll, counted from the hall's fight, signals once, the DM's corrections, dawn", async t => {
  const { s, dm, one, refused, cat, camp } = await night(t);
  const types = [...new Set(cat.monsters.map(m => m.essence).filter(Boolean))].sort();
  const hall = cat.maps.find(m => m.name === "00 Start").url;
  for (const type of types.slice(0, 5)) await s.dm({ type: "essenceAdd", essence: type, status: "bottled", holder: "hero-a" });
  await s.dm({ type: "essenceAdd", essence: types[6], status: "absorbed", holder: "hero-b" });
  await refused({ type: "dawnStep", by: 1 }, "Fifth Toll");
  const sheetsBefore = JSON.stringify(dm.state().sheets.map(({ id, hp, hpMax, death }) => ({ id, hp, hpMax, death })));
  await s.dm({ type: "fifthToll" });
  await until("summoned", () => camp().finale && camp().finale.stage === "summoned");
  await s.sync(one); // the player's screen is another connection: everything sent so far has reached it before its chat is read
  assert.ok(one.said("⏳ 12 final rounds until dawn at 6:00 AM: each completed round costs the mansion 30 minutes. Defeat the villain before dawn."));
  assert.equal(JSON.stringify(dm.state().sheets.map(({ id, hp, hpMax, death }) => ({ id, hp, hpMax, death }))), sheetsBefore, "midnight restores nothing");
  assert.ok(camp().essenceLedger.some(e => e.status === "absorbed"), "absorbed powers stay as they were");
  await until("players see the countdown", () => one.state().campaign.finale && one.state().campaign.finale.dawn && one.state().campaign.finale.dawn.time === "12:00 AM");
  await s.dm({ type: "initRoll", map: hall });
  await until("the fight", () => dm.state().init[hall] && dm.state().init[hall].round === 1);
  const toRound = async r => { while (dm.state().init[hall].round < r) { const before = JSON.stringify(dm.state().init[hall]); await s.dm({ type: "initNext", map: hall }); await until("next", () => JSON.stringify(dm.state().init[hall]) !== before); } };
  await toRound(3);
  await until("two rounds completed", () => camp().finale.dawn === 2);
  await s.sync(one);
  assert.ok(one.said("🕰 1:00 AM. The candles in the hall flicker."));
  await s.dm({ type: "initPrev", map: hall }); await s.dm({ type: "initNext", map: hall });
  await s.dm({ type: "dawnStep", by: -1 });
  await until("taken back", () => camp().finale.dawn === 1);
  await toRound(4);
  await until("counted again from the tracker", () => camp().finale.dawn === 3);
  await s.sync(one);
  assert.equal([...one.hello.state.chat, ...one.messages.filter(m => m.type === "chat").map(m => m.entry)].filter(e => e.text === "🕰 1:00 AM. The candles in the hall flicker.").length, 1, "a signal is told once");
  for (let i = 0; i < 8; i++) await s.dm({ type: "dawnStep", by: 1 });
  await until("eleven rounds", () => camp().finale.dawn === 11);
  await s.sync(one);
  assert.ok(one.said("🕰 5:30 AM. The final round begins: defeat the villain before dawn."));
  assert.equal(camp().finale.stage, "summoned", "the last round is still to fight");
  // the villain down in round 12 stops the countdown; up again, the round's end brings dawn
  const boss = dm.state().tokens.find(k => k.kind === "villain");
  await s.dm({ type: "update", id: boss.id, hp: 0 });
  await refused({ type: "dawnStep", by: 1 }, "victory");
  await s.dm({ type: "update", id: boss.id, hp: boss.hpMax });
  await s.dm({ type: "dawnStep", by: 1 });
  await until("dawn", () => camp().finale.stage === "dawn");
  await s.sync(one);
  assert.ok(one.said("🌄 6:00 AM. Dawn breaks with the villain still standing. The souls of the mansion stay trapped."));
  await until("players are told", () => one.state().campaign.finale.stage === "dawn");
  await refused({ type: "campaignEnd", outcome: "victory" }, "over");
  await refused({ type: "dawnStep", by: -1 }, "over");
});

test("the DM's lair counterplay: steps for this visit, in order, never sent to players, cleared by a reset", async t => {
  const { s, dm, one, refused, cat } = await night(t);
  const pitName = lairName("Demon Inferno Pit"), pit = cat.maps.find(m => m.name === pitName).url, other = cat.maps.find(m => m.name === lairName("Vampire Lair")).url;
  await until("the DM sees the box", () => dm.state().counterplay && dm.state().counterplay[pit]);
  assert.equal(dm.state().counterplay[other], undefined, "only the lairs the campaign defines");
  assert.deepEqual([dm.state().counterplay[pit].count, dm.state().counterplay[pit].of], [0, 3]);
  await refused({ type: "counterplay", map: pit, step: "last", on: true }, "first");
  await refused({ type: "counterplay", map: other, step: "x", on: true }, "no counterplay");
  for (const step of ["flame", "wrath", "ruin", "last"]) await s.dm({ type: "counterplay", map: pit, step, on: true });
  await until("complete", () => dm.state().counterplay[pit].complete);
  assert.ok(dm.said("🔒 " + pitName + ": Seal the Furnace complete. Fiery Aura and Lava Surge are suppressed."));
  assert.ok(!one.said("🔒 " + pitName + ": Seal the Furnace complete. Fiery Aura and Lava Surge are suppressed."), "the DM's alone");
  assert.equal(one.state().counterplay, undefined, "never sent to a player");
  const [status] = await s.action({ type: "counterplay", map: pit, step: "flame", on: false }, "Player One", "player");
  assert.ok(status >= 400, "a player cannot tick it");
  await s.dm({ type: "counterplayReset", map: pit });
  await until("reset", () => dm.state().counterplay[pit].count === 0);
  await s.dm({ type: "counterplay", map: pit, step: "flame", on: true });
  await s.dm({ type: "campaignReset", heroes: "keep" });
  await until("a new night", () => dm.state().counterplay[pit].count === 0);
});
