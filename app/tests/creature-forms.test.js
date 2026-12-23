// Run from repository root: node --test app/tests/creature-forms.test.js
// Creatures with forms and the region trigger (engine/creature-forms.js, engine/map-regions.js, server.js formMoved).
// campaign.json "creatureForms" names a creature's forms; the DM marks regions with tags on a map (the room setup's "regions",
// the DM's alone). A token of such a creature that crosses into a region of another tag changes form on the same token:
// picture, name and form change; id, hit points, conditions, effects and initiative place do not. The DM can set a form by
// hand and turn the automatic change off. A pack without "creatureForms" or without regions plays exactly as before.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const CreatureForms = require("../engine/creature-forms.js");
const MapRegions = require("../engine/map-regions.js");
const MapConfiguration = require("../engine/map-configuration.js");
const Manifest = require("../engine/campaign-manifest.js");
const { server, fetchTimed: fetch, actionHeaders } = require("./server-test-kit.js");

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
const base = { version: 1, ruleset: "5e-2014", id: "forms-pack", title: "Forms pack", features: {} };
const MAP = "/content/" + encodeURI("Lairs/images/01 Road map.png");
const tokenPath = name => `Monsters/images/Frost Imp - ${name} Form token.png`;
const urlOf = rel => "/content/" + encodeURI(rel);
const FORMS = [
  { tag: "fire", name: "Fire Form", token: tokenPath("Fire"), powers: "Monsters/Frost Imp - Powers.md#Fire powers" },
  { tag: "water", name: "Water Form", token: tokenPath("Water"), powers: "Monsters/Frost Imp - Powers.md#Water powers" },
  { tag: "center", name: "Center Form", token: tokenPath("Center"), entryRoll: { die: 6, label: "First influence", results: ["One", "Two", "Three", "Four", "Five", "Six"] } },
];
// left half fire, right half water, a center square in the middle of the right half
const REGIONS = [
  { name: "Fire approach", tag: "fire", x: 0, y: 0, w: 0.5, h: 1 },
  { name: "Water approach", tag: "water", x: 0.5, y: 0, w: 0.5, h: 0.5 },
  { name: "The middle", tag: "center", x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
];

// ---------- the manifest's shape checks ----------
test("creatureForms: good creatures and forms kept, every bad one left out with one warning", () => {
  const warned = [];
  const m = Manifest.normalizeManifest({ ...base, creatureForms: [
    { creature: "Frost Imp", forms: [...FORMS,
      { tag: "Fire", name: "Bad tag", token: tokenPath("X") }, { tag: "fire", name: "Again", token: tokenPath("Y") },
      { tag: "air", name: "Fire Form", token: tokenPath("Z") }, { tag: "earth", name: "Earth", token: "../outside.png" },
      { tag: "earth", name: "Earth", token: "content/map-configs/x.png" }, { tag: "earth", name: "Earth", token: "Monsters/x.md" },
      { tag: "earth", name: "Earth", token: tokenPath("E"), powers: "Monsters/x.png" }, { tag: "earth", name: "Earth", token: tokenPath("E"), powers: "Monsters/x.md#" },
      { tag: "earth", name: "Earth", token: tokenPath("E"), entryRoll: { die: 1, label: "x" } },
      { tag: "earth", name: "Earth", token: tokenPath("E"), entryRoll: { die: 6, label: "x", results: ["a"] } },
      { tag: "earth", name: "Earth", token: tokenPath("E"), extra: 1 }, "not a form"] },
    { creature: "Frost Imp", forms: FORMS },
    { creature: "Lonely", forms: [FORMS[0]] },
    { creature: "x".repeat(61), forms: FORMS },
    { creature: "No list", forms: "fire" },
    "nothing",
  ] }, w => warned.push(w));
  assert.equal(m.creatureForms.length, 1);
  assert.deepEqual(m.creatureForms[0].forms.map(f => f.tag), ["fire", "water", "center"]);
  assert.deepEqual(m.creatureForms[0].forms[0].powers, { note: "Monsters/Frost Imp - Powers.md", heading: "Fire powers" });
  assert.deepEqual(m.creatureForms[0].forms[2].entryRoll.die, 6);
  assert.equal(warned.length, 12 + 5, warned.join("\n"));
  assert.ok(warned.every(w => /^creatureForms entry \d+.* was left out: /.test(w)), warned.join("\n"));
  assert.match(warned.find(w => w.includes('"Again"')), /tag is used by another form/);
  assert.match(warned.find(w => w.includes("entry 2 ")), /listed twice/);
  assert.match(warned.find(w => w.includes('"Lonely"')), /at least two good forms/);
  assert.deepEqual(Manifest.normalizeManifest(base).creatureForms, [], "none listed: none");
  assert.deepEqual(Manifest.normalizeManifest({ ...base, creatureForms: {} }, w => warned.push(w)).creatureForms, []);
  assert.match(warned.at(-1), /creatureForms is not a list/);
});

// ---------- regions ----------
test("regions: kept in the room setup, checked, and a point belongs to the region strictly around it", () => {
  const env = { version: 1, map: MAP, vision: { ambient: "bright", walls: [], doors: [], windows: [], lights: [] }, doorIds: [], lightIds: [] };
  assert.deepEqual(MapConfiguration.validateEnvelope({ ...env, regions: REGIONS }, MAP).regions, REGIONS);
  assert.equal("regions" in MapConfiguration.validateEnvelope({ ...env, regions: [] }, MAP), false, "an empty list is not kept");
  for (const bad of [[{ ...REGIONS[0], tag: "Fire" }], [{ ...REGIONS[0], name: "" }], [{ ...REGIONS[0], w: 0 }], [{ ...REGIONS[0], x: 0.6 }],
    [{ ...REGIONS[0], extra: 1 }], [{ ...REGIONS[0], name: "<b>" }], "x", Array(65).fill(REGIONS[0])])
    assert.throws(() => MapConfiguration.validateEnvelope({ ...env, regions: bad }, MAP), JSON.stringify(bad).slice(0, 60));
  assert.equal(MapRegions.tagAt(REGIONS, { x: 0.25, y: 0.5 }), "fire");
  assert.equal(MapRegions.tagAt(REGIONS, { x: 0.75, y: 0.25 }), "water");
  assert.equal(MapRegions.tagAt(REGIONS, { x: 0.5, y: 0.25 }), null, "on the boundary line: in neither region");
  const overlap = [...REGIONS, { name: "Overlap", tag: "water", x: 0.2, y: 0.2, w: 0.1, h: 0.1 }];
  assert.equal(MapRegions.tagAt(overlap, { x: 0.25, y: 0.25 }), null, "regions of different tags overlap: no tag");
  assert.equal(MapRegions.overlapAt(overlap, { x: 0.25, y: 0.25 }), true);
  assert.equal(MapRegions.tagAt([], { x: 0.5, y: 0.5 }), null);
});

test("the trigger: a crossing changes form, a move inside one region, onto no region or with the change off does not", () => {
  const list = Manifest.normalizeManifest({ ...base, creatureForms: [{ creature: "Frost Imp", forms: FORMS }] }).creatureForms;
  const imp = () => ({ id: "t1", url: urlOf(tokenPath("Fire")), name: "Frost Imp - Fire Form", hp: 4, hpMax: 11, conds: ["bloodied"], x: 0.25, y: 0.5 });
  const at = (x, y) => ({ x, y });
  assert.equal(CreatureForms.onMove(imp(), at(0.25, 0.5), at(0.1, 0.9), REGIONS, list), null, "inside the same region");
  assert.equal(CreatureForms.onMove(imp(), at(0.25, 0.5), at(0.5, 0.25), REGIONS, list), null, "onto the boundary line");
  assert.equal(CreatureForms.onMove(imp(), at(0.25, 0.5), at(0.75, 0.25), [], list), null, "a map without regions");
  assert.equal(CreatureForms.onMove({ ...imp(), form: { creature: "Frost Imp", tag: "fire", auto: false } }, at(0.25, 0.5), at(0.75, 0.25), REGIONS, list), null, "automatic change off");
  assert.equal(CreatureForms.onMove({ ...imp(), url: "/content/Monsters/images/Other%20token.png", name: "Snow Owl" }, at(0.25, 0.5), at(0.75, 0.25), REGIONS, list), null, "another creature");
  const t = imp(), change = CreatureForms.onMove(t, at(0.25, 0.5), at(0.75, 0.25), REGIONS, list);
  assert.equal(change.to.tag, "water");
  const said = CreatureForms.apply(t, change, () => 3);
  assert.deepEqual([t.id, t.hp, t.hpMax, t.conds, t.url, t.name, t.form], ["t1", 4, 11, ["bloodied"], urlOf(tokenPath("Water")), "Frost Imp - Water Form", { creature: "Frost Imp", tag: "water", auto: true }]);
  assert.match(said.dm, /Fire Form to Water Form.*HP 4\/11 kept/);
  assert.equal(said.players, "Frost Imp changes into its Water Form.");
  const c2 = CreatureForms.onMove(t, at(0.75, 0.25), at(0.75, 0.75), REGIONS, list), s2 = CreatureForms.apply(t, c2, () => 3);
  assert.deepEqual(s2.rolled, { n: 3, die: 6, label: "First influence", result: "Three" }, "the center form's entry roll");
  assert.equal(CreatureForms.renamed("Imp 2", FORMS[0], FORMS[1]), "Imp 2 - Water Form", "a name without a form gets one");
  assert.equal(CreatureForms.renamed("Imp (Fire Form)", FORMS[0], FORMS[1]), "Imp (Water Form)");
});

// ---------- a running server ----------
async function pack(t, { forms = true, neutral = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-forms-")), data = path.join(root, "data"), content = path.join(root, "content");
  {
    const put = (rel, body) => { const f = path.join(content, ...rel.split("/")); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body); };
    fs.mkdirSync(data);
    put("Lairs/images/01 Road map.png", png); put("Lairs/01 Road.md", "# Road\n\nSize: 20 x 20 squares\n");
    for (const n of ["Fire", "Water", "Center"]) put(tokenPath(n), png);
    put("Monsters/Frost Imp - Powers.md", "---\nvisibility: dm-only\n---\n# Powers\n\n## Fire powers\n\nBurn.\n\n## Water powers\n\nSoak.\n");
    if (neutral) { // the creature's own picture (no form) for the monster list, and the art it was made from, kept for the DM
      put("Monsters/Frost Imp.md", "---\ntype: monster\n---\n# Frost Imp\n");
      put(NEUTRAL, png); put(NEUTRAL_ART, png);
      put("content/dm-only-pictures.json", JSON.stringify({ version: 1, paths: ["Artwork/Tokens/Neutral/"] }));
    }
    if (forms) put("campaign.json", JSON.stringify({ ...base, creatureForms: [{ creature: "Frost Imp", forms: [...FORMS,
      { tag: "missing", name: "Missing Form", token: tokenPath("Missing") }] }] }));
  }
  const s = server(t, { root, data, content });
  await s.start();
  const f = { s, root, data, content };
  f.screen = (role, name) => s.connect(s.base + "/api/events?role=" + role + "&name=" + encodeURIComponent(name), (res, done) => {
    const sc = { messages: [], name }; let rest = ""; res.setEncoding("utf8");
    res.on("data", chunk => {
      rest += chunk;
      for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
        const line = rest.slice(0, i); if (!line.startsWith("data: ")) continue;
        const m = JSON.parse(line.slice(6)); if (m.type === "ping") continue;
        sc.messages.push(m); if (m.type === "hello") { sc.hello = m; sc.id = m.you.connection; done(sc); }
      }
    });
    sc.state = () => { const m = sc.messages.filter(m => m.type === "state" || m.type === "hello").at(-1); return m.state; };
    sc.chat = () => [...sc.hello.state.chat, ...sc.messages.filter(m => m.type === "chat").map(m => m.entry)];
  });
  f.act = async (a, sc) => {
    const r = await fetch(s.base + "/api/action", { method: "POST", headers: { "Content-Type": "application/json", ...(sc ? { "x-connection": sc.id } : await actionHeaders(s.base, "dm")) }, body: JSON.stringify(a) });
    return [r.status, await r.text()];
  };
  f.config = async (body, sc) => {
    const r = await fetch(s.base + "/api/map-configuration", { method: "POST", headers: { "Content-Type": "application/json", "x-connection": sc.id }, body: JSON.stringify(body) });
    return [r.status, await r.text()];
  };
  return f;
}
const settle = () => new Promise(r => setTimeout(r, 150));
// players are sent a monster only while a hero can see it: one standing near
async function scout(f) {
  for (const a of [{ type: "sheet", owner: "Pat", sheet: { id: "hero-scout1", name: "Scout", cls: "Fighter", level: 1, hp: 10, hpMax: 10 } }, { type: "add", map: MAP, sheetId: "hero-scout1", name: "Scout", kind: "player", url: "", x: 0.5, y: 0.6 }])
    assert.ok((await f.act(a))[0] < 300, a.type);
  await settle();
}
const NEUTRAL = "Monsters/images/Frost Imp token.png", NEUTRAL_ART = "Artwork/Tokens/Neutral/Frost Imp - Token.png";

test("identity: a token with the creature's name and its own picture is that creature, in no form yet", () => {
  const list = Manifest.normalizeManifest({ ...base, creatureForms: [{ creature: "Frost Imp", forms: FORMS }] }).creatureForms;
  const who = name => { const w = CreatureForms.identify({ name, kind: "monster", url: urlOf(NEUTRAL) }, list); return w ? (w.form ? w.form.tag : "none") : null; };
  assert.deepEqual(["Frost Imp", "frost imp 2", "Frost Imp #3", "Frost Imp - Water Form", "Frost Imp 2 (Fire Form)"].map(who), ["none", "none", "none", "water", "fire"]);
  assert.deepEqual(["Frost Imp Captain", "Frost Imps", "Snow Owl", ""].map(who), [null, null, null, null], "another creature's name");
  assert.equal(CreatureForms.identify({ name: "Frost Imp", kind: "player", url: urlOf(NEUTRAL) }, list), null, "never a hero's token");
  assert.equal(CreatureForms.identify({ name: "Frost Imp", url: urlOf(tokenPath("Water")) }, list).form.tag, "water", "the picture comes first");
  // in no form, it takes the form of the region it is put down in or moves into
  const t = { id: "n1", name: "Frost Imp", kind: "monster", url: urlOf(NEUTRAL), hp: 11, hpMax: 11 };
  const change = CreatureForms.onMove(t, null, { x: 0.75, y: 0.25 }, REGIONS, list);
  assert.deepEqual([change.from, change.to.tag], [null, "water"]);
  CreatureForms.apply(t, change, () => 1);
  assert.deepEqual([t.url, t.name, t.form], [urlOf(tokenPath("Water")), "Frost Imp - Water Form", { creature: "Frost Imp", tag: "water", auto: true }]);
});

test("the creature's own picture from the monster list: placed in no form, the Form choice changes it and back, players get no DM-only path", async t => {
  const f = await pack(t, { neutral: true });
  let dm = await f.screen("dm", "DM"), player = await f.screen("player", "Pat");
  const entry = dm.hello.catalog.monsters.find(m => m.name === "Frost Imp");
  assert.equal(entry.token, urlOf(NEUTRAL), "the monster list's entry places the creature's own picture");
  assert.deepEqual(player.hello.catalog.monsters, [], "a player's catalog has no monsters");
  // put down as the monster list does, where no region is: it stays in no form
  assert.equal((await f.act({ type: "add", map: MAP, url: entry.token, name: entry.name, kind: "monster", x: 0.5, y: 0.5, hidden: true, hpMax: 11 }))[0], 204);
  await settle();
  const id = dm.state().tokens[0].id;
  assert.deepEqual([dm.state().tokens[0].url, dm.state().tokens[0].name, "form" in dm.state().tokens[0]], [urlOf(NEUTRAL), "Frost Imp", false]);
  // a save and reload keeps it in no form
  await new Promise(r => setTimeout(r, 1500)); // the game is written within two seconds of a change
  await f.s.stop(); await f.s.start();
  dm = await f.screen("dm", "DM2"); player = await f.screen("player", "Pat");
  assert.deepEqual([dm.state().tokens[0].id, dm.state().tokens[0].url, "form" in dm.state().tokens[0]], [id, urlOf(NEUTRAL), false], "still in no form after a restart");
  // switching the automatic change alone gives it no form
  assert.equal((await f.act({ type: "creatureForm", id, auto: false }))[0], 200); await settle();
  assert.deepEqual([dm.state().tokens[0].url, dm.state().tokens[0].form], [urlOf(NEUTRAL), { creature: "Frost Imp", auto: false }]);
  assert.equal((await f.act({ type: "creatureForm", id, auto: true }))[0], 200);
  // the DM's Form choice: fire, then water, then fire again; hit points kept throughout
  assert.equal((await f.act({ type: "update", id, hp: 5 }))[0], 204);
  const [s1, m1] = await f.act({ type: "creatureForm", id, form: "fire" }); assert.equal(s1, 200, m1); await settle();
  let tok = dm.state().tokens[0];
  assert.deepEqual([tok.id, tok.url, tok.name, tok.hp, tok.hpMax, tok.form], [id, urlOf(tokenPath("Fire")), "Frost Imp - Fire Form", 5, 11, { creature: "Frost Imp", tag: "fire", auto: true }]);
  assert.match(dm.chat().filter(e => e.secret).at(-1).text, /\(set by the DM\): no form to Fire Form, now Frost Imp - Fire Form\. HP 5\/11 kept\./);
  await f.act({ type: "creatureForm", id, form: "water" }); await settle();
  assert.deepEqual([dm.state().tokens[0].url, dm.state().tokens[0].name], [urlOf(tokenPath("Water")), "Frost Imp - Water Form"]);
  await f.act({ type: "creatureForm", id, form: "fire" }); await settle();
  tok = dm.state().tokens[0];
  assert.deepEqual([tok.url, tok.name, tok.hp, tok.form.tag], [urlOf(tokenPath("Fire")), "Frost Imp - Fire Form", 5, "fire"], "and back");
  // a second one put down in a marked region takes that region's form at once
  assert.equal((await f.config({ type: "regions", url: MAP, regions: REGIONS }, dm))[0], 200);
  await f.act({ type: "add", map: MAP, url: entry.token, name: "Frost Imp 2", kind: "monster", x: 0.75, y: 0.25, hidden: true, hpMax: 11 }); await settle();
  const two = dm.state().tokens.find(x => x.name.startsWith("Frost Imp 2"));
  assert.deepEqual([two.url, two.name, two.form.tag], [urlOf(tokenPath("Water")), "Frost Imp 2 - Water Form", "water"]);
  // shown to the players: a form's picture, no form record; never a DM-only path, and the art itself stays the DM's
  await scout(f);
  await f.act({ type: "update", id, hidden: false }); await settle();
  const seen = player.state().tokens.find(x => x.id === id);
  assert.deepEqual([seen.url, "form" in seen, "hp" in seen], [urlOf(tokenPath("Fire")), false, false]);
  assert.ok(!JSON.stringify(player.messages).includes("Artwork"), "no DM-only picture path reaches a player");
  assert.equal((await fetch(f.s.base + urlOf(NEUTRAL_ART))).status, 404, "the art is the DM's");
});

test("the whole trigger on a running server: regions are the DM's, a crossing changes form and keeps everything else", async t => {
  const f = await pack(t), dm = await f.screen("dm", "DM"), player = await f.screen("player", "Pat");
  // a form whose picture is missing is left out with one line
  assert.match(f.s.output, /the Missing Form of Frost Imp was left out: there is no such file/);
  const forms = dm.hello.catalog.forms;
  assert.deepEqual(forms[0].forms.map(x => x.tag), ["fire", "water", "center"]);
  assert.deepEqual(forms[0].forms[0].powers, { url: urlOf("Monsters/Frost Imp - Powers.md"), heading: "Fire powers" });
  assert.equal(player.hello.catalog.forms, undefined, "a player's catalog has no forms");
  // only the DM saves or reads regions; the powers note is the DM's
  assert.equal((await f.config({ type: "regions", url: MAP, regions: REGIONS }, player))[0], 403);
  assert.equal((await fetch(f.s.base + "/api/map-configuration?map=" + encodeURIComponent(MAP), { headers: { "x-connection": player.id } })).status, 403);
  assert.equal((await fetch(f.s.base + urlOf("Monsters/Frost Imp - Powers.md"))).status, 404, "a player cannot read the powers");
  const [ok, saved] = await f.config({ type: "regions", url: MAP, regions: REGIONS }, dm);
  assert.equal(ok, 200, saved); assert.deepEqual(JSON.parse(saved).configuration.regions, REGIONS);
  assert.equal((await f.config({ type: "regions", url: MAP, regions: [{ ...REGIONS[0], tag: "Bad tag" }] }, dm))[0], 400);
  // a wall editor save without regions keeps them
  const env = { version: 1, map: MAP, vision: { ambient: "bright", walls: [{ a: { x: 0.1, y: 0.1 }, b: { x: 0.2, y: 0.1 } }], doors: [], windows: [], lights: [] }, doorIds: [], lightIds: [] };
  const [s2, after] = await f.config({ type: "save", url: MAP, configuration: env }, dm);
  assert.equal(s2, 200, after); assert.deepEqual(JSON.parse(after).configuration.regions, REGIONS);

  // the DM puts a Fire Form imp down in the fire region, shows it, damages it, puts a condition and an effect on it, rolls initiative
  assert.equal((await f.act({ type: "add", map: MAP, url: urlOf(tokenPath("Fire")), name: "Frost Imp - Fire Form", kind: "monster", x: 0.25, y: 0.5, hpMax: 11 }))[0], 204);
  await settle();
  const id = dm.state().tokens[0].id;
  for (const a of [{ type: "update", id, hidden: false }, { type: "update", id, hp: 4, conds: ["bloodied", "poisoned"] }, { type: "initRoll", map: MAP }]) assert.equal((await f.act(a))[0], 204, a.type);
  const [fx, fxText] = await f.act({ type: "effectApply", tokenId: id, effect: { id: "bless", name: "Bless", duration: { kind: "rounds", rounds: 10 }, operations: [{ kind: "add", stat: "attack", value: 1 }] } });
  assert.equal(fx, 200, fxText);
  await settle();
  await scout(f);
  const before = dm.state(), initBefore = before.init[MAP].order.map(o => [o.tokenId, o.value]), turn = before.init[MAP].turn;
  assert.deepEqual(before.tokens[0].form, undefined, "placed in the region of the form it already wears: nothing to change");

  // a move inside the fire region: no change
  assert.equal((await f.act({ type: "move", id, x: 0.1, y: 0.9 }))[0], 204); await settle();
  assert.equal(dm.state().tokens[0].url, urlOf(tokenPath("Fire")));
  // across the boundary into water: the same token changes form
  assert.equal((await f.act({ type: "move", id, x: 0.75, y: 0.25 }))[0], 204); await settle();
  const now = dm.state(), tok = now.tokens[0];
  assert.deepEqual([tok.id, tok.url, tok.name, tok.hp, tok.hpMax, tok.conds, tok.hidden], [id, urlOf(tokenPath("Water")), "Frost Imp - Water Form", 4, 11, ["bloodied", "poisoned"], false]);
  assert.deepEqual(tok.form, { creature: "Frost Imp", tag: "water", auto: true });
  assert.deepEqual(now.init[MAP].order.map(o => [o.tokenId, o.value]), initBefore, "initiative place and roll kept");
  assert.equal(now.init[MAP].turn, turn);
  assert.equal(now.init[MAP].order.find(o => o.tokenId === id).name, "Frost Imp - Water Form", "the initiative entry takes the new name");
  assert.deepEqual(now.effects.active.map(e => [e.name, e.tokenId]), [["Bless", id]], "the effect stays on the token");
  const dmLine = dm.chat().find(e => /changes form/.test(e.text || ""));
  assert.ok(dmLine && dmLine.secret, "the DM's line is secret");
  assert.match(dmLine.text, /entering Water approach: Fire Form to Water Form, now Frost Imp - Water Form\. HP 4\/11 kept\./);
  assert.ok(player.chat().some(e => e.text === "Frost Imp changes into its Water Form."), "a player who can see it is told");
  assert.ok(!player.chat().some(e => /changes form|approach/.test(e.text || "")), "never the DM's line or a region name");
  // a player's screen: the new picture, no form record, no hit points, no regions
  const seen = player.state().tokens.find(x => x.id === id);
  assert.deepEqual([seen.url, seen.name, "form" in seen, "hp" in seen], [urlOf(tokenPath("Water")), "Frost Imp - Water Form", false, false]);
  assert.ok(!JSON.stringify(player.messages).includes("Water approach"));
  assert.equal((await fetch(f.s.base + urlOf(tokenPath("Water")))).status, 200, "the shown token's new picture is the players' to load");
  // into the center: the entry roll is the DM's alone
  assert.equal((await f.act({ type: "move", id, x: 0.75, y: 0.75 }))[0], 204); await settle();
  assert.match(dm.chat().filter(e => e.secret).at(-1).text, /First influence: d6 [1-6] \((One|Two|Three|Four|Five|Six)\)\./);
  assert.ok(!player.chat().some(e => /First influence/.test(e.text || "")));
  assert.equal(dm.state().tokens[0].hp, 4, "a change never heals");

  // by hand: players are refused; the DM sets a form and turns the automatic change off
  assert.equal((await f.act({ type: "creatureForm", id, form: "fire" }, player))[0], 403);
  assert.equal((await f.act({ type: "creatureForm", id, form: "earth" }))[0], 400);
  assert.equal((await f.act({ type: "creatureForm", id, form: "fire" }))[0], 200); await settle();
  assert.equal(dm.state().tokens[0].url, urlOf(tokenPath("Fire")));
  assert.match(dm.chat().filter(e => e.secret).at(-1).text, /\(set by the DM\): Center Form to Fire Form/);
  assert.equal((await f.act({ type: "creatureForm", id, auto: false }))[0], 200); await settle();
  assert.equal((await f.act({ type: "move", id, x: 0.75, y: 0.25 }))[0], 204); await settle();
  assert.deepEqual([dm.state().tokens[0].url, dm.state().tokens[0].form.auto], [urlOf(tokenPath("Fire")), false], "automatic change off: it keeps its form");
  assert.equal((await f.act({ type: "creatureForm", id, auto: true }))[0], 200);
  assert.equal((await f.act({ type: "move", id, x: 0.25, y: 0.5 }))[0], 204); await settle();
  assert.equal((await f.act({ type: "move", id, x: 0.75, y: 0.25 }))[0], 204); await settle();
  assert.equal(dm.state().tokens[0].url, urlOf(tokenPath("Water")), "back on: the next crossing changes it");

  // a hidden token changes silently for the players
  assert.equal((await f.act({ type: "update", id, hidden: true }))[0], 204);
  const heard = player.chat().length;
  assert.equal((await f.act({ type: "move", id, x: 0.25, y: 0.5 }))[0], 204); await settle();
  assert.equal(dm.state().tokens[0].url, urlOf(tokenPath("Fire")));
  assert.equal(player.chat().length, heard, "nothing said to players of a hidden creature");
});

test("a retreat keeps everything across a restart: form, hit points, conditions, automatic switch and the regions", async t => {
  const f = await pack(t), dm = await f.screen("dm", "DM");
  assert.equal((await f.config({ type: "regions", url: MAP, regions: REGIONS }, dm))[0], 200);
  await f.act({ type: "add", map: MAP, url: urlOf(tokenPath("Fire")), name: "Frost Imp - Fire Form", kind: "monster", x: 0.25, y: 0.5, hpMax: 11 });
  await settle();
  const id = dm.state().tokens[0].id;
  await f.act({ type: "update", id, hp: 6, conds: ["restrained"] });
  await f.act({ type: "move", id, x: 0.75, y: 0.25 });
  await f.act({ type: "creatureForm", id, auto: false });
  await f.act({ type: "update", id, hidden: true }); // the heroes retreat; the DM hides the group
  await settle();
  const kept = dm.state().tokens[0];
  await new Promise(r => setTimeout(r, 1500)); // the game is written within two seconds of a change
  await f.s.stop(); await f.s.start();
  const again = await f.screen("dm", "DM2"), back = again.state().tokens.find(x => x.id === id);
  assert.deepEqual(back, kept, "the same token, as it was left");
  assert.deepEqual([back.hp, back.conds, back.form], [6, ["restrained"], { creature: "Frost Imp", tag: "water", auto: false }]);
  const r = await (await fetch(f.s.base + "/api/map-configuration?map=" + encodeURIComponent(MAP), { headers: { "x-connection": again.id } })).json();
  assert.deepEqual(r.configuration.regions, REGIONS);
  // met again later: revealed, it is still the Water Form with 6 hit points; with the switch back on it changes on crossing
  await f.act({ type: "update", id, hidden: false });
  await f.act({ type: "creatureForm", id, auto: true });
  await f.act({ type: "move", id, x: 0.25, y: 0.5 }); await settle();
  const last = again.state().tokens.find(x => x.id === id);
  assert.deepEqual([last.url, last.hp, last.conds], [urlOf(tokenPath("Fire")), 6, ["restrained"]]);
});

test("a campaign without creatureForms plays as before: no forms, no change, and creatureForm is refused", async t => {
  const f = await pack(t, { forms: false }), dm = await f.screen("dm", "DM");
  assert.equal(dm.hello.catalog.forms, undefined);
  assert.equal((await f.config({ type: "regions", url: MAP, regions: REGIONS }, dm))[0], 200, "regions can still be drawn");
  await f.act({ type: "add", map: MAP, url: urlOf(tokenPath("Fire")), name: "Frost Imp - Fire Form", kind: "monster", x: 0.25, y: 0.5, hpMax: 11 });
  await settle();
  const id = dm.state().tokens[0].id;
  await f.act({ type: "move", id, x: 0.75, y: 0.25 }); await settle();
  const tok = dm.state().tokens[0];
  assert.deepEqual([tok.url, tok.name, "form" in tok], [urlOf(tokenPath("Fire")), "Frost Imp - Fire Form", false]);
  const [status, text] = await f.act({ type: "creatureForm", id, form: "water" });
  assert.equal(status, 400); assert.match(text, /not a creature with forms/);
  assert.ok(!/creatureForms/.test(f.s.output));
});

test("the Halloween pack (no campaign.json) has no forms and nothing about them in the log", async t => {
  const halloween = path.join(__dirname, "..", "..", "campaigns", "halloween-haunted-mansion");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-forms-h-")), data = path.join(root, "data"); fs.mkdirSync(data);
  const s = server(t, { root, data, content: halloween }); await s.start();
  const r = await fetch(s.base + "/api/catalog", { headers: await actionHeaders(s.base, "dm") });
  const cat = await r.json();
  assert.ok(cat.maps.length > 0); assert.equal(cat.forms, undefined);
  assert.ok(!/creatureForms|creature form/i.test(s.output));
});

// ---------- the page: the token card and the region list (client/creature-forms.js) ----------
test("the page's helpers: the tags offered, a typed tag, and which token is a creature with forms", () => {
  const ctx = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "client", "creature-forms.js"), "utf8"), ctx);
  const UI = ctx.FormRegionsUI, forms = [{ creature: "Frost Imp", forms: FORMS.map(x => ({ tag: x.tag, name: x.name, url: urlOf(x.token) })) }];
  assert.deepEqual([...UI.tags(forms)], ["fire", "water", "center"]);
  assert.deepEqual([UI.cleanTag(" Fire "), UI.cleanTag("two words"), UI.cleanTag("")], ["fire", "", ""]);
  assert.equal(UI.identify({ url: urlOf(tokenPath("Water")) }, forms).form.tag, "water");
  assert.equal(UI.identify({ url: urlOf(tokenPath("Water")), form: { creature: "Frost Imp", tag: "fire" } }, forms).form.tag, "fire");
  assert.equal(UI.identify({ url: "/content/x.png" }, forms), null);
  assert.equal(UI.identify({ url: urlOf(NEUTRAL), name: "Frost Imp 2", kind: "monster" }, forms).form, null, "by its name, in no form yet");
  assert.equal(UI.identify({ url: urlOf(NEUTRAL), name: "Frost Imp - Water Form" }, forms).form.tag, "water");
  assert.equal(UI.identify({ url: urlOf(NEUTRAL), name: "Frost Imp Captain" }, forms), null);
  assert.match(fs.readFileSync(path.join(__dirname, "..", "client", "creature-forms.js"), "utf8"), /No form yet/, "the Form choice of a creature in no form");
  assert.deepEqual([...UI.overlaps(REGIONS)], [], "regions that only touch do not overlap");
  assert.deepEqual([...UI.overlaps([...REGIONS, { name: "Odd", tag: "water", x: 0.4, y: 0.4, w: 0.2, h: 0.2 }])].sort(), [0, 2, 3], "the Map Builder flags an overlap of different tags");
  const html = fs.readFileSync(path.join(__dirname, "..", "client", "index.html"), "utf8");
  assert.ok(html.indexOf('<script src="reveal-areas.js"></script>') < html.indexOf('<script src="creature-forms.js"></script>'), "after reveal-areas.js, whose rectangle it uses");
  assert.match(html, /<div class="tab dm-only" data-tab="map">[\s\S]*id="formRegionTools"/, "in the DM's Map tab");
});
