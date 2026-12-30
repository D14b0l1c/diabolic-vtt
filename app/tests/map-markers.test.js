// Run from repository root: node --test app/tests/map-markers.test.js
// What lies over the tokens on the map (client/app.js): a marker is pressed, the hero below it is dragged, and a locked door says what can
// be tried on it. Also which room the drawing page opens on (client/map-builder.js).
const { test } = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const read = f => fs.readFileSync(path.join(__dirname, "..", "client", f), "utf8"), app = read("app.js");
const cut = (source, from, to) => { const a = source.indexOf(from), b = source.indexOf(to, a); assert.ok(a >= 0 && b > a, from); return source.slice(a, b); };

test("a hero who stands on a marker can be dragged away from it", () => {
  const began = [], moved = [], hero = { movable: true, onpointerdown(e) { began.push([e.clientX, e.clientY, e.pointerId]); this.onpointermove = ev => moved.push(ev.clientX); } }, other = { movable: false };
  let below = [other, hero]; const captured = [], marker = { setPointerCapture: id => captured.push(id) };
  const page = vm.createContext({ document: { elementsFromPoint: () => [marker, ...below] }, Math });
  vm.runInContext(cut(app, "function pressMarker(", "function tokenMenu("), page);
  const press = (more = {}) => { let stopped = false; page.pressMarker({ pointerType: "mouse", button: 0, pointerId: 7, clientX: 100, clientY: 100, stopPropagation() { stopped = true; }, ...more }, marker); assert.ok(stopped, "the map below does not pan"); };
  press(); assert.deepEqual(captured, [7]); marker.onpointermove({ clientX: 104, clientY: 100 }); assert.deepEqual(began, [], "a press that trembles is still a press");
  marker.onpointermove({ clientX: 120, clientY: 100 }); assert.deepEqual([began, moved], [[[100, 100, 7]], [120]], "the token takes over from where the press began"); assert.equal(marker.onpointermove, null);
  press(); marker.onpointerup(); assert.equal(marker.onpointermove, null);
  below = [other]; captured.length = 0; delete marker.onpointermove; press(); assert.deepEqual([captured, marker.onpointermove], [[], undefined], "nobody to drag: a plain button");
  below = [hero]; press({ button: 2 }); assert.deepEqual(captured, []);
  assert.match(app, /el\.movable = canMove\(t\);/); assert.match(read("interact.js"), /b\.onpointerdown = e => pressMarker\(e, b\);/); assert.match(app, /marker\.onpointerdown=e=>pressMarker\(e,marker\);/);
  assert.match(read("style.css"), /\.thing-marker, \.player-light-marker \{ touch-action: none; \}/);
});

test("a locked door offers what the hero can try, however it was pressed", async () => {
  const asked = [], told = [], page = vm.createContext({ Fight: { door: (...a) => asked.push(a) }, refusedHere: m => told.push(m), Math, Promise, setTimeout, toast() {}, connection: "c", viewMap: () => "/m",
    state: { playerDoors: { map: "/m", markers: [{ x: 0.5, y: 0.5, handle: "d1", tokenId: "t", state: "closed" }] } }, answer: null, send: async () => ({ ok: true, status: 200, json: async () => page.answer }) });
  vm.runInContext(cut(app, "async function openDoorAt(", "// Player markers contain only"), page);
  const tries = [{ key: "force", label: "Force it open" }]; page.answer = { message: "This door is locked.", tries };
  assert.equal(await page.openDoorAt({ x: 0.5, y: 0.5 }), false); assert.deepEqual([asked, told], [[["d1", "This door is locked.", tries]], []]);
  page.answer = { message: "Something holds it shut." }; await page.openDoorAt({ x: 0.5, y: 0.5 }); assert.deepEqual([asked.length, told], [1, ["Something holds it shut."]]);
  assert.match(cut(app, "function renderPlayerDoors(", "const ownToken"), /doorRefused\(d\.handle,await r\.json\(\)\)/); assert.doesNotMatch(cut(app, "function renderPlayerLights(", "async function openDoorAt("), /\bd\.handle/, "a light has no door");
});

test("the drawing page opens on the drawn room the DM looks at, once for each time it is gone to", () => {
  const source = cut(read("map-builder.js"), "let looked = null;", "async function first(");
  const page = vm.createContext({ HOST: {}, map: "/uploads/b.webp", projects: [{ id: "p1", boards: [{ id: "a", map: "/uploads/a.webp" }, { id: "b", map: "/uploads/b.webp" }, { id: "c" }] }] });
  vm.runInContext("function viewMap() { return map; }\n" + source, page); const played = () => { const p = page.played(); return p && p.project + "/" + p.board; };
  assert.equal(played(), "p1/b"); assert.equal(played(), null, "the same room again: the page stays where it was left"); page.map = "/uploads/a.webp"; assert.equal(played(), "p1/a");
  page.map = "/content/other.webp"; assert.equal(played(), null, "a room that was not drawn here"); page.map = "/uploads/b.webp"; page.HOST = { own: true }; assert.equal(played(), null, "the maps' own page has no game");
});
