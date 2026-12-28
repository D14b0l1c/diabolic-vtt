#!/usr/bin/env node
// The switch that the server makes by itself (GAME_STORAGE, docs/engineering/switching-to-the-database.md), in real containers: a volume that
// was played on from files gets a container with the setting; containers are killed while they are at work on it; a disk that is full; the
// setting taken away; the backup from before restored with the guide's command; and back to files. Exits 0 when all was well, 1 when not.
//
//   node tools/ci/docker-switch-by-itself.js [--image <an image that is there>]
//
// It needs Docker and about 3 GB, and takes about two minutes. Every name it uses is its own, ports are free ones of this computer only, and
// at the end it removes what it made, also after a failure. Node built-ins only.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { waitHealthy } = require("./smoke-health.js");
const { AT, run, docker, wait, screen, installation, capture, play } = require("./docker-switch.js");

const REPO = path.resolve(__dirname, "..", ".."), OWN = "dvtt-by-itself-" + process.pid, say = line => console.log(line);
const volumes = new Set(), containers = new Set();
let image = "", built = false;

const volume = (name, ...options) => { const v = OWN + "-" + name; volumes.add(v); docker("volume", "create", ...options, v); return v; };
const drop = c => { run("docker", ["rm", "-f", c], { ok: false }); containers.delete(c); };
const removeVolume = v => { run("docker", ["volume", "rm", "-f", v], { ok: false }); volumes.delete(v); };
const inside = (v, command, ...more) => docker("run", "--rm", "--network", "none", ...more, "-v", v + ":/data", image, "sh", "-c", command);
// A volume with the same files and dates (the image's own cp keeps whole seconds only)
function copyOf(v, name) { const to = volume(name); docker("run", "--rm", "--network", "none", "-v", v + ":/from:ro", "-v", to + ":/data", image, "node", "-e", "require('fs').cpSync('/from', '/data', { recursive: true, preserveTimestamps: true })"); return to; }
let n = 0;
// The tabletop on a volume, as docker-compose.yml runs it but for its names; the health check comes more often. Not waited for.
function begin(v, storage) {
  const c = OWN + "-" + ++n; containers.add(c);
  docker("run", "-d", "--name", c, "--restart", "unless-stopped", "--health-interval", "2s", "-p", "127.0.0.1::3000", "-v", v + ":/data", "-v", path.join(REPO, "VTT Engine", "Starter Campaign") + ":/content:ro", "-v", path.join(REPO, "campaigns") + ":/content-packs:ro",
    "-e", "CONTENT_PACKS_DIR=/content-packs", ...(storage ? ["-e", "GAME_STORAGE=" + storage] : []), image);
  return c;
}
const log = c => run("docker", ["logs", c], { ok: false }).out;
async function ready(c, database) {
  AT.base = "http://" + docker("port", c, "3000/tcp").split("\n")[0];
  const h = await waitHealthy(AT.base, 90); assert.ok(h.ok, "it did not start: " + h.last + "\n" + log(c));
  assert.equal("database" in JSON.parse(h.last), database, h.last + "\n" + log(c)); return c;
}
const up = (v, storage, database) => ready(begin(v, storage), database);
// Stopped as `docker compose down` does it
const down = c => { docker("stop", "-t", "20", c); drop(c); };
const saved = () => wait(2500); // the server on files saves within about a second

async function main(argv) {
  const began = Date.now(), ok = what => say(`ok   ${what} (${Math.round((Date.now() - began) / 1000)} s)`);
  image = argv[0] === "--image" ? argv[1] : OWN + ":check";
  const remove = () => { for (const c of [...containers]) drop(c); for (const v of [...volumes]) removeVolume(v); if (built) run("docker", ["image", "rm", "-f", image], { ok: false }); };
  const stopped = () => { remove(); process.exit(1); };
  for (const s of ["SIGINT", "SIGTERM"]) process.on(s, stopped);
  try {
    if (argv[0] !== "--image") { docker("build", "--quiet", "--build-context", "licenses=" + REPO, "-t", image, path.join(REPO, "app")); built = true; ok("the image is built"); }
    const first = volume("first"); let c = await up(first, "", false);
    const games = await installation(), before = await capture(games); await saved(); down(c); ok("three games, played on from files");
    const kept = copyOf(first, "kept"), files = inside(kept, "cd /data && find . -type f -exec sha256sum {} + | sort -k2");

    c = await up(first, "auto", true); assert.match(log(c), /DATABASE {2}DONE in/); assert.deepEqual(await capture(games), before);
    await wait(2500); assert.equal(docker("inspect", "-f", "{{.State.Health.Status}} {{.RestartCount}}", c), "healthy 0");
    say("     " + /DONE in [\d.]+ s/.exec(log(c))[0] + "; the volume: " + inside(first, "du -sm /data | cut -f1") + " MB, before: " + inside(kept, "du -sm /data | cut -f1") + " MB");
    await play(games, "Out of the database."); const played = await capture(games); down(c); ok("the same container with the setting: all games are in the database, as they were");
    assert.equal(inside(first, "find /data ! -user 1000 | head -3"), "", "everything belongs to the server's user");

    c = await up(first, "", true); assert.match(log(c), /GAME_STORAGE is not set, and that changes nothing/); assert.deepEqual(await capture(games), played); down(c); ok("the setting is gone: it goes on with the database");
    // an older version makes this folder first of all, and has to stop there
    assert.match(run("docker", ["run", "--rm", "-v", first + ":/data", image, "node", "-e", "require('fs').mkdirSync('/data/map-configs', { recursive: true })"], { ok: false }).out, /EEXIST/);

    const restored = volume("restored"); // the command of docs/backup-and-restore.md
    const page = fs.readFileSync(path.join(REPO, "docs/backup-and-restore.md"), "utf8").match(/sh -c "(node storage\/installation-backup\.js restore [^"]+)"/)[1];
    docker("run", "--rm", "--network", "none", "-v", first + ":/old:ro", "-v", restored + ":/data", image, "sh", "-c", page);
    c = await up(restored, "", false); assert.deepEqual(await capture(games), before); down(c); removeVolume(restored); ok("the backup from before, restored, is the installation of before");

    c = await up(first, "files", false); assert.match(log(c), /The games are in files again/); assert.deepEqual(await capture(games), played); await play(games, "And from files again."); await saved(); down(c);
    c = await up(first, "", false); const last = await capture(games); await saved(); down(c);
    c = await up(first, "auto", true); assert.deepEqual(await capture(games), last); down(c); removeVolume(first); ok("back in files with what was played, and once more in the database");

    let there = 0;
    for (const ms of [300, 700, 1100, 1500, 1800, 2100, 2400, 2800]) {
      const v = copyOf(kept, "killed-" + ms); c = begin(v, "auto"); await wait(ms); docker("kill", c); drop(c);
      const switched = inside(v, "test -f /data/db/active.json && echo yes || echo no") === "yes"; there += switched;
      if (!switched) assert.equal(inside(v, "cd /data && find . -type f ! -path './db/*' ! -path './database-switch/*' ! -name '*.tmp' -exec sha256sum {} + | sort -k2"), files, "the files are as they were");
      c = await up(v, "auto", true); assert.deepEqual(await capture(games), before); assert.equal(inside(v, "ls /data/database-switch/backups | wc -l; ls /data/db/generations | wc -l").replace(/\s+/g, " "), "1 1"); down(c); removeVolume(v);
    }
    ok(`killed at eight moments (${8 - there} times still in files, ${there} times in the database already): the next start ends it, and nothing is lost`);

    // A small disk. It is there as long as a container holds it
    const small = volume("small", "--driver", "local", "--opt", "type=tmpfs", "--opt", "device=tmpfs", "--opt", "o=size=120m,uid=1000,gid=1000"), holder = OWN + "-holder"; containers.add(holder);
    docker("run", "-d", "--name", holder, "--network", "none", "-v", small + ":/data", image, "sleep", "3600");
    c = await up(small, "", false); let dm = await screen("dm", "Test DM", ""); await dm.act({ type: "chat", text: "On a small disk." }); dm.close(); await saved(); down(c);
    docker("exec", holder, "sh", "-c", "head -c 115000000 /dev/zero > /data/fill 2>/dev/null; true");
    c = await up(small, "auto", false); for (const part of [/THE GAMES STAY IN FILES/, /step: Looking whether there is enough room/, /STORAGE_FULL/]) assert.match(log(c), part);
    dm = await screen("dm", "Test DM", ""); assert.match(dm.hello.game.storageNotice.text, /not enough room.*\(STORAGE_FULL\)/); assert.ok(dm.hello.state.chat.some(l => l.text === "On a small disk.")); dm.close();
    const player = await screen("player", "Player One", ""); assert.ok(!JSON.stringify(player.hello).includes("storageNotice")); player.close(); down(c);
    docker("exec", holder, "rm", "/data/fill"); c = await up(small, "auto", true);
    // and full while the games are in the database: it stops, says so, and never plays the older files
    down(c); docker("exec", holder, "sh", "-c", "cat /dev/zero > /data/fill 2>/dev/null; true"); c = begin(small, "auto");
    for (let i = 0; i < 40 && !/THE SERVER DID NOT START/.test(log(c)); i++) await wait(500);
    assert.match(log(c), /older files were not used in its place/); assert.match(log(c), /Make room on the disk/); drop(c); docker("exec", holder, "rm", "/data/fill");
    c = await up(small, "auto", true); dm = await screen("dm", "Test DM", ""); assert.ok(dm.hello.state.chat.some(l => l.text === "On a small disk.")); dm.close(); down(c); ok("a full disk: it plays from files and tells the DM, and changes over when there is room");
    say(`DONE  in ${Math.round((Date.now() - began) / 1000)} s`);
    return 0;
  } catch (e) {
    console.error("FAIL " + e.message + "\n" + (e.stack || "").split("\n").filter(l => /docker-switch/.test(l)).slice(0, 4).join("\n"));
    for (const c of containers) console.error(log(c).split("\n").slice(-30).join("\n"));
    return 1;
  } finally {
    for (const s of ["SIGINT", "SIGTERM"]) process.removeListener(s, stopped);
    remove();
  }
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  if (argv.length && !(argv.length === 2 && argv[0] === "--image")) { console.error("usage error: node tools/ci/docker-switch-by-itself.js [--image <name>]"); process.exitCode = 2; }
  else main(argv).then(code => { process.exitCode = code; });
}
