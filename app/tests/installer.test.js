"use strict";
// The installer's work on the files (app/installer, docs/installer.md): what it plans, what it changes, what it refuses, and
// that no interruption leaves a mixture. The launchers around it: installer-launcher.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { release, place, step, change, put, tree, VERSION } = require("./installer-kit.js");
const { parseCommand, probe } = require("../installer/cli.js");
const { folderSource, checkCatalog } = require("../installer/source.js");
const Store = require("../installer/store.js");
const { create } = require("../engine/game-library.js");

const THREE = { alpha: "one", beta: "one", gamma: "one" };
const packsOf = dir => fs.readdirSync(path.join(dir, "packs")).filter(n => n !== "README.txt").sort();
const lockOf = dir => JSON.parse(fs.readFileSync(path.join(dir, "install.lock.json"), "utf8"));
const offered = dir => create({ dataDir: path.join(dir, "none"), contentDir: path.join(dir, "none"), packsDir: path.join(dir, "packs") }).campaigns().map(c => c.id).sort();
const ok = (r, code = 10) => { assert.equal(r.code, code, r.out); return r.out; };

test("commands: no choice, none and all are three things, and nothing unknown is let through", () => {
  assert.equal(parseCommand(["setup"]).ids, null); assert.deepEqual(parseCommand(["setup", "--packs", "none"]).ids, []); assert.equal(parseCommand(["setup", "--full"]).ids, "all");
  assert.deepEqual(parseCommand(["setup", "--packs", "a,b,a"]).ids, ["a", "b"]); assert.deepEqual(parseCommand(["packs", "add", "a", "b"]).ids, ["a", "b"]);
  assert.deepEqual([parseCommand([]).command, parseCommand(["packs", "verify"]).command, parseCommand(["update", "--backup-made"]).backupMade], ["help", "verify", true]);
  for (const bad of [["setup", "--packs"], ["setup", "--packs", ","], ["setup", "--packs", "none,a"], ["setup", "--full", "--packs", "a"], ["packs", "add"], ["packs", "add", "../x"], ["packs", "add", "A"], ["packs"], ["update", "--full"], ["update", "a"], ["setup", "--tools", "x"], ["delete"], ["status", "x"]])
    assert.throws(() => parseCommand(bad), e => e.usage, bad.join(" "));
});

test("every choice of three campaigns is what the tabletop then offers, and none is an empty folder", async t => {
  const { base } = place(t), from = release(path.join(base, "release files"), THREE), ids = Object.keys(THREE);
  await Promise.all([...Array(8).keys()].map(async mask => {
    const dir = path.join(base, "choice " + mask), chosen = ids.filter((_, i) => mask >> i & 1); fs.mkdirSync(dir);
    ok(await change(dir, from, ["setup", "--packs", chosen.join(",") || "none"]));
    assert.deepEqual([packsOf(dir), offered(dir), lockOf(dir).packs.map(p => p.id).sort()], [chosen, chosen, chosen]);
    assert.deepEqual(fs.readdirSync(path.join(dir, ".dvtt")), ["rollback"], "nothing is left over");
    assert.match(ok(await step(dir, from, ["prepare", "setup", "--packs", chosen.join(",") || "none"]), 0), /Nothing to change/);
  }));
});

test("add, disable, update and rollback; the second time nothing changes and no ZIP is needed", async t => {
  const { base, install } = place(t), one = release(path.join(base, "one"), THREE), two = release(path.join(base, "two"), { alpha: "two", beta: "one", delta: "one" });
  put(install, "packs/my own/00 Campaign Home.md", "# Mine\n");
  const again = async (from, words) => { const was = tree(install); assert.match(ok(await change(install, from, words), 0), /Nothing to change|already back/); assert.deepEqual(tree(install), was, words.join(" ")); };
  assert.match(ok(await step(install, one, ["preview", "setup"]), 1), /--full.*This release has alpha, beta, gamma/s, "the first setup needs a choice");
  const before = tree(install), plan = ok(await step(install, one, ["preview", "setup", "--packs", "alpha"]));
  assert.match(plan, /add +The alpha \(alpha\)/); assert.match(plan, /left alone and still offered: packs\/my own/); assert.deepEqual(tree(install), before, "a plan changes nothing");
  ok(await change(install, one, ["setup", "--packs", "alpha"])); await again(one, ["setup", "--packs", "alpha"]); await again("", ["setup"]);
  ok(await change(install, one, ["packs", "add", "beta"])); assert.deepEqual(packsOf(install), ["alpha", "beta", "my own"]);
  fs.renameSync(one, one + " away"); await again("", ["setup"]); fs.renameSync(one + " away", one); await again(one, ["packs", "add", "beta"]);
  ok(await change(install, "", ["packs", "disable", "alpha"])); await again("", ["packs", "disable", "alpha"]);
  // the copy taken out serves: only the catalog is there, no ZIP
  const thin = path.join(base, "thin"); fs.mkdirSync(thin); fs.copyFileSync(path.join(one, "catalog-" + VERSION + ".json"), path.join(thin, "catalog.json"));
  assert.match(ok(await step(install, thin, ["preview", "packs", "add", "alpha"])), /from the copy kept here/); ok(await change(install, thin, ["packs", "add", "alpha"]));
  assert.match(ok(await step(install, two, ["preview", "packs", "add", "delta"]), 1), /Run update/, "releases are not mixed");
  const old = tree(path.join(install, "packs"));
  const update = ok(await step(install, two, ["preview", "update"])); assert.match(update, /replace +The alpha/); assert.match(update, /keep +The beta/); assert.match(update, /Also in this release: delta/);
  ok(await change(install, two, ["update"])); await again(two, ["update"]);
  assert.match(fs.readFileSync(path.join(install, "packs", "alpha", "00 Campaign Home.md"), "utf8"), /two/);
  ok(await change(install, "", ["rollback"])); assert.deepEqual(tree(path.join(install, "packs")), old); await again("", ["rollback"]);
  assert.deepEqual([lockOf(install).generation, packsOf(install)], [6, ["alpha", "beta", "my own"]]);
  // a campaign the next release no longer has stays
  ok(await change(install, one, ["packs", "add", "gamma"])); const gone = await step(install, two, ["preview", "update"]); assert.match(ok(gone), /The gamma is not in this release\. The one you have stays/);
  ok(await change(install, two, ["update"])); assert.ok(packsOf(install).includes("gamma"));
  assert.doesNotMatch(fs.readFileSync(path.join(install, "install.lock.json"), "utf8"), /passphrase|joinCode|my own|installer /i);
});

test("after going back, an update that changes no campaign does not make the undone selection a way back", async t => {
  const { base, install } = place(t), one = release(path.join(base, "one"), THREE), same = release(path.join(base, "same"), THREE, { change: c => ({ ...c, commit: "1".repeat(40) }) });
  ok(await change(install, one, ["setup", "--full"])); ok(await change(install, "", ["packs", "disable", "beta"])); ok(await change(install, "", ["rollback"]));
  ok(await change(install, same, ["update"])); assert.equal(lockOf(install).rolledBack, true);
  assert.match(ok(await step(install, "", ["preview", "status"]), 0), /There is no earlier selection to go back to/);
  assert.match(ok(await change(install, "", ["rollback"]), 0), /already back/); assert.deepEqual(packsOf(install), ["alpha", "beta", "gamma"]);
  ok(await change(install, "", ["packs", "disable", "gamma"])); assert.equal(lockOf(install).rolledBack, undefined); ok(await change(install, "", ["rollback"])); assert.deepEqual(packsOf(install), ["alpha", "beta", "gamma"]);
});

test("local changes stop a change of that campaign, by name, and no other", async t => {
  const { base, install } = place(t), one = release(path.join(base, "one"), THREE), two = release(path.join(base, "two"), { alpha: "two", beta: "one", gamma: "one" });
  ok(await change(install, one, ["setup", "--packs", "alpha,beta"]));
  put(install, "packs/alpha/.DS_Store", "x"); assert.equal((await step(install, "", ["preview", "packs", "verify"])).code, 0, "what a file manager leaves is no change");
  put(install, "packs/alpha/Lairs/Great Hall.md", "mine"); put(install, "packs/alpha/.obsidian/app.json", "{}"); fs.rmSync(path.join(install, "packs/alpha/00 Campaign Home.md"));
  const was = tree(install), names = /\.obsidian\/app\.json: added[^]*00 Campaign Home\.md: missing[^]*Great Hall\.md: changed/;
  for (const [from, ...words] of [[two, "update"], ["", "packs", "disable", "alpha"], [one, "setup", "--packs", "none"]]) { const r = await change(install, from, words); assert.equal(r.code, 1); assert.match(r.out, /packs\/alpha has changes made here/); assert.match(r.out, names); assert.deepEqual(tree(install), was); }
  const v = await step(install, "", ["preview", "packs", "verify"]); assert.equal(v.code, 1); assert.match(v.out, names); assert.match(ok(await step(install, "", ["preview", "status"]), 0), /The alpha \(alpha\).*changed here/);
  assert.match(ok(await change(install, one, ["packs", "add", "gamma"])), /^$/); ok(await change(install, "", ["packs", "disable", "beta"]));
  assert.equal(fs.readFileSync(path.join(install, "packs/alpha/Lairs/Great Hall.md"), "utf8"), "mine");
  // moved out, as the message says: then the command works, and an edit between plan and switch is noticed too
  fs.renameSync(path.join(install, "packs/alpha"), path.join(base, "my alpha")); ok(await change(install, one, ["setup", "--packs", "alpha,gamma"]));
  ok(await step(install, "", ["prepare", "packs", "disable", "gamma"])); put(install, "packs/gamma/new.md", "x");
  const late = await step(install, "", ["switch"]); assert.equal(late.code, 1); assert.match(late.out, /new\.md: added.*as they were/); assert.deepEqual(packsOf(install), ["alpha", "gamma"]); assert.ok(!fs.existsSync(path.join(install, ".dvtt/journal.json")));
});

test("a folder somebody else put in packs is used when it is the same campaign, and never replaced or taken out when not", async t => {
  const { base, install } = place(t), one = release(path.join(base, "one"), THREE), other = path.join(base, "other"); fs.mkdirSync(other);
  ok(await change(other, one, ["setup", "--full"]));
  for (const id of ["alpha", "beta"]) fs.cpSync(path.join(other, "packs", id), path.join(install, "packs", id), { recursive: true });
  put(install, "packs/beta/mine.md", "x"); const was = tree(install);
  const r = await change(install, one, ["setup", "--full"]); assert.equal(r.code, 1); assert.match(r.out, /folder packs\/beta that the installer did not put there/); assert.deepEqual(tree(install), was);
  // the full download: every campaign unpacked and the catalog beside compose.yaml, no ZIP
  fs.rmSync(path.join(install, "packs/beta/mine.md")); fs.copyFileSync(path.join(one, "catalog-" + VERSION + ".json"), path.join(install, "catalog.json"));
  assert.match(ok(await step(install, "", ["preview", "setup", "--packs", "alpha"])), /use +The alpha[^]*left alone and still offered: packs\/beta/); ok(await change(install, "", ["setup", "--packs", "alpha"]));
  assert.match(ok(await step(install, "", ["preview", "packs", "disable", "beta"]), 1), /did not put packs\/beta there/);
  assert.match(ok(await step(install, "", ["preview", "packs", "add", "gamma"]), 1), /gamma\.zip is needed: name the folder/);
  ok(await change(install, "", ["packs", "add", "beta"])); assert.equal((await step(install, "", ["preview", "packs", "verify"])).code, 0);
});

test("a damaged, wrong, missing or unknown campaign and a full disk change nothing", async t => {
  const { base, install } = place(t), one = release(path.join(base, "one"), THREE); ok(await change(install, one, ["setup", "--packs", "alpha"]));
  const was = tree(install), refuse = async (from, words, why) => { const r = await change(install, from, words); assert.equal(r.code, 1, r.out); assert.match(r.out, why); assert.deepEqual(tree(install), was, String(why)); };
  const zip = path.join(one, "beta.zip"), good = fs.readFileSync(zip), bad = Buffer.from(good); bad[60] ^= 1;
  await refuse(one, ["packs", "add", "omega"], /no campaign omega in this release\. It has alpha, beta, gamma/);
  fs.writeFileSync(zip, bad); await refuse(one, ["packs", "add", "beta"], /beta\.zip does not match the catalog/);
  fs.writeFileSync(zip, good.subarray(0, 200)); await refuse(one, ["packs", "add", "beta"], /beta\.zip does not match the catalog/);
  fs.rmSync(zip); await refuse(one, ["packs", "add", "beta"], /beta\.zip is not in the folder/); fs.writeFileSync(zip, good);
  const cat = path.join(one, "catalog-" + VERSION + ".json"), text = fs.readFileSync(cat, "utf8"); fs.writeFileSync(cat, text + " "); await refuse(one, ["packs", "add", "beta"], /does not match SHA256SUMS/); fs.writeFileSync(cat, text);
  await refuse("", ["packs", "add", "beta"], /name their folder with --from/);
  for (let n = 1; n < 40; n++) {
    const r = await step(install, one, ["prepare", "packs", "add", "beta"], { env: { INSTALLER_TEST_FULL: String(n) } });
    if (r.code === 10) { assert.ok(n > 8); await step(install, "", ["recover"]); break; }
    assert.match(r.out, /disk is full/); assert.deepEqual(tree(install), was, "full at change " + n);
  }
  // a ZIP that is what its catalog says, and still not the campaign it should be
  const wrong = (name, change) => release(path.join(base, name), { alpha: "one", beta: "one" }, { change }), fresh = async (from, why) => { const dir = path.join(base, "fresh"); fs.mkdirSync(dir, { recursive: true }); const r = await change(dir, from, ["setup", "--packs", "beta"]); assert.equal(r.code, 1, r.out); assert.match(r.out, why); assert.deepEqual(tree(dir).filter(f => !/^(packs|\.dvtt)\/$/.test(f)), []); };
  await fresh(wrong("revision", c => { c.packs[1].revision = "0".repeat(32); return c; }), /its content is another revision/);
  await fresh(wrong("huge", c => { c.packs[1].expandedBytes = 1e15; return c; }), /not enough room on the disk/);
  const swapped = wrong("swapped", c => { const [a, b] = c.packs; Object.assign(b, { sha256: a.sha256, downloadBytes: a.downloadBytes }); return c; }); fs.copyFileSync(path.join(swapped, "alpha.zip"), path.join(swapped, "beta.zip")); await fresh(swapped, /outside its folder/);
  const damaged = path.join(base, "damaged"); release(damaged, THREE); const b = fs.readFileSync(path.join(damaged, "beta.zip")); b[60] ^= 1; fs.writeFileSync(path.join(damaged, "beta.zip"), b);
  const c = JSON.parse(fs.readFileSync(path.join(damaged, "catalog-" + VERSION + ".json"))); c.packs[1].sha256 = require("node:crypto").createHash("sha256").update(b).digest("hex"); fs.writeFileSync(path.join(damaged, "catalog-" + VERSION + ".json"), JSON.stringify(c)); fs.rmSync(path.join(damaged, "SHA256SUMS")); await fresh(damaged, /ZIP is damaged/);
});

test("a catalog with anything out of place is refused before a file is opened", t => {
  const { base } = place(t), good = folderSource(release(path.join(base, "one"), THREE)).catalog().catalog, with_ = f => { const c = structuredClone(good); f(c); return c; };
  assert.equal(checkCatalog(good), good);
  for (const f of [c => { c.catalogFormat = 2; }, c => { c.packs[0].id = "../x"; }, c => { c.packs[1].id = "alpha"; }, c => { c.packs[0].asset = "../alpha.zip"; }, c => { c.packs[0].asset = "https://example.com/alpha.zip"; }, c => { c.packs[0].sha256 = "x"; }, c => { c.packs[0].schemaVersion = 99; }, c => { c.packs[0].ruleset = "other"; },
    c => { c.packs[0].requires = ["beta"]; }, c => { delete c.packs[0].requires; }, c => { c.image = "x\nDVTT_PASSPHRASE=1"; }, c => { c.packs[0].downloadBytes = -1; }]) assert.throws(() => checkCatalog(with_(f)), /The catalog cannot be used/, String(f));
  release(path.join(base, "one"), THREE, { version: "0.0.1" }); assert.throws(() => folderSource(path.join(base, "one")).catalog(), /more than one catalog/);
});

test("another application image needs a backup first, and campaigns of another version need that image", async t => {
  const { base, install } = place(t), one = release(path.join(base, "one"), THREE), two = release(path.join(base, "two"), { ...THREE, alpha: "two" }, { image: "example/vtt:2" }), other = release(path.join(base, "other"), THREE, { version: "99.0.0", image: "example/vtt:99" });
  ok(await change(install, one, ["setup", "--packs", "alpha"]));
  assert.match(ok(await step(install, other, ["preview", "update"]), 1), /release 99\.0\.0.*set DVTT_IMAGE=example\/vtt:99 in \.env/);
  const at2 = { image: "example/vtt:2" };
  for (const [from, words] of [[two, ["update"]], ["", ["packs", "disable", "alpha"]]]) assert.match(ok(await step(install, from, ["preview", ...words], at2), 1), /changes the application to example\/vtt:2 \(from example\/vtt:1\)[^]*--backup-made/);
  assert.match(ok(await step(install, two, ["preview", "update", "--backup-made"], at2)), /The installer cannot undo that/); ok(await change(install, two, ["update", "--backup-made"], at2)); assert.equal(lockOf(install).image, "example/vtt:2");
  // a first setup over a tabletop that already runs another image, and a name that now means another image
  const dir = path.join(base, "second"); fs.mkdirSync(dir); assert.match(ok(await step(dir, one, ["preview", "--container-image", "diabolic-vtt:old", "setup", "--full"]), 1), /from diabolic-vtt:old/);
  ok(await change(dir, one, ["--image-id", "sha256:a", "setup", "--full"])); assert.match(ok(await step(dir, one, ["preview", "--image-id", "sha256:b", "setup"]), 1), /--backup-made/);
});

// One change stopped at every single change it makes to the disk. What the next run finds must be recovered into exactly the
// folders before or exactly those after, with nothing left over; and the same command then has the same result as if nothing happened.
test("stopped at any change to the disk, the next run gives the old campaigns or the new ones", { timeout: 600000 }, async t => {
  const { base } = place(t), one = release(path.join(base, "one"), THREE), two = release(path.join(base, "two"), { ...THREE, alpha: "two" }), start = path.join(base, "start"); put(start, "packs/my own/note.md", "x");
  const cases = [["setup", one, ["setup", "--packs", "alpha,beta"]], ["other campaigns", one, ["setup", "--packs", "alpha,gamma"]], ["update", two, ["update"]], ["rollback", "", ["rollback"]]];
  const copy = (from, to) => { fs.cpSync(from, to, { recursive: true }); return to; }, all = dir => tree(dir, r => /^\.dvtt\/staging$/.test(r)).filter(f => f !== ".dvtt/" && f !== "packs/");
  const jobs = []; let now = start, stops = 0;
  for (const [name, from, words] of cases) {
    const before = now, after = copy(before, path.join(base, name)); ok(await change(after, from, words)); now = after;
    const old = all(before), fresh = all(after), at = i => name + ", stop " + i;
    const check = async (dir, where) => {
      const r = await step(dir, "", ["recover"]); assert.equal(r.code, 0, where + ": " + r.out);
      const got = all(dir), is = JSON.stringify(got) === JSON.stringify(old) ? "old" : JSON.stringify(got) === JSON.stringify(fresh) ? "new" : assert.deepEqual(got, old, where);
      assert.equal((await step(dir, "", ["preview", "packs", "verify"])).code, is === "old" && name === "setup" ? 1 : 0, where);
      if (is === "old") ok(await change(dir, from, words)); else if (name !== "rollback") ok(await change(dir, from, words), 0);
      assert.deepEqual(all(dir), fresh, where); assert.deepEqual(fs.readdirSync(path.join(dir, ".dvtt")), ["rollback"], where); stops++;
      return is;
    };
    // the three steps, and a recovery that is itself stopped (undoing after the switch, finishing after the commit began)
    const run = async (steps, broken, label) => { for (let i = 1; ; i++) {
      const dir = copy(before, path.join(base, label + i)), env = { INSTALLER_TEST_STOP: String(i) }; let killed = false;
      for (const s of steps) { const r = await step(dir, s[0] === "prepare" ? from : "", s, s === broken ? { env } : {}); if (r.code === null) { killed = true; if (s[0] === "commit" && steps.length > 3) continue; break; } }
      if (killed) await check(dir, at(label + i));
      fs.rmSync(dir, { recursive: true, force: true }); if (!killed) { assert.ok(i > 2, label + " was stopped " + (i - 1) + " times"); return; }
    } };
    const P = ["prepare", ...words], S = ["switch"], C = ["commit"], R = ["recover"];
    jobs.push(() => run([P], P, name + " prepare "), () => run([P, S], S, name + " switch "), () => run([P, S, C], C, name + " commit "), () => run([P, S, R], R, name + " undo "));
  }
  await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) await jobs.shift()(); }));
  t.diagnostic(stops + " stops recovered"); assert.ok(stops > 100, "only " + stops + " stops");
});

test("a recovery that would have to guess stops and says what is in the way", async t => {
  const { base, install } = place(t), one = release(path.join(base, "one"), THREE); ok(await change(install, one, ["setup", "--packs", "alpha"]));
  ok(await step(install, "", ["prepare", "packs", "disable", "alpha"])); ok(await step(install, "", ["switch"]), 0); put(install, "packs/alpha/mine.md", "x");
  const r = await step(install, "", ["recover"]); assert.equal(r.code, 1); assert.match(r.out, /packs\/alpha exists, and so does the earlier one/); assert.equal(fs.readFileSync(path.join(install, "packs/alpha/mine.md"), "utf8"), "x");
  assert.match(ok(await step(install, "", ["preview", "status"]), 0), /A change was interrupted/); assert.match(ok(await step(install, one, ["prepare", "packs", "add", "beta"]), 1), /interrupted/);
  fs.renameSync(path.join(install, "packs/alpha"), path.join(base, "mine")); ok(await step(install, "", ["recover"]), 0); assert.equal((await step(install, "", ["preview", "packs", "verify"])).code, 0);
  fs.writeFileSync(path.join(install, "install.lock.json"), "{"); const was = tree(install); assert.match(ok(await change(install, one, ["packs", "add", "beta"]), 1), /install\.lock\.json cannot be read/); assert.deepEqual(tree(install), was);
});

test("the check inside the tabletop wants health and exactly these campaigns", async t => {
  const { base, install } = place(t), one = release(path.join(base, "one"), THREE); ok(await change(install, one, ["setup", "--packs", "alpha"]));
  let status = 200; const server = require("node:http").createServer((q, r) => { r.statusCode = q.url === "/api/health" ? status : 404; r.end("{}"); }); await new Promise(r => server.listen(0, "127.0.0.1", r)); t.after(() => server.close());
  const was = [process.env.PORT, process.env.CONTENT_PACKS_DIR]; process.env.PORT = String(server.address().port); process.env.CONTENT_PACKS_DIR = path.join(install, "packs");
  t.after(() => ["PORT", "CONTENT_PACKS_DIR"].forEach((k, i) => { if (was[i] === undefined) delete process.env[k]; else process.env[k] = was[i]; }));
  assert.match(await probe({ expect: ["alpha"], absent: ["beta"] }), /healthy and offers alpha/);
  await assert.rejects(probe({ expect: ["alpha", "beta"], absent: [] }), /does not offer beta/); await assert.rejects(probe({ expect: [], absent: ["alpha"] }), /still offers alpha/);
  status = 503; await assert.rejects(probe({ expect: [], absent: [], seconds: 0 }), /not healthy: it answers 503/);
});

test("the store asks for one disk and a real packs folder", t => {
  const { base, install } = place(t); fs.renameSync(path.join(install, "packs"), path.join(base, "elsewhere")); fs.symlinkSync(path.join(base, "elsewhere"), path.join(install, "packs"), "junction");
  assert.throws(() => Store.open(install).folders(), /does not work through a link/);
});
