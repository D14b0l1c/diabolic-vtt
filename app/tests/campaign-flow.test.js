// Run from repository root: node --test app/tests/campaign-flow.test.js
// The way from nothing to a campaign that can be played (docs/campaign-creator.md, The way through): the steps, what an import
// says before it adds anything, and both ways through the server's routes to a running game.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Flow = require("../client/campaign-flow.js");
const Package = require("../engine/campaign-package.js");
const { apiFixture } = require("./api-test-kit.js");

const STARTER = path.join(__dirname, "..", "..", "VTT Engine", "Starter Campaign"), client = path.join(__dirname, "..", "client");
const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-flow-")); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const read = (dir, rel = "") => fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap(e => e.isDirectory() ? read(dir, path.posix.join(rel, e.name)) : [{ name: path.posix.join(rel, e.name), data: fs.readFileSync(path.join(dir, rel, e.name)) }]);
// The starter campaign as somebody's ZIP of a folder: less some files, with others added (writeZip checks no names).
function starterZip(t, { without = [], extra = {}, top = "My Tale/" } = {}) {
  const file = path.join(tmp(t), "a.zip"), all = read(STARTER).filter(f => !without.includes(f.name)).concat(Object.entries(extra).map(([name, text]) => ({ name, data: Buffer.from(text) })));
  Package.writeZip(file, all.map(f => ({ name: top + f.name, read: () => f.data })));
  return fs.readFileSync(file);
}

test("every part of the Creator belongs to one step, and the steps know what is still empty", () => {
  const tabs = [...fs.readFileSync(path.join(client, "creator.js"), "utf8").match(/const TABS = (\[\[.*\]\]);/)[1].matchAll(/\["(\w+)",/g)].map(m => m[1]);
  assert.deepEqual(Flow.STEPS.flatMap(s => s.tabs).sort(), tabs.sort());
  const empty = Flow.done({ campaign: { title: "Bog" }, maps: [], creatures: [], goals: [], events: [], handouts: [], pictures: [], rules: { entries: [] } });
  assert.deepEqual(empty, { name: true, maps: false, people: false, place: false, story: false, own: false, play: false });
  assert.equal(Flow.nextStep(empty), "maps");
  const some = { campaign: { title: "Bog" }, maps: [{}], creatures: [{}], goals: [], events: [], handouts: [{ houseRule: true }], pictures: [{ kind: "token" }], rules: { entries: [] } };
  assert.deepEqual(Flow.done(some, 2), { name: true, maps: true, people: true, place: true, story: false, own: true, play: false }, "a house rule and a token picture are no story");
  assert.equal(Flow.nextStep(Flow.done(some, 0)), "encounter");
  assert.equal(Flow.nextStep(Flow.done({ ...some, handouts: [{}] }, 2)), "check", "the optional step is never asked for");
  assert.match(Flow.nextHtml("maps", empty), /data-tab-to="creatures">Skip for now: Monsters and people</);
  assert.match(Flow.nextHtml("maps", Flow.done(some)), />Next: Monsters and people</);
  assert.doesNotMatch(Flow.nextHtml("check", empty), /Next|Skip/);
  assert.match(Flow.stepsHtml("events", empty, { goals: "Goals", events: "Events", handouts: "Handouts" }), /aria-selected="true" data-tab-to="events">Events</);
});

test("the check of a file says what is in it, and writes nothing of it into the page as it is", () => {
  const out = { title: "<b>Bog</b>", description: "<img src=x>", summary: { maps: 1, monsters: 2, npcs: 1, goals: 1, events: 3, handouts: 0, houseRules: 0, rules: 0 }, warnings: ["<i>w"], left: ["<u>.pdf"], second: true };
  assert.deepEqual(Flow.contents(out.summary), ["1 map", "2 monsters", "1 person to meet", "1 goal", "2 events"]);
  const html = Flow.checkHtml(out, "a.zip");
  assert.doesNotMatch(html, /<b>Bog|<img|<i>w|<u>/); assert.match(html, /You have this campaign already/); assert.match(html, /id="flowAdd"/);
  assert.match(Flow.checkHtml(null, "a.zip"), /id="flowNamed"/); assert.doesNotMatch(Flow.refusedHtml("no", ["<s>"], "<q>"), /<s>|<q>/);
  assert.match(Flow.addedHtml(out, true), /data-flow="play"/);
  const bare = Flow.addedHtml({ title: "Bog", summary: { maps: 0 } }, true); assert.doesNotMatch(bare, /data-flow="play"/); assert.match(bare, /data-flow="change">Add a map/);
  assert.doesNotMatch(Flow.addedHtml(out, false), /data-flow="change"/, "a server without the Creator");
});

test("going on: the Create session last used that can still be saved to the campaign", () => {
  const g = (id, x = {}) => ({ id, mode: "authoring", campaign: { ref: "custom/bog", templateVersion: 2 }, lastPlayedAt: "2026-01-0" + id, ...x }), c = { ref: "custom/bog", templateVersion: 2 }, all = () => true;
  assert.equal(Flow.sessionFor(c, [g(1), g(3), g(2)], all).id, 3);
  assert.equal(Flow.sessionFor(c, [g(1), g(3)], x => x.id !== 3).id, 1, "one whose key this browser does not have is left alone");
  assert.equal(Flow.sessionFor(c, [g(1, { mode: "play" }), g(2, { campaign: { ref: "custom/bog", templateVersion: 1 } }), g(3, { campaign: { ref: "custom/other", templateVersion: 2 } })], all), null);
});

test("a ZIP of a folder: computer leftovers are passed over, other files are named and left out, a missing title is asked for", t => {
  const customDir = path.join(tmp(t), "custom"), imp = (zip, how) => Package.importZip(zip, { customDir, ...how }), code = c => e => e.code === c;
  const messy = starterZip(t, { extra: { ".DS_Store": "x", ".obsidian/app.json": "{}", "images/Thumbs.db": "x", "Rules.pdf": "x", "run.exe": "x" } });
  assert.throws(() => imp(messy), code("BAD_FILES"), "without leave it is refused, as before");
  const out = imp(messy, { leave: true, title: "  Tale   One " });
  assert.deepEqual([out.title, out.left, out.second, out.summary.maps], ["Tale One", ["Rules.pdf", "run.exe"], false, 1]);
  assert.deepEqual(read(path.join(customDir, out.id)).filter(f => /DS_Store|obsidian|Thumbs|pdf|exe/.test(f.name)), []);
  assert.equal(imp(messy, { leave: true }).second, true);
  // unsafe names are refused all the same
  assert.throws(() => imp(starterZip(t, { extra: { "../../evil.md": "x" } }), { leave: true }), /unsafe file name/);
  const untitled = starterZip(t, { without: ["campaign.json"] });
  assert.throws(() => imp(untitled), code("NEEDS_TITLE"));
  const named = imp(untitled, { title: "Été: found notes" });
  assert.deepEqual([named.id, named.title], ["ete-found-notes", "Été: found notes"]);
  assert.throws(() => imp(starterZip(t, { without: ["campaign.json"], extra: { "campaign.json": JSON.stringify({ version: 1, id: "x", ruleset: "5e-2014", features: {} }) } })), code("NEEDS_TITLE"));
  assert.throws(() => imp(untitled, { title: "x".repeat(121) }), /120/);
  // the folder's own folders at the top of the ZIP
  assert.equal(imp(starterZip(t, { top: "", without: ["campaign.json"] }), { title: "Flat" }).summary.maps, 1);
});

test("import, look, add, play; then a copy to change: the routes the dashboard uses", async t => {
  const f = await apiFixture(t), json = r => r.json(), zip = starterZip(t, { extra: { "Rules.pdf": "x" } });
  const send = q => fetch(f.base + "/api/library/import" + q, { method: "POST", headers: { "content-type": "application/zip" }, body: zip });
  const post = (p, b, h = {}) => f.post(p, b, { "content-type": "application/json", ...h }), mine = async () => (await json(await f.get("/api/library/campaigns"))).filter(c => c.kind === "custom").map(c => c.title);
  assert.equal((await send("?step=check")).status, 400);
  const seen = await json(await send("?step=check&leave=1"));
  assert.deepEqual([seen.imported, seen.left, seen.second, seen.summary.maps, seen.summary.monsters], [false, ["Rules.pdf"], false, 1, 1]);
  assert.deepEqual(await mine(), [], "looking adds nothing");
  const added = await send("?step=apply&leave=1&title=" + encodeURIComponent("Tale & One")); assert.equal(added.status, 201);
  const { id } = await json(added); assert.deepEqual(await mine(), ["Tale & One"]);
  assert.equal((await json(await send("?step=check&leave=1"))).second, true);
  const started = await post("/api/games", { campaign: "custom/" + id, name: "" }); assert.equal(started.status, 201);
  const { dmKey } = await json(started);
  const copy = await post("/api/library/campaigns/duplicate", { ref: "custom/" + id, title: "Tale Two" }, { "x-game-key": dmKey }); assert.equal(copy.status, 201);
  const session = await post("/api/games", { campaign: (await json(copy)).campaign.ref, mode: "authoring" }, { "x-game-key": dmKey }); assert.equal(session.status, 201);
  // what is made in the session is saved, and a game started from it
  const s = await json(session), key = { "x-game-key": s.dmKey };
  assert.equal((await post("/api/games/" + s.game.id + "/save-to-library", {}, key)).status, 200);
  assert.equal((await post("/api/games", { campaign: s.game.campaign.ref }, key)).status, 201);
  const again = (await json(await f.get("/api/games"))).games, of = (await json(await f.get("/api/library/campaigns"))).find(c => c.ref === s.game.campaign.ref);
  assert.equal(Flow.sessionFor(of, again, () => true).id, s.game.id, "after saving, Edit opens the same session again");
});

test("from a game into the library: what is newer there is not ticked, and names are only text", () => {
  const item = (name, x = {}) => ({ key: "k:" + name, group: "Goals", name, change: "new", newer: false, ...x }), out = { campaign: { ref: "custom/bog", title: "<b>Bog", own: true }, items: [item("Drain it"), item("<img src=x>", { change: "changed", newer: true })], only: ["<i>Old"], kept: [], seen: "x" };
  const html = Flow.sendHtml(out); assert.doesNotMatch(html, /<b>Bog|<img|<i>Old/); assert.match(html, /value="0" checked/); assert.match(html, /value="1">/); assert.match(html, /data-act="sendSame"/); assert.match(html, /data-act="sendNew"/); assert.match(html, /It stays there/);
  const shipped = Flow.sendHtml({ ...out, campaign: { ...out.campaign, own: false } }); assert.doesNotMatch(shipped, /data-act="sendSame"/); assert.match(shipped, /data-act="sendNew"/);
  assert.doesNotMatch(Flow.sendHtml({ ...out, items: [] }), /data-act/);
});

test("the page: one question first, each way in its own steps, and no way in without the Creator but the import", () => {
  const html = fs.readFileSync(path.join(client, "index.html"), "utf8"), panel = html.slice(html.indexOf('data-dash-panel="create"'), html.indexOf('id="dashKey"'));
  for (const id of ["flowPick", "flowMake", "flowBring", "flowCreate", "flowImport", "flowSteps", "flowFound", "wizFrom", "dashImportFile"]) assert.match(panel, new RegExp(`id="${id}"`), id);
  assert.match(panel, /<button id="flowCreate" data-tool="creator">/); assert.doesNotMatch(panel, /<button id="flowImport"[^>]*data-tool/);
  const at = s => html.indexOf(`<script src="${s}">`); assert.ok(at("campaign-flow.js") > 0 && at("campaign-flow.js") < at("dashboard.js") && at("dashboard.js") < at("creator.js"));
});

test("adding and changing while a game of an imported campaign is played: this game only, its DM only", async t => {
  const f = await apiFixture(t), json = r => r.json(), h = { "content-type": "application/json" };
  assert.equal((await f.get("/api/creator", { "x-connection": (await f.screen("dm", "First")).id })).status, 409, "the server's first game reads the mounted campaign itself");
  const { id } = await json(await fetch(f.base + "/api/library/import?leave=1", { method: "POST", headers: { "content-type": "application/zip" }, body: starterZip(t) }));
  const lib = path.join(f.data, "campaigns", "custom", id), before = read(lib).map(x => [x.name, x.data.toString("base64")]);
  const { game, dmKey } = await json(await f.post("/api/games", { campaign: "custom/" + id }, h));
  const dm = await f.screen("dm", "Dana", "&gamekey=" + encodeURIComponent(dmKey)), player = await f.screen("player", "Pat", "&code=" + game.joinCode), as = c => ({ ...h, "x-connection": c.id });
  const wraith = { role: "monster", name: "Bog Wraith", ac: 12, hp: 16, attacks: [{ name: "Claw", kind: "melee", damage: "1d6+2", damageType: "cold" }] };
  assert.equal((await f.post("/api/creator/creature", wraith, as(player))).status, 403);
  assert.equal((await f.post("/api/creator/creature", wraith, h)).status, 403);
  assert.equal((await f.post("/api/creator/creature", wraith, as(dm))).status, 200);
  assert.equal((await f.post("/api/creator/goal", { chapter: "Main story", title: "Drain the bog", required: true }, as(dm))).status, 200);
  const now = await json(await f.get("/api/creator", as(dm)));
  assert.ok(now.creatures.some(c => c.name === "Bog Wraith") && now.creatures.some(c => c.name === "Goblin Scout")); assert.ok(now.goals.some(g => g.title === "Drain the bog"));
  assert.ok((await json(await f.get("/api/catalog", as(dm)))).monsters.some(m => m.name === "Bog Wraith"), "it is in the game at once");
  assert.doesNotMatch(JSON.stringify(await json(await f.get("/api/catalog", as(player)))), /Bog Wraith|Drain the bog/, "the players are told of neither");
  assert.equal((await f.post("/api/games/" + game.id + "/save-to-library", {}, { ...as(dm), "x-game-key": dmKey })).status, 409);
  assert.deepEqual(read(lib).map(x => [x.name, x.data.toString("base64")]), before, "the campaign in the library is as it was");
});

test("adding and changing in a game of a campaign that has no campaign.json, as Halloween Haunted Mansion", async t => {
  const f = await apiFixture(t), json = r => r.json(), h = { "content-type": "application/json" };
  const [{ ref, title }] = await json(await f.get("/api/library/campaigns")), { game, dmKey } = await json(await f.post("/api/games", { campaign: ref, name: "Friday" }, h));
  const dm = await f.screen("dm", "Dana", "&gamekey=" + encodeURIComponent(dmKey)), as = { ...h, "x-connection": dm.id }, file = path.join(f.data, "games", game.id, "campaign", "campaign.json");
  const ask = async (p, body) => { const r = await (body ? f.post(p, body, as) : f.get(p, as)), out = await json(r); assert.equal(r.status, 200, p + ": " + JSON.stringify(out)); return out; };
  const { campaign } = await ask("/api/creator"); assert.equal(campaign.title, title); assert.ok(Object.values(campaign.features).every(on => on === true), "it plays with every feature on");
  assert.deepEqual((await ask("/api/creator/validate")).errors, []); assert.ok(!fs.existsSync(file), "looking writes nothing");
  const plays = async () => { const { title, maps, monsters } = await ask("/api/catalog"); return { title, maps, monsters }; }, before = await plays();
  await ask("/api/creator/settings", { description: "Ours" }); assert.deepEqual(await plays(), before, "it plays as it did");
  await ask("/api/creator/handout", { name: "Torn letter", text: "Come at dusk." }); await ask("/api/creator/handout", { name: "Slow healing", text: "Half.", houseRule: true });
  assert.deepEqual((await ask("/api/creator")).handouts.map(x => [x.name, x.houseRule]), [["Slow healing", true], ["Torn letter", false]]);
  const written = JSON.parse(fs.readFileSync(file, "utf8")); assert.equal(written.title, title); assert.equal(written.description, "Ours"); assert.equal(written.extraNotes.length, 2);
  await ask("/api/creator/handout/remove", { name: "Torn letter" }); assert.equal((await ask("/api/creator")).handouts.length, 1);
  assert.ok(!fs.existsSync(path.join(f.content, "campaign.json")), "the campaign itself is as it was");
});

test("Open in the Map Builder shows the building tools, in a Create session and in a game being played", () => {
  const fs = require("node:fs"), path = require("node:path"), src = fs.readFileSync(path.join(__dirname, "..", "client", "creator.js"), "utf8"), from = src.indexOf('if (act === "mapBuilder")'), code = src.slice(from, src.indexOf("return; }", from) + 9);
  for (const playing of [true, false]) {
    const did = [], DmModes = { change: on => did.push("change " + on), set: (m, how) => did.push("set " + m + " " + how) };
    new Function("act", "d", "close", "playing", "DmModes", "jumpTo", "document", code)("mapBuilder", { url: "/m.png" }, () => did.push("close"), () => playing, DmModes, u => did.push("to " + u), { querySelector: () => ({ click: () => did.push("tab") }) });
    assert.deepEqual(did, ["close", playing ? "change true" : "set build click", "to /m.png", "tab"]);
  }
});
