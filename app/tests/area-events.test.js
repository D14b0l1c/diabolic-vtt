// Run from repository root: node --test app/tests/area-events.test.js
// A campaign pack may carry content/area-events.json: what can happen in each of its areas. engine/area-events.js reads and
// checks it (sizes capped, a bad entry left out with one warning, never an error); the DM's catalog carries it and the DM's
// Events panel (client/area-events-panel.js) lists it by area and title. The DM marks an event available, resolved or
// deferred (saved with the game, forgotten by a campaign reset), sends its read-aloud to the players' chat, and asks a hero
// for one of its checks through the ordinary roll request, named by the event's title only. A player is sent nothing of the
// file, the state or the panel, and can do none of it (403 DM_REQUIRED). A pack without the file is unchanged.
// The last part runs the real Winter Wonderland pack: its 128 events in nine areas, on a game started from the library.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const AreaEvents = require("../engine/area-events.js");
const { server, fetchTimed: fetch, START_GAME_MS } = require("./server-test-kit");

const client = f => fs.readFileSync(path.join(__dirname, "..", "client", f), "utf8");
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
const urlOf = rel => "/content/" + encodeURI(rel);
const DM_REQUIRED = { error: { code: "DM_REQUIRED", message: "Only the DM can do that." } };
const row = extra => ({ label: "The hidden latch", kind: "check", ability: "int", skills: ["Investigation", "Perception"], dc: 12, trigger: "A hero searches the wall", success: "The latch is behind the third stone", failure: "Nothing but dust", ...extra });
const FILE = () => ({ version: 1, visibility: "dm-only", areas: [
  { id: "old-mill", title: "The Old Mill", summary: "The mill and its yard.", source: "Places/Mill.md", events: [
    { id: "the-creaking-wheel", title: "The Creaking Wheel", context: "Arrival · Once · Required", type: "Arrival", where: "The yard", frequency: "Once", required: true, trigger: "The heroes enter the yard.",
      readAloud: "The great wheel turns though the stream is dry.", play: "Let them look around.\nNo check is needed to see the wheel.", more: [{ label: "Trust", text: "Helping the miller counts." }],
      tables: [{ with: "play", columns: ["Roll", "Sound"], rows: [["1", "A creak"], [2, "A groan"]] }], checks: [row(), row({ label: "Hold the wheel", kind: "save", ability: "str", skills: [], dc: "medium" })],
      encounters: [{ name: "Rats in the grain", room: "Store room", groups: { "3 heroes": [{ creature: "Giant Rat", count: 2 }], "4 heroes": [{ creature: "Giant Rat", count: 3 }] } }],
      reward: "The miller's thanks.", record: "The wheel was seen.", limits: "The wheel cannot be stopped yet.", byHand: ["The miller's mood"], tabletop: "No initiative here.", notes: ["Places/Mill.md"], pictures: ["Art/Mill.png"] },
    { id: "the-millers-tale", title: "The Miller's Tale", frequency: "Repeatable", trigger: "A hero asks the miller.", readAloudFrom: "Use the miller's note.", play: "Answer plainly." },
  ] },
  { id: "the-cellar", title: "The Cellar", events: [{ id: "a-cold-draught", title: "A Cold Draught", frequency: "Once per hero", checks: [row({ label: "Feel the draught", ability: "wis", skills: ["Perception"], fixedAbility: true, dc: 10 })] }] },
] });

// ---------- the engine (engine/area-events.js) ----------
test("a good file is kept as written: areas, events by key, their texts, tables, checks and encounters; unknown keys are passed over", () => {
  const warned = [], p = AreaEvents.normalize(FILE(), m => warned.push(m));
  assert.deepEqual(warned, []);
  assert.equal(p.count, 3);
  assert.deepEqual(p.areas.map(a => [a.id, a.title, a.summary, a.events.map(e => e.id)]), [["old-mill", "The Old Mill", "The mill and its yard.", ["the-creaking-wheel", "the-millers-tale"]], ["the-cellar", "The Cellar", undefined, ["a-cold-draught"]]]);
  const e = p.areas[0].events[0];
  assert.deepEqual(Object.keys(e).sort(), ["byHand", "checks", "context", "encounters", "frequency", "id", "limits", "more", "notes", "once", "play", "readAloud", "record", "required", "reward", "tables", "tabletop", "title", "trigger", "type", "where"]);
  assert.equal(e.once, true); assert.equal(e.required, true);
  assert.deepEqual(e.tables, [{ columns: ["Roll", "Sound"], rows: [["1", "A creak"], ["2", "A groan"]] }]);
  assert.deepEqual(e.checks[1], { label: "Hold the wheel", kind: "save", ability: "str", skills: [], dc: "medium", trigger: "A hero searches the wall", success: "The latch is behind the third stone", failure: "Nothing but dust" });
  assert.deepEqual(e.encounters, [{ name: "Rats in the grain", room: "Store room", sizes: [{ size: "3 heroes", creatures: "2 Giant Rat" }, { size: "4 heroes", creatures: "3 Giant Rat" }] }]);
  assert.ok(!("once" in p.areas[0].events[1]) && !("once" in p.areas[1].events[0]), "only a plain Once is once");
  assert.equal(p.areas[1].events[0].checks[0].fixedAbility, true);
  assert.ok(Object.isFrozen(p) && Object.isFrozen(e) && Object.isFrozen(e.checks));
});
test("a bad area, event, field or check is left out with one warning each, and the rest is kept", () => {
  const f = FILE(), warned = [];
  f.areas.push("not an area", { id: "Bad Key", title: "Bad key", events: [] }, { id: "old-mill", title: "Again", events: [] }, { id: "no-events", title: "No events" }, { id: "ok-area", title: "<b>markup</b>", events: [] });
  f.areas[0].summary = 7;
  f.areas[0].events.push({ id: "the-creaking-wheel", title: "A second wheel" }, { id: "no-title" }, { id: "UPPER", title: "Upper" }, null, { id: "long-title", title: "x".repeat(91) },
    { id: "kept-with-less", title: "Kept With Less", play: "y".repeat(6001), required: "yes", trigger: 5, checks: [row(), row({ dc: 31 }), row({ kind: "attack" }), row({ skills: ["Juggling"] }), "x"], byHand: "not a list", more: [{ label: "", text: "x" }], tables: [{ columns: [], rows: [] }] });
  f.areas[1].events.push({ id: "the-millers-tale", title: "A key used in another area" });
  const p = AreaEvents.normalize(f, m => warned.push(m));
  assert.deepEqual(p.areas.map(a => a.id), ["old-mill", "the-cellar"]);
  assert.deepEqual(p.areas[0].events.map(e => e.id), ["the-creaking-wheel", "the-millers-tale", "kept-with-less"]);
  assert.deepEqual(p.areas[1].events.map(e => e.id), ["a-cold-draught"]);
  const kept = p.areas[0].events[2];
  assert.deepEqual(Object.keys(kept).sort(), ["checks", "id", "title"]);
  assert.equal(kept.checks.length, 1);
  assert.ok(!("summary" in p.areas[0]));
  const once = re => assert.equal(warned.filter(w => re.test(w)).length, 1, String(re) + "\n" + warned.join("\n"));
  for (const re of [/area 3 was left out: its id/, /area 4 \("Bad key"\) was left out: its id/, /area 5 \("Again"\) was left out: another area has the same id/, /area 6 \("No events"\) was left out: it has no list of events/, /area 7 .* was left out: its title/,
    /its summary is not a text/, /event 3 \("A second wheel"\) was left out: another event has the same id/, /event 4 was left out: its title/, /event 5 \("Upper"\) was left out: its id/, /event 6 was left out: its id/, /event 7 .* was left out: its title/,
    /"Kept With Less"\): its play is not a text of at most 6000 characters and was left out/, /"Kept With Less"\): its required is neither true nor false/, /"Kept With Less"\): its trigger is not a text/, /"Kept With Less"\): its checks had 4 entries that could not be used/,
    /"Kept With Less"\): its byHand is not a list/, /"Kept With Less"\): its more had 1 entry/, /"Kept With Less"\): its tables had 1 entry/, /"A key used in another area"\) was left out: another event has the same id/]) once(re);
  assert.equal(warned.length, 19, warned.join("\n"));
});
test("sizes are capped: areas, events in an area, checks in an event, and the file itself", () => {
  const warned = [], many = n => Array.from({ length: n }, (_, i) => ({ id: "e" + i, title: "Event " + i }));
  const p = AreaEvents.normalize({ version: 1, areas: [...Array.from({ length: 61 }, (_, i) => ({ id: "a" + i, title: "Area " + i, events: [] })).slice(0, 60), { id: "late", title: "Late", events: [] }] }, m => warned.push(m));
  assert.equal(p.areas.length, 60); assert.match(warned[0], /area 61 \("Late"\) was left out: at most 60 areas/);
  const q = AreaEvents.normalize({ version: 1, areas: [{ id: "big", title: "Big", events: [...many(201)] }] }, () => {});
  assert.equal(q.areas[0].events.length, 200);
  const w2 = [], r = AreaEvents.normalize({ version: 1, areas: [{ id: "a", title: "A", events: [{ id: "e", title: "E", checks: Array.from({ length: 31 }, () => row()) }] }] }, m => w2.push(m));
  assert.equal(r.areas[0].events[0].checks.length, 30); assert.match(w2[0], /its checks has more than 30 entries/);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-events-size-")); fs.mkdirSync(path.join(root, "content"));
  try {
    const file = path.join(root, "content", "area-events.json"), w3 = [];
    assert.equal(AreaEvents.load(root, m => w3.push(m)), null); assert.deepEqual(w3, [], "no file: nothing is said");
    fs.writeFileSync(file, JSON.stringify({ version: 1, areas: [], pad: "x".repeat(AreaEvents.MAX_BYTES) }));
    assert.equal(AreaEvents.load(root, m => w3.push(m)), null); assert.match(w3[0], /larger than/);
    fs.writeFileSync(file, "{ not json");
    assert.equal(AreaEvents.load(root, m => w3.push(m)), null); assert.match(w3[1], /not JSON/);
    fs.writeFileSync(file, JSON.stringify({ version: 2, areas: [] }));
    assert.equal(AreaEvents.load(root, m => w3.push(m)), null); assert.match(w3[2], /not a version 1 list of areas/);
    fs.writeFileSync(file, JSON.stringify(FILE()));
    assert.equal(AreaEvents.load(root, m => w3.push(m)).count, 3); assert.equal(w3.length, 3);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test("nothing a file holds makes the engine throw", () => {
  for (const junk of [null, undefined, 7, "x", [], {}, { version: 1 }, { version: 1, areas: {} }, { version: 1, areas: [null, 1, [], { id: 1 }, { id: "a", title: "A", events: [1, [], { id: "e", title: "E", checks: {}, tables: [null, { columns: [1], rows: [[{}]] }], encounters: [{ name: "N", groups: { x: "y" } }], more: 4, byHand: [{}] }] }] }])
    assert.doesNotThrow(() => AreaEvents.normalize(junk, () => {}));
  assert.equal(AreaEvents.find(null, "x"), null);
  assert.deepEqual(AreaEvents.statusOf("junk", null), {});
});
test("the status table: only the pack's events, resolved or deferred; available has no entry", () => {
  const p = AreaEvents.normalize(FILE());
  assert.deepEqual(AreaEvents.statusOf({ status: { "the-creaking-wheel": "resolved", "a-cold-draught": "deferred", "the-millers-tale": "available", gone: "resolved", "__proto__": "resolved" } }, p), { "the-creaking-wheel": "resolved", "a-cold-draught": "deferred" });
  for (const junk of [null, [], "x", { status: [] }, { status: null }]) assert.deepEqual(AreaEvents.statusOf(junk, p), {});
  let set = AreaEvents.setStatus(undefined, p, "the-creaking-wheel", "resolved");
  assert.deepEqual([set.changed, set.status, set.event.title], [true, { "the-creaking-wheel": "resolved" }, "The Creaking Wheel"]);
  set = AreaEvents.setStatus({ status: set.status }, p, "the-creaking-wheel", "resolved"); assert.equal(set.changed, false);
  set = AreaEvents.setStatus({ status: set.status }, p, "the-creaking-wheel", "deferred"); assert.deepEqual(set.status, { "the-creaking-wheel": "deferred" });
  set = AreaEvents.setStatus({ status: set.status }, p, "the-creaking-wheel", "available"); assert.deepEqual([set.changed, set.status], [true, {}]);
  assert.equal(AreaEvents.setStatus({}, p, "nothing", "resolved"), null);
  assert.equal(AreaEvents.setStatus({}, p, "the-creaking-wheel", "done"), null);
});
test("a check asked from an event: named by the event's title only, with the hero's own modifier", () => {
  const p = AreaEvents.normalize(FILE()), hero = { level: 5, abil: { str: 16, dex: 12, con: 14, int: 8, wis: 15, cha: 10 }, saves: { str: true }, skills: { Perception: 1, Investigation: 2 } };
  assert.deepEqual(AreaEvents.checkRequest(p, { event: "the-creaking-wheel", check: 0 }, hero, 1), { label: "The Creaking Wheel", kind: "check", ability: "int", dc: 12, bonus: 5, adv: "" }, "the first skill: Investigation, expertise");
  assert.deepEqual(AreaEvents.checkRequest(p, { event: "the-creaking-wheel", check: 0, skill: "Perception", adv: "dis" }, hero, 1), { label: "The Creaking Wheel", kind: "check", ability: "wis", dc: 12, bonus: 5, adv: "dis" }, "the skill's own ability");
  assert.deepEqual(AreaEvents.checkRequest(p, { event: "the-creaking-wheel", check: 1, skill: "Athletics", adv: "x" }, hero, 9), { label: "The Creaking Wheel", kind: "save", ability: "str", dc: 15, bonus: 6, adv: "" }, "a save: proficiency, the medium DC at level 9");
  assert.deepEqual(AreaEvents.checkRequest(p, { event: "a-cold-draught", check: 0 }, { level: 1, abil: {} }, 1), { label: "A Cold Draught", kind: "check", ability: "wis", dc: 10, bonus: 0, adv: "" });
  for (const [ask, sheet, re] of [[{ event: "nothing", check: 0 }, hero, /not in the campaign's events/], [{ event: "the-millers-tale", check: 0 }, hero, /no such check/], [{ event: "the-creaking-wheel", check: 2 }, hero, /no such check/],
    [{ event: "the-creaking-wheel", check: "0" }, hero, /no such check/], [{ event: "the-creaking-wheel", check: 0, skill: "Arcana" }, hero, /not one this check allows/], [{ event: "the-creaking-wheel", check: 0 }, null, /Choose a hero/]])
    assert.throws(() => AreaEvents.checkRequest(p, ask, sheet, 1), re);
  const every = JSON.stringify(p.areas.flatMap(a => a.events).flatMap((e, k) => (e.checks || []).map((_, i) => AreaEvents.checkRequest(p, { event: e.id, check: i }, hero, 3))));
  for (const secret of ["hidden latch", "Hold the wheel", "third stone", "dust", "draught\"", "searches"]) assert.ok(!every.includes(secret), secret);
});

// ---------- the panel's pure parts (client/area-events-panel.js) ----------
function panel() {
  const ctx = vm.createContext({ String, JSON, Number, Math, SKILLS: [["Investigation", "int"], ["Perception", "wis"]] });
  vm.runInContext(client("area-events-panel.js") + "\nthis.P = AreaEventsPanel;", ctx);
  return ctx.P;
}
const shownText = html => html.replace(/<[^>]*>/g, "");
test("the list: events by title with their status, the resolved ones left out on request, a resolved once-only event marked", () => {
  const P = panel(), p = AreaEvents.normalize(FILE()), mill = p.areas[0], table = { "the-creaking-wheel": "resolved", "the-millers-tale": "deferred" };
  assert.deepEqual(Array.from(P.rowsOf(mill, table, false), e => e.title), ["The Creaking Wheel", "The Miller's Tale"]);
  assert.deepEqual(Array.from(P.rowsOf(mill, table, true), e => e.title), ["The Miller's Tale"], "deferred is not resolved");
  assert.deepEqual(Array.from(P.rowsOf(mill, table, true, "the-creaking-wheel"), e => e.title), ["The Creaking Wheel", "The Miller's Tale"], "the open event stays in the list");
  const html = P.listHtml(mill, table, false, "the-millers-tale");
  assert.match(html, /class="ev-row resolved" data-event="the-creaking-wheel" aria-expanded="false"><b>✓ The Creaking Wheel<\/b><small>Once · Required · Resolved, once only<\/small>/);
  assert.match(html, /class="ev-row deferred" data-event="the-millers-tale" aria-expanded="true"><b>The Miller&#39;s Tale<\/b><small>Repeatable · Deferred<\/small>/);
  assert.equal(P.statusWords({ once: false }, "resolved"), "Resolved"); assert.equal(P.statusWords({}, "available"), "");
  assert.match(P.listHtml(mill, { "the-creaking-wheel": "resolved", "the-millers-tale": "resolved" }, true, ""), /Every event of this area is resolved/);
  for (const e of p.areas.flatMap(a => a.events)) assert.ok(!shownText(P.listHtml(mill, table, false, "")).includes(e.id), "no key is drawn as text: " + e.id);
});
test("the open event: trigger, read-aloud, play, tables, checks, encounters, reward, record, limits and the by-hand list; never its key", () => {
  const P = panel(), p = AreaEvents.normalize(FILE()), e = p.areas[0].events[0];
  const html = P.eventHtml(e, "resolved", [{ id: "h1", name: "Hero <One>" }, { id: "h2", name: "Hero Two" }], 9, { hero: "h2", adv: "adv", skills: { 0: "Perception" } }, ["Hero Two: 14, success"]), text = shownText(html);
  for (const part of ["Arrival · Once · Required", "Where: The yard", "Trigger: The heroes enter the yard.", "The great wheel turns though the stream is dry.", "Show read-aloud to players", "Play: Let them look around.", "Trust: Helping the miller counts.", "A groan",
    "The hidden latch", "DC 12 · Intelligence (Investigation) or Wisdom (Perception)", "Hold the wheel", "DC 15 (medium at level 9) · Strength saving throw", "Success: The latch is behind the third stone", "Ask this check", "Asked: Hero Two: 14, success",
    "Rats in the grain (Store room): 3 heroes: 2 Giant Rat; 4 heroes: 3 Giant Rat", "Reward: The miller&#39;s thanks.", "Record: The wheel was seen.", "Limits: The wheel cannot be stopped yet.", "At the table: No initiative here.", "Run by hand", "The miller&#39;s mood",
    "Resolved: it happens once and will not come up again.", "Hero &lt;One&gt;"]) assert.ok(text.includes(part), part);
  assert.match(html, /data-status="resolved" aria-pressed="true"/); assert.match(html, /data-status="available" aria-pressed="false"/);
  assert.match(html, /<option value="h2" selected>/); assert.match(html, /<option value="adv" selected>/); assert.match(html, /<option value="Perception" selected>/);
  assert.equal((html.match(/data-check=/g) || []).length, 2);
  assert.ok(!text.includes(e.id) && !html.includes("<b>markup"));
  const tale = P.eventHtml(p.areas[0].events[1], "available", [], 1);
  assert.ok(!tale.includes("data-read") && shownText(tale).includes("Read-aloud, from the notes: Use the miller&#39;s note.") && !tale.includes("data-check"));
  assert.match(P.eventHtml(p.areas[1].events[0], "available", [], 1), /No hero is in the game yet/);
});
test("the page has the Events box in the Scene panel, for the DM only, and loads the panel after the Library", () => {
  const page = client("index.html");
  assert.match(page, /<section id="areaEventsBox" class="dm-only" hidden>/);
  for (const id of ["areaEventsArea", "areaEventsOpenOnly", "areaEventsList", "areaEventsSummary"]) assert.ok(page.includes(`id="${id}"`), id);
  assert.ok(page.indexOf('id="libraryBox"') < page.indexOf('id="areaEventsBox"') && page.indexOf('id="areaEventsBox"') < page.indexOf("</aside>"), "in the Scene panel");
  assert.ok(page.indexOf('src="library-panel.js"') < page.indexOf('src="area-events-panel.js"') && page.indexOf('src="app.js"') < page.indexOf('src="area-events-panel.js"'));
});

// ---------- a running server ----------
async function until(what, check) {
  let last;
  for (let i = 0; i < 500; i++) { try { const v = await check(); if (v) return v; } catch (e) { last = e; } await new Promise(r => setTimeout(r, 15)); }
  assert.fail("did not happen: " + what + (last ? " (" + last.message + ")" : ""));
}
// Screens that stay connected and keep every message; an action is sent from a screen's own connection, as the page sends it.
// access: what a screen of a game started from the library adds to its address (its DM key or join code); none for the root game.
function kit(s, access = () => "") {
  const f = {};
  f.screen = (role, name, heroId) => s.connect(s.base + "/api/events?role=" + role + "&name=" + encodeURIComponent(name) + (heroId ? "&hero=" + heroId : "") + access(role), (res, done) => {
    const sc = { messages: [], name }; let rest = ""; res.setEncoding("utf8");
    res.on("data", chunk => {
      rest += chunk;
      for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
        const line = rest.slice(0, i); if (!line.startsWith("data: ")) continue;
        const m = JSON.parse(line.slice(6)); if (m.type === "ping") continue;
        sc.messages.push(m); if (m.type === "hello") { sc.hello = m; sc.id = m.you.connection; done(sc); }
      }
    });
    sc.state = () => sc.messages.filter(m => m.type === "state" || m.type === "hello").at(-1).state;
    sc.catalog = () => sc.messages.filter(m => m.type === "catalog" || m.type === "hello").at(-1).catalog;
    sc.chat = () => [...sc.hello.state.chat, ...sc.messages.filter(m => m.type === "chat").map(m => m.entry)];
    sc.text = () => JSON.stringify(sc.messages);
  });
  f.act = async (sc, a) => {
    const r = await fetch(s.base + "/api/action", { method: "POST", headers: { "Content-Type": "application/json", "x-connection": sc.id }, body: JSON.stringify(a) });
    const text = await r.text(); let out = text; try { out = JSON.parse(text); } catch {}
    return [r.status, out];
  };
  f.ok = async (sc, a) => { const [status, out] = await f.act(sc, a); assert.ok(status === 204 || status === 200, a.type + ": " + status + " " + JSON.stringify(out)); return out; };
  f.status = async (url, key) => { const r = await fetch(s.base + url + (key ? "?ck=" + key : "")); await r.arrayBuffer(); return r.status; };
  let marks = 0;
  f.sync = async (dm, ...screens) => {
    const text = "sync " + (++marks);
    await f.ok(dm, { type: "chat", text });
    for (const sc of [dm, ...screens]) await until(sc.name + " is up to date", () => sc.chat().some(e => e.text === text));
  };
  return f;
}
const hero = (id, name, extra) => ({ id, name, cls: "Fighter", level: 1, hp: 12, hpMax: 12, ac: 16, speed: 30, abil: { str: 16, dex: 12, con: 14, int: 10, wis: 14, cha: 8 }, ...extra });
async function pack(t, events) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-events-")), data = path.join(root, "data"), content = path.join(root, "content");
  const put = (rel, body) => { const f = path.join(content, ...rel.split("/")); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body); };
  fs.mkdirSync(data);
  put("Lairs/images/01 Hall map.png", png); put("Lairs/01 Hall.md", "# Hall\n\nSize: 20 x 15 squares\n");
  put("Player Guide/Welcome.md", "---\nvisibility: player-open\n---\n# Welcome\n");
  if (events !== undefined) put("content/area-events.json", typeof events === "string" ? events : JSON.stringify(events));
  const s = server(t, { root, data, content });
  await s.start();
  return { s, data, f: kit(s) };
}
const EVENTS = urlOf("content/area-events.json");

test("the DM's catalog and view have the events; a player's catalog, view and file request have nothing of them", async t => {
  const { s, f } = await pack(t, FILE());
  const dm = await f.screen("dm", "DM"), pat = await f.screen("player", "Pat");
  assert.deepEqual(dm.catalog().areaEvents.areas.map(a => [a.title, a.events.map(e => e.title)]), [["The Old Mill", ["The Creaking Wheel", "The Miller's Tale"]], ["The Cellar", ["A Cold Draught"]]]);
  assert.deepEqual(dm.state().areaEvents, { status: {} });
  assert.ok(!("areaEvents" in pat.catalog()) && !("areaEvents" in pat.state()));
  assert.ok(!("areaEvents" in await (await fetch(s.base + "/api/catalog")).json()), "the catalog before anybody has a role");
  assert.deepEqual([await f.status(EVENTS), await f.status(EVENTS, dm.hello.you.contentKey)], [404, 200]);
  for (const word of ["areaEvents", "Creaking", "the-creaking-wheel", "hidden latch", "great wheel"]) assert.ok(!pat.text().includes(word), "a player's screen was sent: " + word);
  assert.ok(!/area-events\.json/.test(s.output), s.output);
});
test("only the DM marks an event, shows a read-aloud or asks a check: a player gets 403 DM_REQUIRED and nothing changes", async t => {
  const { f } = await pack(t, FILE());
  const dm = await f.screen("dm", "DM"), pat = await f.screen("player", "Pat");
  await f.ok(dm, { type: "sheet", owner: "Pat", sheet: hero("hero-pat", "Hero Pat") });
  for (const a of [{ type: "areaEvent", event: "the-creaking-wheel", status: "resolved" }, { type: "areaEventReadAloud", event: "the-creaking-wheel" }, { type: "areaEventCheck", event: "the-creaking-wheel", check: 0, sheetId: "hero-pat" }])
    assert.deepEqual(await f.act(pat, a), [403, DM_REQUIRED], a.type);
  await f.sync(dm, pat);
  assert.deepEqual(dm.state().areaEvents, { status: {} });
  assert.deepEqual(dm.state().encounterRolls, []);
  assert.ok(!pat.chat().some(e => /great wheel/.test(e.text || "")));
});
test("resolve and defer are the DM's, saved with the game, kept over a restart and cleared by a campaign reset", async t => {
  const { s, data, f } = await pack(t, FILE());
  let dm = await f.screen("dm", "DM");
  assert.equal(await f.ok(dm, { type: "areaEvent", event: "the-creaking-wheel", status: "resolved" }), "");
  await f.ok(dm, { type: "areaEvent", event: "a-cold-draught", status: "deferred" });
  await until("the DM's view has both", () => dm.state().areaEvents.status["a-cold-draught"] === "deferred");
  assert.deepEqual(dm.state().areaEvents, { status: { "the-creaking-wheel": "resolved", "a-cold-draught": "deferred" } });
  assert.deepEqual(await f.ok(dm, { type: "areaEvent", event: "the-creaking-wheel", status: "resolved" }), { message: "Nothing changed." });
  assert.match((await f.ok(dm, { type: "areaEvent", event: "nothing", status: "resolved" })).message, /not in the campaign's events/);
  assert.match((await f.ok(dm, { type: "areaEvent", event: "the-creaking-wheel", status: "done" })).message, /available, resolved or deferred/);
  await f.ok(dm, { type: "areaEvent", event: "a-cold-draught", status: "available" });
  // the DM alone is told in the chat; a player's screen is sent neither the line nor the state
  const pat = await f.screen("player", "Pat");
  await f.sync(dm, pat);
  assert.ok(dm.chat().some(e => e.secret && e.text === "🔒 Event resolved: The Creaking Wheel."));
  assert.ok(!pat.text().includes("Creaking") && !("areaEvents" in pat.state()));
  const file = path.join(data, "state.json"), saved = () => { try { return JSON.parse(fs.readFileSync(file, "utf8")).areaEvents; } catch { return undefined; } };
  await until("the game is saved", () => saved() && !("a-cold-draught" in saved().status));
  assert.deepEqual(saved(), { status: { "the-creaking-wheel": "resolved" } });
  await s.stop(); await s.start();
  dm = await f.screen("dm", "DM");
  assert.deepEqual(dm.state().areaEvents, { status: { "the-creaking-wheel": "resolved" } });
  await f.ok(dm, { type: "campaignReset" });
  await until("the reset reaches the DM", () => Object.keys(dm.state().areaEvents.status).length === 0);
  await until("the reset is saved", () => { try { return !("areaEvents" in JSON.parse(fs.readFileSync(file, "utf8"))); } catch { return false; } });
});
test("a read-aloud reaches the players as a chat line only when the DM sends it; a check reaches the hero's player named by the event's title", async t => {
  const { f } = await pack(t, FILE());
  const dm = await f.screen("dm", "DM");
  await f.ok(dm, { type: "sheet", owner: "Pat", sheet: hero("hero-pat", "Hero Pat", { skills: { Perception: 1 } }) });
  await f.ok(dm, { type: "sheet", owner: "Sam", sheet: hero("hero-sam", "Hero Sam") });
  const pat = await f.screen("player", "Pat", "hero-pat"), sam = await f.screen("player", "Sam", "hero-sam");
  await f.sync(dm, pat, sam);
  assert.ok(!pat.chat().some(e => /great wheel/.test(e.text || "")));
  assert.equal(await f.ok(dm, { type: "areaEventReadAloud", event: "the-creaking-wheel" }), "");
  await f.sync(dm, pat, sam);
  for (const sc of [dm, pat, sam]) assert.deepEqual(sc.chat().filter(e => /great wheel/.test(e.text || "")).map(e => [e.sys, e.text]), [[true, "🗣 The great wheel turns though the stream is dry."]], sc.name);
  assert.match((await f.ok(dm, { type: "areaEventReadAloud", event: "the-millers-tale" })).message, /no read-aloud text of its own/);
  // the check: Wisdom (Perception) for Pat's hero, proficient, +2 and +2
  assert.equal(await f.ok(dm, { type: "areaEventCheck", event: "the-creaking-wheel", check: 0, sheetId: "hero-pat", skill: "Perception", adv: "adv" }), "");
  const asked = await until("the request reaches Pat", () => pat.state().encounterRolls[0]);
  assert.deepEqual({ ...asked, id: "" }, { id: "", label: "The Creaking Wheel", sheetId: "hero-pat", expr: "1d20+4", adv: "adv" });
  await f.sync(dm, pat, sam); // each screen has its own stream: Pat's copy says nothing about the DM's or Sam's
  assert.deepEqual(sam.state().encounterRolls, [], "nobody else is asked");
  const kept = dm.state().encounterRolls.find(r => r.id === asked.id);
  assert.deepEqual([kept.label, kept.dc, kept.kind, kept.ability, kept.status], ["The Creaking Wheel", 12, "check", "wis", "pending"]);
  await f.ok(pat, { type: "encounterRespond", id: asked.id });
  const rolled = await until("the check is rolled", () => dm.state().encounterRolls.find(r => r.id === asked.id && r.status === "rolled"));
  assert.equal(rolled.success, rolled.result.total >= 12);
  await f.sync(dm, pat, sam);
  for (const secret of ["hidden latch", "third stone", "Nothing but dust", "searches the wall", "the-creaking-wheel", "areaEvents"]) for (const sc of [pat, sam]) assert.ok(!sc.text().includes(secret), sc.name + " was sent: " + secret);
  // what cannot be asked is said, and asks nothing
  for (const [a, re] of [[{ check: 5, sheetId: "hero-pat" }, /no such check/], [{ check: 0, sheetId: "nobody" }, /Choose a hero/], [{ check: 0, sheetId: "hero-pat", skill: "Arcana" }, /not one this check allows/]])
    assert.match((await f.ok(dm, { type: "areaEventCheck", event: "the-creaking-wheel", ...a })).message, re);
  await f.sync(dm);
  assert.equal(dm.state().encounterRolls.length, 1);
});
test("a pack without the file is unchanged, and a file that cannot be used is said once and leaves the game running", async t => {
  const none = await pack(t);
  const dm = await none.f.screen("dm", "DM");
  assert.ok(!("areaEvents" in dm.catalog()) && !("areaEvents" in dm.state()));
  assert.match((await none.f.ok(dm, { type: "areaEvent", event: "x", status: "resolved" })).message, /not in the campaign's events/);
  assert.ok(!/area-events/.test(none.s.output), none.s.output);
  const bad = await pack(t, "{ not json"), dm2 = await bad.f.screen("dm", "DM");
  assert.ok(!("areaEvents" in dm2.catalog()));
  assert.equal((bad.s.output.match(/content\/area-events\.json: it is not JSON; no events were used\./g) || []).length, 1, bad.s.output);
  const part = FILE(); part.areas[0].events[1].id = "the-creaking-wheel";
  const some = await pack(t, part), dm3 = await some.f.screen("dm", "DM");
  assert.deepEqual(dm3.catalog().areaEvents.areas[0].events.map(e => e.title), ["The Creaking Wheel"]);
  assert.match(some.s.output, /content\/area-events\.json: area 1 \("The Old Mill"\), event 2 \("The Miller's Tale"\) was left out: another event has the same id\./);
});
test("the Halloween pack has no events: no key in either catalog or view", async t => {
  const halloween = path.join(__dirname, "..", "..", "campaigns", "halloween-haunted-mansion");
  assert.ok(!fs.existsSync(path.join(halloween, "content", "area-events.json")));
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-events-h-")), data = path.join(root, "data"); fs.mkdirSync(data);
  const s = server(t, { root, data, content: halloween }); await s.start();
  const f = kit(s), dm = await f.screen("dm", "DM"), pat = await f.screen("player", "Pat");
  for (const sc of [dm, pat]) assert.ok(!("areaEvents" in sc.catalog()) && !("areaEvents" in sc.state()), sc.name);
});

// ---------- the real Winter Wonderland pack ----------
const winter = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
const skip = !fs.existsSync(path.join(winter, "content", "area-events.json")) && "the Winter Wonderland pack has no area events";
test("Winter Wonderland: 128 events in nine areas load without a warning, every check row among them", { skip }, () => {
  const warned = [], p = AreaEvents.load(winter, m => warned.push(m)), raw = JSON.parse(fs.readFileSync(path.join(winter, "content", "area-events.json"), "utf8"));
  assert.deepEqual(warned, []);
  assert.equal(p.areas.length, 9); assert.equal(p.count, 128);
  assert.deepEqual(p.areas.map(a => a.events.length), raw.areas.map(a => a.events.length));
  assert.deepEqual(p.areas.flatMap(a => a.events.map(e => [e.id, e.title])), raw.areas.flatMap(a => a.events.map(e => [e.id, e.title])));
  const count = (list, k) => list.reduce((n, e) => n + (e[k] || []).length, 0), mine = p.areas.flatMap(a => a.events), theirs = raw.areas.flatMap(a => a.events);
  for (const k of ["checks", "byHand", "more", "tables", "encounters"]) assert.equal(count(mine, k), count(theirs, k), k);
  for (const k of ["trigger", "readAloud", "readAloudFrom", "play", "reward", "record", "limits"]) assert.equal(mine.filter(e => e[k]).length, theirs.filter(e => e[k]).length, k);
  assert.ok(mine.some(e => e.once) && mine.some(e => !e.once));
});
test("Winter Wonderland on a running game: resolve, defer and reset; a check reaches the hero's player by the event's title; a player is refused all of it", { skip }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-events-w-")), data = path.join(root, "data"); fs.mkdirSync(data);
  const s = server(t, { root, data, content: winter, books: path.join(data, "no-books") });
  await s.start();
  const [campaign] = await (await fetch(s.base + "/api/library/campaigns")).json();
  const made = await fetch(s.base + "/api/games", { timeoutMs: START_GAME_MS, method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaign: campaign.ref, name: "Events" }) });
  assert.equal(made.status, 201, await made.clone().text());
  const game = await made.json(), f = kit(s, role => role === "dm" ? "&gamekey=" + encodeURIComponent(game.dmKey) : "&code=" + game.game.joinCode);
  const dm = await f.screen("dm", "Test DM");
  assert.ok(!/area-events\.json/.test(s.output), s.output);
  const areas = dm.catalog().areaEvents.areas.filter(a => a.id !== "story-quests"), all = areas.flatMap(a => a.events);
  assert.equal(areas.length, 9); assert.equal(all.length, 128);
  await f.ok(dm, { type: "sheet", owner: "Player One", sheet: hero("hero-test-a", "Test Hero A") });
  await f.ok(dm, { type: "sheet", owner: "Player Two", sheet: hero("hero-test-b", "Test Hero B") });
  const one = await f.screen("player", "Player One", "hero-test-a"), two = await f.screen("player", "Player Two", "hero-test-b");
  await f.sync(dm, one, two);
  // a player: no catalog entry, no state, no file, no action
  for (const sc of [one, two]) assert.ok(!("areaEvents" in sc.catalog()) && !("areaEvents" in sc.state()), sc.name);
  assert.deepEqual([await f.status(EVENTS), await f.status(EVENTS, dm.hello.you.contentKey)], [404, 200]);
  const withChecks = all.find(e => e.checks && e.readAloud), other = all.find(e => e.once && e.id !== withChecks.id);
  for (const a of [{ type: "areaEvent", event: other.id, status: "resolved" }, { type: "areaEventReadAloud", event: withChecks.id }, { type: "areaEventCheck", event: withChecks.id, check: 0, sheetId: "hero-test-a" }])
    assert.deepEqual(await f.act(one, a), [403, DM_REQUIRED], a.type);
  // resolve, defer, reset
  await f.ok(dm, { type: "areaEvent", event: other.id, status: "resolved" });
  await f.ok(dm, { type: "areaEvent", event: withChecks.id, status: "deferred" });
  await until("both are in the DM's view", () => dm.state().areaEvents.status[withChecks.id] === "deferred");
  assert.deepEqual(dm.state().areaEvents.status, { [other.id]: "resolved", [withChecks.id]: "deferred" });
  // the read-aloud, then a check for Player One's hero
  await f.ok(dm, { type: "areaEventReadAloud", event: withChecks.id });
  await until("the read-aloud is in Player Two's chat", () => two.chat().some(e => e.text === "🗣 " + withChecks.readAloud));
  await f.ok(dm, { type: "areaEventCheck", event: withChecks.id, check: 0, sheetId: "hero-test-a" });
  const asked = await until("the request reaches Player One", () => one.state().encounterRolls[0]);
  assert.deepEqual(Object.keys(asked).sort(), ["adv", "expr", "id", "label", "sheetId"]);
  assert.equal(asked.label, withChecks.title);
  assert.notEqual(asked.label, withChecks.checks[0].label);
  assert.deepEqual(two.state().encounterRolls, []);
  // the DM's screen is another connection: its copy of the request is waited for, not assumed to be there already
  const kept = await until("the request is in the DM's view", () => dm.state().encounterRolls.find(r => r.id === asked.id));
  assert.equal(kept.dc, withChecks.checks[0].dc);
  await f.sync(dm, one, two);
  assert.deepEqual(two.state().encounterRolls, [], "and with everything sent, Player Two still has no request");
  for (const sc of [one, two]) for (const secret of ["areaEvents", other.id, withChecks.checks[0].success, withChecks.checks[0].trigger]) assert.ok(!sc.text().includes(secret), sc.name + " was sent: " + secret);
  await f.ok(dm, { type: "campaignReset" });
  await until("the reset clears the events", () => Object.keys(dm.state().areaEvents.status).every(id => id === "the-last-christmas-wish")); // a story that plays by itself opens again
});
