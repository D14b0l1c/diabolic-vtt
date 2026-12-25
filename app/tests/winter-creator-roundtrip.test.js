// Run from repository root: node --test app/tests/winter-creator-roundtrip.test.js
// The Winter Wonderland pack through the Campaign Creator (docs/campaign-creator.md, "Round trip"): the pack is put in the
// library of a server of its own (a temp folder) as a campaign the Creator may edit, opened in a Create session, and saved to
// the library again; the saved campaign must mean what the pack means, file by file (pack-compare.js: JSON by its values,
// notes by their words, pictures by their bytes). Then the same with every form of the Creator sent back as the panel fills
// it (the settings, each map's setup through the Map Builder's save, each monster, each area event, each goal, house rule and
// rules option): nothing a form shows unchanged may change the campaign. Last, real changes through the engine on a copy of
// the pack's files: what was changed changes, and nothing else does.
// What a save may add or change: in campaign.json the version it was saved as (templateVersion, updatedAt, and schemaVersion
// and status where the pack does not give them yet); in content/game-start.json the order of the pinned notes of different
// maps (each map's own notes keep their order).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { apiFixture } = require("./api-test-kit.js");
const { fetchTimed, START_GAME_MS } = require("./server-test-kit.js");
const { comparePacks, jsonDiff } = require("./pack-compare.js");
const Creator = require("../engine/campaign-creator.js");
const Panel = require("../client/creator.js");

const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
const manifest = JSON.parse(fs.readFileSync(path.join(pack, "campaign.json"), "utf8"));
const json = async r => { const x = await r.text(); try { return JSON.parse(x); } catch { return x; } };
const VERSION_FIELDS = new Set([".templateVersion", ".updatedAt"]);
// the values a save may change; anything else that differs is a loss
function allowed(file, p) {
  if (file === "campaign.json" && p !== null) {
    if (VERSION_FIELDS.has(p)) return true;
    if (p === ".schemaVersion" && manifest.schemaVersion === undefined) return true;
    if (p === ".status" && manifest.status === undefined) return true;
  }
  return file === "content/game-start.json" && p === ".pins"; // compared below, map by map
}
const pinsByMap = file => { const out = {}; for (const p of JSON.parse(fs.readFileSync(file, "utf8")).pins || []) (out[p.map] = out[p.map] || []).push(p); return out; };
function assertSame(saved) {
  const diff = comparePacks(pack, saved, { ignore: allowed });
  assert.deepEqual(diff, [], "the saved campaign differs from the pack:\n" + diff.map(d => d.what + " " + d.file + " " + d.detail).join("\n"));
  const pins = jsonDiff(pinsByMap(path.join(pack, "content", "game-start.json")), pinsByMap(path.join(saved, "content", "game-start.json")));
  assert.deepEqual(pins, [], "the pinned notes differ");
  const m = JSON.parse(fs.readFileSync(path.join(saved, "campaign.json"), "utf8"));
  assert.equal(m.templateVersion, (manifest.templateVersion || 0) + 1, "saved as the next version");
  assert.equal(m.schemaVersion, 1); assert.equal(m.status, "published");
}

// A Create session on the pack as a campaign of the library: { f, dm, game, key, lib, c (Creator request) }
async function session(t, change) {
  const f = await apiFixture(t, {});
  const lib = path.join(f.data, "campaigns", "custom", manifest.id);
  fs.cpSync(pack, lib, { recursive: true });
  if (change) change(lib);
  const ref = "custom/" + manifest.id;
  assert.ok((await json(await f.get("/api/library/campaigns"))).some(c => c.ref === ref), "the pack is in the library");
  const r = await fetchTimed(f.base + "/api/games", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ campaign: ref, mode: "authoring" }), timeoutMs: START_GAME_MS });
  assert.equal(r.status, 201, await r.clone().text());
  const made = await r.json(), key = made.dmKey, dm = await f.screen("dm", "Builder", "&gamekey=" + encodeURIComponent(key));
  const c = async (p, body) => {
    const res = body === undefined ? await f.get(p, { "x-connection": dm.id }) : await f.post(p, body, { "content-type": "application/json", "x-connection": dm.id });
    const out = await json(res); assert.equal(res.status, 200, p + ": " + JSON.stringify(out)); return out;
  };
  const save = async () => {
    await new Promise(res => setTimeout(res, 500)); // the game's own save, as a DM would wait for it
    const s = await fetchTimed(f.base + "/api/games/" + made.game.id + "/save-to-library", { method: "POST", headers: { "x-game-key": key }, timeoutMs: START_GAME_MS });
    assert.equal(s.status, 200, await s.clone().text());
    return s.json();
  };
  return { f, dm, lib, c, save };
}

test("the Winter pack opens in the Creator, checks clean, and saves to the library unchanged", async t => {
  const { c, lib, save } = await session(t);
  const o = await c("/api/creator");
  assert.equal(o.campaign.id, manifest.id); assert.equal(o.campaign.title, manifest.title);
  assert.equal(o.campaign.theme.name, "Winter Wonderland"); assert.equal(Object.keys(o.campaign.theme.colors).length, 14, "the pack's whole theme");
  assert.ok(o.creatures.length >= 20 && o.events.length === 9 && o.maps.length >= 30, "monsters, areas and maps are listed");
  assert.ok(o.creatures.every(x => x.scales), "every Winter monster scales with the party's level");
  const v = await c("/api/creator/validate");
  assert.deepEqual(v.errors, []);
  const out = await save();
  assert.equal(out.tokens, JSON.parse(fs.readFileSync(path.join(pack, "content", "game-start.json"), "utf8")).tokens.length, "every starting token");
  assertSame(lib);
});

test("a start token keeps what it says of when it is in the game: its party sizes, what it fades with, kept for the story", async t => {
  let before;
  const { lib, save } = await session(t, lib => {
    const file = path.join(lib, "content", "game-start.json"), start = JSON.parse(fs.readFileSync(file, "utf8"));
    const hid = start.tokens.filter(k => k.kind === "monster" && k.hidden !== false);
    assert.ok(hid.length >= 3, "the pack has hidden monsters to try it on");
    hid[0].heroes = [4, 5]; hid[1].fades = "Some Other Creature"; hid[2].hidden = "story";
    fs.writeFileSync(file, JSON.stringify(start, null, 2));
    before = start.tokens;
  });
  await save();
  const after = JSON.parse(fs.readFileSync(path.join(lib, "content", "game-start.json"), "utf8")).tokens;
  const told = list => list.filter(k => k.heroes || k.fades || k.hidden === "story").map(k => [k.name, k.map, k.x, k.y, k.heroes || null, k.fades || null, k.hidden]);
  assert.ok(told(before).length >= 3, "the three set here, and what the pack itself says");
  assert.deepEqual(told(after), told(before));
});

// The panel's creature form filled from a creature of the list, as creatureForm() fills it.
function creatureForm(c) {
  const v = { role: c.role, name: c.name, type: c.type || "", speed: c.speed || "", senses: c.senses || "", description: c.description || "" };
  if (!c.scales) Object.assign(v, { ac: c.ac ?? "", hp: c.hp ?? "", attackBonus: c.attackBonus ?? "", saveDc: c.saveDc ?? "" });
  for (const k of ["str", "dex", "con", "int", "wis", "cha"]) v[k] = (c.abilities || {})[k] || "";
  for (let i = 1; i <= 3; i++) { const a = c.attacks[i - 1] || {}; Object.assign(v, { ["atk" + i + "Name"]: a.name || "", ["atk" + i + "Kind"]: a.kind || "melee", ["atk" + i + "Damage"]: a.damage || "", ["atk" + i + "Type"]: a.damageType || "", ["atk" + i + "Reach"]: a.reach || a.range || "" }); }
  Object.assign(v, { powerName: (c.powers[0] || {}).name || "", powerText: (c.powers[0] || {}).text || "" });
  return v;
}

test("every form of the Creator sent back as it was shown changes nothing of the Winter pack", async t => {
  const { c, f, dm, lib, save } = await session(t);
  const o = await c("/api/creator");
  // Campaign: the settings form as the panel sends it
  const s = o.campaign;
  await c("/api/creator/settings", { title: s.title, description: s.description, ruleset: s.ruleset, features: Object.fromEntries(Object.keys(s.featureLabels).map(k => [k, !!s.features[k]])), visionAtStart: s.visionAtStart, theme: { name: s.theme.name, colors: { accent: s.theme.colors.accent, bg: s.theme.colors.bg } } });
  // Maps: each set-up map opened and saved in the Map Builder
  let maps = 0;
  for (const m of o.maps.filter(x => x.setup)) {
    const st = await json(await f.get("/api/map-configuration?map=" + encodeURIComponent(m.url), { "x-connection": dm.id }));
    const r = await f.post("/api/map-configuration", { type: "save", url: m.url, configuration: st.configuration, revision: st.revision }, { "content-type": "application/json", "x-connection": dm.id });
    assert.equal(r.status, 200, m.name + ": " + await r.text()); maps++;
  }
  assert.ok(maps >= 29, "the map setups were saved again");
  // Monsters and NPCs: each one's form saved as it was filled
  for (const x of o.creatures) await c("/api/creator/creature", Panel.creatureFromForm(creatureForm(x), x));
  // Events: each event sent back with what the list shows of it
  for (const a of o.events) for (const e of a.events.filter(e => !e.goal)) await c("/api/creator/event", { area: a.title, id: e.id, title: e.title, trigger: e.trigger, readAloud: e.readAloud, play: e.play, victory: e.victory, reward: e.reward });
  // Goals, house rules and rules options (none in the pack today; sent back too when it has them)
  for (const g of o.goals) await c("/api/creator/goal", Panel.goalFromForm({ ...g, required: g.required ? "on" : "" }, g.id));
  for (const h of o.handouts) await c("/api/creator/handout", { name: h.name, text: h.text, ...(h.houseRule ? { houseRule: true } : {}) });
  for (const r of o.rules.entries.filter(r => r.editable)) {
    const form = o.ruleForm.find(x => x.kind === r.kind), v = { name: r.name, text: r.text || "", dmOnly: r.dmOnly ? "on" : "" };
    for (const x of form.fields) { const val = r[x.key]; if (x.type === "abilities") for (const [k, n] of Object.entries(val || {})) v["r:" + x.key + "." + k] = String(n); else if (x.type === "flag") v["r:" + x.key] = val ? "on" : ""; else if (x.type === "list") v["r:" + x.key] = (val || []).join(", "); else if (x.type === "levels") v["r:" + x.key] = (val || []).map(l => l.level + ": " + l.name).join("\n"); else v["r:" + x.key] = val == null ? "" : Array.isArray(val) ? val[0] : String(val); }
    await c("/api/creator/rule", Panel.ruleFromForm(v, form, r.key));
  }
  await save();
  assertSame(lib);
});

// ---------- real changes, through the engine on a copy of the pack's own files ----------
function copyOf(t, ...parts) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-winter-rt-")); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const p of ["campaign.json", "content", ...parts]) fs.cpSync(path.join(pack, p), path.join(dir, p), { recursive: true });
  return dir;
}
const read = (dir, rel) => fs.readFileSync(path.join(dir, ...rel.split("/")), "utf8");

test("a changed colour keeps the pack's other colours, its name and its theme file; the colours made from it follow", t => {
  const dir = copyOf(t), before = JSON.parse(read(dir, "content/theme.json"));
  Creator.putSettings(dir, { theme: { name: before.name, colors: { accent: "#aaccee", bg: before.colors.bg } } });
  const after = JSON.parse(read(dir, "content/theme.json"));
  assert.equal(after.name, before.name);
  assert.deepEqual(jsonDiff(before.colors, after.colors).map(d => d[0]).sort(), [".accent", ".accent-faint", ".accent-soft"]);
  assert.equal(after.colors["accent-soft"], "#aaccee33"); assert.equal(after.colors.panel, before.colors.panel);
  assert.equal(JSON.parse(read(dir, "campaign.json")).theme, undefined, "the theme stays in its own file");
  Creator.putSettings(dir, { title: manifest.title }); // the same title: campaign.json is not written
  assert.equal(read(dir, "campaign.json"), fs.readFileSync(path.join(pack, "campaign.json"), "utf8"));
});

test("a monster whose numbers scale keeps its profile and its note when its form is changed; other numbers are refused", t => {
  const dir = copyOf(t, "Monsters"), name = "Ember Imp", note = "Monsters/" + name + ".md", prof = "content/monster-profiles/" + name + ".json";
  const was = Creator.listCreatures(dir).find(x => x.name === name), noteBefore = read(dir, note), profBefore = JSON.parse(read(dir, prof));
  assert.equal(was.scales, true); assert.equal(was.ac, null);
  // unchanged: neither file is written
  Creator.putCreature(dir, Panel.creatureFromForm(creatureForm(was), was));
  assert.equal(read(dir, note), noteBefore); assert.deepEqual(JSON.parse(read(dir, prof)), profBefore);
  // a line added to the DM's notes and a new trait: the note gains the line, the profile the trait, nothing else changes
  const form = { ...creatureForm(was), description: was.description + "\n\nAdded at the table." };
  Creator.putCreature(dir, Panel.creatureFromForm(form, was));
  const noteAfter = read(dir, note);
  assert.equal(noteAfter, noteBefore.replace(/\n*$/, "") + "\n\nAdded at the table.\n");
  const profAfter = JSON.parse(read(dir, prof));
  assert.deepEqual(jsonDiff(profBefore, profAfter), [], "the profile is as it was");
  // a new damage for a scaling attack, and a number the profile scales, are refused or kept
  assert.throws(() => Creator.putCreature(dir, Panel.creatureFromForm({ ...creatureForm(was), ac: "15" }, was)), e => e.code === "SCALING_PROFILE");
  const atk = { ...creatureForm(was), atk2Damage: "1d6" };
  Creator.putCreature(dir, Panel.creatureFromForm(atk, was));
  const scratch = JSON.parse(read(dir, prof)).attacks[1];
  assert.equal(scratch.fixedDamage, "1d6"); assert.equal(scratch.note, profBefore.attacks[1].note, "the attack keeps its note");
  assert.deepEqual(JSON.parse(read(dir, prof)).attacks[0], profBefore.attacks[0], "the scaling attack is kept whole");
  assert.deepEqual(JSON.parse(read(dir, prof)).powers, profBefore.powers, "every power keeps its uses, damage and counter");
  assert.deepEqual(JSON.parse(read(dir, prof)).statLines, profBefore.statLines);
});

test("a changed event keeps the rest of the events file: its checks, encounters, tables and the long texts", t => {
  const dir = copyOf(t), before = JSON.parse(read(dir, "content/area-events.json"));
  const area = before.areas[2], ev = area.events.find(e => (e.play || "").length > 6000) || area.events[0];
  Creator.putEvent(dir, { area: area.title, id: ev.id, title: ev.title, trigger: ev.trigger, readAloud: ev.readAloud, play: ev.play, victory: ev.victory, reward: "A new reward." });
  const after = JSON.parse(read(dir, "content/area-events.json"));
  assert.deepEqual(jsonDiff(before, after).map(d => d[0]), [".areas[2].events[" + area.events.indexOf(ev) + "].reward"]);
});

test("the round trip is in the Creator's documentation", () => {
  assert.match(fs.readFileSync(path.join(__dirname, "..", "..", "docs", "campaign-creator.md"), "utf8"), /## Round trip/);
});
