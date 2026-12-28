// Run from repository root: node --test app/tests/storage/saved-games-command.test.js
// tools/import_saved_games.js: it keeps away from folders in use, a dry run writes nothing, and its report shows no secret.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { server } = require("../server-test-kit.js");
const Json = require("../../storage/compat/json-text.js");
const Layout = require("../../storage/compat/layout.js");
const Command = require("../../../tools/import_saved_games.js");
const Kit = require("./saved-games-kit.js");
const { folder, tree } = require("./storage-kit.js");

const TOOL = path.join(__dirname, "../../../tools/import_saved_games.js");
const run = (args, env = {}) => { const r = spawnSync(process.execPath, [TOOL, ...args], { encoding: "utf8", env: { ...process.env, DATA_DIR: "", ...env } }); return { code: r.status, out: r.stdout, err: r.stderr.replace(/^.*(ExperimentalWarning|trace-warnings).*\n/gm, "") }; };
const silent = text => { for (const [what, secret] of Object.entries(Kit.SECRETS)) assert.ok(!text.includes(secret), "the report shows " + what); };

test("dry run, copy, copy again, write back: plain reports without a secret, and the source is as it was", t => {
  const root = folder(t), at = n => path.join(root, n);
  fs.mkdirSync(at("source")); Kit.installation(at("source"));
  const was = tree(at("source")), args = ["--source", at("source"), "--target", at("target")];
  const dry = run([...args, "--dry-run"]);
  assert.deepEqual([dry.code, dry.err], [0, ""]);
  assert.match(dry.out, /^found {7}9 games \(9 saved\), 2 room setups, 2 map names, 2 custom entries, 2 saved heroes, 4 backups, /m);
  assert.match(dry.out, /Dry run: nothing was written\.\n$/);
  assert.ok(!fs.existsSync(at("target")));
  const first = run([...args, "--activate"]), again = run(args), back = run(["--target", at("target"), "--export", at("out"), "--source", at("source")]);
  assert.deepEqual([first.code, first.err, again.code, back.code, back.err], [0, "", 0, 0, ""]);
  assert.match(first.out, /: imported, read back whole and the same as the files, in use\n$/);
  assert.match(again.out, /: unchanged, read back whole/);
  assert.match(back.out, /^compared {4}\d+ the same to the last byte, 3 unfinished or empty left out: [^\n]+\n$/m);
  assert.doesNotMatch(back.out, /FAIL/);
  for (const r of [dry, first, again, back]) silent(r.out + r.err);
  assert.deepEqual(tree(at("source")), was);
  fs.writeFileSync(at("out/state.json"), "{}");
  assert.deepEqual(Command.objection({ source: at("source"), target: at("target"), export: at("out") }).includes("not an empty folder"), true);
});

test("a source with something damaged: reported without its contents, copied, and not put in use", t => {
  const root = folder(t), at = n => path.join(root, n);
  fs.mkdirSync(at("source")); Kit.small(at("source"));
  Kit.put(at("source"), "auth.json", '{"sessions":[{"hash":"' + Kit.SECRETS.signIn + '" oops'); Kit.put(at("source"), "state.json", '{"chat":["' + Kit.SECRETS.chat + '"oops');
  Kit.put(at("source"), "games/main/game.json", '{"joinCode":"' + Kit.SECRETS.joinCode + '","dmKeyHash":"' + Kit.SECRETS.keyHash + '"oops');
  for (const more of [["--dry-run"], ["--activate"]]) {
    const r = run(["--source", at("source"), "--target", at("target"), ...more]);
    assert.equal(r.code, 1);
    assert.equal(r.out.match(/^BLOCKS /gm).length, 3, r.out);
    if (more[0] === "--activate") assert.match(r.out, /not in use\nIt cannot be put in use before/);
    silent(r.out + r.err);
  }
});

test("a folder that a server is using is refused, as is the server's own, and folders inside each other", async t => {
  const root = folder(t), at = n => path.join(root, n);
  fs.mkdirSync(at("data")); fs.mkdirSync(at("content"));
  const s = server(t, { root: at("server"), data: at("data"), content: at("content") });
  await s.start();
  if (process.platform === "linux") {
    const r = run(["--source", at("data"), "--target", at("target")]);
    assert.deepEqual([r.code, r.out], [1, ""]);
    assert.match(r.err, /^REFUSED: A server is using /);
    assert.equal(Command.runningServer(at("data")), s.child.pid);
  }
  await s.stop();
  assert.equal(Command.runningServer(at("data")), 0);
  Kit.small(at("data"));
  const no = (opts, env = {}) => Command.objection(opts, { env });
  assert.equal(no({ source: at("data"), target: at("target") }), "");
  assert.match(no({ source: at("data"), target: at("target") }, { DATA_DIR: at("data") }), /own data folder.*Stop the server/);
  assert.match(no({ source: at("content"), target: at("data/x") }, { DATA_DIR: at("data") }), /own data folder/);
  assert.match(no({ source: at("data"), target: at("data/db") }), /folder of its own/);
  assert.match(no({ source: at("data"), target: root }), /folder of its own/);
  assert.match(no({ source: at("nothing") }), /There is no folder/);
  assert.match(no({ source: at("content"), target: at("data") }), /There is a game in/);
  assert.match(no({ target: at("target"), export: at("out") }), /no folder/i);
  fs.mkdirSync(at("target/db"), { recursive: true });
  assert.match(no({ target: at("target"), export: at("out") }), /There is no database/);
  assert.ok(!fs.existsSync(at("target/db/lock.sqlite")));
});

test("wrong arguments are named", () => {
  for (const args of [[], ["--source", "x"], ["--target", "x", "--dry-run"], ["--source"], ["--export", "x"], ["--target", "x", "--export", "y", "--activate"], ["--source", "x", "--target", "y", "--generation", "z"], ["--what"]]) assert.throws(() => Command.parseArgs(args), Error, args.join(" "));
  assert.equal(run([]).code, 2);
});

test("a text is looked at without repeating it: what is wrong, keys that stand twice, numbers that do not fit", () => {
  const problem = v => Json.parseObject(Buffer.from(v)).problem;
  assert.equal(problem(""), "It is empty."); assert.equal(problem("7"), "It holds no object."); assert.equal(problem("\ufeff{}"), "It is not whole JSON.");
  assert.match(problem('{"a":1'), /goes wrong at character \d+ of 6\.$/);
  const of = v => { const { repeated, inexact, depth } = Json.inspect(v); return [repeated, inexact, depth]; };
  assert.deepEqual(of('{"a":{"a":1,"b":[{"a":2},{"a":3}]},"b":"\\"a\\":1,{"}'), [0, 0, 4]);
  assert.deepEqual(of('{"a":1,"\\u0061":2,"b":{"c":1,"c":1}}'), [2, 0, 2]);
  assert.deepEqual(of("[9007199254740991, -9007199254740993, 1e999, 0.1, 1.50, 1e-400, 0.12345678901234567890, 0, -0, 2.5E+3]"), [0, 4, 1]);
  assert.ok(Json.same({ a: [1, { b: null }], c: 0 }, { c: 0, a: [1, { b: null }] }));
  for (const [a, b] of [[{ a: 0 }, { a: -0 }], [{ a: null }, {}], [[1, 2], [2, 1]], [{ a: "1" }, { a: 1 }], [{}, []]]) assert.ok(!Json.same(a, b));
});

test("every path of a data folder has one kind, and what the server does not know is called so", () => {
  const h = "a".repeat(64), of = p => Layout.classify(p).kind;
  for (const [p, kind] of Object.entries({
    "state.json": "live-state", "games/main/game.json": "game-record", "games/main/state.json": "other", "games/g-0123456789/state.json": "live-state", "games/g-0123456789/campaign/state.json": "pinned-campaign",
    "games/active.json": "active-game", "games/notes/state.json": "other", "games/.deleted-g-0123456789-01234567/state.json": "temporary", ["map-configs/" + h + ".json"]: "room-setup", "map-configs/x.json": "other",
    "uploads/a.png": "token-picture", "uploads/sub/a.png": "other", "map-uploads/a.png": "map-picture", "map-uploads/.map-delete-x/a.png": "temporary", "backups/game-1.json": "backup", "backups/other.json": "other", "state-before-reset-1.json": "reset-copy",
    "state.corrupt-1.json": "unread-state", "auth.json": "sign-in", "auth.json.tmp": "temporary", "campaigns/custom/a.new-01234567/x.tmp": "library-campaign", "saved-heroes/x.json": "other", ["saved-heroes/pictures/" + h + ".png"]: "hero-picture", "db/active.json": "database"
  })) assert.equal(of(p), kind, p);
});
