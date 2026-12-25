// Run from repository root: node --test app/tests/builder-validation.test.js
// A build comes from any screen (POST /api/action, type "sheet" or "sheetPatch"). Whatever it holds, what the server stores is
// checked and in range, the numbers worked out from it are finite, and the guided builder writes nothing of it into the page
// unescaped. Each hostile build below goes through the running server; the builder is the real client code, run against that
// server with the page around it stood in.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { spawn } = require("node:child_process");
const { deriveSheet, toLegacySheet, OVERRIDES, cleanOverrides } = require("../engine/derive-sheet.js");
const BuildSheet = require("../engine/build-sheet.js");
const Core = require("../client/builder-core.js");
const { actionHeaders, said } = require("./server-test-kit.js"); // actions carry the sender's connection, as the page sends them

const app = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(app, f), "utf8");
const SRD_DIR = path.join(app, "catalogs", "srd-5.1");
const srd = Object.fromEntries(["weapons", "armor", "gear", "tools", "packs", "magic-items", "spells", "feats", "conditions"].map(f => [f, JSON.parse(fs.readFileSync(path.join(SRD_DIR, f + ".json"), "utf8"))]));
const catalogs = BuildSheet.catalogsFor(srd, []);
const plain = v => JSON.parse(JSON.stringify(v));
const IMG = "<img src=x onerror=alert(1)>";

// The server takes a free port itself (PORT=0) and says which; a port found free beforehand could be taken by another test
// file before the server opened it. It is given twenty seconds to start, as the suite runs many servers at once.
// seed: a state file the server finds when it starts (a table that was saved by an older version)
async function start(seed) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "builder-validation-"));
  fs.mkdirSync(path.join(root, "content")); fs.mkdirSync(path.join(root, "data"));
  if (seed) fs.writeFileSync(path.join(root, "data", "state.json"), JSON.stringify(seed));
  const child = spawn(process.execPath, [path.join(app, "server.js")], { env: { ...process.env, PORT: "0", CONTENT_DIR: path.join(root, "content"), DATA_DIR: path.join(root, "data"), BOOKS_DIR: path.join(root, "no-books") } });
  const out = { text: "" };
  child.stdout.on("data", d => { out.text += d; }); child.stderr.on("data", d => { out.text += d; });
  let base;
  for (const end = Date.now() + 20000; Date.now() < end && !/ on :\d+/.test(out.text);) await new Promise(r => setTimeout(r, 50));
  base = "http://127.0.0.1:" + (out.text.match(/ on :(\d+)/) || [])[1];
  const stop = async () => { await new Promise(r => { if (child.exitCode !== null) return r(); child.once("exit", r); child.kill(); }); fs.rmSync(root, { recursive: true, force: true }); };
  if (!/ on :\d+/.test(out.text)) { await stop(); throw new Error("the server did not start: " + out.text); }
  const hello = async (role = "dm") => {
    const ac = new AbortController(), r = await fetch(base + "/api/events?role=" + role + "&name=Tester", { signal: ac.signal });
    const reader = r.body.getReader(); let text = "";
    while (!text.includes("\n\n")) { const { value, done } = await reader.read(); if (done) break; text += Buffer.from(value).toString("utf8"); }
    ac.abort();
    return JSON.parse(text.slice(text.indexOf("data: ") + 6, text.indexOf("\n\n"))).state;
  };
  const raw = async body => { const r = await fetch(base + "/api/action", { method: "POST", body }); return [r.status, said(await r.text())]; };
  return { base, out, stop, hello, raw, post: a => raw(JSON.stringify(a)), sheet: async id => (await hello()).sheets.find(s => s.id === id) };
}

// The guided builder as a browser runs it: the engine bundle the server sends, the four builder files and sheet-sync.js as
// plain scripts, fetching its lists from the running server. The page is a stand-in that keeps what is written into it.
async function page(server, opts = {}) {
  const made = [], confirms = [], sent = [], toasts = [];
  const element = () => ({ innerHTML: "", value: "", textContent: "", scrollTop: 0, disabled: false, hidden: false, dataset: {}, listeners: {}, classList: { add() {} },
    addEventListener(type, fn) { this.listeners[type] = fn; }, remove() {}, focus() {}, appendChild() {}, insertAdjacentHTML() {}, querySelector: () => element(), querySelectorAll: () => [] });
  const named = new Map(), el = sel => { if (!named.has(sel)) named.set(sel, element()); return named.get(sel); };
  const ctx = vm.createContext({ structuredClone, console, setTimeout, URLSearchParams,
    document: { body: { appendChild() {} }, activeElement: null, createElement: () => { const e = element(); made.push(e); return e; }, querySelector: el },
    fetch: url => fetch(server.base + url), isDM: () => !!opts.dm, me: { name: "Player one" }, state: { sheets: opts.sheets || [] }, newId: () => "page-new-0001",
    toast: text => toasts.push(text), confirm: text => { confirms.push(text); return true; }, heroWizard() {}, HeroCues: require("../client/hero-cues.js"),
    send: async a => { sent.push(plain(a)); return fetch(server.base + "/api/action", { method: "POST", headers: await actionHeaders(server.base, a.role, a.who), body: JSON.stringify(a) }); } });
  vm.runInContext(await (await fetch(server.base + "/engine/bundle.js")).text(), ctx);
  // opts.forge: the engine in this page hands out a derived sheet that was changed on the way (what the builder must survive)
  if (opts.forge) { ctx.forge = opts.forge; vm.runInContext("{ const real = DiabolicEngine.derive.deriveSheet; DiabolicEngine.derive.deriveSheet = (...a) => { const d = real(...a); forge(d); return d; }; }", ctx); }
  for (const f of ["builder-core.js", "builder-spells.js", "builder-equipment.js", "sheet-sync.js", "sheet-sections.js", "standard-sheet.js", "builder.js"]) vm.runInContext(read("client/" + f), ctx, { filename: f });
  const Builder = vm.runInContext("Builder", ctx);
  const html = () => [...named.values(), ...made].map(e => e.innerHTML).join("\n");
  return { Builder, el, made, confirms, sent, toasts, html,
    // everything the builder draws for this sheet: each of its steps in turn
    async steps(sheet) {
      let all = "";
      for (const [step] of Core.STEPS) { await Builder.open(plain(sheet), { step }); all += "\n<!-- " + step + " -->\n" + html(); Builder.close(); }
      return all;
    } };
}
// no tag of ours and no attribute of ours can come out of a build: the marker text never appears unescaped
const assertEscaped = (html, what) => { assert.ok(html.length > 2000, what + ": the builder drew its steps"); assert.equal(html.includes("<img"), false, what + ": raw <img in the builder's HTML"); assert.equal(/onerror=alert\(1\)>(?!&)/.test(html) && html.includes("<img"), false); };

const fighter = extra => ({ version: 1, ruleset: "5e-2014", race: { id: "human", choices: { language: ["Elvish"] } }, backgroundId: "acolyte", background: { languages: ["Dwarvish", "Giant"] },
  baseAbilities: { str: 15, dex: 13, con: 14, int: 10, wis: 12, cha: 8 }, advancement: [{ classId: "fighter" }],
  choices: { skills: { fighter: ["Athletics", "Perception"] }, options: { fighter: { "fighting-style": ["defense"] } } },
  equipment: ["chain-mail", "shield", "longsword"], ...extra });
const levels = (classId, n, at = {}) => Array.from({ length: n }, (_, i) => ({ classId, ...(at[i + 1] || {}) }));
const numbersOf = s => [s.level, s.ac, s.hp, s.hpMax, s.speed, ...Object.values(s.abil), ...Object.values(s.rolls.saves), ...Object.values(s.rolls.checks), ...Object.values(s.rolls.skills), s.rolls.init];
const assertNumbers = (s, what) => { for (const n of numbersOf(s)) assert.ok(Number.isInteger(n), what + ": every stored number is a whole number, got " + JSON.stringify(n)); };
const assertSound = (s, what) => { assertNumbers(s, what); assert.equal(JSON.stringify(s).includes("<img"), false, what + ": nothing of the marker is stored"); };

let server, browser;
test.before(async () => { server = await start(); browser = await page(server); });
test.after(async () => { await server.stop(); });

test("an effects ledger in a build is not read: no text becomes Armor Class, initiative or an ability score", async () => {
  const op = (stat, value) => ({ kind: "set", stat, value });
  const forged = { version: 1, seen: [], effects: [{ instanceId: "a", targetId: "hero", sourceId: "x", expiresAt: null, remaining: null,
    definition: { id: "x", stack: "cumulative", group: "x", duration: { kind: "permanent" }, removeOn: [], resource: null, operations: [op("ac", IMG), op("initiative", IMG), op("ability.str", IMG), op("hpMax", IMG), op("speed", IMG)] } }] };
  const hostile = fighter({ effects: forged });
  assert.equal((await server.post({ type: "sheet", who: "Ann", sheet: { id: "ledger-01", name: "Ledger", hp: 999, build: hostile } }))[0], 204);
  const s = await server.sheet("ledger-01");
  assertSound(s, "ledger");
  assert.deepEqual([s.ac, s.hpMax, s.speed, s.abil.str, s.rolls.init, "effects" in s.build], [19, 12, 30, 16, 2, false]);
  // a list of definitions is the one form that is read, and only the definitions effects.js accepts
  const mixed = fighter({ effects: [{ id: "bad", operations: [op("ac", IMG)] }, { id: "huge", operations: [op("ac", 1e9)] }, { id: "shield-of-faith", operations: [{ kind: "add", stat: "ac", value: 2 }] }] });
  assert.equal((await server.post({ type: "sheet", who: "Ann", sheet: { id: "ledger-02", name: "List", hp: 999, build: mixed } }))[0], 204);
  const two = await server.sheet("ledger-02");
  assertSound(two, "list of effects");
  assert.deepEqual([two.ac, two.build.effects.map(e => e.id)], [21, ["shield-of-faith"]]);
  // the same through a patch of the stored sheet
  assert.equal((await server.post({ type: "sheetPatch", who: "Ann", id: "ledger-02", patch: { notes: "hello" } }))[0], 204);
  assertSound(await server.sheet("ledger-02"), "after a patch");
  // the builder: the stored sheets, and the hostile builds as an older server would have stored them
  for (const [what, sheet] of [["stored", s], ["stored list", two], ["unchecked ledger", { ...s, build: hostile }], ["unchecked list", { ...two, build: mixed }]]) assertEscaped(await browser.steps(sheet), what);
  // the engine alone, without cleanBuild in front of it
  const d = deriveSheet(hostile, catalogs);
  assert.deepEqual([d.ac.value, d.initiative, d.abilities.str.score, d.hp.max, d.warnings.map(w => w.code).includes("effect-invalid")], [19, 2, 16, 12, true]);
});

test("a campaign race's innate spells: uses are a whole number in range, the casting ability is a known one, lists are bounded", async () => {
  const custom = { name: "Moon Fox " + IMG, size: IMG, speed: 1e300, darkvision: -5, bonuses: { dex: 2, str: 1e300, luck: 3 }, hpPerLevel: 1e308, spellAbility: IMG,
    languages: Array.from({ length: 300 }, (_, i) => "Tongue " + i), skills: [IMG, 7, null], traits: [IMG], resistances: ["cold"],
    innateSpells: [{ id: "light", level: 1, uses: IMG }, { id: "faerie-fire", level: 1, uses: 3 }, { id: "darkness", level: 1, uses: 1e9, recovery: IMG }, { id: IMG, uses: 1 }, { id: "fly", level: 20, uses: 1 }] };
  const hostile = { ...fighter({ race: { id: "moon-fox", custom } }), background: {}, backgroundId: null };
  assert.equal((await server.post({ type: "sheet", who: "Ann", sheet: { id: "racial-01", name: "Fox", hp: 999, build: hostile } }))[0], 204);
  const s = await server.sheet("racial-01"), kept = s.build.race.custom;
  assert.deepEqual(kept.innateSpells, [{ id: "light", level: 1 }, { id: "faerie-fire", level: 1, uses: 3 }, { id: "darkness", level: 1 }, { id: "fly", level: 20, uses: 1 }]);
  assert.deepEqual([kept.size, kept.speed, kept.darkvision, kept.bonuses, kept.hpPerLevel, kept.spellAbility, kept.languages.length, kept.skills, kept.resistances],
    [undefined, undefined, undefined, { dex: 2 }, undefined, undefined, 8, [IMG.slice(0, 20)], ["cold"]]);
  for (const n of numbersOf(s)) assert.ok(Number.isInteger(n));
  assert.deepEqual([s.level, s.speed, s.hpMax, s.abil.dex], [1, 30, 12, 15]);
  // names and traits are text and stay text: the builder escapes them; the uses it shows are the number
  const drawn = await browser.steps(s);
  assertEscaped(drawn, "stored race");
  assert.match(drawn, /Faerie Fire<\/b><small>[^<]*from your race · 3 a day/);
  assert.match(drawn, /Moon Fox &lt;img src=x onerror=alert\(1\)&gt;/);
  assertEscaped(await browser.steps({ ...s, build: hostile }), "unchecked race");
  const d = deriveSheet(hostile, catalogs);
  assert.deepEqual(d.spells.filter(x => x.source === "race").map(x => [x.id, x.uses ? x.uses.max : null]), [["light", null], ["faerie-fire", 3], ["darkness", null]]);
  assert.deepEqual([d.speed, d.hp.max, d.spellcasting.racial], [30, 12, null]);
});

test("overrides: only the numbers the sheet offers, each a whole number in its range; the rest is left out", async () => {
  assert.deepEqual(plain(OVERRIDES), { ac: [0, 40], hpMax: [1, 999], speed: [0, 200], "abilities.str": [1, 30], "abilities.dex": [1, 30], "abilities.con": [1, 30], "abilities.int": [1, 30], "abilities.wis": [1, 30], "abilities.cha": [1, 30] });
  for (const [key, [lo, hi]] of Object.entries(OVERRIDES)) {
    assert.deepEqual(cleanOverrides({ [key]: lo }), { [key]: lo }, key + " lowest");
    assert.deepEqual(cleanOverrides({ [key]: hi }), { [key]: hi }, key + " highest");
    for (const bad of [lo - 1, hi + 1, lo + 0.5, 1e300, -1e300, NaN, Infinity, "12", true, null, [lo], { n: lo }]) assert.deepEqual(cleanOverrides({ [key]: bad }), {}, key + " " + String(bad));
    assert.deepEqual(BuildSheet.cleanBuild(fighter({ overrides: { [key]: hi, other: 1 } })).overrides, { [key]: hi });
    assert.equal("overrides" in BuildSheet.cleanBuild(fighter({ overrides: { [key]: hi + 1 } })), false);
  }
  for (const key of ["level", "proficiencyBonus", "initiative", "passivePerception", "saves.str", "saves.str.proficient", "skills.Stealth", "spells", "abilities", "abilities.luck", "ac.value", "hp.max", "__proto__x", "constructor"])
    assert.deepEqual(cleanOverrides({ [key]: 3 }), {}, key);
  // through the server: a whole sheet
  const hostile = fighter({ overrides: { level: 1e300, "abilities.str": -7.5, "saves.str.proficient": 5, spells: 3, initiative: 50, "abilities.dex": 18, hpMax: 0, ac: 41, speed: 45 } });
  assert.equal((await server.post({ type: "sheet", who: "Ann", sheet: { id: "over-0001", name: "Over", hp: 999, build: hostile } }))[0], 204);
  let s = await server.sheet("over-0001");
  assertSound(s, "overrides");
  assert.deepEqual(s.build.overrides, { "abilities.dex": 18, speed: 45 });
  assert.deepEqual([s.level, s.abil.str, s.abil.dex, s.saves.str, s.speed, s.hpMax, s.ac, s.rolls.init, typeof s.spells], [1, 16, 18, true, 45, 12, 19, 4, "string"]);
  assert.equal(Math.max(1, ...(await server.hello()).sheets.filter(x => !x.role).map(x => x.level)) <= 20, true, "the party level stays a level");
  // through the server: one field at a time, as the sheet sends a typed number
  for (const [key, value, kept] of [["level", 1e300, false], ["spells", 3, false], ["ac", 41, false], ["ac", -1, false], ["ac", 40, true], ["hpMax", 1000, false], ["hpMax", 999, true], ["abilities.str", 31, false], ["abilities.str", 30, true]]) {
    assert.equal((await server.post({ type: "sheetPatch", who: "Ann", id: "over-0001", patch: { ["override." + key]: value } }))[0], 204, key + " " + value);
    s = await server.sheet("over-0001");
    assert.equal(s.build.overrides[key], kept ? value : undefined, key + " " + value);
    assertSound(s, key + " " + value);
    assert.ok(s.level === 1 && typeof s.spells === "string");
  }
  assert.deepEqual([s.level, s.ac, s.hpMax, s.abil.str], [1, 40, 999, 30]);
  // the sheet still saves and still patches afterwards
  assert.equal((await server.post({ type: "sheetPatch", who: "Ann", id: "over-0001", patch: { hp: 5, notes: "fine" } }))[0], 204);
  assert.equal((await server.post({ type: "sheet", who: "Ann", sheet: { ...(await server.sheet("over-0001")), name: "Over again" } }))[0], 204);
  assert.equal((await server.sheet("over-0001")).name, "Over again");
  // the engine alone: an override it does not offer is not applied and is reported
  const d = deriveSheet(hostile, catalogs), flat = toLegacySheet(d, hostile);
  assert.deepEqual([d.level, flat.level, d.abilities.str.score, d.proficiencies.saves.str.proficient, Array.isArray(d.spells)], [1, 1, 16, true, true]);
  assert.deepEqual([...new Set(d.warnings.map(w => w.code))].filter(c => /^override-/.test(c)).sort(), ["override-invalid", "override-unknown"]);
  assertEscaped(await browser.steps({ ...s, build: fighter({ overrides: { ac: IMG, level: IMG } }) }), "unchecked overrides");
  // and a number in the derived sheet that is not one never reaches the flat sheet
  assert.deepEqual(plain([toLegacySheet({ ...d, level: 1e300, abilities: { ...d.abilities, str: { score: -7.5 } } }, hostile)].map(x => [x.level, x.abil.str])), [[20, 1]]);
  assert.deepEqual(plain([toLegacySheet({ ...d, level: NaN, hp: { ...d.hp, max: NaN }, ac: { ...d.ac, value: NaN }, speed: NaN, abilities: { ...d.abilities, str: { score: NaN } } }, hostile)].map(x => [x.level, x.hpMax, x.ac, x.speed, x.abil.str])), [[1, 1, 10, 30, 10]]);
});

test("inline numbers of items, feats and campaign entries are bounded: no sum leaves the hit points without a number", async () => {
  const hostile = fighter({ equipment: ["chain-mail", { id: "up", name: "Up", hpPerLevel: 1e308 }, { id: "down", name: "Down", hpPerLevel: -1e308 },
    { id: "ring", name: "Ring " + IMG, acBonus: 1e308, saveBonus: -1e308, initiativeBonus: 2.5, speedBonus: "fast", abilityBonus: { str: 1e308, dex: 1 }, abilitySet: { con: 1e9 }, senses: { darkvision: 1e308, [IMG]: 60 },
      unarmoredAc: { base: 1e308, abilities: ["dex", IMG] }, quantity: 1e300, baseAc: 1e308, damage: IMG, range: [1e308, 5], script: IMG }],
    feats: [{ id: "tough-ish", name: "Tough-ish", hpPerLevel: 1e308, hpMaxBonus: -1e308, uses: { max: IMG } }, { id: "lucky-ish", name: "Lucky-ish", initiativeBonus: 5, hpPerLevel: 2, uses: { max: 3, recharge: IMG } }],
    features: [{ id: "glow", name: "Glow", values: { light: IMG.repeat(40), [IMG]: 1, feet: 1e308 }, uses: { max: 1e308 }, speedBonus: 1e308 }],
    custom: { items: [{ id: "orb", name: "Orb", acBonus: 1e308 }], weapons: [{ id: "club-of-doom", name: "Club", damage: "9d99", attackBonus: 1e308 }, "not an entry"], spells: [{ id: "zap", name: "Zap", level: 1e308 }] } });
  assert.equal((await server.post({ type: "sheet", who: "Ann", sheet: { id: "bound-0001", name: "Bound", hp: 999, build: hostile } }))[0], 204);
  const s = await server.sheet("bound-0001"), b = s.build;
  assertNumbers(s, "bounded");
  assert.deepEqual(b.equipment, ["chain-mail", { id: "up", name: "Up" }, { id: "down", name: "Down" }, { id: "ring", name: "Ring " + IMG, abilityBonus: { dex: 1 }, abilitySet: {}, senses: {}, unarmoredAc: { abilities: ["dex"] } }]);
  assert.deepEqual(b.feats, [{ id: "tough-ish", name: "Tough-ish" }, { id: "lucky-ish", name: "Lucky-ish", initiativeBonus: 5, hpPerLevel: 2, uses: { max: 3, recharge: "long-rest" } }]);
  assert.deepEqual(b.features, [{ id: "glow", name: "Glow", values: { light: IMG.repeat(40).slice(0, 60) } }]);
  assert.deepEqual(b.custom, { weapons: [{ id: "club-of-doom", name: "Club", damage: "9d99" }], items: [{ id: "orb", name: "Orb" }], spells: [{ id: "zap", name: "Zap" }] });
  assert.deepEqual([s.hpMax, s.hp, s.level, s.rolls.init], [14, 14, 1, 7]); // 10 + 2 Constitution, + 2 a level from the feat; initiative +2 Dexterity (14) + 5
  // the highest numbers the lists allow still add up to numbers
  const most = fighter({ advancement: levels("fighter", 20), equipment: Array.from({ length: 60 }, (_, i) => ({ id: "charm-" + i, name: "Charm", hpPerLevel: 5, hpMaxBonus: 100, acBonus: 10, speedBonus: 60, initiativeBonus: 10, saveBonus: 10, abilityCheckBonus: 10 })) });
  assert.equal((await server.post({ type: "sheet", who: "Ann", sheet: { id: "bound-0002", name: "Most", hp: 999, build: most } }))[0], 204);
  const top = await server.sheet("bound-0002");
  assertSound(top, "most");
  assert.deepEqual([top.hpMax, top.hp, top.ac, top.speed, top.rolls.init], [999, 999, 40, 200, 99]);
  // a number JSON cannot carry is refused outright, as before
  const [status, text] = await server.raw(JSON.stringify({ type: "sheet", who: "Ann", sheet: { id: "bound-0003", name: "Inf", build: fighter({ equipment: [{ id: "x", hpPerLevel: "INF" }] }) } }).replace('"INF"', "1e999"));
  assert.equal(status, 400); assert.match(text, /^Character build not saved: Invalid number in build/);
  assert.equal(await server.sheet("bound-0003"), undefined);
  // the engine alone, and the builder on the unchecked build
  const d = deriveSheet(hostile, catalogs), flat = toLegacySheet(d, hostile);
  for (const n of [d.hp.max, d.ac.value, d.speed, d.initiative, flat.hpMax, flat.ac, ...Object.values(d.proficiencies.saves).map(x => x.bonus), ...Object.values(d.senses)]) assert.ok(Number.isInteger(n), "derived: " + n);
  assert.equal(d.features.find(f => f.id === "tough-ish").uses, null);
  assertEscaped(await browser.steps(s), "stored bounded");
  assertEscaped(await browser.steps({ ...s, build: hostile }), "unchecked bounded");
  // a sheet whose stored hit points were lost gets them back when it is derived
  const lost = { ...plain(s), hp: null, hpMax: null };
  BuildSheet.applyBuild(lost, catalogs);
  assert.deepEqual([lost.hp, lost.hpMax], [14, 14]);
});

test("an improvement is one or two whole points on known abilities; a feat is an id or a checked entry", async () => {
  const at = { 4: { asi: { str: 4000000000 } }, 6: { asi: { str: 1, dex: 1 } }, 8: { asi: { str: 2, luck: 2, dex: 0.5 } }, 12: { asi: { con: 1 }, script: IMG }, 14: { asi: { str: 2, dex: 2 } }, 16: { asi: [2], feat: { name: "Keen " + IMG, abilityBonus: { int: 1e308, wis: 1 }, prerequisite: IMG } },
    19: { feat: IMG }, 2: { feat: "grappler", asi: IMG } };
  const hostile = fighter({ advancement: levels("fighter", 20, at) });
  assert.equal((await server.post({ type: "sheet", who: "Ann", sheet: { id: "asi-00001", name: "Asi", hp: 999, build: hostile } }))[0], 204);
  const s = await server.sheet("asi-00001"), adv = s.build.advancement;
  assertNumbers(s, "improvements");
  assert.deepEqual([4, 6, 8, 12, 14, 16, 19, 2].map(n => adv[n - 1]), [{ classId: "fighter" }, { classId: "fighter", asi: { str: 1, dex: 1 } }, { classId: "fighter", asi: { str: 2 } }, { classId: "fighter", asi: { con: 1 } },
    { classId: "fighter" }, { classId: "fighter", feat: { name: "Keen " + IMG, prerequisite: IMG, abilityBonus: { wis: 1 } } }, { classId: "fighter" }, { classId: "fighter", feat: "grappler" }]);
  assert.deepEqual([s.level, s.abil.str, s.abil.dex, s.abil.con, s.abil.wis, s.abil.int], [20, 19, 15, 15, 14, 11]);
  // the improvements step draws at once, for the stored build and for the unchecked one
  const began = Date.now();
  for (const sheet of [s, { ...s, build: hostile }]) {
    await browser.Builder.open(plain(sheet), { step: "improvements" });
    const drawn = browser.html(); browser.Builder.close();
    assert.match(drawn, /data-imp="3"/);
    assert.equal(drawn.includes("<img"), false);
  }
  assert.ok(Date.now() - began < 5000, "no list of four thousand million entries is built");
  assertEscaped(await browser.steps(s), "stored improvements");
  // the builder's own way of writing an improvement is unchanged
  assert.deepEqual(BuildSheet.cleanBuild(Core.setImprovement(fighter({ advancement: levels("fighter", 4) }), 3, { asi: { str: 1 } })).advancement[3], { classId: "fighter", asi: { str: 1 } });
});

test("a feat's ability increase is part of the permanent score: it stops at 20 and counts for prerequisites", () => {
  const build = (scores, extra) => ({ version: 1, ruleset: "5e-2014", race: { id: "elf", subraceId: "high-elf" }, backgroundId: null, baseAbilities: { str: 12, dex: 10, con: 10, int: 10, wis: 10, cha: 10, ...scores },
    advancement: levels("fighter", 8), ...extra });
  const strong = { id: "strong", name: "Strong", abilityBonus: { str: 1 } }, mighty = { id: "mighty", name: "Mighty", abilityBonus: { str: 2 } };
  const codes = d => d.warnings.map(w => w.code).filter(c => /^(feat|asi|multiclass)-/.test(c));
  // Grappler needs Strength 13
  let d = deriveSheet(build({}, { feats: ["grappler"] }), catalogs);
  assert.deepEqual([d.abilities.str.permanent, codes(d)], [12, ["feat-prerequisite"]]);
  d = deriveSheet(build({}, { feats: [strong, "grappler"] }), catalogs);
  assert.deepEqual([d.abilities.str.score, d.abilities.str.permanent, codes(d)], [13, 13, []]);
  // not above 20, with or without an improvement before it
  d = deriveSheet(build({ str: 19 }, { feats: [mighty] }), catalogs);
  assert.deepEqual([d.abilities.str.score, d.abilities.str.permanent, codes(d)], [20, 20, ["feat-above-20"]]);
  d = deriveSheet(build({ str: 17 }, { feats: [mighty], advancement: levels("fighter", 8, { 4: { asi: { str: 2 } } }) }), catalogs);
  assert.deepEqual([d.abilities.str.score, d.abilities.str.permanent, codes(d)], [20, 20, ["feat-above-20"]]);
  d = deriveSheet(build({ str: 16 }, { feats: [mighty] }), catalogs);
  assert.deepEqual([d.abilities.str.score, codes(d)], [18, []]);
  // an item's bonus and an effect still come after, and may pass 20
  d = deriveSheet(build({ str: 19 }, { feats: [mighty], equipment: [{ id: "belt", name: "Belt", abilityBonus: { str: 2 } }], effects: [{ id: "bless", operations: [{ kind: "add", stat: "ability.str", value: 1 }] }] }), catalogs);
  assert.deepEqual([d.abilities.str.score, d.abilities.str.permanent], [23, 20]);
  // the multiclass rule reads the same permanent score (a fighter needs Strength or Dexterity 13, a wizard Intelligence 13)
  const two = extra => build({ str: 12, dex: 10, int: 13 }, { advancement: [...levels("fighter", 4), { classId: "wizard" }], ...extra });
  assert.deepEqual(codes(deriveSheet(two({}), catalogs)), ["multiclass-prerequisite"]);
  assert.deepEqual(codes(deriveSheet(two({ feats: [strong] }), catalogs)), []);
});

test("conditions and inline entries no screen writes are kept only in their checked form", async () => {
  const hostile = fighter({ conditions: ["prone", IMG, { id: "exhaustion", level: 99 }, { id: "exhaustion", level: 2 }, { id: "poisoned", script: IMG }, 7], spells: ["light", IMG, { id: "fire-bolt", classId: IMG, source: IMG, level: 1e308 }, { name: "Hex " + IMG, level: 1, damage: IMG }],
    choices: { skills: { fighter: ["Athletics", IMG, 7], [IMG]: ["Stealth"] }, options: { fighter: { "fighting-style": ["defense"], [IMG]: ["x"] } }, languages: [IMG], script: IMG },
    background: { languages: ["Dwarvish", "Giant"], script: IMG }, race: { id: "human", choices: { language: ["Elvish"], [IMG]: ["x"] }, ref: IMG, script: IMG }, baseAbilities: { str: 15, dex: 13, con: 14, int: 10, wis: 12, cha: 8, luck: 99 } });
  assert.equal((await server.post({ type: "sheet", who: "Ann", sheet: { id: "kept-0001", name: "Kept", hp: 999, build: hostile } }))[0], 204);
  const s = await server.sheet("kept-0001"), b = s.build;
  assert.deepEqual(b.conditions, ["prone", { id: "exhaustion" }, { id: "exhaustion", level: 2 }, { id: "poisoned" }]);
  assert.deepEqual(b.spells, ["light", { id: "fire-bolt" }, { name: "Hex " + IMG, level: 1 }]);
  assert.deepEqual(b.choices, { skills: { fighter: ["Athletics", IMG] }, languages: [IMG], options: { fighter: { "fighting-style": ["defense"] } } });
  assert.deepEqual([b.background, b.race, b.baseAbilities], [{ languages: ["Dwarvish", "Giant"] }, { id: "human", choices: { language: ["Elvish"] } }, { str: 15, dex: 13, con: 14, int: 10, wis: 12, cha: 8 }]);
  for (const n of numbersOf(s)) assert.ok(Number.isInteger(n));
  assertEscaped(await browser.steps(s), "stored");
  assertEscaped(await browser.steps({ ...s, build: hostile }), "unchecked");
  // what the builder itself writes comes back as it was sent
  const own = Core.setOverride(fighter({ abilityMethod: "standard", inventoryNotes: "15 gp", subclasses: {}, advancement: levels("fighter", 4, { 4: { asi: { str: 1, con: 1 } }, 2: { hpRoll: 7 } }),
    equipment: ["chain-mail", { id: "longsword", offHand: true }, { id: "dagger", quantity: 3 }, { id: "shield", equipped: false }, { id: "weapon-1-2-or-3", bonus: 2, baseItemId: "longsword", attuned: true }],
    spells: [{ id: "light", classId: "wizard", anyList: true }, { id: "shield", classId: "wizard", prepared: true }, { id: "eldritch-blast", classId: "warlock", source: "pact-of-the-tome" }, { id: "eyebite", classId: "warlock", arcanum: true }] }), "ac", "21");
  assert.deepEqual(BuildSheet.cleanBuild(plain(own)), plain(own));
});

test("a hand-filled sheet rebuilt: the attack rows go into Notes too, and text that does not fit is said to be cut", async () => {
  const old = { id: "hand-0001", name: "Old Hand", cls: "Fighter", race: "Human", level: 3, hp: 20, hpMax: 28, ac: 17, speed: 30, abil: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 8 }, saves: {}, skills: {},
    attacks: [{ name: "Longsword", hit: 5, dmg: "1d8+3 slashing" }, { name: "Sacred Flame", hit: 0, dmg: "1d8 radiant", save: { dc: 13, abil: "dex" } }, { name: "", hit: 0, dmg: "" }], death: { s: 0, f: 0 },
    features: "Second Wind", spells: "", inventory: "Rope", notes: "A note" };
  const all = Core.rebuildNotes(old);
  assert.deepEqual(all, { cut: false, notes: "A note\n\nFrom the sheet before the guided rebuild:\nClass: Fighter\nRace: Human\nAttacks: Longsword, +5 to hit, 1d8+3 slashing; Sacred Flame, DC 13 DEX save, 1d8 radiant\nFeatures: Second Wind\nInventory: Rope" });
  assert.deepEqual(Core.rebuildNotes({ notes: "Only notes" }), { notes: "Only notes", cut: false });
  assert.deepEqual(Core.rebuildNotes({}), { notes: "", cut: false });
  // too long: the notes that were there stay whole, the copy is cut and marked, and never more than the limit is kept
  const long = { ...old, notes: "N".repeat(2500), features: "F".repeat(2500), inventory: "I".repeat(2500) }, cut = Core.rebuildNotes(long);
  assert.equal(cut.cut, true);
  assert.equal(cut.notes.length, 6000);
  assert.ok(cut.notes.startsWith("N".repeat(2500) + "\n\nFrom the sheet before the guided rebuild:\nClass: Fighter"));
  assert.ok(cut.notes.endsWith("I\n(cut: too long)"));
  const full = { ...old, notes: "N".repeat(6000) }, none = Core.rebuildNotes(full);
  assert.deepEqual([none.cut, none.notes], [true, "N".repeat(6000)]);
  assert.equal(Core.rebuildNotes({ ...old, notes: "N".repeat(5990) }).notes, "N".repeat(5990), "no room for the mark: the notes are left as they are");
  // on the screen: the question says what happens, and what is sent is what the question said
  for (const [sheet, said] of [[old, false], [{ ...long, id: "hand-0002" }, true]]) {
    assert.equal((await server.post({ type: "sheet", who: "DM", role: "dm", sheet }))[0], 204);
    const stored = await server.sheet(sheet.id), tab = await page(server, { sheets: [stored] });
    await tab.Builder.open(plain(stored));
    const box = tab.made.find(e => e.listeners.click);
    await box.listeners.click({ target: { closest: () => tab.el("#bdSave") } });
    Object.assign(tab.el("#bdSave"), { id: "bdSave" });
    await box.listeners.click({ target: { closest: () => tab.el("#bdSave") } });
    // the rebuilt hero has steps left open: Save lists them first, and one button fills them in
    assert.equal(tab.confirms.length, 0); assert.match(tab.el("#bdMsg").innerHTML, /Your hero still needs:.*Finish for me/);
    Object.assign(tab.el("#bdFinish"), { id: "bdFinish" });
    await box.listeners.click({ target: { closest: () => tab.el("#bdFinish") } });
    assert.equal(tab.confirms.length, 1);
    assert.match(tab.confirms[0], /The old text, attack rows included, is copied into Notes\./);
    assert.equal(/too long to fit in Notes whole/.test(tab.confirms[0]), said);
    const after = await server.sheet(sheet.id);
    assert.equal(after.notes, Core.rebuildNotes(stored).notes);
    assert.match(after.notes, /Attacks: Longsword, \+5 to hit, 1d8\+3 slashing; Sacred Flame, DC 13 DEX save, 1d8 radiant/);
    assert.equal(after.notes.endsWith("(cut: too long)"), said);
    assert.ok(after.build && after.notes.length <= 6000);
  }
});

test("a sheet stored before these rules still loads: its bad overrides and numbers are dropped when the server starts", async () => {
  const bad = fighter({ overrides: { level: 1e300, "abilities.str": -7.5, "saves.str.proficient": 5, spells: 3, ac: 18 }, equipment: ["chain-mail", { id: "up", hpPerLevel: 1e308 }, { id: "down", hpPerLevel: -1e308 }],
    effects: { version: 1, seen: [], effects: [{ instanceId: "a", targetId: "hero", sourceId: "x", definition: { id: "x", operations: [{ kind: "set", stat: "initiative", value: IMG }] } }] },
    advancement: [{ classId: "fighter", asi: { str: 4000000000 } }] });
  const flat = { name: "Stored", cls: "Fighter 1", race: "Human", speed: 30, abil: { str: -7.5, dex: 13, con: 14, int: 10, wis: 12, cha: 8 }, saves: { str: 5 }, skills: {}, attacks: [], death: { s: 0, f: 0 }, notes: "kept", owner: "Ann", rev: 7 };
  const good = fighter({ overrides: { ac: 20 } }), goodSheet = { id: "old-good-1", ...flat, name: "Sound", level: 1, hp: 7, hpMax: 12, ac: 20, build: BuildSheet.cleanBuild(good), rolls: { init: 1, saves: {}, checks: {}, skills: {} } };
  const old = await start({ sheets: [
    { id: "old-bad-01", ...flat, level: 1e300, hp: null, hpMax: null, ac: null, build: bad, rolls: { init: IMG, saves: {}, checks: {}, skills: {} } },
    goodSheet,
    { id: "old-broke1", ...flat, name: "Unreadable", level: 2, hp: 9, hpMax: 9, ac: 11, build: { version: 9 }, rolls: {} },
    { id: "old-hand-1", ...flat, name: "By hand", level: 3, hp: 9, hpMax: 9, ac: 11 }] });
  try {
    const sheets = (await old.hello()).sheets, s = sheets.find(x => x.id === "old-bad-01");
    assertSound(s, "repaired");
    assert.deepEqual([s.level, s.hp, s.hpMax, s.ac, s.abil.str, s.saves.str, s.rolls.init, s.notes, s.name], [1, 12, 12, 18, 16, true, 2, "kept", "Stored"]);
    assert.deepEqual([s.build.overrides, s.build.equipment, "effects" in s.build, s.build.advancement], [{ ac: 18 }, ["chain-mail", { id: "up" }, { id: "down" }], false, [{ classId: "fighter" }]]);
    // a sound sheet is left exactly as it was stored; one that cannot be read, and a hand-filled one, are left alone too
    const sound = sheets.find(x => x.id === "old-good-1");
    assert.deepEqual([sound.hp, sound.ac, sound.rolls, sound.rev, plain(sound.build)], [7, 20, goodSheet.rolls, 7, plain(goodSheet.build)], "not derived again: its stored rolls are still the stored ones");
    assert.deepEqual([sheets.find(x => x.id === "old-broke1").level, sheets.find(x => x.id === "old-hand-1").level], [2, 3]);
    assert.match(old.out.text, /sheet not derived again: old-broke1/);
    // the party level is a level again, and the repaired sheet patches and saves
    assert.equal(Math.max(...sheets.filter(x => !x.role).map(x => x.level)), 3);
    assert.equal((await old.post({ type: "sheetPatch", who: "Ann", id: "old-bad-01", patch: { hp: 4, "override.speed": 40 } }))[0], 204);
    const after = await old.sheet("old-bad-01");
    assert.deepEqual([after.hp, after.speed, after.build.overrides], [4, 40, { ac: 18, speed: 40 }]);
    assertEscaped(await (await page(old)).steps(after), "repaired sheet");
  } finally { await old.stop(); }
  // the repair itself
  const sheet = { id: "x", level: 1e300, hp: null, hpMax: null, ac: null, build: plain(bad), rolls: {} };
  assert.equal(BuildSheet.repairStored(sheet, () => catalogs), true);
  assert.deepEqual([sheet.level, sheet.hp, sheet.hpMax, sheet.ac], [1, 12, 12, 18]);
  // a sound sheet is not derived again (the catalogs are read only to count its hands)
  const before = plain(sheet);
  assert.equal(BuildSheet.repairStored(sheet, () => catalogs), false);
  assert.deepEqual(plain(sheet), before);
  assert.equal(BuildSheet.repairStored({ id: "y", level: 3 }, () => catalogs), false);
  assert.throws(() => BuildSheet.repairStored({ id: "z", build: { version: 9 } }, () => catalogs), /Unsupported character build/);
});

test("the builder escapes every derived value it writes, numbers included", async () => {
  // Should a text ever stand where the derived sheet has a number, the page shows it as text.
  const forge = d => {
    d.level = IMG; d.hp.max = IMG; d.ac.value = IMG; d.speed = IMG; d.initiative = IMG; d.proficiencyBonus = IMG; d.passive.perception = IMG; d.attacksPerAction = IMG;
    d.attunement.used = IMG; d.attunement.max = IMG;
    for (const k of Object.keys(d.abilities)) { d.abilities[k].score = IMG; d.abilities[k].mod = IMG; d.proficiencies.saves[k].bonus = IMG; }
    for (const s of Object.values(d.proficiencies.skills)) s.bonus = IMG;
    for (const a of d.attacks) { a.toHit = a.kind === "spell" ? null : IMG; a.saveDc = IMG; a.damage = IMG; a.damageType = IMG; a.save = IMG; }
    for (const s of d.spells) if (s.uses) s.uses.max = IMG;
    for (const f of d.features) if (f.uses) { f.uses.max = IMG; f.uses.unit = IMG; }
    for (const c of Object.values(d.spellcasting.classes)) { c.saveDc = IMG; c.attackBonus = IMG; }
    if (d.spellcasting.pact) d.spellcasting.pact.count = IMG;
    for (const e of d.equipment) e.quantity = IMG;
    for (const c of d.classes) c.level = IMG;
    for (const x of d.hp.sources) x.value = IMG;
  };
  const tab = await page(server, { forge });
  const elf = extra => ({ version: 1, ruleset: "5e-2014", race: { id: "elf", subraceId: "drow" }, backgroundId: "acolyte", background: { languages: ["Dwarvish", "Giant"] }, baseAbilities: { str: 10, dex: 14, con: 12, int: 13, wis: 10, cha: 16 }, ...extra });
  const builds = [fighter({ advancement: levels("fighter", 5, { 4: { asi: { str: 1, dex: 1 } }, 2: { hpRoll: 7 } }), equipment: ["chain-mail", "shield", "longsword", { id: "dagger", quantity: 3 }, { id: "weapon-1-2-or-3", bonus: 2, baseItemId: "longsword" }] }),
    elf({ advancement: [...levels("warlock", 5), ...levels("wizard", 3)], subclasses: { warlock: "fiend" }, spells: [{ id: "eldritch-blast", classId: "warlock" }, { id: "hex", classId: "warlock" }, { id: "fire-bolt", classId: "wizard" }, { id: "magic-missile", classId: "wizard", prepared: true }] }),
    elf({ advancement: levels("bard", 10), subclasses: { bard: "lore" }, spells: [{ id: "vicious-mockery", classId: "bard" }] })];
  for (const [i, build] of builds.entries()) {
    const drawn = await tab.steps({ id: "forged-00" + i, name: "Forged", build });
    assertEscaped(drawn, "forged " + i);
    assert.ok(drawn.includes("&lt;img src=x onerror=alert(1)&gt;"), "the text is shown, as text");
    for (const step of ["class", "abilities", "hp", "equipment", "review"]) assert.ok(drawn.includes("<!-- " + step + " -->"));
  }
  // the helpers on their own
  const S = require("../client/builder-spells.js"), Q = require("../client/builder-equipment.js");
  const d = deriveSheet(builds[1], catalogs); forge(d);
  const context = { catalogs, options: {}, lists: {} };
  const parts = [Q.summaryHtml(d), Q.rowsHtml(Q.rows(builds[0], deriveSheet(builds[0], catalogs), context).map(r => ({ ...r, quantity: IMG, bonusChoices: [IMG], bonus: IMG }))),
    ...S.casting(builds[1], deriveSheet(builds[1], catalogs), context).map(v => S.castingHtml({ ...v, saveDc: IMG, attackBonus: IMG, cantrips: { have: IMG, max: 9 }, spells: { ...v.spells, have: IMG, max: 9 }, book: { have: IMG, min: IMG }, secrets: { have: IMG, max: IMG } }, { any: true }, context)),
    S.countersHtml({ spellcasting: { slots: [2] }, features: [{ id: "x", source: "feat", name: IMG, uses: { max: 2, unit: IMG, recharge: IMG } }], spells: [{ id: "y", name: IMG, uses: { max: IMG } }] }, { used: { "slot:1": IMG } }),
    Core.groupHtml({ key: IMG, label: IMG, help: IMG, count: 2, chosen: [IMG], missing: 1, custom: IMG, options: [{ id: IMG, name: IMG, hint: IMG, why: IMG, source: IMG }] })];
  for (const html of parts) { assert.ok(html.length > 100); assert.equal(html.includes("<img"), false, html.slice(0, 300)); }
  assert.deepEqual([Core.signed(IMG), Core.signed(NaN), Core.signed(-2), Core.signed(0), Core.signed(3)], ["+0", "+0", "-2", "+0", "+3"]);
});

test("the removed leftovers stay removed", () => {
  assert.equal("findOption" in require("../client/builder-equipment.js"), false);
  assert.equal(/\bo\.allow\b/.test(read("client/builder-spells.js")), false);
  assert.equal(/effectTargetId/.test(read("engine/derive-sheet.js")), false);
  assert.equal(deriveSheet.length, 2);
});
