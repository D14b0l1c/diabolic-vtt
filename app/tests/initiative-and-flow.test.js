// Run from repository root: node --test app/tests/initiative-and-flow.test.js
// Turn order and table flow, asked of a running server: whoever leaves a fight (token removed, sheet deleted, taken out by the
// DM, defeated and cleared, walked into another room) never hands the previous creature a second turn; the Devil's Die and
// the party level-up say plainly when they cannot do what was asked; two guests never end up under one name; and the guided
// builder's save does not undo what somebody else changed on the sheet meanwhile.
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
const C = require("../client/builder-core.js");
const Sync = require("../client/sheet-sync.js");

const app = path.join(__dirname, "..");
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
const HALL = "/content/Lairs/images/00%20Start%20map.png", CRYPT = "/content/Lairs/images/Crypt%20map.png";

async function fixture(t, { state } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-flow-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data);
  for (const dir of ["Lairs/images", "Monsters", "Handouts"]) fs.mkdirSync(path.join(content, dir), { recursive: true });
  for (const name of ["00 Start", "Crypt"]) fs.writeFileSync(path.join(content, "Lairs", "images", name + " map.png"), png);
  fs.writeFileSync(path.join(content, "Monsters", "Gravewight.md"), "---\ntype: \"monster\"\nlair: \"[[Crypt]]\"\n---\n# Gravewight\n");
  fs.writeFileSync(path.join(content, "Handouts", "Monster-List.md"), "| d20 | Lair |\n|---|---|\n" + [...Array(20)].map((_, i) => `| ${i + 1} | [[Crypt]] |`).join("\n") + "\n");
  if (state) fs.writeFileSync(path.join(data, "state.json"), JSON.stringify(state));
  const child = spawn(process.execPath, [path.join(app, "server.js")], { env: { ...process.env, PORT: "0", DATA_DIR: data, CONTENT_DIR: content, BOOKS_DIR: path.join(root, "books") }, stdio: ["ignore", "pipe", "pipe"] });
  let output = "", base = "";
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("Server startup timeout: " + output)), 10000);
    child.stderr.on("data", b => { output += b; });
    child.stdout.on("data", b => { output += b; const m = output.match(/ on :(\d+) \(content /); if (m) { clearTimeout(timer); base = "http://127.0.0.1:" + m[1]; resolve(); } });
    child.once("error", e => { clearTimeout(timer); reject(e); });
    child.once("exit", () => { clearTimeout(timer); reject(Error("Server exited: " + output)); });
  });
  const streams = new Set();
  t.after(async () => {
    for (const s of streams) s.destroy();
    if (child.exitCode === null && child.signalCode === null) { const done = once(child, "exit"); child.kill(); await done; }
    fs.rmSync(root, { recursive: true, force: true });
  });
  const f = { base };
  f.action = async (a, who = "Test DM", role = "dm") => { const r = await fetch(base + "/api/action", { method: "POST", body: JSON.stringify({ who, role, ...a }) }); return [r.status, await r.text()]; };
  f.dm = async a => { const [status, text] = await f.action(a); assert.ok(status === 204 || status === 200, a.type + ": " + status + " " + text); };
  f.as = async (who, a) => { const [status, text] = await f.action(a, who, "player"); assert.ok(status === 204 || status === 200, a.type + ": " + status + " " + text); };
  f.state = async (role = "dm", name = "Test DM") => {
    const ac = new AbortController(), r = await fetch(base + "/api/events?role=" + role + "&name=" + encodeURIComponent(name), { signal: ac.signal });
    const reader = r.body.getReader(); let text = "";
    while (!text.includes("\n\n")) { const { value, done } = await reader.read(); if (done) break; text += Buffer.from(value).toString("utf8"); }
    ac.abort();
    return JSON.parse(text.slice(text.indexOf("data: ") + 6, text.indexOf("\n\n"))).state;
  };
  // a screen that stays connected, as the page's own connection does; query is everything after /api/events?
  f.connect = query => new Promise((resolve, reject) => {
    let rest = "";
    const req = http.get(base + "/api/events?" + query, res => {
      res.setEncoding("utf8");
      res.on("data", chunk => {
        rest += chunk; const i = rest.indexOf("\n\n");
        if (i >= 0 && rest.startsWith("data: ")) { const hello = JSON.parse(rest.slice(6, i)); resolve({ hello, name: hello.you && hello.you.name, close: () => new Promise(r => { streams.delete(req); res.once("close", r); req.destroy(); }) }); }
      });
      res.on("error", () => {});
    });
    req.on("error", reject); streams.add(req);
  });
  f.users = async () => { const s = await f.connect("role=dm&name=Watcher"); await s.close(); return null; };
  // A fight in a room with a known order: the names in turn order, first to last. Returns their token ids.
  f.fight = async (map, names, extra = {}) => {
    for (const name of names) if (!(await f.state()).tokens.some(x => x.name === name && x.map === map)) await f.dm({ type: "add", map, name, kind: "monster", url: "/minion.svg", hpMax: 10, ...extra });
    await f.dm({ type: "initRoll", map });
    const state = await f.state();
    for (const o of state.init[map].order) await f.dm({ type: "initSet", map, id: o.id, value: 50 - names.indexOf(o.name) });
    // typing a value keeps the turn with whoever had it: step back to the first turn of round 1
    for (let i = 0; i < 50; i++) { const it = (await f.state()).init[map]; if (it.turn === 0 && it.round === 1) break; await f.dm({ type: "initPrev", map }); }
    return Object.fromEntries((await f.state()).tokens.filter(x => x.map === map).map(x => [x.name, x.id]));
  };
  // the tracker in words: [names in order], whose turn, which round
  f.tracker = async map => { const it = (await f.state()).init[map]; return it && [it.order.map(o => o.name), it.order.length ? it.order[it.turn].name : null, it.round]; };
  return f;
}
const hero = (id, name, extra) => ({ id, name, cls: "Fighter", level: 1, hp: 10, hpMax: 10, ac: 12, ...extra });

// ---------- initiative: somebody leaves the order ----------
test("a token removed from the map leaves the turn where it belongs: before, at and after the one who is up", async t => {
  const f = await fixture(t);
  const ids = await f.fight(HALL, ["A", "B", "C", "D", "E"]);
  assert.deepEqual(await f.tracker(HALL), [["A", "B", "C", "D", "E"], "A", 1]);
  await f.dm({ type: "initNext", map: HALL }); await f.dm({ type: "initNext", map: HALL });
  assert.deepEqual(await f.tracker(HALL), [["A", "B", "C", "D", "E"], "C", 1]);
  await f.dm({ type: "remove", id: ids.A }); // somebody who already acted
  assert.deepEqual(await f.tracker(HALL), [["B", "C", "D", "E"], "C", 1], "the turn stays with C, not with whoever slid into C's place");
  await f.dm({ type: "remove", id: ids.E }); // somebody still to come
  assert.deepEqual(await f.tracker(HALL), [["B", "C", "D"], "C", 1]);
  await f.dm({ type: "remove", id: ids.C }); // the one who is up
  assert.deepEqual(await f.tracker(HALL), [["B", "D"], "D", 1], "the next in line is up, not B again");
  await f.dm({ type: "remove", id: ids.D }); // the one who is up, and last in the order
  assert.deepEqual(await f.tracker(HALL), [["B"], "B", 2], "after the last comes the first, in a new round");
  await f.dm({ type: "remove", id: ids.B });
  assert.deepEqual(await f.tracker(HALL), [[], null, 2]);
  assert.deepEqual((await f.state()).tokens, []);
});

test("the last in the order leaves on its own turn: the first is up and the round advances, whichever way it leaves", async t => {
  const ways = {
    "the token is removed": (f, ids) => f.dm({ type: "remove", id: ids.Z }),
    "the DM takes the entry out": async (f, ids) => { const it = (await f.state()).init[HALL]; await f.dm({ type: "initRemove", map: HALL, id: it.order.find(o => o.tokenId === ids.Z).id }); },
    "defeated monsters are cleared": async (f, ids) => { await f.dm({ type: "update", id: ids.Z, hp: 0 }); await f.dm({ type: "removeDefeated", map: HALL }); },
  };
  for (const [way, leave] of Object.entries(ways)) {
    const f = await fixture(t);
    const ids = await f.fight(HALL, ["X", "Y", "Z"]);
    await f.dm({ type: "initNext", map: HALL }); await f.dm({ type: "initNext", map: HALL });
    assert.deepEqual(await f.tracker(HALL), [["X", "Y", "Z"], "Z", 1], way);
    await leave(f, ids);
    assert.deepEqual(await f.tracker(HALL), [["X", "Y"], "X", 2], way + ": Y does not get another turn");
    // and from the middle, on its own turn: the next one, same round
    const f2 = await fixture(t), ids2 = await f2.fight(HALL, ["X", "Z", "Y"]);
    await f2.dm({ type: "initNext", map: HALL });
    await leave(f2, ids2);
    assert.deepEqual(await f2.tracker(HALL), [["X", "Y"], "Y", 1], way + " (middle)");
  }
});

test("a deleted sheet takes its token out of the order with the turn in the right place", async t => {
  const f = await fixture(t);
  await f.dm({ type: "sheet", owner: "Player one", sheet: hero("hero-001", "Hero One") });
  await f.dm({ type: "sheet", owner: "Player two", sheet: hero("hero-002", "Hero Two") });
  await f.fight(HALL, ["Ghoul", "Hero One", "Wight", "Hero Two"]);
  await f.dm({ type: "initNext", map: HALL }); await f.dm({ type: "initNext", map: HALL }); await f.dm({ type: "initNext", map: HALL });
  assert.deepEqual(await f.tracker(HALL), [["Ghoul", "Hero One", "Wight", "Hero Two"], "Hero Two", 1]);
  await f.dm({ type: "sheetDelete", id: "hero-001" }); // acted already
  assert.deepEqual(await f.tracker(HALL), [["Ghoul", "Wight", "Hero Two"], "Hero Two", 1], "still Hero Two's turn");
  await f.dm({ type: "sheetDelete", id: "hero-002" }); // up, and last
  assert.deepEqual(await f.tracker(HALL), [["Ghoul", "Wight"], "Ghoul", 2]);
  assert.ok(!(await f.state()).tokens.some(x => x.sheetId));
});

test("a hero sent to another room leaves the old room's fight, and so do the hero's companions", async t => {
  const f = await fixture(t);
  await f.dm({ type: "sheet", owner: "Player one", sheet: hero("hero-001", "Hero One") });
  await f.dm({ type: "sheet", owner: "Player two", sheet: hero("hero-002", "Hero Two") });
  await f.dm({ type: "sheet", sheet: hero("pet-0001", "Wolf", { role: "npc", companionOf: "hero-002" }) });
  await f.dm({ type: "add", map: HALL, sheetId: "pet-0001", kind: "npc", name: "Wolf" });
  await f.fight(HALL, ["Ghoul", "Hero One", "Wolf", "Hero Two"]);
  await f.dm({ type: "initNext", map: HALL }); await f.dm({ type: "initNext", map: HALL }); await f.dm({ type: "initNext", map: HALL });
  assert.deepEqual(await f.tracker(HALL), [["Ghoul", "Hero One", "Wolf", "Hero Two"], "Hero Two", 1]);
  // a fight is already going in the crypt; the hero walks in without being in its order
  await f.dm({ type: "add", map: CRYPT, name: "Wight", kind: "monster", url: "/minion.svg" });
  await f.dm({ type: "initRoll", map: CRYPT });
  await f.dm({ type: "room", id: "hero-002", url: CRYPT });
  let state = await f.state();
  assert.deepEqual(state.tokens.filter(x => x.map === CRYPT).map(x => x.name).sort(), ["Hero Two", "Wight", "Wolf"], "hero and companion are in the crypt");
  assert.deepEqual(await f.tracker(HALL), [["Ghoul", "Hero One"], "Ghoul", 2], "it was Hero Two's turn, last in the order: the first is up, next round");
  assert.deepEqual((await f.tracker(CRYPT))[0], ["Wight"], "the crypt's order is as it was: joining a fight is the player's or the DM's choice");
  // moving within the same room changes nothing in that room's order
  await f.dm({ type: "room", id: "hero-001", url: HALL });
  assert.deepEqual(await f.tracker(HALL), [["Ghoul", "Hero One"], "Ghoul", 2]);
  // the whole party moves: the hall's fight loses its last hero, the monster stays in the order
  await f.dm({ type: "map", url: CRYPT });
  assert.deepEqual(await f.tracker(HALL), [["Ghoul"], "Ghoul", 2]);
  state = await f.state();
  assert.ok(state.sheets.filter(s => !s.role).every(s => s.room === CRYPT));
});

test("while the DM waits for rolls, somebody leaving does not start turns early or skip anybody", async t => {
  const f = await fixture(t);
  await f.dm({ type: "sheet", owner: "Player one", sheet: hero("hero-001", "Hero One") });
  await f.dm({ type: "sheet", owner: "Player two", sheet: hero("hero-002", "Hero Two") });
  for (const name of ["Ghoul", "Wight"]) await f.dm({ type: "add", map: HALL, name, kind: "monster", url: "/minion.svg" });
  await f.dm({ type: "initAsk", map: HALL });
  let it = (await f.state()).init[HALL];
  assert.equal(it.waiting, true);
  await f.dm({ type: "remove", id: (await f.state()).tokens.find(x => x.name === "Ghoul").id });
  it = (await f.state()).init[HALL];
  assert.equal(it.waiting, true); assert.equal(it.turn, 0); assert.equal(it.round, 1);
  assert.deepEqual(it.order.map(o => o.name).sort(), ["Hero One", "Hero Two", "Wight"]);
});

// ---------- the Devil's Die with nobody to roll for ----------
test("the Devil's Die is not rolled for nobody: with no heroes the DM is told why and nothing changes", async t => {
  const f = await fixture(t);
  const refused = async () => {
    const [status, text] = await f.action({ type: "expedition" });
    assert.equal(status, 400);
    assert.equal(text, "There are no heroes yet, so there is nobody to roll the Devil's Die for. Make a hero first.");
    const state = await f.state();
    assert.equal(state.expedition, null); assert.equal(state.campaign.lockL, null);
    assert.ok(!state.chat.some(e => /Devil's Die|undefined/.test(e.text || "")), "nothing was announced");
  };
  await refused();
  await f.dm({ type: "sheet", sheet: hero("npc-0001", "Butler", { role: "npc" }) }); // an NPC is not a hero
  await refused();
  assert.equal((await f.action({ type: "expedition", groups: 3 }))[0], 400, "also when a number of groups is asked for");
  await f.dm({ type: "sheet", owner: "Player one", sheet: hero("hero-001", "Hero One") });
  await f.dm({ type: "expedition" });
  const state = await f.state();
  assert.deepEqual(state.expedition.groups.map(g => [g.g, g.heroes]), [[1, ["hero-001"]]]);
  assert.match(state.chat.map(e => e.text || "").join("\n"), /Group 1 → door \d+\./);
});

// ---------- +1 level to all ----------
test("+1 level to all says every hero only when it is every hero: skipped heroes are named with the reason and left unchanged", async t => {
  // Stuck's class list already adds up to 20 while the sheet says level 5 (an old save): one more level cannot be worked out
  const stuck = { ...hero("hero-003", "Stuck", { level: 5, owner: "Player one", room: HALL, rev: 4 }), classes: [{ classId: "fighter", level: 20 }], hitDice: "5d10", abil: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, saves: {}, skills: {}, attacks: [], death: { s: 0, f: 0 } };
  const f = await fixture(t, { state: { sheets: [stuck] } });
  await f.dm({ type: "sheet", owner: "Player one", sheet: hero("hero-001", "Sturdy", { level: 2 }) });
  await f.dm({ type: "sheet", owner: "Player two", sheet: hero("hero-002", "Maxed", { level: 20 }) });
  await f.dm({ type: "sheet", owner: "Player two", sheet: hero("hero-004", "Nimble", { level: 7 }) });
  await f.dm({ type: "sheet", sheet: hero("npc-0001", "Butler", { role: "npc", level: 4 }) });
  const before = (await f.state()).sheets.find(s => s.id === "hero-003");
  await f.dm({ type: "levelUp" });
  let state = await f.state();
  const level = id => state.sheets.find(s => s.id === id).level;
  assert.deepEqual(["hero-001", "hero-002", "hero-003", "hero-004", "npc-0001"].map(level), [3, 20, 5, 8, 4]);
  assert.deepEqual(state.sheets.find(s => s.id === "hero-003"), before, "the skipped hero is exactly as it was");
  const said = state.chat.map(e => e.text || "");
  assert.ok(said.includes("The Essence surges through the party: Sturdy, Nimble gain a level!"), said.join("\n"));
  assert.ok(!said.some(x => /every hero gains a level/.test(x)), "not every hero did");
  const secret = state.chat.find(e => e.secret && /No level gained/.test(e.text || ""));
  assert.ok(secret, "the DM is told who was skipped");
  assert.match(secret.text, /Maxed \(already level 20\)/);
  assert.match(secret.text, /Stuck \(Total class level cannot exceed 20\)/);
  assert.match(secret.text, /Their sheets are unchanged/);
  // the players are not shown the DM's line
  assert.ok(!(await f.state("player", "Player one")).chat.some(e => /No level gained/.test(e.text || "")));

  // every hero can gain one: the old line
  const g = await fixture(t);
  await g.dm({ type: "sheet", owner: "Player one", sheet: hero("hero-001", "Sturdy", { level: 2 }) });
  await g.dm({ type: "sheet", owner: "Player two", sheet: hero("hero-002", "Nimble", { level: 19 }) });
  await g.dm({ type: "levelUp" });
  state = await g.state();
  assert.deepEqual(state.sheets.map(s => s.level), [3, 20]);
  assert.ok(state.chat.some(e => e.text === "The Essence surges through the party: every hero gains a level!"));
  assert.ok(!state.chat.some(e => /No level gained/.test(e.text || "")));
  // only one left who can: named alone
  await g.dm({ type: "levelUp" });
  state = await g.state();
  assert.ok(state.chat.some(e => e.text === "The Essence surges through the party: Sturdy gains a level!"));
  // a player cannot do it at all
  await g.as("Player one", { type: "levelUp" });
  assert.deepEqual((await g.state()).sheets.map(s => s.level), [4, 20]);

  // nobody to level
  const h = await fixture(t);
  await h.dm({ type: "sheet", sheet: hero("npc-0001", "Butler", { role: "npc" }) });
  const [status, text] = await h.action({ type: "levelUp" });
  assert.equal(status, 400); assert.equal(text, "There are no heroes yet, so nobody gains a level.");
  assert.ok(!(await h.state()).chat.some(e => /gains? a level/.test(e.text || "")));
});

test("the DM's +1 level to all button asks first", () => {
  const source = fs.readFileSync(path.join(app, "client", "sheet.js"), "utf8").replace(/\r/g, "");
  const start = source.indexOf('$("#levelUp").onclick'), button = {}, sent = [], asked = [];
  let answer = false;
  vm.runInNewContext(source.slice(start, source.indexOf("\n", start)), { $: () => button, confirm: q => { asked.push(q); return answer; }, sendTold: a => sent.push(a), send: a => sent.push(a) });
  button.onclick();
  assert.equal(asked.length, 1); assert.match(asked[0], /every hero/i);
  assert.deepEqual(sent, [], "not confirmed: nothing is sent");
  answer = true; button.onclick();
  assert.deepEqual(JSON.parse(JSON.stringify(sent)), [{ type: "levelUp" }]);
});

// ---------- guest names ----------
test("guests are named when they connect: two at the same moment, or one coming back, never share a name", async t => {
  const f = await fixture(t);
  assert.equal(await (await fetch(f.base + "/api/guest-name")).text(), "Adventurer");
  assert.equal(await (await fetch(f.base + "/api/guest-name")).text(), "Adventurer", "two people asking before either connects are offered the same name");
  const a = await f.connect("role=player&name=Adventurer&guest=1&device=device-a");
  const b = await f.connect("role=player&name=Adventurer&guest=1&device=device-b");
  assert.equal(a.name, "Adventurer"); assert.equal(b.name, "Adventurer 2", "the second to connect is given the next free name");
  // each makes a hero: they are owned by different people
  await f.as(a.name, { type: "sheet", sheet: hero("hero-00a", "First Hero") });
  await f.as(b.name, { type: "sheet", sheet: hero("hero-00b", "Second Hero") });
  assert.deepEqual((await f.state()).sheets.map(s => s.owner), ["Adventurer", "Adventurer 2"]);
  // the same browser again (a reconnect before the old connection is noticed gone, or a second tab) keeps its name
  const a2 = await f.connect("role=player&name=Adventurer&guest=1&device=device-a");
  assert.equal(a2.name, "Adventurer");
  const b2 = await f.connect("role=player&name=Adventurer%202&guest=1&device=device-b");
  assert.equal(b2.name, "Adventurer 2");
  // a third guest with no name at all, and one whose stored name is taken by two others
  const c = await f.connect("role=player&name=&guest=1&device=device-c");
  assert.equal(c.name, "Adventurer 3");
  const d = await f.connect("role=dm&name=Adventurer%202&guest=1&device=device-d");
  assert.equal(d.name, "Adventurer 4", "a guest DM is named the same way");
  for (const s of [a, a2, b, b2, c, d]) await s.close();

  // a guest comes back after the name went to somebody else
  const g = await fixture(t);
  const first = await g.connect("role=player&name=Adventurer&guest=1&device=device-a");
  assert.equal(first.name, "Adventurer");
  await first.close();
  for (let i = 0; i < 100 && await (await fetch(g.base + "/api/guest-name")).text() !== "Adventurer"; i++) await new Promise(r => setTimeout(r, 20));
  const second = await g.connect("role=player&name=Adventurer&guest=1&device=device-b"); // nobody is connected under it: it is free
  assert.equal(second.name, "Adventurer");
  const back = await g.connect("role=player&name=Adventurer&guest=1&device=device-a");
  assert.equal(back.name, "Adventurer 2", "the returning guest does not join under the other person's name");
  await second.close(); await back.close();
});

test("a typed name is the person's own: it is never changed, also when two screens use it", async t => {
  const f = await fixture(t);
  const phone = await f.connect("role=player&name=Mom"), laptop = await f.connect("role=player&name=Mom");
  assert.equal(phone.name, "Mom"); assert.equal(laptop.name, "Mom");
  const named = await f.connect("role=player&name=Adventurer"); // somebody who really typed it
  assert.equal(named.name, "Adventurer");
  const guest = await f.connect("role=player&name=Adventurer&guest=1&device=device-g");
  assert.equal(guest.name, "Adventurer 2", "a guest gives way to the person who has the name");
  // a returning guest whose name is free, and who owns a hero under it, keeps it
  await f.as("Adventurer 7", { type: "sheet", sheet: hero("hero-007", "Seventh") });
  const seven = await f.connect("role=player&name=Adventurer%207&guest=1&device=device-7");
  assert.equal(seven.name, "Adventurer 7");
  for (const s of [phone, laptop, named, guest, seven]) await s.close();
});

// ---------- the guided builder's save ----------
test("the guided builder saves the build onto the sheet as it is now, not onto the copy it opened with", () => {
  const build = { version: 1, marker: "new build" };
  const opened = { id: "hero-001", name: "Old Name", notes: "old notes", token: "/uploads/old.png", hp: 9, hpMax: 12, rev: 3, conditions: "", build: { version: 1, marker: "old build" }, owner: "Player one" };
  // while the builder was open: another screen wrote a note, made a picture, renamed the hero and took damage
  const live = { ...opened, name: "New Name", notes: "the key is under the mat", token: "/uploads/new.png", hp: 4, rev: 7, conditions: "poisoned" };
  const play = Object.fromEntries(["rev", ...Sync.PLAY_FIELDS].filter(k => live[k] !== undefined).map(k => [k, live[k]]));
  const sent = C.saveSheet({ opened, live, play, typed: "Old Name", fallback: "x", build, isNew: false, rebuild: false });
  assert.equal(sent.notes, "the key is under the mat"); assert.equal(sent.token, "/uploads/new.png");
  assert.equal(sent.name, "New Name", "the name was not touched in the builder: the other screen's rename stays");
  assert.deepEqual([sent.hp, sent.rev, sent.conditions], [4, 7, "poisoned"]);
  assert.deepEqual(sent.build, build); assert.equal(sent.id, "hero-001");
  assert.notEqual(sent, live); assert.equal(live.notes, "the key is under the mat", "the live sheet itself is not changed");
  // a name typed in the builder is the builder's change
  assert.equal(C.saveSheet({ opened, live, play, typed: "Sir Typed", fallback: "x", build, isNew: false, rebuild: false }).name, "Sir Typed");
  // at full health the hit points follow the new maximum (the server caps them)
  assert.equal(C.saveSheet({ opened, live: { ...live, hp: 12 }, play: { ...play, hp: 12 }, typed: "Old Name", fallback: "x", build }).hp, 999);
  // the sheet is gone from the state (deleted meanwhile): the opened copy is all there is
  assert.equal(C.saveSheet({ opened, live: null, play: {}, typed: "Old Name", fallback: "x", build }).notes, "old notes");
  // a new character: nothing live yet, the typed name or the fallback
  const fresh = { id: "c1", name: "", level: 1, hp: 10, hpMax: 10 };
  assert.equal(C.saveSheet({ opened: fresh, live: null, play: {}, typed: "", fallback: "Player one", build, isNew: true }).name, "Player one");
  assert.equal(C.saveSheet({ opened: fresh, live: null, play: {}, typed: "Zed", fallback: "Player one", build, isNew: true }).hp, 999);
  // rebuilding a hand-filled sheet: the text copied into Notes is the live sheet's, after the live notes
  const hand = { id: "hero-002", name: "Hand", cls: "Fighter", race: "Human", features: "Second Wind", spells: "", inventory: "Rope", notes: "first note", classes: [{ classId: "fighter", level: 1 }], hp: 5, hpMax: 10, rev: 1 };
  const handLive = { ...hand, notes: "first note, and a second", inventory: "Rope, lantern", rev: 2 };
  const rebuilt = C.saveSheet({ opened: hand, live: handLive, play: { rev: 2, hp: 5 }, typed: "Hand", fallback: "x", build, rebuild: true });
  assert.equal(rebuilt.notes, "first note, and a second\n\nFrom the sheet before the guided rebuild:\nClass: Fighter\nRace: Human\nFeatures: Second Wind\nInventory: Rope, lantern");
  assert.equal(Object.hasOwn(rebuilt, "classes"), false);
  assert.equal(rebuilt.hp, 999, "a sheet that had no build gets the built hit points");
});

test("the guided builder's save, in the page: the sheet sent carries the other screen's note and picture", async () => {
  const source = fs.readFileSync(path.join(app, "client", "builder.js"), "utf8").replace(/\r/g, "");
  const start = source.indexOf("  async function save(button) {"), end = source.indexOf("  // ---------- on the character sheet ----------", start);
  const opened = { id: "hero-001", name: "Hero", notes: "", token: "", hp: 10, hpMax: 10, rev: 1, build: { marker: "old" } };
  const state = { sheets: [{ ...opened, notes: "written on the phone", token: "/uploads/abc123-Hero.png", rev: 5, hp: 6 }] };
  const sent = [];
  const save = vm.runInNewContext("let B = start; function close() { B = null; }\n" + source.slice(start, end) + "\nsave", {
    start: { sheet: opened, build: { marker: "new" }, isNew: false, rebuild: false }, C, SheetSync: Sync, state, structuredClone, confirm: () => true,
    document: { querySelector: () => ({ value: "Hero" }) }, isDM: () => false, me: { name: "Player one" }, toast() {}, render() {},
    send: async a => { sent.push(JSON.parse(JSON.stringify(a))); return { ok: true, status: 204 }; },
  });
  await save({});
  assert.equal(sent.length, 1);
  const sheet = sent[0].sheet;
  assert.equal(sheet.notes, "written on the phone"); assert.equal(sheet.token, "/uploads/abc123-Hero.png");
  assert.deepEqual(sheet.build, { marker: "new" }); assert.equal(sheet.rev, 5); assert.equal(sheet.hp, 6);
});
