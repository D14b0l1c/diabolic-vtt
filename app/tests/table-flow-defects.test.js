// Run from repository root: node --test app/tests/table-flow-defects.test.js
// Defects found while running a table: the monster panel opening by itself, messages lost on restart, the clock striking while
// groups are busy, the Devil's Die after the last round, "previous" at the first turn, the map upload form, the group form after
// a reset, a renamed map's header, a map image that does not load, what a campaign reset deletes, and wording.
// The server's own code is run against a small game; the browser's code against a stand-in page.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const read = rel => fs.readFileSync(path.join(__dirname, "..", rel), "utf8").replace(/\r/g, "");
const server = read("server.js");
const Expedition = require("../client/expedition.js");
const Roles = require("../client/sheet-roles.js");
const Cues = require("../client/hero-cues.js");
const Scaling = require("../client/scaling.js");
const plain = v => JSON.parse(JSON.stringify(v));
const slice = (text, from, to) => { const i = text.indexOf(from), j = to ? text.indexOf(to, i) : text.length; assert.ok(i >= 0 && j > i, "marker: " + from); return text.slice(i, j); };
const appRequire = p => require(path.resolve(__dirname, "..", p));
const esc = v => String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

const MAPS = [{ url: "/hall", name: "00 Start", cols: 20, width: 1000, height: 1000 },
  { url: "/lair", name: "16 Lair", note: "/content/Lairs/16%20Lair.md", cols: 20, width: 1000, height: 1000 },
  { url: "/den", name: "19 Den", note: "/content/Lairs/19%20Den.md", cols: 20, width: 1000, height: 1000 }];
const MONSTERS = [{ name: "Creature", lair: "/content/Lairs/16%20Lair.md", note: "/content/Monsters/Creature.md" }, { name: "Beast", lair: "/content/Lairs/19%20Den.md", note: "/content/Monsters/Beast.md" }];
const DOORS = [{ n: 9, lair: "16 Lair", monster: "Creature", map: "/lair" }, { n: 4, lair: "19 Den", monster: "Beast", map: "/den" }];
const CATALOG = { maps: MAPS, monsters: MONSTERS, doors: DOORS };
const build = (id, extra) => ({ id, name: id, level: 3, hp: 20, hpMax: 20, ...extra });

// the server's state, views, chat and actions, with the dice in the test's hands and every save counted
function game() {
  const state = { map: "/hall", sheets: [], tokens: [], init: {}, visits: {}, grid: {}, groups: [], chat: [], progress: {}, expedition: null,
    campaign: { round: 0, trust: 0, essences: [], clues: [], lockL: null }, encounterRolls: [], monsterCombatRolls: [] };
  const saves = { n: 0 }, dice = { d20: [] };
  const source = [slice(server, "// ---------- what each screen may see", "// ---------- character sheets"), slice(server, "const num =", "const CONDS ="),
    slice(server, "function putSheetToken(", "let saveTimer"), slice(server, "function tokenInitMod(", "// ---------- actions ----------"),
    slice(server, "function act(a)", "// ---------- http ----------")].join("\n");
  const api = vm.runInNewContext(source + "\n({ act, viewFor, clients, guestName })", {
    state, require: appRequire, save() { saves.n++; }, fs: { writeFileSync() {} }, path, DATA: "/test", GAME_DIR: "/test", CONDS: ["bloodied", "prone"], console,
    crypto: { randomUUID: () => crypto.randomUUID(), randomBytes: n => crypto.randomBytes(n), randomInt: () => 10 },
    catalog: () => CATALOG, roomScenes: () => ({}), validMap: url => MAPS.some(m => m.url === url),
    heroUrl: sh => sh.token || "/letter/" + sh.name[0] + ".svg",
    d: n => (n === 20 && dice.d20.length ? dice.d20.shift() : n === 20 ? 9 : 2), profileOf: () => ({}), lairTwists: () => [],
    Scaling: { build: () => ({ hp: 10, ac: 12, atk: 2, attacks: 1, dmg: "1d6", dc: 10 }) },
  });
  const dm = a => api.act({ ...a, role: "dm", who: "DM" });
  const player = (who, a) => api.act({ ...a, role: "player", who });
  const join = (name, isDm) => { const c = { name, dm: !!isDm, got: [], res: { write: s => c.got.push(JSON.parse(s.slice(6))), end() {} } }; api.clients.add(c); return c; };
  const party = () => {
    dm({ type: "sheet", sheet: build("hero-001", { name: "Aldric" }), owner: "Player one" });
    dm({ type: "sheet", sheet: build("hero-002", { name: "Brenna" }), owner: "Player two" });
    dm({ type: "sheet", sheet: build("pet-0001", { name: "Wolf", role: "npc", companionOf: "hero-001" }) });
  };
  return { state, saves, dice, dm, player, join, party, texts: () => state.chat.map(e => e.text || (e.roll && e.label)), ...api };
}

// ---------- 2: messages, plain rolls and a removal are saved ----------
test("a chat message, a plain dice roll and sending somebody away are written to the saved game", () => {
  const g = game(); g.join("Player one");
  g.player("Player one", { type: "chat", text: "hello" });
  assert.equal(g.saves.n, 1);
  g.player("Player one", { type: "roll", expr: "1d20+2", label: "check" });
  assert.equal(g.saves.n, 2);
  g.dm({ type: "kick", name: "Player one" });
  assert.equal(g.saves.n, 3);
  assert.deepEqual(g.texts(), ["hello", "check", "Player one was sent back to the entrance."]);
  // nothing to save: an empty message, a roll that is not dice, a removal by a player
  g.player("Player one", { type: "chat", text: "" });
  g.player("Player one", { type: "roll", expr: "drop table" });
  assert.throws(() => g.player("Player one", { type: "kick", name: "DM" }), /Only the DM can do that/); // a player is refused
  assert.equal(g.saves.n, 3);
});

// ---------- 4: the Devil's Die after the last round ----------
test("the Devil's Die is refused once all 10 rounds are played, and the DM's button says why", () => {
  const g = game(); g.party();
  g.dm({ type: "campaign", round: 9 });
  g.dm({ type: "expedition" });
  assert.equal(g.state.expedition.round, 10);
  assert.match(g.texts().find(t => /Devil's Die/.test(t)), /\(expedition round 10 of 10\)/);
  g.dm({ type: "campaign", round: 10 });
  assert.equal(g.state.expedition, null);
  const chat = g.state.chat.length;
  assert.throws(() => g.dm({ type: "expedition" }), /All 10 expedition rounds are played/);
  assert.deepEqual([g.state.expedition, g.state.chat.length], [null, chat]);
  // the tracker: the button is off with the reason, and a click on it sends nothing
  const t = tracker(plain(g.viewFor({ name: "DM", dm: true })));
  assert.match(t.html(), /<button class="mini enc" data-a="dieRoll" disabled title="All 10 expedition rounds are played\.">/);
  assert.match(t.html(), /All 10 expedition rounds are played: there is no round left to roll for\./);
  t.click({ a: "dieRoll" });
  assert.deepEqual(t.sent, []);
  const early = tracker({ ...plain(g.viewFor({ name: "DM", dm: true })), campaign: { round: 3 } });
  assert.match(early.html(), /<button class="mini enc" data-a="dieRoll" >Roll the Devil's Die/);
  early.click({ a: "dieRoll" });
  assert.deepEqual(early.sent, [{ type: "expedition" }]);
  // the player's group box no longer waits for a roll that cannot come
  const st = { sheets: [{ id: "a", name: "A" }, { id: "b", name: "B" }], teams: { a: 1, b: 1 }, campaign: { round: 10 }, expedition: null };
  assert.equal(Expedition.groupLine(st, "a"), "Group 1 with B");
  assert.equal(Expedition.groupLine({ ...st, campaign: { round: 9 } }, "a"), "Group 1 with B · waiting for the Devil's Die");
});

// ---------- 5: "previous" at the very first turn ----------
test("previous turn does nothing at round 1, first turn; later it still steps back and across the round", () => {
  const g = game(); g.party();
  g.dm({ type: "initRoll", map: "/hall" });
  const it = () => [g.state.init["/hall"].turn, g.state.init["/hall"].round], last = g.state.init["/hall"].order.length - 1;
  assert.ok(last >= 1);
  g.dm({ type: "initPrev", map: "/hall" });
  assert.deepEqual(it(), [0, 1]);
  g.dm({ type: "initNext", map: "/hall" }); g.dm({ type: "initPrev", map: "/hall" });
  assert.deepEqual(it(), [0, 1]);
  for (let i = 0; i <= last; i++) g.dm({ type: "initNext", map: "/hall" });
  assert.deepEqual(it(), [0, 2]);
  g.dm({ type: "initPrev", map: "/hall" });
  assert.deepEqual(it(), [last, 1]);
});

// ---------- 13: what "delete the heroes" removes ----------
test("a campaign reset that deletes the heroes takes their companions too and keeps the DM's own NPC and monster sheets", () => {
  const g = game(); g.party();
  g.dm({ type: "sheet", sheet: build("npc-0001", { name: "Butler", role: "npc", hp: 3 }) });
  g.dm({ type: "sheet", sheet: build("mon-0001", { name: "Brute", role: "monster" }) });
  g.dm({ type: "sheet", sheet: build("npc-0002", { name: "Stray", role: "npc", companionOf: "nobody-here" }) }); // its hero does not exist: a plain NPC
  g.dm({ type: "add", map: "/hall", url: "", name: "Butler", kind: "npc", sheetId: "npc-0001", x: 0.5, y: 0.5 });
  g.dm({ type: "campaignReset", heroes: "delete" });
  assert.deepEqual(g.state.sheets.map(s => s.id).sort(), ["mon-0001", "npc-0001", "npc-0002"]);
  assert.equal(g.state.sheets.find(s => s.id === "npc-0001").hp, 20, "kept sheets are healed");
  assert.deepEqual(plain(g.state.tokens), [], "nothing stays on the map");
  // the screen says exactly that
  const story = read("client/story.js");
  assert.match(story, /value="delete"> Delete the heroes and their companions too \(NPC and monster sheets you built are kept\)<\/label>/);
  assert.match(story, /AND delete every hero and every hero's companion \(the NPC and monster sheets you built are kept, off the map\)/);
});

// ---------- 15: two people who type no name ----------
test("somebody who joins without a name gets one nobody has: Adventurer, Adventurer 2, Adventurer 3", () => {
  const g = game();
  assert.equal(g.guestName(), "Adventurer");
  g.join("Adventurer");
  assert.equal(g.guestName(), "Adventurer 2");
  g.dm({ type: "sheet", sheet: build("hero-009", { name: "Orphan" }), owner: "Adventurer 2" }); // a hero of somebody who is away
  assert.equal(g.guestName(), "Adventurer 3");
  g.join("Adventurer 3");
  assert.equal(g.guestName(), "Adventurer 4");
  const app = read("client/app.js");
  assert.match(app, /fetch\("\/api\/guest-name"\)/);
  assert.match(server, /if \(p === "\/api\/guest-name"\)/);
  assert.match(server, /if \(p === "\/favicon\.ico"\) \{ res\.writeHead\(204/);
});

// ---------- 10: the storage limit in MB ----------
test("the map storage limit is printed in MB, not bytes", () => {
  const mb = vm.runInNewContext(slice(server, "const mb =", "function mapName(") + "\nmb");
  assert.deepEqual([500e6, 20e6, 1.5e6, 2e9].map(mb), ["500", "20", "1.5", "2000"]);
  assert.match(server, /uploaded maps may take \$\{mb\(MAP_BYTES_LIMIT\)\} MB in all/);
  assert.equal(/MAP_BYTES_LIMIT\} bytes/.test(server), false);
});

// ---------- 3 and 14: who is still busy; groups at the same door ----------
test("still busy: lairs with heroes in them, fights running and doors not done, by name", () => {
  const st = { sheets: [{ id: "a", name: "A", room: "/lair" }, { id: "b", name: "B", room: "/hall" }, { id: "p", name: "Pet", role: "npc", room: "/den" }], init: {}, expedition: null };
  assert.deepEqual(Expedition.stillBusy(st, CATALOG), ["16 Lair"]);
  assert.deepEqual(Expedition.stillBusy({ ...st, init: { "/den": { order: [] } } }, CATALOG), ["16 Lair", "19 Den"]);
  const ex = { dest: [{ n: 4, lair: "19 Den", map: "/den", groups: [{ g: 2, heroes: ["b"] }] }, { n: 9, lair: "16 Lair", map: "/lair", groups: [{ g: 1, heroes: ["a"] }] }] };
  assert.deepEqual(Expedition.stillBusy({ ...st, expedition: ex }, CATALOG), ["16 Lair", "19 Den (not done yet)"]);
  assert.deepEqual(Expedition.stillBusy({ sheets: [{ id: "a", room: "/hall" }] }, CATALOG), []);
  assert.deepEqual(Expedition.stillBusy(null, null), []);
});
test("Next round (clock strikes) asks first while somebody is still busy, and names them", () => {
  const busy = { campaign: { round: 2 }, sheets: [{ id: "a", name: "A", room: "/lair" }], init: { "/den": { round: 1, turn: 0, order: [] } }, teams: {} };
  const asked = [];
  const no = tracker(busy, q => { asked.push(q); return false; });
  no.click({ a: "rplus" });
  assert.deepEqual(asked, ["Still busy: 16 Lair, 19 Den. Strike the clock and start the next round anyway?"]);
  assert.deepEqual(no.sent, []);
  const yes = tracker(busy, () => true);
  yes.click({ a: "rplus" });
  assert.deepEqual(yes.sent, [{ type: "campaign", round: 3, announce: true }]);
  // everybody is back: no question
  const free = tracker({ campaign: { round: 2 }, sheets: [{ id: "a", name: "A", room: "/hall" }], init: {}, teams: {} }, q => { asked.push(q); return false; });
  free.click({ a: "rplus" });
  assert.deepEqual([free.sent, asked.length], [[{ type: "campaign", round: 3, announce: true }], 1]);
});
test("a group with a matching door is not on its own: the player's line names the group it enters with", () => {
  const sheets = [{ id: "a", name: "Hero A" }, { id: "b", name: "Hero B" }, { id: "c", name: "Hero C" }, { id: "d", name: "Hero D" }];
  const st = { sheets, teams: {}, campaign: { round: 0 }, expedition: { round: 1, groups: [{ g: 1, heroes: ["a"], door: 9, lair: "16 Lair" }, { g: 2, heroes: ["b", "c"], door: 9, lair: "16 Lair" }, { g: 3, heroes: ["d"], door: 4, lair: "19 Den" }] } };
  assert.equal(Expedition.groupLine(st, "a"), "Group 1 → Door 9: 16 Lair · entering together with Group 2 (Hero B, Hero C)");
  assert.equal(Expedition.groupLine(st, "b"), "Group 2 with Hero C → Door 9: 16 Lair · entering together with Group 1 (Hero A)");
  assert.equal(Expedition.groupLine(st, "d"), "Group 3 (on their own) → Door 4: 19 Den");
});

// ---------- a stand-in page ----------
// a small element: children, ticks, a class list and handlers, enough for the code under test
function el(tag = "div") {
  const classes = new Set();
  const e = { tagName: tag.toUpperCase(), children: [], hidden: false, value: "", textContent: "", innerHTML: "", checked: false, disabled: false, open: false, title: "",
    dataset: {}, style: {}, handlers: {}, attrs: {}, selectedIndex: -1, files: [],
    classList: { toggle(c, on) { on ? classes.add(c) : classes.delete(c); }, contains: c => classes.has(c), add: c => classes.add(c), remove: c => classes.delete(c) },
    append(...xs) { for (const x of xs) if (x && typeof x === "object" && x.tagName) e.children.push(x); },
    appendChild(x) { e.children.push(x); return x; },
    replaceChildren(...xs) { e.children = xs.filter(x => x && x.tagName); },
    setAttribute(k, v) { e.attrs[k] = v; }, getAttribute: k => (k in e.attrs ? e.attrs[k] : null),
    addEventListener(type, fn) { (e.handlers[type] = e.handlers[type] || []).push(fn); },
    dispatchEvent(ev) { if (typeof e["on" + ev.type] === "function") e["on" + ev.type]({ target: e }); },
    querySelector: () => el(), contains: () => false, scrollIntoView() {},
    querySelectorAll(sel) {
      const all = []; (function walk(n) { for (const c of n.children) { all.push(c); walk(c); } })(e);
      if (sel === "input:checked") return all.filter(x => x.tagName === "INPUT" && x.checked);
      return all.filter(x => x.tagName === sel.toUpperCase());
    } };
  return e;
}
function page(globals) {
  const els = {}, $ = sel => els[sel] || (els[sel] = el());
  const ctx = vm.createContext({ $, els, console, esc, SheetRoles: Roles, HeroCues: Cues, Expedition, Scaling, JSON, Promise,
    document: { createElement: el, createTextNode: () => null, querySelectorAll: () => [], addEventListener() {}, activeElement: null, body: el() },
    Event: function (type) { this.type = type; }, Option: function (label, value) { const o = el("option"); o.textContent = label; o.value = value; return o; },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, isDM: () => true, ...globals });
  return { ctx, $, run: code => vm.runInContext(code, ctx) };
}
// the DM's Campaign tracker, drawn and clicked
function tracker(state, confirm = () => true) {
  const sent = [], p = page({ state, catalog: CATALOG, viewMap: () => "/hall", confirm, send: a => { sent.push(plain(a)); return Promise.resolve({ ok: true }); },
    jumpTo() {}, buildEncounter: () => true, getNote: async () => "", section: () => "", inline: s => s, menuNotes: () => [] });
  p.run(read("client/story.js") + "\nclueRows = [];");
  return { sent, html: () => { p.run('$("#tracker").innerHTML = "<h3>Campaign tracker</h3>" + dieBox(state.campaign || {})'); return p.$("#tracker").innerHTML; },
    click: dataset => p.$("#tracker").handlers.click.forEach(fn => fn({ target: { dataset, disabled: false } })) };
}

// ---------- 1 and 7: the monster panel and the group form ----------
// the DM's page with the monster panel and the "Groups and lairs" box
function dmPage(state) {
  let view = "/hall";
  const p = page({ state, catalog: CATALOG, viewMap: () => view, confirm: () => true, send: () => Promise.resolve({ ok: true }), jumpTo() {}, roll() {},
    fetch: () => Promise.resolve({ text: () => Promise.resolve(""), json: () => Promise.resolve(null) }), section: () => "", md: () => "",
    // as in encounter-controls.js: fill a select, keep its value when it is still offered
    encounterOptions(sel, rows) { const old = sel.value; sel.replaceChildren(...rows.map(([v, t]) => { const o = el("option"); o.value = v; o.textContent = t; return o; })); sel.value = rows.some(([v]) => v === old) ? old : rows.length ? rows[0][0] : ""; } });
  p.run(read("client/monsters.js") + "\n" + read("client/lair-groups.js"));
  const panel = p.$("#mpanel"); panel.hidden = true;
  const draw = () => p.run("renderLairGroups(); renderMonster();");
  return { ...p, panel, draw, go: url => { view = url; draw(); }, clickPanel: id => panel.handlers.click.forEach(fn => fn({ target: { id, dataset: {} } })),
    pick: name => { p.$("#monsters").value = name; p.$("#monsters").onchange({ target: p.$("#monsters") }); } };
}
const dmState = extra => ({ map: "/hall", sheets: [{ id: "a", name: "Hero A", owner: "P1", room: "/hall", level: 3 }, { id: "b", name: "Hero B", owner: "P2", room: "/hall", level: 3 }],
  tokens: [], init: {}, visits: {}, campaign: { round: 0 }, expedition: null, ...extra });

test("the monster panel opens with a lair, but not again in a lair where the DM closed it; picking the monster brings it back", () => {
  const p = dmPage(dmState());
  p.draw();
  assert.equal(p.panel.hidden, true, "no monster in the hall");
  p.go("/lair");
  assert.equal(p.panel.hidden, false);
  assert.match(p.panel.innerHTML, /<h2>Creature<\/h2>/);
  p.clickPanel("mClose");
  assert.equal(p.panel.hidden, true);
  p.go("/hall"); p.go("/lair");
  assert.equal(p.panel.hidden, true, "closed here before: it stays closed");
  assert.equal(p.$("#monsters").value, "");
  p.go("/den");
  assert.equal(p.panel.hidden, false, "another lair is not affected");
  assert.match(p.panel.innerHTML, /<h2>Beast<\/h2>/);
  p.go("/lair");
  assert.equal(p.panel.hidden, true, "and the other lair's panel does not stay open over this one");
  p.pick("Creature"); // the DM asks for it
  assert.equal(p.panel.hidden, false);
  p.go("/hall"); p.go("/lair");
  assert.equal(p.panel.hidden, false, "opened by hand: the dismissal is forgotten");
});
test("Place puts a creature down as wide as the catalog says: a Large one two squares, any other one", () => {
  const p = dmPage(dmState()), sent = [];
  p.ctx.sendTold = a => sent.push(plain(a));
  const creature = p.ctx.catalog.monsters.find(m => m.name === "Creature");
  creature.token = "/content/Monsters/images/Creature%20token.webp"; // (the shared catalog: put back below)
  try {
    p.go("/lair");
    p.clickPanel("mPlace");
    creature.size = 2;
    p.clickPanel("mPlace");
  } finally { delete creature.token; delete creature.size; }
  assert.deepEqual(sent.map(a => [a.type, a.name, a.kind, a.hidden, a.size]), [["add", "Creature", "monster", true, 1], ["add", "Creature", "monster", true, 2]]);
});
test("the monster panel offers no second Build encounter once this round's encounter for the lair is built", () => {
  const dest = built => ({ round: 1, L: 3, groups: [], dest: [{ n: 9, lair: "16 Lair", monster: "Creature", map: "/lair", built, groups: [{ g: 1, d4: 3, heroes: ["a"] }] }] });
  const p = dmPage(dmState());
  p.go("/lair");
  assert.match(p.panel.innerHTML, /<button id="mEnc" class="enc">Build encounter here \(1d4\)<\/button>/);
  p.ctx.state.expedition = dest(false); p.draw();
  assert.match(p.panel.innerHTML, /<button id="mEncDie" class="enc">Build from the Devil's Die: 3 = 3<\/button>/);
  p.ctx.state.expedition = dest(true); p.draw();
  assert.equal(/id="mEnc(Die)?"/.test(p.panel.innerHTML), false);
  assert.match(p.panel.innerHTML, /This round's encounter for this lair is built\./);
  assert.match(p.panel.innerHTML, /id="mPlace"/, "single monsters can still be placed");
  // a group sent in by hand: the lair's visit is open while its heroes are inside
  p.ctx.state.expedition = null; p.ctx.state.visits = { "16 Lair": { count: 1, twists: [], open: true } }; p.ctx.state.sheets[0].room = "/lair"; p.draw();
  assert.equal(/id="mEnc"/.test(p.panel.innerHTML), false);
  p.ctx.state.sheets[0].room = "/hall"; p.draw();
  assert.match(p.panel.innerHTML, /id="mEnc"/);
  // the level lock explains itself
  p.ctx.state.campaign = { round: 0, lockL: 3, L: 3 }; p.draw();
  assert.match(p.panel.innerHTML, /<span class="lock" title="Monsters are built for the highest hero level \(3\) until the round ends\.">locked for this round<\/span>/);
  assert.match(read("client/story.js"), /<span class="lock" title="Monsters are built for the highest hero level \(\$\{L\}\) until the round ends\.">locked<\/span>/);
});
test("the monster panel starts below the initiative strip while a fight is on", () => {
  const css = read("client/style.css");
  assert.match(css, /html\[data-init-visible\] #mpanel \{ top: var\(--init-overlay-top\); max-height: calc\(100vh - var\(--init-overlay-top\) - 10px\); \}/);
  assert.match(slice(css, "/* Phone-width combat overlays"), /html\[data-init-visible\] #mpanel \{ max-height: calc\(100dvh - var\(--init-overlay-top\)\); \}/);
  assert.match(read("client/initiative.js"), /root\.style\.setProperty\("--init-overlay-top"/);
});
test("the group form forgets the previous expedition's ticks and lair when the round changes or the campaign is reset", () => {
  const ex = { round: 1, L: 3, groups: [], dest: [{ n: 4, lair: "19 Den", monster: "Beast", map: "/den", built: false, groups: [{ g: 1, d4: 2, heroes: ["a", "b"] }] }] };
  const p = dmPage(dmState({ expedition: ex }));
  p.draw();
  const ticks = () => p.$("#lairGroupMembers").querySelectorAll("input").map(c => c.checked);
  assert.equal(p.$("#lairGroupMap").value, "/den");
  assert.deepEqual(ticks(), [true, true], "this round's committed group is ticked");
  p.$("#lairGroupStatus").textContent = "Group created. Their players now see this lair.";
  // a campaign reset: no expedition any more
  p.ctx.state.expedition = null; p.draw();
  assert.deepEqual(ticks(), [false, false]);
  assert.equal(p.$("#lairGroupStatus").textContent, "");
  assert.equal(p.$("#lairGroupMap").selectedIndex, 0);
  // ticks made by hand survive an ordinary update, and go when the clock strikes
  p.$("#lairGroupMembers").querySelectorAll("input")[1].checked = true;
  p.ctx.state.sheets.push({ id: "c", name: "Hero C", owner: "P3", room: "/hall", level: 1 }); p.draw();
  assert.deepEqual(ticks(), [false, true, false]);
  p.ctx.state.campaign = { round: 1 }; p.draw();
  assert.deepEqual(ticks(), [false, false, false]);
});

// ---------- 6, 8, 11: the map tab ----------
test("Upload map with no file chosen says so instead of leaving the browser to complain about a hidden field", async () => {
  assert.equal(/id="mapUploadFile"[^>]*\brequired\b/.test(read("client/index.html")), false);
  const p = page({ me: { role: "dm", name: "DM" }, fetch: () => assert.fail("nothing is sent") });
  p.run(slice(read("client/app.js"), '$("#mapUploadForm").onsubmit', '$("#uploadPlayer").onchange'));
  await p.$("#mapUploadForm").onsubmit({ preventDefault() {}, target: { reset() {} } });
  assert.equal(p.$("#mapUploadStatus").textContent, "Choose a map image first.");
  assert.equal(p.$("#mapUploadSubmit").disabled, false);
});
function mapPage(catalog) {
  const calls = [], p = page({ catalog, viewMap: () => "/map-uploads/x.png", state: { grid: {} }, sel: null, renderTokens: () => calls.push("tokens"), phone: () => false, apply() {}, view: {} });
  p.run(slice(read("client/app.js"), "function renderMap(", "function apply()") + slice(read("client/app.js"), "function cols()", "// snap a token centre"));
  const img = p.$("#map"); img.naturalWidth = 0; img.naturalHeight = 0; img.getAttribute = k => (k === "src" ? img.src : null);
  Object.assign(p.$("#stage"), { clientWidth: 800, clientHeight: 600 });
  p.$("#mapError").hidden = true;
  return { ...p, calls, img };
}
test("the Room header follows a renamed map at once", () => {
  const catalog = { maps: [{ url: "/map-uploads/x.png", name: "Old name", custom: true, width: 400, height: 200 }] };
  const p = mapPage(catalog);
  p.run("renderMap(true)");
  assert.equal(p.$("#roomName").textContent, "Old name");
  catalog.maps[0].name = "New name"; // the catalog update after a rename; the image address is the same
  p.run("renderMap(false)");
  assert.equal(p.$("#roomName").textContent, "New name");
  assert.match(read("client/app.js"), /if \(m\.type === "catalog"\) \{[^\n]*renderState\(false\); \}/);
});
test("a map image that does not load: the tokens are still drawn, on a plain board of the map's size, with a message", () => {
  const p = mapPage({ maps: [{ url: "/map-uploads/x.png", name: "Cellar", custom: true, width: 400, height: 200 }] });
  p.run("renderMap(true)");
  assert.deepEqual(p.calls, [], "nothing is drawn until the image answers");
  p.img.onerror();
  assert.deepEqual(p.calls, ["tokens"]);
  assert.equal(p.$("#mapError").hidden, false);
  assert.equal(p.$("#board").classList.contains("nomap"), true);
  assert.deepEqual([p.img.style.width, p.img.style.height], ["400px", "200px"], "the catalog's size keeps the tokens where they belong");
  assert.deepEqual(plain(p.run("[W(), Hh()]")), [400, 200]);
  assert.equal(p.run("view.z"), 2, "the plain board is fitted like a map");
  // the image comes back (another room, or a reload): the message goes
  Object.assign(p.img, { naturalWidth: 1000, naturalHeight: 500 }); p.img.onload();
  assert.equal(p.$("#mapError").hidden, true);
  assert.equal(p.$("#board").classList.contains("nomap"), false);
  assert.deepEqual([p.img.style.width, p.calls.length, plain(p.run("[W(), Hh()]"))], ["", 2, [1000, 500]]);
  // a map nobody measured falls back to a square
  const q = mapPage({ maps: [{ url: "/map-uploads/x.png", name: "Cellar", width: 1, height: 1 }] });
  q.run("renderMap(true)"); q.img.onerror();
  assert.deepEqual(plain(q.run("[W(), Hh()]")), [1500, 1500]);
  const html = read("client/index.html");
  assert.match(html, /<p id="mapError" role="status" hidden>This map image could not be shown\.<\/p>/);
  assert.match(read("client/style.css"), /#board\.nomap #map \{ visibility: hidden; \}/);
});

// ---------- 12, 14, 15: wording ----------
test("after a fight has ended in a lair, Before combat stays away until the group has left", () => {
  const state = { sheets: [{ id: "a", name: "Hero A", room: "/lair" }], tokens: [{ id: "t", map: "/lair", sheetId: "a" }], init: {}, fought: {}, campaign: { round: 0, essences: [] }, expedition: null };
  const p = page({ state, catalog: CATALOG, viewMap: () => "/lair", confirm: () => true, send: () => Promise.resolve({ ok: true }), jumpTo() {}, endCombatAction: () => ({}) });
  p.run(read("client/lair-combat-guide.js"));
  const setup = () => { p.run("renderLairCombatGuide()"); return p.$("#lcSetup").hidden; };
  assert.equal(setup(), false, "before the fight");
  state.init["/lair"] = { round: 1, turn: 0, order: [{ id: "i", tokenId: "t", name: "Hero A" }] }; state.fought["/lair"] = true;
  assert.equal(setup(), true, "during the fight the turn guide is shown instead");
  delete state.init["/lair"];
  assert.equal(setup(), true, "the fight is over and the group is still inside");
  assert.match(p.$("#afterFight").innerHTML, /<b>1\. End the fight<\/b>/);
  state.sheets[0].room = "/hall";
  assert.equal(setup(), false, "the group has left: the lair can be prepared again");
});
test("one name for ending combat, and the DM's first steps", () => {
  const html = read("client/index.html"), init = read("client/initiative.js"), guide = read("client/lair-combat-guide.js");
  assert.match(html, /<button id="lcEnd" class="mini">End the fight<\/button>/);
  assert.equal((init.match(/<button data-a="initEnd">End the fight<\/button>/g) || []).length, 2);
  assert.match(guide, /data-af="end">End the fight<\/button>/);
  for (const [name, text] of [["index.html", html], ["initiative.js", init], ["lair-combat-guide.js", guide]])
    assert.equal(/End initiative|End combat|End this room's combat|>End</.test(text), false, name);
  assert.equal((init + guide).match(/confirm\("End the fight in this room\?/g).length, 3);
  assert.match(html, /<p id="dmStart" class="hint">Start here: 1\. wait for players to make heroes · 2\. read 'This room' below · 3\. set groups and roll the Devil's Die\.<\/p>/);
  assert.match(html, /<summary><b>Send a group in by hand \(door chosen at the table\)<\/b><\/summary>\s*<p class="hint" data-feature="devilsDie">Normally use the Expedition box below\.<\/p>/);
  assert.equal(html.includes("+ Create group"), false);
});
test("small wording: blank sheet, round of 10, one available check, the builder, the turn banners", () => {
  const html = read("client/index.html"), sheet = read("client/sheet.js"), story = read("client/story.js"), player = read("client/player.js"), css = read("client/style.css");
  assert.match(html, /<button id="newChar" class="mini"[^>]*>\+ Blank sheet<\/button>/);
  assert.match(sheet, /name: me\.role === "dm" \? "New character" : me\.name/);
  assert.equal(sheet.includes("New NPC"), false);
  assert.match(story, /title="Back to 7:00 PM, expedition round 1 of 10"/);
  assert.match(story, /Reset the clock to 7:00 PM, expedition round 1 of 10\?/);
  assert.match(read("client/room-check-controls.js"), /rows\.length\+\(rows\.length===1\?" available check":" available checks"\)/);
  assert.match(player, /\(dm \? "Pick a kind of character first\." : "Pick a kind of hero first\."\)/);
  assert.match(player, /id="wzName" maxlength="40" value="" placeholder="\$\{dm \? "The character's name" : "Your hero's name"\}"/);
  assert.match(player, /Roll initiative <small>\(practice roll: no fight yet\)<\/small>/);
  assert.match(player, /b\.textContent = "Place token here \(needed once; then it follows its hero\)"/);
  assert.match(player, /querySelectorAll\("#charList \.char\.comp \.place"\)/);
  assert.match(css, /\.cue \{ position: relative; padding-right: 48px; \} \.cue \.cue-x \{ position: absolute; top: 6px; right: 8px;/);
  assert.match(html, /<link rel="icon" href="data:,">/);
});
test("scene stages from bullets start with a capital, and the Read aloud stage does not repeat its own label", () => {
  const notes = vm.runInNewContext(read("client/notes.js") + "\n({ sceneStages, md })");
  const s = notes.sceneStages("> *Read aloud:* The door slams.\n>\n> *Turn it down:* The door closes.\n\n- **puzzle / counterplay:** levers\n- **Fight:** claws\n- **élan:** flourish");
  assert.deepEqual([...s.stages.map(x => x.title)], ["Read aloud", "Puzzle / counterplay", "Fight", "Élan"]);
  assert.equal(s.stages[0].body, "> The door slams.\n>\n> *Turn it down:* The door closes.");
  assert.equal(notes.md(s.stages[0].body, { readAloud: true }), '<blockquote class="readaloud"><p>The door slams.</p><p class="gentler"><i>Turn it down:</i> The door closes.</p></blockquote>');
  // a label that says who speaks is kept
  const named = notes.sceneStages('> *Read aloud (Alistair):* "Welcome."\n\n- **a:** one\n- **b:** two');
  assert.equal(named.stages[0].body, '> *Read aloud (Alistair):* "Welcome."');
  assert.equal(notes.sceneStages("> **Read aloud:** Dust.\n\n- **a:** one\n- **b:** two").stages[0].body, "> Dust.");
});
