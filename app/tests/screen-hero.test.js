// Run from repository root: node --test app/tests/screen-hero.test.js
// A player's screen is the hero it chose, whatever name was typed on it: it follows the DM's sends without a reload, it is
// asked its hero's rolls, a name alone gives nothing, and a connection that silently died is opened again.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { apiFixture, until } = require("./api-test-kit.js");

const client = f => fs.readFileSync(path.join(__dirname, "..", "client", f), "utf8").replace(/\r/g, "");
const between = (text, from, to) => { const i = text.indexOf(from), j = text.indexOf(to, i); assert.ok(i >= 0 && j > i, from); return text.slice(i, j); };

test("a chosen hero follows the DM's sends on its screen under any name; a name alone gives nothing", { timeout: 120000 }, async t => {
  const f = await apiFixture(t, { rooms: ["00 Start", "Cellar", "Attic"] });
  const dm = await f.screen("dm", "Test DM");
  const [, cellar, attic] = dm.hello.catalog.maps.map(m => m.url);
  const act = async (screen, a) => { const r = await f.post("/api/action", a, { "x-connection": screen.id }); assert.ok(r.status < 300, a.type + ": " + r.status + " " + await r.clone().text()); return r; };
  await act(dm, { type: "sheet", owner: "A", sheet: { id: "hero-one-01", name: "Ardent", cls: "Fighter", level: 1, hp: 10, hpMax: 10, inventory: "a private locket" } });
  await act(dm, { type: "team", id: "hero-one-01", group: 2 });
  const hero = screen => (screen.last("state") || screen.hello).state.sheets.find(s => s.id === "hero-one-01");

  const namesake = await f.screen("player", "A"), other = await f.screen("player", "A3");
  assert.equal(hero(namesake).inventory, "", "the name it typed does not make the hero its own");
  await act(other, { type: "playing", id: "hero-one-01", connection: other.id });
  await until("the choice is told to the screen", () => hero(other).owner === "A3");
  assert.equal(hero(other).inventory, "a private locket");

  await act(dm, { type: "teamRoom", group: 2, url: cellar });
  await until("the group move reaches the screen", () => hero(other).room === cellar);
  assert.ok(other.last("state").state.tokens.some(k => k.sheetId === "hero-one-01" && k.map === cellar), "with its token");

  await act(dm, { type: "encounterRequest", sheetId: "hero-one-01", map: cellar, label: "Perception check", dc: 10, bonus: 0 });
  await until("the roll is asked of that screen", () => other.last("state").state.encounterRolls.length === 1);
  const token = other.last("state").state.tokens.find(k => k.sheetId === "hero-one-01");
  await act(other, { type: "move", id: token.id, x: 0.1, y: 0.1 });

  // the same screen rejoining under yet another name, with the hero it remembers: its very first view follows, then it is its own
  const again = await f.screen("player", "A4", "&hero=hero-one-01");
  assert.equal(again.hello.state.sheets.find(s => s.id === "hero-one-01").inventory, "a private locket");
  await act(again, { type: "playing", id: "hero-one-01", connection: again.id });
  assert.equal(hero(again).owner, "A3", "only looking takes nothing from the screen that is playing it");
  await act(again, { type: "sheetHp", id: "hero-one-01", mode: "damage", amount: 1 });
  await act(dm, { type: "teamRoom", group: 2, url: attic });
  await until("the move reaches it", () => hero(again).room === attic && hero(again).owner === "A4");
  await until("and the pending roll is still asked somewhere sensible", () => !!again.last("state"));
});

test("the page plays only the chosen hero, keeps the choice under a new name, and reopens a silent connection", () => {
  const app = client("app.js");
  const store = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };
  const ctx = vm.createContext({ me: { name: "A" }, state: { sheets: [{ id: "h1", owner: "A" }, { id: "h2", owner: "B" }] }, SheetRoles: require("../client/sheet-roles.js"), localStorage: store(), sessionStorage: store() });
  vm.runInContext(between(app, "function playing()", "// whether a hero's sheet") + between(app, "function rememberedHero()", "// ---------- join ----------"), ctx);
  const playing = () => vm.runInContext("(playing() || {}).id || ''", ctx);
  assert.equal(playing(), "", "no choice: no hero, though one is owned by this name");
  ctx.localStorage.setItem("dvtt-play", "h2");
  assert.equal(playing(), "h2", "the browser's last choice, whoever owns it");
  ctx.sessionStorage.setItem("dvtt-play", "h1"); ctx.me.name = "Somebody else";
  assert.equal(playing(), "h1", "the tab's own choice first, kept under a new name");

  let now = 1000, closed = 0, opened = 0;
  const net = vm.createContext({ window: {}, Date: { now: () => now }, connect: () => opened++ });
  vm.runInContext(between(app, "var lastHeard = 0;", "if (typeof setInterval"), net);
  net.window.es = { close: () => closed++ };
  vm.runInContext("lastHeard = 1000", net);
  now = 40000; assert.equal(vm.runInContext("stillHearing()", net), true);
  now = 62000; assert.equal(vm.runInContext("stillHearing()", net), false);
  assert.deepEqual([closed, opened], [1, 1]);
  assert.match(app, /visibilitychange.*stillHearing/);
});

test("the DM looks at a group's map and comes back, a watching window follows the group, and nobody is moved", () => {
  const app = client("app.js"), opened = [];
  const ctx = vm.createContext({ state: { map: "/hall", sheets: [{ id: "h1", room: "/cellar" }] }, me: { name: "Test DM" }, location: { pathname: "/" }, window: { open: (...a) => opened.push(a) },
    renderMap() {}, renderMonster() {}, renderAll() {} });
  vm.runInContext("var dmView = null, sel = null; function viewMap() { return dmView || state.map; }\n" + between(app, "function jumpTo(url)", '$("#roomJump").onclick'), ctx);
  const run = code => vm.runInContext(code, ctx);
  run('lookAtGroup("/cellar", "h1")');
  assert.deepEqual([run("viewMap()"), !!run("dmBack"), ctx.state.map], ["/cellar", true, "/hall"]);
  ctx.state.sheets[0].room = "/attic";
  assert.equal(run("followGroup()"), true);
  assert.equal(run("viewMap()"), "/attic", "the view goes where the group goes");
  run("backToMyView()");
  assert.deepEqual([run("dmView"), run("viewMap()"), run("dmBack"), run("followGroup()")], [null, "/hall", null, false], "back to following the party map");
  run('openGroupWindow("h1")');
  assert.deepEqual(opened, [["/?join=dm&name=Test%20DM#watch=h1", "_blank"]], "no key in the address, and the tab's storage goes with the new window");

  const story = client("story.js");
  assert.match(story, /data-team-send="all"/);
  assert.match(story, /teamSend === "all"\) \{.*mayMeet\(url\)\) sendTold\(\{ type: "map", url \}\)/);
});

test("a state that comes while the page is still being read is drawn once, when every script is there", () => {
  const js = fs.readFileSync(path.join(__dirname, "../client/app.js"), "utf8"), from = js.indexOf("let renderWaits"), body = js.slice(from, js.indexOf("\n", js.indexOf("function renderAll()", from))), later = [], drawn = [];
  const names = [...new Set([...body.matchAll(/render\w+(?=\(\))/g)].map(m => m[0]))].filter(n => !["renderAll", "renderLater"].includes(n)), document = { readyState: "loading", addEventListener: (e, f) => later.push([e, f]) };
  const all = new Function("document", "state", "RegionMap", "DmModes", ...names, body + "; return renderAll;")(document, {}, undefined, undefined, ...names.map(n => () => { drawn.push(n); }));
  all(); all(); assert.deepEqual([drawn, later.map(l => l[0])], [[], ["DOMContentLoaded"]]);
  document.readyState = "interactive"; later[0][1](); assert.ok(drawn.includes("renderEncounterControls")); assert.equal(drawn.length, new Set(drawn).size);
});

test("a page that is still signed in goes back into the game only when every script of the page is there", async () => {
  const js = fs.readFileSync(path.join(__dirname, "../client/app.js"), "utf8"), from = js.indexOf("const pageRead"), body = js.slice(from, js.indexOf("\nasync function signIn(", from));
  assert.ok(from > 0 && body.includes("const authKnown"), "the sign-in start of app.js");
  const run = async (readyState, session) => {
    const later = [], joined = [], shown = {}, document = { readyState, addEventListener: (e, f) => later.push([e, f]) };
    const $ = q => (shown[q] ||= {}), fetch = async () => ({ ok: true, json: async () => session });
    const known = new Function("document", "fetch", "$", "joinAs", "sessionStorage", "Dashboard", "authMode", body + "; return authKnown;")(document, fetch, $, (...a) => joined.push(a), { getItem: () => null }, undefined, "trusted");
    return { later, joined, known, document };
  };
  const tick = () => new Promise(done => setTimeout(done, 5));
  // while the page is being read: nothing yet, then straight in once it is read
  const early = await run("loading", { mode: "protected", signedIn: true, role: "dm", name: "Test DM" });
  await tick();
  assert.deepEqual([early.joined, early.later.map(l => l[0])], [[], ["DOMContentLoaded"]], "not before the later scripts are read");
  early.document.readyState = "interactive"; early.later[0][1](); await early.known;
  assert.deepEqual(early.joined, [["Test DM", "dm", false]]);
  // a page already read goes in at once; nobody signed in, or a trusted table, never
  const read = await run("complete", { mode: "protected", signedIn: true, role: "player", name: "Pat" }); await read.known;
  assert.deepEqual([read.joined, read.later], [[["Pat", "player", false]], []]);
  for (const session of [{ mode: "protected", signedIn: false }, { mode: "trusted" }]) { const out = await run("complete", session); await out.known; assert.deepEqual(out.joined, []); }
});
