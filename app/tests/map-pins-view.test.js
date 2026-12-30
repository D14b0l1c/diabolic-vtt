// Run from repository root: node --test app/tests/map-pins-view.test.js
// The map pins on the page: the markers, the card and the DM's "Add a pin". The page's own file (map-pins-view.js) is
// loaded into a context with stand-in page pieces. No browser: what a real browser does with a stopped event, a captured
// pointer, the layout or the look of a marker is not run here.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const client = path.join(__dirname, "..", "client");
const read = name => fs.readFileSync(path.join(client, name), "utf8");
const html = read("index.html"), source = read("map-pins-view.js");
const IDS = ["stage", "board", "map", "pinCard", "pinCardRead", "pinCardTitle", "pinCardNote", "pinCardEdit", "pinCardStatus", "pinCardDelete", "pinCardClose",
  "pinTitle", "pinNote", "pinShown", "mapPinAdd", "mapPinStatus", "mapEditorOpen", "gridClickStart", "rulerBtn", "areaReveal", "areaHide"];
const MARKUP = `<img src=x onerror="alert(1)"> & <b>bold</b>`, NOTE = "<script>alert(2)</script>\nsecond line &amp;";

// A 1000 x 800 picture shown at its own size with its corner at the stage's corner, squares of 50 pixels.
function page({ role = "dm", pins } = {}) {
  const p = { sent: [], toasts: [], keys: [], markupSet: [], captured: [], confirmed: true, measuring: false, refuse: false };
  const element = id => {
    const attrs = {}, classes = new Set();
    let text = "";
    const el = { id, tagName: "DIV", hidden: false, value: "", checked: false, title: "", style: {}, children: [], listeners: [], attrs, parentNode: null,
      get textContent() { return text; }, set textContent(v) { text = String(v); },
      set innerHTML(v) { p.markupSet.push(v); }, set outerHTML(v) { p.markupSet.push(v); }, insertAdjacentHTML(where, v) { p.markupSet.push(v); },
      set className(v) { classes.clear(); for (const c of String(v).split(" ").filter(Boolean)) classes.add(c); }, get className() { return [...classes].join(" "); },
      focus() { p.focused = el; }, setAttribute(k, v) { attrs[k] = String(v); },
      classList: { toggle(c, on) { if (on) classes.add(c); else classes.delete(c); }, contains: c => classes.has(c) },
      addEventListener(type, fn, capture) { el.listeners.push({ type, fn, capture }); },
      appendChild(child) { el.children.push(child); child.parentNode = el; },
      replaceChildren(...list) { for (const c of el.children) c.parentNode = null; el.children = list; for (const c of list) c.parentNode = el; },
      setPointerCapture(pointerId) { p.captured.push(pointerId); },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 800, right: 1000, bottom: 800 }),
      // an event given to this piece's own listeners, as long as none stops it at once
      fire(type, more) {
        const e = { type, stopped: false, halted: false, prevented: false, target: { closest: () => null }, pointerType: "mouse", button: 0, pointerId: 1,
          preventDefault() { e.prevented = true; }, stopPropagation() { e.stopped = true; }, stopImmediatePropagation() { e.stopped = e.halted = true; }, ...more };
        if (typeof el["on" + type] === "function") el["on" + type](e);
        for (const l of el.listeners.filter(l => l.type === type)) { if (e.halted) break; l.fn(e); }
        return e;
      } };
    return el;
  };
  p.el = Object.fromEntries(IDS.map(id => [id, element(id)]));
  p.el.pinCard.hidden = true; p.el.pinCardEdit.hidden = true; // as in index.html
  const ctx = p.ctx = vm.createContext({
    console, me: { role, name: "Someone" }, state: { pins: pins === undefined ? undefined : { "/m": pins } },
    $: sel => p.el[sel.slice(1)], isDM: () => role === "dm", viewMap: () => p.map || "/m", cell: () => 50,
    toast: text => { p.toasts.push(text); }, confirm: text => { p.asked = text; return p.confirmed; },
    sendTold: async a => { p.sent.push(JSON.parse(JSON.stringify(a))); return { ok: !p.refuse }; },
    Ruler: { isOn: () => p.measuring, set: on => { p.measuring = on; } }, RevealAreasPanel: { cancel: () => { p.drawingArea = false; } },
    document: { createElement: tag => element(tag), addEventListener: (type, fn, capture) => p.keys.push({ type, fn, capture }) },
  });
  vm.runInContext(source, ctx);
  p.view = ctx.MapPinsView;
  p.set = list => { ctx.state = { pins: list ? { "/m": list } : undefined }; p.view.render(); };
  p.layer = () => p.el.board.children.find(c => c.attrs.id === "mapPins");
  p.markers = () => p.layer().children;
  p.key = (key, more) => { const e = { key, prevented: false, preventDefault() { e.prevented = true; }, stopImmediatePropagation() {}, stopPropagation() {}, ...more }; for (const l of p.keys.filter(l => l.type === "keydown")) l.fn(e); return e; };
  p.settle = () => new Promise(r => setImmediate(r)); // the answer to a sent action has been handled
  p.view.render();
  return p;
}
const shown = { id: "pin-a", x: 0.25, y: 0.5, title: MARKUP, note: NOTE }, plain = { id: "pin-b", x: 0.75, y: 0.25, title: "Old well", note: "Dry." };

test("index.html has the pin card for everyone and Add a pin in the DM's Map tab, and loads the file after the map tools", () => {
  const tab = html.slice(html.indexOf('<div class="tab dm-only" data-tab="map">'), html.indexOf('<div class="tab chat"'));
  assert.match(tab, /<button id="mapPinAdd" class="mini" type="button" aria-pressed="false" title="[^"]+">Add a pin<\/button>/);
  for (const id of IDS.filter(id => /^(pin|mapPin)/.test(id))) assert.equal(html.split(`id="${id}"`).length, 2, id + ": once");
  const card = html.slice(html.indexOf('<div id="pinCard" hidden>'), html.indexOf('<aside id="sidePanel"', html.indexOf('<div id="pinCard" hidden>')));
  assert.doesNotMatch(card, /dm-only/);
  for (const part of ['<label>Title <input id="pinTitle" maxlength="60"', '<label>Note <textarea id="pinNote" maxlength="2000"', '<input type="checkbox" id="pinShown"> Show to players', '<button id="pinSave" class="mini" type="submit">Save</button>', '<button id="pinCardDelete" class="mini" type="button">Delete</button>'])
    assert.ok(card.includes(part), part);
  const stage = html.slice(html.indexOf('<div id="stage">'), html.indexOf('<div id="pinCard"'));
  assert.ok(html.indexOf('<div id="stage">') > 0 && !stage.includes("<aside"), "the card comes right after the stage, beside it and not in it");
  const file = html.indexOf('<script src="map-pins-view.js"></script>');
  for (const earlier of ["app.js", "grid-alignment.js", "map-editor.js", "ruler.js", "reveal-areas.js", "player.js"]) assert.ok(html.indexOf(`<script src="${earlier}"></script>`) < file, earlier + " is loaded first");
  assert.match(read("app.js"), /if \(typeof MapPinsView === "object"\) MapPinsView\.render\(\);/, "drawn again whenever the tokens are");
  const css = read("style.css");
  assert.match(css, /#mapPins \{[^}]*pointer-events: none;[^}]*\}/, "the layer never takes a press itself");
  assert.match(css, /\.map-pin \{[^}]*border-radius: 50%;[^}]*pointer-events: auto;[^}]*\}/, "only a round marker does");
  assert.match(css, /\.map-pin\.unshown \{[^}]*dashed[^}]*\}/, "a pin players are not shown has a dashed ring");
  assert.match(css, /#board\.map-editing \.map-pin \{[^}]*pointer-events: none;[^}]*\}/, "and none while the wall editor is open");
  for (const rule of css.match(/[^{}\n]*(?:map-pin|mapPins|pinCard)[^{}]*\{[^}]*\}/g)) assert.doesNotMatch(rule, /shadow|gradient|filter|animation|transition|blur/, "flat: " + rule);
});

test("the card shows a title and a note as text, never as HTML", async () => {
  assert.doesNotMatch(source, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|createContextualFragment|DOMParser/);
  for (const role of ["player", "dm"]) {
    const p = page({ role, pins: [{ ...shown, ...(role === "dm" ? { shown: true } : {}) }] });
    const [m] = p.markers();
    assert.equal(m.attrs["aria-label"], "Pin: " + MARKUP); assert.equal(m.title, MARKUP);
    m.fire("click");
    assert.equal(p.el.pinCard.hidden, false);
    if (role === "player") {
      assert.equal(p.el.pinCardTitle.textContent, MARKUP); assert.equal(p.el.pinCardNote.textContent, NOTE);
      assert.deepEqual([p.el.pinCardRead.hidden, p.el.pinCardEdit.hidden], [false, true], "to read only");
    } else {
      assert.deepEqual([p.el.pinTitle.value, p.el.pinNote.value, p.el.pinShown.checked], [MARKUP, NOTE, true], "in the fields, as their values");
      assert.deepEqual([p.el.pinCardRead.hidden, p.el.pinCardEdit.hidden], [true, false]);
      p.el.pinCardEdit.fire("submit");
      await p.settle();
      assert.deepEqual(p.sent, [{ type: "pinUpdate", map: "/m", id: "pin-a", changes: { title: MARKUP, note: NOTE, shown: true } }], "and sent back as they are");
    }
    assert.deepEqual(p.markupSet, [], role + ": nothing was written into the page as HTML");
  }
});

test("a player's markers: one for each pin sent, a click opens and closes the card, a press never drags", () => {
  const p = page({ role: "player" });
  assert.deepEqual(p.markers(), [], "no pins: an empty layer");
  assert.equal(p.layer().parentNode, p.el.board, "the layer lies over the picture and moves with it");
  p.set([shown, plain]);
  const [a, b] = p.markers();
  assert.deepEqual([a.style.left, a.style.top, b.style.left, b.style.top], ["25%", "50%", "75%", "25%"]);
  assert.deepEqual([a.style.width, a.style.height], ["25px", "25px"], "half a square across");
  assert.ok(a.classList.contains("map-pin") && !a.classList.contains("unshown"));
  assert.deepEqual([a.attrs.role, a.attrs.tabindex], ["button", "0"]);
  // a press on a marker stays with the marker (the map is not dragged) and moves nothing
  const down = a.fire("pointerdown", { clientX: 250, clientY: 400 });
  assert.ok(down.stopped && !down.prevented);
  a.fire("pointermove", { clientX: 600, clientY: 600 }); a.fire("pointerup", { clientX: 600, clientY: 600 });
  assert.deepEqual([a.style.left, p.captured, p.sent], ["25%", [], []]);
  const right = a.fire("pointerdown", { button: 2 });
  assert.ok(!right.stopped, "another mouse button is not taken");
  // open, another, closed by a second click, by Close and by Escape
  b.fire("click");
  assert.equal(p.el.pinCardTitle.textContent, "Old well"); assert.equal(p.el.pinCardNote.textContent, "Dry.");
  assert.ok(p.markers()[1].classList.contains("open") && !p.markers()[0].classList.contains("open"));
  p.markers()[0].fire("click");
  assert.equal(p.el.pinCardTitle.textContent, MARKUP);
  p.markers()[0].fire("click");
  assert.equal(p.el.pinCard.hidden, true); assert.equal(p.el.pinCardTitle.textContent, "", "nothing is left in a closed card");
  const key = p.markers()[1].fire("keydown", { key: "Enter" });
  assert.ok(key.prevented); assert.equal(p.el.pinCard.hidden, false);
  p.el.pinCardClose.fire("click"); assert.equal(p.el.pinCard.hidden, true);
  p.markers()[1].fire("keydown", { key: " " }); assert.equal(p.el.pinCard.hidden, false);
  p.el.pinCard.fire("keydown", { key: "Escape" }); assert.equal(p.el.pinCard.hidden, true);
  // the open card follows what the DM changes, and closes when the pin is no longer sent
  p.markers()[1].fire("click");
  p.set([shown, { ...plain, title: "Old well (dry)", note: "Rope gone." }]);
  assert.deepEqual([p.el.pinCard.hidden, p.el.pinCardTitle.textContent, p.el.pinCardNote.textContent], [false, "Old well (dry)", "Rope gone."]);
  p.set([shown]);
  assert.equal(p.el.pinCard.hidden, true);
  p.markers()[0].fire("click"); p.map = "/other"; p.view.render();
  assert.deepEqual([p.el.pinCard.hidden, p.markers().length], [true, 0], "another room: its own pins only");
  // Add a pin is the DM's
  p.el.mapPinAdd.fire("click");
  assert.equal(p.view.isPlacing(), false); assert.deepEqual(p.toasts, []);
  for (const bad of [undefined, null, "pins", [shown], { "/m": "pins" }, { "/m": [null, 7, { id: 7, x: 0.5, y: 0.5 }, { id: "x", x: "0.5", y: 0.5 }] }]) {
    p.map = "/m"; p.ctx.state = { pins: bad }; p.view.render();
    assert.deepEqual(p.markers(), [], "a list that is not one draws nothing: " + JSON.stringify(bad));
  }
  assert.deepEqual(p.markupSet, []);
});

test("the DM sees hidden pins with a dashed ring, changes and deletes a pin from its card, and drags a marker to move it", async () => {
  const hidden = { ...plain, shown: false };
  const p = page({ pins: [{ ...shown, shown: true }, hidden] });
  assert.deepEqual(p.markers().map(m => m.classList.contains("unshown")), [false, true]);
  assert.equal(p.markers()[1].attrs["aria-label"], "Pin: Old well (not shown to players)");
  p.markers()[1].fire("click");
  assert.deepEqual([p.el.pinTitle.value, p.el.pinNote.value, p.el.pinShown.checked, p.el.pinCardDelete.textContent], ["Old well", "Dry.", false, "Delete"]);
  // a new view from the server while typing leaves the fields alone
  p.el.pinTitle.value = "Old well, now shown"; p.el.pinShown.checked = true;
  p.set([{ ...shown, shown: true }, hidden]);
  assert.equal(p.el.pinTitle.value, "Old well, now shown");
  // a refused save is said by sendTold and the card stays open
  p.refuse = true; p.el.pinCardEdit.fire("submit"); await p.settle();
  assert.equal(p.el.pinCard.hidden, false);
  p.refuse = false;
  const sub = p.el.pinCardEdit.fire("submit"); await p.settle();
  assert.ok(sub.prevented, "the page is not reloaded");
  assert.deepEqual(p.sent.at(-1), { type: "pinUpdate", map: "/m", id: "pin-b", changes: { title: "Old well, now shown", note: "Dry.", shown: true } });
  assert.equal(p.el.pinCard.hidden, true);
  // no title: nothing is sent
  p.markers()[1].fire("click"); p.el.pinTitle.value = "   "; p.sent.length = 0;
  p.el.pinCardEdit.fire("submit"); await p.settle();
  assert.deepEqual(p.sent, []); assert.equal(p.el.pinCardStatus.textContent, "Give the pin a title first.");
  // Delete asks first
  p.confirmed = false; p.el.pinCardDelete.fire("click"); await p.settle();
  assert.equal(p.asked, "Delete this pin?"); assert.deepEqual(p.sent, []); assert.equal(p.el.pinCard.hidden, false);
  p.confirmed = true; p.el.pinCardDelete.fire("click"); await p.settle();
  assert.deepEqual(p.sent, [{ type: "pinRemove", map: "/m", id: "pin-b" }]); assert.equal(p.el.pinCard.hidden, true);
  // drag: nothing below 6 pixels, then the marker follows the pointer and one move is sent when it is let go
  p.sent.length = 0;
  let m = p.markers()[0];
  const down = m.fire("pointerdown", { clientX: 250, clientY: 400, pointerType: "touch" });
  assert.ok(down.stopped); assert.deepEqual(p.captured, [1]);
  m.fire("pointermove", { clientX: 253, clientY: 402 });
  assert.equal(m.style.left, "25%");
  m.fire("pointermove", { clientX: 600, clientY: 200, pointerId: 2 });
  assert.equal(m.style.left, "25%", "another pointer does not move it");
  m.fire("pointermove", { clientX: 600, clientY: 200 });
  assert.deepEqual([m.style.left, m.style.top], ["60%", "25%"]);
  p.set([{ ...shown, shown: true }, hidden]);
  assert.equal(p.markers()[0], m, "a new view in the middle of a drag does not take the marker away");
  m.fire("pointermove", { clientX: 5000, clientY: -40 });
  assert.deepEqual([m.style.left, m.style.top], ["100%", "0%"], "kept on the picture");
  m.fire("pointermove", { clientX: 500, clientY: 600 });
  m.fire("pointerup", { clientX: 500, clientY: 600 }); m.fire("click");
  assert.deepEqual(p.sent, [{ type: "pinMove", map: "/m", id: "pin-a", x: 0.5, y: 0.75 }]);
  assert.equal(p.el.pinCard.hidden, true, "letting go after a drag does not open the card");
  assert.notEqual(p.markers()[0], m, "drawn again");
  assert.deepEqual([p.markers()[0].style.left, p.markers()[0].style.top], ["50%", "75%"], "where it was dropped");
  // a drag the browser takes away moves nothing
  m = p.markers()[1]; p.sent.length = 0;
  m.fire("pointerdown", { clientX: 750, clientY: 200 }); m.fire("pointermove", { clientX: 100, clientY: 100 }); m.fire("pointercancel");
  assert.deepEqual(p.sent, []); assert.equal(p.markers()[1].style.left, "75%");
  // a press that does not move is a click: the card opens
  m = p.markers()[1];
  m.fire("pointerdown", { clientX: 750, clientY: 200 }); m.fire("pointerup", { clientX: 750, clientY: 200 }); m.fire("click");
  assert.equal(p.el.pinCard.hidden, false); assert.deepEqual(p.sent, []);
  assert.deepEqual(p.markupSet, []);
});

test("Add a pin: the next press on the picture places it and opens its card to fill in", async () => {
  const p = page({ pins: [] });
  p.measuring = p.drawingArea = true;
  p.el.mapPinAdd.fire("click");
  assert.equal(p.view.isPlacing(), true); assert.equal(p.measuring, false, "measuring ends: both want the next press");
  assert.equal(p.drawingArea, false, "and so does an area the DM was about to draw");
  assert.equal(p.el.mapPinAdd.attrs["aria-pressed"], "true"); assert.ok(p.el.stage.classList.contains("pinning"));
  assert.equal(p.el.mapPinStatus.textContent, "Click the map where the pin goes. Esc cancels.");
  assert.ok(p.el.stage.listeners.some(l => l.type === "pointerdown" && l.capture === true), "heard before the map's and the tokens' own handlers");
  for (const part of ["#initBar", "#tokCard", "#roomJump", "#drawerBtn", "#heroPreviewBanner", ".map-pin"]) {
    const e = p.el.stage.fire("pointerdown", { clientX: 100, clientY: 100, target: { closest: list => list.split(",").includes(part) ? {} : null } });
    assert.ok(!e.stopped && !e.prevented, part + " keeps its own presses");
  }
  assert.ok(!p.el.stage.fire("pointerdown", { clientX: 100, clientY: 100, button: 2 }).stopped);
  const outside = p.el.stage.fire("pointerdown", { clientX: 1100, clientY: 100 });
  assert.ok(outside.stopped); assert.equal(p.view.isPlacing(), true);
  assert.equal(p.el.mapPinStatus.textContent, "That click was outside the map picture. Click on the picture.");
  const down = p.el.stage.fire("pointerdown", { clientX: 400, clientY: 200, pointerType: "touch" });
  assert.ok(down.stopped && down.prevented, "no token is picked up and the map is not dragged");
  assert.equal(p.view.isPlacing(), false); assert.equal(p.el.mapPinAdd.attrs["aria-pressed"], "false");
  assert.deepEqual(p.sent, [], "nothing is sent until it is saved");
  assert.equal(p.markers().length, 1);
  assert.deepEqual([p.markers()[0].style.left, p.markers()[0].style.top, p.markers()[0].attrs["aria-label"]], ["40%", "25%", "New pin"]);
  assert.ok(p.markers()[0].classList.contains("unshown"), "not shown to players unless the DM says so");
  assert.deepEqual([p.el.pinCard.hidden, p.el.pinCardEdit.hidden, p.el.pinTitle.value, p.el.pinNote.value, p.el.pinShown.checked, p.el.pinCardDelete.textContent], [false, false, "", "", false, "Discard"]);
  assert.equal(p.focused, p.el.pinTitle);
  const next = p.el.stage.fire("pointerdown", { clientX: 100, clientY: 100 });
  assert.ok(!next.stopped, "presses belong to the map again");
  p.el.pinTitle.value = "Trap door"; p.el.pinNote.value = "DC 15"; p.el.pinShown.checked = true;
  p.el.pinCardEdit.fire("submit"); await p.settle();
  assert.deepEqual(p.sent, [{ type: "pinAdd", map: "/m", x: 0.4, y: 0.25, title: "Trap door", note: "DC 15", shown: true }]);
  assert.deepEqual([p.el.pinCard.hidden, p.markers().length], [true, 0], "the saved pin comes back from the server");
  // Discard, Escape and a change of map throw an unsaved pin away
  p.sent.length = 0;
  p.el.mapPinAdd.fire("click"); p.el.stage.fire("pointerdown", { clientX: 500, clientY: 400 });
  p.el.pinCardDelete.fire("click");
  assert.deepEqual([p.el.pinCard.hidden, p.markers().length, p.sent.length], [true, 0, 0]);
  p.el.mapPinAdd.fire("click"); p.el.stage.fire("pointerdown", { clientX: 500, clientY: 400 });
  p.map = "/other"; p.view.render();
  assert.deepEqual([p.el.pinCard.hidden, p.markers().length], [true, 0]);
  p.el.mapPinAdd.fire("click"); assert.equal(p.view.isPlacing(), true);
  const esc = p.key("Escape");
  assert.ok(esc.prevented); assert.equal(p.view.isPlacing(), false);
  p.el.mapPinAdd.fire("click"); p.el.mapPinAdd.fire("click");
  assert.equal(p.view.isPlacing(), false, "the button switches it off again");
});

test("placing steps aside for the wall editor, the two-click alignment, Measure and an area drawn by hand", () => {
  const p = page({ pins: [] });
  const REFUSED = "Close the wall editor or finish lining up the grid first.";
  p.ctx.MapEditorPanel = { session: {} };
  p.el.mapPinAdd.fire("click");
  assert.equal(p.view.isPlacing(), false); assert.deepEqual(p.toasts, [REFUSED]);
  p.ctx.MapEditorPanel.session = null; p.ctx.clickAlign = { points: [] };
  p.el.mapPinAdd.fire("click");
  assert.equal(p.view.isPlacing(), false); assert.deepEqual(p.toasts, [REFUSED, REFUSED]);
  p.ctx.clickAlign = null;
  for (const id of ["mapEditorOpen", "gridClickStart", "rulerBtn", "areaReveal", "areaHide"]) {
    p.el.mapPinAdd.fire("click"); assert.equal(p.view.isPlacing(), true);
    p.el[id].fire("click");
    assert.equal(p.view.isPlacing(), false, id + " ends placing");
  }
  // M switched Measure on while placing
  p.el.mapPinAdd.fire("click"); p.measuring = true; p.key("m");
  assert.equal(p.view.isPlacing(), false);
  p.measuring = false;
  // the editor opened some other way while placing: the next press ends placing and goes to the editor
  p.el.mapPinAdd.fire("click"); p.ctx.MapEditorPanel.session = {};
  const e = p.el.stage.fire("pointerdown", { clientX: 100, clientY: 100 });
  assert.ok(!e.stopped && !e.prevented); assert.equal(p.view.isPlacing(), false);
  assert.deepEqual([p.markers().length, p.el.pinCard.hidden, p.sent.length], [0, true, 0]);
});

test("Add a pin dismisses the monster card, turning it off does not", () => {
  const p = page();
  let calls = 0;
  p.ctx.dismissMonsterPanel = () => { calls++; };
  p.el.mapPinAdd.fire("click");
  assert.equal(calls, 1);
  p.el.mapPinAdd.fire("click");
  assert.equal(calls, 1);
});

test("the die of the campaign is drawn as a die with its name under it, and opens like any pin", () => {
  const p = page({ role: "player" });
  p.set([{ ...shown, mark: "die" }, plain]);
  const [die, other] = p.markers();
  assert.ok(die.classList.contains("die") && !other.classList.contains("die"));
  assert.deepEqual([die.style.width, die.children.map(c => c.textContent), other.children], ["45px", ["", "", "", "", "", shown.title], []]);
  die.fire("click"); assert.equal(p.el.pinCard.hidden, false);
  assert.match(read("style.css"), /body:not\(\.dm\) \.map-pin\.die \{ min-width: calc\(44px/, "a fingertip or more on every player's screen");
});
