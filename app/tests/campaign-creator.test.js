// Run from repository root: node --test app/tests/campaign-creator.test.js
// The Campaign Creator (docs/campaign-creator.md): settings, creatures with profiles, pictures, handouts, area events, package
// validation, ZIP export and import, and the whole path a DM walks: Create, build, Save to library, Start, play, export.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const zlib = require("node:zlib");
const Creator = require("../engine/campaign-creator.js");
const Package = require("../engine/campaign-package.js");
const CreatureProfiles = require("../engine/creature-profiles.js");
const CampaignManifest = require("../engine/campaign-manifest.js");
const { apiFixture, until } = require("./api-test-kit.js");

const STARTER = path.join(__dirname, "..", "..", "VTT Engine", "Starter Campaign");
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
const mapPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGOsMDrBwMDAxMDAwMDAAAARMgF27jm9cAAAAABJRU5ErkJggg==", "base64");
const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-creator-")); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const draft = (t, title = "Test Keep") => {
  const dir = path.join(tmp(t), "pack");
  fs.mkdirSync(path.join(dir, "Lairs", "images"), { recursive: true });
  fs.writeFileSync(path.join(dir, "campaign.json"), JSON.stringify({ version: 1, ruleset: "5e-2014", id: "test-keep", title, description: "", schemaVersion: 1, templateVersion: 0, status: "draft", features: { dynamicLighting: true } }));
  fs.writeFileSync(path.join(dir, "00 Campaign Home.md"), "# " + title + "\n\n\n");
  return dir;
};
const throws = (fn, code) => assert.throws(fn, e => e instanceof Creator.CreatorError && (!code || e.code === code), "expected a CreatorError " + (code || ""));

// ---------- the starter campaign ----------
test("the starter campaign is a valid, complete small campaign: one map, one monster, one NPC, one item", () => {
  const v = Creator.validatePack(STARTER);
  assert.deepEqual(v.errors, []); assert.deepEqual(v.warnings, []);
  assert.equal(v.id, "starter-campaign");
  assert.deepEqual([v.summary.maps, v.summary.monsters, v.summary.npcs, v.summary.profiles, v.summary.handouts, v.summary.events], [1, 1, 1, 1, 1, 1]);
  const items = JSON.parse(fs.readFileSync(path.join(STARTER, "content", "rules-catalog.json"), "utf8")).entries;
  assert.equal(items.length, 1);
  const files = fs.readdirSync(STARTER, { recursive: true }).join("\n");
  assert.ok(!/halloween|winter/i.test(files + fs.readFileSync(path.join(STARTER, "campaign.json"), "utf8")), "the starter names no shipped campaign");
});

// ---------- settings ----------
test("settings: title, description, ruleset, features, colours and vision are checked and written; the rest of campaign.json is kept", t => {
  const dir = draft(t);
  const raw = JSON.parse(fs.readFileSync(path.join(dir, "campaign.json"), "utf8")); raw.navigationMaps = ["Overview"]; fs.writeFileSync(path.join(dir, "campaign.json"), JSON.stringify(raw));
  const s = Creator.putSettings(dir, { title: "  Frost <b>Keep</b> ", description: "A cold place.", features: { essence: true, devilsDie: false }, visionAtStart: true, theme: { name: "Frost", colors: { accent: "#2E8B57", bg: "#0b1a12" } } });
  assert.equal(s.title, "Frost bKeep/b"); assert.equal(s.features.essence, true); assert.equal(s.visionAtStart, true);
  assert.deepEqual(s.theme.colors, { accent: "#2e8b57", bg: "#0b1a12" });
  const after = JSON.parse(fs.readFileSync(path.join(dir, "campaign.json"), "utf8"));
  assert.deepEqual(after.navigationMaps, ["Overview"]); assert.equal(after.id, "test-keep", "the id never changes");
  assert.equal(fs.readFileSync(path.join(dir, "00 Campaign Home.md"), "utf8").split("\n")[0], "# Frost bKeep/b", "the note the Creator made follows the title");
  throws(() => Creator.putSettings(dir, { title: "  " }));
  throws(() => Creator.putSettings(dir, { ruleset: "5e-2024" }), "BAD_RULESET");
  throws(() => Creator.putSettings(dir, { features: { teleportation: true } }));
  throws(() => Creator.putSettings(dir, { features: { essence: "yes" } }));
  throws(() => Creator.putSettings(dir, { theme: { colors: { accent: "red; background:url(x)" } } }), "BAD_THEME");
  throws(() => Creator.putSettings(dir, { theme: { colors: { position: "#fff" } } }), "BAD_THEME");
  assert.equal(Creator.putSettings(dir, { theme: null }).theme, null);
  const m = CampaignManifest.loadManifest(dir); assert.equal(m.visionAtStart, true); assert.equal(m.features.essence, true);
});

// ---------- creatures ----------
test("a created monster has a note and a profile the tabletop's profile checker accepts, and rolls attack numbers", t => {
  const dir = draft(t);
  const c = Creator.putCreature(dir, { role: "monster", name: "Bog Wraith", type: "Medium undead", ac: 14, hp: 30, attackBonus: 5, saveDc: 13,
    attacks: [{ name: "Cold Touch", kind: "melee", damage: "2d6+3", damageType: "cold" }, { name: "Dread Gaze", kind: "ranged", damage: "1d8", range: 30 }], powers: [{ name: "Fade", text: "Turns invisible." }] });
  assert.equal(c.profile, true); assert.equal(c.attacks.length, 2); assert.equal(c.ac, 14);
  assert.match(fs.readFileSync(path.join(dir, "Monsters", "Bog Wraith.md"), "utf8"), /^---\ntype: "monster"/);
  const profile = CreatureProfiles.check(JSON.parse(fs.readFileSync(path.join(dir, "content", "monster-profiles", "Bog Wraith.json"), "utf8")), m => assert.fail(m));
  for (const L of [1, 7, 20]) {
    const s = CreatureProfiles.stats(profile, L);
    assert.equal(s.hp, 30); assert.equal(s.ac, 14); assert.equal(s.attackList.length, 2, "an attack button for each attack");
    assert.equal(s.attackList[0].name, "Cold Touch"); assert.equal(s.atk, 5);
  }
  // a creature with nothing to roll has no profile, and a second save of the same name replaces it
  const npc = Creator.putCreature(dir, { role: "npc", name: "Old Tam", ac: 10, hp: 4 });
  assert.equal(npc.profile, false); assert.ok(fs.existsSync(path.join(dir, "NPCs", "Old Tam.md")));
  assert.equal(Creator.putCreature(dir, { role: "monster", name: "Bog Wraith", ac: 15, hp: 31, attacks: [{ name: "Touch", kind: "melee", damage: "1d4" }] }).ac, 15);
  assert.equal(Creator.listCreatures(dir).length, 2);
  throws(() => Creator.putCreature(dir, { role: "npc", name: "Bog Wraith", ac: 10, hp: 5 }), "NAME_TAKEN");
  assert.deepEqual(Creator.removeCreature(dir, { role: "monster", name: "Bog Wraith" }), { removed: 1 });
  assert.ok(!fs.existsSync(path.join(dir, "content", "monster-profiles", "Bog Wraith.json")));
  assert.equal(Creator.listCreatures(dir).length, 1);
});

test("creature input that is wrong or hostile is refused, and names become plain file names", t => {
  const dir = draft(t);
  const ok = { role: "monster", name: "Ghoul", ac: 12, hp: 20 };
  throws(() => Creator.putCreature(dir, { ...ok, role: "dragon" }));
  throws(() => Creator.putCreature(dir, { ...ok, name: "   " }));
  throws(() => Creator.putCreature(dir, { ...ok, name: "123" }));
  throws(() => Creator.putCreature(dir, { ...ok, ac: 0 })); throws(() => Creator.putCreature(dir, { ...ok, ac: "tall" }));
  throws(() => Creator.putCreature(dir, { ...ok, hp: 100000 }));
  throws(() => Creator.putCreature(dir, { ...ok, attacks: [{ name: "Bite", damage: "lots" }] }));
  throws(() => Creator.putCreature(dir, { ...ok, attacks: [{ name: "Bite", damage: "1d6" }, { name: "bite", damage: "1d6" }] }));
  throws(() => Creator.putCreature(dir, { ...ok, attacks: [{ name: "", damage: "1d6" }] }));
  const c = Creator.putCreature(dir, { ...ok, name: "../../../etc/Evil\\Name", attacks: [{ name: "Bite", damage: "1d6" }] });
  assert.equal(c.name, "etcEvilName"); assert.ok(fs.existsSync(path.join(dir, "Monsters", "etcEvilName.md")));
  assert.deepEqual(fs.readdirSync(path.dirname(dir)).filter(f => f !== "pack"), [], "nothing was written outside the campaign folder");
  assert.equal(Creator.fileName("..\\..", "x"), "x"); assert.equal(Creator.fileName(".hidden"), "hidden");
});

test("the creature form: rows are called Attack 1, 2 and 3, and a message names the row; nothing the form does not show is lost", t => {
  const html = fs.readFileSync(path.join(__dirname, "..", "client", "creator.js"), "utf8");
  assert.match(html, /"Attack " \+ i, a\(i - 1\)\.name/); assert.match(html, /\$\{atk\(1\)\}\$\{atk\(2\)\}\$\{atk\(3\)\}/);
  const dir = draft(t), { creatureFromForm } = require("../client/creator.js"), says = re => e => { assert.match(e.message, re); return true; };
  const form = { role: "monster", name: "Ghoul", ac: "12", hp: "20", atk2Name: "Claw", atk2Kind: "melee", atk2Damage: "1d4", atk2Reach: "10" };
  const c = Creator.putCreature(dir, creatureFromForm(form));
  assert.deepEqual(c.attacks.map(a => [a.name, a.damage, a.reach]), [["Claw", "1d4", 10]], "an empty first row is passed over");
  assert.throws(() => Creator.putCreature(dir, creatureFromForm({ ...form, atk3Damage: "1d6" })), says(/^Attack 3 needs a name/));
  assert.throws(() => Creator.putCreature(dir, creatureFromForm({ ...form, atk1Damage: "1d6" })), says(/^Attack 1 needs a name/));
  assert.throws(() => Creator.putCreature(dir, creatureFromForm({ ...form, powerText: "It howls." })), says(/^Power 1 needs a name/), "a power's text without its name is not dropped in silence");
  // made with more than the form shows, then changed in the form
  Creator.putCreature(dir, { role: "monster", name: "Hydra", type: "Huge monster", ac: 15, hp: 90, description: "Five heads.\n\nOne sleeps.", attacks: ["A", "B", "C", "D"].map((name, i) => ({ name, damage: "1d" + (4 + 2 * i), bonus: i })), powers: [{ name: "Regrow", text: "x" }, { name: "Hiss", text: "y" }] });
  const was = Creator.listCreatures(dir).find(x => x.name === "Hydra"); assert.equal(was.description, "Five heads.\n\nOne sleeps.");
  const f = { role: "monster", name: "Hydra", type: was.type, ac: "16", hp: "90", description: was.description, powerName: "Regrow", powerText: "x" };
  was.attacks.slice(0, 3).forEach((a, i) => Object.assign(f, { ["atk" + (i + 1) + "Name"]: a.name, ["atk" + (i + 1) + "Damage"]: a.damage, ["atk" + (i + 1) + "Reach"]: String(a.reach) }));
  const now = Creator.putCreature(dir, creatureFromForm(f, was));
  assert.equal(now.ac, 16); assert.deepEqual(now.attacks, was.attacks); assert.deepEqual(now.powers, was.powers); assert.equal(now.description, was.description);
  // a creature with nothing to roll keeps its numbers for the form
  Creator.putCreature(dir, { role: "npc", name: "Old Tam", type: "Human, kind", speed: "25 ft.", ac: 11, hp: 4, description: "Knows the way." });
  const tam = Creator.listCreatures(dir).find(x => x.name === "Old Tam");
  assert.deepEqual([tam.profile, tam.ac, tam.hp, tam.type, tam.speed, tam.description], [false, 11, 4, "Human, kind", "25 ft.", "Knows the way."]);
});

// ---------- pictures and handouts ----------
test("pictures: kinds, types and sizes are limited; a picture replaces the one of its name; removal is by name only", t => {
  const dir = draft(t);
  const p = Creator.putPicture(dir, { kind: "monster", name: "Bog Wraith", ext: "png", bytes: png });
  assert.equal(p.path, "Monsters/images/Bog Wraith token.png");
  Creator.putPicture(dir, { kind: "monster", name: "Bog Wraith", ext: "webp", bytes: png });
  assert.deepEqual(fs.readdirSync(path.join(dir, "Monsters", "images")), ["Bog Wraith token.webp"], "the new picture replaced the old one");
  Creator.putPicture(dir, { kind: "handout", name: "Treasure map", ext: "jpg", bytes: png });
  assert.deepEqual(Creator.listPictures(dir).map(x => x.kind + ":" + x.name).sort(), ["handout:Treasure map", "monster:Bog Wraith"]);
  throws(() => Creator.putPicture(dir, { kind: "monster", name: "X", ext: "svg", bytes: png }), "BAD_TYPE");
  throws(() => Creator.putPicture(dir, { kind: "monster", name: "X", ext: "png", bytes: Buffer.alloc(Creator.LIMITS.tokenBytes + 1) }), "TOO_LARGE");
  throws(() => Creator.putPicture(dir, { kind: "monster", name: "X", ext: "png", bytes: Buffer.alloc(0) }));
  throws(() => Creator.putPicture(dir, { kind: "lairs", name: "X", ext: "png", bytes: png }));
  throws(() => Creator.putPicture(dir, { kind: "handout", name: "Cover", ext: "png", bytes: png }), "BAD_NAME");
  assert.equal(Creator.putPicture(dir, { kind: "handout", name: "../../escape", ext: "png", bytes: png }).path, "Handouts/escape.png");
  throws(() => Creator.removePicture(dir, { kind: "handout", name: "nothing" }), "NOT_FOUND");
  assert.deepEqual(Creator.removePicture(dir, { kind: "handout", name: "Treasure map" }), { removed: 1 });
});

test("handouts: a text handout is listed in campaign.json as one the DM shows, and removal takes it out again", t => {
  const dir = draft(t);
  Creator.putHandout(dir, { name: "The Letter", text: "Dear friend,\r\nCome at once.\u0007" });
  const note = fs.readFileSync(path.join(dir, "Handout Notes", "The Letter.md"), "utf8");
  assert.match(note, /^---\nvisibility: player-open\n---\n# The Letter/); assert.ok(!note.includes("\r") && !note.includes("\u0007"));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, "campaign.json"), "utf8")).extraNotes, [{ path: "Handout Notes/The Letter.md", group: "Handouts", audience: "players", reveal: "dm" }]);
  Creator.putHandout(dir, { name: "The Letter", text: "Changed." });
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, "campaign.json"), "utf8")).extraNotes.length, 1, "saving again does not list it twice");
  throws(() => Creator.putHandout(dir, { name: "Big", text: "x".repeat(Creator.LIMITS.noteChars + 1) }), "TOO_LARGE");
  Creator.removeHandout(dir, "The Letter");
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, "campaign.json"), "utf8")).extraNotes, undefined);
  throws(() => Creator.removeHandout(dir, "The Letter"), "NOT_FOUND");
});

// ---------- area events ----------
test("area events: an area and its events are written in the format the Events panel reads, and checked by its loader", t => {
  const dir = draft(t);
  Creator.putEvent(dir, { area: "The Crypt", summary: "Cold.", title: "The door slams", trigger: "The heroes enter.", readAloud: "A slam.", play: "Nothing is there.", reward: "50 gp", check: { label: "Listen", kind: "check", ability: "wis", dc: 12 } });
  Creator.putEvent(dir, { area: "The Crypt", title: "Whispers" });
  const list = Creator.listEvents(dir);
  assert.deepEqual(list.map(a => [a.title, a.events.map(e => e.title)]), [["The Crypt", ["The door slams", "Whispers"]]]);
  const loaded = require("../engine/area-events.js").load(dir, m => assert.fail(m));
  assert.equal(loaded.areas[0].events[0].checks[0].dc, 12);
  throws(() => Creator.putEvent(dir, { area: "", title: "x" })); throws(() => Creator.putEvent(dir, { area: "A", title: "" }));
  throws(() => Creator.putEvent(dir, { area: "A", title: "t", check: { label: "x", ability: "luck", dc: 5 } }));
  throws(() => Creator.putEvent(dir, { area: "A", title: "t", check: { label: "x", ability: "wis", dc: 99 } }));
  Creator.removeEvent(dir, { area: "the-crypt", id: "whispers" });
  assert.equal(Creator.listEvents(dir)[0].events.length, 1);
  Creator.removeEvent(dir, { area: "the-crypt" });
  assert.ok(!fs.existsSync(path.join(dir, "content", "area-events.json")));
});

// ---------- goals ----------
test("goals: each chapter is an area of the Events panel, a goal an event in it; changing, moving and removing one keeps the rest", t => {
  const dir = draft(t), AreaEvents = require("../engine/area-events.js");
  Creator.putEvent(dir, { area: "The Crypt", title: "Find the key", play: "It is under the stone." });
  Creator.putGoal(dir, { chapter: "The road north", title: "Find the key", required: true, opens: "From the start.", tell: "Find the key to the crypt.", play: "Any key will do.", reward: "100 gp" });
  Creator.putGoal(dir, { title: "Free the miller", required: false });
  let goals = Creator.listGoals(dir);
  assert.deepEqual(goals.map(g => [g.chapter, g.title, g.required]), [["The road north", "Find the key", true], ["Main story", "Free the miller", false]]);
  assert.notEqual(goals[0].id, "find-the-key", "an id is used once in the whole file");
  const pack = AreaEvents.load(dir, m => assert.fail(m)), hit = AreaEvents.find(pack, goals[0].id);
  assert.equal(hit.area.title, "Goals: The road north"); assert.deepEqual([hit.event.type, hit.event.required, hit.event.once, hit.event.readAloud, hit.event.trigger], ["Goal", true, true, "Find the key to the crypt.", "From the start."]);
  assert.equal(AreaEvents.setStatus({}, pack, goals[0].id, "resolved").status[goals[0].id], "resolved", "the Events panel marks it reached");
  // changed: a field of the file the form does not have is kept, and a goal moves to another chapter with its id
  const file = path.join(dir, "content", "area-events.json"), raw = JSON.parse(fs.readFileSync(file, "utf8"));
  raw.areas.flatMap(a => a.events).find(e => e.id === goals[0].id).record = "Who carries it."; fs.writeFileSync(file, JSON.stringify(raw));
  goals = Creator.putGoal(dir, { id: goals[0].id, chapter: "Main story", title: "Find the old key", tell: "" });
  assert.deepEqual(goals.map(g => [g.chapter, g.title, g.required, g.tell]), [["Main story", "Free the miller", false, ""], ["Main story", "Find the old key", true, ""]]);
  const after = JSON.parse(fs.readFileSync(file, "utf8")); assert.deepEqual(after.areas.map(a => a.id), ["the-crypt", "goals-main-story"], "an empty chapter is gone");
  assert.equal(after.areas[1].events[1].record, "Who carries it."); assert.equal(after.areas[1].events[1].id, hit.event.id);
  assert.deepEqual([Creator.validatePack(dir).summary.events, Creator.validatePack(dir).summary.goals], [3, 2]);
  const before = fs.readFileSync(file, "utf8");
  throws(() => Creator.putGoal(dir, { title: "" })); throws(() => Creator.putGoal(dir, { title: "x".repeat(91) })); throws(() => Creator.putGoal(dir, { title: "x", chapter: "y".repeat(61) }));
  throws(() => Creator.putGoal(dir, { title: "x", required: "yes" })); throws(() => Creator.putGoal(dir, { title: "x", tell: "y".repeat(2001) }), "BAD_EVENT");
  throws(() => Creator.putGoal(dir, { id: "find-the-key", title: "An event is not a goal" }), "NOT_FOUND"); throws(() => Creator.putGoal(dir, { id: "__proto__", title: "x" }), "NOT_FOUND");
  assert.equal(fs.readFileSync(file, "utf8"), before, "a refused goal changes nothing");
  Creator.removeEvent(dir, { area: goals[0].area, id: goals[0].id }); assert.equal(Creator.listGoals(dir).length, 1);
});

// ---------- rules ----------
test("house rules: a text rule is a handout of its own group, the DM's until shown, and never swaps places with a handout", t => {
  const dir = draft(t);
  Creator.putHandout(dir, { name: "Flanking", text: "# Not a heading of ours\nFlanking gives +2.", houseRule: true });
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, "campaign.json"), "utf8")).extraNotes, [{ path: "Handout Notes/Flanking.md", group: "House rules", audience: "players", reveal: "dm" }]);
  assert.deepEqual(Creator.listHandouts(dir), [{ name: "Flanking", path: "Handout Notes/Flanking.md", text: "# Not a heading of ours\nFlanking gives +2.", houseRule: true }]);
  throws(() => Creator.putHandout(dir, { name: "flanking", text: "A letter." }), "NAME_TAKEN");
  Creator.putHandout(dir, { name: "flanking", text: "Changed.", houseRule: true }); assert.deepEqual(Creator.listHandouts(dir).map(h => [h.name, h.text]), [["Flanking", "Changed."]]);
  Creator.putHandout(dir, { name: "Letter", text: "Hello." }); throws(() => Creator.putHandout(dir, { name: "Letter", text: "x", houseRule: true }), "NAME_TAKEN");
  const s = Creator.validatePack(dir).summary; assert.deepEqual([s.handouts, s.houseRules], [1, 1]);
});

test("rules options: written in the rules catalog's format, checked as the tabletop checks it, DM-only kept from players", t => {
  const dir = draft(t), RulesCatalog = require("../engine/rules-catalog.js"), { ruleFromForm } = require("../client/creator.js");
  const form = k => Creator.RULE_FORM.find(x => x.kind === k), file = path.join(dir, "content", "rules-catalog.json");
  assert.deepEqual(Creator.listRules(dir), { entries: [], problem: "" });
  Creator.putRule(dir, ruleFromForm({ name: "Bone Club", text: "A femur.", "r:category": "simple", "r:weaponKind": "melee", "r:damage": "1d6 + 1", "r:damageType": "bludgeoning", "r:attackBonus": " 1 " }, form("weapon")));
  Creator.putRule(dir, ruleFromForm({ name: "Crown of Mist", text: "Secret.", dmOnly: "on", "r:rarity": "rare", "r:attunement": "on", "r:acBonus": "1" }, form("magic-item")));
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.deepEqual(raw.entries, [{ kind: "weapon", id: "bone-club", name: "Bone Club", text: "A femur.", category: "simple", weaponKind: "melee", damage: "1d6+1", damageType: "bludgeoning", attackBonus: 1 },
    { kind: "magic-item", id: "crown-of-mist", name: "Crown of Mist", text: "Secret.", dmOnly: true, rarity: ["rare"], attunement: true, acBonus: 1 }]);
  const cat = RulesCatalog.createRulesCatalog({ srd: {}, campaign: raw });
  assert.equal(cat.list("magic-item", { role: "player" }).length, 0); assert.equal(cat.list("magic-item", { role: "dm" }).length, 1); assert.equal(cat.list("weapon")[0].id, "campaign:weapon:bone-club");
  // every kind of the form is one the catalog takes, with every field filled
  const value = f => f.type === "number" ? "1" : f.type === "flag" ? "on" : f.options ? f.options[0] : f.key === "damage" ? "1d8" : f.skills ? "stealth, Arcana".split(", ").slice(0, f.most).join(", ")
    : f.type === "levels" ? "3: Shadow Step\n7: Deep Shadow" : "word";
  const fill = f => f.type === "abilities" ? [["r:" + f.key + ".dex", "2"], ["r:" + f.key + ".con", "-1"]] : [["r:" + f.key, value(f)]];
  for (const r of Creator.RULE_FORM) { Creator.putRule(dir, ruleFromForm({ name: "Full " + r.kind, text: "x", ...Object.fromEntries(r.fields.flatMap(fill)) }, r)); for (const f of r.fields) assert.ok(Creator.listRules(dir).entries.find(e => e.name === "Full " + r.kind)[f.key] !== undefined, r.kind + " " + f.key); }
  // changed: shown to players, a field cleared, and one the form does not have kept
  const now = JSON.parse(fs.readFileSync(file, "utf8")); now.entries[1].charges = { max: 3 }; fs.writeFileSync(file, JSON.stringify(now));
  Creator.putRule(dir, ruleFromForm({ name: "Crown of Fog", text: "Open.", "r:rarity": "rare" }, form("magic-item"), "magic-item:crown-of-mist"));
  assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")).entries[1], { kind: "magic-item", id: "crown-of-mist", name: "Crown of Fog", text: "Open.", rarity: ["rare"], charges: { max: 3 } });
  const before = fs.readFileSync(file, "utf8"), ok = { kind: "weapon", name: "Axe" };
  throws(() => Creator.putRule(dir, { ...ok, kind: "class" })); throws(() => Creator.putRule(dir, { ...ok, name: " " })); throws(() => Creator.putRule(dir, { ...ok, name: "bone club" }), "NAME_TAKEN");
  throws(() => Creator.putRule(dir, { ...ok, damage: "lots" }), "BAD_RULE"); throws(() => Creator.putRule(dir, { ...ok, attackBonus: "99" }), "BAD_RULE"); throws(() => Creator.putRule(dir, { ...ok, attackBonus: "1.5" })); throws(() => Creator.putRule(dir, { ...ok, category: "silly" }));
  throws(() => Creator.putRule(dir, { ...ok, dmOnly: "yes" })); throws(() => Creator.putRule(dir, { ...ok, key: "weapon:nothing" }), "NOT_FOUND"); throws(() => Creator.putRule(dir, { name: "x", kind: "item", key: "weapon:bone-club" }));
  assert.equal(fs.readFileSync(file, "utf8"), before, "a refused option changes nothing");
  assert.equal(Creator.validatePack(dir).summary.rules, 2 + Creator.RULE_FORM.length);
  // a file made by hand that the tabletop would reject: the check says so, and the form does not write over it
  fs.writeFileSync(file, JSON.stringify({ version: 1, entries: [{ kind: "weapon", id: "x", name: "X", damage: "lots" }] }));
  assert.ok(Creator.validatePack(dir).errors.some(e => /rules-catalog\.json cannot be used/.test(e))); assert.match(Creator.listRules(dir).problem, /rules-catalog\.json/);
  throws(() => Creator.putRule(dir, ok), "BAD_RULES"); throws(() => Creator.removeRule(dir, { key: "weapon:x" }), "BAD_RULES");
  fs.writeFileSync(file, before); for (const e of Creator.listRules(dir).entries) Creator.removeRule(dir, { key: e.key }); assert.ok(!fs.existsSync(file), "the last one gone, the file goes");
  throws(() => Creator.removeRule(dir, { key: "weapon:bone-club" }), "NOT_FOUND");
});

// ---------- validation ----------
test("races, subclasses and backgrounds: made with the Creator's forms, offered by the hero builder and counted on the sheet", t => {
  const dir = draft(t), RulesCatalog = require("../engine/rules-catalog.js"), BuildSheet = require("../engine/build-sheet.js"), C = require("../client/builder-core.js"), { ruleFromForm } = require("../client/creator.js");
  const form = k => Creator.RULE_FORM.find(x => x.kind === k), file = path.join(dir, "content", "rules-catalog.json");
  assert.deepEqual(["race", "class", "background"].map(k => form(k).label), ["Race", "Subclass", "Background"]);
  Creator.putRule(dir, ruleFromForm({ name: "Bog Folk", text: "Folk of the marsh.", "r:size": "small", "r:speed": "25", "r:darkvision": "60", "r:abilityBonus.dex": "2", "r:abilityBonus.wis": "1",
    "r:languages": "Common, Bog Tongue", "r:skills": "stealth, Survival", "r:resistances": "poison", "r:traits": "Mud Walker", "r:hpPerLevel": "" }, form("race")));
  Creator.putRule(dir, ruleFromForm({ name: "Circle of Reeds", text: "Druids of the reeds.", "r:subclassOf": "druid", "r:featuresByLevel": "6: Reed Step\n2: Whispering Reeds\nlevel 10 - Bog Heart" }, form("class")));
  Creator.putRule(dir, ruleFromForm({ name: "Ferryman", text: "You know the waters.", "r:skills": "Athletics, Survival", "r:tools": "", "r:toolChoices": "1", "r:languageChoices": "1", "r:feature": "Safe Passage" }, form("background")));
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.deepEqual(raw.entries, [
    { kind: "race", id: "bog-folk", name: "Bog Folk", text: "Folk of the marsh.", size: "small", speed: 25, darkvision: 60, abilityBonus: { dex: 2, wis: 1 }, languages: ["Common", "Bog Tongue"], skills: ["Stealth", "Survival"], resistances: ["poison"], traits: ["Mud Walker"] },
    { kind: "class", id: "circle-of-reeds", name: "Circle of Reeds", text: "Druids of the reeds.", subclassOf: "druid", featuresByLevel: [{ level: 2, name: "Whispering Reeds" }, { level: 6, name: "Reed Step" }, { level: 10, name: "Bog Heart" }] },
    { kind: "background", id: "ferryman", name: "Ferryman", text: "You know the waters.", skills: ["Athletics", "Survival"], toolChoices: 1, languageChoices: 1, feature: "Safe Passage" }]);
  // refused, and nothing written: a skill that is not one, one skill for a background, a subclass of no class, a level out of range, a bonus that is not a number
  const before = fs.readFileSync(file, "utf8");
  throws(() => Creator.putRule(dir, { kind: "race", name: "X", skills: "Flying" })); throws(() => Creator.putRule(dir, { kind: "background", name: "X", skills: "Stealth" }));
  throws(() => Creator.putRule(dir, { kind: "background", name: "X" })); throws(() => Creator.putRule(dir, { kind: "class", name: "X", featuresByLevel: "3: Y" }));
  throws(() => Creator.putRule(dir, { kind: "class", name: "X", subclassOf: "pirate" })); throws(() => Creator.putRule(dir, { kind: "class", name: "X", subclassOf: "rogue", featuresByLevel: "25: Y" }));
  throws(() => Creator.putRule(dir, { kind: "class", name: "X", subclassOf: "rogue", featuresByLevel: "no level" })); throws(() => Creator.putRule(dir, { kind: "race", name: "X", abilityBonus: { dex: "two" } }));
  throws(() => Creator.putRule(dir, { kind: "race", name: "X", abilityBonus: { luck: 1 } })); throws(() => Creator.putRule(dir, { kind: "race", name: "X", abilityBonus: { dex: 9 } }), "BAD_RULE");
  assert.equal(fs.readFileSync(file, "utf8"), before);
  // shown to players, then the builder offers each, and a hero built from them has their numbers
  for (const e of Creator.listRules(dir).entries) Creator.putRule(dir, { key: e.key, name: e.name, dmOnly: false });
  const FILES = ["weapons", "armor", "gear", "tools", "packs", "mounts-vehicles", "magic-items", "spells", "feats", "conditions"];
  const srd = Object.fromEntries(FILES.map(f => [f, JSON.parse(fs.readFileSync(path.join(__dirname, "..", "catalogs", "srd-5.1", f + ".json"), "utf8"))]));
  const cat = RulesCatalog.createRulesCatalog({ srd, campaign: JSON.parse(fs.readFileSync(file, "utf8")) }), lists = Object.fromEntries(["weapon", "armor", "item", "magic-item", "spell", "feat", "race", "class", "background"].map(k => [k, cat.list(k, { role: "player" })]));
  const ctx = { catalogs: BuildSheet.catalogsFor(srd, BuildSheet.EXTRA_KINDS.flatMap(k => lists[k].filter(o => o.source !== "srd"))), lists };
  assert.ok(C.raceOptions(ctx).some(o => o.id === "campaign:race:bog-folk"), "the race is offered");
  assert.ok(C.backgroundOptions(C.newBuild("druid"), ctx).some(o => o.id === "campaign:background:ferryman"), "the background is offered");
  let b = C.newBuild("druid"); for (let i = 0; i < 5; i++) b = C.addLevel(b, "druid");
  const sub = C.subclassOptions(b, "druid", ctx).find(o => o.id === "campaign:class:circle-of-reeds");
  assert.ok(sub, "the subclass is offered for its class"); assert.match(sub.hint, /level 2: Whispering Reeds/); assert.match(sub.hint, /level 6: Reed Step/);
  assert.ok(!C.subclassOptions(C.newBuild("rogue"), "rogue", ctx).some(o => o.id === "campaign:class:circle-of-reeds"), "and for no other class");
  b = C.setChoice(b, "race", ["campaign:race:bog-folk"], ctx);
  const d = C.derive(b, ctx.catalogs); assert.equal(d.error, undefined);
  assert.equal(d.derived.speed, 25); assert.ok(d.derived.proficiencies.skills.Stealth.proficient, "the race's skill counts on the sheet");
});

test("validatePack names what is wrong: a broken manifest, a bad profile, a link, a program, a token on a missing map", t => {
  const dir = draft(t);
  assert.equal(Creator.validatePack(dir).ok, true); assert.ok(Creator.validatePack(dir).warnings.some(w => /no map/.test(w)));
  fs.mkdirSync(path.join(dir, "content", "monster-profiles"), { recursive: true });
  fs.writeFileSync(path.join(dir, "content", "monster-profiles", "Broken.json"), JSON.stringify({ version: 1, name: "Broken" }));
  fs.writeFileSync(path.join(dir, "run.sh"), "echo hi");
  fs.writeFileSync(path.join(dir, "content", "game-start.json"), JSON.stringify({ version: 1, tokens: [{ name: "Ghost", map: "/content/nowhere.png", url: "/content/x.png" }] }));
  fs.writeFileSync(path.join(dir, "content", "area-events.json"), "{ not json");
  const v = Creator.validatePack(dir);
  assert.equal(v.ok, false);
  assert.ok(v.errors.some(e => /Broken\.json/.test(e)), v.errors.join("|"));
  assert.ok(v.errors.some(e => /run\.sh/.test(e)));
  assert.ok(v.errors.some(e => /area-events/.test(e)));
  assert.ok(v.warnings.some(w => /Ghost/.test(w)));
  fs.writeFileSync(path.join(dir, "campaign.json"), "{}");
  assert.ok(Creator.validatePack(dir).errors.some(e => /campaign\.json cannot be used/.test(e)));
  assert.ok(Creator.validatePack(path.join(dir, "nothing")).errors.some(e => /no campaign\.json/.test(e)));
  if (process.platform !== "win32") {
    fs.writeFileSync(path.join(dir, "campaign.json"), JSON.stringify({ version: 1, ruleset: "5e-2014", id: "x", title: "X", features: {} }));
    fs.symlinkSync("/etc", path.join(dir, "link")); assert.ok(Creator.validatePack(dir).errors.some(e => /link/.test(e)));
  }
});

// ---------- feature switches are enforced on the server ----------
test("feature switches: an action that belongs to a switched-off feature is closed; no switches, nothing closed", () => {
  const off = { features: { essence: false, tricksOrTreats: true, campaignClock: false, finalProgression: false, devilsDie: false, splitParty: false } };
  for (const type of ["expedition", "embark"]) assert.equal(CampaignManifest.switchedOff(off, { type }).feature, "devilsDie");
  for (const type of ["team", "teamsImport", "lairGroupOpen"]) assert.equal(CampaignManifest.switchedOff(off, { type }).feature, "splitParty");
  assert.equal(CampaignManifest.switchedOff({ features: { splitParty: true } }, { type: "lairGroupOpen" }), null, "a group is sent in by hand where the Devil's Die is off and groups are on");
  assert.equal(CampaignManifest.switchedOff(off, { type: "campaign", essences: ["x"] }).feature, "essence");
  assert.equal(CampaignManifest.switchedOff(off, { type: "campaign", clues: [true] }).feature, "essence");
  assert.equal(CampaignManifest.switchedOff({ features: { campaignClock: true } }, { type: "campaign", round: 2, clues: [] }).feature, "essence", "each part of the tracker's action needs its own switch");
  assert.equal(CampaignManifest.switchedOff(off, { type: "campaign", trust: 1 }).feature, "finalProgression");
  assert.equal(CampaignManifest.switchedOff(off, { type: "playerDoor" }).feature, "interactiveDoors");
  for (const a of [{ type: "campaign", lock: false }, { type: "encounter" }, { type: "room" }]) assert.equal(CampaignManifest.switchedOff(off, a), null, JSON.stringify(a));
  assert.equal(CampaignManifest.switchedOff(off, { type: "essenceAdd" }).feature, "essence");
  assert.equal(CampaignManifest.switchedOff(off, { type: "essenceChange" }).feature, "essence");
  assert.equal(CampaignManifest.switchedOff(off, { type: "candyUse" }), null, "a switch that is on closes nothing");
  assert.equal(CampaignManifest.switchedOff(off, { type: "campaign", round: 2 }).feature, "campaignClock");
  assert.equal(CampaignManifest.switchedOff(off, { type: "campaign", reset: true }), null, "only setting the round needs the clock");
  for (const type of ["fifthToll", "dawnStep", "campaignEnd"]) assert.equal(CampaignManifest.switchedOff(off, { type }).feature, "finalProgression");
  assert.equal(CampaignManifest.switchedOff(off, { type: "chat" }), null);
  assert.equal(CampaignManifest.switchedOff(null, { type: "essenceAdd" }), null, "no campaign.json: nothing is closed");
  for (const f of Object.values(CampaignManifest.FEATURE_ACTIONS)) assert.ok(CampaignManifest.FEATURES.includes(f), f + " is a feature");
});

// ---------- ZIP: export, import and hostile archives ----------
function zip(entries, { attr = 0, flags = 0 } = {}) { // a ZIP by hand: entries [{ name, data, method?, crc?, usize? }]
  const parts = [], central = []; let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name), data = Buffer.from(e.data ?? ""), method = e.method ?? 0, body = method === 8 ? zlib.deflateRawSync(data) : data, crc = e.crc ?? Package.crc32(data), usize = e.usize ?? data.length;
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(method, 8); h.writeUInt32LE(crc, 14); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(usize, 22); h.writeUInt16LE(name.length, 26);
    central.push({ name, crc, method, size: body.length, usize, offset }); parts.push(h, name, body); offset += 30 + name.length + body.length;
  }
  const start = offset;
  for (const c of central) {
    const h = Buffer.alloc(46); h.writeUInt32LE(0x02014b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(20, 6); h.writeUInt16LE(flags, 8); h.writeUInt16LE(c.method, 10); h.writeUInt32LE(c.crc, 16); h.writeUInt32LE(c.size, 20); h.writeUInt32LE(c.usize, 24);
    h.writeUInt16LE(c.name.length, 28); h.writeUInt32LE(attr, 38); h.writeUInt32LE(c.offset, 42); parts.push(h, c.name); offset += 46 + c.name.length;
  }
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length, 8); end.writeUInt16LE(central.length, 10); end.writeUInt32LE(offset - start, 12); end.writeUInt32LE(start, 16);
  return Buffer.concat([...parts, end]);
}
const packErr = (fn, re) => assert.throws(fn, e => e instanceof Package.PackageError && (!re || re.test(e.message)), "expected a PackageError " + re);
const MINI = { version: 1, ruleset: "5e-2014", id: "mini", title: "Mini", features: {} };

test("export then import: the starter campaign comes back whole, valid, under a free id, with checksums verified", t => {
  const out = path.join(tmp(t), "starter.zip");
  const written = Package.exportZip(STARTER, out, { top: "starter-campaign" });
  assert.ok(written.files >= 13);
  const names = Package.readZip(fs.readFileSync(out)).map(e => e.name);
  assert.ok(names.includes("starter-campaign/campaign.json") && names.includes("starter-campaign/Lairs/images/Cottage map.png"));
  assert.ok(names.every(n => n.startsWith("starter-campaign/")));
  assert.deepEqual(fs.readFileSync(out).subarray(0, 2).toString(), "PK");
  const custom = path.join(tmp(t), "custom");
  const a = Package.importZip(fs.readFileSync(out), { customDir: custom });
  assert.equal(a.id, "starter-campaign"); assert.deepEqual(a.warnings, []);
  const b = Package.importZip(fs.readFileSync(out), { customDir: custom });
  assert.equal(b.id, "starter-campaign-2", "an id in use gets the next free one");
  assert.equal(JSON.parse(fs.readFileSync(path.join(custom, "starter-campaign-2", "campaign.json"), "utf8")).id, "starter-campaign-2");
  assert.ok(Creator.validatePack(path.join(custom, "starter-campaign-2")).ok);
  assert.deepEqual(fs.readdirSync(custom).sort(), ["starter-campaign", "starter-campaign-2"], "no staging folder is left");
  for (const rel of ["Lairs/images/Cottage map.png", "content/monster-profiles/Goblin Scout.json"]) assert.deepEqual(fs.readFileSync(path.join(custom, "starter-campaign", ...rel.split("/"))), fs.readFileSync(path.join(STARTER, ...rel.split("/"))));
});

test("import refuses what is not a plain campaign: bad names, links, programs, books, a lying size, a bad checksum, no manifest, an invalid campaign", t => {
  const custom = path.join(tmp(t), "custom"), M = JSON.stringify(MINI);
  const base = [{ name: "mini/campaign.json", data: M }];
  const imp = z => Package.importZip(z, { customDir: custom });
  assert.equal(imp(zip(base)).id, "mini");
  for (const bad of ["../evil.md", "mini/../../evil.md", "/abs.md", "C:/evil.md", "mini\\x.md", "mini/.hidden/x.md", "mini/a:b.md", "mini//x.md"])
    packErr(() => imp(zip([...base, { name: bad, data: "x" }])), /unsafe file name|damaged/);
  packErr(() => imp(zip([...base, { name: "mini/run.exe", data: "x" }])), /does not have/);
  packErr(() => imp(zip([...base, { name: "mini/Rulebook.pdf", data: "x" }])), /does not have/);
  packErr(() => imp(zip([...base, { name: "mini/a.md", data: "x" }, { name: "mini/A.md", data: "y" }])), /twice/);
  packErr(() => imp(zip([...base, { name: "mini/a.md", data: "x" }], { attr: (0xa1ff << 16) >>> 0 })), /link/);
  packErr(() => imp(zip(base, { flags: 1 })), /encrypted/);
  packErr(() => imp(zip([{ name: "mini/campaign.json", data: M, crc: 1234 }])), /checksum/);
  packErr(() => imp(zip([{ name: "mini/campaign.json", data: M, method: 8, usize: 5 }])), /lies about a size|damaged/);
  packErr(() => imp(zip([{ name: "mini/notes.md", data: "x" }])), /no campaign\.json/);
  packErr(() => imp(zip([{ name: "mini/campaign.json", data: "{}" }])), /campaign\.json cannot be used/);
  packErr(() => imp(Buffer.from("not a zip at all, not a zip at all")), /not a ZIP/);
  packErr(() => imp(Buffer.alloc(10)), /not a ZIP/);
  // a campaign that parses but does not pass the checks is not kept
  const broken = zip([...base, { name: "mini/content/monster-profiles/Bad.json", data: JSON.stringify({ version: 1, name: "Bad" }) }]);
  assert.throws(() => imp(broken), e => e.code === "INVALID_CAMPAIGN" && e.details.some(d => /Bad\.json/.test(d)));
  assert.deepEqual(fs.readdirSync(custom), ["mini"], "a refused campaign leaves nothing behind");
  // an empty file is packed too by some programs (Python's zipfile does): it is an empty file, not a damaged one
  const empty = Package.readZip(zip([...base, { name: "mini/Lairs/Empty.md", data: "", method: 8 }]));
  assert.deepEqual(empty.map(e => [e.name, e.data.length]), [["mini/campaign.json", M.length], ["mini/Lairs/Empty.md", 0]]);
  // a deflate bomb is stopped at its declared size
  const bomb = zip([...base, { name: "mini/big.md", data: "A".repeat(2e6), method: 8, usize: 100 }]);
  packErr(() => imp(bomb), /lies about a size|damaged/);
  // the archive's own limits
  const many = []; for (let i = 0; i < Package.LIMITS.entries + 1; i++) many.push({ name: "mini/n" + i + ".md", data: "" });
  packErr(() => imp(zip(many)), /more than/);
});

// ---------- the whole path through the server ----------
const json = async r => { const x = await r.text(); try { return JSON.parse(x); } catch { return x; } };
const jpost = (f, p, body, headers = {}) => f.post(p, body, { "content-type": "application/json", ...headers });
async function builder(t, env = {}) {
  const f = await apiFixture(t, { env });
  fs.rmSync(f.content, { recursive: true, force: true }); fs.cpSync(STARTER, f.content, { recursive: true }); // the Campaign Builder's own starter pack
  return f;
}

test("the whole path: Create, set up, make a monster, place it, Save, Start, roll its attack, export, import", async t => {
  const f = await apiFixture(t, { env: {} });
  fs.rmSync(f.content, { recursive: true, force: true }); fs.cpSync(STARTER, f.content, { recursive: true });
  // what the DM sees: one mounted campaign, no Halloween and no Winter
  const lib = await json(await f.get("/api/library/campaigns"));
  assert.deepEqual(lib.map(c => [c.ref, c.title, c.kind, c.source]), [["mounted/starter-campaign", "Starter Campaign", "prebuilt", "deployment"]]);
  assert.equal((await json(await f.get("/api/games/running"))).title, "Diabolic VTT");

  const made = await json(await jpost(f, "/api/library/campaigns", { title: "Bog Tales", description: "Mud and wraiths." }));
  assert.equal(made.ref, "custom/bog-tales");
  const authoring = await json(await jpost(f, "/api/games", { campaign: made.ref, mode: "authoring" }));
  const key = authoring.dmKey, dm = await f.screen("dm", "Builder", "&gamekey=" + encodeURIComponent(key));
  const c = (p, body, method = "POST") => method === "GET" ? f.get(p, { "x-connection": dm.id }) : jpost(f, p, body, { "x-connection": dm.id });

  // the creator overview and the settings (wizard)
  let o = await json(await c("/api/creator", undefined, "GET"));
  assert.equal(o.campaign.title, "Bog Tales"); assert.equal(o.campaign.status, "draft"); assert.deepEqual(o.creatures, []);
  const st = await c("/api/creator/settings", { title: "Bog Tales II", description: "Mud, wraiths and a lantern.", features: { essence: true }, theme: { colors: { accent: "#3a7d44" } } });
  assert.equal(st.status, 200, await st.clone().text());
  assert.equal((await json(await f.get("/api/catalog", { "x-connection": dm.id }))).theme.colors.accent, "#3a7d44", "the new colours reach the running session");
  assert.equal((await json(await f.get("/api/catalog", { "x-connection": dm.id }))).title, "Bog Tales II");

  // a map (the existing upload), a token picture, a monster
  const up = await fetch(f.base + "/api/map-upload", { method: "POST", body: mapPng, headers: { "content-type": "image/png", "x-connection": dm.id, "x-map-name": "Bog" } });
  assert.equal(up.status, 200);
  const mapUrl = (await json(await f.get("/api/catalog", { "x-connection": dm.id }))).maps.find(m => m.name === "Bog").url;
  const pic = await fetch(f.base + "/api/creator/picture?kind=monster&name=Bog%20Wraith", { method: "POST", body: png, headers: { "content-type": "image/png", "x-connection": dm.id } });
  assert.equal(pic.status, 200, await pic.clone().text());
  const mk = await c("/api/creator/creature", { role: "monster", name: "Bog Wraith", ac: 11, hp: 16, attackBonus: 100 - 95, attacks: [{ name: "Cold Touch", kind: "melee", damage: "1d6+2", damageType: "cold" }] });
  assert.equal(mk.status, 200, await mk.clone().text());
  const cat = await json(await f.get("/api/catalog", { "x-connection": dm.id }));
  const m = cat.monsters.find(x => x.name === "Bog Wraith");
  assert.ok(m && m.pack === true && m.profile && m.token, "the monster is in the DM's list with its profile and picture: " + JSON.stringify(m));
  // an encounter: the monster put on the map (hidden), as the DM does it in the tabletop
  const act = a => f.post("/api/action", a, { "content-type": "application/json", "x-connection": dm.id });
  assert.equal((await act({ type: "add", name: "Bog Wraith", kind: "monster", map: mapUrl, x: 0.5, y: 0.5, hidden: true, hpMax: 16, url: m.token })).status, 204);
  assert.equal((await c("/api/creator/handout", { name: "Bog map", text: "Beware the mud." })).status, 200);
  assert.equal((await c("/api/creator/event", { area: "The Bog", title: "Mist rises", readAloud: "A white mist." })).status, 200);
  o = await json(await c("/api/creator", undefined, "GET"));
  assert.deepEqual([o.creatures.length, o.pictures.length, o.handouts.length, o.events.length], [1, 1, 1, 1]);
  // a goal, a house rule and two rules options
  assert.equal((await c("/api/creator/goal", { chapter: "Part one", title: "Drain the bog", required: true, tell: "The miller begs you to drain the bog." })).status, 200);
  assert.equal((await c("/api/creator/handout", { name: "Slow mud", text: "Mud is difficult terrain.", houseRule: true })).status, 200);
  assert.equal((await c("/api/creator/rule", { kind: "weapon", name: "Bog Spear", damage: "1d8", dmOnly: false })).status, 200);
  assert.equal((await c("/api/creator/rule", { kind: "magic-item", name: "Wraith Lantern", dmOnly: true })).status, 200);
  assert.equal((await c("/api/creator/rule", { kind: "weapon", name: "Broken", damage: "many" })).status, 400);
  o = await json(await c("/api/creator", undefined, "GET"));
  assert.deepEqual([o.goals.length, o.rules.entries.length, o.handouts.filter(h => h.houseRule).length, o.ruleForm.length > 0], [1, 2, 1, true]);
  assert.ok((await json(await f.get("/api/rules-catalog?kind=weapon", {}))).options.some(x => x.name === "Bog Spear"), "offered at once, without a restart");
  assert.equal(o.maps.find(x => x.name === "Bog").uploaded, true);
  // what belongs to the new map: chosen from the campaign's lists, kept by Save to library
  const choose = await json(await c("/api/creator/materials", undefined, "GET"));
  assert.ok(choose.maps.includes("Bog") && choose.choices.creatures.some(x => x.value === "Bog Wraith") && choose.choices.events.some(x => x.label.includes("Mist rises")));
  assert.equal((await c("/api/creator/materials", { map: "Bog", lists: { creatures: ["Bog Wraith"], notes: [] } })).status, 200);
  assert.deepEqual((await json(await c("/api/creator/materials", undefined, "GET"))).file.rooms.Bog, { creatures: ["Bog Wraith"], notes: [] });
  const v = await json(await c("/api/creator/validate", undefined, "GET"));
  assert.equal(v.ok, true, JSON.stringify(v));

  // Save to library, then the library's copy is checked, exported, and started
  await new Promise(r => setTimeout(r, 400));
  const save = await f.post("/api/games/" + authoring.game.id + "/save-to-library", undefined, { "x-game-key": key });
  assert.equal(save.status, 200, await save.clone().text());
  const dir = path.join(f.data, "campaigns", "custom", "bog-tales");
  const saved = JSON.parse(fs.readFileSync(path.join(dir, "campaign.json"), "utf8"));
  assert.equal(saved.title, "Bog Tales II"); assert.equal(saved.status, "published"); assert.equal(saved.features.essence, true); assert.equal(saved.theme.colors.accent, "#3a7d44");
  assert.ok(fs.existsSync(path.join(dir, "Monsters", "Bog Wraith.md")) && fs.existsSync(path.join(dir, "content", "monster-profiles", "Bog Wraith.json")) && fs.existsSync(path.join(dir, "Monsters", "images", "Bog Wraith token.png")));
  assert.ok(fs.existsSync(path.join(dir, "Lairs", "images", "Bog map.png")) && fs.existsSync(path.join(dir, "Handout Notes", "Bog map.md")));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, "content", "room-materials.json"), "utf8")).rooms, { Bog: { creatures: ["Bog Wraith"], notes: [] } });
  const start = JSON.parse(fs.readFileSync(path.join(dir, "content", "game-start.json"), "utf8"));
  assert.equal(start.tokens.length, 1); assert.equal(start.tokens[0].map, "/content/" + encodeURI("Lairs/images/Bog map.png"));
  const check = await json(await f.get("/api/library/validate?ref=custom/bog-tales"));
  assert.equal(check.ok, true, JSON.stringify(check));

  const game = await json(await jpost(f, "/api/games", { campaign: "custom/bog-tales", name: "Bog night" }, { "x-game-key": key }));
  const dm2 = await f.screen("dm", "Table DM", "&gamekey=" + encodeURIComponent(game.dmKey));
  const act2 = a => f.post("/api/action", a, { "content-type": "application/json", "x-connection": dm2.id });
  assert.equal((await act2({ type: "sheet", sheet: { id: "hero-test01", name: "Hero", owner: "Pat", cls: "Fighter", level: 3, hp: 20, hpMax: 20, ac: 10 } })).status < 300, true);
  await until("the hero is in the game", () => dm2.last("state") || true);
  const st2 = await json(await f.get("/api/v1/game/state?view=dm", { "x-connection": dm2.id }));
  const token = st2.tokens.find(x => x.name === "Bog Wraith"); assert.ok(token, "the encounter was seeded into the new game");
  assert.equal(token.hidden, true);
  const roll = await act2({ type: "monsterCombatRoll", map: token.map, tokenId: token.id, sheetId: "hero-test01", acMode: "final", ac: 10 });
  assert.equal(roll.status, 204, "the created monster rolls its attack in the tabletop: " + await roll.clone().text());
  const rolled = (await json(await f.get("/api/v1/game/state?view=dm", { "x-connection": dm2.id }))).monsterCombatRolls.at(-1);
  assert.equal(rolled.monster, "Bog Wraith"); assert.equal(rolled.attack.total - rolled.attack.nat, 5, "the profile's attack bonus");

  // the goal: in the DM's Events panel, kept from a player until the DM sends its words; the options and the house rule in the game
  const pat = await f.screen("player", "Pat", "&code=" + game.game.joinCode), catOf = async s => JSON.stringify(await json(await f.get("/api/catalog", { "x-connection": s.id })));
  const goal = (await json(await f.get("/api/catalog", { "x-connection": dm2.id }))).areaEvents.areas.find(a => a.title === "Goals: Part one").events[0];
  const playerSees = async () => JSON.stringify(pat.messages) + await catOf(pat);
  for (const secret of ["Drain the bog", "The miller begs", "Mist rises", "Slow mud", "Bog Wraith"]) assert.ok(!(await playerSees()).includes(secret), "a player is not sent: " + secret);
  assert.equal((await f.get("/content/content/area-events.json", { "x-connection": pat.id })).status, 404);
  const pact = await f.post("/api/action", { type: "areaEventReadAloud", event: goal.id }, { "content-type": "application/json", "x-connection": pat.id }); assert.equal(pact.status, 403);
  assert.ok((await act2({ type: "areaEventReadAloud", event: goal.id })).status < 300);
  await until("the goal's words reach the player", () => JSON.stringify(pat.messages).includes("The miller begs"));
  assert.ok((await act2({ type: "areaEvent", event: goal.id, status: "resolved" })).status < 300);
  const houseUrl = "/content/Handout%20Notes/Slow%20mud.md";
  assert.equal((await f.get(houseUrl, { "x-connection": pat.id })).status, 404, "the house rule is the DM's until it is shown");
  const lists = async (role, by) => (await json(await f.get("/api/rules-catalog?kind=magic-item" + role, by ? { "x-connection": by.id } : {}))).options.some(x => x.name === "Wraith Lantern");
  assert.equal(await lists("", dm2), false); assert.equal(await lists("&role=dm", dm2), true);
  assert.equal(await lists("&role=dm"), false, "this game has a DM key: asking as the DM is not enough"); assert.equal(await lists("&role=dm", pat), false);

  // export from the library and import into the same library under a new id
  const z = await f.get("/api/library/export?ref=custom/bog-tales");
  assert.equal(z.status, 200); assert.equal(z.headers.get("content-type"), "application/zip");
  assert.match(z.headers.get("content-disposition"), /bog-tales\.zip/);
  const bytes = Buffer.from(await z.arrayBuffer());
  assert.ok(Package.readZip(bytes).some(e => e.name === "bog-tales/Monsters/Bog Wraith.md"));
  const exportsLeft = () => fs.readdirSync(f.data).filter(n => n.startsWith(".export"));
  await until("the temporary file is gone", () => exportsLeft().length === 0); // removed just after the last byte is sent
  const imp = await fetch(f.base + "/api/library/import", { method: "POST", body: bytes, headers: { "content-type": "application/zip" } });
  assert.equal(imp.status, 201, await imp.clone().text());
  assert.equal((await imp.json()).campaign.ref, "custom/bog-tales-2");
  const back = Creator.validatePack(path.join(f.data, "campaigns", "custom", "bog-tales-2"));
  assert.deepEqual([back.ok, back.summary.goals, back.summary.houseRules, back.summary.rules], [true, 1, 1, 2], "goals and rules come back with the import");
  for (const n of ["content/area-events.json", "content/rules-catalog.json", "Handout Notes/Slow mud.md"]) assert.ok(Package.readZip(bytes).some(e => e.name === "bog-tales/" + n), n);
  const bad = await fetch(f.base + "/api/library/import", { method: "POST", body: Buffer.from("junk junk junk junk junk junk"), headers: { "content-type": "application/zip" } });
  assert.equal(bad.status, 400);
  assert.equal((await json(await f.get("/api/library/campaigns"))).map(x => x.ref).sort().join(), "custom/bog-tales,custom/bog-tales-2,mounted/starter-campaign");
});

test("a removed creature's token picture stays while a token still uses it, and goes when none does", async t => {
  const f = await builder(t);
  const g = await json(await jpost(f, "/api/games", { campaign: "mounted/starter-campaign", name: "Friday" }));
  const dm = await f.screen("dm", "Dana", "&gamekey=" + encodeURIComponent(g.dmKey)), as = { "x-connection": dm.id };
  const state = async () => (await json(await f.get("/api/v1/game/state?view=dm", as)));
  const seen = async url => (await f.get(url + "?ck=" + dm.hello.you.contentKey)).status;
  const goblin = (await state()).tokens.find(k => k.name === "Goblin Scout");
  assert.equal(await seen(goblin.url), 200);
  // the monster stands on the map and is one of the campaign's starting tokens
  assert.equal((await jpost(f, "/api/creator/creature/remove", { role: "monster", name: "Goblin Scout" }, as)).status, 200);
  assert.ok(!(await json(await f.get("/api/creator", as))).creatures.some(c => c.name === "Goblin Scout"), "the creature is gone from the campaign");
  assert.equal(await seen(goblin.url), 200, "its token on the map keeps its picture");
  // off the map it is still a starting token: a reset puts it back with a picture that is there
  await f.post("/api/action", { type: "remove", id: goblin.id }, { "content-type": "application/json", ...as });
  await f.post("/api/action", { type: "campaignReset" }, { "content-type": "application/json", ...as });
  const back = (await state()).tokens.find(k => k.name === "Goblin Scout");
  assert.ok(back, "the reset seeds the starting token again"); assert.equal(await seen(back.url), 200);
  // a picture no token uses goes with its creature; one a token of the game uses stays
  const dir = draft(t), file = path.join(dir, "Monsters", "images", "Bog Wraith token.png");
  for (const used of [[], ["/content/Monsters/images/Bog%20Wraith%20token.png"]]) {
    Creator.putCreature(dir, { role: "monster", name: "Bog Wraith", ac: 12, hp: 9 }); Creator.putPicture(dir, { kind: "monster", name: "Bog Wraith", ext: "png", bytes: png });
    assert.ok(fs.existsSync(file)); Creator.removeCreature(dir, { role: "monster", name: "Bog Wraith" }, used);
    assert.equal(fs.existsSync(file), used.length > 0);
  }
});

test("Save to library keeps a thing put on a map by hand, and leaves out one of the campaign's that was taken away", async t => {
  const f = await builder(t), J = { "content-type": "application/json" };
  const copy = (await json(await jpost(f, "/api/library/campaigns/duplicate", { ref: "mounted/starter-campaign", title: "Cottage Tale" }))).campaign;
  const file = path.join(f.data, "campaigns", "custom", copy.id, "content", "map-things.json");
  // a Create session: answers the DM's screen, what it does and the things it sees on the maps
  const create = async key => {
    const g = await json(await jpost(f, "/api/games", { campaign: copy.ref, mode: "authoring" }, key ? { "x-game-key": key } : {}));
    const dm = await f.screen("dm", "Builder", "&gamekey=" + encodeURIComponent(g.dmKey)), as = { ...J, "x-connection": dm.id, "x-game-key": g.dmKey };
    const act = async a => { const n = dm.messages.length; assert.equal((await f.post("/api/action", a, as)).status, 204); await until("the DM's screen has it", () => dm.messages.slice(n).some(m => m.type === "state")); };
    return { g, as, act, things: () => dm.messages.findLast(m => m.state).state.things || [], save: async () => assert.equal((await f.post("/api/games/" + g.game.id + "/save-to-library", {}, as)).status, 200) };
  };
  const one = await create(), map = (await json(await f.get("/api/catalog", one.as))).maps[0];
  await one.act({ type: "thingAdd", map: map.url, x: 0.25, y: 0.75, kind: "item", ref: "Rusty Key" });
  await one.save();
  assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")).maps[map.name].map(e => e.item), ["Rusty Key"]);
  // the next session of the campaign has it on the same square, as a thing of the campaign's own; taken away there, it is gone
  const two = await create(one.g.dmKey), there = two.things().find(x => x.name === "Rusty Key");
  assert.ok(there, "the thing lies on the map again"); assert.ok(Math.abs(there.x - 0.25) < 0.05 && Math.abs(there.y - 0.75) < 0.05, JSON.stringify(there));
  await two.act({ type: "thingUpdate", id: there.id, op: "remove" });
  await two.save();
  assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")).maps || {}, {});
});

test("an export download cancelled halfway leaves no temporary file behind", async t => {
  const f = await apiFixture(t, { env: {} });
  const made = await json(await jpost(f, "/api/library/campaigns", { title: "Big Bog" }));
  const images = path.join(f.data, "campaigns", "custom", made.ref.split("/")[1], "Handouts", "images");
  fs.mkdirSync(images, { recursive: true });
  fs.writeFileSync(path.join(images, "big.png"), require("node:crypto").randomBytes(30e6)); // more than the sockets can hold
  const exportsLeft = () => fs.readdirSync(f.data).filter(n => n.startsWith(".export")).length;
  await new Promise((ok, no) => {
    const r = require("node:http").get(f.base + "/api/library/export?ref=" + made.ref, res => {
      try { assert.equal(res.statusCode, 200); assert.equal(exportsLeft(), 1, "the download is still running"); } catch (e) { no(e); }
      res.on("error", () => {}); res.destroy(); ok();
    });
    r.on("error", no);
  });
  await until("the temporary file is gone", () => exportsLeft() === 0);
});

test("creator routes belong to a Create session's DM only: nobody, a screen that is not the DM, and a played game are all refused", async t => {
  const f = await builder(t);
  const routes = [["GET", "/api/creator"], ["POST", "/api/creator/settings", {}], ["POST", "/api/creator/creature", {}], ["POST", "/api/creator/scaling", {}], ["POST", "/api/creator/monsters", {}], ["POST", "/api/creator/picture?kind=monster&name=X", png], ["POST", "/api/creator/handout", {}], ["POST", "/api/creator/event", {}], ["POST", "/api/creator/goal", {}], ["POST", "/api/creator/rule", {}], ["POST", "/api/creator/rule/remove", {}], ["GET", "/api/creator/validate"]];
  const call = (m, p, body, headers = {}) => m === "GET" ? f.get(p, headers) : Buffer.isBuffer(body) ? f.post(p, body, { "content-type": "image/png", ...headers }) : jpost(f, p, body, headers);
  // a played game (the root game): the DM's own screen is told the session is not a Create session; nobody and a player are refused first
  const player = await f.screen("player", "Pat"), dmRoot = await f.screen("dm", "Root DM");
  for (const [m, p, b] of routes) {
    assert.equal((await call(m, p, b)).status, 403, "nobody: " + p);
    assert.equal((await call(m, p, b, { "x-connection": player.id })).status, 403, "a player: " + p);
    assert.equal((await call(m, p, b, { "x-connection": dmRoot.id })).status, 409, "a played game: " + p);
    assert.equal((await call(m, p, b, { "x-connection": "made-up-id" })).status, 403, "an unknown connection: " + p);
  }
  // a Create session: a screen without its key is not the DM, so nothing opens
  const made = await json(await jpost(f, "/api/library/campaigns", { title: "Locked" }));
  const authoring = await json(await jpost(f, "/api/games", { campaign: made.ref, mode: "authoring" }, { "x-connection": dmRoot.id }));
  assert.equal(authoring.game.mode, "authoring");
  for (const [m, p, b] of routes) assert.equal((await call(m, p, b)).status, 403, "no connection in a Create session: " + p);
  const dm = await f.screen("dm", "Builder", "&gamekey=" + encodeURIComponent(authoring.dmKey));
  for (const [m, p] of routes.filter(r => r[0] === "GET")) assert.equal((await call(m, p, undefined, { "x-connection": dm.id })).status, 200, "the DM: " + p);
});

test("uploads are limited: a wrong type, a wrong disguise, a damaged file and an oversize file are refused and nothing is stored", async t => {
  const f = await builder(t);
  const made = await json(await jpost(f, "/api/library/campaigns", { title: "Uploads" }));
  const a = await json(await jpost(f, "/api/games", { campaign: made.ref, mode: "authoring" }));
  const dm = await f.screen("dm", "Builder", "&gamekey=" + encodeURIComponent(a.dmKey));
  const send = (q, body, type) => fetch(f.base + "/api/creator/picture?" + q, { method: "POST", body, headers: { "content-type": type, "x-connection": dm.id } });
  assert.equal((await send("kind=monster&name=A", png, "image/png")).status, 200);
  assert.equal((await send("kind=monster&name=B", Buffer.from("<svg onload=alert(1)>"), "image/svg+xml")).status, 400, "an SVG is not a picture here");
  assert.equal((await send("kind=monster&name=B", Buffer.from("#!/bin/sh\necho hi"), "image/png")).status, 400, "a script sent as a PNG");
  assert.equal((await send("kind=monster&name=B", png, "image/jpeg")).status, 400, "a PNG sent as a JPEG");
  assert.equal((await send("kind=monster&name=B", png.subarray(0, 20), "image/png")).status, 400, "a damaged PNG");
  assert.equal((await send("kind=castle&name=B", png, "image/png")).status, 400, "an unknown kind");
  assert.equal((await send("kind=monster&name=B", Buffer.alloc(6e6, 1), "image/png")).status, 413, "over 5 MB");
  assert.equal((await send("kind=monster&name=..%2F..%2Fevil", png, "image/png")).status, 200);
  const dir = path.join(f.data, "games", a.game.id, "campaign");
  assert.deepEqual(fs.readdirSync(path.join(dir, "Monsters", "images")).sort(), ["A token.png", "evil token.png"]);
  assert.ok(!fs.existsSync(path.join(f.data, "evil token.png")) && !fs.existsSync(path.join(f.data, "games", "evil token.png")));
  const big = await f.post("/api/creator/settings", JSON.stringify({ title: "x".repeat(300000) }), { "content-type": "application/json", "x-connection": dm.id });
  assert.equal(big.status, 413);
});

test("with a DM passphrase the library, export, import and validation are refused without it; a wrong one too", async t => {
  const f = await builder(t, { DM_PASSPHRASE: "open sesame" });
  const refused = [["GET", "/api/library/campaigns"], ["POST", "/api/library/campaigns", { title: "X" }], ["GET", "/api/library/export?ref=mounted/starter-campaign"], ["GET", "/api/library/validate?ref=mounted/starter-campaign"], ["POST", "/api/library/import", Buffer.from("PK")]];
  const call = (m, p, b, h = {}) => m === "GET" ? f.get(p, h) : Buffer.isBuffer(b) ? f.post(p, b, h) : jpost(f, p, b, h);
  for (const [m, p, b] of refused) {
    assert.equal((await call(m, p, b)).status, 403, "no passphrase: " + p);
    assert.equal((await call(m, p, b, { "x-dm-key": "wrong" })).status, 403, "wrong passphrase: " + p);
  }
  assert.equal((await f.get("/api/library/export?ref=mounted/starter-campaign", { "x-dm-key": "open sesame" })).status, 200);
  assert.equal((await json(await f.get("/api/library/validate?ref=mounted/starter-campaign", { "x-dm-key": "open sesame" }))).ok, true);
  assert.equal((await jpost(f, "/api/library/campaigns", { title: "Mine" }, { "x-dm-key": "open sesame" })).status, 201);
  // after too many wrong ones the right one is not looked at either, and the DM is told to wait, not that the passphrase is wrong
  let r; for (let i = 0; i < 21; i++) r = await f.get("/api/library/campaigns", { "x-dm-key": "guess " + i });
  assert.deepEqual([r.status, (await json(r)).error.code], [429, "TOO_MANY"]);
  r = await f.get("/api/library/campaigns", { "x-dm-key": "open sesame" }); assert.equal(r.status, 429); assert.match((await json(r)).error.message, /Too many wrong DM passphrases.*Wait 1[45] minutes/);
});

test("a feature that campaign.json switches off is closed on the server, and a campaign without switches is not", async t => {
  const f = await apiFixture(t, {});
  fs.writeFileSync(path.join(f.content, "campaign.json"), JSON.stringify({ version: 1, ruleset: "5e-2014", id: "quiet", title: "Quiet", features: { dynamicLighting: true, essence: false, tricksOrTreats: false } }));
  await f.s.stop(); await f.s.start(); // campaign.json is read when the game is loaded
  const dm = await f.screen("dm", "DM");
  const act = a => f.post("/api/action", a, { "content-type": "application/json", "x-connection": dm.id });
  for (const a of [{ type: "essenceAdd", essence: "Essence of Fear" }, { type: "candyUse", heroId: "x", id: "y" }, { type: "fifthToll" }, { type: "campaign", round: 3 }, { type: "campaign", clues: [true] }, { type: "campaign", trust: 2 }, { type: "playerDoor" }, { type: "expedition" }, { type: "embark", n: 1 }, { type: "lairGroupOpen", map: "/x", monster: "M", members: ["h"], manual: true }, { type: "team", id: "h", group: 2 }, { type: "teamsImport", teams: {} }]) {
    const r = await act(a);
    assert.equal(r.status, 409, a.type); assert.equal((await r.json()).error.code, "FEATURE_OFF");
  }
  assert.equal((await act({ type: "chat", text: "hello" })).status, 204);
  const g = await apiFixture(t, {});
  fs.rmSync(path.join(g.content, "campaign.json"), { force: true });
  const dm2 = await g.screen("dm", "DM");
  for (const a of [{ type: "campaign", round: 3 }, { type: "expedition" }, { type: "embark", n: 1 }, { type: "lairGroupOpen", map: "/x", monster: "M", members: ["h"], manual: true }, { type: "team", id: "h", group: 2 }]) {
    const r = await g.post("/api/action", a, { "content-type": "application/json", "x-connection": dm2.id });
    assert.notEqual((await r.clone().text()).includes("FEATURE_OFF"), true, "no campaign.json: nothing is closed (" + a.type + ")");
  }
});

test("Winter Wonderland's switches: no Devil's Die, and its groups still go into different rooms by hand", () => {
  const m = CampaignManifest.loadManifest(path.join(__dirname, "..", "..", "campaigns", "winter-wonderland"));
  assert.equal(CampaignManifest.switchedOff(m, { type: "expedition" }).feature, "devilsDie");
  for (const type of ["lairGroupOpen", "team", "encounter", "room", "playerDoor"]) assert.equal(CampaignManifest.switchedOff(m, { type }), null, type);
  for (const k of ["essences", "clues", "trust"]) assert.ok(CampaignManifest.switchedOff(m, { type: "campaign", [k]: [] }), k);
});

test("a custom campaign runs on the unchanged engine: a game of it never reads a Halloween or Winter name from the engine", () => {
  // the engine and the server name no campaign: what is Halloween's lives in its pack and its switches
  const banned = /halloween|winter wonderland|haunted mansion|umbraeth/i;
  const files = [...fs.readdirSync(path.join(__dirname, "..", "engine")).map(f => path.join("engine", f)), "server.js"];
  const hits = [];
  for (const rel of files) fs.readFileSync(path.join(__dirname, "..", rel), "utf8").split("\n").forEach((line, i) => { if (banned.test(line) && !/^\s*(\/\/|\*)/.test(line) && !/\/\/.*$/.test(line.replace(/(["'`]).*?\1/g, ""))) hits.push(rel + ":" + (i + 1) + ": " + line.trim().slice(0, 100)); });
  assert.ok(hits.length <= 40, "campaign names in program code (the count is held down, see docs/campaign-creator.md): " + hits.length);
});
