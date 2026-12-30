// Run from repository root: node --test app/tests/homebrew-pdf.test.js
// Homebrew out of a PDF or pasted text (docs/homebrew-pdf.md): the text of a page in reading order, what is recognized in it, the standard fields
// with their boxes, and the three steps of the panel against a running server. The rulebook is the free SRD 5.1 that comes with the app, whose
// catalogs say what must be found; the other PDFs are made here, of invented things.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const Pdf = require("../client/pdf-text.js");
const Fields = require("../engine/homebrew-fields.js");
const Reader = require("../engine/homebrew-text.js");
const Kinds = require("../engine/homebrew-kinds.js");
const Draft = require("../client/homebrew-draft.js");
const UI = require("../client/workshop.js");
const RulesCatalog = require("../engine/rules-catalog.js");
const Sheet = require("../engine/derive-sheet.js");
const { game } = require("./auth-kit.js");

const SRD = path.join(__dirname, "..", "catalogs", "srd-5.1"), catalog = f => JSON.parse(fs.readFileSync(path.join(SRD, f + ".json"), "utf8"));
const errors = e => Kinds.validators[e.kind]({ name: e.name, data: e.data }).filter(f => f.severity === "error"), open = e => Fields.gaps(e, errors(e)).filter(g => !g.optional).map(g => g.path);
// pages: lists of [text, x, y, size, bold]; packed: with Flate. widths are Helvetica's, which a PDF need not state
function makePdf(pages, { packed = true, extra = "", info = "" } = {}) {
  const out = ["%PDF-1.7\n"], at = []; let n = 0, size = out[0].length; const push = s => { out.push(s); size += Buffer.byteLength(s, "latin1"); }, object = body => { at[++n] = size; push(`${n} 0 obj\n${body}\nendobj\n`); return n; };
  object("<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>"); object("<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>");
  const kids = pages.map(lines => {
    const code = (Array.isArray(lines) ? lines.map(([t, x, y, s = 10, b]) => `BT /F${b ? 2 : 1} ${s} Tf 1 0 0 1 ${x} ${y} Tm (${t.replace(/[\\()]/g, "\\$&")}) Tj ET`).join("\n") : lines) + extra, bytes = packed ? zlib.deflateSync(Buffer.from(code, "latin1")) : Buffer.from(code, "latin1");
    const stream = object(`<</Length ${bytes.length}${packed ? "/Filter/FlateDecode" : ""}>>stream\n${bytes.toString("latin1")}\nendstream`);
    return object(`<</Type/Page/Parent 999 0 R/MediaBox[0 0 612 792]/Resources<</Font<</F1 1 0 R/F2 2 0 R>>>>/Contents ${stream} 0 R>>`);
  });
  const parent = n + 1, text = out.map(s => s.replaceAll("999 0 R", parent + " 0 R")); out.splice(0, out.length, ...text); object(`<</Type/Pages/Count ${kids.length}/Kids[${kids.map(k => k + " 0 R").join(" ")}]>>`);
  const root = object(`<</Type/Catalog/Pages ${parent} 0 R>>`), about = info ? object(info) : 0; push(`trailer\n<</Size ${n + 1}/Root ${root} 0 R${about ? `/Info ${about} 0 R` : ""}>>\n%%EOF\n`); return Buffer.from(out.join(""), "latin1");
}
// lines set in one column from the top: "# " a chapter, "## " a name
const column = (text, x = 54, top = 730) => { let y = top; return text.trim().split("\n").map(l => { const size = l.startsWith("# ") ? 20 : l.startsWith("## ") ? 13 : 10; y -= size + 4; return [l.replace(/^#+ /, ""), x, y, size, size > 10]; }); };
const linesOf = async data => { const doc = await Pdf.open(data), pages = []; for (let i = 1; i <= doc.count; i++) pages.push({ ...await doc.page(i), n: i }); return Pdf.tidy(pages).flatMap(p => p.lines.map(l => ({ ...l, page: p.n }))); };
const TIDE = `# Spells
## Salt Lash
2nd-level conjuration
Casting Time: 1 action
Range: 60 feet
Components: V, S, M (a pinch of salt)
Duration: Concentration, up to 1 minute
A rope of brine whips around one creature that you can see.
The target takes 3d6 cold damage.
## Drip
Evocation cantrip
Casting Time: 1 action
Range: 30 feet
Components: V, S
Make a ranged spell attack. On a hit, it takes 1d8 cold damage.
# Bestiary
## Brine Hound
Medium monstrosity, unaligned
Armor Class 13 (natural armor)
Speed 40 ft., swim 40 ft.
STR DEX CON INT WIS CHA
14 (+2) 15 (+2) 12 (+1) 3 (-4) 12 (+1) 6 (-2)
Senses passive Perception 11
Challenge 1 (200 XP)
Actions
Bite. Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: 6 (1d8 + 2) piercing damage.`;

test("the standard fields are the ones the rules catalog and the database keep, and every example answer is one they take", () => {
  assert.deepEqual(Fields.SKILLS, Object.keys(Sheet.SKILLS));
  // kept, and not asked for one by one: they hold parts of their own
  const APART = { spell: [], item: ["contents", "speed", "costMultiplier", "weightMultiplier", "attunementBy", "baseItem", "bonusChoices", "bonusTo", "bonusRarity"], "magic-item": ["attunementBy", "baseItem", "bonusChoices", "bonusTo", "bonusRarity"], armor: ["ac"], feat: ["benefits"], class: ["improvementLevels", "attacksByLevel", "pathLevel", "paths", "gear"], effect: ["stack", "group", "removeOn", "resource"] };
  for (const kind of Fields.KINDS) {
    const kept = Kinds.fieldsOf(kind), asked = Fields.of(kind).map(f => f.key).filter(k => k !== "text"); assert.deepEqual([...asked, ...(APART[kind] || [])].sort(), [...kept].sort(), kind);
    if (RulesCatalog.FIELDS[kind] && kind !== "class" && kind !== "condition") for (const k of asked) if (kind !== "item" && k !== "effects") assert.ok(k in RulesCatalog.FIELDS[kind], kind + "." + k);
    for (const f of Fields.of(kind)) {
      assert.ok(f.label && ["must", "usual", "more"].includes(f.ask) && (f.example || f.options || f.key === "text"), kind + "." + f.key); if (kind !== "npc") assert.equal(f.ask === "must", !!f.as, kind + "." + f.key); // (somebody without a race is nothing plainer: their notes are the DM's)
      for (const answer of f.options ? f.options.map(o => o[1]) : f.key === "text" ? [] : [f.example]) {
        const v = Fields.read(kind, f.key, answer), wrong = Kinds.validators[kind]({ name: "x", data: (d => { Fields.put(d, f.key, v); return d; })({}) }).filter(x => x.severity === "error" && x.path.startsWith("/data/" + f.key) && x.code !== "FIELD_MISSING" && !/Two|two|nothing at level/.test(x.message)); assert.deepEqual(wrong, [], kind + "." + f.key + ": " + answer);
        assert.deepEqual(Fields.read(kind, f.key, Fields.show(kind, f.key, v)), v, "what is shown is read back: " + kind + "." + f.key);
      }
    }
  }
});

test("a page is read in the order a person reads it: two columns, a headline over both, a table as wide as the page, no headers, footers or numbers", async () => {
  const left = Array.from({ length: 14 }, (_, i) => [`left line ${i + 1} goes on to the end of its column`, 54, 640 - i * 13]), right = left.map(([t, , y]) => [t.replace("left", "right"), 320, y]);
  const rows = ["Name", "Boat hook", "Oar", "Net pole"].map((t, i) => [[t, 54, 420 - i * 13, 9], [i ? "5 gp" : "Cost", 180, 420 - i * 13, 9], [i ? "1d8 piercing" : "Damage", 270, 420 - i * 13, 9], [i ? "4 lb." : "Weight", 380, 420 - i * 13, 9], [i ? "Reach" : "Properties", 470, 420 - i * 13, 9]]).flat();
  const page = n => [...(n === 1 ? [["A Headline That Runs Over Both Of The Columns", 54, 680, 20, true]] : []), ...right, ...left, ...rows, ["The Tide Book", 54, 30, 8], [String(n), 540, 30, 8]];
  const lines = await linesOf(makePdf([page(1), page(2), page(3)])), first = lines.filter(l => l.page === 1).map(l => l.text);
  assert.equal(first[0], "A Headline That Runs Over Both Of The Columns"); assert.deepEqual(first.slice(1, 29), [...left, ...right].map(x => x[0])); assert.equal(first.length, 33);
  assert.deepEqual(lines.find(l => l.text.startsWith("Boat hook")).cells, ["Boat hook", "5 gp", "1d8 piercing", "4 lb.", "Reach"]);
  // letters set wide, a word drawn twice to look bold, and a line in several pieces
  const odd = await linesOf(makePdf([`BT /F1 10 Tf 6 Tc 1 0 0 1 54 700 Tm (Spells) Tj ET BT /F1 10 Tf 0 Tc 1 0 0 1 54 680 Tm (Bold) Tj ET BT /F1 10 Tf 1 0 0 1 54.3 680 Tm (Bold) Tj ET BT /F1 10 Tf 1 0 0 1 54 660 Tm [(One) -300 (two) 20 (three)] TJ ET`]));
  assert.deepEqual(odd.map(l => l.text), ["Spells", "Bold", "One twothree"]);
});

test("the free rulebook, page by page: every spell and monster, the armor, the weapons, the magic items and the paths are found with what the catalogs say of them", async () => {
  const lines = await linesOf(fs.readFileSync(path.join(SRD, "SRD_CC_v5.1.pdf"))), { entries } = Reader.find(lines), plain = s => String(s).replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ").toLowerCase();
  const of = kind => new Map(entries.filter(e => e.kind === kind).map(e => [plain(e.name), e])), found = (kind, list) => { const have = of(kind); return list.filter(x => have.has(plain(x.name))).map(x => [x, have.get(plain(x.name)).data]); };
  const spells = found("spell", catalog("spells")); assert.equal(spells.length, 319); assert.equal(of("spell").size, 319);
  for (const [want, got] of spells) { if (want.name === "Imprisonment") continue; // (its components run over an unusual break)
    for (const k of ["level", "school", "castingTime", "range", "duration"]) assert.equal(plain(got[k]), plain(want[k]), want.name + " " + k); assert.deepEqual([got.ritual, got.concentration, got.components, [...got.classes].sort()], [want.ritual, want.concentration, want.components, [...want.classes].sort()], want.name); }
  const monsters = found("monster", catalog("monsters")); assert.equal(monsters.length, catalog("monsters").length);
  assert.ok(entries.filter(e => e.kind === "monster" && errors(e).length).length < 5); for (const [want, got] of monsters) assert.deepEqual([got.ac, got.hp, got.cr], [want.ac, want.hp, want.cr], want.name);
  assert.ok(found("magic-item", catalog("magic-items")).length >= 236); for (const [want, got] of found("magic-item", catalog("magic-items"))) assert.equal(got.attunement, want.attunement, want.name);
  const armor = found("armor", catalog("armor")); assert.equal(armor.length, 13); for (const [want, got] of armor) assert.deepEqual([got.baseAc, got.cost], [want.baseAc, want.cost], want.name); for (const [want, got] of armor) if (got.category) assert.equal(got.category, want.category, want.name);
  const weapons = found("weapon", catalog("weapons")); assert.ok(weapons.length >= 36); for (const [want, got] of weapons) assert.deepEqual([got.damage, got.damageType, got.category, got.cost], [want.damage, want.damageType, want.category, want.cost], want.name);
  assert.equal(of("subclass").size, 12); assert.deepEqual(of("subclass").get("champion").data.featuresByLevel.map(f => f.level + f.name), ["3Improved Critical", "7Remarkable Athlete", "10Additional Fighting Style", "15Superior Critical", "18Survivor"]);
  assert.deepEqual(of("race").get("hill dwarf").data.abilityBonus, { con: 2, wis: 1 }); assert.equal(of("class").size, 0, "the classes the game has are not made anew");
  // the same book with its classes under other names: they are read whole
  const renamed = Reader.find(lines.filter(l => l.page < 59).map(l => l.size > 20 && /^(Barbarian|Paladin|Warlock)$/.test(l.text) ? { ...l, text: "Tide " + l.text } : l)).entries.filter(e => e.kind === "class"); assert.deepEqual(renamed.map(e => e.name), ["Tide Barbarian", "Tide Paladin", "Tide Warlock"]);
  for (const e of renamed) assert.deepEqual(errors(e), [], e.name); const [b, p, w] = renamed.map(e => e.data); assert.deepEqual([b.hitDie, b.saves, b.skillCount, b.attacksByLevel, b.casting], [12, ["str", "con"], 2, [{ level: 5, count: 2 }], undefined]);
  assert.deepEqual([p.casting.type, p.casting.ability, p.paths[0].name, w.casting.type, w.casting.known.at(-1)], ["half", "cha", "Oath of Devotion", "pact", { level: 19, count: 15 }]);
});

test("pasted text: the newer layouts, a kind that is said, and what is not there stays empty", () => {
  const find = (text, as) => Reader.find(Reader.linesOf(text), { as }).entries;
  const [spell] = find("**Tide Call**\nLevel 3 Evocation (Druid, Wizard)\nCasting Time: Action or Ritual\nRange: 60 feet\nComponents: V, S\nDuration: Instantaneous\nWater comes."); assert.deepEqual([spell.name, spell.data.level, spell.data.school, spell.data.classes, spell.data.ritual, spell.data.castingTime], ["Tide Call", 3, "evocation", ["druid", "wizard"], true, "1 action"]);
  const [warden] = find("WRECK WARDEN\nLarge Construct, Neutral\nAC 16 Initiative +2 (12)\nHP 76 (9d10 + 27)\nSpeed 30 ft.\nStr 18 +4 +4 Dex 8 -1 -1 Con 16 +3 +3\nInt 6 -2 -2 Wis 10 +0 +0 Cha 5 -3 -3\nSenses Passive Perception 10\nLanguages none\nCR 5 (XP 1,800; PB +3)\nActions\nSlam. Melee Attack Roll: +7, reach 10 ft. Hit: 13 (2d8 + 4) Bludgeoning damage.\nBonus Actions\nPlant. It cannot be moved."); assert.deepEqual([warden.kind, warden.name, warden.data.ac, warden.data.hp, warden.data.cr, warden.data.abilities, warden.data.actions[1].name], ["monster", "Wreck Warden", 16, 76, "5", { str: 18, dex: 8, con: 16, int: 6, wis: 10, cha: 5 }, "Plant (Bonus Action)"]);
  const [bare] = find("Foam Step\nYou step through foam and come out ten feet away.", "spell"); assert.deepEqual([bare.name, open(bare).slice(0, 3)], ["Foam Step", ["/data/level", "/data/school", "/data/castingTime"]]); assert.match(bare.data.text, /^You step/);
  const [item] = find("Cork Vest\nIt weighs 3 pounds and costs 4 gp. You float.", "item"); assert.deepEqual([item.data.cost, item.data.weight, open(item)], [{ amount: 4, unit: "gp" }, 3, []]);
  assert.deepEqual(find("Just a story about the sea. Nothing in it is a rule."), []); assert.deepEqual(find("Oath of Foam\nYou swear by the foam.", "subclass").concat(find("Order of Foam\nYou drink the foam.", "subclass")).map(e => e.data.subclassOf), ["paladin", undefined]);
});

test("boxes: an answer is read or refused in words, a skipped spot is said, a thing without what it must have becomes a plainer thing", () => {
  const spell = { kind: "spell", id: "x", name: "X", data: { text: "It.", range: "60 feet" } }, gap = p => Fields.gaps(spell, errors(spell)).find(g => g.path === p);
  assert.deepEqual([gap("/data/level").box, gap("/data/level").options[0], gap("/data/range").found, gap("/data/damage").optional], ["choice", "Cantrip", true, true]);
  const bad = Fields.fill(spell, errors(spell), { "/data/level": "Level 2", "/data/components": "V, Q" }); assert.equal(bad.raw.data.level, 2); assert.match(bad.wrong["/data/components"], /not a list of V, S and M/);
  const some = Fields.fill(spell, errors(spell), { "/data/level": "Cantrip", "/data/school": "", "/data/components": "V, M (a shell)" }); assert.deepEqual([some.raw.data.level, some.raw.data.material, some.skipped], [0, "a shell", ["School of magic: it is left empty."]]); assert.ok(!open(some.raw).includes("/data/school"));
  const sword = { kind: "weapon", id: "s", name: "S", data: { damageType: "slashing", cost: { amount: 1, unit: "gp" }, properties: ["light"] } }, turned = Fields.fill(sword, errors(sword), { "/data/damage": "", "/data/category": "Martial" }).raw;
  assert.equal(turned.kind, "item"); assert.deepEqual(turned.data.cost, { amount: 1, unit: "gp" }); assert.match(turned.data.text, /Damage type: slashing/); assert.deepEqual(errors(turned), []);
  const path_ = { kind: "subclass", id: "p", name: "P", data: { subclassOf: "monk", featuresByLevel: [{ level: 3, name: "Step", text: "You\n\nstep." }] } }, shown = Fields.gaps(path_).find(g => g.path === "/data/featuresByLevel").value;
  assert.equal(shown, "3: Step. You step."); assert.deepEqual(Fields.fill(path_, [], { "/data/featuresByLevel": "3: Step. You run." }).raw.data.featuresByLevel, [{ level: 3, name: "Step", text: "You run." }]); assert.deepEqual(Fields.fill(path_, [], { "/data/featuresByLevel": shown + "\n6: Leap" }).raw.data.featuresByLevel, [{ level: 3, name: "Step", text: "You\n\nstep." }, { level: 6, name: "Leap" }]);
  assert.equal(Fields.stuck({ kind: "class", id: "e", name: "E", data: {} }, [{ severity: "error", path: "/data/paths/0", message: "No." }])[0], "No.");
});

// the panel without a page, against a running server
async function panel(t, env = { WORKSHOP: "1", WORKSHOP_STORE: "1" }) {
  const s = await game(t, { mode: "trusted", env }), screen = await s.screen(null, "role=dm&name=Someone"), sent = [], saved = [];
  const host = { headers: () => ({ "X-Connection": screen.id }), confirm: () => true, wait: ms => new Promise(r => setTimeout(r, ms)), newKey: () => "key-" + crypto.randomUUID(), render: () => {}, save: (blob, name) => saved.push([blob, name]), tools: async () => ({ Draft, Reader, Pdf }),
    fetch: async (url, o = {}) => { sent.push([o.method || "GET", url, o.body instanceof Blob ? o.body : null]); return fetch(s.base + url, o); } };
  const c = UI.controller(host); await c.refresh(); return { s, screen, c, sent, saved, list: async kind => (await s.req("/api/rules-catalog?role=dm&kind=" + kind, { headers: { "x-connection": screen.id } }))[1].options };
}
const file = (name, data) => Object.assign(new Blob([data]), { name });

test("a PDF in three steps: chosen, checked with a box for what it does not say, added to the game and in the rules lists; the PDF itself is never sent", async t => {
  const { c, sent, list } = await panel(t), pdf = makePdf([column(TIDE)], { info: "<</Title(The Tide Book)/Author(Mira Vale)>>" });
  assert.equal(await c.send(file("tide.pdf", pdf)), true, c.message); const d = c.draft; assert.deepEqual(d.entries.map(e => [e.raw.name, Draft.stateOf(e)]), [["Salt Lash", "ready"], ["Drip", "ready"], ["Brine Hound", "open"]]); assert.deepEqual([d.title, d.author], ["The Tide Book", "Mira Vale"]);
  let html = UI.HTML(c); for (const words of ["2. Check", "Found 2 spells, 1 monster", "2 ready to add", "1 needs an answer first", "3. Add", "Add the 2 ticked things"]) assert.ok(html.includes(words), words); assert.ok(!/\/data\/(level|hp)</.test(html));
  d.open = 2; html = UI.HTML(c); assert.match(html, /Hit points/); assert.match(html, /Leave it empty to skip: 10 is used\./);
  await c.answers(2, { "/data/hp": "lots" }); assert.equal(Draft.stateOf(d.entries[2]), "open"); assert.match(UI.HTML(c), /role="alert"/, "an answer that will not do says why");
  await c.answers(2, { "/data/hp": "27" }); assert.equal(Draft.stateOf(d.entries[2]), "ready"); assert.equal(Number(d.entries[2].raw.data.hp), 27);
  await c.answers(0, { "/data/classes": "wizard" }); await c.skip(1); assert.match(d.entries[1].skipped.join(" "), /Classes that can learn it: no class is offered it/);
  assert.equal(await c.addDraft(), true, c.message); assert.equal(c.message, "3 things are in this game now."); assert.equal(c.draft, null);
  const spells = (await list("spell")).filter(o => o.id.startsWith("hb-the-tide-book:")); assert.deepEqual(spells.map(o => [o.name, o.level, o.classes]), [["Drip", 0, undefined], ["Salt Lash", 2, ["wizard"]]]);
  for (const [, , body] of sent) if (body) assert.ok(!Buffer.from(await body.arrayBuffer()).includes("%PDF"));
  // the same book once more is a collection of its own, and replaces nothing
  await c.send(file("tide.pdf", pdf)); assert.equal(c.draft.title, "The Tide Book 2"); c.dropDraft(); assert.equal(c.draft, null);
});

test("after a PDF the last page's number is not taken for the place things go: in a game its name can be given, on the Homebrew Builder the button says your homebrew", () => {
  const esc = s => String(s ?? ""), entries = () => [{ kind: "item", name: "Drip", data: { text: "It drips." } }], pdf = { how: "pdf", name: "tide.pdf", install: true, pages: 9, from: 2, to: 7 };
  const game = Draft.html(Draft.create({ entries: entries(), ...pdf }), esc), builder = Draft.html(Draft.create({ entries: entries(), ...pdf, goal: "your homebrew" }), esc);
  assert.match(game, /ticked things? to this game</); assert.match(game, /name="title"/); assert.match(game, /name="author"/);
  assert.match(builder, /ticked things? to your homebrew</); assert.doesNotMatch(builder, /name="author"/);
  for (const page of [game, builder]) assert.match(page, /name="to"[^>]*value="7"/);
});

test("many at once: one answer for all, everything skipped at once, a thing left out, a text put right and read again, one that was missed", async t => {
  const { c, saved } = await panel(t), cantrip = n => `## Spark ${n}\nEvocation cantrip\nCasting Time: 1 action\nRange: 60 feet\nComponents: V\nDuration: Instantaneous\nA spark flies.`;
  await c.send(file("sparks.pdf", makePdf([column([1, 2, 3, 4].map(cantrip).join("\n"))]))); let d = c.draft; assert.equal(d.entries.length, 4, c.message);
  assert.match(UI.HTML(c), /One answer for all/); await c.answerAll("spell", "/data/classes", "bard"); assert.ok(d.entries.every(e => e.raw.data.classes[0] === "bard" && !Draft.openIn(e).length)); assert.ok(!UI.HTML(c).includes("One answer for all"));
  assert.equal(await c.reread(0, "Spark One\n1st-level evocation\nCasting Time: 1 action\nRange: 60 feet\nComponents: V\nDuration: Instantaneous\nA spark flies.", "spell"), true, c.message); assert.deepEqual([d.entries[0].raw.name, d.entries[0].raw.data.level], ["Spark One", 1]);
  assert.equal(await c.addText("Kite\nIt flies. It weighs 1 pound and costs 2 sp.", "item"), true, c.message); assert.deepEqual([d.entries.length, d.entries[4].raw.kind], [5, "item"]); d.entries[1].off = true; await c.skipAll(); assert.equal(Draft.ticked(d).length, 4);
  await c.saveDraft(); const kept = JSON.parse(await saved[0][0].text()); assert.deepEqual([saved[0][1], kept.format, kept.entries.length], ["sparks.json", "diabolic-vtt-homebrew", 4]); assert.ok(!JSON.stringify(kept).includes('"left"'));
  assert.equal(await c.paste("Nothing to see here.", ""), false); assert.match(c.message, /Say below what it is/); c.dropDraft(); assert.equal(await c.paste("Foam Step\nYou step through foam.", "spell"), true, c.message); d = c.draft; await c.skip(0); assert.equal(d.entries[0].raw.kind, "ability", "a spell of no level is kept as a rule to look up"); assert.equal(Draft.stateOf(d.entries[0]), "ready");
});

test("a file or a table with errors opens the same boxes, and what they put right is installed with the file's own name and license", async t => {
  const { c, list } = await panel(t), entries = [{ kind: "weapon", id: "hook", name: "Hook", data: { category: "martial", weaponKind: "melee", damage: "a lot", damageType: "piercing" } }, { kind: "item", id: "cork", name: "Cork", data: { weight: 1 } }, { kind: "effect", id: "odd", name: "Odd", data: { operations: "none" } }];
  await c.send(file("harbor.json", JSON.stringify({ format: "diabolic-vtt-homebrew", schemaVersion: 1, source: { id: "harbor-lab", author: "Ann" }, packVersion: "1.2.0", ruleset: "5e-2014", license: { id: "CC0-1.0", redistribution: "allowed" }, entries })));
  const d = c.draft; assert.deepEqual(d.entries.map(Draft.stateOf), ["open", "ready", "stuck"]); const html = UI.HTML(c); assert.match(html, /value="a lot"/); assert.match(html, /Cannot be used/);
  await c.answers(0, { "/data/damage": "1d8" }); assert.equal(await c.addDraft(), true, c.message); assert.equal(c.message, "2 things are in this game now."); assert.deepEqual([c.sources[0].sourceId, c.sources[0].creator, c.sources[0].releases[0].version], ["harbor-lab", "Ann", "1.2.0"]);
  assert.equal((await list("weapon")).find(o => o.id === "hb-harbor-lab:weapon:hook").damage, "1d8"); await c.readOwn(); assert.equal(c.collections[0].held, null, "its license lets it be passed on");
  await c.send(file("shop.csv", "Name,Price\nTide Cloak,50 gp\nOil,5 zz\n")); await c.map({ source: { id: "tide-shop" }, packVersion: "1.0.0", kind: "item", columns: c.file.table.proposal.columns }); assert.equal(c.draft.entries[1].raw.name, "Oil"); await c.answers(1, { "/data/cost": "5 sp" }); assert.equal(Draft.stateOf(c.draft.entries[1]), "ready"); assert.deepEqual(c.draft.entries[1].raw.data.cost, { amount: 5, unit: "sp" });
});

test("a PDF that cannot be read says why in plain words, and a hostile one does not hold up the page", async t => {
  const { c } = await panel(t), said = async (data, name = "x.pdf") => { assert.equal(await c.send(file(name, data)), false); assert.equal(c.draft, null); return c.message; };
  assert.match(await said("hello"), /not a PDF/); assert.match(await said(makePdf([[]])), /no text on these pages/); assert.match(await said(makePdf(["BI /W 1 /H 1 ID x EI "])), /pictures of pages and no text/);
  assert.match(await said(Buffer.from(makePdf([column(TIDE)]).toString("latin1").replace("/Size", "/Encrypt<</Filter/Standard>>/Size"), "latin1")), /locked/);
  await said(makePdf(["q ".repeat(400000)])); await said(makePdf(["BT /F1 0 Tf (x) Tj ET ".repeat(2000)])); await said(makePdf(["BT /F1 10 Tf 1 0 0 1 nan 1e999 Tm (x) Tj ET"]));
  const evil = `<img src=x onerror=alert(1)>`; await c.paste(`${evil}\nWondrous item, rare\n${evil} glows.`, ""); assert.ok(c.draft && !UI.HTML(c).includes("<img"), c.message);
});
