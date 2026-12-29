// Run from repository root: node --test app/tests/storage/own-campaigns.test.js
// Campaigns that people make or bring in, on a server that plays from the database: what is in them is sorted into the same tables as the
// free rules, as a collection of their own, while they are made; the games of them point at it; what nothing needs any more goes.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { until } = require("../storage-fixture-kit.js");
const { folder, raw } = require("./storage-kit.js");
const { host } = require("./play-workshop-kit.js");
const Pack = require("../../storage/own-campaigns-pack.js");
const Client = require("../../storage/sqlite/client.js");
const Content = require("../../storage/repositories/content.js");
const Actors = require("../../storage/repositories/actors.js");
const Collections = require("../../storage/sqlite/collections.js");
const Generations = require("../../storage/sqlite/generations.js");

const ROOT = path.join(__dirname, "../../.."), PACKS = path.join(ROOT, "campaigns"), STARTER = path.join(ROOT, "VTT Engine/Starter Campaign"), AUTO = { GAME_STORAGE: "auto" }, TIME = { timeout: 300000 };
const read = (data, sql) => raw(Generations.databaseFile(data, Generations.inspect(data).generation), db => db.prepare(sql).all().map(r => ({ ...r })));
const OURS = "releases r JOIN content_sources s USING (source_key) JOIN creators c USING (creator_id)", MADE = " c.principal = 'system:campaigns'";
const releases = data => read(data, `SELECT s.source_id AS id, s.name, r.release_id AS release FROM ${OURS} WHERE${MADE} ORDER BY 1, 3`);
const entries = (data, source) => read(data, `SELECT DISTINCT d.kind, d.name FROM ${OURS} JOIN definitions d USING (release_id) WHERE${MADE} AND s.source_id = '${source}' ORDER BY 1, 2`).map(e => e.kind + " " + e.name);
const rows = data => read(data, "SELECT coalesce(name, label) AS name, definition_key AS key FROM actors UNION ALL SELECT name, definition_key FROM held_items");
const linked = (h, name, key) => until(name + " is linked", () => rows(h.data).some(r => r.name === name && r.key === key));
async function sound(h, games) { // every row is as it would be made now, and the detail tables say what the entries say
  const s = await Client.open(h.data); try { for (const g of games) { const c = await Actors.create(s).check(g); assert.deepEqual([c.state, c.wrong], ["ready", []]); } assert.deepEqual((await Content.create(s).checkDetails()).wrong, []); assert.ok((await s.call("database.check")).ok); } finally { await s.close(); }
}

test("a campaign is sorted into the tables while it is made, its games use what is in their copy, and it goes with the last of them", TIME, async t => {
  const h = await host(t, { env: AUTO });
  const draft = await h.good("/api/library/campaigns", { title: "Harbor of Bells" }), making = await h.good("/api/games", { campaign: draft.ref, mode: "authoring" }); h.key = making.dmKey; await h.join();
  const make = (what, input) => h.good("/api/creator/" + what, input), ns = "hb-campaign-harbor-of-bells:";
  await make("rule", { kind: "magic-item", name: "Bell of Tides", text: "It rings before a storm.", rarity: ["rare"] }); await make("rule", { kind: "spell", name: "Salt Veil", level: 2, school: "abjuration" });
  await make("creature", { role: "monster", name: "Bell Wraith", ac: 13, hp: 27, description: "It hates the noon bell.", attacks: [{ name: "Toll", kind: "melee", reach: 5, damage: "1d8+2", damageType: "thunder" }], attackBonus: 4 });
  await make("creature", { role: "npc", name: "Ada Quill", ac: 11, hp: 9, description: "The harbor master." });
  await make("handout", { name: "Tide table", text: "High water at six." }); await make("handout", { name: "Slow healing", text: "A long rest heals half.", houseRule: true });
  const all = ["lore Tide table", "magic-item Bell of Tides", "mechanic Slow healing", "monster Bell Wraith", "npc Ada Quill", "spell Salt Veil"];
  await until("it is in the tables", () => all.every(e => entries(h.data, "campaign-harbor-of-bells").includes(e)));
  assert.deepEqual(read(h.data, `SELECT rarity FROM magic_item_rarities WHERE public_id = '${ns}magic-item:bell-of-tides'`), [{ rarity: "rare" }]); assert.deepEqual(read(h.data, `SELECT DISTINCT level, school FROM spell_details WHERE public_id = '${ns}spell:salt-veil'`), [{ level: 2, school: "abjuration" }]);
  assert.deepEqual(read(h.data, `SELECT DISTINCT kind, item_group AS name FROM campaign_details WHERE public_id LIKE '${ns}%' ORDER BY 1`), [{ kind: "lore", name: "Handouts" }, { kind: "mechanic", name: "House rules" }]);
  assert.deepEqual(read(h.data, `SELECT DISTINCT form, ac, hp FROM monster_details WHERE public_id = '${ns}monster:bell-wraith'`), [{ form: "levels", ac: 13, hp: 27 }]);
  // changed again and again: an earlier version that no game uses goes
  for (const [i, text] of ["It rings.", "It rings twice.", "It rings three times."].entries()) { await make("rule", { key: "magic-item:bell-of-tides", name: "Bell of Tides", text }); await until("change " + i, () => read(h.data, `SELECT body FROM definitions WHERE public_id = '${ns}magic-item:bell-of-tides'`).some(d => JSON.parse(d.body).text === text)); }
  await until("the earlier ones are gone", () => releases(h.data).length <= 2); // the library's, which has nothing yet, and that of the game it is made in
  await h.good("/api/games/" + making.game.id + "/save-to-library", {});
  const played = await h.good("/api/games", { campaign: draft.ref, name: "Bell night" }); h.key = played.dmKey; await h.join(); const map = h.dm.state().map;
  await h.act({ type: "add", name: "Bell Wraith", kind: "monster", map, x: 0.4, y: 0.4, hpMax: 27, url: "", hidden: true }); await h.act({ type: "partyLoot", op: "add", name: "Bell of Tides", qty: 1 });
  await linked(h, "Bell Wraith", ns + "monster:bell-wraith"); await linked(h, "Bell of Tides", ns + "magic-item:bell-of-tides"); assert.equal(releases(h.data).length, 1, "the library, the game it was made in and the one that is played have the same");
  // a player hears nothing of it, and the Workshop's words for homebrew do not come up
  const ann = await h.player("Ann", played.game.joinCode), heard = JSON.stringify([ann.messages, await h.ask("/api/catalog", undefined, { as: ann })]); for (const word of ["Bell Wraith", "Slow healing", "system:campaigns", "rel_"]) assert.ok(!heard.includes(word), word);
  // a start changes nothing; the DM's changes for the next game do not reach the one that is played
  await h.stop(); await sound(h, [played.game.id, making.game.id]); const before = releases(h.data); await h.start(); await h.good("/api/games/" + making.game.id + "/resume", {}, { headers: { "x-game-key": played.dmKey + "," + making.dmKey } }); h.key = making.dmKey; await h.join();
  assert.deepEqual(releases(h.data), before); await make("creature/remove", { role: "monster", name: "Bell Wraith" }); await until("a version without it", () => releases(h.data).length === 2);
  assert.deepEqual(rows(h.data).filter(r => r.name === "Bell Wraith").map(r => r.key), [ns + "monster:bell-wraith"]);
  await h.good("/api/games/main/resume", {}); for (const g of [played, making]) await h.good("/api/games/" + g.game.id + "/delete", {}, { headers: { "x-game-key": g.dmKey } }); await h.good("/api/library/campaigns/delete", { ref: draft.ref }, { headers: { "x-game-key": "" } });
  await until("nothing of it is left", () => !releases(h.data).length && !read(h.data, "SELECT 1 FROM content_sources WHERE source_id = 'campaign-harbor-of-bells'").length);
  assert.doesNotMatch(h.s.output, /could not be sorted|was not put in/); await h.stop(); await sound(h, ["main"]);
});

test("what the builders add to a campaign is sorted into the tables at once", TIME, async t => {
  const h = await host(t, { env: { ...AUTO, BUILDERS: "1" } }), camp = await h.good("/api/library/campaigns", { title: "Harbor of Bells" });
  const { id: _id, name: _name, ...goblin } = require("../../catalogs/srd-5.1/monsters.json").find(m => m.name === "Goblin");
  const things = [["magic-item", "Bell of Tides", { text: "It hums.", rarity: ["rare"] }], ["magic-item", "Lamp of Fog", { text: "It glows." }], ["monster", "Snow Goblin", goblin]];
  for (const [i, [kind, name, data]] of things.entries()) { // each by itself: the first may come in with the new campaign
    const made = await h.good("/api/builder/" + kind, { name, data });
    await h.good("/api/builder/" + kind + "/" + made.id + "/add", { operationId: "operation-" + i, campaign: camp.ref });
    await until(name + " is in the tables", () => entries(h.data, "campaign-harbor-of-bells").includes(kind + " " + name));
  }
});

test("a change made in a game that is played goes into the tables of its campaign when the DM puts it into the library", TIME, async t => {
  const h = await host(t, { env: AUTO }), camp = await h.good("/api/library/campaigns", { title: "Harbor of Bells" }), making = await h.good("/api/games", { campaign: camp.ref, mode: "authoring" }); h.key = making.dmKey; await h.join();
  await h.good("/api/games/" + making.game.id + "/save-to-library", {}); const played = await h.good("/api/games", { campaign: camp.ref }); h.key = played.dmKey; await h.join();
  const put = async () => { const seen = await h.good("/api/creator/library"); assert.deepEqual(seen.items.map(i => i.key), ["rule:spell:salt-veil"]); assert.deepEqual((await h.good("/api/creator/library", { to: "same", keys: ["rule:spell:salt-veil"], seen: seen.seen })).sent, ["Salt Veil"]); };
  await h.good("/api/creator/rule", { kind: "spell", name: "Salt Veil", level: 2, school: "abjuration" }); await put(); await until("it is in the tables", () => entries(h.data, "campaign-harbor-of-bells").includes("spell Salt Veil"));
  await h.good("/api/creator/rule", { key: "spell:salt-veil", name: "Salt Veil", text: "Thicker now." }); await until("the game has another version than the library", () => releases(h.data).length === 2);
  await put(); await until("the library, the Create session and the game have the same", () => releases(h.data).length === 1);
  const next = await h.good("/api/games", { campaign: camp.ref }); await h.stop(); await sound(h, [played.game.id, next.game.id]);
});

test("campaigns that are there already come in with the games, a copy of a campaign of the application is whole and its own, and the way back leaves them out", TIME, async t => {
  const h = await host(t, { packs: PACKS, content: STARTER, env: {} }), list = await h.good("/api/library/campaigns"), halloween = list.find(c => c.id === "halloween-haunted-mansion"), games = {};
  const start = async (ref, name) => { const g = await h.good("/api/games", { campaign: ref, name }); h.key = g.dmKey; await h.join(); games[name] = g; return g.game.id; };
  const copy = await h.good("/api/library/campaigns/duplicate", { ref: halloween.ref, title: "My mansion" }), own = await start(copy.ref ?? copy.campaign.ref, "Mine"), map = h.dm.state().map;
  await h.act({ type: "add", name: "Ghost 2", kind: "monster", map, x: 0.4, y: 0.4, hpMax: 9, url: "", hidden: true }); await h.act({ type: "partyLoot", op: "add", name: "Candy of Strength", qty: 1 });
  const theirs = await start(halloween.ref, "Theirs"), pinned = path.join(h.data, "games", theirs, "campaign"); await h.act({ type: "partyLoot", op: "add", name: "Wisp Lantern", qty: 1 });
  // from files a change is written a moment later, and on Windows a server that is stopped is ended at once
  const written = (game, ...words) => until("the game is in its file", () => { try { const text = fs.readFileSync(path.join(h.data, "games", game, "state.json"), "utf8"); JSON.parse(text); return words.every(w => text.includes(w)); } catch { return false; } });
  await written(own, "Ghost 2", "Candy of Strength"); await written(theirs, "Wisp Lantern"); await h.stop();
  // what was changed in the copy that one game has of a campaign of the application
  const file = path.join(pinned, "content", "rules-catalog.json"), rules = JSON.parse(fs.readFileSync(file)); rules.entries.push({ kind: "magic-item", id: "wisp-lantern", name: "Wisp Lantern", text: "It hums." }); fs.writeFileSync(file, JSON.stringify(rules));
  await h.start({ env: AUTO }); await until("they were sorted", () => /campaigns made here were sorted into its lists/.test(h.s.output));
  const ns = "hb-campaign-my-mansion:"; await linked(h, "Ghost 2", ns + "monster:ghost"); await linked(h, "Candy of Strength", ns + "magic-item:candy-of-strength"); await linked(h, "Wisp Lantern", "hb-table-halloween-haunted-mansion:magic-item:wisp-lantern");
  assert.deepEqual(entries(h.data, "table-halloween-haunted-mansion"), ["magic-item Wisp Lantern"], "only what is another there"); assert.ok(entries(h.data, "campaign-my-mansion").length > 240);
  assert.ok(entries(h.data, "campaign-" + list.find(c => c.id !== halloween.id && !c.id.startsWith("winter")).id).includes("monster Goblin Scout"), "the folder that the first game is played on");
  assert.deepEqual(raw(Generations.databaseFile(h.data, Generations.inspect(h.data).generation), db => Collections.about(db, ["main", own, theirs])), null, "nobody installed anything");
  await h.stop(); await sound(h, ["main", own, theirs]);
  await h.start({ env: { GAME_STORAGE: "files" } }); assert.match(h.s.output, /in files again/); assert.equal(JSON.parse(fs.readFileSync(file)).entries.at(-1).name, "Wisp Lantern"); assert.deepEqual(releases(h.data), [], "the folders are all that is needed");
});

test("what cannot be an entry is left out with a word, a broken file spoils nothing else, and names without letters get an id", () => {
  const dir = folder(), put = (f, v) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), typeof v === "string" ? v : JSON.stringify(v)); };
  put("content/rules-catalog.json", { version: 1, entries: [{ kind: "item", id: "rope", name: "Rope" }, { kind: "item", id: "Bad Id", name: "Odd" }, { kind: "starship", id: "x", name: "Ship" }] }); put("content/game-start.json", "{ not JSON");
  put("Handout Notes/手紙.md", "# 手紙\n\nHello."); put("Handout Notes/Long.md", "# Long\n\n" + "word ".repeat(5000)); put("content/monster-profiles/Blob.json", { version: 1 });
  const { pack, left } = Pack.make({ dir, id: "odd", title: "Odd one" });
  assert.deepEqual(pack.entries.map(e => e.kind + " " + e.name), ["item Rope", "lore Long", "lore 手紙"]); assert.match(pack.entries.at(-1).id, /^x-[0-9a-f]{10}$/); assert.equal(left.length, 4, left.join("\n")); assert.match(left.join("\n"), /game-start\.json could not be read/);
  const mark = Pack.markOf(dir); assert.equal(Pack.markOf(dir), mark); put("content/game-start.json", { version: 1, sheets: [] }); assert.notEqual(Pack.markOf(dir), mark);
  assert.equal(Pack.make({ dir: path.join(dir, "nowhere"), id: "none", title: "None" }).pack, null); assert.ok(Pack.make({ dir, id: "a".repeat(80), title: "" }).pack.source.id.length <= 77);
});

test("things of a campaign that name others by their whole key: a pack of gear, and a magic item made from a weapon", () => {
  const dir = folder(), file = path.join(dir, "content", "rules-catalog.json"); fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ version: 1, entries: [{ kind: "item", id: "lens", name: "Lens" }, { kind: "item", id: "satchel", name: "Satchel", pack: true, contents: [{ id: "campaign:item:lens", quantity: 1 }, { id: "srd-5-1:item:torch", quantity: 5 }] },
    { kind: "magic-item", id: "blade", name: "Blade", baseItem: { kind: "weapon", ids: ["longsword"] } }] }));
  const { pack, left } = Pack.make({ dir, id: "gear", title: "Gear" }); assert.deepEqual(left, []); assert.equal(pack.entries.length, 3);
  const read = Pack.references(pack), of = id => { const e = pack.entries.find(x => x.id === id); return read[e.kind](e).map(r => [r.ref, r.relation]); };
  assert.deepEqual(of("satchel"), [["hb-campaign-gear:item:lens", "contains"]]); assert.deepEqual(of("blade"), []);
});
