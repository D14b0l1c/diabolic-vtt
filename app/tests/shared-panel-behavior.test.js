// Run from repository root: node --test app/tests/shared-panel-behavior.test.js
// The shared behaviour of panels, cards and windows (client/ui-panels.js, client/ui-dialogs.js, the tab roles of
// client/ui-navigation.js): hide/show buttons say whether their panel is open, the DM's Scene fold-outs are remembered in
// the browser, Escape closes things in one order, and every window is a dialog that takes and gives back the focus.
// Stand-in pages, no browser.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Panels = require("../client/ui-panels.js");
const Dialogs = require("../client/ui-dialogs.js");
const read = f => fs.readFileSync(path.join(__dirname, "..", "client", f), "utf8").replace(/\r/g, "");
const memory = (start = {}) => { const m = new Map(Object.entries(start)); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };

// ---------- a tiny stand-in DOM ----------
function node(tag, props = {}) {
  const n = { tagName: tag.toUpperCase(), children: [], parentElement: null, attrs: {}, hidden: false, isConnected: true, handlers: {}, clicks: 0, ...props,
    setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k] ?? null; },
    addEventListener(t, fn) { (this.handlers[t] = this.handlers[t] || []).push(fn); },
    append(...kids) { for (const k of kids) { k.parentElement = this; this.children.push(k); } return this; },
    contains(x) { for (let p = x; p; p = p.parentElement) if (p === this) return true; return false; },
    all() { return this.children.flatMap(c => [c, ...c.all()]); },
    matches(s) { return s.split(",").map(x => x.trim()).some(one => match(this, one)); },
    querySelectorAll(s) { return this.all().filter(e => e.matches(s)); },
    querySelector(s) { return this.querySelectorAll(s)[0] || null; },
    closest(s) { for (let p = this; p; p = p.parentElement) if (p.matches && p.matches(s)) return p; return null; },
    focus() { focusLog.at = this; }, click() { this.clicks++; if (this.onclick) this.onclick(); } };
  return n;
}
const focusLog = { at: null };
// enough of a selector: tag, #id, .class, [attr], [attr="v"], :not([disabled]), and "a b" for descendants
function match(el, sel) {
  const parts = sel.trim().split(/\s+/);
  if (parts.length > 1) { if (!match(el, parts.at(-1))) return false; const up = parts.slice(0, -1).join(" "); for (let p = el.parentElement; p; p = p.parentElement) if (match(p, up)) return true; return false; }
  let s = sel;
  for (const m of [...s.matchAll(/:not\(\[([a-z-]+)(?:=([^\]]+))?\]\)/g)]) { const v = el.attrs[m[1]] ?? (m[1] === "disabled" && el.disabled ? "" : undefined); if (v !== undefined && (m[2] === undefined || v === m[2].replace(/"/g, ""))) return false; }
  s = s.replace(/:not\([^)]*\)\)?/g, "");
  for (const m of [...s.matchAll(/\[([a-z-]+)(?:="?([^\]"]*)"?)?\]/g)]) { const v = el.attrs[m[1]] ?? (m[1] === "id" && el.id ? el.id : undefined); if (v === undefined || (m[2] !== undefined && v !== m[2])) return false; }
  s = s.replace(/\[[^\]]*\]/g, "");
  const id = s.match(/#([\w-]+)/), cls = [...s.matchAll(/\.([\w-]+)/g)].map(m => m[1]), tag = s.match(/^[a-z][a-z0-9]*/i);
  if (id && el.id !== id[1]) return false;
  if (tag && el.tagName !== tag[0].toUpperCase()) return false;
  for (const c of cls) if (!(el.className || "").split(" ").includes(c)) return false;
  return !!(id || tag || cls.length || /\[/.test(sel));
}

// ---------- hide/show buttons ----------
test("each hide/show button says whether its panel is open, on a desktop and in a phone's drawer", () => {
  assert.deepEqual(Panels.expanded({ sceneHidden: false, menuClosed: false, drawerOpen: false, phone: false }),
    { sceneHide: true, sceneShow: true, menuHide: true, menuShow: true, drawerBtn: false });
  assert.deepEqual(Panels.expanded({ sceneHidden: true, menuClosed: true, drawerOpen: false, phone: false }),
    { sceneHide: false, sceneShow: false, menuHide: false, menuShow: false, drawerBtn: false });
  // a phone: the menu is the drawer, open or not, whatever the desktop's choice was
  assert.deepEqual(Panels.expanded({ sceneHidden: true, menuClosed: true, drawerOpen: true, phone: true }),
    { sceneHide: false, sceneShow: false, menuHide: true, menuShow: true, drawerBtn: true });
});

// ---------- the Scene panel's fold-outs ----------
test("the DM's Scene fold-outs are named by their place, remembered in this browser and restored on a reload", () => {
  const scene = node("aside", { id: "scene" });
  const combat = node("section", { id: "monsterCombat" }), outer = node("details"), inner1 = node("details"), inner2 = node("details");
  outer.append(inner1, inner2); combat.append(outer);
  const own = node("details", { id: "roomCheckPanel" });
  scene.append(combat, own);
  assert.deepEqual([outer, inner1, inner2, own].map(Panels.foldKey), ["monsterCombat/0", "monsterCombat/1", "monsterCombat/2", "roomCheckPanel"]);
  const store = memory();
  Panels.write(store, "monsterCombat/0", true); Panels.write(store, "roomCheckPanel", false);
  assert.deepEqual(JSON.parse(store.getItem(Panels.KEY)), { "monsterCombat/0": true, roomCheckPanel: false });
  own.open = true; inner1.open = true;
  Panels.restore([outer, inner1, inner2, own], Panels.read(store));
  assert.deepEqual([outer.open, inner1.open, own.open], [true, true, false], "a fold-out with nothing stored keeps the page's default");
  assert.deepEqual(Panels.read(memory({ [Panels.KEY]: "[1,2]" })), {}, "anything else stored is ignored");
  assert.deepEqual(Panels.read(memory({ [Panels.KEY]: "{" })), {});
});

test("the remembered layout, the panel widths and the settings are kept under different names in this browser", () => {
  const Settings = require("../client/ui-settings.js"), Resize = require("../client/panel-resize.js");
  const keys = [Panels.KEY, ...Object.values(Settings.KEYS), ...Object.values(Resize.PANELS), "dvtt-tab", "dvtt-maptab-mode", "dvtt-charfilter"];
  assert.equal(new Set(keys).size, keys.length);
  for (const k of keys) assert.match(k, /^dvtt-/);
});

// ---------- Escape for cards ----------
test("Escape with the focus in a card closes that card; the roll pop-up is read out in one line", () => {
  const card = node("div", { id: "tokCard" }), close = node("button", { attrs: { "data-a": "close" } }), field = node("input");
  card.append(close, field);
  const found = Panels.cardOf(field);
  assert.equal(found.el, card); assert.equal(found.el.querySelector(found.close), close);
  card.hidden = true; assert.equal(Panels.cardOf(field), null, "a hidden card is not closed again");
  assert.equal(Panels.cardOf(node("button")), null);
  assert.equal(Panels.toastText({ textContent: "  Attack \n 17 \n Natural 20! " }), "Attack 17 Natural 20!");
});

test("Escape order in the page: a window, then a card, then the map tools and the selection, then a phone's drawer", () => {
  const src = read("ui-panels.js");
  assert.match(src, /win\.addEventListener\("keydown",e=>\{\n      if\(e\.key!=="Escape"\)return;\n      hadSel=!!hooks\.selected\(\);/, "the card step listens before the page's own keys (capture)");
  assert.match(src, /\},true\);/);
  assert.match(src, /if\(e\.key!=="Escape"\|\|e\.defaultPrevented\|\|hadSel\|\|!hooks\.phone\(\)\|\|!body\.classList\.contains\("drawer-open"\)\)return;/, "the drawer only when nothing else took the key");
  // every map tool that takes Escape says so, so the drawer step leaves it alone
  for (const f of ["ruler.js", "reveal-areas.js", "map-pins-view.js", "map-drawings-view.js"]) assert.match(read(f), /Escape[^\n]*preventDefault\(\)/, f);
});

// ---------- windows ----------
function windows() {
  const body = node("body"), doc = { body, activeElement: null, getElementById: id => body.all().find(e => e.id === id) || null };
  Object.defineProperty(doc, "activeElement", { get: () => focusLog.at });
  return { body, doc };
}
test("an open window is a named dialog, takes the focus, and gives it back to what opened it when it closes", () => {
  const { body, doc } = windows();
  const opener = node("button", { id: "buildChar" }); body.append(opener); focusLog.at = opener;
  const api = Dialogs.attach(doc, null);
  const wiz = node("div", { id: "wiz" }), h2 = node("h2", { textContent: "Make a new hero" }), name = node("input", { id: "wzName" }), cancel = node("button", { id: "wzCancel" });
  wiz.append(h2, node("button", { attrs: {} }), name, cancel); body.append(wiz);
  assert.deepEqual(api.check(), ["wiz"]);
  assert.deepEqual([wiz.attrs.role, wiz.attrs["aria-modal"], wiz.attrs["aria-label"]], ["dialog", "true", "Make a new hero"]);
  assert.equal(focusLog.at, name, "the first field has the focus");
  wiz.isConnected = false; body.children.splice(body.children.indexOf(wiz), 1);
  assert.deepEqual(api.check(), []);
  assert.equal(focusLog.at, opener, "back to the button that opened it");
});

test("Tab stays inside the window; Escape clicks its own Close or Cancel button and nothing else hears the key", () => {
  const { body, doc } = windows();
  const sheet = node("div", { id: "sheet" }), first = node("input"), last = node("button", { id: "closeSheet" });
  sheet.append(first, last); body.append(sheet);
  const api = Dialogs.attach(doc, null);
  assert.equal(sheet.attrs["aria-label"], "Character sheet");
  const key = (k, shift) => ({ key: k, shiftKey: !!shift, preventDefault() { this.stopped = true; }, stopImmediatePropagation() { this.alone = true; } });
  focusLog.at = last; let e = key("Tab"); api.onKey(e); assert.deepEqual([focusLog.at, e.stopped], [first, true], "Tab from the last control goes to the first");
  focusLog.at = first; e = key("Tab", true); api.onKey(e); assert.equal(focusLog.at, last, "Shift+Tab from the first goes to the last");
  focusLog.at = first; e = key("Tab"); api.onKey(e); assert.equal(e.stopped, undefined, "Tab in the middle is the browser's");
  e = key("Escape"); api.onKey(e);
  assert.deepEqual([last.clicks, e.stopped, e.alone], [1, true, true]);
  // a builder form over the builder: the form is on top and Escape cancels the form only
  const bd = node("div", { id: "bd" }), bdClose = node("button", { id: "bdClose" }), form = node("div", { id: "bdForm" }), cancel = node("button", { attrs: { "data-form": "cancel" } });
  form.append(cancel); bd.append(bdClose, form); body.append(bd); sheet.hidden = true;
  assert.equal(Dialogs.top(doc).el, form);
  api.onKey(key("Escape")); assert.deepEqual([cancel.clicks, bdClose.clicks], [1, 0]);
  form.isConnected = false; bd.children.pop();
  api.onKey(key("Escape")); assert.equal(bdClose.clicks, 1, "the builder's own Close, which asks before anything is lost");
  assert.match(read("builder.js"), /if \(t\.id === "bdClose"\) \{ if \(confirm\("Close the builder\? Choices you have not saved are lost\."\)\) close\(\); return; \}/);
  // with no window open the key is left alone
  bd.isConnected = false; body.children.pop();
  e = key("Escape"); api.onKey(e); assert.equal(e.stopped, undefined);
});

test("every window the page makes is known, with the button Escape uses", () => {
  assert.deepEqual(Dialogs.KINDS.map(k => k.id), ["healAsk", "dashAsk", "addTo", "bdForm", "tmaker", "wiz", "savedHeroes", "bd", "regionMap", "regionBuilder", "mapBuilder", "sheet"]);
  const made = { healAsk: ["heal-ask.js", /box\.id = "healAsk"/, /id="healCancel"/], dashAsk: ["dashboard.js", /box\.id = "dashAsk"/, /id="askCancel"/], addTo: ["add-to.js", /box\.id = "addTo"/, /id="addToCancel"/], bdForm: ["builder.js", /box\.id = "bdForm"/, /data-form="cancel"/], tmaker: ["tokenmaker.js", /box\.id = "tmaker"/, /id="tmCancel"/],
    wiz: ["player.js", /box\.id = "wiz"/, /id="wzCancel"|"wzCancel"/], wizChoose: ["builder.js", /box\.id = "wiz"/, /data-how="cancel"/], bd: ["builder.js", /id="bdClose"/, /id="bdClose"/], regionMap: ["region-map.js", /el\.id = "regionMap"/, /id="rmClose"/], regionBuilder: ["region-builder.js", /el\.id = "regionBuilder"/, /id="rbClose"/], mapBuilder: ["map-builder.js", /el\.id = "mapBuilder"/, /id="mbClose"/], sheet: ["index.html", /<div id="sheet" hidden>/, /id="closeSheet"/], savedHeroes: ["saved-heroes.js", /box\.id = "savedHeroes"/, /id="shClose"/] };
  for (const [id, [file, made1, close]] of Object.entries(made)) {
    const src = read(file) + (id === "sheet" ? read("sheet.js") : "");
    assert.match(src, made1, id); assert.match(src, close, id);
  }
});

// ---------- tabs ----------
test("the tab bar gets the roles of a set of tabs, each tab linked to its panel", () => {
  const bar = node("nav", { id: "tabs" }), aside = node("aside"), names = ["party", "map", "chat"];
  const buttons = names.map(n => node("button", { dataset: { tab: n }, classList: { contains: () => false } })), panels = names.map(n => node("div", { className: "tab", attrs: { "data-tab": n } }));
  bar.append(...buttons); aside.append(...panels);
  const ctx = vm.createContext({ isDM: () => true, showTab() {},
    document: { addEventListener() {}, querySelectorAll: s => (s === "#tabs button" ? buttons : []), getElementById: id => (id === "tabs" ? bar : null),
      querySelector: s => { const m = s.match(/data-tab="([a-z]+)"/); return m ? panels[names.indexOf(m[1])] : null; } } });
  vm.runInContext(read("ui-navigation.js"), ctx);
  assert.deepEqual([bar.attrs.role, bar.attrs["aria-label"]], ["tablist", "Menu tabs"]);
  buttons.forEach((b, i) => {
    assert.deepEqual([b.id, b.attrs.role, b.attrs["aria-controls"]], ["tab-" + names[i], "tab", "panel-" + names[i]]);
    assert.deepEqual([panels[i].id, panels[i].attrs.role, panels[i].attrs["aria-labelledby"]], ["panel-" + names[i], "tabpanel", "tab-" + names[i]]);
  });
});

test("a window made again under the same id is a new window: named, focused, and closing it returns to the first opener", () => {
  const { body, doc } = windows();
  const opener = node("button", { id: "newChar" }); body.append(opener); focusLog.at = opener;
  const api = Dialogs.attach(doc, null);
  const ask = node("div", { id: "wiz" }); ask.append(node("h2", { textContent: "New character" }), node("button", { attrs: { "data-how": "cancel" } })); body.append(ask);
  api.check();
  assert.equal(ask.attrs["aria-label"], "New character");
  // Quick: the question goes and the hero wizard comes, in one go
  ask.isConnected = false; body.children.splice(body.children.indexOf(ask), 1);
  const hero = node("div", { id: "wiz" }), name = node("input", { id: "wzName" }); hero.append(node("h2", { textContent: "Make a new hero" }), name); body.append(hero);
  api.check();
  assert.deepEqual([hero.attrs.role, hero.attrs["aria-label"], focusLog.at], ["dialog", "Make a new hero", name]);
  hero.isConnected = false; body.children.pop(); api.check();
  assert.equal(focusLog.at, opener, "back to New character's button, though the question that it opened is gone");
});

test("when the opener was redrawn away while the window was open, the focus goes to the first control of its panel", () => {
  const { body, doc } = windows();
  const panel = node("section", { id: "myHero" }), make = node("button"); panel.append(make); body.append(panel); focusLog.at = make;
  const api = Dialogs.attach(doc, null);
  const wiz = node("div", { id: "wiz" }); wiz.append(node("input")); body.append(wiz); api.check();
  // the hero is made: the panel is drawn again with other buttons, and the wizard goes
  panel.children.length = 0; make.isConnected = false; const roll = node("button"); panel.append(roll);
  wiz.isConnected = false; body.children.pop(); api.check();
  assert.equal(focusLog.at, roll);
});
