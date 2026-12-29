// Run from repository root: node --test app/tests/map-setup-status-play.test.js
// "Check room setups" in the Map tab: how far each room's setup is (GET /api/map-setups/status) on running servers, with a
// room set up through the routes the page itself uses; then the page's file (client/map-setups.js): the words of a cell and
// the table it builds, in a context of stand-in page pieces. No browser: how the table looks and scrolls is not run here.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Status = require("../engine/map-setup-status");
const UI = require("../client/map-setups");
const Lint = require("../engine/map-setup-lint");
const Configuration = require("../engine/map-configuration");
const { DM, HALL, OTHER, seg, envelope, fixture } = require("./darkness-kit.js");

const tiny = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGOsMDrBwMDAxMDAwMDAAAARMgF27jm9cAAAAABJRU5ErkJggg==", "base64"); // a whole 2 x 2 PNG
const NOBODY = [["a player", { "X-Role": "player", "X-Name": "Player One" }], ["a player under the DM's name", { "X-Role": "player", "X-Name": "Test DM" }],
  ["a DM who is not connected", { "X-Role": "dm", "X-Name": "Somebody Else" }], ["a request with no name", { "X-Role": "dm" }], ["a request with no headers", {}]];
const KEYS = ["grid", "outerWalls", "innerWalls", "doors", "lights", "ambient", "oneWay", "vision", "pins", "areas", "terrain"];
const NOT_SET = KEYS.map(key => key === "terrain" ? { key, done: false, count: null, note: "The saved terrain cannot be checked without a readable room setup." } : ({ key, done: false, count: 0, note: ({
  grid: "No usable grid size is recorded.", vision: "Vision is not on.", pins: "0 pins recorded.", areas: "0 hand-made areas recorded."
})[key] || "Not set up yet" }));
// The hall: walls on all four picture edges, two walls inside (one of them one-way), a locked door, a secret door and a light.
const hall = () => envelope(HALL, { ambient: "dim",
  walls: [seg(0, 0, 1, 0), seg(1, 0, 1, 1), seg(1, 1, 0, 1), seg(0, 1, 0, 0), seg(0.5, 0, 0.5, 0.4), { ...seg(0.5, 0.6, 0.5, 1), blocks: "left" }],
  doors: [{ ...seg(0.5, 0.4, 0.5, 0.6), state: "closed", locked: true }, { ...seg(0.2, 0.3, 0.3, 0.3), state: "closed", secret: true }],
  lights: [{ position: { x: 0.225, y: 0.525 }, brightFeet: 15, dimFeet: 35 }] }, { doorIds: ["hall-door", "hall-hidden"], lightIds: ["hall-lamp"] });

const asked = (f, headers = DM) => fetch(f.base + "/api/map-setups/status", { headers });
async function told(f) { const r = await asked(f); assert.equal(r.status, 200, await r.clone().text()); return r.json(); }
const byKey = steps => Object.fromEntries(steps.map(s => [s.key, s]));
// every file of the game's data folder, as bytes
function files(dir, out = {}, under = "") {
  for (const n of fs.readdirSync(dir).sort()) {
    const full = path.join(dir, n);
    if (fs.statSync(full).isDirectory()) files(full, out, under + n + "/"); else out[under + n] = fs.readFileSync(full).toString("base64");
  }
  return out;
}
const pause = ms => new Promise(r => setTimeout(r, ms));
// The same once nothing is written any more: the server saves up to a second after a change, later on a busy machine, through a
// temporary file that can be gone between the listing and the reading.
async function settled(dir) {
  for (let last = "", end = Date.now() + 30000; Date.now() < end; await pause(1200)) {
    let now; try { now = files(dir); } catch (e) { if (e.code !== "ENOENT") throw e; last = ""; continue; }
    const text = JSON.stringify(now); if (text === last) return now; last = text;
  }
  throw Error("The data folder was still being written after 30 s.");
}
// The hall set up by hand: the setup saved, vision switched on, two pins and a hand-made area.
async function setUp(f) {
  await f.config({ type: "save", url: HALL, configuration: hall() });
  await f.config({ type: "toggle", url: HALL, enabled: true });
  for (const title of ["Trap", "Loot"]) assert.deepEqual(await f.action({ type: "pinAdd", map: HALL, x: 0.3, y: 0.7, title, note: "", shown: false }), [204, ""]);
  await f.dm({ type: "revealAreaAdd", map: HALL, patch: { kind: "hide", rect: { x: 0.6, y: 0.6, w: 0.2, h: 0.2 } } });
  await f.sync(f.watcher);
}

test("the DM is told every map in the order of the map list, with the steps of a room set up by hand", async t => {
  const f = await fixture(t, { configuration: null });
  const upload = await fetch(f.base + "/api/map-upload", { method: "POST", headers: { ...DM, "X-Map-Name": "Cellar" }, body: tiny });
  assert.equal(upload.status, 200, await upload.clone().text());
  const own = (await upload.json()).url;
  await setUp(f);
  await f.config({ type: "save", url: own, configuration: envelope(own, { ambient: "dark" }) });
  const r = await asked(f);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "application/json");
  assert.equal(r.headers.get("cache-control"), "no-store");
  const answer = await r.json(), listed = (await (await fetch(f.base + "/api/catalog", { headers: DM })).json()).maps;
  assert.deepEqual(Object.keys(answer), ["maps", "summary"]);
  assert.deepEqual(listed.map(m => m.url), [HALL, OTHER, own], "the map list");
  assert.deepEqual(answer.maps.map(m => [m.map, m.name]), listed.map(m => [m.url, m.name]), "the same maps, order and names");
  assert.deepEqual(answer.maps.map(m => Object.keys(m)), answer.maps.map(() => ["map", "name", "steps", "findings", "setupState", "setupSource", "doorDetails", "lightsOut", "lightDetails", "lowObstacles", "sealedExits", "exitSealLifted", "visionEnabled"]));
  // the hall: 1000 x 1000 with the 20 squares across the DM chose
  const [start, other, cellar] = answer.maps.map(m => m.steps), state = f.watcher.state();
  assert.deepEqual(start.map(s => [s.key, s.done, s.count]), [["grid", true, 1], ["outerWalls", true, 4], ["innerWalls", true, 2], ["doors", true, 2], ["lights", true, 1],
    ["ambient", true, 1], ["oneWay", true, 1], ["vision", true, 1], ["pins", true, 2], ["areas", true, 1], ["terrain", false, 0]]);
  assert.equal(byKey(start).doors.note, "2 doors recorded, including 1 locked and 1 secret.");
  assert.equal(byKey(start).ambient.note, "Light in the room is set to dim.");
  assert.deepEqual(start, Status.status({ map: HALL, config: hall(), grid: { width: 1000, height: 1000, squaresAcross: 20 }, visionEnabled: true, pins: state.pins[HALL], areas: state.revealAreas[HALL] }).steps,
    "exactly what the module makes of what was saved");
  // a room nobody set up, and an uploaded picture with a saved setup but no grid size recorded for it
  assert.deepEqual(other, NOT_SET);
  assert.deepEqual(answer.maps.map(m => m.findings), [[], null, []]);
  assert.deepEqual(answer.maps.map(m => m.setupState), ["readable", "missing", "readable"]);
  assert.deepEqual(answer.maps.map(m => m.setupSource), ["override", null, "override"]);
  assert.deepEqual(answer.maps.map(m => m.doorDetails), [{secret:1,locked:1,hidden:[{id:"hall-hidden",axis:"horizontal",between:6,from:5,to:6}]},null,{secret:0,locked:0,hidden:[]}]);
  assert.deepEqual(answer.maps.map(m=>m.lightsOut),[0,null,0]);
  assert.deepEqual(answer.maps.map(m=>m.lowObstacles),[[],null,[]]);
  assert.deepEqual(answer.maps.map(m=>m.sealedExits),[[],null,[]]);
  assert.deepEqual(answer.maps.map(m=>m.exitSealLifted),[false,null,false]);
  assert.deepEqual(answer.maps.map(m=>m.visionEnabled),[true,false,false]);
  assert.deepEqual(answer.maps.map(m=>m.lightDetails),[[{id:"hall-lamp",col:5,row:11,brightFeet:15,dimFeet:35}],null,[]]);
  assert.deepEqual(cellar.map(s => [s.key, s.done, s.count]), [["grid", false, 0], ["outerWalls", false, 0], ["innerWalls", false, 0], ["doors", false, 0], ["lights", false, 0],
    ["ambient", true, 1], ["oneWay", false, 0], ["vision", false, 0], ["pins", false, 0], ["areas", false, 0], ["terrain", false, 0]]);
  assert.deepEqual(byKey(cellar).oneWay, { key: "oneWay", done: false, count: 0, note: "Not needed for this room", notNeeded: true });
  assert.deepEqual(answer.summary, { maps: [{ map: HALL, done: 10, total: 10 }, { map: OTHER, done: 0, total: 10 }, { map: own, done: 1, total: 9 }], done: 11, total: 29 });
  assert.deepEqual(answer.summary, Status.summary(answer.maps));
  // the grid size taken away again (the room note of this picture records none): the walls can no longer be judged
  await f.dm({ type: "grid", url: HALL, cols: 0 });
  const after = await told(f), steps = byKey(after.maps[0].steps);
  assert.deepEqual([steps.grid.done, steps.outerWalls.count, steps.innerWalls.count, steps.doors.count], [false, null, null, 2]);
  assert.deepEqual(after.summary.maps[0], { map: HALL, done: 7, total: 8 });
});

test("only the connected DM is told; anybody else is refused exactly as for the file of room setups", async t => {
  const f = await fixture(t);
  await f.players();
  for (const [who, headers] of NOBODY) {
    const r = await asked(f, headers), file = await fetch(f.base + "/api/map-setups/export", { headers });
    assert.equal(r.status, 403, who);
    assert.deepEqual([r.status, r.headers.get("content-type"), await r.text()], [file.status, file.headers.get("content-type"), await file.text()], who);
  }
  const r = await asked(f, NOBODY[0][1]);
  assert.equal(await r.text(), JSON.stringify({ error: { code: "DM_REQUIRED", message: "DM connection required" } }));
  assert.equal((await fetch(f.base + "/api/map-setups/status", { method: "POST", headers: DM })).status === 200, false, "asking is a GET");
});

test("asking writes nothing: the saved game and every other file are byte for byte the same, and no screen is told anything", async t => {
  const f = await fixture(t, { configuration: null });
  await setUp(f);
  await f.saved();
  await pause(500); // the save that was still waiting is written
  const before = await settled(f.data), count = f.watcher.messages.length;
  assert.ok(before["state.json"] && Object.keys(before).some(n => n.startsWith("map-configs/")));
  const first = await told(f), second = await told(f);
  assert.deepEqual(second, first);
  await pause(500);
  assert.deepEqual(files(f.data), before);
  assert.equal(f.watcher.messages.length, count);
  // a room with no saved setup is not given one, and no default was filled in
  assert.equal(fs.existsSync(f.configFile(OTHER)), false);
  assert.equal(JSON.parse(fs.readFileSync(f.file, "utf8")).visionEnabled[OTHER], undefined);
});

test("a damaged setup leaves dependent steps not set up and independent steps intact", async t => {
  const f = await fixture(t, { configuration: null });
  await setUp(f);
  const good = await told(f);
  for (const damage of ["{ not a setup", JSON.stringify(envelope(HALL, {})), JSON.stringify({ ...envelope(OTHER, {}), version: 7 }), ""]) {
    fs.writeFileSync(f.configFile(OTHER), damage);
    const answer = await told(f);
    assert.deepEqual(answer.maps[1], { map: OTHER, name: good.maps[1].name, steps: NOT_SET, findings: null, setupState: "unreadable", setupSource: null, doorDetails: null, lightsOut: null, lightDetails: null, lowObstacles: null, sealedExits: null, exitSealLifted: null, visionEnabled: false }, damage);
    assert.deepEqual(answer.maps[0], good.maps[0], damage);
    assert.deepEqual(answer.summary, good.summary, damage);
    assert.equal(fs.readFileSync(f.configFile(OTHER), "utf8"), damage, "the damaged file is left as it is");
  }
  // The hall's own file is damaged: its recorded grid, pins, areas and switch remain usable.
  fs.writeFileSync(f.configFile(HALL), "[]");
  const answer = await told(f);
  const independent = new Set(["grid", "vision", "pins", "areas"]);
  assert.deepEqual(answer.maps.map(m => m.steps), [NOT_SET.map(s => independent.has(s.key) ? byKey(good.maps[0].steps)[s.key] : s), NOT_SET]);
  assert.deepEqual(answer.summary, { maps: [{ map: HALL, done: 4, total: 10 }, { map: OTHER, done: 0, total: 10 }], done: 4, total: 20 });
});

// ---------- the page's file ----------
const client = path.join(__dirname, "..", "client");
const read = name => fs.readFileSync(path.join(client, name), "utf8");
const html = read("index.html"), source = read("map-setups.js"), css = read("style.css");
const HEADINGS = ["Grid", "Outer walls", "Inner walls", "Doors", "Lights", "Room light", "One-way", "Vision", "Pins", "Areas", "Terrain"];
const SHORT_HEADINGS = ["Grid", "Outer", "Inner", "Doors", "Lights", "Light", "1-way", "Vision", "Pins", "Areas", "Terrain"];
const vision = more => ({ ambient: "dark", walls: [], doors: [], windows: [], lights: [], ...more });
// Three rooms as the server would tell them: one nearly done, one whose walls and pins cannot be judged, one not set up.
const ROOMS = [
  Status.status({ map: "/a", config: vision({ walls: [seg(0, 0, 1, 0), seg(0, 0, 0, 1), seg(0.5, 0.2, 0.5, 0.8), { ...seg(0.2, 0.5, 0.4, 0.5), blocks: "right" }], doors: [{ ...seg(0.6, 0.5, 0.7, 0.5), state: "open" }] }),
    grid: { width: 300, height: 300, squaresAcross: 30 }, visionEnabled: true, pins: [{ id: "p", x: 0.5, y: 0.5, title: "Clue", note: "", shown: false }] }),
  Status.status({ map: "/b", config: vision({ walls: [seg(0.2, 0.2, 0.8, 0.2)] }), pins: null }),
  Status.status({ map: "/c" })];
const ANSWER = { maps: ROOMS.map((s, i) => ({ map: s.map, name: ["Hall", "<b>Crypt</b>", "Attic"][i], steps: s.steps, findings: i === 2 ? null : [], setupState: i === 2 ? "unreadable" : "readable", setupSource: i === 2 ? null : i === 0 ? "override" : "campaign", visionEnabled: i === 0 })), summary: Status.summary(ROOMS) };

test("the words: the columns, a cell, a row's last cell and the line under the table", () => {
  assert.deepEqual(UI.STEPS.map(s => s[0]), KEYS, "a column for every step the module reports, in its order");
  assert.deepEqual(UI.STEPS.map(s => s[1]), HEADINGS);
  assert.deepEqual(UI.SHORT_HEADINGS, SHORT_HEADINGS);
  const cells = ROOMS.map(s => s.steps.map(x => UI.cell(x).text));
  assert.deepEqual(cells[0], ["✓", "– 2 of 4", "✓ 2", "✓ 1", "–", "✓", "✓ 1", "✓", "✓ 1", "–", "–"]);
  assert.deepEqual(cells[1], ["–", "?", "?", "–", "–", "✓", "–", "–", "?", "–", "–"]);
  assert.deepEqual(cells[2], KEYS.map(key => key === "terrain" ? "?" : "–"));
  assert.deepEqual(UI.cell({ key: "outerWalls", done: true, count: 4, note: "4 of 4 picture edges have walls." }), { text: "✓ 4 of 4", title: "4 of 4 picture edges have walls." });
  assert.deepEqual(UI.cell(ROOMS[1].steps[1]), { text: "?", title: "A usable grid is needed to judge picture edges." });
  assert.deepEqual(UI.cell(ROOMS[2].steps[0]), { text: "–", title: "No usable grid size is recorded." });
  for (const odd of [undefined, null, {}, { key: "doors", done: true }, { key: "doors", done: true, count: -1 }, { key: "doors", done: true, count: "3", note: 5 }]) assert.deepEqual(UI.cell(odd), { text: "?", title: "" });
  assert.deepEqual([UI.progress({ done: 3, total: 10 }), UI.progress({ done: 0, total: 0 }), UI.progress(null), UI.progress({ done: "3", total: 10 })], ["3 of 10", "0 of 0", "", ""]);
  assert.equal(UI.overall(ANSWER), "Overall: 8 of 27 steps done in 3 rooms. A ? is a step that could not be checked; it is not counted.");
  assert.equal(UI.overall({ maps: [ANSWER.maps[2]], summary: Status.summary([ROOMS[2]]) }), "Overall: 0 of 10 steps done in 1 room. A ? is a step that could not be checked; it is not counted.");
  for (const none of [null, {}, { maps: [], summary: { maps: [], done: 0, total: 0 } }]) assert.equal(UI.overall(none), "This game has no maps.");
});

test("the block has the button, the table in a box that scrolls sideways and the line, and nothing is put on the page as markup", () => {
  const block = html.indexOf('<div id="mapSetups"><b>Room setups</b>'), button = html.indexOf('<button id="mapSetupsCheck" class="mini" type="button">Check room setups</button>');
  const table = html.indexOf('<div id="mapSetupsCheckBox"><table id="mapSetupsTable"></table></div>'), line = html.indexOf('<small id="mapSetupsTotal" role="status"></small></div>');
  assert.ok(block > 0 && button > html.indexOf('id="mapSetupsStatus"') && table > button && line > table && html.indexOf("<h3>Bring in a map</h3>") > line);
  assert.equal(html.slice(block, line).includes("</section>"), false, "inside the Room setups block");
  for (const id of ["mapSetupsCheck", "mapSetupsCheckBox", "mapSetupsTable", "mapSetupsTotal"]) assert.equal(html.split('id="' + id + '"').length, 2, id);
  assert.match(css, /#mapSetupsCheckBox \{ width: 0; min-width: 100%; overflow-x: auto; \}/);
  assert.match(css, /#mapSetupsTable th:first-child, #mapSetupsTable td:first-child \{[^}]*position: sticky; left: 0;[^}]*background: var\(--panel\);[^}]*\}/);
  assert.match(css, /#mapSetupsTable td:first-child button \{[^}]*max-width: 14ch; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;[^}]*\}/);
  assert.equal(/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(source), false, "text goes on the page as text only");
  assert.equal(/setInterval|EventSource/.test(source), false, "nothing asks again by itself");
});

// The page part in a context of stand-in pieces. answer: what the server says, as [status, body].
function page({ dm = true, answer = [200, ANSWER], jump = true, editor = null } = {}) {
  const p = { calls: [], jumps: [], dm, answer, current: null, stay: false };
  const element = tag => ({ tag, children: [], textContent: "", title: "", disabled: false, attrs: {},
    setAttribute(k, v) { this.attrs[k] = String(v); },
    append(...more) { for(const child of more) child.parentNode=this; this.children.push(...more); }, replaceChildren(...more) { for(const child of more) child.parentNode=this; this.children = more; },
    insertBefore(node, before) { const i = before == null ? this.children.length : this.children.indexOf(before); assert.ok(i >= 0); node.parentNode=this; this.children.splice(i, 0, node); },
    removeChild(node) { const i = this.children.indexOf(node); assert.ok(i >= 0); this.children.splice(i, 1); },
    get nextSibling() { const siblings=this.parentNode?.children||[], i=siblings.indexOf(this); return i<0?null:siblings[i+1]||null; },
    set innerHTML(v) { throw Error("markup put on the page"); } });
  p.el = { mapSetupsCheck: element("button"), mapSetupsTable: element("table"), mapSetupsTotal: element("small") };
  const block=element("div");block.append(p.el.mapSetupsTable,p.el.mapSetupsTotal);p.block=block;
  const reply = (status, body) => ({ ok: status === 200, status, text: async () => typeof body === "string" ? body : JSON.stringify(body), json: async () => JSON.parse(JSON.stringify(body)) });
  p.el.map=element("img");
  p.observers=[];
  const ctx = vm.createContext({
    MutationObserver: class { constructor(callback){this.callback=callback;} observe(node,options){p.observers.push({node,options,callback:this.callback});} },
    me: { role: "dm", name: "Test DM" }, connection: "test-connection", $: sel => p.el[sel.slice(1)], isDM: () => p.dm, document: { createElement: element },
    ...(jump ? { viewMap: () => p.current, jumpTo: url => { p.jumps.push(url); if(!p.stay)p.current=url; } } : {}),
    ...(editor ? {MapEditorPanel:editor} : {}),
    fetch: async (url, options = {}) => { p.calls.push(JSON.parse(JSON.stringify({ url, method: options.method || "GET", headers: options.headers }))); return reply(...p.answer); },
  });
  vm.runInContext(source, ctx);
  p.changeView = url => {p.current=url;for(const observer of p.observers)observer.callback([{type:"attributes",attributeName:"src",target:p.el.map}]);};
  const controls=block.children[0];
  p.controls=controls;
  const group=id=>controls.children.find(c=>c.id===id);
  const filter=group("mapSetupsFilterGroup"),navigation=group("mapSetupsNavigationGroup"),overview=group("mapSetupsOverviewGroup"),note=group("mapSetupsNoteGroup");
  p.showLabel=filter.children[1];p.show=p.showLabel.children[0];p.empty=filter.children[2];p.sortNote=filter.children[3];
  p.nav=navigation.children[1];p.readiness=overview.children[1];p.coverage=overview.children[2];p.stepSummary=overview.children[3];p.stepNote=note.children[1];
  p.press = () => p.el.mapSetupsCheck.onclick();
  p.rows = () => p.el.mapSetupsTable.children;
  p.words = () => p.rows().map(tr => tr.children.map(c => c.children.length ? c.children[0].textContent : c.textContent));
  p.line = () => p.el.mapSetupsTotal.textContent;
  return p;
}

test("Check room setups asks as the DM and builds the table from the answer: a row a map, a column a step, n of m last", async () => {
  const p = page();
  assert.deepEqual([p.calls, p.rows(), p.line()], [[], [], ""], "nothing is asked until the button is used");
  await p.press();
  assert.deepEqual(p.calls, [{ url: "/api/map-setups/status", method: "GET", headers: { "X-Role": "dm", "X-Name": "Test DM", "X-Connection": "test-connection" } }]);
  assert.deepEqual(p.words(), [
    ["Room", ...SHORT_HEADINGS, "Findings", "Done"],
    ["Hall", "✓", "– 2 of 4", "✓ 2", "✓ 1", "–", "✓", "✓ 1", "✓", "✓ 1", "–", "–", "–", "7 of 10"],
    ["<b>Crypt</b>", "–", "?", "?", "–", "–", "✓", "–", "–", "?", "–", "–", "–", "1 of 7"],
    ["Attic", "–", "–", "–", "–", "–", "–", "–", "–", "–", "–", "?", "?", "0 of 10"]]);
  assert.deepEqual(p.rows().map(tr => tr.children.map(c => c.tag)), [Array(14).fill("th"), ...Array(3).fill(Array(14).fill("td"))]);
  assert.deepEqual(p.rows()[0].children.map(c => c.title), ["Room", ...HEADINGS, "Findings are likely mistakes in the saved setup; Check this room in the editor gives fuller advice for one room.", "Done"]);
  // each step's cell carries the module's note as its title
  for (const [i, room] of ROOMS.entries()) assert.deepEqual(p.rows()[i + 1].children.slice(1, 12).map(c => c.title), room.steps.map(s => s.note));
  assert.equal(p.rows()[2].children[2].title, "A usable grid is needed to judge picture edges.");
  assert.equal(p.rows()[3].children[1].title, "No usable grid size is recorded.");
  assert.equal(p.line(), UI.overall(ANSWER));
  assert.equal(p.el.mapSetupsCheck.disabled, false);
  // pressed again: the table is made again from the new answer, not added to
  p.answer = [200, { maps: [ANSWER.maps[2]], summary: Status.summary([ROOMS[2]]) }];
  await p.press();
  assert.deepEqual([p.calls.length, p.rows().length, p.line()], [2, 2, "Overall: 0 of 10 steps done in 1 room. A ? is a step that could not be checked; it is not counted."]);
});

test("a room's name views that map the way the map list does, and is plain text where the page cannot", async () => {
  const p = page();
  await p.press();
  const names = p.rows().slice(1).map(tr => tr.children[0].children[0]);
  assert.deepEqual(names.map(b => [b.tag, b.type, b.className, b.textContent]), [["button", "button", "mini", "Hall"], ["button", "button", "mini", "<b>Crypt</b>"], ["button", "button", "mini", "Attic"]]);
  assert.deepEqual(names.map(b => [b.title, b.attrs["aria-label"]]), ANSWER.maps.map(m => [m.name, m.name]));
  const long = "Headless Horseman Haunted Stable";
  const narrow = page({ answer: [200, { ...ANSWER, maps: [{ ...ANSWER.maps[0], name: long }] }] });
  await narrow.press();
  const button = narrow.rows()[1].children[0].children[0];
  assert.deepEqual([button.textContent, button.title, button.attrs["aria-label"]], [long, long, long], "CSS alone truncates the visible name");
  button.onclick();
  assert.deepEqual(narrow.jumps, ["/a"]);
  names[1].onclick(); names[0].onclick();
  assert.deepEqual(p.jumps, ["/b", "/a"]);
  assert.equal(p.calls.length, 1, "viewing a map asks the server nothing");
  const q = page({ jump: false });
  await q.press();
  assert.deepEqual(q.rows().slice(1).map(tr => [tr.children[0].children[0].tag, tr.children[0].children[0].textContent]), [["span", "Hall"], ["span", "<b>Crypt</b>"], ["span", "Attic"]]);
});

test("a refusal is one sentence and no table; an answer that is not the expected one breaks nothing; a player asks nothing", async () => {
  const p = page();
  await p.press();
  p.answer = [403, "DM connection required"];
  await p.press();
  assert.deepEqual([p.rows(), p.line(), p.el.mapSetupsCheck.disabled], [[], "Could not check the room setups: DM connection required", false]);
  for (const odd of [{}, { maps: [], summary: {} }, null]) {
    const q = page({ answer: [200, odd] });
    await q.press();
    assert.deepEqual([q.rows(), q.line()], [[], "This game has no maps."]);
  }
  // a row with steps missing and no summary: "?" where nothing is known
  const q = page({ answer: [200, { maps: [{ map: "/a", name: "Hall", steps: [ROOMS[0].steps[0]] }, null] }] });
  await q.press();
  assert.deepEqual(q.words()[1], ["Hall", "✓", ...Array(11).fill("?"), ""]);
  assert.equal(q.rows().length, 2);
  const player = page({ dm: false });
  await player.press();
  assert.deepEqual([player.calls, player.rows(), player.line()], [[], [], ""]);
});

test("a saved room without walls shows the One-way note and excludes that step from the table total", async () => {
  const room = Status.status({ map: "/empty", config: vision(), grid: { width: 300, height: 300, squaresAcross: 30 } });
  const answer = { maps: [{ ...room, name: "Empty room", findings: [] }], summary: Status.summary([room]) };
  const p = page({ answer: [200, answer] });
  await p.press();
  assert.deepEqual(UI.cell(byKey(room.steps).oneWay), { text: "–", title: "Not needed for this room" });
  const oneWay = p.rows()[1].children[1 + KEYS.indexOf("oneWay")];
  assert.deepEqual([oneWay.children[0].textContent, oneWay.title], ["–", "Not needed for this room"]);
  assert.equal(p.words()[1][13], "2 of 9");
  assert.equal(p.line(), "Overall: 2 of 9 steps done in 1 room.");
});

test("saved terrain and wall properties reach the DM table without another column for walls", async t => {
  const f = await fixture(t, { configuration: null });
  const terrain = [{ points: [{x:.1,y:.1},{x:.3,y:.1},{x:.2,y:.3}], difficultTerrain:true, hazard:true, obscured:false }];
  const configuration = hall();
  configuration.vision.walls[0].blocksSight = false;
  configuration.vision.walls[4].blocksMovement = false;
  configuration.terrain = terrain;
  await f.config({ type:"save", url:HALL, configuration });
  const answer = await told(f), s = byKey(answer.maps[0].steps);
  assert.equal(s.outerWalls.note,"4 of 4 picture edges have walls. 1 wall stops movement only.");
  assert.equal(s.innerWalls.note,"1 inner wall recorded. 1 sight-only wall (not counted).");
  assert.equal(s.innerWalls.count,1);
  assert.deepEqual(answer.maps[0].steps,Status.status({map:HALL,config:configuration,grid:{width:1000,height:1000,squaresAcross:20}}).steps);
  assert.deepEqual(s.terrain,{key:"terrain",done:true,count:1,note:"1 terrain area recorded: 1 difficult terrain, 1 hazard, 0 obscured."});
  const p = page({answer:[200,answer]});
  await p.press();
  const col = 1 + KEYS.indexOf("terrain"), row = p.rows()[1];
  const heading=p.rows()[0].children[col];
  assert.equal(heading.children[0].textContent,"Terrain");
  assert.equal(heading.title,"Terrain");
  assert.equal(heading.children[0].tag,"button");
  assert.deepEqual([row.children[col].children[0].textContent,row.children[col].title],["✓ 1",s.terrain.note]);
  assert.equal(p.rows()[2].children[col].children[0].textContent,"?");
  assert.equal(p.calls.length,1);
});

test("saved setup findings reach only the DM without changing completion or files", async t => {
  const f = await fixture(t, { configuration: null });
  const configuration = hall();
  configuration.vision.walls.push({...configuration.vision.walls[0]});
  await f.config({type:"save",url:HALL,configuration});
  await f.saved();
  await f.players();
  const before=await settled(f.data), count=f.watcher.messages.length;
  const answer=await told(f), state=f.watcher.state(), g={width:1000,height:1000,squaresAcross:20};
  const expected=Lint.lint({configuration,grid:g});
  assert.equal(expected.length,1);
  assert.deepEqual(answer.maps[0].findings,expected);
  assert.equal(answer.maps[1].findings,null);
  const steps=Status.status({map:HALL,config:configuration,grid:g,visionEnabled:state.visionEnabled?.[HALL],pins:state.pins?.[HALL],areas:state.revealAreas?.[HALL]});
  assert.deepEqual(answer.maps[0].steps,steps.steps);
  assert.deepEqual(answer.summary,Status.summary(answer.maps));
  for(const [,headers] of NOBODY){
    const r=await asked(f,headers);
    assert.equal(r.status,403);
    assert.equal(await r.text(),JSON.stringify({ error: { code: "DM_REQUIRED", message: "DM connection required" } }));
  }
  assert.deepEqual(files(f.data),before);
  assert.equal(f.watcher.messages.length,count);
});
test("Findings cells distinguish unchecked, clean and actionable saved setups",()=>{
  assert.deepEqual(UI.findingsCell(null),{text:"?",title:"No readable room setup."});
  assert.deepEqual(UI.findingsCell(undefined),{text:"?",title:"No readable room setup."});
  assert.deepEqual(UI.findingsCell([]),{text:"–",title:"No likely mistakes found"});
  const f={code:"duplicate-wall",kind:"wall",index:1,message:"Remove wall 2."};
  assert.deepEqual(UI.findingsCell([f]),{text:"1",title:"1 finding; select to read."});
  assert.deepEqual(UI.findingsCell([f,f]),{text:"2",title:"2 findings; select to read."});
  assert.deepEqual(UI.findingsCell([null]),{text:"?",title:"No readable room setup."});
});
test("Findings button expands and closes a text-only details row without changing totals",async()=>{
  const messages=["Remove wall 2.","<b>Close door 1.</b>"],findings=messages.map((message,index)=>({code:"example",kind:"wall",index,message}));
  const answer={...ANSWER,maps:ANSWER.maps.map((m,i)=>i===0?{...m,findings}:i===1?{...m,findings:[findings[0]]}:m)};
  const p=page({answer:[200,answer]});
  await p.press();
  const col=1+KEYS.length, hall=p.rows()[1], crypt=p.rows()[2], attic=p.rows()[3];
  const b=hall.children[col].children[0], second=crypt.children[col].children[0], line=p.line();
  assert.equal(b.tag,"button");assert.equal(b.type,"button");assert.equal(b.textContent,"2");
  assert.equal(b.attrs["aria-expanded"],"false");
  assert.equal(attic.children[col].textContent,"?");
  assert.equal(line,UI.overall(ANSWER));
  b.onclick();
  assert.equal(b.attrs["aria-expanded"],"true");
  assert.equal(p.rows().length,5);
  const details=p.rows()[2], cell=details.children[0];
  assert.equal(cell.colSpan,KEYS.length+3);
  assert.deepEqual(cell.children[0].children.map(li=>[li.tag,li.textContent]),messages.map(m=>["li",m]));
  assert.equal(p.rows()[3],crypt);
  assert.equal(hall.children.at(-1).children[0].textContent,"7 of 10");
  second.onclick();
  assert.equal(p.rows().length,6);
  b.onclick();
  assert.equal(b.attrs["aria-expanded"],"false");
  assert.equal(p.rows()[2],crypt);
  assert.equal(second.attrs["aria-expanded"],"true");
  second.onclick();
  assert.equal(p.rows().length,4);
  assert.equal(p.line(),line);
  assert.equal(p.calls.length,1);
  b.onclick();await p.press();
  assert.equal(p.rows().length,4);
  assert.equal(p.rows()[1].children[col].children[0].attrs["aria-expanded"],"false");
  assert.equal(p.calls.length,2);
});

test("plain room report preserves every step, notes, findings and recorded completion",()=>{
  const room={name:"Crypt",steps:[{key:"grid",done:true,count:1,note:"A usable grid size is recorded."},
    {key:"oneWay",done:false,count:0,notNeeded:true,note:"Not needed for this room"}],
    findings:[{code:"duplicate-wall",kind:"wall",index:1,message:"Remove wall 2."}]};
  const report=UI.roomReport(room,{done:1,total:1});
  assert.equal(report.split("\n")[0],"Room setup report: Crypt");
  assert.ok(report.includes("Done: 1 of 1"));
  assert.ok(report.includes("Grid: ✓ — A usable grid size is recorded."));
  assert.ok(report.includes("One-way: – — Not needed for this room"));
  assert.ok(report.includes("Outer walls: ?"));
  assert.ok(report.includes("Findings: 1\n- Remove wall 2."));
  assert.ok(UI.roomReport({...room,findings:[]},null).includes("Findings: No likely mistakes found"));
  assert.ok(UI.roomReport({...room,findings:null},null).includes("Findings: No readable room setup."));
  assert.ok(UI.roomReport({...room,findings:null},null).includes("Done: ?"));
});
test("room report is available for clean and unchecked rooms, without a request or total change",async()=>{
  const p=page();await p.press();
  const line=p.line(), hall=p.rows()[1], attic=p.rows()[3];
  const b=hall.children.at(-1).children[1], other=attic.children.at(-1).children[1];
  assert.equal(b.tag,"button");assert.equal(b.type,"button");assert.equal(b.textContent,"Report");
  assert.equal(b.attrs["aria-expanded"],"false");
  b.onclick();
  assert.equal(b.attrs["aria-expanded"],"true");
  const cell=p.rows()[2].children[0], field=cell.children[0];
  assert.equal(cell.colSpan,KEYS.length+3);
  assert.equal(field.tag,"textarea");assert.equal(field.readOnly,true);
  assert.equal(field.value,UI.roomReport(ANSWER.maps[0],ANSWER.summary.maps[0]));
  assert.equal(field.attrs["aria-label"],"Room setup report for Hall");
  b.onclick();assert.equal(p.rows().length,4);
  other.onclick();assert.equal(p.rows().length,5);
  assert.ok(p.rows()[4].children[0].children[0].value.includes("Findings: No readable room setup."));
  assert.equal(p.line(),line);assert.equal(p.calls.length,1);
  await p.press();assert.equal(p.rows().length,4);
});

test("next setup guidance follows the beginner order without counting optional steps",()=>{
  const order=["grid","outerWalls","innerWalls","doors","lights","ambient","vision"];
  const actions=["Squares across","Room (R)","Wall (W)","Door (D)","Light (L)","Light in the room","Switch vision on for this map"];
  const steps=order.map(key=>({key,done:true,count:1}));
  for(let i=0;i<order.length;i++){
    const unfinished=steps.map((s,j)=>j>=i?{...s,done:false,count:0}:s).reverse();
    assert.ok(UI.nextStep(unfinished).includes(actions[i]),order[i]);
  }
  const optional=["oneWay","pins","areas","terrain"].map(key=>({key,done:false,count:0}));
  assert.equal(UI.nextStep([...steps,...optional]),"The basic setup steps are complete; review any findings and optional features as needed.");
  const skipped=steps.map(s=>s.key==="innerWalls"?{...s,done:false,count:0,notNeeded:true}:s.key==="doors"?{...s,done:false,count:0}:s);
  assert.ok(UI.nextStep(skipped).includes("Door (D)"));
  const unchecked=steps.map(s=>s.key==="outerWalls"?{...s,done:false,count:null}:s);
  assert.equal(UI.nextStep(unchecked),"Outer walls could not be checked; verify the grid and saved setup, then choose Check room setups again.");
  assert.equal(UI.nextStep([]),"Grid could not be checked; open the Map tab, verify Squares across or Click two crossings, then check again.");
  assert.ok(UI.nextStep(steps.map(s=>s.key==="grid"?{...s,done:true,count:null}:s)).includes("could not be checked"));
});
test("Done tooltip and plain report share next-step guidance without changing totals",async()=>{
  const p=page();await p.press();
  const line=p.line(),done=p.rows()[1].children.at(-1);
  const next=UI.nextStep(ANSWER.maps[0].steps);
  assert.ok(next.includes("Room (R)"));
  assert.equal(done.title,"Next: "+next);
  assert.equal(done.children[0].title,done.title);
  assert.equal(done.children[0].textContent,"7 of 10");
  done.children[1].onclick();
  const report=p.rows()[2].children[0].children[0].value;
  assert.ok(report.includes("Next: "+next));
  assert.equal(p.line(),line);
  assert.equal(p.calls.length,1);
  const attic=ANSWER.maps[2];
  assert.ok(UI.roomReport(attic,ANSWER.summary.maps[2]).includes("Next: "+UI.nextStep(attic.steps)));
});

test("all-rooms report keeps the overall line first, one warning and table order",()=>{
  const answer={...ANSWER,maps:ANSWER.maps.map((m,i)=>i===0?{...m,findings:[{code:"open-secret-door",kind:"door",index:0,message:"Close door 1 or clear its Secret setting."}]}:m)};
  const warning="DM only: reports may contain secret-door information; review before sharing.";
  const expected=[UI.overall(answer)+"\n"+warning+"\nCoverage: 2 rooms set up; 0 rooms not set up yet; 1 room unreadable; 1 room using this game’s saved setup; 1 room using the campaign’s shipped setup.\n"+"Rooms with sealed exits: 0 of 2 readable rooms\nVision switched on: 1 of 2 readable rooms\n"+expectedStepSummary(answer)+"\n"+expectedReadiness(answer)+"\nFindings are likely mistakes in the saved setup; Check this room in the editor gives fuller advice for one room.",
    UI.roomReport(answer.maps[0],answer.summary.maps[0],false),
    UI.roomReport(answer.maps[1],answer.summary.maps[1],false),
    "Attic: No readable room setup. (Unreadable)\nSecret doors: ?; Locked doors: ?.\nLights currently put out: unknown.\nLow obstacles (block movement, not sight): unknown\nSealed exits: unknown\nVision: switched off"].join("\n\n");
  assert.equal(UI.allRoomsReport(answer),expected);
  assert.equal(UI.allRoomsReport(answer).split(warning).length,2);
  assert.equal(UI.allRoomsReport({maps:[],summary:{maps:[],done:0,total:0}}),"This game has no maps.\n"+warning+"\nCoverage: 0 rooms set up; 0 rooms not set up yet; 0 rooms unreadable; 0 rooms using this game’s saved setup; 0 rooms using the campaign’s shipped setup.\n"+"Rooms with sealed exits: 0 of 0 readable rooms\nVision switched on: 0 of 0 readable rooms\n"+expectedStepSummary({maps:[]})+"\n"+expectedReadiness({maps:[]})+"\nFindings are likely mistakes in the saved setup; Check this room in the editor gives fuller advice for one room.");
});
test("all-rooms report toggles below the table and clears immediately on recheck or refusal",async()=>{
  const p=page();
  const panel=p.block.children[3],button=panel.children[0],field=panel.children[1];
  assert.equal(panel.hidden,true);assert.equal(field.hidden,true);assert.equal(field.value,"");
  await p.press();
  assert.equal(panel.hidden,false);assert.equal(button.textContent,"Report for every room");
  assert.equal(button.type,"button");assert.equal(button.attrs["aria-expanded"],"false");
  assert.equal(field.tag,"textarea");assert.equal(field.readOnly,true);
  const line=p.line();
  button.onclick();
  assert.equal(field.hidden,false);assert.equal(field.value,UI.allRoomsReport(ANSWER));
  assert.equal(button.attrs["aria-expanded"],"true");
  button.onclick();
  assert.equal(field.hidden,true);assert.equal(field.value,"");
  assert.equal(button.attrs["aria-expanded"],"false");
  button.onclick();
  assert.equal(p.calls.length,1);assert.equal(p.line(),line);
  p.answer=[200,{maps:[ANSWER.maps[2]],summary:Status.summary([ROOMS[2]])}];
  const pending=p.press();
  assert.equal(field.hidden,true);assert.equal(field.value,"");assert.equal(panel.hidden,true);
  button.onclick();assert.equal(field.value,"");
  await pending;
  button.onclick();assert.ok(field.value.includes("Attic: No readable room setup."));
  assert.ok(!field.value.includes("Room setup report: Hall"));
  p.answer=[403,"DM connection required"];await p.press();
  assert.equal(panel.hidden,true);assert.equal(field.value,"");
  p.answer=[200,{maps:[],summary:{maps:[],done:0,total:0}}];await p.press();
  assert.equal(panel.hidden,true);
});

test("standalone reports carry the sharing warning but the combined report carries it once",()=>{
  const warning="DM only: reports may contain secret-door information; review before sharing.";
  for(const m of ANSWER.maps){
    const entry=ANSWER.summary.maps.find(s=>s.map===m.map),report=UI.roomReport(m,entry);
    assert.equal(report.split("\n")[1],warning);
    assert.equal(report.split(warning).length,2);
    assert.ok(!UI.roomReport(m,entry,false).includes(warning));
  }
  assert.equal(UI.allRoomsReport(ANSWER).split(warning).length,2);
});
test("starting another check immediately removes old room details and reports",async()=>{
  const findings=[{code:"duplicate-wall",kind:"wall",index:1,message:"Remove wall 2."}];
  const answer={...ANSWER,maps:ANSWER.maps.map((m,i)=>i===0?{...m,findings}:m)};
  const p=page({answer:[200,answer]});await p.press();
  const hall=p.rows()[1],report=hall.children.at(-1).children[1],finding=hall.children[1+KEYS.length].children[0];
  report.onclick();finding.onclick();
  assert.equal(p.rows().length,6);
  const pending=p.press();
  assert.equal(p.rows().length,0);
  assert.equal(p.line(),"");
  report.onclick();finding.onclick();
  assert.equal(p.rows().length,0);
  await pending;
  assert.equal(p.rows().length,4);
  assert.equal(p.rows()[1].children.at(-1).children[1].attrs["aria-expanded"],"false");
  assert.equal(p.rows()[1].children[1+KEYS.length].children[0].attrs["aria-expanded"],"false");
  assert.equal(p.calls.length,2);
});

test("room filters distinguish basic work, findings and unreadable setups",()=>{
  const steps=["grid","outerWalls","innerWalls","doors","lights","ambient","vision"].map(key=>({key,done:true,count:1}));
  const clean={steps,findings:[]};
  assert.equal(UI.matchesRoom(clean,"all"),true);
  assert.equal(UI.matchesRoom(clean,"work"),false);
  assert.equal(UI.matchesRoom({...clean,steps:[...steps,{key:"terrain",done:false,count:0}]},"work"),false);
  for(const key of steps.map(s=>s.key)){
    assert.equal(UI.matchesRoom({...clean,steps:steps.map(s=>s.key===key?{...s,done:false,count:0}:s)},"work"),true);
    assert.equal(UI.matchesRoom({...clean,steps:steps.map(s=>s.key===key?{...s,done:false,count:0,notNeeded:true}:s)},"work"),false);
  }
  assert.equal(UI.matchesRoom({...clean,steps:steps.slice(1)},"work"),true);
  assert.equal(UI.matchesRoom({...clean,steps:steps.map(s=>s.key==="grid"?{...s,count:null}:s)},"work"),true);
  assert.equal(UI.matchesRoom({...clean,findings:null,setupState:"unreadable"},"unreadable"),true);
  assert.equal(UI.matchesRoom(clean,"unreadable"),false);
  assert.equal(UI.matchesRoom({...clean,findings:[{message:"Fix wall."}]},"findings"),true);
  assert.equal(UI.matchesRoom(clean,"findings"),false);
  assert.equal(UI.matchesRoom({...clean,findings:null},"findings"),false);
});
test("room filter preserves full reports and totals, closes only hidden details, and survives checks",async()=>{
  const findings=[{code:"duplicate-wall",kind:"wall",index:1,message:"Remove wall 2."}];
  const answer={...ANSWER,maps:ANSWER.maps.map((m,i)=>i===0?{...m,findings}:m)};
  const p=page({answer:[200,answer]});await p.press();
  const control=p.block.children[0],select=p.show,empty=p.empty;
  assert.equal(select.tag,"select");assert.equal(select.value,"all");
  assert.deepEqual(select.children.map(o=>o.textContent),["All rooms","Needs work","With findings","Unreadable","Not set up yet","Set up","Not ready to play","This game’s saved setup","The campaign’s shipped setup","Has hidden doors","Without sealed exits","Vision switched off"]);
  const panel=p.block.children[3],allButton=panel.children[0],field=panel.children[1];
  const hall=p.rows()[1],crypt=p.rows()[2],attic=p.rows()[3];
  const hallReport=hall.children.at(-1).children[1],cryptReport=crypt.children.at(-1).children[1],finding=hall.children[1+KEYS.length].children[0];
  hallReport.onclick();finding.onclick();cryptReport.onclick();allButton.onclick();
  assert.equal(p.rows().length,7);
  const change=value=>{select.value=value;select.onchange();};
  change("findings");
  assert.equal(hall.hidden,false);assert.equal(crypt.hidden,true);assert.equal(attic.hidden,true);
  assert.equal(hallReport.attrs["aria-expanded"],"true");assert.equal(finding.attrs["aria-expanded"],"true");
  assert.equal(cryptReport.attrs["aria-expanded"],"false");assert.equal(p.rows().length,6);
  assert.ok(p.line().startsWith(UI.overall(answer)));assert.ok(p.line().includes("Showing 1 of 3 rooms"));
  assert.ok(field.value.includes("Showing 1 of 3 rooms"));assert.ok(field.value.includes("Room setup report: <b>Crypt</b>"));
  assert.ok(field.value.includes("Attic: No readable room setup."));
  assert.equal(p.calls.length,1);
  change("unreadable");
  assert.equal(hall.hidden,true);assert.equal(attic.hidden,false);
  assert.equal(hallReport.attrs["aria-expanded"],"false");assert.equal(finding.attrs["aria-expanded"],"false");
  assert.equal(p.rows().length,4);
  hallReport.onclick();finding.onclick();assert.equal(p.rows().length,4);
  change("work");assert.equal(hall.hidden,false);
  change("all");assert.equal(p.line(),UI.overall(answer));assert.equal(field.value,UI.allRoomsReport(answer));
  assert.equal(crypt.hidden,false);assert.equal(cryptReport.attrs["aria-expanded"],"false");
  change("findings");p.answer=[200,ANSWER];await p.press();
  assert.equal(select.value,"findings");assert.equal(empty.hidden,false);
  assert.equal(empty.textContent,"No rooms match this filter.");
  assert.ok(p.line().includes("Showing 0 of 3 rooms"));
  assert.ok(p.rows().slice(1).every(row=>row.hidden));
  allButton.onclick();assert.ok(field.value.includes("Room setup report: Hall"));
  assert.equal(p.calls.length,2);
  p.answer=[403,"DM connection required"];await p.press();
  assert.equal(p.showLabel.hidden,true);assert.equal(panel.hidden,true);
  const player=page({dm:false});await player.press();
  assert.equal(player.block.children[0].hidden,true);assert.equal(player.calls.length,0);
});

test("missing and damaged saved setups are distinct in the DM response",async t=>{
  const f=await fixture(t,{configuration:null});
  const before=await told(f);
  assert.equal(before.maps[0].setupState,"missing");
  assert.equal(before.maps[1].setupState,"missing");
  fs.writeFileSync(f.configFile(OTHER),"");
  const after=await told(f);
  assert.equal(after.maps[0].setupState,"missing");
  assert.equal(after.maps[1].setupState,"unreadable");
  assert.equal(after.maps[1].findings,null);
  assert.deepEqual(after.summary,before.summary);
  assert.equal(fs.readFileSync(f.configFile(OTHER),"utf8"),"");
});
test("without sealed exits filters only readable rooms with a known empty exit list and leaves work navigation unchanged",async()=>{
  const workSteps=[{key:"grid",done:false,count:0}];
  const exit={id:"sealed-door",axis:null,between:null,from:null,to:null};
  const make=(name,setupState,sealedExits,extra={})=>({map:"/"+name,name,setupState,sealedExits,steps:workSteps,findings:setupState==="readable"?[]:null,...extra});
  const maps=[
    make("Start","readable",[],{setupSource:"campaign"}),
    make("Sealed","readable",[exit],{setupSource:"override",exitSealLifted:true}),
    make("Missing","missing",null),
    make("Unreadable","unreadable",null),
    make("Other","readable",[],{setupSource:"override"}),
    make("Unknown exits","readable",undefined),
    make("Unknown setup",undefined,[]),
    make("Damaged","unreadable",[])
  ];
  const answer={maps,summary:Status.summary(maps)};
  assert.deepEqual(maps.map(m=>UI.matchesRoom(m,"withoutSealedExits")),[true,false,false,false,true,false,false,false]);
  assert.equal(UI.matchesRoom(null,"withoutSealedExits"),false);
  const line="Rooms with sealed exits: 1 of 4 readable rooms";
  const p=page({answer:[200,answer]});await p.press();
  const rows=p.rows().slice(1),panel=p.block.children[3],button=panel.children[0],field=panel.children[1];
  button.onclick();
  assert.ok(field.value.split("\n\n")[0].split("\n").includes(line));
  assert.equal(field.value.split(line).length,2);
  const prev=p.nav.children[0],next=p.nav.children[1];
  assert.equal(prev.disabled,false);assert.equal(next.disabled,false);
  const before=p.line();
  p.show.value="withoutSealedExits";p.show.onchange();
  assert.deepEqual(rows.map(tr=>tr.hidden),[false,true,true,true,false,true,true,true]);
  assert.ok(p.line().startsWith(before));
  assert.ok(p.line().includes("Showing 2 of 8 rooms"));
  assert.ok(field.value.split("\n\n")[0].split("\n").includes(line));
  assert.ok(field.value.includes("Room setup report: Sealed"));
  assert.equal(next.disabled,false);assert.equal(prev.disabled,false);
  next.onclick();assert.equal(p.current,maps[0].map);
  next.onclick();assert.equal(p.current,maps[1].map);
  prev.onclick();assert.equal(p.current,maps[0].map);
  prev.onclick();assert.equal(p.current,maps.at(-1).map);
  assert.equal(p.calls.length,1);
  await p.press();assert.equal(p.show.value,"withoutSealedExits");
  assert.deepEqual(p.rows().slice(1).map(tr=>tr.hidden),[false,true,true,true,false,true,true,true]);
  p.answer=[200,{maps:[maps[1]],summary:Status.summary([maps[1]])}];await p.press();
  assert.equal(p.empty.hidden,false);
  assert.equal(next.disabled,false);assert.equal(prev.disabled,false);
  button.onclick();assert.ok(field.value.split("\n\n")[0].split("\n").includes("Rooms with sealed exits: 1 of 1 readable rooms"));
});

test("vision switch status follows the room preference through the existing DM route",async t=>{
  const f=await fixture(t,{configuration:hall(),enabled:false});
  const read=async()=> (await told(f)).maps.find(m=>m.map===HALL);
  let room=await read();
  assert.equal(room.visionEnabled,false);
  await f.config({type:"toggle",url:HALL,enabled:true});
  room=await read();assert.equal(room.visionEnabled,true);
  await f.restart();room=await read();assert.equal(room.visionEnabled,true);
  // An unreadable override does not change the stored switch preference.
  fs.writeFileSync(f.configFile(HALL),"{");
  room=await read();assert.equal(room.setupState,"unreadable");assert.equal(room.visionEnabled,true);
  await f.config({type:"save",url:HALL,configuration:hall()});
  await f.config({type:"toggle",url:HALL,enabled:false});
  room=await read();assert.equal(room.visionEnabled,false);
  const screens=await f.players();
  for(const [,headers] of NOBODY)assert.equal((await asked(f,headers)).status,403);
  for(const screen of Object.values(screens))assert.ok(!screen.raw.includes('"visionEnabled"'));
});
test("vision switched off filters by the switch rather than vision step completion and preserves work navigation",async()=>{
  const make=(name,setupState,visionEnabled,done)=>({map:"/"+name,name,setupState,setupSource:"override",visionEnabled,steps:[{key:"vision",done,count:1}],findings:setupState==="readable"?[]:null});
  const maps=[
    make("Off","readable",false,false),
    make("On but blocked","readable",true,false),
    make("Unreadable","unreadable",false,false),
    make("Missing","missing",false,false),
    make("Unknown","readable",undefined,false),
    make("On","readable",true,true)
  ];
  const answer={maps,summary:Status.summary(maps)},p=page({answer:[200,answer]});await p.press();
  assert.deepEqual(maps.map(m=>UI.matchesRoom(m,"visionOff")),[true,false,false,false,false,false]);
  assert.match(UI.roomReport(maps[0],null),/Setup source: This game’s saved setup\nVision: switched off\n/);
  assert.match(UI.roomReport(maps[1],null),/Setup source: This game’s saved setup\nVision: switched on\n/);
  assert.ok(UI.roomReport(maps[4],null).includes("Vision: switch state unknown"));
  const panel=p.block.children[3],button=panel.children[0],field=panel.children[1];
  const line="Vision switched on: 2 of 4 readable rooms";
  button.onclick();assert.ok(field.value.split("\n\n")[0].split("\n").includes(line));
  p.show.value="visionOff";p.show.onchange();
  assert.deepEqual(p.rows().slice(1).map(tr=>tr.hidden),[false,true,true,true,true,true]);
  assert.ok(field.value.split("\n\n")[0].split("\n").includes(line));
  assert.ok(field.value.includes("Room setup report: On but blocked"));
  const prev=p.nav.children[0],next=p.nav.children[1];
  next.onclick();assert.equal(p.current,maps[0].map);
  next.onclick();assert.equal(p.current,maps[1].map);
  prev.onclick();assert.equal(p.current,maps[0].map);
  assert.equal(p.calls.length,1);
  await p.press();assert.equal(p.show.value,"visionOff");
  p.answer=[200,{maps:[maps[1]],summary:Status.summary([maps[1]])}];await p.press();
  assert.equal(p.empty.hidden,false);assert.equal(next.disabled,false);
  button.onclick();assert.ok(field.value.split("\n\n")[0].split("\n").includes("Vision switched on: 1 of 1 readable rooms"));
});

test("missing and unreadable rooms have separate filters and report wording",async()=>{
  const missing={...ANSWER.maps[2],map:"/missing",name:"Untouched",setupState:"missing"};
  const damaged={...ANSWER.maps[2],setupState:"unreadable"};
  const answer={...ANSWER,maps:[ANSWER.maps[0],missing,damaged]};
  assert.equal(UI.matchesRoom(missing,"unreadable"),false);
  assert.equal(UI.matchesRoom(missing,"missing"),true);
  assert.equal(UI.matchesRoom(damaged,"unreadable"),true);
  assert.equal(UI.matchesRoom(damaged,"missing"),false);
  assert.equal(UI.matchesRoom({findings:null},"unreadable"),false);
  assert.equal(UI.matchesRoom({findings:null},"missing"),false);
  const p=page({answer:[200,answer]});await p.press();
  const select=p.show;
  const [hall,untouched,attic]=p.rows().slice(1),col=1+KEYS.length;
  assert.equal(untouched.children[col].title,"Not set up yet.");
  assert.equal(attic.children[col].title,"No readable room setup.");
  select.value="unreadable";select.onchange();
  assert.deepEqual([hall.hidden,untouched.hidden,attic.hidden],[true,true,false]);
  select.value="missing";select.onchange();
  assert.deepEqual([hall.hidden,untouched.hidden,attic.hidden],[true,false,true]);
  const field=p.block.children[3].children[1];p.block.children[3].children[0].onclick();
  assert.ok(field.value.includes("Untouched: Not set up yet."));
  assert.ok(field.value.includes("Attic: No readable room setup."));
  assert.ok(UI.roomReport(missing,null).includes("Findings: Not set up yet."));
  assert.ok(UI.roomReport(damaged,null).includes("Findings: No readable room setup."));
  assert.equal(p.calls.length,1);
});

test("Findings wording distinguishes the saved setup table from fuller editor advice",async()=>{
  const explanation="Findings are likely mistakes in the saved setup; Check this room in the editor gives fuller advice for one room.";
  const p=page();await p.press();
  const heading=p.rows()[0].children[1+KEYS.length];
  assert.equal(heading.children[0].textContent,"Findings");
  assert.equal(heading.title,explanation);
  for(const room of ANSWER.maps){
    const entry=ANSWER.summary.maps.find(s=>s.map===room.map);
    assert.equal(UI.roomReport(room,entry).split(explanation).length,2);
    assert.ok(!UI.roomReport(room,entry,false).includes(explanation));
  }
  const combined=UI.allRoomsReport(ANSWER);
  assert.equal(combined.split(explanation).length,2);
  assert.ok(combined.includes("Attic: No readable room setup."));
  p.rows()[1].children.at(-1).children[1].onclick();
  assert.ok(p.rows()[2].children[0].children[0].value.includes(explanation));
  p.block.children[3].children[0].onclick();
  assert.ok(p.block.children[3].children[1].value.includes(explanation));
});

test("previous and next work room follow the existing work predicate and map order",()=>{
  const done=["grid","outerWalls","innerWalls","doors","lights","ambient","vision"].map(key=>({key,done:true,count:1}));
  const good={map:"/good",steps:done},a={map:"/a",steps:[]},b={map:"/b",steps:done.slice(1)};
  const answer={maps:[a,good,b]};
  assert.equal(UI.workRoom(answer,null,1),a);
  assert.equal(UI.workRoom(answer,null,-1),b);
  assert.equal(UI.workRoom(answer,good.map,1),b);
  assert.equal(UI.workRoom(answer,good.map,-1),a);
  assert.equal(UI.workRoom(answer,b.map,1),a);
  assert.equal(UI.workRoom(answer,a.map,-1),b);
  assert.equal(UI.workRoom({maps:[good]},null,1),null);
  assert.equal(UI.workRoom(null,null,-1),null);
  assert.equal(UI.workRoom({maps:[a]},a.map,1),a);
});
test("work room navigation uses last check, not the filter, and respects the existing map switch",async()=>{
  const p=page(),nav=p.nav,prev=nav.children[0],next=nav.children[1],note=nav.children[2];
  assert.equal(prev.disabled,true);assert.equal(next.disabled,true);
  assert.ok(note.textContent.includes("Check room setups"));
  next.onclick();assert.deepEqual(p.jumps,[]);
  await p.press();
  const work=ANSWER.maps.filter(m=>UI.matchesRoom(m,"work"));
  assert.ok(work.length>1);
  assert.equal(next.disabled,false);assert.equal(prev.disabled,false);
  assert.ok(note.textContent.includes("last check"));
  const select=p.show;
  select.value="findings";select.onchange();
  next.onclick();assert.equal(p.current,work[0].map);
  next.onclick();assert.equal(p.current,work[1].map);
  prev.onclick();assert.equal(p.current,work[0].map);
  p.current=work.at(-1).map;next.onclick();assert.equal(p.current,work[0].map);
  p.stay=true;next.onclick();assert.equal(p.current,work[0].map);
  p.stay=false;next.onclick();assert.equal(p.current,work[1].map);
  assert.equal(p.calls.length,1);assert.equal(p.line(),UI.overall(ANSWER)+" "+UI.filterNote(ANSWER,"findings"));
  const complete={...ANSWER.maps[0],steps:ANSWER.maps[0].steps.map(s=>({...s,done:true,count:1}))};
  p.answer=[200,{maps:[complete],summary:Status.summary([complete])}];
  const pending=p.press();assert.equal(next.disabled,true);
  await pending;assert.equal(next.disabled,true);assert.equal(prev.disabled,true);
  assert.equal(note.textContent,"No room needs work in the last check.");
  p.answer=[403,"DM connection required"];await p.press();
  assert.ok(note.textContent.includes("Check room setups"));assert.equal(next.disabled,true);
  const player=page({dm:false}),playerNav=player.nav;
  await player.press();playerNav.children[1].onclick();
  assert.equal(playerNav.hidden,true);assert.deepEqual(player.jumps,[]);assert.equal(player.calls.length,0);
  const noJump=page({jump:false});await noJump.press();
  assert.equal(noJump.nav.children[1].disabled,true);
});

test("setup state words use only the server classification in cells and reports",async()=>{
  const answer={...ANSWER,maps:ANSWER.maps.map((m,i)=>i===1?{...m,findings:null,setupState:"missing"}:m)};
  const p=page({answer:[200,answer]});await p.press();
  assert.deepEqual(p.rows().slice(1).map(tr=>tr.children[0].children[1].textContent),["Set up","Not set up yet","Unreadable"]);
  assert.equal(UI.setupStateLabel({findings:[]}),"Setup state unknown");
  assert.equal(UI.setupStateLabel({setupState:"unexpected"}),"Setup state unknown");
  for(const [i,m] of answer.maps.entries()){
    const expected=["Set up","Not set up yet","Unreadable"][i];
    assert.ok(UI.roomReport(m,null).includes("Setup state: "+expected));
  }
  const report=UI.allRoomsReport(answer);
  assert.ok(report.includes("Setup state: Set up"));
  assert.ok(report.includes("<b>Crypt</b>: Not set up yet."));
  assert.ok(report.includes("Attic: No readable room setup. (Unreadable)"));
  assert.equal(p.line(),UI.overall(answer));
});
test("current room marker follows table buttons, work navigation and external map changes",async()=>{
  const p=page();p.current=ANSWER.maps[1].map;await p.press();
  const rows=p.rows().slice(1);
  const marks=()=>rows.map(tr=>[tr.children[0].children[2].hidden,tr.children[0].children[0].attrs["aria-current"]]);
  const expected=i=>rows.map((_,j)=>[i!==j,i===j?"location":"false"]);
  assert.deepEqual(marks(),expected(1));
  assert.equal(rows[1].children[0].children[2].textContent,"Viewing");
  rows[0].children[0].children[0].onclick();assert.deepEqual(marks(),expected(0));
  const nav=p.nav;
  nav.children[1].onclick();assert.deepEqual(marks(),expected(1));
  nav.children[0].onclick();assert.deepEqual(marks(),expected(0));
  p.stay=true;nav.children[1].onclick();assert.deepEqual(marks(),expected(0));
  p.stay=false;
  assert.equal(p.observers.length,1);
  assert.equal(p.observers[0].node,p.el.map);
  assert.deepEqual(Array.from(p.observers[0].options.attributeFilter),["src"]);
  p.changeView(ANSWER.maps[2].map);assert.deepEqual(marks(),expected(2));
  const select=p.show;
  select.value="findings";select.onchange();
  assert.equal(rows[2].hidden,true);assert.deepEqual(marks(),expected(2));
  p.changeView(ANSWER.maps[0].map);assert.deepEqual(marks(),expected(0));
  select.value="all";select.onchange();assert.deepEqual(marks(),expected(0));
  p.changeView("/outside");assert.deepEqual(marks(),expected(-1));
  p.changeView(ANSWER.maps[1].map);assert.deepEqual(marks(),expected(1));
  p.dm=false;p.changeView(ANSWER.maps[0].map);assert.deepEqual(marks(),expected(-1));
  assert.equal(p.calls.length,1);
});

test("room sorting is stable, uses recorded step states, and leaves unknown values last",()=>{
  const make=(map,step,setupState,findings)=>({map,steps:step?[{key:"vision",...step}]:[],setupState,findings});
  const a=make("/a",{done:false,count:0},"missing",null);
  const b=make("/b",{done:true,count:1},"readable",[]);
  const c=make("/c",{done:false,count:0,notNeeded:true},"readable",[{message:"Fix."}]);
  const d=make("/d",{done:false,count:null},"unreadable",null);
  const e=make("/e",{done:false,count:0},"missing",null);
  const f=make("/f",null,undefined,undefined);
  const maps=[a,b,c,d,e,f],answer={maps,summary:{maps:[{map:"/a",done:2,total:4},{map:"/b",done:4,total:8},{map:"/c",done:3,total:4},{map:"/d",done:0,total:0},{map:"/e",done:1,total:4}]}};
  const order=(key,reverse=false)=>UI.sortedRooms(answer,key,reverse).map(m=>m.map).join(",");
  assert.equal(order("room"),"/a,/b,/c,/d,/e,/f");
  assert.equal(order("vision"),"/b,/a,/e,/c,/d,/f");
  assert.equal(order("vision",true),"/c,/a,/e,/b,/d,/f");
  assert.equal(order("setupState"),"/b,/c,/a,/e,/d,/f");
  assert.equal(order("setupState",true),"/d,/a,/e,/b,/c,/f");
  assert.equal(order("findings"),"/c,/b,/a,/d,/e,/f");
  assert.equal(order("findings",true),"/b,/c,/a,/d,/e,/f");
  assert.equal(order("done"),"/c,/a,/b,/e,/d,/f");
  assert.equal(order("done",true),"/e,/a,/b,/c,/d,/f");
  assert.equal(maps.map(m=>m.map).join(","),"/a,/b,/c,/d,/e,/f");
  for(const [key] of UI.STEPS){
    const room={map:"/step",steps:[{key,done:true,count:1}]};
    assert.equal(UI.sortedRooms({maps:[f,room]},key,false)[0],room);
  }
});
test("keyboard-reachable sort headings retain filter, notes, detail rows, reports and navigation order",async()=>{
  const answer={...ANSWER,maps:ANSWER.maps.map((m,i)=>i===0?{...m,findings:[{message:"Fix."}],steps:m.steps.map(s=>s.key==="vision"?{...s,done:false,note:"Too detailed for sight in play."}:s)}:m)};
  const p=page({answer:[200,answer]});p.current=answer.maps[0].map;await p.press();
  const header=p.rows()[0],buttons=header.children.map(c=>c.children[0]);
  const state=header.children[0].children[1],note=p.sortNote;
  assert.ok(buttons.every(b=>b.tag==="button"&&b.type==="button"));
  assert.equal(state.tag,"button");assert.equal(state.textContent,"Setup state");
  assert.equal(note.textContent,"Sort: Room — map order.");
  assert.equal(header.children[0].attrs["aria-sort"],"other");
  const hall=p.rows()[1],crypt=p.rows()[2],attic=p.rows()[3];
  const report=hall.children.at(-1).children[1];report.onclick();
  const details=p.rows()[2],visionCol=1+KEYS.indexOf("vision");
  assert.equal(hall.children[visionCol].title,"Too detailed for sight in play.");
  buttons.at(-1).onclick(); // highest completion first
  assert.equal(note.textContent,"Sort: Done — highest completion first.");
  assert.equal(header.children.at(-1).attrs["aria-sort"],"descending");
  buttons.at(-1).onclick();
  assert.equal(note.textContent,"Sort: Done — lowest completion first.");
  assert.equal(p.rows()[1],attic);assert.equal(p.rows()[2],crypt);assert.equal(p.rows()[3],hall);assert.equal(p.rows()[4],details);
  assert.equal(report.attrs["aria-expanded"],"true");
  assert.equal(hall.children[0].children[2].hidden,false);
  assert.equal(hall.children[visionCol].title,"Too detailed for sight in play.");
  const panel=p.block.children[3];panel.children[0].onclick();
  assert.equal(panel.children[1].value,UI.allRoomsReport(answer));
  const nav=p.nav;
  nav.children[1].onclick();assert.equal(p.current,answer.maps[1].map);
  const select=p.show;
  select.value="unreadable";select.onchange();
  assert.equal(hall.hidden,true);assert.equal(report.attrs["aria-expanded"],"false");
  assert.equal(attic.hidden,false);
  assert.equal(p.line(),UI.overall(answer)+" "+UI.filterNote(answer,"unreadable"));
  assert.equal(p.calls.length,1);
  await p.press();
  assert.equal(note.textContent,"Sort: Done — lowest completion first.");
  assert.equal(p.rows()[1].children[0].children[0].textContent,"Attic");
  assert.equal(select.value,"unreadable");
  const newHeader=p.rows()[0];newHeader.children[0].children[1].onclick();
  assert.equal(note.textContent,"Sort: Setup state — set up, not set up yet, unreadable.");
  newHeader.children[0].children[0].onclick();
  assert.equal(note.textContent,"Sort: Room — map order.");
  assert.equal(p.rows()[1].children[0].children[0].textContent,"Hall");
  assert.equal(p.calls.length,2);
});

test("actionable findings recheck and navigate by structured index, never by message text",async()=>{
 const f={code:"covered-wall",kind:"wall",index:2,message:"Remove wall 3 because wall 1 already covers it."};
 const answer={...ANSWER,maps:ANSWER.maps.map((m,i)=>i===0?{...m,findings:[f]}:m)};
 const found=[],editor={dirty:()=>false,findFinding:async(map,kind,index)=>{found.push([map,kind,index]);return true;}};
 const p=page({answer:[200,answer],editor});await p.press();
 p.rows()[1].children[1+KEYS.length].children[0].onclick();
 const li=p.rows()[2].children[0].children[0].children[0],go=li.children[0],note=li.children[1];
 assert.equal(li.textContent,f.message);assert.equal(go.textContent,"Find wall 3 in editor");
 await go.onclick();assert.deepEqual(found,[[answer.maps[0].map,"wall",2]]);assert.equal(p.calls.length,2);
 p.answer=[200,ANSWER];await go.onclick();assert.equal(found.length,1);assert.match(note.textContent,/finding changed/);
 editor.dirty=()=>true;await go.onclick();assert.match(note.textContent,/Finish or close/);assert.equal(p.calls.length,3);
 p.dm=false;await go.onclick();assert.equal(p.calls.length,3);
});

test("coverage counts saved setup states independently of steps and findings",()=>{
  const maps=[{setupState:"readable",setupSource:"override",steps:[],findings:[{message:"Fix."}]},{setupState:"missing",steps:[],findings:null},{setupState:"unreadable",findings:null},{setupState:"readable",setupSource:"campaign",findings:[]}];
  const answer={maps,summary:{done:0,total:0}};
  assert.equal(UI.coverageLine(answer),"Coverage: 2 rooms set up; 1 room not set up yet; 1 room unreadable; 1 room using this game’s saved setup; 1 room using the campaign’s shipped setup.");
  assert.equal(UI.coverageLine({maps:[...maps,{},null]}),"Coverage: 2 rooms set up; 1 room not set up yet; 1 room unreadable; 1 room using this game’s saved setup; 1 room using the campaign’s shipped setup; 1 room with unknown setup state.");
  assert.equal(UI.coverageLine(null),"Coverage: 0 rooms set up; 0 rooms not set up yet; 0 rooms unreadable; 0 rooms using this game’s saved setup; 0 rooms using the campaign’s shipped setup.");
  assert.equal(UI.matchesRoom(maps[0],"readable"),true);
  assert.equal(UI.matchesRoom(maps[1],"readable"),false);
  assert.equal(UI.matchesRoom(maps[2],"readable"),false);
  assert.equal(UI.matchesRoom({findings:[]},"readable"),false);
  const combined=UI.allRoomsReport(answer,"missing");
  assert.equal(combined.split(UI.coverageLine(answer)).length,2);
  assert.ok(combined.startsWith(UI.overall(answer)+"\nDM only:"));
  assert.ok(!UI.roomReport(maps[0],null).includes("Coverage:"));
});
test("coverage buttons filter the last check without changing counts, sort, reports or navigation",async()=>{
  const answer={...ANSWER,maps:ANSWER.maps.map((m,i)=>i===1?{...m,setupState:"missing",findings:null}:m)};
  const p=page({answer:[200,answer]});
  const coverage=p.coverage,select=p.show;
  const buttons=coverage.children.slice(1,4);
  assert.equal(coverage.hidden,true);
  buttons[0].onclick();assert.equal(select.value,"all");assert.equal(p.calls.length,0);
  await p.press();
  assert.equal(coverage.hidden,false);
  assert.deepEqual(buttons.map(b=>[b.tag,b.type,b.textContent]),[["button","button","1 room set up"],["button","button","1 room not set up yet"],["button","button","1 room unreadable"]]);
  const [hall,crypt,attic]=p.rows().slice(1),line=p.line();
  const report=hall.children.at(-1).children[1];report.onclick();
  const combined=p.block.children[3];combined.children[0].onclick();
  const sort=p.rows()[0].children.at(-1).children[0];sort.onclick();sort.onclick();
  for(const [i,key] of ["readable","missing","unreadable"].entries()){
    buttons[i].onclick();assert.equal(select.value,key);
    assert.deepEqual([hall,crypt,attic].map(tr=>tr.hidden),[0,1,2].map(j=>j!==i));
    assert.deepEqual(buttons.map(b=>b.attrs["aria-pressed"]),[0,1,2].map(j=>String(i===j)));
    assert.ok(p.line().startsWith(line));
    assert.ok(p.line().includes("Showing 1 of 3 rooms"));
    assert.equal(combined.children[1].value,UI.allRoomsReport(answer,key));
    assert.equal(combined.children[1].value.split(UI.coverageLine(answer)).length,2);
  }
  assert.equal(report.attrs["aria-expanded"],"false");
  assert.deepEqual(buttons.map(b=>b.textContent),["1 room set up","1 room not set up yet","1 room unreadable"]);
  assert.equal(p.rows()[1],attic);
  const next=p.nav.children[1];next.onclick();
  assert.equal(p.current,UI.workRoom(answer,null,1).map);
  select.value="all";select.onchange();
  assert.deepEqual(buttons.map(b=>b.attrs["aria-pressed"]),["false","false","false"]);
  assert.equal(p.calls.length,1);
  buttons[1].onclick();
  p.answer=[200,ANSWER];const pending=p.press();
  assert.equal(coverage.hidden,true);
  await pending;
  assert.equal(select.value,"missing");
  assert.deepEqual(buttons.map(b=>b.textContent),["2 rooms set up","0 rooms not set up yet","1 room unreadable"]);
  assert.equal(p.empty.hidden,false);
  assert.equal(p.calls.length,2);
  p.answer=[200,{maps:[],summary:{maps:[],done:0,total:0}}];await p.press();
  assert.equal(coverage.hidden,false);
  assert.deepEqual(buttons.map(b=>b.textContent),["0 rooms set up","0 rooms not set up yet","0 rooms unreadable"]);
  assert.ok(buttons.every(b=>b.disabled));
  p.answer=[403,"DM connection required"];await p.press();assert.equal(coverage.hidden,true);
  const player=page({dm:false}),playerCoverage=player.coverage;
  await player.press();playerCoverage.children[1].onclick();
  assert.equal(playerCoverage.hidden,true);assert.equal(player.calls.length,0);
});

test("step notes are readable as words without hover and do not infer missing data",()=>{
  assert.equal(UI.stepState({done:true,count:1}),"Done");
  assert.equal(UI.stepState({done:false,count:0}),"Not done");
  assert.equal(UI.stepState({done:false,count:0,notNeeded:true}),"Not needed");
  assert.equal(UI.stepState({done:false,count:null}),"Unknown");
  assert.equal(UI.stepState({done:true,count:null}),"Unknown");
  assert.equal(UI.stepState({count:1}),"Unknown");
  assert.equal(UI.stepState(undefined),"Unknown");
});
test("step note buttons expose every note, keep one open and follow the filtered table",async()=>{
  const answer={...ANSWER,maps:ANSWER.maps.map((m,i)=>i===0?{...m,steps:m.steps.map(s=>s.key==="vision"?{...s,done:false,note:"Too detailed for sight in play."}:s)}:m)};
  const p=page({answer:[200,answer]});
  const note=p.stepNote;
  assert.equal(note.hidden,true);
  await p.press();
  const [hall,crypt,attic]=p.rows().slice(1);
  const steps=hall.children.slice(1,12).map(c=>c.children[0]);
  for(const [i,b] of steps.entries()){
    const step=answer.maps[0].steps[i];
    assert.equal(b.tag,"button");assert.equal(b.type,"button");
    assert.equal(b.textContent,UI.cell(step).text);
    assert.equal(b.attrs["aria-label"],"Hall: "+HEADINGS[i]+" — "+UI.stepState(step)+"; show note");
    assert.equal(b.attrs["aria-expanded"],"false");
    assert.equal(b.attrs["aria-controls"],"mapSetupsStepNote");
    assert.equal(hall.children[i+1].title,step.note);
  }
  assert.equal(note.id,"mapSetupsStepNote");
  assert.equal(note.attrs["role"],"status");
  const v=steps[KEYS.indexOf("vision")],grid=steps[0];
  v.onclick();
  assert.equal(note.hidden,false);
  assert.equal(note.textContent,"Hall — Vision: Not done. Too detailed for sight in play.");
  assert.equal(v.attrs["aria-expanded"],"true");
  grid.onclick();
  assert.equal(v.attrs["aria-expanded"],"false");
  assert.equal(grid.attrs["aria-expanded"],"true");
  assert.equal(note.textContent,"Hall — Grid: Done. "+answer.maps[0].steps[0].note);
  grid.onclick();assert.equal(note.hidden,true);assert.equal(note.textContent,"");
  const unknown=crypt.children[2].children[0];unknown.onclick();
  assert.equal(note.textContent,"<b>Crypt</b> — Outer walls: Unknown. A usable grid is needed to judge picture edges.");
  const sort=p.rows()[0].children.at(-1).children[0];sort.onclick();sort.onclick();
  assert.equal(unknown.attrs["aria-expanded"],"true");assert.equal(note.hidden,false);
  const select=p.show;
  select.value="unreadable";select.onchange();
  assert.equal(note.hidden,true);assert.equal(unknown.attrs["aria-expanded"],"false");
  unknown.onclick();assert.equal(note.hidden,true);
  const b=attic.children[1].children[0];b.onclick();assert.equal(note.hidden,false);
  assert.equal(p.rows().length,4);
  const field=p.block.children[3].children[1];p.block.children[3].children[0].onclick();
  assert.equal(field.value,UI.allRoomsReport(answer,"unreadable"));
  assert.ok(field.value.includes("Too detailed for sight in play."));
  assert.equal(p.calls.length,1);
  const pending=p.press();assert.equal(note.hidden,true);assert.equal(b.attrs["aria-expanded"],"false");
  b.onclick();assert.equal(note.hidden,true);await pending;
  b.onclick();assert.equal(note.hidden,true);
  const player=page({dm:false});await player.press();
  assert.equal(player.stepNote.hidden,true);assert.equal(player.calls.length,0);
});
test("an absent step note can be read without claiming completion",async()=>{
  const p=page({answer:[200,{maps:[{map:"/a",name:"Room",steps:[]}]}]});await p.press();
  const b=p.rows()[1].children[1].children[0],note=p.stepNote;
  b.onclick();assert.equal(note.textContent,"Room — Grid: Unknown. No note recorded.");
  assert.equal(b.textContent,"?");
});

function expectedStepSummary(answer){
  return ["Step summary (all rooms):",...KEYS.map((key,i)=>{
    const counts=[0,0,0,0];
    for(const room of answer.maps){
      const s=room.steps?.find(x=>x.key===key);
      const n=!s||!Number.isInteger(s.count)||s.count<0||typeof s.done!=="boolean"?3:s.notNeeded===true?2:s.done?0:1;
      counts[n]++;
    }
    return HEADINGS[i]+": "+counts[0]+" done, "+counts[1]+" not done, "+counts[2]+" not needed, "+counts[3]+" unknown.";
  })].join("\n");
}
test("step summary counts all four recorded states for every step without changing totals",()=>{
  const maps=[
    {steps:KEYS.map(key=>({key,done:true,count:1}))},
    {steps:KEYS.map(key=>({key,done:false,count:0}))},
    {steps:KEYS.map(key=>({key,done:false,count:0,notNeeded:true}))},
    {steps:KEYS.map(key=>({key,done:false,count:null}))},
    {steps:[]}
  ];
  const answer={maps,summary:{done:11,total:22}};
  const expected=["Step summary (all rooms):",...HEADINGS.map(label=>label+": 1 done, 1 not done, 1 not needed, 2 unknown.")].join("\n");
  assert.equal(UI.stepSummary(answer),expected);
  assert.equal(UI.stepSummary({maps:[]}),expectedStepSummary({maps:[]}));
  assert.equal(UI.stepSummary(null),expectedStepSummary({maps:[]}));
  assert.equal(UI.stepSummary(ANSWER),expectedStepSummary(ANSWER));
  const report=UI.allRoomsReport(answer,"work");
  assert.equal(report.split(expected).length,2);
  assert.ok(report.startsWith(UI.overall(answer)));
  assert.ok(!UI.roomReport(maps[0],null).includes("Step summary (all rooms):"));
  assert.equal(answer.summary.done,11);assert.equal(answer.summary.total,22);
});
test("campaign step summary is available from last check and unaffected by table filter or sort",async()=>{
  const p=page(),control=p.block.children[0],summary=p.stepSummary,toggle=summary.children[0],body=summary.children[1];
  assert.equal(summary.hidden,true);assert.equal(body.hidden,true);
  toggle.onclick();assert.equal(body.hidden,true);
  await p.press();
  assert.equal(summary.hidden,false);
  assert.equal(toggle.tag,"button");assert.equal(toggle.type,"button");
  assert.equal(toggle.attrs["aria-expanded"],"false");
  assert.equal(toggle.attrs["aria-controls"],body.id);
  toggle.onclick();
  assert.equal(body.hidden,false);assert.equal(toggle.attrs["aria-expanded"],"true");
  const expected=expectedStepSummary(ANSWER);
  assert.equal(body.textContent,expected);
  const select=p.show;select.value="unreadable";select.onchange();
  p.rows()[0].children.at(-1).children[0].onclick();
  assert.equal(body.textContent,expected);assert.equal(body.hidden,false);
  assert.equal(p.calls.length,1);
  const panel=p.block.children[3];panel.children[0].onclick();
  assert.equal(panel.children[1].value.split(expected).length,2);
  toggle.onclick();assert.equal(body.hidden,true);assert.equal(toggle.attrs["aria-expanded"],"false");
  toggle.onclick();
  p.answer=[200,{maps:[ANSWER.maps[0]],summary:Status.summary([ROOMS[0]])}];
  const pending=p.press();assert.equal(summary.hidden,true);assert.equal(body.hidden,true);assert.equal(body.textContent,"");
  toggle.onclick();assert.equal(body.hidden,true);
  await pending;
  assert.equal(summary.hidden,false);assert.equal(body.hidden,true);
  toggle.onclick();assert.equal(body.textContent,expectedStepSummary({maps:[ANSWER.maps[0]]}));
  p.answer=[200,{maps:[],summary:{maps:[],done:0,total:0}}];await p.press();
  toggle.onclick();assert.equal(body.textContent,expectedStepSummary({maps:[]}));
  p.answer=[403,"DM connection required"];await p.press();assert.equal(summary.hidden,true);assert.equal(body.hidden,true);
  const player=page({dm:false});await player.press();assert.equal(player.stepSummary.hidden,true);assert.equal(player.calls.length,0);
});

test("setup controls are grouped in workflow order outside the scrolling table",async()=>{
  const p=page(),groups=p.controls.children;
  assert.equal(p.controls.id,"mapSetupsControls");
  assert.deepEqual(groups.map(g=>[g.id,g.attrs.role,g.attrs["aria-label"],g.children[0].textContent]),[
    ["mapSetupsOverviewGroup","group","Overview","Overview"],
    ["mapSetupsFilterGroup","group","Table view","Table view"],
    ["mapSetupsNavigationGroup","group","Room navigation","Room navigation"],
    ["mapSetupsNoteGroup","group","Step note","Step note"]
  ]);
  assert.deepEqual(p.block.children.slice(0,3),[p.controls,p.el.mapSetupsTable,p.el.mapSetupsTotal]);
  assert.equal(groups[0].hidden,true);assert.equal(groups[1].hidden,true);assert.equal(groups[2].hidden,false);assert.equal(groups[3].hidden,true);
  await p.press();
  assert.equal(groups[0].hidden,false);assert.equal(groups[1].hidden,false);assert.equal(groups[3].hidden,true);
  assert.equal(p.show.value,"all");assert.equal(p.nav.children[1].textContent,"Next room needing work");
  p.coverage.children[1].onclick();assert.equal(p.show.value,"readable");
  p.stepSummary.children[0].onclick();assert.equal(p.stepSummary.children[1].hidden,false);
  p.rows()[1].children[1].children[0].onclick();assert.equal(groups[3].hidden,false);assert.equal(p.stepNote.hidden,false);
  p.show.value="unreadable";p.show.onchange();assert.equal(groups[3].hidden,true);
  assert.equal(p.calls.length,1);
  const pending=p.press();assert.equal(groups[0].hidden,true);assert.equal(groups[1].hidden,true);assert.equal(groups[3].hidden,true);
  await pending;assert.equal(groups[0].hidden,false);assert.equal(groups[1].hidden,false);
  p.answer=[403,"DM connection required"];await p.press();
  assert.equal(groups[0].hidden,true);assert.equal(groups[1].hidden,true);assert.equal(groups[3].hidden,true);
  const player=page({dm:false});await player.press();assert.equal(player.controls.hidden,true);assert.equal(player.calls.length,0);
});
test("setup control groups use bounded wrapping layout rather than clipping",()=>{
  assert.match(css,/#mapSetupsControls\s*\{[^}]*min-width:\s*0;[^}]*max-width:\s*100%;[^}]*overflow-wrap:\s*anywhere;/);
  assert.match(css,/#mapSetupsControls \.setup-control-group\s*\{[^}]*min-width:\s*0;[^}]*max-width:\s*100%;/);
  assert.match(css,/#mapSetupsControls \.setup-control-actions\s*\{[^}]*display:\s*flex;[^}]*flex-wrap:\s*wrap;[^}]*min-width:\s*0;[^}]*max-width:\s*100%;/);
  assert.match(css,/#mapSetupsControls button,\s*#mapSetupsControls select\s*\{[^}]*min-width:\s*0;[^}]*max-width:\s*100%;[^}]*white-space:\s*normal;[^}]*overflow-wrap:\s*anywhere;/);
  assert.match(css,/#mapSetupsControls label\s*\{[^}]*display:\s*flex;[^}]*flex-wrap:\s*wrap;[^}]*min-width:\s*0;[^}]*max-width:\s*100%;/);
});

function expectedReadiness(answer){
  const reasons=answer.maps.map(m=>{
    if(m.setupState==="missing")return "No saved setup.";
    if(m.setupState==="unreadable")return "Saved setup is unreadable.";
    if(m.setupState!=="readable")return "Saved setup state is unknown.";
    const grid=m.steps?.find(s=>s.key==="grid");
    if(grid?.done!==true||!Number.isInteger(grid.count)||grid.count<=0)return "No usable grid.";
    const blocking=m.findings?.find(f=>f.code==="effective-geometry");
    if(blocking)return "Sight cannot work: "+blocking.message;
    const v=m.steps?.find(s=>s.key==="vision");
    if(v?.notNeeded!==true&&(v?.done!==true||!Number.isInteger(v.count)||v.count<=0))return "Vision is not ready."+(v?.note?" "+v.note:"");
    if(!Array.isArray(m.findings))return "Sight-blocking findings could not be checked.";
    return "";
  });
  return [reasons.filter(x=>!x).length+" of "+answer.maps.length+" rooms ready to play.",
    ...answer.maps.flatMap((m,i)=>reasons[i]?[m.name+": Not ready — "+reasons[i]]:[])].join("\n");
}
test("readiness uses saved state, grid, vision and effective geometry without requiring optional steps",()=>{
  const grid={key:"grid",done:true,count:1},vision={key:"vision",done:true,count:1};
  const good={map:"/a",name:"A",setupState:"readable",steps:[grid,vision],findings:[]};
  const cases=[
    [good,""],
    [{...good,findings:[{code:"duplicate-wall",message:"Duplicate."}]},""],
    [{...good,findings:[{code:"covered-wall",message:"Covered."},{code:"open-secret-door",message:"Open."}]},""],
    [{...good,steps:[grid,{key:"vision",done:false,count:0,notNeeded:true}]},""],
    [{...good,setupState:"missing",steps:[]},"No saved setup."],
    [{...good,setupState:"unreadable",steps:[]},"Saved setup is unreadable."],
    [{...good,setupState:undefined},"Saved setup state is unknown."],
    [{...good,steps:[vision]},"No usable grid."],
    [{...good,steps:[{...grid,count:null},vision]},"No usable grid."],
    [{...good,steps:[{...grid,count:0},vision]},"No usable grid."],
    [{...good,steps:[grid,{...vision,done:false,note:"Vision is not on."}]},"Vision is not ready. Vision is not on."],
    [{...good,steps:[grid]},"Vision is not ready."],
    [{...good,steps:[grid,{...vision,count:null}]},"Vision is not ready."],
    [{...good,findings:[{code:"effective-geometry",message:"Too detailed for sight in play."}],steps:[grid,{...vision,done:false}]},"Sight cannot work: Too detailed for sight in play."],
    [{...good,findings:[{code:"effective-geometry",message:"Too detailed."}],steps:[grid,{...vision,notNeeded:true}]},"Sight cannot work: Too detailed."],
    [{...good,findings:null},"Sight-blocking findings could not be checked."]
  ];
  for(const [room,reason] of cases)assert.equal(UI.readinessReason(room),reason);
  const answer={maps:cases.map(([room],i)=>({...room,map:"/"+i,name:"Room "+i}))};
  const result=UI.readiness(answer);
  assert.equal(result.ready,4);assert.equal(result.total,cases.length);
  assert.deepEqual(result.notReady.map(x=>x.room.name),cases.slice(4).map((_,i)=>"Room "+(i+4)));
  assert.equal(UI.readinessReport(answer),expectedReadiness(answer));
  assert.equal(UI.readinessReport(null),"0 of 0 rooms ready to play.");
});
test("readiness shows all rooms in map order and uses existing DM navigation",async()=>{
  const grid={key:"grid",done:true,count:1},vision={key:"vision",done:true,count:1};
  const maps=ANSWER.maps.map((m,i)=>({...m,setupState:i===1?"missing":"readable",steps:i===0?[grid,vision]:i===1?[]:[grid,{...vision,done:false,note:"Too detailed."}],findings:i===2?[{code:"effective-geometry",message:"Too detailed."}]:i===1?null:[]}));
  const answer={...ANSWER,maps},p=page({answer:[200,answer]});
  const box=p.readiness,line=box.children[0],items=box.children[1];
  assert.equal(box.hidden,true);await p.press();
  assert.equal(box.hidden,false);assert.equal(line.textContent,"1 of 3 rooms ready to play.");
  assert.equal(items.children.length,2);
  const buttons=items.children.map(li=>li.children[0]);
  assert.deepEqual(buttons.map(b=>[b.tag,b.type,b.textContent]),[
    ["button","button","<b>Crypt</b>: Not ready — No saved setup."],
    ["button","button","Attic: Not ready — Sight cannot work: Too detailed."]
  ]);
  assert.equal(p.rows()[1].children[0].children[3].textContent,"Ready to play");
  assert.equal(p.rows()[2].children[0].children[3].textContent,"Not ready to play");
  p.show.value="readable";p.show.onchange();p.rows()[0].children.at(-1).children[0].onclick();
  assert.equal(line.textContent,"1 of 3 rooms ready to play.");
  assert.deepEqual(items.children.map(li=>li.children[0]),buttons);
  buttons[0].onclick();assert.equal(p.current,maps[1].map);
  buttons[1].onclick();assert.equal(p.current,maps[2].map);
  const report=p.block.children[3];report.children[0].onclick();
  assert.equal(report.children[1].value.split(expectedReadiness(answer)).length,2);
  assert.ok(UI.roomReport(maps[0],null).includes("Readiness: Ready to play."));
  assert.ok(UI.roomReport(maps[2],null).includes("Readiness: Not ready — Sight cannot work: Too detailed."));
  assert.equal(p.calls.length,1);
  const pending=p.press();assert.equal(box.hidden,true);buttons[0].onclick();assert.equal(p.current,maps[2].map);await pending;
  buttons[0].onclick();assert.equal(p.current,maps[2].map);
  p.answer=[403,"DM connection required"];await p.press();assert.equal(box.hidden,true);
  const player=page({dm:false});await player.press();assert.equal(player.readiness.hidden,true);assert.equal(player.calls.length,0);
});

test("not-ready filter and navigation share the readiness predicate and retain map order",async()=>{
  const grid={key:"grid",done:true,count:1},vision={key:"vision",done:true,count:1};
  const maps=ANSWER.maps.map((m,i)=>({...m,setupState:"readable",steps:i===1?[grid,vision]:[grid,{...vision,done:false,note:"Vision is not on."}],findings:[]}));
  const answer={...ANSWER,maps},p=page({answer:[200,answer]});
  const total=p.readiness.children[0],prev=p.nav.children[3],next=p.nav.children[4],note=p.nav.children[5];
  assert.equal(total.tag,"button");assert.equal(total.type,"button");
  assert.equal(total.disabled,true);assert.equal(prev.disabled,true);assert.equal(next.disabled,true);
  assert.ok(note.textContent.includes("Check room setups"));
  total.onclick();next.onclick();assert.equal(p.calls.length,0);
  await p.press();
  assert.deepEqual(maps.map(m=>UI.matchesRoom(m,"notReady")),[true,false,true]);
  assert.equal(UI.workRoom(answer,null,1,"notReady"),maps[0]);
  assert.equal(UI.workRoom(answer,maps[1].map,1,"notReady"),maps[2]);
  assert.equal(UI.workRoom(answer,maps[0].map,-1,"notReady"),maps[2]);
  assert.equal(total.textContent,"1 of 3 rooms ready to play.");
  const [a,b,c]=p.rows().slice(1);
  total.onclick();assert.equal(p.show.value,"notReady");
  assert.deepEqual([a.hidden,b.hidden,c.hidden],[false,true,false]);
  assert.equal(total.attrs["aria-pressed"],"true");
  p.rows()[0].children.at(-1).children[0].onclick();
  next.onclick();assert.equal(p.current,maps[0].map);
  next.onclick();assert.equal(p.current,maps[2].map);
  prev.onclick();assert.equal(p.current,maps[0].map);
  prev.onclick();assert.equal(p.current,maps[2].map);
  p.stay=true;next.onclick();assert.equal(p.current,maps[2].map);p.stay=false;
  p.show.value="all";p.show.onchange();assert.equal(total.attrs["aria-pressed"],"false");
  assert.equal(next.disabled,false);
  const report=p.block.children[3];report.children[0].onclick();
  assert.equal(report.children[1].value,UI.allRoomsReport(answer));
  assert.equal(p.calls.length,1);
  total.onclick();const pending=p.press();assert.equal(total.disabled,true);assert.equal(next.disabled,true);
  await pending;assert.equal(p.show.value,"notReady");assert.equal(total.attrs["aria-pressed"],"true");
  p.answer=[200,{maps:[maps[1]],summary:{maps:[]}}];await p.press();
  assert.equal(next.disabled,true);assert.equal(prev.disabled,true);
  assert.equal(note.textContent,"No room is not ready to play in the last check.");
  assert.equal(p.empty.hidden,false);
  const player=page({dm:false});await player.press();player.nav.children[4].onclick();assert.equal(player.calls.length,0);
});
test("readiness reason uses the existing accessible step note and clears with stale or hidden rows",async()=>{
  const p=page();await p.press();
  const room=ANSWER.maps[2],tr=p.rows()[3],b=tr.children[0].children[3],note=p.stepNote;
  assert.equal(b.tag,"button");assert.equal(b.type,"button");assert.equal(b.attrs["aria-controls"],note.id);
  assert.equal(b.attrs["aria-expanded"],"false");
  b.onclick();assert.equal(note.hidden,false);
  assert.equal(note.textContent,room.name+" — Readiness: "+UI.readinessReason(room));
  assert.equal(b.attrs["aria-expanded"],"true");
  const step=tr.children[1].children[0];step.onclick();
  assert.equal(b.attrs["aria-expanded"],"false");assert.equal(step.attrs["aria-expanded"],"true");
  b.onclick();assert.equal(step.attrs["aria-expanded"],"false");
  b.onclick();assert.equal(note.hidden,true);
  b.onclick();p.show.value="readable";p.show.onchange();
  assert.equal(note.hidden,true);assert.equal(b.attrs["aria-expanded"],"false");
  b.onclick();assert.equal(note.hidden,true);
  p.show.value="all";p.show.onchange();b.onclick();
  const pending=p.press();assert.equal(note.hidden,true);await pending;
  b.onclick();assert.equal(note.hidden,true);assert.equal(p.calls.length,2);
});

test("status reports the effective campaign or game source, including damaged override fallback",async t=>{
  const f=await fixture(t,{configuration:null});
  const dir=path.join(path.dirname(f.data),"content","content","map-configs");
  fs.mkdirSync(dir,{recursive:true});
  const shipped=path.join(dir,Configuration.campaignFilename(HALL));
  const campaign=envelope(HALL,{ambient:"dim"});
  fs.writeFileSync(shipped,JSON.stringify(campaign));
  const read=async()=> (await told(f)).maps[0];
  let room=await read();
  assert.equal(room.setupSource,"campaign");assert.equal(room.setupState,"readable");
  assert.equal(byKey(room.steps).ambient.note,"Light in the room is set to dim.");
  assert.equal(fs.existsSync(f.configFile(HALL)),false);
  await f.config({type:"save",url:HALL,configuration:envelope(HALL,{ambient:"dark"})});
  room=await read();assert.equal(room.setupSource,"override");
  assert.equal(byKey(room.steps).ambient.note,"Light in the room is set to dark.");
  assert.deepEqual(JSON.parse(fs.readFileSync(shipped,"utf8")),campaign);
  fs.writeFileSync(f.configFile(HALL),"{");
  room=await read();assert.equal(room.setupSource,"campaign");assert.equal(room.setupState,"readable");
  assert.equal(byKey(room.steps).ambient.note,"Light in the room is set to dim.");
  assert.ok(!room.findings.some(f=>f.code==="effective-geometry"),"a failed override is not a geometry failure of the effective campaign setup");
  fs.writeFileSync(shipped,"{");
  room=await read();assert.equal(room.setupSource,null);assert.equal(room.setupState,"unreadable");
  fs.unlinkSync(f.configFile(HALL));fs.unlinkSync(shipped);
  room=await read();assert.equal(room.setupSource,null);assert.equal(room.setupState,"missing");
  await f.players();
  for(const [,headers] of NOBODY)assert.equal((await asked(f,headers)).status,403);
});
test("source words and counts describe effective setups and source filters preserve full reports",async()=>{
  const answer={...ANSWER},p=page({answer:[200,answer]});await p.press();
  const [hall,crypt,attic]=p.rows().slice(1);
  assert.equal(hall.children[0].children[4].textContent,"This game’s saved setup");
  assert.equal(crypt.children[0].children[4].textContent,"The campaign’s shipped setup");
  assert.equal(attic.children[0].children[4].hidden,true);
  assert.equal(UI.setupSourceLabel({setupState:"readable"}),"Setup source unknown");
  assert.equal(UI.setupSourceLabel({setupState:"missing",setupSource:"override"}),"");
  assert.equal(UI.matchesRoom({setupState:"unreadable",setupSource:"campaign"},"campaign"),false);
  const buttons=p.coverage.children.slice(4,6);
  assert.deepEqual(buttons.map(b=>[b.tag,b.type,b.textContent]),[["button","button","1 room using this game’s saved setup"],["button","button","1 room using the campaign’s shipped setup"]]);
  const panel=p.block.children[3];panel.children[0].onclick();
  for(const [i,filter] of ["override","campaign"].entries()){
    buttons[i].onclick();assert.equal(p.show.value,filter);
    assert.deepEqual([hall,crypt,attic].map(tr=>tr.hidden),[0,1,2].map(j=>i!==j));
    assert.equal(buttons[i].attrs["aria-pressed"],"true");
    assert.equal(panel.children[1].value,UI.allRoomsReport(answer,filter));
    assert.ok(panel.children[1].value.includes("Setup source: This game’s saved setup"));
    assert.ok(panel.children[1].value.includes("Setup source: The campaign’s shipped setup"));
  }
  assert.equal(p.calls.length,1);
  await p.press();assert.equal(p.show.value,"campaign");assert.equal(buttons[1].attrs["aria-pressed"],"true");
  assert.equal(p.calls.length,2);
});

test("hidden and locked door counts follow the effective setup and grid, and stay DM only",async t=>{
  const f=await fixture(t,{configuration:null});
  const dir=path.join(path.dirname(f.data),"content","content","map-configs");
  fs.mkdirSync(dir,{recursive:true});
  const shipped=path.join(dir,Configuration.campaignFilename(HALL));
  // A rectangular map: 20 columns, 10 rows.
  const image=path.join(path.dirname(f.data),"content","Lairs","images","00 Start map.png");
  const bytes=fs.readFileSync(image);bytes.writeUInt32BE(500,20);fs.writeFileSync(image,bytes);
  const campaign=envelope(HALL,{doors:[
    {...seg(.2,.3,.3,.3),state:"closed",secret:true,locked:true},
    {...seg(.35,.5,.35,.7),state:"closed",secret:true},
    {...seg(.8,.2,.9,.2),state:"closed",locked:true}
  ]},{doorIds:["hidden-one","hidden-two","locked-one"]});
  fs.writeFileSync(shipped,JSON.stringify(campaign));
  await f.restart();
  const read=async()=> (await told(f)).maps.find(m=>m.map===HALL);
  let room=await read();
  assert.equal(room.setupSource,"campaign");
  assert.deepEqual(room.doorDetails,{secret:2,locked:2,hidden:[{id:"hidden-one",axis:"horizontal",between:3,from:5,to:6},{id:"hidden-two",axis:"vertical",between:7,from:6,to:7}]});
  const override=envelope(HALL,{doors:[{...seg(.2,.3,.3,.3),state:"closed",secret:true}]},{doorIds:["override-hidden"]});
  override.grid={squareSizePx:40,offsetXPx:10,offsetYPx:10};
  await f.config({type:"save",url:HALL,configuration:override});
  room=await read();
  assert.equal(room.setupSource,"override");
  assert.deepEqual(room.doorDetails,{secret:1,locked:0,hidden:[{id:"override-hidden",axis:"horizontal",between:4,from:6,to:7}]});
  fs.writeFileSync(f.configFile(HALL),"{");
  room=await read();assert.equal(room.setupSource,"campaign");assert.equal(room.doorDetails.secret,2);
  await f.dm({type:"grid",url:HALL,cols:0});
  room=await read();
  assert.deepEqual(room.doorDetails,{secret:2,locked:2,hidden:[{id:"hidden-one",axis:null,between:null,from:null,to:null},{id:"hidden-two",axis:null,between:null,from:null,to:null}]});
  const screens=await f.players();
  for(const [,headers] of NOBODY){
    const response=await asked(f,headers);assert.equal(response.status,403);
    assert.equal(await response.text(),JSON.stringify({ error: { code: "DM_REQUIRED", message: "DM connection required" } }));
  }
  for(const screen of Object.values(screens))assert.ok(!screen.raw.includes("doorDetails"));
  fs.writeFileSync(shipped,"{");
  room=await read();assert.equal(room.doorDetails,null);
});
test("hidden-door filter and reports retain counts, ids and unavailable locations",async()=>{
  const maps=ANSWER.maps.map((m,i)=>({...m,doorDetails:i===0?{secret:3,locked:1,hidden:[{id:"hidden-one",axis:"horizontal",between:3,from:5,to:6},{id:"hidden-vertical",axis:"vertical",between:7,from:6,to:7},{id:"hidden-two",axis:null,between:null,from:null,to:null}]}:i===1?{secret:0,locked:1,hidden:[]}:null}));
  const answer={...ANSWER,maps},p=page({answer:[200,answer]});await p.press();
  const rows=p.rows().slice(1),col=1+KEYS.indexOf("doors");
  assert.deepEqual(rows.map(tr=>tr.children[col].children[1].textContent),["Secret doors: 3; Locked doors: 1.","Secret doors: 0; Locked doors: 1.","Secret doors: ?; Locked doors: ?."]);
  assert.deepEqual(maps.map(m=>UI.matchesRoom(m,"hiddenDoors")),[true,false,false]);
  p.show.value="hiddenDoors";p.show.onchange();
  assert.deepEqual(rows.map(tr=>tr.hidden),[false,true,true]);
  const report=UI.roomReport(maps[0],null);
  assert.ok(report.includes("Secret doors: 3; Locked doors: 1."));
  assert.ok(report.includes("- hidden-one: between row 3 and row 4, columns 5 to 6."));
  assert.ok(report.includes("- hidden-vertical: between column 7 and column 8, rows 6 to 7."));
  assert.ok(report.includes("- hidden-two: grid location unavailable."));
  const panel=p.block.children[3];panel.children[0].onclick();
  assert.equal(panel.children[1].value,UI.allRoomsReport(answer,"hiddenDoors"));
  assert.ok(panel.children[1].value.includes("Secret doors: 0; Locked doors: 1."));
  assert.ok(panel.children[1].value.includes("Attic: No readable room setup. (Unreadable)\nSecret doors: ?; Locked doors: ?."));
  assert.ok(panel.children[1].value.includes("- hidden-one: between row 3 and row 4, columns 5 to 6."));
  assert.ok(panel.children[1].value.includes("- hidden-vertical: between column 7 and column 8, rows 6 to 7."));
  assert.equal(p.calls.length,1);
  await p.press();assert.equal(p.show.value,"hiddenDoors");
  assert.equal(p.calls.length,2);
});

test("status reports saved light locations and current extinguished count for the effective setup only",async t=>{
  const f=await fixture(t,{configuration:null});
  const root=path.dirname(f.data),dir=path.join(root,"content","content","map-configs");
  fs.mkdirSync(dir,{recursive:true});
  const shipped=path.join(dir,Configuration.campaignFilename(HALL));
  const image=path.join(root,"content","Lairs","images","00 Start map.png");
  const bytes=fs.readFileSync(image);bytes.writeUInt32BE(500,20);fs.writeFileSync(image,bytes);
  const lamp=(x,y,brightFeet,dimFeet)=>({position:{x,y},brightFeet,dimFeet});
  const campaign=envelope(HALL,{lights:[lamp(.225,.55,15,35),lamp(.825,.85,0,20)]},{lightIds:["shipped-lamp","shipped-glow"]});
  fs.writeFileSync(shipped,JSON.stringify(campaign));
  await f.restart();
  const read=async()=> (await told(f)).maps.find(m=>m.map===HALL);
  const change=async(body,headers=DM)=>{
    const response=await fetch(f.base+"/api/room-light-state",{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify({map:HALL,...body})});
    assert.equal(response.status,200,await response.clone().text());return response.json();
  };
  let room=await read();
  assert.equal(room.setupSource,"campaign");assert.equal(room.lightsOut,0);
  const expected=[{id:"shipped-lamp",col:5,row:6,brightFeet:15,dimFeet:35},{id:"shipped-glow",col:17,row:9,brightFeet:0,dimFeet:20}];
  assert.deepEqual(room.lightDetails,expected);
  const before=room.steps;
  assert.deepEqual((await change({mode:"set",ids:["shipped-lamp"],lit:false})).extinguished,["shipped-lamp"]);
  room=await read();assert.equal(room.lightsOut,1);assert.deepEqual(room.lightDetails,expected);assert.deepEqual(room.steps,before);
  await change({mode:"allOut"});room=await read();assert.equal(room.lightsOut,2);
  await change({mode:"relightAll"});room=await read();assert.equal(room.lightsOut,0);
  await change({mode:"set",ids:["shipped-lamp"],lit:false});
  await f.restart();room=await read();assert.equal(room.lightsOut,1);
  const override=envelope(HALL,{lights:[lamp(.225,.55,10,25),lamp(.001,.001,5,10)]},{lightIds:["override-lamp","margin-lamp"]});
  override.grid={squareSizePx:40,offsetXPx:10,offsetYPx:10};
  await f.config({type:"save",url:HALL,configuration:override});
  room=await read();assert.equal(room.setupSource,"override");assert.equal(room.lightsOut,0);
  assert.deepEqual(room.lightDetails,[{id:"override-lamp",col:6,row:7,brightFeet:10,dimFeet:25},{id:"margin-lamp",col:null,row:null,brightFeet:5,dimFeet:10}]);
  await change({mode:"allOut"});room=await read();assert.equal(room.lightsOut,2);
  fs.writeFileSync(f.configFile(HALL),"{");
  room=await read();assert.equal(room.setupSource,"campaign");assert.equal(room.lightsOut,0);assert.deepEqual(room.lightDetails,expected);
  await f.dm({type:"grid",url:HALL,cols:0});
  room=await read();assert.deepEqual(room.lightDetails,expected.map(l=>({...l,col:null,row:null})));
  const screens=await f.players();
  for(const [,headers] of NOBODY){
    const response=await asked(f,headers);assert.equal(response.status,403);assert.equal(await response.text(),JSON.stringify({ error: { code: "DM_REQUIRED", message: "DM connection required" } }));
  }
  for(const screen of Object.values(screens)){
    assert.ok(!screen.raw.includes("lightDetails"));assert.ok(!screen.raw.includes("lightsOut"));
  }
  assert.deepEqual(JSON.parse(fs.readFileSync(shipped,"utf8")),campaign);
  fs.writeFileSync(shipped,"{");room=await read();assert.equal(room.lightsOut,null);assert.equal(room.lightDetails,null);
  fs.unlinkSync(shipped);fs.unlinkSync(f.configFile(HALL));room=await read();assert.equal(room.setupState,"missing");assert.equal(room.lightsOut,null);assert.equal(room.lightDetails,null);
});
test("room and all-rooms reports list saved light ids, squares, radii and current out counts",async()=>{
  const maps=ANSWER.maps.map((m,i)=>({...m,lightsOut:i===0?1:i===1?0:null,lightDetails:i===0?[{id:"torch-a",col:5,row:6,brightFeet:15,dimFeet:35},{id:"glow-b",col:null,row:null,brightFeet:0,dimFeet:20}]:i===1?[]:null}));
  const answer={...ANSWER,maps},p=page({answer:[200,answer]});await p.press();
  const expected=["Lights currently put out: 1.","- torch-a: column 5, row 6; bright 15 ft; dim 35 ft.","- glow-b: grid location unavailable; bright 0 ft; dim 20 ft."].join("\n");
  const report=UI.roomReport(maps[0],null);
  assert.ok(report.includes(expected));assert.match(report,/Lights: [^\n]+\nLights currently put out: 1\./);
  assert.ok(UI.roomReport(maps[1],null).includes("Lights currently put out: 0."));
  assert.ok(UI.roomReport(maps[2],null).includes("Lights currently put out: unknown."));
  const hall=p.rows()[1];hall.children.at(-1).children[1].onclick();
  assert.ok(p.rows()[2].children[0].children[0].value.includes(expected));
  const panel=p.block.children[3];panel.children[0].onclick();
  assert.ok(panel.children[1].value.includes(expected));
  assert.ok(panel.children[1].value.includes("Attic: No readable room setup. (Unreadable)\nSecret doors: ?; Locked doors: ?.\nLights currently put out: unknown."));
  p.show.value="unreadable";p.show.onchange();assert.ok(panel.children[1].value.includes(expected));
  assert.equal(p.calls.length,1);
  p.answer=[200,{...answer,maps:maps.map((m,i)=>i===0?{...m,lightsOut:0}:m)}];
  await p.press();panel.children[0].onclick();assert.ok(!panel.children[1].value.includes("Lights currently put out: 1."));
});

test("low obstacles use effective wall flags and the same containing squares as saved lights",async t=>{
  const f=await fixture(t,{configuration:null});
  const root=path.dirname(f.data),dir=path.join(root,"content","content","map-configs");
  fs.mkdirSync(dir,{recursive:true});
  const shipped=path.join(dir,Configuration.campaignFilename(HALL));
  const image=path.join(root,"content","Lairs","images","00 Start map.png");
  const bytes=fs.readFileSync(image);bytes.writeUInt32BE(500,20);fs.writeFileSync(image,bytes);
  const campaign=envelope(HALL,{walls:[
    seg(.1,.1,.2,.1),
    {...seg(.225,.55,.825,.85),blocksSight:false},
    {...seg(.4,.2,.4,.4),blocksMovement:false},
    {...seg(.125,.15,.175,.25),blocksSight:false,blocksMovement:true}
  ],windows:[seg(.5,.5,.6,.5)]});
  fs.writeFileSync(shipped,JSON.stringify(campaign));
  await f.restart();
  const read=async()=> (await told(f)).maps.find(m=>m.map===HALL);
  let room=await read();
  const expected=[{wall:2,a:{col:5,row:6},b:{col:17,row:9}},{wall:4,a:{col:3,row:2},b:{col:4,row:3}}];
  assert.equal(room.setupSource,"campaign");assert.deepEqual(room.lowObstacles,expected);
  const override=envelope(HALL,{walls:[{...seg(.225,.55,.001,.001),blocksSight:false}]});
  override.grid={squareSizePx:40,offsetXPx:10,offsetYPx:10};
  await f.config({type:"save",url:HALL,configuration:override});
  room=await read();assert.equal(room.setupSource,"override");
  assert.deepEqual(room.lowObstacles,[{wall:1,a:{col:6,row:7},b:{col:null,row:null}}]);
  fs.writeFileSync(f.configFile(HALL),"{");
  room=await read();assert.equal(room.setupSource,"campaign");assert.deepEqual(room.lowObstacles,expected);
  await f.dm({type:"grid",url:HALL,cols:0});
  room=await read();
  assert.deepEqual(room.lowObstacles,expected.map(w=>({wall:w.wall,a:{col:null,row:null},b:{col:null,row:null}})));
  const screens=await f.players();
  for(const [,headers] of NOBODY){
    const response=await asked(f,headers);assert.equal(response.status,403);assert.equal(await response.text(),JSON.stringify({ error: { code: "DM_REQUIRED", message: "DM connection required" } }));
  }
  for(const screen of Object.values(screens))assert.ok(!screen.raw.includes("lowObstacles"));
  assert.deepEqual(JSON.parse(fs.readFileSync(shipped,"utf8")),campaign);
  fs.writeFileSync(shipped,"{");room=await read();assert.equal(room.lowObstacles,null);
  fs.unlinkSync(shipped);fs.unlinkSync(f.configFile(HALL));room=await read();assert.equal(room.setupState,"missing");assert.equal(room.lowObstacles,null);
});
test("room and all-rooms reports count low obstacles and list both endpoints under Inner walls",async()=>{
  const maps=ANSWER.maps.map((m,i)=>({...m,lowObstacles:i===0?[{wall:2,a:{col:5,row:6},b:{col:17,row:9}},{wall:4,a:{col:3,row:2},b:{col:null,row:null}}]:i===1?[]:null}));
  const answer={...ANSWER,maps},p=page({answer:[200,answer]});await p.press();
  const expected=["Low obstacles (block movement, not sight): 2","- Wall 2: column 5, row 6 to column 17, row 9.","- Wall 4: column 3, row 2 to grid location unavailable."].join("\n");
  const report=UI.roomReport(maps[0],null);
  assert.ok(report.includes(expected));assert.match(report,/Inner walls: [^\n]+\nLow obstacles \(block movement, not sight\): 2/);
  assert.ok(UI.roomReport(maps[1],null).includes("Low obstacles (block movement, not sight): 0"));
  assert.ok(UI.roomReport(maps[2],null).includes("Low obstacles (block movement, not sight): unknown"));
  const hall=p.rows()[1];hall.children.at(-1).children[1].onclick();
  assert.ok(p.rows()[2].children[0].children[0].value.includes(expected));
  const panel=p.block.children[3];panel.children[0].onclick();
  assert.ok(panel.children[1].value.includes(expected));
  assert.ok(panel.children[1].value.includes("Attic: No readable room setup. (Unreadable)\nSecret doors: ?; Locked doors: ?.\nLights currently put out: unknown.\nLow obstacles (block movement, not sight): unknown"));
  p.show.value="unreadable";p.show.onchange();assert.ok(panel.children[1].value.includes(expected));
  assert.equal(p.calls.length,1);
});

test("sealed exit locations and DM seal switch follow the effective setup",async t=>{
  const f=await fixture(t,{configuration:null});
  const root=path.dirname(f.data),dir=path.join(root,"content","content","map-configs");
  fs.mkdirSync(dir,{recursive:true});
  const shipped=path.join(dir,Configuration.campaignFilename(HALL));
  const image=path.join(root,"content","Lairs","images","00 Start map.png");
  const bytes=fs.readFileSync(image);bytes.writeUInt32BE(500,20);fs.writeFileSync(image,bytes);
  const campaign=envelope(HALL,{doors:[
    {...seg(.2,.3,.3,.3),state:"closed",secret:true,exitSealed:true},
    {...seg(.35,.5,.35,.7),state:"open",exitSealed:true},
    {...seg(.8,.2,.9,.2),state:"closed",locked:true}
  ]},{doorIds:["hidden-exit","visible-exit","ordinary-door"]});
  fs.writeFileSync(shipped,JSON.stringify(campaign));
  await f.restart();
  const read=async()=> (await told(f)).maps.find(m=>m.map===HALL);
  const change=(lifted,headers=DM)=>fetch(f.base+"/api/exit-seal",{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify({map:HALL,lifted})});
  const expected=[{id:"hidden-exit",axis:"horizontal",between:3,from:5,to:6},{id:"visible-exit",axis:"vertical",between:7,from:6,to:7}];
  let room=await read();
  assert.equal(room.setupSource,"campaign");assert.deepEqual(room.sealedExits,expected);assert.equal(room.exitSealLifted,false);
  assert.deepEqual(room.doorDetails.hidden,[expected[0]]);
  const before=room.steps;
  assert.equal((await change(true)).status,204);
  room=await read();assert.equal(room.exitSealLifted,true);assert.deepEqual(room.sealedExits,expected);assert.deepEqual(room.steps,before);
  await f.restart();room=await read();assert.equal(room.exitSealLifted,true);
  assert.equal((await change(false)).status,204);room=await read();assert.equal(room.exitSealLifted,false);
  const override=envelope(HALL,{doors:[{...seg(.2,.3,.3,.3),state:"closed",exitSealed:true}]},{doorIds:["override-exit"]});
  override.grid={squareSizePx:40,offsetXPx:10,offsetYPx:10};
  await f.config({type:"save",url:HALL,configuration:override});
  room=await read();assert.equal(room.setupSource,"override");
  assert.deepEqual(room.sealedExits,[{id:"override-exit",axis:"horizontal",between:4,from:6,to:7}]);
  fs.writeFileSync(f.configFile(HALL),"{");
  room=await read();assert.equal(room.setupSource,"campaign");assert.deepEqual(room.sealedExits,expected);
  await f.dm({type:"grid",url:HALL,cols:0});
  room=await read();assert.deepEqual(room.sealedExits,expected.map(d=>({id:d.id,axis:null,between:null,from:null,to:null})));
  const screens=await f.players();
  for(const [,headers] of NOBODY){
    const response=await asked(f,headers);assert.equal(response.status,403);assert.equal(await response.text(),JSON.stringify({ error: { code: "DM_REQUIRED", message: "DM connection required" } }));
    assert.equal((await change(true,headers)).status,403);
  }
  for(const screen of Object.values(screens)){
    assert.ok(!screen.raw.includes("sealedExits"));assert.ok(!screen.raw.includes("exitSealLifted"));
  }
  assert.deepEqual(JSON.parse(fs.readFileSync(shipped,"utf8")),campaign);
  fs.writeFileSync(shipped,"{");room=await read();assert.equal(room.sealedExits,null);assert.equal(room.exitSealLifted,null);
  fs.unlinkSync(shipped);fs.unlinkSync(f.configFile(HALL));room=await read();assert.equal(room.setupState,"missing");assert.equal(room.sealedExits,null);assert.equal(room.exitSealLifted,null);
});
test("room and all-rooms reports list sealed exits after hidden doors and show the DM seal switch",async()=>{
  const exits=[{id:"hidden-exit",axis:"horizontal",between:3,from:5,to:6},{id:"visible-exit",axis:"vertical",between:7,from:6,to:7},{id:"unknown-exit",axis:null,between:null,from:null,to:null}];
  const maps=ANSWER.maps.map((m,i)=>({...m,sealedExits:i===0?exits:i===1?[]:null,exitSealLifted:i===0?false:i===1?true:null,doorDetails:i===0?{secret:1,locked:0,hidden:[exits[0]]}:i===1?{secret:0,locked:0,hidden:[]}:null}));
  const answer={...ANSWER,maps},p=page({answer:[200,answer]});await p.press();
  const expected=["Secret doors: 1; Locked doors: 0.","- hidden-exit: between row 3 and row 4, columns 5 to 6.","Sealed exits: 3","- hidden-exit: between row 3 and row 4, columns 5 to 6.","- visible-exit: between column 7 and column 8, rows 6 to 7.","- unknown-exit: grid location unavailable.","Exit seal: in force"].join("\n");
  const report=UI.roomReport(maps[0],null);
  assert.ok(report.includes(expected));assert.match(report,/Doors: [^\n]+\nSecret doors: 1/);
  const empty=UI.roomReport(maps[1],null);assert.ok(empty.includes("Sealed exits: 0"));assert.ok(!empty.includes("Exit seal:"));
  assert.ok(UI.roomReport(maps[2],null).includes("Sealed exits: unknown"));
  assert.ok(UI.roomReport({...maps[0],exitSealLifted:null},null).includes("Exit seal: unknown"));
  const hall=p.rows()[1];hall.children.at(-1).children[1].onclick();
  assert.ok(p.rows()[2].children[0].children[0].value.includes(expected));
  const panel=p.block.children[3];panel.children[0].onclick();
  assert.ok(panel.children[1].value.includes(expected));
  assert.ok(panel.children[1].value.includes("Attic: No readable room setup. (Unreadable)\nSecret doors: ?; Locked doors: ?.\nLights currently put out: unknown.\nLow obstacles (block movement, not sight): unknown\nSealed exits: unknown"));
  p.show.value="unreadable";p.show.onchange();assert.ok(panel.children[1].value.includes(expected));
  assert.equal(p.calls.length,1);
  p.answer=[200,{...answer,maps:maps.map((m,i)=>i===0?{...m,exitSealLifted:true}:m)}];
  await p.press();panel.children[0].onclick();assert.ok(panel.children[1].value.includes("Exit seal: lifted by the DM"));assert.ok(!panel.children[1].value.includes("Exit seal: in force"));
});
