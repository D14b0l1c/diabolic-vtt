// Run from repository root: node --test app/tests/winter-monster-profiles.test.js
// The creature profiles of Winter Wonderland (campaigns/winter-wonderland/content/monster-profiles), held to the campaign's own
// notes and played on a running server with the pack as its content:
//   1 every file is a good profile, and every level row of the creature's own note table is what the engine answers
//   2 every creature of the DM's monster list has a profile, and its attack rolls (never "Monster profile unavailable")
//   3 the level is chosen when the fight starts and kept through a level-up; the DM may choose again
//   4 a token seeded by the game start takes the profile's values when its fight starts, and the DM is told
//   5 the Corrupted Elf: +2 initiative, charges, spell points, used powers and temporary hit points through a form change
//   6 a player's screen is sent none of it
// Skipped when the pack, or its profiles, are not in this checkout.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Profiles = require("../engine/creature-profiles.js");
const { server, fetchTimed: fetch, actionHeaders, START_GAME_MS } = require("./server-test-kit.js");

const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
const dir = path.join(pack, "content", "monster-profiles");
const skip = !fs.existsSync(dir) && "the Winter Wonderland creature profiles are not in this checkout";
const files = skip ? [] : fs.readdirSync(dir).filter(f => f.endsWith(".json")).sort();
const raws = files.map(f => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")));
// the balance ruling of 2026-12-23 marks the profiles it changed with its date
const RULED = raws.some(r => r.name === "Hollow Spirit" && r.statsFrozen === "2026-12-23");
const profiles = raws.map(r => Profiles.check(r, m => { throw Error(m); }));
const byName = name => profiles.find(p => p.name === name);
const urlOf = rel => "/content/" + encodeURI(rel);
const settle = (ms = 150) => new Promise(r => setTimeout(r, ms));
const REGULARS = ["Avarice Golem", "Corrupted Nutcracker", "Ember Imp", "Fallen Star Sentinel", "Frostbound Nymph", "Frostwind Specter", "Frozen Heart Elemental", "Gift Mimic", "Hollow Spirit",
  "Ice Revenant", "Molten Toy Soldier", "Screaming Caroller", "Weeping Harpy", "Wraith of Despair", "Wrath Elemental"];
const GUARDIANS = ["Astravex, the Hope Eater", "Crysalith, the Heartless", "Gildrath, the Hoarder", "Ignarok, the Black Hearth", "Vaeloria, the Silent Song"];
const FINAL = ["Morvanna", "The Forsaken Claus"];

// ---------- the notes' own level tables, read here without the profile ----------
// The first table of a note whose header has PB, AC, Attack and a hit point column: one row per level.
function levelTable(rel) {
  const lines = fs.readFileSync(path.join(pack, ...rel.split("/")), "utf8").replace(/\r/g, "").split("\n");
  const cells = l => l.split("|").slice(1, -1).map(c => c.trim());
  const at = lines.findIndex(l => /^\|\s*L\s*\|/.test(l) && ["PB", "AC", "Attack"].every(h => cells(l).includes(h)) && cells(l).some(h => /^HP\b/.test(h)));
  assert.ok(at >= 0, rel + " has a level table");
  const head = cells(lines[at]), rows = {};
  for (let i = at + 2; i < lines.length && lines[i].startsWith("|"); i++) { const c = cells(lines[i]); if (/^\d+$/.test(c[0])) rows[Number(c[0])] = c; }
  const col = test => head.findIndex(test), num = v => Number(String(v).replace(/[^\d-]/g, ""));
  const hpAt = head.map((h, i) => /^HP\b/.test(h) ? i : -1).filter(i => i >= 0), attacks = col(h => h === "Attacks");
  return L => {
    const r = rows[L]; if (!r) return null;
    const hp = hpAt.length === 3 ? hpAt.map(i => num(r[i])) : r[hpAt[0]].split("/").map(num);
    return { hp, ac: num(r[col(h => h === "AC")]), attack: num(r[col(h => h === "Attack")]), dc: num(r[col(h => /DC$/.test(h))]), pb: num(r[col(h => h === "PB")]),
      ...(attacks > 0 ? { attacks: num(r[attacks]), damage: r[attacks - 1].replace(/\s/g, "") } : {}) };
  };
}
const tableNoteOf = p => p.name === "Corrupted Elf" ? "Monsters/Corrupted Elf Scaling.md" : p.note;

test("the pack has a profile for every Winter creature, and each file is a good profile", { skip }, () => {
  assert.deepEqual(profiles.map(p => p && p.name).sort(), [...REGULARS, ...GUARDIANS, ...FINAL, "Corrupted Elf"].sort());
  for (const [i, p] of profiles.entries()) {
    assert.equal(files[i], p.name + ".json", "a profile's file carries the creature's name");
    assert.ok(fs.existsSync(path.join(pack, ...p.note.split("/"))), p.name + ": its note is in the pack");
    for (let L = 1; L <= 20; L++) {
      const s = Profiles.stats(p, L, { heroes: 4 });
      assert.ok(Number.isInteger(s.hp) && s.hp > 0 && Number.isInteger(s.ac) && Number.isInteger(s.atk), `${p.name} level ${L}: hit points, armor class and attack bonus`);
      assert.ok(s.attackList.length && s.attackList[0].expr, `${p.name} level ${L}: its first attack has dice to roll`);
      for (const a of s.attackList) assert.ok(a.expr, `${p.name} level ${L}: ${a.name} has dice to roll`);
    }
  }
  assert.deepEqual(byName("Morvanna").tokenNames, ["The Mother of Winter"], "her token never carries her own name");
});

test("levels 1 to 20: hit points, armor class, attack, save DC, attacks and damage are the notes' own table rows", { skip }, () => {
  for (const p of profiles) {
    const row = levelTable(tableNoteOf(p));
    for (let L = 1; L <= 20; L++) {
      const want = row(L), where = `${p.name} level ${L}`;
      assert.ok(want, where + ": the note has the row");
      const heroes = want.hp.length === 3 ? [3, 4, 5] : [4];
      for (const [i, n] of heroes.entries()) assert.equal(Profiles.stats(p, L, { heroes: n }).hp, want.hp[i], `${where}: hit points${heroes.length > 1 ? " for " + n + " heroes" : ""}`);
      const s = Profiles.stats(p, L, { heroes: 4 });
      assert.deepEqual([s.ac, s.atk, s.dc, s.pb], [want.ac, want.attack, want.dc, want.pb], where + ": AC, attack, DC, proficiency");
      if (want.attacks !== undefined) {
        assert.equal(s.attacks, want.attacks, where + ": attacks per action");
        const expr = s.attackList[0].expr;
        assert.ok(expr === want.damage || expr.startsWith(want.damage + "+"), `${where}: ${s.attackList[0].name} rolls ${expr}, the note says ${want.damage}`);
      }
    }
  }
  // spot values written out, for levels 1 and 5 (the notes' cards and tables)
  const at = (name, L, heroes) => Profiles.stats(byName(name), L, { heroes });
  assert.deepEqual([at("Hollow Spirit", 1).hp, at("Hollow Spirit", 1).ac, at("Hollow Spirit", 1).atk, at("Hollow Spirit", 1).attackList[0].expr], [12, 11, 4, "1d6+1"]);
  assert.deepEqual([at("Hollow Spirit", 5).hp, at("Hollow Spirit", 5).ac, at("Hollow Spirit", 5).atk, at("Hollow Spirit", 5).attackList[0].expr, at("Hollow Spirit", 5).attacks], RULED ? [24, 13, 5, "1d6+1", 2] : [28, 12, 5, "1d8+2", 2]);
  assert.deepEqual([at("Astravex, the Hope Eater", 1, 4).hp, at("Astravex, the Hope Eater", 5, 3).hp, at("Astravex, the Hope Eater", 5, 5).hp, at("Astravex, the Hope Eater", 5, 4).ac], [62, 90, 130, 14]);
  assert.deepEqual([at("The Forsaken Claus", 5, 3).hp, at("The Forsaken Claus", 5, 4).atk, at("The Forsaken Claus", 5, 4).dc, at("The Forsaken Claus", 5, 4).attackList[0].expr], [RULED ? 155 : 115, 7, 14, "1d8+5"]);
  // two heroes play the three-hero column (design decision of 2026-12-16)
  assert.equal(at("Gildrath, the Hoarder", 5, 2).hp, at("Gildrath, the Hoarder", 5, 3).hp);
  // the scepters: the table value in bludgeoning plus the same fixed number in force or cold
  assert.deepEqual([1, 5, 11, 17].map(L => at("Gildrath, the Hoarder", L, 4).attackList[0].expr), ["1d6+2+2", "1d8+3+3", "2d6+4+4", "2d8+5+5"]);
  assert.deepEqual([1, 5, 11, 17].map(L => at("Crysalith, the Heartless", L, 4).attackList[0].expr), ["1d6+2+2", "1d8+3+3", "2d6+4+4", "2d8+5+5"]);
});

test("the Corrupted Elf by level: 7 + 4L hit points, AC 12 + L/5, +2 initiative, charges, spell points and spell levels", { skip }, () => {
  const elf = byName("Corrupted Elf"), points = L => L >= 17 ? 12 : L >= 13 ? 9 : L >= 9 ? 7 : L >= 5 ? 5 : L >= 3 ? 3 : 2;
  for (let L = 1; L <= 20; L++) {
    const s = Profiles.stats(elf, L, { form: "fire" });
    const low = L >= 5 && L <= 8; // the balance row of 2026-12-22
    const smoothed = { 8: 28, 9: 33, 10: 39, 11: 46, 12: 53 }; // 2026-12-28
    assert.deepEqual([s.hp, s.ac, s.init], [smoothed[L] || (low ? 24 : 7 + 4 * L), 12 + Math.floor(L / 5), 2], "level " + L);
    assert.equal(s.pools["Corruption charges"].start, L >= 9 ? 2 : 1, "charges at level " + L);
    if (low) assert.deepEqual([s.atk, s.dc, s.attacks, s.attackList[0].expr, s.spells.maxSpellLevel], [5, 12, 2, L === 8 ? "1d6+2" : "1d6+1", 0], "level " + L);
    assert.equal(s.pools["Spell points"].start, points(L), "spell points at level " + L);
    assert.equal(s.spells.dc, 8 + s.pb + s.spells.modifier, "spell save DC at level " + L);
    assert.equal(s.spells.attack, s.pb + s.spells.modifier, "spell attack at level " + L);
    for (const x of s.spells.list) assert.ok(x.spellLevel !== undefined && x.spellLevel <= s.spells.maxSpellLevel, `${x.name} at level ${L}`);
  }
  assert.deepEqual(elf.spellcasting.costs, [0, 2, 3, 5, 6, 7, 9]);
  const kept = { spirit: "Shattered Hope", air: "Cry of Sorrow", fire: "Wrathful Ember", earth: "Golden Shackles", water: "Frozen Hatred" };
  for (const [tag, name] of Object.entries(kept)) for (const L of [5, 8]) {
    const own = Profiles.stats(elf, L, { form: tag }).powers.filter(w => w.cost);
    assert.deepEqual(own.map(w => [w.name, w.uses, w.expr]), [[name, 1, "2d6"]], tag + ": one power at level " + L);
  }
  for (const tag of ["spirit", "air", "fire", "earth", "water"]) {
    const s = Profiles.stats(elf, 20, { form: tag }), charged = s.powers.filter(w => w.cost && w.cost["Corruption charges"]);
    assert.deepEqual(charged.map(w => w.level).sort((a, b) => a - b), [1, 5, 13], tag + ": the action powers of levels 1, 5 and 13 cost a charge, nothing else does");
    assert.ok(s.attackList[0].damageType, tag + " names its damage type");
  }
  const conv = Profiles.stats(elf, 20, { form: "convergence" });
  assert.equal(conv.choosing, true, "no roll yet: the DM chooses the influence");
  assert.deepEqual(conv.powers.filter(w => w.cost).map(w => w.name), ["Convergence Burst"]);
  const asFire = Profiles.stats(elf, 20, { form: "convergence", influence: "fire" });
  assert.equal(asFire.attackList[0].damageType, Profiles.stats(elf, 20, { form: "fire" }).attackList[0].damageType);
  assert.ok(asFire.spells && asFire.powers.some(w => w.name === "Convergence Burst"), "an influence brings its form's spells beside the Convergence powers");
});

// ---------- a game on the real pack ----------
// library: the game is started from the campaign library, so it begins with what content/game-start.json brings.
async function game(t, { library = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-prof-")), data = path.join(root, "data"); fs.mkdirSync(data);
  const s = server(t, { root, data, content: pack });
  await s.start();
  const g = { s };
  let key = "";
  if (library) {
    const [campaign] = await (await fetch(s.base + "/api/library/campaigns")).json();
    const made = await fetch(s.base + "/api/games", { timeoutMs: START_GAME_MS, method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaign: campaign.ref, name: "Profiles" }) });
    assert.equal(made.status, 201, await made.clone().text());
    key = "&gamekey=" + encodeURIComponent((await made.json()).dmKey);
  }
  g.screen = (role, name) => s.connect(s.base + "/api/events?role=" + role + "&name=" + encodeURIComponent(name) + (role === "dm" ? key : ""), (res, done) => {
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
    const r = await fetch(s.base + "/api/action", { method: "POST", headers: { "Content-Type": "application/json", ...(sc ? { "x-connection": sc.id } : library ? { "x-connection": g.dm.id } : await actionHeaders(s.base, "dm")) }, body: JSON.stringify(a) });
    return [r.status, await r.text()];
  };
  g.ok = async (a, sc) => { const [status, text] = await g.act(a, sc); assert.ok(status === 200 || status === 204, `${a.type}: ${status} ${text}`); return text; };
  g.dm = await g.screen("dm", "DM");
  g.token = id => g.dm.state().tokens.find(x => x.id === id);
  g.monsters = g.dm.hello.catalog.monsters;
  g.maps = g.dm.hello.catalog.maps;
  // a room with no region setup: nothing changes a creature's form there
  const withRegions = new Set(fs.readdirSync(path.join(pack, "content", "map-configs")).filter(f => f.endsWith(".json"))
    .map(f => JSON.parse(fs.readFileSync(path.join(pack, "content", "map-configs", f), "utf8"))).filter(c => Array.isArray(c.regions) && c.regions.length).map(c => c.map));
  g.road = [...withRegions].find(name => JSON.parse(fs.readFileSync(path.join(pack, "content", "map-configs", fs.readdirSync(path.join(pack, "content", "map-configs")).find(f => JSON.parse(fs.readFileSync(path.join(pack, "content", "map-configs", f), "utf8")).map === name)), "utf8")).regions.length === 2);
  g.quiet = () => g.maps.find(m => !withRegions.has(m.name) && !withRegions.has(m.url) && !g.dm.state().tokens.some(x => x.map === m.url)).url;
  g.place = async (map, name, url, at = { x: 0.3, y: 0.3 }, kind = "monster") => {
    const before = new Set(g.dm.state().tokens.map(x => x.id));
    await g.ok({ type: "add", map, url: url || "", name, kind, ...at, hidden: true });
    await settle(60);
    return g.dm.state().tokens.find(x => !before.has(x.id)).id;
  };
  g.hero = async (id, name, owner, map, level = 1) => {
    await g.ok({ type: "sheet", owner, sheet: { id, name, cls: "Fighter", level, hp: 30, hpMax: 30, ac: 14 } });
    await g.ok({ type: "room", id, url: map });
    await settle();
    if (!g.dm.state().tokens.some(x => x.sheetId === id)) await g.ok({ type: "add", map, sheetId: id, name, kind: "player", url: "", x: 0.6, y: 0.6 });
    await settle(60);
  };
  g.level = async (id, name, owner, level) => { const sh = g.dm.state().sheets.find(x => x.id === id); await g.ok({ type: "sheet", owner, sheet: { ...sh, level } }); await settle(60); };
  g.attack = async (map, tokenId, sheetId, extra = {}) => {
    const [status, said] = await g.act({ type: "monsterCombatRoll", map, tokenId, sheetId, acMode: "final", ac: 0, ...extra });
    assert.equal(status, 204, `${(g.token(tokenId) || {}).name}: ${said} ${JSON.stringify(g.token(tokenId))} ${JSON.stringify(g.dm.state().sheets.find(x => x.id === sheetId))}`);
    await settle(40);
    return g.dm.state().monsterCombatRolls.filter(r => r.tokenId === tokenId).at(-1);
  };
  g.secret = () => g.dm.chat().filter(e => e.secret).map(e => String(e.text || e.label || ""));
  return g;
}
const bonusOf = rec => rec.attack.total - rec.attack.nat;

test("every creature of the DM's list has a profile; its attack rolls at the level its fight started, through a level-up, until the DM chooses again", { skip }, async t => {
  const g = await game(t), map = g.quiet();
  const listed = g.monsters.filter(m => m.pack);
  assert.deepEqual(g.monsters.filter(m => !m.pack).map(m => m.name), [], "no creature of the list is left without a profile");
  assert.deepEqual(listed.map(m => m.name).sort(), profiles.map(p => p.name).sort());
  assert.equal(g.monsters.find(m => m.name === "Morvanna").tokenName, "The Mother of Winter");
  await g.hero("hero-test01", "Tester One", "Ann", map, 1);
  const elfForms = ["Spirit Form", "Air Form", "Fire Form", "Earth Form", "Water Form", "Convergence Form"];
  const ids = {};
  for (const m of listed) ids[m.name] = await g.place(map, m.tokenName || m.name, m.token);
  const manifest = JSON.parse(fs.readFileSync(path.join(pack, "campaign.json"), "utf8")).creatureForms.find(c => c.creature === "Corrupted Elf");
  for (const f of manifest.forms) ids["Corrupted Elf - " + f.name] = await g.place(map, "Corrupted Elf - " + f.name, urlOf(f.token));
  assert.deepEqual(manifest.forms.map(f => f.name), elfForms);
  const profileOfToken = name => byName(name.startsWith("Corrupted Elf") ? "Corrupted Elf" : name);
  const tagOf = name => (manifest.forms.find(f => name === "Corrupted Elf - " + f.name) || {}).tag;

  // the fight starts with a level 1 hero in the room: every creature takes level 1 (one hero: the three-hero column)
  await g.ok({ type: "initRoll", map }); await settle();
  for (const [name, id] of Object.entries(ids)) {
    const tok = g.token(id), s = Profiles.stats(profileOfToken(name), 1, { heroes: 1 });
    assert.deepEqual([tok.stat && tok.stat.L, tok.hpMax, tok.hp, tok.ac], [1, s.hp, s.hp, s.ac], name + " at level 1");
    assert.ok(g.secret().some(x => x.includes(tok.name + ": level 1 statistics from its profile")), name + ": the DM is told");
  }
  const order = g.dm.state().init[map].order;
  for (const f of elfForms) assert.equal(order.find(e => e.tokenId === ids["Corrupted Elf - " + f]).mod, 2, "the elf's initiative is +2 in its " + f);
  assert.equal(order.find(e => e.tokenId === ids["Hollow Spirit"]).mod, Profiles.mod(byName("Hollow Spirit").abilities.dex), "another creature rolls with its Dexterity modifier");

  for (const [name, id] of Object.entries(ids)) {
    const rec = await g.attack(map, id, "hero-test01"), s = Profiles.tokenStats(g.token(id), profileOfToken(name), undefined, tagOf(name));
    assert.ok(rec, name + ": the attack was rolled");
    assert.deepEqual([rec.L, bonusOf(rec), rec.attackName], [1, s.atk, s.attackList[0].name], name + ": level 1 attack");
    if (rec.damage) assert.equal(rec.critical ? null : rec.damage.expr, rec.critical ? null : s.attackList[0].expr, name + ": damage dice");
  }
  // a second attack of a creature that has one, by name; a name it does not have is refused
  const second = Profiles.stats(byName("Gildrath, the Hoarder"), 1).attackList[1];
  assert.equal((await g.attack(map, ids["Gildrath, the Hoarder"], "hero-test01", { attack: second.name })).attackName, second.name);
  assert.equal((await g.act({ type: "monsterCombatRoll", map, tokenId: ids["Hollow Spirit"], sheetId: "hero-test01", attack: "Tail Swipe" }))[0], 400);

  // the hero reaches level 5 in the middle of the fight: nothing changes for the creatures already in it
  await g.level("hero-test01", "Tester One", "Ann", 5);
  for (const name of ["Hollow Spirit", "Ember Imp", "Vaeloria, the Silent Song", "The Forsaken Claus", "Corrupted Elf - Fire Form"]) {
    const rec = await g.attack(map, ids[name], "hero-test01"), s1 = Profiles.stats(profileOfToken(name), 1, { heroes: 1 }), tok = g.token(ids[name]);
    assert.deepEqual([rec.L, bonusOf(rec), tok.stat.L, tok.hpMax, tok.ac], [1, s1.atk, 1, s1.hp, s1.ac], name + " keeps level 1 after the level-up");
  }
  // a creature that joins the fight now takes the level the room has now
  const late = await g.place(map, "Hollow Spirit 2", listed.find(m => m.name === "Hollow Spirit").token);
  await g.ok({ type: "initAdd", map, tokenId: late }); await settle();
  assert.deepEqual([g.token(late).stat.L, g.token(late).hpMax, g.token(late).ac], [5, ...(RULED ? [24, 13] : [28, 12])]);
  assert.equal(g.token(ids["Hollow Spirit"]).stat.L, 1);

  // the DM chooses again for the room: level 5, as the notes give it
  await g.ok({ type: "update", id: ids["Ember Imp"], hp: g.token(ids["Ember Imp"]).hp - 4 }); await settle(60);
  await g.ok({ type: "monsterLevel", map }); await settle();
  for (const [name, id] of Object.entries(ids)) {
    const tok = g.token(id), p = profileOfToken(name), s = Profiles.stats(p, 5, { heroes: 1 }), want = levelTable(tableNoteOf(p))(5);
    assert.deepEqual([tok.stat.L, tok.hpMax, tok.ac], [5, want.hp[0], want.ac], name + " at level 5 is the note's row");
    assert.equal(tok.hp, name === "Ember Imp" ? s.hp - 4 : s.hp, name + ": damage already taken stays taken");
    const rec = await g.attack(map, id, "hero-test01");
    assert.deepEqual([rec.L, bonusOf(rec)], [5, want.attack], name + ": level 5 attack");
  }
  // one token, a level by hand
  await g.ok({ type: "monsterLevel", map, tokenId: ids["Wrath Elemental"], level: 9 }); await settle(60);
  assert.equal(g.token(ids["Wrath Elemental"]).stat.L, 9);
  assert.equal(g.token(ids["Wrath Elemental"]).hpMax, Profiles.stats(byName("Wrath Elemental"), 9).hp);
  assert.equal((await g.act({ type: "monsterLevel", map, level: 21 }))[0], 400);
});

test("a token the game start seeded takes its profile's values when its fight starts, and the DM is told what it had", { skip }, async t => {
  const g = await game(t, { library: true });
  const seeded = g.dm.state().tokens.find(x => x.name === "Hollow Spirit" && x.kind === "monster");
  const mother = g.dm.state().tokens.find(x => x.name === "The Mother of Winter");
  if (!seeded || !mother) return t.skip("this pack's game start seeds no such tokens");
  assert.equal(mother.kind, "villain");
  assert.deepEqual([seeded.hpMax, seeded.ac, seeded.stat], [12, 11, undefined], "seeded for level 1, with no level kept yet");
  await g.hero("hero-test01", "Tester One", "Ann", seeded.map, 5);
  await g.hero("hero-test02", "Tester Two", "Bea", seeded.map, 3);
  await g.ok({ type: "initRoll", map: seeded.map }); await settle();
  const now = g.token(seeded.id);
  assert.deepEqual([now.stat.L, now.hpMax, now.hp, now.ac], [4, 24, 24, 11], "heroes of levels 5 and 3: the average, level 4");
  const said = g.secret().find(x => x.startsWith("🔒 Hollow Spirit: level 4 statistics from its profile"));
  assert.ok(said && said.includes("HP 24/24, AC 11") && said.includes("The token had HP 12/12, AC 11"), "the DM's log: " + said);
  // her token is a villain token under her title: it rolls with her own profile
  await g.ok({ type: "room", id: "hero-test01", url: mother.map }); await g.ok({ type: "room", id: "hero-test02", url: mother.map }); await settle();
  if (mother.hidden) await g.ok({ type: "update", id: mother.id, hidden: false });
  const rec = await g.attack(mother.map, mother.id, "hero-test01"), s = Profiles.stats(byName("Morvanna"), 4, { heroes: 2 });
  assert.deepEqual([rec.L, bonusOf(rec), rec.attackName, rec.monster], [4, s.atk, s.attackList[0].name, "The Mother of Winter"]);
  assert.equal(g.token(mother.id).hpMax, s.hp, "two heroes: the three-hero column");
  assert.ok(g.secret().some(x => x.startsWith("🔒 The Mother of Winter: level 4 statistics")), "her log line carries her title only");
  assert.ok(!g.secret().some(x => /Morvanna/.test(x)), "her own name is in no log line");
});

test("the Corrupted Elf's charges, spell points, used powers and temporary hit points stay on its token through a region crossing; players are sent none of it", { skip }, async t => {
  const g = await game(t), elf = byName("Corrupted Elf");
  const setup = fs.readdirSync(path.join(pack, "content", "map-configs")).map(f => JSON.parse(fs.readFileSync(path.join(pack, "content", "map-configs", f), "utf8"))).find(c => Array.isArray(c.regions) && c.regions.length === 2);
  const map = g.maps.find(m => m.name === setup.map || m.url === setup.map || urlOf("Lairs/images/" + setup.map) === m.url) || g.maps.find(m => decodeURI(m.url).includes(setup.map));
  assert.ok(map, "the road map of the setup is in the catalog");
  const [a, b] = setup.regions, mid = r => ({ x: r.x + r.w / 2, y: 0.5 });
  const manifest = JSON.parse(fs.readFileSync(path.join(pack, "campaign.json"), "utf8")).creatureForms.find(c => c.creature === "Corrupted Elf");
  const formOf = tag => manifest.forms.find(f => f.tag === tag);
  await g.hero("hero-test01", "Tester One", "Ann", map.url, 9); // above the 5-8 row: two charges and levelled spells
  const player = await g.screen("player", "Ann");
  await g.ok({ type: "playing", id: "hero-test01" }, player);
  const id = await g.place(map.url, "Corrupted Elf - " + formOf(a.tag).name, urlOf(formOf(a.tag).token), mid(a));
  await g.ok({ type: "update", id, hidden: false }); await settle();
  await g.ok({ type: "initRoll", map: map.url }); await settle();
  let tok = g.token(id);
  assert.deepEqual([tok.stat.L, tok.hpMax, tok.ac, tok.stat.pools], [9, 33, 13, { "Spell points": 7, "Corruption charges": 2 }].map((v, i) => i === 3 ? { ...tok.stat.pools, ...v } : v));
  assert.equal(g.dm.state().init[map.url].order.find(e => e.tokenId === id).mod, 2);

  // a power of this form, a spell of this form, temporary hit points
  const here = Profiles.tokenStats(tok, elf, undefined, a.tag), first = here.powers.find(w => w.level === 1 && w.cost), spell = here.spells.list.find(x => x.spellLevel === 1);
  assert.ok(first && spell, "the form has a charged level 1 power and a 1st-level spell");
  assert.match(await g.ok({ type: "monsterPower", tokenId: id, power: first.name }), /Corruption charges: 1 left/);
  assert.match(await g.ok({ type: "monsterPower", tokenId: id, spell: spell.name }), /2 of Spell points; 5 left/);
  await g.ok({ type: "monsterTrack", tokenId: id, temp: 5 }); await settle();
  const locked = here.locked[0];
  if (locked) assert.equal((await g.act({ type: "monsterPower", tokenId: id, power: locked.name }))[0], 400, "a power above its level is refused");
  tok = g.token(id);
  assert.deepEqual([tok.stat.pools["Corruption charges"], tok.stat.pools["Spell points"], tok.stat.used, tok.temp], [1, 5, { [first.name]: 1 }, 5]);

  // across the boundary: the form changes, nothing it spent comes back and nothing it holds is lost
  await g.ok({ type: "update", id, hp: tok.hp - 6 }); await g.ok({ type: "move", id, ...mid(b) }); await settle(250);
  tok = g.token(id);
  assert.equal(tok.form.tag, b.tag, "the elf changed form");
  assert.deepEqual([tok.stat.L, tok.hp, tok.hpMax, tok.stat.pools["Corruption charges"], tok.stat.pools["Spell points"], tok.stat.used, tok.temp], [9, 27, 33, 1, 5, { [first.name]: 1 }, 5]);
  const there = Profiles.tokenStats(tok, elf), next = there.powers.find(w => w.level === 5 && w.cost);
  assert.notEqual(there.attackList[0].name, here.attackList[0].name, "the new form's attack");
  await g.ok({ type: "monsterPower", tokenId: id, power: next.name }); await settle(60);
  assert.equal(g.token(id).stat.pools["Corruption charges"], 0);
  const refused = await g.act({ type: "monsterPower", tokenId: id, power: there.powers.find(w => w.level === 1 && w.cost).name });
  assert.equal(refused[0], 400); assert.match(refused[1], /costs 1 of Corruption charges/);
  // back again: still spent
  await g.ok({ type: "move", id, ...mid(a) }); await settle(250);
  tok = g.token(id);
  assert.deepEqual([tok.form.tag, tok.stat.pools["Corruption charges"], tok.stat.pools["Spell points"], tok.temp], [a.tag, 0, 5, 5]);
  assert.deepEqual(Object.keys(tok.stat.used).sort(), [first.name, next.name].sort());
  // temporary hit points take damage first
  await g.ok({ type: "encounterHP", map: map.url, tokenId: id, mode: "damage", amount: 7 }); await settle(60);
  assert.deepEqual([g.token(id).hp, g.token(id).temp], [25, undefined]);
  // the attack carries the form's name and type
  const rec = await g.attack(map.url, id, "hero-test01");
  assert.deepEqual([rec.L, rec.attackName, rec.damageType], [9, here.attackList[0].name, here.attackList[0].damageType]);
  // a correction by hand
  await g.ok({ type: "monsterTrack", tokenId: id, pools: { "Corruption charges": 1 }, used: { [first.name]: 0 } }); await settle(60);
  assert.deepEqual([g.token(id).stat.pools["Corruption charges"], Object.keys(g.token(id).stat.used)], [1, [next.name]]);

  // ----- the player's screen -----
  await settle(200);
  const seen = player.state().tokens.find(x => x.id === id);
  assert.ok(seen, "the player sees the elf's token");
  assert.deepEqual([seen.hp, seen.hpMax], [g.token(id).hp, g.token(id).hpMax], "everyone sees a monster's hit points");
  for (const k of ["ac", "stat", "temp", "form"]) assert.equal(seen[k], undefined, "a player's token carries no " + k);
  const sent = JSON.stringify(player.messages);
  for (const word of ["Corruption charges", "Spell points", "statistics from its profile", first.name, next.name, spell.name, "temporary hit points", "monsterCombatRolls\":[{"]) assert.ok(!sent.includes(word), "a player's screen was sent \"" + word + "\"");
  assert.deepEqual(player.hello.catalog.monsters, [], "a player's catalog lists no monsters");
  const file = "/content/content/monster-profiles/" + encodeURIComponent("Corrupted Elf.json");
  assert.notEqual((await fetch(g.s.base + file)).status, 200, "a profile file is not served without the DM's key");
  assert.equal((await fetch(g.s.base + file + "?ck=" + g.dm.hello.you.contentKey)).status, 200, "the DM's screen reads it");
  for (const a2 of [{ type: "monsterLevel", map: map.url }, { type: "monsterPower", tokenId: id, power: first.name }, { type: "monsterTrack", tokenId: id, temp: 9 }])
    assert.equal((await g.act(a2, player))[0], 403, a2.type + " is the DM's");
});

test("an elf in Convergence form whose roll named no influence takes one by itself, so its damage has a type", { skip }, async t => {
  const g = await game(t), map = g.quiet();
  await g.hero("hero-test01", "Tester One", "Ann", map, 1);
  const form = JSON.parse(fs.readFileSync(path.join(pack, "campaign.json"), "utf8")).creatureForms.find(c => c.creature === "Corrupted Elf").forms.find(f => f.name === "Convergence Form");
  const id = await g.place(map, "Corrupted Elf - Convergence Form", urlOf(form.token));
  await g.ok({ type: "initRoll", map }); await settle();
  const rec = await g.attack(map, id, "hero-test01");
  assert.ok(["psychic", "thunder", "fire", "bludgeoning", "cold"].includes(rec.damageType), String(rec.damageType));
});
