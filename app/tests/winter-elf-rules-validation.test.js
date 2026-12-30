// Run from repository root: node --test app/tests/winter-elf-rules-validation.test.js
// The Corrupted Elf of Winter Wonderland, validated against the campaign's own data (campaign.json "creatureForms", the eleven
// region setups in content/map-configs and the Corrupted Elf notes), on a running server with the pack as its content.
// Ten scenarios, one test or more each:
//   1 a boundary crossing activates the right form      6 repeated crossings heal and reward nothing
//   2 crossing back restores the previous form          7 a split party sees consistent behaviour
//   3 staying inside a region changes nothing           8 save and reload keep the form and the encounter state
//   4 the Central Convergence activates the sixth form  9 several observers see the same state, and only the players' part
//   5 a crossing in combat follows the approved rules  10 level scaling: the approved statistics and unlock levels (the notes)
// The rulings they hold to are the notes' own and the design review's of 2026-12-16 (a defeated elf keeps its form; effects
// already imposed run on; the Convergence influence is rolled on entry and at the start of each of its turns; players who can
// see the elf are told the influence by name, never the die; nothing is ever restored by a change).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const CreatureForms = require("../engine/creature-forms.js");
const MapRegions = require("../engine/map-regions.js");
const Terrain = require("../engine/terrain.js");
const MapConfiguration = require("../engine/map-configuration.js");
const Manifest = require("../engine/campaign-manifest.js");
const vm = require("node:vm");
const { server, fetchTimed: fetch, actionHeaders } = require("./server-test-kit.js");

const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
const readJson = (...p) => JSON.parse(fs.readFileSync(path.join(pack, ...p), "utf8"));
const note = (...p) => fs.readFileSync(path.join(pack, ...p), "utf8");
const skip = !fs.existsSync(path.join(pack, "campaign.json")) && "the Winter Wonderland pack is not in this checkout";
const urlOf = rel => "/content/" + encodeURI(rel);
const TAGS = ["spirit", "air", "fire", "earth", "water", "convergence"];
const manifest = skip ? null : Manifest.normalizeManifest(readJson("campaign.json"), () => {});
const ELF = skip ? null : manifest.creatureForms.find(c => c.creature === "Corrupted Elf");
const formOf = tag => ELF.forms.find(f => f.tag === tag);
const tokenUrl = tag => urlOf(formOf(tag).token);
const nameOf = tag => "Corrupted Elf - " + formOf(tag).name;
const setups = skip ? [] : fs.readdirSync(path.join(pack, "content", "map-configs")).filter(f => f.endsWith(".json")).sort()
  .map(f => ({ file: f, ...readJson("content", "map-configs", f) })).filter(c => Array.isArray(c.regions) && c.regions.length);
// a road has two sides, each drawn as one or more areas of whole squares: the first area is one side's, the last the other's
const sides = list => [list[0], list[list.length - 1]];
const roads = setups.filter(c => new Set(c.regions.map(r => r.tag)).size === 2), center = setups.find(c => c.regions.some(r => r.tag === "convergence"));
// a road map is 36 squares wide and 24 high: the centre of a square, in fractions of the picture
const sq = (col, row = 12) => ({ x: (col - 0.5) / 36, y: (row - 0.5) / 24 });
// Each road is drawn as it lies in the village, so its boundary is a line across that road. roadSq(road)(col, row) keeps the
// old reading of a column: 1-20 is the first district's side and 21-36 the second's, with 20 and 21 the two squares that meet
// at the boundary. Squares are taken from the road itself (the ground that is not deep snow).
function roadSq(c) {
  const [a, b] = sides(c.regions), open = [];
  for (let col = 1; col <= 36; col++) for (let row = 1; row <= 24; row++) {
    const at = sq(col, row);
    if (!(c.terrain || []).some(area => Terrain.contains(area.points, at))) open.push({ col, row, at, tag: MapRegions.tagAt(c.regions, at) });
  }
  let pair = null;
  for (const p of open.filter(k => k.tag === a.tag)) for (const q of open.filter(k => k.tag === b.tag))
    if (Math.abs(p.col - q.col) + Math.abs(p.row - q.row) === 1) {
      const far = Math.hypot(p.col - 18, p.row - 12);
      if (!pair || far < pair.far) pair = { p, q, far };
    }
  assert.ok(pair, c.file + ": the boundary crosses the road");
  const near = (from, tag) => open.filter(k => k.tag === tag).sort((m, n) => Math.hypot(m.col - from.col, m.row - from.row) - Math.hypot(n.col - from.col, n.row - from.row));
  const first = near(pair.p, a.tag), second = near(pair.q, b.tag);
  return (col, row = 12) => ({ ...(col <= 20 ? first[20 - col + Math.abs(row - 12)] : second[col - 21 + Math.abs(row - 12)]).at });
}
const INFLUENCES = ["Spirit — Despair", "Air — Sorrow", "Fire — Wrath", "Earth — Greed", "Water — Hatred", "Perfect Convergence"];
const settle = (ms = 150) => new Promise(r => setTimeout(r, ms));

// ---------- a game on the real pack ----------
// levels 8 to 12, smoothed on 2026-12-28: hit points, attack, save DC, basic damage
const SMOOTHED = { 8: [28, "+5", "12", "1d6 + 2"], 9: [33, "+6", "13", "1d8 + 2"], 10: [39, "+6", "14", "1d8 + 2"], 11: [46, "+7", "14", "2d6 + 2"], 12: [53, "+7", "15", "2d6 + 3"] };
async function game(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-elf-")), data = path.join(root, "data"); fs.mkdirSync(data);
  const s = server(t, { root, data, content: pack });
  await s.start();
  const g = { s };
  g.screen = (role, name) => s.connect(s.base + "/api/events?role=" + role + "&name=" + encodeURIComponent(name), (res, done) => {
    const sc = { messages: [], name }; let rest = ""; res.setEncoding("utf8");
    res.on("data", chunk => {
      rest += chunk;
      for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
        const line = rest.slice(0, i); if (!line.startsWith("data: ")) continue;
        const m = JSON.parse(line.slice(6)); if (m.type === "ping") continue;
        sc.messages.push(m); if (m.type === "hello") { sc.hello = m; sc.id = m.you.connection; done(sc); }
      }
    });
    sc.state = () => sc.messages.filter(m => m.type === "state" || m.type === "hello").at(-1).state;
    sc.chat = () => [...sc.hello.state.chat, ...sc.messages.filter(m => m.type === "chat").map(m => m.entry)];
    sc.texts = () => sc.chat().map(e => String(e.text || ""));
  });
  g.act = async (a, sc) => {
    const r = await fetch(s.base + "/api/action", { method: "POST", headers: { "Content-Type": "application/json", ...(sc ? { "x-connection": sc.id } : await actionHeaders(s.base, "dm")) }, body: JSON.stringify(sc && !sc.hello.you.dm ? { ...a, connection: sc.id } : a) });
    return [r.status, await r.text()];
  };
  g.ok = async (a, sc) => { const [status, text] = await g.act(a, sc); assert.ok(status === 200 || status === 204, `${a.type}: ${status} ${text}`); return text; };
  g.dm = await g.screen("dm", "DM");
  await g.ok({ type: "autoFight", on: false }); // these tests place their own monsters and run their own turns: nothing comes or starts by itself
  g.token = id => g.dm.state().tokens.find(x => x.id === id);
  // an elf put down by the DM: the destination decides its form
  g.elf = async (map, at, { tag = "spirit", level = 1, hidden = false } = {}) => {
    const before = new Set(g.dm.state().tokens.map(x => x.id));
    await g.ok({ type: "add", map, url: tokenUrl(tag), name: nameOf(tag), kind: "monster", ...at, hpMax: SMOOTHED[level]?.[0] ?? 7 + 4 * level, hidden: true });
    await settle();
    const id = g.dm.state().tokens.find(x => !before.has(x.id)).id;
    if (!hidden) { await g.ok({ type: "update", id, hidden: false }); await settle(); }
    return id;
  };
  g.move = async (id, at) => { await g.ok({ type: "move", id, ...at }); await settle(); return g.token(id); };
  // a hero for a player, sent to a room, with its token shown there, and the player's screen playing it
  g.hero = async (id, name, owner, map, at, level = 1) => {
    await g.ok({ type: "sheet", owner, sheet: { id, name, cls: "Fighter", level, hp: 12, hpMax: 12, ac: 14 } });
    await g.ok({ type: "room", id, url: map });
    await settle();
    let tok = g.dm.state().tokens.find(x => x.sheetId === id);
    if (!tok) { await g.ok({ type: "add", map, sheetId: id, name, kind: "player", url: "", ...at }); await settle(); tok = g.dm.state().tokens.find(x => x.sheetId === id); }
    else await g.ok({ type: "move", id: tok.id, ...at });
    const sc = await g.screen("player", owner);
    await g.ok({ type: "playing", id }, sc);
    await settle();
    return { sc, tokenId: tok.id, sheetId: id };
  };
  g.secret = () => g.dm.chat().filter(e => e.secret).map(e => e.text);
  return g;
}
const changes = texts => texts.filter(x => /changes form|changes into its/.test(x));

// ---------- the data the scenarios stand on ----------
test("the pack's data: one creature in six forms, ten road setups of two regions and the Central Convergence", { skip }, () => {
  assert.deepEqual(ELF.forms.map(f => f.tag), TAGS);
  assert.deepEqual(ELF.forms.map(f => f.name), ["Spirit Form", "Air Form", "Fire Form", "Earth Form", "Water Form", "Convergence Form"]);
  const powers = note("Monsters", "Signature Powers", "Corrupted Elf - Powers.md");
  for (const f of ELF.forms) {
    assert.ok(fs.existsSync(path.join(pack, ...f.token.split("/"))), f.token);
    assert.equal(f.powers.note, "Monsters/Signature Powers/Corrupted Elf - Powers.md");
    assert.ok(powers.includes("\n## " + f.powers.heading + "\n"), "the powers note has the section " + f.powers.heading);
  }
  assert.deepEqual(formOf("convergence").entryRoll.results.map(r => r.replace(/\s*\(.*\)$/, "")), INFLUENCES);
  assert.equal(ELF.forms.filter(f => f.entryRoll).length, 1, "only the Convergence form rolls");
  assert.equal(roads.length, 10); assert.ok(center);
  const pairs = new Set();
  for (const c of roads) {
    const { file, ...env } = c, regions = MapConfiguration.validateEnvelope(env, c.map).regions;
    const [a, b] = sides(regions);
    assert.ok(a.tag !== b.tag && TAGS.slice(0, 5).includes(a.tag) && TAGS.slice(0, 5).includes(b.tag), c.file);
    // one fixed boundary across the road: every square is on exactly one side, and the road passes from one to the other
    for (let col = 1; col <= 36; col++) for (let row = 1; row <= 24; row++)
      assert.ok([a.tag, b.tag].includes(MapRegions.tagAt(regions, sq(col, row))) && !MapRegions.overlapAt(regions, sq(col, row)), `${c.file}: square ${col},${row} has one side`);
    const on = roadSq({ ...c, regions });
    assert.equal(MapRegions.tagAt(regions, on(20)), a.tag); assert.equal(MapRegions.tagAt(regions, on(21)), b.tag);
    pairs.add([a.tag, b.tag].sort().join("-"));
  }
  assert.equal(pairs.size, 10, "every pair of the five districts has its road");
  // the crossroads is Convergence; each road arm beyond it takes the element of the district it leads to (square column, row of 28)
  const at = (c, r) => MapRegions.tagAt(center.regions, { x: (c - 0.5) / 28, y: (r - 0.5) / 28 });
  assert.deepEqual([[15, 8], [15, 23], [11, 20], [18, 20], [12, 3], [17, 3], [27, 8], [27, 13], [2, 8], [2, 13], [2, 27], [7, 27], [27, 27], [22, 27]].map(([c, r]) => at(c, r)),
    ["convergence", "convergence", "convergence", "convergence", "spirit", "spirit", "air", "air", "water", "water", "earth", "earth", "fire", "fire"]);
  for (let c = 1; c <= 28; c++) for (let r = 1; r <= 28; r++) assert.ok(!MapRegions.overlapAt(center.regions, { x: (c - 0.5) / 28, y: (r - 0.5) / 28 }), `square ${c},${r} has one element`);
});

// ---------- 1, 2, 3: crossing, crossing back, staying ----------
test("scenarios 1 to 3 on all ten roads: a crossing activates the district's form, crossing back restores it, staying changes nothing", { skip }, async t => {
  const g = await game(t);
  assert.deepEqual(g.dm.hello.catalog.forms[0].forms.map(f => f.tag), TAGS, "the DM's catalog has the six forms");
  for (const c of roads) {
    const sq = roadSq(c);
    const [a, b] = sides(c.regions), id = await g.elf(c.map, sq(5), { tag: a.tag === "spirit" ? "air" : "spirit" });
    // put down with another form's picture: the region it stands in decides (the destination decides)
    let tok = g.token(id);
    assert.deepEqual([tok.url, tok.name, tok.form.tag], [tokenUrl(a.tag), nameOf(a.tag), a.tag], c.file + ": placed");
    await g.ok({ type: "update", id, hp: 6 });
    // 3: moves inside the region, up to the last column before the boundary
    const said = g.secret().length;
    for (const at of [sq(1, 1), sq(12, 24), sq(20, 3)]) tok = await g.move(id, at);
    assert.deepEqual([tok.url, tok.name, tok.form.tag, g.secret().length], [tokenUrl(a.tag), nameOf(a.tag), a.tag, said], c.file + ": no change inside the region");
    // 1: one square across the boundary
    tok = await g.move(id, sq(21, 3));
    assert.deepEqual([tok.id, tok.url, tok.name, tok.form, tok.hp, tok.hpMax], [id, tokenUrl(b.tag), nameOf(b.tag), { creature: "Corrupted Elf", tag: b.tag, auto: true }, 6, 11], c.file + ": crossed");
    assert.match(g.secret().at(-1), new RegExp(`entering ${b.name}: ${formOf(a.tag).name} to ${formOf(b.tag).name}, now ${nameOf(b.tag)}\\. HP 6/11 kept\\.$`));
    // 3 again, on the far side
    tok = await g.move(id, sq(36, 24));
    assert.equal(tok.form.tag, b.tag);
    // 2: back across
    tok = await g.move(id, sq(20, 12));
    assert.deepEqual([tok.id, tok.url, tok.name, tok.form.tag, tok.hp, tok.hpMax], [id, tokenUrl(a.tag), nameOf(a.tag), a.tag, 6, 11], c.file + ": crossed back");
    assert.equal(g.secret().length, said + 2, c.file + ": two changes, two lines");
    await g.ok({ type: "remove", id });
  }
});

// ---------- 4: the Central Convergence ----------
test("scenario 4: in the Central Convergence the elf takes the sixth form, with its first influence rolled for the DM", { skip }, async t => {
  const g = await game(t);
  const pat = await g.hero("hero-pat01", "Ash", "Pat", center.map, { x: 0.4, y: 0.5 });
  const id = await g.elf(center.map, { x: 0.5, y: 0.5 }, { tag: "water", hidden: true });
  let tok = g.token(id);
  assert.deepEqual([tok.url, tok.name, tok.form.creature, tok.form.tag], [tokenUrl("convergence"), nameOf("convergence"), "Corrupted Elf", "convergence"]);
  const line = g.secret().at(-1), m = line.match(/entering Central Convergence: Water Form to Convergence Form, now Corrupted Elf - Convergence Form\. HP 11\/11 kept\. First influence: d6 ([1-6]) \((.+)\)\.$/);
  assert.ok(m, line);
  assert.deepEqual(tok.form.rolled, { n: Number(m[1]), result: formOf("convergence").entryRoll.results[Number(m[1]) - 1] }, "the influence is kept on the token for the DM");
  assert.equal(changes(pat.sc.texts()).length, 0, "put down hidden: the player was told nothing");
  // moving about inside the crossroads rolls nothing more (no boundary is crossed)
  const said = g.secret().length;
  await g.move(id, { x: 0.4, y: 0.3 }); await g.move(id, { x: 0.6, y: 0.75 });
  assert.equal(g.secret().length, said);
  // leaving the form and taking it again (here by the DM's hand: it stands in the crossroads) rolls a fresh first influence
  await g.move(id, { x: 0.5, y: 0.5 }); // back inside the walls, where the hero sees it
  await g.ok({ type: "update", id, hidden: false });
  await g.ok({ type: "creatureForm", id, form: "fire" }); await settle();
  assert.equal(g.token(id).form.rolled, undefined, "another form holds no influence");
  await g.ok({ type: "creatureForm", id, form: "convergence" }); await settle();
  assert.match(g.secret().at(-1), /\(set by the DM\): Fire Form to Convergence Form.*First influence: d6 [1-6] \(/);
  tok = g.token(id);
  // the player who sees it is told the influence by name: never the die, never the DM's bracket
  const told = changes(pat.sc.texts()).at(-1), shown = tok.form.rolled.result.replace(/\s*\(.*\)$/, "");
  assert.equal(told, `Corrupted Elf changes into its Convergence Form (${shown}).`);
  assert.ok(INFLUENCES.includes(shown));
  assert.ok(!pat.sc.texts().some(x => /d6|First influence|the DM chooses|🔒/.test(x)));
});

test("scenario 4 by the rules alone: leaving the center and coming back rolls again, and an entry roll is only a roll", { skip }, () => {
  // the center drawn beside a road region, to cross in and out (the engine with the pack's own forms)
  const regions = [{ name: "Road", tag: "fire", x: 0, y: 0, w: 0.5, h: 1 }, { name: "Center", tag: "convergence", x: 0.5, y: 0, w: 0.5, h: 1 }];
  const list = manifest.creatureForms, t = { id: "e1", url: tokenUrl("fire"), name: nameOf("fire"), hp: 9, hpMax: 11, x: 0.25, y: 0.5 };
  const dice = [3, 5, 2], rolls = [];
  const cross = (from, to) => { const c = CreatureForms.onMove(t, from, to, regions, list); return c && CreatureForms.apply(t, c, n => { rolls.push(n); return dice[rolls.length - 1]; }); };
  const inC = { x: 0.75, y: 0.5 }, out = { x: 0.25, y: 0.5 };
  assert.deepEqual(cross(out, inC).rolled, { n: 3, die: 6, label: "First influence", result: "Fire — Wrath" });
  assert.equal(cross(inC, { x: 0.9, y: 0.1 }), null, "inside the center: nothing");
  assert.equal(cross(inC, out).rolled, undefined, "out again: the Fire Form, no roll");
  assert.equal(t.form.rolled, undefined);
  assert.deepEqual(cross(out, inC).rolled.n, 5, "back in: a fresh first influence");
  assert.deepEqual(rolls, [6, 6], "one d6 for each entry, nothing else");
  assert.deepEqual([t.hp, t.hpMax, Object.keys(t).sort()], [9, 11, ["form", "hp", "hpMax", "id", "name", "url", "x", "y"]], "a roll changes no number and adds nothing to the token");
});

test("scenario 4 by the rules alone: the turn roll is the living creature's, once a turn, and a form can keep to its entry roll", { skip }, () => {
  const list = manifest.creatureForms, roll = () => 4;
  const t = { id: "e1", url: tokenUrl("convergence"), name: nameOf("convergence"), hp: 5, hpMax: 11, temp: 5 };
  const said = CreatureForms.turnRoll(t, list, roll);
  assert.equal(said.dm, "Corrupted Elf - Convergence Form starts its turn in its Convergence Form: d6 4 (Earth — Greed).");
  assert.equal(said.players, "Corrupted Elf - Convergence Form now shows Earth — Greed.");
  assert.deepEqual(t, { id: "e1", url: tokenUrl("convergence"), name: nameOf("convergence"), hp: 5, hpMax: 11, temp: 5, form: { creature: "Corrupted Elf", tag: "convergence", auto: true, rolled: { n: 4, result: "Earth — Greed" } } }, "hit points, temporary hit points and everything else untouched");
  assert.equal(CreatureForms.turnRoll({ ...t, form: { ...t.form, auto: false } }, list, roll).rolled.n, 4, "the automatic change switch is about regions, not the turn roll");
  assert.equal(CreatureForms.turnRoll({ ...t, form: { ...t.form, auto: false } }, list, () => 6).players, "Corrupted Elf - Convergence Form now shows Perfect Convergence.", "the DM's bracket is not for players");
  assert.equal(CreatureForms.turnRoll({ ...t, hp: 0 }, list, roll), null, "defeated: no roll");
  for (const tag of TAGS.slice(0, 5)) assert.equal(CreatureForms.turnRoll({ id: "e2", url: tokenUrl(tag), name: nameOf(tag), hp: 5, hpMax: 11 }, list, roll), null, tag + ": no roll for a form without one");
  // a campaign can keep a form's roll to the entry
  const raw = readJson("campaign.json").creatureForms.map(c => ({ ...c, forms: c.forms.map(f => f.entryRoll ? { ...f, entryRoll: { ...f.entryRoll, eachTurn: false } } : f) }));
  const quiet = Manifest.normalizeManifest({ ...readJson("campaign.json"), creatureForms: raw }, () => {}).creatureForms;
  assert.equal(quiet[0].forms[5].entryRoll.eachTurn, false);
  assert.equal(CreatureForms.turnRoll({ ...t }, quiet, roll), null);
  // a defeated creature is not changed by a move, whatever the regions
  const regions = roads[0].regions, body = { id: "e3", url: tokenUrl(regions[0].tag), name: nameOf(regions[0].tag), hp: 0, hpMax: 11 };
  const sq = roadSq(roads[0]);
  assert.equal(CreatureForms.onMove(body, sq(20), sq(21), regions, list), null);
  assert.equal(CreatureForms.onMove({ ...body, hp: 1 }, sq(20), sq(21), regions, list).to.tag, sides(regions)[1].tag);
  assert.equal(CreatureForms.onMove({ ...body, hp: undefined, hpMax: undefined }, sq(20), sq(21), regions, list).to.tag, sides(regions)[1].tag, "a token without hit points is not a defeated one");
});

// ---------- 5: in combat ----------
test("scenario 5: a crossing in combat is immediate and keeps the whole combat state; a defeated elf keeps its form", { skip }, async t => {
  const g = await game(t), road = roads[0], [a, b] = sides(road.regions);
  const sq = roadSq(road);
  const pat = await g.hero("hero-pat01", "Ash", "Pat", road.map, sq(18, 12));
  const id = await g.elf(road.map, sq(19, 12)), fallen = await g.elf(road.map, sq(19, 14));
  await g.ok({ type: "update", id, hp: 4, conds: ["poisoned", "concentrating", "restrained"] });
  await g.ok({ type: "update", id: fallen, hp: 0 });
  await g.ok({ type: "initRoll", map: road.map });
  // an effect on the elf, and one the elf's Spirit form laid on the hero (Whisper of Despair), running to its own end
  await g.ok({ type: "effectApply", tokenId: id, effect: { id: "armor-of-agathys", name: "Armor of Agathys", duration: { kind: "rounds", rounds: 600 }, operations: [{ kind: "add", stat: "ac", value: 0 }] } });
  await g.ok({ type: "effectApply", tokenId: pat.tokenId, effect: { id: "whisper-of-despair", name: "Whisper of Despair", duration: { kind: "rounds", rounds: 1 }, operations: [{ kind: "add", stat: "attack", value: -1 }] } });
  await settle();
  // (an effect's own "target" label follows the token's name, as the initiative entry does)
  const fx = st => JSON.stringify(st.effects.active.map(e => ({ ...e, target: e.tokenId === id ? undefined : e.target })));
  const before = g.dm.state(), init = JSON.stringify(before.init[road.map]), effects = fx(before);
  const hero = JSON.stringify(before.sheets.find(s => s.id === "hero-pat01")), heroTok = JSON.stringify(g.token(pat.tokenId));
  const elf = g.token(id);
  assert.equal(before.effects.active.length, 2);
  // pushed across on whoever's turn it is (the DM moves it: forced movement and walking are the same to the trigger)
  const tok = await g.move(id, sq(21, 12)), now = g.dm.state();
  assert.deepEqual([tok.url, tok.name, tok.form.tag], [tokenUrl(b.tag), nameOf(b.tag), b.tag]);
  const { url, name, form, x, y, ...kept } = tok, { url: u0, name: n0, form: f0, x: x0, y: y0, ...was } = elf;
  assert.deepEqual(kept, was, "id, hit points, maximum, conditions (concentration among them), size and every other field kept");
  const order = JSON.parse(init), after = now.init[road.map];
  assert.deepEqual(after.order.map(o => [o.id, o.tokenId, o.value, o.die]), order.order.map(o => [o.id, o.tokenId, o.value, o.die]), "initiative places and rolls kept");
  assert.deepEqual([after.round, after.turn], [order.round, order.turn], "nobody's turn was reset or given again");
  assert.equal(after.order.find(o => o.tokenId === id).name, nameOf(b.tag));
  assert.equal(fx(now), effects, "the elf's effect and the one it laid on the hero run on unchanged: same instances, same rounds left");
  assert.equal(now.effects.active.find(e => e.tokenId === id).target, nameOf(b.tag));
  assert.equal(JSON.stringify(now.sheets.find(s => s.id === "hero-pat01")), hero, "the crossing does nothing to the hero");
  assert.equal(JSON.stringify(g.token(pat.tokenId)), heroTok);
  assert.equal(changes(pat.sc.texts()).filter(x => x === `Corrupted Elf changes into its ${formOf(b.tag).name}.`).length, 1, "the player who sees it is told once");
  // the defeated elf dragged across: the form it fell in, no line for anybody
  const dmSaid = g.secret().length, patSaid = pat.sc.chat().length;
  const body = await g.move(fallen, sq(25, 14));
  assert.deepEqual([body.url, body.name, body.hp, body.x], [tokenUrl(a.tag), nameOf(a.tag), 0, sq(25, 14).x], "moved, not changed");
  assert.deepEqual([g.secret().length, pat.sc.chat().length], [dmSaid, patSaid]);
  // brought back above 0 by the DM it is a living elf again and the next crossing changes it (nothing here heals it by itself)
  await g.ok({ type: "update", id: fallen, hp: 1 });
  await g.move(fallen, sq(19, 14));
  assert.deepEqual([(await g.move(fallen, sq(22, 14))).form.tag, g.token(fallen).hp], [b.tag, 1]);
});

test("scenario 5 in the center: the influence is rolled at the start of each of a living Convergence elf's turns, once", { skip }, async t => {
  const g = await game(t);
  const pat = await g.hero("hero-pat01", "Ash", "Pat", center.map, { x: 0.4, y: 0.5 });
  const id = await g.elf(center.map, { x: 0.5, y: 0.5 }, { tag: "convergence" }), fallen = await g.elf(center.map, { x: 0.6, y: 0.5 }, { tag: "convergence" });
  assert.equal(g.token(id).form, undefined, "put down already in its Convergence Form: no change, no entry roll");
  await g.ok({ type: "update", id: fallen, hp: 0 });
  const turnLines = () => g.secret().filter(x => /starts its turn in its Convergence Form: d6 [1-6] \(/.test(x));
  await g.ok({ type: "initRoll", map: center.map }); await settle();
  const order = g.dm.state().init[center.map].order, n = order.length, at = order.findIndex(o => o.tokenId === id);
  assert.equal(n, 2, "the defeated elf has no place in the order");
  assert.equal(turnLines().length, at === 0 ? 1 : 0, "rolled at once only when the elf has the first turn");
  // two full rounds: the living elf rolls at each of its turn starts, the defeated one never
  let expected = at === 0 ? 1 : 0;
  for (let i = 1; i <= 2 * n; i++) {
    await g.ok({ type: "initNext", map: center.map }); await settle(60);
    if (i % n === at) expected++;
    assert.equal(turnLines().length, expected, "after step " + i);
  }
  assert.ok(expected >= 2);
  const tok = g.token(id), last = turnLines().at(-1).match(/d6 ([1-6]) \((.+)\)\.$/);
  assert.deepEqual(tok.form, { creature: "Corrupted Elf", tag: "convergence", auto: true, rolled: { n: Number(last[1]), result: last[2] } });
  assert.deepEqual([tok.hp, tok.hpMax, tok.url], [11, 11, tokenUrl("convergence")]);
  assert.equal(g.token(fallen).form, undefined, "the defeated elf rolled nothing");
  // the DM's token card says the influence now (client/creature-forms.js), from the catalog's form and the token
  const ctx = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "client", "creature-forms.js"), "utf8"), ctx);
  const cardForm = g.dm.hello.catalog.forms[0].forms.find(f => f.tag === "convergence");
  assert.equal(ctx.FormRegionsUI.rolledText(tok, cardForm), `Now: ${last[2]} (d6 ${last[1]})`);
  assert.equal(ctx.FormRegionsUI.rolledText(g.token(fallen), cardForm), "");
  assert.equal(ctx.FormRegionsUI.rolledText(tok, g.dm.hello.catalog.forms[0].forms[0]), "", "another form has no roll to show");
  // stepping back gives no roll
  await g.ok({ type: "initPrev", map: center.map }); await settle();
  assert.equal(turnLines().length, expected);
  // the player who sees it: the influence by name at each of those turns, never the die
  const shown = pat.sc.texts().filter(x => /^Corrupted Elf - Convergence Form now shows /.test(x));
  assert.equal(shown.length, expected);
  assert.ok(shown.every(x => INFLUENCES.includes(x.replace(/^.* now shows /, "").replace(/\.$/, ""))), shown.join(" | "));
  assert.ok(!pat.sc.texts().some(x => /d6|starts its turn|the DM chooses/.test(x)));
});

test("scenario 5 in the center: when the players roll their own initiative, the elf's first turn roll comes as the fight begins", { skip }, async t => {
  const g = await game(t);
  const pat = await g.hero("hero-pat01", "Ash", "Pat", center.map, { x: 0.4, y: 0.5 });
  const id = await g.elf(center.map, { x: 0.5, y: 0.5 }, { tag: "convergence" });
  const turnLines = () => g.secret().filter(x => /starts its turn in its Convergence Form: d6 [1-6] \(/.test(x));
  await g.ok({ type: "initAsk", map: center.map }); await settle();
  assert.equal(g.dm.state().init[center.map].waiting, true);
  assert.equal(turnLines().length, 0, "nobody's turn while a roll is awaited");
  await g.ok({ type: "initSet", map: center.map, id: g.dm.state().init[center.map].order.find(o => o.tokenId === pat.tokenId).id, value: -5 }); await settle();
  const it = g.dm.state().init[center.map];
  assert.deepEqual([it.waiting, it.order[it.turn].tokenId], [undefined, id], "the elf has the first turn");
  assert.equal(turnLines().length, 1);
});

// ---------- 6: repeated crossings ----------
test("scenario 6: twelve crossings in a row heal nothing, restore nothing and reward nobody", { skip }, async t => {
  const g = await game(t), road = roads[3], [a, b] = sides(road.regions);
  const sq = roadSq(road);
  const pat = await g.hero("hero-pat01", "Ash", "Pat", road.map, sq(18, 12), 9); // level 9, as the elf: its statistics are those of the average hero level when initiative is rolled
  const id = await g.elf(road.map, sq(20, 12), { level: 9 });
  await g.ok({ type: "update", id, hp: 3, conds: ["bloodied", "frightened"] });
  await g.ok({ type: "initRoll", map: road.map });
  await g.ok({ type: "effectApply", tokenId: id, effect: { id: "slow", name: "Slowed", duration: { kind: "rounds", rounds: 10 }, operations: [{ kind: "add", stat: "ac", value: -2 }] } });
  await settle();
  const strip = st => JSON.stringify({ ...st, chat: undefined, tokens: st.tokens.map(x => ({ ...x, url: undefined, name: undefined, form: undefined, x: undefined, y: undefined })),
    init: Object.fromEntries(Object.entries(st.init).map(([k, v]) => [k, { ...v, order: v.order.map(o => ({ ...o, name: undefined })) }])) });
  const before = strip(g.dm.state()), said = g.secret().length;
  for (let i = 0; i < 12; i++) {
    const tok = await g.move(id, sq(i % 2 ? 20 : 21, 12));
    assert.deepEqual([tok.form.tag, tok.hp, tok.hpMax, tok.conds], [i % 2 ? a.tag : b.tag, 3, 33, ["bloodied", "frightened"]], "crossing " + (i + 1));
  }
  assert.equal(strip(g.dm.state()), before, "but for the elf's picture, name, form and place the whole game is as it was: heroes, effects, initiative, campaign record");
  assert.equal(g.secret().length, said + 12, "twelve changes, twelve lines, nothing else said to the DM");
  assert.ok(g.secret().slice(-12).every(x => /HP 3\/33 kept\.$/.test(x)));
  assert.equal(changes(pat.sc.texts()).length, 12, "one notice for each change");
  assert.ok(!g.dm.texts().slice(-30).some(x => /reward|heal|regain|experience|XP|treasure/i.test(x)));
});

// ---------- 7 and 9: a split party, several observers ----------
test("scenarios 7 and 9: observers on the road see the same elf and one notice each; a hero elsewhere is told nothing; players never get the DM's part", { skip }, async t => {
  const g = await game(t), road = roads[1], other = roads[2], [a, b] = sides(road.regions);
  const sq = roadSq(road);
  const pat = await g.hero("hero-pat01", "Ash", "Pat", road.map, sq(18, 12), 2);
  const sam = await g.hero("hero-sam01", "Birch", "Sam", road.map, sq(17, 13), 5);
  const far = await g.hero("hero-far01", "Cedar", "Robin", other.map, sq(17, 12), 9);
  const dm2 = await g.screen("dm", "Second DM");
  for (const p of [pat, sam, far]) assert.equal(p.sc.hello.catalog.forms, undefined, "no forms in a player's catalog");
  const id = await g.elf(road.map, sq(19, 12)), away = await g.elf(other.map, roadSq(other)(19, 12));
  assert.deepEqual([g.token(id).url, g.token(away).url], [tokenUrl(a.tag), tokenUrl(sides(other.regions)[0].tag)], "each elf wears the form of the side it stands on");
  await g.ok({ type: "update", id, hp: 7 });
  await g.move(id, sq(22, 12));
  // every observer on the road: the same picture and name, its hit points, no form record
  const seen = [pat, sam].map(p => p.sc.state().tokens.find(x => x.id === id));
  for (const s of seen) assert.deepEqual([s.url, s.name, "form" in s && s.form !== undefined, s.hp, s.ac], [tokenUrl(b.tag), nameOf(b.tag), false, 7, undefined]);
  assert.deepEqual(seen[0], seen[1], "the two players are sent the same token");
  for (const d of [g.dm, dm2]) assert.deepEqual(d.state().tokens.find(x => x.id === id), g.token(id), "both DM screens hold the same full token");
  assert.deepEqual([g.token(id).hp, g.token(id).form.tag], [7, b.tag]);
  const notice = `Corrupted Elf changes into its ${formOf(b.tag).name}.`;
  for (const p of [pat, sam]) assert.deepEqual(changes(p.sc.texts()), [notice], p.sc.name + ": exactly one notice");
  assert.deepEqual(changes(far.sc.texts()), [], "the hero on another road is told nothing");
  for (const d of [g.dm, dm2]) assert.equal(d.chat().filter(e => e.secret && e.text.includes(`changes form entering ${b.name}: ${formOf(a.tag).name} to ${formOf(b.tag).name}`)).length, 1, "each DM screen has the log line");
  // the elf on the other road changes: only the hero there is told
  await g.move(away, roadSq(other)(22, 12));
  assert.equal(changes(far.sc.texts()).length, 1);
  for (const p of [pat, sam]) assert.equal(changes(p.sc.texts()).length, 1, "nothing of the other road");
  // a hidden elf changes for the DM alone
  await g.ok({ type: "update", id, hidden: true });
  await g.move(id, sq(19, 12));
  assert.equal(g.token(id).form.tag, a.tag);
  for (const p of [pat, sam, far]) assert.equal(changes(p.sc.texts()).length, 1, "nobody was told of the hidden elf");
  assert.ok(!pat.sc.state().tokens.some(x => x.id === id), "and a hidden elf is not sent to players");
  // nothing of the DM's reaches any player: regions, the log, hit points, powers
  for (const p of [pat, sam, far]) {
    const all = JSON.stringify(p.sc.messages);
    assert.ok(!/side of the boundary|"regions"|changes form entering|HP \d+\/\d+ kept|🔒/.test(all), p.sc.name);
    assert.equal((await fetch(g.s.base + "/api/map-configuration?map=" + encodeURIComponent(road.map), { headers: { "x-connection": p.sc.id } })).status, 403);
    assert.equal((await g.act({ type: "creatureForm", id, form: "fire" }, p.sc))[0], 403);
  }
  assert.equal((await fetch(g.s.base + urlOf(formOf("fire").powers.note))).status, 404, "the powers note is the DM's");
  // a later screen (a player who joins the road now) is not handed the other road's notice from the history
  const late = await g.screen("player", "Pat");
  assert.deepEqual(changes(late.texts()).filter(x => x !== notice), []);
});

// ---------- 8: save and reload ----------
test("scenario 8: a restart keeps the form, the influence, hit points, conditions, effects, initiative and the regions", { skip }, async t => {
  const g = await game(t), road = roads[4], [a, b] = sides(road.regions);
  const sq = roadSq(road);
  const id = await g.elf(road.map, sq(19, 12), { level: 3 }), mid = await g.elf(center.map, { x: 0.5, y: 0.5 }, { tag: "earth" });
  await g.ok({ type: "update", id, hp: 8, conds: ["restrained", "concentrating"] });
  await g.move(id, sq(23, 7));
  await g.ok({ type: "initRoll", map: road.map });
  await g.ok({ type: "effectApply", tokenId: id, effect: { id: "hold", name: "Held", duration: { kind: "rounds", rounds: 10 }, operations: [{ kind: "add", stat: "ac", value: -1 }] } });
  await g.ok({ type: "creatureForm", id, auto: false });
  await settle();
  const kept = { elf: g.token(id), mid: g.token(mid), init: g.dm.state().init[road.map], effects: g.dm.state().effects.active };
  assert.deepEqual([kept.elf.form, kept.elf.hp, kept.elf.hpMax, kept.mid.form.tag, typeof kept.mid.form.rolled.n], [{ creature: "Corrupted Elf", tag: b.tag, auto: false }, 8, 19, "convergence", "number"]);
  await settle(1800); // the game is written within two seconds of a change
  await g.s.stop(); await g.s.start();
  const again = await g.screen("dm", "DM after"), st = again.state();
  assert.deepEqual(st.tokens.find(x => x.id === id), kept.elf, "the road elf as it was left");
  assert.deepEqual(st.tokens.find(x => x.id === mid), kept.mid, "the Convergence elf with its influence");
  assert.deepEqual(st.init[road.map], kept.init, "the fight: round, turn and order");
  assert.deepEqual(st.effects.active.map(e => [e.name, e.tokenId]), kept.effects.map(e => [e.name, e.tokenId]));
  const r = await (await fetch(g.s.base + "/api/map-configuration?map=" + encodeURIComponent(road.map), { headers: { "x-connection": again.id } })).json();
  assert.deepEqual(r.configuration.regions.map(x => x.tag), road.regions.map(x => x.tag));
  // met again: still switched off it keeps its form; switched on, the next crossing changes it and nothing was restored
  const act = async x => { const res = await fetch(g.s.base + "/api/action", { method: "POST", headers: { "Content-Type": "application/json", "x-connection": again.id }, body: JSON.stringify(x) }); assert.ok(res.status < 300, x.type); await settle(); };
  await act({ type: "move", id, ...sq(19, 7) });
  assert.equal(again.state().tokens.find(x => x.id === id).form.tag, b.tag);
  await act({ type: "creatureForm", id, auto: true });
  await act({ type: "move", id, ...sq(23, 7) }); await act({ type: "move", id, ...sq(19, 7) });
  const last = again.state().tokens.find(x => x.id === id);
  assert.deepEqual([last.form.tag, last.hp, last.hpMax, last.conds], [a.tag, 8, 19, ["restrained", "concentrating"]]);
});

// ---------- 10: level scaling, as the notes approve it ----------
const rows = (text, heading) => {
  const i = text.indexOf("\n" + heading + "\n"), next = text.slice(i + heading.length + 1).search(/\n#{2,3} /), sec = next < 0 ? text.slice(i) : text.slice(i, i + heading.length + 1 + next);
  return sec.split("\n").filter(l => /^\|/.test(l) && !/^\|\s*:?-/.test(l)).map(l => l.split("|").slice(1, -1).map(c => c.trim()));
};
test("scenario 10: the level 1 to 20 table follows the approved formulas, and a change of form never moves a locked number", { skip }, () => {
  const scaling = note("Monsters", "Corrupted Elf Scaling.md"), table = rows(scaling, "## Level 1–20 reference").filter(r => /^\d+$/.test(r[0]));
  assert.equal(table.length, 20);
  const pbOf = L => L <= 4 ? 2 : L <= 8 ? 3 : L <= 12 ? 4 : L <= 16 ? 5 : 6;
  const band = L => L <= 4 ? ["1d6 + 2", 1, "1d8"] : L <= 10 ? ["1d8 + 2", 2, "2d8"] : L <= 16 ? ["2d6 + 3", 2, "3d8"] : ["2d8 + 4", 2, "4d8"];
  const points = L => L <= 2 ? [2, "1st"] : L <= 4 ? [3, "2nd"] : L <= 8 ? [5, "3rd"] : L <= 12 ? [7, "4th"] : L <= 16 ? [9, "5th"] : [12, "6th"];
  table.forEach((r, i) => {
    const L = i + 1, pb = pbOf(L);
    if (SMOOTHED[L]) {
      const [hp, attack, dc, damage] = SMOOTHED[L], rest = L === 8 ? ["2d6", "5", "cantrips", "1"] : [band(L)[2], String(points(L)[0]), points(L)[1], "2"];
      return assert.deepEqual(r, [String(L), "+" + pb, String(hp), String(12 + Math.floor(L / 5)), attack, dc, damage, "2", ...rest], "level " + L);
    }
    if (L >= 5 && L <= 8) return assert.deepEqual(r, [String(L), "+3", "24", "13", "+5", "12", "1d6 + 1", "2", "2d6", "5", "cantrips", "1"], "level " + L); // balance, 2026-12-22
    assert.deepEqual(r, [String(L), "+" + pb, String(7 + 4 * L), String(12 + Math.floor(L / 5)), "+" + (pb + 2 + Math.floor(L / 8)), String(10 + pb + Math.floor(L / 8)),
      band(L)[0], String(band(L)[1]), band(L)[2], String(points(L)[0]), points(L)[1], String(L <= 4 ? 1 : 2)], "level " + L);
  });
  for (const f of ["HP 7 + 4L", "AC 12 + floor(L/5)", "attack PB + 2 + floor(L/8)", "DC 10 + PB + floor(L/8)"])
    assert.ok(note("Monsters", "Corrupted Elf.md").includes(f), "the creature note states " + f);
  assert.match(note("Monsters", "Corrupted Elf.md"), /\*\*Initiative\*\* \+2\./);
  // every level: the change keeps the locked maximum and the hit points left (the engine with the pack's forms and a road's regions)
  const regions = roads[0].regions, list = manifest.creatureForms;
  const sq = roadSq(roads[0]);
  for (let L = 1; L <= 20; L++) {
    const t = { id: "e" + L, url: tokenUrl(regions[0].tag), name: nameOf(regions[0].tag), hpMax: 7 + 4 * L, hp: 1 + L, ...sq(20) };
    for (const [from, to] of [[sq(20), sq(21)], [sq(21), sq(20)], [sq(20), sq(21)]]) CreatureForms.apply(t, CreatureForms.onMove(t, from, to, regions, list), () => 1);
    assert.deepEqual([t.hpMax, t.hp, t.form.tag], [7 + 4 * L, 1 + L, sides(regions)[1].tag], "level " + L);
  }
});

test("scenario 10: spell attack, save DC, damage caps and Challenge Rating bands agree in every note that states them", { skip }, () => {
  const rules = note("Monsters", "Corrupted Elf - Corruption Rules.md"), scaling = note("Monsters", "Corrupted Elf Scaling.md"), table = note("Monsters", "Corrupted Elf at the Table.md"), elf = note("Monsters", "Corrupted Elf.md");
  assert.match(rules, /\*\*Spell attack bonus\*\* = proficiency bonus \+ casting ability modifier\. \*\*Spell save DC\*\* = 8 \+ proficiency bonus \+ casting ability modifier\./);
  assert.match(rules, /\+1 for the Air and Fire forms \(Charisma 12\), \+0 for the Spirit form \(Intelligence 10\) and the Earth and Water forms \(Wisdom 10\)/);
  for (const text of [scaling, table, elf]) assert.match(text, /[Ss]pell save DC (=\s*)?8 \+ PB \+ casting (ability )?modifier/);
  // the shared ability scores give those modifiers
  const scores = rows(elf, "## Stat block").find(r => /^\d+ \(/.test(r[0])).map(c => Number(c.match(/^\d+/)[0]));
  assert.deepEqual(scores, [10, 14, 12, 10, 10, 12]);
  const mod = s => Math.floor((s - 10) / 2), [, , , int, wis, cha] = scores;
  const ability = Object.fromEntries(rows(rules, "### Form archetypes").filter(r => r[0] !== "Form").map(r => [r[0].split(" ")[0].toLowerCase(), r[2]]));
  assert.deepEqual([ability.spirit, ability.air, ability.fire, ability.earth, ability.water], ["Intelligence", "Charisma", "Charisma", "Wisdom", "Wisdom"]);
  assert.deepEqual([mod(int), mod(cha), mod(wis)], [0, 1, 0], "+1 for Air and Fire, +0 for Spirit, Earth and Water");
  // caps and Challenge Ratings by band, the same rows in the three notes
  const bands = [["1-4", "+2", "5", "1/4"], ["5-8", "+3", "10", "1"], ["9-12", "+4", "10", "2"], ["13-16", "+5", "15", "3"], ["17-20", "+6", "20", "5"]];
  for (const [text, heading] of [[rules, "### Spell attacks, saves and damage caps"], [scaling, "## Challenge Rating"]])
    assert.deepEqual(rows(text, heading).filter(r => /^\d/.test(r[0])), bands);
  const sheet = rows(table, "## 6. The six forms");
  assert.deepEqual(sheet.find(r => r[0] === "Damage cap").slice(1), bands.map(b => b[2]));
  assert.deepEqual(sheet.find(r => r[0].startsWith("Challenge Rating")).slice(1), bands.map(b => b[3]));
  assert.match(elf, /at most 5 \(levels 1-4\), 10 \(5-8\), 10 \(9-12\), 15 \(13-16\) or 20 \(17-20\)/);
  assert.match(elf, /1\/4 \(levels 1-4\), 1 \(5-8\), 2 \(9-12\), 3 \(13-16\), 5 \(17-20\)/);
  // spell points and the form's highest spell level bound every spell on the lists
  const top = Object.fromEntries(rows(rules, "### Form archetypes").filter(r => r[0] !== "Form").map(r => [r[0].split(" ")[0], parseInt(r[3], 10)]));
  assert.deepEqual([top.Spirit, top.Air, top.Fire, top.Earth, top.Water], [6, 5, 5, 3, 5]);
  const lists = rules.slice(rules.indexOf("### Spell lists by form"), rules.indexOf("### Concentration and state"));
  for (const form of ["Spirit", "Air", "Fire", "Earth", "Water"]) {
    const i = lists.indexOf("**" + form + "**"), part = lists.slice(i, lists.indexOf("\n**", i + 4) < 0 ? lists.length : lists.indexOf("\n**", i + 4));
    const unlocks = part.split("\n").filter(l => /^\|\s*\d+\s*\|/.test(l)).map(l => Number(l.split("|")[1]));
    assert.ok(unlocks.length >= 4 && unlocks.every(u => [1, 3, 5, 9, 13, 17].includes(u)), form + ": spells unlock at the levels the spell points step");
  }
});

test("scenario 10: every form's powers unlock at levels 1, 5, 9, 13 and 17, and the DM's card opens that form's section", { skip }, () => {
  const powers = note("Monsters", "Signature Powers", "Corrupted Elf - Powers.md");
  for (const f of ELF.forms) {
    // the form's power table (| L | Power | Effect |): the Convergence section's d6 table before it is not one
    const all = rows(powers, "## " + f.powers.heading), head = all.findIndex(r => r.join("|") === "L|Power|Effect");
    const table = all.slice(head + 1).filter(r => /^\d+$/.test(r[0])), levels = [...new Set(table.map(r => Number(r[0])))];
    assert.ok(head >= 0, f.name + ": a power table");
    assert.deepEqual(levels, [1, 5, 9, 13, 17], f.name);
    assert.ok(table.length >= 5 && table.every(r => r[1] && r[2]), f.name + ": each row names a power and its effect");
  }
  assert.match(powers, /^\| 13 \| Convergence Burst \|.*Uses one corruption charge \|$/m);
  // the charge pool: one at levels 1 to 8, two from level 9, shared by the forms and never reset by a change
  const rules = note("Monsters", "Corrupted Elf - Corruption Rules.md");
  assert.match(rules, /one charge at levels 1–8 and two from level 9/);
  assert.match(rules, /A charge spent in one form stays spent in the next\./);
  assert.match(rules, /Spell points, corruption charges, reactions and actions do not reset\./);
});

// ---------- the neutral Corrupted Elf token: the creature by its identity ----------
// The monster list's "Corrupted Elf" places the neutral token (Monsters/images/Corrupted Elf token.webp, a runtime copy of the
// DM-only art in Artwork/Tokens/Neutral). The tabletop knows it is the Corrupted Elf by its name: put down in a marked region
// it takes that region's form at once; elsewhere it stays in no form until it enters a region or the DM picks one of the six
// forms, and it never returns to the neutral picture (owner approved recommendation, 2026-12-18).
const NEUTRAL = "Monsters/images/Corrupted Elf token.webp";
const neutralSkip = skip || (!fs.existsSync(path.join(pack, ...NEUTRAL.split("/"))) && "the neutral Corrupted Elf token is not in this checkout");
test("the neutral token from the monster list: no form on unmarked ground, the Form choice changes it and back, a road gives its form", { skip: neutralSkip }, async t => {
  const g = await game(t), player = await g.screen("player", "Pat");
  const entry = g.dm.hello.catalog.monsters.find(m => m.name === "Corrupted Elf");
  assert.equal(entry.token, urlOf(NEUTRAL), "the monster list's entry places the neutral token");
  assert.equal(g.dm.hello.catalog.forms[0].forms.length, 6, "the Form choice keeps exactly the six forms");
  const marked = new Set(setups.map(c => c.map)), plain = g.dm.hello.catalog.maps.find(m => !marked.has(m.url) && !m.navigation);
  assert.ok(plain, "a map without regions");
  const put = async (map, at, name = entry.name) => {
    const before = new Set(g.dm.state().tokens.map(x => x.id));
    await g.ok({ type: "add", map, url: entry.token, name, kind: "monster", ...at, hidden: true, hpMax: 11 }); await settle();
    return g.dm.state().tokens.find(x => !before.has(x.id)).id;
  };
  // on a map without regions: in no form
  const id = await put(plain.url, { x: 0.5, y: 0.5 });
  let tok = g.token(id);
  assert.deepEqual([tok.url, tok.name, "form" in tok], [urlOf(NEUTRAL), "Corrupted Elf", false]);
  await g.ok({ type: "update", id, hp: 6 });
  // the DM's Form choice: Fire, then Water, then Fire again; nothing else changes
  for (const tag of ["fire", "water", "fire"]) {
    await g.ok({ type: "creatureForm", id, form: tag }); await settle();
    tok = g.token(id);
    assert.deepEqual([tok.id, tok.url, tok.name, tok.form.tag, tok.hp, tok.hpMax], [id, tokenUrl(tag), nameOf(tag), tag, 6, 11], tag);
  }
  assert.match(g.secret().filter(x => /changes form/.test(x))[0], /\(set by the DM\): no form to Fire Form, now Corrupted Elf - Fire Form\. HP 6\/11 kept\./);
  // put down on a road: the region decides at once, and a crossing changes it as for any elf
  const road = roads[0], [a, b] = sides(road.regions), sq = roadSq(road), second = await put(road.map, sq(5), "Corrupted Elf 2");
  tok = g.token(second);
  assert.deepEqual([tok.url, tok.name, tok.form.tag], [tokenUrl(a.tag), "Corrupted Elf 2 - " + formOf(a.tag).name, a.tag]);
  tok = await g.move(second, sq(21));
  assert.deepEqual([tok.url, tok.form.tag], [tokenUrl(b.tag), b.tag]);
  // players: never a form record, never a DM-only picture path
  await g.ok({ type: "update", id, hidden: false }); await g.ok({ type: "update", id: second, hidden: false }); await settle();
  assert.ok(!JSON.stringify(player.messages).includes("Artwork/"), "no DM-only picture path reaches a player");
  for (const x of player.state().tokens.filter(x => x.id === id || x.id === second)) assert.ok(!("form" in x) && !("hp" in x));
  assert.equal((await fetch(g.s.base + urlOf("Artwork/Tokens/Neutral/Corrupted Elf - Token - 512.webp"))).status, 404, "the art stays the DM's");
});
