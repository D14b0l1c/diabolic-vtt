// Run from repository root: node --test app/tests/new-interface-home.test.js
// The first screen of the new interface is built here from start to end in a small page of its own (client/shell/sections.js
// with the real shared parts of client/shell/parts.js), and used as a person uses it: Home's buttons, the gear, Back, Esc.
// A mistake anywhere in the building stops the whole first screen, so the building itself must run in a test.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");

// ---------- a page small enough to read: elements, a few kinds of selector, events ----------
const dash = s => s.replace(/[A-Z]/g, c => "-" + c.toLowerCase());
class El {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.attrs = {}; this.children = []; this.parentNode = null; this.text = ""; this.handlers = {}; this.value = "";
    this.dataset = new Proxy({}, { get: (_, k) => this.attrs["data-" + dash(String(k))], set: (_, k, v) => { this.attrs["data-" + dash(String(k))] = String(v); return true; } });
    this.classList = { contains: c => this.classes().includes(c), add: c => { if (!this.classes().includes(c)) this.attrs.class = [...this.classes(), c].join(" "); },
      toggle: (c, on) => { const has = this.classes().includes(c), want = on === undefined ? !has : !!on; this.attrs.class = this.classes().filter(x => x !== c).concat(want ? [c] : []).join(" "); return want; } }; }
  classes() { return (this.attrs.class || "").split(/\s+/).filter(Boolean); }
  get id() { return this.attrs.id || ""; }
  get hidden() { return "hidden" in this.attrs; } set hidden(v) { if (v) this.attrs.hidden = ""; else delete this.attrs.hidden; }
  get textContent() { return this.text + this.children.map(c => c.textContent).join(""); } set textContent(v) { for (const c of this.children) c.parentNode = null; this.children = []; this.text = String(v); }
  setAttribute(k, v) { this.attrs[k] = String(v); } getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; } removeAttribute(k) { delete this.attrs[k]; }
  take(x) { const e = x instanceof El ? x : Object.assign(new El("#text"), { text: String(x) }); if (e.parentNode) e.parentNode.children = e.parentNode.children.filter(c => c !== e); e.parentNode = null; return e; }
  put(at, list) { const own = list.map(x => this.take(x)); for (const e of own) e.parentNode = this; this.children.splice(at, 0, ...own); }
  append(...x) { this.put(this.children.length, x); } prepend(...x) { this.put(0, x); }
  before(...x) { const own = x.map(e => this.take(e)), p = this.parentNode; for (const e of own) e.parentNode = p; p.children.splice(p.children.indexOf(this), 0, ...own); }
  after(...x) { const own = x.map(e => this.take(e)), p = this.parentNode; for (const e of own) e.parentNode = p; p.children.splice(p.children.indexOf(this) + 1, 0, ...own); }
  replaceChildren(...x) { this.textContent = ""; this.append(...x); }
  addEventListener(type, fn) { (this.handlers[type] ||= []).push(fn); }
  send(type, more = {}) { const e = { type, target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...more }; for (const fn of this.handlers[type] || []) fn(e); return e; }
  click() { return this.send("click"); }
  focus() { El.focused = this; }
  all() { return this.children.filter(c => c.tagName !== "#TEXT").flatMap(c => [c, ...c.all()]); }
  is(part) { // one part of a selector: a tag, #id, .class, [name], [name=value], [name^=value]
    const m = part.match(/^([a-zA-Z][\w-]*)?((?:#[\w-]+|\.[\w-]+|\[[^\]]+\])*)$/); if (!m) throw new Error("selector not read: " + part);
    if (m[1] && this.tagName !== m[1].toUpperCase()) return false;
    for (const [t] of m[2].matchAll(/#[\w-]+|\.[\w-]+|\[[^\]]+\]/g)) {
      if (t[0] === "#") { if (this.id !== t.slice(1)) return false; } else if (t[0] === ".") { if (!this.classes().includes(t.slice(1))) return false; }
      else { const a = t.slice(1, -1).match(/^([\w-]+)(?:(\^?=)['"]?([^'"]*)['"]?)?$/), v = this.getAttribute(a[1]);
        if (v === null || (a[2] === "=" && v !== a[3]) || (a[2] === "^=" && !v.startsWith(a[3]))) return false; }
    }
    return true;
  }
  fits(sel, scope) { // descendant and child steps, read from the right
    const steps = sel.trim().replace(/\s*>\s*/g, " > ").split(/\s+/); let at = [this];
    for (let i = steps.length - 1; i >= 0; i--) {
      const s = steps[i]; if (s === ">") continue;
      at = at.filter(e => (s === ":scope" ? e === scope : e.is(s))); if (!at.length) return false; if (!i) return true;
      const child = steps[i - 1] === ">";
      at = [...new Set(at.flatMap(e => { const up = []; for (let p = e.parentNode; p; p = p.parentNode) { up.push(p); if (child) break; } return up; }))];
    }
    return at.length > 0;
  }
  matches(sel) { return sel.split(/,(?![^\[]*\])/).some(s => this.fits(s, null)); }
  querySelectorAll(sel) { return this.all().filter(e => sel.split(/,(?![^\[]*\])/).some(s => e.fits(s, this))); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}
const make = (tag, attrs = {}, ...inside) => { const e = new El(tag); for (const [k, v] of Object.entries(attrs)) { if (k === "text") e.text = v; else e.setAttribute(k, v); } e.append(...inside); return e; };

// the first screen as index.html has it, as far as the sections read it; off: the builders that are switched off
function page({ off = [], version = { version: "9.8.7" }, running = null, search = "" } = {}) {
  const link = (id, href) => make("p", { class: "hint", id, ...(off.includes(id) ? { hidden: "" } : {}) }, make("a", { href, text: id }));
  const pressed = [];
  const dashboard = make("div", { id: "dashboard", hidden: "" }, make("button", { id: "dashBack" }), make("button", { "data-dash": "start" }), make("button", { "data-dash": "create" }),
    make("section", { "data-dash-panel": "start" }), make("section", { "data-dash-panel": "join" }), make("section", { "data-dash-panel": "create", hidden: "" }), make("ul", { id: "dashGames" }));
  const dm = make("button", { "data-role": "dm" }); dm.addEventListener("click", () => { pressed.push("dm"); dashboard.hidden = false; });
  dashboard.querySelector("#dashBack").addEventListener("click", () => { pressed.push("back"); dashboard.hidden = true; });
  const card = make("div", { class: "card" }, make("img", { class: "join-banner" }), make("div", { class: "join-strip" }, make("input", { id: "name" }), make("input", { id: "joinCode", hidden: "" }), dm), make("div", { id: "playChoice", hidden: "" }), dashboard);
  const join = make("div", { id: "join" }, card, link("toCharacters", "characters.html"), link("toMonsters", "monsters.html"), link("toHomebrew", "homebrew.html"), link("toMaps", "maps.html"));
  const body = make("body", {}, join), keys = [];
  const doc = { body, createElement: tag => new El(tag), querySelector: s => body.querySelector(s), querySelectorAll: s => body.querySelectorAll(s), addEventListener: (type, fn) => { if (type === "keydown") keys.push(fn); } };
  const went = [], location = { hash: "", pathname: "/", search }, put = how => (a, b, url) => { went.push(how + " " + url); location.hash = url; };
  const answers = { "/api/games/running": running || { id: "main", name: "Diabolic VTT" }, "/api/games": { games: [] }, "/api/auth/session": { mode: "trusted" }, "/api/version": version };
  const win = { location, history: { pushState: put("push"), replaceState: put("replace") }, addEventListener() {}, MutationObserver: class { observe() {} disconnect() {} },
    localStorage: { getItem: () => null, setItem() {} }, sessionStorage: { getItem: () => null }, getComputedStyle: () => ({ display: "block" }), setTimeout: () => 0, clearTimeout() {},
    fetch: async url => ({ ok: url in answers && answers[url] !== null, json: async () => answers[url] }) };
  const key = (k, target = body) => { const e = { key: k, target, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } }; for (const fn of keys) fn(e); return e; };
  return { doc, win, join, card, dashboard, pressed, went, key };
}
function built(options) {
  const p = page(options), was = globalThis.document;
  globalThis.document = p.doc; // the shared parts make their elements in the page they are loaded in
  try {
    const Parts = require("../client/shell/parts.js"), Sections = require("../client/shell/sections.js");
    p.sections = Sections.start(p.doc, p.win, Parts); p.Sections = Sections;
  } finally { globalThis.document = was; }
  p.use = fn => { const before = globalThis.document; globalThis.document = p.doc; try { return fn(); } finally { globalThis.document = before; } };
  p.view = () => p.join.dataset.uiView;
  p.tile = name => p.join.querySelectorAll(".ui-tile").find(a => a.querySelector("b").textContent === name);
  return p;
}

test("the first screen is built from start to end, and Home has its buttons, its gear and the version", async () => {
  const p = built();
  assert.ok(p.sections, "the building ran to its end");
  assert.equal(p.view(), "home");
  const tiles = p.join.querySelectorAll(".ui-tile");
  assert.deepEqual(tiles.map(a => a.querySelector("b").textContent), p.Sections.TILES.map(t => t[0]));
  assert.ok(tiles.every(a => !a.hidden && a.querySelector("img").getAttribute("alt") === ""), "each has a picture that says nothing twice");
  // one block: the buttons and what goes on are inside the card, before the dashboard; the gear is in it too
  const inCard = p.card.children.map(c => c.id || c.classes()[0]);
  assert.ok(inCard.indexOf("uiTiles") > inCard.indexOf("join-strip") && inCard.indexOf("uiTiles") < inCard.indexOf("dashboard"), inCard.join(" "));
  assert.equal(p.card.querySelector("#uiGear").getAttribute("aria-label"), "Settings");
  assert.ok(p.card.querySelector(".ui-home"), "what goes on is in the block");
  assert.equal(p.join.querySelector("#uiContinueBox").hidden, true, "nothing about going on before the server has said that there is a game");
  // a builder's button has that builder's own address
  assert.deepEqual(["Maps", "Characters", "Monsters", "Homebrew"].map(n => p.tile(n).getAttribute("href")), ["maps.html", "characters.html", "monsters.html", "homebrew.html"]);
  await p.sections.fill();
  assert.equal(p.join.querySelector("#uiVersion").textContent, "Version 9.8.7");
  assert.equal(p.join.querySelector("#uiContinueBox").hidden, true, "no game yet: no Continue part, the Play button is the way in");
  const open = built({ running: { id: "g-1", name: "Friday group", title: "Friday group", needsCode: true } });
  await open.sections.fill();
  assert.equal(open.join.querySelector("#uiContinueBox").hidden, false);
  assert.equal(open.join.querySelector("#uiContinueLine").textContent, "Friday group is open."); assert.equal(open.join.querySelector("#uiContinue").textContent, "Continue");
  assert.equal(p.join.querySelector("#uiBack").hidden, true, "Home has no Back");
});

test("a button of Home opens its section, and Back, Esc and the gear work", () => {
  const p = built();
  for (const [name, view] of [["Play", "play"], ["Create", "create"], ["Library", "library"]]) {
    const e = p.use(() => p.tile(name).click());
    assert.equal(p.view(), view, name); assert.ok(e.defaultPrevented, "it opens in place");
    assert.equal(p.join.querySelector("#uiBack").hidden, false, view + " has Back");
    assert.equal(p.join.querySelector("h1").textContent, p.Sections.SECTIONS.find(s => s[0] === view)[2]);
    p.use(() => p.join.querySelector("#uiBack").click());
    assert.equal(p.view(), "home", "Back from " + view);
  }
  // Play is where a name is typed: the box has the keyboard when Play opens
  p.use(() => p.tile("Play").click()); assert.equal(El.focused.getAttribute("id"), "name"); p.use(() => p.join.querySelector("#uiBack").click());
  assert.ok(p.went.includes("push #play") && p.went.includes("push #home"), "a person's step is one the browser's Back takes back: " + p.went.join(", "));
  p.use(() => p.join.querySelector("#uiGear").click());
  assert.equal(p.view(), "settings");
  const typing = p.use(() => p.key("Escape", p.join.querySelector("#name")));
  assert.equal(p.view(), "settings", "Escape in a box is the box's own"); assert.equal(typing.defaultPrevented, false);
  p.use(() => p.key("Escape"));
  assert.equal(p.view(), "home", "Escape goes one step back");
  assert.equal(p.use(() => p.key("Escape")).defaultPrevented, false, "on Home Escape is left alone");
  // a builder's button is a plain link: the page goes there by itself
  assert.equal(p.use(() => p.tile("Maps").click()).defaultPrevented, false); assert.equal(p.view(), "home");
});

test("Campaigns opens the campaigns of Create, and Back goes out of them one step at a time", () => {
  const p = built();
  p.use(() => p.tile("Campaigns").click());
  assert.equal(p.view(), "create"); assert.deepEqual(p.pressed, ["dm"], "the dashboard was opened for its Create part");
  p.use(() => p.join.querySelector("#uiBack").click());
  assert.equal(p.view(), "create", "first out of the campaigns"); assert.equal(p.dashboard.hidden, true);
  p.use(() => p.join.querySelector("#uiBack").click());
  assert.equal(p.view(), "home");
});

test("a builder that is switched off has no button on Home", () => {
  const p = built({ off: ["toMaps", "toMonsters"] });
  assert.deepEqual(p.join.querySelectorAll(".ui-tile").filter(a => a.hidden).map(a => a.querySelector("b").textContent), ["Maps", "Monsters"]);
  assert.equal(p.tile("Characters").hidden, false);
});

test("a link with a join code opens Play at once, with the keyboard in the name box; without one Home shows", () => {
  const p = built({ search: "?code=ABC234" });
  assert.equal(p.view(), "play"); p.use(() => p.sections.shown()); assert.equal(El.focused.getAttribute("id"), "name");
  assert.equal(p.join.querySelector("#uiBack").hidden, false, "and Back leads to Home");
  assert.equal(built().view(), "home");
});
