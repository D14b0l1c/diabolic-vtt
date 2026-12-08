// Run from repository root: node --test app/tests/combat-end-and-wording.test.js
// Ending a fight offers to take the defeated monsters off the map; the monster combat lists say a miss once and number an
// attacker once; the "Roll initiative and begin combat" button says why it is switched off.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = rel => fs.readFileSync(path.join(__dirname, "..", rel), "utf8").replace(/\r/g, "");
const Cues = require("../client/hero-cues.js");
const plain = v => JSON.parse(JSON.stringify(v));
const slice = (text, from, to) => { const i = text.indexOf(from), j = to ? text.indexOf(to, i) : text.length; assert.ok(i >= 0 && j > i, "marker: " + from); return text.slice(i, j); };

test("defeated monsters: only campaign monster tokens at 0 HP on that map", () => {
  const tokens = [{ id: 1, map: "/a", kind: "monster", hp: 0 }, { id: 2, map: "/a", kind: "villain", hp: -1 }, { id: 3, map: "/a", kind: "monster", hp: 2 },
    { id: 4, map: "/b", kind: "monster", hp: 0 }, { id: 5, map: "/a", kind: "npc", hp: 0 }, { id: 6, map: "/a", kind: "player", hp: 0 },
    { id: 7, map: "/a", kind: "monster", hp: 0, sheetId: "s" }, { id: 8, map: "/a", kind: "monster" }];
  assert.deepEqual(Cues.defeated(tokens, "/a").map(t => t.id), [1, 2]);
  assert.deepEqual(Cues.defeated(undefined, "/a"), []);
  // ending combat asks once, and only when there is something to remove
  const asked = [];
  const run = (state, answer) => vm.runInNewContext(slice(read("client/initiative.js"), "const defeatedQuestion", '$("#initBar").addEventListener') + "\nendCombatAction",
    { state, HeroCues: Cues, confirm: q => { asked.push(q); return answer; } })("/a");
  assert.deepEqual(plain(run({ tokens }, true)), { type: "initEnd", map: "/a", removeDefeated: true });
  assert.deepEqual(plain(run({ tokens }, false)), { type: "initEnd", map: "/a" });
  assert.deepEqual(plain(run({ tokens: tokens.slice(2) }, true)), { type: "initEnd", map: "/a" });
  assert.equal(asked.length, 2);
  assert.match(asked[0], /^Remove the 2 defeated monsters \(0 HP\) from this room\?/);
});

test("combat wording: one Miss, one number per attacker, and why the initiative button is off", () => {
  const mc = read("client/monster-combat.js");
  const { mcAttackerLabel, mcResultLine } = vm.runInNewContext(slice(mc, "function mcAttackerLabel(", "function mcHeroAC()") + "\n({ mcAttackerLabel, mcResultLine })");
  const a = { name: "Sinister Clown 1", hp: 18 }, b = { name: "Sinister Clown 2", hp: 18 }, c = { name: "Rat", hp: 3 }, d = { name: "Rat", hp: 2 };
  assert.equal(mcAttackerLabel(a, [a, b, c, d]), "Sinister Clown 1 (18 HP)");
  assert.deepEqual([c, d].map(t => mcAttackerLabel(t, [a, b, c, d])), ["Rat #1 (3 HP)", "Rat #2 (2 HP)"]);
  const r = { monster: "Sinister Clown 1", hero: "Hero A", attack: { total: 7 }, ac: 11, hit: false, critical: false, damage: null, status: "miss" };
  assert.equal(mcResultLine(r), "Sinister Clown 1 → Hero A: 7 vs AC 11 · Miss");
  assert.equal(mcResultLine({ ...r, attack: { total: 15 }, hit: true, damage: { total: 6 }, status: "pending" }), "Sinister Clown 1 → Hero A: 15 vs AC 11 · Hit · 6 raw damage · pending");
  const { lcWhy } = vm.runInNewContext(slice(read("client/lair-combat-guide.js"), "function lcWhy(", "for(const id of lcFields)") + "\n({ lcWhy })");
  assert.match(lcWhy(0, 3), /no tokens in this room yet/);
  assert.match(lcWhy(4, 2), /until all three steps above are ticked \(2 still to tick\)/);
  assert.equal(lcWhy(4, 0), "");
  assert.match(read("client/index.html"), /<button id="lcStart"[^>]*>[^<]*<\/button>\s*<p id="lcWhy" class="hint" role="status"><\/p>/);
});
