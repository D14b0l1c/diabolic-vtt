// Run from repository root: node --test app/tests/hero-file.test.js
// Hero files (engine/hero-file.js, docs/hero-files.md): a hero saved as a file on one server is the same hero on another: its
// build, equipment, the table's own entries it uses and its picture. Nothing already there is replaced, and what the other
// server does not know is named, never guessed.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const HeroFile = require("../engine/hero-file.js");
const BuildSheet = require("../engine/build-sheet.js");
const { row, shelf } = require("../client/saved-heroes.js");
const { html: fileCard, askFirst } = require("../client/hero-file-card.js");
const { apiFixture, until } = require("./api-test-kit.js");

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
const srd = Object.fromEntries(["weapons", "armor", "gear", "tools", "packs", "magic-items", "spells", "feats", "conditions"]
  .map(f => [f, JSON.parse(fs.readFileSync(path.join(__dirname, "..", "catalogs", "srd-5.1", f + ".json"), "utf8"))]));
const plainLists = BuildSheet.catalogsFor(srd, []);
const BLADE = { id: "custom:weapon:moon-blade-abc123", kind: "weapon", source: "custom", name: "Moon Blade", weaponKind: "melee", category: "martial", damage: "1d8", damageType: "slashing", attackBonus: 1, properties: ["finesse"] };
const ownLists = BuildSheet.catalogsFor(srd, [BLADE]);
const build = (over = {}) => ({ version: 1, ruleset: "5e-2014", race: { id: "human" }, backgroundId: null, baseAbilities: { str: 10, dex: 15, con: 14, int: 12, wis: 13, cha: 8 }, abilityMethod: "standard",
  advancement: [{ classId: "fighter" }], subclasses: {}, choices: { skills: {}, tools: {}, options: {} }, equipment: [], spells: [], ...over });
const rogue = id => build({ advancement: [{ classId: "rogue" }, { classId: "rogue", hpRoll: 5 }, { classId: "rogue" }, { classId: "rogue", asi: { dex: 2 } }, { classId: "rogue" }], subclasses: { rogue: "thief" },
  choices: { skills: { rogue: ["Stealth", "Perception", "Acrobatics", "Deception"] }, tools: {}, options: { rogue: { expertise: ["Stealth", "Perception"] } } },
  equipment: [{ id, equipped: true }, { id: "leather", equipped: true }] });
const file = (hero, over = {}) => JSON.stringify({ kind: "diabolic-vtt-hero", formatVersion: 1, ruleset: "5e-2014", hero, ...over });

test("the file leaves out whose hero it is, the game, and what the party or a campaign gave", () => {
  const out = HeroFile.write({ sheet: { id: "hero-1", name: "Test Hero", hpMax: 9, hp: 2, owner: "Player One", token: "/uploads/x.png", coins: { gp: 4 }, lore: { books: {} }, room: "/content/a.png", notes: "mine", xp: 300 }, catalogs: plainLists });
  const notice = fs.readFileSync(path.join(__dirname, "..", "..", "LICENSE-SRD.md"), "utf8");
  const credit = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "catalogs", "srd-5.1", "attribution.json"), "utf8"));
  assert.ok(credit.attribution.length > 200 && notice.includes(credit.attribution), "the credit is the one of LICENSE-SRD.md, word for word");
  assert.deepEqual(Object.keys(out.hero).sort(), ["hpMax", "id", "name", "notes", "xp"]);
  assert.ok(!JSON.stringify(out).includes("Player One"));
  assert.equal(HeroFile.read(JSON.stringify(out)).sheet.notes, "mine");
  assert.equal(HeroFile.fileName("Zoë \"the\" <Bold>/.."), "Zoe the Bold.hero.json");
  assert.equal(HeroFile.fileName("竜"), "Hero.hero.json");
});

test("the table's own entries travel with their numbers; without them they are named, not guessed", () => {
  const sheet = { id: "hero-1", name: "R", build: BuildSheet.cleanBuild(rogue(BLADE.id)) };
  const carried = HeroFile.carry(sheet, ownLists);
  assert.equal(sheet.build.custom, undefined, "the sheet given is not touched");
  assert.equal(carried.build.custom.weapons[0].name, "Moon Blade");
  assert.deepEqual(HeroFile.missing(carried, plainLists), []);
  const here = {}, there = {};
  BuildSheet.applyBuild(Object.assign(here, { build: sheet.build }), ownLists);
  BuildSheet.applyBuild(Object.assign(there, { build: carried.build }), plainLists);
  assert.deepEqual(there.attacks, here.attacks);
  assert.ok(here.attacks.some(a => a.name === "Moon Blade"));
  assert.equal(HeroFile.carry(carried, ownLists), carried, "carried once");
  const out = HeroFile.write({ sheet, catalogs: ownLists });
  assert.deepEqual(out.content, [{ id: BLADE.id, name: "Moon Blade" }]);
  assert.deepEqual(HeroFile.notToShare(out), { refused: [], unknown: ["Moon Blade"] }, "no permission on record: the page says so");
  assert.equal("content" in HeroFile.write({ sheet: { id: "h", name: "H" }, catalogs: plainLists }), false);
  const gone = HeroFile.missing(sheet, plainLists);
  assert.deepEqual(gone, [{ kind: "item", id: BLADE.id, name: "Moon Blade" }]);
  assert.deepEqual(HeroFile.without(sheet, gone).build.equipment, [{ id: "leather", equipped: true }]);
  assert.equal(sheet.build.equipment.length, 2);
  const feat = { id: "h", name: "F", build: build({ advancement: [...Array(4)].map((_, i) => ({ classId: "fighter", ...(i === 3 ? { feat: "custom:feat:lucky-star-zzzzzz" } : {}) })) }) };
  const lost = HeroFile.missing(feat, plainLists);
  assert.deepEqual(lost.map(m => [m.kind, m.name]), [["feat", "Lucky Star"]]);
  assert.equal("feat" in HeroFile.without(feat, lost).build.advancement[3], false);
});

const REL = "rel_" + "a".repeat(32), DIGEST = "sha256:" + "b".repeat(64), OTHER = "sha256:" + "c".repeat(64);
const PIER = { release: REL, digest: DIGEST, source: { id: "pier-nights", author: "Harbor Lab" }, version: "1.1.0", license: { id: "CC-BY-4.0", attribution: "Pier Nights by Harbor Lab", redistribution: "with-attribution" } };
const LENS = "hb-pier-nights:weapon:tide-hook", HOOK = { ...BLADE, id: LENS, source: "homebrew", name: "Tide Hook" };

test("a file says which version of which collection an entry is from, and keeps saying it in every game the hero goes to", () => {
  const lists = BuildSheet.catalogsFor(srd, [BLADE, HOOK]), asked = [];
  const origin = id => { asked.push(id); return id.startsWith("custom:") ? { game: "main" } : PIER; };
  const b = rogue(BLADE.id); b.equipment.push({ id: LENS });
  const sheet = { id: "hero-1", name: "R", build: BuildSheet.cleanBuild(b) };
  const out = HeroFile.write({ sheet, catalogs: lists, origin });
  assert.deepEqual(out.content, [{ id: BLADE.id, name: "Moon Blade", pin: { ref: BLADE.id, game: "main" } },
    { id: LENS, name: "Tide Hook", pin: { ref: LENS, release: REL, digest: DIGEST }, source: PIER.source, version: "1.1.0", license: PIER.license }]);
  assert.deepEqual(asked, [BLADE.id, LENS]);
  assert.deepEqual(HeroFile.notToShare(out), { refused: [], unknown: ["Moon Blade"] }, "a license with its credit is permission");
  // a server that has neither: the hero is whole there, and the next file says the same
  const there = { ...HeroFile.read(JSON.stringify(out)).sheet };
  there.build = BuildSheet.cleanBuild(there.build);
  assert.deepEqual(HeroFile.missing(there, plainLists), []);
  const wrong = () => { throw new Error("an entry the hero brought is not asked about again"); };
  assert.deepEqual(HeroFile.write({ sheet: there, catalogs: lists, origin: wrong }).content, out.content);
  assert.deepEqual(HeroFile.credits(there), ["Tide Hook: from pier-nights 1.1.0 by Harbor Lab (CC-BY-4.0). Pier Nights by Harbor Lab."]);
  assert.match(HeroFile.credits(there, () => ({ ...PIER, digest: OTHER }))[0], /another version of it; the hero keeps the numbers it came with/);
  assert.doesNotMatch(HeroFile.credits(there, () => PIER)[0], /another version/);
});

test("a saved hero keeps what it carries of a collection that is switched off or gone when it is saved again", () => {
  const b = rogue(BLADE.id); b.equipment.push({ id: LENS });
  const sheet = { id: "hero-1", name: "R", build: BuildSheet.cleanBuild(b) }, there = BuildSheet.catalogsFor(srd, [BLADE, HOOK]), gone = BuildSheet.catalogsFor(srd, [BLADE]);
  const origin = id => (id.startsWith("custom:") ? { game: "main" } : PIER), none = id => (id.startsWith("custom:") ? { game: "main" } : null);
  const first = HeroFile.carry(sheet, there, origin), again = HeroFile.carry(sheet, gone, none, first);
  assert.deepEqual(HeroFile.contentOf(again), HeroFile.contentOf(first)); assert.deepEqual(HeroFile.missing(again, gone), []);
  assert.deepEqual(HeroFile.missing(HeroFile.carry(sheet, gone, none), gone).map(m => m.id), [LENS], "with nothing saved before there is nothing to keep");
  const bare = { ...sheet, build: BuildSheet.cleanBuild(rogue(BLADE.id)) };
  assert.ok(!JSON.stringify(HeroFile.carry(bare, gone, none, first)).includes(LENS), "what the hero gave away is not kept");
});

test("a race, background or subclass chosen from a collection is on record too", () => {
  const sub = "hb-pier-nights:class:way-of-the-tide";
  const b = build({ race: { id: "tidefolk", ref: "hb-pier-nights:race:tidefolk", custom: { name: "Tidefolk" } }, backgroundId: "dockhand", advancement: [{ classId: "fighter" }, { classId: "fighter" }, { classId: "fighter" }], subclasses: { fighter: "way-of-the-tide" },
    custom: { subclasses: [{ id: "way-of-the-tide", ref: sub, classId: "fighter", name: "Way of the Tide", features: { 3: ["Undertow"] } }, { id: "left-behind", ref: "hb-pier-nights:class:left-behind", classId: "fighter", name: "Left Behind", features: { 3: ["X"] } }],
      backgrounds: [{ id: "dockhand", ref: "hb-pier-nights:background:dockhand", name: "Dockhand", skills: ["Athletics", "Perception"], tools: [], toolChoices: 0, languageChoices: 2, feature: { id: "f", name: "F" }, equipment: [], gold: 0 }] } });
  const out = HeroFile.write({ sheet: { id: "h", name: "H", build: BuildSheet.cleanBuild(b) }, catalogs: plainLists, origin: () => PIER });
  assert.deepEqual(out.content.map(e => [e.name, e.pin && e.pin.ref]), [["Tidefolk", "hb-pier-nights:race:tidefolk"], ["Way of the Tide", "hb-pier-nights:subclass:way-of-the-tide"], ["Dockhand", "hb-pier-nights:background:dockhand"]]);
  assert.equal(out.hero.build.origins.length, 1, "one record for one collection");
  // a whole class of a collection, once a build may hold one
  const tide = "hb-pier-nights:class:tidecaller", one = (id, classId) => HeroFile.contentOf({ build: { advancement: [{ classId }], custom: { classes: [{ id, ref: tide, name: "Tidecaller" }] }, origins: [{ ids: [tide], ...PIER }] } });
  assert.deepEqual(one("tidecaller-x", "tidecaller-x").map(e => [e.name, e.pin.ref]), [["Tidecaller", tide]]);
  assert.deepEqual(one("tidecaller-x", "fighter"), [], "not the hero's class any more");
  assert.doesNotThrow(() => BuildSheet.applyBuild({ build: out.hero.build }, plainLists));
});

test("what a file claims is checked: only references that name one version, and nothing that is not text", () => {
  const cleaned = origins => BuildSheet.cleanBuild(build({ origins })).origins;
  assert.deepEqual(cleaned([{ ids: [LENS, "srd-5-1:weapon:longsword:x", 7, LENS], ...PIER, extra: { a: 1 } }]), [{ ids: [LENS], ...PIER }]);
  assert.equal(cleaned([{ ids: [LENS], game: "main" }]), undefined, "a collection's entry needs its release and digest");
  assert.equal(cleaned([{ ids: [LENS], ...PIER, digest: "sha256:1" }]), undefined);
  assert.equal(cleaned([{ ids: [BLADE.id], release: REL }]), undefined, "a table's entry needs its game");
  assert.equal(cleaned("x"), undefined);
  assert.equal(cleaned([null, 3, { ids: "x" }]), undefined);
  const odd = cleaned([{ ids: [LENS], ...PIER, source: { id: 5, author: " " }, license: { redistribution: "please", attribution: ["x"] } }]);
  assert.deepEqual(odd, [{ ids: [LENS], release: REL, digest: DIGEST, version: "1.1.0" }]);
  // a build with no room for the origins keeps its numbers
  const big = { id: "h", name: "H", build: BuildSheet.cleanBuild(build({ equipment: [{ id: LENS }], inventoryNotes: "x".repeat(2000), features: [...Array(40)].map((_, i) => ({ id: "f" + i, name: "F", note: "n".repeat(400) })) })) };
  const long = { ...PIER, license: { attribution: "a".repeat(1900) }, source: { author: "b".repeat(200), id: "pier-nights" } };
  const room = 30000 - JSON.stringify(big.build).length; big.build.equipment.push(...[...Array(Math.floor((room - 1200) / 230))].map((_, i) => ({ id: "torch", note: "t".repeat(200) })));
  const carried = HeroFile.carry(big, BuildSheet.catalogsFor(srd, [HOOK]), () => long);
  assert.equal(carried.build.custom.weapons[0].name, "Tide Hook"); assert.equal(carried.build.origins, undefined);
});

test("the page tells what may not be passed on", () => {
  const say = content => askFirst(HeroFile.notToShare({ content }));
  assert.equal(say([{ name: "A", license: { redistribution: "allowed" } }]), "");
  assert.match(say([{ name: "A", license: { redistribution: "not-allowed" } }]), /holds A\. The maker does not allow sharing it/);
  assert.match(say([{ name: "A", license: { redistribution: "with-attribution" } }]), /Nothing on record/, "no credit to show");
  assert.match(say([{ name: "A", license: { redistribution: "not-allowed" } }, { name: "B" }]), /A\. The maker.*also holds B\. Nothing on record/);
  assert.equal(say(undefined), "");
});

test("a file that is not a hero, is newer, or is made for other rules is refused with the reason", () => {
  const code = text => { try { HeroFile.read(text); } catch (e) { return e.code; } return "read"; };
  assert.equal(code("not json"), "BAD_HERO_FILE");
  assert.equal(code("[]"), "BAD_HERO_FILE");
  assert.equal(code(JSON.stringify({ kind: "something" })), "BAD_HERO_FILE");
  assert.equal(code(file({ name: "A" }, { formatVersion: 2 })), "NEWER_HERO_FILE");
  assert.equal(code(file({ name: "A" }, { ruleset: "5e-2024" })), "OTHER_RULESET");
  assert.equal(code(file({ name: "A" }, { ruleset: undefined })), "OTHER_RULESET");
  assert.equal(code(file({ name: "A", build: { ...build(), ruleset: "5e-2024" } })), "OTHER_RULESET");
  const alias = HeroFile.read(file({ name: "A", build: { ...build(), ruleset: "dnd-5e-2014" } }, { ruleset: "dnd-5e-2014" }));
  assert.equal(alias.sheet.build.ruleset, "5e-2014", "the other name of the same rules is read");
  assert.equal(code(file({ name: " " })), "BAD_HERO_FILE");
  assert.equal(code("\uFEFF" + file({ name: "A" })), "read");
});

test("the list offers the file, and the card names what is missing, all escaped", () => {
  const esc = v => String(v).replace(/</g, "&lt;");
  const h = { id: "h1", name: "<b>Ardent", cls: "Fighter", level: 3, player: "Player One", picture: "", imported: true };
  assert.match(row(h, false, esc), /data-file="h1"[\s\S]*Save as file/);
  assert.match(row(h, false, esc), /From a hero file · Player One/);
  const card = fileCard({ name: "<i>A", cls: "Rogue 5", level: 5, notes: ["<u>n"], missing: [{ kind: "item", id: "x", name: "<s>Blade" }] }, esc, "Add");
  assert.ok(!/<i>|<u>|<s>/.test(card));
  assert.match(card, /Bring in without it/);
  assert.match(fileCard({ name: "A", level: 1, notes: [], missing: [] }, esc, "Add to the saved heroes"), /Add to the saved heroes/);
  assert.equal(shelf([], esc), "");
  assert.match(shelf([{ id: "a", sheet: { name: "<b>Q", cls: "Rogue 5" } }], esc), /data-shelf="a"><b>&lt;b>Q/);
});

test("from one server to another: a first-level hero and a level 5 rogue arrive whole, play, and come home as the same hero", { timeout: 240000 }, async t => {
  const a = await apiFixture(t), b = await apiFixture(t);
  const dmA = await a.screen("dm", "Test DM"), one = await a.screen("player", "Player One"), dmB = await b.screen("dm", "Other DM"), two = await b.screen("player", "Player Two");
  const act = async (f, c, x) => { const r = await f.post("/api/action", x, { "x-connection": c.id }), text = await r.text(); return { status: r.status, out: text ? JSON.parse(text) : {} }; };
  const state = async (f, c) => (await (await f.get("/api/v1/game/state", { "x-connection": c.id })).json());
  const take = async (f, c, text, q) => { const r = await f.post("/api/saved-heroes/import?" + q, text, { "x-connection": c.id }); return { status: r.status, out: await r.json() }; };
  const { fetchTimed } = require("./server-test-kit.js");

  assert.equal((await act(a, dmA, { type: "customAdd", entry: { kind: "weapon", name: "Moon Blade", weaponKind: "melee", category: "martial", damage: "1d8", damageType: "slashing", attackBonus: 1, properties: ["finesse"] } })).status < 300, true);
  const blade = (await (await a.get("/api/rules-catalog?kind=weapon")).json()).options.find(o => o.source === "custom").id;
  const up = await (await fetchTimed(a.base + "/api/upload", { method: "POST", headers: { "Content-Type": "image/png", "X-Name": "mine" }, body: png })).json();
  assert.ok((await act(a, one, { type: "sheet", sheet: { id: "hero-rogue-1", name: "Quill", hp: 999, build: rogue(blade), notes: "a promise", token: up.url } })).status < 300);
  assert.ok((await act(a, one, { type: "sheet", sheet: { id: "hero-first-1", name: "Ardent", hp: 999, build: build({ equipment: [{ id: "longsword", equipped: true }, { id: "chain-mail", equipped: true }] }) } })).status < 300);
  await until("both are saved", async () => (await (await a.get("/api/saved-heroes", { "x-connection": one.id })).json()).heroes.length === 2);
  await act(a, one, { type: "sheetHp", id: "hero-rogue-1", mode: "damage", amount: 5 });
  const home = Object.fromEntries((await state(a, dmA)).sheets.map(s => [s.id, s]));

  assert.equal((await a.get("/api/saved-heroes/hero-rogue-1/file")).status, 403);
  assert.equal((await a.get("/api/saved-heroes/nobody-here/file", { "x-connection": one.id })).status, 404);
  const files = {};
  for (const id of ["hero-rogue-1", "hero-first-1"]) {
    const r = await a.get("/api/saved-heroes/" + id + "/file", { "x-connection": one.id });
    assert.equal(r.status, 200);
    assert.match(r.headers.get("content-disposition"), /attachment; filename="(Quill|Ardent)\.hero\.json"/);
    files[id] = await r.text();
    assert.ok(!files[id].includes("Player One"));
    if (id === "hero-rogue-1") assert.deepEqual(JSON.parse(files[id]).content, [{ id: blade, name: "Moon Blade", pin: { ref: blade, game: "main" } }]);
    assert.match(JSON.parse(files[id]).attribution, /^This work includes material taken from the System Reference Document 5\.1/);
  }
  // looking keeps nothing
  const look = await take(b, two, files["hero-rogue-1"], "step=check");
  assert.deepEqual([look.status, look.out.name, look.out.level, look.out.picture, look.out.missing], [200, "Quill", 5, true, []]);
  assert.equal((await (await b.get("/api/saved-heroes", { "x-connection": two.id })).json()).heroes.length, 0);

  for (const id of Object.keys(files)) {
    const got = await take(b, two, files[id], "step=apply");
    assert.deepEqual([got.status, got.out.state, got.out.id], [200, "new", id]);
    assert.equal((await act(b, two, { type: "heroLoad", id })).status, 200);
  }
  const away = Object.fromEntries((await state(b, dmB)).sheets.map(s => [s.id, s]));
  for (const id of Object.keys(files)) {
    for (const k of ["name", "cls", "race", "level", "ac", "hpMax", "speed", "abil", "saves", "skills", "attacks", "features", "inventory", "notes", "rolls"]) assert.deepEqual(away[id][k], home[id][k], id + " " + k);
    assert.equal(away[id].hp, away[id].hpMax, "rested");
    assert.equal(away[id].owner, "Player Two");
  }
  assert.equal(Object.entries(away["hero-rogue-1"].skills).find(([k]) => /^stealth$/i.test(k))[1], 2, "expertise");
  assert.ok(away["hero-rogue-1"].attacks.some(x => x.name === "Moon Blade"));
  assert.deepEqual(Buffer.from(await (await b.get(away["hero-rogue-1"].token)).arrayBuffer()), png);

  // the same file again adds nothing; home again, unchanged, it is the hero that is there
  assert.equal((await take(b, two, files["hero-rogue-1"], "step=apply")).out.state, "same");
  const back = await (await b.get("/api/saved-heroes/hero-rogue-1/file", { "x-connection": two.id })).text();
  assert.equal((await take(a, one, back, "step=apply")).out.state, "same");
  // changed in the meantime: both are kept, and taking the copy in twice still makes one
  const changed = JSON.parse(back); changed.hero.notes = "another promise";
  const copy = await take(a, one, JSON.stringify(changed), "step=apply");
  assert.equal(copy.out.state, "copy");
  assert.notEqual(copy.out.id, "hero-rogue-1");
  assert.equal((await take(a, one, JSON.stringify(changed), "step=apply")).out.state, "same");
  assert.equal((await state(a, dmA)).sheets.find(s => s.id === "hero-rogue-1").notes, "a promise");

  // something this server does not know: named, refused, and left out only when asked
  const lost = JSON.parse(files["hero-rogue-1"]); delete lost.hero.build.custom; lost.hero.id = "hero-lost-01"; lost.picture.data = "AAAA";
  const seen = await take(b, two, JSON.stringify(lost), "step=check");
  assert.deepEqual(seen.out.missing.map(m => m.name), ["Moon Blade"]);
  assert.equal(seen.out.notes.length, 1, "a picture that is none is said");
  const no = await take(b, two, JSON.stringify(lost), "step=apply");
  assert.deepEqual([no.status, no.out.error.code], [409, "MISSING_CONTENT"]);
  assert.equal((await take(b, two, JSON.stringify(lost), "step=apply&without=1")).out.state, "new");

  const other = await take(b, two, file({ name: "X" }, { ruleset: "5e-2024" }), "step=apply");
  assert.deepEqual([other.status, other.out.error.code], [400, "OTHER_RULESET"]);
  assert.equal((await take(b, two, "{}", "step=nothing")).out.error.code, "BAD_STEP");
  const bad = await take(b, two, file({ name: "X", build: { ...build(), advancement: [{ classId: "jester" }] } }), "step=check");
  assert.equal(bad.out.error.code, "BAD_HERO");
});

test("a hero brought into a game without map vision shows what it carries as soon as its player picks it", { timeout: 120000 }, async t => {
  const f = await apiFixture(t), one = await f.screen("player", "Player One"), h = { "x-connection": one.id }, id = "hero-file-01";
  const hero = { id, name: "Quill", hpMax: 20, build: rogue("dagger") };
  assert.equal((await f.post("/api/saved-heroes/import?step=apply", file(hero), h)).status, 200);
  assert.equal((await f.post("/api/action", { type: "heroLoad", id, who: "Player One", role: "player" }, h)).status, 200);
  assert.ok((await f.post("/api/action", { type: "playing", id, connection: one.id, who: "Player One", role: "player" }, h)).status < 300);
  const seen = await until("the hero with its things", () => { const m = one.last("state"), s = m && m.state.sheets.find(x => x.id === id); return s && s.build.equipment.length ? s : null; });
  assert.deepEqual(seen.build.equipment.map(e => e.id), ["dagger", "leather"]);
  assert.ok(seen.attacks.some(x => x.name === "Dagger"));
});

test("a saved hero of other rules is not turned into plain numbers when it is loaded", { timeout: 120000 }, async t => {
  const f = await apiFixture(t), dir = path.join(f.data, "saved-heroes"), id = "hero-other-1";
  const name = require("node:crypto").createHash("sha256").update(id).digest("hex").slice(0, 32) + ".json";
  fs.mkdirSync(dir, { recursive: true });
  const text = JSON.stringify({ version: 1, id, player: "Player One", gameName: "", updatedAt: "2026-01-01T00:00:00.000Z", picture: "", token: "", sheet: { id, name: "Later", hpMax: 9, build: { ...build(), ruleset: "5e-2024" } }, seen: {} });
  fs.writeFileSync(path.join(dir, name), text);
  const one = await f.screen("player", "Player One");
  const r = await f.post("/api/action", { type: "heroLoad", id }, { "x-connection": one.id });
  assert.equal(r.status, 400);
  assert.match((await r.json()).error.message, /made for other rules \(5e-2024\)/);
  assert.equal(fs.readFileSync(path.join(dir, name), "utf8"), text);
});
