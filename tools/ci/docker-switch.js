#!/usr/bin/env node
// Runs the part "With Docker" of docs/engineering/switching-to-the-database.md from start to finish in real containers, there and
// back: the commands and the lines for .env are taken from the page. In between it plays, kills the container in the middle of
// actions, and goes the ways on which a person goes wrong. Exits 0 when everything was as the page says, 1 when not, 2 on bad usage.
//
//   node tools/ci/docker-switch.js
//
// It needs Docker with the Compose plugin, port 30000 and about 2 GB, and takes about two minutes. It works on a copy of this checkout
// in a temporary folder, with an image of its own. The page's names of containers and volumes are those of a real installation, so it
// does nothing when one of them is there already; at the end it removes what it made, also after a failure. Node built-ins only.
"use strict";
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const zlib = require("node:zlib");
const { spawn, spawnSync } = require("node:child_process");
const { waitHealthy } = require("./smoke-health.js");

const REPO = path.resolve(__dirname, "..", ".."), PAGE = "docs/engineering/switching-to-the-database.md";
// where the table is: docker-switch-by-itself.js, which uses the functions below, has another place
const AT = { base: "http://127.0.0.1:30000" };
const SERVER = "diabolic-vtt", OLD = "diabolic-vtt-data", DATABASE = "diabolic-vtt-database", FILES = "diabolic-vtt-files", USED = "diabolic-vtt-check-used";
const CONTAINERS = [SERVER, "diabolic-vtt-backup", "diabolic-vtt-import"], VOLUMES = [OLD, DATABASE, FILES, USED], EXAMPLE = /diabolic-vtt-backup-2026010\dT183000Z/g;

// ---------- the page ----------
// What a person types: the lines of the code blocks, and the lines for .env, also the one in a sentence of the way back. Nothing else
// of the page is ever run: a line of another kind stops this, so that whoever changes the page looks here too.
function steps(page) {
  const part = page.replace(/\r\n/g, "\n").split("\n## With Docker\n")[1]?.split("\n## ")[0] || "", [there, back] = part.split("\n### Back to files with Docker\n").map(text => {
    const out = [];
    for (const [, block, inline] of text.matchAll(/^ *```\n([\s\S]*?)^ *```$|`(DVTT_DATA_VOLUME=[^`]+)`/gm)) for (const l of (block || inline).split("\n").map(l => l.trim()).filter(Boolean)) {
      if (!/^(mkdir \.\.\/[\w-]+|docker compose (down|up -d|run --rm --no-deps --name [\w-]+( -v "\$\{PWD\}[\w./-]*:[\w./:-]+")+ diabolic-vtt node \/repo\/tools\/\w+\.js [\w\s./-]+)|DVTT_DATA_VOLUME=[\w-]+|EXPERIMENTAL_DATABASE=1)$/.test(l)) throw new Error("a line of the page that this check does not know: " + l);
      out.push(l);
    }
    return out;
  });
  if (!back) throw new Error("the page has no part With Docker, or no way back");
  return { there, back };
}

// ---------- Docker ----------
const say = line => console.log(line);
const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(COMPOSE_|DVTT_|OLLAMA_|EXPERIMENTAL_DATABASE$)/.test(k)));
function run(command, args, { cwd = os.tmpdir(), ok = true } = {}) {
  const r = spawnSync(command, args, { cwd, encoding: "utf8", env: clean, timeout: 300000, stdio: ["ignore", "pipe", "pipe"] });
  if (r.error) throw r.error;
  const out = r.stdout + r.stderr;
  if (ok) assert.equal(r.status, 0, [command, ...args].join(" ") + "\n" + out);
  return { status: r.status, out };
}
const docker = (...args) => run("docker", args).out.trim();
const names = what => docker(...(what === "volumes" ? ["volume", "ls", "--format", "{{.Name}}"] : ["ps", "-a", "--format", "{{.Names}}"])).split("\n");

function checkout(image) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "diabolic-vtt-docker-")), project = path.join(root, "project"), env = {};
  fs.mkdirSync(project);
  for (const n of ["app", "tools", "campaigns", "VTT Engine", "docker-compose.yml", ".dockerignore", "LICENSE", "LICENSE-CONTENT", "LICENSE-SRD.md", "THIRD-PARTY-NOTICES.md", "ASSET-LICENSES.md"]) fs.cpSync(path.join(REPO, n), path.join(project, n), { recursive: true });
  // Compose reads this beside docker-compose.yml: the image has a name of its own, and only this computer reaches the port
  fs.writeFileSync(path.join(project, "docker-compose.override.yml"), `services:\n  diabolic-vtt:\n    image: ${image}\n    ports: !override ["127.0.0.1:30000:3000"]\n`);
  const p = { root, project, set: "" };
  p.env = (name, value) => { if (value) env[name] = value; else delete env[name]; fs.writeFileSync(path.join(project, ".env"), Object.entries(env).map(e => e.join("=") + "\n").join("")); };
  // One line as a person does it, with the name of the backup that was printed last in the place of the example
  p.type = (line, how) => {
    const [, name, value] = /^([A-Z_]+)=(.+)$/.exec(line) || [];
    if (name) { say("  .env  " + line); p.env(name, value); return { status: 0, out: "" }; }
    say("  $ " + line.replace(/ -v "[^"]+"/g, "").slice(0, 150));
    const r = run("bash", ["-c", line.replace(EXAMPLE, p.set)], { cwd: project, ...how });
    if (/ backup --data /.test(line) && r.status === 0) p.set = /^DONE {2}\/backups\/(diabolic-vtt-backup-[\w-]+)$/m.exec(r.out)[1];
    return r;
  };
  p.compose = (...args) => run("docker", ["compose", ...args], { cwd: project });
  return p;
}
// What is in a volume, by a look from outside: every file with its owner, size, time and digest
const listing = (image, volume) => docker("run", "--rm", "--network", "none", "-v", volume + ":/look:ro", image, "sh", "-c", "cd /look && find . -exec stat -c '%u:%g %s %Y %n' {} + | sort -k4 && find . -type f -exec sha256sum {} + | sort -k2");
const foreign = list => list.split("\n").filter(l => /^\d+:\d+ /.test(l) && !l.startsWith("1000:1000 "));

// ---------- the table ----------
function picture(width, height) {
  const chunk = (name, data) => { const b = Buffer.concat([Buffer.from(name), data]), out = Buffer.alloc(b.length + 8); out.writeUInt32BE(data.length); b.copy(out, 4); out.writeUInt32BE(zlib.crc32(b), b.length + 4); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(width); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = 2;
  const rows = Buffer.concat(Array.from({ length: height }, (_, y) => Buffer.from([0, ...Array.from({ length: width }, (_, x) => [x & 255, y & 255, 90]).flat()])));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}
// Connection: close, as a connection that is kept is gone after a command that took a while
async function ask(where, { body, headers = {}, raw = false } = {}) {
  const r = await fetch(AT.base + where, { method: body === undefined ? "GET" : "POST", headers: { Connection: "close", ...headers }, body: body === undefined || Buffer.isBuffer(body) ? body : JSON.stringify(body), signal: AbortSignal.timeout(120000) });
  const bytes = Buffer.from(await r.arrayBuffer());
  assert.ok(r.ok, where + ": " + r.status + " " + bytes.toString("utf8", 0, 300));
  if (raw) return bytes;
  try { return JSON.parse(bytes); } catch { return bytes.toString(); }
}
function screen(role, name, query) {
  return new Promise((resolve, reject) => {
    const req = http.get(AT.base + "/api/events?role=" + role + "&name=" + encodeURIComponent(name) + query, res => {
      let rest = "";
      res.setEncoding("utf8"); res.on("error", () => {}); res.on("close", () => reject(new Error("the screen of " + name + " was closed")));
      res.on("data", d => {
        rest += d;
        for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
          const m = rest.startsWith("data: ") ? JSON.parse(rest.slice(6, i)) : {};
          if (m.type === "refused") reject(new Error(name + " was refused: " + m.message));
          if (m.type === "hello") { const headers = { "x-connection": m.you.connection }; resolve({ hello: m, headers, close: () => req.destroy(), act: (a, more) => ask("/api/action", { body: a, headers: { ...headers, ...more } }) }); }
        }
      });
    });
    req.on("error", reject);
  });
}
const wait = ms => new Promise(r => setTimeout(r, ms));
async function up(database) {
  const h = await waitHealthy(AT.base, 90);
  assert.ok(h.ok, "the tabletop did not start: " + h.last + "\n" + run("docker", ["logs", "--tail", "30", SERVER], { ok: false }).out);
  assert.equal("database" in JSON.parse(h.last), database, "/api/health has a part named database: " + h.last);
}
const open = (g, keys) => ask("/api/games/" + g.id + "/resume", { body: {}, headers: { "x-game-key": keys } });

// Two games with a DM and players, heroes, a map and a picture of their own, and a copy of one of them
async function installation() {
  const games = [], keys = () => games.map(g => g.dmKey).join(",");
  for (const [ref, name, hero] of [["mounted/starter-campaign", "Cottage night", "Mira"], ["mounted/winter-wonderland", "Winter night", "Bram"]]) {
    const { game, dmKey } = await ask("/api/games", { body: { campaign: ref, name }, headers: { "x-game-key": keys() } }), g = { id: game.id, name, dmKey, code: game.joinCode, hero: "hero-" + hero.toLowerCase() + "-0001" };
    games.push(g);
    const dm = await screen("dm", "Test DM", "&gamekey=" + dmKey), one = await screen("player", "Player One", "&code=" + g.code), two = await screen("player", "Player Two", "&code=" + g.code);
    const post = (where, name, body) => ask(where, { body, headers: { ...dm.headers, "Content-Type": "image/png", [where === "/api/upload" ? "x-name" : "x-map-name"]: name } });
    g.token = (await post("/api/upload", hero, picture(40, 40))).url; g.map = (await post("/api/map-upload", "Cellar of " + hero, picture(300, 200))).url;
    await one.act({ type: "sheet", sheet: { id: g.hero, name: hero, cls: "Fighter", level: 3, hp: 22, hpMax: 28, ac: 15, speed: 30, token: g.token } });
    await one.act({ type: "playing", id: g.hero });
    await two.act({ type: "chat", text: "Is somebody there?" }); await two.act({ type: "chat", text: "Only for the DM", dmOnly: true });
    await dm.act({ type: "add", kind: "monster", map: g.map, name: "Rat", url: "", x: 0.4, y: 0.4, hpMax: 4, hidden: true });
    await dm.act({ type: "room", id: g.hero, url: g.map });
    const { tokens } = await ask("/api/v1/game/state", { headers: dm.headers }), id = tokens.find(k => k.name === hero).id;
    await dm.act({ type: "move", id, x: 0.25, y: 0.35 });
    await ask("/api/v1/game/backups", { body: {}, headers: dm.headers });
    for (const s of [dm, one, two]) s.close();
  }
  const { game, dmKey } = await ask("/api/games/" + games[0].id + "/duplicate", { body: { name: "Cottage night, a copy" }, headers: { "x-game-key": games[0].dmKey } });
  games.push({ ...games[0], id: game.id, name: game.name, dmKey, code: game.joinCode });
  return games;
}
// All of it, as the DM and a player are shown it, with the bytes of the pictures. Leaves the first game open.
async function capture(games) {
  const keys = games.map(g => g.dmKey).join(","), out = {}, digest = b => crypto.createHash("sha256").update(b).digest("hex");
  for (const g of [...games].reverse()) {
    await open(g, keys);
    const dm = await screen("dm", "Test DM", "&gamekey=" + g.dmKey), at = where => ask(where, { headers: dm.headers });
    await dm.act({ type: "pause", on: true }); // that a DM is at work the server remembers only in memory, and it shows players more without one
    const one = await screen("player", "Player One", "&code=" + g.code + "&hero=" + g.hero);
    out[g.name] = { game: await at("/api/v1/game/state"), player: await at("/api/v1/game/state?view=player&hero=" + g.hero), heroes: (await at("/api/saved-heroes")).heroes,
      backups: await at("/api/v1/game/backups"), maps: dm.hello.catalog.maps, seen: one.hello.state.tokens.map(k => k.name), pictures: [] };
    // what a hero had around it when "What can I do here?" was last worked out: it is noted at the next look, sometimes only after this one
    for (const room of Object.values(out[g.name].game.guided || {})) for (const h of Object.values(room.heroes || {})) delete h.sig;
    // that no milestone level has been given yet is written down at the first moment the game runs with a screen and no DM holding the
    // pause, which can be the moment this look's own screens leave: a game without the note and one with the empty note are the same
    out[g.name].game.milestones ??= { done: [] };
    for (const p of [g.token, g.map]) out[g.name].pictures.push(p + " " + digest(await ask(p, { raw: true })));
    dm.close(); one.close(); await wait(100);
  }
  out.games = (await ask("/api/games", { headers: { "x-game-key": keys } })).games.map(({ lastPlayedAt, ...g }) => g).sort((a, b) => (a.id < b.id ? -1 : 1));
  return out;
}
// Something in every game that must be there from now on
async function play(games, text) {
  for (const g of games) {
    await open(g, games.map(x => x.dmKey).join(","));
    const dm = await screen("dm", "Test DM", "&gamekey=" + g.dmKey), one = await screen("player", "Player One", "&code=" + g.code + "&hero=" + g.hero);
    await one.act({ type: "chat", text }); await dm.act({ type: "sheetPatch", id: g.hero, patch: { hp: 7 + text.length % 9 } });
    dm.close(); one.close(); await wait(100);
  }
}
// The container is killed while two players talk. What was answered is there once, and what was not at most once.
async function killed(p, games) {
  const g = games[0]; await open(g, games.map(x => x.dmKey).join(","));
  const seats = await Promise.all(["Player One", "Player Two"].map(n => screen("player", n, "&code=" + g.code))), sent = [], answered = [];
  let on = true;
  const talk = seats.map(async (s, who) => { for (let i = 0; on; i++) { const text = `line ${who}-${i}`; sent.push(text); try { await s.act({ type: "chat", text }); answered.push(text); } catch { return; } } });
  await wait(700); await new Promise(done => spawn("docker", ["kill", SERVER], { stdio: "ignore" }).once("exit", done)); on = false; await Promise.all(talk);
  assert.ok(answered.length > 5, "they talked before the kill: " + answered.length);
  p.compose("up", "-d"); await up(true);
  const dm = await screen("dm", "Test DM", "&gamekey=" + g.dmKey), said = (await ask("/api/v1/game/state", { headers: dm.headers })).chat.map(c => c.text), times = text => said.filter(x => x === text).length;
  dm.close();
  // the game keeps the last lines of a long chat only
  const first = said.findIndex(x => x.startsWith("line ")), whole = first > 0;
  for (const text of sent) if (whole || times(text)) assert.ok(times(text) === 1 || !answered.includes(text) && !times(text), `${text}: ${times(text)} times, ${answered.includes(text) ? "" : "not "}answered`);
  assert.equal(times(answered.at(-1)), 1);
  say(`ok   killed in the middle of play: ${answered.length} lines were answered and are there, ${sent.length - answered.length} were on their way`);
}

async function main() {
  const began = Date.now(), image = "diabolic-vtt:docker-switch-" + process.pid, page = steps(fs.readFileSync(path.join(REPO, PAGE), "utf8"));
  const there = [...names("containers").filter(n => CONTAINERS.includes(n)), ...names("volumes").filter(n => VOLUMES.includes(n))];
  if (there.length) { console.error("REFUSED: there is already " + there.join(", ") + ". This check would use those names. Nothing was done."); return 1; }
  const p = checkout(image), ok = what => say(`ok   ${what} (${Math.round((Date.now() - began) / 1000)} s)`);
  // a command that has to be refused, with nothing changed in the volume
  const refused = (line, why, volume) => { const was = listing(image, volume), r = p.type(line, { ok: false }); assert.notEqual(r.status, 0, line); assert.match(r.out, why); assert.equal(listing(image, volume), was, "the volume is as it was"); };
  // `docker compose up -d` where the server must not start: it says why, and changes nothing
  const stays = async (why, volume) => {
    const was = listing(image, volume); p.compose("up", "-d");
    let log = "";
    for (let i = 0; i < 60 && !why.test(log); i++) { await wait(500); log = docker("logs", SERVER); }
    assert.match(log, /THE SERVER DID NOT START/); assert.match(log, why); p.compose("down"); assert.equal(listing(image, volume), was, "the volume is as it was");
  };
  const remove = () => {
    for (const c of CONTAINERS) run("docker", ["rm", "-f", c], { ok: false });
    run("docker", ["compose", "down"], { cwd: p.project, ok: false });
    for (const v of VOLUMES) run("docker", ["volume", "rm", "-f", v], { ok: false });
    // the backups belong to the container's user
    run("docker", ["run", "--rm", "--network", "none", "-u", "0", "-v", p.root + ":/remove", image, "sh", "-c", "rm -rf /remove/diabolic-backups"], { ok: false });
    run("docker", ["image", "rm", "-f", image], { ok: false });
    fs.rmSync(p.root, { recursive: true, force: true });
  };
  const stopped = () => { remove(); process.exit(1); };
  for (const s of ["SIGINT", "SIGTERM"]) process.on(s, stopped);
  try {
    p.compose("build", "--quiet"); ok("the image is built");
    p.compose("up", "-d"); await up(false);
    const games = await installation(), before = await capture(games); ok("an installation with three games");
    await wait(2500); // the file server saves within about a second

    const t = page.there.map(l => l), next = (start, list = t) => { const l = list.shift(); assert.ok(l?.startsWith(start) || l?.includes(start), `the page goes on with ${start}: ${l}`); return l; };
    p.type(next("docker compose down")); const old = listing(image, OLD);
    p.type(next("mkdir "));
    // what the page says for Linux, `sudo chown 1000`, through a container
    docker("run", "--rm", "--network", "none", "-u", "0", "-v", path.join(p.root, "diabolic-backups") + ":/backups", image, "chown", "1000", "/backups");
    p.type(next(" backup --data /data ")); assert.match(p.type(next(" drill ")).out, /^DONE {2}The set can be restored and played/m);
    const dry = p.type(next(" --dry-run")).out; assert.match(dry, /^found {7}[34] games /m); assert.doesNotMatch(dry, /BLOCKS/);
    const volume = next("DVTT_DATA_VOLUME="), bring = next(" --target /data"), activate = t.find(l => l.includes(" --activate"));
    refused(bring, /own data folder/, OLD); // the line in .env was forgotten
    // the tabletop is started on the new volume too early: it would play on beside the import
    p.env("DVTT_DATA_VOLUME", USED); p.compose("up", "-d"); await up(false); refused(activate, /own data folder.*there is: backups/, USED); p.compose("down"); refused(activate, /own data folder/, USED);
    p.type(volume); assert.equal(volume.split("=")[1], DATABASE);
    assert.match(p.type(bring).out, /read back whole and the same as the files, not in use/);
    p.env("EXPERIMENTAL_DATABASE", "1"); await stays(/not in use|RECOVERY_NEEDED|NOT_INITIALISED/, DATABASE); p.env("EXPERIMENTAL_DATABASE"); // before it is activated
    assert.doesNotMatch(p.type(next(" --export /tmp/check")).out, /^FAIL/m);
    assert.match(p.type(next(" --activate")).out, /, in use$/m);
    await stays(/EXPERIMENTAL_DATABASE=1/, DATABASE); // the second line in .env was forgotten
    p.type(next("EXPERIMENTAL_DATABASE=1")); p.type(next("docker compose up -d")); assert.equal(t.length, 0); await up(true);
    assert.deepEqual(await capture(games), before); ok("the games are in the database, as they were");

    refused(bring, /a database that is in use/, OLD); refused(activate, /a database that is in use/, OLD); // while it is played on
    await play(games, "Out of the database."); await killed(p, games);
    p.compose("down"); refused(activate, /own data folder/, DATABASE); // a second time, after play
    p.env("DVTT_DATA_VOLUME"); await stays(/NOT_INITIALISED/, OLD); // the switch with the old volume
    p.type(volume); p.compose("up", "-d"); await up(true); const played = await capture(games);
    const list = page.there, copy = list.find(l => l.includes(" backup --data /data ")), drill = list.find(l => l.includes(" drill "));
    assert.match(p.type(copy).out, /in the database/); assert.match(p.type(drill).out, /plays from its database/); ok("a backup of the database, made while it is played on, and its drill");

    const b = [...page.back]; p.type(next("docker compose down", b)); p.type(next(" --export /backups/", b)); await wait(1100); p.type(next(" backup --data /backups/", b));
    p.env("EXPERIMENTAL_DATABASE"); const files = next("DVTT_DATA_VOLUME=", b), restore = next(" restore ", b); assert.equal(files.split("=")[1], FILES);
    refused(restore, /There is an installation in/, DATABASE); // the line in .env was forgotten
    p.type(files); p.type(restore); p.env("EXPERIMENTAL_DATABASE", "1"); await stays(/NOT_INITIALISED/, FILES); p.env("EXPERIMENTAL_DATABASE"); // the switch was left in
    p.type(next("docker compose up -d", b)); assert.equal(b.length, 0); await up(false);
    assert.deepEqual(await capture(games), played); await play(games, "And from files again."); await wait(2500); p.compose("down"); p.compose("up", "-d"); await up(false); ok("back to files with what was played");
    for (const v of [DATABASE, FILES]) assert.deepEqual(foreign(listing(image, v)), [], "everything in the volume belongs to the server's user");

    p.compose("down"); assert.equal(listing(image, OLD), old, "the old volume is as it was");
    p.env("DVTT_DATA_VOLUME"); p.compose("up", "-d"); await up(false); assert.deepEqual(await capture(games), before); ok("the old volume was never changed, and still plays");
    say(`DONE  in ${Math.round((Date.now() - began) / 1000)} s`);
    return 0;
  } catch (e) {
    console.error("FAIL " + e.message + "\n" + (e.stack || "").split("\n").filter(l => l.includes(__filename)).slice(0, 4).join("\n"));
    console.error(run("docker", ["logs", "--tail", "40", SERVER], { ok: false }).out);
    return 1;
  } finally {
    for (const s of ["SIGINT", "SIGTERM"]) process.removeListener(s, stopped);
    remove();
  }
}

if (require.main === module) {
  if (process.argv.length > 2) { console.error("usage error: node tools/ci/docker-switch.js takes nothing"); process.exitCode = 2; }
  else main().then(code => { process.exitCode = code; });
}
module.exports = { steps, AT, run, docker, wait, screen, installation, capture, play };
