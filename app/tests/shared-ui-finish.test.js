// Run from repository root: node --test app/tests/shared-ui-finish.test.js
// The last Phase 2 items of the shared design (docs/ui-design-system.md, docs/shared-ui-acceptance-2026-12-17.md): the banner's
// colours are the app's own default, one set of tokens for colour, type, shape and size is used by the DM's and the players'
// screens alike, the colours read on every shipped campaign theme as well, controls explain themselves, and a tablet keeps
// most of the screen for the map. No browser.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const repo = path.join(__dirname, "..", "..");
const read = f => fs.readFileSync(path.join(__dirname, "..", "client", f), "utf8").replace(/\r/g, "");
const html = read("index.html"), css = read("style.css"), creatorCss = read("creator.css");
const PageTheme = require("../client/campaign-theme.js");

const block = sel => { const at = css.indexOf(sel + " {"); assert.ok(at >= 0, sel); return css.slice(at, css.indexOf("}", at)); };
const vars = text => Object.fromEntries([...text.matchAll(/--([a-z0-9-]+):\s*([^;]+);/gi)].map(m => [m[1], m[2].trim()]));
const root = vars(block(":root"));
const banner = vars(block(".banner-bg"));
const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const six = hex => (hex.length === 4 || hex.length === 5 ? "#" + [...hex.slice(1, 4)].map(c => c + c).join("") : hex.slice(0, 7));

// ---------- the banner's colours as the app's own default ----------
test("the app's own colours are the banner's: charcoal, crimson, gold and silver-grey", () => {
  for (const k of ["bg", "panel", "ink", "dim", "gold"]) assert.equal(root[k], banner[k], `--${k} is the banner's`);
  assert.equal(root.blood, "#b3122e", "the banner's crimson for danger fills");
  // the accent is a crimson light enough to be read as text on charcoal (the banner's own crimson is 2.6:1)
  const [r, g, b] = [1, 3, 5].map(i => parseInt(root.accent.slice(i, i + 2), 16));
  assert.ok(r > 200 && r > g * 2 && r > b * 1.5, `a crimson accent, not the old orange: ${root.accent}`);
  // the control outline is the banner's silver-grey: no hue of its own
  const e = [1, 3, 5].map(i => parseInt(root["control-edge"].slice(i, i + 2), 16));
  assert.ok(Math.max(...e) - Math.min(...e) <= 12, `a grey outline: ${root["control-edge"]}`);
  // the old Halloween defaults are the Halloween campaign's own now, not the app's
  for (const old of ["#120d16", "#1d1624", "#ff7a1a", "#7d6a8c"]) assert.doesNotMatch(block(":root"), new RegExp(old), old);
});

test("every campaign theme still overrides the default: the same names, set on <body> by the page", () => {
  for (const n of PageTheme.NAMES) assert.match(block(":root"), new RegExp(`--${n}: #[0-9a-f]{3,8};`), n);
  const set = {}, el = { style: { setProperty: (k, v) => { set[k] = v; }, removeProperty: k => { delete set[k]; } } };
  for (const c of ["halloween-haunted-mansion", "winter-wonderland"]) {
    const theme = JSON.parse(fs.readFileSync(path.join(repo, "campaigns", c, "content", "theme.json"), "utf8"));
    PageTheme.apply(el, { theme: { colors: theme.colors } });
    for (const [n, v] of Object.entries(theme.colors)) assert.equal(set["--" + n], v, `${c}: --${n}`);
  }
  PageTheme.apply(el, {});
  assert.deepEqual(set, {}, "no theme: the app's own colours show again");
});

test("the colours keep their contrast on the app's default and on every shipped campaign theme", () => {
  const palettes = { default: root };
  for (const c of ["halloween-haunted-mansion", "winter-wonderland"])
    palettes[c] = { ...root, ...JSON.parse(fs.readFileSync(path.join(repo, "campaigns", c, "content", "theme.json"), "utf8")).colors };
  for (const [name, p] of Object.entries(palettes)) {
    const focus = p.focus || p.accent;
    for (const g of ["bg", "panel", "control"]) {
      for (const text of ["ink", "dim", "accent", "ok", "warn", "bad"])
        assert.ok(ratio(six(p[text]), six(p[g])) >= 4.5, `${name}: ${text} on ${g} ${ratio(six(p[text]), six(p[g])).toFixed(2)}`);
      assert.ok(ratio(six(p["control-edge"]), six(p[g])) >= 3, `${name}: a control's outline on ${g} ${ratio(six(p["control-edge"]), six(p[g])).toFixed(2)}`);
      assert.ok(ratio(six(focus), six(p[g])) >= 3, `${name}: the focus ring on ${g}`);
    }
    assert.ok(ratio(six(p["accent-ink"]), six(p.accent)) >= 4.5, `${name}: text on an accent fill`);
  }
  // the fixed fills and the dark text on them
  for (const [fill, ink] of [["good", "good-ink"], ["hurt", "hurt-ink"], ["other", "other-ink"], ["blood", "blood-ink"]])
    assert.ok(ratio(root[ink], root[fill]) >= 4.5, `${ink} on ${fill}`);
});

// ---------- one set of tokens ----------
// Hex values left in the style sheet after the tokens and the start screen: each has a fixed meaning that no theme changes.
const FIXED = {
  "#000": "the black behind the map, and behind an unknown initiative picture",
  "#05010add": "the card reveal's backdrop", "#05010aff": "the Fifth Toll's backdrop", "#2a0b3dee": "the Fifth Toll's glow", "#0b0710": "a card's face",
  "#120d16": "a card's face", "#2e8b57": "a treat card", "#7952b3": "an essence card", "#a32440": "a trick card", "#ffe7b0": "a card's title",
  "#ffd9a0": "the Fifth Toll's text", "#8a4dff": "the Fifth Toll's lights", "#c8a6ff": "the Fifth Toll's lights", "#b48cff": "an absorbed essence",
  "#5a3d7a": "a hero's letter token", "#b89c7c": "a hero's letter token", "#fff": "a hero's letter, an unlit light marker, a focused door marker",
  "#191919": "a lit light marker's text", "#222": "an unlit light marker", "#ffb020": "a light marker on the map",
  "#0d2a4ae6": "a height badge", "#4cc9f0": "a height badge", "#d8ecff": "a height badge",
  "#3a3208e6": "a flying badge", "#ffd24a": "a flying badge", "#fff6c8": "a flying badge",
  "#5a1220e6": "a condition badge on a token", "#ffd9b8": "a condition badge on a token", "#ff8f8f": "a downed hero's condition badge",
  "#64dfff": "the grid alignment marks", "#7fd4ff": "a creature form's region on the map", "#1f1f27": "the token maker's checkerboard", "#2a2a33": "the token maker's checkerboard",
  "#4cff7a33": "the turn pulse's faded ring", "#ff6b6b14": "a downed hero's box tint", "#6fe08a12": "a known spell's row tint", "#b3122e22": "a secret roll's tint",
  "#3b6cff1f": "a whisper's tint", "#ffffffa6": "a chip on a turn banner",
};
test("the DM's and the players' screens use the tokens: no other hard-coded colour in the style sheets", () => {
  const rest = css.slice(css.indexOf(".ghost {")); // after the tokens and the start screen, which keeps the banner's own colours
  const found = [...new Set((rest.match(/#[0-9a-f]{3,8}\b/gi) || []).map(x => x.toLowerCase()))];
  assert.deepEqual(found.filter(c => !FIXED[c]), [], "colours that should be tokens");
  assert.ok(found.length <= Object.keys(FIXED).length);
  assert.deepEqual(creatorCss.match(/#[0-9a-f]{3,8}\b|rgba?\(/gi) || [], [], "the Campaign Creator uses the tokens too");
  // no token falls back to a colour of its own
  assert.doesNotMatch(css + creatorCss, /var\(--[a-z-]+, #/);
});

test("one type scale: every text size is a token, except the labels drawn on the map and the big pop-ups", () => {
  for (const k of ["small", "compact", "body", "player", "field", "large", "title", "display"]) assert.match(root["fs-" + k], /^\d+px$/, k);
  assert.equal(root["fs-small"], "12px", "nothing a person must read is smaller");
  assert.match(css, /^html, body \{[^}]*font: var\(--fs-body\)\/1\.4 var\(--font\);/m);
  const rest = css.slice(css.indexOf(".ghost {"));
  const literal = [];
  for (const m of rest.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
    const sel = m[1].trim().split("\n").pop().trim();
    for (const f of m[2].matchAll(/font(?:-size)?: ?(?:[a-z0-9]+ )?(\d+)px/g)) {
      const px = Number(f[1]);
      if (px >= 22) continue; // the roll pop-up, the Fifth Toll, a hero's letter: display sizes
      if (/^(\.token span|\.conds|\.elev|\.fxmark|\.token\.down \.conds)/.test(sel) && px <= 11) continue; // on the map
      literal.push(`${sel}: ${px}px`);
    }
  }
  assert.deepEqual(literal, []);
  assert.doesNotMatch(css, /font-family: Georgia/, "the book face is a token");
});

test("shape and size tokens exist for the targets the design names", () => {
  assert.equal(root.target, "24px"); assert.equal(root["target-touch"], "38px"); assert.equal(root["target-player"], "44px");
  assert.equal(root.radius, "6px"); assert.equal(root["radius-card"], "12px");
  // the touch sizes are unchanged: 38px on touch and narrow screens, 44px on the player's hero panel
  assert.match(css, /@media \(pointer: coarse\), \(max-width: 900px\) \{\n  button, select, input:not\(\[type=checkbox\]\):not\(\[type=radio\]\):not\(\[type=range\]\) \{ min-height: 38px; \}/);
  assert.match(css, /#myHero button, #myHero \.btn \{ min-height: 44px;/);
});

// ---------- tooltips and beginner guidance ----------
test("controls explain themselves: the tabs, the dice and the roll fields have tooltips, in plain words", () => {
  const titles = {}, panels = {};
  const btn = name => ({ dataset: { tab: name }, id: "", classList: { contains: () => false }, attrs: {},
    setAttribute(k, v) { this.attrs[k] = v; if (k === "title") titles[name] = v; }, getAttribute(k) { return this.attrs[k] || null; } });
  const tabs = ["party", "map", "tokens", "combat", "chat"].map(btn);
  const doc = {
    querySelectorAll: s => (s === "#tabs button" ? tabs : []),
    querySelector: s => { const m = /data-tab="(\w+)"/.exec(s); return m ? (panels[m[1]] = panels[m[1]] || { setAttribute() {} }) : null; },
    getElementById: id => (id === "tabs" ? { setAttribute() {} } : null), addEventListener() {},
  };
  vm.runInNewContext(read("ui-navigation.js"), { document: doc, window: {}, globalThis: {} });
  for (const t of tabs) assert.ok(titles[t.dataset.tab] && titles[t.dataset.tab].length > 15, `the ${t.dataset.tab} tab says what it holds`);
  const dice = html.slice(html.indexOf('<div class="dice">'), html.indexOf('<div id="log"'));
  for (const d of ["d4", "d6", "d8", "d10", "d12", "d20"]) assert.match(dice, new RegExp(`<button[^>]* title="Roll [^"]+">${d}</button>`), d);
  assert.match(html, /<label>Quantity <input type="number" id="qty"[^>]* title="How many dice to roll at once">/);
  assert.match(html, /<label>Modifier <input type="number" id="dmod"[^>]* title="A number added to the roll[^"]*">/);
  assert.doesNotMatch(html, />Qty <|>Mod </, "no short forms a beginner has to guess");
  // the Combat tab gets its own tooltip back when a fight ends; dice buttons drawn by scripts say what they roll
  assert.match(read("combat-tab.js"), /button\.title = isDM\(\) && on \? "A fight is on in this room" : \(button\.dataset && button\.dataset\.tip\) \|\| "";/);
  assert.match(read("monsters.js"), /<button class="r" data-expr="\$\{expr\}" [^`]* title="\$\{esc\("Roll " \+ label/);
  assert.match(read("encounter-controls.js"), /<button class="r" data-expr="'\+t\.dmg\+'" [^>]* title="Roll the /);
});

test("a button whose words are not plain (a symbol or a short code) also has a tooltip or a name", () => {
  const bad = [];
  for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
    const text = m[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    if (/\b(title|aria-label|aria-labelledby)=/.test(m[1])) continue;
    if (/[a-z]{3,}/i.test(text) && !/^[a-z]\d+$/i.test(text)) continue; // words
    if (text === "") continue; // drawn by a script
    bad.push(text || m[1]);
  }
  assert.deepEqual(bad, []);
});

test("beginner guidance stays on both screens", () => {
  assert.match(html, /<summary><b>New to the game\? Start here<\/b><\/summary>/, "the player's guide");
  assert.match(html, /<p id="dmStart" class="hint">Start here:/, "the DM's first steps");
  assert.match(html, /class="[^"]*touch-hint/, "the long-press hint on touch screens");
});

// ---------- desktop, tablet and phone ----------
test("a landscape tablet keeps most of the width for the map, and the monster card keeps clear of the menu", () => {
  const m = /@media \(min-width: 901px\) and \(max-width: 1279px\) \{ :root \{ --menu-normal: (\d+)px; \} aside \{ width: (\d+)px; \} aside#scene \{ width: (\d+)px; \} \}/.exec(css);
  assert.ok(m, "the tablet rule");
  const [, normal, menu, scene] = m.map(Number);
  assert.equal(normal, menu);
  assert.ok(1024 - menu - scene >= 0.45 * 1024, `the DM's map at 1024 wide with both panels open: ${1024 - menu - scene}px`);
  assert.ok(menu >= 240 && scene >= 240, "never narrower than a panel may be dragged to");
  assert.match(css, /#mpanel \{ right: calc\(var\(--menu-width, var\(--menu-normal, 320px\)\) \+ 10px\); \}/);
});

test("the phone layout is the drawer layout from 900 pixels down, with fingertip targets", () => {
  assert.match(css, /@media \(max-width: 900px\) \{\n  body\.menu-closed aside:not\(#scene\) \{ display: flex; \}/);
  assert.match(css, /\.dice button \{ min-height: 44px; \}/);
  assert.match(css, /input, select, textarea \{ font-size: var\(--fs-field\); \} \/\* stops phones zooming in when you type \*\//);
  assert.match(css, /^\.qty \{ display: flex; flex-wrap: wrap;/m, "the dice row wraps in a narrow panel");
});
