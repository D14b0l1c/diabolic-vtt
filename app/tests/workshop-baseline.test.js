// Run from repository root: node --test app/tests/workshop-baseline.test.js
// What the server does today with shared rules content, before a versioned route for homebrew files is added: the rules reads
// of two games in both identity modes, which file each importer takes, what a hero with homebrew carries into another game,
// and that looking changes no file. Nothing here is new behaviour. A later change that alters one of these answers changes its
// assertion on purpose. The recorded answers are in fixtures/workshop-baseline.json (invented entries and SRD 5.1 material, see
// LICENSE-SRD.md).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { game, until } = require("./auth-kit.js");
const { START_GAME_MS } = require("./server-test-kit.js");

const RECORDED = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "workshop-baseline.json"), "utf8"));
const MODES = ["trusted", "protected"];
const plain = v => JSON.parse(JSON.stringify(v));
const code = body => body && body.error && body.error.code;

// The campaign's own entries. Game B is started after the campaign changed: same id, other numbers, and one entry more.
const packOf = (weight, ...more) => JSON.stringify({ version: 1, entries: [
  { kind: "item", id: "signal-lens", name: "Signal Lens", text: "Flash a signal across the harbor.", weight },
  { kind: "spell", id: "harbor-glow", name: "Harbor Glow", text: "A buoy shines.", level: 1, school: "evocation", castingTime: "1 action", range: "60 feet", components: ["V", "S"], duration: "1 hour", classes: ["wizard"] },
  { kind: "ability", id: "harbor-secret", name: "Harbor Secret", text: "The harbormaster is a mimic.", dmOnly: true }, ...more] });

// Two games of one campaign on one server, in either identity mode, A running. Every request goes through as(who).
async function table(t, mode) {
  const s = await game(t, { mode }), file = path.join(s.content, "content", "rules-catalog.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const cookies = {}, keys = {}, games = {};
  if (mode === "protected") { cookies.dm = await s.dmLogin(); cookies.player = (await s.player(cookies.dm, "Player One")).cookie; }
  const x = { s, mode, games, screens: {}, get key() { return Object.values(keys).join(","); } };
  // who: "dm", "player" (both with their open screen) or "nobody" (no session and no screen)
  x.ask = (who, p, { headers, ...o } = {}) => s.req(p, { cookie: cookies[who], ...o,
    headers: { ...(x.screens[who] ? { "x-connection": x.screens[who].id } : {}), ...(who === "dm" && x.key ? { "x-game-key": x.key } : {}), ...headers } });
  x.act = async (who, a) => { const [status, body] = await x.ask(who, "/api/action", { method: "POST", body: a }); assert.ok(status === 200 || status === 204, a.type + ": " + status + " " + JSON.stringify(body)); return body; };
  x.join = async g => {
    x.screens.dm = await s.screen(cookies.dm, "role=dm&name=DM" + (keys[g.label] ? "&gamekey=" + encodeURIComponent(keys[g.label]) : ""));
    x.screens.player = await s.screen(cookies.player, "role=player&name=" + encodeURIComponent("Player One") + "&code=" + g.code);
    for (const who of ["dm", "player"]) assert.ok(x.screens[who].id, who + " joined " + g.label);
  };
  x.play = async g => { const [status, body] = await x.ask("dm", "/api/games/" + g.id + "/resume", { method: "POST" }); assert.equal(status, 200, JSON.stringify(body)); await x.join(g); };
  for (const [label, pack] of [["A", packOf(1)], ["B", packOf(3, { kind: "item", id: "tide-chart", name: "Tide Chart", text: "", weight: 0.5 })]]) {
    fs.writeFileSync(file, pack);
    const [, [campaign]] = await x.ask("dm", "/api/library/campaigns");
    const [status, made] = await x.ask("dm", "/api/games", { method: "POST", body: { campaign: campaign.ref, name: "Table " + label } });
    assert.equal(status, 201, JSON.stringify(made));
    if (made.dmKey) keys[label] = made.dmKey;
    games[label] = { label, id: made.game.id, code: made.game.joinCode, dir: path.join(s.data, "games", made.game.id) };
  }
  await x.play(games.A);
  return x;
}
const rules = async (x, who, query, name = "/api") => (await x.ask(who, name + "/rules-catalog" + query)).slice(0, 2);
const own = async (x, who, kind, more = "") => (await rules(x, who, "?kind=" + kind + more))[1].options.filter(o => o.source !== "srd");

// Every file under a folder with a hash of its bytes.
function files(dir, out = {}, under = "") {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = under + e.name, full = path.join(dir, e.name);
    if (e.isDirectory()) { out[rel + "/"] = "folder"; files(full, out, rel + "/"); }
    else out[rel] = crypto.createHash("sha256").update(fs.readFileSync(full)).digest("hex");
  }
  return out;
}


// ----- the rules reads -----
for (const mode of MODES) test(mode + ": the rules catalog answers as recorded, the same under /api and /api/v1", { timeout: START_GAME_MS }, async t => {
  const x = await table(t, mode);
  if (mode === "protected") for (const q of ["", "?kind=item", "/entry?id=campaign:item:signal-lens"]) {
    const [status, body] = await rules(x, "nobody", q);
    assert.deepEqual([status, code(body)], [401, "AUTH_REQUIRED"], q);
  }
  for (const who of mode === "protected" ? ["player", "dm"] : ["nobody", "player", "dm"]) {
    const same = async q => { const old = await rules(x, who, q); assert.deepEqual(await rules(x, who, q, "/api/v1"), old, who + " " + q); return old; };
    assert.deepEqual(await same(""), [200, { kinds: RECORDED.kinds }], who);
    for (const { kind, count } of RECORDED.kinds) {
      const [status, body] = await same("?kind=" + kind);
      assert.deepEqual([status, Object.keys(body), body.kind, body.options.length], [200, ["kind", "options"], kind, count]);
      assert.deepEqual([...new Set(body.options.flatMap(o => Object.keys(o)))].sort(), RECORDED.fields[kind], who + ": the fields of " + kind);
    }
    for (const entry of RECORDED.entries) assert.deepEqual(await same("/entry?id=" + entry.id), [200, entry]);
    assert.deepEqual(await same("?kind=subclass"), [400, { error: { code: "UNKNOWN_KIND", message: "Unknown kind" } }]);
    assert.deepEqual(await same("/entry?id=hb-harbor-lab:item:signal-lens"), [404, { error: { code: "NO_ENTRY", message: "No such entry" } }]);
  }
});

for (const mode of MODES) test(mode + ": an entry for the DM only is told to " + (mode === "protected" ? "the DM's session alone" : "whoever asks with role=dm"), { timeout: START_GAME_MS }, async t => {
  const x = await table(t, mode), id = "campaign:ability:harbor-secret";
  for (const who of ["player", "dm"]) {
    const told = mode === "trusted" || who === "dm";
    assert.deepEqual(await own(x, who, "ability"), [], who + " without role=dm");
    assert.deepEqual((await own(x, who, "ability", "&role=dm")).map(o => o.id), told ? [id] : [], who + " with role=dm");
    assert.equal((await rules(x, who, "/entry?id=" + id))[0], 404);
    assert.equal((await rules(x, who, "/entry?id=" + id + "&role=dm"))[0], told ? 200 : 404);
  }
});

for (const mode of MODES) test(mode + ": each game keeps its own campaign entries and its own custom entries; a read is always of the running game", { timeout: START_GAME_MS }, async t => {
  const x = await table(t, mode), weights = async who => (await own(x, who, "item")).map(o => [o.name, o.weight]);
  await x.act("player", { type: "customAdd", entry: { kind: "spell", name: "Undertow", text: "Pulls.", level: 1 } });
  assert.deepEqual(await weights("player"), [["Signal Lens", 1]], "A was started from the older campaign");
  assert.deepEqual((await own(x, "player", "spell")).map(o => o.name).sort(), ["Harbor Glow", "Undertow"]);
  const left = x.screens.player;
  await x.play(x.games.B);
  assert.deepEqual(await weights("player"), [["Signal Lens", 3], ["Tide Chart", 0.5]], "the same id, other numbers");
  assert.deepEqual((await own(x, "player", "spell")).map(o => o.name), ["Harbor Glow"], "A's custom spell is not in B");
  // a read names no game: the screen left behind in A is answered with B's entries, although its actions are refused
  const now = x.screens.player; x.screens.player = left;
  assert.deepEqual(await weights("player"), [["Signal Lens", 3], ["Tide Chart", 0.5]]);
  const [status, body] = await x.ask("player", "/api/action", { method: "POST", body: { type: "customAdd", entry: { kind: "item", name: "Late" } } });
  assert.deepEqual([status, code(body)], [409, "STALE_CONNECTION"]);
  x.screens.player = now;
  await x.play(x.games.A);
  assert.deepEqual(await weights("player"), [["Signal Lens", 1]]);
  assert.deepEqual((await own(x, "player", "spell")).map(o => o.name).sort(), ["Harbor Glow", "Undertow"]);
});

for (const mode of MODES) test(mode + ": reading the rules, the saved heroes and the exports changes no file", { timeout: START_GAME_MS }, async t => {
  const x = await table(t, mode), [, [campaign]] = await x.ask("dm", "/api/library/campaigns"), ref = encodeURIComponent(campaign.ref);
  await x.act("player", { type: "sheet", sheet: { id: "hero-000001", name: "Marin", cls: "Fighter", level: 1, hp: 9, hpMax: 9 } });
  await until("the hero is saved", () => (x.saved = fs.readdirSync(path.join(x.s.data, "saved-heroes"))).some(f => f.endsWith(".json")));
  const before = files(x.s.data), content = files(x.s.content);
  for (const p of ["/api/rules-catalog", ...RECORDED.kinds.map(k => "/api/rules-catalog?role=dm&text=1&kind=" + k.kind), "/api/rules-catalog/entry?id=campaign:item:signal-lens",
    "/api/saved-heroes", "/api/map-setups/export", "/api/library/validate?ref=" + ref, "/api/library/export?ref=" + ref]) assert.equal((await x.ask("dm", p))[0], 200, p);
  await until("a passing file is gone again", () => JSON.stringify(files(x.s.data)) === JSON.stringify(before));
  assert.deepEqual(files(x.s.content), content);
});

// ----- the addresses a homebrew route may take -----
for (const mode of MODES) test(mode + ": with the Workshop off, no workshop or capabilities address is answered, under any spelling", { timeout: START_GAME_MS }, async t => {
  const x = await table(t, mode);
  const want = { nobody: mode === "protected" ? [401, "AUTH_REQUIRED"] : [404, "NOT_FOUND"], player: mode === "protected" ? [403, "DM_REQUIRED"] : [404, "NOT_FOUND"], dm: [404, "NOT_FOUND"] };
  for (const p of ["/api/v1/workshop", "/api/v1/workshop/capabilities", "/api/workshop", "/api/workshop/capabilities", "/api/v1/v1/workshop", "/api/v1/workshopping", "/api/capabilities", "/api/v1/capabilities"])
    for (const method of ["GET", "POST"]) for (const who of Object.keys(want)) {
      const [status, body] = await x.ask(who, p, { method, ...(method === "POST" ? { body: {} } : {}) });
      // the one address a player may ask (engine/authorization.js) is not refused to a signed-in player: it is not there
      const wanted = who === "player" && p === "/api/v1/workshop/capabilities" ? [404, "NOT_FOUND"] : want[who];
      assert.deepEqual([status, code(body)], wanted, who + " " + method + " " + p);
    }
});

// ----- which file each importer takes -----
const HOMEBREW = JSON.stringify({ format: "diabolic-vtt-homebrew", schemaVersion: 1, source: { id: "harbor-lab", author: "Harbor Lab", sharing: "private" }, packVersion: "1.0.0", ruleset: "5e-2014",
  entries: [{ kind: "item", id: "signal-lens", name: "Signal Lens", data: { weightLb: 1, text: "Flash a signal across the harbor." } }] });
const CSV = "kind,id,name,weightLb\nitem,signal-lens,Signal Lens,1\n";
const send = async (x, p, bytes) => {
  const r = await fetch(x.s.base + p, { method: "POST", body: bytes, headers: { "x-connection": x.screens.dm.id, "x-game-key": x.key } });
  return [r.status, await r.json()];
};

test("each importer takes its own kind of file; the ZIP and room-setup importers turn every other kind away", { timeout: START_GAME_MS }, async t => {
  const x = await table(t, "trusted"), [, [campaign]] = await x.ask("dm", "/api/library/campaigns");
  const bytes = async p => Buffer.from(await (await fetch(x.s.base + p, { headers: { "x-connection": x.screens.dm.id } })).arrayBuffer());
  const kinds = { zip: await bytes("/api/library/export?ref=" + encodeURIComponent(campaign.ref)), save: fs.readFileSync(path.join(x.games.A.dir, "state.json")),
    setups: await bytes("/api/map-setups/export"), rules: packOf(1), homebrew: HOMEBREW, csv: CSV };
  for (const [kind, file] of Object.entries(kinds)) {
    const [zip, zipSaid] = await send(x, "/api/library/import?step=check", file);
    assert.deepEqual([zip, code(zipSaid)], kind === "zip" ? [200, undefined] : [400, "BAD_PACKAGE"], kind + " as a campaign");
    const [setups, said] = await send(x, "/api/map-setups/import?step=check", file);
    assert.deepEqual([setups, said.loaded, said.rooms], [200, false, []], kind + " as room setups");
    assert.deepEqual(said.problems, kind === "setups" ? [] : [["zip", "csv"].includes(kind) ? "The map setup bundle is not valid JSON." : "This is not a map setup bundle."], kind);
    if (kind === "zip" || kind === "csv") { const [status, body] = await send(x, "/api/v1/game/backups/import", file); assert.deepEqual([status, code(body)], [400, "BAD_BACKUP"], kind + " as a saved game"); }
  }
});

// Desired: a file that is not a saved game is refused, as a ZIP or a CSV is.
test("today: any JSON object is stored as a saved game, and restoring a homebrew file empties the table (a copy of the game is kept first)", { timeout: START_GAME_MS }, async t => {
  const x = await table(t, "trusted"), state = async () => (await x.ask("dm", "/api/v1/game/state"))[1];
  await x.act("player", { type: "sheet", sheet: { id: "hero-000001", name: "Marin", cls: "Fighter", level: 1, hp: 9, hpMax: 9 } });
  for (const file of [packOf(1), HOMEBREW]) {
    const [status, made] = await send(x, "/api/v1/game/backups/import", file);
    assert.deepEqual([status, made.warnings], [201, []], "not desired: taken without a word");
    x.made = made.id;
  }
  assert.deepEqual((await state()).sheets.map(h => h.name), ["Marin"], "importing alone changes nothing at the table");
  assert.equal((await x.ask("dm", "/api/v1/game/backups/" + x.made + "/restore", { method: "POST" }))[0], 200);
  assert.deepEqual((await state()).sheets, [], "not desired: the heroes are gone from the table");
  const [, list] = await x.ask("dm", "/api/v1/game/backups"), kept = (list.backups || list).find(b => b.kind === "before-restore");
  assert.equal((await x.ask("dm", "/api/v1/game/backups/" + kept.id + "/restore", { method: "POST" }))[0], 200);
  assert.deepEqual((await state()).sheets.map(h => h.name), ["Marin"], "the copy made before the restore brings them back");
});

test("the limits a homebrew file must fit before it can reach today's screens", () => {
  const { name, text, packText, packEntries, custom, customPerPlayer } = require("../engine/rules-catalog.js").LIMITS;
  assert.deepEqual({ name, text, packText, packEntries, custom, customPerPlayer }, { name: 80, text: 6000, packText: 16000, packEntries: 1500, custom: 400, customPerPlayer: 100 });
  const Bundle = require("../engine/map-setup-bundle.js");
  assert.deepEqual([Bundle.FORMAT, Bundle.VERSION, Bundle.MAX_ENTRIES, Bundle.MAX_BYTES], ["diabolic-vtt-map-setup", 1, 200, 5 * 1024 * 1024]);
  assert.deepEqual({ ...require("../engine/campaign-package.js").LIMITS }, { entries: 5000, bytes: 300e6, zipBytes: 200e6, nameChars: 240 });
});

// Desired: with a passphrase set, role=dm is worth something only from a DM's screen.
test("today: on an open table DM_PASSPHRASE closes the campaign library to players, but not the rules entries for the DM only", { timeout: START_GAME_MS }, async t => {
  for (const [env, library] of [[{}, 200], [{ DM_PASSPHRASE: "lantern and key" }, 403]]) {
    const s = await game(t, { mode: "trusted", env }), file = path.join(s.content, "content", "rules-catalog.json");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, packOf(1));
    await s.stop(); await s.start(); // the pack is read again
    const player = await s.screen(null, "role=player&name=Ann"), headers = { "x-connection": player.id };
    assert.equal((await s.req("/api/library/export?ref=mounted/diabolic-vtt", { headers }))[0], library, "the whole campaign, DM notes included");
    const [status, body] = await s.req("/api/rules-catalog/entry?role=dm&id=campaign:ability:harbor-secret", { headers });
    assert.deepEqual([status, body.name], [200, "Harbor Secret"], "not desired with a passphrase");
  }
});

// ----- a hero with homebrew in another game -----
const build = (...equipment) => ({ version: 1, ruleset: "5e-2014", race: { id: "human", choices: { language: ["Elvish"] } }, backgroundId: "acolyte", background: { languages: ["Dwarvish", "Giant"] },
  baseAbilities: { str: 15, dex: 13, con: 14, int: 10, wis: 12, cha: 8 }, advancement: [{ classId: "fighter" }],
  choices: { skills: { fighter: ["Athletics", "Perception"] }, options: { fighter: { "fighting-style": ["defense"] } } }, equipment });

// Desired: whoever loads the hero is told which things this game does not have, and nothing changes unseen.
for (const mode of MODES) test("today: " + mode + ": a hero loaded into a game without its homebrew armor loses the armor's AC and nobody is told; its own game keeps it", { timeout: START_GAME_MS }, async t => {
  const x = await table(t, mode), hero = async () => (await x.ask("dm", "/api/v1/game/state"))[1].sheets.find(h => h.id === "hero-000001");
  await x.act("player", { type: "customAdd", entry: { kind: "armor", name: "Reef Plate", text: "Coral.", category: "heavy", baseAc: 17, dex: "none" } });
  const [{ id: plate }] = await own(x, "player", "armor"), wears = [{ id: plate, equipped: true }, "longsword", "campaign:item:signal-lens"];
  await x.act("player", { type: "sheet", sheet: { id: "hero-000001", name: "Marin", build: build(...wears) } });
  assert.deepEqual([(await hero()).ac, (await hero()).inventory], [18, "Reef Plate\nLongsword\nSignal Lens"]);
  await until("the hero is saved", () => fs.existsSync(path.join(x.s.data, "saved-heroes")));
  await x.play(x.games.B);
  assert.deepEqual(await x.act("player", { type: "heroLoad", id: "hero-000001" }), { id: "hero-000001" }, "not desired: no message");
  const there = await hero();
  assert.equal(there.ac, 12, "not desired: unarmored");
  assert.match(there.inventory, /^Custom:armor:reef Plate \w{6}\nLongsword\nSignal Lens$/, "not desired: the id is shown as a name");
  assert.deepEqual(plain(there.build.equipment), wears, "the id is kept, so the choice is not lost");
  assert.equal((await rules(x, "dm", "/entry?role=dm&id=" + plate))[0], 404);
  await x.play(x.games.A);
  assert.deepEqual([(await hero()).ac, (await hero()).inventory], [18, "Reef Plate\nLongsword\nSignal Lens"]);
});
