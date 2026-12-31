"use strict";
// The Homebrew Builder (docs/homebrew-builder.md): a form for every kind, originals of the free rules that are only copied, files in and out, and
// copies for a game or a campaign. engine/homebrew-builder.js, client/homebrew-page.js and the routes of both.
const { test } = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const { apiFixture, until } = require("./api-test-kit.js");
const B = require("../engine/homebrew-builder.js"), Fields = require("../engine/homebrew-fields.js"), Page = require("../client/homebrew-page.js"), { KINDS } = require("../engine/builder-kinds.js");
const J = { "content-type": "application/json" }, sample = () => JSON.parse(fs.readFileSync(path.join(__dirname, "../../docs/homebrew-samples/lamp-keepers.json"), "utf8"));
const caller = f => async (method, p, body, keys = [], more = {}) => {
  const r = await fetch(f.base + p, { method, headers: { ...J, ...(keys.length ? { "x-game-key": keys.join(",") } : {}), ...more }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text(); let out = text; try { out = JSON.parse(text); } catch {} return [r.status, out];
};
const code = ([status, out]) => [status, out.error && out.error.code];
// a new thing of a kind with only what the form says it needs
const least = kind => {
  const raw = { kind, id: "new", name: "", data: {} }, answers = Object.fromEntries(Page.boxes(raw).map(b => [b.path, ""]));
  for (const b of Page.boxes(raw)) if (/\(needed\)$/.test(b.label)) answers[b.path] = b.path === "/name" ? "My " + kind : b.box === "choice" ? b.options[0] : Fields.of(kind).find(d => "/data/" + d.key === b.path).example;
  return Page.filled(raw, [], answers);
};

test("every kind has a form, and what it calls needed is enough to keep and to use the thing", () => {
  for (const [kind] of Page.KINDS.filter(([k]) => k !== "monster")) {
    const { raw, wrong } = least(kind); assert.deepEqual(wrong, {}, kind); assert.equal(raw.left, undefined);
    const kept = KINDS[kind].check({ ...raw, id: "my-thing-abcdef" }); assert.ok(kept.data, kind + ": " + JSON.stringify(kept.findings));
    const made = B.inGame({ kind, id: "my-thing-abcdef", name: kept.name, data: kept.data }); assert.ok(made[{ effect: "preset", condition: "condition", npc: "person" }[kind] || "option"], kind);
  }
  assert.deepEqual(Page.KINDS.map(([k]) => k).sort(), Object.keys(KINDS).sort());
});

test("a needed field left empty is asked for, and never turns the thing into something else", () => {
  const spell = { kind: "spell", id: "x", name: "Glow", data: { level: 1, school: "Evocation", text: "Light." } }, { raw, wrong } = Page.filled(spell, [], { "/name": " ", "/data/level": "", "/data/school": "", "/data/range": "far far away" });
  assert.deepEqual(Object.keys(wrong).sort(), ["/data/level", "/name"]); assert.equal(raw.kind, "spell"); assert.equal(raw.name, "Glow"); assert.equal(raw.data.school, undefined); assert.equal(raw.data.range, "far far away"); assert.equal(raw.data.text, "Light.");
  assert.equal(Page.boxes(spell, [], {}, wrong).find(b => b.path === "/data/level").why, wrong["/data/level"]);
});

test("a form that is saved unchanged changes nothing: every original of the free rules", () => {
  const files = Object.fromEntries(["weapons", "armor", "gear", "tools", "packs", "mounts-vehicles", "magic-items", "spells", "feats", "conditions"].map(f => [f, require("../catalogs/srd-5.1/" + f + ".json")]));
  const all = B.originals(require("../storage/built-in.js").load()[0].pack, files), known = new Set(all.list("item").map(e => "srd-5-1:item:" + e.id)); let n = 0;
  for (const kind of B.KINDS) for (const { id } of all.list(kind)) {
    const e = all.get(kind, id), [said] = B.check([e], { known }); n++;
    if (id === "net") { assert.match(said.problems[0].path, /damage/); continue; } // (the free rules give a net no damage, so the form asks)
    assert.deepEqual(said.problems, [], id);
    const { raw, wrong } = Page.filled(e, [], Object.fromEntries(Page.boxes(e).map(b => [b.path, b.value]))); assert.deepEqual(wrong, {}, id); assert.deepEqual(raw.data, e.data, id);
    e.data.text = "changed"; assert.notEqual(all.get(kind, id).data.text, "changed", "an original is only ever copied");
  }
  assert.ok(n > 800); for (const kind of ["spell", "item", "weapon", "armor", "magic-item", "feat", "background", "race", "class", "subclass"]) assert.ok(all.list(kind).length, kind);
});

test("a file is what was chosen and what that needs, and says whether it may be passed on", async () => {
  const wick = { kind: "item", id: "wick-abcdef", name: "Wick", data: { text: "Burns." } }, set = { kind: "item", id: "set-abcdef", name: "Set", data: { pack: true, contents: [{ id: B.keyOf(wick), quantity: 2 }] } };
  const { things, added } = await B.whole([set], async (k, id) => (id === wick.id ? wick : null)); assert.deepEqual(added, ["Wick"]);
  const { name, pack, ask } = B.file(things, { title: "SRD 5 1", share: true }); assert.equal(name, "my-srd-5-1.json"); assert.equal(pack.license.redistribution, "allowed"); assert.deepEqual(ask, []);
  assert.equal(pack.entries[0].data.contents[0].id, "hb-my-srd-5-1:item:wick-abcdef"); assert.ok(!JSON.stringify(pack).includes(B.NAMESPACE));
  let n = 0; const back = B.arrive(B.open(pack).entries, B.open(pack).head, () => "new-" + n++); assert.equal(back[0].data.contents[0].id, B.NAMESPACE + ":item:new-1"); assert.equal(back[0].origin.source, "my-srd-5-1");
  assert.equal(B.file(things, { title: "Mine" }).pack.license.redistribution, "unknown");
  const theirs = B.file([{ ...wick, origin: { source: "a-book", author: "Somebody" } }], { share: true }); assert.equal(theirs.pack.license.redistribution, "unknown"); assert.deepEqual(theirs.ask, ["Somebody"]);
  await assert.rejects(B.whole([set], async () => null), e => e.code === "MISSING_PART");
  for (const bad of [null, [], {}, { format: "diabolic-vtt-homebrew" }]) assert.throws(() => B.open(bad), e => e.status === 422);
});

test("a table asks what its rows are and what its weights are in when nothing says it", () => {
  const text = "Name,Weight\nLamp,2\n"; assert.deepEqual(B.table("Name,Text\nLamp,Bright\n").asks, ["kind"]); assert.deepEqual(B.table(text, { kind: "item" }).asks, ["weight"]);
  const { entries } = B.table(text, { kind: "item", weight: "lb" }); assert.equal(entries[0].name, "Lamp"); assert.equal(entries[0].data.weight, 2);
  assert.throws(() => B.table("Colour\nred\n", { kind: "item" }), e => e.code === "NO_NAME");
});

test("over HTTP: made from an original, brought in from a file, saved as one, all without a joined screen, and only for the DM", async t => {
  const f = await apiFixture(t, { env: { BUILDERS: "1" } }), ask = caller(f), HB = "/api/homebrew-builder/";
  assert.equal((await ask("GET", "/homebrew.html"))[0], 200);
  const [, list] = await ask("GET", HB + "originals/spell"); assert.ok(list.things.length > 300); const [, light] = await ask("GET", HB + "originals/spell/light");
  const [made, mine] = await ask("POST", "/api/builder/spell", { name: "Blue Light", data: light.data, origin: light.origin }); assert.equal(made, 201, JSON.stringify(mine)); assert.equal(mine.origin.license, "CC-BY-4.0");
  assert.equal((await ask("GET", HB + "originals/spell/light"))[1].name, "Light"); assert.deepEqual(code(await ask("GET", HB + "originals/spell/none")), [404, "NOT_FOUND"]);
  const [, opened] = await ask("POST", HB + "open", { file: sample() }), [, seen] = await ask("POST", HB + "check", { entries: opened.entries, source: opened.head.source }); assert.ok(seen.things.every(x => !x.problems.length));
  const [brought, kept] = await ask("POST", HB + "bring", opened); assert.equal(brought, 201, JSON.stringify(kept)); assert.equal(kept.things.length, sample().entries.length);
  const [again, more] = await ask("POST", HB + "bring", opened); assert.equal(again, 200); assert.deepEqual(more, { things: [], there: kept.things }, "what is there just the same is not added again");
  const satchel = kept.things.find(x => x.name === "Keeper's Satchel"), [, file] = await ask("POST", HB + "file", { things: [satchel], title: "Satchel" }); assert.ok(file.added.length); assert.equal(file.pack.license.redistribution, "allowed");
  assert.deepEqual(code(await ask("POST", HB + "bring", { entries: [{ kind: "spell", id: "x", name: "X", data: { level: 99 } }] })), [422, "NOT_USABLE"]); assert.deepEqual(code(await ask("POST", HB + "file", { things: [] })), [400, "BAD_REQUEST"]);
  assert.deepEqual(code(await ask("GET", HB + "check")), [405, "METHOD_NOT_ALLOWED"]); assert.deepEqual(code(await ask("GET", HB + "none")), [404, "NOT_FOUND"]);
  const player = await f.screen("player", "Player One"); for (const p of ["originals/spell", "check"]) assert.deepEqual(code(await ask(p === "check" ? "POST" : "GET", HB + p, p === "check" ? {} : undefined, [], { "x-connection": player.id })), [403, "DM_REQUIRED"]);
});

test("what is brought in twice is there once, and what was changed since is kept beside it, whole", async t => {
  const f = await apiFixture(t, { env: { BUILDERS: "1" } }), ask = caller(f), HB = "/api/homebrew-builder/", all = async () => (await ask("GET", "/api/builder"))[1].things;
  const [, opened] = await ask("POST", HB + "open", { file: sample() }), [, { things }] = await ask("POST", HB + "bring", opened), n = things.length, named = x => things.find(y => y.name === x);
  const [, own] = await ask("POST", HB + "file", { things, title: "Mine" }), [, saved] = await ask("POST", HB + "open", { file: own.pack });
  assert.deepEqual((await ask("POST", HB + "bring", saved))[1].things, [], "a file saved here is known again, under its other name"); assert.equal((await all()).length, n);
  // the lens in the satchel was changed: the file's lens is another thing, and so is the satchel that holds it
  const lens = named("Signal Lens"), [, was] = await ask("GET", "/api/builder/item/" + lens.id); assert.equal((await ask("PUT", "/api/builder/item/" + lens.id, { rev: was.rev, data: { ...was.data, text: "Cracked." } }))[0], 200);
  const [status, more] = await ask("POST", HB + "bring", opened); assert.equal(status, 201); assert.ok(more.things.some(x => x.name === "Signal Lens") && more.things.some(x => x.name === "Keeper's Satchel"), JSON.stringify(more.things)); assert.equal(more.things.length + more.there.length, n); assert.ok(more.there.length > 0);
  assert.equal((await ask("GET", "/api/builder/item/" + lens.id))[1].data.text, "Cracked.", "nothing that is there is replaced");
  const satchel = (await ask("GET", "/api/builder/item/" + more.things.find(x => x.name === "Keeper's Satchel").id))[1], text = JSON.stringify(satchel.data); assert.ok(text.includes(more.things.find(x => x.name === "Signal Lens").id) && !text.includes(lens.id), "it holds the lens it came with");
  assert.deepEqual((await ask("POST", HB + "bring", opened))[1].things, [], "and then it is there as well");
});

test("a game keeps its copy: in the rules lists at once, with what it needs, hidden things for the DM only, and still there when it is opened again", async t => {
  const f = await apiFixture(t, { env: { BUILDERS: "1" } }), ask = caller(f), HB = "/api/homebrew-builder/"; let n = 0;
  const add = (x, body, keys) => ask("POST", `/api/builder/${x.kind}/${x.id}/add`, { operationId: "operation-" + n++, ...body }, keys);
  const [, opened] = await ask("POST", HB + "open", { file: sample() }), [, { things }] = await ask("POST", HB + "bring", opened), named = x => things.find(y => y.name === x);
  const [, secret] = await ask("POST", "/api/builder/item", { name: "Secret Key", dmOnly: true, data: { text: "Opens the crypt." } });
  const [, one] = await ask("POST", "/api/games", { campaign: "mounted/diabolic-vtt", name: "One" }), k = [one.dmKey], game = one.game.id;
  assert.deepEqual(code(await add(named("Lantern Call"), { game })), [403, "DM_KEY_REQUIRED"]);
  const dm = await f.screen("dm", "Table DM", "&gamekey=" + encodeURIComponent(one.dmKey)), player = await f.screen("player", "Player One", one.game.joinCode ? "&code=" + one.game.joinCode : "");
  for (const x of [named("Lantern Call"), named("Keeper's Satchel"), named("Steady Light"), named("Lamplighter"), named("Mira Tallow"), named("Bram Ladder"), named("Tar-soaked"), secret]) { const r = await add(x, { game }, k); assert.equal(r[0], 200, x.name + JSON.stringify(r[1])); }
  const rules = async (kind, who) => { const out = await (await f.get("/api/rules-catalog?kind=" + kind + (who === dm ? "&role=dm" : ""), { "x-connection": who.id })).json(); return out.options.map(e => e.name); };
  assert.ok((await rules("spell", player)).includes("Lantern Call")); const seen = await rules("item", player); assert.ok(seen.includes("Keeper's Satchel") && seen.includes("Signal Lens"), "with what is in it"); assert.ok(!seen.includes("Secret Key")); assert.ok((await rules("item", dm)).includes("Secret Key"));
  const lists = async who => (await (await f.get("/api/catalog" + (who === dm ? "?role=dm" : ""), { "x-connection": who.id })).json()), own = await lists(dm);
  assert.deepEqual(own.homebrewPeople.map(p => [p.name, p.why]), [["Mira Tallow", undefined], ["Bram Ladder", undefined]], "NPCs with numbers of their own and with a monster's"); assert.deepEqual(own.homebrewConditions.map(c => c.name), ["Tar-soaked"]);
  const theirs = await lists(player); assert.equal(theirs.homebrewPeople, undefined); assert.equal(theirs.homebrewConditions, undefined);
  assert.equal((await add(named("Lantern Call"), { game }, k))[0], 200, "the same thing again changes nothing");
  await ask("PUT", "/api/builder/spell/" + named("Lantern Call").id, { rev: 1, name: "Lamp Call" }); assert.deepEqual(code(await add(named("Lantern Call"), { game }, k)), [409, "NAME_TAKEN"]);
  assert.ok((await rules("spell", player)).includes("Lantern Call"), "a change in the library does not change the game"); assert.equal((await add(named("Lantern Call"), { game, replace: true }, k))[0], 200); assert.ok((await rules("spell", player)).includes("Lamp Call"));
  // what Find shows beside the free rules, with its text; a player gets no rule to look up, for it may be a trap
  const found = async who => (await (await f.get("/api/rules-catalog?own=1" + (who === dm ? "&role=dm" : ""), { "x-connection": who.id })).json()).options;
  await add(named("Oiled Stair"), { game }, k);
  const forDm = await found(dm), forPlayer = await found(player), hidden = forDm.find(e => e.name === "Oiled Stair"); assert.ok(hidden && hidden.text, JSON.stringify(forDm.map(e => e.name))); assert.ok(forPlayer.some(e => e.name === "Lamplighter" && e.text)); assert.ok(!forPlayer.some(e => ["Oiled Stair", "Secret Key"].includes(e.name)));
  assert.ok([...forDm, ...forPlayer].every(e => e.source !== "srd" && e.collection === undefined), "it is of no installed collection"); assert.ok((await lists(dm)).homebrewPeople.every(p => p.collection === undefined));
  const [, two] = await ask("POST", "/api/games", { campaign: "mounted/diabolic-vtt", name: "Two" }, k), both = [one.dmKey, two.dmKey];
  assert.equal((await add(named("Night Watch"), { game }, both))[1].status, "waiting"); assert.equal((await ask("POST", "/api/games/" + game + "/resume", {}, both))[0], 200);
  const saved = () => JSON.parse(fs.readFileSync(path.join(f.data, "games", game, "state.json"), "utf8")).builderEntries.map(e => e.name); await until("what waited arrives", () => saved().includes("Night Watch"));
  assert.equal(saved().filter(x => /Call/.test(x)).length, 1);
  // (a server without the Workshop reads the rules once before it knows of the game's own things)
  await f.s.stop(); process.env.BUILDERS = "1"; try { await f.s.start(); } finally { delete process.env.BUILDERS; }
  const again = async kind => (await (await f.get("/api/rules-catalog?kind=" + kind)).json()).options.map(e => e.name);
  for (const [kind, name] of [["spell", "Lamp Call"], ["item", "Keeper's Satchel"], ["class", "Lamplighter"], ["feat", "Night Watch"]]) assert.ok((await again(kind)).includes(name), name + " after a restart");
});

test("a campaign of the DM's own gets a copy among its rules; classes, effects, conditions, NPCs and packs go into its homebrew file", async t => {
  const f = await apiFixture(t, { env: { BUILDERS: "1" } }), ask = caller(f), HB = "/api/homebrew-builder/"; let n = 0;
  const [, opened] = await ask("POST", HB + "open", { file: sample() }), [, { things }] = await ask("POST", HB + "bring", opened), named = x => things.find(y => y.name === x);
  const [, camp] = await ask("POST", "/api/library/campaigns", { title: "Mine" }), add = (x, more = {}) => ask("POST", `/api/builder/${x.kind}/${x.id}/add`, { operationId: "operation-" + n++, campaign: camp.ref, ...more });
  const file = () => fs.readFileSync(path.join(f.data, "campaigns", "custom", camp.id, "content", "rules-catalog.json"), "utf8");
  for (const x of ["Lantern Call", "Glimmerfolk", "Everlit Wick", "Night Watch"]) { const r = await add(named(x)); assert.equal(r[0], 200, x + JSON.stringify(r[1])); assert.ok(file().includes(x)); }
  assert.equal((await add(named("Lantern Call")))[0], 200, "the same thing again changes nothing"); await ask("PUT", "/api/builder/spell/" + named("Lantern Call").id, { rev: 1, dmOnly: true });
  assert.deepEqual(code(await add(named("Lantern Call"))), [409, "NAME_TAKEN"]); assert.equal((await add(named("Lantern Call"), { replace: true }))[0], 200); assert.equal(file().split('"Lantern Call"').length, 2);
  // (played, in both kinds of storage: storage/campaign-homebrew.test.js)
  const whole = () => JSON.parse(fs.readFileSync(path.join(f.data, "campaigns", "custom", camp.id, "content", "homebrew.json"), "utf8")).entries.map(e => e.name);
  for (const x of ["Lamplighter", "Steady Light", "Mira Tallow", "Tar-soaked", "Keeper's Satchel"]) { assert.equal((await add(named(x)))[0], 200, x); assert.ok(whole().includes(x) && !file().includes(x), x); }
  assert.ok(whole().includes("Lantern Call"), "the class came with its spell"); assert.ok(!file().includes("Lantern Call") || !whole().includes("Lantern Call"), "which is there once");
});

test("a trap or a poison is a rule in a campaign, and what it does is said in its text", () => {
  const trap = { kind: "trap", id: "pit-abcdef", name: "Loose plank", data: { type: "mechanical", starts: "a step on the plank", save: "dex", dc: 15, effects: [{ kind: "damage", damage: "piercing", dice: "2d6" }], text: "It creaks." } };
  assert.deepEqual(B.forCampaign(trap), { kind: "ability", name: "Loose plank", text: "It creaks.\n\nKind of trap: mechanical\nWhat sets it off: a step on the plank\nSaving throw: dex\nDifficulty: 15\nEffects: 2d6 piercing damage" });
  assert.equal(B.forCampaign({ kind: "lore", id: "tale-abcdef", name: "A tale", data: { text: "Once." } }).text, "Once.");
  assert.match(B.forCampaign({ kind: "magic-item", id: "ring-abcdef", name: "Ring", data: { effects: trap.data.effects } }).text, /^Effects: 2d6 piercing damage$/);
});

test("what was made is there after the server was stopped and started; with the builders switched off nothing answers", async t => {
  const f = await apiFixture(t, { env: { BUILDERS: "1" } }), ask = caller(f), HB = "/api/homebrew-builder/", { head, entries } = (await ask("POST", HB + "open", { file: sample() }))[1];
  const names = (await ask("POST", HB + "bring", { head, entries }))[1].things.map(x => x.name).sort(); await f.s.stop();
  process.env.BUILDERS = "1"; try { await f.s.start(); } finally { delete process.env.BUILDERS; }
  const [, list] = await ask("GET", "/api/builder"); assert.deepEqual(list.things.map(x => x.name).sort(), names);
  const off = await apiFixture(t); assert.deepEqual(code(await caller(off)("GET", HB + "originals/spell")), [404, "BUILDERS_OFF"]);
});

test("a spell made in the form can be read and rolled like one of the free rules, by its text and by the numbers filled in", () => {
  const Rules = require("../engine/rules-catalog.js"), Build = require("../engine/build-sheet.js"), Spells = require("../engine/hero-spells.js"), srd = Object.fromEntries(["spells", "weapons", "armor", "gear", "tools", "packs", "magic-items", "feats", "conditions", "mounts-vehicles"].map(f => [f, require("../catalogs/srd-5.1/" + f + ".json")]));
  const made = (name, data) => B.inGame({ kind: "spell", id: name.toLowerCase().replace(/ /g, "-") + "-abc123", name, data: { level: 1, classes: ["wizard"], castingTime: "1 action", range: "60 feet", ...data } }).option;
  const cat = Rules.createRulesCatalog({ srd, homebrew: { [B.NAMESPACE]: [made("Lantern Burst", { damage: "2d6", damageType: "fire", save: "dex", text: "A lantern bursts.\n\nIt is loud." }), made("Tide Bolt", { text: "Make a ranged spell attack. On a hit it takes 3d8 cold damage." }), made("Spark", { damage: "1d8+2", damageType: "lightning", attack: "ranged", text: "" }), made("Hum", { text: "You hum." })] } });
  assert.deepEqual(cat.warnings, []); assert.equal(cat.list("spell").find(e => e.name === "Hum").text, undefined, "plain lists stay without texts"); assert.equal(cat.list("spell", { text: "own" }).find(e => e.name === "Magic Missile").text, undefined);
  const catalogs = Build.catalogsFor(srd, cat.list("spell", { text: "own" })), of = n => catalogs.spells.find(s => s.name === n);
  assert.deepEqual(of("Lantern Burst").description, ["A lantern bursts.", "It is loud.", "In numbers: Dexterity saving throw, 2d6 fire damage."]); assert.deepEqual(of("Hum").description, ["You hum."]); assert.equal(of("Tide Bolt").description.length, 1, "what the text says is not said twice");
  const build = { version: 1, ruleset: "5e-2014", race: { id: "human" }, baseAbilities: { str: 8, dex: 14, con: 12, int: 16, wis: 10, cha: 10 }, abilityMethod: "standard", advancement: [{ classId: "wizard" }], subclasses: {}, choices: { skills: {}, tools: {}, options: {} }, equipment: [], spells: ["Lantern Burst", "Tide Bolt", "Spark", "Hum"].map(n => ({ id: of(n).id, classId: "wizard", prepared: true })) };
  const d = require("../engine/derive-sheet.js").deriveSheet(build, catalogs), list = Spells.list(d, {}, catalogs), at = n => list.find(s => s.name === n), roll = n => at(n).ways[0].roll;
  assert.deepEqual([roll("Lantern Burst").dice, roll("Lantern Burst").type, at("Lantern Burst").save.abil, at("Lantern Burst").save.dc], ["2d6", "fire", "dex", 13]);
  assert.deepEqual([roll("Tide Bolt").dice, at("Tide Bolt").attack], ["3d8", 5]); assert.deepEqual([roll("Spark").dice, at("Spark").attack], ["1d8+2", 5]); assert.equal(roll("Hum"), undefined);
});
test("ability scores that go up are read with the number first or last, and an NPC's homebrew class is called by its name", () => {
  const read = v => { const out = Page.filled({ kind: "race", id: "new", name: "Lampkin", data: {} }, [], { "/data/abilityBonus": v }); assert.deepEqual(out.wrong, {}); return out.raw.data.abilityBonus; };
  for (const v of ["dex +2, wis +1", "+2 Dexterity, +1 Wisdom", "Dexterity +2, 1 wis"]) assert.deepEqual(read(v), { dex: 2, wis: 1 }, v);
  const who = require("../engine/npc.js").personOf({ name: "Marta", data: { class: "hb-homebrew-builder:class:lamp-keeper-q85sdq", level: 3, ac: 12, hp: 20 } }, "k"); assert.equal(who.sheet.cls, "Lamp keeper 3");
});
