"use strict";
// The page's side of an action with a name (client/named-actions.js): the same name again after a lost answer, never a second action.
const test = require("node:test"), assert = require("node:assert/strict");
const Named = require("../client/named-actions.js");

const answer = (status, code, at, message = "words") => new Response(code ? JSON.stringify({ error: { code, message } }) : "{}", { status, headers: at ? { "X-Game-At": at } : {} });
// a page whose requests are answered by the list, one after the other: a Response, or an Error for a lost answer
function page(answers, more = {}) {
  const p = { sent: [], told: [], clock: 0, who: "Mia/player", connection: "c1", n: 0 };
  p.named = Named.create({
    post: async (headers, body) => { p.sent.push({ ...headers, body }); const a = answers.length > 1 ? answers.shift() : answers[0]; const r = typeof a === "function" ? await a(p) : a; if (r instanceof Error) throw r; return r.clone(); },
    connection: () => p.connection, name: () => p.who, tell: text => p.told.push(text), now: () => p.clock,
    wait: async ms => { p.clock += ms; await new Promise(r => setImmediate(r)); }, random: () => new Uint8Array(16).fill(++p.n), ...more
  });
  p.named.hello({ at: "main.7.10" });
  return p;
}
const lost = new TypeError("Failed to fetch");
const ids = p => p.sent.map(x => x["X-Command-Id"]);

test("only a server that says where its game stands gets named actions, and never what the screen sends by itself", () => {
  const p = page([answer(200)]);
  assert.equal(p.named.wants("roll"), true); assert.equal(p.named.wants("typing"), false); assert.equal(p.named.wants("playing"), false);
  p.named.hello({ id: "main" }); assert.equal(p.named.wants("roll"), false, "a server that plays from its files");
  p.named.hello(undefined); assert.equal(p.named.wants("roll"), false);
});

test("a lost answer: the same name, the same body and the same place in the game are sent again on the new connection", async () => {
  const p = page([lost, answer(503, "GAME_PAUSED", "main.7.12"), q => { q.connection = "c2"; return answer(409, "STALE_CONNECTION", "main.7.12"); }, answer(200, "", "main.7.12")]);
  const r = await p.named.send('{"type":"roll"}');
  assert.equal(r.ok, true);
  assert.equal(p.sent.length, 4); assert.equal(new Set(ids(p)).size, 1); assert.match(ids(p)[0], /^[0-9a-f]{32}$/);
  assert.ok(p.sent.every(x => x["X-Game-At"] === "main.7.10" && x.body === '{"type":"roll"}'));
  assert.equal(p.sent[3]["X-Connection"], "c2"); assert.deepEqual(p.told, [], "it was saved: nothing to say");
  await p.named.send("{}");
  assert.notEqual(ids(p)[4], ids(p)[0], "the next one has a name of its own"); assert.equal(p.sent[4]["X-Game-At"], "main.7.12");
});

test("a refusal that says that nothing was done is not sent again, and one about saving is told once", async () => {
  for (const [status, code] of [[507, "SAVE_FAILED"], [503, "GAME_PAUSED"], [503, "TOO_BUSY"], [503, "STOPPING"]]) {
    const p = page([answer(status, code, "main.7.10", "Not saved.")]);
    const [a, b] = await Promise.all([p.named.send("{}"), p.named.send("{}")]);
    assert.equal(p.sent.length, 2, code); assert.deepEqual(p.told, ["Not saved."], code); assert.ok(a.saveTold && b.saveTold);
    assert.equal(JSON.parse(await a.text()).error.code, code, "whoever asked can still read it");
  }
  const p = page([answer(403, "DM_ONLY")]), r = await p.named.send("{}");
  assert.equal(p.sent.length, 1); assert.deepEqual(p.told, []); assert.equal(r.saveTold, undefined, "an ordinary refusal is said by whoever asked, as ever");
});

test("while one action is being sent again no other is, so impatient presses do not add up", async () => {
  let go; const p = page([lost, () => new Promise(r => { go = r; })]);
  const first = p.named.send('{"n":1}');
  while (!go) await new Promise(r => setImmediate(r));
  const second = await p.named.send('{"n":2}');
  assert.equal(second.ok, false); assert.ok(second.saveTold); assert.deepEqual(p.told, [Named.WAITING]);
  assert.ok(p.sent.every(x => x.body === '{"n":1}'));
  go(answer(200)); assert.equal((await first).ok, true);
});

test("a server that stays away: the page gives up after a while and says once that nobody knows", async () => {
  const p = page([lost]);
  await assert.rejects(p.named.send("{}"), e => e.saveTold === true);
  assert.ok(p.clock > 45000 && p.clock < 60000); assert.deepEqual(p.told, [Named.LOST]); assert.equal(new Set(ids(p)).size, 1);
  assert.equal(p.named.wants("roll"), true); p.named.hello({ at: "main.7.11" });
});

test("too old: a first try gets a new name once, a repeated one is never done again", async () => {
  const p = page([answer(409, "COMMAND_EXPIRED", "main.7.30"), answer(200, "", "main.7.31")]);
  assert.equal((await p.named.send("{}")).ok, true);
  assert.equal(new Set(ids(p)).size, 2); assert.equal(p.sent[1]["X-Game-At"], "main.7.30");
  const q = page([lost, answer(409, "COMMAND_EXPIRED", "main.7.30", "Too long ago.")]);
  assert.equal((await q.named.send("{}")).ok, false);
  assert.equal(new Set(ids(q)).size, 1); assert.deepEqual(q.told, ["Too long ago."]);
});

test("another person at the screen, or another game, does not get the last one's action", async () => {
  const p = page([q => { q.who = "Ben/player"; return lost; }, answer(200)]);
  await assert.rejects(p.named.send("{}")); assert.equal(p.sent.length, 1);
  const q = page([z => { z.named.hello({ at: "other.3.1" }); return lost; }, answer(409, "GAME_CHANGED", "other.3.1")]);
  assert.equal((await q.named.send("{}")).ok, false); assert.equal(q.sent[1]["X-Game-At"], "main.7.10", "asked about the game it was sent to");
});

test("the hello of the new connection sends it again without waiting", async () => {
  const p = page([lost, answer(200)], { wait: () => new Promise(() => {}) });
  const sent = p.named.send("{}"); for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r));
  assert.equal(p.sent.length, 1); p.named.hello({ at: "main.7.10" });
  assert.equal((await sent).ok, true); assert.equal(p.sent.length, 2);
});
