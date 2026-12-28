"use strict";
// The content contract (engine/content-contract.js): the example packs, one broken pack per finding, the digest's promises, and
// input made to break it. Run from repository root: node --test app/tests/content-contract.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const C = require("../engine/content-contract.js");
const Rulesets = require("../engine/rulesets.js");
const ContentCatalog = require("../engine/content-catalog.js");
const RulesCatalog = require("../engine/rules-catalog.js");
const CreatureProfiles = require("../engine/creature-profiles.js");

const APP = path.join(__dirname, ".."), DIR = path.join(__dirname, "fixtures", "content-contract");
const load = name => JSON.parse(fs.readFileSync(path.join(DIR, name + ".json"), "utf8"));
const GOOD = ["weapon", "spell", "monster", "map", "collection"];
const DIGESTS = {
  weapon: "sha256:298467dd642e766be0d993b3dd18b0e535ec50870812c9ff4ac418c4f4372a3d",
  spell: "sha256:94a4ffe5f891525b53cc21bb81cd06bbfa88cd766424260d01ddb5ff132c83b5",
  monster: "sha256:61be9864f6d147d97647fa10da83fc2af8886ca8de72d711957d5668dda44fd6",
  map: "sha256:2aea36770a8c9c4692bc9937adb4332d0d7befafc55b60f7f089e9f671385788",
  collection: "sha256:0ad7b4787d0d42efae71ba23c614bb4a4eea3cc41da1345da8e13f16a0133c11",
};
const codes = r => r.findings.map(f => f.code);
const ok = (value, options) => { const r = C.checkPack(value, options); assert.deepEqual(r.findings.filter(f => f.severity === "error"), []); assert.ok(r.pack); return r.pack; };
// the same JSON with every object's keys in the opposite order
const reversed = v => Array.isArray(v) ? v.map(reversed) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).reverse().map(k => [k, reversed(v[k])])) : v;
const shape = f => {
  assert.ok(["error", "warning"].includes(f.severity) && Object.hasOwn(C.CODES, f.code), f.code);
  assert.match(f.path, /^(\/([^~/]|~[01])*)*$/); assert.ok(f.message.length > 0 && f.message.length <= 400, f.message);
  assert.ok(Object.keys(f).every(k => ["severity", "code", "path", "message", "index", "entry"].includes(k)));
  assert.ok(!f.message.includes(APP) && !/node_modules|\.js\b/.test(f.message));
};
// a change to a pack by JSON Pointer; defineProperty, because "__proto__" must become a field as JSON.parse makes it
function change(value, pointer, next) {
  const parts = pointer.split("/").slice(1).map(s => s.replace(/~1/g, "/").replace(/~0/g, "~")), last = parts.pop();
  const at = parts.reduce((o, k) => o[k], value);
  if (next === undefined) delete at[last]; else Object.defineProperty(at, last, { value: next, enumerable: true, configurable: true, writable: true });
}

test("the example packs pass without a finding, and come back in their normal form", () => {
  for (const name of GOOD) {
    const input = load(name), before = JSON.stringify(input), { pack, findings } = C.checkPack(input);
    assert.deepEqual(findings, [], name);
    assert.equal(JSON.stringify(input), before, "the input is not changed");
    assert.equal(pack.ruleset, Rulesets.DEFAULT, "files carry the ruleset's own id");
    assert.deepEqual(C.checkPack(pack), { pack, findings: [] }, "checking a normal pack changes nothing");
    assert.deepEqual(C.checkPack(JSON.parse(JSON.stringify(pack))).pack, pack);
  }
  assert.equal(ok(load("monster")).entries[0].kind, "monster", "the engine's word is read and the public one written");
  const p = ok(load("collection"));
  assert.deepEqual(p.dependencies, [{ source: "harbor-lab", versions: ["1.0.0", "2.0.0"], required: true }, { source: "winter-wonderland", versions: ["1.0.0"], required: false }]);
  assert.deepEqual(p.entries.map(e => e.id), ["low-tide", "harbor-notice", "signal-lens"], "rows are sorted by their identity");
  assert.equal(ok(load("spell")).source.uid, "3f2b8c1e-5d4a-4e6b-9a7c-0123456789ab");
});

test("every finding code has a broken pack, and says where it is", () => {
  const { cases } = load("broken"), base = load("weapon");
  assert.deepEqual([...new Set(cases.map(c => c.code))].sort(), Object.keys(C.CODES).sort());
  for (const c of cases) {
    const value = structuredClone(base), name = c.code + " " + c.path;
    for (const [at, next] of Object.entries(c.set || {})) change(value, at, next);
    for (const at of c.remove || []) change(value, at, undefined);
    const validators = c.validator ? { weapon() { throw new Error("at " + __filename); } } : {};
    const { pack, findings } = C.checkPack(value, { validators }), severity = c.severity || "error";
    findings.forEach(shape);
    const hit = findings.filter(f => f.code === c.code && f.path === c.path);
    assert.equal(hit.length, 1, name + ": " + JSON.stringify(findings.slice(0, 3)));
    if (!c.rest) assert.equal(findings.length, 1, name + " alone: " + JSON.stringify(findings));
    assert.equal(hit[0].severity, severity, name); assert.equal(hit[0].index, c.index, name);
    assert.equal(pack === null, severity === "error", name);
  }
});

test("the guide lists every code, kind, reserved name and license value, and its example is a good pack", () => {
  const doc = fs.readFileSync(path.join(APP, "..", "docs", "engineering", "content-contract.md"), "utf8");
  for (const [code, text] of Object.entries(C.CODES)) assert.ok(doc.includes(`| \`${code}\` |`) && doc.includes(text), code);
  for (const word of [...C.KINDS, ...C.RESERVED, ...C.REDISTRIBUTION, ...C.SHARING, ...C.TRANSPORT]) assert.ok(doc.includes("`" + word + "`"), word);
  const example = JSON.parse(/```json\r?\n([\s\S]*?)```/.exec(doc)[1]);
  assert.deepEqual(C.checkPack(example).findings, []);
});

test("keys: what today's catalogs use is read, and nothing else", () => {
  const files = path.join(APP, "catalogs", "srd-5.1"), srd = {};
  for (const f of ["weapons", "armor", "gear", "tools", "packs", "mounts-vehicles", "magic-items", "spells", "feats", "conditions"]) srd[f] = JSON.parse(fs.readFileSync(path.join(files, f + ".json"), "utf8"));
  const catalog = RulesCatalog.createRulesCatalog({ srd });
  let n = 0;
  for (const kind of RulesCatalog.KINDS) for (const e of catalog.list(kind, { role: "dm" })) { assert.deepEqual(C.parseKey(e.id), RulesCatalog.parseId(e.id)); assert.equal(C.formatKey(C.parseKey(e.id)), e.id); n++; }
  assert.ok(n > 500, "the whole SRD");
  for (const e of ContentCatalog.normalizePack(RulesCatalog.srdPack(srd)).entries) assert.equal(C.formatKey(C.parseKey(e.key)), e.key);
  for (const kind of ContentCatalog.KINDS) assert.deepEqual(C.parseKey("a-pack:" + kind + ":x"), { namespace: "a-pack", kind: C.publicKind(kind), id: "x" });
  assert.equal(C.formatKey({ namespace: "campaign", kind: "creature", id: "bat" }), "campaign:monster:bat");
  assert.deepEqual([C.engineKind("monster"), C.engineKind("spell"), C.publicKind("creature")], ["creature", "spell", "monster"]);
  for (const bad of ["", "a:b", "a:spell:b:c", "A:spell:b", "a:spell:", "a:vehicle:b", "a:spell:b ", "a:spell:-b", "a:spell:" + "b".repeat(81), "a:constructor:b", null, 5, ["a:spell:b"], {}]) assert.equal(C.parseKey(bad), null, String(bad));
  for (const bad of [undefined, {}, { namespace: "a", kind: "spell" }, { namespace: "a:b", kind: "spell", id: "c" }]) assert.throws(() => C.formatKey(bad), TypeError);
  // every key a pack can make is one the catalogs can hold
  const longest = C.namespaceOf("a".repeat(77));
  assert.ok(ContentCatalog.normalizePack({ version: 1, ruleset: Rulesets.DEFAULT, namespace: longest, source: "local", entries: [{ kind: "weapon", id: "b".repeat(60), name: "x", data: {} }] }));
  assert.ok(RulesCatalog.parseId([longest, "weapon", "b".repeat(60)].join(":")));
});

test("reserved names, and the collections that come with the application", () => {
  assert.deepEqual([...C.RESERVED].sort(), ["campaign", "core", "custom", "halloween-haunted-mansion", "srd-5-1", "system", "winter-wonderland"]);
  assert.deepEqual(["harbor-lab", "winter-wonderland", "srd-5-1", "custom", "Bad Id", "a".repeat(78), null].map(C.namespaceOf), ["hb-harbor-lab", "winter-wonderland", "srd-5-1", null, null, null, null]);
  const claim = id => { const p = load("weapon"); p.source.id = id; return p; };
  for (const id of C.RESERVED) {
    assert.deepEqual(codes(C.checkPack(claim(id))), ["RESERVED_ID"], id);
    assert.equal(C.checkPack(claim(id), { builtIn: true }).pack !== null, C.BUILT_IN.includes(id), id);
  }
});

test("pinned references: exact, and scoped where a key means something else in each game", () => {
  const pin = { ref: "hb-harbor-lab:weapon:tide-hook", release: C.releaseId("a", Rulesets.DEFAULT, C.packDigest(load("weapon"))), digest: C.packDigest(load("weapon")) };
  assert.deepEqual(C.parsePin(pin), pin);
  assert.equal(C.formatPin(reversed(pin)), C.formatPin(pin));
  const custom = game => ({ ref: "custom:weapon:moon-blade", game });
  assert.notEqual(C.formatPin(custom("main")), C.formatPin(custom("g-abcdefghij")), "the same key in two games is two things");
  assert.deepEqual(C.parsePin({ ref: "campaign:creature:bat", campaign: "test-keep" }), { ref: "campaign:monster:bat", campaign: "test-keep" });
  for (const bad of [null, "hb-harbor-lab:weapon:tide-hook", { ref: pin.ref }, { ...pin, digest: undefined }, { ...pin, release: "rel_1" }, { ...pin, digest: "sha256:AB" }, { ...pin, game: "main" }, { ...pin, note: 1 },
    { ref: "custom:weapon:moon-blade" }, { ...custom("main"), campaign: "x" }, custom("../main"), { ref: "campaign:item:key", game: "main" }, { ...custom("main"), release: pin.release }]) {
    assert.equal(C.parsePin(bad), null, JSON.stringify(bad)); assert.throws(() => C.formatPin(bad), TypeError);
  }
});

test("canonical JSON: one text for every accepted value", () => {
  for (const [value, text] of [
    [null, "null"], [true, "true"], ["", '""'], [[], "[]"], [{}, "{}"],
    [{ b: 1, a: [3, 1, 2], "": 0 }, '{"":0,"a":[3,1,2],"b":1}'],
    [{ 10: "a", 9: "b" }, '{"10":"a","9":"b"}'], // as text, not in the order JavaScript keeps number-like keys
    [{ "\ue000": 1, "\u{1f3ee}": 2 }, '{"\u{1f3ee}":2,"\ue000":1}'], // by UTF-16 code unit, not by code point
    [-0, "0"], [1.0, "1"], [0.1 + 0.2, "0.30000000000000004"], [1e-7, "1e-7"], [5e-324, "5e-324"], [2 ** 53 - 1, "9007199254740991"], [-(2 ** 53 - 1), "-9007199254740991"],
    ["\u2028\u0000\u001f\u007f\"\\/\n", '"\u2028\\u0000\\u001f\u007f\\"\\\\/\\n"'],
    [{ toJSON: "x", hasOwnProperty: 1 }, '{"hasOwnProperty":1,"toJSON":"x"}'],
  ]) {
    assert.equal(C.canonicalJson(value), text);
    assert.equal(C.canonicalJson(JSON.parse(text)), text, "and it reads back to the same text");
  }
  assert.notEqual(C.canonicalJson("\u00e9"), C.canonicalJson("e\u0301"), "text is not Unicode-normalised");
  for (const bad of [2 ** 53, -(2 ** 53), 1e300, Infinity, NaN, "\ud800", "\udc00\ud800", { "\ud800": 1 }, undefined, [,], () => 1, 1n, Symbol("x"), new Date(0), new Map(), JSON.parse('{"__proto__":1}')])
    assert.throws(() => C.canonicalJson(bad), e => e instanceof TypeError && Object.hasOwn(C.CODES, e.code) && typeof e.path === "string", String(bad && typeof bad));
});

test("the digest: the same for the same content, however it was written, moved or named", () => {
  // Fixed values: a change here means every release made before it gets another digest.
  assert.deepEqual(Object.fromEntries(GOOD.map(n => [n, C.packDigest(load(n))])), DIGESTS);
  for (const name of GOOD) {
    const input = load(name), digest = C.packDigest(input), pack = ok(input);
    assert.match(digest, /^sha256:[0-9a-f]{64}$/);
    for (const same of [pack, reversed(input), JSON.parse(JSON.stringify(pack, null, 2)), JSON.parse(C.canonicalJson(pack)),
      { ...input, entries: [...input.entries].reverse(), dependencies: [...(input.dependencies || [])].reverse() },
      { ...input, ruleset: Rulesets.get(Rulesets.DEFAULT).databaseId }, { ...input, uploadedAt: "2026-12-28", exportedAt: "x", importedAt: "y", file: "C:\\packs\\a.json" }])
      assert.equal(C.packDigest(same), digest, name);
  }
  const map = load("map"), moved = load("map"); moved.assets[0].file = "assets/pier.webp";
  assert.equal(C.packDigest(moved), C.packDigest(map)); assert.equal(ok(moved).assets[0].file, "assets/pier.webp", "kept in the copy");
  // and another for anything that is part of the content
  const differs = (name, at, next) => { const v = load(name); change(v, at, next); assert.notEqual(C.packDigest(v), C.packDigest(load(name)), at); };
  differs("weapon", "/packVersion", "1.0.1"); differs("weapon", "/entries/0/data/weight", 3); differs("weapon", "/entries/0/shelf", 1); differs("weapon", "/license/attribution", "Another");
  differs("map", "/assets/0/digest", "sha256:" + "0".repeat(64)); differs("map", "/entries/0/data/grid/offset", [0, -0.5]); differs("collection", "/dependencies/0/versions", ["1.0.0"]);
  const zero = load("weapon"), minus = load("weapon"); zero.entries[0].data.weight = 0; minus.entries[0].data.weight = -0;
  assert.equal(C.packDigest(zero), C.packDigest(minus)); assert.ok(Object.is(ok(minus).entries[0].data.weight, 0));
  assert.throws(() => C.packDigest({}), TypeError);
});

test("a release: two creators with one source id stay apart, and the same content is the same release", () => {
  const digest = C.packDigest(load("weapon")), id = (key, rules = Rulesets.DEFAULT) => C.releaseId(key, rules, digest);
  assert.match(id("creator-one"), /^rel_[0-9a-f]{32}$/);
  assert.equal(id("creator-one"), id("creator-one", "dnd-5e-2014"));
  assert.notEqual(id("creator-one"), id("creator-two"));
  for (const bad of [["", Rulesets.DEFAULT, digest], [5, Rulesets.DEFAULT, digest], ["a", "5e-2024", digest], ["a", Rulesets.DEFAULT, "sha256:1"]]) assert.throws(() => C.releaseId(...bad), TypeError);
});

test("sharing: only a stated permission counts", () => {
  for (const [license, may] of [[{ redistribution: "allowed" }, true], [{ redistribution: "with-attribution", attribution: "By me" }, true], [{ redistribution: "with-attribution" }, false],
    [{ redistribution: "with-attribution", attribution: " " }, false], [{ redistribution: "not-allowed" }, false], [{ redistribution: "unknown" }, false], [{ id: "CC0-1.0" }, false], [undefined, false], ["allowed", false]])
    assert.equal(C.mayRedistribute(license), may, JSON.stringify(license));
  const p = load("map"); delete p.assets[0].license;
  const r = C.checkPack(p);
  assert.deepEqual(r.findings.map(f => [f.code, f.path]), [["LICENSE_UNKNOWN", "/assets/0/license"]]);
  assert.deepEqual(r.pack.assets[0].license, { redistribution: "unknown" }, "a file does not take over the pack's license");
});

test("unknown fields are kept and named, at every level", () => {
  const p = load("collection"), spots = ["/note", "/source/note", "/license/note", "/dependencies/0/note", "/entries/0/note"];
  for (const at of spots) change(p, at, { a: [1, "<b>kept</b>"] });
  const { pack, findings } = C.checkPack(p);
  assert.deepEqual(findings.map(f => [f.severity, f.code, C.filePath(f)]).sort(), spots.map(s => ["warning", "UNKNOWN_FIELD", s]).sort());
  assert.equal(JSON.stringify(pack).split("<b>kept</b>").length - 1, spots.length);
  assert.deepEqual(C.checkPack(pack).pack, pack);
});

test("validators: findings joined under their entry, on copies, and a faulty one is contained", () => {
  const input = load("collection"), before = JSON.stringify(input), seen = [];
  const r = C.checkPack(input, { validators: { item(e) { seen.push(structuredClone(e)); e.data.charges = 99; e.name = "changed"; return [{ severity: "error", code: "TOO_MANY", path: "/data/charges", message: "m".repeat(900), secret: 1 }]; },
    handout: () => [{ severity: "warning", code: "PLAIN", path: "", message: "Fine." }] } });
  assert.deepEqual(seen, [{ key: "hb-pier-nights:item:signal-lens", kind: "item", id: "signal-lens", name: "Signal Lens", ruleset: Rulesets.DEFAULT, dmOnly: false, data: input.entries[0].data }]);
  assert.equal(r.pack, null); assert.equal(JSON.stringify(input), before);
  assert.deepEqual(r.findings, [{ severity: "error", code: "TOO_MANY", path: "/data/charges", message: "m".repeat(300), index: 0, entry: "hb-pier-nights:item:signal-lens" },
    { severity: "warning", code: "PLAIN", path: "", message: "Fine.", index: 1, entry: "hb-pier-nights:handout:harbor-notice" }]);
  assert.equal(C.filePath(r.findings[0]), "/entries/0/data/charges");
  assert.equal(ok(input, { validators: { item: e => { e.data.charges = 99; return []; } } }).entries.at(-1).data.charges, 3);
  for (const answer of [undefined, null, "no", {}, [1], [{ severity: "fatal", code: "X1", path: "", message: "" }], [{ severity: "error", code: "x", path: "", message: "" }], [{ severity: "error", code: "XX", path: "data", message: "" }], Promise.resolve([])])
    assert.deepEqual(codes(C.checkPack(input, { validators: { item: () => answer } })), ["VALIDATOR_FAILED"]);
  assert.throws(() => C.checkPack(input, { validators: { creature: () => [] } }), TypeError);
  assert.throws(() => C.checkPack(input, { validators: { item: 1 } }), TypeError);
});

test("hostile input: refused, bounded and quick, and never an exception", () => {
  const started = Date.now(), put = data => { const p = load("weapon"); p.entries[0].data = data; return C.checkPack(p); };
  const refused = (r, code) => { assert.equal(r.pack, null); assert.ok(codes(r).includes(code), code + " in " + codes(r).slice(0, 5)); assert.ok(r.findings.length <= 2 * (C.LIMITS.findings + 1)); r.findings.forEach(shape); };
  refused(put(JSON.parse('{"a":'.repeat(5000) + "1" + "}".repeat(5000))), "TOO_DEEP");
  const loop = {}; loop.self = loop; refused(put(loop), "TOO_DEEP");
  const wide = {}; for (let i = 0; i < 400; i++) wide["k" + i] = wide; refused(put(wide), "TOO_DEEP");
  refused(put({ a: new Array(1e8) }), "TOO_LARGE"); refused(put({ a: [,1] }), "UNSAFE_VALUE");
  refused(put({ a: Array.from({ length: 20 }, () => new Array(2000).fill(0)) }), "TOO_LARGE");
  refused(put({ a: "x".repeat(16001) }), "TOO_LARGE");
  refused(put(Object.fromEntries(Array.from({ length: 501 }, (_, i) => ["k" + i, 1]))), "TOO_LARGE");
  refused(put(JSON.parse('{"a":{"__proto__":{"isAdmin":true},"prototype":1}}')), "UNSAFE_KEY");
  assert.equal({}.isAdmin, undefined);
  const row = { kind: "item", id: "x", name: "x", data: { a: Array.from({ length: 100 }, () => "y".repeat(16000)) } };
  refused(C.checkPack({ ...load("weapon"), entries: Array.from({ length: 50 }, (_, i) => ({ ...row, id: "x" + i })) }), "TOO_LARGE");
  refused(C.checkPack({ ...load("weapon"), entries: new Array(2001).fill(row) }), "TOO_LARGE");
  refused(C.checkPack({ ...load("weapon"), entries: [, row] }), "UNSAFE_VALUE");
  refused(C.checkPack({ ...load("weapon"), entries: new Array(2000).fill(row) }), "DUPLICATE_ENTRY");
  assert.ok(Date.now() - started < 20000);
  // every field of every example, replaced with a value of every wrong type
  const junk = [null, undefined, 0, -1, 1.5, NaN, true, "", " ", "x", "__proto__", "constructor", "\ud800", "a\u0000b", [], [null], [[]], {}, { id: {} }, new Date(0), () => 1, 1n, Symbol("s")];
  const places = (v, at = "") => v && typeof v === "object" ? [...(at ? [at] : []), ...Object.keys(v).flatMap(k => places(v[k], at + "/" + k))] : [at];
  for (const name of GOOD) for (const at of places(load(name))) for (const bad of junk) {
    const v = load(name); change(v, at, bad);
    const r = C.checkPack(v); r.findings.forEach(shape);
    assert.equal(r.pack === null, r.findings.some(f => f.severity === "error"));
    if (r.pack) { assert.deepEqual(C.checkPack(r.pack).pack, r.pack); assert.equal(C.packDigest(r.pack), C.packDigest(v)); }
  }
  for (const bad of [...junk, "text"]) { const r = C.checkPack(bad); assert.equal(r.pack, null); assert.deepEqual(codes(r), ["FORMAT_UNSUPPORTED"]); }
});

test("a page can check a pack with the same code, without the digests", () => {
  const page = vm.createContext({ structuredClone });
  for (const f of ["rulesets.js", "content-contract.js"]) vm.runInContext(fs.readFileSync(path.join(APP, "engine", f), "utf8"), page, { filename: f });
  page.text = JSON.stringify(load("collection"));
  assert.equal(vm.runInContext("JSON.stringify(ContentContract.checkPack(JSON.parse(text)))", page), JSON.stringify(C.checkPack(load("collection"))));
  assert.throws(() => vm.runInContext("ContentContract.packDigest(JSON.parse(text))", page), /made on the server/);
});

// The guide's "Monsters": the profiles that grow with the party's level are carried whole.
test("the campaigns' own monsters fit in a pack with every level's numbers", () => {
  const folder = (form, dir) => fs.readdirSync(dir).filter(f => f.endsWith(".json")).map(f => ({ kind: "monster", id: f.slice(0, -5).toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    form, profile: JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) }));
  const winter = folder("levels", path.join(APP, "..", "campaigns", "winter-wonderland", "content", "monster-profiles")), halloween = folder("formula", path.join(APP, "monster-profiles"));
  assert.equal(winter.length, 23); assert.equal(halloween.length, 20);
  for (const [id, list] of [["winter-wonderland", winter], ["halloween-haunted-mansion", halloween]]) {
    const pack = { format: C.FORMAT, schemaVersion: C.SCHEMA_VERSION, source: { id }, packVersion: "1.0.0", ruleset: Rulesets.DEFAULT, license: { redistribution: "allowed" }, dependencies: [], assets: [],
      entries: list.map(({ kind, id, form, profile }) => ({ kind, id, name: profile.name, dmOnly: true, data: { form, profile } })) };
    const out = ok(JSON.parse(JSON.stringify(pack)), { builtIn: true, validators: { monster: e => (e.data.form === "levels" && !CreatureProfiles.check(e.data.profile, () => {})
      ? [{ severity: "error", code: "BAD_VALUE", path: "/data/profile", message: "no profile" }] : []) } });
    assert.deepEqual(out.entries.map(e => e.data.profile), [...list].sort((a, b) => (a.id < b.id ? -1 : 1)).map(x => x.profile));
  }
});
