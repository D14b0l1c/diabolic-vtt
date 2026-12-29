// Run from repository root: node --test app/tests/map-setups-play.test.js
// "Room setups" in the Map tab: every saved room setup of a game in one file (GET /api/map-setups/export) and such a file
// loaded into a game (POST /api/map-setups/import, step=check then step=apply), on running servers; then the page's file
// (client/map-setups.js): its words, and its buttons in a context of stand-in page pieces. No browser: the download a real
// browser starts from the made link and the file a person picks in the file field are not run here.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Bundle = require("../engine/map-setup-bundle");
const UI = require("../client/map-setups");
const { DM, HALL, OTHER, envelope, room, until, fixture } = require("./darkness-kit.js");

const tiny = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGOsMDrBwMDAxMDAwMDAAAARMgF27jm9cAAAAABJRU5ErkJggg==", "base64"); // a whole 2 x 2 PNG
const NOWHERE = "/content/Lairs/images/99%20Nowhere%20map.png";
const other = (more = {}) => ({ ...envelope(OTHER, { ambient: "dim", walls: [{ a: { x: 0.25, y: 0 }, b: { x: 0.25, y: 1 } }] }), grid: { squareSizePx: 31.25, offsetXPx: 2.5, offsetYPx: 0.125 }, ...more });
const entry = configuration => ({ map: configuration.map, configuration });
const raw = entries => JSON.stringify({ format: Bundle.FORMAT, version: Bundle.VERSION, entries });
const NOBODY = [["a player", { "X-Role": "player", "X-Name": "Player One" }], ["a player under the DM's name", { "X-Role": "player", "X-Name": "Test DM" }],
  ["a DM who is not connected", { "X-Role": "dm", "X-Name": "Somebody Else" }], ["a request with no name", { "X-Role": "dm" }], ["a request with no headers", {}]];

const exported = (f, headers = DM) => fetch(f.base + "/api/map-setups/export", { headers });
const sent = (f, step, text, headers = DM) => fetch(f.base + "/api/map-setups/import?step=" + step, { method: "POST", headers, body: text });
async function told(f, step, text) { const r = await sent(f, step, text); assert.equal(r.status, 200, step + ": " + await r.clone().text()); return r.json(); }
// every saved setup file of a game, by file name
function setups(f) {
  const dir = path.join(f.data, "map-configs");
  return Object.fromEntries((fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []).map(n => [n, fs.statSync(path.join(dir, n)).isFile() ? fs.readFileSync(path.join(dir, n), "utf8") : "(a folder)"]));
}
// the saved game without its chat, which the tests' own sync lines add to
const game = async f => { const saved = await f.saved(); delete saved.chat; return saved; };
const news = f => f.watcher.messages.filter(m => ["state", "catalog", "mapConfiguration"].includes(m.type)).length;
async function upload(f, name) {
  const r = await fetch(f.base + "/api/map-upload", { method: "POST", headers: { ...DM, "X-Map-Name": name }, body: tiny });
  assert.equal(r.status, 200, await r.clone().text());
  return (await r.json()).url;
}

test("the file is exactly what pack makes of the saved setups: none, one, several, an uploaded map's too", async t => {
  const f = await fixture(t, { configuration: null });
  const file = async () => { const r = await exported(f); assert.equal(r.status, 200); return r; };
  let r = await file();
  assert.equal(r.headers.get("content-disposition"), 'attachment; filename="map-setups.json"');
  assert.equal(r.headers.get("content-type"), "application/json");
  assert.equal(await r.text(), Bundle.pack([]), "no setup saved yet");
  await f.config({ type: "save", url: HALL, configuration: room("closed") });
  assert.equal(await (await file()).text(), Bundle.pack([entry(room("closed"))]));
  const own = await upload(f, "Cellar");
  assert.match(own, /^\/map-uploads\//);
  const cellar = envelope(own, { ambient: "dark" });
  await f.config({ type: "save", url: OTHER, configuration: other() });
  await f.config({ type: "save", url: own, configuration: cellar });
  await f.config({ type: "toggle", url: HALL, enabled: true });
  const text = await (await file()).text();
  assert.equal(text, Bundle.pack([entry(cellar), entry(other()), entry(room("closed"))]));
  assert.deepEqual(Bundle.unpack(text).entries.map(e => e.map), [HALL, OTHER, own]);
  assert.deepEqual(Object.keys(JSON.parse(text)), ["format", "version", "entries"]);
  for (const word of ["Test DM", "Player", "Hero A", "visionEnabled", "enabled"]) assert.equal(text.includes(word), false, "the file holds " + word);
  // a setup taken away again is no longer in the file
  await f.config({ type: "clear", url: OTHER });
  assert.deepEqual(Bundle.unpack(await (await file()).text()).entries.map(e => e.map), [HALL, own]);
});

test("only the connected DM may save the file, check one or load one; anybody else changes nothing", async t => {
  const f = await fixture(t);
  const { one } = await f.players();
  const text = Bundle.pack([entry(room("open")), entry(other())]);
  const files = setups(f), state = await game(f); await f.sync(f.watcher); // reading the saved game tells the screens as well
  const sight = one.state().sight, count = news(f);
  for (const [who, headers] of NOBODY) {
    const answers = [await exported(f, headers), await sent(f, "check", text, headers), await sent(f, "apply", text, headers)];
    assert.deepEqual(answers.map(r => r.status), [403, 403, 403], who);
    for (const r of answers) assert.equal(await r.text(), JSON.stringify({ error: { code: "DM_REQUIRED", message: "DM connection required" } }), who);
  }
  await f.sync(f.watcher, one);
  assert.deepEqual(setups(f), files);
  assert.deepEqual(one.state().sight, sight);
  assert.equal(news(f), count, "and nothing was sent to anybody");
  assert.deepEqual(await game(f), state);
  assert.equal((await sent(f, "delete", text)).status, 400, "a step that does not exist");
  assert.equal((await fetch(f.base + "/api/map-setups/export", { method: "POST", headers: DM, body: text })).status, 405, "the export is a GET: another method is refused, not served a page file");
});

test("round trip: a second game is given the same saved files and its players the same sight; the vision switch is not touched", async t => {
  const a = await fixture(t);
  await a.config({ type: "save", url: OTHER, configuration: other() });
  const own = await upload(a, "Cellar");
  await a.config({ type: "save", url: own, configuration: envelope(own, { ambient: "dark" }) });
  const text = await (await exported(a)).text();
  const sightA = (await a.players()).one.state().sight;
  assert.ok(sightA && sightA.see.length, "vision is on in the first game");

  const b = await fixture(t, { configuration: null });
  const { one } = await b.players();
  const before = await game(b), files = setups(b), count = news(b);
  assert.deepEqual(files, {});
  // check: said, and nothing changed on disk, in the game or on any screen
  const check = await told(b, "check", text);
  assert.deepEqual(check, { rooms: [{ map: HALL, name: "00 Start", replaces: false }, { map: OTHER, name: "01 Other", replaces: false }], missing: [own], problems: [], loaded: false });
  await b.sync(b.watcher, one);
  assert.deepEqual(setups(b), files);
  assert.equal(news(b), count, "a check sends nothing");
  assert.deepEqual(await game(b), before);
  // apply: the same answer, and the same files as the first game has for those two maps
  assert.deepEqual(await told(b, "apply", text), { ...check, loaded: true });
  const mine = setups(b), theirs = setups(a);
  assert.deepEqual(Object.keys(mine), [path.basename(b.configFile(HALL)), path.basename(b.configFile(OTHER))].sort());
  for (const name of Object.keys(mine)) assert.equal(mine[name], theirs[name], name);
  assert.equal((await told(b, "check", await (await exported(b)).text())).rooms.every(r => r.replaces), true);
  await until("the DM's screens are told", () => b.watcher.messages.some(m => m.type === "mapConfiguration"));
  // the switch stays off: the players are sent no sight until the DM turns it on, and then the first game's
  await b.sync(b.watcher, one);
  assert.equal("sight" in one.state(), false);
  assert.deepEqual((await b.saved()).visionEnabled, before.visionEnabled);
  assert.deepEqual(before.visionEnabled, {});
  await b.config({ type: "toggle", url: HALL, enabled: true });
  await b.sync(one);
  assert.deepEqual(one.state().sight, sightA);
});

test("a setup that is replaced is reported and written, and a room with vision on changes for its players at once", async t => {
  const f = await fixture(t);
  const { one } = await f.players();
  const closed = one.state().sight, old = fs.readFileSync(f.configFile(HALL), "utf8");
  const text = Bundle.pack([entry(room("open")), entry(other())]);
  const check = await told(f, "check", text);
  assert.deepEqual(check.rooms, [{ map: HALL, name: "00 Start", replaces: true }, { map: OTHER, name: "01 Other", replaces: false }]);
  assert.equal(fs.readFileSync(f.configFile(HALL), "utf8"), old);
  assert.equal((await told(f, "apply", text)).loaded, true);
  assert.deepEqual(JSON.parse(fs.readFileSync(f.configFile(HALL), "utf8")), JSON.parse(Bundle.pack([entry(room("open"))])).entries[0].configuration);
  await until("Player One sees through the open door", () => JSON.stringify(one.state().sight) !== JSON.stringify(closed));
  assert.deepEqual((await f.saved()).visionEnabled, { [HALL]: true }, "the switch stays on");
  // the same file again: both are now reported as replaced, and loading it changes no byte
  const files = setups(f);
  assert.equal((await told(f, "apply", text)).rooms.every(r => r.replaces), true);
  assert.deepEqual(setups(f), files);
});

test("entries for maps this game does not have are skipped, a damaged entry is named, the rest is loaded", async t => {
  const f = await fixture(t, { configuration: null });
  const huge = { ...envelope(OTHER), grid: { squareSizePx: 5000, offsetXPx: 0, offsetYPx: 0 } }; // no whole square fits the picture
  const text = raw([entry(room("closed")), entry(envelope(NOWHERE)), entry(other({ doorIds: ["one-too-many"] })), entry(envelope("/map-uploads/abc-Elsewhere.png"))]);
  const check = await told(f, "check", text);
  assert.deepEqual(check.rooms, [{ map: HALL, name: "00 Start", replaces: false }]);
  assert.deepEqual(check.missing, [NOWHERE, "/map-uploads/abc-Elsewhere.png"]);
  assert.equal(check.problems.length, 1);
  assert.match(check.problems[0], /^Entry 3 /);
  assert.deepEqual(setups(f), {});
  assert.deepEqual(await told(f, "apply", text), { ...check, loaded: true });
  assert.deepEqual(Object.keys(setups(f)), [path.basename(f.configFile(HALL))]);
  // an entry the ordinary save would refuse for this map's picture is left out in the same way
  const misfit = await told(f, "apply", raw([entry(huge)]));
  assert.deepEqual([misfit.rooms, misfit.loaded], [[], false]);
  assert.deepEqual(misfit.problems, ["The setup for 01 Other was left out because its grid does not fit this game's picture of that map."]);
  assert.equal((await fetch(f.base + "/api/map-configuration", { method: "POST", headers: DM, body: JSON.stringify({ type: "save", url: OTHER, configuration: huge }) })).status, 400);
  // a file that is not a room setup file at all: one sentence, nothing to load
  const files = setups(f);
  for (const bad of ["", "not a file of ours", "{}", JSON.stringify({ format: Bundle.FORMAT, version: 2, entries: [] }), JSON.stringify({ type: "save", url: HALL, configuration: room("open") })]) {
    for (const step of ["check", "apply"]) {
      const r = await told(f, step, bad);
      assert.deepEqual([r.rooms, r.missing, r.problems.length, r.loaded], [[], [], 1, false], bad);
    }
  }
  assert.deepEqual(setups(f), files);
});

test("a file over 5 MB is refused before it is read", async t => {
  const f = await fixture(t);
  const files = setups(f), empty = Bundle.pack([]);
  for (const step of ["check", "apply"]) {
    const r = await sent(f, step, empty + " ".repeat(Bundle.MAX_BYTES + 1 - empty.length));
    assert.equal(r.status, 413);
    assert.equal((await r.json()).error.message, "A room setup file may be 5 MB at most.");
  }
  assert.deepEqual((await told(f, "check", empty + " ".repeat(Bundle.MAX_BYTES - empty.length))).problems, [], "exactly 5 MB is read");
  assert.deepEqual(setups(f), files);
});

test("when one setup cannot be written, those written before it are put back as they were", async t => {
  const f = await fixture(t); // the hall has a saved setup and vision on; the other two maps have none
  const { one } = await f.players();
  const own = await upload(f, "Cellar");
  const text = Bundle.pack([entry(room("open")), entry(other()), entry(envelope(own, { ambient: "dark" }))]);
  assert.deepEqual(Bundle.unpack(text).entries.map(e => e.map), [HALL, OTHER, own], "the order they are written in");
  // The third cannot be written: a folder stands where its file is staged.
  const block = f.configFile(own) + ".tmp";
  fs.mkdirSync(block);
  await f.sync(f.watcher, one);
  const hall = fs.readFileSync(f.configFile(HALL)), state = await game(f); await f.sync(f.watcher); // reading the saved game tells the screens as well
  const sight = one.state().sight, count = news(f);
  const r = await sent(f, "apply", text);
  assert.equal(r.status, 500);
  assert.equal((await r.json()).error.message, "Nothing was loaded: a room setup could not be written. The setups written before it were put back as they were.");
  assert.deepEqual(fs.readFileSync(f.configFile(HALL)), hall, "the replaced one has its old bytes");
  assert.equal(fs.existsSync(f.configFile(OTHER)), false, "the new one is gone again");
  assert.equal(fs.existsSync(f.configFile(own)), false);
  assert.deepEqual(Object.keys(setups(f)), [path.basename(f.configFile(HALL)), path.basename(block)].sort(), "and nothing else is left behind");
  await f.sync(f.watcher, one);
  assert.deepEqual(one.state().sight, sight, "the players' view is the old setup's");
  assert.equal(news(f), count, "no screen was told of a change");
  assert.deepEqual(await game(f), state);
  assert.deepEqual((await told(f, "check", text)).rooms.map(x => x.replaces), [true, false, false]);
  // with the folder out of the way the same file loads whole
  fs.rmdirSync(block);
  assert.equal((await told(f, "apply", text)).loaded, true);
  assert.equal((await (await exported(f)).text()), text);
});

// ---------- the page's file ----------
const client = path.join(__dirname, "..", "client");
const read = name => fs.readFileSync(path.join(client, name), "utf8");
const html = read("index.html"), source = read("map-setups.js");
const IDS = ["mapSetupsSave", "mapSetupsFile", "mapSetupsSummary", "mapSetupsLoad", "mapSetupsStatus"];
const CHECK = { rooms: [{ map: "/a", name: "Hall", replaces: false }, { map: "/b", name: "Crypt", replaces: true }, { map: "/c", name: "Attic", replaces: false }],
  missing: ["/x", "/y"], problems: ['Entry 6 ("/z") was omitted because its map setup is invalid.'], loaded: false };

test("the words: what a file would do, the question, the result and the reasons to wait", () => {
  assert.equal(UI.summary(CHECK), "3 rooms will be set up: Hall, Crypt, Attic · 1 of them already has a setup and will be replaced: Crypt · 2 are for maps this game does not have · 1 entry could not be read\n" + CHECK.problems[0]);
  assert.equal(UI.summary({ rooms: [CHECK.rooms[0]], missing: ["/x"], problems: ["Entry 1 a", "Entry 2 b"] }), "1 room will be set up: Hall · 1 is for a map this game does not have · 2 entries could not be read\nEntry 1 a\nEntry 2 b");
  assert.equal(UI.summary({ rooms: CHECK.rooms.map(r => ({ ...r, replaces: true })), missing: [], problems: [] }), "3 rooms will be set up: Hall, Crypt, Attic · 3 of them already have a setup and will be replaced: Hall, Crypt, Attic");
  assert.equal(UI.summary({ rooms: [], missing: ["/x"], problems: [] }), "Nothing in this file can be set up in this game · 1 is for a map this game does not have");
  assert.equal(UI.summary({ rooms: [], missing: [], problems: [] }), "Nothing in this file can be set up in this game");
  assert.equal(UI.summary({ rooms: [], missing: [], problems: ["This is not a map setup bundle."] }), "This file cannot be used. This is not a map setup bundle.");
  assert.equal(UI.summary(null), "Nothing in this file can be set up in this game");
  assert.deepEqual([UI.canLoad(CHECK), UI.canLoad({ rooms: [] }), UI.canLoad(null)], [true, false, false]);
  assert.equal(UI.question(CHECK), "Replace the saved setup of 1 room (Crypt) with the one from this file? The setup there now will be lost.");
  assert.equal(UI.question({ rooms: [CHECK.rooms[0]] }), "", "nothing is replaced: nothing is asked");
  assert.equal(UI.result({ ...CHECK, loaded: true }), "Loaded: 3 rooms set up (Hall, Crypt, Attic). Vision was not switched on or off for any map.");
  assert.equal(UI.result({ rooms: [], loaded: false }), "Nothing was loaded.");
  assert.equal(UI.blocked({ open: false, dirty: false }), "");
  assert.match(UI.blocked({ open: true, dirty: false }), /^Close the wall editor first: /);
  assert.match(UI.blocked({ open: true, dirty: true }), /^You have unsaved wall and light changes\. /);
  assert.equal(UI.MAX_BYTES, Bundle.MAX_BYTES);
  assert.deepEqual([UI.tooBig(UI.MAX_BYTES), UI.tooBig(UI.MAX_BYTES + 1)], ["", "This file is too big: a room setup file may be 5 MB at most."]);
});

test("the Map tab has the block below the wall editor, and the page file is loaded once after the editor's", () => {
  const editor = html.indexOf('<button id="mapEditorOpen"'), block = html.indexOf('<div id="mapSetups"><b>Room setups</b>'), uploads = html.indexOf("<h3>Bring in a map</h3>");
  assert.ok(editor > 0 && block > editor && uploads > block);
  assert.ok(html.lastIndexOf('<div class="tab dm-only" data-tab="map">', block) > 0, "in the DM's Map tab");
  assert.match(html, /<button id="mapSetupsSave" class="mini" type="button">Save all room setups to a file<\/button>/);
  assert.match(html, /<label>Load room setups from a file <input type="file" id="mapSetupsFile" accept="\.json,application\/json"><\/label>/);
  assert.match(html, /<button id="mapSetupsLoad" class="mini" type="button" hidden>Load these setups<\/button>/);
  assert.match(html, /Loading does not switch vision on or off for any map/);
  for (const id of IDS) assert.equal(html.split('id="' + id + '"').length, 2, id);
  const file = html.indexOf('<script src="map-setups.js"></script>');
  for (const earlier of ["app.js", "map-configuration.js", "map-editor.js"]) assert.ok(html.indexOf(`<script src="${earlier}"></script>`) < file, earlier + " is loaded first");
  assert.equal(html.split('src="map-setups.js"').length, 2, "once");
  assert.equal(/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(source), false, "text goes on the page as text only");
});

// The page part in a context of stand-in pieces. answers: what the server says to check and to apply.
function page({ dm = true, editor = null, answers = {} } = {}) {
  const p = { calls: [], asked: [], yes: true, links: [], dm };
  const element = id => ({ id, hidden: id === "mapSetupsLoad", disabled: false, textContent: "", value: "", files: [], click() { p.links.push({ href: this.href, download: this.download }); } });
  p.el = Object.fromEntries(IDS.map(id => [id, element(id)]));
  const answer = (status, body) => ({ ok: status === 200, status, text: async () => typeof body === "string" ? body : JSON.stringify(body), json: async () => body });
  const ctx = vm.createContext({
    me: { role: "dm", name: "Test DM" }, connection: "test-connection", $: sel => p.el[sel.slice(1)], isDM: () => p.dm, confirm: text => { p.asked.push(text); return p.yes; }, setTimeout: () => {},
    MapEditorPanel: editor, Blob: class { constructor(parts, options) { this.parts = parts; this.type = options.type; } }, URL: { createObjectURL: blob => { p.blob = blob; return "blob:1"; }, revokeObjectURL() {} },
    document: { createElement: tag => element(tag) },
    fetch: async (url, options = {}) => {
      p.calls.push(JSON.parse(JSON.stringify({ url, method: options.method || "GET", headers: options.headers, body: options.body })));
      if (url === "/api/map-setups/export") return answer(...(answers.export || [200, "THE FILE"]));
      return answer(...(answers[url.split("step=")[1]] || [200, CHECK]));
    },
  });
  vm.runInContext(source, ctx);
  p.choose = async (text, size = text.length) => { p.el.mapSetupsFile.files = [{ size, text: async () => text }]; p.el.mapSetupsFile.value = "chosen"; await p.el.mapSetupsFile.onchange(); };
  p.line = id => p.el[id].textContent;
  return p;
}

test("choosing a file asks the server what it would do; Load these setups sends the same text once the question is answered", async () => {
  const p = page({ answers: { apply: [200, { ...CHECK, loaded: true }] } });
  await p.choose("TEXT OF THE FILE");
  assert.deepEqual(p.calls, [{ url: "/api/map-setups/import?step=check", method: "POST", headers: { "X-Role": "dm", "X-Name": "Test DM", "X-Connection": "test-connection", "Content-Type": "text/plain; charset=utf-8" }, body: "TEXT OF THE FILE" }]);
  assert.equal(p.line("mapSetupsSummary"), UI.summary(CHECK));
  assert.equal(p.el.mapSetupsLoad.hidden, false);
  // declined: nothing is sent
  p.yes = false;
  await p.el.mapSetupsLoad.onclick();
  assert.deepEqual(p.asked, [UI.question(CHECK)]);
  assert.equal(p.calls.length, 1);
  assert.equal(p.line("mapSetupsSummary"), UI.summary(CHECK), "the summary stays for another try");
  p.yes = true;
  await p.el.mapSetupsLoad.onclick();
  assert.deepEqual(p.calls[1], { ...p.calls[0], url: "/api/map-setups/import?step=apply" });
  assert.equal(p.line("mapSetupsStatus"), UI.result({ ...CHECK, loaded: true }));
  assert.deepEqual([p.line("mapSetupsSummary"), p.el.mapSetupsLoad.hidden, p.el.mapSetupsFile.value, p.el.mapSetupsLoad.disabled], ["", true, "", false]);
  await p.el.mapSetupsLoad.onclick();
  assert.equal(p.calls.length, 2, "nothing is left to load a second time");
});

test("nothing is asked when nothing is replaced, and a file with nothing for this game has no Load button", async () => {
  const fresh = { rooms: [CHECK.rooms[0]], missing: [], problems: [], loaded: false };
  const p = page({ answers: { check: [200, fresh], apply: [200, { ...fresh, loaded: true }] } });
  await p.choose("A");
  await p.el.mapSetupsLoad.onclick();
  assert.deepEqual([p.asked, p.calls.length], [[], 2]);
  assert.equal(p.line("mapSetupsStatus"), "Loaded: 1 room set up (Hall). Vision was not switched on or off for any map.");
  const q = page({ answers: { check: [200, { rooms: [], missing: ["/x"], problems: [], loaded: false }] } });
  await q.choose("B");
  assert.equal(q.el.mapSetupsLoad.hidden, true);
  assert.match(q.line("mapSetupsSummary"), /^Nothing in this file can be set up in this game/);
  await q.el.mapSetupsLoad.onclick();
  assert.equal(q.calls.length, 1);
});

test("refused, with the reason, while the wall editor is open or has unsaved changes, for a file too big, and for a player", async () => {
  for (const [editor, words] of [[{ session: {}, dirty: () => false }, UI.blocked({ open: true })], [{ session: {}, dirty: () => true }, UI.blocked({ open: true, dirty: true })]]) {
    const p = page({ editor });
    await p.choose("TEXT");
    assert.deepEqual([p.calls, p.line("mapSetupsStatus"), p.line("mapSetupsSummary"), p.el.mapSetupsLoad.hidden, p.el.mapSetupsFile.value], [[], words, "", true, ""]);
  }
  // the editor is opened after the file was checked: Load these setups is refused too, and works once it is closed
  const state = { session: null, dirty: () => false }, p = page({ editor: state, answers: { apply: [200, { ...CHECK, loaded: true }] } });
  await p.choose("TEXT");
  state.session = {};
  await p.el.mapSetupsLoad.onclick();
  assert.deepEqual([p.calls.length, p.asked, p.line("mapSetupsStatus")], [1, [], UI.blocked({ open: true })]);
  state.session = null;
  await p.el.mapSetupsLoad.onclick();
  assert.equal(p.calls.length, 2);
  const big = page();
  await big.choose("TEXT", UI.MAX_BYTES + 1);
  assert.deepEqual([big.calls, big.line("mapSetupsStatus")], [[], UI.tooBig(UI.MAX_BYTES + 1)]);
  const player = page({ dm: false });
  await player.choose("TEXT"); await player.el.mapSetupsSave.onclick(); await player.el.mapSetupsLoad.onclick();
  assert.deepEqual([player.calls, player.links], [[], []]);
});

test("what the server refuses is said in its own words, and the file can be tried again", async () => {
  const p = page({ answers: { check: [413, "A room setup file may be 5 MB at most."] } });
  await p.choose("TEXT");
  assert.deepEqual([p.line("mapSetupsStatus"), p.el.mapSetupsLoad.hidden, p.el.mapSetupsFile.value], ["Could not read this file: A room setup file may be 5 MB at most.", true, ""]);
  const words = "Nothing was loaded: a room setup could not be written. The setups written before it were put back as they were.";
  const q = page({ answers: { apply: [500, words] } });
  await q.choose("TEXT"); await q.el.mapSetupsLoad.onclick();
  assert.deepEqual([q.line("mapSetupsStatus"), q.line("mapSetupsSummary"), q.el.mapSetupsLoad.hidden, q.el.mapSetupsLoad.disabled], [words, UI.summary(CHECK), false, false]);
});

test("Save all room setups to a file asks as the DM and hands the answer over as map-setups.json, unchanged", async () => {
  const p = page();
  await p.el.mapSetupsSave.onclick();
  assert.deepEqual(p.calls, [{ url: "/api/map-setups/export", method: "GET", headers: { "X-Role": "dm", "X-Name": "Test DM", "X-Connection": "test-connection" } }]);
  assert.deepEqual(p.links, [{ href: "blob:1", download: "map-setups.json" }]);
  assert.deepEqual([Array.from(p.blob.parts), p.blob.type], [["THE FILE"], "application/json"]);
  assert.equal(p.line("mapSetupsStatus"), "Saved to map-setups.json in your downloads.");
  const q = page({ answers: { export: [400, "Bundle exceeds 5 MB"] } });
  await q.el.mapSetupsSave.onclick();
  assert.deepEqual([q.links, q.line("mapSetupsStatus")], [[], "Could not save the room setups: Bundle exceeds 5 MB"]);
});
