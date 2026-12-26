// Run from repository root: node --test app/tests/map-pins-server.test.js
// Map pins on a running server: the DM's four actions, what each screen is sent of the pins (the DM all, a player only the
// shown ones on squares its hero has seen), and that they are saved with the game.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { DM, HALL, OTHER, envelope, until, fixture } = require("./darkness-kit.js");

const ONE = "hero-00a";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const tiny = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGOsMDrBwMDAxMDAwMDAAAARMgF27jm9cAAAAABJRU5ErkJggg==", "base64"); // a whole 2 x 2 PNG
// The hall of darkness-kit.js: bright, a wall with a closed door down the middle. Hero A stands in the left half and sees
// all of it and nothing of the right half; Hero B the other way round.
const LEFT = { x: 0.125, y: 0.125 }, RIGHT = { x: 0.875, y: 0.875 };
const pin = (at, title, more) => ({ ...at, title, note: "", shown: true, ...more });
const pinsOf = (screen, map = HALL) => (screen.state().pins || {})[map] || [];
const titles = (screen, map = HALL) => pinsOf(screen, map).map(p => p.title).sort();
const told = p => ({ id: p.id, x: p.x, y: p.y, title: p.title, note: p.note }); // all a player is sent of a pin
// the DM adds a pin; answers with the pin as the DM's screen then has it
async function add(f, p, map = HALL) {
  assert.deepEqual(await f.action({ type: "pinAdd", map, ...p }), [204, ""], p.title);
  await f.sync(f.watcher);
  return pinsOf(f.watcher, map).at(-1);
}
const refused = (r, text) => assert.deepEqual(r, [400, text]);

const DM_REFUSED = [403, JSON.stringify({ error: { code: "DM_REQUIRED", message: "Only the DM can do that." } })]; // a DM action from a player

test("a pin that is not shown never reaches a player's screen in any form", async t => {
  for (const options of [{}, { enabled: false }]) {
    const f = await fixture(t, options);
    const { one, two, table } = await f.players();
    // right beside Hero A, then changed, then moved beside Hero B; another on the room nobody is in
    const secret = await add(f, { x: 0.225, y: 0.475, title: "SECRET-TITLE-7f3", note: "SECRET-NOTE-9k1", shown: false });
    assert.match(secret.id, UUID);
    const far = await add(f, { x: 0.5, y: 0.5, title: "SECRET-FAR-TITLE", note: "SECRET-FAR-NOTE", shown: false }, OTHER);
    assert.deepEqual(await f.action({ type: "pinUpdate", map: HALL, id: secret.id, changes: { note: "SECRET-NOTE-2nd", title: "SECRET-TITLE-2nd" } }), [204, ""]);
    assert.deepEqual(await f.action({ type: "pinMove", map: HALL, id: secret.id, x: 0.775, y: 0.475 }), [204, ""]);
    await f.move("Hero A", 0.225, 0.475); await f.move("Hero B", 0.775, 0.475); // standing on it changes nothing
    // a player asking for it by its id is answered with nothing
    const answers = [];
    for (const a of [{ type: "pinUpdate", map: HALL, id: secret.id, changes: { shown: true } }, { type: "pinMove", map: HALL, id: secret.id, x: 0.1, y: 0.1 }, { type: "pinRemove", map: HALL, id: secret.id }])
      answers.push(await f.action(a, "Player One", "player"));
    assert.deepEqual(answers, [DM_REFUSED, DM_REFUSED, DM_REFUSED]); // the same refusal whether the pin exists or not
    // screens that connect now are told no more than those that were there all along
    const late = [await f.screen("player", "Player One", ONE), await f.screen("player", "Player Two", "hero-00b"), await f.screen("player", "Table"), await f.screen("player", "A Stranger")];
    await f.sync(one, two, table, ...late, f.watcher);
    assert.deepEqual(pinsOf(f.watcher), [{ id: secret.id, x: 0.775, y: 0.475, title: "SECRET-TITLE-2nd", note: "SECRET-NOTE-2nd", shown: false }], "the DM has it, whole");
    for (const s of [one, two, table, ...late]) {
      for (const word of [secret.id, far.id, "SECRET-", '"pins"', '"shown"']) assert.equal(s.raw.includes(word), false, s.name + " was sent " + word);
      assert.equal("pins" in s.state(), false);
    }
    assert.equal("sight" in one.state(), options.enabled !== false, "with vision on and with it off");
    await f.stop();
  }
});

test("a shown pin is sent once the hero sees its square, and stays after the hero has left", async t => {
  const f = await fixture(t);
  const { one, two, table } = await f.players();
  const right = await add(f, pin(RIGHT, "Right-hand pin", { note: "Behind the wall" }));
  await f.sync(one, two, table);
  assert.deepEqual(pinsOf(two), [told(right)], "Hero B sees that square: id, place, title and note, nothing else");
  assert.deepEqual(Object.keys(two.state().pins), [HALL]);
  assert.deepEqual(pinsOf(table), [told(right)], "a screen with no hero has what the heroes see between them");
  assert.equal("pins" in one.state(), false, "Hero A has not seen it");
  for (const word of [right.id, "Right-hand pin", "Behind the wall", '"pins"']) assert.equal(one.raw.includes(word), false, "Player One was sent " + word);
  // one on each side: each hero its own, the table both, the DM both with the shown flag
  const left = await add(f, pin(LEFT, "Left-hand pin"));
  await f.sync(one, two, table);
  assert.deepEqual([titles(one), titles(two), titles(table)], [["Left-hand pin"], ["Right-hand pin"], ["Left-hand pin", "Right-hand pin"]]);
  assert.deepEqual(pinsOf(f.watcher), [right, left]);
  assert.deepEqual(pinsOf(f.watcher).map(p => p.shown), [true, true]);
  // Hero A walks round to the right-hand half and sees the pin
  await f.move("Hero A", 0.775, 0.825);
  await until("Hero A is sent the pin", () => titles(one).length === 2);
  assert.deepEqual(pinsOf(one).find(p => p.id === right.id), told(right));
  // and back: the square is no longer seen, but it was explored
  await f.move("Hero A", 0.225, 0.525);
  await f.sync(one, two);
  assert.deepEqual(one.state().sight.see.length, 1);
  assert.deepEqual(titles(one), ["Left-hand pin", "Right-hand pin"], "kept after leaving");
  assert.deepEqual(titles(two), ["Right-hand pin"], "Hero B never saw the left half");
  const again = await f.screen("player", "Player One", ONE);
  assert.deepEqual(titles(again), ["Left-hand pin", "Right-hand pin"], "a screen that connects later has it from the start");
  // the DM hides it again: it is gone from every player's screen, not sent as hidden
  assert.deepEqual(await f.action({ type: "pinUpdate", map: HALL, id: right.id, changes: { shown: false } }), [204, ""]);
  await f.sync(one, two, table);
  assert.deepEqual([titles(one), titles(two), titles(table)], [["Left-hand pin"], [], ["Left-hand pin"]]);
  assert.equal("pins" in two.state(), false, "nothing left for Player Two: not even an empty list");
  // what the heroes explored is forgotten: the pin Hero A does not see now is withheld again
  assert.deepEqual(await f.action({ type: "pinUpdate", map: HALL, id: right.id, changes: { shown: true } }), [204, ""]);
  await f.sync(one);
  assert.deepEqual(titles(one), ["Left-hand pin", "Right-hand pin"]);
  await f.dm({ type: "forgetExploration", map: HALL });
  await f.sync(one, two);
  assert.deepEqual([titles(one), titles(two)], [["Left-hand pin"], ["Right-hand pin"]]);
});

test("an area the DM hides by hand withholds its pins, and one the DM reveals shows them", async t => {
  const f = await fixture(t);
  const { one, two, table } = await f.players();
  await add(f, pin(LEFT, "Left-hand pin")); await add(f, pin(RIGHT, "Right-hand pin"));
  await f.sync(one, two, table);
  assert.deepEqual([titles(one), titles(two), titles(table)], [["Left-hand pin"], ["Right-hand pin"], ["Left-hand pin", "Right-hand pin"]]);
  const area = (kind, at) => f.dm({ type: "revealAreaAdd", map: HALL, patch: { kind, rect: { x: at.x - 0.075, y: at.y - 0.075, w: 0.15, h: 0.15 } } });
  // hidden: the square Hero A sees and has explored is dark for every player, and so the pin on it is gone
  await area("hide", LEFT);
  await f.sync(one, two, table);
  assert.deepEqual([titles(one), titles(two), titles(table)], [[], ["Right-hand pin"], ["Right-hand pin"]]);
  assert.equal("pins" in one.state(), false);
  // revealed: Hero A never saw the right-hand half, but is shown that area as explored
  await area("reveal", RIGHT);
  await f.sync(one, two, table);
  assert.deepEqual([titles(one), titles(two), titles(table)], [["Right-hand pin"], ["Right-hand pin"], ["Right-hand pin"]]);
  // the areas taken away again: back to what each hero has seen
  await f.dm({ type: "revealAreasClear", map: HALL });
  await f.sync(one, two, table);
  assert.deepEqual([titles(one), titles(two), titles(table)], [["Left-hand pin"], ["Right-hand pin"], ["Left-hand pin", "Right-hand pin"]]);
  assert.equal(pinsOf(f.watcher).length, 2, "the DM has both throughout");
});

test("a player is sent the pins of the room their hero is in only; where vision is off, every shown pin", async t => {
  const f = await fixture(t);
  const { one, two, table } = await f.players();
  const here = await add(f, pin(LEFT, "Hall pin"));
  const there = await add(f, pin(RIGHT, "Other room pin"), OTHER);
  const hidden = await add(f, pin(LEFT, "Other room, DM only", { shown: false }), OTHER);
  await f.sync(one, two, table);
  assert.deepEqual(f.watcher.state().pins, { [HALL]: [here], [OTHER]: [there, hidden] }, "the DM has every map's pins");
  assert.deepEqual(one.state().pins, { [HALL]: [told(here)] });
  for (const s of [one, two, table]) assert.equal(s.raw.includes("Other room"), false, s.name);
  // Hero A is sent to the other room, where vision is not set up
  await f.dm({ type: "room", id: ONE, url: OTHER });
  await until("Player One is in the other room", () => titles(one, OTHER).length === 1);
  assert.deepEqual(one.state().pins, { [OTHER]: [told(there)] }, "the shown pin of that room, and no longer the hall's");
  assert.equal("sight" in one.state(), false);
  await f.sync(two, table);
  assert.equal("pins" in two.state(), false);
  assert.deepEqual(table.state().pins, { [HALL]: [told(here)] }, "the table is where the party is");
  for (const s of [one, two, table]) assert.equal(s.raw.includes("DM only") || s.raw.includes(hidden.id), false, s.name);
});

test("with vision off for the map every shown pin is sent to every player", async t => {
  const f = await fixture(t, { enabled: false });
  const { one, two, table } = await f.players();
  const a = await add(f, pin(LEFT, "Left-hand pin")), b = await add(f, pin(RIGHT, "Right-hand pin"));
  await add(f, pin({ x: 0.5, y: 0.5 }, "Not shown", { shown: false }));
  await f.sync(one, two, table);
  for (const s of [one, two, table]) assert.deepEqual(s.state().pins, { [HALL]: [told(a), told(b)] }, s.name);
  assert.equal(pinsOf(f.watcher).length, 3);
  // switched on: each hero is back to what it has seen
  await f.config({ type: "toggle", url: HALL, enabled: true });
  await until("vision is on", () => "sight" in one.state() && titles(one).length === 1);
  await f.sync(one, two, table);
  assert.deepEqual([titles(one), titles(two), titles(table)], [["Left-hand pin"], ["Right-hand pin"], ["Left-hand pin", "Right-hand pin"]]);
});

test("where vision is on but cannot be worked out, players are sent no pins", async t => {
  const f = await fixture(t, { enabled: false });
  const one = await f.screen("player", "Player One", ONE);
  await add(f, pin(LEFT, "Left-hand pin"));
  await f.config({ type: "toggle", url: HALL, enabled: true });
  await f.sync(one);
  assert.deepEqual(titles(one), ["Left-hand pin"]);
  fs.writeFileSync(f.configFile(HALL), "{ not a configuration");
  await f.move("Hero A", 0.225, 0.475);
  await f.sync(one);
  assert.equal("pins" in one.state(), false, "failed closed");
  assert.equal(pinsOf(f.watcher).length, 1);
});

test("only the DM adds, changes, moves and removes pins", async t => {
  const f = await fixture(t);
  const { one } = await f.players();
  const kept = await add(f, pin(LEFT, "Kept"));
  const before = JSON.stringify(f.watcher.state().pins);
  const actions = [{ type: "pinAdd", map: HALL, ...pin(RIGHT, "A player's pin") }, { type: "pinUpdate", map: HALL, id: kept.id, changes: { title: "Changed" } },
    { type: "pinMove", map: HALL, id: kept.id, x: 0.9, y: 0.9 }, { type: "pinRemove", map: HALL, id: kept.id }];
  for (const a of actions) for (const [who, role] of [["Player One", "player"], ["Table", "player"], ["Test DM", "dungeon master"]])
    assert.deepEqual(await f.action({ ...a, role }, who, role), DM_REFUSED, a.type + " as " + role + ": answered as every other DM action a player sends");
  await f.sync(f.watcher, one);
  assert.equal(JSON.stringify(f.watcher.state().pins), before, "nothing was changed");
  assert.equal(JSON.stringify((await f.saved()).pins), before);
  assert.equal(one.raw.includes("A player's pin"), false);
  // the DM's own: each of the four does what it says
  assert.deepEqual(await f.action(actions[1]), [204, ""]); assert.deepEqual(await f.action(actions[2]), [204, ""]);
  await f.sync(f.watcher);
  assert.deepEqual(pinsOf(f.watcher), [{ ...kept, title: "Changed", x: 0.9, y: 0.9 }]);
  assert.deepEqual(await f.action(actions[3]), [204, ""]);
  await f.sync(f.watcher, one);
  assert.equal("pins" in f.watcher.state(), false, "the last pin removed: nothing is sent of pins, to the DM either");
  assert.equal("pins" in await f.saved(), false, "and nothing is saved of them");
});

test("what a pin may hold is checked, and a refusal is a sentence", async t => {
  const f = await fixture(t);
  const TITLE = "A pin needs a title of 1 to 60 characters.", NOTE = "A pin's note can be 2000 characters long at most.", PLACE = "A pin has to be on the map picture.",
    GONE = "That pin is no longer on this map.", OTHERWISE = "That pin could not be saved as it was sent.";
  const first = await add(f, { ...pin(LEFT, "é".repeat(60), { note: "n".repeat(2000) }), id: "chosen-by-the-sender" });
  assert.match(first.id, UUID, "the id is the server's own");
  const send = (more, type = "pinAdd") => f.action({ type, map: HALL, ...(type === "pinAdd" ? pin(RIGHT, "Fine") : { id: first.id }), ...more });
  for (const title of ["", "   ", "x".repeat(61), 7, null, undefined, ["a"]]) refused(await send({ title }), TITLE);
  for (const note of ["n".repeat(2001), 7, null, undefined]) refused(await send({ note }), NOTE);
  for (const [x, y] of [[-0.01, 0.5], [0.5, 1.01], ["0.5", 0.5], [null, 0.5], [0.5, undefined]]) { refused(await send({ x, y }), PLACE); refused(await send({ x, y }, "pinMove"), PLACE); }
  refused(await send({ title: "bell\x07" }), "A pin's title and note cannot hold control characters.");
  for (const shown of ["yes", 1, null, undefined]) refused(await send({ shown }), OTHERWISE);
  for (const changes of [{ id: "another" }, { colour: "red" }, null, "title", ["title"]]) refused(await send({ changes }, "pinUpdate"), OTHERWISE);
  refused(await send({ changes: { title: "" } }, "pinUpdate"), TITLE);
  for (const id of ["no-such-pin", "", 7, null, undefined, "__proto__"]) for (const type of ["pinUpdate", "pinMove", "pinRemove"]) refused(await send({ id, changes: {}, x: 0.5, y: 0.5 }, type), GONE);
  for (const map of ["/content/Lairs/images/No%20such%20map.png", "", null, undefined, "__proto__", 7]) for (const type of ["pinAdd", "pinUpdate", "pinMove", "pinRemove"])
    refused(await send({ map }, type), "That map is no longer in the game.");
  await f.sync(f.watcher);
  assert.deepEqual(f.watcher.state().pins, { [HALL]: [first] }, "nothing that was refused changed anything");
  // 100 pins on a map, and no more; another map has its own 100
  for (let i = 1; i < 100; i++) assert.deepEqual(await send({ title: "Pin " + i }), [204, ""]);
  refused(await send({ title: "One too many" }), "A map holds 100 pins at most. Delete one that is no longer needed first.");
  assert.deepEqual(await send({ map: OTHER, title: "Elsewhere" }), [204, ""]);
  await f.sync(f.watcher);
  assert.deepEqual([pinsOf(f.watcher).length, pinsOf(f.watcher, OTHER).length], [100, 1]);
  assert.equal(new Set(pinsOf(f.watcher).map(p => p.id)).size, 100);
  assert.deepEqual(await send({}, "pinRemove"), [204, ""]);
  assert.deepEqual(await send({ title: "Room again" }), [204, ""]);
});

test("a title and a note with markup in them are kept and sent exactly as typed", async t => {
  const f = await fixture(t, { enabled: false });
  const one = await f.screen("player", "Player One", ONE);
  const title = `<b onclick="x()">Bold</b> & 'co' "quoted"`, note = "<script>alert(1)</script>\n<img src=x onerror=alert(2)>\t&amp; &lt; \u{1F5DD}️ ${7*7} </textarea>";
  const made = await add(f, pin(LEFT, title, { note }));
  await f.sync(one);
  assert.deepEqual([made.title, made.note], [title, note], "the DM");
  assert.deepEqual(pinsOf(one), [{ id: made.id, ...LEFT, title, note }], "a player");
  assert.deepEqual((await f.saved()).pins[HALL], [made], "the saved game");
});

test("pins are saved with the game and are there again after a restart", async t => {
  const f = await fixture(t);
  const shown = await add(f, pin(LEFT, "Shown", { note: "Two\nlines" })), hidden = await add(f, pin(LEFT, "Hidden", { shown: false })), other = await add(f, pin(RIGHT, "Other room"), OTHER);
  assert.deepEqual((await f.saved()).pins, { [HALL]: [shown, hidden], [OTHER]: [other] });
  await f.restart();
  const one = await f.screen("player", "Player One", ONE);
  assert.deepEqual(f.watcher.state().pins, { [HALL]: [shown, hidden], [OTHER]: [other] });
  assert.deepEqual(one.state().pins, { [HALL]: [told(shown)] }, "the first view after the start");
  assert.equal(one.raw.includes(hidden.id), false);
  assert.deepEqual(await f.action({ type: "pinRemove", map: HALL, id: hidden.id }), [204, ""]);
  assert.deepEqual((await f.saved()).pins, { [HALL]: [shown], [OTHER]: [other] });
  // a new night keeps the DM's pins, like the walls and the grid
  await f.dm({ type: "campaignReset" });
  await f.sync(f.watcher);
  assert.deepEqual(f.watcher.state().pins, { [HALL]: [shown], [OTHER]: [other] });
});

test("the pins of an uploaded map go with the map when it is deleted", async t => {
  const f = await fixture(t);
  const up = await fetch(f.base + "/api/map-upload", { method: "POST", headers: { ...DM, "X-Map-Name": "Cellar" }, body: tiny });
  assert.equal(up.status, 200, await up.clone().text());
  const cellar = (await up.json()).url;
  await add(f, pin(LEFT, "Hall pin")); await add(f, pin({ x: 0.5, y: 0.5 }, "Cellar pin"), cellar);
  assert.deepEqual(Object.keys((await f.saved()).pins).sort(), [HALL, cellar].sort());
  const r = await fetch(f.base + "/api/map-manage", { method: "POST", headers: { ...DM, "Content-Type": "application/json" }, body: JSON.stringify({ type: "delete", url: cellar }) });
  assert.equal(r.status, 204, await r.text());
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(f.file, "utf8")).pins), [HALL]);
  await f.sync(f.watcher);
  assert.deepEqual(Object.keys(f.watcher.state().pins), [HALL]);
});

test("a saved game from before map pins loads as it was, and one with damaged pins is not harmed by them", async t => {
  const first = await fixture(t);
  const old = await first.saved();
  await first.stop();
  assert.equal("pins" in old, false, "a game without pins has nothing of them in its save");
  const strip = game => { const { pins, chat, exploration, guided, ...rest } = game; return rest; };
  const good = { id: "pin-1", ...LEFT, title: "Kept", note: "", shown: true }, text = pins => JSON.stringify({ ...old, pins });
  const many = Array.from({ length: 101 }, (_, i) => ({ ...good, id: "pin-" + i }));
  for (const [state, expected, warned] of [
    [JSON.stringify(old), undefined, false],
    [text({ [HALL]: [good] }), { [HALL]: [good] }, false],
    [text({}), undefined, false],
    [text({ [HALL]: [] }), undefined, false],
    [text("pins"), undefined, true], [text(["pins"]), undefined, true], [text(null), undefined, true], [text(7), undefined, true],
    [text({ [HALL]: "nope", [OTHER]: [good] }), { [OTHER]: [good] }, true],
    [text({ [HALL]: [{ ...good, colour: "red" }], [OTHER]: [good, good] }), undefined, true],
    [text({ [HALL]: many, [OTHER]: [{ ...good, title: "" }] }), undefined, true],
    [JSON.stringify({ ...old, pins: {} }).replace('"pins":{}', '"pins":{"__proto__":' + JSON.stringify([good]) + ',"toString":' + JSON.stringify([good]) + "}"), undefined, true],
  ]) {
    const f = await fixture(t, { state });
    const one = await f.screen("player", "Player One", ONE);
    assert.deepEqual(f.watcher.state().pins, expected, state.slice(state.indexOf('"pins"')).slice(0, 80));
    assert.equal(f.output.includes("Saved map pins"), warned, "said once when a part was left out: " + f.output);
    assert.deepEqual(f.watcher.state().tokens, old.tokens);
    assert.deepEqual(f.watcher.state().sheets, old.sheets);
    const saved = await f.saved();
    assert.deepEqual(strip(saved), strip(old), "everything else is saved as it was loaded");
    assert.deepEqual(saved.pins, expected);
    assert.equal("sight" in one.state(), true, "vision is still on for the hall");
    const made = await add(f, pin(RIGHT, "New"));
    assert.match(made.id, UUID);
    await f.stop();
  }
});

test("a player's view grows by the pins it is sent and by nothing when there are none", async t => {
  const f = await fixture(t);
  const { one, two } = await f.players();
  await f.move("Hero A", 0.225, 0.475); // a view of each as it is sent during play
  await f.sync(one, two);
  const before = [one, two].map(s => JSON.stringify(s.state()));
  const made = await add(f, pin(LEFT, "T", { note: "N" }));
  await add(f, pin(LEFT, "Hidden", { note: "x".repeat(2000), shown: false }));
  await f.sync(one, two);
  const { pins, ...rest } = one.state();
  assert.deepEqual(pins, { [HALL]: [told(made)] });
  assert.equal(JSON.stringify(rest), before[0], "Player One: the one pin and nothing else is new");
  assert.equal(JSON.stringify(two.state()), before[1], "a player with no pin to see is sent exactly what it was sent before");
});

// ---------- the player's Journal (client/player-journal.js) ----------
const journal = screen => (screen.state().journal || {}).pins || [];
test("the Journal: shown pins of the other rooms a hero has visited; never a hidden pin, a room not visited, or anything for the DM", async t => {
  const f = await fixture(t);
  const { one, two, table } = await f.players();
  const there = await add(f, pin(RIGHT, "Other room pin", { note: "Read me later" }), OTHER);
  await add(f, pin(LEFT, "SECRET-OTHER-TITLE", { note: "SECRET-OTHER-NOTE", shown: false }), OTHER);
  await f.sync(one, two, table);
  for (const s of [one, two, table]) { assert.equal("journal" in s.state(), false, s.name); assert.equal(s.raw.includes("Other room pin"), false, s.name + ": nobody has been there"); }
  // Hero A goes to the other room and comes back: the pin stays in Player One's journal, with its room, title and note only
  await f.dm({ type: "room", id: ONE, url: OTHER });
  await until("Player One is in the other room", () => titles(one, OTHER).length === 1);
  assert.equal("journal" in one.state(), false, "the room the hero is in is in its pins, not repeated in the journal");
  await f.dm({ type: "room", id: ONE, url: HALL });
  await until("Player One is back in the hall", () => !(one.state().pins || {})[OTHER] && journal(one).length === 1);
  assert.deepEqual(journal(one), [{ map: OTHER, title: there.title, note: there.note }]);
  await f.sync(two, table);
  assert.equal("journal" in two.state(), false, "Hero B has never been there");
  assert.deepEqual(journal(table), [{ map: OTHER, title: there.title, note: there.note }], "a screen with no hero: where any hero has been");
  assert.equal("journal" in f.watcher.state(), false, "the DM has every pin already");
  for (const s of [one, two, table]) for (const word of ["SECRET-", '"shown"']) assert.equal(s.raw.includes(word), false, s.name + " was sent " + word);
  assert.equal(two.raw.includes(there.id), false, "the journal carries no pin id");
  // hidden by the DM afterwards: gone from the journal, not sent as hidden
  assert.deepEqual(await f.action({ type: "pinUpdate", map: OTHER, id: there.id, changes: { shown: false } }), [204, ""]);
  await f.sync(one, table);
  assert.equal("journal" in one.state(), false); assert.equal("journal" in table.state(), false);
  // a new campaign forgets the visits
  assert.deepEqual(await f.action({ type: "pinUpdate", map: OTHER, id: there.id, changes: { shown: true } }), [204, ""]);
  await f.sync(one);
  assert.equal(journal(one).length, 1);
  await f.dm({ type: "campaignReset" });
  await f.sync(one, table);
  assert.equal("journal" in one.state(), false); assert.equal("journal" in table.state(), false);
});

test("the Journal of a room with vision on: only the pins on squares the hero explored there, with the DM's hidden areas", async t => {
  const f = await fixture(t);
  const { one, two } = await f.players();
  await add(f, pin(LEFT, "Left-hand pin")); await add(f, pin(RIGHT, "Right-hand pin"));
  await add(f, pin({ x: 0.125, y: 0.375 }, "SECRET-HALL", { shown: false }));
  await f.sync(one, two);
  assert.deepEqual([titles(one), titles(two)], [["Left-hand pin"], ["Right-hand pin"]]);
  // both heroes leave the hall: each keeps in the journal what it saw there, and nothing it did not
  await f.dm({ type: "room", id: ONE, url: OTHER }); await f.dm({ type: "room", id: "hero-00b", url: OTHER });
  await until("both have left", () => !(one.state().pins || {})[HALL] && journal(one).length === 1 && journal(two).length === 1);
  assert.deepEqual(journal(one).map(p => p.title), ["Left-hand pin"]);
  assert.deepEqual(journal(two).map(p => p.title), ["Right-hand pin"]);
  // the DM hides the left half by hand: it counts as never seen, in the journal as on the map
  await f.dm({ type: "revealAreaAdd", map: HALL, patch: { kind: "hide", rect: { x: LEFT.x - 0.075, y: LEFT.y - 0.075, w: 0.15, h: 0.15 } } });
  await f.sync(one, two);
  assert.equal("journal" in one.state(), false);
  assert.deepEqual(journal(two).map(p => p.title), ["Right-hand pin"]);
  for (const s of [one, two]) assert.equal(s.raw.includes("SECRET-"), false, s.name);
});

test("the maps each hero has been in are saved with the game and kept for heroes only", async t => {
  const f = await fixture(t);
  await f.players();
  await f.dm({ type: "room", id: ONE, url: OTHER });
  await f.sync(f.watcher);
  const saved = await f.saved();
  assert.deepEqual(saved.visited[ONE], [HALL, OTHER]);
  assert.deepEqual(Object.keys(saved.visited).sort(), [ONE, "hero-00b"]);
  await f.dm({ type: "sheetDelete", id: "hero-00b" });
  await f.sync(f.watcher);
  assert.deepEqual(Object.keys((await f.saved()).visited), [ONE], "a deleted hero's visits are forgotten");
});
