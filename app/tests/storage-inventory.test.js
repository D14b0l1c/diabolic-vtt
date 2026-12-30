// Run from repository root: node --test app/tests/storage-inventory.test.js
// Every write to the disk is in the storage inventory (docs/engineering/storage-inventory.md and, for this test,
// storage-writes.json beside it): a new file write, a new action or a new route that changes something fails here until somebody
// has said what it is. storage-writes-scan.js finds the writes, by file and enclosing function, never by line.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { scan, scanText } = require("./storage-writes-scan.js");

const root = path.join(__dirname, "..", ".."), read = (...p) => fs.readFileSync(path.join(root, ...p), "utf8");
const DOC = "docs/engineering/storage-inventory.md", LIST = "docs/engineering/storage-writes.json";
const list = JSON.parse(read(LIST)), doc = read(DOC);
const section = title => { const from = doc.indexOf("\n## " + title + "\n"); assert.ok(from >= 0, DOC + " has a section " + title); const to = doc.indexOf("\n## ", from + 4); return doc.slice(from, to < 0 ? undefined : to); };
const rows = title => section(title).split("\n").filter(l => /^\| `[\w-]+` \|/.test(l)).map(l => l.split("|").slice(1, -1).map(c => c.trim())).map(c => [c[0].replace(/`/g, ""), ...c.slice(1)]);
const operations = rows("Operations"), kinds = rows("What each kind of data becomes").map(r => r[0]);
const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

// What differs between the writes found and the places listed, as sentences for the person who made the change.
function differences(found, places) {
  const out = [], at = (file, name) => places.find(p => p.file === file && p.function === name);
  for (const [file, names] of Object.entries(found)) for (const [name, calls] of Object.entries(names)) {
    const known = at(file, name); if (known && same(known.calls, calls)) continue;
    const entry = { file, function: name, operations: known ? known.operations : ["<id of the row in storage-inventory.md>"], data: known ? known.data : ["<kind of data>"], calls };
    out.push((known ? name + " in " + file + " writes in another way than the inventory says (it says " + JSON.stringify(known.calls) + ")." : name + " in " + file + " writes, and the inventory does not know it.") +
      "\n    " + JSON.stringify(entry));
  }
  for (const p of places) if (!(found[p.file] || {})[p.function]) out.push(p.function + " in " + p.file + " is in the inventory and writes no more (or has another name now): take it out.");
  return out;
}
const HELP = "\n\nEvery write has to be described before the game's data can move. What to do (" + DOC + ", \"The guard\"):\n" +
  "  1. find or add the row of the operation in " + DOC + ", and correct what is no longer true in it;\n" +
  "  2. put the entry printed here into \"places\" of " + LIST + ", with the row's id and the kind of data;\n" +
  "  3. a new function that writes for others also goes into \"writers\" there.\n" +
  "An \"unseen: ...\" call is a way to write that the reader cannot follow: write through a plain const fs = require(\"node:fs\"), or list it.\n";

test("every write to the disk is in the storage inventory, and the inventory lists none that is gone", () => {
  const out = differences(scan(list.writers), list.places);
  assert.ok(!out.length, "\n\n" + out.join("\n") + HELP);
});

test("every action is in the inventory, under one operation", () => {
  const server = read("app", "server.js"), from = server.indexOf("\nfunction act("), act = server.slice(from, server.indexOf("\n}\n", from));
  const known = Object.values(list.actions).flat(), now = [...act.matchAll(/\bcase "(\w+)"/g)].map(m => m[1]);
  assert.ok(now.length > 100, "the actions are read from act() in app/server.js");
  assert.deepEqual(known.filter((a, i) => known.indexOf(a) !== i), [], "listed twice");
  assert.deepEqual(now.filter(a => !known.includes(a)), [], "new actions. Put each into \"actions\" of " + LIST + ": under action-table when it only changes the game, ends in the common save at the end of act() and may be lost with the last second; else under a row of its own in " + DOC);
  assert.deepEqual(known.filter(a => !now.includes(a)), [], "actions that are gone: take them out of \"actions\" in " + LIST);
});

test("every route that may change something is in the inventory", () => {
  const api = JSON.parse(read("app", "openapi.json")).paths, server = read("app", "server.js");
  const now = Object.keys(api).filter(p => Object.keys(api[p]).some(m => m !== "get")).map(p => "POST " + p), known = Object.keys(list.routes);
  assert.deepEqual(now.filter(p => !known.includes(p)), [], "new routes. Put each into \"routes\" of " + LIST + " with the id of its row in " + DOC);
  assert.deepEqual(known.filter(p => !now.includes(p) && !server.includes('"' + p.slice(5) + '"')), [], "routes that are gone: take them out of \"routes\" in " + LIST);
});

test("the list and the document fit together: each id has one row, each row its functions, its tests and a known kind of data", () => {
  const ids = operations.map(r => r[0]);
  assert.deepEqual(ids.filter((x, i) => ids.indexOf(x) !== i), [], "ids used twice");
  assert.deepEqual(operations.filter(r => r.length !== 11 || r.some(c => !c)).map(r => r[0]), [], "rows with an empty or missing column");
  for (const p of list.places) {
    assert.ok(p.operations.length && p.data.length, p.function + " in " + p.file + " needs an operation and a kind of data");
    for (const id of p.operations) assert.ok(ids.includes(id), p.function + " in " + p.file + " names the operation " + id + ", which has no row in " + DOC);
    for (const kind of p.data) assert.ok(kinds.includes(kind), p.function + " in " + p.file + " names the kind of data " + kind + ", which " + DOC + " does not describe");
  }
  for (const id of [...Object.keys(list.actions), ...Object.values(list.routes).flat()]) assert.ok(ids.includes(id), id + " has no row in " + DOC);
  const files = new Map(), source = f => { if (!files.has(f)) files.set(f, read("app", ...f.split("/"))); return files.get(f); };
  for (const [id, , where, ...rest] of operations) {
    for (const part of where.split("; ")) {
      const [, names, file] = part.match(/^(.+) in (\S+)$/) || assert.fail(id + ": the functions are written as `name`, `name` in file");
      for (const name of names.split(", ").map(n => n.replace(/`/g, ""))) assert.match(source(file), new RegExp("\\b" + name + "\\b"), id + ": there is no " + name + " in " + file);
    }
    const tests = rest.at(-1).split(" (")[0];
    if (tests !== "none") for (const t of tests.split(", ")) assert.ok(fs.existsSync(path.join(__dirname, ...t.split("/")) + ".test.js"), id + ": there is no test " + t);
  }
});

// ---------- the reader itself ----------
const HEAD = 'const fs = require("node:fs");\n';

test("a new write is found and named, whatever stands around it", () => {
  const places = [{ file: "app/x.js", function: "keep", operations: ["a"], data: ["b"], calls: { "fs.writeFileSync": 1 } }];
  const at = text => differences({ "app/x.js": scanText(HEAD + text) }, places);
  assert.deepEqual(at("function keep(f) { fs.writeFileSync(f, 1); }"), []);
  assert.match(at("function keep(f) { fs.writeFileSync(f, 1); }\nfunction note(f) { fs.appendFileSync(f, 1); }").join(), /^note in app\/x\.js writes, and the inventory does not know it[^]*"function":"note".*"fs\.appendFileSync":1/);
  assert.match(at("function keep(f) { fs.writeFileSync(f, 1); fs.unlinkSync(f); }").join(), /^keep in app\/x\.js writes in another way/);
  assert.match(at("function gone() {}").join(), /writes no more/);
});

test("lines, comments, words in text and helpers inside a function change nothing", () => {
  const plain = scanText(HEAD + "function keep(f) { fs.writeFileSync(f, 1); }");
  assert.deepEqual(plain, { keep: { "fs.writeFileSync": 1 } });
  assert.deepEqual(scanText(HEAD + '// fs.rmSync("a")\n\n/* fs.rmSync("b") */\nfunction keep(file) {\n  const say = `fs.rmSync(${file})`, re = /fs.rmSync("[{(]/;\n  const put = () => {\n    fs.writeFileSync(file, "fs.rmSync(1) }");\n  };\n  put();\n}'), plain);
  assert.deepEqual(scanText(HEAD + "function create({ dir }) { function keep(f) { fs.writeFileSync(f, 1); } return { keep }; }"), plain, "a module's create() is looked through");
  assert.deepEqual(scanText(HEAD + "const keep = async f => { fs.writeFileSync(f, 1); };"), plain);
  assert.deepEqual(scanText(HEAD + "const o = { keep(f) { fs.writeFileSync(f, 1); } };"), plain);
});

test("opening a file to read is no write, any other opening is; streams, promises and a function handed on are writes", () => {
  assert.deepEqual(scanText(HEAD + 'function a(f) { fs.openSync(f, "r"); fs.readFileSync(f); fs.createReadStream(f); }'), {});
  assert.deepEqual(scanText(HEAD + 'function a(f, how) { fs.openSync(f, "w"); fs.openSync(f, how); fs.createWriteStream(f); }'), { a: { "fs.openSync": 2, "fs.createWriteStream": 1 } });
  assert.deepEqual(scanText(HEAD + "function a(l) { l.forEach(fs.unlinkSync); return fs.promises.rm(l[0]); }"), { a: { "fs.unlinkSync": 1, "fs.rm": 1 } });
});

test("ways to write the reader cannot follow are reported, not missed", () => {
  const unseen = text => Object.values(scanText(text)).flatMap(c => Object.keys(c)).filter(k => k.startsWith("unseen: "));
  for (const text of ['const { writeFileSync } = require("node:fs");', 'let w = require("fs").writeFileSync;', HEAD + "const { rmSync } = fs;", HEAD + 'function a(n) { fs[n]("x"); }', HEAD + "const disk = fs;",
    'const cp = require("node:child_process");', 'const { DatabaseSync } = require("node:sqlite");']) assert.ok(unseen(text).length, text);
  assert.deepEqual(unseen(HEAD + "function a() { fs.readFileSync(1); }"), []);
});

test("the app's own writing functions are followed to their callers, save(true) but not save()", () => {
  const text = 'function keep(f) { SafeWrite.replaceFile(f, 1); }\nfunction a() { keep(1); save(); }\nfunction b() { save(true); library.keep(2); }';
  assert.deepEqual(scanText(text, { writers: ["keep", "save(true)"] }), { keep: { "SafeWrite.replaceFile": 1 }, a: { keep: 1 }, b: { "save(true)": 1 } });
});
