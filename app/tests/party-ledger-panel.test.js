// Run from repository root: node --test app/tests/party-ledger-panel.test.js
// What the Party panel draws (client/party-ledger.js): every name, note and goal as text, a player's list without the DM's
// buttons, open goals before done ones with a link to each event, notes newest first, and points as a hint that never nags.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const V = require("../client/party-ledger.js");
const page = fs.readFileSync(path.join(__dirname, "..", "client", "index.html"), "utf8");

test("text from the table is never markup", () => {
  const x = `<img src=x onerror=1>"'`, all = V.itemsHtml([{ id: x, name: x, qty: 2, note: x, shown: true }], { dm: true, who: x }) + V.gearHtml({ name: x, carried: [{ name: x, qty: 1, note: x }] }) + V.gearHtml({ name: x }) +
    V.goalsHtml([{ id: x, title: x }], {}, []) + V.playerGoalsHtml([{ title: x, text: x, done: false }]) + V.notesHtml([{ id: x, date: "2026-03-01", title: x, text: x }]) + V.ticksHtml([{ id: x, name: x }], new Set(), () => x);
  assert.ok(!all.includes("<img") && !all.includes(`1>"`), all);
});
test("a player's list has Take and nothing of the DM's; without a hero nothing can be taken", () => {
  const items = [{ id: "a", name: "Rope", qty: 3 }, { id: "b", name: "Lamp", qty: 1 }], player = V.itemsHtml(items, { who: "Ash" });
  assert.deepEqual(player.match(/data-a="\w+"/g), ['data-a="take"', 'data-a="take"']); assert.equal((player.match(/type="number"/g) || []).length, 1, "only a thing there are several of asks how many"); assert.ok(!/Hidden/.test(player));
  assert.ok(!V.itemsHtml(items, {}).includes("data-a"));
  const dm = V.itemsHtml([{ ...items[0], shown: false }, { ...items[1], shown: true }], { dm: true, who: "Ash" }); assert.match(dm, /Hidden[\s\S]*Show to players[\s\S]*data-a="hide"/); assert.match(dm, /Give to Ash/);
});
test("goals: open before done, each with its event; players read done ones last", () => {
  const goals = [{ id: "a", title: "First", required: true }, { id: "b", title: "Second" }, { id: "c", title: "Third" }], out = V.goalsHtml(goals, { a: "resolved", b: "deferred" }, ["a"]);
  assert.deepEqual(out.match(/First|Second|Third|Open \(\d\)|Done \(\d\)/g).filter((x, i, all) => all.indexOf(x) === i), ["Open (2)", "Second", "Third", "Done (1)", "First"]);
  assert.equal((out.match(/data-a="goal"/g) || []).length, 3); assert.match(out, /Done · needed · players know it/); assert.match(out, /Later · side goal · not told yet/);
  assert.ok(/New[\s\S]*Old \(done\)/.test(V.playerGoalsHtml([{ title: "Old", done: true }, { title: "New", done: false }])));
});
test("experience is said only of a hero that has any, and notes come newest first", () => {
  assert.equal(V.xpLine({ level: 2 }), ""); assert.equal(V.xpLine({ level: 2, xp: 400 }), "400 XP · level 2 · 500 more for level 3"); assert.equal(V.xpLine({ level: 2, xp: 900 }), "900 XP · level 2 · can level up: ask your DM"); assert.equal(V.xpLine({ level: 20, xp: 355000 }), "355,000 XP · level 20");
  assert.deepEqual(V.notesHtml([{ id: "1", date: "2026-01-01", text: "a" }, { id: "2", date: "2026-02-01", text: "b" }, { id: "3", date: "2026-02-01", text: "c" }]).match(/data-id="\d"/g), ['data-id="3"', 'data-id="2"', 'data-id="1"']);
});
test("the page: the DM's Party box is in the Scene panel, the player's under My hero, after the engine it reads", () => {
  assert.match(page, /<section id="partyBox" class="dm-only">/); assert.match(page, /<section id="playerParty" class="player-only" hidden>/);
  assert.ok(page.indexOf('id="partyBox"') < page.indexOf("</aside>")); const at = s => page.indexOf(`src="${s}"`);
  assert.ok(at("app.js") < at("/engine/party-ledger.js") && at("sheet.js") < at("party-ledger.js") && at("/engine/party-ledger.js") < at("party-ledger.js") && at("area-events-panel.js") < at("party-ledger.js"));
  for (const id of ["partyLootForm", "partyItems", "partyCoinFields", "partySplitHeroes", "partyXpHeroes", "partyXpTable", "partyGoals", "partyNoteForm", "partyNotes"]) assert.ok(page.includes(`id="${id}"`), id);
});

test("a refused party move is also said on the player's map; a move that worked and the DM's own refusals are not", async () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "client", "party-ledger.js"), "utf8"), at = src.indexOf("  async function ask("), told = [];
  let dm = false, ok = false;
  const ask = require("node:vm").runInNewContext("let busy = false;" + src.slice(at, src.indexOf("finally { busy = false; }", at)) + "finally { busy = false; } }\nask",
    { say() {}, isDM: () => dm, toast: (text, kind) => told.push([text, kind]), refusalText: async () => "You do not have that many coins.", send: async () => ({ ok, status: ok ? 204 : 400 }) });
  assert.equal(await ask(null, {}), false); assert.deepEqual(told, [["You do not have that many coins.", "bad"]]);
  dm = true; await ask(null, {}); dm = false; ok = true; assert.equal(await ask(null, {}, "Done."), true); assert.equal(told.length, 1);
});
