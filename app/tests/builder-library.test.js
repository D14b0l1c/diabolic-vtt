"use strict";
// The library of the builders (engine/builder-library.js): saving, two screens at once, copies, and adding once.
const { test } = require("node:test"), assert = require("node:assert/strict");
const { create, memoryStore } = require("../engine/builder-library.js");

const kinds = { spell: { check: ({ name, data }) => (name && data ? { name, data: { level: data.level || 0 }, findings: [] } : { data: null, findings: [{ severity: "error", code: "MISSING", path: "/name", message: "A name is needed." }] }) } };
const make = async (lib, kind, name, more = {}) => (await lib.create([{ kind, name, data: {}, ...more }]))[0];
kinds.item = kinds.spell;
// the same rules on the store in memory and on the database, with games in files
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const both = (name, act) => { for (const where of ["memory", "the database"]) test(name + " (" + where + ")", async t => {
  if (where === "memory") return act(memoryStore(), t);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-builders-")), store = require("../storage/builders.js").create({ open: () => require("../storage/beside-files.js").store(dir), warn: assert.fail });
  try { await act(store, t); } finally { await store.close(); fs.rmSync(dir, { recursive: true, force: true }); }
}); };
const refused = code => e => { assert.equal(e.code, code); return true; };

both("a thing is made, read, listed, saved, renamed, copied and deleted, with no game or campaign", async store => {
  const lib = create({ store, kinds });
  const a = await make(lib, "spell", "Frost Ring", { data: { level: 2, junk: 1 }, dmOnly: true, own: { notes: "mine\u0000", junk: 1 }, origin: { author: "Me", license: "CC-BY-4.0", other: 1 } });
  assert.equal(a.rev, 1); assert.deepEqual(a.data, { level: 2 }); assert.match(a.id, /^frost-ring-[a-z0-9]{6}$/); assert.deepEqual(a.own, { notes: "mine" }); assert.equal(a.dmOnly, true); assert.deepEqual(a.origin, { author: "Me", license: "CC-BY-4.0" });
  await make(lib, "item", "Lamp");
  assert.deepEqual((await lib.list({ kinds: ["spell", "item"] })).map(r => r.name), ["Frost Ring", "Lamp"]);
  assert.deepEqual((await lib.list({ kinds: ["item"] })).map(r => r.name), ["Lamp"]); assert.equal((await lib.list())[0].data, undefined); assert.deepEqual((await lib.list({ withData: true }))[0].data, { level: 2 });
  const b = await lib.put({ kind: "spell", id: a.id, rev: 1, data: { level: 3 } }); assert.equal(b.rev, 2);
  const c = await lib.put({ kind: "spell", id: a.id, rev: 2, name: "Ice Ring" }); assert.equal(c.name, "Ice Ring"); assert.deepEqual(c.data, { level: 3 }); assert.equal(c.id, a.id); assert.deepEqual(c.own, a.own);
  const d = await lib.copy("spell", a.id), e = await lib.copy("spell", d.id);
  assert.equal(d.name, "Ice Ring copy"); assert.equal(e.name, "Ice Ring copy 2"); assert.deepEqual(d.origin, a.origin); assert.notEqual(d.id, a.id);
  await lib.remove("spell", a.id, 3); await assert.rejects(lib.get("spell", a.id), refused("NOT_FOUND"));
  assert.equal((await lib.get("spell", d.id)).data.level, 3);
});

both("an older screen cannot overwrite or delete what a newer one saved, and a wrong thing is not kept", async store => {
  const lib = create({ store, kinds }), a = await make(lib, "spell", "Glow");
  await lib.put({ kind: "spell", id: a.id, rev: 1, name: "Glow more" });
  await assert.rejects(lib.put({ kind: "spell", id: a.id, rev: 1, name: "Old" }), refused("CHANGED_MEANWHILE")); await assert.rejects(lib.remove("spell", a.id, 1), refused("CHANGED_MEANWHILE"));
  await assert.rejects(lib.put({ kind: "spell", id: a.id, name: "No version" }), refused("REVISION_NEEDED")); await assert.rejects(lib.put({ kind: "spell", id: a.id, rev: 2, name: " " }), refused("NAME_NEEDED"));
  await assert.rejects(lib.create([{ kind: "spell", name: "Fine", data: {} }, { kind: "spell", data: {} }]), e => refused("NOT_USABLE")(e) && e.findings.length === 1);
  for (const k of ["map", "constructor", "hero"]) await assert.rejects(make(lib, k, "x"), refused("UNKNOWN_KIND"));
  await assert.rejects(lib.get("spell", "../x"), refused("NOT_FOUND")); assert.deepEqual((await lib.list()).map(r => r.name), ["Glow more"]);
});

both("adding sent twice, also at the same moment, is done once; a refused one can be tried again", async store => {
  const lib = create({ store, kinds }), a = await make(lib, "spell", "Glow"), placed = [];
  const target = { type: "campaign", id: "mine", place: async c => { await null; placed.push(c.name); } };
  const [x, y] = await Promise.all([lib.add("spell", a.id, "operation-1", target), lib.add("spell", a.id, "operation-1", target)]);
  assert.deepEqual(placed, ["Glow"]); assert.equal(x.status, "added"); assert.equal(y.repeated, true);
  await assert.rejects(lib.add("spell", a.id, "operation-1", { ...target, id: "other" }), refused("OPERATION_REUSED"));
  await assert.rejects(lib.add("spell", a.id, "operation-2", { ...target, place: () => { throw Object.assign(new Error("taken"), { code: "NAME_TAKEN" }); } }), refused("NAME_TAKEN"));
  await lib.add("spell", a.id, "operation-2", target); assert.equal(placed.length, 2);
  assert.throws(() => lib.add("spell", a.id, "x", target), refused("OPERATION_NEEDED"));
});

both("for a game that is not open a copy waits as it was, also after the thing itself is changed or deleted", async store => {
  const lib = create({ store, kinds }), a = await make(lib, "spell", "Glow"), game = { type: "game", id: "g-aaaaaaaaaa", later: true, place: () => assert.fail("not open") };
  assert.equal((await lib.add("spell", a.id, "operation-1", game)).status, "waiting");
  await lib.put({ kind: "spell", id: a.id, rev: 1, name: "Changed" }); await lib.remove("spell", a.id, 2);
  const got = [], failed = [];
  await lib.deliver("g-aaaaaaaaaa", () => { throw new Error("full"); }, w => failed.push(w.name)); assert.deepEqual(failed, ["Glow"]);
  assert.deepEqual(await lib.deliver("g-bbbbbbbbbb", c => got.push(c)), []); assert.deepEqual(await lib.deliver("g-aaaaaaaaaa", c => got.push(c)), ["Glow"]);
  assert.deepEqual(await lib.deliver("g-aaaaaaaaaa", c => got.push(c)), []); assert.equal(got.length, 1); assert.deepEqual(got[0].data, { level: 0 });
});

test("a database that cannot be opened is said to whoever asked, once in the log, and asked for again the next time", async () => {
  let works = false; const said = [], store = require("../storage/builders.js").create({ warn: m => said.push(m), open: async () => { if (!works) throw new Error("no such thing here"); return { call: async () => [], health: () => ({ state: "open" }), close: async () => {} }; } });
  const lib = create({ store, kinds });
  await assert.rejects(lib.list(), refused("STORAGE_UNAVAILABLE")); await assert.rejects(lib.list(), refused("STORAGE_UNAVAILABLE")); assert.equal(said.length, 1);
  works = true; assert.deepEqual(await lib.list(), []); await store.close();
});

both("everything of a homebrew file, brought in at once with ids that refer to each other, is kept whole", async store => {
  const Builder = require("../engine/homebrew-builder.js"), lib = create({ store, kinds: require("../engine/builder-kinds.js").KINDS });
  const pack = JSON.parse(fs.readFileSync(path.join(__dirname, "../../docs/homebrew-samples/lamp-keepers.json"), "utf8")), license = { id: "CC-BY-4.0", url: "https://example.org/license", redistribution: "with-attribution", attribution: "Thanks to the keepers. ".repeat(80).trim() };
  const things = Builder.arrive(Builder.open(pack).entries, { source: pack.source, license }, require("../engine/builder-library.js").idFor), made = await lib.create(things, { withIds: true });
  assert.equal(new Set(made.map(r => r.kind)).size, Object.keys(require("../engine/builder-kinds.js").KINDS).length, "every kind is in the file");
  for (const [i, t] of things.entries()) { const r = await lib.get(t.kind, t.id); assert.equal(r.name, t.name); assert.deepEqual(r.data, made[i].data, t.name); assert.equal(r.origin.attribution, license.attribution); assert.equal(r.origin.redistribution, "with-attribution"); assert.equal(r.origin.url, license.url); }
  const satchel = made.find(r => r.name === "Keeper's Satchel"), { added } = await Builder.whole([satchel], (kind, id) => lib.get(kind, id)); assert.deepEqual(added, ["Signal Lens"]);
});

both("what somebody has just the same already is known again, and another DM's or a hidden one is not the same", async store => {
  const Builder = require("../engine/homebrew-builder.js"), lib = create({ store, kinds: require("../engine/builder-kinds.js").KINDS }), idFor = require("../engine/builder-library.js").idFor;
  const { entries, head } = Builder.open(JSON.parse(fs.readFileSync(path.join(__dirname, "../../docs/homebrew-samples/lamp-keepers.json"), "utf8"))), come = () => Builder.arrive(entries, head, idFor), how = { refs: Builder.pointsAt, rekey: Builder.rekeyed };
  const first = await lib.sift(come(), { ...how, who: "dm" }); assert.equal(first.there.length, 0); const made = await lib.create(first.fresh, { withIds: true });
  const second = await lib.sift(come(), how); assert.deepEqual(second.fresh, []); assert.deepEqual(second.there.map(r => r.id).sort(), made.map(r => r.id).sort());
  assert.equal((await lib.sift(come(), { ...how, who: "another-dm" })).there.length, 0, "only one's own count");
  assert.equal((await lib.sift(come().map(t => ({ ...t, dmOnly: !t.dmOnly })), how)).there.length, 0, "whether players may see it is part of it");
  // one of them deleted: only that one comes again, and what holds it, for that one pointed at the old one
  const plain = made.find(r => !made.some(o => Builder.pointsAt(o.kind, o.data).includes(r.kind + ":" + r.id))); await lib.remove(plain.kind, plain.id, plain.rev);
  assert.deepEqual((await lib.sift(come(), how)).fresh.map(t => t.name), [plain.name]);
});

both("a thing is filed under a name of its maker's choosing, which stays when its notes change and is nobody else's", async store => {
  const lib = create({ store, kinds, nameOf: () => "Ann" });
  const a = await make(lib, "spell", "Frost Ring", { own: { shelf: "  Mira's\nShop " + "x".repeat(80), notes: "cold" } }), shelf = a.own.shelf;
  assert.equal(shelf, ("Mira's Shop " + "x".repeat(80)).slice(0, 60), "one line, up to 60 characters"); assert.equal(a.own.notes, "cold");
  const b = await lib.put({ kind: "spell", id: a.id, rev: a.rev, own: { notes: "colder" } }); assert.deepEqual(b.own, { notes: "colder", shelf }, "what is not named stays");
  const c = await lib.put({ kind: "spell", id: a.id, rev: b.rev, own: { shelf: "My Press" } }); assert.deepEqual(c.own, { notes: "colder", shelf: "My Press" });
  await make(lib, "item", "Lamp");
  assert.deepEqual((await lib.list({ filed: true })).map(t => [t.name, t.shelf, "data" in t, "own" in t]), [["Frost Ring", "My Press", false, false], ["Lamp", undefined, false, false]]);
  assert.ok((await lib.list()).every(t => !("shelf" in t)), "only when it is asked for");
  await lib.share([{ kind: "spell", id: a.id }], true);
  const theirs = (await lib.list({ filed: true, who: "dm:ben" })).find(t => t.name === "Frost Ring"); assert.equal(theirs.keeper, "Ann"); assert.ok(!("shelf" in theirs), "another DM is not told where it is filed");
  assert.equal((await lib.get("spell", a.id, "dm:ben")).own, undefined);
  const copy = await lib.copy("spell", a.id); assert.equal(copy.own.shelf, "My Press", "a copy of one's own stays beside it");
  const d = await lib.put({ kind: "spell", id: a.id, rev: (await lib.get("spell", a.id)).rev, own: { shelf: "", notes: "" } }); assert.equal(d.own, undefined, "an empty name takes it away");
});
