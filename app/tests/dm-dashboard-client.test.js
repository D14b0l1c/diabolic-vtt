// Run from repository root: node --test app/tests/dm-dashboard-client.test.js
// The DM dashboard on the join screen (client/dashboard.js, docs/dm-dashboard.md): its pure helpers, the join screen's markup,
// the page's wiring (the DM's button opens the dashboard, a ?join=dm link still goes straight in, a player brings the join
// code, a refusal or a game change returns to the join screen without reconnecting), and the hello's game for each screen.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Dashboard = require("../client/dashboard.js");
const { apiFixture } = require("./api-test-kit.js");

const client = path.join(__dirname, "..", "client");
const html = fs.readFileSync(path.join(client, "index.html"), "utf8");
const app = fs.readFileSync(path.join(client, "app.js"), "utf8");

test("game id or join code: what was typed is told apart", () => {
  assert.deepEqual(Dashboard.lookup("g-1a2b3c4d5e"), { id: "g-1a2b3c4d5e" });
  assert.deepEqual(Dashboard.lookup(" MAIN "), { id: "main" });
  assert.deepEqual(Dashboard.lookup("abc-234"), { code: "ABC234" });
  assert.equal(Dashboard.lookup("ABC10O"), null, "0, O, 1 and I are never in a code");
  assert.equal(Dashboard.lookup(""), null);
  assert.equal(Dashboard.normalCode(" ab c2-34xyz"), "ABC234");
});

test("the Start list: published campaigns only, grouped by source, nothing written into the page", () => {
  const groups = Dashboard.startGroups([
    { ref: "custom/crypt", title: "Crypt", status: "published", templateVersion: 3 },
    { ref: "mounted/halloween-haunted-mansion", title: "Halloween Haunted Mansion", status: "published", templateVersion: null },
    { ref: "custom/draft", title: "Draft", status: "draft", templateVersion: 0 },
    { ref: "prebuilt/winter", title: "Winter", status: "published", templateVersion: 1 },
  ]);
  assert.deepEqual(groups.map(g => [g.label, g.campaigns.map(c => c.ref)]), [
    ["This server's campaign", ["mounted/halloween-haunted-mansion"]], ["Prebuilt", ["prebuilt/winter"]], ["Custom", ["custom/crypt"]]]);
  assert.equal(groups[2].campaigns[0].title, "Crypt");
  assert.doesNotMatch(html, /Haunted Mansion<\/option>/, "no campaign is written into the page");
});

test("the keys a request needs come first, ten at most", () => {
  const all = Object.fromEntries(Array.from({ length: 14 }, (_, i) => ["g-" + String(i).padStart(10, "0"), "k" + i]));
  const ks = Dashboard.keysFor(all, ["g-0000000013", "g-0000000012"]);
  assert.equal(ks.length, 10);
  assert.deepEqual(ks.slice(0, 2), ["k13", "k12"]);
  assert.deepEqual(Dashboard.keysFor({}, ["main"]), []);
});

test("a game in the Join list, in words", () => {
  assert.equal(Dashboard.gameLine({ id: "g-1", name: "Friday", mode: "play", campaign: { title: "Crypt" }, lastPlayedAt: "2026-12-01T10:00:00Z" }, "main"), "Friday · Crypt · saved, last played 2026-12-01");
  assert.equal(Dashboard.gameLine({ id: "main", name: "Halloween", mode: "play", campaign: { title: "Halloween" } }, "main"), "Halloween · Halloween · open now");
  assert.equal(Dashboard.gameLine({ id: "g-1", name: "Friday", mode: "play", campaign: { title: "Crypt" } }, "main"), "Friday · Crypt · new, not played yet");
  const friday = { id: "g-1", name: "Friday", mode: "play" };
  assert.equal(Dashboard.openLine({ id: "g-1", title: "Crypt" }, [friday]), "Open now: Friday (Crypt)");
  assert.equal(Dashboard.openLine({ id: "main", name: "Diabolic VTT" }, [friday]), "No game is open.", "the server's own first game, when it has nothing to play");
  const q = Dashboard.startQuestion("Crypt", "Sunday", friday); assert.equal(q.intro, "A new game of Crypt, called Sunday."); assert.match(q.stays, /^Friday is open now\. It is saved and closed first/); assert.equal(q.cancel, "Not yet");
  assert.equal(Dashboard.startQuestion("Crypt", "", null).stays, "");
  assert.match(Dashboard.gameLine({ id: "g-2", name: "Create session", mode: "authoring", campaign: {} }, "main"), /Create session · Create session/);
});

test("the open game is closed for another only after a question that says who is in it", () => {
  const friday = { id: "g-1", name: "Friday", mode: "play", lastPlayedAt: "2026-12-01T10:00:00Z", campaign: { title: "Crypt" } }, to = "The Create session of Bog", ask = (open, screens, players) => Dashboard.leaveQuestion(open, { screens, players }, to);
  const two = ask(friday, 3, 2); assert.equal(two.title, "Close Friday?"); assert.equal(two.intro, "Only one game can be open. The Create session of Bog opens in place of Friday.");
  assert.deepEqual(two.goes, ["Friday is saved as it is now, then closed.", "2 players are in it now and go back to the join screen."]); assert.match(two.stays, /find it again under Join/); assert.equal(two.cancel, "Not now");
  assert.match(ask(friday, 1, 1).goes[1], /^1 player is in it now and goes back/); assert.match(ask(friday, 1, 0).goes[1], /DM's screen/); assert.equal(ask(friday, 0, 0).goes.length, 1, "asked with nobody in it too");
  const session = { id: "g-2", name: "Create session", mode: "authoring", lastPlayedAt: "2026-12-01T10:00:00Z", campaign: { title: "Mire" } };
  assert.equal(ask(session, 1, 0).title, "Close the Create session of Mire?"); assert.equal(ask(session, 0, 0), null); assert.equal(ask({ ...friday, lastPlayedAt: null }, 0, 0), null, "the server's own first game that nobody played"); assert.ok(ask({ ...friday, lastPlayedAt: null }, 1, 1)); assert.equal(ask(undefined, 0, 0), null);
  // every way of the dashboard that closes it asks first
  const src = fs.readFileSync(path.join(__dirname, "..", "client", "dashboard.js"), "utf8"), body = name => src.slice(src.indexOf("async function " + name + "("), src.indexOf("\n  }", src.indexOf("async function " + name + "(")));
  for (const [name, asks] of [["resume", "mayClose("], ["edit", "mayClose("], ["startOf", "startQuestion("]]) { const b = body(name); assert.ok(b.indexOf(asks) > 0 && b.indexOf(asks) < b.indexOf('call("POST"'), name); }
});

test("a saved game opens with its DM key from another device, also while a game is open that players started without a DM", async () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "client", "dashboard.js"), "utf8"), from = src.indexOf("  async function withGameKey("), code = src.slice(from, src.indexOf("\n  }", from) + 4);
  const table = (open, answers) => {
    const keys = {}, asked = [], saved = [{ id: "g-mine", joinCode: "AAAAAA" }, { id: "g-open", joinCode: "BBBBBB", ...(open ? { openDm: true } : {}) }];
    const go = new Function("saved", "running", "oneCode", "needsKey", "keyOf", "remember", "ask", "normalCode", code + "\nreturn withGameKey;")(saved, { id: "g-open" }, () => false, r => ["DM_KEY_REQUIRED", "GAME_IN_PROGRESS"].includes(r.code), id => keys[id] || "", (id, k) => { keys[id] = k; }, async q => { asked.push(q.intro); return answers.shift() || null; }, x => x);
    const server = async () => keys["g-mine"] !== "mine" ? { code: "DM_KEY_REQUIRED" } : keys["g-open"] !== (open ? "BBBBBB" : "theirs") ? { code: "GAME_IN_PROGRESS" } : { ok: true };
    return { asked, run: () => go("g-mine", server) };
  };
  const players = table(true, ["mine"]); assert.deepEqual(await players.run(), { ok: true }); assert.equal(players.asked.length, 1, "the open game's code is known, so it is not asked for");
  const other = table(false, ["mine", "theirs"]); assert.deepEqual(await other.run(), { ok: true }); assert.match(other.asked[1], /A game is being played/);
  const wrong = table(false, ["no", "never used"]); assert.equal((await wrong.run()).code, "DM_KEY_REQUIRED"); assert.equal(wrong.asked.length, 1, "a wrong key is said, not asked for again and again");
  const cancel = table(false, []); assert.equal((await cancel.run()).code, "DM_KEY_REQUIRED");
});

test("the list of games says how many screens and players are in the open one", async t => {
  const f = await apiFixture(t), here = async () => { const { screens, players } = await (await f.get("/api/games")).json(); return [screens, players]; };
  assert.deepEqual(await here(), [0, 0]);
  await f.screen("dm", "Dana"); assert.deepEqual(await here(), [1, 0]);
  await f.screen("player", "Pat"); await f.screen("player", "Kim"); assert.deepEqual(await here(), [3, 2]);
});

test("the join screen has the code box and the dashboard's Start, Join and Create; the menu has the code and Save to library", () => {
  for (const id of ["joinCode", "joinMsg", "dashboard", "dashCampaign", "dashGameName", "dashStart", "dashGames", "dashGameId", "dashJoin", "dashTitle", "dashDesc", "dashCreate", "dashDrafts", "dashKey", "dashMsg", "dashTrusted", "dashBack", "gameCode", "saveLibrary"])
    assert.match(html, new RegExp(`id="${id}"`), id);
  for (const tab of ["start", "join", "create"]) { assert.match(html, new RegExp(`data-dash="${tab}"`)); assert.match(html, new RegExp(`data-dash-panel="${tab}"`)); }
  assert.ok(html.indexOf('src="dashboard.js"') < html.indexOf('src="app.js"'), "dashboard.js loads before app.js");
});

test("the page: the DM's button opens the dashboard, a ?join=dm link goes straight in, a refusal never reconnects", () => {
  assert.match(app, /querySelectorAll\("#join \.row button\[data-role\]"\)/, "only the two join buttons, not the dashboard's");
  assert.match(app, /if \(role !== "dm" \|\| direct \|\| typeof Dashboard === "undefined"\) return joinAs\(name, role, guest\);[\s\S]{0,200}return Dashboard\.open\(enter\)/);
  assert.deepEqual(app.match(/document\.title = [^;]+/g), ["document.title = catalog.title"], "the browser tab has the campaign's name in its game only, not on the start page");
  const css = fs.readFileSync(path.join(__dirname, "..", "client", "style.css"), "utf8");
  assert.match(css, /#join \{[^}]*place-items: start;[^}]*overflow-y: auto;/, "a dashboard taller than the screen can be scrolled to its top");
  assert.match(css, /#join > \.card \{ margin: auto; \}/);
  assert.match(app, /joinButton\(j, true\)/);
  assert.match(app, /await runningKnown;[^\n]*joinButton\(j, true\)/, "the link waits until the page knows the running game: its DM key and whether it needs a join code");
  assert.match(app, /&gamekey=\$\{encodeURIComponent\(gameKey\)\}/);
  assert.match(app, /&code=\$\{encodeURIComponent\(code\)\}/);
  assert.match(app, /addEventListener\("pagehide", \(\) => \{ if \(window\.es\) window\.es\.close\(\); \}\)/, "a page that is left is not counted as connected");
  assert.match(app, /const code = me\.role === "dm" \? "" : sessionStorage\.getItem\("dvtt-join-code"\) \|\| "";/, "connect() reads no page element");
  const at = app.indexOf('if (m.type === "refused" || m.type === "gameChanged")');
  assert.ok(at > 0);
  assert.match(app.slice(at, at + 300), /es\.close\(\)/);
});

test("the hello tells every screen the game; only the DM's screen its join code", async t => {
  const f = await apiFixture(t);
  const early = await f.screen("dm", "Early DM");
  assert.equal(early.hello.game.joinCode, undefined, "nothing is made by a hello: before the join screen asked, the root game has no record yet");
  assert.equal((await f.get("/api/games/running")).status, 200); // the join screen asks first, which makes the root game's record
  const dm = await f.screen("dm", "Test DM");
  assert.equal(dm.hello.game.id, "main");
  assert.match(dm.hello.game.joinCode, /^[A-HJ-NP-Z2-9]{6}$/);
  const player = await f.screen("player", "Player One");
  assert.equal(player.hello.game.id, "main");
  assert.equal(player.hello.game.joinCode, undefined);
  assert.equal(player.hello.game.mode, "play");
});

test("the wizard offers only the switches that do something, and sends those", () => {
  const CampaignManifest = require("../engine/campaign-manifest.js");
  const enforced = new Set([...Object.values(CampaignManifest.FEATURE_ACTIONS), "campaignClock"]);
  assert.deepEqual(Dashboard.FEATURES.map(f => f[0]).sort(), [...enforced].sort());
  assert.deepEqual(Object.keys(Dashboard.wizardRequest({ title: "A", features: {} }).features).sort(), [...enforced].sort());
});

test("a wrong DM passphrase is asked for again in words and not kept; cancelling stops asking", async () => {
  const page = fs.readFileSync(path.join(__dirname, "..", "client", "dashboard.js"), "utf8"), at = page.indexOf("  async function withPassphrase(");
  const kept = {}, asked = [], typed = ["worng", "right", null];
  const withPassphrase = require("node:vm").runInNewContext(page.slice(at, page.indexOf("  // A request that needs a game's DM key", at)) + "\nwithPassphrase", {
    sessionStorage: { setItem(k, v) { kept[k] = v; }, removeItem(k) { delete kept[k]; } }, ask: async q => { asked.push(q.intro); return typed.shift(); } });
  const lib = async () => kept["dvtt-dm-key"] === "right" ? { ok: true } : { ok: false, code: "DM_REQUIRED" };
  assert.deepEqual(await withPassphrase(lib), { ok: true });
  assert.deepEqual(asked, ["This server asks for the DM passphrase.", "That is not this server's DM passphrase. Try again."]);
  assert.equal(kept["dvtt-dm-key"], "right");
  kept["dvtt-dm-key"] = "old"; // the server has a new phrase, and the DM closes the window
  assert.equal((await withPassphrase(lib)).code, "DM_REQUIRED"); assert.equal(asked.length, 3); assert.deepEqual(kept, {});
});

test("a game just started stands in the list of saved games at once: the list is read again while its key is shown", () => {
  const code = fs.readFileSync(path.join(client, "dashboard.js"), "utf8");
  const entered = code.slice(code.indexOf("function entered("), code.indexOf("async function enterByCode("));
  const shown = entered.slice(entered.indexOf("if (dmKey) {"), entered.indexOf("return;"));
  assert.ok(entered.includes("function entered(") && shown.includes("dashEnter"), "the part that shows a new game's key is found");
  assert.match(shown, /refresh\(\)/, "the saved games are listed again, or the new game is missing until the page is loaded again");
  assert.match(shown, /running = \{ \.\.\.running, \.\.\.now \}/, "what the page knows of the new game (its code, its kind) is kept over the reading");
});

test("Join as DM puts the player's choice away, so that it does not stay above the DM's dashboard", () => {
  const play = app.slice(app.indexOf("const Play = (() => {"), app.indexOf("})();", app.indexOf("const Play = (() => {")));
  assert.match(play, /function close\(\) \{ if \(busy\) return false; if \(!box\.hidden\) \{ say\(""\); show\(""\); \} return true; \}/, "the choice and what it said are put away, but not while a game is being made");
  assert.match(play, /return \{ open, close, /);
  const buttons = app.slice(app.indexOf('document.querySelectorAll("#join .row button[data-role]")'), app.indexOf("// Enter in the name or join code field"));
  assert.match(buttons, /b\.dataset\.role === "dm" && typeof Play === "object" && !Play\.close\(\)\) return;/, "the DM's button closes it first, and waits while a player's game is being made");
  assert.match(buttons, /joinButton\(b\.dataset\.role, false\)/);
});
