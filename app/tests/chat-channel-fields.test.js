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
