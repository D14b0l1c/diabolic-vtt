// Run from repository root: node --test app/tests/panel-resize.test.js
// The Scene panel and the menu can be dragged wider or narrower by their inner edge: at least 240 pixels, at most 45% of the
// window, remembered per panel in this browser, ignored on phones, and the map is fitted again after a change.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Resize = require("../client/panel-resize.js");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8").replace(/\r/g, "");
const memory = (start = {}) => { const m = new Map(Object.entries(start)); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), map: m }; };

test("a width stays between 240 pixels and 45% of the window", () => {
  assert.equal(Resize.clamp(100, 1600), 240);
  assert.equal(Resize.clamp(500, 1600), 500);
  assert.equal(Resize.clamp(900, 1600), 720);
  assert.equal(Resize.clamp(400, 500), 240, "a window too small for 45% still gets the minimum");
  assert.equal(Resize.clamp("x", 1600), null);
  assert.equal(Resize.clamp(300, 0), null);
});

test("the remembered width is used on a wide screen and ignored on a phone", () => {
  const store = memory();
  assert.equal(Resize.widthFor(store, "menu", 1600, false), "", "nothing remembered: the style sheet's width");
  Resize.store(store, "menu", 480.4);
  assert.equal(store.getItem("dvtt-width-menu"), "480");
  assert.equal(Resize.widthFor(store, "menu", 1600, false), "480px");
  assert.equal(Resize.widthFor(store, "menu", 1000, false), "450px", "a narrower window keeps the panel within its share");
  assert.equal(Resize.widthFor(store, "menu", 1600, true), "", "phones ignore it");
  assert.equal(Resize.widthFor(store, "scene", 1600, false), "", "each panel has its own");
  assert.equal(Resize.widthFor(memory({ "dvtt-width-scene": "wide" }), "scene", 1600, false), "");
  Resize.store(store, "menu", null);
  assert.equal(store.getItem("dvtt-width-menu"), null);
});

test("a drag measures from the panel's outer edge: the Scene panel's left, the menu's right", () => {
  assert.equal(Resize.dragWidth("scene", { left: 0, right: 340 }, 400), 400);
  assert.equal(Resize.dragWidth("menu", { left: 1280, right: 1600 }, 1100), 500);
});

// ---------- in a stand-in page ----------
function page({ width = 1600, isPhone = false, store = memory() } = {}) {
  const listeners = {}, fits = [], rootStyle = {};
  const el = (name, rect) => {
    const e = { name, style: { width: "" }, attrs: {}, handlers: {}, classes: new Set(), placed: null,
      getBoundingClientRect: () => { const w = parseFloat(e.style.width) || rect.width; return rect.side === "left" ? { left: 0, right: w, width: w } : { left: width - w, right: width, width: w }; },
      setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, fn) { this.handlers[t] = fn; }, removeEventListener(t) { delete this.handlers[t]; },
      setPointerCapture() {}, after(g) { g.placed = "after " + name; grips.push(g); }, before(g) { g.placed = "before " + name; grips.push(g); } };
    e.classList = { add: c => e.classes.add(c), remove: c => e.classes.delete(c) };
    return e;
  };
  const grips = [];
  const scene = el("scene", { side: "left", width: 340 }), menu = el("menu", { side: "right", width: 320 });
  const doc = {
    documentElement: { style: { setProperty: (k, v) => { rootStyle[k] = v; }, removeProperty: k => { delete rootStyle[k]; } } },
    querySelector: s => (s === "#app" ? { querySelector: () => menu } : s === "#scene" ? scene : null),
    createElement: () => el("grip", { side: "left", width: 6 }),
  };
  const win = { get innerWidth() { return width; }, localStorage: store, addEventListener: (t, fn) => { listeners[t] = fn; } };
  const phone = { now: isPhone };
  Resize.attach(doc, win, { phone: () => phone.now, refit: () => fits.push(1) });
  const grip = n => grips.find(g => g.placed.endsWith(n));
  const drag = (n, ...xs) => { const g = grip(n); g.handlers.pointerdown({ pointerType: "mouse", button: 0, pointerId: 1, preventDefault() {} }); if (!g.handlers.pointermove) return; for (const x of xs) g.handlers.pointermove({ clientX: x }); g.handlers.pointerup(); };
  return { scene, menu, grips, grip, drag, fits, store, rootStyle, phone, resize(w) { width = w; listeners.resize(); } };
}

test("each panel gets a handle on the edge that faces the map; only the DM has the Scene panel's", () => {
  const p = page();
  assert.deepEqual(p.grips.map(g => g.placed), ["after scene", "before menu"]);
  assert.match(p.grip("scene").className, /panel-grip scene dm-only/);
  assert.equal(p.grip("menu").attrs.role, "separator");
  assert.equal(p.grip("menu").tabIndex, 0);
});

test("dragging changes the width, remembers it, and fits the map again", () => {
  const p = page();
  p.drag("menu", 1200, 1100);
  assert.equal(p.menu.style.width, "500px");
  assert.equal(p.store.getItem("dvtt-width-menu"), "500");
  assert.equal(p.rootStyle["--menu-width"], "500px", "the monster card moves clear of the wider menu");
  assert.equal(p.fits.length, 1, "the map is fitted once, when the drag ends");
  p.drag("scene", 2000);
  assert.equal(p.scene.style.width, "720px", "never more than 45% of the window");
  p.drag("scene", 10);
  assert.equal(p.scene.style.width, "240px", "never less than 240 pixels");
  // the arrow keys, and a double-click for the normal width
  p.grip("menu").handlers.keydown({ key: "ArrowLeft", preventDefault() {} });
  assert.equal(p.menu.style.width, "516px", "the menu grows towards the map");
  p.grip("menu").handlers.dblclick();
  assert.deepEqual([p.menu.style.width, p.store.getItem("dvtt-width-menu"), p.rootStyle["--menu-width"]], ["", null, undefined]);
});

test("a reload restores the widths; a phone ignores them and a drag does nothing there", () => {
  const store = memory({ "dvtt-width-scene": "420", "dvtt-width-menu": "380" });
  const p = page({ store });
  assert.deepEqual([p.scene.style.width, p.menu.style.width], ["420px", "380px"]);
  p.resize(800); p.phone.now = true; p.resize(800);
  assert.deepEqual([p.scene.style.width, p.menu.style.width], ["", ""], "the drawers keep their own sizes");
  p.drag("menu", 100);
  assert.equal(p.menu.style.width, "");
  assert.equal(store.getItem("dvtt-width-menu"), "380", "the desktop width is kept for later");
  const phonePage = page({ store, isPhone: true });
  assert.equal(phonePage.menu.style.width, "");
});

test("the page loads it after app.js, and the handles are styled, hidden on phones and with a hidden panel", () => {
  const html = read("client/index.html"), css = read("client/style.css");
  assert.ok(html.indexOf('<script src="panel-resize.js"></script>') > html.indexOf('<script src="app.js"></script>'));
  assert.match(css, /@media \(max-width: 900px\) \{ \.panel-grip \{ display: none; \} \}/);
  assert.match(css, /#scene\[hidden\] \+ \.panel-grip, body\.menu-closed \.panel-grip\.menu \{ display: none; \}/);
  assert.match(css, /#mpanel \{ right: calc\(var\(--menu-width, var\(--menu-normal, 320px\)\) \+ 10px\); \}/);
});

test("Home on a handle puts the panel back to its normal width, and the handle tells a screen reader the width", () => {
  const p = page();
  p.drag("menu", 1100);
  assert.deepEqual([p.grip("menu").attrs["aria-valuenow"], p.grip("menu").attrs["aria-valuemin"], p.grip("menu").attrs["aria-valuemax"]], ["500", "240", "720"]);
  let stopped = false;
  p.grip("menu").handlers.keydown({ key: "Home", preventDefault() { stopped = true; } });
  assert.equal(stopped, true);
  assert.deepEqual([p.menu.style.width, p.store.getItem("dvtt-width-menu")], ["", null]);
  assert.equal(p.grip("menu").attrs["aria-valuenow"], "320", "the normal width of the style sheet");
  assert.match(p.grip("scene").attrs["aria-label"], /Home for the normal width/);
  assert.deepEqual(Resize.values(333.4, 1000), { now: 333, min: 240, max: 450 });
  assert.deepEqual(Resize.values(240, 400), { now: 240, min: 240, max: 240 }, "a narrow window: the range never ends below the minimum");
});
