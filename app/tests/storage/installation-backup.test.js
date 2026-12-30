// Run from repository root: node --test app/tests/storage/installation-backup.test.js
// tools/installation_backup.js: a set of a whole installation, its check, its drill and its restore, and what each refuses.
// Every folder here is a temporary one.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { DatabaseSync } = require("node:sqlite");
const Tool = require("../../../tools/installation_backup.js");
const Generations = require("../../storage/sqlite/generations.js");
const Client = require("../../storage/sqlite/client.js");
const Fixture = require("../storage-fixture-kit.js");
const { folder, tree, raw } = require("./storage-kit.js");
const Play = require("./play-server-kit.js");
const { NOTE } = require("../../storage/legacy/games-in-database.js");

const ROOT = path.join(__dirname, "../../.."), TOOL = path.join(ROOT, "tools/installation_backup.js"), WINDOWS = process.platform === "win32";
const run = (args, env = {}) => { const r = spawnSync(process.execPath, [TOOL, ...args], { encoding: "utf8", env: { ...process.env, ...env } }); return { code: r.status, out: r.stdout, err: r.stderr }; };
// The same with this process going on meanwhile. Else what it plays stands still, and after 5 s the server has closed the connection its next request takes.
const runBeside = (args, env = {}) => new Promise((done, fail) => { const c = spawn(process.execPath, [TOOL, ...args], { env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] }), r = { out: "", err: "" };
  c.stdout.setEncoding("utf8").on("data", x => r.out += x); c.stderr.setEncoding("utf8").on("data", x => r.err += x); c.on("error", fail).on("close", code => done({ code, ...r })); });
const put = (dir, rel, data = rel) => { const f = path.join(dir, ...rel.split("/")); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); return f; };
const refused = why => e => { assert.ok(e instanceof Tool.Refusal, e.stack); assert.match(e.message, why); return true; };
// A small data folder with both layouts, a folder for the sets, and a backup whose lines are kept
function place(t) {
  const root = folder(t), data = path.join(root, "data"), to = path.join(root, "sets"), said = [];
  fs.mkdirSync(to);
  put(data, "state.json", '{"sheets":[],"tokens":[]}'); put(data, "auth.json", "{}"); put(data, "games/active.json", '{"id":"main"}');
  put(data, "games/g-0123456789/state.json", '{"sheets":[]}'); put(data, "games/g-0123456789/campaign/campaign.json", "{}");
  return { root, data, to, said, text: () => said.join("\n"), backup: more => Tool.backup({ data, to, ...more }, l => said.push(l)), sets: () => fs.readdirSync(to).sort() };
}
const inSet = (set, ...rel) => path.join(set, Tool.DATA, ...rel);
const manifest = set => JSON.parse(fs.readFileSync(path.join(set, Tool.MANIFEST), "utf8"));
// writes the list again with a change, and with a right sum
function relist(set, change) { const { sha256, ...m } = manifest(set); change(m); fs.writeFileSync(path.join(set, Tool.MANIFEST), JSON.stringify({ ...m, sha256: crypto.createHash("sha256").update(JSON.stringify(m)).digest("hex") })); }
const verify = set => Tool.verified(set, () => {});
async function problems(set) { const said = []; await assert.rejects(Tool.verified(set, l => said.push(l)), Tool.Refusal); return said.join("\n"); }
const database = async data => { const { generation } = await Generations.initialise(data, { besideSavedGames: true }); return Generations.databaseFile(data, generation); };
// Replaces a function of fs for one test
function swap(t, name, fn) { const real = fs[name]; fs[name] = (...a) => fn(real, ...a); t.after(() => { fs[name] = real; }); return () => { fs[name] = real; }; }

test("an installation of two games, heroes, library and database is backed up while its server runs, checked, drilled and restored", async t => {
  const f = await Fixture.build(t), to = folder(t), more = folder(t);
  await database(f.data);
  put(f.data, "drawn-maps/a/plan.json", "{}"); fs.mkdirSync(path.join(f.data, "games", f.second.id, "backups"), { recursive: true });
  const before = tree(f.data), env = { CONTENT_DIR: f.content };
  const made = run(["backup", "--data", f.data, "--to", to], env);
  assert.equal(made.code, 0, made.err);
  assert.match(made.out, /2 saved games, with the database/); assert.match(made.out, /PRIVATE/); assert.match(made.out, /does not know.*drawn-maps\/a\/plan\.json/);
  assert.deepEqual(tree(f.data), before, "the data folder is as it was");

  const [name] = fs.readdirSync(to), set = path.join(to, name), list = manifest(set), files = Fixture.listFiles(f.data);
  const db = Object.keys(files).filter(r => r.startsWith("db/") && !/^db\/(active\.json|generations\/[^/]+\/generation\.json)$/.test(r));
  for (const rel of db) delete files[rel]; // the database itself: a copy by SQLite has other bytes; and the lock
  assert.deepEqual(Object.fromEntries(list.files.filter(x => !x.path.endsWith(".sqlite")).map(x => [x.path, { bytes: x.bytes, sha256: x.sha256 }])), files);
  assert.deepEqual(list.leftOut, ["db/lock.sqlite"]);
  assert.equal(list.application, require("../../package.json").version);
  assert.deepEqual(new Set(list.files.map(x => x.kind)), new Set(["unknown", "database", "live-state", "backup", "room-setup", "active-game", "game-record", "pinned-campaign", "library-campaign", "saved-hero", "token-picture"]));
  if (process.platform !== "win32") for (const e of fs.readdirSync(set, { recursive: true })) assert.equal(fs.statSync(path.join(set, e)).mode & 0o077, 0, e + " is for the owner only");

  const kept = tree(set), left = () => fs.readdirSync(more);
  assert.equal(run(["verify", "--set", set]).code, 0);
  const drill = run(["drill", "--set", set], { ...env, TMPDIR: more, TEMP: more, TMP: more, DM_PASSPHRASE: "", AUTH_MODE: "protected" });
  assert.equal(drill.code, 0, drill.err); assert.match(drill.out, /opened "Harbour night": 1 character sheet/); assert.match(drill.out, /DONE/);
  assert.deepEqual(left(), [], "the drill leaves nothing");
  assert.deepEqual(tree(set), kept, "checking and drilling change nothing in the set");

  const target = path.join(more, "new"), restored = run(["restore", "--set", set, "--to", target]);
  assert.equal(restored.code, 0, restored.err); assert.match(restored.out, /DATA_DIR/);
  assert.deepEqual(tree(target), tree(path.join(set, Tool.DATA)));
  assert.ok(fs.statSync(path.join(target, "games", f.second.id, "backups")).isDirectory(), "an empty folder too");
  const s = await Client.open(target); assert.equal(s.health().state, "open"); await s.close();
  const again = run(["restore", "--set", set, "--to", f.data]);
  assert.equal(again.code, 1); assert.match(again.err, /Nothing is ever restored over one/);
});

test("files that change together during the backup are never mixed: only what changed is copied again", async t => {
  const p = place(t);
  for (let i = 0; i < 300; i++) put(p.data, "campaigns/custom/x/" + i + ".md");
  // another process saves two files again and again, one after the other, with a pause as the server has
  const child = spawn(process.execPath, ["-e", `const fs = require("node:fs"), [a, b] = process.argv.slice(1); let n = 0;
    const save = f => { fs.writeFileSync(f + ".tmp", String(n)); require(${JSON.stringify(path.join(ROOT, "app/engine/safe-write.js"))}).move(f + ".tmp", f); }; // as the server: Windows refuses it while the backup reads f
    setInterval(() => { n++; save(a); save(b); if (n === 1) console.log("on"); }, 300);`, path.join(p.data, "auth.json"), path.join(p.data, "map-names.json")], { stdio: ["ignore", "pipe", "inherit"] });
  t.after(() => child.kill("SIGKILL"));
  await new Promise(done => child.stdout.once("data", done));
  const numbers = new Set();
  for (let i = 0; i < 4; i++) {
    const set = await p.backup(), read = rel => fs.readFileSync(inSet(set, rel), "utf8");
    assert.equal(read("auth.json"), read("map-names.json")); numbers.add(read("auth.json"));
  }
  assert.ok(numbers.size > 1, "it did change meanwhile");
});

test("a folder that never comes to rest is not backed up, and nothing is left", async t => {
  const p = place(t); let n = 0;
  const timer = setInterval(() => put(p.data, "state.json", '{"n":' + n++ + "}"), 5); t.after(() => clearInterval(timer));
  await assert.rejects(p.backup(), refused(/did not stay the same.*state\.json.*Stop the server/));
  assert.deepEqual(p.sets(), []);
});

test("a file that goes away, or is changed while it is read, is copied as it is in the end", async t => {
  const p = place(t); put(p.data, "uploads/gone.png"); const text = put(p.data, "uploads/long.png", "a".repeat(3000000));
  swap(t, "readSync", (real, ...a) => { const n = real(...a); if (n === 1 << 20 && fs.existsSync(path.join(p.data, "uploads/gone.png"))) { fs.unlinkSync(path.join(p.data, "uploads/gone.png")); fs.appendFileSync(text, "b"); } return n; });
  const set = await p.backup();
  assert.equal(fs.readFileSync(inSet(set, "uploads/long.png"), "utf8").length, 3000001);
  assert.ok(!fs.existsSync(inSet(set, "uploads/gone.png"))); assert.ok(!manifest(set).files.some(f => f.path.includes("gone")));
  await verify(set);
});

test("a database that another process writes to during the backup is copied whole", async t => {
  const p = place(t), file = await database(p.data);
  const child = spawn(process.execPath, ["--no-warnings", "-e", `const { DatabaseSync } = require("node:sqlite"), db = new DatabaseSync(process.argv[1]);
    db.exec("PRAGMA journal_mode = WAL; CREATE TABLE a (n INTEGER, pad TEXT) STRICT; CREATE TABLE b (n INTEGER) STRICT"); let n = 0; console.log("on");
    const step = () => { for (let i = 0; i < 20; i++) { n++; db.exec("BEGIN; INSERT INTO a VALUES (" + n + ", hex(randomblob(2000))); INSERT INTO b VALUES (" + n + "); COMMIT"); } setImmediate(step); }; step();`, file], { stdio: ["ignore", "pipe", "inherit"] });
  t.after(() => child.kill("SIGKILL"));
  await new Promise(done => child.stdout.once("data", done));
  const counts = [];
  for (let i = 0; i < 3; i++) {
    const set = await p.backup(), copy = inSet(set, path.relative(p.data, file));
    assert.deepEqual(fs.readdirSync(path.dirname(copy)).sort(), ["diabolic.sqlite", "generation.json"], "one file, with no log");
    const db = new DatabaseSync(copy, { readOnly: true }), one = q => Object.values(db.prepare(q).get())[0];
    counts.push(one("SELECT max(n) FROM a")); assert.equal(one("SELECT max(n) FROM b"), counts.at(-1)); assert.equal(one("SELECT count(*) FROM a"), counts.at(-1));
    db.close();
  }
  assert.ok(counts[2] > counts[0], "it was written meanwhile");
});

test("a crashed server's log is in the copy, and a database that needs recovery stops the backup", async t => {
  const p = place(t), file = await database(p.data);
  spawnSync(process.execPath, ["--no-warnings", "-e", `const db = new (require("node:sqlite").DatabaseSync)(process.argv[1]); db.exec("CREATE TABLE late (n INTEGER) STRICT; INSERT INTO late VALUES (7)"); process.kill(process.pid, "SIGKILL")`, file]);
  assert.ok(fs.statSync(file + "-wal").size > 0, "the log is there");
  const db = new DatabaseSync(inSet(await p.backup(), path.relative(p.data, file)), { readOnly: true });
  assert.equal(db.prepare("SELECT n FROM late").get().n, 7); db.close();
  fs.unlinkSync(path.join(p.data, "db/active.json"));
  await assert.rejects(p.backup(), refused(/needs recovery first/));
  assert.equal(p.sets().length, 1);
});

test("a link, wherever it leads, and what is no file stop the backup with their name", async t => {
  const p = place(t), secret = put(p.root, "outside/secret.txt"), link = path.join(p.data, "uploads");
  for (const target of WINDOWS ? [path.dirname(secret), path.join(p.root, "nowhere")] : [path.dirname(secret), secret, "state.json", "nowhere"]) { // without more rights Windows links only folders
    fs.symlinkSync(target, link, "junction");
    await assert.rejects(p.backup(), refused(/uploads is a link/));
    fs.unlinkSync(link);
  }
  if (!WINDOWS) { // there is no such file on a Windows disk
    assert.equal(spawnSync("mkfifo", [link]).status, 0);
    await assert.rejects(p.backup(), refused(/uploads is not an ordinary file/));
  }
  assert.deepEqual(p.sets(), []);
});

test("every file keeps its date, in the set and restored: the DM's list of earlier moments of a game goes by it", async t => {
  const p = place(t), date = i => Date.UTC(2026, 0, 2, 3, 4, 5, 6) + i * 86400000, days = [2, 0, 1], rel = i => "backups/game-" + i + ".json", dates = dir => days.map(i => fs.statSync(path.join(dir, rel(i))).mtime.getTime());
  // a disk keeps finer times than a millisecond, and the list rounds them: a copy that cut them off would be one earlier
  for (const i of days) fs.utimesSync(put(p.data, rel(i), "{}"), new Date(), (date(i) - 0.3) / 1000);
  const set = await p.backup(), target = path.join(p.root, "new");
  assert.deepEqual(dates(inSet(set)), days.map(date));
  await Tool.restore({ set, to: target }, () => {});
  assert.deepEqual(dates(target), days.map(date));
});

test("odd names, long paths and empty files come back as they were; a name that is no text is refused", async t => {
  const p = place(t), odd = ["Ünï çødé 火 🐉.md", " leading space", "$(touch x) `y` & 'z'.md", "%2e%2e", "-rf", ".hidden", "empty"];
  if (process.platform !== "win32") odd.push('a "quoted" back\\slash.md', "line\nbreak", "colon:star*?.md", "trailing. ", "\u001b[31mred");
  for (const n of odd) put(p.data, "odd/" + n, n === "empty" ? "" : n);
  put(p.data, "odd/" + Array.from({ length: 12 }, (_, i) => "a long folder name of this campaign, number " + i + " " + "x".repeat(60)).join("/") + "/end.md");
  const set = await p.backup(), target = path.join(p.root, "new");
  assert.doesNotMatch(p.text(), /\u001b|line\nbreak/, "a name cannot act on the terminal");
  await Tool.restore({ set, to: target }, () => {});
  assert.deepEqual(tree(target), tree(p.data));
  if (process.platform === "linux") {
    fs.writeFileSync(Buffer.concat([Buffer.from(p.data + "/"), Buffer.from([0x66, 0xff, 0xfe])]), "x");
    await assert.rejects(p.backup(), refused(/not readable text/));
  }
});

test("only leftovers of the program's own unfinished steps are left out, and said", async t => {
  const p = place(t), left = ["state.json.tmp", ".import-check-0123456789ab/a", ".campaign-copy-0123456789ab/a", ".export-0123456789ab.zip", ".map-upload-a1B2c3/image.tmp", ".map-delete-a1B2c3/image", "games/.new-g-0123456789/game.json",
    "games/.deleted-g-0123456789-01234567/state.json", "campaigns/custom/x.new-01234567/a", "campaigns/custom/x.save-01234567/a", "campaigns/custom/x.deleted-01234567/a"];
  const kept = ["campaigns/custom/x.old-01234567/campaign.json", ".exported", "campaigns/custom/renew/a.md", "state.corrupt-2026.json", "state-before-reset-2026.json", "backups/game-1.json"];
  for (const rel of [...left, ...kept]) put(p.data, rel);
  const set = await p.backup(), list = manifest(set), files = list.files.map(f => f.path);
  for (const rel of kept) assert.ok(files.includes(rel), rel);
  assert.deepEqual(list.leftOut.sort(), left.map(r => r.replace(/^((?:games\/|campaigns\/custom\/)?[^/]+).*/, "$1")).sort());
  assert.equal(files.length, kept.length + 5);
  assert.match(p.text(), /left out, only temporary: \.campaign-copy-0123456789ab, .* and 1 more/);
});

test("a backup that is killed halfway is no set, is never taken for one, and does not hinder the next", async t => {
  const p = place(t);
  for (let i = 0; i < 3000; i++) put(p.data, "campaigns/custom/x/" + i + ".md");
  const child = spawn(process.execPath, [TOOL, "backup", "--data", p.data, "--to", p.to], { stdio: "ignore" }), ended = new Promise(done => child.once("exit", done));
  t.after(() => child.kill("SIGKILL"));
  await Fixture.until("half of it is there", () => { const [s] = p.sets(); try { return s && fs.readdirSync(inSet(path.join(p.to, s), "campaigns/custom/x")).length > 100; } catch { return false; } });
  child.kill("SIGKILL"); await ended;
  const [half] = p.sets(), dir = path.join(p.to, half);
  await assert.rejects(verify(dir), refused(/never finished/));
  await assert.rejects(Tool.restore({ set: dir, to: path.join(p.root, "new") }, () => {}), refused(/never finished/));
  assert.ok(!fs.existsSync(path.join(p.root, "new")));
  await new Promise(r => setTimeout(r, 1100)); // a name of its own
  await verify(await p.backup({ keep: 1 }));
  assert.match(p.text(), new RegExp("Never finished.*" + half)); assert.ok(fs.existsSync(dir), "it is not removed: it may be another backup that is running");
});

test("a set that is not as its list says is found out: a changed byte, a missing, an extra, a changed list, a newer format", async t => {
  const p = place(t), good = await p.backup(); let n = 0;
  const spoiled = fn => { const set = path.join(p.root, "spoiled-" + n++); fs.cpSync(good, set, { recursive: true }); fn(set); return set; };
  assert.match(await problems(spoiled(s => fs.writeFileSync(inSet(s, "state.json"), '{"sheets":[],"tokens":{}}'))), /state\.json is damaged/);
  assert.match(await problems(spoiled(s => fs.unlinkSync(inSet(s, "auth.json")))), /auth\.json is missing/);
  assert.match(await problems(spoiled(s => put(s, "data/uploads/new.png"))), /uploads\/new\.png is in the set and not in its list/);
  assert.match(await problems(spoiled(s => put(s, "notes.txt"))), /notes\.txt is in the set/);
  assert.match(await problems(spoiled(s => relist(s, m => { m.files[0].path = "../../escape"; }))), /leads out of the folder/);
  assert.match(await problems(spoiled(s => { fs.unlinkSync(inSet(s, "auth.json")); fs.symlinkSync(WINDOWS ? p.data : path.join(p.data, "auth.json"), inSet(s, "auth.json"), "junction"); })), /auth\.json is a link/);
  for (const [why, fn] of [[/newer version.*format 2.*9\.0\.0 or newer/, s => relist(s, m => { m.format = 2; m.application = "9.0.0"; })], [/changed after it was written/, s => { const f = path.join(s, Tool.MANIFEST); fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace('"live-state"', '"live-stale"')); }],
    [/manifest\.json is damaged/, s => fs.truncateSync(path.join(s, Tool.MANIFEST), 200)], [/never finished/, s => fs.unlinkSync(path.join(s, Tool.MANIFEST))], [/not the list of a backup set/, s => fs.writeFileSync(path.join(s, Tool.MANIFEST), "{}")]]) {
    const set = spoiled(fn), to = path.join(p.root, "never");
    await assert.rejects(verify(set), refused(why)); await assert.rejects(Tool.restore({ set, to }, () => {}), refused(why)); assert.ok(!fs.existsSync(to));
  }
});

test("the database in a set is checked inside, not only by its sum", async t => {
  const p = place(t), file = path.relative(p.data, await database(p.data)).split(path.sep).join("/"), set = await p.backup(), copy = inSet(set, file);
  const relisted = () => relist(set, m => { const f = m.files.find(x => x.path === file), b = fs.readFileSync(copy); f.bytes = b.length; f.sha256 = crypto.createHash("sha256").update(b).digest("hex"); });
  const change = sql => { const db = new DatabaseSync(copy); db.exec("PRAGMA foreign_keys = OFF; " + sql); db.close(); relisted(); };
  change("CREATE TABLE up (id INTEGER PRIMARY KEY); CREATE TABLE down (id INTEGER REFERENCES up (id)); INSERT INTO down VALUES (5)");
  assert.match(await problems(set), /point at nothing/);
  change("DELETE FROM down; PRAGMA user_version = 99");
  assert.match(await problems(set), /newer version/i);
  const b = fs.readFileSync(copy); b.fill(0x5a, 4096, 4096 * 3); fs.writeFileSync(copy, b); relisted();
  assert.match(await problems(set), /did not pass its check/);
});

test("a saved game that was damaged already does not stop the backup, and every step says so", async t => {
  const p = place(t); put(p.data, "games/g-0123456789/state.json", '{"sheets":[');
  const set = await p.backup(); assert.match(p.text(), /WARNING.*g-0123456789.*already damaged/); assert.deepEqual(manifest(set).unreadableGames, ["g-0123456789"]);
  const said = []; await Tool.verified(set, l => said.push(l)); assert.match(said.join("\n"), /WARNING.*g-0123456789/);
});

test("a restore goes only into a new or empty folder, and half of one never looks like an installation", async t => {
  const p = place(t), set = await p.backup(), quiet = () => {}, full = path.join(p.root, "full"); put(full, "a/b/note.txt");
  for (const [to, why] of [[full, /is not empty/], [p.data, /installation in/], [path.join(p.data, "sub"), /installation in/], [path.join(set, "x"), /apart/], [p.to, /apart/]]) await assert.rejects(Tool.restore({ set, to }, quiet), refused(why));
  assert.deepEqual(fs.readdirSync(full, { recursive: true }).length, 3);
  const empty = path.join(p.root, "empty"); fs.mkdirSync(path.join(empty, "uploads"), { recursive: true }); // as a new Docker volume is
  await Tool.restore({ set, to: empty }, quiet); assert.deepEqual(tree(empty), tree(p.data));

  const back = swap(t, "writeSync", (real, ...a) => { if (fs.existsSync(path.join(p.root, "half", Tool.STAGE, "games"))) throw Object.assign(new Error("full"), { code: "ENOSPC" }); return real(...a); });
  await assert.rejects(Tool.restore({ set, to: path.join(p.root, "half") }, quiet), refused(/no room left/)); back();
  assert.ok(!fs.existsSync(path.join(p.root, "half")), "what was begun is removed");
  put(p.root, "killed/" + Tool.STAGE + "/state.json");
  await assert.rejects(Tool.restore({ set, to: path.join(p.root, "killed") }, quiet), refused(/never finished/));
});

test("a target that is missing, full, not writable, a file or in the data folder is refused, and nothing is left", async t => {
  const p = place(t), back = (to, why) => assert.rejects(Tool.backup({ data: p.data, to }, () => {}), refused(why));
  await back(path.join(p.root, "none"), /There is no folder/);
  await back(put(p.root, "file"), /is not a folder/);
  await back(p.data, /is in the data folder/); await back(path.join(p.data, "games"), /is in the data folder/);
  fs.symlinkSync(path.join(p.data, "games"), path.join(p.root, "link"), "junction"); await back(path.join(p.root, "link"), /is in the data folder/);
  let left = 30;
  let undo = swap(t, "writeSync", (real, fd, b, at) => { if (left <= 0) throw Object.assign(new Error("full"), { code: "ENOSPC" }); const n = real(fd, b, at, Math.min(left, b.length - at)); left -= n; return n; });
  await back(p.to, /no room left/); undo(); assert.deepEqual(p.sets(), []);
  undo = swap(t, "statfsSync", () => ({ blocks: 100, bavail: 0, bsize: 4096 })); await back(p.to, /not enough room/); undo();
  undo = swap(t, "mkdirSync", (real, d, ...a) => { if (String(d).startsWith(fs.realpathSync.native(p.to))) throw Object.assign(new Error("no"), { code: "EACCES" }); return real(d, ...a); }); await back(p.to, /Nothing can be written/); undo();
  fs.mkdirSync(path.join(p.root, "nothing", "uploads"), { recursive: true });
  await assert.rejects(Tool.backup({ data: path.join(p.root, "nothing"), to: p.to }, () => {}), refused(/nothing to back up/));
  assert.deepEqual(p.sets(), []);
});

test("--keep removes only this command's own older complete sets of the same data folder", async t => {
  const p = place(t), other = place(t), date = (set, d) => relist(set, m => { m.createdAt = d; });
  const oldest = await p.backup(), older = await p.backup(), foreign = path.join(p.to, "diabolic-vtt-backup-20200101T000000Z");
  date(oldest, "2026-01-01T00:00:00.000Z"); date(older, "2026-01-02T00:00:00.000Z");
  fs.cpSync(await other.backup(), foreign, { recursive: true }); relist(foreign, m => { m.name = path.basename(foreign); m.createdAt = "2020-01-01T00:00:00.000Z"; });
  fs.mkdirSync(path.join(p.to, "diabolic-vtt-backup-20200102T000000Z")); fs.cpSync(oldest, path.join(p.to, "my copy"), { recursive: true }); put(p.to, "notes.txt");
  await p.backup(); assert.ok(fs.existsSync(oldest), "nothing is removed unasked");
  const newest = await p.backup({ keep: 3 });
  assert.ok(!fs.existsSync(oldest)); assert.ok(fs.existsSync(older)); assert.ok(fs.existsSync(newest));
  for (const n of [path.basename(foreign), "diabolic-vtt-backup-20200102T000000Z", "my copy", "notes.txt"]) assert.ok(p.sets().includes(n), n + " stays");
});

test("the command line: nothing is guessed, and what is wrong is said with 2", () => {
  const ok = Tool.parseArgs(["backup", "--data", "a", "--to", "b", "--keep", "7"]);
  assert.deepEqual(ok, { command: "backup", data: path.resolve("a"), to: path.resolve("b"), keep: 7 });
  for (const [args, why] of [[[], /say one of/], [["constructor"], /say one of/], [["backup", "--to", "b"], /needs --data/], [["backup", "--data", "a"], /needs --to/], [["restore", "--set", "a"], /needs --to/], [["verify"], /needs --set/], [["verify", "--set"], /needs a folder/],
    [["verify", "--set", "a", "--to", "b"], /unknown argument/], [["backup", "--data", "a", "--to", "b", "--keep", "0"], /1 or more/]]) assert.throws(() => Tool.parseArgs(args), why);
  const r = run(["backup"], { DATA_DIR: "/data" }); assert.equal(r.code, 2); assert.match(r.err, /usage error.*none is guessed/);
});

test("names that Windows does not allow are refused there, and every kind is one of the inventory's", () => {
  for (const rel of ["a:b", "con", "x/NUL.txt", "a\\b", "dot.", "space ", "q?"]) { assert.match(Tool.pathProblem(rel, "win32"), /Windows/, rel); assert.equal(Tool.pathProblem(rel, "linux"), ""); }
  for (const rel of ["", "/a", "a//b", "../a", "a/./b", "a\0", 5]) assert.match(Tool.pathProblem(rel, "linux"), /leads out/, String(rel));
  assert.equal(Tool.pathProblem("games/g-0123456789/campaign/00 Quay map.png", "win32"), "");
  const doc = fs.readFileSync(path.join(ROOT, "docs/engineering/storage-inventory.md"), "utf8");
  for (const [kind] of Tool.KINDS) assert.ok(doc.includes("\n| `" + kind + "` |"), kind);
});

test("an installation whose games live in the database: backed up while it is played, checked, drilled with the switch on, restored and played on", Play.TIME, async t => {
  const f = await Play.taken(t), to = folder(t), env = { CONTENT_DIR: f.content }, c = await f.screens();
  let going = true, n = 0;
  const playing = (async () => { while (going) { await f.act(c.one, { type: "chat", text: "Line " + ++n }); await new Promise(r => setTimeout(r, 30)); } })();
  const made = await runBeside(["backup", "--data", f.data, "--to", to], env), during = n;
  assert.ok(during > 1, "it was played meanwhile"); assert.equal(made.code, 0, made.err); assert.match(made.out, /2 saved games, in the database/); assert.doesNotMatch(made.out, /does not know/);
  await new Promise(r => setTimeout(r, 100)); going = false; await playing;
  const [name] = fs.readdirSync(to), set = path.join(to, name), kept = tree(set);
  const verified = run(["verify", "--set", set]); assert.equal(verified.code, 0, verified.err); assert.match(verified.out, /2 saved games, in the database/);
  const drill = run(["drill", "--set", set], { ...env, EXPERIMENTAL_DATABASE: "" });
  assert.equal(drill.code, 0, drill.err); assert.match(drill.out, /plays from its database/); assert.match(drill.out, /opened "Harbour night": 1 character sheet/); assert.match(drill.out, /DONE/);
  assert.deepEqual(tree(set), kept, "checking and drilling change nothing in the set");
  // it goes on as it was at that moment, under the switch only
  const target = path.join(folder(t), "new"), restored = run(["restore", "--set", set, "--to", target]);
  assert.equal(restored.code, 0, restored.err); assert.match(restored.out, /EXPERIMENTAL_DATABASE=1/);
  await f.close(...Object.values(c));
  await Play.on(t, f, target, { EXPERIMENTAL_DATABASE: "1" });
  const now = await f.screens(), chat = (await f.game(now.dm)).chat.filter(l => /^Line \d+$/.test(l.text)).map(l => l.text);
  assert.deepEqual(chat, chat.map((_, i) => "Line " + (i + 1)), "whole up to one moment"); assert.ok(chat.length <= n);
  await f.act(now.one, { type: "chat", text: "Restored." });
  await Fixture.until("it is heard", () => Play.said(now.two, "Restored."));
});

test("a set of a database that was never started has its pictures in the store; a game or a stored file that is spoiled is found", async t => {
  const root = folder(t), files = path.join(root, "files"), data = path.join(root, "data"), to = path.join(root, "sets"), said = [];
  fs.mkdirSync(files); fs.mkdirSync(to); require("./saved-games-kit.js").installation(files); Play.tool("--source", files, "--target", data, "--activate");
  await assert.rejects(Tool.backup({ data: path.join(root, "nothing"), to }), refused(/no folder/));
  const set = await Tool.backup({ data, to }, l => said.push(l));
  assert.match(said.join("\n"), /9 saved games, in the database/);
  const spoiled = (n, fn) => { const s = path.join(root, "spoiled-" + n); fs.cpSync(set, s, { recursive: true }); fn(s); const m = manifest(s); relist(s, m2 => { for (const x of m2.files) { const b = fs.existsSync(inSet(s, x.path)) && fs.readFileSync(inSet(s, x.path)); if (b) Object.assign(x, { bytes: b.length, sha256: crypto.createHash("sha256").update(b).digest("hex") }); } m2.files = m2.files.filter(x => fs.existsSync(inSet(s, x.path))); }); return m && s; };
  const asset = manifest(set).files.find(x => x.path.startsWith("db/assets/") && x.bytes > 60).path, db = manifest(set).files.find(x => x.path.endsWith("diabolic.sqlite")).path;
  assert.match(await problems(spoiled(1, s => fs.writeFileSync(inSet(s, asset), "x"))), /The stored file of .* is missing or damaged/);
  assert.match(await problems(spoiled(2, s => raw(inSet(s, db), d => d.exec("PRAGMA foreign_keys = OFF; DELETE FROM rulesets")))), /did not pass its check/);
  assert.match(await problems(spoiled(3, s => fs.rmSync(inSet(s, "db", "generations"), { recursive: true }))), /games are in a database, and the set has none/);
  assert.ok(manifest(set).files.some(x => x.path === NOTE));
});
