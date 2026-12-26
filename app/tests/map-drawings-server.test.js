// Run from repository root: node --test app/tests/map-drawings-server.test.js
// Sketches on a running server: the DM's five actions, what each screen is sent of the sketches (the DM all, a player only
// the shown ones that touch a square its hero has seen), and that they are saved with the game.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { DM, HALL, OTHER, until, fixture } = require("./darkness-kit.js");

const ONE = "hero-00a";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const tiny = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGOsMDrBwMDAxMDAwMDAAAARMgF27jm9cAAAAABJRU5ErkJggg==", "base64"); // a whole 2 x 2 PNG
// The hall of darkness-kit.js: bright, a wall with a closed door down the middle. Hero A stands in the left half and sees
// all of it and nothing of the right half; Hero B the other way round.
const LEFT = { x: 0.125, y: 0.125 }, RIGHT = { x: 0.875, y: 0.875 };
const label = (at, text, more) => ({ kind: "text", point: at, text, colour: "orange", shown: true, ...more });
const line = (a, b, more) => ({ kind: "line", points: [a, b], colour: "white", shown: true, ...more });
const drawingsOf = (screen, map = HALL) => (screen.state().drawings || {})[map] || [];
const texts = (screen, map = HALL) => drawingsOf(screen, map).map(d => d.text || d.kind).sort();
const told = ({ shown, ...d }) => d; // all a player is sent of a sketch: everything but the mark that it is shown
// the DM adds a sketch; answers with the sketch as the DM's screen then has it
async function add(f, drawing, map = HALL) {
  assert.deepEqual(await f.action({ type: "drawingAdd", map, drawing }), [204, ""], JSON.stringify(drawing));
  await f.sync(f.watcher);
  return drawingsOf(f.watcher, map).at(-1);
}
const refused = (r, text) => assert.deepEqual(r, [400, text]);

const DM_REFUSED = [403, JSON.stringify({ error: { code: "DM_REQUIRED", message: "Only the DM can do that." } })]; // a DM action from a player

test("a sketch that is not shown never reaches a player's screen in any form", async t => {
  for (const options of [{}, { enabled: false }]) {
    const f = await fixture(t, options);
    const { one, two, table } = await f.players();
    // one of each kind right beside Hero A, with numbers of their own; another on the room nobody is in
    const A = { x: 0.2251, y: 0.4751 }, B = { x: 0.2351, y: 0.4851 }, C = { x: 0.2451, y: 0.4651 };
    const secrets = [];
    for (const d of [line(A, B), { ...line(A, B), kind: "arrow" }, { ...line(A, B), kind: "rect" }, { kind: "path", points: [A, B, C], colour: "white", shown: true },
      { kind: "circle", centre: A, radius: 0.0371, colour: "white", shown: true }, label(A, "SECRET-LABEL-7f3")]) secrets.push(await add(f, { ...d, shown: false }));
    for (const d of secrets) assert.match(d.id, UUID);
    const far = await add(f, label({ x: 0.5001, y: 0.5001 }, "SECRET-FAR-LABEL", { shown: false }), OTHER);
    const note = secrets.at(-1);
    // changed, and moved beside Hero B
    assert.deepEqual(await f.action({ type: "drawingUpdate", map: HALL, id: note.id, changes: { text: "SECRET-LABEL-2nd", colour: "cyan" } }), [204, ""]);
    for (const d of secrets) assert.deepEqual(await f.action({ type: "drawingMove", map: HALL, id: d.id, dx: 0.55, dy: 0 }), [204, ""]);
    await f.move("Hero A", 0.225, 0.475); await f.move("Hero B", 0.775, 0.475); // standing on them changes nothing
    // a player asking for one by its id is answered with nothing
    const answers = [];
    for (const a of [{ type: "drawingUpdate", map: HALL, id: note.id, changes: { shown: true } }, { type: "drawingMove", map: HALL, id: note.id, dx: -0.1, dy: 0 },
      { type: "drawingRemove", map: HALL, id: note.id }, { type: "drawingsClear", map: HALL }]) answers.push(await f.action(a, "Player One", "player"));
    assert.deepEqual(answers, [DM_REFUSED, DM_REFUSED, DM_REFUSED, DM_REFUSED]); // the same refusal whether the sketch exists or not
    // screens that connect now are told no more than those that were there all along
    const late = [await f.screen("player", "Player One", ONE), await f.screen("player", "Player Two", "hero-00b"), await f.screen("player", "Table"), await f.screen("player", "A Stranger")];
    await f.sync(one, two, table, ...late, f.watcher);
    assert.equal(drawingsOf(f.watcher).length, 6, "the DM has them all");
    assert.deepEqual(drawingsOf(f.watcher).at(-1), { id: note.id, kind: "text", point: { x: A.x + 0.55, y: A.y }, text: "SECRET-LABEL-2nd", colour: "cyan", shown: false }, "whole");
    for (const s of [one, two, table, ...late]) {
      for (const word of [...secrets.map(d => d.id), far.id, "SECRET-", '"drawings"', '"shown"', '"points"', '"centre"', '"radius"', '"colour"', "0.2251", "0.4751", "0.0371", "0.5001", String(A.x + 0.55)])
        assert.equal(s.raw.includes(word), false, s.name + " was sent " + word);
      assert.equal("drawings" in s.state(), false);
    }
    assert.equal("sight" in one.state(), options.enabled !== false, "with vision on and with it off");
    await f.stop();
  }
});

test("a shown sketch is sent once the hero sees a square it touches, and stays after the hero has left", async t => {
  const f = await fixture(t);
  const { one, two, table } = await f.players();
  const right = await add(f, label(RIGHT, "Right-hand label"));
  await f.sync(one, two, table);
  assert.deepEqual(drawingsOf(two), [told(right)], "Hero B sees that square: the sketch without its shown mark, nothing else");
  assert.deepEqual(Object.keys(two.state().drawings), [HALL]);
  assert.deepEqual(drawingsOf(table), [told(right)], "a screen with no hero has what the heroes see between them");
  assert.equal("drawings" in one.state(), false, "Hero A has not seen it");
  for (const word of [right.id, "Right-hand label", '"drawings"']) assert.equal(one.raw.includes(word), false, "Player One was sent " + word);
  // one on each side: each hero its own, the table both, the DM both with the shown mark
  const left = await add(f, label(LEFT, "Left-hand label"));
  await f.sync(one, two, table);
  assert.deepEqual([texts(one), texts(two), texts(table)], [["Left-hand label"], ["Right-hand label"], ["Left-hand label", "Right-hand label"]]);
  assert.deepEqual(drawingsOf(f.watcher), [right, left]);
  assert.deepEqual(drawingsOf(f.watcher).map(d => d.shown), [true, true]);
  // a line from one half to the other touches a square each hero sees: both are sent it, whole
  const across = await add(f, line(LEFT, RIGHT));
  // a circle is where its middle is: one in the right half that reaches far into the left half is not Hero A's
  const round = await add(f, { kind: "circle", centre: RIGHT, radius: 0.9, colour: "green", shown: true });
  await f.sync(one, two, table);
  assert.deepEqual(drawingsOf(one), [told(left), told(across)]);
  assert.deepEqual(drawingsOf(two), [told(right), told(across), told(round)]);
  for (const id of [across.id, round.id]) assert.deepEqual(await f.action({ type: "drawingRemove", map: HALL, id }), [204, ""]);
  // Hero A walks round to the right-hand half and sees the label
  await f.move("Hero A", 0.775, 0.825);
  await until("Hero A is sent the label", () => texts(one).length === 2);
  assert.deepEqual(drawingsOf(one).find(d => d.id === right.id), told(right));
  // and back: the square is no longer seen, but it was explored
  await f.move("Hero A", 0.225, 0.525);
  await f.sync(one, two);
  assert.deepEqual(one.state().sight.see.length, 1);
  assert.deepEqual(texts(one), ["Left-hand label", "Right-hand label"], "kept after leaving");
  assert.deepEqual(texts(two), ["Right-hand label"], "Hero B never saw the left half");
  const again = await f.screen("player", "Player One", ONE);
  assert.deepEqual(texts(again), ["Left-hand label", "Right-hand label"], "a screen that connects later has it from the start");
  // the DM stops showing it: it is gone from every player's screen, not sent as hidden
  assert.deepEqual(await f.action({ type: "drawingUpdate", map: HALL, id: right.id, changes: { shown: false } }), [204, ""]);
  await f.sync(one, two, table);
  assert.deepEqual([texts(one), texts(two), texts(table)], [["Left-hand label"], [], ["Left-hand label"]]);
  assert.equal("drawings" in two.state(), false, "nothing left for Player Two: not even an empty list");
  // what the heroes explored is forgotten: the label Hero A does not see now is withheld again
  assert.deepEqual(await f.action({ type: "drawingUpdate", map: HALL, id: right.id, changes: { shown: true } }), [204, ""]);
  await f.sync(one);
  assert.deepEqual(texts(one), ["Left-hand label", "Right-hand label"]);
  await f.dm({ type: "forgetExploration", map: HALL });
  await f.sync(one, two);
  assert.deepEqual([texts(one), texts(two)], [["Left-hand label"], ["Right-hand label"]]);
  // moved into the half Hero A sees: sent there, and no longer to Hero B
  assert.deepEqual(await f.action({ type: "drawingMove", map: HALL, id: right.id, dx: -0.75, dy: -0.5 }), [204, ""]);
  await f.sync(one, two);
  assert.deepEqual([texts(one), texts(two)], [["Left-hand label", "Right-hand label"], []]);
});

test("an area the DM hides by hand withholds its sketches, and one the DM reveals shows them", async t => {
  const f = await fixture(t);
  const { one, two, table } = await f.players();
  await add(f, label(LEFT, "Left-hand label")); await add(f, label(RIGHT, "Right-hand label"));
  await f.sync(one, two, table);
  assert.deepEqual([texts(one), texts(two), texts(table)], [["Left-hand label"], ["Right-hand label"], ["Left-hand label", "Right-hand label"]]);
  const area = (kind, at) => f.dm({ type: "revealAreaAdd", map: HALL, patch: { kind, rect: { x: at.x - 0.075, y: at.y - 0.075, w: 0.15, h: 0.15 } } });
  // hidden: the square Hero A sees and has explored is dark for every player, and so the sketch on it is gone
  await area("hide", LEFT);
  await f.sync(one, two, table);
  assert.deepEqual([texts(one), texts(two), texts(table)], [[], ["Right-hand label"], ["Right-hand label"]]);
  assert.equal("drawings" in one.state(), false);
  // revealed: Hero A never saw the right-hand half, but is shown that area as explored
  await area("reveal", RIGHT);
  await f.sync(one, two, table);
  assert.deepEqual([texts(one), texts(two), texts(table)], [["Right-hand label"], ["Right-hand label"], ["Right-hand label"]]);
  // the areas taken away again: back to what each hero has seen
  await f.dm({ type: "revealAreasClear", map: HALL });
  await f.sync(one, two, table);
  assert.deepEqual([texts(one), texts(two), texts(table)], [["Left-hand label"], ["Right-hand label"], ["Left-hand label", "Right-hand label"]]);
  assert.equal(drawingsOf(f.watcher).length, 2, "the DM has both throughout");
});

test("a player is sent the sketches of the room their hero is in only; where vision is off, every shown sketch", async t => {
  const f = await fixture(t);
  const { one, two, table } = await f.players();
  const here = await add(f, label(LEFT, "Hall label"));
  const there = await add(f, label(RIGHT, "Other room label"), OTHER);
  const hidden = await add(f, label(LEFT, "Other room, DM only", { shown: false }), OTHER);
  await f.sync(one, two, table);
  assert.deepEqual(f.watcher.state().drawings, { [HALL]: [here], [OTHER]: [there, hidden] }, "the DM has every map's sketches");
  assert.deepEqual(one.state().drawings, { [HALL]: [told(here)] });
  for (const s of [one, two, table]) assert.equal(s.raw.includes("Other room"), false, s.name);
  // Hero A is sent to the other room, where vision is not set up
  await f.dm({ type: "room", id: ONE, url: OTHER });
  await until("Player One is in the other room", () => texts(one, OTHER).length === 1);
  assert.deepEqual(one.state().drawings, { [OTHER]: [told(there)] }, "the shown sketch of that room, and no longer the hall's");
  assert.equal("sight" in one.state(), false);
  await f.sync(two, table);
  assert.equal("drawings" in two.state(), false);
  assert.deepEqual(table.state().drawings, { [HALL]: [told(here)] }, "the table is where the party is");
  for (const s of [one, two, table]) assert.equal(s.raw.includes("DM only") || s.raw.includes(hidden.id), false, s.name);
});

test("with vision off for the map every shown sketch is sent to every player", async t => {
  const f = await fixture(t, { enabled: false });
  const { one, two, table } = await f.players();
  const a = await add(f, label(LEFT, "Left-hand label")), b = await add(f, label(RIGHT, "Right-hand label"));
  await add(f, label({ x: 0.5, y: 0.5 }, "Not shown", { shown: false }));
  await f.sync(one, two, table);
  for (const s of [one, two, table]) assert.deepEqual(s.state().drawings, { [HALL]: [told(a), told(b)] }, s.name);
  assert.equal(drawingsOf(f.watcher).length, 3);
  // switched on: each hero is back to what it has seen
  await f.config({ type: "toggle", url: HALL, enabled: true });
  await until("vision is on", () => "sight" in one.state() && texts(one).length === 1);
  await f.sync(one, two, table);
  assert.deepEqual([texts(one), texts(two), texts(table)], [["Left-hand label"], ["Right-hand label"], ["Left-hand label", "Right-hand label"]]);
});

test("where vision is on but cannot be worked out, players are sent no sketches", async t => {
  const f = await fixture(t, { enabled: false });
  const one = await f.screen("player", "Player One", ONE);
  await add(f, label(LEFT, "Left-hand label"));
  await f.config({ type: "toggle", url: HALL, enabled: true });
  await f.sync(one);
  assert.deepEqual(texts(one), ["Left-hand label"]);
  fs.writeFileSync(f.configFile(HALL), "{ not a configuration");
  await f.move("Hero A", 0.225, 0.475);
  await f.sync(one);
  assert.equal("drawings" in one.state(), false, "failed closed");
  assert.equal(drawingsOf(f.watcher).length, 1);
});

test("only the DM adds, changes, moves, removes and clears sketches", async t => {
  const f = await fixture(t);
  const { one } = await f.players();
  const kept = await add(f, label(LEFT, "Kept"));
  const before = JSON.stringify(f.watcher.state().drawings);
  const actions = [{ type: "drawingAdd", map: HALL, drawing: label(RIGHT, "A player's label") }, { type: "drawingUpdate", map: HALL, id: kept.id, changes: { text: "Changed" } },
    { type: "drawingMove", map: HALL, id: kept.id, dx: 0.25, dy: 0.5 }, { type: "drawingRemove", map: HALL, id: kept.id }, { type: "drawingsClear", map: HALL }];
  for (const a of actions) for (const [who, role] of [["Player One", "player"], ["Table", "player"], ["Test DM", "dungeon master"]])
    assert.deepEqual(await f.action({ ...a, role }, who, role), DM_REFUSED, a.type + " as " + role + ": answered as every other DM action a player sends");
  await f.sync(f.watcher, one);
  assert.equal(JSON.stringify(f.watcher.state().drawings), before, "nothing was changed");
  assert.equal(JSON.stringify((await f.saved()).drawings), before);
  assert.equal(one.raw.includes("A player's label"), false);
  // the DM's own: each of the five does what it says
  assert.deepEqual(await f.action(actions[1]), [204, ""]); assert.deepEqual(await f.action(actions[2]), [204, ""]);
  await f.sync(f.watcher);
  assert.deepEqual(drawingsOf(f.watcher), [{ ...kept, text: "Changed", point: { x: LEFT.x + 0.25, y: LEFT.y + 0.5 } }]);
  const second = await add(f, actions[0].drawing);
  assert.deepEqual(await f.action(actions[3]), [204, ""]);
  await f.sync(f.watcher);
  assert.deepEqual(drawingsOf(f.watcher), [second], "removed: the other one stays");
  await add(f, line(LEFT, RIGHT)); await add(f, label(LEFT, "Other room"), OTHER);
  assert.deepEqual(await f.action(actions[4]), [204, ""]);
  await f.sync(f.watcher, one);
  assert.deepEqual(Object.keys(f.watcher.state().drawings), [OTHER], "cleared: that map's sketches only");
  assert.deepEqual(await f.action({ type: "drawingsClear", map: OTHER }), [204, ""]);
  assert.deepEqual(await f.action({ type: "drawingsClear", map: OTHER }), [204, ""], "with nothing left to clear it does nothing");
  await f.sync(f.watcher, one);
  assert.equal("drawings" in f.watcher.state(), false, "the last sketch gone: nothing is sent of sketches, to the DM either");
  assert.equal("drawings" in await f.saved(), false, "and nothing is saved of them");
});

test("what a sketch may hold is checked, and a refusal is a sentence", async t => {
  const f = await fixture(t);
  const LABEL = "A label needs 1 to 40 characters, all on one line.", COLOUR = "A sketch can be white, black, cyan, orange, blue or green.", PLACE = "A sketch has to stay on the map picture.",
    CIRCLE = "A circle needs a size, and cannot be wider than the map.", GONE = "That sketch is no longer on this map.", OTHERWISE = "That sketch could not be saved as it was sent.";
  const first = await add(f, { ...label(LEFT, "é".repeat(40)), id: "chosen-by-the-sender" });
  assert.match(first.id, UUID, "the id is the server's own");
  const round = await add(f, { kind: "circle", centre: LEFT, radius: 1, colour: "black", shown: false });
  const send = (more, type = "drawingAdd") => f.action({ type, map: HALL, ...(type === "drawingAdd" ? { drawing: label(RIGHT, "Fine") } : { id: first.id }), ...more });
  const sketch = more => send({ drawing: { ...label(RIGHT, "Fine"), ...more } });
  for (const text of ["", "x".repeat(41), "two\nlines", "bell\x07", 7, null, ["a"]]) { refused(await sketch({ text }), LABEL); refused(await send({ changes: { text } }, "drawingUpdate"), LABEL); }
  for (const colour of ["red", "#fff", "Orange", "", 7, null, "constructor"]) { refused(await sketch({ colour }), COLOUR); refused(await send({ changes: { colour } }, "drawingUpdate"), COLOUR); }
  for (const point of [{ x: -0.01, y: 0.5 }, { x: 0.5, y: 1.01 }, { x: "0.5", y: 0.5 }, { x: null, y: 0.5 }]) {
    refused(await sketch({ point }), PLACE);
    refused(await send({ drawing: line(LEFT, point) }), PLACE);
    refused(await send({ drawing: { kind: "circle", centre: point, radius: 0.1, colour: "white", shown: true } }), PLACE);
  }
  for (const radius of [0, -0.1, 1.01, "0.1", null]) refused(await send({ drawing: { kind: "circle", centre: LEFT, radius, colour: "white", shown: true } }), CIRCLE);
  refused(await send({ id: round.id, changes: { radius: 0 } }, "drawingUpdate"), CIRCLE);
  for (const [dx, dy] of [[0.9, 0], [0, -0.2], [2, 0], ["0.1", 0], [null, 0], [0, undefined]]) refused(await send({ dx, dy }, "drawingMove"), PLACE);
  for (const drawing of [null, undefined, 7, "line", ["line"], {}, { kind: "blob", points: [LEFT, RIGHT], colour: "white", shown: true }, { ...line(LEFT, RIGHT), extra: 1 }, line(LEFT, RIGHT, { shown: "yes" }),
    { ...line(LEFT, RIGHT), points: [LEFT] }, { ...line(LEFT, RIGHT), points: [LEFT, RIGHT, LEFT] }, { ...line(LEFT, RIGHT), points: [LEFT, { ...RIGHT, z: 1 }] }, { ...line(LEFT, RIGHT), kind: "path" },
    { kind: "path", points: Array.from({ length: 65 }, (_, i) => ({ x: i / 100, y: 0.5 })), colour: "white", shown: true }, { kind: "text", point: LEFT, colour: "white", shown: true }])
    refused(await send({ drawing }), OTHERWISE);
  for (const changes of [{ id: "another" }, { kind: "arrow" }, { points: [LEFT, RIGHT] }, { title: "x" }, { shown: 1 }, null, "text", ["text"]]) refused(await send({ changes }, "drawingUpdate"), OTHERWISE);
  for (const id of ["no-such-sketch", "", 7, null, undefined, "__proto__"]) for (const type of ["drawingUpdate", "drawingMove", "drawingRemove"]) refused(await send({ id, changes: {}, dx: 0, dy: 0 }, type), GONE);
  for (const map of ["/content/Lairs/images/No%20such%20map.png", "", null, undefined, "__proto__", 7]) for (const type of ["drawingAdd", "drawingUpdate", "drawingMove", "drawingRemove", "drawingsClear"])
    refused(await send({ map }, type), "That map is no longer in the game.");
  await f.sync(f.watcher);
  assert.deepEqual(f.watcher.state().drawings, { [HALL]: [first, round] }, "nothing that was refused changed anything");
  // every kind is taken, a freehand stroke with the 64 points it may have
  const kinds = [line(LEFT, RIGHT), { ...line(RIGHT, LEFT), kind: "arrow" }, { ...line(LEFT, RIGHT), kind: "rect" }, { kind: "path", points: Array.from({ length: 64 }, (_, i) => ({ x: i / 64, y: 0.5 })), colour: "blue", shown: false }];
  for (const drawing of kinds) assert.deepEqual(await send({ drawing }), [204, ""], drawing.kind);
  await f.sync(f.watcher);
  assert.deepEqual(drawingsOf(f.watcher).slice(2).map(({ id, ...d }) => d), kinds, "kept exactly as sent");
  // 200 sketches on a map, and no more; another map has its own 200
  for (let i = 6; i < 200; i++) assert.deepEqual(await sketch({ text: "Label " + i }), [204, ""]);
  refused(await sketch({ text: "One too many" }), "A map holds 200 sketches at most. Remove one that is no longer needed first.");
  assert.deepEqual(await send({ map: OTHER }), [204, ""]);
  await f.sync(f.watcher);
  assert.deepEqual([drawingsOf(f.watcher).length, drawingsOf(f.watcher, OTHER).length], [200, 1]);
  assert.equal(new Set(drawingsOf(f.watcher).map(d => d.id)).size, 200);
  assert.deepEqual(await send({}, "drawingRemove"), [204, ""]);
  assert.deepEqual(await sketch({ text: "Room again" }), [204, ""]);
});

test("a label with markup in it is kept and sent exactly as typed", async t => {
  const f = await fixture(t, { enabled: false });
  const one = await f.screen("player", "Player One", ONE);
  const text = `<b onclick="x()">B</b> &amp; '"\u{1F5DD}\${7}`;
  const made = await add(f, label(LEFT, text));
  await f.sync(one);
  assert.equal(made.text, text, "the DM");
  assert.deepEqual(drawingsOf(one), [{ id: made.id, kind: "text", point: LEFT, text, colour: "orange" }], "a player");
  assert.deepEqual((await f.saved()).drawings[HALL], [made], "the saved game");
});

test("sketches are saved with the game and are there again after a restart", async t => {
  const f = await fixture(t);
  const shown = await add(f, line(LEFT, { x: 0.175, y: 0.125 })), hidden = await add(f, label(LEFT, "Hidden", { shown: false })), other = await add(f, label(RIGHT, "Other room"), OTHER);
  assert.deepEqual((await f.saved()).drawings, { [HALL]: [shown, hidden], [OTHER]: [other] });
  await f.restart();
  const one = await f.screen("player", "Player One", ONE);
  assert.deepEqual(f.watcher.state().drawings, { [HALL]: [shown, hidden], [OTHER]: [other] });
  assert.deepEqual(one.state().drawings, { [HALL]: [told(shown)] }, "the first view after the start");
  assert.equal(one.raw.includes(hidden.id) || one.raw.includes("Hidden"), false);
  assert.deepEqual(await f.action({ type: "drawingRemove", map: HALL, id: hidden.id }), [204, ""]);
  assert.deepEqual((await f.saved()).drawings, { [HALL]: [shown], [OTHER]: [other] });
  // a new night keeps the DM's sketches, like the pins, the walls and the grid
  await f.dm({ type: "campaignReset" });
  await f.sync(f.watcher);
  assert.deepEqual(f.watcher.state().drawings, { [HALL]: [shown], [OTHER]: [other] });
});

test("the sketches of an uploaded map go with the map when it is deleted", async t => {
  const f = await fixture(t);
  const up = await fetch(f.base + "/api/map-upload", { method: "POST", headers: { ...DM, "X-Map-Name": "Cellar" }, body: tiny });
  assert.equal(up.status, 200, await up.clone().text());
  const cellar = (await up.json()).url;
  await add(f, label(LEFT, "Hall label")); await add(f, label({ x: 0.5, y: 0.5 }, "Cellar label"), cellar);
  assert.deepEqual(Object.keys((await f.saved()).drawings).sort(), [HALL, cellar].sort());
  const r = await fetch(f.base + "/api/map-manage", { method: "POST", headers: { ...DM, "Content-Type": "application/json" }, body: JSON.stringify({ type: "delete", url: cellar }) });
  assert.equal(r.status, 204, await r.text());
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(f.file, "utf8")).drawings), [HALL]);
  await f.sync(f.watcher);
  assert.deepEqual(Object.keys(f.watcher.state().drawings), [HALL]);
});

test("a saved game from before sketches loads as it was, and one with damaged sketches is not harmed by them", async t => {
  const first = await fixture(t);
  const old = await first.saved();
  await first.stop();
  assert.equal("drawings" in old, false, "a game without sketches has nothing of them in its save");
  const strip = game => { const { drawings, chat, exploration, guided, ...rest } = game; return rest; };
  const good = { id: "sketch-1", kind: "text", point: LEFT, text: "Kept", colour: "green", shown: true }, text = drawings => JSON.stringify({ ...old, drawings });
  const many = Array.from({ length: 201 }, (_, i) => ({ ...good, id: "sketch-" + i }));
  for (const [state, expected, warned] of [
    [JSON.stringify(old), undefined, false],
    [text({ [HALL]: [good] }), { [HALL]: [good] }, false],
    [text({}), undefined, false],
    [text({ [HALL]: [] }), undefined, false],
    [text("drawings"), undefined, true], [text(["drawings"]), undefined, true], [text(null), undefined, true], [text(7), undefined, true],
    [text({ [HALL]: "nope", [OTHER]: [good] }), { [OTHER]: [good] }, true],
    [text({ [HALL]: [{ ...good, colour: "red" }], [OTHER]: [good, good] }), undefined, true],
    [text({ [HALL]: many, [OTHER]: [{ ...good, text: "" }] }), undefined, true],
    [JSON.stringify({ ...old, drawings: {} }).replace('"drawings":{}', '"drawings":{"__proto__":' + JSON.stringify([good]) + ',"toString":' + JSON.stringify([good]) + "}"), undefined, true],
  ]) {
    const f = await fixture(t, { state });
    const one = await f.screen("player", "Player One", ONE);
    assert.deepEqual(f.watcher.state().drawings, expected, state.slice(state.indexOf('"drawings"')).slice(0, 80));
    assert.equal(f.output.includes("Saved map sketches"), warned, "said once when a part was left out: " + f.output);
    assert.deepEqual(f.watcher.state().tokens, old.tokens);
    assert.deepEqual(f.watcher.state().sheets, old.sheets);
    const saved = await f.saved();
    assert.deepEqual(strip(saved), strip(old), "everything else is saved as it was loaded");
    assert.deepEqual(saved.drawings, expected);
    assert.equal("sight" in one.state(), true, "vision is still on for the hall");
    const made = await add(f, label(RIGHT, "New"));
    assert.match(made.id, UUID);
    await f.stop();
  }
});

test("a player's view grows by the sketches it is sent and by nothing when there are none", async t => {
  const f = await fixture(t);
  const { one, two } = await f.players();
  await f.move("Hero A", 0.225, 0.475); // a view of each as it is sent during play
  await f.sync(one, two);
  const before = [one, two].map(s => JSON.stringify(s.state()));
  const made = await add(f, label(LEFT, "T"));
  await add(f, { kind: "path", points: Array.from({ length: 64 }, (_, i) => ({ x: 0.1 + i / 1000, y: 0.2 })), colour: "black", shown: false });
  await f.sync(one, two);
  const { drawings, ...rest } = one.state();
  assert.deepEqual(drawings, { [HALL]: [told(made)] });
  assert.equal(JSON.stringify(rest), before[0], "Player One: the one sketch and nothing else is new");
  assert.equal(JSON.stringify(two.state()), before[1], "a player with no sketch to see is sent exactly what it was sent before");
});

test("the page is given the module, and the pins are sent as they were with sketches beside them", async t => {
  const f = await fixture(t);
  const { one, two } = await f.players();
  const served = await fetch(f.base + "/engine/map-drawings.js");
  assert.equal(served.status, 200); assert.match(served.headers.get("content-type"), /javascript/);
  assert.equal(await served.text(), fs.readFileSync(require.resolve("../engine/map-drawings.js"), "utf8"));
  assert.deepEqual(await f.action({ type: "pinAdd", map: HALL, ...RIGHT, title: "Right-hand pin", note: "", shown: true }), [204, ""]);
  await add(f, label(LEFT, "Left-hand label"));
  await f.sync(one, two);
  assert.deepEqual([Object.keys(one.state()).includes("pins"), texts(one)], [false, ["Left-hand label"]]);
  assert.deepEqual([one.raw.includes("Right-hand pin"), two.raw.includes("Left-hand label")], [false, false]);
  assert.deepEqual([two.state().pins[HALL].map(p => p.title), "drawings" in two.state()], [["Right-hand pin"], false]);
});
