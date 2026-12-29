// Run from repository root: node --test app/tests/storage/shipped.test.js
// The three collections that come with the application, in a server that plays from the database: they are there with no command, whatever the
// Workshop's switches say; every game uses the free rules and its campaign at a version that is written down; what is on the table points at
// its entry; the free rules are read from there; and nothing of it is told to a player, shown as installed homebrew, or in the way of a game.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ALL, sample, host, until } = require("./play-workshop-kit.js");
const { folder, installed, opened, raw } = require("./storage-kit.js");
const BuiltIn = require("../../storage/built-in.js");
const Client = require("../../storage/sqlite/client.js");
const Collections = require("../../storage/sqlite/collections.js");
const Generations = require("../../storage/sqlite/generations.js");
const Actors = require("../../storage/repositories/actors.js");
const Content = require("../../storage/repositories/content.js");
const Games = require("../../storage/repositories/games.js");
const Packs = require("../../engine/built-in-packs.js");
const Shipped = require("../../storage/shipped.js");

const PACKS = path.join(__dirname, "../../../campaigns"), CATALOGS = path.join(__dirname, "../../catalogs/srd-5.1"), SRD = "srd-5-1", GOBLIN = SRD + ":monster:goblin", CANDY = "Candy of Strength";
const CAMPAIGNS = [["halloween-haunted-mansion", "Halloween Haunted Mansion", "Ghost"], ["winter-wonderland", "Winter Wonderland", "Ember Imp"]], there = id => fs.existsSync(path.join(PACKS, id));
const read = (data, sql) => raw(Generations.databaseFile(data, Generations.inspect(data).generation), db => db.prepare(sql).all().map(r => ({ ...r })));
const uses = (data, game) => read(data, `SELECT s.source_id AS id, r.version_label AS version FROM game_releases g JOIN releases r USING (release_id) JOIN content_sources s ON s.source_key = g.source_key WHERE g.game_id = '${game}' ORDER BY 1`).map(r => [r.id, r.version]);
const versions = () => new Map(BuiltIn.load().map(c => [c.id, c.version]));
const linked = (h, what, names) => until(what, () => { const rows = read(h.data, "SELECT coalesce(name, label) AS name, definition_key AS key FROM actors UNION ALL SELECT name, definition_key FROM held_items"); return names.every(([n, key]) => rows.some(r => r.name === n && r.key === key)) && rows; });
// every row is as it would be made now: the server is stopped meanwhile
async function sound(h, game) { const s = await Client.open(h.data); try { const c = await Actors.create(s).check(game); assert.deepEqual([c.state, c.wrong], ["ready", []]); return await Actors.create(s).dm().listMagicItems(game); } finally { await s.close(); } }

for (const [id, title, monster] of CAMPAIGNS) for (const from of ["a new installation", "games that were in files"])
test(`${title}, ${from}: set up with no command, linked, the same rules as from files, and the same after a restart`, { timeout: 300000, skip: !there(id) && "no such campaign here" }, async t => {
  const fresh = from === "a new installation", h = await host(t, { packs: PACKS, env: fresh ? { GAME_STORAGE: "auto" } : {} });
  const { ref } = (await h.good("/api/library/campaigns")).find(c => c.id === id), mine = await h.good("/api/games", { campaign: ref, name: "This table" }), game = mine.game.id; h.key = mine.dmKey; await h.join();
  const map = h.dm.state().map, kinds = ["weapon", "armor", "item", "magic-item", "spell", "feat", "condition"], lists = async () => JSON.stringify(await Promise.all(kinds.map(k => h.list(k))));
  const dressed = async () => {
    await h.act({ type: "add", brew: GOBLIN, map, x: 0.3, y: 0.3 }); await h.act({ type: "add", name: monster + " 2", kind: "monster", map, x: 0.4, y: 0.4, hpMax: 9, url: "", hidden: true });
    await h.act({ type: "add", name: "Somebody of my own", kind: "monster", map, x: 0.5, y: 0.5, hpMax: 9, url: "" });
    for (const name of ["Longsword", "Bag of Holding", "My aunt's bag", ...(id.startsWith("hall") ? [CANDY] : [])]) await h.act({ type: "partyLoot", op: "add", name, qty: 1 });
  };
  if (!fresh) { await dressed(); const before = await lists();
    // from files a change is written a moment later, and on Windows a server that is stopped is ended at once
    await until("the game is in its file", () => { try { const text = fs.readFileSync(path.join(h.data, "games", game, "state.json"), "utf8"); JSON.parse(text); return text.includes("My aunt's bag") && (!id.startsWith("hall") || text.includes(CANDY)); } catch { return false; } });
    await h.stop(); await h.start({ env: { GAME_STORAGE: "auto" } }); assert.equal(await lists(), before, "the same options, order and values"); } else await dressed();
  const rows = await linked(h, "what is on the table is linked", [["Goblin", GOBLIN], [monster + " 2", id + ":monster:" + monster.toLowerCase().replace(/ /g, "-")], ["Longsword", SRD + ":weapon:longsword"], ["Bag of Holding", SRD + ":magic-item:bag-of-holding"],
    ...(id.startsWith("hall") ? [[CANDY, id + ":magic-item:candy-of-strength"]] : [])]); // a candy is a magic item of 5e: the entry that was a plain item in an earlier version is not the one
  for (const own of ["Somebody of my own", "My aunt's bag"]) assert.equal(rows.find(r => r.name === own).key, null, own + " is nobody's");
  assert.ok(rows.filter(r => r.key?.startsWith(id + ":npc:")).length === 2, "the campaign's own people");
  await until("the log", () => /own collections were put in it: the free rules/.test(h.s.output)); assert.doesNotMatch(h.s.output, /not put in the database|could not be put/);
  const wanted = [[id, versions().get(id)], [SRD, versions().get(SRD)]].sort(); assert.deepEqual(uses(h.data, game), wanted); assert.deepEqual(uses(h.data, "main"), [[SRD, versions().get(SRD)]], "a game on another campaign has the free rules alone");
  // a player hears nothing of it: neither the entries that are the DM's alone nor who is hidden on the map
  const ann = await h.player("Ann", mine.game.joinCode), secret = read(h.data, `SELECT definitions.name FROM definitions JOIN releases USING (release_id) JOIN content_sources USING (source_key) WHERE source_id = '${id}' AND dm_only = 1 AND kind IN ('monster', 'feat')`).map(r => r.name).filter(n => n.length > 8);
  assert.ok(secret.length > 5); const heard = JSON.stringify([ann.messages, await h.ask("/api/health", undefined, { as: ann }), await h.ask("/api/catalog", undefined, { as: ann })]);
  for (const word of [...secret.filter(n => id === "winter-wonderland" || !/^(Demon|Skeleton)/.test(n)), "rel_"]) assert.ok(!heard.includes(JSON.stringify(word).slice(1, -1)), "a player is told of " + word);
  // the next start puts nothing in, reads the rules from the database, and everything is as it was
  const options = await lists(), was = read(h.data, "SELECT actor_id, resolution, release_id, definition_key FROM actors ORDER BY 1");
  await h.stop(); const magic = await sound(h, game); assert.deepEqual(magic.filter(m => m.name !== CANDY).map(m => [m.name, m.place, m.definition, m.rarities, m.data.description.length > 0]), [["Bag of Holding", "party", SRD + ":magic-item:bag-of-holding", ["uncommon"], true]]);
  assert.equal(magic.filter(m => m.name === CANDY).length, id.startsWith("hall") ? 1 : 0);
  await h.start(); assert.equal(await lists(), options); assert.doesNotMatch(h.s.output, /own collections were put|free rules are read from/); assert.deepEqual(read(h.data, "SELECT actor_id, resolution, release_id, definition_key FROM actors ORDER BY 1"), was);
});

test("the Workshop: what the server put there is in no list, homebrew that depends on it works, comes and goes, and a copy has the same", { timeout: 300000 }, async t => {
  const pack = { format: "diabolic-vtt-homebrew", schemaVersion: 1, source: { id: "needs-rules", name: "Needs the rules", author: "Somebody" }, packVersion: "1.0.0", ruleset: "5e-2014", license: { id: "CC0-1.0", redistribution: "allowed" }, dependencies: [{ source: SRD, versions: ["5.1-1"] }], entries: [{ kind: "item", id: "odd-lamp", name: "Odd Lamp", data: { text: "It hums." } }] };
  const h = await host(t, { env: { ...ALL, GAME_STORAGE: "auto" } }), srd = [SRD, versions().get(SRD)]; await h.act({ type: "partyLoot", op: "add", name: "Odd Lamp", qty: 1 }); await h.act({ type: "partyLoot", op: "add", name: "Longsword", qty: 1 });
  await linked(h, "the rules", [["Longsword", SRD + ":weapon:longsword"]]);
  const { body } = await h.uses(); assert.deepEqual([body.releases, body.entries], [[], 0]); const listed = await h.good("/api/v1/workshop/sources"); assert.ok(!JSON.stringify(listed).includes(SRD), JSON.stringify(listed).slice(0, 300));
  const { releaseId } = await h.install(pack); assert.equal((await h.use([releaseId])).status, 200); assert.deepEqual(uses(h.data, "main").sort(), [["needs-rules", "1.0.0"], srd]);
  await linked(h, "the homebrew", [["Odd Lamp", "hb-needs-rules:item:odd-lamp"], ["Longsword", SRD + ":weapon:longsword"]]); assert.deepEqual((await h.using()).map(u => u[0]), ["needs-rules"]);
  const copy = await h.good("/api/games/main/duplicate", { name: "Copy" }); assert.deepEqual(uses(h.data, copy.game.id).sort(), [["needs-rules", "1.0.0"], srd]);
  assert.equal((await h.use([], { evenIfUsed: true })).status, 200); assert.deepEqual(uses(h.data, "main"), [srd]); await linked(h, "without the homebrew", [["Odd Lamp", null], ["Longsword", SRD + ":weapon:longsword"]]);
  await h.stop(); await sound(h, "main");
});

test("a broken campaign file, or a version with other contents, is said in the log, and the game is played", { timeout: 300000, skip: !CAMPAIGNS.every(([id]) => there(id)) && "no such campaign here" }, async t => {
  const packs = path.join(folder(t), "packs"); for (const [id] of CAMPAIGNS) fs.cpSync(path.join(PACKS, id, "content"), path.join(packs, id, "content"), { recursive: true });
  fs.copyFileSync(path.join(PACKS, "winter-wonderland/campaign.json"), path.join(packs, "winter-wonderland/campaign.json")); fs.writeFileSync(path.join(packs, "winter-wonderland/content/collection.json"), "{ broken");
  const h = await host(t, { packs, env: { GAME_STORAGE: "auto" } }); await until("the log", () => /games are played all the same: Winter Wonderland/.test(h.s.output)); await h.act({ type: "partyLoot", op: "add", name: "Longsword", qty: 1 });
  await until("the others are there", () => read(h.data, "SELECT source_id AS id FROM content_sources").length === 2);
  // put right, it is added at the next start
  fs.copyFileSync(path.join(PACKS, "winter-wonderland/content/collection.json"), path.join(packs, "winter-wonderland/content/collection.json")); await h.stop(); await h.start(); await until("it came", () => /put in it: Winter Wonderland/.test(h.s.output)); await h.stop(); await sound(h, "main");
});

// ---------- without a server ----------
const published = async (storage, pack) => { const repo = Content.create(storage), [known] = await repo.listCreators({ principal: BuiltIn.PRINCIPAL }), { creatorId } = known ?? await repo.addCreator({ principal: BuiltIn.PRINCIPAL, name: pack.source.author }); const r = await repo.publish(pack, { principal: BuiltIn.PRINCIPAL, creatorId, builtIn: true }); assert.equal(r.status, "published", JSON.stringify(r.findings)); return r.release; };
const small = (packVersion, ...entries) => ({ ...Packs.build("winter-wonderland", {}), source: { ...Packs.build("winter-wonderland", {}).source, id: SRD }, packVersion, entries: entries.map(([id, text]) => ({ kind: "item", id, name: id, data: { text } })) });

test("the free rules out of the database are the files, sign for sign; at the first difference they are not used", () => {
  const { pack } = BuiltIn.load().find(c => c.id === SRD), file = f => JSON.parse(fs.readFileSync(path.join(CATALOGS, f + ".json"), "utf8")), made = Shipped.rulesOf(JSON.parse(JSON.stringify(pack)));
  for (const f of Shipped.FILES) assert.equal(JSON.stringify(made.files[f]), JSON.stringify(file(f)), f); assert.equal(JSON.stringify(made.monsters), JSON.stringify(file("monsters")));
  const other = change => { const p = structuredClone(pack); change(p.entries); return () => Shipped.rulesOf(p); };
  assert.throws(other(e => { e.find(x => x.id === "longsword").data.damage = "1d10"; }), /weapons\.json, longsword/); assert.throws(other(e => { e.splice(e.findIndex(x => x.kind === "spell"), 1); }), /spells\.json/);
  assert.throws(other(e => { e.push({ kind: "spell", id: "new-one", name: "New One", data: {} }); }), /no file has spell:new-one/); assert.throws(other(e => { e.find(x => x.id === "goblin").data.more = 1; }), /monsters\.json, goblin/);
});

test("a game keeps its version, and is moved on only to one that holds it whole", async t => {
  const storage = await opened(t, (await installed(t)).dir), games = Games.create(storage), repo = Content.create(storage), on = async (gameId, release) => { const r = await storage.call("game.ship", { gameId, releases: [release] }); return [r.changed, r.stays.length, (await repo.readGameContent(gameId)).releases.map(x => x.version), (await repo.readGameContent(gameId)).bindings.length]; };
  for (const gameId of ["one", "two"]) await games.addGame({ gameId, ruleset: "5e-2014", layout: "folder" });
  const first = await published(storage, small("5.1-1", ["lamp", "It burns."])); assert.deepEqual(await on("one", first), [true, 0, ["5.1-1"], 1]); assert.deepEqual(await on("one", first), [false, 0, ["5.1-1"], 1], "a second time changes nothing");
  const second = await published(storage, small("5.1-2", ["lamp", "It burns."], ["rope", "It is long."])); assert.deepEqual(await on("one", second), [true, 0, ["5.1-2"], 2]); assert.deepEqual(await on("one", first), [false, 0, ["5.1-2"], 2], "never back");
  // a label that says so is not believed when an entry is another
  const s2 = await opened(t, (await installed(t)).dir); await Games.create(s2).addGame({ gameId: "one", ruleset: "5e-2014", layout: "folder" });
  const old = await published(s2, small("5.1-1", ["lamp", "It burns."])), changed = await published(s2, small("5.1-2", ["lamp", "It is out."])), third = await published(s2, small("6.0-1", ["lamp", "It burns."]));
  await s2.call("game.ship", { gameId: "one", releases: [old] });
  for (const r of [changed, third]) { const done = await s2.call("game.ship", { gameId: "one", releases: [r] }); assert.deepEqual([done.changed, done.stays.map(x => [x.sourceId, x.version])], [false, [[SRD, "5.1-1"]]]); }
  assert.equal(await s2.call("game.ship", { gameId: "none", releases: [old] }).catch(e => e.code), "NOT_FOUND");
});

test("the application's own collections alone are nothing that a person installed", async t => {
  const { dir } = await installed(t), storage = await opened(t, dir); await Games.create(storage).addGame({ gameId: "main", ruleset: "5e-2014", layout: "root" }); const { releases } = await Shipped.stock(storage); assert.ok(releases.has(SRD)); await storage.call("game.ship", { gameId: "main", releases: [...releases.values()] });
  await storage.close(); assert.equal(Collections.look(dir, ["main"]), null);
});
