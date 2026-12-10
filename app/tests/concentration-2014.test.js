// Run from repository root: node --test app/tests/concentration-2014.test.js
// Concentration under the SRD 5.1 (2014) rules as data (engine/concentration-2014.js): the save DC, what breaks it, one
// casting per creature, saves kept with the casting they were asked for, and a saved table read back.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../engine/concentration-2014.js");
const rec = (id, creature = "sheet:hero", name = "Bless") => ({ id, creature, name, since: 1 });

test("the Constitution save DC is 10 or half the damage, rounded down, whichever is higher", () => {
  assert.deepEqual([0, 1, 19, 20, 21, 22, 45].map(C.saveDc), [10, 10, 10, 10, 10, 11, 22]);
  assert.throws(() => C.saveDc(-1), /Invalid damage/);
  assert.throws(() => C.saveDc(2.5), /Invalid damage/);
});

test("an incapacitating condition breaks concentration; others do not", () => {
  for (const c of ["incapacitated", "paralyzed", "petrified", "stunned", "unconscious"]) assert.equal(C.breaker(["prone", c]), c);
  assert.equal(C.breaker(["prone", "poisoned", "concentrating", "exhaustion 5"]), null);
  assert.equal(C.breaker(undefined), null);
});

test("one concentration per creature: a new casting ends the first, even of the same spell; a repeated id changes nothing", () => {
  let t = C.createTable(), r = C.begin(t, rec("c1"));
  assert.deepEqual([r.status, r.ended], ["started", null]); t = r.table;
  assert.equal(t.by["sheet:hero"].visibility, "indicator");
  r = C.begin(t, rec("c1"));
  assert.deepEqual([r.status, r.table], ["duplicate", t]);
  r = C.begin(t, rec("c2"));
  assert.deepEqual([r.status, r.ended.id, r.table.by["sheet:hero"].id], ["started", "c1", "c2"]); t = r.table;
  // another creature concentrates on its own
  t = C.begin(t, rec("c3", "token:ghoul", "Hold Person")).table;
  assert.deepEqual(Object.keys(t.by).sort(), ["sheet:hero", "token:ghoul"]);
  r = C.end(t, "sheet:hero");
  assert.equal(r.ended.id, "c2"); assert.deepEqual(Object.keys(r.table.by), ["token:ghoul"]);
  assert.equal(C.end(r.table, "sheet:hero").ended, null);
  assert.throws(() => C.begin(t, { ...rec("c4"), name: "" }), /Invalid name/);
  assert.throws(() => C.begin(t, rec("<b>")), /Invalid identifier/);
});

test("damage asks for a save; a pass keeps it, a failure ends it, and a late answer never ends a newer casting", () => {
  let t = C.begin(C.createTable(), rec("c1")).table;
  const d = C.damaged(t, "sheet:hero", { saveId: "s1", damage: 30 });
  assert.deepEqual(d.save, { id: "s1", damage: 30, dc: 15 }); t = d.table;
  t = C.damaged(t, "sheet:hero", { saveId: "s2", damage: 4, request: "ask-2" }).table;
  assert.deepEqual(t.by["sheet:hero"].saves.map(s => [s.id, s.dc, s.request]), [["s1", 15, undefined], ["s2", 10, "ask-2"]]);
  assert.equal(C.damaged(t, "token:nobody", { saveId: "s3", damage: 4 }).save, null);
  let r = C.resolve(t, { concentrationId: "c1", saveId: "s1", passed: true });
  assert.equal(r.status, "held"); t = r.table;
  assert.equal(C.resolve(t, { concentrationId: "c1", saveId: "s1", passed: false }).status, "stale", "answered before");
  // a new casting: the old casting's save comes back failed, and nothing happens to the new one
  const old = t; t = C.begin(t, rec("c2")).table;
  r = C.resolve(t, { concentrationId: "c1", saveId: "s2", passed: false });
  assert.deepEqual([r.status, r.table.by["sheet:hero"].id], ["stale", "c2"]);
  r = C.resolve(old, { concentrationId: "c1", saveId: "s2", passed: false });
  assert.deepEqual([r.status, r.ended.id, r.table.by], ["ended", "c1", {}]);
});

test("a saved table is read back checked; what cannot be used is left out and named", () => {
  let t = C.begin(C.createTable(), { ...rec("c1"), visibility: "secret" }).table;
  t = C.damaged(t, "sheet:hero", { saveId: "s1", damage: 12 }).table;
  const saved = JSON.parse(JSON.stringify(t));
  assert.deepEqual(C.restoreTable(saved), { table: t, dropped: [] });
  saved.by["token:x"] = { id: "c9", creature: "token:y", name: "Haste" };
  saved.by["token:z"] = { id: "c8", creature: "token:z", name: "" };
  const back = C.restoreTable(saved);
  assert.deepEqual([Object.keys(back.table.by), back.dropped.length], [["sheet:hero"], 2]);
  assert.deepEqual(C.restoreTable(undefined), { table: C.createTable(), dropped: [] });
  assert.equal(C.restoreTable([]).dropped.length, 1);
});
