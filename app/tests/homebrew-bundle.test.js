// Run from repository root: node --test app/tests/homebrew-bundle.test.js
// Collections and rooms in one ZIP (engine/homebrew-bundle.js, docs/workshop.md "One file with everything"): made on one server, taken in on
// another that has none of it. A collection stays the same one, what may not be passed on stays out, and nothing in a ZIP is believed.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const Bundle = require("../engine/homebrew-bundle.js");
const Check = require("../engine/import-check.js");
const Contract = require("../engine/content-contract.js");
const Package = require("../engine/campaign-package.js");
const UI = require("../client/workshop.js");
const { apiFixture } = require("./api-test-kit.js");

const LICENSE = { id: "CC-BY-4.0", redistribution: "with-attribution", attribution: "Made by Harbor Lab" };
const packOf = (id, entries, more = {}) => ({ format: "diabolic-vtt-homebrew", schemaVersion: 1, source: { id, author: "Harbor Lab" }, packVersion: "1.0.0", ruleset: "5e-2014", license: LICENSE, entries, ...more });
const lens = (more = {}) => ({ kind: "item", id: "signal-lens", name: "Signal Lens", data: { weight: 1, text: "Flash a signal.", ...more } });
const TOOLS = packOf("harbor-tools", [lens()], { exportedAt: "2026-01-02T03:04:05Z", file: "C:\\Users\\Somebody\\tools.json" });
const KIT = packOf("harbor-kit", [{ kind: "item", id: "kit", name: "Lamp kit", data: { text: "A box.", contents: [{ id: "hb-harbor-tools:item:signal-lens", quantity: 1 }, { id: "srd-5-1:item:torch", quantity: 2 }] } }, { kind: "item", id: "trap", name: "Trap plan", dmOnly: true, data: { text: "Under the pier." } }],
  { dependencies: [{ source: "harbor-tools", versions: ["1.0.0"] }, { source: "srd-5-1", versions: ["5.1-1"] }] });
const json = v => Buffer.from(JSON.stringify(v));
const partOf = (pack, needs = []) => ({ pack: Contract.checkPack(pack).pack, digest: Contract.packDigest(pack), needs });
const digest = pack => Contract.packDigest(Contract.checkPack(pack).pack);
const filesOf = zip => new Map(Package.readZip(zip).map(f => [f.name.replace(/^homebrew\//, ""), f.data]));
const again = files => Package.zip([...files].map(([name, data]) => ({ name, data })), { top: "homebrew" });

test("a ZIP names its parts in order, each is the file it would be alone, and nothing says where it lay before", () => {
  const app = { source: "srd-5-1", version: "5.1-1", digest: "sha256:" + "a".repeat(64), withApp: true }, need = { source: "harbor-tools", version: "1.0.0", digest: digest(TOOLS), withApp: false };
  const zip = Bundle.pack({ collections: [partOf(TOOLS), partOf(KIT, [need, app])] }), seen = Check.look(zip);
  assert.deepEqual([seen.state, seen.family, seen.findings], ["opened", "bundle-zip", []]); assert.deepEqual(seen.parts.map(p => [p.n, p.as, p.name, p.version, p.digest]), [[0, "collection", "harbor-tools", "1.0.0", digest(TOOLS)], [1, "collection", "harbor-kit", "1.0.0", digest(KIT)]]);
  assert.deepEqual(seen.parts[1].needs, [need, app]);
  const part = Bundle.part(zip, 0); assert.equal(part.rooms, false); assert.equal(digest(JSON.parse(part.data)), digest(TOOLS)); assert.deepEqual(zip, Bundle.pack({ collections: [partOf(TOOLS), partOf(KIT, [need, app])] }));
  for (const [name, data] of filesOf(zip)) assert.doesNotMatch(data.toString(), /Somebody|exportedAt/, name);
  const alone = Check.look(Bundle.pack({ collections: [partOf(KIT, [need, app])] })); assert.deepEqual(alone.findings.map(f => f.code), ["NEEDS_MORE"]);
});

test("nothing in a ZIP is believed: a changed, missing or unknown part is named, and the good ones stay", () => {
  const files = filesOf(Bundle.pack({ collections: [partOf(TOOLS), partOf(KIT)] })), list = JSON.parse(files.get("homebrew.json")), first = list.parts[0].file;
  const look = change => { const f = new Map(files), l = structuredClone(list); change(f, l); if (f.has("homebrew.json")) f.set("homebrew.json", json(l)); const zip = again(f); return { ...Check.look(zip), zip }; };
  const changed = look(f => f.set(first, Buffer.from(String(f.get(first)).replace("Flash", "Flush")))); assert.match(changed.parts[0].fault, /changed or damaged/); assert.equal(changed.parts[1].fault, undefined); assert.equal(Bundle.part(changed.zip, 0), null); assert.ok(Bundle.part(changed.zip, 1));
  assert.match(look(f => f.delete(first)).parts[0].fault, /not in the ZIP/);
  for (const [as, file] of [["collection", "../x.json"], ["collection", "rooms.zip"], ["maps", first], ["heroes", "heroes.zip"], ["constructor", "x"]]) { const r = look((f, l) => { Object.assign(l.parts[0], { as, file }); }); assert.match(r.parts[0].fault, /does not know/); assert.equal(Bundle.part(r.zip, 0), null); }
  assert.deepEqual(look((f, l) => { l.schemaVersion = 2; }).findings.map(f => f.code), ["SCHEMA_TOO_NEW"]); assert.equal(Bundle.part(look((f, l) => { l.schemaVersion = 2; }).zip, 0), null);
  for (const parts of [null, [], [5], Array(101).fill({})]) { const r = look((f, l) => { l.parts = parts; }); assert.deepEqual([r.state, r.findings.map(f => f.code)], ["inspected", ["BAD_BUNDLE"]]); }
  const odd = look((f, l) => { Object.assign(l.parts[0], { id: "<img src=x>", version: 7, needs: "x", rooms: [5, "<b>"], digest: "x" }); }); assert.deepEqual([odd.parts[0].name, odd.parts[0].version, odd.parts[0].digest, odd.parts[0].needs], ["img src=x", "", null, []]);
  assert.equal(look(f => f.delete("homebrew.json")).findings[0].code, "FORMAT_UNSUPPORTED"); for (const n of [-1, 2, 0.5, "0", undefined]) assert.equal(Bundle.part(again(files), n), null);
});

async function table(t, env = {}) {
  const f = await apiFixture(t, { env: { WORKSHOP: "1", WORKSHOP_STORE: "1", ...env } }), dm = await f.screen("dm", "Test DM"), player = await f.screen("player", "Brin"), as = { "x-connection": dm.id }, saved = [];
  const c = UI.controller({ fetch: (u, o) => fetch(f.base + u, o), headers: () => as, confirm: () => true, wait: ms => new Promise(r => setTimeout(r, ms)), newKey: () => crypto.randomUUID(), save: (blob, name) => saved.push({ blob, name }), render() {} });
  const did = async p => assert.equal(await p, true, c.message); await did(c.refresh());
  const send = (bytes, name) => did(c.send(Object.assign(new Blob([bytes]), { name }))), add = async pack => { await send(json(pack), "a.json"); await did(c.install()); };
  const options = async role => (await (await fetch(f.base + "/api/rules-catalog?text=1&kind=item&role=" + role, { headers: { "x-connection": role === "dm" ? dm.id : player.id } })).json()).options.filter(o => o.source === "homebrew").map(o => o.name).sort();
  return { f, dm, player, as, c, did, send, add, saved, options };
}

test("collections with what they need and a room go to a server that has none of it, and are the same ones there", { timeout: 180000 }, async t => {
  const a = await table(t), PICTURE = fs.readFileSync(path.join(__dirname, "../client/map-kits/expedition-kit/1.0.0/sea-bed.png")), room = require("../engine/homebrew-rooms.js").packMaps([{ name: "Old mill", ext: "png", picture: PICTURE, configuration: null }]);
  await a.add(TOOLS); await a.add(KIT); await a.add(packOf("quiet", [lens()], { license: undefined })); await a.send(room, "rooms.zip"); await a.did(a.c.install());
  await a.did(a.c.readOwn()); const [kit, tools, quiet] = ["harbor-kit", "harbor-tools", "quiet"].map(id => a.c.collections.find(x => x.id === id));
  assert.deepEqual([kit.needs, kit.entries, kit.dmOnly, kit.held, tools.held], [["harbor-tools 1.0.0"], 2, 1, null, null]); assert.match(quiet.held, /quiet 1\.0\.0 does not say/);
  const page = UI.HTML(a.c); assert.match(page, /disabled> <b>quiet 1\.0\.0/); assert.match(page, /harbor-kit 1\.0\.0<\/b><\/label> <small>2 entries, 1 for the DM only, brings harbor-tools 1\.0\.0/);
  const ask = (body, as = a.as) => a.f.post("/api/v1/workshop/export", body, as).then(async r => [r.status, ((await r.json().catch(() => ({}))).error || {}).code]);
  assert.deepEqual([await ask({ collections: [quiet.releaseId] }), await ask({ collections: ["rel_" + "0".repeat(32)] }), await ask({}), await ask({ collections: "x" }), await ask({ maps: ["/content/x.png"] }), await ask({ collections: [kit.releaseId] }, { "x-connection": a.player.id })],
    [[409, "NOT_SHAREABLE"], [404, "NOT_FOUND"], [400, "BAD_REQUEST"], [400, "BAD_REQUEST"], [404, "NOT_FOUND"], [403, "DM_REQUIRED"]]);
  await a.did(a.c.save({ collections: [kit.releaseId], maps: a.c.rooms.map(r => r.id) })); assert.match(a.c.message, /1 collection and 1 room saved as homebrew\.zip/);

  const b = await table(t); await b.send(a.saved[0].blob, "homebrew.zip");
  assert.equal(b.c.file, null); assert.deepEqual(b.c.bundle.parts.map(p => [p.as, p.name]), [["collection", "harbor-tools"], ["collection", "harbor-kit"], ["maps", "rooms.zip"]]); assert.deepEqual(b.c.sources, []); assert.deepEqual(b.c.bundle.findings, []);
  const app = b.c.bundle.parts[1].needs.find(n => n.withApp); assert.deepEqual([app.source, app.version], ["srd-5-1", require("../engine/built-in-packs.js").COLLECTIONS["srd-5-1"].version], "the one it was made with, which holds all of the 5.1-1 it asks for");
  await b.did(b.c.part(1)); assert.equal(b.c.file.preview.usable, false, "it needs the other one first"); assert.equal(b.c.sources.length, 0);
  for (const n of [0, 1, 2]) { await b.did(b.c.part(n)); assert.equal(b.c.file.preview.usable, true, JSON.stringify(b.c.file.findings)); await b.did(b.c.install()); assert.equal(b.c.file, null); }
  assert.equal((UI.HTML(b.c).match(/· (installed|done)</g) || []).length, 3);
  const digests = c => c.sources.flatMap(s => s.releases.map(r => [s.sourceId, r.digest])).filter(([id]) => id !== "quiet").sort(); assert.deepEqual(digests(b.c), digests(a.c));
  // nobody plays with it until the DM says so; then a player sees all but what is the DM's
  assert.deepEqual(await b.options("dm"), []); assert.ok(b.c.sources.every(s => b.c.picked[s.sourceKey] === s.releases[0].releaseId), "what was just installed is chosen, all of it"); await b.did(b.c.use());
  assert.deepEqual([await b.options("dm"), await b.options("player")], [["Lamp kit", "Signal Lens", "Trap plan"], ["Lamp kit", "Signal Lens"]]);
  await b.did(b.c.readOwn()); assert.deepEqual(b.c.rooms.map(r => r.name), ["Old mill"]);
  // sent on from there it is the same again
  await b.did(b.c.save({ collections: [b.c.collections.find(x => x.id === "harbor-kit").releaseId] })); assert.deepEqual(Bundle.look(Buffer.from(await b.saved[0].blob.arrayBuffer())).parts.map(p => p.digest), [digest(TOOLS), digest(KIT)]);
});

test("the parts of a ZIP are the DM's to open, once for each key; a server that installs nothing shows them", { timeout: 120000 }, async t => {
  const { f, player, as, c, did, send } = await table(t, { WORKSHOP_STORE: "" }); await send(Bundle.pack({ collections: [partOf(TOOLS)] }), "homebrew.zip");
  const at = "/api/v1/workshop/imports/" + c.bundle.id, ask = async (body, more = {}) => { const r = await f.post(at + "/parts", body, { ...as, "idempotency-key": "k-12345678", ...more }), j = await r.json(); return [r.status, j.id || j.error.code]; };
  assert.deepEqual([await ask({ part: 0 }, { "x-connection": player.id }), await ask({ part: 5 }), await ask({ part: 0 }, { "idempotency-key": "x" })], [[403, "DM_REQUIRED"], [409, "BAD_PART"], [400, "KEY_REQUIRED"]]);
  const first = await ask({ part: 0 }); assert.equal(first[0], 201); assert.deepEqual(await ask({ part: 0 }), first); assert.equal((await f.post("/api/v1/workshop/imports/" + first[1] + "/parts", { part: 0 }, { ...as, "idempotency-key": "k-87654321" })).status, 409);
  await did(c.part(0)); assert.deepEqual(c.entries.map(e => e.name), ["Signal Lens"]); assert.doesNotMatch(UI.HTML(c), /data-w="install"/); assert.deepEqual(await (await fetch(f.base + "/api/v1/workshop/export", { headers: as })).json(), { collections: [] });
  await did(c.closeBundle()); assert.equal((await fetch(f.base + at, { headers: as })).status, 404); assert.equal(c.bundle, null);
});
