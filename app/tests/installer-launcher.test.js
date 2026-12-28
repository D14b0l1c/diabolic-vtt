"use strict";
// distribution/dvtt and dvtt.ps1 with a stand-in for docker (fake-docker.js): the order they stop, change, start and check in,
// what they do when a step fails, and that a launcher killed at any call to Docker leaves something the next run puts right.
// dvtt.ps1 runs where PowerShell is installed; without it only its text is compared with dvtt. A real Docker is in CI's container job.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { spawn, spawnSync } = require("node:child_process");
const { release, place, put, tree } = require("./installer-kit.js");

const DIST = path.join(__dirname, "..", "..", "distribution"), read = f => fs.readFileSync(path.join(DIST, f), "utf8");
const works = (c, ...a) => { const r = spawnSync(c, a, { encoding: "utf8" }); return !r.error && r.status === 0; };
const SHELLS = [["sh", ["dvtt"], works("sh", "-c", "exit 0")], ["pwsh", ["-NoProfile", "-File", "dvtt.ps1"], works("pwsh", "-NoProfile", "-Command", "exit 0")]];
const THREE = { alpha: "one", beta: "one", gamma: "one" };

async function table(t, [program, script]) {
  const { base, install } = place(t), docker = path.join(base, "docker state"), bin = path.join(base, "bin");
  for (const f of ["dvtt", "dvtt.ps1", "compose.yaml"]) fs.copyFileSync(path.join(DIST, f), path.join(install, f));
  put(install, ".env.example", "DVTT_IMAGE=example/vtt:1\nDVTT_PASSPHRASE=\n"); fs.mkdirSync(docker);
  put(bin, "docker", "#!/bin/sh\nexec '" + process.execPath + "' '" + path.join(__dirname, "fake-docker.js") + "' \"$@\"\n"); fs.chmodSync(path.join(bin, "docker"), 0o755);
  const server = http.createServer((q, r) => r.end("{}")); await new Promise(r => server.listen(0, "127.0.0.1", r)); t.after(() => server.close());
  const one = release(path.join(base, "release one"), THREE), state = (f, v = "1") => (v === null ? fs.rmSync(path.join(docker, f), { force: true }) : fs.writeFileSync(path.join(docker, f), v));
  // in a process group of its own, so that a test can kill it and all it started, as a closed terminal or a power cut does
  const start = (...words) => {
    const p = spawn(program, [...script.map((s, i) => (i === script.length - 1 ? path.join(install, s) : s)), ...words], { cwd: base, detached: true, env: { ...process.env, PATH: bin + path.delimiter + process.env.PATH, FAKE_DOCKER: docker, PORT: String(server.address().port), DVTT_RETRY_SECONDS: "0" }, stdio: ["ignore", "pipe", "pipe"] });
    state("calls", ""); state("group", String(p.pid)); let out = ""; p.stdout.on("data", d => { out += d; }); p.stderr.on("data", d => { out += d; });
    return Object.assign(new Promise(done => p.on("close", (code, signal) => done({ code, signal, out }))), { pid: p.pid });
  };
  const calls = () => fs.readFileSync(path.join(docker, "calls"), "utf8").trim().split("\n").map(l => l.replace(/^compose --env-file \S+ /, "compose ")).filter(l => /^compose (stop|up|exec)|^run /.test(l)).map(l => (l.startsWith("run") ? l.match(/cli\.js (\w+)/)[1] : l.split(" ")[1]));
  return { base, install, one, state, start, calls, running: () => fs.existsSync(path.join(docker, "running")), packs: () => fs.readdirSync(path.join(install, "packs")).filter(f => f !== "README.txt").join(), files: () => tree(install, r => r === ".dvtt/busy" || r.startsWith(".dvtt/busy.")) };
}
const good = async p => { const r = await p; assert.equal(r.code, 0, r.out); return r.out; };

for (const shell of SHELLS) {
  const opts = { skip: shell[2] ? false : shell[0] + " is not installed", timeout: 600000 };

  test(shell[0] + ": a plan, a setup, the same again, a change and the way back", opts, async t => {
    const w = await table(t, shell), was = w.files();
    assert.match(await good(w.start("setup", "--packs", "alpha,beta", "--from", "release one", "--plan")), /add +The alpha/); assert.deepEqual([w.files(), w.calls()], [was, ["preview"]], "a plan writes nothing, no .env either");
    const asked = await w.start("setup", "--full", "--from", w.one); assert.equal(asked.code, 1); assert.match(asked.out, /Add --yes/); assert.equal(w.packs(), "");
    assert.match(await good(w.start("setup", "--packs", "alpha,beta", "--from", "release one", "--yes")), /healthy and offers alpha, beta[^]*Done\./);
    assert.deepEqual([w.calls(), w.packs(), w.running()], [["preview", "prepare", "switch", "up", "exec", "commit"], "alpha,beta", true]);
    const after = w.files(); assert.match(await good(w.start("setup", "--packs", "alpha,beta", "--from", "release one", "--yes")), /Nothing to change/); assert.deepEqual([w.files(), w.calls()], [after, ["preview"]]);
    // the folder release beside compose.yaml needs no --from
    fs.cpSync(w.one, path.join(w.install, "release"), { recursive: true }); await good(w.start("packs", "add", "gamma", "--yes"));
    assert.deepEqual([w.calls(), w.packs()], [["preview", "prepare", "stop", "switch", "up", "exec", "commit"], "alpha,beta,gamma"]);
    await good(w.start("rollback", "--yes")); assert.equal(w.packs(), "alpha,beta"); assert.match(await good(w.start("rollback", "--yes")), /already back/);
    assert.match(await good(w.start("status")), /rollback|no earlier selection[^]*The tabletop is running\./); await good(w.start("packs", "verify"));
    put(w.install, "packs/beta/mine.md", "x"); assert.equal((await w.start("packs", "verify")).code, 1); const kept = await w.start("packs", "disable", "beta", "--yes"); assert.equal(kept.code, 1); assert.match(kept.out, /mine\.md: added/); assert.ok(w.running(), "a refused change does not stop the tabletop");
    const typo = await w.start("setup", "--pack", "alpha"); assert.equal(typo.code, 2); assert.match(typo.out, /Unknown option: --pack/);
    assert.match((await w.start("setup", "--from", "nowhere")).out, /no folder with that name/);
  });

  test(shell[0] + ": a tabletop that does not come up gets its earlier campaigns back", opts, async t => {
    const w = await table(t, shell); await good(w.start("setup", "--packs", "alpha", "--from", w.one, "--yes", "--no-start")); assert.deepEqual([w.running(), w.calls()], [false, ["preview", "prepare", "switch", "commit"]]);
    await good(w.start("packs", "add", "beta", "--from", w.one, "--yes")); assert.ok(!w.running(), "one that was stopped stays stopped");
    await good(w.start("setup")); assert.ok(w.running(), "setup starts it"); const was = w.files();
    w.state("sick"); const r = await w.start("setup", "--packs", "gamma", "--from", w.one, "--yes"); w.state("sick", null);
    assert.equal(r.code, 1); assert.match(r.out, /did not come up with the new campaigns\. Putting the earlier campaigns back/); assert.deepEqual(w.calls(), ["preview", "prepare", "stop", "switch", "up", "exec", "stop", "recover", "up", "exec"]);
    assert.deepEqual(w.files(), was); await good(w.start("packs", "verify"));
    // no network and no image: said, and nothing is touched
    w.state("offline"); const off = await w.start("packs", "add", "gamma", "--from", w.one, "--yes"); w.state("offline", null); assert.equal(off.code, 1); assert.match(off.out, /could not be downloaded\. Nothing was changed/); assert.deepEqual(w.files(), was);
  });

  test(shell[0] + ": a second installer is turned away, and the lock of one that was killed is not in the way", opts, async t => {
    const w = await table(t, shell); w.state("wait"); const first = w.start("setup", "--packs", "alpha", "--from", w.one, "--yes");
    while (!fs.existsSync(path.join(w.install, ".dvtt", "busy", ...(shell[0] === "sh" ? ["owner"] : [])))) await new Promise(r => setTimeout(r, 20));
    const second = await w.start("setup", "--packs", "beta", "--from", w.one, "--yes"); assert.equal(second.code, 1); assert.match(second.out, /Another installer is at work/);
    process.kill(-first.pid, "SIGKILL"); await first; w.state("wait", null); assert.ok(fs.existsSync(path.join(w.install, ".dvtt", "busy")));
    await good(w.start("setup", "--packs", "beta", "--from", w.one, "--yes")); assert.equal(w.packs(), "beta"); assert.ok(!fs.existsSync(path.join(w.install, ".dvtt", "busy")));
  });

  test(shell[0] + ": killed at any call to Docker, the same command or a rollback puts it right", opts, async t => {
    const w = await table(t, shell); await good(w.start("setup", "--packs", "alpha,beta", "--from", w.one, "--yes")); await good(w.start("packs", "add", "gamma", "--from", w.one, "--yes"));
    const keep = path.join(w.base, "keep"); fs.cpSync(w.install, keep, { recursive: true }); let stops = 0;
    for (const when of shell[0] === "sh" ? ["before", "after"] : ["before"]) for (let n = 1; ; n++) {
      fs.rmSync(w.install, { recursive: true, force: true }); fs.cpSync(keep, w.install, { recursive: true }); w.state("running");
      w.state("stop-at", n + " " + when); const r = await w.start("setup", "--packs", "alpha", "--from", w.one, "--yes"); w.state("stop-at", null);
      if (r.signal !== "SIGKILL") { assert.equal(r.code, 0, r.out); assert.ok(n > 12, "stopped " + n + " times"); break; }
      stops++; const at = when + " call " + n + ": ";
      if (n % 2) { const again = await good(w.start("setup", "--packs", "alpha", "--from", w.one, "--yes")); assert.equal(w.packs(), "alpha", at + again); assert.ok(w.running(), at); }
      else if (fs.existsSync(path.join(w.install, ".dvtt", "journal.json"))) { const back = await good(w.start("rollback", "--yes")); assert.equal(w.packs(), "alpha,beta,gamma", at + back); assert.ok(w.running(), at + "running again"); }
      await good(w.start("packs", "verify"));
    }
    t.diagnostic(stops + " stops");
  });
}

test("the two launchers have the same steps, options and messages", () => {
  const sh = read("dvtt"), ps = read("dvtt.ps1"), both = f => assert.deepEqual(f(ps), f(sh));
  assert.doesNotMatch(ps + sh, /[^\x00-\x7f]|\r/, "Windows PowerShell reads other characters wrongly");
  both(s => [...new Set(s.match(/'?--(from|plan|yes|no-start)'?(?=\)| \{)/g).map(x => x.replace(/'/g, "")))].sort());
  both(s => [...new Set(s.match(/(?<=--)(network|read-only|cap-drop|security-opt|mount|entrypoint|install|release|image|image-id|container-image|running)\b/g))].sort());
  for (const words of ["Another installer is at work in this folder.", "The tabletop did not come up with the new campaigns.", "The campaigns could not be changed.", "The tabletop could not be stopped.", "The change could not be finished.", "Nothing was changed. Add --yes to do this without being asked.", "An earlier change was interrupted.", "The image could not be downloaded. Nothing was changed."]) assert.ok(sh.includes(words) && ps.includes(words), words);
  for (const s of [sh, ps]) { assert.doesNotMatch(s, /docker\.sock|down\b|volume|\/data|\/books|-p \d/, "neither touches a volume or gives the container more"); assert.match(s, /up -d diabolic-vtt/); }
});
