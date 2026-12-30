// Run from repository root: node --test app/tests/improvised-actions-server.test.js
// "Try Something Cool" on a server of its own (docs/improvised-actions.md): a player's own words ruled on by the DM, the rulings
// that need nobody, the things on a map, what a turn has to pay, falls and pushes, a table without a DM, and what is kept.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { HALL, fixture, sheet } = require("./darkness-kit");
const { actionHeaders, closeDM, fetchTimed } = require("./server-test-kit");
const { savedNow } = require("./no-dm-kit");
const { diceEnv } = require("./seeded-dice");

const hero = extra => sheet("hero-00a", "Hero A", { level: 3, hp: 40, hpMax: 40, ac: 12, speed: 30, abil: { str: 16, dex: 14, con: 12, int: 10, wis: 10, cha: 14 }, skills: { Athletics: 1, Deception: 1 }, ...extra });
async function table(t, { die, extra, env } = {}) {
  const f = await fixture(t, { configuration: null, env: { ...(die ? diceEnv("improvised", { 20: die }) : {}), ...env } });
  await f.dm({ type: "sheet", owner: "Player One", sheet: hero(extra) });
  f.one = await f.screen("player", "Player One", "hero-00a");
  f.post = async (a, who = "Player One", screen = f.one, role = "player") => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, role, who), body: JSON.stringify({ who, role, connection: screen && screen.id, ...a }) }); const text = await r.text(); let out = {}; try { out = JSON.parse(text); } catch {} await f.sync(f.watcher, f.one); return { status: r.status, text, ...out }; };
  f.look = async (targetId, said) => (await f.post({ type: "improvLook", ...(targetId ? { targetId } : {}), ...(said ? { said } : {}) })).improv;
  f.choice = async (name, targetId) => (await f.look(targetId)).choices.find(c => c.name === name);
  f.do = async (name, targetId) => { const c = await f.choice(name, targetId); assert.ok(c, name + " is on the list"); return f.post({ type: "improvDo", key: c.key, targetId }); };
  f.thing = async thing => (await (await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "dm", "Test DM"), body: JSON.stringify({ who: "Test DM", role: "dm", type: "improvSet", map: HALL, thing }) })).json()).thing;
  f.monster = async (x, y, extra = {}) => { await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x, y, hpMax: 100, ...extra }); await f.sync(f.watcher, f.one); return f.watcher.state().tokens.filter(k => k.name === (extra.name || "Grumble")).at(-1); };
  f.at = id => f.watcher.state().tokens.find(k => k.id === id);
  f.it = () => f.watcher.state().init[HALL];
  f.fight = async () => {
    await f.dm({ type: "initRoll", map: HALL }); await f.sync(f.watcher, f.one);
    if (f.it().waiting) await f.post({ type: "initMine", sheetId: "hero-00a" });
    const id = f.token("Hero A").id; for (let i = 0; i < 8 && f.it().order[f.it().turn].tokenId !== id; i++) { await f.dm({ type: "initNext", map: HALL }); await f.sync(f.watcher); }
    assert.equal(f.it().order[f.it().turn].tokenId, id);
  };
  f.mine = async () => { await f.dm({ type: "initNext", map: HALL }); await f.sync(f.watcher); const id = f.token("Hero A").id; for (let i = 0; i < 8 && f.it().order[f.it().turn].tokenId !== id; i++) { await f.dm({ type: "initNext", map: HALL }); await f.sync(f.watcher); } };
  f.told = () => [...f.watcher.hello.state.chat, ...f.watcher.messages.filter(m => m.type === "chat").map(m => m.entry)];
  f.view = async (map = HALL) => (await fetchTimed(f.base + "/api/improvised?map=" + encodeURIComponent(map), { headers: await actionHeaders(f.base, "dm", "Test DM") })).json();
  await f.sync(f.watcher, f.one);
  return f;
}

test("a player's own words go to the DM, whose ruling is carried out once, paid for and written down", async t => {
  const f = await table(t, { die: 15 }), m = await f.monster(0.275, 0.525);
  await f.fight();
  const asked = await f.post({ type: "improvAsk", said: "I negotiate with its shadow", targetId: m.id });
  assert.equal(asked.message, "The DM has been asked.");
  assert.equal(asked.improv.asks[0].status, "open");
  assert.match((await f.post({ type: "improvDo", askId: asked.improv.asks[0].id })).message, /has not answered/);
  const ask = f.watcher.state().improv.asks[0];
  assert.equal(ask.hero, "Hero A"); assert.equal(ask.target, "Grumble"); assert.equal(ask.propose.kind, "check"); assert.equal(ask.propose.dc, "medium");
  assert.equal(f.one.state().improv.asks[0].status, "open", "a player is told that it is waiting, and nothing of the proposal");
  assert.equal(f.one.state().improv.asks[0].propose, undefined);
  // a player cannot rule
  assert.equal((await f.post({ type: "improvRule", id: ask.id, answer: "yes" })).status, 403);
  await f.dm({ type: "improvRule", id: ask.id, answer: "yes", ruling: { name: "Talk to its shadow", kind: "check", skill: "Deception", dc: 14, cost: "bonus", target: "creature", range: 30, success: [{ do: "shaky" }, { do: "damage", dice: "2d6", type: "psychic", to: "target" }], failure: [{ do: "tell", text: "The shadow yawns." }], repeat: "once" } });
  await f.sync(f.watcher, f.one);
  const ruled = (await f.look(m.id)).asks[0];
  assert.equal(ruled.status, "ruled"); assert.equal(ruled.ruling.roll, "Deception, DC 14"); assert.equal(ruled.ruling.cost, "1 bonus action"); assert.equal(ruled.off, undefined);
  const done = await f.post({ type: "improvDo", askId: ask.id });
  assert.match(done.message, /It works! The Grumble is thrown off/i);
  assert.ok(f.at(m.id).hp < 100, "it is hurt");
  const o = f.it().order[f.it().turn]; assert.equal(o.did.bonus !== undefined, true); assert.equal(o.did.action, undefined, "only the bonus action is gone");
  assert.equal(f.it().order.find(x => x.tokenId === m.id).shaken, true);
  assert.match((await f.post({ type: "improvDo", askId: ask.id })).message, /not open any more/, "one ruling, one try");
  assert.ok(f.told().some(e => e.label === "Hero A: Talk to its shadow (Deception, DC 14)" && e.roll), "the ruling and the roll are in the log");
  const log = (await f.view()).log[0]; assert.equal(log.won, true); assert.equal(log.by, "DM"); assert.equal(log.said, "I negotiate with its shadow"); assert.ok(log.roll >= 14);
});

test("the DM says no, or keeps a ruling for everybody", async t => {
  const f = await table(t, { die: 2 }), m = await f.monster(0.275, 0.525);
  await f.post({ type: "improvAsk", said: "I cut off its head", targetId: m.id });
  const a = f.watcher.state().improv.asks[0]; assert.match(a.warn, /instant kill/);
  await f.dm({ type: "improvRule", id: a.id, answer: "no", note: "It is far too big." }); await f.sync(f.watcher, f.one);
  const said = (await f.look(m.id)).asks[0]; assert.equal(said.status, "no"); assert.equal(said.note, "It is far too big.");
  await f.post({ type: "improvDrop", id: a.id }); assert.equal((await f.look()).asks.length, 0);
  await f.post({ type: "improvAsk", said: "I balance on one leg" });
  const b = f.watcher.state().improv.asks[0]; assert.equal(b.propose.target, "self"); assert.equal(b.propose.skill, "Acrobatics");
  await f.dm({ type: "improvRule", id: b.id, answer: "yes", keep: true, ruling: { ...b.propose, name: "Stand on one leg", repeat: "repeat" } }); await f.sync(f.watcher, f.one);
  assert.ok(await f.choice("Stand on one leg"), "every hero can choose it now"); await f.fight();
  assert.match((await f.do("Stand on one leg")).message, /does not work/);
});

test("pushing, tricking and throwing need no ruling and cost what the rules say", async t => {
  const f = await table(t, { die: 10 }), m = await f.monster(0.275, 0.525);
  // outside a fight a push starts one
  assert.match((await f.do("Push it back", m.id)).message, /Roll initiative/);
  assert.equal(f.at(m.id).x, 0.275);
  await f.fight();
  assert.equal((await f.choice("Push it back", m.id)).cost, "1 attack");
  assert.match((await f.do("Push it back", m.id)).message, /pushed 5 feet back/);
  assert.ok(Math.abs(f.at(m.id).x - 0.325) < 1e-6);
  assert.match((await f.choice("Push it back", m.id)).off, /already did your big thing/, "one attack a turn at level 3");
  assert.match((await f.choice("Distract it", m.id)).off, /already did your big thing/);
  await f.mine();
  assert.match((await f.do("Distract it", m.id)).message, /thrown off/);
  assert.equal((await f.choice("Swing from the chandelier", m.id)), undefined, "nothing hangs here");
  const big = await f.monster(0.225, 0.575, { name: "Giant", size: 3 }); await f.mine();
  assert.match((await f.choice("Push it back", big.id)).off, /too big/);
});

test("things on a map: a swing, a brazier once, a drop, a gap by the jumping rules", async t => {
  const f = await table(t, { die: 18 });
  await f.move("Hero A", 0.225, 0.525); const swing = await f.thing({ kind: "swing", name: "Big chandelier", x: 0.275, y: 0.525, to: { x: 0.475, y: 0.525 }, feet: 25 });
  assert.equal(swing.id, "big-chandelier");
  const fire = await f.thing({ kind: "fire", name: "Brazier", x: 0.475, y: 0.475 });
  await f.thing({ kind: "fire", name: "Secret fire", x: 0.225, y: 0.475, hidden: true });
  const m = await f.monster(0.525, 0.475);
  await f.fight();
  let v = await f.look();
  assert.ok(!v.choices.some(c => /secret fire/i.test(c.name)), "what only the DM knows is not offered"); assert.ok(!f.one.raw.includes("Secret fire"));
  assert.match(v.choices.find(c => c.name === "Knock over the brazier").off, /Move 20 ft closer to the Brazier first/);
  assert.equal((await f.look(null, "I want to swing on the chandelier")).matched[0], "thing:big-chandelier:swing");
  // the swing costs the action and its 25 feet
  assert.match((await f.do("Swing from the big chandelier")).message, /It works!/);
  assert.ok(Math.abs(f.token("Hero A").x - 0.475) < 1e-6);
  await f.mine();
  const before = f.at(m.id).hp ?? 100, c = await f.choice("Knock over the brazier"); assert.deepEqual(c.hits, ["Grumble"]);
  assert.match((await f.do("Knock over the brazier")).message, /fire damage/);
  assert.ok(f.at(m.id).hp < before);
  await f.mine();
  assert.match((await f.choice("Knock over the brazier")).off, /is knocked over/);
  await f.dm({ type: "improvSet", map: HALL, reset: fire.id }); assert.equal((await f.choice("Knock over the brazier")).off, undefined);
  // over the railing: the creature falls where the DM said, 20 feet
  await f.thing({ kind: "ledge", name: "Railing", x: 0.525, y: 0.425, feet: 20, to: { x: 0.725, y: 0.225 } });
  const hp = f.at(m.id).hp; await f.do("Push it over the railing", m.id);
  assert.ok(Math.abs(f.at(m.id).x - 0.725) < 1e-6); assert.ok(f.at(m.id).hp < hp); assert.ok(f.at(m.id).conds.includes("prone"));
});

test("a leap within the hero's jump needs no roll; a wider one is a check, and a fall when it fails", async t => {
  const f = await table(t, { die: 2 });
  await f.thing({ kind: "gap", name: "Stream", x: 0.275, y: 0.525, feet: 10 });
  assert.match((await f.choice("Leap the stream")).roll, /No roll: you can leap 16 feet/);
  assert.match((await f.do("Leap the stream")).message, /clears the 10 feet/); assert.ok(Math.abs(f.token("Hero A").x - 0.375) < 1e-6);
  await f.move("Hero A", 0.225, 0.525);
  await f.thing({ kind: "gap", name: "Chasm", x: 0.225, y: 0.575, feet: 20, drop: 30 });
  assert.equal((await f.choice("Leap the chasm")).roll, "Athletics, DC 14");
  await f.do("Leap the chasm");
  const sh = () => f.watcher.state().sheets.find(s => s.id === "hero-00a");
  // (a hero who falls may be asked whether to tumble first)
  const p = f.one.state().fightAsk && f.one.state().fightAsk.defend; if (p) await f.post({ type: "fightDefend", id: p.id, key: "take" });
  assert.ok(sh().hp < 40, "it hurt"); assert.ok(Math.abs(f.token("Hero A").y - 0.575) < 1e-6);
  await f.thing({ kind: "gap", name: "Sea", x: 0.225, y: 0.625, feet: 60 }); assert.match((await f.choice("Leap the sea")).off, /too wide to jump/);
});

test("the DM's settings: every ruling asked for, words off, all of it off", async t => {
  const f = await table(t, { die: 15 }), m = await f.monster(0.275, 0.525); await f.fight();
  await f.dm({ type: "improvSet", settings: { approval: "always" } });
  assert.equal((await f.do("Distract it", m.id)).message, "The DM has been asked.");
  const a = f.watcher.state().improv.asks[0]; assert.equal(a.propose.name, "Distract it");
  await f.dm({ type: "improvRule", id: a.id, answer: "yes" }); await f.sync(f.watcher, f.one);
  assert.match((await f.post({ type: "improvDo", askId: a.id })).message, /thrown off|not work/);
  await f.dm({ type: "improvSet", settings: { freeText: false } });
  assert.match((await f.post({ type: "improvAsk", said: "I sing a song" })).message, /Choose one/);
  await f.dm({ type: "improvSet", settings: { on: false } });
  assert.equal((await f.look()).on, false); assert.match((await f.post({ type: "improvDo", key: "built:distract", targetId: m.id })).message, /switched this off/);
  // a player can change none of it, and cannot read the DM's list
  assert.equal((await f.post({ type: "improvSet", settings: { on: true } })).status, 403);
  assert.equal((await fetchTimed(f.base + "/api/improvised", { headers: await actionHeaders(f.base, "player", "Player One") })).status, 403);
});

test("with no DM the rules decide: words nobody has a ruling for stay open, and everything is kept over a restart", async t => {
  const f = await table(t, { die: 15 }), m = await f.monster(0.275, 0.525); await f.thing({ kind: "noise", name: "Gong", x: 0.225, y: 0.575 }); await f.fight();
  await f.dm({ type: "improvSet", action: { name: "Snow in the collar", kind: "check", skill: "Sleight of Hand", dc: "easy", cost: "bonus", target: "creature", range: 5, success: [{ do: "opening" }], repeat: "once" } });
  await f.sync(f.watcher, f.one);
  f.watcher.res.destroy(); await closeDM(f.base);
  const alone = async a => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: f.one.id, ...a }) }); return r.status === 200 ? r.json() : {}; };
  // the server notices that the DM's screen is gone a moment after it closes: asked again until it has, for at most five seconds
  let v; for (let i = 0; i < 50; i++) { await new Promise(r => setTimeout(r, 100)); v = (await alone({ type: "improvLook", targetId: m.id })).improv; if (v.dm === false) break; }
  assert.equal(v.dm, false);
  const none = await alone({ type: "improvAsk", said: "I negotiate with its shadow", targetId: m.id });
  assert.match(none.message, /No DM is at the table/); assert.equal(none.improv.asks[0].status, "open"); assert.equal(none.improv.matched.length, 0);
  const some = await alone({ type: "improvLook", said: "I bang the gong", targetId: m.id }); assert.equal(some.improv.matched[0], "thing:gong:distract");
  assert.match((await alone({ type: "improvDo", key: "own:snow-in-the-collar", targetId: m.id })).message, /has advantage/);
  assert.match((await alone({ type: "improvDo", key: "own:snow-in-the-collar", targetId: m.id })).message, /done already/);
  const kept = await savedNow(f.base, f.file);
  assert.equal(kept.improv.used["own:snow-in-the-collar"], 1); assert.equal(kept.improv.asks.length, 1); assert.equal(kept.improv.log.length, 1); assert.equal(kept.improv.things[HALL][0].name, "Gong");
  await f.stop(); await f.start(); f.watcher = await f.screen("dm", "Test DM"); f.one = await f.screen("player", "Player One", "hero-00a"); await f.sync(f.watcher, f.one);
  assert.match((await f.choice("Snow in the collar", m.id)).off, /done already/); assert.equal((await f.view()).things[0].name, "Gong"); assert.equal(f.watcher.state().improv.asks[0].said, "I negotiate with its shadow");
});

test("a tie changes nothing, a near miss half works only where the DM wants it, and a net, a crate and oil do what they say", async t => {
  const f = await table(t, { die: 10 }), m = await f.monster(0.275, 0.525); await f.fight();
  const ruling = { name: "Vault it", kind: "check", skill: "Acrobatics", target: "creature", range: 5, dc: 14, success: [{ do: "opening" }], failure: [{ do: "tell", text: "Not quite." }], partial: { within: 4, effects: [{ do: "shaky" }] }, repeat: "repeat" };
  await f.dm({ type: "improvSet", action: ruling }); // 10 and 2 for Dexterity: two short of 14
  assert.match((await f.do("Vault it", m.id)).message, /does not work\. Not quite/); await f.mine();
  await f.dm({ type: "improvSet", settings: { nearMiss: true } });
  const near = await f.do("Vault it", m.id); assert.match(near.message, /It half works\. The Grumble is thrown off/i); assert.equal(near.half, true); await f.mine();
  // both roll 10 and add nothing: the contest is a tie
  await f.dm({ type: "improvSet", action: { ...ruling, name: "Stare it down", kind: "contest", skill: "", ability: "wis", vs: ["Insight"], partial: undefined } });
  const tie = await f.do("Stare it down", m.id), log = (await f.view()).log[0]; assert.equal(log.roll, log.against); assert.equal(log.won, false); assert.match(tie.message, /does not work/); await f.mine();
  await f.thing({ kind: "net", name: "Curtain", x: 0.275, y: 0.575, dc: 30 }); await f.do("Throw the curtain over it", m.id);
  assert.ok(f.at(m.id).conds.includes("blinded")); assert.match((await f.choice("Throw the curtain over it", m.id)).off, /pulled down/); await f.mine();
  await f.thing({ kind: "overhead", name: "Crate", x: 0.225, y: 0.575, dc: 5, saveDc: 30 }); const hp = f.at(m.id).hp ?? 100, own = f.watcher.state().sheets[0].hp;
  await f.do("Bring down the crate"); assert.ok(f.at(m.id).hp < hp, "it was under it"); assert.equal(f.watcher.state().sheets[0].hp, own, "who brings it down is not"); await f.mine();
  await f.thing({ kind: "slippery", name: "Constructor", x: 0.275, y: 0.475, dc: 5, saveDc: 30 }); await f.do("Make them slip on the constructor"); assert.ok(f.at(m.id).conds.includes("prone"), "a thing may be called anything");
});

test("the DM reads how strong a ruling is beside the hero's own attack; a player is told nothing of it", async t => {
  const f = await table(t, { extra: { cls: "Fighter", level: 5, attacks: [{ name: "Dagger", hit: "+6", dmg: "1d4+3 piercing" }, { name: "Longsword", hit: "+6", dmg: "1d8+3 slashing" }, { name: "Fireball", hit: "", dmg: "DC 15 dex 8d6 fire" }] } }), m = await f.monster(0.275, 0.525);
  await f.post({ type: "improvAsk", said: "I yank the rug from under it", targetId: m.id });
  const { yard } = f.watcher.state().improv.asks[0]; assert.equal(yard.hero.name, "Hero A"); assert.deepEqual(yard.hero.attack, { name: "Longsword", hit: 6, dice: "1d8+3", type: "slashing", count: 2 });
  assert.ok(yard.foe.ac > 5); assert.ok(Number.isFinite(yard.foe.skills.Athletics)); assert.ok(!JSON.stringify(f.one.messages).includes('"yard"'));
  const v = await f.view(); assert.deepEqual(v.yard.heroes.map(x => x.name).sort(), ["Hero A", "Hero B"]); assert.equal(v.yard.foe.name, "Grumble");
});

test("a player cannot pick what hurts another hero; when the DM rules it, that hero's sheet takes the damage", async t => {
  const f = await table(t, { die: 15 }), other = f.token("Hero B"), hp = () => f.watcher.state().sheets.find(s => s.name === "Hero B").hp, full = hp();
  await f.dm({ type: "move", id: other.id, x: 0.275, y: 0.525 }); await f.dm({ type: "move", id: f.token("Hero A").id, x: 0.225, y: 0.525 }); await f.sync(f.watcher, f.one);
  const m = await f.monster(0.225, 0.575); await f.fight(); const foes = (await f.look(m.id)).choices, thrown = foes.find(c => c.name === "Throw what is at hand"); assert.ok(thrown, "at a monster it is offered");
  const names = (await f.look(other.id)).choices.map(c => c.name); assert.ok(!names.includes("Throw what is at hand")); assert.ok(names.includes("Push it back"), names.join());
  assert.match((await f.post({ type: "improvDo", key: thrown.key, targetId: other.id })).message, /cannot do that now/); assert.equal(hp(), full);
  await f.post({ type: "improvAsk", said: "I throw a mug at my friend's head", targetId: other.id }); const ask = f.watcher.state().improv.asks[0];
  await f.dm({ type: "improvRule", id: ask.id, answer: "yes", ruling: { name: "Throw a mug", kind: "attack", ability: "str", trained: true, cost: "action", target: "creature", range: 20, success: [{ do: "damage", dice: "1d4", type: "bludgeoning", to: "target" }] } }); await f.sync(f.watcher, f.one);
  const done = await f.post({ type: "improvDo", askId: ask.id }), hurt = Number((/for (\d+) damage/.exec(done.message) || [])[1]);
  assert.ok(hurt > 0, done.message); assert.equal(hp(), full - hurt, done.message); assert.equal(f.at(other.id).hpMax, other.hpMax, "nothing of a monster is written on the hero's token");
});

test("a ruling about a thing is not carried out where the thing is not", async t => {
  const f = await table(t, { die: 18 }), { OTHER } = require("./darkness-kit");
  await f.move("Hero A", 0.225, 0.525); await f.thing({ kind: "fire", name: "Brazier", x: 0.275, y: 0.525 });
  const m = await f.monster(0.325, 0.525); await f.fight();
  await f.dm({ type: "improvSet", settings: { approval: "always" } });
  assert.equal((await f.do("Knock over the brazier")).message, "The DM has been asked.");
  const ask = f.watcher.state().improv.asks[0]; assert.equal(ask.thing, "Brazier");
  await f.dm({ type: "improvRule", id: ask.id, answer: "yes" });
  // the hero walks off to another map with the DM's yes in hand
  await f.dm({ type: "room", id: "hero-00a", url: OTHER }); await f.sync(f.watcher, f.one);
  const away = await f.post({ type: "improvDo", askId: ask.id });
  assert.equal(away.message, "It is not here any more."); assert.equal(away.improv.asks[0].off, "It is not here any more.");
  assert.equal(f.watcher.state().improv.asks.length, 1, "the ruling is kept for when the hero is back");
  assert.ok(!f.told().some(e => /Knock over the brazier\. It works/.test(e.text || "")), "nothing was knocked over in the other room");
  // and the DM takes the brazier away: the ruling has nothing to be done with
  await f.dm({ type: "room", id: "hero-00a", url: HALL }); await f.move("Hero A", 0.225, 0.525);
  await f.dm({ type: "improvSet", map: HALL, removeThing: "brazier" }); await f.sync(f.watcher, f.one);
  assert.equal((await f.post({ type: "improvDo", askId: ask.id })).message, "It is not here any more.");
  assert.equal(f.at(m.id).hp, 100);
});
