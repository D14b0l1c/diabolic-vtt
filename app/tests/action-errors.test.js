// One error format for refused actions: {"error":{"code","message"}} with the status, never an empty 204 for a refusal.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fetchTimed: fetch } = require("./server-test-kit.js");
const { fixture } = require("./darkness-kit.js");

const post = async (f, body, connection) => {
  const r = await fetch(f.base + "/api/action", { method: "POST", headers: connection ? { "x-connection": connection } : {}, body: typeof body === "string" ? body : JSON.stringify(body) });
  return [r.status, r.headers.get("content-type"), await r.text()];
};
const error = (status, code, message) => [status, "application/json", JSON.stringify({ error: { code, message } })];

test("an action type the table does not know is refused as UNKNOWN_ACTION, for the DM as for a player, and changes nothing", async t => {
  const f = await fixture(t);
  const before = await f.saved();
  const unknown = error(400, "UNKNOWN_ACTION", "That is not an action this table knows.");
  assert.deepEqual(await post(f, { type: "summonDragon" }, f.watcher.id), unknown);
  assert.deepEqual(await post(f, { type: "summonDragon", who: "Player One" }), unknown);
  assert.deepEqual(await post(f, { type: "toString" }, f.watcher.id), unknown, "a name every object has is not an action either");
  assert.deepEqual(await post(f, { text: "no type" }, f.watcher.id), unknown);
  assert.deepEqual((await f.saved()).chat, before.chat);
});

test("a body that is not an action object is refused as BAD_REQUEST", async t => {
  const f = await fixture(t);
  const bad = error(400, "BAD_REQUEST", "An action must be a JSON object.");
  for (const body of ["{\"type\":", "null", "[1,2]", "\"chat\"", "7"]) assert.deepEqual(await post(f, body, f.watcher.id), bad, body);
});

test("a refusal the action itself words is the same JSON shape, ACTION_REFUSED with the sentence the page shows", async t => {
  const f = await fixture(t);
  assert.deepEqual(await post(f, { type: "sheetPatch", id: "no-such-sheet", patch: {} }, f.watcher.id), error(400, "ACTION_REFUSED", "That character sheet is no longer in the game."));
});

test("a DM step of the campaign ledger from a player is refused 403 DM_REQUIRED, never a silent 204", async t => {
  const f = await fixture(t);
  const { one } = await f.players();
  for (const type of ["essenceAdd", "essenceChange", "candy", "heroFell", "heroRevive", "fifthToll", "campaignEnd"])
    assert.deepEqual(await post(f, { type }, one.id), error(403, "DM_REQUIRED", "Only the DM can do that."), type);
});

test("the page shows the message of a JSON refusal and the text of a plain one", async () => {
  const source = fs.readFileSync(path.join(__dirname, "..", "client", "app.js"), "utf8");
  const start = source.indexOf("async function refusalText(r)"), end = source.indexOf("\n}\n", start) + 3;
  const refusalText = require("node:vm").runInNewContext(source.slice(start, end) + "refusalText", {});
  const answer = text => ({ text: async () => text });
  assert.equal(await refusalText(answer(JSON.stringify({ error: { code: "DM_REQUIRED", message: "Only the DM can do that." } }))), "Only the DM can do that.");
  assert.equal(await refusalText(answer("A wall is in the way.")), "A wall is in the way.");
  assert.equal(await refusalText(answer("{\"error\":1}")), "{\"error\":1}");
});
