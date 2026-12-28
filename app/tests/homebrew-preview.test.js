// Run from repository root: node --test app/tests/homebrew-preview.test.js
// Items and spells in homebrew files (engine/csv.js, homebrew-csv.js, homebrew-kinds.js, homebrew-preview.js, import-check.js and
// docs/workshop.md): every problem is told with its row and column, what would be new or changed is shown, and nothing is installed.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Csv = require("../engine/csv.js");
const Table = require("../engine/homebrew-csv.js");
const Contract = require("../engine/content-contract.js");
const Staging = require("../engine/import-staging.js");
const { look } = require("../engine/import-check.js");
const { game, until } = require("./auth-kit.js");

const LICENSE = { id: "CC0-1.0", redistribution: "allowed" };
const packOf = (...entries) => ({ format: "diabolic-vtt-homebrew", schemaVersion: 1, source: { id: "harbor-lab", author: "Harbor Lab" }, packVersion: "1.0.0", ruleset: "5e-2014", license: LICENSE, entries });
const LENS = { kind: "item", id: "signal-lens", name: "Signal Lens", data: { weight: 1, charges: 3, text: "Flash a signal." } };
const CALL = { kind: "spell", id: "lantern-call", name: "Lantern Call", data: { level: 1, school: "evocation", range: "120 feet", components: ["V", "S"], classes: ["wizard"], text: "A lamp flares." } };
const item = (id, data = {}, more = {}) => ({ kind: "item", id, name: id.replace("-", " "), data: { text: "x", ...data }, ...more });
const ROPE = "srd-5-1:item:rope-hempen-50-feet", known = [ROPE];
const json = (pack, options) => look(Buffer.from(JSON.stringify(pack)), { known, ...options });
const codes = r => r.findings.map(f => [f.code, f.index, f.path]);
const states = r => r.preview.entries.map(e => [e.id, e.status]);

// ----- reading a table -----
test("a table is read as spreadsheets write it, and every cell stays the text it is", () => {
  const cells = (text, limits) => Csv.parse(text, limits).rows.map(r => r.cells);
  assert.deepEqual(cells('a,b\r\n"1, 2","say ""hi""\r\nnow"\r\n'), [["a", "b"], ["1, 2", 'say "hi"\r\nnow']]);
  assert.deepEqual(cells("a;b\n1,5;2"), [["a", "b"], ["1,5", "2"]]);
  assert.deepEqual(cells("a\tb\r007\t=1+1\r"), [["a", "b"], ["007", "=1+1"]]);
  assert.deepEqual(cells('a,b\n"",\n,"x"'), [["a", "b"], ["", "x"]], "a row with nothing in it is no row");
  assert.deepEqual(Csv.parse('a,b\n\n"x\ny",1\n2,3').rows.map(r => r.row), [1, 3, 4], "rows are counted as a spreadsheet does");
  assert.deepEqual(cells('"a;b","c"\n1,2'), [["a;b", "c"], ["1", "2"]], "a separator inside quotes is none");
  for (const [text, row] of [['a,b\n"x', 2], ['a\n"x"y', 2]]) assert.throws(() => Csv.parse(text), e => e.code === "BAD_CSV" && e.row === row, text);
  assert.throws(() => Csv.parse("a\n1\n2\n3", { rows: 2 }), e => e.code === "LIMIT_EXCEEDED");
  assert.equal(Csv.parse("a\n1\n2", { rows: 2 }).rows.length, 3, "the first row does not count");
  assert.throws(() => Csv.parse("a,b,c", { columns: 2 }), e => e.code === "LIMIT_EXCEEDED");
});

const GEAR = '\ufeffItem Name,SKU,Wt.,Price,Description,Creator Notes\r\n"Lens, Signal",007,1,5 gp,"Flash a ""signal""\r\nacross.",mine\r\nTide Rope,RX-1,2.5,12 sp,=SUM(A1),\r\nBad Bell,bell,heavy,5,Rings.,\r\n';
const MAPPING = { source: { id: "harbor-lab", author: "Harbor Lab" }, packVersion: "1.0.0", license: LICENSE, kind: "item", units: { weight: "lb" },
  columns: [["Item Name", "name"], ["SKU", "id"], ["Wt.", "weight"], ["Price", "cost"], ["Description", "text"], ["Creator Notes", null]].map(([column, field]) => ({ column, field })) };
const table = (text, mapping, select) => { const first = look(Buffer.from(text)); return look(Buffer.from(text), { known, mapping: { ...Table.checkMapping(mapping, first.table.headers), select } }); };

test("a table first asks what its columns mean, with a proposal that never guesses a unit", () => {
  const r = look(Buffer.from(GEAR));
  assert.deepEqual([r.state, r.family, r.findings, r.table.rows], ["needs_mapping", "csv", [], 3]);
  assert.deepEqual(r.table.proposal.columns, MAPPING.columns, "the creator's notes are not taken for the description");
  assert.deepEqual([r.table.proposal.kind, r.table.proposal.units, r.table.proposal.samples[1]], ["item", undefined, "007"]);
  const unit = head => look(Buffer.from(`Name,${head}\nLens,1\n`)).table.proposal;
  assert.deepEqual(["Weight (lb)", "Weight (kg)", "weightLb", "Weight"].map(h => [unit(h).columns[1].field, unit(h).units]), [["weight", { weight: "lb" }], ["weight", { weight: "kg" }], ["weight", { weight: "lb" }], ["weight", undefined]]);
  assert.equal(look(Buffer.from("Spell Name,Rank\nCall,1\n")).table.proposal.kind, "spell");
  for (const [text, code, column] of [["Name,Weight,wei ght\na,1,2\n", "DUPLICATE_COLUMN", "wei ght"], ["name,x\n", "EMPTY_FILE"], ['name,x\n"a', "BAD_CSV"]]) {
    const bad = look(Buffer.from(text)); assert.deepEqual([bad.state, bad.findings[0].code, bad.findings[0].column], ["inspected", code, column]);
  }
});

test("a table's entries: a bad cell is told by row and column, the others stay good, and a corrected file is usable", () => {
  const r = table(GEAR, MAPPING);
  assert.deepEqual(r.findings.map(f => [f.severity, f.code, f.row, f.column]), [["error", "BAD_CELL", 4, "Wt."], ["error", "BAD_CELL", 4, "Price"], ["warning", "FORMULA_TEXT", 3, "Description"], ["warning", "ID_CHANGED", 3, "SKU"]]);
  assert.deepEqual(states(r), [["007", "new"], ["rx-1", "new"], ["bell", "blocked"]]);
  assert.deepEqual(r.preview.entries[0], { index: 0, row: 2, kind: "item", id: "007", name: "Lens, Signal", status: "new", selected: true, data: { weight: 1, cost: { amount: 5, unit: "gp" }, text: 'Flash a "signal"\nacross.' } });
  assert.equal(r.preview.entries[1].data.text, "=SUM(A1)");
  assert.deepEqual([r.preview.usable, r.preview.digest, r.preview.summary.new, r.preview.summary.blocked], [false, undefined, 2, 1]);
  assert.equal(JSON.stringify(r).includes('"mine"'), true, "only as the sample of its column");
  assert.equal(JSON.stringify(r.preview).includes("mine"), false);

  const some = table(GEAR, MAPPING, "valid"), fixed = table(GEAR.replace("heavy,5,", "3,5 gp,"), MAPPING);
  assert.deepEqual([some.preview.usable, some.preview.summary.new, some.preview.summary.notChosen], [true, 2, 1]);
  assert.deepEqual([fixed.preview.usable, fixed.preview.summary.new], [true, 3]);
  assert.notEqual(fixed.preview.digest, some.preview.digest);
});

test("a unit nobody chose stops the table; kilograms become pounds; a dash or an empty cell is not zero", () => {
  const mapping = { ...MAPPING, columns: [{ column: "Name", field: "name" }, { column: "Wt", field: "weight" }], units: undefined }, text = "Name,Wt\nA,2\nB,-\nC,\nD,0\nE,1 kg\n";
  const none = table(text, mapping);
  assert.deepEqual([none.state, none.preview, none.findings[0].code, none.findings[0].row, none.findings[0].column], ["needs_mapping", undefined, "UNKNOWN_UNIT", 1, "Wt"]);
  assert.deepEqual(table(text, { ...mapping, units: { weight: "kg" } }).preview.entries.map(e => e.data.weight), [4.41, undefined, undefined, 0, 2.2]);
  assert.equal(table("Name,Wt\nE,1 kg\n", mapping).state, "ready", "every cell says its own unit");
});

test("spells in a table: cantrips, ordinals, components with a material, abilities by name", () => {
  const text = 'Spell,Rank,School,Components,Classes,Save,Damage,Ritual,Concentration\nSpark,cantrip,Evocation,"V, S",wizard; bard,DEX,1d8,no,\nMist,3rd,conjuration,"V, S, M (a wet leaf)",druid,Wisdom,2D6 + 1,yes,x\nOdd,12,evocation,Q,wizard,luck,2d7,maybe,\n';
  const fields = ["name", "level", "school", "components", "classes", "save", "damage", "ritual", "concentration"], columns = text.split("\n", 1)[0].split(",").map((column, i) => ({ column, field: fields[i] }));
  const r = table(text, { ...MAPPING, kind: "spell", units: undefined, columns });
  assert.deepEqual(r.preview.entries[0].data, { level: 0, school: "evocation", components: ["V", "S"], classes: ["wizard", "bard"], save: "dex", damage: "1d8", ritual: false });
  assert.deepEqual(r.preview.entries[1].data, { level: 3, school: "conjuration", components: ["V", "S", "M"], material: "a wet leaf", classes: ["druid"], save: "wis", damage: "2d6+1", ritual: true, concentration: true });
  assert.deepEqual(r.findings.filter(f => f.severity === "error").map(f => [f.row, f.column]), [[4, "Rank"], [4, "Components"], [4, "Save"], [4, "Ritual"], [4, "Damage"]], "each cell is told of once");
});

test("a table may hold both kinds; a field of the other kind, an unknown kind and a row that is too long are errors of their row", () => {
  const columns = ["kind", "name", "level", "weight"].map(k => ({ column: k, field: k })), mapping = { ...MAPPING, kind: undefined, columns };
  const r = table("kind,name,level,weight\nItem,Lens,,1\nspell,Call,1,\nspell,Heavy Call,1,4\nmonster,Crab,,\n,Nothing,,\nitem,Long,,1,oops\n", mapping);
  assert.deepEqual(r.preview.entries.map(e => e.status), ["new", "new", "blocked", "blocked", "blocked", "blocked"]);
  assert.deepEqual(r.findings.filter(f => f.severity === "error").map(f => [f.row, f.code, f.column]), [[4, "NOT_FOR_KIND", "weight"], [5, "KIND_UNSUPPORTED", "kind"], [6, "FIELD_MISSING", "kind"], [7, "BAD_ROW", undefined]]);
  assert.equal(r.findings.filter(f => f.code === "ID_MADE").length, 6);
});

test("a mapping that does not fit its table is refused in words", () => {
  const headers = ["Name", "Wt"], good = { source: { id: "a" }, packVersion: "1", kind: "item", columns: [{ column: "Name", field: "name" }] };
  assert.deepEqual(Table.checkMapping(good, headers).ruleset, "5e-2014");
  for (const bad of [null, [], { ...good, source: "me" }, { ...good, packVersion: 1 }, { ...good, columns: {} }, { ...good, columns: [{ column: "Nope", field: "name" }] }, { ...good, columns: [{ column: "Name", field: "constructor" }] }, { ...good, columns: [] },
    { ...good, columns: [{ column: "Name", field: "name" }, { column: "Wt", field: "name" }] }, { ...good, columns: [{ column: "Name", field: "name" }, { column: "Name", field: "id" }] }, { ...good, kind: "monster" }, { ...good, kind: undefined },
    { ...good, units: { weight: "stone" } }, { ...good, extra: 1 }, { ...good, columns: [null] }]) assert.throws(() => Table.checkMapping(bad, headers), Table.MappingError, JSON.stringify(bad));
});

// ----- what a pack would add -----
test("the same entries as JSON and as a table are the same content, digest included", () => {
  const text = "Kind,Id,Name,Weight (lb),Charges,Text,Level,School,Range,Components,Classes\nitem,signal-lens,Signal Lens,1,3,Flash a signal.,,,,,\nspell,lantern-call,Lantern Call,,,A lamp flares.,1,evocation,120 feet,\"V,S\",wizard\n";
  const first = look(Buffer.from(text)), { samples, ...proposal } = first.table.proposal;
  const a = table(text, { ...proposal, source: packOf().source, packVersion: "1.0.0", license: LICENSE }), b = json(packOf(CALL, LENS));
  assert.deepEqual([a.findings, b.findings], [[], []]);
  assert.match(a.preview.digest, /^sha256:/);
  assert.equal(a.preview.digest, b.preview.digest);
  assert.equal(b.preview.digest, Contract.packDigest(packOf(LENS, CALL)));
});

test("every problem of a pack is told at once, by entry, and does not hide the entries that are good", () => {
  const r = json(packOf(LENS, item("a-bad", { weight: -1, cost: { amount: 1, unit: "zz" } }), { ...CALL, id: "no-level", data: { text: "x", damage: "2d7" } }, item("twin"), item("twin"), { kind: "map", id: "crab", name: "Crab", data: {} }, { kind: "item", id: "Bad Id", name: "", data: {} }, null, CALL));
  assert.deepEqual(r.preview.entries.map(e => e.status), ["new", "blocked", "blocked", "blocked", "blocked", "blocked", "blocked", "blocked", "new"]);
  assert.deepEqual(codes(r).filter((_, i) => r.findings[i].severity === "error"), [["BAD_VALUE", 1, "/data/weight"], ["BAD_VALUE", 1, "/data/cost"], ["BAD_VALUE", 2, "/data/damage"], ["FIELD_MISSING", 2, "/data/level"], ["DUPLICATE_ENTRY", 3, "/id"], ["DUPLICATE_ENTRY", 4, "/id"],
    ["KIND_UNSUPPORTED", 5, "/kind"], ["BAD_ID", 6, "/id"], ["BAD_VALUE", 6, "/name"], ["FIELD_MISSING", 7, ""]].sort((a, b) => a[1] - b[1]));
  assert.equal(r.preview.usable, false);
  assert.equal(json(packOf(LENS, item("a-bad", { weight: -1 })), { mapping: { select: "valid" } }).preview.digest, Contract.packDigest(packOf(LENS)));
});

test("more bad entries than the contract lists at a time are all found", () => {
  const r = json(packOf(...Array.from({ length: 350 }, (_, i) => item("n-" + i, i % 2 ? { weight: -1 } : {}))));
  assert.deepEqual([r.preview.summary.blocked, r.preview.summary.new, r.findings.filter(f => f.severity === "error").length], [175, 175, 175]);
});

test("a mistake of the pack itself is told, its entries are looked at once it is put right", () => {
  const r = json({ ...packOf(LENS), packVersion: undefined });
  assert.deepEqual([r.preview.usable, codes(r), r.preview.summary.unchecked], [false, [["FIELD_MISSING", undefined, "/packVersion"]], 1]);
  assert.equal(json({ ...packOf(LENS), source: { id: "srd-5-1" } }).findings[0].code, "RESERVED_ID");
  assert.deepEqual([json(packOf()).preview.usable, json(packOf()).preview.entries], [false, []]);
});

const holds = (...ids) => ({ pack: true, contents: ids.map(id => ({ id, quantity: 1 })) }), mine = id => "hb-harbor-lab:item:" + id;
test("references: the app's own rules and the same file are found; anything else, and a ring, is an error", () => {
  const r = json(packOf(item("kit", holds(ROPE, mine("lens"))), item("lens"), item("lost", holds(mine("nowhere"))), item("wrong", holds("srd-5-1:item:nothing")), item("far", holds("hb-other:item:thing")), item("on-lost", holds(mine("lost"))),
    item("ring-a", holds(mine("ring-b"))), item("ring-b", holds(mine("ring-a"))), item("self", holds(mine("self")))));
  assert.deepEqual(states(r), [["kit", "new"], ["lens", "new"], ["lost", "blocked"], ["wrong", "blocked"], ["far", "blocked"], ["on-lost", "blocked"], ["ring-a", "blocked"], ["ring-b", "blocked"], ["self", "blocked"]]);
  assert.deepEqual(codes(r), [...[2, 3, 4, 5].map(i => ["UNRESOLVED_REFERENCE", i, "/data/contents/0/id"]), ...[6, 7, 8].map(i => ["REFERENCE_CYCLE", i, "/data/contents/0/id"])]);
  assert.match(r.findings[2].message, /another collection, which is not installed/);
  assert.match(r.findings[4].message, /item:ring-a > item:ring-b > item:ring-a/);
});

test("choosing some entries: what they need is asked for, never added", () => {
  const pack = packOf(item("kit", holds(mine("lens"))), item("lens"), item("bell")), pick = select => json(pack, { mapping: { select } });
  const without = pick(["item:kit"]);
  assert.deepEqual([without.preview.usable, without.preview.needs, without.preview.digest], [false, [{ entry: "item:lens", neededBy: "item:kit" }], undefined]);
  assert.deepEqual([pick(["item:kit", "item:lens"]).preview.usable, pick(["item:kit", "item:lens"]).preview.summary.notChosen], [true, 1]);
  assert.deepEqual(codes(pick(["item:gone"])), [["NOT_IN_FILE", undefined, ""]]);
});

test("a collection the pack needs: one that comes with the app is there, another is missing unless it is optional", () => {
  const needing = (source, more) => json({ ...packOf(LENS), dependencies: [{ source, versions: "1", ...more }] });
  assert.deepEqual([needing("srd-5-1").preview.usable, needing("srd-5-1").findings], [true, []]);
  assert.deepEqual([needing("other").preview.usable, codes(needing("other"))], [false, [["DEPENDENCY_MISSING", undefined, "/dependencies/0/source"]]]);
  assert.deepEqual([needing("other", { required: false }).preview.usable, needing("other", { required: false }).findings[0].severity], [true, "warning"]);
});

test("compared with what is installed: new, changed field by field, unchanged; an entry the file left out is only named", () => {
  const installed = Contract.checkPack(packOf(LENS, CALL, item("old-bell"))).pack.entries;
  const r = json(packOf({ ...LENS, name: "Signal Lens II", data: { weight: 2, text: LENS.data.text, group: "Optics" } }, CALL, item("new-bell")), { installed });
  assert.deepEqual(states(r), [["signal-lens", "changed"], ["lantern-call", "unchanged"], ["new-bell", "new"]]);
  assert.deepEqual(r.preview.entries[0].changes, [{ path: "/data/charges", before: 3 }, { path: "/data/group", after: "Optics" }, { path: "/data/weight", before: 1, after: 2 }, { path: "/name", before: "Signal Lens", after: "Signal Lens II" }]);
  assert.deepEqual([r.preview.absent, r.preview.summary], [["item:old-bell"], { new: 1, changed: 1, unchanged: 1, blocked: 0, unchecked: 0, notChosen: 0 }]);
});

test("a file made to do harm is only ever text", () => {
  const r = look(Buffer.from('{"format":"diabolic-vtt-homebrew","schemaVersion":1,"source":{"id":"x"},"packVersion":"1","ruleset":"5e-2014","entries":[{"kind":"item","id":"a","name":"A","data":{"__proto__":{"weight":1},"text":"<script>"}},{"kind":"__proto__","id":"constructor","name":"B","data":{}}]}'));
  assert.equal(r.findings.some(f => f.code === "UNSAFE_KEY"), true);
  assert.equal({}.weight, undefined);
  assert.deepEqual(r.preview.entries.map(e => e.status), ["blocked", "blocked"]);
  const t = table("Name,__proto__,constructor\nA,1,2\n", { ...MAPPING, units: undefined, columns: [{ column: "Name", field: "name" }] });
  assert.deepEqual([t.preview.usable, t.findings.filter(f => f.code === "COLUMN_NOT_USED").length], [true, 2]);
});

test("the largest table is looked at well inside the worker's time", () => {
  const rows = Array.from({ length: 2000 }, (_, i) => `Thing ${i},${i % 3 ? 1 : "bad"},${"word ".repeat(60)}`).join("\n"), start = Date.now();
  const r = table("Name,Wt.,Text\n" + rows, { ...MAPPING, columns: [{ column: "Name", field: "name" }, { column: "Wt.", field: "weight" }, { column: "Text", field: "text" }] });
  assert.deepEqual([r.preview.summary.new, r.preview.summary.blocked, r.findings.length <= 1000, r.findingCount], [1333, 667, true, 2667]);
  assert.ok(Date.now() - start < Staging.LIMITS.checkMs / 2, "took " + (Date.now() - start) + " ms");
});

// ----- in the waiting room -----
const DM = { gameId: "g-a", role: "dm", name: "DM" }, OTHER = { ...DM, gameId: "g-b" };
const refusal = (status, code) => e => e instanceof Staging.ImportError && e.status === status && e.code === code;
test("the mapping is remembered for the game's next table with the same columns, and only proposed", async t => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "vtt-mapping-")), "imports"); t.after(() => fs.rmSync(path.dirname(dir), { recursive: true, force: true }));
  let at = { game: "g-a", generation: 0 };
  const open = () => Staging.create({ dir, current: () => at, known: () => known }); let room = open();
  const send = async (text, actor = DM) => { const file = Buffer.from(text), j = room.start(actor, { purpose: "content", fileName: "gear.csv", declaredBytes: file.length }, crypto.randomUUID()); room.receive(actor, j.id, file); await until("checked", () => room.idle()); return room.get(actor, j.id); };
  const a = await send(GEAR);
  assert.deepEqual([a.state, a.revision, a.table.remembered], ["needs_mapping", 1, undefined]);
  assert.throws(() => room.entries(DM, a.id), refusal(409, "NOT_READY"));
  for (const [input, match, status, code] of [[MAPPING, undefined, 428, "REVISION_REQUIRED"], [MAPPING, '"x"', 412, "REVISION_CHANGED"], [{ ...MAPPING, columns: [] }, room.tag(DM, a.id), 400, "BAD_MAPPING"], [{ ...MAPPING, select: [] }, room.tag(DM, a.id), 400, "BAD_MAPPING"]])
    assert.throws(() => room.remap(DM, a.id, input, match), refusal(status, code));
  const old = room.tag(DM, a.id);
  assert.equal(room.remap(DM, a.id, MAPPING, old).revision, 2);
  assert.throws(() => room.remap(DM, a.id, MAPPING, old), refusal(412, "REVISION_CHANGED"));
  assert.throws(() => room.remap(DM, a.id, MAPPING, room.tag(DM, a.id)), refusal(409, "BUSY"));
  await until("checked", () => room.idle());
  assert.deepEqual([room.get(DM, a.id).state, room.entries(DM, a.id, 1, 1).entries.map(e => e.id), room.entries(DM, a.id).total], ["ready", ["rx-1"], 3]);
  assert.throws(() => room.entries(DM, a.id, -1), refusal(400, "BAD_REQUEST"));
  assert.throws(() => room.entries(OTHER, a.id), refusal(404, "NOT_FOUND"));

  room = open(); // the server was started again
  assert.deepEqual([room.get(DM, a.id).preview.summary.blocked, room.entries(DM, a.id).total], [1, 3]);
  const b = await send(GEAR.replace("Wt.", "WT").replace("Tide", "Long"));
  assert.deepEqual([b.state, b.table.remembered, b.table.proposal.source, b.table.proposal.units, b.table.proposal.packVersion, b.table.proposal.columns[2]], ["needs_mapping", true, MAPPING.source, { weight: "lb" }, undefined, { column: "WT", field: "weight" }]);
  assert.equal((await send(GEAR.replace("Creator Notes", "Rarity"))).table.remembered, undefined, "other columns are explained afresh");
  at = { game: "g-b", generation: 0 };
  assert.equal((await send(GEAR, OTHER)).table.remembered, undefined, "another game's mapping is its own");
  at = { game: "g-a", generation: 0 };
  room.cancel(DM, a.id);
  assert.equal(fs.readdirSync(dir).some(n => n.startsWith(a.id)), false);
});

// ----- on a running server -----
const AT = "/api/v1/workshop/imports";
function hashes(dir, out = {}, under = "") {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "workshop-imports") continue;
    if (e.isDirectory()) hashes(path.join(dir, e.name), out, under + e.name + "/"); else out[under + e.name] = crypto.createHash("sha256").update(fs.readFileSync(path.join(dir, e.name))).digest("hex");
  }
  return out;
}
for (const mode of ["trusted", "protected"]) test(mode + ": a table is sent, explained, corrected and previewed; rules, heroes, maps and games stay byte for byte as they were", async t => {
  const s = await game(t, { mode, env: { WORKSHOP: "1" } }), locked = mode === "protected", cookie = locked ? await s.dmLogin() : undefined, ann = locked ? (await s.player(cookie, "Ann")).cookie : undefined;
  const dm = { cookie, headers: { "x-connection": (await s.screen(cookie, "role=dm&name=DM")).id } }, player = { cookie: ann, headers: { "x-connection": (await s.screen(ann, "role=player&name=Ann")).id } };
  await s.act(cookie, { type: "sheet", sheet: s.sheet("hero-000001", "Marin") }, dm.headers["x-connection"]);
  await until("the hero is saved", () => { const l = fs.readdirSync(path.join(s.data, "saved-heroes")); return l.length > 0 && !l.some(n => n.endsWith(".tmp")); });
  const rules = async () => { const out = []; for (const kind of ["item", "spell", "magic-item"]) out.push((await s.req("/api/rules-catalog?role=dm&text=1&kind=" + kind, dm))[1]); return out; };
  const before = [hashes(s.data), hashes(s.content), await rules()];

  const send = async text => {
    const file = Buffer.from(text), [, job] = await s.req(AT, { ...dm, method: "POST", headers: { ...dm.headers, "idempotency-key": crypto.randomUUID() }, body: { purpose: "content", fileName: "gear.csv", declaredBytes: file.length } });
    assert.equal((await fetch(s.base + AT + "/" + job.id + "/file", { method: "PUT", body: file, headers: { ...dm.headers, ...(cookie ? { cookie } : {}) } })).status, 202);
    return settled(job.id);
  };
  const settled = id => until("the file is checked", async () => { const [, j, r] = await s.req(AT + "/" + id, dm); return !["created", "queued", "checking"].includes(j.state) && { ...j, tag: r.headers.get("etag") }; });
  const map = (id, body, match, who = dm) => s.req(AT + "/" + id + "/mapping", { ...who, method: "PUT", headers: { ...who.headers, ...(match ? { "if-match": match } : {}) }, body });

  const job = await send(GEAR), at = AT + "/" + job.id;
  assert.equal(job.state, "needs_mapping");
  assert.equal((await map(job.id, MAPPING))[0], 428);
  assert.equal((await map(job.id, MAPPING, job.tag, player))[0], 403);
  assert.equal((await s.req(at + "/entries", player))[0], 403);
  assert.equal((await s.req(at + "/entries", dm))[0], 409);
  assert.equal((await s.req(at + "/mapping", dm))[2].headers.get("allow"), "PUT");
  const [mapped, , answer] = await map(job.id, MAPPING, job.tag);
  assert.equal(mapped, 202); assert.notEqual(answer.headers.get("etag"), job.tag);
  assert.equal((await map(job.id, MAPPING, job.tag))[0], 412);
  const done = await settled(job.id);
  assert.deepEqual([done.state, done.preview.usable, done.preview.summary.new, done.findings.slice(0, 2).map(f => [f.row, f.column])], ["ready", false, 2, [[4, "Wt."], [4, "Price"]]]);
  assert.deepEqual((await s.req(at + "/entries?from=2&limit=5", dm))[1].entries.map(e => [e.row, e.status]), [[4, "blocked"]]);
  assert.equal((await s.req(at + "/entries?from=-1", dm))[0], 400);

  const fixed = await send(GEAR.replace("heavy,5,", "3,5 gp,"));
  assert.equal(fixed.table.remembered, true);
  const { samples, ...again } = fixed.table.proposal;
  await map(fixed.id, { ...again, packVersion: "1.0.1" }, fixed.tag);
  assert.equal((await settled(fixed.id)).preview.usable, true);

  const kit = await send(JSON.stringify(packOf({ ...LENS, data: { ...LENS.data, pack: true, contents: [{ id: before[2][0].options.find(o => o.source === "srd").id, quantity: 1 }] } })));
  assert.deepEqual([kit.state, kit.findings, kit.preview.usable], ["ready", [], true], "the app's own items are known");
  assert.deepEqual([hashes(s.data), hashes(s.content), await rules()], before);
});

// ----- what else a character is made of -----
const entry = (kind, id, data, more = {}) => ({ kind, id, name: id, data: { text: "x", ...data }, ...more });
const GOOD = [entry("weapon", "gaff", { category: "simple", weaponKind: "melee", damage: "1d6", damageType: "piercing", properties: ["finesse", "thrown"], range: [20, 60] }),
  entry("armor", "oilskin", { category: "light", baseAc: 12, dex: "full" }), entry("magic-item", "storm-lamp", { rarity: ["rare"], attunement: true, acBonus: 1, charges: 3 }), entry("feat", "sea-legs", { abilityBonus: { dex: 1 }, speedBonus: 5 }),
  entry("background", "sailor", { skills: ["Athletics", "Perception"], toolChoices: 1, languageChoices: 1, feature: "Passage" }), entry("race", "selkie", { size: "medium", speed: 30, abilityBonus: { con: 2 }, skills: ["Survival"], resistances: ["cold"], traits: ["Seal Shape"] }),
  entry("ability", "tide-call", {})];

test("weapons, armor, magic items, feats, backgrounds, races and abilities are checked by the fields the game reads", () => {
  assert.deepEqual([json(packOf(...GOOD)).findings, json(packOf(...GOOD)).preview.summary.new], [[], 7]);
  const r = json(packOf(entry("weapon", "a", { category: "simple", weaponKind: "melee" }), entry("armor", "b", { category: "light", baseAc: 40 }), entry("background", "c", { skills: ["Athletics", "Sailing"] }), entry("background", "d", { skills: ["Athletics", "Stealth"], toolChoices: 2, languageChoices: 1 }),
    entry("weapon", "e", { ...GOOD[0].data, properties: ["shiny"], level: 3 }), entry("race", "f", { skills: ["Sailing"], resistances: ["wet"] }), entry("background", "g", { ...GOOD[4].data, tools: ["net"] })));
  assert.deepEqual(codes(r), [["FIELD_MISSING", 0, "/data/damage"], ["FIELD_MISSING", 0, "/data/damageType"], ["BAD_VALUE", 1, "/data/baseAc"], ["BAD_VALUE", 2, "/data/skills"], ["BAD_VALUE", 3, "/data/languageChoices"],
    ["UNKNOWN_VALUE", 4, "/data/properties/0"], ["UNKNOWN_FIELD", 4, "/data/level"], ["UNKNOWN_VALUE", 5, "/data/skills/0"], ["UNKNOWN_VALUE", 5, "/data/resistances/0"], ["MANUAL", 6, "/data/tools"]].sort((x, y) => codes(r).findIndex(c => String(c) === String(x)) - codes(r).findIndex(c => String(c) === String(y))));
});

test("a value that is not allowed is answered with the ones that are, which can differ from kind to kind", () => {
  const r = json(packOf(entry("weapon", "a", { ...GOOD[0].data, category: "odd" }), entry("armor", "b", { category: "odd", baseAc: 12 }), entry("race", "c", { size: "Small", abilityBonus: { dex: 9 } }), entry("magic-item", "d", { rarity: "Rare" }), entry("feat", "e", { abilityBonus: { dex: 9 } })));
  assert.deepEqual(r.findings.map(f => f.message.replace(/^"\w+" must be /, "")), ["simple or martial.", "light, medium, heavy or shield.", "small, medium or large.", 'abilities with whole numbers from -4 to 4, such as {"dex":2,"wis":1}.', 'a list such as ["Uncommon"].', 'abilities with whole numbers from 0 to 2, such as {"dex":1}.']);
});

test("a table of several kinds reads each cell the way its kind means it", () => {
  const { preview, findings } = look(Buffer.from("Kind,Name,Category,Weapon Kind,Damage,Damage Type,Range,AC,Dex,Skills,Feature,Tool Choices,Language Choices,Abilities,Darkvision,Text\nweapon,Gaff,Simple,Melee,1d6,Piercing,20/60,,,,,,,,,x\narmor,Oilskin,Light,,,,,12,full,,,,,,,x\n" +
    "background,Sailor,,,,,,,,\"athletics, sleight of hand\",Passage,2,0,,,x\nrace,Selkie,,,,,,,,,,,,\"Con +2, wisdom 1\",60,x\nMagic Item,Lamp,Wondrous Item,,,,,,,,,,,,,x\nspell,Fog,,,,,60 feet,,,,,,,,,x\nweapon,Bad,Simple,Melee,1d6,Piercing,far,,,,,,,,,x\n"),
    { mapping: { source: { id: "harbor-lab", author: "Harbor Lab" }, packVersion: "1", ruleset: "5e-2014", units: {}, license: LICENSE, columns: [["Kind", "kind"], ["Name", "name"], ["Category", "category"], ["Weapon Kind", "weaponKind"], ["Damage", "damage"], ["Damage Type", "damageType"], ["Range", "range"], ["AC", "baseAc"], ["Dex", "dex"], ["Skills", "skills"],
      ["Feature", "feature"], ["Tool Choices", "toolChoices"], ["Language Choices", "languageChoices"], ["Abilities", "abilityBonus"], ["Darkvision", "darkvision"], ["Text", "text"]].map(([column, field]) => ({ column, field })) } });
  assert.deepEqual(findings.filter(f => f.severity === "error").map(f => [f.row, f.code, f.column]), [[7, "FIELD_MISSING", undefined], [8, "BAD_CELL", "Range"]]);
  const data = Object.fromEntries(preview.entries.filter(e => e.data).map(e => [e.id, e.data]));
  assert.deepEqual([data.gaff.category, data.gaff.range, data.oilskin.baseAc, data.oilskin.dex, data.sailor.skills, data.selkie.abilityBonus, data.lamp.category], ["simple", [20, 60], 12, "full", ["Athletics", "Sleight of Hand"], { con: 2, wis: 1 }, "Wondrous Item"]);
});

test("a subclass belongs to one of the game's classes and brings each feature at a level it can have", () => {
  const path = (subclassOf, ...rows) => entry("subclass", subclassOf + "-" + rows.length + "-" + rows.map(r => r[0]).join("-"), { subclassOf, featuresByLevel: rows.map(([level, name, text]) => ({ level, name, ...(text ? { text } : {}) })) });
  assert.deepEqual(json(packOf(path("rogue", [3, "Shadow Step", "You step."], [9, "Night Eyes"]), path("cleric", [1, "Tide Blessing"]))).findings, []);
  const r = json(packOf(path("rogue", [2, "Early"], [3, "Step"]), path("rogue", [9, "Late"]), path("rogue", [3, "Twice"], [3, "twice"]), path("fighter", [3, "A"], [4, "Odd"]), { ...path("rogue", [3, "A"]), id: "pirate", data: { text: "x", subclassOf: "pirate", featuresByLevel: [{ level: 3, name: "A" }] } }, entry("subclass", "none", {})));
  assert.deepEqual(codes(r).sort((a, b) => a[1] - b[1]), [["BAD_VALUE", 0, "/data/featuresByLevel/0/level"], ["BAD_VALUE", 1, "/data/featuresByLevel"], ["BAD_VALUE", 2, "/data/featuresByLevel/1/name"], ["UNUSUAL_LEVEL", 3, "/data/featuresByLevel/1/level"], ["BAD_VALUE", 4, "/data/subclassOf"],
    ["FIELD_MISSING", 5, "/data/subclassOf"], ["FIELD_MISSING", 5, "/data/featuresByLevel"]]);
  const t = look(Buffer.from('Name,Parent Class,Features,Text\nShade,Rogue,"3: Shadow Step; level 9 - Night Eyes",x\n')); assert.equal(t.table.proposal ? t.table.proposal.kind : t.table.kind, "subclass", JSON.stringify(t.table).slice(0, 300));
});

test("an effect is one the game can read, and what the tabletop does not run is said", () => {
  const add = (stat, value) => ({ kind: "add", stat, value }), effect = (id, data, more) => entry("effect", id, data, more);
  const good = json(packOf(effect("sea-legs", { operations: [add("saves", 1)], duration: { kind: "rounds", rounds: 10 }, stack: "unique" }),
    effect("shanty", { operations: [{ kind: "bonus-die", die: "d6", rolls: ["attack"] }], resource: { max: 2, recovery: "long-rest" } }),
    effect("iron-skin", { operations: [add("ac", 1), { kind: "defense", damage: "fire", mode: "resistance" }] })));
  assert.deepEqual(good.findings.map(f => [f.severity, f.code, f.index, f.path]), [["warning", "MANUAL", 2, "/data/operations"]]);
  assert.match(good.findings[0].message, /does not apply "defense fire" in play yet/);
  const bad = json(packOf(effect("none", {}), effect("odd", { operations: [add("ac", 1), add("luck", 1)] }), effect("when", { operations: [add("ac", 1)], duration: { kind: "someday" } }),
    effect("long", { operations: [add("ac", 1)] }, { name: "x".repeat(61) }), effect("words", { operations: "+1 AC" })));
  assert.deepEqual(codes(bad).sort((a, b) => a[1] - b[1]), [["FIELD_MISSING", 0, "/data/operations"], ["BAD_VALUE", 1, "/data/operations/1"], ["BAD_VALUE", 2, "/data"], ["TOO_LARGE", 3, "/name"], ["BAD_VALUE", 4, "/data"]]);
});

test("a monster is checked as the monster builder does, and a table cannot hold one", () => {
  const crab = { size: "Tiny", type: "beast", ac: 11, hp: 2, speed: "20 ft.", abilities: { str: 2, dex: 11, con: 10, int: 1, wis: 8, cha: 2 }, cr: "0", actions: [{ name: "Claw", text: "Melee Weapon Attack: +0 to hit, reach 5 ft., one target. Hit: 1 bludgeoning damage." }] };
  const monster = (id, data) => ({ kind: "monster", id, name: "Lamp Crab", data });
  assert.deepEqual(json(packOf(monster("crab", crab), { ...monster("crab-2", crab), kind: "creature" })).findings.filter(f => f.severity === "error"), []);
  const bad = json(packOf(monster("crab", { ...crab, size: "Wee", hp: "many" })));
  assert.deepEqual(codes(bad).filter((_, i) => bad.findings[i].severity === "error").map(c => c[2]), ["/data/size", "/data/hp"]);
  const r = table("kind,name\nmonster,Crab\neffect,Glow\n", { ...MAPPING, kind: undefined, columns: ["kind", "name"].map(k => ({ column: k, field: k })) });
  assert.deepEqual(r.findings.filter(f => f.code === "KIND_UNSUPPORTED").map(f => [f.row, f.message]), [[2, "A table cannot hold a monster. Send it in a JSON file."], [3, "A table cannot hold an effect. Send it in a JSON file."]]);
});
