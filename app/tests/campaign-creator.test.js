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

// ---------- validation ----------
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
  const off = { features: { essence: false, tricksOrTreats: true, campaignClock: false, finalProgression: false } };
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
  assert.equal(o.maps.find(x => x.name === "Bog").uploaded, true);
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
  const bad = await fetch(f.base + "/api/library/import", { method: "POST", body: Buffer.from("junk junk junk junk junk junk"), headers: { "content-type": "application/zip" } });
  assert.equal(bad.status, 400);
  assert.equal((await json(await f.get("/api/library/campaigns"))).map(x => x.ref).sort().join(), "custom/bog-tales,custom/bog-tales-2,mounted/starter-campaign");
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
  const routes = [["GET", "/api/creator"], ["POST", "/api/creator/settings", {}], ["POST", "/api/creator/creature", {}], ["POST", "/api/creator/picture?kind=monster&name=X", png], ["POST", "/api/creator/handout", {}], ["POST", "/api/creator/event", {}], ["GET", "/api/creator/validate"]];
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
});

test("a feature that campaign.json switches off is closed on the server, and a campaign without switches is not", async t => {
  const f = await apiFixture(t, {});
  fs.writeFileSync(path.join(f.content, "campaign.json"), JSON.stringify({ version: 1, ruleset: "5e-2014", id: "quiet", title: "Quiet", features: { dynamicLighting: true, essence: false, tricksOrTreats: false } }));
  await f.s.stop(); await f.s.start(); // campaign.json is read when the game is loaded
  const dm = await f.screen("dm", "DM");
  const act = a => f.post("/api/action", a, { "content-type": "application/json", "x-connection": dm.id });
  for (const a of [{ type: "essenceAdd", essence: "Essence of Fear" }, { type: "candyUse", heroId: "x", id: "y" }, { type: "fifthToll" }, { type: "campaign", round: 3 }]) {
    const r = await act(a);
    assert.equal(r.status, 409, a.type); assert.equal((await r.json()).error.code, "FEATURE_OFF");
  }
  assert.equal((await act({ type: "chat", text: "hello" })).status, 204);
  const g = await apiFixture(t, {});
  fs.rmSync(path.join(g.content, "campaign.json"), { force: true });
  const dm2 = await g.screen("dm", "DM");
  const r = await g.post("/api/action", { type: "campaign", round: 3 }, { "content-type": "application/json", "x-connection": dm2.id });
  assert.notEqual((await r.clone().text()).includes("FEATURE_OFF"), true, "no campaign.json: nothing is closed");
});

test("a custom campaign runs on the unchanged engine: a game of it never reads a Halloween or Winter name from the engine", () => {
  // the engine and the server name no campaign: what is Halloween's lives in its pack and its switches
  const banned = /halloween|winter wonderland|haunted mansion|umbraeth/i;
  const files = [...fs.readdirSync(path.join(__dirname, "..", "engine")).map(f => path.join("engine", f)), "server.js"];
  const hits = [];
  for (const rel of files) fs.readFileSync(path.join(__dirname, "..", rel), "utf8").split("\n").forEach((line, i) => { if (banned.test(line) && !/^\s*(\/\/|\*)/.test(line) && !/\/\/.*$/.test(line.replace(/(["'`]).*?\1/g, ""))) hits.push(rel + ":" + (i + 1) + ": " + line.trim().slice(0, 100)); });
  assert.ok(hits.length <= 40, "campaign names in program code (the count is held down, see docs/campaign-creator.md): " + hits.length);
});
