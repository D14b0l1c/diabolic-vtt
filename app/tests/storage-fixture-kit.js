// One repeatable installation for the storage tests (docs/engineering/storage-inventory.md): a data folder with two games in it,
// made through the server's own requests and actions, so that what is on the disk is what the app writes. Not a test file itself.
//
//   build(t)            the installation, its first game running and nobody connected (see "What it holds")
//   f.screens()         the DM and the two players connect: { dm, one, two }, each with the hello it was sent
//   f.capture()         what those three are sent when they connect, normalised for a comparison over a restart
//   f.restart()         stops the server the ordinary way (a waiting save is written) and starts it on the same folder
//   listFiles(dir)      every file under a folder: { path: { bytes, sha256 } }
//   contents(dir)       every file under a folder, JSON read, the names and values normalised: equal for two builds
//   normalise(v, opts)  a value without what differs from one run or one build to the next
//
// What it holds. Two campaigns define the same ids (the weapon "marsh-spear", the creature "Bog Hound") with different numbers.
//   The first game (the files at the root of the data folder, campaign "Lantern Valley"): Player One's hero Ada stands on
//   "00 Landing" in the middle of its turn, in a fight that is paused, against two Bog Hounds hurt by different amounts and a
//   creature the players cannot see. A door there was opened by Player One and another is secret; Player Two's hero Bram is on
//   "01 Cellar", where the DM found a darkness door. Bram holds a blessing on Ada by concentration and carries a wand with two
//   of its three charges left. One thing of the party was taken by Ada, another is still kept hidden by the DM, as are some
//   coins and a note. Ada's token is an uploaded picture. One dependency is broken: the picture of the Ferryman is gone.
//   The second game (its own folder, campaign "Reed Harbour", taken into the library from a ZIP): Ada was loaded there and has
//   grown since, so the first game holds the older copy of a hero the saved heroes have a newer one of.
"use strict";
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Package = require("../engine/campaign-package.js");
const { server, fetchTimed, START_GAME_MS } = require("./server-test-kit.js");
const { diceEnv } = require("./seeded-dice.js");

const DM = "Test DM", ONE = "Player One", TWO = "Player Two", ADA = "hero-ada-0001", BRAM = "hero-bram-0001";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
const LANDING = "/content/Lairs/images/00%20Landing%20map.png", CELLAR = "/content/Lairs/images/01%20Cellar%20map.png", QUAY = "/content/Lairs/images/00%20Quay%20map.png";
// Words that must never reach a player: each is in the installation, in something only the DM (or one player) is told.
const HIDDEN = Object.freeze({
  forBoth: ["Mire Lurker", "Drowned Crown", "Ferryman's debt", "The bell is a lie", "secret-panel", "Slow Rot", "DM line one"],
  forTwo: ["Ada whispers to the DM", "Ada's private aside"], // said by Player One to the DM, and to somebody who is not there
});

// Only the start of a PNG is read for the size of a campaign's map.
function picture(width, height) {
  const b = Buffer.alloc(33);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(b); b.writeUInt32BE(13, 8); b.write("IHDR", 12, "ascii"); b.writeUInt32BE(width, 16); b.writeUInt32BE(height, 20);
  return b;
}
const seg = (ax, ay, bx, by) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by } });
const setup = (map, vision, doorIds) => ({ version: 1, map, vision: { ambient: "bright", walls: [], windows: [], lights: [], ...vision }, doorIds, lightIds: [] });
// A wall down the middle of the landing with the gate in it, and the secret panel in a wall behind the heroes.
const landing = setup(LANDING, { walls: [seg(0.5, 0, 0.5, 0.4), seg(0.5, 0.6, 0.5, 1)], doors: [{ ...seg(0.5, 0.4, 0.5, 0.6), state: "closed" }, { ...seg(0.1, 0.1, 0.1, 0.2), state: "closed", secret: true }] }, ["landing-gate", "secret-panel"]);
const cellar = setup(CELLAR, { ambient: "dark", doors: [{ ...seg(0.8, 0.4, 0.8, 0.6), state: "closed", darknessOnly: true }] }, ["cellar-shade"]);

function pack(dir, { id, title, rooms, damage, attackBonus, hound }) {
  const put = (rel, data) => { const f = path.join(dir, ...rel.split("/")); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof data === "string" || Buffer.isBuffer(data) ? data : JSON.stringify(data, null, 2) + "\n"); };
  put("campaign.json", { version: 1, ruleset: "5e-2014", id, title, schemaVersion: 1, templateVersion: 1, status: "published",
    features: { dynamicLighting: true, individualFog: true, interactiveDoors: true, dynamicScaling: false, splitParty: true } });
  for (const room of rooms) put("Lairs/images/" + room + " map.png", picture(1000, 1000));
  put("content/rules-catalog.json", { version: 1, entries: [{ kind: "weapon", id: "marsh-spear", name: "Marsh Spear", text: "A long reed shaft with a bone point.", damage, damageType: "piercing", attackBonus }] });
  put("Monsters/Bog Hound.md", "---\ntype: monster\nac: " + hound.ac + "\nhp: " + hound.hp + "\n---\n# Bog Hound\n\nA wet dog the size of a pony.\n");
}

// ---------- what is on the disk ----------
const sha = v => crypto.createHash("sha256").update(v).digest("hex");
function walk(dir, rel = "", out = []) {
  for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const r = rel ? rel + "/" + e.name : e.name;
    if (e.isDirectory()) walk(dir, r, out); else out.push(r);
  }
  return out;
}
function listFiles(dir) {
  return Object.fromEntries(walk(dir).map(rel => { const b = fs.readFileSync(path.join(dir, ...rel.split("/"))); return [rel, { bytes: b.length, sha256: sha(b) }]; }));
}

// ---------- values without what differs from run to run ----------
// Always: connection ids, content keys and door handles are made again at each start. With build: true also what a build draws
// anew: every id, code, key, hash made of them, moment, and the letters before an uploaded picture's name. The same thing gets
// the same label everywhere in one value, in the order the things are met, so a reference to the wrong thing is still a
// difference. Nothing is sorted, no field is left out, and a table's own order of keys is not part of a comparison.
const PER_RUN = new Set(["connection", "contentKey", "handle", "uptimeS"]);
const PER_BUILD = new Set(["joinCode", "dmKeyHash", "token", "fingerprint"]);
const PATTERNS = [
  ["entry", /^[0-9a-f]{8}$/g], // one line of an initiative order
  ["id", /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g],
  ["time", /\d{4}-\d\d-\d\dT\d\d[:-]\d\d[:-]\d\d[.-]\d{3}Z/g],
  ["game", /\bg-[0-9a-f]{10}\b/g],
  ["hash", /\b[0-9a-f]{64}\b/g],
  ["upload", /\b[0-9a-f]{6}(?=-(?:ada|ferryman)\.png)/g],
];
function normalise(value, { build = false, labels = new Map() } = {}) {
  const label = (kind, v) => { const k = kind + " " + v; if (!labels.has(k)) labels.set(k, "<" + kind + " " + ([...labels.keys()].filter(x => x.startsWith(kind + " ")).length + 1) + ">"); return labels.get(k); };
  const text = s => { if (build) for (const [kind, re] of PATTERNS) s = s.replace(re, m => (kind === "time" ? "<time>" : label(kind, m))); return s; };
  const one = (v, key) => {
    if (PER_RUN.has(key) && v !== null) return "<per run>";
    if (build && PER_BUILD.has(key) && typeof v === "string" && /^[\w-]{6,}$/.test(v)) return "<per build>";
    if (typeof v === "string") return text(v);
    if (typeof v === "number") return build && v > 1.6e12 ? "<ms>" : v;
    if (Array.isArray(v)) return v.map(x => one(x));
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [text(k), one(x, k)]));
    return v;
  };
  return one(value);
}
// The names of files are normalised as values are. A map setup's name is a hash of its map's address and a creature's or a
// campaign's file has its own name: those stay as they are; a saved hero's picture is named by its contents.
function contents(dir) {
  const labels = new Map(), out = {};
  for (const rel of walk(dir)) {
    const b = fs.readFileSync(path.join(dir, ...rel.split("/"))), name = /(^|\/)(map-configs|pictures)\//.test(rel) ? rel.replace(/g-[0-9a-f]{10}/g, "<game>") : normalise(rel, { build: true, labels });
    let v = sha(b);
    if (rel.endsWith(".json")) v = normalise(JSON.parse(b.toString("utf8")), { build: true, labels });
    out[name] = v;
  }
  return out;
}

async function until(what, check, ms = 30000) {
  const start = Date.now();
  for (;;) { const v = await check(); if (v) return v; if (Date.now() - start > ms) assert.fail("did not happen: " + what); await new Promise(r => setTimeout(r, 15)); }
}

async function build(t, { seed = 41 } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-storage-")), data = path.join(root, "data"), content = path.join(root, "content"), other = path.join(root, "reed-harbour");
  fs.mkdirSync(data);
  pack(content, { id: "lantern-valley", title: "Lantern Valley", rooms: ["00 Landing", "01 Cellar"], damage: "1d6", attackBonus: 1, hound: { ac: 12, hp: 11 } });
  pack(other, { id: "reed-harbour", title: "Reed Harbour", rooms: ["00 Quay"], damage: "2d8", attackBonus: 3, hound: { ac: 16, hp: 40 } });
  const s = server(t, { root, data, content, env: { ...diceEnv(seed), AUTH_MODE: "", DM_PASSPHRASE: "", ONE_CODE: "", CONTENT_PACKS_DIR: "" } });
  const f = { s, root, data, content, stateFile: path.join(data, "state.json"), ids: { ADA, BRAM }, maps: { LANDING, CELLAR, QUAY } };

  const answer = async (p, r, ok) => { const out = await r.text(); assert.ok(ok ? ok.includes(r.status) : r.ok, p + ": " + r.status + " " + out.slice(0, 400)); try { return JSON.parse(out); } catch { return out; } };
  f.get = async (p, headers = {}) => answer(p, await fetchTimed(s.base + p, { headers }));
  f.post = async (p, body, headers = {}) => answer(p, await fetchTimed(s.base + p, { method: "POST", headers, timeoutMs: START_GAME_MS, body: Buffer.isBuffer(body) ? body : JSON.stringify(body) }));
  // an action as a screen's page sends it. A refusal in words (200 with a message) is the caller's to look at
  f.act = (screen, a) => f.post("/api/action", a, { "x-connection": screen.id, "Content-Type": "application/json" });
  f.screen = (role, name, query = "") => s.connect(s.base + "/api/events?role=" + role + "&name=" + encodeURIComponent(name) + query, (res, done) => {
    const c = { name, messages: [], res }; let rest = "";
    res.setEncoding("utf8"); res.on("error", () => {});
    res.on("data", chunk => {
      rest += chunk;
      for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
        if (!rest.startsWith("data: ")) continue;
        const m = JSON.parse(rest.slice(6, i)); if (m.type === "ping") continue;
        c.messages.push(m);
        if (m.type === "hello") { c.hello = m; c.id = m.you.connection; done(c); }
      }
    });
    c.state = () => c.messages.filter(m => m.type === "state" || m.type === "hello").at(-1).state;
  });
  // the game is on the disk as it is now: read again until two looks a save's longest wait apart are the same
  f.settled = async (file = f.stateFile) => { let was = fs.readFileSync(file, "utf8"); await until("the game is saved and quiet", async () => { await new Promise(r => setTimeout(r, 1200)); const now = fs.readFileSync(file, "utf8"), same = now === was; was = now; return same; }); };
  f.close = async (...screens) => { for (const c of screens) c.res.destroy(); await until("the screens are gone", async () => (await f.get("/api/health")).clients === 0); };
  // dmAtWork: the DM does something (that changes nothing) before the players come. The server remembers only in memory that a DM
  // is at work, and tells the players' screens of it.
  f.screens = async ({ dmAtWork = true } = {}, query = "") => {
    const dm = await f.screen("dm", DM, query);
    if (dmAtWork) await f.act(dm, { type: "pause", on: true });
    const one = await f.screen("player", ONE, query + "&hero=" + ADA), two = await f.screen("player", TWO, query + "&hero=" + BRAM);
    return { dm, one, two };
  };
  f.capture = async how => {
    await f.settled();
    const c = await f.screens(how), out = Object.fromEntries(Object.entries(c).map(([k, x]) => [k, normalise(x.hello)]));
    await f.close(...Object.values(c)); await f.settled();
    return out;
  };
  f.restart = async () => { await s.stop(); await s.start(); };
  await s.start();

  // ---------- the first game ----------
  let { dm, one, two } = await (async () => ({ dm: await f.screen("dm", DM), one: await f.screen("player", ONE), two: await f.screen("player", TWO) }))();
  const token = name => { const x = dm.state().tokens.find(k => k.name === name); assert.ok(x, "no token " + name); return x; };
  const has = (what, check) => until(what, () => { try { return check(); } catch { return false; } });
  await f.act(dm, { type: "autoFight", on: false }); // no creature moves or starts a fight by itself
  for (const url of [LANDING, CELLAR]) await f.act(dm, { type: "grid", url, cols: 20 });
  const upload = async name => (await f.post("/api/upload", PNG, { "Content-Type": "image/png", "x-name": name, "x-connection": dm.id })).url;
  const adaPicture = await upload("ada"), ferryPicture = await upload("ferryman");
  const hero = (id, name, extra) => ({ id, name, cls: "Fighter", level: 3, hp: 22, hpMax: 28, ac: 15, speed: 30, ...extra });
  await f.act(one, { type: "sheet", sheet: hero(ADA, "Ada", { token: adaPicture, inventory: "A marsh spear and a dry pair of socks" }) });
  await f.act(two, { type: "sheet", sheet: hero(BRAM, "Bram", { cls: "Cleric", hp: 19, hpMax: 21 }) });
  await has("both heroes are on the map", () => token("Ada") && token("Bram"));
  await f.act(one, { type: "playing", id: ADA }); await f.act(two, { type: "playing", id: BRAM });
  await f.act(dm, { type: "move", id: token("Ada").id, x: 0.425, y: 0.525 });
  for (const [name, more] of [["Bog Hound", { x: 0.725, y: 0.475, hpMax: 11 }], ["Bog Hound", { x: 0.775, y: 0.575, hpMax: 11 }], ["Mire Lurker", { x: 0.925, y: 0.925, hpMax: 30, hidden: true }], ["Ferryman", { kind: "npc", x: 0.225, y: 0.825, hpMax: 9, url: ferryPicture }]])
    await f.act(dm, { type: "add", kind: "monster", map: LANDING, name, url: "", ...more });
  await has("the creatures are there", () => token("Ferryman"));
  const hounds = dm.state().tokens.filter(k => k.name === "Bog Hound");
  for (const [i, amount] of [[0, 3], [1, 7]]) await f.act(dm, { type: "encounterHP", map: LANDING, tokenId: hounds[i].id, mode: "damage", amount });
  // the rooms: setups saved by the DM, vision on at the landing, Bram in the cellar
  const mapPost = body => f.post("/api/map-configuration", body, { "x-connection": dm.id });
  await mapPost({ type: "save", url: LANDING, configuration: landing }); await mapPost({ type: "toggle", url: LANDING, enabled: true });
  await mapPost({ type: "save", url: CELLAR, configuration: cellar });
  await f.act(dm, { type: "room", id: BRAM, url: CELLAR });
  await f.post("/api/darkness-door", { map: CELLAR, id: "cellar-shade", state: "open" }, { "x-connection": dm.id });
  // Player One opens the gate, as its page does: by the handle it was sent
  const gate = await has("Player One sees the gate", () => one.state().playerDoors.markers.find(d => d.state === "closed"));
  await f.act(one, { type: "playerDoor", connection: one.id, map: LANDING, handle: gate.handle, tokenId: token("Ada").id, state: "open" });
  assert.equal((await f.get("/api/map-configuration?map=" + encodeURIComponent(LANDING), { "x-connection": dm.id })).configuration.vision.doors[0].state, "open", "the gate is open");
  // Bram's blessing on Ada, held by concentration; his wand, one of three charges spent; a secret effect
  await f.act(dm, { type: "effectApply", tokenId: token("Ada").id, sourceId: token("Bram").id, concentration: "new", instanceId: "fx-lantern-blessing", effect: { id: "lantern-blessing", name: "Lantern Blessing", duration: { kind: "rounds", rounds: 10 }, operations: [{ kind: "add", stat: "saves", value: 1 }] } });
  await f.act(dm, { type: "effectApply", tokenId: token("Bram").id, instanceId: "fx-reed-wand", effect: { id: "reed-wand", name: "Reed Wand", resource: { max: 3, recovery: "long-rest" }, operations: [{ kind: "grant", category: "spell", id: "light" }] } });
  await f.act(two, { type: "effectUse", instanceId: "fx-reed-wand", useId: "wand-use-1" });
  await f.act(dm, { type: "effectApply", tokenId: hounds[0].id, instanceId: "fx-slow-rot", secret: true, effect: { id: "slow-rot", name: "Slow Rot", operations: [{ kind: "add", stat: "ac", value: -1 }] } });
  // the party's things: one claimed, the others still the DM's
  await f.act(dm, { type: "partyLoot", op: "add", name: "Silver Reed", qty: 1, shown: true });
  await f.act(dm, { type: "partyLoot", op: "add", name: "Drowned Crown", qty: 1, note: "for the end of the evening" });
  await f.act(dm, { type: "partyCoins", op: "add", coins: { gp: 25 } });
  await f.act(dm, { type: "sessionNote", op: "add", date: "2026-01-02", title: "Ferryman's debt", text: "He owes the valley a lantern." });
  await f.act(dm, { type: "pinAdd", map: LANDING, x: 0.3, y: 0.3, title: "The bell is a lie", note: "It never rang.", shown: false });
  const reed = await has("the reed is found", () => dm.state().party.items.find(x => x.name === "Silver Reed"));
  await f.act(one, { type: "partyTake", id: reed.id, sheetId: ADA, qty: 1 });
  // what was said: to everybody, and in private
  await f.act(one, { type: "chat", text: "We should have brought a boat." });
  await f.act(one, { type: "chat", text: "Ada whispers to the DM", dmOnly: true });
  await f.act(one, { type: "chat", text: "Ada's private aside", to: ["Player Three"] });
  await f.act(dm, { type: "chat", text: "DM line one", dmOnly: true });
  // the fight: Ada first and halfway through her turn, then paused
  await f.act(dm, { type: "initRoll", map: LANDING });
  const order = await has("the fight has begun", () => dm.state().init[LANDING].order);
  let value = 20;
  for (const id of [token("Ada").id, hounds[0].id, hounds[1].id, token("Mire Lurker").id, token("Ferryman").id]) await f.act(dm, { type: "initSet", map: LANDING, id: order.find(o => o.tokenId === id).id, value: value-- });
  const now = () => f.get("/api/v1/game/state", { "x-connection": dm.id }); // the game itself: a screen may be one message behind
  const up = async () => { const it = (await now()).init[LANDING]; return it.order[it.turn].tokenId === token("Ada").id; };
  for (let i = 0; i < 6 && !(await up()); i++) await f.act(dm, { type: "initNext", map: LANDING });
  await f.act(one, { type: "move", id: token("Ada").id, x: 0.475, y: 0.525 });
  await f.act(one, { type: "turnMark", map: LANDING, sheetId: ADA, part: "action", used: true });
  await f.act(dm, { type: "pause", on: true });
  assert.ok((await now()).paused && (await up()), "the fight is paused on Ada's turn");
  await f.post("/api/v1/game/backups", {}, { "x-connection": dm.id });

  // ---------- the second game ----------
  const zip = path.join(root, "reed-harbour.zip"); Package.exportZip(other, zip, { top: "reed-harbour" });
  const { campaign } = await f.post("/api/library/import", fs.readFileSync(zip));
  const { game, dmKey } = await f.post("/api/games", { campaign: campaign.ref, name: "Harbour night" });
  const key = "&gamekey=" + encodeURIComponent(dmKey);
  Object.assign(f, { second: { id: game.id, dmKey, joinCode: game.joinCode, stateFile: path.join(data, "games", game.id, "state.json") } });
  dm = await f.screen("dm", DM, key); one = await f.screen("player", ONE, "&code=" + game.joinCode);
  await f.act(one, { type: "heroLoad", id: ADA });
  await f.settled(f.second.stateFile); // the saved heroes look at a hero of a new game once without keeping it: Ada grows after that
  await f.act(dm, { type: "sheetPatch", id: ADA, patch: { level: 4, hpMax: 36 } });
  await f.act(dm, { type: "add", kind: "monster", map: QUAY, name: "Bog Hound", url: "", x: 0.5, y: 0.5, hpMax: 40 });
  await f.act(one, { type: "chat", text: "The harbour smells of tar." });
  await has("Ada has grown in the second game", () => dm.state().sheets.find(x => x.id === ADA).hpMax === 36 && token("Bog Hound"));
  await f.settled(f.second.stateFile);

  // ---------- the Ferryman's picture is lost while its game is not open; back to the first game ----------
  fs.unlinkSync(path.join(data, "uploads", decodeURIComponent(ferryPicture.slice("/uploads/".length))));
  await f.post("/api/games/main/resume", {}, { "x-game-key": dmKey });
  await f.settled();
  Object.assign(f, { pictures: { ada: adaPicture, ferryman: ferryPicture } });
  return f;
}

module.exports = { build, listFiles, contents, normalise, until, HIDDEN, ADA, BRAM, LANDING, CELLAR, QUAY };
