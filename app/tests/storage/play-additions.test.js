// Run from repository root: node --test app/tests/storage/play-additions.test.js
// A running game of a campaign takes things that its campaign does not have, with nobody stopping: monsters, items and spells of the free
// rules, an installed homebrew collection, and what is made up at the table. They belong to that game. For both campaigns that come with
// the application, in the middle of a fight, played from the files and from the database.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { W, ALL, sample, host, imported, files, until } = require("./play-workshop-kit.js");
const { raw } = require("./storage-kit.js");
const Generations = require("../../storage/sqlite/generations.js");
const Kinds = require("../../engine/homebrew-kinds.js");

const PACKS = path.join(__dirname, "../../../campaigns"), B = "/api/v1/game/backups", HERO = "hero-ann1", FROM_BOOK = "srd-5-1:monster:goblin";
const releases = data => raw(Generations.databaseFile(data, Generations.inspect(data).generation), db => db.prepare("SELECT release_id, digest, version_label FROM releases ORDER BY release_id").all().map(r => ({ ...r })));

for (const from of ["files", "database"]) for (const [id, title] of [["halloween-haunted-mansion", "Halloween Haunted Mansion"], ["winter-wonderland", "Winter Wonderland"]])
test(`${title}, played from ${from}: the DM adds free rules, homebrew and own things in the middle of a fight, for that game alone`, { timeout: 360000, skip: !fs.existsSync(path.join(PACKS, id)) && "no such campaign here" }, async t => {
  const h = await host(t, { packs: PACKS }); await h.install(sample("lamp-keepers.json"));
  if (from === "database") { await h.stop(); await h.start({ data: imported(h).target, env: { ...ALL, EXPERIMENTAL_DATABASE: "1" } }); }
  const { ref } = (await h.good("/api/library/campaigns")).find(c => c.id === id), make = name => h.good("/api/games", { campaign: ref, name });
  const other = await make("The other table"); h.key = other.dmKey; await h.join();
  // a new game has what is installed; both DMs switch it off, to take it in later for one of them
  const off = async g => { await until("the game has it", async () => (await h.uses(g.game.id)).body.releases.length); assert.equal((await h.use([], { game: g.game.id })).status, 200); };
  await off(other); const mine = await make("This table"); h.key = mine.dmKey; await h.join(); await off(mine);
  const book = files(PACKS, id), pinned = g => files(path.join(h.data, "games", g.game.id, "campaign"), "."), had = pinned(mine), known = releases(h.data), pid = h.s.child.pid; assert.ok(Object.keys(had).length > 100);

  // a hero, a monster of the campaign, and a fight between them
  let ann = await h.player("Ann", mine.game.joinCode); const map = h.dm.state().map, tokens = name => h.dm.state().tokens.filter(x => x.name.startsWith(name)), hero = () => h.dm.state().sheets.find(s => s.id === HERO);
  await h.act({ type: "sheet", sheet: { id: HERO, name: "Ann the Brave", owner: "Ann", hp: 20, hpMax: 20, speed: 30, level: 5, classes: [{ classId: "wizard", level: 5 }] } }, ann); await h.act({ type: "playing", id: HERO }, ann); await h.act({ type: "place", id: HERO });
  await h.act({ type: "add", name: h.dm.hello.catalog.monsters[0].name, kind: "monster", map, x: 0.3, y: 0.3, hpMax: 30, url: "" }); await h.act({ type: "initRoll", map });
  const turns = () => (h.dm.state().init[map] || { order: [] }).order.map(o => o.name); await until("the fight", () => turns().includes("Ann the Brave"));

  // the free rules: monsters with their own numbers, hidden until the DM shows them; an item; a spell
  await h.act({ type: "encounter", brew: FROM_BOOK, count: 2, map }); await until("two goblins", () => tokens("Goblin").length === 2);
  assert.deepEqual(tokens("Goblin").map(x => [x.name, x.hp, x.hidden]), [["Goblin 1", 7, true], ["Goblin 2", 7, true]]); assert.ok(!JSON.stringify(ann.messages).includes("Goblin"), "a player hears nothing of them");
  assert.ok(!turns().includes("Goblin 1")); await h.act({ type: "initAdd", map, tokenId: tokens("Goblin 1")[0].id }); await until("it has a turn", () => turns().includes("Goblin 1"));
  const { profile, note } = await h.good(W + "/creatures/" + tokens("Goblin")[0].brew); assert.equal(profile.name, "Goblin"); assert.match(note, /Nimble Escape/);
  const none = await h.ask("/api/action", { type: "encounter", brew: "srd-5-1:monster:no-such", count: 1, map }); assert.equal(none.status, 400); assert.match(JSON.stringify(none.body), /no such monster/); await h.ask("/api/action", { type: "encounter", brew: FROM_BOOK, count: 1, map }, { as: ann });
  const spell = async ref => { const { body } = await h.ask("/api/action", { type: "sheetAdd", id: HERO, op: "add", entry: { ref: "spell:" + ref } }, { as: ann }); assert.equal(body.done, true, JSON.stringify(body)); };
  await h.act({ type: "grant", kind: "item", ref: "Longsword", to: [HERO] }); await spell("fireball");
  // an installed collection: its monster, item and spell
  const release = (await h.good(W + "/sources")).sources[0].releases[0].releaseId, monsters = () => (h.dm.messages.filter(m => m.catalog).at(-1).catalog.homebrew || []); assert.deepEqual(monsters(), []);
  assert.equal((await h.use([release], { game: mine.game.id })).status, 200); const crab = await until("the DM's list has it", () => monsters().find(m => m.name === "Wick Crab"));
  await h.act({ type: "encounter", brew: crab.brew, count: 1, map }); await h.act({ type: "grant", kind: "item", ref: "Signal Lens", to: [HERO] }); await spell("hb-lamp-keepers:spell:lantern-call");
  // made up at the table, by the DM and by a player
  await h.act({ type: "customAdd", entry: { kind: "item", name: "Odd Key", text: "It opens one door." } }, ann); await h.act({ type: "customAdd", entry: { kind: "spell", name: "Odd Light", text: "It flickers.", level: 1, classes: ["wizard"] } });
  await spell((await h.list("spell")).find(o => o.name === "Odd Light").id);

  const has = async () => ({ items: (await h.list("item")).filter(o => ["custom", "homebrew"].includes(o.source)).map(o => o.name).sort(), spells: hero().casting.spells.map(s => s.id.replace(/-[a-z0-9]{6}$/, "")).sort(), carried: hero().carried.map(c => c.name).sort(),
    monsters: [...tokens("Goblin"), ...tokens("Wick Crab")].map(x => [x.name, x.hp, x.hpMax, x.brew]).sort(), page: (await h.good(W + "/creatures/" + tokens("Goblin 1")[0].brew)).name, crab: monsters().map(m => m.name), uses: (await h.using((await h.good("/api/games/running")).id))[0]?.[1] });
  const all = { items: ["Keeper's Satchel", "Odd Key", "Signal Lens"], spells: ["custom:spell:odd-light", "fireball", "hb-lamp-keepers:spell:lantern-call"], carried: ["Longsword", "Signal Lens"], page: "Goblin", crab: ["Wick Crab"], uses: "1.0.0" };
  await h.act({ type: "update", id: tokens("Goblin 2")[0].id, hp: 3 }); await until("it is hit", () => tokens("Goblin 2")[0].hp === 3); const added = await has(); assert.deepEqual({ ...added, monsters: undefined }, { ...all, monsters: undefined }); assert.equal(added.monsters.length, 3);
  assert.equal(h.s.child.pid, pid, "nothing was started again"); assert.ok(turns().length > 1, "and the fight goes on");

  // what stays outside: a condition and a monster are not made up as list entries, and a hero does not rest
  for (const kind of ["condition", "monster"]) assert.equal((await h.ask("/api/action", { type: "customAdd", entry: { kind, name: "Wet", text: "x" } })).status, 400, kind);
  assert.match((await h.ask("/api/action", { type: "sheetRest", id: HERO, kind: "long" }, { as: ann })).body.message, /fight is over/);

  // the campaign is what it was, in the library, in this game and in the other one, and the other one has none of it
  const untouched = () => { assert.deepEqual(files(PACKS, id), book); assert.deepEqual(pinned(mine), had); assert.deepEqual(pinned(other), had); assert.deepEqual(releases(h.data), known); }; untouched();
  const backup = await h.good(B, {}); assert.deepEqual(backup.warnings, []);
  const copy = await h.good("/api/games/" + mine.game.id + "/duplicate", { name: "A copy" });
  // a restart, and back to a backup after all of it was taken away
  await h.start(); assert.deepEqual(await has(), added);
  for (const x of [...tokens("Goblin"), ...tokens("Wick Crab")]) await h.act({ type: "remove", id: x.id }); for (const o of [...await h.list("item"), ...await h.list("spell")].filter(o => o.source === "custom")) await h.act({ type: "customRemove", id: o.id });
  assert.equal((await h.use([], { game: mine.game.id, evenIfUsed: true })).status, 200); await until("gone", async () => !tokens("Goblin").length && !(await h.list("item")).some(o => o.source !== "srd" && o.source !== "campaign"));
  assert.deepEqual((await h.good(B + "/" + backup.id + "/restore", {})).warnings, []); await until("back", () => tokens("Goblin").length === 2 && monsters().length); assert.deepEqual(await has(), added);
  // the copy has them too, and lives its own life
  h.key = [copy.dmKey, h.key].join(","); await h.good("/api/games/" + copy.game.id + "/resume", {}); h.key = copy.dmKey; await h.join(); assert.deepEqual(await has(), added);
  h.key = [other.dmKey, h.key].join(","); await h.good("/api/games/" + other.game.id + "/resume", {}); h.key = other.dmKey; await h.join();
  assert.deepEqual([tokens("Goblin"), tokens("Wick Crab"), monsters(), await h.using(other.game.id), [...await h.list("item"), ...await h.list("spell")].filter(o => ["custom", "homebrew"].includes(o.source))], [[], [], [], [], []]); untouched();
});

test("every monster of the free rules can be put on a map with the numbers it has there", () => {
  const list = JSON.parse(fs.readFileSync(path.join(__dirname, "../../catalogs/srd-5.1/monsters.json"), "utf8")), Profiles = require("../../engine/creature-profiles.js"); assert.equal(list.length, 317);
  for (const { id, ...m } of list) { const c = Kinds.creatureOf({ name: m.name, data: m }), s = c && Profiles.stats(Profiles.check(c.profile, why => assert.fail(id + ": " + why)), 5, { heroes: 4 }); assert.deepEqual([s?.hp, s?.ac], [m.hp, m.ac], id); }
});
