// Run from repository root: node --test app/tests/room-setups-storage.test.js
// The interface the server keeps a game's room setups and map names through (app/storage/legacy/room-setups.js): the cases every
// way of keeping them must pass, against the files of today, and then what is true of the files only.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const RoomSetups = require("../storage/legacy/room-setups.js");
const CASES = require("./storage/room-setups-cases.js");
const { apiFixture } = require("./api-test-kit.js");

const failure = code => Object.assign(new Error("test failure " + code), { code });
// the functions of fs named in put are replaced while fn runs
async function swapped(put, fn) {
  const real = Object.fromEntries(Object.keys(put).map(n => [n, fs[n]]));
  Object.assign(fs, put);
  try { return await fn(); } finally { Object.assign(fs, real); }
}
const { writeFileSync: write, readFileSync: read } = fs;
const FAILS = { "the disk is full halfway": "writeFileSync", "it does not take the old one's place": "renameSync" };
// that function of fs fails when fails(how many calls there were before) says so
function faulty(name, fails) {
  let n = 0;
  const real = fs[name];
  return { [name]: (...a) => { if (!fails(n++)) return real(...a); if (name === "writeFileSync") write(a[0], String(a[1]).slice(0, 3)); throw failure("ETEST"); } };
}
const MAP = "/content/Lairs/images/01%20Hall%20map.png", TO = "/content/Lairs/images/02%20Hall%20map.png";
const hash = map => crypto.createHash("sha256").update(map).digest("hex") + ".json";

function files(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-room-setups-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const folder = id => path.join(dir, id), file = (id, map) => path.join(folder(id), "map-configs", hash(map)), names = id => path.join(folder(id), "map-names.json");
  const store = RoomSetups.create({ folder });
  for (const id of ["main", "g-0123456789"]) store.prepare(id);
  return {
    dir, folder, file, names, store,
    put: (id, map, text) => fs.writeFileSync(file(id, map), text), putNames: (id, text) => fs.writeFileSync(names(id), text),
    everything: () => Object.fromEntries(fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => path.join(e.parentPath, e.name)).sort().map(f => [path.relative(dir, f), fs.readFileSync(f, "base64")])),
    saveFails: Object.keys(FAILS), failing: (when, fn, skip = 0) => swapped(faulty(FAILS[when], n => n === skip), fn),
    nothingWorks: fn => swapped(faulty("renameSync", n => n >= 2), fn),
    unreadable: (map, fn) => swapped({ readFileSync: (p, ...a) => { if (p === file("main", map)) throw failure("ETEST"); return read(p, ...a); } }, fn),
  };
}
// every call of fs that writes, in order
function calls(f, fn, put = {}) {
  const log = [], short = p => path.basename(String(p)).replace(hash(MAP), "<map>").replace(hash(TO), "<to>"), wrap = {};
  for (const n of ["writeFileSync", "renameSync", "unlinkSync", "fsyncSync", "mkdirSync", "copyFileSync", "openSync"]) {
    const real = put[n] || fs[n];
    wrap[n] = (...a) => { log.push([n.replace("Sync", ""), short(a[0]), ...(n === "renameSync" ? [short(a[1])] : [])].join(" ")); return real(...a); };
  }
  return swapped(wrap, () => { try { fn(); } catch (e) { if (e.code !== "ETEST") throw e; log.push("thrown"); } }).then(() => log);
}

for (const { name, run } of CASES) test("files: " + name, t => run(files(t)));

test("a setup is map-configs/<hash of the map's address>.json and the names are map-names.json: written beside it and renamed, not flushed", async t => {
  const f = files(t), written = n => ["writeFile " + n + ".tmp", "rename " + n + ".tmp " + n, "unlink " + n + ".tmp"];
  assert.deepEqual(await calls(f, () => f.store.save("main", MAP, '{"é":1}')), written("<map>"));
  assert.deepEqual(await calls(f, () => f.store.saveNames("main", { "a.png": "é" })), written("map-names.json"));
  assert.deepEqual(f.everything(), Object.fromEntries([[path.join("main", "map-configs", hash(MAP)), '{"é":1}'], [path.join("main", "map-names.json"), '{"a.png":"é"}']].map(([n, v]) => [n, Buffer.from(v).toString("base64")])));
  assert.deepEqual(await calls(f, () => f.store.move("main", MAP, TO, "{}")), [...written("<to>"), "unlink <map>"]);
});

test("today: a move whose last step fails leaves the setup at both addresses, and is then never finished", async t => {
  const f = files(t);
  f.store.save("main", MAP, '{"old":1}');
  const unlink = fs.unlinkSync;
  await swapped({ unlinkSync: p => { if (p === f.file("main", MAP)) throw failure("EPERM"); return unlink(p); } }, () => assert.throws(() => f.store.move("main", MAP, TO, '{"new":1}'), e => e.code === "EPERM"));
  assert.deepEqual([f.store.load("main", MAP), f.store.load("main", TO), f.store.move("main", MAP, TO, "{}")], ['{"old":1}', '{"new":1}', false]);
});

test("today: a setup that could not be put back keeps the new text and leaves its second file", async t => {
  const f = files(t);
  f.store.save("main", MAP, '{"old":1}');
  let e = null;
  await f.nothingWorks(() => { try { f.store.together("main", [MAP, TO], save => { save(MAP, '{"new":1}'); save(TO, "{}"); save(TO, "{}"); }); } catch (x) { e = x; } });
  assert.deepEqual(e.notPutBack.map(x => x.map), [MAP]);
  assert.deepEqual(Object.keys(e), ["code"], "the list is not in a log of the error");
  assert.deepEqual(fs.readdirSync(path.join(f.folder("main"), "map-configs")).sort(), [hash(MAP), hash(MAP) + ".tmp"].sort());
  assert.deepEqual([f.store.load("main", MAP), read(f.file("main", MAP) + ".tmp", "utf8")], ['{"new":1}', '{"old":1}']);
});

test("only files named as setups are listed, whatever is in them", t => {
  const f = files(t), dir = path.join(f.folder("main"), "map-configs");
  for (const n of [hash(MAP), hash(TO) + ".tmp", "note.txt", "a".repeat(63) + ".json", "A".repeat(64) + ".json", "b".repeat(64) + ".json"]) write(path.join(dir, n), "x");
  assert.deepEqual(f.store.list("main").map(s => s.name).sort(), [hash(MAP), "b".repeat(64) + ".json"].sort());
});

test("the server reaches a game's room setups and map names only through the interface", () => {
  const server = read(path.join(__dirname, "..", "server.js"), "utf8");
  assert.doesNotMatch(server, /map-names\.json/);
  for (const m of server.matchAll(/^.*["']map-configs["'].*$/gm)) assert.match(m[0], /path\.join\((?:CONTENT|dir), ?"content", ?"map-configs"/, "only the setups the campaign ships (dir: a Create session's campaign that is not open, looked at only): " + m[0].trim());
  assert.deepEqual([...new Set([...server.matchAll(/\broomSetups\.(\w+)\(/g)].map(m => m[1]))].sort(), ["exists", "list", "load", "loadNames", "move", "prepare", "remove", "save", "saveNames", "stamp", "together"]);
});

test("today: map names that cannot be read count as none, and the next rename writes over them", async t => {
  const FILE = "0123456789abcdef01234567-Old.png", f = await apiFixture(t), names = path.join(f.data, "map-names.json");
  await f.s.stop();
  fs.copyFileSync(path.join(f.content, "Lairs", "images", "00 Start map.png"), path.join(f.data, "map-uploads", FILE));
  write(names, '{"' + FILE + '":"Cellar"');
  await f.s.start();
  const name = async () => (await (await f.get("/api/catalog")).json()).maps.find(m => m.custom).name;
  assert.equal(await name(), "Old");
  assert.equal(read(names, "utf8"), '{"' + FILE + '":"Cellar"', "reading leaves it as it is");
  const dm = await f.screen("dm", "Test DM");
  const r = await f.post("/api/map-manage", { type: "rename", url: "/map-uploads/" + FILE, name: "Attic" }, { "x-role": "dm", "x-name": "Test DM", "x-connection": dm.id });
  assert.equal(r.status, 204);
  assert.deepEqual([await name(), read(names, "utf8")], ["Attic", '{"' + FILE + '":"Attic"}']);
});
