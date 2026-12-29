"use strict";
// The DM's step-by-step guide (engine/dm-guide.js; content/dm-guide.json).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const DmGuide = require("../engine/dm-guide.js");

const has = {
  map: n => (n === "Hall" ? "/content/hall.png" : ""), note: p => (p === "a.md" ? "/content/a.md" : ""), picture: () => "",
  read: () => "---\ntype: x\n---\n# Title\n\n*A remark.*\n\nSnow falls.\n", room: n => (n === "Hall" ? "A wide hall." : ""),
  event: id => (id === "meet" ? { readAloud: "He bows." } : null),
  creature: n => (n === "Spirit" ? { attacks: ["Touch"], powers: [{ name: "Lantern", level: 1, once: true }] } : null)
};

test("a guide keeps what the campaign has and says what it has not", () => {
  const said = [];
  const g = DmGuide.normalize({ version: 1, steps: [
    { id: "a", part: "One", title: "A", map: "Hall", say: { room: "Hall" }, do: ["Look."], buttons: [{ type: "note", label: "Note", ref: "a.md" }, { type: "event", label: "Meet", ref: "meet" }, { type: "travel", label: "Travel" }] },
    { id: "b", title: "B", say: { note: "a.md" }, fight: { when: "Now.", creatures: ["Spirit", "Nobody"] } },
    { id: "c", title: "C", map: "Attic", say: { event: "none" }, buttons: [{ type: "picture", label: "P", ref: "x.png" }, { type: "cast", label: "Q" }] },
    { id: "a", title: "Again" }
  ] }, has, m => said.push(m));
  assert.deepEqual(g.steps.map(s => s.id), ["a", "b", "c"]);
  assert.equal(g.steps[0].say, "A wide hall.");
  assert.deepEqual(g.steps[0].buttons.map(b => b.ref), ["/content/a.md", "meet", undefined]);
  assert.equal(g.steps[1].say, "Snow falls.", "a note with no quoted lines gives its plain text");
  assert.deepEqual(g.steps[1].fight.creatures.map(c => c.attacks), [["Touch"], []]);
  assert.deepEqual(g.steps[2].buttons, []);
  assert.equal(g.steps[2].map, undefined);
  assert.equal(said.length, 5);
  assert.equal(DmGuide.quoted("> **Read:** one\n> two\nnot this"), "Read: one\ntwo");
  assert.equal(DmGuide.normalize({ version: 2, steps: [] }, has), null);
});

test("the guide is the DM's alone, and its step is kept in the game", () => {
  const server = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  assert.match(server, /guide: _dmGuide, \.\.\.rest \}/, "players' catalog has no guide");
  assert.match(server, /case "guide": \{\s+if \(!dm\) return;/);
  assert.match(server, /delete state\.guideAt;/);
});

for (const pack of ["winter-wonderland", "halloween-haunted-mansion"]) {
  const root = path.join(__dirname, "..", "..", "campaigns", pack), file = path.join(root, DmGuide.FILE);
  test(`every map, note, picture, event and creature the ${pack} guide names is in the pack`, { skip: !fs.existsSync(file) && "the pack has no guide" }, () => {
    const AreaEvents = require("../engine/area-events.js"), events = AreaEvents.load(root, () => {});
    const json = rel => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8"));
    const rooms = json("content/room-scenes.json"), scenes = rooms.rooms || rooms, there = rel => (fs.existsSync(path.join(root, rel)) ? rel : "");
    const said = [], raw = json(DmGuide.FILE);
    const g = DmGuide.normalize(raw, {
      map: n => (fs.existsSync(path.join(root, "Lairs", n + ".md")) || scenes[n] ? n : ""), note: there, picture: there,
      read: rel => fs.readFileSync(path.join(root, rel), "utf8"), room: n => scenes[n]?.player || "",
      event: id => (events && AreaEvents.find(events, id)?.event) || null, creature: () => null
    }, m => said.push(m));
    assert.deepEqual(said, []);
    assert.equal(g.steps.length, raw.steps.length);
  });
}

test("the server starts and says it once when the guide names a note, map, event or picture that is gone, or a folder", async t => {
  const { server } = require("./server-test-kit.js"), root = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "vtt-guide-")), content = path.join(root, "content"), data = path.join(root, "data");
  for (const d of [path.join(content, "content"), path.join(content, "NPCs"), data]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(content, "content", "dm-guide.json"), JSON.stringify({ version: 1, title: "Guide", steps: [
    { id: "a", title: "A", map: "Attic", say: { note: "NPCs/Gone.md" }, buttons: [{ type: "picture", label: "P", ref: "gone.png" }, { type: "event", label: "E", ref: "gone" }] },
    { id: "b", title: "B", say: { note: "NPCs" } }, { id: "c", title: "C", do: ["Look."] }] }));
  fs.writeFileSync(path.join(content, "content", "room-materials.json"), "{"); // another file the campaign may have broken: said as well
  const s = server(t, { root, data, content });
  await s.start();
  for (const what of ["map Attic", "text to read for it", "picture gone.png", "event gone"]) assert.equal(s.output.split(`step "a": the campaign has no ${what}.`).length, 2, what + " is said once: " + s.output);
  assert.match(s.output, /step "b": the campaign has no text to read for it\./);
  assert.match(s.output, /content\/room-materials\.json/);
});
