// Run from repository root: node --test app/tests/area-events-every-event.test.js
// Every area event of the Winter Wonderland pack and every check row of it, through the engine and the panel's pure parts, with
// no server: each check is asked of a hero at party levels 1, 5, 11 and 17 (label, kind, ability, DC and bonus), the panel draws
// a button and the right DC for each row, the notes and creatures an event names exist, and an event's notes are links the
// Reference opens. The running-server counterpart is in area-events.test.js.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const AreaEvents = require("../engine/area-events.js");

const winter = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
const skip = !fs.existsSync(path.join(winter, "content", "area-events.json")) && "the Winter Wonderland pack has no area events";
const pack = skip ? null : AreaEvents.load(winter, m => assert.fail(m));
const events = pack ? pack.areas.flatMap(a => a.events) : [];
const raw = skip ? [] : JSON.parse(fs.readFileSync(path.join(winter, "content", "area-events.json"), "utf8")).areas.flatMap(a => a.events);
const ABILITY = { str: 17, dex: 12, con: 10, int: 14, wis: 8, cha: 15 };
const hero = level => ({ level, abil: ABILITY, saves: { str: true, wis: true }, skills: Object.fromEntries(Object.keys(AreaEvents.SKILLS).map(s => [s, 1])) });
const mod = n => Math.floor((n - 10) / 2), prof = l => 2 + Math.floor((l - 1) / 4);
const scale = { easy: l => 10 + Math.floor(l / 4), medium: l => 12 + Math.floor(l / 3), hard: l => 14 + Math.floor(l / 2) };
function panel() {
  const ctx = vm.createContext({ String, JSON, Number, Math, SKILLS: Object.entries(AreaEvents.SKILLS) });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "client", "area-events-panel.js"), "utf8") + "\nthis.P = AreaEventsPanel;", ctx);
  return ctx.P;
}
const plain = html => html.replace(/<[^>]*>/g, "").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

test("all 128 events: every check asked of a hero at levels 1, 5, 11 and 17 gives the event's title, the row's kind, ability, DC and the hero's bonus", { skip }, () => {
  assert.equal(events.length, 128);
  let rows = 0;
  for (const level of [1, 5, 11, 17]) for (const e of events) (e.checks || []).forEach((row, i) => {
    for (const skill of row.kind === "check" && row.skills.length ? row.skills : [""]) {
      const ability = skill && !row.fixedAbility ? AreaEvents.SKILLS[skill] : row.ability, trained = row.kind === "save" ? 1 * !!hero(level).saves[ability] : skill ? 1 : 0;
      const ask = AreaEvents.checkRequest(pack, { event: e.id, check: i, skill }, hero(level), level), why = `${e.id} #${i} ${skill} at level ${level}`;
      assert.deepEqual(ask, { label: e.title, kind: row.kind, ability, dc: Number.isInteger(row.dc) ? row.dc : scale[row.dc](level), bonus: mod(ABILITY[ability]) + prof(level) * trained, adv: "" }, why);
      if (level === 1) rows++;
    }
  });
  assert.ok(rows >= 189, "every check row was asked: " + rows);
});
test("all 128 events: the panel draws every check with its DC at each level, the read-aloud button only where there is read-aloud, and the by-hand list in full", { skip }, () => {
  const P = panel();
  for (const e of events) for (const level of [1, 5, 11, 17]) {
    const html = P.eventHtml(e, "available", [{ id: "h", name: "Hero" }], level), text = plain(html);
    assert.equal((html.match(/data-check=/g) || []).length, (e.checks || []).length, e.id);
    for (const row of e.checks || []) assert.ok(text.includes("DC " + (Number.isInteger(row.dc) ? row.dc : scale[row.dc](level))), `${e.id} DC at level ${level}`);
    assert.equal(html.includes("data-read"), !!e.readAloud, e.id);
    for (const line of e.byHand || []) assert.ok(text.includes(line), e.id + ": " + line);
    assert.ok(!text.includes(e.id), "no key drawn as text: " + e.id);
  }
});
test("all 128 events: every note, creature and encounter creature an event names exists, and a creature has a profile", { skip }, () => {
  const profiles = new Set(fs.readdirSync(path.join(winter, "content", "monster-profiles")).map(f => JSON.parse(fs.readFileSync(path.join(winter, "content", "monster-profiles", f), "utf8")).name));
  for (const e of raw) {
    for (const n of e.notes || []) assert.ok(fs.existsSync(path.join(winter, n)), e.id + " note " + n);
    for (const p of e.pictures || []) assert.ok(fs.existsSync(path.join(winter, p)), e.id + " picture " + p);
    for (const c of e.creatures || []) { assert.ok(profiles.has(c.name), e.id + " creature " + c.name); if (c.note) assert.ok(fs.existsSync(path.join(winter, c.note)), e.id + " note " + c.note); }
    for (const en of e.encounters || []) for (const g of Object.values(en.groups)) for (const x of g) assert.ok(profiles.has(x.creature), e.id + " encounter creature " + x.creature);
  }
});
test("the notes and creature notes an event names are kept and drawn as links the Reference opens; one the app cannot open is plain text", () => {
  const file = { version: 1, areas: [{ id: "a", title: "A", events: [{ id: "e", title: "E", notes: ["Storyline/Chapter I.md", "Places/Gone.md", 5, "<b>"], creatures: [{ name: "Snow Beast", note: "Monsters/Snow Beast.md" }, { name: "" }, { name: "Plain" }] }] }] };
  const e = AreaEvents.normalize(file, () => {}).areas[0].events[0];
  assert.deepEqual(e.notes, ["Storyline/Chapter I.md", "Places/Gone.md"]);
  assert.deepEqual(e.creatures, [{ name: "Snow Beast", note: "Monsters/Snow Beast.md" }, { name: "Plain" }]);
  const known = { "Storyline/Chapter I.md": { name: "Chapter I", url: "/content/Storyline/Chapter%20I.md" }, "Monsters/Snow Beast.md": { name: "Snow Beast", url: "/content/Monsters/Snow%20Beast.md" } };
  const html = panel().eventHtml(e, "available", [], 1, {}, [], p => known[p] || null);
  assert.match(html, /<a class="wl" href="\/content\/Storyline\/Chapter%20I\.md" data-note="\/content\/Storyline\/Chapter%20I\.md">Chapter I<\/a>/);
  assert.match(html, /data-note="\/content\/Monsters\/Snow%20Beast\.md">Snow Beast<\/a>/);
  assert.match(html, /<li>Gone<\/li>/);
  assert.ok(!panel().eventHtml({ id: "x", title: "X" }, "available", [], 1).includes("<h5>Notes"));
});
