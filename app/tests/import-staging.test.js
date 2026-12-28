// Run from repository root: node --test app/tests/import-staging.test.js
// Files sent to the Workshop (engine/import-staging.js, import-inspect.js, docs/workshop.md): kept apart from every game, looked at one
// at a time off the main thread, limited in number, size and age, and gone without a trace when cancelled, expired or left half
// done. Whatever becomes of a file, no game, hero, map or campaign changes.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Staging = require("../engine/import-staging.js");
const { inspect } = require("../engine/import-inspect.js");
const { game, until } = require("./auth-kit.js");
const { server } = require("./server-test-kit.js");

const PACK = { format: "diabolic-vtt-homebrew", schemaVersion: 1, source: { id: "harbor-lab", author: "Harbor Lab", sharing: "private" }, packVersion: "1.0.0", ruleset: "5e-2014",
  license: { id: "CC0-1.0", redistribution: "allowed" }, entries: [{ kind: "item", id: "signal-lens", name: "Signal Lens", data: { weight: 1, text: "A lens." } }] };
const bytes = v => Buffer.from(typeof v === "string" ? v : JSON.stringify(v));
const HOMEBREW = bytes(PACK), CSV = bytes("kind,id,name,weightLb\r\nitem,signal-lens,Signal Lens,1\r\n");
const DM = { gameId: "g-a", role: "dm", name: "DM" }, OTHER = { ...DM, gameId: "g-b" };
const refusal = (status, code) => e => e instanceof Staging.ImportError && e.status === status && e.code === code;

// ----- telling what a file is -----
test("a file is told from its bytes, and one that belongs elsewhere is sent there", () => {
  const told = v => { const { family, findings } = inspect(bytes(v)); return [family, ...findings.map(f => f.code)]; };
  assert.deepEqual(told(PACK), ["homebrew-json"]);
  assert.deepEqual(inspect(CSV), { family: "csv", findings: [] });
  assert.deepEqual(told("\ufeffName;Weight\nLens;1\n"), ["csv"], "a byte order mark and semicolons, as a spreadsheet writes them");
  assert.deepEqual(told("\ufeff" + JSON.stringify(PACK)), ["homebrew-json"]);
  assert.deepEqual(told("PK\u0003\u0004rest"), ["zip", "WRONG_IMPORT"]);
  assert.deepEqual(told({ format: "diabolic-vtt-map-setup", version: 1, entries: [] }), ["map-setup", "WRONG_IMPORT"]);
  assert.deepEqual(told({ tokens: [], sheets: [], chat: [] }), ["saved-game", "WRONG_IMPORT"]);
  assert.deepEqual(told({ version: 1, entries: [] }), ["campaign-rules", "WRONG_IMPORT"]);
  assert.deepEqual(told({ ...PACK, schemaVersion: 2 }), ["homebrew-json", "SCHEMA_TOO_NEW"]);
  assert.deepEqual(told({ ...PACK, schemaVersion: "1" }), ["homebrew-json", "BAD_SCHEMA_VERSION"]);
  for (const v of [{ format: "something-else" }, {}, [], "Just a letter.", "a,b\n1,2\n"]) assert.deepEqual(told(v), ["unknown", "FORMAT_UNSUPPORTED"], JSON.stringify(v));
  assert.deepEqual(told('{"format":'), ["unknown", "BAD_JSON"]);
  assert.deepEqual(told(""), ["unknown", "EMPTY_FILE"]);
  assert.deepEqual(inspect(Buffer.from([0x6e, 0x61, 0x6d, 0x65, 0x2c, 0xe9, 0x0a])).findings.map(f => f.code), ["BAD_TEXT"], "not UTF-8");
  assert.deepEqual(told("name,\u0000"), ["unknown", "BAD_TEXT"]);
  assert.deepEqual(told("[".repeat(100000)), ["unknown", "LIMIT_EXCEEDED"]);
  assert.deepEqual(told({ ...PACK, note: "[[[[".repeat(50) + '\\"{{' }), ["homebrew-json"], "brackets inside words are not levels");
  for (const v of [PACK, "x", { version: 1, entries: [] }]) for (const f of inspect(bytes(v)).findings) assert.deepEqual([typeof f.path, typeof f.message, ["error", "warning"].includes(f.severity)], ["string", "string", true]);
});

// ----- the waiting room, with a clock and a check the test holds -----
function room(t, { limits, held = true } = {}) {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "vtt-staging-")), "imports");
  t.after(() => fs.rmSync(path.dirname(dir), { recursive: true, force: true }));
  const r = { dir, now: Date.UTC(2027, 0, 1), at: { game: "g-a", generation: 0 }, checks: [], warned: [] };
  const check = () => { const c = { stopped: false }; c.done = new Promise((resolve, reject) => { c.finish = resolve; c.fail = reject; }); c.stop = () => { c.stopped = true; c.fail(new Error("stopped")); }; r.checks.push(c); return c; };
  r.open = () => r.staging = Staging.create({ dir, current: () => ({ ...r.at }), now: () => r.now, limits, warn: m => r.warned.push(m), ...(held ? { check } : {}) });
  r.send = (file = HOMEBREW, actor = DM, name = "pack.json") => { const j = r.staging.start(actor, { purpose: "content", fileName: name, declaredBytes: file.length }, crypto.randomUUID()); return r.staging.receive(actor, j.id, file); };
  r.files = () => { try { return fs.readdirSync(dir).sort(); } catch { return null; } };
  r.settled = () => until("the check settles", () => r.staging.idle());
  r.open();
  return r;
}

test("a file goes from announced to looked at, in a worker of its own", async t => {
  const r = room(t, { held: false });
  assert.equal(r.files(), null, "no folder until somebody sends a file");
  const j = r.staging.start(DM, { purpose: "content", fileName: "C:\\Users\\me\\<b>harbor.json", declaredBytes: HOMEBREW.length }, "demo-start-001");
  assert.deepEqual([j.state, j.fileName], ["created", "bharbor.json"], "a name only, no path and no markup");
  assert.equal(r.staging.receive(DM, j.id, HOMEBREW).digest, "sha256:" + crypto.createHash("sha256").update(HOMEBREW).digest("hex"));
  await r.settled();
  const done = r.staging.get(DM, j.id);
  assert.deepEqual([done.state, done.family, done.findingCount, done.findings], ["ready", "homebrew-json", 0, []]);
  assert.deepEqual(r.files(), [j.id + ".bin", j.id + ".json", j.id + ".pack.json", j.id + ".preview.json"]);
  if (process.platform !== "win32") for (const f of r.files()) assert.equal(fs.statSync(path.join(r.dir, f)).mode & 0o077, 0, "for the server's own user only");
  assert.equal(JSON.stringify(done).includes(r.dir), false);
});

test("a repeated request is one import; a repeated key with another file is refused", t => {
  const r = room(t), ask = (fileName, declaredBytes, key = "demo-start-001", actor = DM) => r.staging.start(actor, { purpose: "content", fileName, declaredBytes }, key);
  const j = ask("a.json", 10);
  assert.deepEqual(ask("a.json", 10), j);
  assert.throws(() => ask("a.json", 11), refusal(409, "KEY_REUSED"));
  assert.notEqual(ask("a.json", 10, "demo-start-001", OTHER).id, j.id, "a key is the asker's own, in one game");
  for (const key of [undefined, "", "short", "with space here", "x".repeat(101)]) assert.throws(() => ask("a.json", 10, key === undefined ? null : key), refusal(400, "KEY_REQUIRED"), String(key));
  for (const [input, status, code] of [[null, 400, "BAD_REQUEST"], [[], 400, "BAD_REQUEST"], [{ purpose: "backup", declaredBytes: 1 }, 400, "BAD_PURPOSE"], [{ purpose: "content", declaredBytes: 0 }, 400, "BAD_REQUEST"],
    [{ purpose: "content", declaredBytes: "5" }, 400, "BAD_REQUEST"], [{ purpose: "content", declaredBytes: Staging.LIMITS.bytes + 1 }, 413, "LIMIT_EXCEEDED"]])
    assert.throws(() => r.staging.start(DM, input, crypto.randomUUID()), refusal(status, code), JSON.stringify(input));
});

test("an import has one file: the announced size, and never other bytes later", async t => {
  const r = room(t), j = r.staging.start(DM, { purpose: "content", fileName: "a.json", declaredBytes: HOMEBREW.length }, crypto.randomUUID());
  assert.throws(() => r.staging.receive(DM, j.id, CSV), refusal(400, "SIZE_MISMATCH"));
  assert.deepEqual(r.files(), [j.id + ".json"]);
  r.staging.receive(DM, j.id, HOMEBREW);
  const changed = Buffer.from(HOMEBREW); changed[changed.length - 1] = 32;
  assert.throws(() => r.staging.receive(DM, j.id, changed), refusal(409, "FILE_FIXED"));
  r.staging.receive(DM, j.id, HOMEBREW);
  assert.equal(r.checks.length, 1, "the same bytes again start no second check");
  r.checks[0].finish({ family: "homebrew-json", findings: [] }); await r.settled();
});

test("files are checked one at a time, and only so many may wait or be kept", async t => {
  const r = room(t, { limits: { waitingPerGame: 2, waiting: 3, heldPerGame: 4, held: 6 } });
  const a = r.send(), b = r.send();
  assert.deepEqual([r.staging.get(DM, a.id).state, r.staging.get(DM, b.id).state, r.checks.length], ["checking", "queued", 1]);
  assert.throws(() => r.send(), e => refusal(429, "QUEUE_FULL")(e) && e.retryAfter > 0);
  r.send(HOMEBREW, OTHER);
  assert.throws(() => r.send(HOMEBREW, OTHER), refusal(429, "QUEUE_FULL"), "ten in all, whichever the game (three here)");
  r.staging.start(DM, { purpose: "content", fileName: "x", declaredBytes: 1 }, crypto.randomUUID());
  assert.throws(() => r.staging.start(DM, { purpose: "content", fileName: "x", declaredBytes: 1 }, crypto.randomUUID()), refusal(507, "SPACE_REQUIRED"));
  for (let i = 0; i < 3; i++) { await until("check " + i, () => r.checks[i]); r.checks[i].finish({ family: "csv", findings: [] }); }
  await r.settled();
  assert.equal(r.staging.get(DM, b.id).state, "inspected");
});

test("another game's import is no import, whoever asks", async t => {
  const r = room(t), j = r.send();
  for (const id of [j.id, "imp_" + "0".repeat(32), "../state", ""]) for (const act of [() => r.staging.get(OTHER, id), () => r.staging.cancel(OTHER, id), () => r.staging.receive(OTHER, id, HOMEBREW)])
    assert.throws(act, e => refusal(404, "NOT_FOUND")(e) && e.message === "There is no such import in this game.", id);
  r.checks[0].finish({ family: "homebrew-json", findings: [] }); await r.settled();
});

test("a check that ends after the table changed game is not kept, even when the table has come back", async t => {
  const r = room(t), j = r.send();
  r.at = { game: "g-a", generation: 2 };
  r.checks[0].finish({ family: "homebrew-json", findings: [] }); await r.settled();
  const after = r.staging.get(DM, j.id);
  assert.deepEqual([after.state, after.error.code, after.error.retryable, after.family], ["failed", "GAME_CHANGED", true, undefined]);
  assert.equal(r.staging.receive(DM, j.id, HOMEBREW).error, undefined, "sent again, it is checked again");
  await until("the second check", () => r.checks[1]);
  r.checks[1].finish({ family: "homebrew-json", findings: [] }); await r.settled();
  assert.equal(r.staging.get(DM, j.id).state, "inspected");
});

test("cancelled while it is checked or waits: the check is stopped, the files are gone and the next one is taken", async t => {
  const r = room(t), a = r.send(), b = r.send();
  r.staging.cancel(DM, a.id);
  assert.equal(r.checks[0].stopped, true);
  await until("the next check", () => r.checks[1]);
  assert.throws(() => r.staging.get(DM, a.id), refusal(404, "NOT_FOUND"));
  assert.deepEqual(r.files(), [b.id + ".bin", b.id + ".json"]);
  const c = r.send(); r.staging.cancel(DM, c.id); r.staging.cancel(DM, b.id);
  await r.settled();
  assert.deepEqual([r.files(), r.checks.length, r.warned], [[], 2, []]);
});

test("a check that fails can be tried again; one that is too heavy cannot", async t => {
  const r = room(t), a = r.send();
  r.checks[0].fail(new Error("/secret/path broke")); await r.settled();
  assert.deepEqual(r.staging.get(DM, a.id).error, { code: "CHECK_FAILED", message: "The file could not be checked. Send it again.", retryable: true });
  const b = r.send();
  r.checks[1].fail(Object.assign(new Error("slow"), { code: "CHECK_TOO_SLOW" })); await r.settled();
  assert.deepEqual([r.staging.get(DM, b.id).error.code, r.staging.get(DM, b.id).error.retryable], ["CHECK_TOO_LARGE", false]);
  r.staging.receive(DM, b.id, HOMEBREW);
  assert.equal(r.checks.length, 2);
});

test("the worker is held to its time", async t => {
  const r = room(t, { held: false, limits: { checkMs: 1 } }), j = r.send();
  await r.settled();
  assert.equal(r.staging.get(DM, j.id).error.code, "CHECK_TOO_LARGE");
});

test("a file is deleted a day after it was last sent, and after a week whatever happens", async t => {
  const r = room(t, { held: false }), HOUR = 3600e3, a = r.send(); await r.settled();
  r.now += 23 * HOUR;
  assert.equal(r.staging.get(DM, a.id).state, "ready");
  r.now += 2 * HOUR;
  assert.throws(() => r.staging.get(DM, a.id), refusal(404, "NOT_FOUND"));
  assert.deepEqual(r.files(), []);
  const long = room(t, { held: false, limits: { idleMs: 1000 * HOUR } }), b = long.send(); await long.settled();
  long.now += 167 * HOUR; assert.ok(long.staging.get(DM, b.id));
  long.now += 2 * HOUR; long.staging.sweep(); assert.deepEqual(long.files(), []);
});

test("a server that stopped half way: the interrupted file can be sent again, half-written and foreign files are cleared", async t => {
  const r = room(t), a = r.send(), b = r.send();
  fs.writeFileSync(path.join(r.dir, a.id + ".json.tmp"), "{");
  fs.writeFileSync(path.join(r.dir, "imp_" + "1".repeat(32) + ".bin"), "left over");
  fs.writeFileSync(path.join(r.dir, "imp_" + "2".repeat(32) + ".json"), "{broken");
  const old = r.staging; r.open(); // as a new process finds the folder
  for (const j of [a, b]) assert.deepEqual([r.staging.get(DM, j.id).state, r.staging.get(DM, j.id).error.code], ["failed", "INTERRUPTED"]);
  assert.deepEqual(r.files(), [a.id, b.id].flatMap(id => [id + ".bin", id + ".json"]).sort());
  assert.equal(r.warned.length, 1);
  const before = r.checks.length;
  r.staging.receive(DM, a.id, HOMEBREW);
  assert.equal(r.checks.length, before + 1);
  r.checks[before].finish({ family: "homebrew-json", findings: [] }); await r.settled();
  assert.equal(r.staging.get(DM, a.id).state, "inspected");
  old.cancel(DM, a.id); old.cancel(DM, b.id); await until("the first room is idle", () => old.idle());
});

// ----- on a running server -----
const AT = "/api/v1/workshop/imports";
const code = body => body && body.error && body.error.code;
function hashes(dir, out = {}, under = "") {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "workshop-imports") continue;
    if (e.isDirectory()) hashes(path.join(dir, e.name), out, under + e.name + "/");
    else out[under + e.name] = crypto.createHash("sha256").update(fs.readFileSync(path.join(dir, e.name))).digest("hex");
  }
  return out;
}
const announce = (s, o, file, key = crypto.randomUUID()) => s.req(AT, { ...o, method: "POST", headers: { ...o.headers, "idempotency-key": key }, body: { purpose: "content", fileName: "harbor.json", declaredBytes: file.length } });
async function put(s, o, id, file) {
  const r = await fetch(s.base + AT + "/" + id + "/file", { method: "PUT", body: file, headers: { ...o.headers, ...(o.cookie ? { cookie: o.cookie } : {}) } });
  return [r.status, await r.json(), r];
}

for (const mode of ["trusted", "protected"]) test(mode + ": the DM sends, follows and deletes a file; a player and a stranger cannot; no other file changes", async t => {
  const s = await game(t, { mode, env: { WORKSHOP: "1" } }), protectedMode = mode === "protected";
  const cookie = protectedMode ? await s.dmLogin() : undefined, ann = protectedMode ? (await s.player(cookie, "Ann")).cookie : undefined;
  const dm = { cookie, headers: { "x-connection": (await s.screen(cookie, "role=dm&name=DM")).id } }, player = { cookie: ann, headers: { "x-connection": (await s.screen(ann, "role=player&name=Ann")).id } };
  await s.act(cookie, { type: "sheet", sheet: s.sheet("hero-000001", "Marin") }, dm.headers["x-connection"]);
  await until("the hero is saved", () => fs.readdirSync(path.join(s.data, "saved-heroes")).length > 0);
  await until("the hero is kept", async () => !Object.keys(hashes(s.data)).some(f => f.endsWith(".tmp"))); // written beside the game, a moment later
  const before = hashes(s.data), content = hashes(s.content);

  const [status, job, made] = await announce(s, dm, HOMEBREW);
  assert.deepEqual([status, job.state, made.headers.get("location")], [201, "created", AT + "/" + job.id]);
  const [sent, queued] = await put(s, dm, job.id, HOMEBREW);
  assert.deepEqual([sent, queued.state === "queued" || queued.state === "checking"], [202, true]);
  const done = await until("the file is looked at", async () => { const [, j] = await s.req(AT + "/" + job.id, dm); return j.state === "ready" && j; });
  assert.deepEqual([done.family, done.findings], ["homebrew-json", []]);

  for (const [who, o, want] of [["player", player, [403, "DM_REQUIRED"]], ["nobody", {}, protectedMode ? [401, "AUTH_REQUIRED"] : [403, "JOIN_REQUIRED"]]]) {
    const asked = [await announce(s, { headers: {}, ...o }, HOMEBREW), await put(s, o, job.id, HOMEBREW), await s.req(AT + "/" + job.id, o), await s.req(AT + "/" + job.id, { ...o, method: "DELETE" })];
    for (const [got, body] of asked) assert.deepEqual([got, code(body)], want, who);
  }
  for (const p of ["/workshop-imports/" + job.id + ".bin", "/uploads/../workshop-imports/" + job.id + ".bin", "/content/..%2Fworkshop-imports/" + job.id + ".json"]) assert.notEqual((await s.req(p, dm))[0], 200, p);
  const [wrong, , r] = await s.req(AT + "/" + job.id, { ...dm, method: "POST", body: {} });
  assert.deepEqual([wrong, r.headers.get("allow")], [405, "GET, DELETE"]);

  assert.equal((await s.req(AT + "/" + job.id, { ...dm, method: "DELETE" }))[0], 204);
  assert.equal((await s.req(AT + "/" + job.id, dm))[0], 404);
  assert.deepEqual(fs.readdirSync(path.join(s.data, "workshop-imports")), []);
  assert.deepEqual([hashes(s.data), hashes(s.content)], [before, content], "every game, hero, map and campaign file is as it was");
});

test("a file over the limit is refused before it is read, a wrong size and a bad request by name", async t => {
  const s = await game(t, { mode: "trusted", env: { WORKSHOP: "1" } }), dm = { headers: { "x-connection": (await s.screen(null, "role=dm&name=DM")).id } };
  const [, job] = await announce(s, dm, HOMEBREW);
  const [big, bigBody] = await put(s, dm, job.id, Buffer.alloc(Staging.LIMITS.bytes + 1));
  assert.deepEqual([big, code(bigBody)], [413, "LIMIT_EXCEEDED"]);
  const [size, sizeBody] = await put(s, dm, job.id, CSV);
  assert.deepEqual([size, code(sizeBody)], [400, "SIZE_MISMATCH"]);
  const [bad, badBody] = await s.req(AT, { ...dm, method: "POST", body: "{" });
  assert.deepEqual([bad, code(badBody)], [400, "BAD_JSON"]);
  assert.equal((await s.req("/api/health"))[0], 200);
});

test("a change of game hides the import, coming back shows it; a killed server leaves it to be sent again; switched off, it still goes when its time is up", async t => {
  const s = await game(t, { mode: "protected", env: { WORKSHOP: "1" } }), dm = { cookie: await s.dmLogin() };
  const [, job] = await announce(s, dm, HOMEBREW);
  await put(s, dm, job.id, HOMEBREW);
  await until("the file is looked at", async () => (await s.req(AT + "/" + job.id, dm))[1].state === "ready");
  const [, [campaign]] = await s.req("/api/library/campaigns", dm);
  assert.equal((await s.req("/api/games", { ...dm, method: "POST", body: { campaign: campaign.ref } }))[0], 201);
  assert.equal((await s.req(AT + "/" + job.id, dm))[0], 404, "the new game has no such import");
  assert.equal((await s.req("/api/games/main/resume", { ...dm, method: "POST" }))[0], 200);
  assert.equal((await s.req(AT + "/" + job.id, dm))[1].state, "ready");

  // a server killed during a check: the job on the disk still says checking
  s.child.kill("SIGKILL"); await s.stop();
  const file = path.join(s.data, "workshop-imports", job.id + ".json"), stored = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.writeFileSync(file, JSON.stringify({ ...stored, state: "checking", family: undefined, findings: undefined }));
  await s.start();
  assert.equal((await s.req(AT + "/" + job.id, dm))[1].error.code, "INTERRUPTED");
  assert.equal((await put(s, dm, job.id, HOMEBREW))[0], 202);
  await until("it is looked at again", async () => (await s.req(AT + "/" + job.id, dm))[1].state === "ready");
  await s.stop();
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, "utf8")), touchedAt: 0 }));
  const off = server(t, { root: s.root, data: s.data, content: s.content, env: { AUTH_MODE: "", WORKSHOP: "" } });
  await off.start();
  assert.equal((await fetch(off.base + AT, { method: "POST", body: "{}" })).status, 404, "it is off");
  assert.deepEqual(fs.readdirSync(path.join(s.data, "workshop-imports")), []);
});
