// Run from repository root: node --test app/tests/storage/campaign-homebrew.test.js
// A campaign of the DM's own with whole classes, effects, conditions, NPCs and packs from the Homebrew Builder (content/homebrew.json), from the
// files and from the database: put in, seen in the Campaign Creator, saved, exported and brought in again, and played.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { host, sample, png, until } = require("./play-workshop-kit.js");
const { raw } = require("./storage-kit.js");
const Generations = require("../../storage/sqlite/generations.js");
const Client = require("../../storage/sqlite/client.js");
const Content = require("../../storage/repositories/content.js");
const B = require("../../engine/homebrew-builder.js");

const notes = x => JSON.parse(sample("lamp-keepers.json")).entries.find(e => e.name === x).data.dmNotes;
const WHOLE = ["Lamplighter", "Steady Light", "Mira Tallow", "Bram Ladder", "Tar-soaked", "Keeper's Satchel"], HB = "/api/homebrew-builder/", NS = B.NAMESPACE + ":";

for (const from of ["files", "database"])
test(`a campaign of one's own with classes, effects, conditions, NPCs and packs, played from ${from}`, { timeout: 300000 }, async t => {
  const h = await host(t, { env: { BUILDERS: "1", ...(from === "database" ? { GAME_STORAGE: "auto" } : {}) } }); let n = 0;
  const { things } = await h.good(HB + "bring", await h.good(HB + "open", { file: JSON.parse(sample("lamp-keepers.json")) })), named = x => things.find(y => y.name === x), keyOf = x => NS + named(x).kind + ":" + named(x).id;
  const camp = await h.good("/api/library/campaigns", { title: "Harbor of Lamps" }), dir = path.join(h.data, "campaigns", "custom", camp.id), file = d => JSON.parse(fs.readFileSync(path.join(d, "content", "homebrew.json"), "utf8"));
  fs.mkdirSync(path.join(dir, "Lairs", "images"), { recursive: true }); fs.writeFileSync(path.join(dir, "Lairs", "images", "01 Quay map.png"), png(200));
  const add = (x, to, more = {}) => h.ask(`/api/builder/${named(x).kind}/${named(x).id}/add`, { operationId: "operation-" + n++, ...to, ...more }), lists = () => h.dm.messages.filter(m => m.catalog).at(-1).catalog, options = async (kind, as) => (await h.list(kind, as)).map(o => o.name);
  for (const x of WHOLE) { const r = await add(x, { campaign: camp.ref }); assert.equal(r.status, 200, x + JSON.stringify(r.body)); }
  assert.equal((await add("Lamplighter", { campaign: camp.ref })).status, 200, "the same thing again changes nothing");
  const kept = file(dir); assert.equal(new Set(kept.entries.map(e => e.kind + e.id)).size, kept.entries.length); assert.ok(kept.entries.some(e => e.name === "Signal Lens"), "what the pack holds came along"); assert.match(kept.license.attribution, /lamp/i);
  await h.good("/api/builder/condition/" + named("Tar-soaked").id, { rev: 1, data: { text: "It is dry now.", does: [] } }, { method: "PUT" });
  assert.equal((await add("Tar-soaked", { campaign: camp.ref })).code, "NAME_TAKEN"); assert.equal((await add("Tar-soaked", { campaign: camp.ref }, { replace: true })).status, 200); assert.equal(file(dir).entries.find(e => e.name === "Tar-soaked").data.text, "It is dry now.");

  // in the Campaign Creator: listed, somebody is placed, and it is saved
  const making = await h.good("/api/games", { campaign: camp.ref, mode: "authoring" }); h.key = making.dmKey; await h.join();
  const { rules } = await h.good("/api/creator"); assert.equal(rules.problem, ""); for (const x of WHOLE) assert.ok(rules.entries.some(e => e.name === x && e.label && !e.editable), x);
  const map = h.dm.state().map; await h.act({ type: "add", map, x: 0.4, y: 0.4, person: keyOf("Mira Tallow") }); await until("Mira stands there", () => h.dm.state().tokens.some(x => x.name === "Mira Tallow"));
  assert.equal((await h.ask("/api/creator/rule/remove", { key: keyOf("Signal Lens") })).code, "IN_USE"); await h.good("/api/creator/rule/remove", { key: keyOf("Bram Ladder") }); await until("Bram is off the list", () => lists().homebrewPeople.length === 1);
  assert.equal((await add("Bram Ladder", { campaign: camp.ref })).status, 200); await until("and on it again", () => lists().homebrewPeople.length === 2); // into the campaign and the session that is open
  await h.good("/api/games/" + making.game.id + "/save-to-library", {}); for (const x of WHOLE) assert.ok(file(dir).entries.some(e => e.name === x), x + " after saving");

  // out as a ZIP, and in again as another campaign
  const zip = await h.ask("/api/library/export?ref=" + encodeURIComponent(camp.ref), undefined, { raw: true }); assert.equal(zip.status, 200, zip.bytes.toString("utf8").slice(0, 300));
  const other = await h.good("/api/library/import?title=Second%20harbor", zip.bytes); assert.notEqual(other.id, camp.id); const ref = "custom/" + other.id;

  // a game of it
  const mine = await h.good("/api/games", { campaign: ref, name: "Lamp night" }), game = mine.game.id; h.key = mine.dmKey; await h.join();
  const ann = await h.player("Ann", mine.game.joinCode), play = async () => {
    assert.ok((await options("class")).includes("Lamplighter")); for (const x of ["Keeper's Satchel", "Signal Lens"]) assert.ok((await options("item")).includes(x), x);
    assert.deepEqual(lists().homebrewPeople.map(p => p.name).sort(), ["Bram Ladder", "Mira Tallow"]); assert.deepEqual(lists().homebrewConditions.map(c => c.name), ["Tar-soaked"]);
    await until("the effects", () => h.dm.messages.some(m => m.type === "homebrewEffects" && m.effects.some(e => e.name === "Steady Light")));
  };
  await play(); assert.equal(fs.existsSync(path.join(h.data, "games", game, "state.json")) && /builderEntries/.test(fs.readFileSync(path.join(h.data, "games", game, "state.json"), "utf8")), false, "the campaign has them, not the saved game");
  // who stood on the map when the campaign was saved is the same person here: there once, and the DM's notes with them
  const mira = h.dm.state().sheets.filter(s => s.name === "Mira Tallow"); assert.equal(mira.length, 1); assert.equal(mira[0].brew, keyOf("Mira Tallow")); assert.equal(h.dm.state().peopleNotes[mira[0].id], notes("Mira Tallow"));
  const at = h.dm.state().map; assert.equal((await h.ask("/api/action", { type: "add", map: at, person: keyOf("Mira Tallow") })).status, 400, "she is on the map already");
  await h.act({ type: "add", map: at, x: 0.2, y: 0.2, person: keyOf("Bram Ladder") }); await until("Bram", () => h.dm.state().tokens.some(x => x.name === "Bram Ladder"));
  await h.act({ type: "update", id: h.dm.state().tokens.find(x => x.name === "Bram Ladder").id, conds: [keyOf("Tar-soaked")] }); await until("tar", () => h.dm.state().ownConditions?.[keyOf("Tar-soaked")]);
  for (const x of ["Mira Tallow", "Bram Ladder"]) assert.ok(!JSON.stringify(ann.messages).includes(notes(x)), "a player is not sent the DM's notes");
  // the game takes a newer one in place of the campaign's, which stays as it is
  const own = JSON.parse(sample("lamp-keepers.json")).entries.find(e => e.name === "Steady Light").data; await h.good("/api/builder/effect/" + named("Steady Light").id, { rev: 1, data: own, name: "Steadier Light" }, { method: "PUT" });
  assert.equal((await add("Steady Light", { game })).code, "NAME_TAKEN"); assert.equal((await add("Steady Light", { game }, { replace: true })).status, 200);
  const effects = () => h.dm.messages.filter(m => m.type === "homebrewEffects").at(-1).effects.map(e => e.name); await until("the newer one", () => effects().includes("Steadier Light") && !effects().includes("Steady Light"));
  assert.ok(file(path.join(h.data, "campaigns", "custom", other.id)).entries.some(e => e.name === "Steady Light"));

  if (from === "database") {
    const have = () => raw(Generations.databaseFile(h.data, Generations.inspect(h.data).generation), db => db.prepare("SELECT DISTINCT d.kind || ' ' || d.name AS e FROM releases r JOIN content_sources s USING (source_key) JOIN definitions d USING (release_id) WHERE s.source_id = 'campaign-" + other.id + "'").all().map(r => r.e));
    await until("they are in the tables", () => ["class Lamplighter", "effect Steady Light", "npc Mira Tallow", "condition Tar-soaked", "item Keeper's Satchel", "item Signal Lens"].every(e => have().includes(e)));
    assert.doesNotMatch(h.s.output, /could not be sorted|was not put in/);
    await h.stop(); const s = await Client.open(h.data); try { assert.deepEqual((await Content.create(s).checkDetails()).wrong, []); } finally { await s.close(); }
  } else await until("saved", () => /Steadier Light/.test(fs.readFileSync(path.join(h.data, "games", game, "state.json"), "utf8")) && /tar-soaked/.test(fs.readFileSync(path.join(h.data, "games", game, "state.json"), "utf8")));
  // after a restart, also with the builders off
  await h.start({ env: { ...h.env, BUILDERS: "" } }); assert.ok((await options("class")).includes("Lamplighter")); assert.equal(lists().homebrewPeople.length, 2); assert.ok(h.dm.state().ownConditions[keyOf("Tar-soaked")]);
});

test("the campaign's file: what cannot be used is left out and said, and one saved elsewhere can be put there", () => {
  const pack = JSON.parse(sample("lamp-keepers.json")), read = v => B.readCampaign(typeof v === "string" ? v : JSON.stringify(v));
  const all = read(pack); assert.deepEqual(all.problems, []); assert.equal(all.entries.length, pack.entries.length); assert.ok(JSON.stringify(all.entries).includes(NS + "item:signal-lens"));
  const lens = read({ ...pack, entries: pack.entries.filter(e => e.id !== "signal-lens") }); assert.ok(!lens.entries.some(e => e.id === "keepers-satchel")); assert.match(lens.problems.join(), /Keeper's Satchel.*not in the file/);
  const odd = read({ ...pack, entries: [...pack.entries, { kind: "spell", id: "odd", name: "Odd", data: { level: 77 } }, 5] }); assert.equal(odd.entries.length, pack.entries.length); assert.match(odd.problems.join(), /Odd/);
  for (const bad of ["{", "[]", "{}", '{"source":{"id":"x"}}']) { const r = read(bad); assert.deepEqual(r.entries, []); assert.equal(r.problems.length, 1, bad); }
  assert.deepEqual(read(""), { entries: [], credit: "", problems: [] });
});
