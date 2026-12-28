"use strict";
// docs/engineering/switching-to-the-database.md, done on a temporary installation as it is written: every command of the page is taken
// from the page and run, in its order, with play in between, there and back; the ones for Docker with folders in the place of volumes.
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const { spawnSync } = require("node:child_process");
const { build, until } = require("../storage-fixture-kit.js");
const { fetchTimed } = require("../server-test-kit.js");
const Kit = require("./play-server-kit.js");

const REPO = path.join(Kit.APP, ".."), PAGE = fs.readFileSync(path.join(REPO, "docs/engineering/switching-to-the-database.md"), "utf8").replace(/\r\n/g, "\n");
const EXAMPLE = /diabolic-vtt-backup-2026010\dT183000Z/g;
const [plain, docker] = PAGE.split("\n## With Docker\n"), commands = text => text.split("\n").map(l => l.trim()).filter(l => /^(node tools|docker compose run)/.test(l));

// Runs one command of the page: the folders of the page are those of `places`, and the backup is the newest one there
function runner(f, places, env) {
  const newest = () => fs.readdirSync(places.backups).filter(n => n.startsWith("diabolic-vtt-backup-")).sort().pop();
  return line => {
    const words = line.replace(/^docker compose run .* diabolic-vtt node \/repo\//, "node ").split(" ").slice(1).map(w => w.replace(EXAMPLE, newest));
    const args = words.map(w => { const p = Object.keys(places.at).sort((a, b) => b.length - a.length).find(p => w === p || w.startsWith(p + "/")); return p ? places.at[p]() + w.slice(p.length) : w; });
    const r = spawnSync(process.execPath, [path.join(REPO, args[0]), ...args.slice(1)], { encoding: "utf8", env: { ...process.env, ...Kit.PLAIN, CONTENT_DIR: f.content, EXPERIMENTAL_DATABASE: "", ...env() } });
    assert.equal(r.status, 0, line + "\n" + r.stdout + r.stderr); assert.doesNotMatch(r.stdout, /FAIL|BLOCKS/);
    return r.stdout;
  };
}
// Both players see what they saw; then something is played, also after a new start
async function play(t, f, data, on, seen, text) {
  await Kit.on(t, f, data, { EXPERIMENTAL_DATABASE: on ? "1" : "" });
  const health = await (await fetchTimed(f.s.base + "/api/health")).json(); assert.equal(health.ok, true); assert.equal("database" in health, on);
  const now = await Kit.views(f); assert.deepEqual(now, seen, "as it was before the change");
  let c = await f.screens();
  await f.act(c.one, { type: "chat", text }); await until("everybody hears it", () => Kit.said(c.two, text) && Kit.said(c.dm, text)); Kit.nothingHidden(f, c);
  await f.close(...Object.values(c));
  // a file that has not changed for a while may also be one that a slow disk has not been given yet, and Windows ends a server without its last save
  if (!on) { await until("the line is in the saved game", () => fs.readFileSync(path.join(data, "state.json"), "utf8").includes(text)); await f.settled(path.join(data, "state.json")); }
  await f.s.stop(); await f.s.start();
  c = await f.screens(); assert.equal(Kit.lines(await f.game(c.dm), text), 1, "still there after a new start"); await f.close(...Object.values(c));
  const view = await Kit.views(f); if (!on) await f.settled(path.join(data, "state.json"));
  await f.s.stop(); return view;
}
// An ordinary server on a folder whose games are in the database
function refused(f, data) {
  const r = spawnSync(process.execPath, [path.join(Kit.APP, "server.js")], { encoding: "utf8", timeout: 20000, env: { ...process.env, ...Kit.PLAIN, PORT: "0", CONTENT_DIR: f.content, DATA_DIR: data, EXPERIMENTAL_DATABASE: "" } });
  assert.equal(r.status, 1); assert.match(r.stderr, /THE SERVER DID NOT START/); assert.ok(!fs.existsSync(path.join(data, "state.json")));
}
async function installation(t) {
  const f = await build(t);
  f.get = (get => async (p, h) => p === "/api/health" ? (await fetchTimed(f.s.base + p)).json() : get(p, h))(f.get);
  f.game = async screen => (await fetchTimed(f.s.base + "/api/v1/game/state", { headers: { "x-connection": screen.id } })).json();
  await Kit.on(t, f, f.data); f.seen = await Kit.views(f); await f.settled(); await f.s.stop();
  return f;
}
const files = dir => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => { const p = path.join(e.parentPath, e.name); return p + " " + fs.statSync(p).mtimeMs + " " + fs.statSync(p).size; }).sort();

test("without Docker: every command of the page, play, and back to files with it", Kit.TIME, async t => {
  const f = await installation(t), at = n => path.join(f.root, n), was = files(f.data), places = { backups: at("sets"), at: { "../diabolic-backups": () => at("sets"), "./vtt-data": () => f.data } };
  for (const n of ["vtt-data-db", "vtt-data-check", "vtt-data-files"]) places.at["./" + n] = () => at(n);
  fs.mkdirSync(at("sets"));
  const run = runner(f, places, () => ({ DATA_DIR: "" })), list = commands(plain); assert.equal(list.length, 7);
  assert.match(run(list[0]), /DONE/); assert.match(run(list[1]), /DONE/); assert.match(run(list[2]), /Dry run: nothing was written/);
  assert.match(run(list[3]), /read back whole and the same as the files, not in use/); assert.match(run(list[4]), /^compared /m); assert.match(run(list[5]), /unchanged.*, in use/);
  const played = await play(t, f, at("vtt-data-db"), true, f.seen, "Played from the database.");
  refused(f, at("vtt-data-db"));
  // the check at the end of step 7: a backup of the new folder
  const again = l => run(l.replace("./vtt-data ", "./vtt-data-db ")); assert.match(again(list[0]), /in the database/); assert.match(run(list[1]), /plays from its database/);
  assert.match(run(list[6]), /^exported /m);
  await play(t, f, at("vtt-data-files"), false, played, "And from files again.");
  assert.deepEqual(files(f.data), was, "the old folder is as it was");
  await Kit.on(t, f, f.data); assert.deepEqual(await Kit.views(f), f.seen, "and it still plays");
});

test("with Docker: the same with a new volume at the server's own data folder, each way", Kit.TIME, async t => {
  const f = await installation(t), at = n => path.join(f.root, n), was = files(f.data);
  let volume = f.data; const fresh = n => { fs.mkdirSync(path.join(at(n), "uploads"), { recursive: true }); volume = at(n); }; // as the image makes it
  fs.mkdirSync(at("sets"));
  const places = { backups: at("sets"), at: { "/backups": () => at("sets"), "/data": () => volume, "/tmp/check": () => at("check") } };
  const run = runner(f, places, () => ({ DATA_DIR: volume })), list = commands(docker); assert.equal(list.length, 9);
  assert.match(run(list[0]), /DONE/); assert.match(run(list[1]), /DONE/); assert.match(run(list[2]), /Dry run/);
  assert.throws(() => run(list[3]), /own data folder/, "the volume that is played on is no target"); assert.deepEqual(files(f.data), was);
  fresh("too-early"); fs.mkdirSync(path.join(volume, "backups")); // a server that has nothing to save yet runs on it in another container
  assert.throws(() => run(list[5]), /own data folder.*there is: backups/); assert.deepEqual(fs.readdirSync(volume).sort(), ["backups", "uploads"]);
  fresh("database");
  assert.match(run(list[3]), /not in use/); assert.match(run(list[4]), /^compared /m); assert.match(run(list[5]), /unchanged.*, in use/);
  const played = await play(t, f, volume, true, f.seen, "Played from the database.");
  refused(f, volume);
  assert.throws(() => run(list[5]), /own data folder/, "nor is one whose games are played");
  assert.match(run(list[6]), /^exported /m);
  await new Promise(r => setTimeout(r, 1100)); // the name of a backup has its second
  assert.match(run(list[7]), /DONE/);
  fresh("files"); assert.match(run(list[8]), /DONE/);
  await play(t, f, volume, false, played, "And from files again.");
  assert.deepEqual(files(f.data), was, "the old volume is as it was");
});

test("the page and the program use the same names", () => {
  // tools/ci/docker-switch.js types what the page says for Docker, in real containers: every line of it is known there
  const { there, back } = require("../../../tools/ci/docker-switch.js").steps(PAGE), typed = [...there, ...back];
  assert.deepEqual(typed.filter(l => l.startsWith("docker compose run")), commands(docker)); assert.equal(typed.filter(l => /^[A-Z_]+=/.test(l)).length, 3);
  assert.throws(() => require("../../../tools/ci/docker-switch.js").steps(PAGE.replace("   docker compose up -d\n", "   docker compose up -d; true\n")), /does not know/);
  const compose = fs.readFileSync(path.join(REPO, "docker-compose.yml"), "utf8");
  assert.match(compose, /EXPERIMENTAL_DATABASE: \$\{EXPERIMENTAL_DATABASE:-\}/); assert.match(compose, /DVTT_DATA_VOLUME/);
  for (const [, file] of PAGE.matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g)) assert.ok(fs.existsSync(path.join(REPO, "docs/engineering", file)), file);
});
