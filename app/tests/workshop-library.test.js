// Run from repository root: node --test app/tests/workshop-library.test.js
// Installing items and spells (engine/workshop-library.js, docs/workshop.md) into the server's database: exactly what the DM approved and
// once, whatever is repeated or breaks off; a new version beside the old one; which versions a game uses. No saved game, hero, map or
// campaign file changes, and without WORKSHOP_STORE=1 there is no database at all.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const Contract = require("../engine/content-contract.js");
const Library = require("../engine/workshop-library.js");
const Staging = require("../engine/import-staging.js");
const { StorageError } = require("../storage/contract.js");
const Client = require("../storage/sqlite/client.js");
const { folder, installed: madeDatabase, raw } = require("./storage/storage-kit.js");
const { game, until } = require("./auth-kit.js");

const LICENSE = { id: "CC0-1.0", redistribution: "allowed" };
const packOf = (version, entries, more = {}) => ({ format: "diabolic-vtt-homebrew", schemaVersion: 1, source: { id: "harbor-lab", author: "Harbor Lab" }, packVersion: version, ruleset: "5e-2014", license: LICENSE, entries, ...more });
const item = (id, data = {}) => ({ kind: "item", id, name: id, data: { text: "x", ...data } });
const CALL = { kind: "spell", id: "lantern-call", name: "Lantern Call", data: { level: 1, text: "A lamp flares." } };
const refusal = (status, code) => e => { if (!(e instanceof Library.LibraryError || e instanceof Staging.ImportError) || e.status !== status || e.code !== code) throw e; return true; };
const key = () => crypto.randomUUID();
const DM = { gameId: "g-a", role: "dm", name: "DM" };

// a library on a real database, and a waiting room in front of it
async function shelf(t, { open } = {}) {
  const s = { dir: folder(t), warned: [] };
  s.start = () => { s.library = Library.create({ dataDir: s.dir, warn: m => s.warned.push(m), ...(open ? { open: () => open(s) } : {}) }); return s.library; };
  s.start(); t.after(() => s.library.close());
  s.room = Staging.create({ dir: path.join(s.dir, "imports"), current: () => ({ game: "g-a", generation: 0 }), known: () => ["srd-5-1:item:torch"], compare: p => s.library.context(p) });
  s.check = async pack => { const file = Buffer.from(JSON.stringify(pack)), j = s.room.start(DM, { purpose: "content", fileName: "a.json", declaredBytes: file.length }, key()); s.room.receive(DM, j.id, file); await until("checked", () => s.room.idle()); return s.room.get(DM, j.id); };
  s.plan = j => s.room.plan(DM, j.id, j.preview.digest, s.room.tag(DM, j.id));
  s.install = async (pack, k = key()) => s.library.install(s.plan(await s.check(pack)), k);
  s.count = async table => { await s.library.close(); const file = path.join(s.dir, "db", "generations", fs.readdirSync(path.join(s.dir, "db", "generations")).find(n => !n.startsWith(".")), "diabolic.sqlite"); const n = raw(file, db => db.prepare("SELECT count(*) AS n FROM " + table).get().n); s.start(); return n; };
  return s;
}

test("what was approved is installed once: a repeat, a lost answer and a second import of the same file change nothing", async t => {
  const s = await shelf(t), j = await s.check(packOf("1.0.0", [item("lens"), item("kit", { pack: true, contents: [{ id: "hb-harbor-lab:item:lens", quantity: 1 }, { id: "srd-5-1:item:torch", quantity: 2 }] }), CALL]));
  assert.deepEqual([j.findings, j.preview.usable, j.preview.against, j.preview.summary.new], [[], true, null, 3]);
  const plan = s.plan(j), k = key(), first = await s.library.install(plan, k);
  assert.deepEqual([first.status, first.digest], ["published", j.preview.digest]);
  assert.deepEqual(await s.library.install(plan, k), first, "the same request again has the same answer");
  assert.equal((await s.library.install(plan, key())).status, "unchanged");
  assert.deepEqual(await Promise.all([1, 2, 3].map(async () => (await s.library.install(plan, key())).releaseId)), Array(3).fill(first.releaseId));
  const again = await s.check(packOf("1.0.0", [CALL, item("lens"), item("kit", { pack: true, contents: [{ id: "hb-harbor-lab:item:lens", quantity: 1 }, { id: "srd-5-1:item:torch", quantity: 2 }] })]));
  assert.deepEqual([again.preview.summary.unchanged, again.preview.digest, again.preview.against.releaseId], [3, first.digest, first.releaseId]);
  assert.deepEqual([await s.count("releases"), await s.count("definitions"), await s.count("definition_edges"), await s.count("game_releases")], [1, 3, 1, 0], "installing gives it to no game");
  assert.deepEqual(s.warned, []);
});

test("a new version shows what changed, is kept beside the old one, and needs a version label of its own", async t => {
  const s = await shelf(t), one = await s.install(packOf("1.0.0", [item("lens", { weight: 1 }), item("bell")]));
  const j = await s.check(packOf("1.1.0", [item("lens", { weight: 2 }), item("rope")]));
  assert.deepEqual([j.preview.summary.changed, j.preview.summary.new, j.preview.absent, j.preview.against.version], [1, 1, ["item:bell"], "1.0.0"]);
  assert.deepEqual(s.room.entries(DM, j.id).entries[0].changes, [{ path: "/data/weight", before: 1, after: 2 }]);
  const two = await s.library.install(s.plan(j), key());
  assert.equal(two.sourceKey, one.sourceKey);
  await assert.rejects(s.install(packOf("1.1.0", [item("lens", { weight: 9 })])), e => refusal(422, "INSTALL_REFUSED")(e) && e.detail[0].code === "VERSION_REUSED");
  const [source] = await s.library.sources({ ruleset: "5e-2014", gameId: "g-a" });
  assert.deepEqual([source.sourceId, source.creator, source.inGame, source.releases.map(r => r.version)], ["harbor-lab", "Harbor Lab", null, ["1.1.0", "1.0.0"]]);
});

test("an approval is for what was seen: another digest, a changed choice, a file with errors or a version installed meanwhile is refused", async t => {
  const s = await shelf(t), a = await s.check(packOf("1.0.0", [item("lens"), item("bell")])), b = await s.check(packOf("2.0.0", [item("lens", { weight: 3 })])), tag = s.room.tag(DM, a.id);
  assert.throws(() => s.room.plan(DM, a.id, b.preview.digest, tag), refusal(409, "PLAN_STALE"));
  assert.throws(() => s.room.plan(DM, a.id, a.preview.digest), refusal(428, "REVISION_REQUIRED"));
  s.room.remap(DM, a.id, { select: ["item:lens"] }, tag); await until("checked", () => s.room.idle());
  assert.throws(() => s.room.plan(DM, a.id, a.preview.digest, tag), refusal(412, "REVISION_CHANGED"));
  assert.throws(() => s.room.plan(DM, a.id, a.preview.digest, s.room.tag(DM, a.id)), refusal(409, "PLAN_STALE"));
  const bad = await s.check(packOf("1", [item("x", { weight: -1 })])); assert.throws(() => s.plan(bad), refusal(409, "NOT_USABLE"));
  const plan = s.plan(b);
  await assert.rejects(s.library.install({ ...plan, pack: { ...plan.pack, packVersion: "2.0.1" } }, key()), refusal(409, "PLAN_STALE"));
  await assert.rejects(s.library.install(plan, "short"), refusal(400, "KEY_REQUIRED"));
  await s.library.install(s.plan(s.room.get(DM, a.id)), key());
  await assert.rejects(s.library.install(plan, key()), refusal(409, "PLAN_STALE"), "it was compared with nothing, and now there is a version");
  assert.deepEqual([await s.count("releases"), await s.count("definitions")], [1, 1], "only the chosen entry");
});

test("the same collection id from another author is another collection, and no new version of the first", async t => {
  const s = await shelf(t), a = await s.install(packOf("1.0.0", [item("lens")]));
  const j = await s.check(packOf("1.0.0", [item("lens", { weight: 50 })], { source: { id: "harbor-lab", author: "Somebody Else" } }));
  assert.deepEqual([j.preview.against, j.preview.summary.new], [null, 1]);
  const b = await s.library.install(s.plan(j), key()); assert.notEqual(b.sourceKey, a.sourceKey);
  const at = await s.library.game("g-a");
  await assert.rejects(s.library.use({ gameId: "g-a", releases: [a.releaseId, b.releaseId] }, at.tag, key()), e => refusal(422, "USE_REFUSED")(e) && e.detail[0].code === "KEY_CONFLICT");
  assert.equal((await s.library.use({ gameId: "g-a", releases: [a.releaseId, b.releaseId], choose: { "hb-harbor-lab:item:lens": b.releaseId } }, at.tag, key())).entries, 1);
});

test("a collection may build on another one that is installed, in a version it accepts", async t => {
  const s = await shelf(t), needs = versions => packOf("1", [item("chest", { pack: true, contents: [{ id: "hb-harbor-lab:item:lens", quantity: 1 }] })], { source: { id: "deep-lab", author: "Deep" }, dependencies: [{ source: "harbor-lab", versions }] });
  assert.equal((await s.check(needs("1.0.0"))).findings[0].code, "DEPENDENCY_MISSING");
  const base = await s.install(packOf("1.0.0", [item("lens")]));
  assert.equal((await s.check(needs("9"))).preview.usable, false);
  const top = await s.install(needs(["1.0.0"])), at = await s.library.game("g-a");
  assert.equal(await s.count("definition_edges"), 1);
  await assert.rejects(s.library.use({ gameId: "g-a", releases: [top.releaseId] }, at.tag, key()), e => e.detail[0].code === "DEPENDENCY_MISSING");
  assert.equal((await s.library.use({ gameId: "g-a", releases: [top.releaseId, base.releaseId] }, at.tag, key())).releases.length, 2);
});

test("each game uses its own versions; going back and taking out are the same step; a stale or repeated request does no harm", async t => {
  const s = await shelf(t), one = await s.install(packOf("1.0.0", [item("lens")])), two = await s.install(packOf("2.0.0", [item("lens", { weight: 2 }), item("bell")]));
  const a = await s.library.game("g-a"), b = await s.library.game("g-b"), k = key();
  assert.deepEqual([a.releases, a.entries], [[], 0]);
  const used = await s.library.use({ gameId: "g-a", releases: [two.releaseId] }, a.tag, k);
  assert.deepEqual([used.releases[0].version, used.entries], ["2.0.0", 2]);
  assert.deepEqual(await s.library.use({ gameId: "g-a", releases: [two.releaseId] }, a.tag, k), used, "the answer was lost and it is asked again");
  await s.library.use({ gameId: "g-b", releases: [one.releaseId] }, b.tag, key());
  await assert.rejects(s.library.use({ gameId: "g-a", releases: [] }, a.tag, key()), refusal(412, "REVISION_CHANGED"));
  await assert.rejects(s.library.use({ gameId: "g-a", releases: [] }, undefined, key()), refusal(428, "REVISION_REQUIRED"));
  for (const releases of [null, ["x"], [one.releaseId, 1], "all"]) await assert.rejects(s.library.use({ gameId: "g-a", releases }, used.tag, key()), refusal(400, "BAD_REQUEST"));
  await assert.rejects(s.library.use({ gameId: "g-a", releases: [one.releaseId, two.releaseId] }, used.tag, key()), e => e.detail[0].code === "COLLECTION_TWICE");
  const back = await s.library.use({ gameId: "g-a", releases: [one.releaseId] }, used.tag, key());
  assert.equal((await s.library.sources({ ruleset: "5e-2014", gameId: "g-a" }))[0].inGame, one.releaseId);
  assert.deepEqual((await s.library.use({ gameId: "g-a", releases: [] }, back.tag, key())).releases, []);
  assert.equal((await s.library.game("g-b")).releases[0].version, "1.0.0", "the other game is as it was");
});

// ----- when something breaks -----
test("the answer is lost at the commit: it says so, and the same request again ends with one version", async t => {
  let lose = false;
  const s = await shelf(t, { open: async s => { const real = await openReal(s.dir); return { health: () => real.health(), reopen: () => real.reopen(), close: () => real.close(),
    call: async (op, args) => { const out = await real.call(op, args); if (lose && op === "release.publish") { lose = false; throw new StorageError("COMMIT_UNCERTAIN"); } return out; } }; } });
  const plan = s.plan(await s.check(packOf("1.0.0", [item("lens")]))), k = key(); lose = true;
  await assert.rejects(s.library.install(plan, k), e => refusal(503, "OUTCOME_UNKNOWN")(e) && e.retryAfter > 0);
  assert.equal((await s.library.install(plan, k)).status, "published");
  assert.equal(await s.count("releases"), 1);
});
async function openReal(dir) {
  const Generations = require("../storage/sqlite/generations.js");
  if (Generations.inspect(dir).state === "uninitialised") await Generations.initialise(dir);
  return Client.open(dir);
}

test("a database that cannot be opened stops only what is installed: files can still be checked", async t => {
  const { dir } = await madeDatabase(t), held = await Client.open(dir); t.after(() => held.close());
  const s = await shelf(t, { open: () => Client.open(dir) }); // another server has it
  const j = await s.check(packOf("1.0.0", [item("lens")]));
  assert.deepEqual([j.state, j.preview.usable, j.findings.map(f => f.code)], ["ready", true, ["NOT_COMPARED"]]);
  assert.throws(() => s.plan(j), refusal(409, "NOT_COMPARED"));
  await assert.rejects(s.library.sources({ ruleset: "5e-2014", gameId: "g-a" }), refusal(503, "STORAGE_UNAVAILABLE"));
  assert.match(s.warned[0], /INSTALLATION_LOCKED|Another running server/);
});

test("the largest collection is installed without holding up the table for long", async t => {
  const s = await shelf(t), plan = s.plan(await s.check(packOf("1", Array.from({ length: 2000 }, (_, i) => item("n-" + i, { text: "word ".repeat(100), weight: 1 })))));
  let worst = 0, at = performance.now(); const beat = setInterval(() => { const n = performance.now(); worst = Math.max(worst, n - at - 5); at = n; }, 5);
  assert.equal((await s.library.install(plan, key())).status, "published"); clearInterval(beat);
  t.diagnostic("longest pause " + Math.round(worst) + " ms"); assert.ok(worst < 2000, worst + " ms");
});

// ----- on a running server -----
const W = "/api/v1/workshop";
function hashes(dir, out = {}, under = "") {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["workshop-imports", "db"].includes(e.name)) continue;
    if (e.isDirectory()) hashes(path.join(dir, e.name), out, under + e.name + "/"); else out[under + e.name] = crypto.createHash("sha256").update(fs.readFileSync(path.join(dir, e.name))).digest("hex");
  }
  return out;
}
const code = b => b && b.error && b.error.code;
for (const mode of ["trusted", "protected"]) test(mode + ": the DM installs a file and gives it to the game; it is there after a crash; players see none of it and nothing in play changes", async t => {
  const s = await game(t, { mode, env: { WORKSHOP: "1", WORKSHOP_STORE: "1" } }), locked = mode === "protected", cookie = locked ? await s.dmLogin() : undefined, ann = locked ? (await s.player(cookie, "Ann")).cookie : undefined;
  let dm = { cookie, headers: { "x-connection": (await s.screen(cookie, "role=dm&name=DM")).id } }; const player = { cookie: ann, headers: { "x-connection": (await s.screen(ann, "role=player&name=Ann")).id } };
  await s.act(cookie, { type: "sheet", sheet: s.sheet("hero-000001", "Marin") }, dm.headers["x-connection"]);
  await until("the hero is saved", () => fs.readdirSync(path.join(s.data, "saved-heroes")).some(f => f.endsWith(".json"))); // (its .tmp comes first)
  const before = [hashes(s.data), hashes(s.content)], send = (method, at, body, headers = {}, who = dm) => s.req(W + at, { ...who, method, headers: { ...who.headers, ...headers }, body });
  const file = Buffer.from(JSON.stringify(packOf("1.0.0", [item("lens"), CALL]))), [, made] = await send("POST", "/imports", { purpose: "content", fileName: "a.json", declaredBytes: file.length }, { "idempotency-key": key() });
  await fetch(s.base + W + "/imports/" + made.id + "/file", { method: "PUT", body: file, headers: { ...dm.headers, ...(cookie ? { cookie } : {}) } });
  const [job, tag] = await until("checked", async () => { const [, j, r] = await s.req(W + "/imports/" + made.id, dm); return j.state === "ready" && [j, r.headers.get("etag")]; });
  const at = "/imports/" + made.id + "/install", approve = { digest: job.preview.digest }, k = { "if-match": tag, "idempotency-key": key() };
  assert.deepEqual((await s.req(W + "/capabilities", dm))[1].operations, ["capabilities", "imports", "install", "sources", ...(locked ? ["share"] : [])]);
  assert.deepEqual([code((await send("POST", at, approve, k, player))[1]), code((await send("GET", "/sources", undefined, {}, player))[1])], ["DM_REQUIRED", "DM_REQUIRED"]);
  assert.deepEqual([(await send("POST", at, { digest: "sha256:0" }, k))[0], (await send("POST", at, "[]", k))[0], (await send("GET", at))[0]], [409, 400, 405]);
  const [status, done] = await send("POST", at, approve, k); assert.deepEqual([status, done.status], [201, "published"]);
  assert.deepEqual((await send("POST", at, approve, k))[1], done);
  assert.equal((await s.req(W + "/imports/" + made.id, dm))[1].installed.releaseId, done.releaseId);

  const id = (await s.req(W + "/capabilities", dm))[1].game, mine = "/games/" + id + "/sources";
  assert.equal((await send("GET", "/games/g-other/sources"))[0], 404);
  // it is in the game at once; the DM switches it off, and on again
  const [, has, first] = await send("GET", mine); assert.deepEqual([has.releases.map(x => x.releaseId), has.entries], [[done.releaseId], 2]);
  assert.equal((await send("PUT", mine, { releases: [] }, { "if-match": first.headers.get("etag"), "idempotency-key": key() }))[0], 200);
  const [, none, r] = await send("GET", mine); assert.deepEqual(none, { game: id, releases: [], entries: 0 });
  const [used, now] = await send("PUT", mine, { releases: [done.releaseId] }, { "if-match": r.headers.get("etag"), "idempotency-key": key() });
  assert.deepEqual([used, now.entries, now.releases[0].version], [200, 2, "1.0.0"]);
  assert.equal((await send("PUT", mine, { releases: [] }, { "if-match": r.headers.get("etag"), "idempotency-key": key() }))[0], 412);
  assert.deepEqual([hashes(s.data), hashes(s.content)], before);

  s.child.kill("SIGKILL"); await s.stop(); await s.start();
  dm = { cookie, headers: { "x-connection": (await s.screen(cookie, "role=dm&name=DM")).id } };
  const [, { sources }] = await send("GET", "/sources");
  assert.deepEqual([sources.length, sources[0].inGame, sources[0].releases.length], [1, done.releaseId, 1]);
});

test("with the Workshop alone there is no database, and a file of entries can be looked at but not installed", async t => {
  const s = await game(t, { mode: "trusted", env: { WORKSHOP: "1" } }), dm = { headers: { "x-connection": (await s.screen(null, "role=dm&name=DM")).id } };
  for (const [method, p] of [["GET", "/sources"], ["GET", "/games/main/sources"]]) assert.equal((await s.req(W + p, { ...dm, method }))[0], 404, p);
  const file = Buffer.from(JSON.stringify(packOf("1", [item("lens")]))), [, made] = await s.req(W + "/imports", { ...dm, method: "POST", headers: { ...dm.headers, "idempotency-key": key() }, body: { purpose: "content", fileName: "a.json", declaredBytes: file.length } });
  await fetch(s.base + W + "/imports/" + made.id + "/file", { method: "PUT", body: file, headers: dm.headers });
  const [job, tag] = await until("checked", async () => { const [, j, r] = await s.req(W + "/imports/" + made.id, dm); return j.state === "ready" && [j, r.headers.get("etag")]; });
  for (const id of [made.id, "imp_x"]) assert.equal((await s.req(W + "/imports/" + id + "/install", { method: "POST", headers: { ...dm.headers, "if-match": tag, "idempotency-key": key() }, body: { digest: job.preview.digest } }))[0], 404, id);
  assert.equal(fs.existsSync(path.join(s.data, "db")), false);
  const both = await game(t, { mode: "trusted", env: { WORKSHOP_STORE: "1" } });
  assert.equal(fs.existsSync(path.join(both.data, "db")), false, "nor with the second switch alone");
});

// ----- in play -----
// a DM's screen of a server that can install, with short ways to do it
async function table(t, more = {}) {
  const s = await game(t, { mode: "trusted", env: { WORKSHOP: "1", WORKSHOP_STORE: "1" }, ...more });
  s.join = async () => { s.dm = { headers: { "x-connection": (await s.screen(null, "role=dm&name=DM")).id } }; };
  await s.join();
  s.send = (method, at, body, headers = {}) => s.req(at, { method, body, headers: { ...s.dm.headers, ...headers } });
  s.install = async pack => {
    const file = Buffer.from(JSON.stringify(pack)), [, { id }] = await s.send("POST", W + "/imports", { purpose: "content", fileName: "a.json", declaredBytes: file.length }, { "idempotency-key": key() });
    await fetch(s.base + W + "/imports/" + id + "/file", { method: "PUT", body: file, headers: s.dm.headers });
    const [job, tag] = await until("checked", async () => { const [, j, r] = await s.req(W + "/imports/" + id, s.dm); return j.state === "ready" && [j, r.headers.get("etag")]; });
    const [status, done] = await s.send("POST", W + "/imports/" + id + "/install", { digest: job.preview.digest }, { "if-match": tag, "idempotency-key": key() });
    assert.equal(status, 201, JSON.stringify(done)); return done.releaseId;
  };
  s.uses = async (releases, more = {}) => {
    const at = W + "/games/" + (await s.req(W + "/capabilities", s.dm))[1].game + "/sources", [, , r] = await s.req(at, s.dm);
    return s.send("PUT", at, { releases, ...more }, { "if-match": r.headers.get("etag"), "idempotency-key": key() });
  };
  s.options = async (kind, role = "dm") => (await s.req("/api/rules-catalog?text=1&kind=" + kind + "&role=" + role))[1].options;
  s.brew = async (kind, role) => (await s.options(kind, role)).filter(o => o.source === "homebrew");
  return s;
}
const CLOAK = "hb-harbor-lab:item:cloak", cloak = acBonus => item("cloak", { text: "It shimmers.", acBonus, attunement: false });
const built = { version: 1, ruleset: "5e-2014", race: { id: "human" }, classes: [{ classId: "fighter", level: 1 }], advancement: [{ classId: "fighter" }], baseAbilities: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 }, equipment: [{ id: CLOAK, equipped: true }] };

test("what a game uses is in its rules lists, with its source, and counts on a hero; the built-in lists stay as they were", async t => {
  const s = await table(t), kinds = ["item", "magic-item", "spell", "weapon"], before = await Promise.all(kinds.map(k => s.options(k)));
  const one = await s.install(packOf("1.0.0", [cloak(1), CALL, { ...item("curse", { text: "secret" }), dmOnly: true }]));
  assert.equal((await s.brew("item")).length, 2, "installed, and in the game at once");
  assert.equal((await s.uses([]))[0], 200);
  assert.deepEqual(await Promise.all(kinds.map(k => s.options(k))), before, "switched off for the game");
  assert.equal((await s.uses([one]))[0], 200);
  assert.deepEqual((await s.brew("item", "player")), [{ id: CLOAK, kind: "item", name: "cloak", source: "homebrew", by: "Harbor Lab", attunement: false, acBonus: 1, collection: { id: "harbor-lab", author: "Harbor Lab", version: "1.0.0" }, text: "It shimmers." }]);
  assert.deepEqual([(await s.brew("item")).length, (await s.brew("spell", "player")).map(o => [o.id, o.level])], [2, [["hb-harbor-lab:spell:lantern-call", 1]]]);
  assert.equal((await s.req("/api/rules-catalog/entry?id=hb-harbor-lab:item:curse"))[0], 404, "what only the DM sees is not told to a player");
  assert.deepEqual((await Promise.all(kinds.map(k => s.options(k)))).map(l => l.filter(o => o.source !== "homebrew")), before);

  const ac = async (id, build = built) => { const [status, why] = await s.act(null, { type: "sheet", sheet: { id, name: id, build } }, s.dm.headers["x-connection"]); assert.equal(status, 204, JSON.stringify(why)); const seen = await s.screen(null, "role=dm&name=DM"); return seen.messages.find(m => m.type === "hello").state.sheets.find(x => x.id === id); };
  const plain = Number((await ac("plain-0001", { ...built, equipment: [] })).ac), worn = await ac("cloak-0001");
  assert.equal(Number(worn.ac), plain + 1);

  // another version, and none: the DM is told who would lose the entry
  const two = await s.install(packOf("2.0.0", [cloak(3)])), none = await s.install(packOf("3.0.0", [CALL]));
  const [status, refused] = await s.uses([none]);
  assert.deepEqual([status, code(refused), refused.error.detail], [409, "IN_USE", [{ key: CLOAK, name: "cloak", heroes: ["cloak-0001"] }]]);
  const lines = async () => (await s.screen(null, "role=dm&name=DM")).messages.find(m => m.type === "hello").state, about = async () => (await lines()).chat.map(c => c.text).filter(x => /At its next change/.test(x) && !x.startsWith("\u{1F512}"));
  assert.deepEqual(await about(), [], "nothing is said while nothing is another");
  assert.equal((await s.uses([two]))[0], 200);
  // the numbers of the sheet are as they were, and what the next change of it brings is told, once
  assert.equal(Number((await lines()).sheets.find(x => x.id === "cloak-0001").ac), plain + 1);
  await until("the player and the DM are told", async () => (await about()).length === 1 || (await lines()).chat.some(c => /At its next change/.test(c.text)));
  const told = (await lines()).chat.map(c => c.text).filter(x => /At its next change/.test(x)); assert.ok(told.length >= 1 && told.every(x => x.includes("cloak-0001") && x.includes(`Armor Class ${plain + 1} \u2192 ${plain + 3}`) && !x.includes("plain-0001")), told.join("\n"));
  await s.act(null, { type: "chat", text: "on we go" }, s.dm.headers["x-connection"]); assert.equal((await lines()).chat.filter(c => /At its next change/.test(c.text)).length, told.length, "not told again");
  assert.equal(Number((await ac("cloak-0001")).ac), plain + 3);
  // a restart keeps it, and it is there before the first screen is let in
  await s.stop(); await s.start(); await s.join();
  assert.equal((await s.brew("item"))[0].acBonus, 3);
  assert.equal(Number((await ac("cloak-0001")).ac), plain + 3);
  assert.equal((await s.uses([], { evenIfUsed: true }))[0], 200);
  assert.deepEqual([await s.brew("item"), await s.brew("spell")], [[], []]);
  const gone = (await lines()).chat.map(c => c.text).filter(x => /Not in this game any more: cloak/.test(x)); assert.ok(gone.length && gone.every(x => x.includes(`Armor Class ${plain + 3} \u2192 ${plain}`)), "an entry that is gone is told of too");
});

test("two games use different versions of one collection, and of a key two collections have each game's own choice counts", async t => {
  const heard = [], dir = folder(t), s = Library.create({ dataDir: dir, games: () => ["g-a", "g-b"], changed: id => heard.push(id) }); t.after(() => s.close());
  const put = (version, n, author = "Harbor Lab") => { const { pack } = Contract.checkPack(packOf(version, [cloak(n)], { source: { id: "harbor-lab", author } }), {}); return pack; };
  const install = async pack => (await s.install({ pack, digest: Contract.packDigest(pack), against: (await s.context({ source: pack.source, ruleset: pack.ruleset })).against }, key())).releaseId;
  const one = await install(put("1", 1)), two = await install(put("2", 2)), other = await install(put("1", 5, "Somebody Else"));
  const use = async (gameId, releases, choose) => s.use({ gameId, releases, choose }, (await s.game(gameId)).tag, key());
  const bonus = id => (s.contentOf(id)["hb-harbor-lab"] || []).map(e => [e.acBonus, e.collection.author]);
  await use("g-a", [one]); await use("g-b", [two, other], { [CLOAK]: other });
  assert.deepEqual([bonus("g-a"), bonus("g-b")], [[[1, "Harbor Lab"]], [[5, "Somebody Else"]]]);
  await s.copy("g-b", "g-c"); assert.deepEqual(bonus("g-c"), bonus("g-b"), "a copied game keeps its choice");
  await use("g-b", []); assert.deepEqual([bonus("g-a").length, bonus("g-b").length, bonus("g-c").length], [1, 0, 1]);
  await s.close();
  const again = Library.create({ dataDir: dir, games: () => ["g-a"] }); t.after(() => again.close()); await again.opened;
  assert.equal(again.contentOf("g-a")["hb-harbor-lab"][0].acBonus, 1);
  assert.deepEqual(again.contentOf("g-c"), {}); await until("a game that was not there at the start is read when asked for", () => again.contentOf("g-c")["hb-harbor-lab"]);
});

test("the hero builder offers installed entries, says they are homebrew, and what is picked there counts", () => {
  const BuildSheet = require("../engine/build-sheet.js"), Rules = require("../engine/rules-catalog.js"), C = require("../client/builder-core.js"), S = require("../client/builder-spells.js"), Q = require("../client/builder-equipment.js"), Kinds = require("../engine/homebrew-kinds.js");
  const mine = [cloak(2), { ...CALL, data: { ...CALL.data, classes: ["wizard"] } }].map(e => ({ ...Kinds.optionOf(e), collection: { id: "harbor-lab", author: "Harbor Lab", version: "1" } })), cat = Rules.createRulesCatalog({ srd: {}, homebrew: { "hb-harbor-lab": mine } }), options = Object.fromEntries(Rules.KINDS.map(k => [k, cat.list(k)]));
  assert.deepEqual(cat.warnings, []);
  const ctx = { catalogs: BuildSheet.catalogsFor({}, BuildSheet.EXTRA_KINDS.flatMap(k => options[k])), lists: options, options };
  assert.equal(C.refOf(options.item[0]), CLOAK);
  const build = Q.addItem({ ...built, classes: [{ classId: "wizard", level: 1 }], advancement: [{ classId: "wizard" }], equipment: [] }, options.item[0], ctx);
  assert.equal((typeof build.equipment[0] === "string" ? build.equipment[0] : build.equipment[0].id), CLOAK);
  const derived = require("../engine/derive-sheet.js").deriveSheet(build, ctx.catalogs), [wizard] = S.casting(build, derived, ctx);
  assert.deepEqual(wizard.list.map(s => [s.id, s.homebrew]), [["hb-harbor-lab:spell:lantern-call", true]]);
});

test("a hero is made of installed races, backgrounds, feats, weapons and armor, and what the app does not work out is said beside them", () => {
  const BuildSheet = require("../engine/build-sheet.js"), Rules = require("../engine/rules-catalog.js"), C = require("../client/builder-core.js"), Q = require("../client/builder-equipment.js"), Kinds = require("../engine/homebrew-kinds.js");
  const made = (author, list) => list.map(([kind, id, data]) => ({ ...Kinds.optionOf({ kind, id, name: id, data }), collection: { id: author, author, version: "1" } }));
  const sailor = skills => ["background", "sailor", { skills, toolChoices: 0, languageChoices: 2, feature: "Passage" }];
  const cat = Rules.createRulesCatalog({ srd: {}, homebrew: { "hb-a": made("a", [["race", "selkie", { speed: 35, abilityBonus: { con: 2 }, swimSpeed: 40 }], sailor(["Athletics", "Perception"]), ["feat", "sea-legs", { speedBonus: 5 }],
    ["armor", "oilskin", { category: "light", baseAc: 12, dex: "full" }], ["weapon", "gaff", { category: "simple", weaponKind: "melee", damage: "1d6", damageType: "piercing", ammoType: "none" }], ["magic-item", "lamp", { acBonus: 1, charges: { max: 3, recharge: "dawn" } }], ["ability", "tide-call", {}]]), "hb-b": made("b", [sailor(["Stealth", "Survival"])]) } });
  assert.deepEqual([cat.warnings, cat.get("hb-a:ability:tide-call").source, cat.get("hb-a:race:selkie").manual, cat.get("hb-a:magic-item:lamp").manual], [[], "homebrew", ["swimSpeed: 40"], ["charges: 3, back at dawn"]]);
  const options = Object.fromEntries(Rules.KINDS.map(k => [k, cat.list(k)])), ctx = { catalogs: BuildSheet.catalogsFor({}, BuildSheet.EXTRA_KINDS.flatMap(k => options[k])), lists: options, options };
  const races = C.raceOptions(ctx), backgrounds = C.backgroundOptions(C.newBuild(), ctx).filter(o => o.source === "homebrew");
  assert.match(races.find(o => o.source === "homebrew").hint, /not worked out by the app: swimSpeed: 40/);
  assert.deepEqual(backgrounds.map(o => o.id), ["hb-a:background:sailor", "hb-b:background:sailor"], "two collections may use the same id");
  let b = C.setChoice(C.setChoice(C.newBuild(), "race", ["hb-a:race:selkie"], ctx), "background", ["hb-b:background:sailor"], ctx);
  b = { ...b, feats: ["hb-a:feat:sea-legs"], equipment: [] }; for (const [kind, id] of [["armor", "oilskin"], ["weapon", "gaff"], ["magic-item", "lamp"]]) b = Q.addItem(b, options[kind].find(o => o.id.endsWith(id)), ctx);
  b = BuildSheet.cleanBuild(b); const { derived, error } = C.derive(b, ctx.catalogs); assert.equal(error, undefined);
  assert.deepEqual([derived.speed, derived.proficiencies.skills.Stealth.proficient, derived.proficiencies.skills.Athletics.proficient, derived.ac.value], [40, true, false, 12 + derived.abilities.dex.mod + 1]);
  assert.ok(derived.attacks.some(a => a.name === "gaff"));
  assert.deepEqual(Q.rows(b, derived, ctx).map(r => r.manual), ["", "not worked out by the app: ammoType: none", "not worked out by the app: charges: 3, back at dawn"]);
});

test("an installed subclass gives its features at their levels in every class, up to 20 and back down, and none before its class may have one", () => {
  const Rules = require("../engine/rules-catalog.js"), C = require("../client/builder-core.js"), Kinds = require("../engine/homebrew-kinds.js"), { getClass } = require("../engine/classes-2014.js"), CLASSES = Object.keys(require("../engine/subclasses-2014.js").subclassUnlocks);
  const paths = CLASSES.map(c => ({ ...Kinds.optionOf({ kind: "subclass", id: "tide", name: "Tide " + c, data: { subclassOf: c, featuresByLevel: getClass(c).subclassLevels.map(level => ({ level, name: "Tide " + level, text: "Wave " + level })) } }), id: "tide-" + c, collection: { id: "a", author: "a", version: "1" } }));
  const cat = Rules.createRulesCatalog({ srd: {}, homebrew: { "hb-a": paths } }), ctx = { catalogs: {}, lists: { class: cat.list("class") }, options: {} };
  assert.deepEqual(cat.warnings, []); assert.match(cat.get("hb-a:class:tide-rogue").text, /Level 3, Tide 3\. Wave 3/);
  const derived = b => { const r = C.derive(b, {}); assert.equal(r.error, undefined); return r.derived; }, tide = d => d.features.filter(f => /^Tide \d/.test(f.name)).map(f => f.level).sort((x, y) => x - y);
  for (const c of CLASSES) {
    const { subclassLevels } = getClass(c), first = subclassLevels[0], steps = [];
    let b = C.newBuild(c); while (b.advancement.length < first) b = C.addLevel(b, c);
    assert.match(C.subclassOptions(b, c, ctx).find(o => o.source === "homebrew").hint, /not worked out by the app: what its features do/);
    b = C.setChoice(b, "subclass:" + c, ["hb-a:class:tide-" + c], ctx);
    for (;; b = C.addLevel(b, c)) { const level = b.advancement.length, d = derived(b); steps[level] = JSON.stringify(d); assert.deepEqual(tide(d), subclassLevels.filter(n => n <= level), c + " " + level); if (level === 20) break; }
    while (b.advancement.length > first) { b = C.removeLevel(b, c); assert.equal(JSON.stringify(derived(b)), steps[b.advancement.length], c + " back at " + b.advancement.length); }
    if (first === 1) continue;
    // too early: another class makes up the hero's level, and that does not count
    const other = c === "fighter" ? "wizard" : "fighter"; let early = C.removeLevel(b, c); for (let i = 0; i < 5; i++) early = C.addLevel(early, other);
    const d = derived(early); assert.deepEqual([tide(d), d.warnings.some(w => w.code === "subclass-early" && w.classId === c)], [[], true], c);
  }
});

test("homebrew that does not fit the catalog is left out and named; the rest of the rules stay", () => {
  const Rules = require("../engine/rules-catalog.js"), one = { kind: "item", id: "a", name: "A", text: "", collection: {} };
  const cat = Rules.createRulesCatalog({ srd: {}, custom: [{ id: "b", kind: "item", name: "B" }], homebrew: { "hb-x": [one, one] } });
  assert.deepEqual([cat.list("item").map(o => o.name), cat.warnings.length], [["B"], 1]);
});

test("the longest ids there can be stay on a hero", () => {
  const id = "hb-" + "a".repeat(77) + ":item:" + "b".repeat(60); assert.ok(Contract.parseKey(id));
  assert.deepEqual(require("../engine/build-sheet.js").cleanBuild({ ...built, equipment: [{ id }] }).equipment, [{ id }]);
});

test("a game's homebrew effects are told to its DM alone, work on a creature, and stay on it when the game stops using them", async t => {
  const s = await table(t), dm = await s.screen(null, "role=dm&name=DM"), player = await s.screen(null, "role=player&name=Ann"), told = c => (c.last("homebrewEffects") || {}).effects;
  const legs = { kind: "effect", id: "sea-legs", name: "Sea Legs", data: { text: "Steady.", operations: [{ kind: "add", stat: "saves", value: 1 }], duration: { kind: "rounds", rounds: 10 } } };
  const one = await s.install(packOf("1.0.0", [legs]));
  assert.equal(told(dm), undefined, "installed, and in no game yet");
  assert.equal((await s.uses([one]))[0], 200);
  const [effect] = await until("told", async () => told(dm)), { hint, ...definition } = effect;
  assert.deepEqual([effect.id, effect.name, hint], ["hb-harbor-lab:effect:sea-legs", "Sea Legs", "Steady."]);
  assert.deepEqual(told(await s.screen(null, "role=dm&name=DM")) || await until("told at hello", async () => told(await s.screen(null, "role=dm&name=DM"))), [effect]);
  const act = async a => { const [status, why] = await s.act(null, a, dm.id); assert.ok(status < 300, JSON.stringify(why)); };
  await act({ type: "add", name: "Ghoul", kind: "monster", map: "/maps/hall.png", x: 0.5, y: 0.5, hpMax: 22, url: "" });
  const ghoul = await until("the token", async () => dm.state().tokens.find(x => x.name === "Ghoul"));
  await act({ type: "effectApply", tokenId: ghoul.id, effect: definition });
  await until("the effect", async () => dm.state().effects && dm.state().effects.active.find(e => e.id === effect.id));
  assert.equal((await s.uses([]))[0], 200);
  await until("none left", async () => told(dm).length === 0);
  assert.ok(dm.state().effects.active.some(e => e.id === effect.id));
  assert.equal(told(player), undefined);
});

const lurker = (hp, more = {}) => ({ kind: "monster", id: "bog-lurker", name: "Bog Lurker", data: { size: "Large", type: "monstrosity", alignment: "unaligned", ac: 13, hp, hitDice: "6d10 + 12", speed: "20 ft.", abilities: { str: 17, dex: 10, con: 14, int: 3, wis: 12, cha: 5 }, cr: "2",
  actions: [{ name: "Bite", text: "Melee Weapon Attack: +5 to hit, reach 5 ft., one target. Hit: 12 (2d8 + 3) piercing damage." },
    { name: "Mud Spray (Recharge 5-6)", text: "The lurker sprays mud in a 15-foot cone. Each creature in that area must make a DC 12 Dexterity saving throw, taking 10 (3d6) bludgeoning damage on a failed save." }], ...more } });

test("a homebrew monster is the DM's to place; each one on the map keeps its own numbers, damage and used powers through another version, a restart and a backup", async t => {
  const s = await table(t); let dm, player;
  const screens = async () => { dm = await s.screen(null, "role=dm&name=DM"); player = await s.screen(null, "role=player&name=Ann"); };
  const list = () => (dm.messages.filter(m => m.catalog).at(-1).catalog.homebrew || []), act = (a, by = dm) => s.act(null, a, by.id), did = async a => { const [status, why] = await act(a); assert.ok(status < 300, JSON.stringify(why)); };
  const tokens = () => dm.state().tokens.filter(x => x.name === "Bog Lurker"), creature = (id, by = dm) => s.req(W + "/creatures/" + id, { headers: { "x-connection": by.id } });
  await screens();
  const one = await s.install(packOf("1.0.0", [lurker(45)])), two = await s.install(packOf("2.0.0", [lurker(60)]));
  assert.equal((await s.uses([one]))[0], 200);
  const [first] = await until("listed", async () => list().length && list());
  assert.deepEqual([first.name, first.size, first.collection], ["Bog Lurker", 2, { id: "harbor-lab", author: "Harbor Lab", version: "1.0.0" }]);
  assert.ok(!player.raw.includes("Bog Lurker"));
  const [status, page] = await creature(first.brew);
  assert.deepEqual([status, page.profile.statLines[0].hp], [200, 45]); assert.match(page.note, /Mud Spray/);
  assert.equal((await creature(first.brew, player))[0], 403);
  assert.equal((await creature("0".repeat(32)))[0], 404);

  const place = brew => ({ type: "add", brew, name: "x", kind: "monster", map: "/maps/hall.png", x: 0.5, y: 0.5, url: "", hpMax: 999 });
  await did(place(first.brew)); await did(place(first.brew));
  await until("both", async () => tokens().length === 2);
  const [a, b] = tokens(); assert.deepEqual([a.hp, a.hpMax, a.size, a.kind], [45, 45, 2, "monster"]);
  await did({ type: "monsterLevel", tokenId: a.id, level: 3 }); await did({ type: "monsterPower", tokenId: a.id, power: "Mud Spray (Recharge 5-6)" }); await did({ type: "update", id: a.id, hp: 30 });

  // the game takes the stronger version: what is on the map stays as it is, the next one is new
  assert.equal((await s.uses([two]))[0], 200);
  const [next] = await until("the new version", async () => list()[0] && list()[0].brew !== first.brew && list());
  assert.equal((await act(place(first.brew)))[0], 400, "the old one can no longer be placed");
  await did(place(next.brew)); await did({ type: "monsterLevel", tokenId: b.id, level: 3 });
  const seen = () => tokens().map(x => [x.hp, x.hpMax, Object.keys((x.stat || {}).used || {}).length]);
  const now = [[30, 45, 1], [45, 45, 0], [60, 60, 0]];
  await until("three", async () => tokens().length === 3 && tokens()[1].stat); assert.deepEqual(seen(), now);
  assert.equal((await creature(first.brew))[0], 200, "still told: one is on the map");
  assert.ok(!JSON.stringify(player.messages).includes(first.brew));

  // an encounter: hidden, numbered on, each on squares of its own; all or none
  const many = (count, more) => ({ type: "encounter", brew: next.brew, count, map: dm.state().map, ...more }), all = () => dm.state().tokens.filter(x => x.brew), before = all().length;
  for (const wrong of [many(0), many(13), many(2.5), many(2, { map: "/maps/none.png" }), many(2, { brew: first.brew })]) assert.equal((await act(wrong))[0], 400, JSON.stringify(wrong));
  await act(many(2), player); assert.equal(all().length, before, "the players cannot, and nothing is placed by halves");
  await did(many(3)); await until("three more", async () => all().length === before + 3);
  const group = all().slice(-3), { cols, width, height } = dm.messages.filter(m => m.catalog).at(-1).catalog.maps.find(m => m.url === dm.state().map), across = dm.state().grid[dm.state().map] || cols || 30, down = across * height / width;
  assert.deepEqual(group.map(x => [x.name, x.hidden, x.hp, x.size]), [2, 3, 4].map(n => ["Bog Lurker " + n, true, 60, 2]));
  for (const x of group) for (const o of all()) if (o !== x) assert.ok(Math.abs(o.x - x.x) * across > 1.8 || Math.abs(o.y - x.y) * down > 1.8, x.name + " stands on " + o.name);
  assert.ok(!JSON.stringify(player.messages).includes("Bog Lurker"));
  for (const x of group) await did({ type: "remove", id: x.id });
  await until("cleared", async () => all().length === before);

  // no version at all, and a restart
  assert.equal((await s.uses([]))[0], 200);
  await s.stop(); await s.start(); await screens();
  assert.deepEqual([list(), seen()], [[], now]);
  await did({ type: "monsterPower", tokenId: b.id, power: "Mud Spray (Recharge 5-6)" });
  await until("its own power", async () => seen()[1][2] === 1); assert.equal(seen()[0][2], 1);
});

test("a backup knows which versions the game used; restoring one brings them back, also after another start", async t => {
  const s = await table(t), one = await s.install(packOf("1.0.0", [cloak(1)])), two = await s.install(packOf("2.0.0", [cloak(2), CALL]));
  const at = "/api/v1/game/backups", inGame = async () => (await s.send("GET", W + "/sources"))[1].sources[0].inGame, restore = id => s.send("POST", at + "/" + id + "/restore");
  await s.uses([]); const [, none] = await s.send("POST", at); assert.ok(none.parts.includes("collections"), "that it used none is said too");
  await restore(none.id); assert.equal(await inGame(), null, "switched off stays off");
  await s.uses([one]); const [, first] = await s.send("POST", at); assert.deepEqual(first.warnings, []);
  await s.uses([two]);
  const [status, back] = await restore(first.id); assert.deepEqual([status, back.warnings, await inGame()], [200, [], one]); assert.equal((await s.brew("item"))[0].acBonus, 1);
  assert.deepEqual([(await restore(back.before))[0], await inGame()], [200, two], "the game before it was kept with its own");
  await restore(none.id); assert.equal(await inGame(), two, "what is installed and was not switched off is in the game beside what the backup used");
  await s.stop(); await s.start(); await s.join(); await restore(first.id); assert.equal(await inGame(), one);
  const part = path.join(s.data, "backups", first.id, "collections.json"), held = JSON.parse(fs.readFileSync(part, "utf8"));
  fs.writeFileSync(part, JSON.stringify({ ...held, data: { releases: [{ ...held.data.releases[0], releaseId: "x" }], choose: {} } }));
  const [bad, said] = await restore(first.id); assert.deepEqual([bad, code(said), await inGame()], [409, "BAD_BACKUP", one], "nothing is changed by a damaged one");
  fs.writeFileSync(part, JSON.stringify({ ...held, data: { releases: [{ ...held.data.releases[0], digest: "sha256:" + "0".repeat(64) }], choose: {} } }));
  const [ok, left] = await restore(first.id); assert.equal(ok, 200); assert.match(left.warnings.join(), /harbor-lab 1\.0\.0 by Harbor Lab is not installed here/); assert.equal(await inGame(), two, "the newest of it, as it is not switched off");
});

test("the same collections are found again in another database, with the choice between two; where an entry comes from is known", async t => {
  const a = await shelf(t), b = await shelf(t), lens = packOf("1.0.0", [item("lens")]), other = packOf("3", [item("lens", { weight: 9 })], { source: { id: "harbor-lab", author: "Somebody" } });
  const [x, y] = [await a.install(lens), await a.install(other)], tag = (await a.library.game("g-a")).tag, KEY = "hb-harbor-lab:item:lens";
  assert.equal(a.library.usesOf("g-a"), null); await until("read", () => a.library.usesOf("g-a")); assert.equal(a.library.originOf("g-a", KEY), null);
  await a.library.use({ gameId: "g-a", releases: [x.releaseId, y.releaseId], choose: { [KEY]: y.releaseId } }, tag, key());
  assert.deepEqual(a.library.originOf("g-a", KEY), { releaseId: y.releaseId, digest: y.digest, source: { id: "harbor-lab", author: "Somebody" }, version: "3", ruleset: "5e-2014", license: a.library.originOf("g-a", KEY).license });
  assert.equal(a.library.originOf("g-a", KEY).license.id, "CC0-1.0");
  const uses = a.library.readUses(JSON.parse(JSON.stringify(a.library.usesOf("g-a")))); assert.deepEqual(uses.choose, { [KEY]: y.releaseId });
  await b.install(packOf("0.9", [CALL], { source: { id: "deep-lab", author: "Deep" } })); await b.install(lens); const there = await b.install(other);
  assert.deepEqual(await b.library.putBack("g-a", uses), { changed: true, warnings: [] }); assert.equal(b.library.originOf("g-a", KEY).releaseId, there.releaseId);
  assert.deepEqual(await b.library.putBack("g-a", uses), { changed: false, warnings: [] });
  for (const v of [null, {}, { releases: [], choose: [] }, { releases: [{}], choose: {} }, { releases: [], choose: { "no key": x.releaseId } }]) assert.throws(() => a.library.readUses(v), /cannot be read/);
});

test("a hero of an installed homebrew class is stored, takes a level, and stays what it is when the game stops using the file and the server starts again", async t => {
  const s = await table(t), C = require("../client/builder-core.js"), key = "hb-harbor-lab:class:tidecaller";
  const tide = hitDie => ({ kind: "class", id: "tidecaller", name: "Tidecaller", data: { text: "Tides.", hitDie, saves: ["wis", "con"], skillCount: 1, skills: ["Nature"], featuresByLevel: [{ level: 1, name: "Tide Sense" }, { level: 2, name: "Undertow" }] } });
  const one = await s.install(packOf("1.0.0", [tide(12)])), two = await s.install(packOf("2.0.0", [tide(6)]));
  assert.equal((await s.uses([one]))[0], 200);
  const lists = { class: await s.brew("class", "player") }; assert.deepEqual(lists.class.map(o => [o.id, o.hitDie, o.manual]), [[key, 12, ["what its features do"]]]);
  const build = C.changeClass(C.newBuild(), "fighter", key, { catalogs: {}, lists }), hero = async () => (await s.screen(null, "role=dm&name=DM")).state().sheets.find(x => x.id === "una-00001");
  const act = async a => { const [status, why] = await s.act(null, a, s.dm.headers["x-connection"]); assert.ok(status < 300, JSON.stringify(why)); };
  await act({ type: "sheet", sheet: { id: "una-00001", name: "Una", build } });
  const first = await hero(); assert.deepEqual([first.classes, first.hpMax, first.build.custom.classes[0].ref], [[{ classId: "tidecaller", level: 1 }], 12 + 2, key]); assert.match(first.cls, /Tidecaller/);
  assert.equal((await s.uses([two]))[0], 200);
  await act({ type: "sheetClasses", id: "una-00001", classes: [{ classId: "tidecaller", level: 2 }] });
  const second = await hero(); assert.deepEqual([second.level, second.hpMax], [2, 14 + 7 + 2], "still by the die it was made with"); assert.match(second.features, /Undertow/);
  const none = await s.uses([], { evenIfUsed: true }); assert.equal(none[0], 200, JSON.stringify(none[1])); await s.stop(); await s.start(); await s.join();
  assert.deepEqual(await hero(), second);
});

test("a file may depend on the collections that come with the application: they are in the database from the start, and nobody has to choose them", async t => {
  const s = await table(t), srd = (source, versions) => ({ dependencies: [{ source, versions }] }), before = await s.options("spell"), list = async () => (await s.req(W + "/sources", s.dm))[1].sources.map(c => c.sourceId);
  const one = await s.install({ ...packOf("1.0.0", [cloak(1)]), ...srd("srd-5-1", ["5.1-1"]) });
  assert.deepEqual(await list(), ["harbor-lab"], "the app's own are in no list");
  const [status, used] = await s.uses([one]); assert.deepEqual([status, used.releases.map(r => r.sourceId), used.entries], [200, ["harbor-lab"], 1], JSON.stringify(used));
  assert.deepEqual([(await s.brew("item")).length, await s.options("spell")], [1, before]);
  assert.equal((await s.uses([one]))[0], 200, "the same again");
  await s.stop(); await s.start(); await s.join();
  assert.deepEqual([await list(), (await s.brew("item")).length, await s.options("spell")], [["harbor-lab"], 1, before]);
  // a version there never was is told before anything is installed
  const file = Buffer.from(JSON.stringify({ ...packOf("2.0.0", [cloak(2)]), ...srd("srd-5-1", ["9.9"]) })), [, { id }] = await s.send("POST", W + "/imports", { purpose: "content", fileName: "a.json", declaredBytes: file.length }, { "idempotency-key": key() });
  await fetch(s.base + W + "/imports/" + id + "/file", { method: "PUT", body: file, headers: s.dm.headers });
  const job = await until("checked", async () => { const [, j] = await s.req(W + "/imports/" + id, s.dm); return j.state === "ready" && j; });
  assert.deepEqual([job.preview.usable, job.findings.map(f => f.code)], [false, ["DEPENDENCY_MISSING"]]);
  assert.equal((await s.uses([], { evenIfUsed: true }))[0], 200); assert.deepEqual(await s.brew("item"), []);
});

test("the application's own collections are published once, and one that cannot be is named and holds nothing up", async t => {
  const BuiltIn = require("../storage/built-in.js"), dir = folder(t), said = [], real = BuiltIn.publishAll, runs = []; BuiltIn.publishAll = (st, all) => { runs.push(all.map(c => c.id)); return real(st, all); }; t.after(() => { BuiltIn.publishAll = real; });
  const all = BuiltIn.load(), open = shipped => Library.create({ dataDir: dir, shipped, warn: m => said.push(m) }), sources = async l => { try { return await l.sources({ ruleset: "5e-2014", gameId: "g-a" }); } finally { await l.close(); } };
  assert.deepEqual(await sources(open(() => all)), []); assert.deepEqual(await sources(open(() => all)), []);
  assert.deepEqual(runs, [all.map(c => c.id)], "nothing is written the second time"); assert.deepEqual(said, []);
  await sources(open(() => [{ ...all[0], pack: null, digest: null, problems: ["spells.json could not be read"] }])); assert.match(said.pop(), /srd-5-1.*spells\.json could not be read/);
  await sources(open(() => { throw new Error("no disk"); })); assert.match(said.pop(), /no disk/);
});
