// Run from repository root: node --test app/tests/guided-exploration.test.js
// Guided exploration (engine/guided-exploration.js; server.js "guided exploration"): with no DM the table tells a hero who
// arrives what is noticed, asks what the hero does, and one chosen action makes one roll of its skill.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Guided = require("../engine/guided-exploration.js");
const Fight = require("../client/fight.js");
const { HALL, OTHER, fixture, serve, until } = require("./darkness-kit");
const { actionHeaders, fetchTimed, forgetDM } = require("./server-test-kit");

const FAST = { AUTO_STEP_MS: "100", AUTO_GONE_MS: "300", AUTO_ANSWER_MS: "1200", AUTO_TURN_MS: "1500" };
const A = "hero-00a", B = "hero-00b";
const clue = (label, skills, dc, more) => ({ label, kind: "check", ability: "int", skills: [].concat(skills), dc, trigger: "A hero studies it", success: label + " is understood", failure: "Nothing", ...more });
const EXITS = { version: 1, exits: [{ map: "00 Start", name: "North way", area: [0, 0, 1, 0.15], to: "01 Other" }, { map: "01 Other", name: "South way", area: [0, 0.85, 1, 1], to: "00 Start" }] };

// a table whose DM screen sets the scene and then leaves: only the players' screens stay (as tests/no-dm.test.js)
async function table(t, { files = {}, prepare, state } = {}) {
  const f = await fixture(t, { configuration: null, env: FAST });
  const dir = path.join(path.dirname(f.data), "content", "content");
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, data] of Object.entries({ "map-exits.json": EXITS, ...files })) { fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true }); fs.writeFileSync(path.join(dir, name), JSON.stringify(data)); }
  if (prepare) await prepare(f);
  const saved = await f.saved();
  await f.stop();
  delete saved.guided; delete saved.guidedDue; // the heroes were asked where the DM put them: these tests start with nobody asked yet
  if (state) state(saved);
  fs.writeFileSync(f.file, JSON.stringify(saved));
  forgetDM(f.base);
  await f.start();
  f.one = await f.screen("player", "Player One", A);
  f.two = await f.screen("player", "Player Two", B);
  f.send = async (a, screen) => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", screen.name), body: JSON.stringify({ who: screen.name, role: "player", connection: screen.id, ...a }) });
    return r.status === 200 ? r.json() : { status: r.status };
  };
  f.token = (screen, id) => screen.state().tokens.find(k => k.sheetId === id);
  f.chat = (screen = f.one) => [...screen.hello.state.chat, ...screen.messages.filter(m => m.type === "chat").map(m => m.entry)].map(e => e.text || e.label || "");
  f.rolls = (who, skill) => f.chat().filter(x => x === `${who}: ${skill}`).length;
  f.ask = screen => (screen.state().fightAsk || {}).explore;
  // "What can I do here?" on the hero's own card brings the question up
  f.open = async (screen, id) => { await f.send({ type: "fightDo", targetId: f.token(screen, id).id, key: "trick:explore" }, screen); return until("the question is asked", () => f.ask(screen)); };
  f.pick = async (screen, key) => f.send({ type: "exploreDo", id: f.ask(screen).id, key }, screen);
  // a walk onto a way out: with a friend in the room the hero is first asked how to leave, and goes alone
  f.walk = async (screen, id, x, y) => {
    const out = await f.send({ type: "move", id: f.token(screen, id).id, x, y }, screen);
    if (!/how do you want to leave/.test(out.message || "")) return out;
    const how = await until("the leaver is asked how", () => (screen.state().fightAsk || {}).exit);
    return f.send({ type: "exitAnswer", id: how.id, key: "quiet" }, screen);
  };
  await f.walk(f.one, A, f.token(f.one, A).x, f.token(f.one, A).y);
  return f;
}

test("the number to reach where none is written follows the group's level", () => {
  const rows = { 1: [8, 10, 13], 4: [8, 10, 13], 5: [10, 12, 15], 10: [10, 12, 15], 11: [12, 14, 17], 16: [12, 14, 17], 17: [13, 15, 18], 20: [13, 15, 18] };
  for (const [level, [easy, normal, difficult]] of Object.entries(rows)) {
    assert.deepEqual([Guided.difficulty(level, "easy"), Guided.difficulty(level), Guided.difficulty(level, "difficult")], [easy, normal, difficult], "level " + level);
    assert.deepEqual(Guided.numbers(level).table, { easy, normal, difficult });
  }
  // the campaign's own numbers and words are kept; a number only a creature gives is not a search's
  const nums = Guided.numbers(8);
  assert.equal(Guided.dcOf({ dc: 17 }, nums), 17);
  assert.deepEqual(["easy", "medium", "hard"].map(dc => Guided.dcOf({ dc }, nums)), [12, 14, 18]);
  assert.equal(Guided.dcOf({ dc: "monster" }, nums), null);
});

test("the offer: Look around and Search something always, two that belong to the room, and More actions", () => {
  const ctx = more => ({ room: "R", done: {}, heroId: "h", nums: Guided.numbers(1), used: [], ...more });
  const keys = o => Guided.buttons(o, false).map(b => b.key);
  const bare = Guided.offer([], ctx());
  assert.deepEqual(keys(bare), ["look", "search"]);
  assert.deepEqual(Guided.buttons(bare, false).map(b => [b.label, b.sub]), [["Look around", "I look and listen for danger."], ["Search something", "I look closely for hidden clues."]]);
  // what is there decides the rest
  assert.deepEqual(keys(Guided.offer([], ctx({ social: true }))), ["look", "search", "read"]);
  assert.deepEqual(keys(Guided.offer([], ctx({ unseen: true, tracks: true }))), ["look", "search", "sneak", "tracks"]);
  assert.deepEqual(keys(Guided.offer([clue("Runes", "Arcana", 12)], ctx())), ["look", "search", "magic"]);
  // more than two apply: the ones with most to find first, the rest behind More actions; never more than five buttons
  const rows = [clue("a", "History", 10), clue("b", "History", 10), clue("c", "Religion", 10), clue("d", "Arcana", 10), clue("e", "Nature", 10), clue("f", "Athletics", 10), clue("g", "Medicine", 10, { search: false })];
  const full = Guided.offer(rows, ctx({ social: true, unseen: true, tracks: true }));
  assert.deepEqual(keys(full), ["look", "search", "lore", "magic", "more"]);
  assert.equal(Guided.buttons(full, false).length, Guided.MAX);
  assert.deepEqual(Guided.buttons(full, true).map(b => b.key), ["nature", "sacred", "read", "sneak", "tracks", "skill:Athletics", "back"]);
  assert.ok(!JSON.stringify(full).includes("Medicine"), "a check left to its own object is not a search's");
  // a clue the group has found, or that this hero has tried, no longer counts
  const done = { "R|d": { tried: ["x"], by: "x" }, "R|c": { tried: ["h"] } };
  const later = Guided.offer(rows, ctx({ done }));
  assert.deepEqual(later.main.map(b => [b.key, b.clues]), [["look", 0], ["search", 0], ["lore", 2], ["nature", 1]]);
  assert.ok(!later.more.some(b => b.key === "magic"), "found by the group: not offered again");
  assert.ok(later.more.some(b => b.key === "sacred"), "tried and missed: the room's own answer is still to be had");
  assert.ok(!Guided.offer(rows, ctx({ done, used: ["Religion"] })).more.some(b => b.key === "sacred"));
});

test("one roll settles every clue of its skill, once for each hero, and a success is everybody's", () => {
  const rows = [clue("Low", "Arcana", 8), clue("High", ["Arcana", "Religion"], 18), clue("Other", "History", 5), clue("Puzzle", "Arcana", 1, { search: false }), clue("Riddle", "Arcana", "monster")];
  const ctx = { room: "R", done: {}, heroId: "a", nums: Guided.numbers(1) };
  const first = Guided.settle(rows, "Arcana", 12, ctx);
  assert.deepEqual([first.found.map(c => c.label), first.missed.map(c => c.label)], [["Low"], ["High"]]);
  assert.deepEqual(first.done, { "R|Low": { tried: ["a"], by: "a" }, "R|High": { tried: ["a"] } });
  // the same hero has nothing left with either skill of the clue that was missed; a friend has
  assert.deepEqual(Guided.open(rows, "Religion", { ...ctx, done: first.done }), []);
  const friend = Guided.settle(rows, "Religion", 19, { ...ctx, done: first.done, heroId: "b" });
  assert.deepEqual(friend.found.map(c => c.label), ["High"]);
  assert.deepEqual(friend.done["R|High"], { tried: ["a", "b"], by: "b" });
  assert.deepEqual(Guided.open(rows, "Arcana", { ...ctx, done: friend.done, heroId: "c" }), [], "found: nobody rolls for it again");
  assert.equal(Guided.told({ label: "Lantern note", success: "The lanterns are tied to old magic" }), "You find: lantern note.", "a clue with no words for the players is named, and never reads out the DM's note");
  assert.equal(Guided.told({ label: "Lantern note", ask: "Look at the lantern", success: "DM note" }), "You find something useful.", "one offered by name needs no second name");
  assert.equal(Guided.aloud("Snow falls.\n\nSay what the others see when your hero appears."), "Snow falls.");
  assert.equal(Guided.describe("A cold room. An elf waits. Say what your hero looks like, how they react and what they do."), "A cold room. An elf waits.");
  assert.equal(Guided.told({ say: "You spot a trap. Walk around it.", success: "DM note" }), "You spot a trap. Walk around it.");
});

test("plain words: where something lies, how many, and the first lines of a room", () => {
  const at = { x: 0.5, y: 0.5 };
  assert.equal(Guided.direction(at, { x: 0.5, y: 0.1 }, 30, 30), "to the north");
  assert.equal(Guided.direction(at, { x: 0.9, y: 0.9 }, 30, 30), "to the south-east");
  assert.equal(Guided.direction(at, { x: 0.1, y: 0.5 }, 30, 30), "to the west");
  assert.equal(Guided.direction(at, { x: 0.52, y: 0.5 }, 30, 30), "right beside you");
  assert.equal(Guided.count(["to the north", "to the north", "to the east"]), "2 creatures to the north, 1 to the east");
  assert.equal(Guided.describe("A cold hall. Dust lies thick. A third thing. What do you do?"), "A cold hall. Dust lies thick.");
  assert.equal(Guided.describe("A cold hall. What do you look at first?"), "A cold hall.");
  for (const a of Guided.ACTIONS) { assert.ok(Guided.miss(a.skill) && Guided.again(a.skill, true)); assert.ok(!/missed|hidden here|something is/i.test(Guided.miss(a.skill)), "a miss gives nothing away: " + a.skill); }
});

for (const pack of ["halloween-haunted-mansion", "winter-wonderland"]) {
  test(`${pack}: every room's checks give a sound offer, and every clue a search may settle is behind a button`, () => {
    const dir = path.join(__dirname, "..", "..", "campaigns", pack, "content");
    const rooms = JSON.parse(fs.readFileSync(path.join(dir, "room-checks.json"), "utf8")).rooms, scenes = JSON.parse(fs.readFileSync(path.join(dir, "room-scenes.json"), "utf8")).rooms;
    let clues = 0;
    for (const name of new Set([...Object.keys(rooms), ...Object.keys(scenes)])) {
      const rows = rooms[name] || [];
      for (const level of [1, 8, 20]) for (const here of [{}, { social: true, unseen: true, tracks: true }]) {
        const ctx = { room: name, done: {}, heroId: "h", nums: Guided.numbers(level), used: [], ...here }, o = Guided.offer(rows, ctx), shown = Guided.buttons(o, false), turned = Guided.buttons(o, true);
        assert.deepEqual(shown.slice(0, 2).map(b => b.key), ["look", "search"], name);
        assert.ok(shown.length >= 2 && shown.length <= Guided.MAX, `${name}: ${shown.length} buttons`);
        assert.equal(shown.some(b => b.key === "more"), o.more.length > 0, name);
        for (const b of [...shown, ...turned]) assert.ok(b.key && b.label && typeof b.sub === "string", `${name}: a button with no words`);
        const all = [...o.main, ...o.more];
        assert.equal(new Set(all.map(b => b.key)).size, all.length, name + ": a button twice");
        // every clue a search may settle, with a number to reach, is behind at least one button, and one roll settles it
        for (const c of Guided.clues(rows)) {
          if (Guided.dcOf(c, ctx.nums) === null) continue;
          const ways = Guided.skillsOf(c).filter(s => all.some(b => b.skill === s));
          assert.ok(ways.length, `${name}: "${c.label}" (${Guided.skillsOf(c).join(", ")}) has no button`);
          assert.ok(Guided.settle(rows, ways[0], 30, ctx).found.includes(c), `${name}: "${c.label}" is not settled by a roll`);
          clues++;
        }
      }
      if (typeof (scenes[name] || {}).player === "string") assert.ok(Guided.describe(scenes[name].player).length > 10, name + ": no line to tell");
    }
    assert.ok(clues > 0);
  });
}

test("arriving with no DM: the room's line, what a watchful eye notices, and the question; nothing is rolled", async t => {
  const f = await table(t, { files: {
    "room-scenes.json": { version: 1, rooms: { "01 Other": { player: "A cold cellar of dripping stone. Something scrapes in the dark. A third line. What do you do?", dm: "For the DM only" } } },
    "room-checks.json": { version: 1, rooms: { "01 Other": [clue("Scratches", "Perception", 1, { say: "Claw marks run along the wall" }), clue("Faint draught", "Perception", 40), clue("Runes", "Arcana", 1), clue("Old crest", "History", 1), clue("Heavy lid", "Athletics", 1)] } } },
    prepare: async f => { await f.dm({ type: "add", map: OTHER, url: "", name: "Lurker", kind: "monster", x: 0.5, y: 0.2, hpMax: 40 }); },
    state: s => { const m = s.tokens.find(k => k.name === "Lurker"); Object.assign(m, { hidden: true, ambush: true, stealth: 1 }); } });
  assert.equal(f.ask(f.one), undefined, "nothing is asked of a hero who has not arrived anywhere");
  await f.walk(f.one, A, 0.225, 0.075);
  const ask = await until("the hero is asked", () => f.ask(f.one));
  assert.match(ask.text, /^A cold cellar of dripping stone\. Something scrapes in the dark\. You notice /);
  assert.match(ask.text, /Claw marks run along the wall\./);
  assert.match(ask.text, /What would you like to do\?$/);
  assert.ok(!/third line|For the DM/.test(ask.text));
  assert.deepEqual(ask.options.map(o => o.key), ["look", "search", "magic", "lore", "more", "close"]);
  assert.equal(f.ask(f.two), undefined, "the hero who stayed is asked nothing");
  // the group is told in the log, the creature is shown, and the clue is the whole group's
  await until("the log says what was noticed", () => f.chat().some(x => /^👀 Hero A notices .*Lurker.*Claw marks run along the wall\./.test(x)));
  assert.ok(f.one.state().tokens.some(k => k.name === "Lurker"), "the creature lying in wait is shown");
  assert.ok(!f.chat().some(x => /Faint draught/.test(x)), "what the eye cannot reach is not told");
  assert.equal(["Perception", "Arcana", "History", "Investigation"].reduce((n, s) => n + f.rolls("Hero A", s), 0), 0, "no roll without the player choosing");
  // the pop-up is drawn where every question is, and holds up no story card
  const parts = Fight.askParts(f.one.state(), false, OTHER);
  assert.deepEqual(parts[0].buttons.map(b => [b.does, b.key]).slice(0, 2), [["explore", "look"], ["explore", "search"]]);
  assert.ok(!Fight.waitingOn({ ...f.one.state(), init: {} }, OTHER).length);
  // More actions turns the list; Keep exploring puts it away, and the hero's own card brings it back
  await f.pick(f.one, "more");
  assert.deepEqual((await until("the list is turned", () => (f.ask(f.one).options[0].key !== "look" ? f.ask(f.one) : null))).options.map(o => o.key).slice(-2), ["back", "close"]);
  await f.pick(f.one, "close");
  await until("the question is put away", () => !f.ask(f.one));
  assert.ok(await f.open(f.one, A));
});

test("one action is one roll; each hero tries once; a success is shared; coming back changes nothing", async t => {
  const f = await table(t, { files: { "room-checks.json": { version: 1, rooms: { "00 Start": [clue("Glowing runes", "Arcana", 1, { say: "The runes are a ward" }), clue("Humming stone", ["Arcana", "Religion"], 1), clue("Lost name", "History", 99), clue("Trapdoor", "Athletics", 1, { search: false })] } } },
    prepare: async f => { await f.move("Hero B", 0.775, 0.3); } });
  const ask = await f.open(f.one, A);
  assert.deepEqual(ask.options.map(o => o.key), ["look", "search", "magic", "lore", "more", "close"]);
  const magic = await f.pick(f.one, "magic");
  // what was found comes as cards in the middle of the screen, one find to a card; the list only says how the roll went
  assert.deepEqual([magic.found, magic.message], [2, undefined]);
  const cards = await until("both finds are cards", () => { const c = (f.one.state().granted || []).filter(g => g.kind === "said" && /^You rolled \d+ for Arcana\. Success!$/.test(g.name)); return c.length === 2 ? c : null; });
  assert.deepEqual(cards.map(g => g.words).sort(), ["The runes are a ward.", "You find: humming stone."]);
  await until("both clues are in the log", () => f.chat().filter(x => /^🔎 Hero A finds out: /.test(x)).length === 2);
  assert.equal(f.rolls("Hero A", "Arcana"), 1, "one roll for both clues");
  assert.ok(!f.chat().some(x => /Trapdoor/.test(x)), "a check left to its own object is not rolled");
  assert.match((await until("the answer is on the screen", () => (/next\?$/.test(f.ask(f.one).text) ? f.ask(f.one) : null))).text, /^You rolled \d+ for Arcana\. Success! What would you like to do next\?$/);
  // found: nobody is offered it again, the friend neither
  assert.ok(!f.ask(f.one).options.some(o => o.key === "magic" || o.key === "sacred"));
  assert.ok(!(await f.open(f.two, B)).options.some(o => o.key === "magic"));
  // a miss: this hero does not roll again, a friend in the room may
  const miss = await f.pick(f.one, "lore");
  assert.match(miss.message, /^You rolled \d+ for History\. You cannot remember anything about this place\. A friend can still try\.$/);
  const card = await f.send({ type: "fightCard", targetId: f.token(f.one, A).id }, f.one);
  assert.ok(!card.card.choices.some(c => c.key === "trick:search:History"), "tried: not offered again");
  assert.equal((await f.send({ type: "fightDo", targetId: f.token(f.one, A).id, key: "trick:search:History" }, f.one)).message, "You cannot do that now.");
  await until("the one roll is in the log", () => f.rolls("Hero A", "History") === 1);
  await f.pick(f.two, "lore");
  await until("the friend has a try of their own", () => f.rolls("Hero B", "History") === 1);
  // leaving and coming back: what was tried stays tried, what was found stays found
  await f.walk(f.one, A, 0.225, 0.075);
  await until("the hero is in the other room", () => f.one.state().sheets.find(s => s.id === A).room === OTHER);
  await f.walk(f.one, A, 0.5, 0.95);
  await until("the hero is back", () => f.one.state().sheets.find(s => s.id === A).room === HALL);
  const back = await until("the hero is asked again", () => f.ask(f.one));
  assert.match(back.text, /^You are back in /);
  assert.deepEqual(back.options.map(o => o.key), ["look", "search", "sneak", "close"]);
  assert.equal(f.rolls("Hero A", "History") + f.rolls("Hero A", "Arcana"), 2);
});

test("with nothing written, a roll is answered from what the game knows, and a second press is no second roll", async t => {
  const f = await table(t, { files: { "room-scenes.json": { version: 1, rooms: { "00 Start": { player: "An empty yard under the open sky.", ground: "outdoors" } } } } });
  assert.match((await f.open(f.one, A)).text, /^An empty yard under the open sky\. What would you like to do\?$/);
  const level = f.one.state().sheets.find(s => s.id === A).level, need = Guided.difficulty(level);
  const rolled = m => Number(/^You rolled (\d+) for /.exec(m)[1]);
  const search = (await f.pick(f.one, "search")).message;
  assert.equal(search, `You rolled ${rolled(search)} for Investigation. ` + (rolled(search) >= need ? "You search carefully but find nothing hidden." : "You search carefully but find nothing this time. A friend can still try."));
  const look = (await f.pick(f.one, "look")).message;
  assert.equal(look, `You rolled ${rolled(look)} for Perception. ` + (rolled(look) >= need ? "You look and listen carefully. You see no creatures and no traps." : "You don't notice anything. A friend can still try."));
  // again: Search something rolls nothing; Look around may always be tried against whatever hides, and says nothing new
  assert.match((await f.pick(f.one, "search")).message, /^You have already searched here\.( A friend can still try\.)?$/);
  await new Promise(r => setTimeout(r, 200));
  assert.equal(f.rolls("Hero A", "Investigation"), 1);
  assert.match((await f.pick(f.one, "look")).message, /^You rolled \d+ for Perception\. You look around again but notice nothing new\.$/);
  // nothing here is offered that the room does not have
  assert.deepEqual(f.ask(f.one).options.map(o => o.key), ["look", "search", "sneak", "tracks", "close"]);
  // open ground: tracks may be looked for, and with no creature about there are none
  const tracks = (await f.pick(f.one, "tracks")).message;
  assert.equal(tracks, `You rolled ${rolled(tracks)} for Survival. ` + (rolled(tracks) >= need ? "You find no fresh tracks here." : "You cannot make out any tracks. A friend can still try."));
  await until("an action used up is not offered again", () => !f.ask(f.one).options.some(o => o.key === "tracks"));
});

test("with a DM who runs the table by hand (the switch off) nothing changes: no question, the DM's searches, and no clue is rolled by the table", async t => {
  const f = await table(t, { files: { "room-checks.json": { version: 1, rooms: { "00 Start": [clue("Glowing runes", "Perception", 1), clue("Old crest", "History", 1)], "01 Other": [clue("Scratches", "Perception", 1)] } } } });
  const dm = await f.screen("dm", "Test DM");
  await f.dm({ type: "autoFight", on: false }); // "Monsters and fights come by themselves" unticked: the players are asked nothing by the table
  await f.dm({ type: "move", id: f.token(f.one, B).id, x: 0.775, y: 0.3 }); // the DM is at work
  const own = f.token(f.one, A), card = (await f.send({ type: "fightCard", targetId: own.id }, f.one)).card;
  assert.deepEqual(card.choices.filter(c => /^trick:(search|explore)/.test(c.key)).map(c => [c.key, c.label]), [["trick:search:Perception", "Search (Perception)"], ["trick:search:Investigation", "Search (Investigation)"], ["trick:search:Survival", "Search (Survival)"]]);
  const out = await f.send({ type: "fightDo", targetId: own.id, key: "trick:search:Perception" }, f.one);
  assert.equal(out.message, "You don't notice anything.");
  await until("the DM is asked what is found", () => (dm.state().dmAsks || []).some(x => /Hero A searches \(Perception \d+\)\. Say what they find\./.test(x.text)));
  assert.ok(!f.chat().some(x => /Glowing runes|finds out|notices/.test(x)));
  // a hero the DM's table walks on is told and asked nothing
  await f.dm({ type: "room", id: A, url: OTHER });
  await until("the hero is in the other room", () => f.one.state().sheets.find(s => s.id === A).room === OTHER);
  await new Promise(r => setTimeout(r, 300));
  assert.equal(f.ask(f.one), undefined);
  assert.ok(!f.chat().some(x => /Scratches|notices/.test(x)));
  assert.equal((await f.send({ type: "exploreDo", id: "x", key: "look" }, f.one)).message, "That moment has passed.");
});

// A game on a shipped pack: the DM puts one hero in a room and goes home; the table then welcomes the hero there (as it does
// a hero who walks in or is sent in with no DM: state.guidedDue).
async function shipped(t, packName, room) {
  const pack = path.join(__dirname, "..", "..", "campaigns", packName);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-guided-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const f = await serve(t, { root, data, content: pack, env: FAST });
  const dm = await f.screen("dm", "Test DM");
  await f.dm({ type: "sheet", owner: "Player One", sheet: { id: A, name: "Hero A", cls: "Fighter", level: 1, hp: 300, hpMax: 300, ac: 25, speed: 30, abil: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 10 } } });
  await f.dm({ type: "room", id: A, url: dm.hello.catalog.maps.find(m => m.name === room).url });
  await f.sync(dm);
  await new Promise(r => setTimeout(r, 500));
  await f.stop();
  const file = path.join(data, "state.json"), saved = JSON.parse(fs.readFileSync(file, "utf8"));
  delete saved.guided; saved.guidedDue = [A]; // (asked once already where the DM put the hero: the test follows one question, the table's)
  fs.writeFileSync(file, JSON.stringify(saved));
  forgetDM(f.base);
  await f.start();
  f.one = await f.screen("player", "Player One", A);
  f.send = async a => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: f.one.id, ...a }) });
    return r.status === 200 ? r.json() : { status: r.status };
  };
  const own = f.one.state().tokens.find(k => k.sheetId === A);
  await f.send({ type: "move", id: own.id, x: own.x, y: own.y });
  f.ask = () => (f.one.state().fightAsk || {}).explore;
  f.entries = () => [...f.one.hello.state.chat, ...f.one.messages.filter(m => m.type === "chat").map(m => m.entry)];
  f.rows = JSON.parse(fs.readFileSync(path.join(pack, "content", "room-checks.json"), "utf8")).rooms[room] || [];
  return f;
}
const rolledIn = m => Number(/^You rolled (\d+) for /.exec(m)[1]);

test("Winter Wonderland, the village: the room's own line, its own clues behind plain actions, one roll for the magic", async t => {
  const f = await shipped(t, "winter-wonderland", "01 Winter Wonderland Village");
  const ask = await until("the hero is asked", () => f.ask());
  assert.match(ask.text, /^Winter Wonderland lies under untouched snow\. A ring road and five straight roads in the shape of a star join five great landmarks around the Sanctum at the centre\. /);
  assert.match(ask.text, /What would you like to do\?$/);
  // the village's clues: most for Arcana, one for Survival; the rest of what applies is behind More actions
  // (where the campaign names a roll for the players, those come first, and fewer of the plain actions are listed)
  const plain = ["Look around", "Search something", "Check for magic", "Look for tracks", "More actions"], own = ask.options.filter(o => o.key.startsWith("named:"));
  assert.ok(own.length <= 3 && own.every(o => /^Roll \w[\w ]* [+-]\d+$/.test(o.sub)));
  assert.deepEqual(ask.options.filter(o => !own.includes(o)).map(o => o.label), [...plain.slice(0, own.length ? Math.max(2, 5 - own.length) : 5), "Keep exploring"]);
  const did = await f.send({ type: "exploreDo", id: ask.id, key: "magic" }), out = did.message || (await until("the finds are cards", () => (f.one.state().granted || []).filter(g => g.kind === "said" && /^You rolled/.test(g.name)).map(g => g.name + " " + g.words).join(" "))), total = rolledIn(out);
  // each clue keeps the number the campaign wrote: one roll, and every one it reaches is told
  const magic = f.rows.filter(c => c.kind === "check" && c.search !== false && c.skills.includes("Arcana"));
  assert.ok(magic.length >= 2 && magic.every(c => Number.isInteger(c.dc)));
  // told in the players' words ("say"); a clue with none says only that something was found, never the DM's note
  const said = c => Guided.told(c), found = magic.filter(c => total >= c.dc);
  for (const c of magic.filter(c => c.say)) assert.equal(out.includes(c.say), total >= c.dc, `${c.label} (${c.dc}) with ${total}: ${out}`);
  for (const c of magic.filter(c => !c.say)) assert.ok(!out.includes(c.success), out);
  if (!magic.some(c => total >= c.dc)) assert.equal(out, `You rolled ${total} for Arcana. You are not sure whether magic is at work here.`);
  await until("the roll is in the log", () => f.entries().filter(e => e.roll && e.label === "Hero A: Arcana").length === 1);
  assert.equal(f.entries().filter(e => /finds out: /.test(e.text || "")).length, new Set(found.map(said)).size);
});

test("Halloween, the Werewolf Hunting Grounds: the room's own line, and its checks kept with their own difficulty", async t => {
  const f = await shipped(t, "halloween-haunted-mansion", "03 Werewolf Hunting Grounds");
  const ask = await until("the hero is asked", () => f.ask());
  assert.match(ask.text, /^A moonlit clearing surrounds a wooden hunting lodge\. Old lanterns clatter in the trees, and something is breathing nearby\. /);
  assert.deepEqual(ask.options.slice(0, 2).map(o => o.label), ["Look around", "Search something"]);
  assert.ok(ask.options.some(o => o.key === "more") && ask.options.length <= 6);
  // the bear traps are hard to spot (the campaign's word: 14 at level 1): a look that reaches it is told the campaign's own words
  const did = await f.send({ type: "exploreDo", id: ask.id, key: "look" }), out = did.message || (await until("the find is a card", () => (f.one.state().granted || []).filter(g => g.kind === "said" && /^You rolled/.test(g.name)).map(g => g.name + " " + g.words).join(" "))), total = rolledIn(out);
  const trap = f.rows.find(c => c.label === "Bear trap detection");
  assert.equal(trap.dc, "hard");
  assert.equal(out.includes(trap.say), total >= 14, out);
  if (total < 14) assert.equal(out, `You rolled ${total} for Perception. You don't notice anything.`);
  // behind More actions: the strength it takes to free the Essence, a check the room wrote with no skill
  await f.send({ type: "exploreDo", id: ask.id, key: "more" });
  const more = await until("the list is turned", () => (f.ask().options.some(o => o.key === "back") ? f.ask() : null));
  assert.ok(more.options.some(o => o.label === "Use your strength"));
});

test("arriving: a trap the map marks and a hidden thing are noticed, told with their direction, and neither is sprung or taken", async t => {
  const f = await table(t, { files: {
    "map-configs/01-other.json": { version: 1, map: OTHER, vision: { ambient: "bright", walls: [], doors: [], windows: [], lights: [] }, doorIds: [], lightIds: [],
      terrain: [{ points: [{ x: 0.45, y: 0.2 }, { x: 0.55, y: 0.2 }, { x: 0.55, y: 0.3 }, { x: 0.45, y: 0.3 }], label: "Bear trap", difficultTerrain: false, obscured: false, hazard: true },
        { points: [{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.1 }, { x: 0.2, y: 0.2 }], label: "Soft ground", difficultTerrain: true, obscured: false, hazard: false }] },
    "map-things.json": { version: 1, maps: { "01 Other": [{ picture: "Artwork/well.png", col: 18, row: 10, hidden: true, find: { dc: 1 } }, { picture: "Artwork/deep.png", col: 12, row: 10, hidden: true, find: { dc: 40 } }] } } },
    prepare: async f => {
      const content = path.join(path.dirname(f.data), "content");
      fs.mkdirSync(path.join(content, "content", "map-configs"), { recursive: true }); fs.mkdirSync(path.join(content, "Artwork"), { recursive: true });
      for (const name of ["well", "deep"]) fs.copyFileSync(path.join(content, "Lairs", "images", "00 Start map.png"), path.join(content, "Artwork", name + ".png"));
    } });
  await f.walk(f.one, A, 0.225, 0.075);
  const ask = await until("the hero is asked", () => f.ask(f.one));
  const line = await until("the log says what was noticed", () => f.chat().find(x => /^👀 Hero A notices /.test(x)));
  assert.match(line, /a trap to the north: Bear trap/);
  assert.match(line, /something (to the [a-z-]+|right beside you): well/);
  assert.ok(!/deep|Soft ground/.test(line), "what the eye cannot reach, and plain ground, are not told");
  assert.match(ask.text, /You notice .*a trap to the north: Bear trap/);
  assert.ok(!f.chat().some(x => /steps into a hazard|finds well|takes/.test(x)), "noticing springs nothing and takes nothing");
  assert.equal(f.rolls("Hero A", "Perception"), 0);
  // told once: walking on does not say it again
  const own = f.token(f.one, A);
  await f.walk(f.one, A, own.x + 0.05, own.y);
  await new Promise(r => setTimeout(r, 300));
  assert.equal(f.chat().filter(x => /^👀 Hero A notices /.test(x)).length, 1);
});
