// Run from repository root: node --test app/tests/player-journal.test.js
// The Journal (client/player-journal.js): a player's read-only list of the pins shared on the maps their hero has visited and
// the revealed clues, all written as text; the DM's "This room notes" button that opens the Scene panel at This room. The
// page's file is loaded into a context with stand-in page pieces; what the server sends is in map-pins-server.test.js.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const client = path.join(__dirname, "..", "client");
const read = name => fs.readFileSync(path.join(client, name), "utf8").replace(/\r/g, "");

function node(tag) {
  const el = { tag, hidden: false, open: false, children: [], className: "", textContent: "", value: 0, listeners: {}, markup: [],
    set innerHTML(v) { el.markup.push(String(v)); el.children = []; },
    appendChild(c) { el.children.push(c); return c; }, setAttribute(k, v) { (el.attrs = el.attrs || {})[k] = v; }, addEventListener(type, fn) { el.listeners[type] = fn; },
    closest: q => (q === "section" ? el.section : null), scrollIntoView(o) { el.scrolled = o; } };
  return el;
}
const flat = el => [el, ...el.children.flatMap(flat)];
const MAPS = [{ url: "/hall", name: "Great Hall" }, { url: "/crypt", name: "Crypt" }];

function page(role, state) {
  const box = node("section"), link = node("button"), scene = node("aside"), notes = node("div"), opened = [];
  notes.section = node("section"); scene.hidden = true;
  const els = { "#playerJournal": box, "#thisRoomNotes": link, "#scene": scene, "#roomNotes": notes };
  const ctx = vm.createContext({ $: q => els[q] || null, document: { createElement: node }, state, catalog: { maps: MAPS }, isDM: () => role === "dm",
    sceneOpen: open => { opened.push(open); scene.hidden = !open; }, renderAll: () => {} });
  vm.runInContext(read("player-journal.js"), ctx);
  return { box, link, scene, notes, opened, ctx, draw: () => vm.runInContext("renderAll()", ctx) };
}

test("the player's Journal: the pins of this room and of the other rooms visited, by room, then the revealed clues, as text", () => {
  const evil = "<img src=x onerror=alert(1)>";
  const p = page("player", { pins: { "/hall": [{ id: "p1", x: 0.1, y: 0.1, title: "Portrait", note: "Eyes follow you" }] },
    journal: { pins: [{ map: "/crypt", title: evil, note: "line one\nline two" }, { map: "/crypt", title: "Bones", note: "" }] },
    campaign: { round: 1, essenceCount: 1, revealedClues: [{ n: 2, title: "Diary page" }] } });
  p.draw();
  assert.equal(p.box.hidden, false);
  assert.deepEqual(p.box.markup, [""], "nothing is ever written as HTML");
  const all = flat(p.box);
  assert.equal(all.find(e => e.tag === "summary").textContent, "Journal (4)");
  assert.deepEqual(all.filter(e => e.tag === "h4").map(e => e.textContent), ["Great Hall", "Crypt", "Clues"]);
  assert.deepEqual(all.filter(e => e.tag === "b").map(e => e.textContent), ["Portrait", evil, "Bones"]);
  assert.deepEqual(all.filter(e => e.className === "pj-note").map(e => e.textContent), ["Eyes follow you", "line one\nline two"]);
  assert.deepEqual(all.filter(e => e.tag === "li").map(e => [e.value, e.textContent]), [[2, "Diary page"]]);
  // the fold stays as the player left it across updates
  const fold = all.find(e => e.tag === "details");
  assert.equal(fold.open, false);
  fold.open = true; fold.listeners.toggle();
  p.ctx.state = { campaign: { revealedClues: [] } }; p.draw();
  const again = flat(p.box);
  assert.equal(again.find(e => e.tag === "details").open, true);
  assert.equal(again.find(e => e.tag === "summary").textContent, "Journal (0)");
  assert.match(again.find(e => e.className === "hint").textContent, /^Nothing yet/);
  assert.equal(p.link.hidden, true, "players have no This room notes button");
});

test("what was said to the hero is listed with how it begins, so two lines of one speaker can be told apart", () => {
  const p = page("player", { granted: [
    { id: "g1", kind: "said", name: "The host says", at: 1, words: "Welcome, dear guests. Your costumes have become real for one night only." },
    { id: "g2", kind: "said", name: "The host says", at: 2, words: "Among the portraits you find one you had not noticed before." },
    { id: "g3", kind: "picture", name: "Old map", at: 3 }] });
  p.draw();
  const rows = flat(p.box).filter(e => e.className === "gv-mine").map(r => r.children.map(c => c.textContent).join(""));
  assert.deepEqual(rows, ["Open Old map", "Open The host says: Among the portraits you find one you had not…", "Open The host says: Welcome, dear guests. Your costumes have become…"]);
  assert.deepEqual(flat(p.box).filter(e => e.tag === "button").map(e => e.attrs["data-key"]), ["g3", "g2", "g1"], "each opens its own entry");
});

test("the DM has no Journal section, and This room notes opens the Scene panel at This room", () => {
  const p = page("dm", { pins: { "/hall": [{ id: "p1", title: "Secret", note: "", shown: false }] } });
  p.draw();
  assert.equal(p.box.hidden, true); assert.equal(p.box.children.length, 0);
  assert.equal(p.link.hidden, false);
  p.link.onclick();
  assert.deepEqual(p.opened, [true]);
  assert.equal(JSON.stringify(p.notes.section.scrolled), JSON.stringify({ block: "start" }));
  p.link.onclick();
  assert.deepEqual(p.opened, [true], "an open panel stays open");
  const player = page("player", {});
  player.ctx.isDM = () => false;
  vm.runInContext("PlayerJournal.openRoomNotes()", player.ctx);
  assert.deepEqual(player.opened, []);
});

test("the Journal sits in My hero, the DM's button in the room line, and the file is loaded after app.js", () => {
  const html = read("index.html");
  assert.match(html, /<section id="playerCampaign" class="player-only" hidden><\/section>\s*<section id="playerJournal" class="player-only" hidden><\/section>/);
  assert.match(html, /<div class="room">[^\n]*<button id="thisRoomNotes" class="mini dm-only"[^>]*hidden>This room notes<\/button><\/div>/);
  assert.ok(html.indexOf(`<script src="player-journal.js">`) > html.indexOf(`<script src="app.js">`));
});
