// Run from repository root: node --test app/tests/new-interface.test.js
// The new interface beside the present one (docs/new-interface.md): nothing of it is there with NEW_UI=0, each browser
// chooses with it, and the table of places (client/shell/places.js) leaves no panel and no control out.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const NewUi = require("../engine/new-ui.js");
const Choice = require("../client/shell/choice.js");
const Places = require("../client/shell/places.js");
const { apiFixture } = require("./api-test-kit.js");
const CLIENT = path.join(__dirname, "../client"), file = name => fs.readFileSync(path.join(CLIENT, name), "utf8");

// ---------- the switch ----------
test("switched off, every page is sent as it is and the new interface is not there", async t => {
  const f = await apiFixture(t, { env: { NEW_UI: "0" } });
  for (const page of NewUi.PAGES) assert.equal(await (await f.get("/" + page)).text(), file(page), page);
  assert.equal(await (await f.get("/")).text(), file("index.html"));
  for (const name of fs.readdirSync(path.join(CLIENT, "shell"))) assert.equal((await f.get("/shell/" + name)).status, 404, name);
});

test("as a server starts, the pages get the one script that offers the choice, and nothing else changes", async t => {
  const f = await apiFixture(t, { env: { NEW_UI: "" } });
  for (const page of ["", ...NewUi.PAGES]) {
    const r = await f.get("/" + page), html = await r.text(), was = file(page || "index.html");
    assert.equal(r.status, 200); assert.match(r.headers.get("content-type"), /^text\/html/); assert.equal(r.headers.get("cache-control"), "no-cache");
    assert.equal(html.split(NewUi.LOADER).length, 2, page + ": once"); assert.equal(html.replace(NewUi.LOADER, ""), was, page);
    assert.ok(html.lastIndexOf("<script") === html.indexOf(NewUi.LOADER), page + ": the last script, after all it may move");
  }
  assert.doesNotMatch(await (await f.get("/api-docs.html")).text(), /shell\//);
  for (const name of [...Choice.SCRIPTS, Choice.STYLE, "shell/choice.js"]) assert.equal((await f.get("/" + name)).status, 200, name);
});

test("only 0 switches it off", () => {
  assert.deepEqual(["1", "", undefined, "0", " 0 ", "true", "off"].map(v => NewUi.enabled({ NEW_UI: v })), [true, true, true, false, false, true, true]);
});

// ---------- the choice of a browser ----------
function page({ stored, search = "", broken = false } = {}) {
  const kept = stored ? { [Choice.KEY]: stored } : {}, went = [];
  const el = tag => ({ tag, children: [], handlers: {}, append(...x) { this.children.push(...x); }, setAttribute() {}, addEventListener(k, fn) { this.handlers[k] = fn; } });
  const join = Object.assign(el("div"), { id: "join" }), settings = Object.assign(el("details"), { id: "settingsBox" }), head = el("head"), body = el("body");
  const store = { getItem: k => { if (broken) throw new Error("no storage"); return kept[k] ?? null; }, setItem: (k, v) => { if (broken) throw new Error("no storage"); kept[k] = v; }, removeItem: k => { if (broken) throw new Error("no storage"); delete kept[k]; } };
  const href = "http://table/" + search;
  const win = { URL, localStorage: store, location: { href, search, reload: () => went.push("reload"), replace: u => went.push(u) } };
  const doc = { head, body, createElement: el, querySelector: s => ({ "#join": join, "#settingsBox": settings })[s] || null };
  const choice = Choice.start(doc, win);
  return { choice, kept, went, join, settings, button: join.children[0].children[0], loads: [...head.children.map(x => x.href), ...body.children.map(x => x.src)] };
}

test("with the switch on the new screens come at once, and going back is kept in this browser alone", () => {
  const p = page();
  assert.equal(p.choice, "new"); assert.deepEqual(p.loads, [Choice.STYLE, ...Choice.SCRIPTS]); assert.equal(p.button.textContent, "Back to the old screens");
  assert.deepEqual(p.kept, {}, "nothing is kept for the screens everybody gets");
  assert.equal(p.settings.children.length, 1, "in a game it is with the settings");
  p.button.handlers.click(); assert.deepEqual(p.kept, { "dvtt-ui": "old" }); assert.deepEqual(p.went, ["reload"]);
  const o = page({ stored: "old" });
  assert.equal(o.choice, "old"); assert.deepEqual(o.loads, [], "nothing of the new interface is loaded"); assert.equal(o.button.textContent, "Try the new screens");
  o.button.handlers.click(); assert.deepEqual(o.kept, {}, "as before it went back"); assert.deepEqual(o.went, ["reload"]);
  // what a browser kept while the new screens had to be chosen means the new screens still
  assert.equal(page({ stored: "new" }).choice, "new");
});

test("?ui=old leads back always and is kept; the button then drops it from the address; a browser that keeps nothing uses the address", () => {
  const p = page({ search: "?ui=old&code=ABC234" });
  assert.equal(p.choice, "old"); assert.deepEqual(p.kept, { "dvtt-ui": "old" }); assert.deepEqual(p.loads, []);
  p.button.handlers.click(); assert.deepEqual(p.went, ["http://table/?code=ABC234"]); assert.deepEqual(p.kept, {});
  assert.equal(page({ stored: "old", search: "?ui=new" }).choice, "new"); assert.equal(page({ stored: "old", search: "?ui=other" }).choice, "old");
  const b = page({ broken: true });
  assert.equal(b.choice, "new"); b.button.handlers.click(); assert.deepEqual(b.went, ["http://table/?ui=old"], "the address carries what the browser cannot keep");
  const back = page({ broken: true, search: "?ui=old" });
  assert.equal(back.choice, "old"); back.button.handlers.click(); assert.deepEqual(back.went, ["http://table/?ui=new"]);
});

// ---------- the table of places ----------
// index.html as a list of elements, each with what is round it: enough of a reader for our own page, which closes what it opens
const VOID = new Set(["input", "img", "br", "hr", "link", "meta"]), CONTROL = new Set(["button", "input", "select", "textarea", "summary", "a"]);
function elements(html) {
  const out = [], stack = [], re = /<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>|<(\/?)([a-z][a-z0-9]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
  for (const m of html.slice(html.indexOf("<body")).matchAll(re)) {
    const tag = m[3]; if (!tag || tag === "body") continue;
    if (m[2]) { const at = stack.map(e => e.tag).lastIndexOf(tag); if (at >= 0) stack.length = at; continue; }
    const attrs = Object.fromEntries([...m[4].matchAll(/([a-z-]+)(?:="([^"]*)")?/g)].map(a => [a[1], a[2] ?? ""]));
    const e = { tag, attrs, classes: (attrs.class || "").split(/\s+/).filter(Boolean), up: stack.at(-1) || null };
    out.push(e); if (!VOID.has(tag)) stack.push(e);
  }
  return out;
}
const chain = e => { const l = []; for (let x = e; x; x = x.up) l.push(x); return l; };
// #id, .class, either with [x=y], or [x=y] alone: the only kinds the table uses
function matches(e, selector) {
  const m = /^(?:#([\w-]+)|\.([\w-]+))?(?:\[([\w-]+)=([\w-]+)\])?$/.exec(selector); assert.ok(m, "a selector the test can read: " + selector);
  return (!m[1] || e.attrs.id === m[1]) && (!m[2] || e.classes.includes(m[2])) && (!m[3] || e.attrs[m[3]] === m[4]);
}
const audience = e => { const c = chain(e).flatMap(x => x.classes); return c.includes("dm-only") ? ["dm"] : c.includes("player-only") ? ["player"] : ["dm", "player"]; };
const what = e => "<" + e.tag + Object.entries(e.attrs).filter(([k]) => k === "id" || k.startsWith("data-")).map(([k, v]) => ` ${k}="${v}"`).join("") + ">";
const listed = Places.ROWS.flatMap(r => r.what.map(s => ({ ...r, selector: s })));
// who sees it but has no place for it: [] when all is well
function missing(e) {
  return audience(e).filter(who => {
    for (const x of chain(e)) {
      if (Places.FRAMES.some(s => matches(x, s))) return true;
      if (listed.some(r => (r.who === who || r.who === "both") && matches(x, r.selector))) return false;
    }
    return true;
  });
}

test("every panel and every control of the page has a place for everybody who sees it", () => {
  const all = elements(file("index.html")), frame = e => Places.FRAMES.some(s => matches(e, s));
  assert.ok(all.filter(e => CONTROL.has(e.tag)).length > 300, "the page was read");
  const lost = all.filter(e => (CONTROL.has(e.tag) || (e.attrs.id && !frame(e))) && missing(e).length).map(e => what(e) + " for " + missing(e).join(" and "));
  assert.deepEqual(lost, [], "add a row to client/shell/places.js");
});

test("the check finds a new control and a new panel nobody has given a place", () => {
  const html = file("index.html").replace('<div class="tab chat" data-tab="chat">', m => m + '<button id="brandNew">New</button><section id="newPanel"></section>');
  assert.deepEqual(elements(html).filter(e => ["brandNew", "newPanel"].includes(e.attrs.id)).map(missing), [["dm", "player"], ["dm", "player"]]);
});

test("every row names a place and something on the page, once for each who sees it, and gives no DM control to a player", () => {
  const all = elements(file("index.html"));
  for (const r of listed) {
    assert.ok(Object.hasOwn(Places.PLACES, r.place), r.place); assert.ok(["dm", "player", "both"].includes(r.who));
    const on = all.filter(e => matches(e, r.selector)); assert.ok(on.length, r.selector + " is on the page");
    for (const e of on) { if (r.who === "player") assert.ok(audience(e).includes("player"), r.selector + " is the DM's"); if (r.who === "dm") assert.ok(audience(e).includes("dm"), r.selector + " is the players'"); }
    const twice = listed.filter(o => o.selector === r.selector && (o.who === r.who || o.who === "both" || r.who === "both"));
    assert.equal(twice.length, 1, r.selector + " goes to one place");
  }
  for (const s of Places.FRAMES) assert.ok(all.some(e => matches(e, s)), s);
});

test("every page, and every script that draws controls, has a place", () => {
  const names = fs.readdirSync(CLIENT), draws = /<(?:button|select|input|textarea|summary)\b|createElement\("(?:button|select|input|textarea|summary)"\)|\bel\("(?:button|select|input|textarea|summary)"/;
  assert.deepEqual(names.filter(n => n.endsWith(".html") && n !== "index.html").sort(), Object.keys(Places.PAGES).sort());
  assert.deepEqual(names.filter(n => n.endsWith(".js") && draws.test(file(n)) && !Places.SCRIPTS[n]), [], "add them to SCRIPTS in client/shell/places.js");
  for (const [n, place] of [...Object.entries(Places.PAGES), ...Object.entries(Places.SCRIPTS)]) { assert.ok(names.includes(n), n + " is there"); assert.ok(Object.hasOwn(Places.PLACES, place), place); }
});

test("the new interface's styles touch nothing unless it was chosen, and its files need no inline style or script", () => {
  const css = file("shell/shell.css").replace(/\/\*[\s\S]*?\*\//g, "");
  for (const m of css.matchAll(/([^{}]+)\{/g)) if (!m[1].trim().startsWith("@")) for (const s of m[1].split(/,(?![^(]*\))/)) assert.match(s.trim(), /^body\.ui-new\b/);
  for (const n of ["choice.js", "shell.js", "parts.js", "sections.js", "sample.js", "library.js", "about.js", "table.js"]) assert.doesNotMatch(file("shell/" + n), /\.cssText|setAttribute\("style"|\bon[a-z]+=|innerHTML/);
});
