// Run from repository root: node --test app/tests/new-interface-sections.test.js
// The five sections on the first screen of the new interface (client/shell/sections.js, docs/new-interface.md): which section
// shows what, what Home says, and that the present join card, dashboard and builder links are moved, not made again.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Sections = require("../client/shell/sections.js");
const NewUi = require("../engine/new-ui.js");
const Places = require("../client/shell/places.js");
const CLIENT = path.join(__dirname, "../client"), file = name => fs.readFileSync(path.join(CLIENT, name), "utf8");

test("the sections are the five of the approved plan, in their order, and loaded before the frame", () => {
  assert.deepEqual(Sections.SECTIONS.map(s => s[1]), ["Home", "Play", "Create", "Library", "Settings"]);
  assert.ok(NewUi.SCRIPTS.indexOf("shell/sections.js") > NewUi.SCRIPTS.indexOf("shell/parts.js"));
  assert.ok(NewUi.SCRIPTS.indexOf("shell/sections.js") < NewUi.SCRIPTS.indexOf("shell/shell.js"));
});

test("an address names a section; anything else is Home", () => {
  assert.deepEqual(["#play", "#create", "#library", "#settings", "#home", "", "#watch=abc", "#Play", undefined].map(Sections.viewOf),
    ["play", "create", "library", "settings", "home", "home", "home", "home", "home"]);
});

test("the dashboard's Start and Join are Play, its Create is Create", () => {
  assert.equal(Sections.dashView(true, true), null); assert.equal(Sections.dashView(true, false), null);
  assert.equal(Sections.dashView(false, true), "play"); assert.equal(Sections.dashView(false, false), "create");
});

test("Home says what is open, in plain words", () => {
  const games = [{ id: "g-1", name: "Friday group", campaign: { title: "Winter Wonderland" } }];
  assert.deepEqual(Sections.continueLine(null), { text: "No game is open yet.", button: "Play" });
  assert.deepEqual(Sections.continueLine({ id: "main", name: "Diabolic VTT", title: "Diabolic VTT", needsCode: false }, []), { text: "No game has been started yet.", button: "Play" });
  assert.deepEqual(Sections.continueLine({ id: "g-1", title: "Winter Wonderland", needsCode: true }, games), { text: "Friday group (Winter Wonderland) is open.", button: "Continue" });
  // a browser the server tells no list: the open game still shows, by the name the server gives everybody
  assert.equal(Sections.continueLine({ id: "g-1", name: "Friday group", title: "Friday group", needsCode: true }).text, "Friday group is open.");
  assert.equal(Sections.continueLine({ id: "g-2", name: "Create session", title: "My campaign", mode: "authoring" }).button, "Go on with it");
});

test("Continue on Home goes straight into the open game only on its DM's own screen", () => {
  const open = { id: "g-1", name: "Friday group", needsCode: true };
  assert.equal(Sections.straightIn(open, { "g-1": "key" }), "g-1", "this browser holds the game's DM key");
  assert.equal(Sections.straightIn(open, {}, "g-1"), "g-1", "this browser was the DM's screen of it last time");
  assert.equal(Sections.straightIn({ id: "main", needsCode: false }, null, "main"), "main", "the server's first game has no key");
  for (const [running, keys, was] of [[open, {}, ""], [open, { "g-2": "key" }, "g-2"], [open, null], [open, { "g-1": "" }], [null, { "g-1": "key" }, "g-1"], [{}, {}, ""]])
    assert.equal(Sections.straightIn(running, keys, was), "", "a player, or the DM of another game, comes to Play");
  const page = fs.readFileSync(path.join(__dirname, "..", "client", "shell", "sections.js"), "utf8");
  assert.match(page, /\[data-resume\]/, "the DM goes in by the dashboard's own Continue beside the game");
  assert.match(page, /dvtt-game-keys/);
});

test("going to another section puts the player's choice away", () => {
  const page = fs.readFileSync(path.join(__dirname, "..", "client", "shell", "sections.js"), "utf8");
  assert.match(page, /if \(by && next !== view && typeof Play === "object" && Play && Play\.close\) Play\.close\(\);/);
});

test("Home lists the games played last, three at most, and never changes the list it was given", () => {
  const games = [{ id: "a", name: "A", lastPlayedAt: "2026-01-02T10:00:00Z" }, { id: "b", name: "B" }, { id: "c", name: "C", lastPlayedAt: "2026-03-01T10:00:00Z", campaign: { title: "Halloween" } }, { id: "d", name: "D", lastPlayedAt: "2026-02-01T10:00:00Z" }];
  const was = JSON.stringify(games), out = Sections.lately(games);
  assert.deepEqual(out.map(g => g.id), ["c", "d", "a"]); assert.equal(out[0].note, "Halloween, last played 2026-03-01");
  assert.equal(Sections.lately([{ id: "b", name: "B" }])[0].note, "not played yet");
  // the day is this screen's own: 06:40 UTC on the 31st is still the 30th in the evening west of it
  const late = "2026-12-31T06:40:00Z", d = new Date(late), two = n => String(n).padStart(2, "0");
  assert.equal(Sections.localDay(late), d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()));
  assert.equal(Sections.localDay("not a time"), "not a time"); assert.equal(Sections.localDay(""), "");
  assert.doesNotMatch(file("shell/sections.js"), /lastPlayedAt\.slice\(0, 10\)/, "never the UTC day cut from the text");
  assert.equal(JSON.stringify(games), was); assert.deepEqual(Sections.lately(null), []);
  // a session in which a campaign is made is not a game that was played
  assert.deepEqual(Sections.lately([{ id: "c", name: "Making", mode: "authoring", lastPlayedAt: "2026-12-31" }, { id: "b", name: "B" }]).map(g => g.id), ["b"]);
  assert.match(file("shell/sections.js"), /campaignPage\.hidden = !\(running && running\.campaignPage\)/, "the campaigns' own page is offered where the server has it");
});

test("the TV's link joins as a player called TV and carries only a clean code", () => {
  assert.equal(Sections.tvLink("/", ""), "/?join=player&name=TV&screen=tv");
  assert.equal(Sections.tvLink("/", "abc234"), "/?join=player&name=TV&screen=tv&code=ABC234");
  assert.equal(Sections.tvLink("/vtt/", "ab c&x=1\"<"), "/vtt/?join=player&name=TV&screen=tv&code=ABCX1");
  // a game with a join code: the code is asked for at the TV's button, and the link is not followed without one
  assert.deepEqual([[{ needsCode: true }, ""], [{ needsCode: true }, " - "], [{ needsCode: true }, "abc234"], [{ needsCode: false }, ""], [null, ""]].map(([r, c]) => Sections.tvWants(r, c)), [true, true, false, false, false]);
  const src = fs.readFileSync(path.join(__dirname, "..", "client", "shell", "sections.js"), "utf8");
  assert.match(src, /id: "uiTvCode"/); assert.match(src, /label", \{ for: "uiTvCode"/); assert.match(src, /if \(!tvWants\(openGame, typed\(\), signedAs\)\) \{[^}]*return; \}\s*e\.preventDefault\(\)/);
  assert.match(src, /tvAsk\.hidden = signIns\(session\) \|\| !\(running && running\.needsCode\)/);
  // where everybody signs in, a code in the link opens nothing: the page says how the TV signs in, and never holds the link back
  assert.equal(Sections.tvWants({ needsCode: true }, "", { mode: "protected" }), false);
  assert.equal(Sections.tvSignIn(null), ""); assert.equal(Sections.tvSignIn({ mode: "trusted" }), "");
  assert.match(Sections.tvSignIn({ mode: "protected", signedIn: false }), /everybody signs in.*Settings, then Sign-ins/); assert.doesNotMatch(Sections.tvSignIn({ mode: "protected", signedIn: true, role: "player" }), /signed in as the DM/);
  assert.match(Sections.tvSignIn({ mode: "protected", signedIn: true, role: "dm" }), /signed in as the DM, the link opens the DM's screen/);
});

test("the sections move what the first screen has and name only things that are there", () => {
  const html = file("index.html"), code = file("shell/sections.js"), pages = html + ["characters", "maps", "monsters", "homebrew"].map(n => file(n + ".html")).join("");
  for (const id of new Set([...code.matchAll(/["'`(]#([a-zA-Z][\w-]*)/g)].map(m => m[1]))) {
    if (id.startsWith("ui") || Sections.SECTIONS.some(s => s[0] === id)) continue; // its own, and the sections' addresses
    assert.match(pages, new RegExp(`id="${id}"`), "#" + id + " is in a page");
  }
  for (const sel of ["[data-dash-panel=create]", "[data-dash-panel=start]", "[data-dash-panel=join]", "data-dash=\"create\"", "data-dash=\"start\"", "data-role=\"dm\""])
    assert.ok(html.includes(sel.replace(/^\[(.*)=(.*)\]$/, '$1="$2"')), sel);
  // the builders' links and the choice keep the places the table gives them
  const place = id => Places.ROWS.find(r => r.what.includes(id)).place;
  assert.equal(place("#toMaps"), "create"); assert.equal(place("#dashGames"), "play.games"); assert.equal(place("#dashNew"), "play.start"); assert.equal(place("#flowPick"), "create.campaigns");
  // nothing is written as markup, and nothing is kept or sent but the two questions the dashboard asks too
  assert.doesNotMatch(code, /innerHTML|insertAdjacentHTML|document\.write|method:/);
  assert.deepEqual(code.match(/setItem\([^,]+/g), ["setItem(DM_OF"], "it keeps one thing: which game this browser was the DM's screen of");
  assert.deepEqual([...code.matchAll(/ask\("(\/api\/[^"]*)"/g)].map(m => m[1]), ["/api/games/running", "/api/games", "/api/auth/session", "/api/version"]); // the third is what the page itself asks first: whether everybody signs in here; the fourth is the version at the foot of Home, which anybody may ask
});

test("Create has the six entries of the plan, and each builder's link is one the first screen has", () => {
  assert.deepEqual(Sections.CREATE.map(e => e[0]), ["Campaigns", "Maps", "Characters", "Monsters", "Encounters", "Homebrew"]);
  const html = file("index.html");
  for (const [title, line, what] of Sections.CREATE) { assert.ok(line.length > 10, title); if (what.startsWith("#")) assert.match(html, new RegExp(`id="${what.slice(1)}"[^>]*>\\s*<a href="[a-z]+\\.html"`), what); }
});

test("each builder's page has the one main part and the title the frame takes, and the menu leads back to the first screen", () => {
  for (const page of NewUi.PAGES.filter(p => p !== "index.html")) {
    const html = file(page);
    assert.equal(html.split("<main").length, 2, page); assert.match(html, /<body[^>]*>\s*<main[^>]*>\s*<p>.*<\/p>\s*<h1>[^<]+<\/h1>/, page + ": a line of links, then the title");
  }
  assert.equal(Sections.fromBuilder("play"), "./#play");
  // Back on a builder's page: one step back when the page before was this server's, else the link to Home is followed
  assert.equal(Sections.cameFromHere("http://table.test/#home", "http://table.test"), true);
  assert.equal(Sections.cameFromHere("http://table.test.evil.example/", "http://table.test"), false);
  assert.equal(Sections.cameFromHere("", "http://table.test"), false);
  assert.match(fs.readFileSync(path.join(__dirname, "..", "client", "shell", "sections.js"), "utf8"), /back: \{ href: fromBuilder\("home"\)/);
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, "..", "client", "shell", "sections.js"), "utf8"), /label: "Create", href: fromBuilder\("create"\)/);
});

test("the builders' lists that the one search reads are there, with rows of the one kind", () => {
  const lists = Sections.LISTS.split(", ");
  assert.match(file("characters.html"), /class="ch-list"/); assert.match(file("maps.html"), /id="chList"/); assert.match(file("monsters.html"), /id="mlRows"/);
  assert.equal(lists.length, 3);
  for (const script of ["characters.js", "maps.js", "monster-library.js"]) assert.match(file(script), /<li class="ch-row"[^>]*>(<input[^>]*>|\$\{[^}]*\})?<div class="ch-who"><b>/, script + ": a row has its name in .ch-who");
  assert.match(file("homebrew.html"), /id="hbList"/); assert.match(file("homebrew-list.js"), /data-hbl="find"/); // Homebrew has one list by creator with a search of its own (homebrew-list.js)
});

test("the open game is told from the saved ones by the words the dashboard writes", () => {
  const Dashboard = require("../client/dashboard.js"), g = { id: "g-1", name: "Friday", campaign: { title: "Halloween" }, lastPlayedAt: "2026-01-02T10:00:00Z" };
  assert.equal(Sections.gameMark(Dashboard.gameLine(g, "g-1")).open, true);
  assert.equal(Sections.gameMark(Dashboard.gameLine(g, "g-2")).open, false);
  assert.equal(Sections.gameMark(Dashboard.gameLine({ ...g, name: "open now" }, "g-2")).open, false); // a game that is only called so
  assert.equal(Sections.gameMark(null).open, false);
});

test("Home has one button for each thing to do, every builder among them, and the gear for Settings", () => {
  const code = file("shell/sections.js"), html = file("index.html");
  assert.deepEqual(Sections.TILES.map(t => t[0]), ["Play", "Create", "Campaigns", "Maps", "Characters", "Monsters", "Homebrew", "Library"]);
  for (const [name, line, to, hue] of Sections.TILES) {
    assert.ok(name && line.length < 45 && Number.isInteger(hue), name);
    // it leads to a section, to the campaigns of Create, or to a builder's own link of the first screen
    if (to.startsWith("#to")) { assert.match(html, new RegExp(`id="${to.slice(1)}"`), to); assert.ok(Sections.CREATE.some(c => c[2] === to), to + " is one of Create's"); }
    else assert.ok(to === "campaigns" || Sections.SECTIONS.some(s => "#" + s[0] === to), to);
  }
  assert.ok(!Sections.TILES.some(t => t[0] === "Settings"), "Settings is the gear");
  assert.match(code, /id: "uiGear", class: "ui-gear", href: "#settings", title: "Settings", "aria-label": "Settings"/);
  // every section but Home is reached from Home: by a button or by the gear
  for (const [id] of Sections.SECTIONS) if (id !== "home") assert.ok(id === "settings" || Sections.TILES.some(t => t[2] === "#" + id), id);
  assert.match(code, /class: "ui-back", id: "uiBack", href: "#home", text: "Back"/);
  assert.equal(Sections.versionLine({ version: "1.2.3" }), "Version 1.2.3"); assert.equal(Sections.versionLine(null), "");
});
