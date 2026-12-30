"use strict";
// The ruleset registry (engine/rulesets.js): what it holds, that every entry point asks it and refuses an unknown ruleset in
// its own words, that the pages get it, and that no other program file writes a ruleset id.
// Run from repository root: node --test app/tests/rulesets.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const Rulesets = require("../engine/rulesets.js");
const CampaignManifest = require("../engine/campaign-manifest.js");
const ContentCatalog = require("../engine/content-catalog.js");
const CharacterBuild = require("../engine/character-build.js");
const RulesCatalog = require("../engine/rules-catalog.js");
const Creator = require("../engine/campaign-creator.js");
const GameLibrary = require("../engine/game-library.js");
const Dashboard = require("../client/dashboard.js");
const BuilderCore = require("../client/builder-core.js");
const { apiFixture } = require("./api-test-kit.js");

const APP = path.join(__dirname, ".."), ROOT = path.join(APP, "..");
const read = rel => fs.readFileSync(path.join(APP, rel), "utf8");
const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-rulesets-")); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
// not the ruleset's id, though the first is the database's spelling of it and some turn into it when read as text
const UNKNOWN = ["dnd-5e-2014", "5e-2024", "5E-2014", "5e-2014 ", "", "constructor", "__proto__", 5, true, {}, ["5e-2014"]];
const manifest = extra => ({ version: 1, ruleset: "5e-2014", id: "test-keep", title: "Test Keep", features: {}, ...extra });

test("the registry: one frozen ruleset, found by its exact id only", () => {
  assert.equal(Rulesets.DEFAULT, "5e-2014");
  assert.deepEqual(Rulesets.list(), [{ id: "5e-2014", label: "Fifth edition (2014 rules)", coreNamespace: "srd-5-1", databaseId: "dnd-5e-2014" }]);
  assert.ok(Object.isFrozen(Rulesets) && Object.isFrozen(Rulesets.list()) && Rulesets.list().every(Object.isFrozen));
  assert.equal(Rulesets.get("5e-2014"), Rulesets.list()[0]);
  assert.equal(Rulesets.isSupported("5e-2014"), true);
  for (const id of [...UNKNOWN, undefined, null]) { assert.equal(Rulesets.get(id), null); assert.equal(Rulesets.isSupported(id), false); }
  // the content contract and the files made to be passed on (heroes, homebrew monsters) read both spellings, nothing else
  for (const id of ["5e-2014", "dnd-5e-2014"]) assert.equal(Rulesets.fromAnySpelling(id), Rulesets.list()[0]);
  for (const id of [...UNKNOWN.slice(1), undefined, null]) assert.equal(Rulesets.fromAnySpelling(id), null);
  const askers = ["engine", "client"].flatMap(d => fs.readdirSync(path.join(APP, d)).map(f => d + "/" + f)).filter(f => f.endsWith(".js") && read(f).includes("fromAnySpelling"));
  assert.deepEqual(askers.sort(), ["engine/content-contract.js", "engine/hero-file.js", "engine/monster-statblock.js", "engine/rulesets.js"]);
  assert.ok(!read("server.js").includes("fromAnySpelling"));
});

test("every campaign.json that is shipped names a ruleset the registry knows", () => {
  const dirs = [path.join(ROOT, "VTT Engine", "Starter Campaign"), ...fs.readdirSync(path.join(ROOT, "campaigns")).map(d => path.join(ROOT, "campaigns", d))]
    .filter(d => fs.existsSync(path.join(d, "campaign.json")));
  assert.ok(dirs.length >= 2, "the starter campaign and at least one campaign");
  for (const dir of dirs) assert.ok(Rulesets.isSupported(CampaignManifest.loadManifest(dir).ruleset), dir);
});

test("an unknown ruleset is refused at every entry point, in the words it always had", t => {
  const content = path.join(tmp(t), "content"), dir = path.join(tmp(t), "pack");
  fs.mkdirSync(content); fs.mkdirSync(dir);
  const file = path.join(dir, "campaign.json"), before = JSON.stringify(manifest());
  fs.writeFileSync(file, before);
  const library = GameLibrary.create({ dataDir: tmp(t), contentDir: content, title: "Test", warn() {} });
  const pack = ruleset => ({ version: 1, ruleset, namespace: "test-pack", source: "local", entries: [] });
  const build = ruleset => ({ ...BuilderCore.newBuild("fighter"), ruleset });
  // null and nothing at all are refused as well where the ruleset must be named
  for (const ruleset of [...UNKNOWN, null, undefined]) {
    assert.throws(() => CampaignManifest.normalizeManifest(manifest({ ruleset })), { name: "TypeError", message: "Unsupported campaign manifest" });
    assert.throws(() => ContentCatalog.normalizePack(pack(ruleset)), ruleset === undefined ? { name: "TypeError", message: "Only bounded JSON data is allowed" } : { name: "RangeError", message: "Unsupported pack version or ruleset" });
    assert.throws(() => CharacterBuild.normalizeBuild(build(ruleset)), { name: "RangeError", message: "Unsupported character build version or ruleset" });
  }
  const { ruleset: _none, ...unnamed } = manifest(), { ruleset: _none2, ...unnamedPack } = pack("5e-2014");
  assert.throws(() => CampaignManifest.normalizeManifest(unnamed), { name: "TypeError", message: "Unsupported campaign manifest" });
  assert.throws(() => ContentCatalog.normalizePack(unnamedPack), { name: "RangeError", message: "Unsupported pack version or ruleset" });
  for (const ruleset of [...UNKNOWN, null]) {
    assert.throws(() => Creator.putSettings(dir, { ruleset }), e => e instanceof Creator.CreatorError && e.code === "BAD_RULESET"
      && e.message === 'The ruleset must be "5e-2014": it is the one this version of the tabletop plays.');
    assert.throws(() => library.createCustomCampaign({ title: "Test Keep", ruleset }), { name: "TypeError", message: 'The ruleset must be "5e-2014".' });
  }
  assert.equal(fs.readFileSync(file, "utf8"), before, "a refused setting writes nothing");
  // and the known one is taken, or filled in where it may be left out
  assert.equal(Creator.putSettings(dir, { ruleset: "5e-2014" }).ruleset, "5e-2014");
  for (const ruleset of [undefined, "5e-2014"]) {
    const c = library.createCustomCampaign({ title: "Test Keep", ruleset });
    assert.equal(JSON.parse(fs.readFileSync(path.join(c.dir, "campaign.json"), "utf8")).ruleset, "5e-2014");
  }
  assert.equal(ContentCatalog.normalizePack(pack("5e-2014")).namespace, "test-pack");
  assert.equal(CharacterBuild.normalizeBuild(build("5e-2014")).ruleset, "5e-2014");
});

test("the core namespace stays reserved, and a campaign's rules options still name no ruleset", () => {
  const pack = (source, namespace) => ({ version: 1, ruleset: "5e-2014", namespace, source, entries: [] });
  assert.equal(ContentCatalog.normalizePack(pack("core", "srd-5-1")).namespace, "srd-5-1");
  for (const p of [pack("core", "other"), pack("local", "srd-5-1")]) assert.throws(() => ContentCatalog.normalizePack(p), { name: "RangeError", message: "Reserved core namespace" });
  assert.throws(() => RulesCatalog.campaignPack({ version: 1, ruleset: "5e-2014", entries: [] }), { name: "TypeError", message: "Unknown pack field: ruleset" });
});

test("the wizards offer the registry's rulesets", () => {
  const html = read("client/index.html"), select = /<select id="wizRuleset"[^>]*>([\s\S]*?)<\/select>/.exec(html)[1];
  const options = [...select.matchAll(/<option value="([^"]*)">([^<]*)<\/option>/g)].map(m => ({ id: m[1], label: m[2] }));
  assert.deepEqual(options, Rulesets.list().map(({ id, label }) => ({ id, label })), "the page's own list matches the registry");
  assert.equal(Dashboard.wizardRequest({ title: "Test" }).ruleset, Rulesets.DEFAULT);
  assert.match(read("client/creator.js"), /<select name="ruleset">\$\{Rulesets\.list\(\)\.map\(/);
  const at = src => html.indexOf(`<script src="${src}"></script>`);
  assert.ok(at("/engine/rulesets.js") > 0 && at("/engine/rulesets.js") < at("dashboard.js") && at("/engine/rulesets.js") < at("creator.js"), "loaded before the scripts that read it");
});

test("the pages get the registry: as a script of its own and in the engine bundle", async t => {
  const s = await apiFixture(t), served = await fetch(s.base + "/engine/rulesets.js");
  assert.equal(served.status, 200); assert.match(served.headers.get("content-type"), /javascript/);
  const page = vm.createContext({ structuredClone }); // what a page has: no require, module or process
  vm.runInContext(await served.text(), page);
  for (const f of ["dashboard.js", "creator.js"]) vm.runInContext(read("client/" + f), page, { filename: f });
  assert.equal(vm.runInContext('Dashboard.wizardRequest({ title: "Test" }).ruleset', page), "5e-2014");
  const bundle = await fetch(s.base + "/engine/bundle.js");
  assert.equal(bundle.status, 200);
  vm.runInContext(await bundle.text(), page);
  vm.runInContext(read("client/builder-core.js"), page, { filename: "builder-core.js" });
  assert.equal(vm.runInContext("DiabolicEngine.rulesets.DEFAULT", page), "5e-2014");
  assert.equal(vm.runInContext('BuilderCore.derive(BuilderCore.newBuild("wizard")).error', page), undefined);
  assert.equal(vm.runInContext('BuilderCore.newBuild("wizard").ruleset', page), "5e-2014");
});

test("no other program file writes a ruleset id", () => {
  // the wizard's list is plain HTML, there before any script runs; the test above holds it to the registry
  const EXCEPTIONS = ["client/index.html"];
  const files = ["engine", "client"].flatMap(d => fs.readdirSync(path.join(APP, d), { recursive: true }).map(f => d + "/" + String(f).replaceAll("\\", "/")))
    .filter(f => /\.(js|html|css|json)$/.test(f));
  const holds = [...files, "server.js"].filter(f => Rulesets.list().some(r => read(f).includes(r.id)));
  assert.deepEqual(holds.sort(), ["engine/rulesets.js", ...EXCEPTIONS].sort());
});
