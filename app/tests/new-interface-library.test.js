// Run from repository root: node --test app/tests/new-interface-library.test.js
// Library and Settings of the new interface (client/shell/library.js, about.js, table.js; docs/new-interface.md): what the
// lists say of a thing, where its source and license show, what Settings tells of the server, and which panels leave the
// DM's Characters tab in a game. They only read: no file here sends anything but questions.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Library = require("../client/shell/library.js");
const About = require("../client/shell/about.js");
const Table = require("../client/shell/table.js");
const Places = require("../client/shell/places.js");
const NewUi = require("../engine/new-ui.js");
const { apiFixture } = require("./api-test-kit.js");

const file = n => fs.readFileSync(path.join(__dirname, "..", "client", n), "utf8");

test("the three files load after the parts and before the frame starts them", () => {
  const at = n => NewUi.SCRIPTS.indexOf("shell/" + n);
  for (const n of ["library.js", "about.js", "table.js"]) assert.ok(at(n) > at("parts.js") && at(n) < at("shell.js"), n);
});

test("a rule's row says what tells it from its neighbours, and where it is from", () => {
  const [spell, cantrip, item, sword, own] = Library.ruleItems([
    { kind: "spell", name: "Fireball", source: "srd", level: 3, school: "evocation" },
    { kind: "spell", name: "Light", source: "srd", level: 0, school: "evocation" },
    { kind: "magic-item", name: "Bag of Holding", source: "srd", rarity: ["uncommon"], category: "wondrous item" },
    { kind: "weapon", name: "Longsword", source: "srd", damage: "1d8", damageType: "slashing", cost: { amount: 15, unit: "gp" } },
    { kind: "item", name: "Candy", source: "homebrew" }]);
  assert.deepEqual(spell, { name: "Fireball", note: "Level 3, evocation", tags: { source: "SRD 5.1 (CC BY 4.0)" }, can: [] });
  assert.equal(cantrip.note, "Cantrip, evocation");
  assert.equal(item.note, "uncommon, wondrous item");
  assert.equal(sword.note, "1d8 slashing, 15 gp");
  assert.equal(own.tags.source, "Homebrew");
  assert.deepEqual(Library.ruleItems(null), []);
});

test("a campaign's row says whether it is ready-made or one's own, and whether it is a draft", () => {
  const rows = Library.campaignItems([{ ref: "mounted/w", id: "w", title: "Winter Wonderland", kind: "prebuilt", status: "published", description: "" },
    { ref: "custom/m", id: "m", title: "", kind: "custom", status: "draft", description: "Mine." }]);
  assert.deepEqual(rows[0], { name: "Winter Wonderland", note: "", ref: "mounted/w", can: ["open"], tags: { kind: "Ready-made", state: "Published" } });
  assert.deepEqual(rows[1], { name: "m", note: "Mine.", ref: "custom/m", can: ["open"], tags: { kind: "Your own", state: "Draft" } });
});

test("what was made here shows its source and license where the data has them, and opens in its builder", () => {
  const rows = Library.madeItems([
    { kind: "magic-item", id: "ring-1", name: "Ring of Tests", origin: { source: "Icearrow Games", author: "Icearrow Games", license: "CC BY 4.0" } },
    { kind: "monster", id: "ogre 1", name: "Ogre", origin: { author: "Dana", attribution: "Art by Pip" }, keeper: "Dana" },
    { kind: "spell", id: "s", name: "Zap" }], [{ id: "p1", name: "Cellar", boards: [{}, {}] }]);
  assert.deepEqual(rows.map(r => r.name), ["Cellar", "Ogre", "Ring of Tests", "Zap"]);
  const [map, ogre, ring, zap] = rows;
  assert.deepEqual(ring, { name: "Ring of Tests", note: "Icearrow Games, CC BY 4.0", href: "homebrew.html", can: ["open"], tags: { kind: "Magic item", source: "Icearrow Games", license: "CC BY 4.0" } });
  assert.equal(ogre.note, "by Dana, Art by Pip, shared by Dana"); assert.equal(ogre.href, "monsters.html#ogre%201"); assert.equal(ogre.tags.source, "Dana");
  assert.deepEqual(zap.tags, { kind: "Spell", source: "Made here", license: "" }); assert.equal(zap.note, "");
  assert.deepEqual([map.href, map.note, map.tags.kind], ["maps.html", "2 rooms", "Map"]);
  assert.deepEqual(Library.madeItems(undefined, undefined), []);
  for (const page of new Set(rows.map(r => r.href.split("#")[0]))) assert.ok(NewUi.PAGES.includes(page), page + " is a page of the new screens");
});

test("a list the server does not give says why, in this screen's words", () => {
  assert.match(Library.refusal(401, "the campaigns"), /DM passphrase before it shows the campaigns\. Press Join as DM once/);
  assert.equal(Library.refusal(403, "x"), Library.refusal(401, "x"));
  assert.equal(Library.refusal(404, "x"), "Not switched on on this server.");
  assert.equal(Library.refusal(0, "x"), "The server did not answer. Try again.");
});

test("Settings tells who may do what, with the line of .env that changes it", () => {
  const home = About.accessLines({ mode: "trusted", signedIn: false }, { dmProtected: false, oneCode: false });
  assert.deepEqual(home.map(l => l.line), ["AUTH_MODE", "DVTT_PASSPHRASE", "DVTT_ONE_CODE"]);
  assert.deepEqual(home.map(l => l.is), ["Off: a home table, nobody signs in", "Open to anyone who reaches this page", "Off"]);
  assert.equal(About.accessLines({ mode: "trusted" }, { dmProtected: true, oneCode: true })[1].is, "Asks for the DM passphrase or the game's DM key");
  assert.equal(About.accessLines({ mode: "trusted" }, { oneCode: true })[2].is, "On");
  const signed = About.accessLines({ mode: "protected", signedIn: true, name: "Dana", role: "dm" }, { dmProtected: true });
  assert.equal(signed[0].is, "On: everybody signs in. This browser is signed in as Dana (DM)"); assert.equal(signed[1].is, "For a signed-in DM");
  assert.match(About.accessLines({ mode: "protected", signedIn: false }, {})[0].is, /This browser is not signed in$/);
  assert.equal(About.accessLines(null, null).length, 3, "a server that does not answer still gets its three lines");
});

test("Settings shows the server, and never a secret", () => {
  const lines = About.serverLines({ version: "1.1.0", build: null, api: "1", node: "v22" }, { uptimeS: 7300, lastSaveOk: true, lastSaveAt: "2026-12-31T04:05:06.000Z" },
    { tools: { play: true, maps: true, characters: false, creator: true } }, { builders: true, mapBuilder: false });
  const is = what => lines.find(l => l.what === what).is;
  assert.equal(is("Version"), "1.1.0"); assert.equal(is("Running for"), "2 hours"); assert.equal(is("Saving"), "Works, last at 2026-12-31 04:05 (UTC)");
  assert.equal(is("Tools"), "The table, maps, the Campaign Creator"); assert.equal(is("The builders' library"), "On"); assert.equal(is("Map Builder"), "Off");
  assert.deepEqual(lines.filter(l => l.line).map(l => l.line), ["DVTT_GAME_STORAGE", "DVTT_TOOLS", "DVTT_BUILDERS", "DVTT_MAP_BUILDER"]);
  assert.deepEqual(lines.filter(l => l.href).map(l => l.href), ["/api/docs"]);
  assert.equal(About.serverLines({}, { lastSaveOk: false }, null, null).find(l => l.what === "Saving").is, "The last save failed. Look at the server's log");
  assert.deepEqual([0, 59, 60, 3600, 90000, 200000].map(About.span), ["less than a minute", "less than a minute", "1 minute", "1 hour", "1 day", "2 days"]);
  // every line it names is a line of the example .env or a variable the server reads
  const env = fs.readFileSync(path.join(__dirname, "..", "..", "distribution", ".env.example"), "utf8"), server = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  for (const l of [...lines, ...About.accessLines({}, {})].filter(x => x.line)) assert.ok(env.includes(l.line + "=") || server.includes("process.env." + l.line), l.line);
  assert.doesNotMatch(file("shell/about.js"), /dvtt-dm-key|x-dm-key|passphrase"\)|getItem/, "it asks without a key and reads nothing kept in the browser");
});

test("the addresses Library and Settings ask are answered by the server as the pages expect", async t => {
  const f = await apiFixture(t);
  const ask = async p => { const r = await f.get(p); return { status: r.status, body: await r.json() }; };
  const [version, health, running, session, kinds] = await Promise.all(["/api/version", "/api/health", "/api/games/running", "/api/auth/session", "/api/rules-catalog"].map(ask));
  for (const r of [version, health, running, session, kinds]) assert.equal(r.status, 200);
  assert.equal(typeof version.body.version, "string"); assert.equal(typeof health.body.uptimeS, "number"); assert.equal(session.body.mode, "trusted");
  assert.ok(Array.isArray(kinds.body.kinds) && kinds.body.kinds.every(k => typeof k.kind === "string" && typeof k.label === "string" && typeof k.count === "number"));
  const spells = await ask("/api/rules-catalog?kind=spell");
  assert.equal(spells.status, 200); assert.ok(spells.body.options.length > 100);
  assert.ok(Library.ruleItems(spells.body.options).every(r => r.name && r.tags.source === "SRD 5.1 (CC BY 4.0)"), "every spell of the free rules says so");
  const campaigns = await ask("/api/library/campaigns");
  assert.equal(campaigns.status, 200); assert.ok(Array.isArray(campaigns.body)); assert.equal(Library.campaignItems(campaigns.body).length, campaigns.body.length);
});

test("in a game the DM's Library and Settings tabs take what is about the library and the server out of Characters", () => {
  const html = file("index.html"), party = html.slice(html.indexOf('<div class="tab" data-tab="party">'), html.indexOf('<div class="tab dm-only" data-tab="map">'));
  assert.deepEqual(Table.TABS.map(t => [t.id, t.label]), [["library", "Library"], ["settings", "Settings"]]);
  assert.deepEqual(Table.moved(), ["#booksBox", "#homebrewShelf", "#workshop", "#settingsBox", "#gameBackups", "#signIns", "#localAi"]);
  for (const s of Table.moved()) assert.equal(html.split(`id="${s.slice(1)}"`).length, 2, s + " is in the page once, so it is moved whole");
  // nothing about the server stays behind: what is left in Characters with an id is about characters
  const left = ["localAi", "gameBackups", "workshop", "signIns", "booksBox"].filter(id => party.includes(`id="${id}"`) && !Table.moved().includes("#" + id));
  assert.deepEqual(left, []);
  // each panel that moves has its place in the table of places
  for (const s of Table.moved()) assert.ok(Places.ROWS.some(row => row.what.includes(s)), s + " has a place in client/shell/places.js");
  const code = file("shell/table.js");
  assert.match(code, /classList\.contains\("dm"\)/, "a player's screen keeps its panels where they are");
  assert.match(code, /win\.showTab\(t\.id\)/, "the tabs are shown by the page's own showTab");
  assert.match(file("shell/shell.js"), /win\.UiTable\.start\(doc, win\)/);
});

test("Library and Settings only read", () => {
  for (const n of ["shell/library.js", "shell/about.js", "shell/table.js"]) assert.doesNotMatch(file(n), /method:|setItem|removeItem|\.send\(|innerHTML|insertAdjacentHTML|document\.write/, n);
  const sections = file("shell/sections.js");
  assert.match(sections, /win\.UiLibrary\.mount\(library, doc, win, Parts,/); assert.match(sections, /win\.UiAbout\.mount\(settings, doc, win, Parts\)/);
  assert.match(sections, /if \(filled\[view\]\) filled\[view\]\.show\(\);/, "a section is read when it is shown");
});

test("the Library has a Homebrew shelf, and a game has Homebrew by creator for the DM and for a player", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "client", "index.html"), "utf8");
  assert.deepEqual(Library.SHELVES.map(s => s[1]), ["Rules", "Campaigns", "Made here", "Homebrew"]);
  assert.match(html, /<section id="homebrewShelf">[\s\S]*?<button type="button" id="homebrewOpen">Homebrew by creator<\/button>/); assert.match(html, /<script src="homebrew-list\.js"><\/script>/); assert.match(html, /href="homebrew-list\.css"/);
  assert.ok(Table.TABS.find(t => t.id === "library").panels.some(p => p[0] === "#homebrewShelf"), "the DM's Library tab"); assert.ok(Table.SEAT.find(t => t.id === "journal").panels.some(p => p[0] === "#homebrewShelf"), "a player's Journal tab");
});
