// Run from repository root: node --test app/tests/campaign-collections.test.js
// The content collections a campaign names (campaign.json "collections"): read by the content contract's rules, never a reason to
// refuse a campaign, compared with what is there, told to the DM alone, and carried unchanged wherever the campaign goes.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { apiFixture } = require("./api-test-kit.js");
const { game: authGame } = require("./auth-kit.js");
const Contract = require("../engine/content-contract.js");
const CampaignManifest = require("../engine/campaign-manifest.js");
const Collections = require("../engine/campaign-collections.js");
const Packs = require("../engine/built-in-packs.js");
const Rulesets = require("../engine/rulesets.js");
const spec = require("../openapi.json");

const J = { "content-type": "application/json" }, RULES = Rulesets.DEFAULT;
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
const manifest = (id, collections) => ({ version: 1, ruleset: RULES, id, title: "Test Keep", description: "A keep.", schemaVersion: 1, templateVersion: 1, status: "published", features: { splitParty: true }, ...(collections === undefined ? {} : { collections }) });
function read(collections) { const said = []; const m = CampaignManifest.normalizeManifest(manifest("test-keep", collections), x => said.push(x)); return { m, said }; }
function write(dir, id, collections) {
  fs.mkdirSync(path.join(dir, "Lairs", "images"), { recursive: true });
  fs.writeFileSync(path.join(dir, "Lairs", "images", "00 Start map.png"), png);
  fs.writeFileSync(path.join(dir, "campaign.json"), JSON.stringify(manifest(id, collections)));
  return dir;
}
const custom = (f, id, collections) => write(path.join(f.data, "campaigns", "custom", id), id, collections);
const json = async (r, status = 200) => { const t = await r.text(); assert.equal(r.status, status, t); return JSON.parse(t); };
// what a list of the campaign's own looks like when somebody wrote it: short forms, an unknown field, any order
const WRITTEN = [{ source: "pier-nights", versions: "1.1.0", note: "for the harbor" }, { source: "srd-5-1", required: true }, { source: "harbor-lab", versions: ["2.0.0", "1.0.0"], required: false }];

test("a campaign without the field reads as it did; with it, the rows come in their normal form and their own order", () => {
  for (const none of [undefined, null]) { const { m, said } = read(none); assert.ok(!Object.hasOwn(m, "collections")); assert.deepEqual(said, []); }
  const { m, said } = read(WRITTEN);
  assert.deepEqual(m.collections, [{ source: "pier-nights", versions: ["1.1.0"], required: true, note: "for the harbor" }, { source: "srd-5-1", versions: [], required: true }, { source: "harbor-lab", versions: ["1.0.0", "2.0.0"], required: false }]);
  assert.equal(said.length, 1); assert.match(said[0], /^collections entry 1 \("pier-nights"\): .*"note"/);
  assert.deepEqual(Contract.checkCollections(m.collections).collections, m.collections, "the normal form is its own normal form");
  assert.deepEqual(read([]).m.collections, []);
});

test("a wrong row is left out with one plain warning, by the pack's own rules; the rest and the campaign stay", () => {
  const bad = ["pier-nights", null, {}, { source: "Pier Nights" }, { source: "campaign" }, { source: 5 }, { source: "a", versions: "^1.0 || 2" }, { source: "a", versions: [1] }, { source: "a", required: "yes" },
    { source: "srd-5-1" }, JSON.parse('{ "source": "a", "__proto__": {} }')];
  const { m, said } = read([{ source: "srd-5-1" }, ...bad, { source: "a" }]);
  assert.deepEqual(m.collections.map(c => c.source), ["srd-5-1", "a"], "a wrong row does not take the name from a right one");
  assert.equal(said.length, bad.length);
  said.forEach((s, i) => assert.match(s, new RegExp(`^collections entry ${i + 2}( \\(".*"\\))? was left out: .+\\.$`)));
  for (const whole of ["srd-5-1", { source: "srd-5-1" }, 3, false, Array(Contract.LIMITS.collections + 1).fill({ source: "a" })]) {
    const r = read(whole); assert.deepEqual(r.m.collections, []); assert.equal(r.said.length, 1); assert.match(r.said[0], /No collection was read/);
  }
  // one rule for both: a row is refused in a pack's dependencies with the same finding
  for (const row of bad.slice(3)) {
    const { findings } = Contract.checkCollections([{ source: "srd-5-1" }, row]);
    const pack = Contract.checkPack({ format: Contract.FORMAT, schemaVersion: 1, source: { id: "x" }, packVersion: "1", ruleset: RULES, license: { redistribution: "allowed" }, entries: [],
      dependencies: [{ source: "srd-5-1", versions: "1" }, { versions: "1", ...row }] });
    assert.deepEqual(findings.map(f => [f.code, f.message, f.path.replace("/collections", "")]), pack.findings.map(f => [f.code, f.message, f.path.replace("/dependencies", "")]));
  }
  for (const f of Contract.checkCollections(bad).findings) assert.ok(Object.hasOwn(Contract.CODES, f.code), f.code);
});

test("the resolver: met, missing, another version, another ruleset; only what is required is warned of", () => {
  const there = (sourceId, versions, ruleset = RULES) => ({ sourceId, name: sourceId.toUpperCase(), ruleset, releases: versions.map(version => ({ version })) });
  const available = [there("a", ["2.0.0", "1.0.0"]), there("b", ["1.0.0"], "another"), there("c", ["1.0.0"]), there("empty", [])];
  const list = (...rows) => Contract.checkCollections(rows).collections, before = JSON.stringify(available);
  const ask = [{ source: "a" }, { source: "a-b", versions: ["1.0", "1.1"] }, { source: "b" }, { source: "c", versions: "1.0.0" }, { source: "empty" }];
  const r = Collections.resolve(list(...ask, { source: "srd-5-1", versions: "9" }), RULES, [...available, ...Collections.builtIn()]);
  assert.deepEqual(r.collections.map(c => [c.source, c.name, c.state, c.available]), [["a", "A", "met", ["2.0.0"]], ["a-b", "a-b", "missing", []], ["b", "B", "other-ruleset", ["1.0.0"]], ["c", "C", "met", ["1.0.0"]], ["empty", "empty", "missing", []],
    ["srd-5-1", Packs.COLLECTIONS["srd-5-1"].name, "other-version", [Packs.COLLECTIONS["srd-5-1"].version]]]);
  assert.deepEqual(r.findings.map(f => [f.severity, f.code, f.path]), [["warning", "DEPENDENCY_MISSING", "/collections/1/source"], ["warning", "DEPENDENCY_RULESET", "/collections/2/source"], ["warning", "DEPENDENCY_MISSING", "/collections/4/source"], ["warning", "DEPENDENCY_VERSION", "/collections/5/versions"]]);
  assert.match(r.findings[0].message, /"a-b", version 1\.0 or 1\.1, which is not there/);
  assert.equal(JSON.stringify(available), before);
  assert.deepEqual(Collections.resolve(list({ source: "a", versions: "1.0.0" }), RULES, available).collections[0].available, ["1.0.0"], "the accepted version, not the newest");
  const suggested = Collections.resolve(list(...ask.map(c => ({ ...c, required: false }))), RULES, available);
  assert.deepEqual([suggested.findings, suggested.collections.map(c => c.state)], [[], r.collections.slice(0, 5).map(c => c.state)]);
  // two people with one id: one of them having the version is enough
  assert.equal(Collections.resolve(list({ source: "a", versions: "3" }), RULES, [...available, there("a", ["3"])]).collections[0].state, "met");
  assert.deepEqual(Collections.resolve([], RULES, available), { collections: [], findings: [] });
});

test("the collections that come with the application are there, one that lies in a campaign only with that campaign", () => {
  const ids = Object.keys(Packs.COLLECTIONS), inCampaign = ids.filter(id => Packs.COLLECTIONS[id].inCampaign);
  assert.deepEqual(Collections.builtIn().map(c => c.sourceId), ids);
  assert.deepEqual(Collections.builtIn(() => false).map(c => c.sourceId), ids.filter(id => !inCampaign.includes(id)));
  assert.deepEqual([...ids].sort(), [...Contract.BUILT_IN].sort());
  assert.equal(inCampaign.length, 1);
});

test("the library and the check tell the DM what a campaign names and whether it is there; nothing is refused", { timeout: 120000 }, async t => {
  const f = await apiFixture(t), schema = spec.components.schemas.Campaign.properties.collections;
  custom(f, "plain"); custom(f, "keep", [...WRITTEN, { source: "winter-wonderland", required: false }]); custom(f, "wrong", { source: "srd-5-1" });
  const entry = async ref => (await json(await f.get("/api/library/campaigns"))).find(c => c.ref === ref), check = async ref => json(await f.get("/api/library/validate?ref=" + ref));
  const plain = await check("custom/plain");
  assert.ok(!("collections" in await entry("custom/plain")) && !("collections" in plain));
  const row = (source, name, versions, required, state, available) => ({ source, name, versions, required, state, available }), srd = Packs.COLLECTIONS["srd-5-1"];
  const expected = [row("pier-nights", "pier-nights", ["1.1.0"], true, "missing", []), row("srd-5-1", srd.name, [], true, "met", [srd.version]), row("harbor-lab", "harbor-lab", ["1.0.0", "2.0.0"], false, "missing", []),
    row("winter-wonderland", "winter-wonderland", [], false, "missing", [])];
  assert.deepEqual((await entry("custom/keep")).collections, expected);
  for (const c of expected) { assert.deepEqual(Object.keys(c).sort(), Object.keys(schema.items.properties).sort()); assert.ok(schema.items.properties.state.enum.includes(c.state)); }
  const keep = await check("custom/keep"), extra = keep.warnings.filter(w => !plain.warnings.includes(w));
  assert.deepEqual([keep.ok, keep.errors, keep.collections], [true, [], expected]);
  assert.equal(extra.length, 2); assert.match(extra[0], /^campaign\.json: collections entry 1 .*"note"/); assert.match(extra[1], /needs the collection "pier-nights", version 1\.1\.0, which is not there\..*played all the same/);
  const wrong = await check("custom/wrong");
  assert.deepEqual([wrong.ok, wrong.collections, (await entry("custom/wrong")).collections], [true, [], []]);
  assert.ok(wrong.warnings.some(w => /^campaign\.json: collections: .*must be a list/.test(w)));
  // the collection is there once its campaign came with the server
  const pack = write(path.join(f.data, "campaigns", "prebuilt", "winter-wonderland"), "winter-wonderland"); fs.mkdirSync(path.join(pack, "content", "monster-profiles"), { recursive: true });
  assert.equal((await entry("custom/keep")).collections[3].state, "met");
  for (const ref of ["custom/keep", "custom/wrong"]) assert.equal((await f.post("/api/games", { campaign: ref }, J)).status, 201, "a game of it starts");
});

test("a player is not told of a campaign's collections", { timeout: 120000 }, async t => {
  const f = await apiFixture(t); custom(f, "keep", WRITTEN);
  const { game } = await json(await f.post("/api/games", { campaign: "custom/keep" }, J), 201);
  const one = await f.screen("player", "Player One", "&code=" + game.joinCode), told = JSON.stringify(one.hello);
  const seen = [told, await (await f.get("/api/catalog", { "x-connection": one.id })).text(), await (await f.get("/api/games/running")).text(), await (await f.get("/content/campaign.json", { "x-connection": one.id })).text()];
  for (const s of seen) assert.doesNotMatch(s, /pier-nights|harbor-lab/);
  const s = await authGame(t), ann = await s.player(await s.dmLogin(), "Ann");
  for (const p of ["/api/library/campaigns", "/api/library/validate?ref=custom/keep"]) assert.equal((await s.req(p, { cookie: ann.cookie }))[0], 403, p);
});

test("copied, renamed, exported, imported, edited in the Creator and saved to the library, the list stays as it was written", { timeout: 120000 }, async t => {
  const f = await apiFixture(t), kept = ref => JSON.parse(fs.readFileSync(path.join(f.data, "campaigns", ...ref.split("/"), "campaign.json"), "utf8")).collections;
  for (const [id, list] of [["keep", WRITTEN], ["wrong", [{ source: "No Id" }, 7]]]) {
    custom(f, id, list); const ref = "custom/" + id;
    await json(await f.post("/api/library/campaigns/rename", { ref, title: "Renamed " + id }, J)); assert.deepEqual(kept(ref), list);
    const copy = (await json(await f.post("/api/library/campaigns/duplicate", { ref }, J), 201)).campaign;
    assert.deepEqual(kept(copy.ref), list); assert.equal(copy.collections.length, id === "keep" ? 3 : 0);
    const zip = Buffer.from(await (await f.get("/api/library/export?ref=" + ref)).arrayBuffer());
    const send = step => fetch(f.base + "/api/library/import" + step, { method: "POST", headers: { "content-type": "application/zip" }, body: zip });
    const checked = await json(await send("?step=check")), imported = await json(await send(""), 201);
    assert.deepEqual(imported.warnings, checked.warnings); assert.ok(checked.warnings.some(w => /collection/.test(w)));
    assert.deepEqual(kept(imported.campaign.ref), list);
  }
  const made = await json(await f.post("/api/games", { campaign: "custom/keep", mode: "authoring" }, J), 201), key = { "x-game-key": made.dmKey };
  const dm = await f.screen("dm", "Table DM", "&gamekey=" + encodeURIComponent(made.dmKey)), as = { ...J, "x-connection": dm.id };
  await json(await f.post("/api/creator/settings", { title: "Edited Keep", features: { essence: true } }, as));
  await json(await f.post("/api/creator/handout", { name: "Letter", text: "Come at once." }, as));
  assert.deepEqual((await json(await f.get("/api/creator/validate", as))).collections.map(c => c.state), ["missing", "met", "missing"]);
  const saved = await json(await f.post("/api/games/" + made.game.id + "/save-to-library", {}, { ...as, ...key }));
  assert.deepEqual([saved.campaign.title, kept("custom/keep")], ["Edited Keep", WRITTEN]);
});

test("a campaign that names an earlier version of a shipped collection is met by the later one that holds it whole", () => {
  for (const [source, held] of Object.entries(Packs.HOLDS)) for (const [version, earlier] of Object.entries(held)) for (const v of earlier) {
    const ask = versions => Collections.resolve([{ source, versions, required: true }], "5e-2014", [{ sourceId: source, name: source, ruleset: "5e-2014", releases: [{ version }] }]);
    assert.deepEqual([ask([v]).collections[0].state, ask([v]).collections[0].available, ask([v]).findings], ["met", [version], []], source + " " + v);
    assert.equal(ask(["0.0.1"]).collections[0].state, "other-version");
  }
});
