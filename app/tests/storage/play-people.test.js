// Run from repository root: node --test app/tests/storage/play-people.test.js
// The NPCs and conditions of a homebrew collection in a running game of both campaigns that come with the application, from the files and from
// the database: the DM places somebody and puts a condition on a hero, an NPC and a monster; it counts in the rolls; no player is ever sent
// the DM's notes; and a newer version of the collection, none at all, a restart and a backup leave what is on the table as it was.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { W, ALL, sample, host, imported, files, until, tool } = require("./play-workshop-kit.js");
const { raw } = require("./storage-kit.js");
const Generations = require("../../storage/sqlite/generations.js");

const PACKS = path.join(__dirname, "../../../campaigns"), B = "/api/v1/game/backups", HERO = "hero-ann1", NS = "hb-lamp-keepers:", TAR = NS + "condition:tar-soaked", STIFF = NS + "condition:stiff", WATCHED = NS + "condition:watched";
const first = JSON.parse(sample("lamp-keepers.json")), next = structuredClone(first), NOTES = first.entries.filter(e => e.kind === "npc").map(e => e.data.dmNotes);
first.entries.push({ kind: "condition", id: "stiff", name: "Stiff <b>as wax</b>", data: { text: "The wax sets.", does: ["no-actions", "speed-zero", "fail-save-str", "attacked-with-advantage"] } },
  { kind: "condition", id: "watched", name: "Watched by the lamp", dmOnly: true, data: { text: "The lamp looks back.", does: ["check-disadvantage"] } });
next.packVersion = "1.1.0"; const mira = next.entries.find(e => e.id === "mira-tallow"); mira.data.statBlock.hp = 40; mira.data.dmNotes = "Another secret of hers."; next.entries.find(e => e.id === "tar-soaked").data = { text: "It is dry now.", does: [] };

const rows = (data, sql) => raw(Generations.databaseFile(data, Generations.inspect(data).generation), db => db.prepare(sql).all().map(r => ({ ...r })));

for (const from of ["files", "database"]) for (const [id, title] of [["halloween-haunted-mansion", "Halloween Haunted Mansion"], ["winter-wonderland", "Winter Wonderland"]])
test(`${title}, played from ${from}: an NPC and conditions of a collection at the table`, { timeout: 360000, skip: !fs.existsSync(path.join(PACKS, id)) && "no such campaign here" }, async t => {
  const h = await host(t, { packs: PACKS }), one = await h.install(first), two = await h.install(next, "b.json");
  if (from === "database") { await h.stop(); await h.start({ data: imported(h).target, env: { ...ALL, EXPERIMENTAL_DATABASE: "1" } }); }
  const { ref } = (await h.good("/api/library/campaigns")).find(c => c.id === id), mine = await h.good("/api/games", { campaign: ref, name: "This table" }); h.key = mine.dmKey; await h.join();
  const book = files(PACKS, id), game = mine.game.id, use = async list => assert.equal((await h.use(list, { game, evenIfUsed: true })).status, 200);
  const ann = await h.player("Ann", mine.game.joinCode), map = h.dm.state().map, token = name => h.dm.state().tokens.find(x => x.name === name), sheet = name => h.dm.state().sheets.find(s => s.name === name), lists = () => h.dm.messages.filter(m => m.catalog).at(-1).catalog;
  const refused = async (a, why, as) => { const r = await h.ask("/api/action", a, { as }); assert.equal(r.status, 400, JSON.stringify(r.body)); assert.match(JSON.stringify(r.body), why); };
  const said = () => h.dm.messages.filter(m => m.type === "chat" || m.chat).length;
  const roll = async (label, a = {}, as) => { const before = said(); await h.act({ type: "roll", expr: "1d20", label, ...a }, as); return until("the roll", () => said() > before && h.dm.messages.filter(m => m.type === "chat" || m.chat).map(m => m.entry || m.chat).at(-1)); };
  await h.act({ type: "sheet", sheet: { id: HERO, name: "Ann the Brave", owner: "Ann", hp: 20, hpMax: 20, speed: 30, level: 5, classes: [{ classId: "wizard", level: 5 }] } }, ann); await h.act({ type: "playing", id: HERO }, ann); await h.act({ type: "place", id: HERO });
  const foe = "Odd Foe"; await h.act({ type: "add", name: foe, kind: "monster", map, x: 0.3, y: 0.3, hpMax: 30, url: "" }); await until("both", () => token(foe) && token("Ann the Brave"));
  // a new game has what is installed, in the newest version; the DM switches it off to choose a version by hand
  await until("the game has it", async () => (await h.uses(game)).body.releases.length); await use([]); await until("switched off", () => !lists().homebrewPeople && !lists().homebrewConditions);
  assert.equal(lists().homebrewPeople, undefined); await refused({ type: "add", map, person: NS + "npc:mira-tallow" }, /does not use that NPC/); await refused({ type: "update", id: token(foe).id, conds: [TAR] }, /does not use that condition/);

  // the collection is chosen, and somebody of it is placed, once
  await use([one.releaseId]); await until("the lists", () => lists().homebrewPeople && lists().homebrewConditions);
  assert.deepEqual(lists().homebrewPeople.map(p => [p.name, p.race]), [["Bram Ladder", "Dwarf"], ["Mira Tallow", "Half-elf"]]); assert.deepEqual(lists().homebrewConditions.map(c => c.name), ["Stiff <b>as wax</b>", "Tar-soaked", "Watched by the lamp"]);
  for (const key of ["mira-tallow", "bram-ladder"]) await h.act({ type: "add", map, x: 0.4, y: 0.4, person: NS + "npc:" + key }); await until("they are there", () => token("Mira Tallow") && token("Bram Ladder"));
  const { hp, hpMax, ac, race, role, brew } = sheet("Mira Tallow"); assert.deepEqual({ hp, hpMax, ac, race, role, brew }, { hp: 18, hpMax: 18, ac: 12, race: "Half-elf", role: "npc", brew: NS + "npc:mira-tallow" }); assert.equal(token("Mira Tallow").kind, "npc"); assert.equal(sheet("Bram Ladder").hpMax, 4, "a commoner's");
  await refused({ type: "add", map, person: NS + "npc:mira-tallow" }, /on a map already/); assert.deepEqual(Object.values(h.dm.state().peopleNotes).sort(), [...NOTES].sort());
  // a player asks for the same, and gets a token of their own at most
  await h.ask("/api/action", { type: "add", map, name: "Sly", person: NS + "npc:mira-tallow" }, { as: ann }); assert.equal(h.dm.state().sheets.filter(s => s.name === "Mira Tallow").length, 1);
  // one of them walks with the hero: the player is sent the whole sheet, and still not the notes
  await h.act({ type: "sheet", sheet: { ...sheet("Bram Ladder"), companionOf: HERO } }); await until("a companion", () => (ann.state().sheets.find(s => s.name === "Bram Ladder") || {}).hpMax === 4); assert.equal(h.dm.state().peopleNotes[sheet("Bram Ladder").id], NOTES[1]);

  // the conditions: the DM's to put on and take off, for a hero, an NPC and a monster
  const puts = async (name, conds, as) => h.act({ type: "update", id: token(name).id, conds }, as), conds = name => token(name).conds || [], on = async (name, list) => { await puts(name, list); await until(name, () => String(conds(name)) === String(list)); };
  await puts("Ann the Brave", [TAR], ann).catch(() => {}); assert.deepEqual((await h.state()).tokens.find(x => x.name === "Ann the Brave").conds || [], [], "a player puts none on");
  for (const name of ["Ann the Brave", "Mira Tallow", foe]) await on(name, ["poisoned", TAR]); await until("the player sees it", () => (ann.state().tokens.find(x => x.name === "Ann the Brave").conds || []).includes(TAR));
  assert.deepEqual(ann.state().ownConditions, { [TAR]: { name: "Tar-soaked", text: first.entries.find(e => e.id === "tar-soaked").data.text, does: h.dm.state().ownConditions[TAR].does } }); assert.equal(h.dm.state().ownConditions[TAR].does.length, 2);
  await puts("Ann the Brave", [], ann); await until("the player's own change", () => String(conds("Ann the Brave")) === TAR);
  await refused({ type: "update", id: token(foe).id, conds: [NS + "condition:no-such"] }, /does not use that condition/);
  const dex = () => roll("Ann the Brave: Dexterity save", { sheetId: HERO }, ann);
  let r = await dex(); assert.match(r.why, /Tar-soaked/); assert.equal(r.roll.mode ?? r.roll.adv, "dis", JSON.stringify(r)); assert.doesNotMatch((await roll("Ann the Brave: Wisdom save", { sheetId: HERO }, ann)).why || "", /Tar/);
  await on("Ann the Brave", [STIFF]); const no = await h.ask("/api/action", { type: "roll", expr: "1d20", label: "Ann the Brave: Dagger to hit", sheetId: HERO }, { as: ann }); assert.match(JSON.stringify(no.body), /cannot attack: Stiff/);
  assert.match((await roll("Ann the Brave: Strength save", { sheetId: HERO }, ann)).why, /Stiff/); assert.match((await roll("Bram Ladder: Club to hit", { targetId: token("Ann the Brave").id })).why, /target Stiff/);
  // one that the DM alone knows of counts, and its name is nowhere on a player's screen
  await on("Ann the Brave", [WATCHED, TAR]); assert.match((await roll("Ann the Brave: Stealth", { sheetId: HERO }, ann)).why, /something the DM knows of/); assert.deepEqual(ann.state().tokens.find(x => x.name === "Ann the Brave").conds, [TAR]);

  const now = () => { const s = h.dm.state(); return { conds: Object.fromEntries(["Ann the Brave", "Mira Tallow", foe].map(n => [n, conds(n)])), what: s.ownConditions, notes: s.peopleNotes, mira: { ...sheet("Mira Tallow"), rev: 0 } }; }, was = now();
  if (from === "database") await until("the rows", () => {
    const db = h.data, of = "SELECT definition_key AS k, definition_kind AS kind, resolution AS r, release_id AS id FROM ";
    const people = rows(db, of + "actors WHERE written_id LIKE 'hb-%' ORDER BY k"), put = rows(db, of + "actor_conditions WHERE written_id IS NOT NULL ORDER BY k"); if (put.length !== 4) return false;
    assert.deepEqual(people, ["bram-ladder", "mira-tallow"].map(k => ({ k: NS + "npc:" + k, kind: "npc", r: "pinned", id: one.releaseId }))); assert.deepEqual(put, [TAR, TAR, TAR, WATCHED].map(k => ({ k, kind: "condition", r: "pinned", id: one.releaseId }))); return true;
  });
  // another version, and none: what is on the table stays, also after a restart
  await use([two.releaseId]); assert.deepEqual(now(), was); await use([]); await until("the lists are empty", () => !lists().homebrewPeople); assert.deepEqual(now(), was); assert.match((await dex()).why, /Tar-soaked/);
  if (from === "database") await until("no release behind them", () => rows(h.data, "SELECT DISTINCT resolution AS r FROM actor_conditions WHERE written_id IS NOT NULL").map(x => x.r).join() === "unmatched");
  // (from files a change is written a moment later, and on Windows a server that is stopped is ended at once)
  if (from === "files") await until("the game is in its file", () => { try { const s = JSON.parse(fs.readFileSync(path.join(h.data, "games", game, "state.json"), "utf8")); return ["Ann the Brave", "Mira Tallow", foe].every(n => String((s.tokens.find(x => x.name === n) || {}).conds || []) === String(was.conds[n])); } catch { return false; } });
  const backup = await h.good(B, {}); await h.start(); assert.deepEqual(now(), was);
  // off the map and back on it is the same person, also without the collection; taken out of the game, they are gone
  await h.act({ type: "remove", id: token("Mira Tallow").id }); await until("off the map", () => !token("Mira Tallow")); await h.act({ type: "add", map, x: 0.4, y: 0.4, person: NS + "npc:mira-tallow" }); await until("back", () => token("Mira Tallow")); assert.equal(sheet("Mira Tallow").hpMax, 18);
  await use([two.releaseId]); await h.act({ type: "sheetDelete", id: sheet("Mira Tallow").id }); await until("gone", () => !sheet("Mira Tallow")); assert.deepEqual(Object.values(h.dm.state().peopleNotes), [NOTES[1]]);
  await h.act({ type: "add", map, x: 0.4, y: 0.4, person: NS + "npc:mira-tallow" }); await until("the newer one", () => (sheet("Mira Tallow") || {}).hpMax === 40);
  // put on anew it is what the newer version says, a label now; the last one taken off is forgotten
  await on("Mira Tallow", [TAR]); await until("what it is now", () => h.dm.state().ownConditions[TAR].does.length === 0); for (const name of ["Ann the Brave", "Mira Tallow", foe]) await on(name, []); assert.equal(h.dm.state().ownConditions, undefined);
  await h.good(B + "/" + backup.id + "/restore", {}); await until("as in the backup", () => token("Ann the Brave") && conds("Ann the Brave").length === 2); assert.deepEqual(now(), was); assert.deepEqual(files(PACKS, id), book);
  // and back from the database to files
  if (from === "database") { await h.stop(); const out = path.join(h.root, "as-files"); tool("--target", h.data, "--export", out); await h.start({ data: out, env: { ...ALL, EXPERIMENTAL_DATABASE: "" } }); assert.deepEqual(now(), was); assert.match((await roll("Ann the Brave: Dexterity save", { sheetId: HERO })).why, /Tar-soaked/); }

  // everything any player was ever sent
  const again = await h.player("Ann", mine.game.joinCode); for (const at of ["/api/v1/game/state?view=player", "/api/catalog"]) again.messages.push((await h.ask(at, undefined, { as: again })).body);
  const all = JSON.stringify([ann.messages, again.messages]); for (const secret of [...NOTES, "Another secret of hers.", "peopleNotes", "homebrewPeople", "Watched by the lamp", "The lamp looks back", WATCHED]) assert.ok(!all.includes(secret), secret);
});
