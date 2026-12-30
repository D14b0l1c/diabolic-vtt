// Run from repository root: node --test app/tests/storage/game-rows-play.test.js
// An evening in each campaign that comes with the application, played on a server with the database: after each thing that is done, the rows of
// the characters, gear, fights and effects are those of the saved game, and the game can be put together again from them (storage/game-rows.js).
// Then the same evening with games that their tables own (EXPERIMENTAL_DATABASE_TABLES=1).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { server, fetchTimed, START_GAME_MS } = require("../server-test-kit.js");
const { diceEnv } = require("../seeded-dice.js");
const { listFiles } = require("../storage-fixture-kit.js");
const Folder = require("../on-database/folder.js");
const Build = require("../../engine/build-sheet.js");
const { HANDLERS, readLive, readTables } = require("../../storage/sqlite/game-rows.js");
const Rows = require("../../storage/game-rows.js");
const { tool } = require("./play-server-kit.js");

const ROOT = path.join(__dirname, "../../.."), CAMPAIGNS = { "Winter Wonderland": "campaigns/winter-wonderland", "Halloween Haunted Mansion": "campaigns/halloween-haunted-mansion", "the Starter Campaign": "VTT Engine/Starter Campaign" };
const dir = path.join(ROOT, "app/catalogs/srd-5.1"), srd = Object.fromEntries(fs.readdirSync(dir).filter(f => f.endsWith(".json")).map(f => [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"))]));
const WIZARD = "hero-wizard-01", FIGHTER = "hero-fighter-01", PET = "pet-wolf-0001", GUIDE = "npc-guide-0001", CAPTAIN = "mon-captain-01", ONE = "Player One", TWO = "Player Two";

// A hero of the builder: a wizard with gear, a spellbook and slots
function wizard() {
  const s = { id: WIZARD, name: "Ember", race: "Human", cls: "", level: 5, hp: 27, hpMax: 27, temp: 0, conditions: "", insp: false, death: { s: 0, f: 0 }, notes: "Afraid of owls.", inventory: "", token: "", build: Build.cleanBuild({
    version: 1, ruleset: "5e-2014", race: { id: "human", choices: { language: ["Elvish"] } }, backgroundId: "acolyte", background: { languages: ["Dwarvish", "Giant"] }, baseAbilities: { str: 8, dex: 14, con: 14, int: 15, wis: 12, cha: 10 }, abilityMethod: "manual",
    advancement: Array.from({ length: 5 }, () => ({ classId: "wizard" })), choices: {}, subclasses: { wizard: "evocation" }, equipment: [{ id: "quarterstaff", equipped: true }, { id: "dagger", quantity: 2 }], inventoryNotes: "A jar of moths",
    spells: ["fire-bolt", "light", "magic-missile", "shield"].map((id, i) => ({ id, classId: "wizard", prepared: i > 1 })), feats: [] }) };
  Build.applyBuild(s, Build.catalogsFor(srd, []));
  return s;
}

async function table(t, pack, tables) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-rows-")), data = path.join(root, "data");
  fs.mkdirSync(data); await Folder.intoDatabase(data);
  const s = server(t, { root, data, content: path.join(ROOT, pack), env: { ...diceEnv(77), EXPERIMENTAL_DATABASE: "1", EXPERIMENTAL_DATABASE_TABLES: tables ? "1" : "", AUTH_MODE: "", DM_PASSPHRASE: "", ONE_CODE: "", CONTENT_PACKS_DIR: "" } }), f = { s, root, data, looks: 0 };
  await s.start();
  f.screen = (role, name, query = "") => s.connect(s.base + "/api/events?role=" + role + "&name=" + encodeURIComponent(name) + query, (res, done) => {
    const c = { res }; let rest = "", in_ = false; res.setEncoding("utf8"); res.on("error", () => {});
    res.on("data", b => { if (in_) return; rest += b; const i = rest.indexOf("\n\n"); if (i < 0) return; in_ = true; c.id = JSON.parse(rest.slice(6, i)).you.connection; done(c); });
  });
  f.post = async (p, body, headers = {}) => { const r = await fetchTimed(s.base + p, { method: "POST", timeoutMs: START_GAME_MS, headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) }), text = await r.text(); assert.ok(r.ok, p + " " + body.type + ": " + r.status + " " + text.slice(0, 300)); return text ? JSON.parse(text) : null; };
  f.act = (screen, a) => f.post("/api/action", a, { "x-connection": screen.id });
  // looks at the committed game of one id with a connection that cannot write: { state, rows }
  f.look = (what, gameId = "main") => {
    const db = new DatabaseSync(Folder.databaseOf(data), { readOnly: true });
    try {
      db.exec("PRAGMA busy_timeout = 5000; BEGIN");
      const found = HANDLERS["rows.check"](db, { gameId }), state = JSON.parse(readLive(db, gameId).text), rows = readTables(db, gameId);
      assert.deepEqual([found.state, found.wrong], ["ready", []], what); if (tables) assert.equal(readLive(db, gameId).format, 2, what);
      assert.deepEqual(Rows.parts(rows).sheets, state.sheets, what);
      // a thing is in one place: no id twice, and as many as the game has
      const lists = state.sheets.reduce((n, x) => n + (x.carried?.length ?? 0) + (x.build?.equipment?.length ?? 0), 0) + (state.party?.items?.length ?? 0);
      assert.equal(rows.held_items.filter(i => ["carried", "equipment", "party"].includes(i.list)).length, lists, what);
      f.looks++;
      return { state, rows, actor: id => rows.actors.find(a => a.actor_id === "sheet:" + id), items: name => rows.held_items.filter(i => i.name === name).map(i => [i.actor_id ?? i.place, i.quantity ?? 1]) };
    } finally { db.close(); }
  };
  return f;
}

for (const tables of [false, true]) for (const [name, pack] of Object.entries(CAMPAIGNS)) test("an evening in " + name + (tables ? ", in tables" : "") + ": no step of it is lost in the rows", { timeout: 300000, skip: !fs.existsSync(path.join(ROOT, pack, "Lairs")) && "the campaign is not here" }, async t => {
  const f = await table(t, pack, tables), dm = await f.screen("dm", "Test DM");
  let one = await f.screen("player", ONE), two = await f.screen("player", TWO), g = f.look("a new game");
  const map = g.state.map, by = (id, of = g) => of.state.tokens.find(k => k.sheetId === id), slot = (id, counted = "sheet") => g.rows.slot_pools.find(p => p.actor_id === "sheet:" + id && p.pool === "slot:1" && p.counted === counted);
  await f.act(dm, { type: "autoFight", on: false });

  // the heroes and those with them
  await f.act(one, { type: "sheet", sheet: wizard() });
  await f.act(two, { type: "sheet", sheet: { id: FIGHTER, name: "Oak", race: "Dwarf", cls: "Fighter", level: 3, hp: 24, hpMax: 28, ac: 17, speed: 25, inventory: "A rope that is too short\nTwo candles" } });
  await f.act(one, { type: "playing", id: WIZARD }); await f.act(two, { type: "playing", id: FIGHTER });
  await f.act(dm, { type: "sheet", sheet: { id: PET, name: "Snow", race: "Wolf", role: "npc", companionOf: FIGHTER, hp: 11, hpMax: 11 } });
  await f.act(dm, { type: "sheet", sheet: { id: GUIDE, name: "The Guide", race: "Elf", role: "npc", hp: 9, hpMax: 9 } });
  await f.act(dm, { type: "sheet", sheet: { id: CAPTAIN, name: "The one in front", race: "Hobgoblin", role: "monster", cls: "Fighter 4", level: 4, hp: 40, hpMax: 40, ac: 18 } });
  for (const id of [CAPTAIN, GUIDE]) await f.act(dm, { type: "place", id, map, x: 0.4, y: 0.4 });
  g = f.look("everybody is there");
  assert.deepEqual([WIZARD, FIGHTER, PET, GUIDE, CAPTAIN].map(id => { const a = g.actor(id); return [a.role, a.name, a.label, a.race]; }), [["hero", "Ember", null, "Human"], ["hero", "Oak", null, "Dwarf"], ["companion", "Snow", null, "Wolf"], ["npc", "The Guide", null, "Elf"], ["monster", null, "The one in front", "Hobgoblin"]]);
  assert.deepEqual(g.rows.actor_classes.filter(c => ["sheet:" + WIZARD, "sheet:" + CAPTAIN].includes(c.actor_id)).map(c => [c.actor_id, c.class_id, c.level, c.subclass_id]).sort(), [["sheet:" + WIZARD, "wizard", 5, "evocation"], ["sheet:" + CAPTAIN, "fighter", 4, null]].sort());
  assert.ok(g.rows.held_items.some(i => i.written_id === "dagger" && i.quantity === 2) && g.rows.held_items.some(i => i.actor_id === "sheet:" + FIGHTER && i.written.includes("candles") && i.resolution === "free-text"));
  assert.ok(slot(WIZARD).maximum === 4 && slot(WIZARD).used === null);

  // a creature that nobody sees, and one of the campaign that has no sheet
  await f.act(dm, { type: "add", kind: "monster", map, name: "Lurking Thing 2", url: "", x: 0.8, y: 0.8, hpMax: 30, hidden: true });
  g = f.look("a creature"); const beast = g.state.tokens.find(k => k.name === "Lurking Thing 2");
  assert.deepEqual(g.rows.actors.filter(a => a.actor_id === "token:" + beast.id).map(a => [a.role, a.name, a.label, a.race, a.race_from, a.hp_max]), [["monster", null, "Lurking Thing 2", "Lurking Thing", "name", 30]]);

  // things and coins change hands
  await f.act(dm, { type: "partyLoot", op: "add", name: "Silver Horn", qty: 3, shown: true });
  await f.act(dm, { type: "partyLoot", op: "add", name: "Sealed Letter", qty: 1 });
  await f.act(dm, { type: "partyCoins", op: "add", coins: { gp: 25, sp: 4 } }); await f.act(dm, { type: "partyCoins", op: "show" });
  g = f.look("loot"); assert.deepEqual([g.items("Silver Horn"), g.rows.held_items.find(i => i.name === "Sealed Letter").secret, g.rows.purses.find(p => p.purse_id === "party").copper], [[["party", 3]], 1, 2540]);
  const horn = g.state.party.items.find(i => i.name === "Silver Horn").id;
  await f.act(two, { type: "partyTake", id: horn, sheetId: FIGHTER, qty: 1 });
  g = f.look("one taken"); assert.deepEqual(g.items("Silver Horn").sort(), [["party", 2], ["sheet:" + FIGHTER, 1]]);
  await f.act(one, { type: "partyTake", id: horn, sheetId: WIZARD, qty: 2 });
  g = f.look("all taken"); assert.deepEqual(g.items("Silver Horn").sort().map(r => r[1]).sort(), [1, 2]); assert.ok(!g.items("Silver Horn").some(r => r[0] === "party"));
  await f.act(two, { type: "partyPut", sheetId: FIGHTER, index: 0, key: "Silver Horn", qty: 1 });
  g = f.look("one given back"); assert.ok(!g.items("Silver Horn").some(r => r[0] === "sheet:" + FIGHTER) && g.items("Silver Horn").some(r => r[0] === "party" && r[1] === 1));
  await f.act(dm, { type: "partySplit", heroes: [WIZARD, FIGHTER] });
  g = f.look("coins shared"); assert.equal(g.rows.purses.reduce((n, p) => n + p.copper, 0), 2540); assert.ok(g.rows.purses.filter(p => p.place === "actor").length === 2);
  await f.act(dm, { type: "thingAdd", map, kind: "item", ref: "Iron Key", x: 0.3, y: 0.3 });
  g = f.look("a key on the ground"); const key = g.rows.held_items.find(i => i.name === "Iron Key"); assert.deepEqual([key.place, key.map, key.x], ["ground", map, 0.3]);
  await f.act(dm, { type: "thingUpdate", id: key.item_id.slice(7), op: "give", sheetId: FIGHTER });
  g = f.look("the key taken"); assert.ok(!g.rows.held_items.some(i => i.place === "ground" && i.name === "Iron Key"), "no longer on the ground");

  // a fight with spells, wounds and effects
  await f.act(dm, { type: "move", id: by(WIZARD).id, x: 0.45, y: 0.45 });
  await f.act(dm, { type: "initRoll", map });
  g = f.look("the fight begins"); const fight = g.state.init[map]; assert.equal(g.rows.participants.filter(p => p.map === map).length, fight.order.length);
  for (const [i, o] of fight.order.entries()) await f.act(dm, { type: "initSet", map, id: o.id, value: 20 - i });
  for (let i = 0; i < 3; i++) { await f.act(dm, { type: "initNext", map }); g = f.look("turn " + i); assert.equal(g.rows.encounters.find(e => e.map === map).turn, g.state.init[map].turn); }
  await f.act(dm, { type: "castSpell", id: WIZARD, spell: "magic-missile", way: "slot:1" });
  g = f.look("a spell"); assert.equal(slot(WIZARD).used, 1);
  await f.act(dm, { type: "concentrationStart", tokenId: by(WIZARD).id, name: "Bless", concentrationId: "bless-1" });
  await f.act(dm, { type: "effectApply", tokenId: by(FIGHTER).id, sourceId: by(WIZARD).id, concentration: "bless-1", instanceId: "fx-bless-1", effect: { id: "bless", name: "Bless", duration: { kind: "rounds", rounds: 10 }, operations: [{ kind: "add", stat: "ac", value: 1 }] } });
  await f.act(dm, { type: "effectApply", tokenId: beast.id, instanceId: "fx-rot", secret: true, effect: { id: "rot", name: "Slow Rot", operations: [{ kind: "add", stat: "ac", value: -1 }] } });
  g = f.look("effects"); const bless = g.rows.active_effects.find(e => e.effect_id === "fx-bless-1");
  assert.deepEqual([bless.target_actor, bless.source_actor, bless.concentration_id, bless.duration, g.rows.concentrations[0].actor_id, g.rows.active_effects.find(e => e.effect_id === "fx-rot").secret], ["sheet:" + FIGHTER, "sheet:" + WIZARD, "bless-1", "rounds", "sheet:" + WIZARD, 1]);
  await f.act(dm, { type: "update", id: beast.id, conds: ["poisoned", "exhaustion 2"] });
  g = f.look("conditions"); assert.deepEqual(g.rows.actor_conditions.filter(c => c.token_id === beast.id).map(c => [c.condition, c.level]), g.state.tokens.find(k => k.id === beast.id).conds.map(c => [c, Number(c.slice(-1)) || null]));
  await f.act(dm, { type: "encounterHP", map, tokenId: beast.id, mode: "damage", amount: 12 });
  g = f.look("a wound"); assert.equal(g.rows.actors.find(a => a.actor_id === "token:" + beast.id).hp, 18);
  // one falls and dies, one comes back
  await f.act(dm, { type: "sheetHp", id: FIGHTER, mode: "damage", amount: 99 }); g = f.look("a hero falls"); await f.act(dm, { type: "sheet", sheet: { ...g.state.sheets.find(x => x.id === FIGHTER), death: { s: 1, f: 2 } } });
  g = f.look("a hero is down"); assert.deepEqual([g.actor(FIGHTER).hp, g.actor(FIGHTER).death_successes, g.actor(FIGHTER).death_failures], [0, 1, 2]);
  await f.act(dm, { type: "sheetHp", id: FIGHTER, mode: "heal", amount: 5 }); g = f.look("and up again"); assert.equal(g.actor(FIGHTER).hp, 5);
  await f.act(dm, { type: "encounterHP", map, tokenId: beast.id, mode: "damage", amount: 99 }); f.look("a creature dies");
  await f.act(dm, { type: "remove", id: beast.id });
  g = f.look("and is taken away"); assert.ok(!g.rows.actors.some(a => a.actor_id === "token:" + beast.id) && !g.rows.placements.some(p => p.token_id === beast.id) && !g.rows.participants.some(p => p.token_id === beast.id) && !g.rows.active_effects.some(e => e.target_actor === "token:" + beast.id));
  await f.act(dm, { type: "initEnd", map }); g = f.look("the fight ends"); assert.ok(!g.rows.encounters.some(e => e.map === map));

  // a level and a night's sleep
  await f.act(dm, { type: "levelUp" }); g = f.look("a level"); assert.equal(g.actor(FIGHTER).level, g.state.sheets.find(x => x.id === FIGHTER).level);
  await f.act(dm, { type: "sheetClasses", id: CAPTAIN, classes: [{ classId: "fighter", level: 4 }, { classId: "rogue", level: 1 }] });
  g = f.look("a creature of two classes"); assert.deepEqual(g.rows.actor_classes.filter(c => c.actor_id === "sheet:" + CAPTAIN).map(c => [c.position, c.listed, c.class_id, c.level]), [[0, 1, "fighter", 4], [1, 1, "rogue", 1]]);
  await f.act(dm, { type: "sheetRest", id: WIZARD }); g = f.look("a long rest"); assert.ok(!slot(WIZARD).used);

  // an earlier moment, a copy and its end
  await f.post("/api/v1/game/backups", {}, { "x-connection": dm.id });
  const [{ id: backup }] = await (await fetchTimed(f.s.base + "/api/v1/game/backups", { headers: { "x-connection": dm.id } })).json();
  await f.act(dm, { type: "sheetDelete", id: GUIDE }); await f.act(dm, { type: "sheetPatch", id: WIZARD, patch: { hp: 3 } });
  g = f.look("one left"); assert.ok(!g.actor(GUIDE)); assert.equal(g.actor(WIZARD).hp, 3);
  await f.post("/api/v1/game/backups/" + backup + "/restore", {}, { "x-connection": dm.id });
  g = f.look("the earlier moment"); assert.ok(g.actor(GUIDE) && g.actor(WIZARD).hp > 3);
  const copy = await f.post("/api/games/main/duplicate", { name: "Again" });
  await f.post("/api/games/" + copy.game.id + "/resume", {}, { "x-game-key": copy.dmKey });
  const other = await f.screen("dm", "Test DM", "&gamekey=" + encodeURIComponent(copy.dmKey));
  await f.act(other, { type: "sheetPatch", id: WIZARD, patch: { hp: 1 } });
  assert.deepEqual([f.look("the copy", copy.game.id).actor(WIZARD).hp, f.look("the first").actor(WIZARD).hp], [1, g.actor(WIZARD).hp], "the same hero in two games is two actors");
  await f.post("/api/games/main/resume", {}, { "x-game-key": copy.dmKey });
  await f.post("/api/games/" + copy.game.id + "/delete", { close: true }, { "x-game-key": copy.dmKey });
  assert.throws(() => f.look("gone", copy.game.id), TypeError);
  f.look("only the copy is gone");

  // stopped: nothing is wrong, the saved heroes are there as rows too, and the files written back are the texts in the database
  await f.s.stop();
  assert.deepEqual(Folder.faults(f.data, tables), []); assert.doesNotMatch(f.s.output, /whole text|written anew|read back/);
  const text = Folder.read(f.data, "state.json").text, out = path.join(f.root, "files");
  tool("--target", f.data, "--export", out);
  assert.equal(fs.readFileSync(path.join(out, "state.json"), "utf8"), text);
  const again = path.join(f.root, "again"), once = path.join(f.root, "files-2");
  tool("--source", out, "--target", again); tool("--target", again, "--export", once, "--generation", fs.readdirSync(path.join(again, "db", "generations"))[0]);
  assert.deepEqual(listFiles(once), listFiles(out), "byte for byte");
  assert.ok(f.looks > 30);
});
