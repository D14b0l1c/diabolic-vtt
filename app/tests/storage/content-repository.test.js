// Run from repository root: node --test app/tests/storage/content-repository.test.js
// Collections, releases, games and campaigns through the repository: published whole or not at all, exported with the same
// digest, kept apart by creator and game, and shown only to those who may see them.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Contract = require("../../engine/content-contract.js");
const Repository = require("../../storage/repositories/content.js");
const Games = require("../../storage/repositories/games.js");
const { normalizeManifest } = require("../../engine/campaign-manifest.js");
const { installed, opened, raw, refusal } = require("./storage-kit.js");

const fixture = name => JSON.parse(fs.readFileSync(path.join(__dirname, "../fixtures/content-contract", name + ".json"), "utf8"));
const item = (id, data = {}, more = {}) => ({ kind: "item", id, name: id, data, ...more });
const pack = (id, version, entries = [item("rope")], more = {}) => ({ format: "diabolic-vtt-homebrew", schemaVersion: 1, source: { id }, packVersion: version, ruleset: "5e-2014", license: { redistribution: "allowed" }, entries, ...more });
const needs = (source, versions, required = true) => ({ dependencies: [{ source, versions, required }] });
const codes = r => r.findings.filter(f => f.severity === "error").map(f => [f.code, f.path]);
const DM = "dm-1", OTHER = "dm-2";
const COUNTED = ["content_sources", "releases", "definitions", "definition_edges", "release_dependencies", "asset_refs", "receipts", "rulesets", "content_licenses"];
const counts = file => raw(file, db => Object.fromEntries(COUNTED.map(n => [n, db.prepare(`SELECT count(*) AS n FROM ${n}`).get().n])));

// an open database with one creator, three games, and publish() that must succeed
async function library(t) {
  const at = await installed(t), storage = await opened(t, at.dir), repo = Repository.create(storage), who = { principal: DM, ...await repo.addCreator({ principal: DM, name: "Harbor Lab" }) };
  for (const [gameId, layout] of [["main", "root"], ["g-0000000000", "folder"], ["g-abcdefghij", "folder"]]) await Games.create(storage).addGame({ gameId, layout, ruleset: "5e-2014" });
  const put = async (value, more = {}) => { const r = await repo.publish(value, { ...who, ...more }); assert.equal(r.status, "published", JSON.stringify(r.findings)); return r.release; };
  return { ...at, storage, repo, who, put };
}

test("every example pack comes back with the same digest, and so does one with unknown and transport fields", async t => {
  const { repo, who, put, storage } = await library(t), map = fixture("map"), picture = map.assets[0];
  await repo.recordAsset({ ...who, digest: picture.digest, bytes: picture.bytes, mime: picture.mime, width: picture.width, height: picture.height });
  const odd = { ...pack("odd", "1.0.0", [item("rope", { z: 1, a: [3, 1, 2], text: "\u00e9 e\u0301 \ud83d\ude00" }, { dmOnly: true, mood: "calm" })]), exportedAt: "2026-12-01", colour: { deep: [null, -0] } };
  for (const value of [fixture("weapon"), fixture("monster"), fixture("spell"), fixture("collection"), map, odd]) {
    const release = await put(value), out = await repo.exportRelease(release, { principal: DM });
    assert.equal(out.digest, Contract.packDigest(value));
    assert.equal(Contract.packDigest(JSON.parse(out.text)), out.digest);
    assert.deepEqual(out.pack, Contract.checkPack(value).pack, "the whole normal pack");
    const read = await repo.readRelease(release, { principal: DM });
    assert.deepEqual([read.digest, read.version, read.ruleset, read.sourceId, read.definitions.length], [out.digest, value.packVersion, "5e-2014", value.source.id, value.entries.length]);
  }
  assert.equal((await storage.call("database.check")).ok, true);
});

test("the ruleset is written as the database spells it, and an unknown one is refused", async t => {
  const { repo, put, storage, file } = await library(t);
  await put(pack("a", "1.0.0"));
  await put({ ...pack("b", "1.0.0"), ruleset: "dnd-5e-2014" });
  assert.deepEqual((await repo.listCollections({ ruleset: "5e-2014", principal: DM })).map(c => [c.sourceId, c.ruleset]), [["a", "5e-2014"], ["b", "5e-2014"]]);
  assert.deepEqual((await repo.listCollections({ ruleset: "5e-2014", principal: DM, limit: 1, offset: 1 })).map(c => c.sourceId), ["b"]);
  await assert.rejects(repo.listCollections({ ruleset: "5e-2024", principal: DM }), refusal("INVALID_ARGUMENT"));
  await storage.close();
  assert.deepEqual(raw(file, db => db.prepare("SELECT ruleset_id AS id FROM rulesets UNION ALL SELECT ruleset_id FROM releases").all().map(r => r.id)), Array(3).fill("dnd-5e-2014"));
});

test("the same digest again changes nothing; the same version label with other contents is refused; a new label is a second release", async t => {
  const { repo, who, put, storage, file } = await library(t), first = await put(pack("a", "1.0.0"));
  assert.deepEqual(await repo.publish({ ...pack("a", "1.0.0"), exportedAt: "later" }, who), { release: first, status: "unchanged", findings: [] });
  const again = await repo.publish(pack("a", "1.0.0", [item("rope", { weight: 5 })]), who);
  assert.deepEqual([again.release, codes(again)], [null, [["VERSION_REUSED", "/packVersion"]]]);
  const second = await put(pack("a", "1.1.0", [item("rope", { weight: 5 })]));
  const [a, ...rest] = await repo.listCollections({ ruleset: "5e-2014", principal: DM });
  assert.equal(rest.length, 0);
  assert.deepEqual(a.releases.map(r => [r.releaseId, r.version, r.revision]), [[second, "1.1.0", 2], [first, "1.0.0", 1]]);
  assert.deepEqual([(await repo.readDefinition({ key: "hb-a:item:rope", releaseId: first }, { principal: DM })).data, (await repo.readDefinition({ key: "hb-a:item:rope", releaseId: second }, { principal: DM })).data], [{}, { weight: 5 }]);
  await storage.close();
  assert.equal(counts(file).releases, 2);
});

test("a pack that is not in order never reaches the database, also not past the repository", async t => {
  const { repo, who, storage, file } = await library(t), r = await repo.publish(fixture("broken"), who);
  assert.deepEqual([r.release, r.status, r.findings], [null, "refused", Contract.checkPack(fixture("broken")).findings]);
  const refusing = { validators: { item: () => [{ severity: "error", code: "NO_ROPE", path: "/data", message: "No." }] } };
  assert.deepEqual(codes(await repo.publish(pack("a", "1.0.0"), { ...who, ...refusing })), [["NO_ROPE", "/data"]]);
  assert.deepEqual(codes(await repo.publish({ ...pack("srd-5-1", "1.0.0") }, who)), [["RESERVED_ID", "/source/id"]]);
  const text = Contract.canonicalJson(Contract.checkPack(pack("a", "1.0.0")).pack), call = value => storage.call("release.publish", { ...who, builtIn: false, choose: [], edges: [], pack: value });
  for (const bad of ["{}", "x", " " + text, JSON.stringify(pack("a", "1.0.0")), text.replace('"rope"', '"Rope!"')]) await assert.rejects(call(bad), refusal("INVALID_ARGUMENT"));
  await storage.close();
  const { rulesets, ...left } = counts(file); // (the ruleset is that of the games)
  assert.deepEqual([rulesets, new Set(Object.values(left))], [1, new Set([0])]);
});

test("two creators with the same source id, name and even the same pack stay apart", async t => {
  const { repo, who, put } = await library(t), second = { principal: DM, ...await repo.addCreator({ principal: DM, name: "Harbor Lab" }) };
  const a = await put(pack("harbor", "1.0.0")), b = await put(pack("harbor", "1.0.0"), second), b2 = await put(pack("harbor", "2.0.0", [item("rope", { by: "second" })]), second);
  assert.notEqual(a, b);
  const list = await repo.listCollections({ ruleset: "5e-2014", principal: DM });
  assert.deepEqual(list.map(c => c.releases.length).sort(), [1, 2]);
  assert.equal(new Set(list.map(c => c.sourceKey)).size, 2);
  // a dependency on that id: nobody guesses which one
  const child = pack("child", "1.0.0", [], needs("harbor", "1.0.0"));
  assert.deepEqual(codes(await repo.publish(child, who)), [["DEPENDENCY_AMBIGUOUS", "/dependencies/0/source"]]);
  assert.deepEqual(codes(await repo.publish(child, { ...who, dependencies: { harbor: b2 } })), [["DEPENDENCY_MISSING", "/dependencies/0"]], "not a version it accepts");
  const c = await put(child, { dependencies: { harbor: b } });
  assert.equal((await repo.readRelease(c, { principal: DM })).dependencies[0].releaseId, b);
  // both in one game: the key means nothing until someone chooses
  const both = { gameId: "main", principal: DM, releases: [a, b2] };
  const undecided = await repo.setGameReleases(both);
  assert.deepEqual([undecided.status, codes(undecided), undecided.findings[0].entry], ["refused", [["KEY_CONFLICT", "/choose"]], "hb-harbor:item:rope"]);
  assert.equal((await repo.setGameReleases({ ...both, choose: { "hb-harbor:item:rope": b2 } })).status, "set");
  assert.deepEqual((await repo.readGameContent("main")).bindings, [{ key: "hb-harbor:item:rope", releaseId: b2 }]);
});

test("a collection keeps its uid", async t => {
  const { repo, who, put } = await library(t), uid = c => c.repeat(8) + "-1111-4111-8111-" + c.repeat(12), of = (id, version, u) => ({ ...pack(id, version), source: { id, uid: u } });
  await put(pack("a", "1.0.0"));
  await put(of("a", "1.1.0", uid("a")));
  await put(pack("a", "1.2.0"));
  for (const p of [of("a", "2.0.0", uid("b")), of("b", "2.0.0", uid("a"))]) assert.deepEqual(codes(await repo.publish(p, who)), [["SOURCE_CONFLICT", "/source/uid"]]);
});

test("dependencies are matched with the newest accepted version, or refused at their place in the file", async t => {
  const { repo, who, put, storage, file } = await library(t), one = await put(pack("base", "1.0.0")), two = await put(pack("base", "1.1.0", []));
  await put(pack("base", "2.0.0", [item("new")]));
  const child = await put(pack("child", "1.0.0", [], needs("base", ["1.0.0", "1.1.0"]))), read = await repo.readRelease(child, { principal: DM });
  assert.deepEqual(read.dependencies, [{ source: "base", versions: ["1.0.0", "1.1.0"], required: true, releaseId: two }]);
  assert.equal((await repo.readRelease(await put(pack("child", "1.0.1", [], needs("base", ["1.0.0", "1.1.0"])), { dependencies: { base: one } }), { principal: DM })).dependencies[0].releaseId, one);
  const bad = pack("bad", "1.0.0", [], { dependencies: [{ source: "zeta", versions: "1" }, { source: "base", versions: "9.0.0" }, { source: "alpha", versions: "1", required: false }] }), r = await repo.publish(bad, who);
  assert.equal(r.release, null);
  assert.deepEqual(r.findings.map(f => [f.severity, f.code, f.path]).sort(), [["error", "DEPENDENCY_MISSING", "/dependencies/0/source"], ["error", "DEPENDENCY_VERSION", "/dependencies/1/versions"], ["warning", "DEPENDENCY_MISSING", "/dependencies/2/source"]]);
  assert.deepEqual(codes(await repo.publish(pack("child", "3.0.0"), { ...who, dependencies: { base: one } })), [["BAD_VALUE", "/dependencies"]]);
  await storage.close();
  assert.equal(counts(file).content_sources, 2, "a refusal keeps nothing");
});

test("a dependency of another ruleset is refused", async t => {
  const { who, put, storage, file, dir } = await library(t);
  await put(pack("near", "1.0.0"));
  await storage.close();
  raw(file, db => db.exec(`INSERT INTO rulesets VALUES ('other', 'Other', 'other-core');
    INSERT INTO content_sources SELECT 'src_${"0".repeat(32)}', creator_id, 'other', 'far', 'hb-far', source_type, NULL, 'Far', NULL, sharing, created_at FROM content_sources;
    INSERT INTO releases SELECT 'rel_${"0".repeat(32)}', 'src_${"0".repeat(32)}', 'other', 1, '1.0.0', digest, 1, license_id, NULL, pack FROM releases;
    UPDATE releases SET published_at = 'now' WHERE published_at IS NULL`));
  const s = await opened(t, dir), again = Repository.create(s);
  assert.deepEqual(codes(await again.publish(pack("child", "1.0.0", [], needs("far", "1.0.0")), who)), [["DEPENDENCY_RULESET", "/dependencies/0/source"]]);
  assert.deepEqual((await again.listCollections({ ruleset: "5e-2014", principal: DM })).map(c => c.sourceId), ["near"]);
  const near = (await again.listCollections({ ruleset: "5e-2014", principal: DM }))[0].releases[0].releaseId;
  assert.deepEqual(codes(await again.setGameReleases({ gameId: "main", principal: DM, releases: [near, "rel_" + "0".repeat(32)] })), [["RULESET_MISMATCH", "/releases"]]);
});

test("references are pinned to the release they meant, and one that leads nowhere is refused", async t => {
  const { repo, who, put } = await library(t), base = await put(pack("base", "1.0.0", [item("hook"), { kind: "monster", id: "crab", name: "Crab", data: {} }]));
  const refs = { references: { item: e => (e.data.uses || []).map((ref, i) => ({ ref, relation: "uses", path: "/data/uses/" + i })) } }, chest = uses => [item("rope"), item("chest", { uses })];
  const r = await put(pack("child", "1.0.0", chest(["hb-base:item:hook", "hb-child:item:rope", "hb-base:creature:crab"]), needs("base", "1.0.0")), refs);
  await put(pack("base", "1.1.0", []));
  assert.deepEqual((await repo.readDefinition({ key: "hb-child:item:chest", releaseId: r }, { principal: DM })).references,
    [["hb-base:item:hook", base], ["hb-child:item:rope", r], ["hb-base:monster:crab", base]].map(([ref, release]) => ({ relation: "uses", ref, release })));
  const bad = await repo.publish(pack("child", "2.0.0", chest(["hb-base:item:none", "hb-child:item:none", "hb-stranger:item:x", "campaign:item:key"]), needs("base", "1.0.0")), { ...who, ...refs });
  assert.deepEqual(bad.findings.map(f => [f.code, f.path, f.entry, f.index]), [0, 1, 2, 3].map(i => ["REFERENCE_MISSING", "/data/uses/" + i, "hb-child:item:chest", 1]));
  const optional = await repo.publish(pack("child", "3.0.0", chest(["hb-gone:item:x"]), needs("gone", "1", false)), { ...who, ...refs });
  assert.deepEqual([optional.status, optional.findings.map(f => f.code)], ["published", ["DEPENDENCY_MISSING", "REFERENCE_MISSING"]]);
  for (const item of [() => { throw new Error("x"); }, () => "x", () => [{ ref: "rope", relation: "uses" }]])
    assert.deepEqual([...new Set(codes(await repo.publish(pack("child", "4.0.0"), { ...who, references: { item } })).map(c => c[0]))], ["VALIDATOR_FAILED"]);
});

test("a file must have been handed in by the same person: naming the digest of someone else's gives nothing", async t => {
  const { repo, who, put } = await library(t), map = fixture("map"), { digest, bytes, mime, width, height } = map.assets[0], blob = { digest, bytes, mime, width, height };
  const stranger = { principal: OTHER, ...await repo.addCreator({ principal: OTHER, name: "Stranger" }) };
  const absent = await repo.publish(map, stranger);
  await repo.recordAsset({ ...who, ...blob });
  await repo.recordAsset({ ...who, ...blob });
  assert.deepEqual(codes(absent), [["ASSET_MISSING", "/assets/0/digest"]]);
  assert.deepEqual(await repo.publish(map, stranger), absent, "nor does it say that the file is there");
  assert.deepEqual(codes(await repo.publish({ ...map, assets: [{ ...map.assets[0], bytes: 5, width: 3 }] }, who)), [["ASSET_MISMATCH", "/assets/0/bytes"], ["ASSET_MISMATCH", "/assets/0/width"]]);
  const release = await put(map);
  assert.deepEqual((await repo.readRelease(release, { principal: DM })).assets, [{ ...blob, license: map.assets[0].license }]);
  await repo.recordAsset({ ...stranger, ...blob });
  assert.equal((await repo.publish(map, stranger)).status, "published");
  await assert.rejects(repo.recordAsset({ ...who, ...blob, bytes: 1 }), refusal("CONSTRAINT"));
});

test("a private collection is not there for anyone else, by release, by key, in a list, in a game, or as a dependency", async t => {
  const { repo, who, put } = await library(t), value = pack("secret", "1.0.0"), release = await put(value), key = "hb-secret:item:rope";
  const stranger = { principal: OTHER, ...await repo.addCreator({ principal: OTHER, name: "Stranger" }) };
  for (const reader of [{ principal: OTHER }, { principal: OTHER, gameId: "main" }, {}]) {
    assert.equal(await repo.readRelease(release, reader), null);
    assert.equal(await repo.readDefinition({ key, releaseId: release }, reader), null);
    assert.deepEqual(await repo.listCollections({ ruleset: "5e-2014", ...reader }), []);
  }
  assert.equal(await repo.exportRelease(release, { principal: OTHER }), null);
  assert.deepEqual(codes(await repo.setGameReleases({ gameId: "g-0000000000", principal: OTHER, releases: [release] })), [["RELEASE_UNKNOWN", "/releases/0"]]);
  assert.deepEqual(codes(await repo.publish(pack("child", "1.0.0", [], needs("secret", "1.0.0")), stranger)), [["DEPENDENCY_MISSING", "/dependencies/0/source"]]);
  await assert.rejects(repo.publish(pack("child", "1.0.0"), { ...stranger, creatorId: who.creatorId }), refusal("NOT_FOUND"));
  await assert.rejects(repo.readRelease(Contract.packDigest(value), { principal: DM }), refusal("INVALID_ARGUMENT"));
  // knowing the whole pack, and so its digest, only makes one's own copy
  assert.notEqual((await repo.publish(value, stranger)).release, release);
  // someone in a game that uses it may read it there, not take it away
  await repo.setGameReleases({ gameId: "main", principal: DM, releases: [release] });
  await put(pack("secret", "1.1.0", [item("later")]));
  const player = { principal: "player-1", gameId: "main" };
  assert.equal((await repo.readDefinition({ key, releaseId: release }, player)).pin.release, release);
  assert.deepEqual((await repo.listCollections({ ruleset: "5e-2014", ...player })).map(c => c.releases.map(r => r.version)), [["1.0.0"]], "and only the release of that game");
  assert.equal(await repo.exportRelease(release, player), null);
});

test("what comes with the application is there for everyone, and has one keeper", async t => {
  const { repo, put } = await library(t), core = pack("srd-5-1", "1.0.0"), release = await put(core, { builtIn: true });
  assert.equal((await repo.readDefinition({ key: "srd-5-1:item:rope", releaseId: release })).name, "rope");
  assert.equal((await repo.exportRelease(release, { principal: OTHER })).digest, Contract.packDigest(core, { builtIn: true }));
  const stranger = { principal: OTHER, ...await repo.addCreator({ principal: OTHER, name: "Stranger" }) };
  assert.deepEqual(codes(await repo.publish({ ...core, packVersion: "2.0.0" }, { ...stranger, builtIn: true })), [["RESERVED_ID", "/source/id"]]);
  assert.equal((await repo.publish(pack("child", "1.0.0", [], needs("srd-5-1", "1.0.0")), stranger)).status, "published");
});

test("an export says whether it may be passed on", async t => {
  const { repo, put } = await library(t), shareable = async value => (await repo.exportRelease(await put(value), { principal: DM })).shareable;
  assert.equal(await shareable(pack("a", "1")), true);
  assert.equal(await shareable({ ...pack("b", "1"), license: null }), false);
  assert.equal(await shareable({ ...pack("c", "1"), license: { redistribution: "with-attribution" } }), false);
});

test("the same key in two games means the release of each; a new release changes no game; no campaign is needed", async t => {
  const { repo, put, storage, file } = await library(t), key = "hb-a:item:rope", old = await put(pack("a", "1.0.0", [item("rope", { feet: 50 })])), young = await put(pack("a", "1.1.0", [item("rope", { feet: 60 })]));
  const games = { main: old, "g-abcdefghij": young };
  for (const [gameId, release] of Object.entries(games)) assert.deepEqual(await repo.setGameReleases({ gameId, principal: DM, releases: [release] }), { status: "set", findings: [] });
  await put(pack("a", "1.2.0", [item("rope", { feet: 70 })]));
  for (const [gameId, release] of Object.entries(games)) {
    const { releases, bindings } = await repo.readGameContent(gameId);
    assert.deepEqual([releases.map(r => r.releaseId), bindings], [[release], [{ key, releaseId: release }]]);
    assert.equal((await repo.readDefinition({ key, releaseId: bindings[0].releaseId }, { gameId })).data.feet, release === old ? 50 : 60);
  }
  assert.deepEqual(codes(await repo.setGameReleases({ gameId: "main", principal: DM, releases: [old, young] })), [["COLLECTION_TWICE", "/releases/1"]]);
  await repo.setGameReleases({ gameId: "main", principal: DM, releases: [young] });
  assert.deepEqual((await repo.readGameContent("main")).bindings, [{ key, releaseId: young }]);
  await repo.setGameReleases({ gameId: "main", principal: DM, releases: [] });
  assert.deepEqual(await repo.readGameContent("main"), { releases: [], bindings: [], off: [] });
  await storage.close();
  assert.equal(raw(file, db => db.prepare("SELECT count(*) AS n FROM campaigns").get().n), 0);
});

test("a game must have what its releases need, in a version they accept", async t => {
  const { repo, put } = await library(t), base = await put(pack("base", "1.0.0")), far = await put(pack("base", "2.0.0", [])), child = await put(pack("child", "1.0.0", [item("x")], needs("base", "1.0.0")));
  const set = releases => repo.setGameReleases({ gameId: "main", principal: DM, releases });
  assert.deepEqual(codes(await set([child])), [["DEPENDENCY_MISSING", "/releases/0"]]);
  assert.equal((await set([child, base])).status, "set");
  assert.deepEqual(codes(await set([far, child])), [["DEPENDENCY_MISSING", "/releases/1"]]);
  assert.equal((await repo.readGameContent("main")).releases.length, 2, "a refusal leaves the game as it was");
});

test("a campaign names several collections and owns none", async t => {
  const { repo, who, put } = await library(t), a = await put(pack("a", "1.0.0")), b = await put(pack("b", "1.0.0")), list = await repo.listCollections({ ruleset: "5e-2014", principal: DM }), [ka, kb] = list.map(c => c.sourceKey);
  const campaign = { ...who, campaignId: "test-keep", title: "Test Keep", ruleset: "5e-2014" }, set = collections => repo.setCampaign({ ...campaign, collections });
  const { campaignKey } = await set([{ sourceKey: ka, releaseId: a }, { sourceKey: kb, required: false }]);
  const read = await repo.readCampaign(campaignKey, { principal: DM });
  assert.deepEqual([read.title, read.ruleset, read.collections.map(c => [c.sourceId, c.required, c.releaseId])], ["Test Keep", "5e-2014", [["a", true, a], ["b", false, null]]]);
  assert.equal(await repo.readCampaign(campaignKey, { principal: OTHER }), null);
  assert.deepEqual(codes(await set([{ sourceKey: ka, releaseId: b }])), [["RELEASE_UNKNOWN", "/collections/0/releaseId"]]);
  assert.deepEqual(codes(await set([{ sourceKey: ka }, { sourceKey: ka }, { sourceKey: "src_" + "0".repeat(32) }])), [["COLLECTION_TWICE", "/collections/1/sourceKey"], ["COLLECTION_UNKNOWN", "/collections/2/sourceKey"]]);
  assert.deepEqual([(await set([])).campaignKey, (await repo.readCampaign(campaignKey, { principal: DM })).collections], [campaignKey, []]);
  assert.equal((await repo.listCollections({ ruleset: "5e-2014", principal: DM })).length, 2, "the collections do not mind");
});

test("the collections a campaign.json names go into the database, those that are there and in an accepted version", async t => {
  const { repo, who, put } = await library(t), other = { principal: DM, ...await repo.addCreator({ principal: DM, name: "Pier Lab" }) };
  const first = await put(pack("a", "1.0.0")); await put(pack("a", "1.1.0")); await put(pack("b", "1.0.0")); await put(pack("twin", "1.0.0")); await repo.publish(pack("twin", "1.0.0", [item("net")]), other);
  await repo.publish(pack("hidden", "1.0.0"), { principal: OTHER, ...await repo.addCreator({ principal: OTHER, name: "Else" }) });
  const manifest = normalizeManifest({ version: 1, ruleset: "5e-2014", id: "test-keep", title: "Test Keep", features: {}, collections: [{ source: "a", versions: "1.0.0" }, { source: "b", required: false }, { source: "twin" }, { source: "hidden" }, { source: "b2", required: false }] });
  const done = await repo.setCampaignFromManifest(manifest, who), kept = async () => (await repo.readCampaign(done.campaignKey, { principal: DM })).collections;
  assert.deepEqual([done.status, done.findings.map(f => [f.severity, f.code, f.path])], ["set", [["warning", "DEPENDENCY_MISSING", "/collections/3/source"], ["warning", "DEPENDENCY_AMBIGUOUS", "/collections/2/source"]]]);
  assert.deepEqual((await kept()).map(c => [c.sourceId, c.required, c.releaseId]), [["a", true, first], ["b", false, null]]);
  const twin = (await repo.listCollections({ ruleset: "5e-2014", principal: DM })).find(c => c.sourceId === "twin" && c.creator === "Pier Lab").sourceKey;
  const chosen = await repo.setCampaignFromManifest(manifest, { ...who, choose: { twin } });
  assert.deepEqual([chosen.campaignKey, chosen.findings.length, (await kept()).at(-1).sourceKey], [done.campaignKey, 1, twin]);
  const { collections, ...without } = manifest;
  assert.deepEqual([(await repo.setCampaignFromManifest(without, who)).findings, await kept()], [[], []], "a campaign that names none");
});

test("a request sent twice is done once; its id with other values is refused; a refusal may be tried again", async t => {
  const { repo, who, put, storage, file } = await library(t), request = "req-1";
  const [first, second] = [await repo.addCreator({ principal: DM, name: "Twice", request: "add" }), await repo.addCreator({ principal: DM, name: "Twice", request: "add" })];
  assert.deepEqual(first, second);
  const child = pack("child", "1.0.0", [], needs("base", "1.0.0"));
  assert.equal((await repo.publish(child, { ...who, request })).status, "refused");
  await put(pack("base", "1.0.0"));
  const done = await repo.publish(child, { ...who, request });
  assert.equal(done.status, "published");
  assert.deepEqual(await repo.publish(child, { ...who, request }), done);
  await assert.rejects(repo.publish({ ...child, packVersion: "1.0.1" }, { ...who, request }), refusal("REQUEST_REUSED"));
  // one that comes late does not undo what was done since
  const release = done.release, base = (await repo.readRelease(release, { principal: DM })).dependencies[0].releaseId, set = (releases, more) => repo.setGameReleases({ gameId: "main", principal: DM, releases, ...more });
  await set([base], { request });
  await set([base, release], { request: "req-2" });
  assert.equal((await set([base], { request })).status, "set");
  assert.equal((await repo.readGameContent("main")).releases.length, 2);
  await assert.rejects(set([], { request }), refusal("REQUEST_REUSED"));
  raw(file, db => db.exec("UPDATE games SET epoch = 2 WHERE game_id = 'main'"));
  await assert.rejects(set([], { request }), refusal("GAME_CHANGED"));
  await set([], { request, epoch: 2 }); // after a restore the old ids mean nothing
  assert.equal((await repo.readGameContent("main")).releases.length, 0);
  await storage.close();
  assert.equal(counts(file).receipts, 5);
});

// what publishing writes, in its order: the worker dies at each of them
for (const at of ["INSERT INTO rulesets", "INSERT INTO content_sources", "INSERT INTO releases", "INSERT INTO release_dependencies", "INSERT INTO asset_refs", "INSERT INTO definitions", "INSERT INTO definition_edges", "UPDATE releases SET published_at", "INSERT INTO receipts"])
  test("a crash at " + at + " leaves nothing of the release, and the same request then makes it whole", async t => {
    const { dir, file } = await installed(t);
    let s = await opened(t, dir), repo = Repository.create(s);
    const who = { principal: DM, ...await repo.addCreator({ principal: DM, name: "Harbor Lab" }) };
    await s.close();
    const before = counts(file), value = pack("a", "1.0.0", [item("rope"), item("hook")], needs("gone", "1", false)), more = { ...who, request: "req-1", references: { item: e => e.id === "rope" ? [{ ref: "hb-a:item:hook", relation: "uses" }] : [] } };
    s = await opened(t, dir, { fault: "exit-at:" + at });
    await assert.rejects(Repository.create(s).publish(value, more), refusal("COMMIT_UNCERTAIN", "uncertain"));
    await s.close();
    assert.deepEqual(counts(file), before);
    s = await opened(t, dir);
    repo = Repository.create(s);
    const r = await repo.publish(value, more);
    assert.equal(r.status, "published");
    assert.equal((await repo.exportRelease(r.release, { principal: DM })).digest, Contract.packDigest(value));
    assert.equal((await s.call("database.check")).ok, true);
  });

test("a crash just after the commit: the same request learns that it was done", async t => {
  const { dir, file } = await installed(t);
  let s = await opened(t, dir);
  const who = { principal: DM, ...await Repository.create(s).addCreator({ principal: DM, name: "Harbor Lab" }), request: "req-1" };
  await s.close();
  s = await opened(t, dir, { fault: "exit-after-commit" });
  const repo = Repository.create(s);
  await assert.rejects(repo.publish(pack("a", "1.0.0"), who), refusal("COMMIT_UNCERTAIN", "uncertain"));
  await s.reopen();
  const r = await repo.publish(pack("a", "1.0.0"), who);
  assert.equal(r.status, "published", "what the first one would have answered");
  await s.close();
  assert.deepEqual([counts(file).releases, counts(file).receipts], [1, 1]);
});

test("a stored pack that is not what was published is not handed out", async t => {
  const { put, storage, file, dir } = await library(t), release = await put(pack("a", "1.0.0"));
  await storage.close();
  raw(file, db => db.exec("DROP TRIGGER releases_update; UPDATE releases SET pack = replace(pack, 'rope', 'robe')"));
  const again = Repository.create(await opened(t, dir));
  await assert.rejects(again.exportRelease(release, { principal: DM }), refusal("DATABASE_DAMAGED"));
});
