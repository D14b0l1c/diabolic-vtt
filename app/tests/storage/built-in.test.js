// Run from repository root: node --test app/tests/storage/built-in.test.js
// The collections that come with the application: their packs hold what today's files and catalogs hold, under the same keys; the
// import publishes each whole or not at all, can be repeated, and says so when files and database differ; and its command keeps
// away from games. The files themselves are what the tests compare with, so a campaign may change a monster without changing a test.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const Contract = require("../../engine/content-contract.js");
const RulesCatalog = require("../../engine/rules-catalog.js");
const Packs = require("../../engine/built-in-packs.js");
const Repository = require("../../storage/repositories/content.js");
const BuiltIn = require("../../storage/built-in.js");
const Command = require("../../../tools/import_built_in_content.js");
const { folder, installed, opened, raw, tree } = require("./storage-kit.js");

const ROOT = path.join(__dirname, "../../.."), SRD = path.join(ROOT, "app/catalogs/srd-5.1");
const read = dir => Object.fromEntries((fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter(f => f.endsWith(".json")).map(f => [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"))]));
const { attribution: credit, ...srd } = read(SRD); // the credit goes with the material; every other file is a list of entries
const MONSTERS = { "winter-wonderland": ["levels", read(path.join(ROOT, "campaigns/winter-wonderland/content/monster-profiles"))], "halloween-haunted-mansion": ["formula", read(path.join(ROOT, "app/monster-profiles"))] };
const loaded = Object.fromEntries(BuiltIn.load().map(c => [c.id, c]));
const absent = id => !Object.keys(MONSTERS[id][1]).length && "the campaign is not in this checkout";
const keyOf = (source, e) => [source, e.kind, e.id].join(":");
const byKey = (a, b) => (a[0] < b[0] ? -1 : 1);
const reader = { principal: BuiltIn.PRINCIPAL };

// The SRD files again, from the entries alone.
function filesFrom(entries) {
  const files = Object.fromEntries(Object.keys(srd).map(f => [f, []]));
  const tables = { weapon: "weapons", armor: "armor", "magic-item": "magic-items", spell: "spells", feat: "feats", condition: "conditions", monster: "monsters" };
  for (const { kind, id, name, data } of entries) {
    const { tool, pack, mountOrVehicle, weaponKind, ...row } = data;
    const table = kind === "item" ? (tool ? "tools" : pack ? "packs" : mountOrVehicle ? "mounts-vehicles" : "gear") : tables[kind];
    files[table].push({ id, name, ...row, ...(kind === "weapon" && { kind: weaponKind }) });
  }
  return files;
}
const sorted = files => Object.fromEntries(Object.entries(files).map(([f, rows]) => [f, [...rows].sort((a, b) => (a.id < b.id ? -1 : 1))]));

const RULES = ["race", "subrace", "class", "subclass", "background"]; // these are modules of the engine, not files: content-details.test.js
test("the SRD pack has the keys, kinds and names of today's catalogs, and nothing in the files is lost", () => {
  const { pack: whole, problems, entries: all } = loaded["srd-5-1"], today = RulesCatalog.createRulesCatalog({ srd });
  assert.deepEqual(problems, []);
  const pack = { entries: whole.entries.filter(e => !RULES.includes(e.kind)) }, entries = all - whole.entries.filter(e => RULES.includes(e.kind)).length;
  const options = RulesCatalog.KINDS.flatMap(k => today.list(k, { role: "dm" })).map(o => [o.id, o.kind, o.name]);
  const monsters = srd.monsters.map(m => ["srd-5-1:monster:" + m.id, "monster", m.name]); // served as a file today, not an option
  assert.deepEqual(pack.entries.map(e => [keyOf("srd-5-1", e), e.kind, e.name]).sort(byKey), [...options, ...monsters].sort(byKey));
  assert.equal(entries, Object.values(srd).flat().length);
  const back = filesFrom(pack.entries), again = RulesCatalog.createRulesCatalog({ srd: back });
  assert.deepEqual(sorted(back), sorted(srd), "every row of every file, with every field");
  for (const k of RulesCatalog.KINDS) assert.deepEqual(again.list(k, { text: true }), today.list(k, { text: true }), k);
});

for (const [id, [form, files]] of Object.entries(MONSTERS)) test(`${id}: every monster file is an entry, carried as it is`, { skip: absent(id) }, () => {
  const { pack: whole, problems, kinds } = loaded[id], pack = { entries: whole.entries.filter(e => e.kind === "monster") };
  assert.deepEqual(problems, []);
  assert.equal(kinds.monster, Object.keys(files).length);
  const profiles = Object.fromEntries(Object.values(files).map(profile => [profile.name, { form, profile }]));
  assert.deepEqual(Object.fromEntries(pack.entries.map(e => [e.name, e.data])), profiles);
  assert.ok(pack.entries.every(e => e.dmOnly === true));
});

test("ids of monsters: from the file's name, without apostrophes and marks", () => {
  const made = Packs.build("winter-wonderland", { "Crysalith, the Heartless": { name: "x" }, "frankensteins-monster": { name: "y" }, "Night's  Hag!": { name: "z" } });
  assert.deepEqual(made.entries.map(e => e.id), ["crysalith-the-heartless", "frankensteins-monster", "nights-hag"]);
  assert.throws(() => Packs.build("harbor-lab", {}), RangeError);
});

test("each pack carries the terms that the repository states, and may be passed on with its credit", () => {
  const text = f => fs.readFileSync(path.join(ROOT, f), "utf8");
  assert.equal(credit.attribution, Packs.SRD_CREDIT);
  assert.ok(text("LICENSE-SRD.md").includes(Packs.SRD_CREDIT) && text("app/catalogs/srd-5.1/README.md").includes(Packs.SRD_CREDIT));
  for (const { pack } of Object.values(loaded)) if (pack) {
    assert.match(text(pack.source.id === "srd-5-1" ? "LICENSE-SRD.md" : "LICENSE-CONTENT"), new RegExp("License identifier: " + pack.license.id.replaceAll(".", "\\.") + "\\b"));
    assert.ok(pack.license.attribution.includes(Packs.SRD_CREDIT));
    assert.equal(Contract.mayRedistribute(pack.license), true);
  }
});

const TABLES = ["creators", "content_sources", "content_licenses", "releases", "definitions", "definition_edges"];
const counts = file => raw(file, db => Object.fromEntries(TABLES.map(n => [n, db.prepare(`SELECT count(*) AS n FROM ${n}`).get().n])));
const small = (id, version, files) => { const { pack, findings } = Contract.checkPack({ ...Packs.build(id, files), packVersion: version }, { builtIn: true }); assert.ok(pack, JSON.stringify(findings)); return [{ id, version, entries: pack.entries.length, kinds: {}, digest: Contract.packDigest(pack, { builtIn: true }), pack, problems: [] }]; };
const present = Object.values(loaded).filter(c => c.pack);

test("the import keeps every entry as it is in the files, for everyone to read, and a second run changes nothing", async t => {
  const { dir, file } = await installed(t), storage = await opened(t, dir), repo = Repository.create(storage);
  const report = await BuiltIn.publishAll(storage);
  assert.deepEqual(report.map(r => [r.id, r.status, r.problems]), Object.values(loaded).map(c => [c.id, c.pack ? "published" : "absent", []]));
  for (const r of report) if (r.release) {
    assert.deepEqual(r.check, { release: r.release, same: true, missing: [], extra: [], changed: [] });
    assert.equal((await repo.exportRelease(r.release, reader)).digest, r.digest);
    const seen = await repo.readRelease(r.release); // nobody in particular
    assert.deepEqual([seen.type, seen.version, seen.digest, seen.creator], ["built-in", r.version, r.digest, Packs.COLLECTIONS[r.id].author]);
  }
  // not through compare(): straight from the files
  const release = id => report.find(r => r.id === id).release;
  const bow = await repo.readDefinition({ key: "srd-5-1:weapon:longbow", releaseId: release("srd-5-1") }), { id, name, kind, ...row } = srd.weapons.find(w => w.id === "longbow");
  assert.deepEqual([bow.name, bow.data], [name, { weaponKind: kind, ...row }]);
  const burglar = await repo.readDefinition({ key: "srd-5-1:item:burglars-pack", releaseId: release("srd-5-1") });
  assert.deepEqual(burglar.references.map(r => r.ref), srd.packs.find(p => p.id === "burglars-pack").contents.map(c => "srd-5-1:item:" + c.id));
  if (!absent("halloween-haunted-mansion")) for (const profile of Object.values(MONSTERS["halloween-haunted-mansion"][1]).slice(0, 3)) {
    const entry = loaded["halloween-haunted-mansion"].pack.entries.find(e => e.name === profile.name);
    assert.deepEqual((await repo.readDefinition({ key: keyOf("halloween-haunted-mansion", entry), releaseId: release("halloween-haunted-mansion") })).data, { form: "formula", profile });
  }
  const again = await BuiltIn.publishAll(storage);
  assert.deepEqual(again, report.map(r => ({ ...r, ...(r.release && { status: "unchanged" }) })));
  await storage.close();
  const n = counts(file);
  assert.deepEqual([n.content_sources, n.releases, n.definitions], [present.length, present.length, present.reduce((sum, c) => sum + c.entries, 0)]);
  assert.equal(n.creators, new Set(present.map(c => c.pack.source.author)).size);
});

test("changed files under the old version are refused by name and the release stays; with a new version they are a second release", async t => {
  const { dir } = await installed(t), storage = await opened(t, dir), imp = { name: "Imp", hp: 5 }, ghost = { name: "Ghost" }, H = "halloween-haunted-mansion";
  const [first] = await BuiltIn.publishAll(storage, small(H, "1.0.0", { imp, ghost, bat: { name: "Bat" } }));
  const files = { imp: { ...imp, hp: 6 }, ghost, crow: { name: "Crow" } }, [no] = await BuiltIn.publishAll(storage, small(H, "1.0.0", files));
  assert.deepEqual([no.status, no.release], ["refused", null]);
  assert.match(no.problems.join(), /Version 1\.0\.0 is already published with other contents/);
  assert.deepEqual(no.check, { release: first.release, same: false, changed: [H + ":monster:imp"], missing: [H + ":monster:crow"], extra: [H + ":monster:bat"] });
  assert.equal((await Repository.create(storage).readDefinition({ key: H + ":monster:imp", releaseId: first.release })).data.profile.hp, 5);
  const [next] = await BuiltIn.publishAll(storage, small(H, "1.1.0", files));
  assert.deepEqual([next.status, next.check.same], ["published", true]);
  assert.notEqual(next.release, first.release);
  const [credit] = small(H, "1.1.0", files);
  credit.pack.license.attribution += " And others.";
  const [other] = await BuiltIn.publishAll(storage, [credit]);
  assert.deepEqual([other.status, other.check.same, other.check.changed], ["refused", false, []], "the entries agree, the terms do not");
});

test("the check notices a row that is no longer what was published", async t => {
  const { dir, file } = await installed(t), H = "halloween-haunted-mansion", rows = small(H, "1.0.0", { imp: { name: "Imp", hp: 5 }, ghost: { name: "Ghost" } });
  const first = await opened(t, dir);
  await BuiltIn.publishAll(first, rows);
  await first.close();
  raw(file, db => {
    const guards = db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'definitions'").all();
    for (const g of guards) db.exec(`DROP TRIGGER ${g.name}`);
    assert.equal(db.prepare("UPDATE definitions SET body = replace(body, '5', '6') WHERE name = 'Imp'").run().changes, 1);
    for (const g of guards) db.exec(g.sql);
  });
  const [r] = await BuiltIn.publishAll(await opened(t, dir), rows);
  assert.deepEqual([r.status, r.check.same, r.check.changed], ["unchanged", false, [H + ":monster:imp"]]);
});

// a copy of the application's files that a test may spoil
function copied(t) {
  const root = folder(t), app = path.join(root, "app"), campaigns = path.join(root, "campaigns"), winter = path.join(campaigns, "winter-wonderland/content/monster-profiles");
  for (const f of Object.keys(srd)) { fs.mkdirSync(path.join(app, "catalogs/srd-5.1"), { recursive: true }); fs.copyFileSync(path.join(SRD, f + ".json"), path.join(app, "catalogs/srd-5.1", f + ".json")); }
  fs.mkdirSync(winter, { recursive: true });
  fs.writeFileSync(path.join(winter, "../collection.json"), JSON.stringify({ version: 1, entries: [] })); // the monsters alone would be the first version
  fs.writeFileSync(path.join(winter, "Ice Bat.json"), JSON.stringify({ version: 1, name: "Ice Bat", attacks: [{ name: "Bite", kind: "melee", fixedDamage: "1d4" }], statLines: [{ levels: "1-20", hp: 5, ac: 12 }] }));
  return { app, campaigns, winter, load: () => Object.fromEntries(BuiltIn.load({ app, campaigns }).map(c => [c.id, c])) };
}

test("a campaign that is not installed is left out; a file that is broken spoils its own collection and no other", async t => {
  const at = copied(t), good = at.load();
  assert.deepEqual(Object.values(good).map(c => [c.id, !!c.pack, c.problems]), [["srd-5-1", true, []], ["winter-wonderland", true, []], ["halloween-haunted-mansion", false, []]]);
  fs.writeFileSync(path.join(at.winter, "Snow Imp.json"), "{");
  assert.match(at.load()["winter-wonderland"].problems.join(), /Snow Imp\.json could not be read/);
  fs.writeFileSync(path.join(at.winter, "Snow Imp.json"), JSON.stringify({ version: 1, name: "Snow Imp" }));
  assert.match(at.load()["winter-wonderland"].problems.join(), /winter-wonderland:monster:snow-imp \/data\/profile /);
  const { dir } = await installed(t), report = await BuiltIn.publishAll(await opened(t, dir), Object.values(at.load()));
  assert.deepEqual(report.map(r => r.status), ["published", "refused", "absent"]);
  fs.rmSync(at.campaigns, { recursive: true });
  assert.deepEqual([at.load()["winter-wonderland"].pack, at.load()["winter-wonderland"].problems], [null, []]);
  // part of the SRD, or a table nobody knows, is not published as if it were the whole
  fs.writeFileSync(path.join(at.app, "catalogs/srd-5.1/poisons.json"), "[]");
  assert.match(at.load()["srd-5-1"].problems.join(), /poisons\.json/);
  fs.rmSync(path.join(at.app, "catalogs/srd-5.1/poisons.json"));
  fs.rmSync(path.join(at.app, "catalogs/srd-5.1/feats.json"));
  assert.match(at.load()["srd-5-1"].problems.join(), /feats\.json is missing/);
});

test("after a crash at any point of the import, running it again completes it", async t => {
  const srdOnly = [loaded["srd-5-1"]], whole = Object.values(loaded);
  // ready: whether the creator is there already, so that the first commit is that of the release itself
  for (const [fault, ready, code] of [["exit-at:INSERT INTO definitions", true, "COMMIT_UNCERTAIN"], ["exit-at:UPDATE releases", true, "COMMIT_UNCERTAIN"], ["exit-before-commit", true, "COMMIT_UNCERTAIN"],
    ["exit-after-commit", true, "COMMIT_UNCERTAIN"], ["exit-after-commit", false, "COMMIT_UNCERTAIN"]]) {
    const { dir, file } = await installed(t);
    if (ready) { const s = await opened(t, dir); await Repository.create(s).addCreator({ ...reader, name: loaded["srd-5-1"].pack.source.author }); await s.close(); }
    const broken = await opened(t, dir, { fault });
    await assert.rejects(BuiltIn.publishAll(broken, srdOnly), e => e.code === code);
    await broken.close();
    const kept = fault === "exit-after-commit" && ready ? srdOnly[0].entries : 0;
    assert.equal(counts(file).definitions, kept, fault + ": whole or not at all");
    const storage = await opened(t, dir), report = await BuiltIn.publishAll(storage, whole);
    assert.deepEqual(report.map(r => [r.status, r.check?.same]), whole.map(c => !c.pack ? ["absent", undefined] : [c.id === "srd-5-1" && kept ? "unchanged" : "published", true]), fault);
    await storage.close();
    assert.equal(counts(file).creators, new Set(present.map(c => c.pack.source.author)).size, fault);
  }
});

// ---------- the command ----------
const TOOL = path.join(ROOT, "tools/import_built_in_content.js");
const run = (args, env = {}) => { const r = spawnSync(process.execPath, [TOOL, ...args], { encoding: "utf8", env: { ...process.env, DATA_DIR: "", ...env } }); return { code: r.status, out: r.stdout, err: r.stderr }; };

test("the command: makes a database only when told to, reports, and may be repeated", t => {
  const dir = path.join(folder(t), "library");
  assert.match(run(["--data", dir]).err, /^REFUSED: There is no folder/);
  const dry = run(["--data", dir, "--create", "--dry-run"]);
  assert.deepEqual([dry.code, fs.existsSync(dir)], [0, false]);
  for (const c of present) assert.ok(dry.out.includes(`${c.id} ${c.version}: in order, ${c.entries} entries`) && dry.out.includes(c.digest), c.id);
  for (const status of ["published", "unchanged"]) {
    const done = run(["--data", dir, "--create"]);
    assert.equal(done.code, 0, done.err);
    for (const c of present) assert.ok(done.out.includes(`${c.id} ${c.version}: ${status}, ${c.entries} entries`), done.out);
    assert.equal(done.out.match(/every entry is the same as in the files/g).length, present.length);
  }
  const before = tree(dir);
  assert.equal(run(["--data", dir, "--dry-run"]).code, 0);
  assert.deepEqual(tree(dir), before, "a dry run writes nothing");
  // other files under the version that is there: said, with exit code 1
  const at = copied(t);
  const other = run(["--data", dir, "--campaigns", at.campaigns]);
  if (!absent("winter-wonderland")) { assert.equal(other.code, 1); assert.match(other.out, /winter-wonderland 1.*: refused[^]*only in the files: winter-wonderland:monster:ice-bat/); }
});

test("the command: guesses no folder and keeps away from games", t => {
  assert.deepEqual([[], ["--data"], ["--create"], ["--data", "--create"], ["--all"], ["--dry-run", "--campaigns", path.join(folder(t), "none")]].map(a => run(a).code), [2, 2, 2, 2, 2, 2]);
  const root = folder(t), make = (name, ...files) => { const d = path.join(root, name); fs.mkdirSync(d); for (const f of files) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), "{}"); } return d; };
  const game = make("game", "state.json"), library = make("library", "games/active.json"), other = make("other", "uploads/a.png"), empty = make("empty"), damaged = make("damaged", "db/active.json");
  fs.mkdirSync(path.join(game, "new"));
  const link = path.join(root, "link");
  fs.symlinkSync(game, link, "junction");
  const before = tree(root), no = (dir, env, create = true) => Command.objection(dir, { create, env });
  for (const dir of [game, path.join(game, "new"), path.join(game, "not", "there"), library, link, path.join(link, "x")]) assert.match(no(dir, {}), /There is a game in/, dir);
  assert.match(no(other, {}), /more than a database: uploads/);
  assert.match(no(path.join(game, "state.json"), {}), /not a folder|There is a game/);
  for (const dir of [empty, path.join(empty, "sub")]) assert.match(no(dir, { DATA_DIR: empty }), /server's own data folder/);
  assert.match(no("/data", {}), /server's own data folder/);
  assert.match(no(damaged, {}), /needs recovery/);
  assert.match(no(empty, {}, false), /There is no database/);
  assert.equal(no(empty, { DATA_DIR: game }), "");
  const r = run(["--data", game, "--create"]);
  assert.deepEqual([r.code, r.out], [1, ""]);
  assert.deepEqual(tree(root), before);
});
