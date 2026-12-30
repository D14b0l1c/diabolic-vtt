// Run from repository root: node --test app/tests/chat-channel-fields.test.js
// The channel of a chat line or a roll. The page sends `channel` ("public", "dm", "to:<name>", "group:<id>"); API v1 documents
// `dmOnly`, `to` and `group` as well, and a program that sends them is obeyed: before, the server read only `channel`, so a line a
// program sent to the DM alone went to everybody (found by the Phase 11 integration test). A private line whose people cannot be
// found goes to the DM, never to everybody.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { fixture } = require("./darkness-kit.js");

test("dmOnly, to and group are obeyed for chat and rolls; channel, when given, decides", async t => {
  const f = await fixture(t, { configuration: null });
  const { one, two, table } = await f.players();
  const everyone = [one, two, table, f.watcher];
  const sees = (line, ...who) => { for (const c of everyone) assert.equal(c.said(line), who.includes(c), (who.includes(c) ? "" : "not ") + c.name + ": " + line); };
  const say = async (a, who = "Test DM", role = "dm") => { const [status, body] = await f.action({ type: "chat", ...a }, who, role); assert.equal(status, 204, body); };

  await say({ text: "for the DM alone, from the DM", dmOnly: true });
  await say({ text: "for the DM alone, from a player", dmOnly: true }, "Player One", "player");
  await say({ text: "for Player Two", to: "Player Two" }, "Player One", "player");
  await say({ text: "for both players", to: ["Player One", "Player Two"] });
  await say({ text: "for nobody known", to: [" ", ""] }, "Player One", "player");
  await say({ text: "for a group nobody has", group: "nope" }, "Player Two", "player");
  await say({ text: "public, as channel says", channel: "public", dmOnly: true });
  await say({ text: "plain public" });
  const [status] = await f.action({ type: "group", name: "Pair", members: ["Player Two"] }, "Player One", "player");
  assert.equal(status, 204);
  await f.sync(...everyone);
  const group = one.state().groups.find(g => g.name === "Pair"); // a group chat is its members' (the DM is not sent it)
  await say({ text: "to the pair", group: group.id }, "Player Two", "player");
  const [rolled] = await f.action({ type: "roll", expr: "1d20", label: "a roll for the DM", dmOnly: true }, "Player One", "player");
  assert.equal(rolled, 204);
  await f.sync(...everyone);
  sees("for the DM alone, from the DM", f.watcher);
  sees("for the DM alone, from a player", f.watcher, one);
  sees("for Player Two", one, two);
  sees("for both players", one, two, f.watcher);
  sees("for nobody known", one, f.watcher);
  sees("for a group nobody has", two, f.watcher);
  sees("public, as channel says", ...everyone);
  sees("plain public", ...everyone);
  sees("to the pair", one, two);
  const roll = c => c.messages.some(m => m.type === "chat" && m.entry.label === "a roll for the DM");
  assert.deepEqual(everyone.map(roll), [true, false, false, true], "the roll: its roller and the DM");
});

// What is the DM's alone stays the DM's whatever name a player's screen joins under: a line is shown to the name that wrote it,
// and a player may type any name on the trusted table, the DM's too.
test("a player's screen that joined under the DM's own name is sent neither the DM's secret roll nor the DM's own DM-only line", async t => {
  const f = await fixture(t, { configuration: null });
  const twin = await f.screen("player", "Test DM"), { one } = await f.players();
  assert.equal(twin.hello.you.dm, false);
  assert.equal((await f.action({ type: "roll", expr: "1d20+7", label: "behind the screen", secret: true }))[0], 204);
  assert.equal((await f.action({ type: "roll", expr: "1d20", label: "for the DM's eyes", channel: "dm" }))[0], 204);
  assert.equal((await f.action({ type: "chat", text: "a note the DM keeps", dmOnly: true }))[0], 204);
  assert.equal((await f.action({ type: "chat", text: "from a player to the DM", dmOnly: true }, "Player One", "player"))[0], 204);
  await f.sync(twin, one, f.watcher);
  const got = c => [...c.hello.state.chat, ...c.messages.filter(m => m.type === "chat").map(m => m.entry)].map(e => e.label || e.text);
  for (const line of ["behind the screen", "for the DM's eyes", "a note the DM keeps"]) {
    assert.ok(got(f.watcher).includes(line), "the DM: " + line);
    assert.ok(!got(twin).includes(line), "not the player under the DM's name: " + line);
    assert.ok(!got(one).includes(line), "not another player: " + line);
  }
  assert.ok(got(one).includes("from a player to the DM") && got(f.watcher).includes("from a player to the DM"), "a player still reads their own line to the DM");
  // nor when that screen comes back and is sent the log again
  const again = await f.screen("player", "Test DM");
  for (const line of ["behind the screen", "for the DM's eyes", "a note the DM keeps"]) assert.ok(!got(again).includes(line), "not in the log sent again: " + line);
});
