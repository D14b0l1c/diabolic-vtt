// Run from repository root: node --test app/tests/combat-in-every-campaign.test.js
// The actions in combat and the order of combat belong to the ruleset, not to a campaign: a game of every kind of campaign that
// plays 5e-2014 has them without a setting. The same fight is played in a game of Halloween Haunted Mansion, of Winter Wonderland,
// of a campaign a DM made in the Creator and of one imported from a ZIP. (With the database: tests/on-database/run.js with this file's name.)
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Rulesets = require("../engine/rulesets.js");
const CampaignManifest = require("../engine/campaign-manifest.js");
const Package = require("../engine/campaign-package.js");
const { server, fetchTimed, START_GAME_MS } = require("./server-test-kit.js");
const { until } = require("./api-test-kit.js");
const { diceEnv } = require("./seeded-dice.js");

const REPO = path.join(__dirname, "..", ".."), STARTER = path.join(REPO, "VTT Engine", "Starter Campaign");
const files = (dir, rel = "") => fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap(e => e.isDirectory() ? files(dir, path.posix.join(rel, e.name)) : [path.posix.join(rel, e.name)]);
const HERO = { id: "hero-every-a", name: "Hero A", cls: "Fighter", level: 3, hp: 60, hpMax: 60, ac: 14, speed: 30, abil: { str: 16, dex: 30, con: 14, int: 10, wis: 10, cha: 10 }, skills: { Stealth: 2 }, spells: "Spell slots: one level 3. Fireball", attacks: [{ name: "Longsword", hit: 7, dmg: "1d8+3 slashing" }] };

// A server with this pack mounted: post, and a screen that keeps what it is sent.
async function running(t, content) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-every-")), data = path.join(root, "data"); fs.mkdirSync(data);
  const s = server(t, { root, data, content, books: path.join(data, "no-books"), env: diceEnv(7, { 20: 15 }) }); // every d20 shows 15
  await s.start();
  const f = { s };
  f.post = async (p, body, headers = {}) => {
    const r = await fetchTimed(s.base + p, { timeoutMs: START_GAME_MS, method: "POST", headers: { "content-type": "application/json", ...headers }, body: Buffer.isBuffer(body) ? body : JSON.stringify(body) }), text = await r.text();
    assert.ok(r.status < 300, p + ": " + r.status + " " + text);
    try { return JSON.parse(text); } catch { return text; }
  };
  f.screen = (role, name, query) => s.connect(s.base + "/api/events?role=" + role + "&name=" + encodeURIComponent(name) + query, (res, done) => {
    const sc = { messages: [], raw: "" }; let rest = ""; res.setEncoding("utf8");
    res.on("data", chunk => {
      rest += chunk;
      for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
        const line = rest.slice(0, i); if (!line.startsWith("data: ")) continue;
        const m = JSON.parse(line.slice(6)); if (m.type === "ping") continue;
        if (m.type === "state") sc.last = m.state; else if (m.type === "chat") sc.messages.push(m.entry);
        if (m.type === "hello") { sc.last = m.state; sc.id = m.you.connection; done(sc); }
      }
    });
    sc.act = a => f.post("/api/action", a, { "x-connection": sc.id });
  });
  return f;
}
const start = (f, ref, headers) => f.post("/api/games", { campaign: ref, name: "One fight" }, headers);
const shipped = name => async t => {
  const f = await running(t, path.join(REPO, "campaigns", name)), [c] = await (await fetchTimed(f.s.base + "/api/library/campaigns")).json();
  return { f, made: await start(f, c.ref) };
};
const KINDS = {
  "Halloween Haunted Mansion": shipped("halloween-haunted-mansion"),
  "Winter Wonderland": shipped("winter-wonderland"),
  "a campaign made by a DM": async t => {
    const f = await running(t, STARTER), { ref } = await f.post("/api/library/campaigns", { title: "Bog Tales" });
    const draft = await f.post("/api/games", { campaign: ref, mode: "authoring" }), dm = await f.screen("dm", "Builder", "&gamekey=" + encodeURIComponent(draft.dmKey)), key = { "x-game-key": draft.dmKey };
    await f.post("/api/map-upload", fs.readFileSync(path.join(STARTER, files(STARTER).find(n => / map\.png$/.test(n)))), { "content-type": "image/png", "x-connection": dm.id, "x-map-name": "Bog" });
    await f.post("/api/creator/creature", { role: "monster", name: "Bog Wraith", ac: 11, hp: 16, attacks: [{ name: "Cold Touch", kind: "melee", damage: "1d6+2", damageType: "cold" }] }, { "x-connection": dm.id });
    await f.post("/api/games/" + draft.game.id + "/save-to-library", {}, key);
    return { f, made: await start(f, ref, key) };
  },
  "an imported campaign": async t => {
    const f = await running(t, STARTER), zip = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "vtt-every-zip-")), "a.zip");
    t.after(() => fs.rmSync(path.dirname(zip), { recursive: true, force: true }));
    Package.writeZip(zip, files(STARTER).map(name => ({ name: "My Tale/" + name, read: () => fs.readFileSync(path.join(STARTER, name)) })));
    const { id } = await f.post("/api/library/import?leave=1&title=My%20Tale", fs.readFileSync(zip), { "content-type": "application/zip" });
    return { f, made: await start(f, "custom/" + id) };
  },
};

for (const [kind, open] of Object.entries(KINDS)) test("the 5e order of combat and actions in combat, in " + kind, { concurrency: 2 }, async t => {
  const { f, made } = await open(t);
  const dm = await f.screen("dm", "Test DM", "&gamekey=" + encodeURIComponent(made.dmKey)), dmDo = async a => { await dm.act(a); await now(); };
  let marks = 0, one = null;
  const now = async () => { const text = "sync " + (++marks); await dm.act({ type: "chat", text }); for (const c of [dm, one]) if (c) await until("a screen is up to date", () => c.messages.some(m => m.text === text)); };
  await dmDo({ type: "autoFight", on: false });
  await dmDo({ type: "sheet", owner: "Player One", sheet: HERO });
  one = await f.screen("player", "Player One", "&hero=" + HERO.id + "&code=" + made.game.joinCode);
  const token = name => dm.last.tokens.find(k => k.name === name), me = token("Hero A"), map = me.map;
  const hero = async a => { const out = await one.act(a); await now(); return out; }, press = (key, name = "Hero A") => hero({ type: "fightDo", key, targetId: token(name).id });
  const card = async name => (await hero({ type: "fightCard", targetId: token(name).id })).card.choices;
  const it = () => dm.last.init[map], entry = name => it().order.find(o => o.name === name);
  const turn = async name => { for (let i = 0; i < 6 && it().order[it().turn].name !== name; i++) await dmDo({ type: "initNext", map }); assert.equal(it().order[it().turn].name, name); };
  for (const k of dm.last.tokens.filter(k => k.map === map && k.id !== me.id)) await dm.act({ type: "remove", id: k.id });
  await now();

  // surprise, and one roll for identical monsters
  await press("trick:hide");
  const grid = 1 / (dm.last.grids?.[map]?.cols || 28);
  for (const [n, dx] of [["Goblin 1", 1], ["Goblin 2", -1]]) await dmDo({ type: "add", map, url: "", name: n, kind: "monster", x: me.x + dx * grid, y: me.y, hpMax: 90 });
  await dmDo({ type: "initAsk", map }); await hero({ type: "initMine", sheetId: HERO.id });
  assert.deepEqual([entry("Goblin 1").die, entry("Goblin 1").value], [entry("Goblin 2").die, entry("Goblin 2").value]);
  assert.ok(dm.messages.some(m => /^Surprise! Goblin 1, Goblin 2 are caught off guard/.test(m.text)), "the sneaking hero surprises them");
  await turn("Hero A"); await press("atk:0", "Goblin 1"); // (which gives away where the hero is)
  await dmDo({ type: "initNext", map });
  assert.deepEqual([it().order[it().turn].name, it().round], ["Hero A", 2], "they miss their first turn");

  // the hero's actions
  const own = await card("Hero A"), foe = await card("Goblin 1");
  for (const key of ["trick:dash", "trick:disengage", "trick:dodge", "trick:ready", "trick:object", "trick:search:Perception"]) assert.ok(own.some(c => c.key === key), key);
  for (const key of ["atk:0", "trick:help"]) assert.ok(foe.some(c => c.key === key), key);
  await press("trick:dodge"); await hero({ type: "roll", expr: "1d20+2", label: "Hero A: Dexterity save" });
  assert.equal(dm.messages.filter(m => m.roll).at(-1).roll.adv, "adv", "Dodge");
  // the monsters'
  await turn("Goblin 1");
  await dmDo({ type: "monsterAct", map, key: "help" }); assert.equal(entry("Hero A").helped, token("Goblin 1").id);
  await turn("Goblin 2"); await dmDo({ type: "monsterAct", map, key: "dodge" }); assert.equal(entry("Goblin 2").dodge, true);
  await turn("Hero A"); await press("atk:0", "Goblin 2");
  assert.equal(dm.messages.filter(m => m.roll && /^1d20/.test(m.roll.expr)).at(-1).roll.adv, "dis", "an attack on a monster that dodges");
  // a campaign's own number wins over the roll (a villain that always acts at 20): what the DM sets stays
  await dmDo({ type: "initSet", map, id: entry("Goblin 2").id, value: 20 });
  assert.equal(entry("Goblin 2").value, 20); assert.notEqual(entry("Goblin 1").value, 20);
  // a spell with an area catches everybody in it, by one roll, and the player is told who before it is cast
  await dmDo({ type: "sheet", owner: "Player Two", sheet: { id: "hero-every-b", name: "Hero B", cls: "Fighter", level: 3, hp: 90, hpMax: 90, ac: 14, speed: 30, abil: { str: 10, dex: 1, con: 10, int: 10, wis: 10, cha: 10 } } });
  await dmDo({ type: "move", id: token("Hero B").id, x: token("Goblin 1").x, y: token("Goblin 1").y });
  if (it()) { await dmDo({ type: "initEnd", map }); await now(); }
  await dmDo({ type: "initRoll", map }); if (it().waiting) await hero({ type: "initMine", sheetId: HERO.id });
  await turn("Hero A");
  const goblins = ["Goblin 1", "Goblin 2"], at = { id: token("Goblin 1").id }, health = goblins.map(n => token(n).hp ?? 90), key = (await card("Goblin 1")).find(c => c.label === "Cast Fireball");
  assert.equal(key.area, "20-foot ball");
  const { aim } = await hero({ type: "fightAim", key: key.key, targetId: at.id, at });
  assert.match(aim.words, /^Catches 2 monsters, .*Hero B/);
  await hero({ type: "fightDo", key: key.key, targetId: at.id, at });
  const thrown = dm.messages.filter(m => m.roll && /Fireball damage/.test(m.label || "")), full = thrown.at(-1).roll.total, hurt = goblins.map((n, i) => health[i] - token(n).hp);
  assert.equal(thrown.length, 1); for (const n of hurt) assert.ok(n === full || n === Math.floor(full / 2) || n === full * 2, n + " of " + full);
  assert.ok(dm.last.sheets.find(s => s.id === "hero-every-b").hp < 90, "a friend in it is hurt too");
});

test("which rules a campaign plays is written in its campaign.json: one with none named is 5e-2014, any other ruleset is refused", () => {
  assert.equal(Rulesets.DEFAULT, "5e-2014");
  for (const dir of [path.join(REPO, "campaigns", "winter-wonderland"), STARTER]) assert.equal(JSON.parse(fs.readFileSync(path.join(dir, "campaign.json"), "utf8")).ruleset, Rulesets.DEFAULT, dir);
  assert.equal(fs.existsSync(path.join(REPO, "campaigns", "halloween-haunted-mansion", "campaign.json")), false, "Halloween has no campaign.json, and plays the default");
  const mine = JSON.parse(fs.readFileSync(path.join(STARTER, "campaign.json"), "utf8"));
  assert.equal(CampaignManifest.normalizeManifest(mine).ruleset, Rulesets.DEFAULT);
  assert.throws(() => CampaignManifest.normalizeManifest({ ...mine, ruleset: "another-game" }), /Unsupported/);
});
