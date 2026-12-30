// Who may do what through POST /api/action and the DM's own routes: the server decides from the sender's event-stream connection
// (the x-connection header, the id each screen is told in its hello), never from the role and who in the body.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { server, fetchTimed: fetch } = require("./server-test-kit.js");
const { DM, HALL, sheet, until, fixture } = require("./darkness-kit.js");

// an action sent the way a screen sends it: from a connection, with whatever role and who the body claims
const post = async (f, a, connection, extra = {}) => {
  const r = await fetch(f.base + "/api/action", { method: "POST", headers: { "Content-Type": "application/json", ...(connection ? { "x-connection": connection } : {}) }, body: JSON.stringify(a), ...extra });
  return [r.status, r.headers.get("content-type"), await r.text()];
};
const DM_REQUIRED = [403, "application/json", JSON.stringify({ error: { code: "DM_REQUIRED", message: "Only the DM can do that." } })];
const backups = f => fs.readdirSync(f.data).filter(n => n.startsWith("state-before-reset-"));

test("a player's screen cannot reset the campaign, kick or end initiative by claiming to be the DM", async t => {
  const f = await fixture(t);
  await f.dm({ type: "campaign", trust: 3 });
  await f.dm({ type: "initRoll", map: HALL });
  const { one } = await f.players();
  const before = await f.saved();
  for (const a of [{ type: "campaignReset" }, { type: "kick", name: "Player Two" }, { type: "initEnd", map: HALL }, { type: "map", url: HALL },
    { type: "partyLoot", op: "add", name: "Crown", shown: true }, { type: "partyCoins", op: "add", coins: { gp: 5 }, shown: true }, { type: "partySplit", heroes: ["hero-00a"] }, { type: "partyXp", heroes: ["hero-00a"], xp: 300 },
    { type: "sessionNote", op: "add", date: "2026-03-01", text: "Mine" }, { type: "goalShow", event: "goal-a" }])
    assert.deepEqual(await post(f, { ...a, role: "dm", who: "Test DM" }, one.id), DM_REQUIRED, a.type);
  const after = await f.saved();
  assert.equal(after.campaign.trust, 3);
  assert.ok(after.init[HALL]);
  assert.deepEqual(after.chat, before.chat);
  assert.ok(!after.party, "nothing was put in the party's list");
  assert.deepEqual(backups(f), []);
  // and the DM's own screen still can
  assert.deepEqual((await post(f, { type: "campaignReset" }, f.watcher.id)).slice(0, 1), [204]);
  await until("the campaign is reset", () => f.watcher.said("🕰 A new night begins. The Grandfather Clock reads 7:00 PM."));
  assert.equal(backups(f).length, 1);
  assert.equal((await f.saved()).campaign.trust, 0);
});

test("an unknown or closed connection, or none, is a player", async t => {
  const f = await fixture(t);
  await f.dm({ type: "campaign", trust: 2 });
  assert.deepEqual(await post(f, { type: "campaign", trust: 9, role: "dm", who: "Test DM" }, "no-such-connection"), DM_REQUIRED);
  assert.deepEqual(await post(f, { type: "campaign", trust: 9, role: "dm", who: "Test DM" }), DM_REQUIRED);
  // a DM screen that has gone: its id no longer counts
  const gone = await f.screen("dm", "Test DM");
  await f.close(f.streams.at(-1));
  let answer;
  for (let i = 0; i < 100; i++) { // the server notices the closed stream a moment later
    answer = await post(f, { type: "campaign", trust: 9, role: "dm", who: "Test DM" }, gone.id);
    if (answer[0] !== 204) break;
    await f.dm({ type: "campaign", trust: 2 });
    await new Promise(r => setTimeout(r, 20));
  }
  assert.deepEqual(answer, DM_REQUIRED);
  assert.equal((await f.saved()).campaign.trust, 2);
  // what any player may do still works without a connection, under the name in the body
  assert.deepEqual((await post(f, { type: "chat", text: "hello", who: "Player One" })).slice(0, 1), [204]);
  await until("the line arrives", () => f.watcher.said("hello"));
});

test("who comes from the connection: a player cannot move another player's companion by naming its owner", async t => {
  const f = await fixture(t);
  await f.dm({ type: "sheet", sheet: sheet("wolf-001", "Wolf", { role: "npc", companionOf: "hero-00a" }) });
  await f.dm({ type: "add", name: "Wolf", kind: "npc", sheetId: "wolf-001", map: HALL, x: 0.2, y: 0.2, url: "" });
  await f.sync(f.watcher);
  const { one, two } = await f.players();
  const wolf = () => f.token("Wolf");
  const at = { x: wolf().x, y: wolf().y };
  await post(f, { type: "move", id: wolf().id, x: 0.3, y: 0.2, who: "Player One", role: "player" }, two.id);
  await f.sync(f.watcher);
  assert.deepEqual({ x: wolf().x, y: wolf().y }, at);
  // the chat line is said under the connection's name, whatever the body says
  await post(f, { type: "chat", text: "it was me", who: "Player One" }, two.id);
  await until("the line arrives", () => f.watcher.said("it was me"));
  const line = f.watcher.messages.filter(m => m.type === "chat").map(m => m.entry).find(e => e.text === "it was me");
  assert.equal(line.who, "Player Two");
  // its own player moves it
  await post(f, { type: "move", id: wolf().id, x: 0.3, y: 0.2, who: "Player Two", role: "player" }, one.id);
  await until("the wolf moves", () => wolf().x !== at.x);
});

test("a player removes a player token only; the DM's tokens are refused in words", async t => {
  const f = await fixture(t);
  await f.dm({ type: "add", name: "Ghoul", kind: "monster", map: HALL, x: 0.3, y: 0.3, hpMax: 10, url: "" });
  await f.sync(f.watcher);
  const { one } = await f.players();
  assert.deepEqual(await post(f, { type: "remove", id: f.token("Ghoul").id, role: "player", who: "Player One" }, one.id), DM_REQUIRED);
  await f.sync(f.watcher);
  assert.ok(f.token("Ghoul"));
  assert.deepEqual((await post(f, { type: "remove", id: f.token("Ghoul").id }, f.watcher.id)).slice(0, 1), [204]);
  await until("the ghoul is gone", () => !f.token("Ghoul"));
});

test("a DM route refuses x-role dm with the DM's name from a player's connection", async t => {
  const f = await fixture(t);
  const { one } = await f.players();
  const ask = headers => fetch(f.base + "/api/map-setups/status", { headers });
  const spoofed = await ask({ ...DM, "x-connection": one.id });
  assert.equal(spoofed.status, 403);
  assert.equal(await spoofed.text(), JSON.stringify({ error: { code: "DM_REQUIRED", message: "DM connection required" } }));
  assert.equal((await ask({ "x-connection": "no-such-connection" })).status, 403);
  assert.equal((await ask({ "x-connection": f.watcher.id })).status, 200);
  // a page loaded before the update sends no connection: the DM's name still counts, for one release
  assert.equal((await ask(DM)).status, 200);
});

// A server of its own started with DM_PASSPHRASE set: a screen that asks to be the DM without it is connected as a player.
async function guarded(t, passphrase) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-dmkey-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data); fs.mkdirSync(content);
  const s = server(t, { root, data, content });
  s.data = data;
  const was = process.env.DM_PASSPHRASE;
  process.env.DM_PASSPHRASE = passphrase;
  try { await s.start(); } finally { if (was === undefined) delete process.env.DM_PASSPHRASE; else process.env.DM_PASSPHRASE = was; }
  // the hello a screen is sent; headers go with the request (EventSource in a page cannot send any, a program can)
  s.hello = async (query, headers = {}) => {
    const ac = new AbortController(), r = await fetch(s.base + "/api/events?" + query, { headers, signal: ac.signal });
    const reader = r.body.getReader(), decoder = new TextDecoder();
    let rest = "";
    for (;;) {
      const { value, done } = await reader.read(); if (done) throw Error("The stream ended before its hello.");
      rest += decoder.decode(value, { stream: true });
      const m = rest.match(/^data: (.*)\n\n/);
      if (m) { const hello = JSON.parse(m[1]); t.after(() => ac.abort()); return hello; }
    }
  };
  return s;
}

test("with DM_PASSPHRASE set, the DM is only the screen that gives it", async t => {
  const s = await guarded(t, "lantern and key");
  const plain = await s.hello("role=dm&name=Test%20DM");
  assert.equal(plain.you.dm, false);
  assert.ok(!("doors" in plain.catalog), "a player's catalog");
  const wrong = await s.hello("role=dm&name=Test%20DM&key=lantern");
  assert.equal(wrong.you.dm, false);
  const right = await s.hello("role=dm&name=Test%20DM&key=" + encodeURIComponent("lantern and key"));
  assert.equal(right.you.dm, true);
  assert.equal((await s.hello("role=dm&name=Test%20DM", { "x-dm-key": "lantern and key" })).you.dm, true);
  assert.ok("doors" in right.catalog, "the DM's catalog");
  assert.ok(!JSON.stringify([plain, wrong, right]).includes("lantern and key"), "the passphrase is never sent to a screen");
  // the screen that did not give it is refused the DM's actions
  const r = await fetch(s.base + "/api/action", { method: "POST", headers: { "x-connection": plain.you.connection }, body: JSON.stringify({ type: "campaignReset", role: "dm" }) });
  assert.equal(r.status, 403);
  assert.equal((await fetch(s.base + "/api/action", { method: "POST", headers: { "x-connection": right.you.connection }, body: JSON.stringify({ type: "campaign", trust: 1 }) })).status, 204);
  // and it is never written into the saved game
  const saved = await until("the game is saved", () => fs.existsSync(path.join(s.data, "state.json")) && fs.readFileSync(path.join(s.data, "state.json"), "utf8"));
  assert.ok(!saved.includes("lantern"));
});

test("without DM_PASSPHRASE, asking to be the DM is enough, as before", async t => {
  const f = await fixture(t);
  assert.equal(f.watcher.hello.you.dm, true);
  assert.ok("doors" in f.watcher.hello.catalog);
});

test("a player deletes only a sheet of their own; another's is refused, and the DM deletes any", async t => {
  const f = await fixture(t);
  const { one } = await f.players();
  const sheets = async () => (await f.saved()).sheets.map(s => s.id).sort();
  assert.deepEqual(await post(f, { type: "sheetDelete", id: "hero-00b", role: "dm", who: "Player Two" }, one.id), DM_REQUIRED);
  assert.deepEqual(await sheets(), ["hero-00a", "hero-00b"]);
  assert.deepEqual((await post(f, { type: "sheetDelete", id: "hero-00a" }, one.id)).slice(0, 1), [204]);
  await until("Player One's hero is gone", async () => !(await sheets()).includes("hero-00a"));
  assert.deepEqual((await post(f, { type: "sheetDelete", id: "hero-00b" }, f.watcher.id)).slice(0, 1), [204]);
  await until("the DM deleted the other", async () => !(await sheets()).length);
});

// The honour system of the trusted table is about heroes. An NPC's or monster's sheet is the DM's: a player's screen is told its
// id with the token it is shown, and is never offered to change it.
test("a player cannot change, damage, rest or replace the DM's NPC and monster sheets; a hero's companion stays its player's", async t => {
  const f = await fixture(t);
  const { one } = await f.players();
  await f.dm({ type: "sheet", sheet: sheet("npc-keeper", "Innkeeper", { role: "npc", hp: 8, hpMax: 8, notes: "Knows where the key is." }) });
  await f.dm({ type: "sheet", sheet: sheet("monster-ogre", "Ogre", { role: "monster", hp: 59, hpMax: 59, ac: 11 }) });
  await f.dm({ type: "sheet", sheet: sheet("npc-wolf", "Wolf", { role: "npc", companionOf: "hero-00a" }) });
  const stored = async id => (await f.saved()).sheets.find(x => x.id === id);
  await until("the sheets are there", async () => await stored("npc-wolf"));
  const before = [await stored("npc-keeper"), await stored("monster-ogre")];
  for (const a of [{ type: "sheetHp", id: "npc-keeper", mode: "damage", amount: 8 }, { type: "sheetHp", id: "monster-ogre", mode: "damage", amount: 50 },
    { type: "sheetPatch", id: "monster-ogre", patch: { name: "Mouse", ac: 1 } }, { type: "sheetRest", id: "monster-ogre" }, { type: "sheetClasses", id: "monster-ogre", classes: [] },
    { type: "sheet", sheet: sheet("npc-keeper", "Mine now", { hp: 1 }) }, { type: "place", id: "monster-ogre" }, { type: "sheetDelete", id: "npc-keeper" }])
    assert.deepEqual(await post(f, a, one.id), DM_REQUIRED, a.type);
  assert.deepEqual([await stored("npc-keeper"), await stored("monster-ogre")], before, "nothing changed");
  // a hero's companion is its player's, and the DM's hand is free
  assert.equal((await post(f, { type: "sheetHp", id: "npc-wolf", mode: "damage", amount: 3 }, one.id))[0], 204);
  assert.equal((await post(f, { type: "sheetHp", id: "monster-ogre", mode: "damage", amount: 9 }, f.watcher.id))[0], 204);
  await until("both are hurt", async () => (await stored("npc-wolf")).hp === 17 && (await stored("monster-ogre")).hp === 50);
});

// ---------- protected mode (AUTH_MODE=protected): hero ownership on the server ----------
const AuthKit = require("./auth-kit.js");
async function owners(t) {
  const s = await AuthKit.game(t);
  const dm = await s.dmLogin(), brin = await s.player(dm, "Brin"), rowan = await s.player(dm, "Rowan");
  assert.equal((await s.act(dm, { type: "sheet", owner: "Brin", sheet: s.sheet("hero-brin1", "Ash") }))[0], 204);
  assert.equal((await s.act(dm, { type: "sheet", owner: "Rowan", sheet: s.sheet("hero-rowan", "Oak") }))[0], 204);
  assert.equal((await s.act(dm, { type: "sheet", sheet: s.sheet("wolf-rowan", "Wolf", { role: "npc", companionOf: "hero-rowan" }) }))[0], 204);
  const watcher = await s.screen(dm);
  const sheetOf = async id => (await s.req("/api/v1/game/state", { cookie: dm }))[1].sheets.find(x => x.id === id);
  const tokenOf = async id => (await s.req("/api/v1/game/state", { cookie: dm }))[1].tokens.find(x => x.sheetId === id);
  return { s, dm, brin, rowan, watcher, sheetOf, tokenOf };
}
const NOT_YOURS = [403, "NOT_YOUR_CHARACTER"];
const code = ([status, body]) => [status, body && body.error ? body.error.code : body];

test("protected: a player cannot change, damage, rest, delete or move another player's hero or companion", async t => {
  const { s, brin, sheetOf, tokenOf } = await owners(t);
  const oak = await tokenOf("hero-rowan");
  for (const a of [{ type: "sheetPatch", id: "hero-rowan", patch: { name: "Mine now" } }, { type: "sheetHp", id: "hero-rowan", mode: "damage", amount: 5 },
    { type: "sheetRest", id: "hero-rowan" }, { type: "sheetDelete", id: "hero-rowan" }, { type: "carryLight", id: "hero-rowan", source: null },
    { type: "sheet", sheet: s.sheet("hero-rowan", "Stolen") }, { type: "move", id: oak.id, x: 0.9, y: 0.9 }, { type: "update", id: oak.id, size: 3 },
    { type: "turnMark", map: "/content/x.png", sheetId: "hero-rowan", part: "action", used: true }, { type: "castSpell", id: "hero-rowan", spell: "light", way: "free" },
    { type: "remove", id: oak.id }, { type: "sheetHp", id: "wolf-rowan", mode: "damage", amount: 1 }, { type: "place", id: "hero-rowan" },
    { type: "add", name: "Oak", kind: "player", sheetId: "hero-rowan", x: 0.5, y: 0.5, url: "" },
    { type: "partyTake", id: "any", sheetId: "hero-rowan" }, { type: "partyPut", sheetId: "hero-rowan", index: 0, key: "Rope" }, { type: "partyPurse", sheetId: "hero-rowan", op: "take", coins: { gp: 1 } }])
    assert.deepEqual(code(await s.act(brin.cookie, a)), NOT_YOURS, a.type);
  const after = await sheetOf("hero-rowan");
  assert.deepEqual([after.name, after.hp], ["Oak", 20]);
  assert.deepEqual(await tokenOf("hero-rowan"), oak, "Oak's token did not move, grow or go");
});

test("protected: a player changes their own hero and makes a new one under their own name; the DM changes any", async t => {
  const { s, dm, brin, rowan, sheetOf } = await owners(t);
  assert.equal((await s.act(brin.cookie, { type: "sheetHp", id: "hero-brin1", mode: "damage", amount: 4 }))[0], 204);
  assert.equal((await s.act(rowan.cookie, { type: "sheetHp", id: "wolf-rowan", mode: "damage", amount: 1 }))[0], 204, "a companion is its hero's player's");
  assert.equal((await sheetOf("hero-brin1")).hp, 16);
  // a new hero is the sender's, whatever owner the body names
  assert.equal((await s.act(brin.cookie, { type: "sheet", owner: "Rowan", sheet: s.sheet("hero-brin2", "Birch") }))[0], 204);
  assert.equal((await sheetOf("hero-brin2")).owner, "Brin");
  assert.equal((await s.act(dm, { type: "sheetHp", id: "hero-rowan", mode: "damage", amount: 2 }))[0], 204);
  assert.equal((await sheetOf("hero-rowan")).hp, 18);
});

test("protected: a roll in the name of another player's hero is not that hero's roll and does not use up its action", async t => {
  const { s, dm, brin, rowan, tokenOf } = await owners(t);
  const oak = await tokenOf("hero-rowan"), turn = async () => { const it = (await s.req("/api/v1/game/state", { cookie: dm }))[1].init[oak.map]; return it.order[it.turn]; };
  assert.equal((await s.act(dm, { type: "autoFight", on: false }))[0], 204);
  assert.equal((await s.act(dm, { type: "initRoll", map: oak.map }))[0], 204);
  for (let i = 0; i < 4 && (await turn()).tokenId !== oak.id; i++) assert.equal((await s.act(dm, { type: "initNext", map: oak.map }))[0], 204);
  assert.equal((await turn()).tokenId, oak.id, "it is Oak's turn");
  assert.deepEqual(code(await s.act(brin.cookie, { type: "roll", expr: "1d20+5", sheetId: "hero-rowan", kind: "attack", label: "Longsword to hit" })), NOT_YOURS);
  assert.equal((await s.act(brin.cookie, { type: "roll", expr: "1d20+5", label: "Oak: Longsword to hit" }))[0], 204, "the dice are still rolled, under the sender's own name");
  assert.equal((await turn()).did, undefined, "Oak still has its action");
  // Oak's own player's attack roll is Oak's action, as before
  assert.equal((await s.act(rowan.cookie, { type: "roll", expr: "1d20+5", label: "Oak: Longsword to hit" }))[0], 204);
  assert.deepEqual((await turn()).did, { action: "attack" });
});

test("trusted mode with DM_PASSPHRASE: after 20 wrong passphrases from one address it is a player for a while, and is told", async t => {
  const s = await guarded(t, "lantern and key");
  for (let i = 0; i < 20; i++) assert.equal((await s.hello("role=dm&name=Test%20DM&key=wrong" + i)).you.dm, false);
  const held = await s.hello("role=dm&name=Test%20DM&key=" + encodeURIComponent("lantern and key"));
  assert.equal(held.you.dm, false, "even the right passphrase waits");
  assert.ok(held.you.dmKeyWait > 0 && held.you.dmKeyWait <= 900);
  // no passphrase at all is not a guess, and a player is not affected
  assert.equal((await s.hello("role=player&name=Player%20One")).you.dm, false);
  assert.ok(!("dmKeyWait" in (await s.hello("role=player&name=Player%20One")).you));
});

// The player's screen offers player tokens only; the server holds a player to the same. A monster token is more than a picture:
// where fights come by themselves it starts one, and only the DM can take it away again.
test("a token a player puts down is a player token in plain sight, whatever kind the request names; the DM's is as asked", async t => {
  const f = await fixture(t);
  const { one } = await f.players();
  for (const a of [{ name: "Placed Ogre", kind: "monster", hidden: true, hpMax: 50 }, { name: "Placed Boss", kind: "villain" }, { name: "Placed Guard", kind: "npc", hidden: true }, { name: "Placed Pawn", kind: "player" }])
    assert.equal((await post(f, { type: "add", map: HALL, x: 0.9, y: 0.9, role: "dm", who: "Test DM", ...a }, one.id))[0], 204, a.name);
  assert.equal((await post(f, { type: "add", map: HALL, x: 0.1, y: 0.9, name: "The DM's Ogre", kind: "monster", hidden: true, hpMax: 50 }, f.watcher.id))[0], 204);
  await until("the tokens are down", async () => (await f.saved()).tokens.some(k => k.name === "The DM's Ogre"));
  const saved = await f.saved(), of = name => saved.tokens.find(k => k.name === name);
  for (const name of ["Placed Ogre", "Placed Boss", "Placed Guard", "Placed Pawn"]) {
    assert.equal(of(name).kind, "player", name);
    assert.equal(of(name).hidden, false, name);
    assert.equal(of(name).hpMax, undefined, name);
    assert.equal(of(name).owner, "Player One", name);
  }
  assert.ok(!saved.init[HALL], "no fight began");
  assert.deepEqual([of("The DM's Ogre").kind, of("The DM's Ogre").hidden, of("The DM's Ogre").hpMax], ["monster", true, 50]);
  // what the player put down is the player's to take away again
  assert.equal((await post(f, { type: "remove", id: of("Placed Ogre").id }, one.id))[0], 204);
});
