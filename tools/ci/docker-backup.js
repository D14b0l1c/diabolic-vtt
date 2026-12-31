#!/usr/bin/env node
// Runs docs/ready-made-backup.md in real containers, with nothing but the files of the setup download and an image: a game is
// played, backed up, tried out, lost, and brought back into a new volume. The commands are taken from the page. Exits 0 when
// everything was as the page says, 1 when not, 2 on bad usage.
//
//   node tools/ci/docker-backup.js --image <image that is on this computer>
//
// It needs Docker with the Compose plugin and one free port, which it asks of the system. The tabletop has names of its own and a temporary folder, and the script
// removes what it made, also after a failure. The page's name for the short-lived backup container is that of a real installation,
// so it does nothing when one is there. Node built-ins only.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { waitHealthy } = require("./smoke-health.js");

const net = require("node:net");

const REPO = path.resolve(__dirname, "..", "..");
// The port is asked of the system each time. A fixed one in the range the system hands out (38090 was) can be held by another
// program of the computer at that moment, and then the container does not start: "address already in use".
let PORT = 0, BASE = "";
const freePort = () => new Promise((yes, no) => { const s = net.createServer(); s.once("error", no); s.listen(0, "0.0.0.0", () => { const { port } = s.address(); s.close(() => yes(port)); }); });
const EXAMPLE = "diabolic-vtt-backup-20260102T183000Z", RESTORED = "diabolic-vtt-restored";

// The lines a person types or puts into .env, in the page's order, up to the part about updates. A line of another kind stops this,
// so that whoever changes the page looks here too.
function steps(page) {
  const part = page.replace(/\r\n/g, "\n").split("\n## Update\n")[0], out = [];
  for (const [, block] of part.matchAll(/^ *```\n([\s\S]*?)^ *```$/gm)) for (const l of block.split("\n").map(l => l.trim()).filter(Boolean)) {
    if (!/^(mkdir \.\.\/diabolic-backups|docker compose (down|up -d|run --rm --no-deps --name diabolic-vtt-backup -v "\$\{PWD\}\/\.\.\/diabolic-backups:\/backups(:ro)?" diabolic-vtt node storage\/installation-backup\.js [\w\s./-]+)|DVTT_DATA_VOLUME=[\w-]+)$/.test(l)) throw new Error("a line of the page that this check does not know: " + l);
    out.push(l);
  }
  return out;
}

async function run(image) {
  PORT = await freePort(); BASE = "http://127.0.0.1:" + PORT;
  const id = "dvtt-backup-check-" + process.pid, root = fs.mkdtempSync(path.join(os.tmpdir(), "dvtt-backup-check-")), home = path.join(root, "table"), restored = id + "-restored";
  const sh = (cmd, args, { ok = true } = {}) => { const r = spawnSync(cmd, args, { cwd: fs.existsSync(home) ? home : root, encoding: "utf8", maxBuffer: 1 << 26 }), out = r.error ? r.error.message : r.stdout + r.stderr; if (ok && r.status !== 0) throw new Error([cmd, ...args].join(" ") + "\n" + out); return { status: r.status, out }; };
  const env = (name, value) => { const f = path.join(home, ".env"); fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace(new RegExp("^#?" + name + "=.*$", "m"), () => name + "=" + value)); };
  const games = async () => (await (await fetch(BASE + "/api/games")).json()).games.map(g => g.id + " " + g.name).sort();
  const up = async () => { const r = await waitHealthy(BASE, 90); assert.ok(r.ok, r.last); };
  let set = "";
  const type = line => {
    const l = line.replace(EXAMPLE, set).replace(RESTORED, restored); console.log("  $ " + l);
    const [name, value] = l.split("=");
    if (name === "DVTT_DATA_VOLUME") return env(name, value);
    const { out } = sh("bash", ["-c", l]); if (/ backup --data /.test(l)) set = /^DONE {2}\/backups\/(diabolic-vtt-backup-[\w-]+)$/m.exec(out)[1];
    return out;
  };
  try {
    if (sh("docker", ["ps", "-a", "-q", "--filter", "name=^/diabolic-vtt-backup$"]).out.trim()) throw new Error("a container named diabolic-vtt-backup is there already; nothing was done");
    fs.cpSync(path.join(REPO, "distribution"), home, { recursive: true });
    fs.cpSync(path.join(REPO, "VTT Engine", "Starter Campaign"), path.join(home, "packs", "starter-campaign"), { recursive: true });
    fs.copyFileSync(path.join(home, ".env.example"), path.join(home, ".env"));
    env("DVTT_IMAGE", image); env("DVTT_NAME", id); env("DVTT_PORT", PORT); env("DVTT_DATA_VOLUME", id);
    sh("docker", ["compose", "up", "-d"]); await up();
    const start = name => fetch(BASE + "/api/games", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaign: "mounted/starter-campaign", name }) }).then(async r => assert.ok(r.ok, await r.text()));
    await start("Before the backup"); const before = await games(); assert.ok(before.length);
    for (const line of steps(fs.readFileSync(path.join(REPO, "docs", "ready-made-backup.md"), "utf8"))) {
      const out = type(line);
      if (line.startsWith("mkdir")) sh("docker", ["run", "--rm", "--network", "none", "-u", "0", "-v", path.join(root, "diabolic-backups") + ":/backups", "--entrypoint", "chown", image, "1000", "/backups"]);
      if (/ drill /.test(line)) { assert.match(out, /^DONE {2}The set can be restored and played/m); await start("After the backup"); assert.notDeepEqual(await games(), before); }
    }
    await up();
    assert.deepEqual(await games(), before, "the games are those of the backup");
    assert.ok(sh("docker", ["volume", "inspect", id]).out, "the old volume is still there");
    console.log("ok   backed up, tried out and brought back, with the setup files and the image alone");
  } catch (e) { console.error(sh("docker", ["compose", "logs", "--tail", "40"], { ok: false }).out); throw e; }
  finally {
    sh("docker", ["compose", "down"], { ok: false });
    sh("docker", ["volume", "rm", "-f", id, restored], { ok: false });
    sh("docker", ["run", "--rm", "--network", "none", "-u", "0", "-v", root + ":/remove", "--entrypoint", "rm", image, "-rf", "/remove/diabolic-backups"], { ok: false }); // they belong to the container's user
    fs.rmSync(root, { recursive: true, force: true });
  }
}

if (require.main === module) {
  const [flag, image, ...rest] = process.argv.slice(2);
  if (flag !== "--image" || !image || rest.length) { console.error("usage: node tools/ci/docker-backup.js --image <image>"); process.exit(2); }
  run(image).catch(e => { console.error("FAIL " + e.message); process.exitCode = 1; });
}
module.exports = { steps };
