// Run from repository root: node --test app/tests/new-interface.test.js
// The screens (docs/new-interface.md): the pages carry them themselves, there is no way to other screens,
// and the table of places (client/shell/places.js) leaves no panel and no control out.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const NewUi = require("../engine/new-ui.js");
const Places = require("../client/shell/places.js");
const { apiFixture } = require("./api-test-kit.js");
const CLIENT = path.join(__dirname, "../client"), file = name => fs.readFileSync(path.join(CLIENT, name), "utf8");

// ---------- the only screens ----------
test("every page of the screens carries them itself: the class, the style sheet and the scripts, with the frame last", async t => {
  const f = await apiFixture(t, { env: { NEW_UI: "0" } }); // a switch of earlier versions: read no more
  for (const page of ["", ...NewUi.PAGES]) {
    const r = await f.get("/" + page), html = await r.text(), name = page || "index.html";
    assert.equal(r.status, 200); assert.match(r.headers.get("content-type"), /^text\/html/); assert.equal(r.headers.get("cache-control"), "no-cache");
    assert.equal(html, file(name), name + ": sent as it is");
    assert.match(html, /<body class="[^"]*\bui-new\b[^"]*">/, name + ": the class is in the page, so the first thing painted is a new screen");
    assert.doesNotMatch(html, /<body[^>]*\bui-ready\b/, name + ": ready is said by the frame alone");
    assert.ok(html.slice(0, html.indexOf("</head>")).includes(`<link rel="stylesheet" href="${NewUi.STYLE}">`), name + ": the style sheet, in the head");
    const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
    assert.deepEqual(scripts.slice(-NewUi.SCRIPTS.length), [...NewUi.SCRIPTS], name + ": the last scripts, after all they may move");
    assert.equal(scripts.filter(s => s.startsWith("shell/")).length, NewUi.SCRIPTS.length, name + ": each once");
    assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)/, name + ": no script of its own in the page");
  }
  assert.equal(NewUi.SCRIPTS.at(-1), "shell/shell.js");
  assert.doesNotMatch(await (await f.get("/api-docs.html")).text(), /shell\//);
  for (const name of [...NewUi.SCRIPTS, NewUi.STYLE]) assert.equal((await f.get("/" + name)).status, 200, name);
  assert.equal((await f.get("/shell/choice.js")).status, 404, "nothing offers other screens");
});

test("nothing of a page shows before its screens are built, and the frame says when, also when the building fails", () => {
  const css = file("shell/shell.css");
  assert.match(css, /^body\.ui-new:not\(\.ui-ready\) > \* \{ visibility: hidden; \}/m);
  const Shell = require("../client/shell/shell.js");
  const page = () => { const had = []; return { had, doc: { body: { classList: { add: c => had.push(c) } } } }; };
  const order = [], ok = page();
  Shell.start(ok.doc, { UiTable: { start: () => order.push("table") }, UiParts: {}, UiSections: { start: () => { order.push("sections:" + ok.had.length); return { shown: () => order.push("shown:" + ok.had.length) }; } } });
  assert.deepEqual(order, ["table", "sections:0", "shown:1"], "built first, then told that it shows"); assert.deepEqual(ok.had, ["ui-ready"], "then shown");
  const bad = page();
  assert.throws(() => Shell.start(bad.doc, { UiParts: {}, UiSections: { start: () => { throw new Error("no"); } } }), /no/);
  assert.deepEqual(bad.had, ["ui-ready"], "a page is never left blank");
});

test("no script puts the screens on or takes them off, and nothing reads a choice of other screens", () => {
  const dir = path.join(CLIENT), names = [...fs.readdirSync(dir).filter(n => n.endsWith(".js")), ...fs.readdirSync(path.join(dir, "shell")).filter(n => n.endsWith(".js")).map(n => "shell/" + n)];
  for (const n of names) {
    const src = file(n);
    assert.doesNotMatch(src, /classList\.(add|remove|toggle)\(\s*["']ui-new["']|className\s*[+]?=[^;]*ui-new/, n + " leaves the class alone");
    assert.doesNotMatch(src, /["']dvtt-ui["']|[?&]ui=|searchParams\.get\(["']ui["']\)|UiChoice|uiChoice/, n + " knows no other screens");
  }
  const server = fs.readFileSync(path.join(__dirname, "../server.js"), "utf8"), root = path.join(__dirname, "../..");
  assert.doesNotMatch(server, /NEW_UI/);
  for (const n of ["docker-compose.yml", "distribution/compose.yaml", "distribution/.env.example"]) assert.doesNotMatch(fs.readFileSync(path.join(root, n), "utf8"), /NEW_UI/, n);
  assert.deepEqual(Object.keys(NewUi).sort(), ["FOLDER", "PAGES", "SCRIPTS", "STYLE"]);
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
  for (const n of ["shell.js", "parts.js", "sections.js", "sample.js", "library.js", "about.js", "table.js"]) assert.doesNotMatch(file("shell/" + n), /\.cssText|setAttribute\("style"|\bon[a-z]+=|innerHTML/);
});
