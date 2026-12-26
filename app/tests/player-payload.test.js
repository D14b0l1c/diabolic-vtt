// Run from repository root: node --test app/tests/player-payload.test.js
// What a player's screen is sent, and what may be stored as a picture. A running server is asked as a player and as the DM:
// the DM's own NPC and monster sheets, the Devil's Die door table and other people's group chats are not in a player's
// payload at all; a picture address is only ever one the tabletop serves itself; a sheet id cannot be the name of something
// every object has.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const http = require("node:http");
const path = require("node:path");
const vm = require("node:vm");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const Pictures = require("../engine/picture-url.js");
const HeroCues = require("../client/hero-cues.js");
const { actionHeaders } = require("./server-test-kit.js"); // actions carry the sender's connection, as the page sends them

const app = path.join(__dirname, "..");
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
const DM = { "X-Role": "dm", "X-Name": "Test DM" };

// A small campaign: two rooms, one lair with its monster, and a Devil's Die table on which every door leads to that lair.
async function fixture(t, { state, env = {} } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-payload-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data);
  for (const dir of ["Lairs/images", "Monsters/images", "Handouts"]) fs.mkdirSync(path.join(content, dir), { recursive: true });
  for (const name of ["00 Start", "Crypt of Whispers"]) fs.writeFileSync(path.join(content, "Lairs", "images", name + " map.png"), png);
  fs.writeFileSync(path.join(content, "Lairs", "Crypt of Whispers.md"), "# Crypt of Whispers\n");
  fs.writeFileSync(path.join(content, "Monsters", "Gravewight.md"), "---\ntype: \"monster\"\nlair: \"[[Crypt of Whispers]]\"\n---\n# Gravewight\n");
  fs.writeFileSync(path.join(content, "Monsters", "images", "Gravewight token.png"), png);
  fs.writeFileSync(path.join(content, "Handouts", "Monster-List.md"), "## Door roll\n\n| d20 | Lair |\n|---|---|\n" + [...Array(20)].map((_, i) => `| ${i + 1} | [[Crypt of Whispers]] |`).join("\n") + "\n");
  if (state) fs.writeFileSync(path.join(data, "state.json"), JSON.stringify(state));
  const child = spawn(process.execPath, [path.join(app, "server.js")], {
    env: { ...process.env, PORT: "0", DATA_DIR: data, CONTENT_DIR: content, BOOKS_DIR: path.join(root, "books"), ...env }, stdio: ["ignore", "pipe", "pipe"] });
  let output = "", base = "";
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("Server startup timeout: " + output)), 10000);
    child.stderr.on("data", b => { output += b; });
    child.stdout.on("data", b => { output += b; const m = output.match(/ on :(\d+) \(content /); if (m) { clearTimeout(timer); base = "http://127.0.0.1:" + m[1]; resolve(); } });
    child.once("error", e => { clearTimeout(timer); reject(e); });
    child.once("exit", () => { clearTimeout(timer); reject(Error("Server exited: " + output)); });
  });
  const streams = [];
  t.after(async () => {
    for (const s of streams) s.destroy();
    if (child.exitCode === null && child.signalCode === null) { const done = once(child, "exit"); child.kill(); await done; }
    fs.rmSync(root, { recursive: true, force: true });
  });
  const f = { base, data };
  f.action = async (a, who = "Test DM", role = "dm") => { const r = await fetch(base + "/api/action", { method: "POST", headers: await actionHeaders(base, role, who), body: JSON.stringify({ who, role, ...a }) }); return [r.status, await r.text()]; };
  f.dm = async a => { const [status, text] = await f.action(a); assert.ok(status === 204 || status === 200, a.type + ": " + status + " " + text); };
  f.as = async (who, a) => { const [status, text] = await f.action(a, who, "player"); assert.ok(status === 204 || status === 200, a.type + ": " + status + " " + text); };
  // A screen that stays connected: every message it is sent, as text and parsed. raw is the exact bytes of the stream.
  f.screen = (role, name) => new Promise((resolve, reject) => {
    const s = { raw: "", messages: [] };
    let rest = "";
    const req = http.get(base + "/api/events?role=" + role + "&name=" + encodeURIComponent(name), res => {
      res.setEncoding("utf8");
      res.on("data", chunk => {
        s.raw += chunk; rest += chunk;
        for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
          const line = rest.slice(0, i); if (!line.startsWith("data: ")) continue;
          const m = JSON.parse(line.slice(6)); if (m.type !== "ping") s.messages.push(m);
          if (m.type === "hello") resolve(s);
        }
      });
      res.on("error", () => {});
    });
    req.on("error", reject); streams.push(req);
    s.last = type => s.messages.filter(m => m.type === type).at(-1);
    s.state = () => (s.last("state") || s.last("hello")).state;
    // the newest message of a kind that arrives after now
    s.next = async type => { const n = s.messages.length; for (let i = 0; i < 200; i++) { const m = s.messages.slice(n).find(m => m.type === type); if (m) return m; await new Promise(r => setTimeout(r, 15)); } assert.fail("no " + type + " message arrived"); };
  });
  // one look: connect, take the first message, leave
  f.hello = async (role, name) => {
    const ac = new AbortController(), r = await fetch(base + "/api/events?role=" + role + "&name=" + encodeURIComponent(name), { signal: ac.signal });
    const reader = r.body.getReader(); let text = "";
    while (!text.includes("\n\n")) { const { value, done } = await reader.read(); if (done) break; text += Buffer.from(value).toString("utf8"); }
    ac.abort();
    const raw = text.slice(text.indexOf("data: ") + 6, text.indexOf("\n\n"));
    return { raw, ...JSON.parse(raw) };
  };
  return f;
}
const sheet = (id, name, extra) => ({ id, name, cls: "Fighter", level: 3, hp: 20, hpMax: 20, ac: 14, ...extra });

// ---------- pictures ----------
const GOOD = ["/content/Monsters/images/Gravewight%20token.png", "/content/Monsters/images/Frankenstein's%20Monster%20token.png", "/content/NPCs/images/Old%20(mad)%20Butler%20token.webp",
  "/uploads/a1b2c3-Tester.png", "/uploads/a1b2c3-My%20hero.jpg", "/uploads/abc123-x.GIF", "/map-uploads/0123456789abcdef01234567-Cellar.jpg", "/minion.svg", "/letter/A-120.svg", "/letter/_-7.svg"];
const BAD = ["x\" onerror=\"alert(1)", "/uploads/a.png\" onerror=\"alert(1)", "/uploads/a.png\"><script>alert(1)</script>", "/content/a.png' onload='x", "javascript:alert(1)", "data:image/svg+xml,<svg onload=alert(1)>",
  "https://evil.example/a.png", "//evil.example/a.png", "/uploads//evil.example/a.png", "/uploads/../state.json", "/uploads/..%2fstate.json", "/content/../../data/state.png", "/uploads/a b.png", "/uploads/a.png?x=<script>",
  "/uploads/a.svg", "/uploads/a.html", "/content/note.md", "/api/action", "/letter/<b>.svg", "/letter/A-120.svg\"", "/uploads/a%.png", "/uploads/a%00.png", "/uploads/a\\b.png", "uploads/a.png", " /uploads/a.png",
  "/uploads/" + "a".repeat(300) + ".png", "", null, undefined, 7, true, {}, ["/uploads/a.png"]];

test("a picture address is one the tabletop serves itself, or it is not a picture", () => {
  for (const url of GOOD) assert.equal(Pictures.pictureUrl(url), url, url);
  for (const url of BAD) assert.equal(Pictures.pictureUrl(url), "", JSON.stringify(url));
  assert.match(Pictures.letterUrl("Brute"), /^\/letter\/B-\d{1,3}\.svg$/);
  assert.equal(Pictures.pictureUrl(Pictures.letterUrl("<img>")), Pictures.letterUrl("<img>"), "a lettered token is always a good address");
});

test("the server stores no token picture and no sheet picture that is not its own; good ones are kept as they are", async t => {
  const f = await fixture(t);
  const tokens = async () => (await f.hello("dm", "Test DM")).state.tokens;
  // from a player: kept, but for a campaign picture the players may not load yet (a monster's or an NPC's not shown on a
  // board), which a token would reveal: that one becomes a lettered token
  const kept = url => url.startsWith("/content/Monsters/") || url.startsWith("/content/NPCs/") ? Pictures.letterUrl("Good") : url;
  for (const url of GOOD) await f.as("Player one", { type: "add", url, name: "Good", kind: "player" });
  assert.deepEqual((await tokens()).map(x => x.url), GOOD.map(kept));
  assert.equal(GOOD.filter(url => kept(url) !== url).length, 3);
  for (const x of await tokens()) await f.dm({ type: "remove", id: x.id });
  // from the DM: every one of them as it is
  for (const url of GOOD) await f.dm({ type: "add", url, name: "Good", kind: "player" });
  assert.deepEqual((await tokens()).map(x => x.url), GOOD);
  for (const x of await tokens()) await f.dm({ type: "remove", id: x.id });
  const sendable = BAD.filter(u => u !== undefined);
  for (const url of sendable) await f.as("Player one", { type: "add", url, name: "Mallory", kind: "player" });
  const stored = await tokens();
  assert.equal(stored.length, sendable.length);
  for (const x of stored) assert.equal(x.url, Pictures.letterUrl("Mallory"), "stored " + x.url);
  // nothing of it reaches another screen
  const raw = (await f.hello("player", "Player two")).raw;
  for (const bit of ["onerror", "javascript:", "evil.example", "<script", "onload"]) assert.ok(!raw.includes(bit), bit);

  // a sheet's picture: the whole sheet, and one field of it
  await f.as("Player one", { type: "sheet", sheet: sheet("hero-001", "Pictured", { token: GOOD[3] }) });
  const hero = async () => (await f.hello("dm", "Test DM")).state.sheets.find(s => s.id === "hero-001");
  assert.equal((await hero()).token, GOOD[3]);
  assert.equal((await tokens()).find(x => x.sheetId === "hero-001").url, GOOD[3], "the hero's token shows it");
  for (const url of sendable.filter(u => typeof u === "string" && u)) {
    await f.as("Player one", { type: "sheetPatch", id: "hero-001", patch: { token: GOOD[0] } });
    await f.as("Player one", { type: "sheetPatch", id: "hero-001", patch: { token: url } });
    assert.equal((await hero()).token, "", "patch " + url);
    assert.equal((await tokens()).find(x => x.sheetId === "hero-001").url, Pictures.letterUrl("Pictured"));
    await f.as("Player one", { type: "sheet", sheet: sheet("hero-001", "Pictured", { token: url }) });
    assert.equal((await hero()).token, "", "sheet " + url);
  }
  await f.as("Player one", { type: "sheetPatch", id: "hero-001", patch: { token: GOOD[4] } });
  assert.equal((await hero()).token, GOOD[4]);
  // the DM placing an NPC sheet: the token takes the sheet's picture, whatever the request says
  await f.dm({ type: "sheet", sheet: sheet("npc-0001", "Butler", { role: "npc", token: GOOD[2] }) });
  await f.dm({ type: "add", url: "javascript:alert(1)", name: "x", kind: "npc", sheetId: "npc-0001" });
  assert.equal((await tokens()).find(x => x.sheetId === "npc-0001").url, GOOD[2]);
});

test("a saved game from before: bad picture addresses are replaced when it is loaded, good tokens are untouched", async t => {
  const good = GOOD.map((url, i) => ({ id: "good-" + i, url, name: "Good " + i, kind: "player", map: "/content/Lairs/images/00%20Start%20map.png", x: 0.5, y: 0.5, size: 1, hidden: false, conds: [] }));
  const bad = [BAD[0], BAD[2], BAD[4], BAD[6]].map((url, i) => ({ ...good[0], id: "bad-" + i, url, name: "Old " + i }));
  const f = await fixture(t, { state: { tokens: [...good, ...bad], sheets: [sheet("hero-001", "Kept", { token: GOOD[3], owner: "Player one" }), sheet("hero-002", "Cleared", { token: BAD[1], owner: "Player one" })] } });
  const state = (await f.hello("dm", "Test DM")).state;
  assert.deepEqual(state.tokens.filter(x => x.id.startsWith("good-")), good, "exactly as saved");
  for (const x of state.tokens.filter(x => x.id.startsWith("bad-"))) assert.equal(x.url, Pictures.letterUrl(x.name));
  assert.equal(state.sheets.find(s => s.id === "hero-001").token, GOOD[3]);
  assert.equal(state.sheets.find(s => s.id === "hero-002").token, "");
});

// The page's own drawing code, run with a stand-in for the document that records everything written as HTML.
test("the map draws a token's picture and name as properties, never as HTML", () => {
  const source = fs.readFileSync(path.join(app, "client", "app.js"), "utf8").replace(/\r/g, "");
  const html = [], made = [];
  const node = tag => {
    const el = { tag, children: [], style: {}, dataset: {}, className: "", append(...kids) { el.children.push(...kids); }, appendChild(kid) { el.children.push(kid); return kid; },
      querySelector: () => node("span") };
    let inner = "";
    Object.defineProperty(el, "innerHTML", { get: () => inner, set(v) { inner = String(v); html.push(inner); } });
    made.push(el); return el;
  };
  const box = node("div"), evil = "/uploads/a.png\" onerror=\"alert(1)", evilName = "<img src=x onerror=alert(2)>";
  const state = { tokens: [{ id: "t1", map: "/hall", url: evil, name: evilName, x: 0.5, y: 0.5, size: 1, conds: [] }, { id: "t2", map: "/hall", url: "/uploads/ok.png", name: "Fine", sheetId: "npc-1", x: 0.2, y: 0.2, size: 1 },
    { id: "t3", map: "/hall", url: "/minion.svg", name: "Brute", sheetId: "mon-1", x: 0.3, y: 0.3, size: 1 }, { id: "t4", map: "/hall", url: "/letter/H-1.svg", name: "Hero", sheetId: "hero-1", x: 0.4, y: 0.4, size: 1 }],
    sheets: [{ id: "npc-1", name: "Fine", role: "npc", limited: true, hp: 5, hpMax: 10 }, { id: "mon-1", name: "Brute", role: "monster", limited: true, down: true }, { id: "hero-1", name: "Hero", hp: 7, hpMax: 10 }], init: {} };
  const opened = [];
  const render = vm.runInNewContext("let sel = null;\n" + source.slice(source.indexOf("function renderTokens()"), source.indexOf("const ownToken =")) + "\nrenderTokens", {
    $: () => box, document: { createElement: node }, state, viewMap: () => "/hall", isDM: () => false, HeroCues, drawGrid() {}, renderTokCard() {}, canMove: () => true,
    W: () => 1000, Hh: () => 1000, cell: () => 50, tokenBadges: (conds, down) => (down ? ["Down"] : []), dragToken() {}, tokenMenu() {}, openSheet: id => opened.push(id),
  });
  render();
  const drawn = box.children;
  assert.equal(drawn.length, 4);
  for (const text of html) { assert.ok(!text.includes("onerror"), text); assert.ok(!text.includes(evil), text); assert.ok(!text.includes(evilName), text); }
  const [pic, label] = drawn[0].children;
  assert.equal(pic.tag, "img"); assert.equal(pic.src, evil, "the address is only ever the src property");
  assert.equal(label.textContent, evilName, "the name is only ever text");
  // a sheet the players have in part: a health bar when hit points came along, a Down badge from the flag, and it cannot be opened
  const bars = el => el.children.filter(c => c.className === "tbar").length;
  assert.equal(bars(drawn[1]), 1); assert.equal(drawn[1].ondblclick, undefined);
  assert.equal(bars(drawn[2]), 0); assert.equal(drawn[2].ondblclick, undefined);
  assert.match(drawn[2].className, / down/);
  assert.ok(drawn[2].children.some(c => c.className === "conds" && c.textContent === "Down"));
  assert.equal(bars(drawn[3]), 1); drawn[3].ondblclick(); assert.deepEqual(opened, ["hero-1"]);
});

// ---------- what a player is sent ----------
test("a player is sent the heroes and their companions; the DM's NPC and monster sheets only as far as a shown token needs", async t => {
  const f = await fixture(t);
  await f.dm({ type: "sheet", owner: "Player one", sheet: sheet("hero-001", "Brave Hero", { notes: "hero notes are everybody's" }) });
  await f.dm({ type: "sheet", sheet: sheet("pet-0001", "Loyal Wolf", { role: "npc", companionOf: "hero-001", notes: "bites" }) });
  await f.dm({ type: "sheet", sheet: sheet("mon-0001", "Secret Brute", { role: "monster", hp: 77, hpMax: 91, ac: 19, notes: "weak to silver", features: "Ambusher", attacks: [{ name: "Maul of Doom", hit: 9, dmg: "3d8+5" }] }) });
  await f.dm({ type: "sheet", sheet: sheet("npc-0001", "Hidden Butler", { role: "npc", hp: 33, hpMax: 44, notes: "is the murderer" }) });
  await f.dm({ type: "sheet", sheet: sheet("npc-0002", "Unplaced Cook", { role: "npc", notes: "knows the cellar key" }) });
  await f.dm({ type: "sheet", sheet: sheet("mon-0002", "Lurking Horror", { role: "monster", hp: 66, hpMax: 66, notes: "waits under the stairs" }) });
  await f.dm({ type: "add", name: "x", kind: "monster", sheetId: "mon-0001", hidden: true });
  await f.dm({ type: "add", name: "x", kind: "npc", sheetId: "npc-0001", hidden: true });
  await f.dm({ type: "add", name: "x", kind: "monster", sheetId: "mon-0002", hidden: true });
  const SECRETS = ["Secret Brute", "weak to silver", "Ambusher", "Maul of Doom", "Hidden Butler", "is the murderer", "Unplaced Cook", "knows the cellar key", "Lurking Horror", "waits under the stairs"];

  const player = await f.screen("player", "Player one"), dm = await f.screen("dm", "Test DM");
  for (const secret of SECRETS) { assert.ok(!player.raw.includes(secret), "a player was sent: " + secret); assert.ok(dm.raw.includes(secret), "the DM has: " + secret); }
  assert.deepEqual(player.state().sheets.map(s => s.id), ["hero-001", "pet-0001"]);
  assert.equal(player.state().sheets[0].notes, "hero notes are everybody's");
  assert.equal(player.state().sheets[1].notes, "bites", "a companion is its hero's player's to run");
  assert.deepEqual(dm.state().sheets.map(s => s.id), ["hero-001", "pet-0001", "mon-0001", "npc-0001", "npc-0002", "mon-0002"]);

  // the DM shows the butler and the brute: the players get the token and what it draws, not the sheet
  const tok = id => dm.state().tokens.find(x => x.sheetId === id).id;
  let update = player.next("state");
  await f.dm({ type: "update", id: tok("npc-0001"), hidden: false });
  await update; update = player.next("state");
  await f.dm({ type: "update", id: tok("mon-0001"), hidden: false });
  await update;
  const seen = player.state().sheets;
  assert.deepEqual(seen.find(s => s.id === "npc-0001"), { id: "npc-0001", name: "Hidden Butler", role: "npc", limited: true, hp: 33, hpMax: 44 });
  assert.deepEqual(seen.find(s => s.id === "mon-0001"), { id: "mon-0001", name: "Secret Brute", role: "monster", limited: true, hp: 77, hpMax: 91 }, "of a monster's numbers only its hit points are sent");
  assert.deepEqual(seen.map(s => s.id), ["hero-001", "pet-0001", "mon-0001", "npc-0001"]);
  for (const secret of ["weak to silver", "Ambusher", "Maul of Doom", "is the murderer", "Unplaced Cook", "knows the cellar key", "Lurking Horror", "waits under the stairs", "\"ac\":19"])
    assert.ok(!player.raw.includes(secret), "a player was sent: " + secret);
  // down: a flag, as for the campaign's monsters
  update = player.next("state");
  await f.dm({ type: "sheetHp", id: "mon-0001", mode: "damage", amount: 500 });
  await update;
  assert.deepEqual(player.state().sheets.find(s => s.id === "mon-0001"), { id: "mon-0001", name: "Secret Brute", role: "monster", limited: true, hp: 0, hpMax: 91, down: true });
  assert.equal(HeroCues.isDown(player.state().tokens.find(x => x.sheetId === "mon-0001"), player.state().sheets.find(s => s.id === "mon-0001")), true);
  // hidden again: gone again
  update = player.next("state");
  await f.dm({ type: "update", id: tok("npc-0001"), hidden: true });
  await update;
  assert.ok(!player.state().sheets.some(s => s.id === "npc-0001"));
  // a late joiner gets the same view
  assert.deepEqual((await f.hello("player", "Player nine")).state.sheets, player.state().sheets);
  // what the player screens use still works on that view: the party, a hero's companions
  const Roles = require("../client/sheet-roles.js");
  assert.deepEqual(Roles.heroes(player.state().sheets).map(s => s.name), ["Brave Hero"]);
  assert.deepEqual(Roles.companions(player.state().sheets[0], player.state().sheets).map(s => s.name), ["Loyal Wolf"]);
  assert.equal(Roles.partyLevel(player.state().sheets), 3);
});

test("the Devil's Die door table is the DM's: not in a player's catalog, however it is sent", async t => {
  const f = await fixture(t);
  await f.dm({ type: "sheet", owner: "Player one", sheet: sheet("hero-001", "Brave Hero") });
  const player = await f.screen("player", "Player one"), dm = await f.screen("dm", "Test DM");
  const doors = dm.last("hello").catalog.doors;
  assert.equal(doors.length, 20);
  assert.deepEqual(doors[0], { n: 1, lair: "Crypt of Whispers", monster: "Gravewight", map: "/content/Lairs/images/Crypt%20of%20Whispers%20map.png" });
  const noDoors = cat => { assert.equal(Object.hasOwn(cat, "doors"), false); assert.ok(!JSON.stringify(cat).includes("\"monster\":\"Gravewight\"")); assert.ok(cat.maps.length >= 1 && cat.title, "the rest of the catalog is there");
    assert.ok(!JSON.stringify(cat).includes("Crypt of Whispers"), "nor the lair the die has not rolled yet"); };
  noDoors(player.last("hello").catalog);
  assert.ok(!player.raw.includes("\"doors\""));
  // the join screen's request, with no role; a request that only claims to be the DM; the connected DM
  noDoors(await (await fetch(f.base + "/api/catalog")).json());
  noDoors(await (await fetch(f.base + "/api/catalog", { headers: { "X-Role": "dm", "X-Name": "Somebody else" } })).json());
  noDoors(await (await fetch(f.base + "/api/catalog?role=dm")).json());
  assert.equal((await (await fetch(f.base + "/api/catalog", { headers: DM })).json()).doors.length, 20);
  // a catalog sent to everyone because it changed (a token picture was uploaded)
  const [toPlayer, toDm] = [player.next("catalog"), dm.next("catalog")];
  assert.equal((await fetch(f.base + "/api/upload", { method: "POST", headers: { "Content-Type": "image/png", "X-Name": "Tester" }, body: png })).status, 200);
  noDoors((await toPlayer).catalog);
  assert.equal((await toDm).catalog.doors.length, 20);
  assert.ok((await toPlayer).catalog.tokens.some(x => /Tester\.png$/.test(x.url)), "and the player's catalog is up to date");
  // an uploaded map: the same
  const [mapPlayer, mapDm] = [player.next("catalog"), dm.next("catalog")];
  assert.equal((await fetch(f.base + "/api/map-upload", { method: "POST", headers: { ...DM, "X-Map-Name": "Cellar" }, body: png })).status, 200);
  noDoors((await mapPlayer).catalog); assert.equal((await mapDm).catalog.doors.length, 20);
  assert.equal((await mapPlayer).catalog.maps.length, 2, "the start room and the uploaded map; the lair is not revealed");
  // the die still rolls from the table, and the players are told the door and the lair, never the monster
  const rolled = player.next("state"), rolledDm = dm.next("state"), revealed = player.next("catalog");
  await f.dm({ type: "expedition" });
  const ex = (await rolled).state.expedition;
  assert.ok((await revealed).catalog.maps.some(m => m.title === "Crypt of Whispers"), "a rolled lair is revealed: its room is in the player's catalog");
  assert.equal(ex.groups[0].lair, "Crypt of Whispers"); assert.deepEqual(ex.groups[0].heroes, ["hero-001"]);
  assert.ok(!JSON.stringify(ex).includes("Gravewight"));
  assert.equal((await rolledDm).state.expedition.dest[0].monster, "Gravewight");
  assert.ok(!player.raw.includes("\"doors\""));
});

test("a private group chat is sent to its members only: its name, its members and its messages", async t => {
  const f = await fixture(t);
  const one = await f.screen("player", "Player one"), two = await f.screen("player", "Player two"), three = await f.screen("player", "Player three"), dm = await f.screen("dm", "Test DM");
  const told = [one.next("state"), two.next("state"), three.next("state"), dm.next("state")];
  await f.as("Player one", { type: "group", name: "Schemers United", members: ["Player two"] });
  await Promise.all(told);
  const id = one.state().groups[0].id;
  assert.deepEqual(one.state().groups, [{ id, name: "Schemers United", members: ["Player one", "Player two"] }]);
  assert.deepEqual(two.state().groups, one.state().groups);
  assert.deepEqual(three.state().groups, []); assert.deepEqual(dm.state().groups, [], "the DM is not in it either");
  const said = two.next("chat");
  await f.as("Player one", { type: "chat", text: "the plan is afoot", channel: "group:" + id });
  assert.equal((await said).entry.text, "the plan is afoot");
  await f.as("Player three", { type: "chat", text: "public hello" });
  await three.next("chat").catch(() => {}); // already arrived or arriving: either way the stream is settled below
  await new Promise(r => setTimeout(r, 100));
  for (const s of [three, dm]) for (const bit of ["Schemers United", "the plan is afoot", id]) assert.ok(!s.raw.includes(bit), "sent to a non-member: " + bit);
  assert.ok(one.raw.includes("the plan is afoot") && two.raw.includes("Schemers United"));
  // somebody who joins later, and a member who comes back
  const late = await f.hello("player", "Player four");
  assert.deepEqual(late.state.groups, []); assert.ok(!late.raw.includes("Schemers United"));
  assert.deepEqual((await f.hello("player", "Player two")).state.groups.map(g => g.name), ["Schemers United"]);
  // a group the DM is in is the DM's too
  const dmTold = dm.next("state"), threeTold = three.next("state"), oneTold = one.next("state");
  await f.dm({ type: "group", name: "Table talk", members: ["Player three"] });
  assert.deepEqual((await dmTold).state.groups.map(g => g.name), ["Table talk"]);
  assert.deepEqual((await threeTold).state.groups.map(g => g.name), ["Table talk"]);
  assert.deepEqual((await oneTold).state.groups.map(g => g.name), ["Schemers United"]);
});

// ---------- sheet ids ----------
test("a sheet id that is the name of something every object has is not taken, and group numbers stay numbers", async t => {
  const f = await fixture(t);
  const NAMES = ["constructor", "__proto__", "toString", "valueOf", "hasOwnProperty", "isPrototypeOf", "__defineGetter__", "toLocaleString"];
  for (const id of NAMES) await f.as("Player one", { type: "sheet", sheet: sheet(id, "Hero " + id) });
  await f.as("Player one", { type: "sheet", sheet: sheet("hero-001", "Plain Hero") });
  let state = (await f.hello("dm", "Test DM")).state;
  assert.equal(state.sheets.length, NAMES.length + 1);
  for (const s of state.sheets.slice(0, -1)) { assert.match(s.id, /^[a-f0-9]{16}$/, s.name); assert.ok(!NAMES.includes(s.id)); }
  assert.equal(state.sheets.at(-1).id, "hero-001");
  assert.deepEqual(Object.values(state.teams), state.sheets.map(() => 1));
  assert.deepEqual(Object.keys(state.teams).sort(), state.sheets.map(s => s.id).sort());
  await f.dm({ type: "team", id: "hero-001", group: 3 });
  await f.dm({ type: "expedition" });
  state = (await f.hello("dm", "Test DM")).state;
  assert.deepEqual(state.expedition.groups.map(g => [g.g, g.heroes.length]), [[1, NAMES.length], [3, 1]]);
});

test("a hero saved long ago under such an id still has a plain group number and the Devil's Die still rolls", async t => {
  const old = { sheets: [sheet("constructor", "Old Hero", { owner: "Player one" }), sheet("toString", "Other Old Hero", { owner: "Player two" }), sheet("hero-001", "Plain Hero", { owner: "Player one" })], teams: { "hero-001": 2 } };
  const f = await fixture(t, { state: old });
  const view = (await f.hello("player", "Player one")).state;
  assert.deepEqual(view.teams, { constructor: 1, toString: 1, "hero-001": 2 });
  assert.equal(Object.hasOwn(view.teams, "constructor"), true);
  await f.dm({ type: "expedition" });
  const state = (await f.hello("dm", "Test DM")).state;
  assert.deepEqual(state.expedition.groups.map(g => [g.g, g.heroes]), [[1, ["constructor", "toString"]], [2, ["hero-001"]]]);
  for (const g of state.expedition.groups) assert.ok(Number.isInteger(g.d20) && Number.isInteger(g.g));
  const chat = state.chat.map(e => e.text || "").join("\n");
  assert.match(chat, /Group 1 → door \d+, Group 2 → door \d+/);
  assert.ok(!/undefined|function|\[object/.test(chat), chat);
});

// ---------- the player's Campaign block ----------
// The Storyline note's clue table as the campaign writes it: the bold words of "Clue discovered" are the title, "What it
// reveals" is the DM's. A row without bold words has no title of its own.
const STORYLINE = "# Storyline\n\n### Alistair clues (one per milestone)\n| Milestone | Clue discovered | What it reveals |\n|---|---|---|\n" +
  "| 1st | A **family portrait** with a brass plate: *The Drevans*. | SECRET-REVEAL-ONE |\n| 2nd | A **diary page**: \"SECRET-QUOTE-TWO\" | SECRET-REVEAL-TWO |\n" +
  "| 3rd | A **contract signed in blood** | SECRET-REVEAL-THREE |\n| 4th | dying words, no title here | SECRET-REVEAL-FOUR |\n| 5th | A **note tucked into the clock** | SECRET-REVEAL-FIVE |\n\n### Clue delivery (DM only)\n| 9 | **not a clue** | x |\n";

test("a player's campaign: the round, the Essence count and the titles of revealed clues only; never trust, which Essences or an unrevealed clue", async t => {
  const f = await fixture(t);
  fs.mkdirSync(path.join(f.data, "..", "content", "Story & Rules"), { recursive: true });
  fs.writeFileSync(path.join(f.data, "..", "content", "Story & Rules", "Storyline.md"), STORYLINE);
  await f.dm({ type: "sheet", owner: "Player one", sheet: sheet("hero-001", "Brave Hero") });
  const player = await f.screen("player", "Player one"), dm = await f.screen("dm", "Test DM");
  assert.deepEqual(player.state().campaign, { round: 0, essenceCount: 0, revealedClues: [] });
  // the DM bottles two Essences, reveals clues 2 and 4, sets a secret trust and moves the clock: the block follows the update
  const next = player.next("state");
  await f.dm({ type: "campaign", essences: ["Essence of Secret Dread", "Essence of Hidden Rot"], clues: [false, true, false, true, false], trust: 7, round: 3 });
  const c = (await next).state.campaign;
  assert.deepEqual(c, { round: 3, essenceCount: 2, revealedClues: [{ n: 2, title: "Diary page" }, { n: 4, title: "Clue 4" }] });
  const dmCampaign = dm.state().campaign;
  assert.equal(dmCampaign.trust, 7); assert.deepEqual(dmCampaign.clues, [false, true, false, true, false]);
  // nothing else of the clue table, the tracker or the die reaches the player's screen, in any message
  for (const bit of ["SECRET-", "family portrait", "Family portrait", "contract signed", "note tucked", "not a clue", "Secret Dread", "Hidden Rot", "\"trust\"", "essenceHigh", "lockL", "\"clues\"", "\"doors\""])
    assert.ok(!player.raw.includes(bit), bit);
  // a newly revealed clue arrives with its title; a clue taken back is gone again
  const more = player.next("state");
  await f.dm({ type: "campaign", clues: [true, false, false, true, true] });
  assert.deepEqual((await more).state.campaign.revealedClues, [{ n: 1, title: "Family portrait" }, { n: 4, title: "Clue 4" }, { n: 5, title: "Note tucked into the clock" }]);
  assert.ok(!player.raw.includes("SECRET-") && !player.raw.includes("Contract signed"));
  // a player cannot change the campaign
  assert.equal((await f.action({ type: "campaign", clues: [true, true, true, true, true], round: 9 }, "Player one", "player"))[0], 403); // a player is refused
  const after = (await f.hello("player", "Player one")).state.campaign;
  assert.equal(after.round, 3); assert.equal(after.revealedClues.length, 3);
});

test("without a Storyline note a revealed clue is only numbered", async t => {
  const f = await fixture(t);
  await f.dm({ type: "campaign", clues: [true, false, true, false, false], essences: ["Essence of A"] });
  const raw = (await f.hello("player", "Player one")).raw, c = JSON.parse(raw).state.campaign;
  assert.deepEqual(c, { round: 0, essenceCount: 1, revealedClues: [{ n: 1, title: "Clue 1" }, { n: 3, title: "Clue 3" }] });
});

// Active effects (server.js effectsView) on a server whose hall has vision on: Hero A (Player One) on the left of a closed
// door, Hero B (Player Two) on the right, so neither sees the other's side until the door opens.
test("active effects: public names on the tokens a player sees, the owner's whole effects, and never a secret one or one on a hidden token", async t => {
  const Dark = require("./darkness-kit.js");
  const f = await Dark.fixture(t);
  await f.dm({ type: "add", name: "Ghoul", kind: "monster", map: Dark.HALL, x: 0.3, y: 0.525, hpMax: 22, url: "" });
  await f.sync(f.watcher);
  const { one, two } = await f.players();
  const put = (name, effect, extra = {}) => f.dm({ type: "effectApply", tokenId: f.token(name).id, effect, ...extra });
  await put("Hero A", { id: "bless", name: "Bless", duration: { kind: "rounds", rounds: 10 }, operations: [{ kind: "add", stat: "attack", value: 1 }] }, { sourceId: f.token("Hero B").id });
  await put("Hero A", { id: "hex", name: "Hexed", operations: [{ kind: "add", stat: "abilityChecks", value: -1 }] }, { secret: true });
  await put("Ghoul", { id: "mark", name: "Marked", operations: [{ kind: "add", stat: "ac", value: -2 }] });
  await put("Hero B", { id: "shroud", name: "Shroud", operations: [{ kind: "add", stat: "ac", value: 1 }] }, { secret: true });
  await f.sync(one, two, f.watcher);
  const A = f.token("Hero A").id, G = f.token("Ghoul").id;
  // Player One: the whole of Bless on their own hero, but not its source (Hero B is out of sight); names on what they see
  const mine = one.state().effects;
  assert.deepEqual(mine.onTokens, { [A]: ["Bless"], [G]: ["Marked"] });
  assert.deepEqual(mine.active.map(e => [e.name, e.duration, e.roundsLeft, e.does, "source" in e]), [["Bless", "10 rounds", 10, ["+1 to attack rolls"], false]]);
  // Player Two sees nothing on the other side of the door, and not their own hero's secret effect
  assert.equal(two.state().effects, undefined);
  for (const name of ["Hexed", "Shroud"]) assert.doesNotMatch(one.raw + two.raw, new RegExp(name), name + " is never sent to a player");
  assert.doesNotMatch(two.raw, /Bless|Marked/, "nor what is out of sight, in the state or in chat");
  // the door opens: Player Two now sees the names, and only the names
  await f.config({ type: "save", url: Dark.HALL, configuration: Dark.room("open") });
  await Dark.until("Player Two sees the left side", () => two.state().effects && two.state().effects.onTokens[A]);
  assert.deepEqual(two.state().effects, { onTokens: { [A]: ["Bless"], [G]: ["Marked"] } });
  // Hero B is in sight now: Player One is told Bless's source
  await Dark.until("the source is known", () => one.state().effects.active[0].source === "Hero B");
  // the door closes: the marks go again
  await f.config({ type: "save", url: Dark.HALL, configuration: Dark.room("closed") });
  await Dark.until("Player Two no longer sees the left side", () => two.state().effects === undefined);
  // a hidden token's effects go too, also for the player who could see it
  await f.dm({ type: "update", id: G, hidden: true });
  await f.sync(one);
  assert.deepEqual(one.state().effects.onTokens, { [A]: ["Bless"] });
  for (const name of ["Hexed", "Shroud"]) assert.doesNotMatch(one.raw + two.raw, new RegExp(name));
  for (const key of ["operations", "stack", "removeOn", "numbers", "ended", "secret"]) assert.doesNotMatch(JSON.stringify(two.state().effects || {}) + JSON.stringify(one.state().effects), new RegExp('"' + key + '"'), key);
});

// Protected mode (AUTH_MODE=protected): a player's session is sent a player's payload whatever its address asks for, and the
// rules catalog's role=dm is the DM session's, not the address's.
test("protected: a player's session gets a player's payload, never the DM's", async t => {
  const s = await require("./auth-kit.js").game(t);
  const dm = await s.dmLogin(), brin = await s.player(dm, "Brin");
  assert.equal((await s.act(dm, { type: "sheet", sheet: s.sheet("ghoul-001", "Secret Ghoul", { role: "monster" }) }))[0], 204);
  const screen = await s.screen(brin.cookie, "role=dm&name=DM");
  assert.equal(screen.hello.you.dm, false);
  assert.ok(!JSON.stringify(screen.hello).includes("Secret Ghoul"), "the DM's monster sheet is not in a player's payload");
  const dmScreen = await s.screen(dm);
  assert.ok(JSON.stringify(dmScreen.hello).includes("Secret Ghoul"));
  const [, asPlayer] = await s.req("/api/rules-catalog?role=dm", { cookie: brin.cookie });
  const [, asDm] = await s.req("/api/rules-catalog?role=dm", { cookie: dm });
  const [, plain] = await s.req("/api/rules-catalog", { cookie: brin.cookie });
  assert.deepEqual(asPlayer, plain, "role=dm in a player's address changes nothing");
  assert.ok(asDm && asDm.kinds, "the DM's catalog answers");
});

test("a numbered lair not yet revealed is not named to a player's screen in any form: catalog, grid, grid style, tokens", async t => {
  const f = await fixture(t);
  const CRYPT = "/content/Lairs/images/Crypt%20of%20Whispers%20map.png", TOKEN = "/content/Monsters/images/Gravewight%20token.png";
  await f.dm({ type: "sheet", owner: "Player one", sheet: sheet("hero-001", "Brave Hero") });
  // the DM prepares the lair: its grid, its grid colour and a token shown there
  await f.dm({ type: "grid", url: CRYPT, cols: 20 });
  await f.dm({ type: "gridStyle", url: CRYPT, style: { colour: "white", strength: "strong" } });
  await f.dm({ type: "add", map: CRYPT, url: TOKEN, name: "Gravewight", kind: "monster", x: 0.5, y: 0.5, hidden: false });
  const player = await f.screen("player", "Player one"), dm = await f.screen("dm", "Test DM");
  assert.ok(dm.raw.includes(CRYPT), "the DM's screen has the lair");
  assert.ok(!player.raw.includes("Crypt%20of%20Whispers") && !player.raw.includes("Gravewight"), "the player's has nothing of it");
  // a token shown on a board reveals the creature, wherever it stands; the lair's map stays hidden
  assert.equal((await fetch(f.base + TOKEN)).status, 200);
  assert.equal((await fetch(f.base + CRYPT)).status, 404);
  // the DM moves everybody into the lair: it is revealed, and stays revealed after they leave
  const moved = player.next("catalog");
  await f.dm({ type: "map", url: CRYPT });
  assert.ok((await moved).catalog.maps.some(m => m.url === CRYPT));
  const st = await (async () => { for (let i = 0; i < 200; i++) { const s = player.state(); if (s.map === CRYPT && s.grid[CRYPT]) return s; await new Promise(r => setTimeout(r, 15)); } assert.fail("the move did not arrive"); })();
  assert.equal(st.grid[CRYPT], 20); assert.ok(st.gridStyle[CRYPT]); assert.ok(st.tokens.some(x => x.map === CRYPT && x.name === "Gravewight"));
  assert.equal((await fetch(f.base + CRYPT)).status, 200);
  await f.dm({ type: "map", url: "/content/Lairs/images/00%20Start%20map.png" });
  assert.equal((await fetch(f.base + CRYPT)).status, 200, "revealed for the rest of the night");
});
