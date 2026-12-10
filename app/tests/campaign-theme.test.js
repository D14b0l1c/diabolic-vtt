// Run from repository root: node --test app/tests/campaign-theme.test.js
// A campaign's colours (content/theme.json): the server checks them and sends them with the catalog, and the page sets them
// on <body> as its CSS variables once a screen has joined; the join screen keeps the app's own colours. Without the file,
// or with one that cannot be used, nothing is sent and the app's own colours show.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Theme = require("../engine/campaign-theme.js");
const PageTheme = require("../client/campaign-theme.js");
const { server, fetchTimed: fetch } = require("./server-test-kit");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8").replace(/\r/g, "");

test("a theme names only known colours, written as hex", () => {
  assert.deepEqual(Theme.normalizeTheme({ version: 1, name: " Halloween ", colors: { accent: "#FF7A1A", bg: "#120d16", "accent-soft": "#ff7a1a22" } }),
    { version: 1, name: "Halloween", colors: { accent: "#ff7a1a", bg: "#120d16", "accent-soft": "#ff7a1a22" } });
  assert.deepEqual(Theme.normalizeTheme({ version: 1, colors: {} }), { version: 1, colors: {} });
  for (const bad of [null, [], { version: 2, colors: {} }, { version: 1 }, { version: 1, colors: [] }, { version: 1, name: 5, colors: {} },
    { version: 1, colors: { accent: "red" } }, { version: 1, colors: { accent: "#ff7a1" } }, { version: 1, colors: { accent: "url(x)" } },
    { version: 1, colors: { "font-size": "#fff" } }, { version: 1, colors: { accent: "#fff; background: url(x)" } }])
    assert.throws(() => Theme.normalizeTheme(bad), TypeError, JSON.stringify(bad));
  // the page knows the same names the server accepts, and style.css gives every one of them a default
  assert.deepEqual([...PageTheme.NAMES], [...Theme.COLORS]);
  const root = read("client/style.css").match(/^:root \{[^}]*\}/m)[0];
  for (const n of Theme.COLORS) assert.match(root, new RegExp(`--${n}: #[0-9a-f]{3,8};`), n);
});

test("the page sets the campaign's colours on body, and clears them for a catalog without a theme", () => {
  const props = new Map(), el = { style: { setProperty: (k, v) => props.set(k, v), removeProperty: k => props.delete(k) } };
  PageTheme.apply(el, { theme: { colors: { accent: "#ff7a1a", bg: "#120d16", nope: "#fff", ink: "javascript:" } } });
  assert.deepEqual(Object.fromEntries(props), { "--accent": "#ff7a1a", "--bg": "#120d16" });
  PageTheme.apply(el, { title: "No theme" });
  assert.equal(props.size, 0);
  PageTheme.apply(null, {}); // nothing to colour: no error
  const app = read("client/app.js"), html = read("client/index.html");
  assert.equal(app.match(/CampaignTheme\.apply\(document\.body, catalog\)/g).length, 2, "on hello and on a new catalog, never on the join screen");
  assert.doesNotMatch(app.slice(app.indexOf("// ---------- join ----------"), app.indexOf("function joinAs")), /CampaignTheme/);
  const at = s => html.indexOf(`<script src="${s}"></script>`);
  assert.ok(at("campaign-theme.js") > 0 && at("campaign-theme.js") < at("app.js"));
});

test("the campaign's theme file: read when there, nothing when not", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-theme-"));
  try {
    assert.equal(Theme.loadTheme(dir), null);
    // campaign.json may carry the theme instead; content/theme.json comes first
    fs.writeFileSync(path.join(dir, "campaign.json"), JSON.stringify({ version: 1, ruleset: "5e-2014", id: "x", title: "X", features: {} }));
    assert.equal(Theme.loadTheme(dir), null);
    fs.writeFileSync(path.join(dir, "campaign.json"), JSON.stringify({ version: 1, ruleset: "5e-2014", id: "x", title: "X", features: {}, theme: { version: 1, colors: { accent: "#0a0" } } }));
    assert.deepEqual(Theme.loadTheme(dir).colors, { accent: "#0a0" });
    fs.mkdirSync(path.join(dir, "content"));
    fs.writeFileSync(path.join(dir, "content", "theme.json"), JSON.stringify({ version: 1, colors: { gold: "#d4a24c" } }));
    assert.deepEqual(Theme.loadTheme(dir).colors, { gold: "#d4a24c" });
    fs.writeFileSync(path.join(dir, "content", "theme.json"), JSON.stringify({ version: 1, colors: {}, pad: "x".repeat(20000) }));
    assert.throws(() => Theme.loadTheme(dir), RangeError);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

async function start(t, theme) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-theme-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data); fs.mkdirSync(path.join(content, "content"), { recursive: true }); fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true });
  if (theme !== undefined) fs.writeFileSync(path.join(content, "content", "theme.json"), typeof theme === "string" ? theme : JSON.stringify(theme));
  const s = server(t, { root, data, content });
  await s.start();
  return s;
}
const catalogOf = async s => (await fetch(s.base + "/api/catalog")).json();

test("the server sends the campaign's colours with the catalog, and nothing without a usable theme", async t => {
  const s = await start(t, { version: 1, name: "Test", colors: { accent: "#ff7a1a", bg: "#120d16" } });
  assert.deepEqual((await catalogOf(s)).theme, { colors: { accent: "#ff7a1a", bg: "#120d16" } });
  const none = await start(t);
  assert.equal("theme" in await catalogOf(none), false);
  const broken = await start(t, { version: 1, colors: { accent: "red" } });
  assert.equal("theme" in await catalogOf(broken), false, "a theme that cannot be used changes nothing");
  assert.match(broken.output, /content\/theme\.json was not used/);
});

test("the shipped campaigns' themes, where there are any, are usable", () => {
  const campaigns = path.join(__dirname, "..", "..", "campaigns");
  for (const c of fs.readdirSync(campaigns)) {
    if (!fs.existsSync(path.join(campaigns, c, "content", "theme.json"))) continue;
    const theme = Theme.loadTheme(path.join(campaigns, c));
    assert.ok(Object.keys(theme.colors).length > 0, c);
  }
});
