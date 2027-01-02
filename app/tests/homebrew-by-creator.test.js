// Run from repository root: node --test app/tests/homebrew-by-creator.test.js
// The installed homebrew is in every game without anybody pressing a button, a DM's "not in this game" stays, and everything goes by its
// creator's name: the lists, the monster list, and Browse by creator (engine/workshop-library.js, client/workshop.js, docs/workshop.md).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const UI = require("../client/workshop.js");
const Builder = require("../client/builder-core.js");
const Rules = require("../engine/rules-catalog.js");
const Kinds = require("../engine/homebrew-kinds.js");
const Library = require("../client/shell/library.js");
const { game, until } = require("./auth-kit.js");

const W = "/api/v1/workshop", key = () => crypto.randomUUID(), ROOT = path.join(__dirname, "../..");
const community = id => fs.readFileSync(path.join(ROOT, "homebrew", id, "collection.json"));
const CREATORS = ["Dungeon Masters Lair", "Icearrow Games", "The Forgotten Guild"], FOLDERS = ["icearrowgames", "dungeonmasterslair", "theforgottenguild"];
const pack = (id, author, entries, version = "1.0.0") => Buffer.from(JSON.stringify({ format: "diabolic-vtt-homebrew", schemaVersion: 1, source: { id, ...(author ? { author } : {}), url: "https://example.org/" + id }, packVersion: version, ruleset: "5e-2014", license: { id: "CC0-1.0", redistribution: "allowed" }, entries }));
const item = id => ({ kind: "item", id, name: id, data: { text: "A thing called " + id + "." } });

async function table(t) {
  const s = await game(t, { mode: "trusted", env: { WORKSHOP: "1", WORKSHOP_STORE: "1" } });
  s.join = async (more = "") => { s.screenNow = await s.screen(null, "role=dm&name=DM" + more); s.dm = { "x-connection": s.screenNow.id }; };
  await s.join();
  s.get = async p => { const [status, body] = await s.req(p, { headers: s.dm }); assert.equal(status, 200, p + " " + JSON.stringify(body)); return body; };
  s.install = async bytes => {
    const [, { id }] = await s.req(W + "/imports", { method: "POST", headers: { ...s.dm, "idempotency-key": key() }, body: { purpose: "content", fileName: "a.json", declaredBytes: bytes.length } });
    await fetch(s.base + W + "/imports/" + id + "/file", { method: "PUT", body: bytes, headers: s.dm });
    const [job, tag] = await until("checked", async () => { const [, j, r] = await s.req(W + "/imports/" + id, { headers: s.dm }); return j.state === "ready" && [j, r.headers.get("etag")]; });
    const [status, done] = await s.req(W + "/imports/" + id + "/install", { method: "POST", headers: { ...s.dm, "if-match": tag, "idempotency-key": key() }, body: { digest: job.preview.digest } });
    assert.equal(status, 201, JSON.stringify(done)); return done.releaseId;
  };
  s.sources = async () => (await s.get(W + "/sources")).sources;
  s.inGame = async () => (await s.sources()).filter(c => c.inGame).map(c => c.creator).sort();
  s.use = async releases => {
    const at = W + "/games/" + (await s.get(W + "/capabilities")).game + "/sources", [, , r] = await s.req(at, { headers: s.dm });
    const [status, why] = await s.req(at, { method: "PUT", headers: { ...s.dm, "if-match": r.headers.get("etag"), "idempotency-key": key() }, body: { releases } });
    assert.equal(status, 200, JSON.stringify(why));
  };
  s.begin = async name => {
    const [campaign] = await s.get("/api/library/campaigns");
    const [status, made] = await s.req("/api/games", { method: "POST", headers: s.dm, body: { campaign: campaign.ref, name } });
    assert.equal(status, 201, JSON.stringify(made)); await s.join("&gamekey=" + encodeURIComponent(made.dmKey)); s.dm["x-game-key"] = made.dmKey; return made.game.id;
  };
  return s;
}

test("the three community collections are in the game once installed, and in a new game, under their creators' names", async t => {
  const s = await table(t);
  for (const id of FOLDERS) await s.install(community(id));
  assert.deepEqual(await s.inGame(), CREATORS, "nobody pressed anything");

  const spells = (await s.get("/api/rules-catalog?kind=spell&role=dm")).options.filter(o => o.source === "homebrew");
  assert.deepEqual([...new Set(spells.map(o => o.by))].sort(), ["Dungeon Masters Lair", "The Forgotten Guild"]);
  const items = (await s.get("/api/rules-catalog?kind=magic-item&role=dm")).options.filter(o => o.source === "homebrew");
  assert.deepEqual([...new Set(items.map(o => o.by))].sort(), CREATORS);

  const monsters = await until("monsters listed", async () => { const m = s.screenNow.messages.filter(x => x.catalog).at(-1); return m && (m.catalog.homebrew || []).length === 119 && m.catalog.homebrew; }, 30000);
  assert.deepEqual([...new Set(monsters.map(m => m.collection.author))].sort(), ["Dungeon Masters Lair", "The Forgotten Guild"]);

  const player = await s.screen(null, "role=player&name=Ann");
  assert.equal((await s.req(W + "/browse", { headers: { "x-connection": player.id } }))[0], 403, "the DM's");

  await s.begin("Second table");
  // (played from the database a new game gets them just after it is made: the screens are told)
  await until("a new game has them too", async () => (await s.inGame()).length === CREATORS.length, 30000);
  assert.deepEqual(await s.inGame(), CREATORS);
  await until("with their entries in the lists", async () => (await s.get("/api/rules-catalog?kind=spell&role=dm")).options.filter(o => o.source === "homebrew").length === spells.length, 30000);

  // Browse by creator: what each made, by kind, with a card for each
  const { creators } = await s.get(W + "/browse");
  assert.deepEqual(creators.map(c => c.creator), CREATORS);
  const counted = c => c.collections.flatMap(x => x.entries).reduce((n, e) => ({ ...n, [e.kind]: (n[e.kind] || 0) + 1 }), {});
  assert.deepEqual(counted(creators[0]), { "magic-item": 158, spell: 79, monster: 99 });
  assert.deepEqual(counted(creators[1]), { "magic-item": 63 });
  assert.deepEqual(counted(creators[2]), { "magic-item": 7, spell: 4, monster: 20, race: 2, subclass: 2, lore: 1 });
  assert.ok(creators.every(c => c.links.length === 1 && c.links[0].startsWith("https://www.instagram.com/")));
  for (const [kind, has] of [["magic-item", "option"], ["spell", "option"], ["monster", "page"], ["race", "option"], ["subclass", "option"], ["lore", "option"]]) {
    const coll = creators[2].collections[0], entry = coll.entries.find(e => e.kind === kind);
    const card = await s.get(W + "/browse/entry?release=" + coll.release + "&key=" + encodeURIComponent(entry.key));
    assert.deepEqual([card.name, card.creator], [entry.name, "The Forgotten Guild"], kind);
    assert.ok(card[has], kind + " has its " + has);
    assert.match(UI.cardHtml(card), /By The Forgotten Guild/); assert.doesNotMatch(UI.cardHtml(card), /https?:|Original post/, "the card names the creator and shows no address");
  }
  const [status] = await s.req(W + "/browse/entry?release=rel_" + "0".repeat(32) + "&key=hb-icearrowgames:item:none", { headers: s.dm });
  assert.equal(status, 404);
});

test("a collection a DM switched off stays off: after a restart, another install and in a copy; a new game has it", async t => {
  const s = await table(t), one = await s.install(pack("harbor", "Harbor Lab", [item("lens")])), two = await s.install(pack("tide", "Tide Shop", [item("bell")]));
  await s.use([two]);
  assert.deepEqual(await s.inGame(), ["Tide Shop"]);
  await s.stop(); await s.start(); await s.join();
  assert.deepEqual(await s.inGame(), ["Tide Shop"], "a start switches nothing on");
  await s.install(pack("deep", "Deep Sea", [item("rope")]));
  assert.deepEqual(await s.inGame(), ["Deep Sea", "Tide Shop"]);
  await s.install(pack("harbor", "Harbor Lab", [item("lens"), item("oar")], "2.0.0"));
  assert.deepEqual(await s.inGame(), ["Deep Sea", "Tide Shop"], "nor does another version of it");

  const [, copy] = await s.req("/api/games/main/duplicate", { method: "POST", headers: s.dm, body: { name: "Copy" } });
  const [, resumed] = await s.req("/api/games/" + copy.game.id + "/resume", { method: "POST", headers: { ...s.dm, "x-game-key": copy.dmKey || "" } });
  assert.ok(!resumed.error, JSON.stringify(resumed));
  await s.join("&gamekey=" + encodeURIComponent(copy.dmKey)); s.dm["x-game-key"] = copy.dmKey;
  assert.deepEqual(await s.inGame(), ["Deep Sea", "Tide Shop"], "the copy has the same switched off");

  await s.begin("Fresh");
  await until("the new game has them", async () => (await s.inGame()).length === 3, 30000);
  assert.deepEqual(await s.inGame(), ["Deep Sea", "Harbor Lab", "Tide Shop"]);
  // switched on again, it is as any other
  await s.use((await s.sources()).map(c => c.releases.at(-1).releaseId));
  assert.ok(one && (await s.inGame()).length === 3);
});

test("a game that was there before gets what is installed when the server starts", async t => {
  const s = await table(t);
  await s.install(pack("harbor", "Harbor Lab", [item("lens")]));
  await s.stop();
  // as a server from before this change left it: installed, and in no game
  const { DatabaseSync } = require("node:sqlite"), Generations = require("../storage/sqlite/generations.js");
  const db = new DatabaseSync(Generations.databaseFile(s.data, Generations.inspect(s.data).generation));
  db.exec("DELETE FROM game_bindings; DELETE FROM game_releases"); db.close();
  await s.start(); await s.join();
  assert.deepEqual(await s.inGame(), ["Harbor Lab"]);
});

test("two collections with the same entry: the one installed first keeps it, and neither is left out", async t => {
  const s = await table(t);
  await s.install(pack("harbor-lab", "First", [item("lens")])); await s.install(pack("harbor-lab", "Second", [item("lens"), item("bell")]));
  assert.deepEqual(await s.inGame(), ["First", "Second"]);
  const by = Object.fromEntries((await s.get("/api/rules-catalog?kind=item&role=dm")).options.filter(o => o.source === "homebrew").map(o => [o.name, o.by]));
  assert.deepEqual(by, { lens: "First", bell: "Second" });
});

test("the lists name the creator; what names none, and what was made in the builders, keeps its label", () => {
  const made = (namespace, author, id) => ({ ...Kinds.optionOf({ kind: "item", id, name: id, data: { text: "x" } }), ...(author ? { collection: { id: namespace, author, version: "1" } } : {}) });
  const catalog = Rules.createRulesCatalog({ srd: {}, homebrew: { "hb-icearrowgames": [made("icearrowgames", "Icearrow Games", "ring")], "hb-nobody": [made("nobody", "Unknown author", "cup")], "hb-homebrew-builder": [made("homebrew-builder", "Homebrew Builder", "pan")] } });
  const options = catalog.list("item");
  assert.deepEqual(options.map(o => [o.name, o.by]), [["cup", undefined], ["pan", undefined], ["ring", "Icearrow Games"]]);
  assert.deepEqual(Library.ruleItems(options).map(r => r.tags.source), ["Homebrew", "Homebrew", "Icearrow Games"], "the new screens' Library too");
  const html = Builder.groupHtml({ key: "k", label: "Things", count: 1, chosen: [], options });
  assert.match(html, /ring \(Icearrow Games\)/); assert.match(html, /cup \(homebrew\)/); assert.match(html, /pan \(homebrew\)/);

  const app = fs.readFileSync(path.join(ROOT, "app/client/app.js"), "utf8"), from = app.indexOf("function homebrewMonsterGroups"), to = app.indexOf("const homebrewOptions");
  const ctx = vm.createContext({ esc: v => String(v).replace(/</g, "&lt;") });
  vm.runInContext(app.slice(from, to), ctx);
  const beast = (name, author) => ({ name, brew: name, ...(author ? { collection: { id: "x", author, version: "1" } } : {}) });
  const groups = ctx.homebrewMonsterGroups([beast("Own Beast"), beast("Eel", "The Forgotten Guild"), beast("Imp", "Dungeon Masters Lair"), beast("Ox", "Dungeon Masters Lair")]);
  assert.deepEqual([...groups.matchAll(/<optgroup label="([^"]+)">/g)].map(m => m[1]), ["Dungeon Masters Lair", "The Forgotten Guild", "Homebrew"]);
  assert.match(groups, /label="Dungeon Masters Lair"><option value="brew:Imp">Imp<\/option><option value="brew:Ox">/);
});

test("the panel's Browse by creator groups by kind, is searched, and nothing a file says becomes markup", async () => {
  const entry = (kind, name) => ({ key: "hb-x:" + kind + ":" + name, kind, name, dmOnly: false });
  const creators = [{ creator: "Ann <b>", links: ["https://example.org/ann", "javascript:alert(1)"], collections: [{ id: "x", version: "1", release: "rel_1", inGame: true, entries: [entry("magic-item", "Ring"), entry("spell", "Zap"), entry("monster", "Eel"), entry("race", "Moth"), entry("subclass", "Void"), entry("lore", "Hook")] }] }];
  const c = { able: { operations: ["imports", "install", "sources"], game: "main" }, busy: "", message: "", sources: [], picked: {}, people: null, rooms: null, browse: creators, find: "", cards: {}, changed: () => false };
  const html = UI.HTML(c);
  assert.deepEqual([...html.matchAll(/<h4>(\w+) <small>/g)].map(m => m[1]), ["Items", "Spells", "Creatures", "Species", "Subclasses", "Other"]);
  assert.doesNotMatch(html, /example\.org|target="_blank"[^>]*>(?!Homebrew Builder)/, "a creator is named; nothing leads outside the server"); assert.ok(!html.includes("javascript:") && !html.includes("Ann <b>"));
  const found = UI.HTML({ ...c, find: "spel" });
  assert.match(found, /data-key="hb-x:spell:Zap"[^>]*"><summary>Zap/); assert.match(found, /data-key="hb-x:magic-item:Ring"[^>]* hidden><summary>Ring/);
});
