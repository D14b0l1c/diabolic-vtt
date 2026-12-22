// Run from repository root: node --test app/tests/candy-inventory.test.js
// Held Halloween candy on a server of its own with a copy of the shipped campaign: a rolled candy goes into the hero's
// inventory and does nothing until used; a player uses and gives only its own hero's candy (the DM anyone's); a hero hands
// candy only to a hero within 5 feet; the eater of a Treat gets its effect; a Trick crushed mid-fight waits for the next
// encounter; Candy of Restoration is fed to a hero at 0 hit points; and a saved game whose candy was applied at once loads.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { serve, sheet, until } = require("./darkness-kit.js");

const shipped = path.join(__dirname, "..", "..", "campaigns", "halloween-haunted-mansion");

async function night(t, state) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-candy-")), data = path.join(root, "data"), content = path.join(root, "campaign");
  fs.mkdirSync(data);
  fs.mkdirSync(path.join(content, "content"), { recursive: true });
  fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true });
  fs.copyFileSync(path.join(shipped, "content", "candy.json"), path.join(content, "content", "candy.json"));
  for (const f of fs.readdirSync(path.join(shipped, "Lairs", "images")).filter(f => /^00 Start/.test(f))) fs.copyFileSync(path.join(shipped, "Lairs", "images", f), path.join(content, "Lairs", "images", f));
  if (state) fs.writeFileSync(path.join(data, "state.json"), JSON.stringify(state));
  // the test server removes root once it has stopped (server-test-kit.js); removing it here, before that, raced its writes
  const s = await serve(t, { root, data, content });
  const dm = await s.screen("dm", "Test DM");
  return { s, dm, camp: () => dm.state().campaign };
}
const refusedWith = async (s, a, who, role, words) => {
  const [status, body] = await s.action(a, who, role);
  assert.ok(status >= 400 && new RegExp(words).test(body), a.type + " by " + who + ": " + status + " " + body);
};

test("held candy: inventory, own-hero permissions, 5 feet, the eater's effect, a Trick mid-fight, Restoration", async t => {
  const { s, dm, camp } = await night(t);
  await s.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-a", "Test Hero A", { hpMax: 20 }) });
  await s.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-b", "Test Hero B", { hp: 21, hpMax: 21 }) });
  const one = await s.screen("player", "Player One", "hero-a"), two = await s.screen("player", "Player Two", "hero-b");
  const mine = (screen, id) => (screen.state().campaign.heroes || {})[id];

  // rolled: held, no effect yet; the card data is sent as today
  await s.dm({ type: "candy", heroId: "hero-a", d4: 2, d20: 15 }); // Candy of Protection
  await until("player one holds it", () => (mine(one, "hero-a") || {}).held && mine(one, "hero-a").held.length === 1);
  const protection = mine(one, "hero-a").held[0];
  assert.deepEqual([protection.kind, protection.name], ["treat", "Candy of Protection"]);
  assert.deepEqual(mine(one, "hero-a").treats, {}, "held candy does nothing");
  assert.equal(one.state().campaign.recentCandy.length, 1, "the roll's card is still sent");
  assert.equal(mine(two, "hero-a"), undefined, "another player is not told what a hero holds");

  // only the hero's own player (or the DM) uses or gives it
  await refusedWith(s, { type: "candyUse", heroId: "hero-a", id: protection.id }, "Player Two", "player", "own hero");
  await refusedWith(s, { type: "candyGive", heroId: "hero-a", id: protection.id, to: "hero-b" }, "Player Two", "player", "own hero");
  await refusedWith(s, { type: "candyUse", heroId: "hero-b", id: protection.id }, "Player Two", "player", "not in that hero's inventory");

  // a hand-over is within 5 feet: far apart it is refused, side by side it goes
  await s.action({ type: "place", id: "hero-a" }, "Player One", "player");
  await s.action({ type: "place", id: "hero-b" }, "Player Two", "player");
  const tokenOf = id => dm.state().tokens.find(x => x.sheetId === id);
  await until("both heroes are on the map", () => tokenOf("hero-a") && tokenOf("hero-b"));
  await s.dm({ type: "move", id: tokenOf("hero-a").id, x: 0.1, y: 0.1 });
  await s.dm({ type: "move", id: tokenOf("hero-b").id, x: 0.9, y: 0.9 });
  await until("moved apart", () => tokenOf("hero-b").x === 0.9);
  await refusedWith(s, { type: "candyGive", heroId: "hero-a", id: protection.id, to: "hero-b" }, "Player One", "player", "not within 5 feet");
  await s.dm({ type: "move", id: tokenOf("hero-b").id, x: tokenOf("hero-a").x, y: tokenOf("hero-a").y });
  await until("side by side", () => tokenOf("hero-b").x === tokenOf("hero-a").x);
  assert.deepEqual(await s.action({ type: "candyGive", heroId: "hero-a", id: protection.id, to: "hero-b" }, "Player One", "player"), [204, ""]);
  await until("player two holds it", () => (mine(two, "hero-b") || {}).held && mine(two, "hero-b").held.length === 1);
  assert.deepEqual(mine(one, "hero-a").held, []);
  assert.ok(one.said("🍬 Test Hero A gives Candy of Protection to Test Hero B."), "the hand-over is told in the log");

  // the eater gets the effect, not the roller
  assert.deepEqual(await s.action({ type: "candyUse", heroId: "hero-b", id: protection.id }, "Player Two", "player"), [204, ""]);
  await until("hero B's Treat", () => mine(two, "hero-b").candy === 1);
  assert.deepEqual(mine(two, "hero-b").treats, { ac: 1 });
  assert.deepEqual(mine(one, "hero-a").treats, {});
  assert.ok(two.said("🍬 Test Hero B eats Candy of Protection: +1 AC."));
  await refusedWith(s, { type: "candyUse", heroId: "hero-b", id: protection.id }, "Player Two", "player", "already been eaten");

  // a Trick crushed mid-fight waits for the next encounter
  const hall = tokenOf("hero-a").map;
  await s.dm({ type: "candy", heroId: "hero-a", d4: 1, d20: 15 }); // Trick of the Wrapper
  await s.dm({ type: "initRoll", map: hall });
  await until("a numbered fight", () => dm.state().init[hall] && dm.state().init[hall].encounter === 1);
  const trick = await until("the Trick is held", () => camp().candyLog.find(r => r.kind === "trick"));
  assert.deepEqual(await s.action({ type: "candyUse", heroId: "hero-a", id: trick.id }, "Player One", "player"), [204, ""]);
  await until("crushed", () => one.state().campaign.trickNames && one.state().campaign.trickNames["Trick of the Wrapper"] === 1);
  assert.deepEqual(one.state().campaign.tricksWaiting, { "Trick of the Wrapper": 1 }, "not on the fight running now");
  assert.ok(one.said("🎃 Test Hero A crushes Trick of the Wrapper (bonus action): enchanted dust sinks into the mansion. It curses the monsters of later encounters, not this one."));
  assert.equal(camp().candyLog.find(r => r.id === trick.id).crushedIn, 1);
  assert.equal(one.state().init[hall].encounter, undefined, "players are not sent the count");
  await s.dm({ type: "initEnd", map: hall });
  await until("the fight is over", () => one.state().campaign.tricksWaiting === undefined);
  assert.deepEqual(one.state().campaign.tricks, { ac: -1 }, "on every monster of the next encounter");

  // Candy of Restoration: never eaten, fed to a hero at 0 hit points within 5 feet; back to full hit points
  await s.dm({ type: "candy", heroId: "hero-a", d4: 2, d20: 20 });
  const restore = await until("Restoration is held", () => camp().candyLog.find(r => r.restore));
  await refusedWith(s, { type: "candyUse", heroId: "hero-a", id: restore.id }, "Player One", "player", "0 hit points");
  await refusedWith(s, { type: "candyFeed", heroId: "hero-a", id: restore.id, to: "hero-b" }, "Player One", "player", "not at 0 hit points");
  await s.dm({ type: "sheetHp", id: "hero-b", mode: "damage", amount: 50 });
  await until("hero B is down", () => dm.state().sheets.find(x => x.id === "hero-b").hp <= 0);
  await refusedWith(s, { type: "candyFeed", heroId: "hero-a", id: restore.id, to: "hero-b" }, "Player Two", "player", "own hero");
  await refusedWith(s, { type: "candyUse", heroId: "hero-b", id: restore.id }, "Player Two", "player", "0 hit points and cannot act");
  assert.deepEqual(await s.action({ type: "candyFeed", heroId: "hero-a", id: restore.id, to: "hero-b" }, "Player One", "player"), [204, ""]);
  await until("hero B is back", () => dm.state().sheets.find(x => x.id === "hero-b").hp === 21);
  assert.ok(one.said("✨ Test Hero A feeds Candy of Restoration to Test Hero B: Test Hero B is back to full hit points."));
  assert.equal(camp().candyLog.find(r => r.id === restore.id).state, "used");

  // death: the Treats eaten are lost, held candy stays; the DM hands it on
  await s.dm({ type: "candy", heroId: "hero-b", d4: 2, d20: 1 });
  await s.dm({ type: "heroFell", heroId: "hero-b" });
  await until("hero B is dead", () => camp().fallen && camp().fallen["hero-b"]);
  const kept = camp().candyLog.find(r => r.state === "held" && r.holder === "hero-b");
  assert.ok(kept, "held candy stays with the dead hero");
  assert.deepEqual(camp().candyLog.filter(r => r.eater === "hero-b" && r.kind === "treat" && !r.restore).map(r => r.lost), [true]);
  await refusedWith(s, { type: "candyGive", heroId: "hero-b", id: kept.id, to: "hero-a" }, "Player Two", "player", "dead");
  await s.dm({ type: "candyGive", heroId: "hero-b", id: kept.id, to: "hero-a" });
  await until("hero A holds it", () => mine(one, "hero-a").held.some(r => r.id === kept.id));
});

test("a saved game whose candy was applied at once (no inventory) loads safely", async t => {
  const state = { campaign: { round: 2, trust: 0, essences: [], clues: [false, false, false, false, false], lockL: null, candyLog: [
    { id: "o1", heroId: "hero-a", source: "roll", kind: "treat", name: "Candy of Strength", stat: "str", delta: 1, d4: 2, d20: 1, at: 1 },
    { id: "o2", heroId: "hero-a", source: "roll", kind: "trick", name: "Trick of the Wrapper", stat: "ac", delta: -1, d4: 1, d20: 15, at: 2 }] },
    sheets: [sheet("hero-a", "Test Hero A", { owner: "Player One", hpMax: 20 })] };
  const { s, camp } = await night(t, state);
  assert.deepEqual(camp().candyLog.map(r => [r.id, r.state]), [["o1", "used"], ["o2", "used"]], "migrated as already used");
  const one = await s.screen("player", "Player One", "hero-a");
  const v = one.state().campaign;
  assert.deepEqual([v.heroes["hero-a"].treats, v.heroes["hero-a"].held, v.tricks], [{ str: 1 }, [], { ac: -1 }]);
  await s.dm({ type: "candy", heroId: "hero-a", d4: 2, d20: 3 });
  await until("a new roll is held", () => camp().candyLog.length === 3 && camp().candyLog[2].state === "held");
});
