// Run from repository root: node --test app/tests/ui-accessibility.test.js
// The shared design's rules for the page itself (docs/ui-design-system.md): every field and icon button has a name, the
// hide/show buttons say what they control and whether it is open, the colours keep their contrast, every control is big
// enough, the focus ring is never taken away, and hiding by role cannot be beaten by an element's own rule. No browser.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = f => fs.readFileSync(path.join(__dirname, "..", "client", f), "utf8").replace(/\r/g, "");
const html = read("index.html"), css = read("style.css");

// ---------- names ----------
// is the tag at index i inside a <label>...</label>?
function inLabel(src, i) {
  const open = src.lastIndexOf("<label", i), close = src.lastIndexOf("</label>", i);
  return open > close;
}
const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`)); return m ? m[1] : null; };

test("every field of the page has a name: a label around it, a label for it, or aria-label", () => {
  const fors = new Set([...html.matchAll(/<label[^>]*\sfor="([^"]+)"/g)].map(m => m[1]));
  const missing = [];
  for (const m of html.matchAll(/<(input|select|textarea)\b[^>]*>/g)) {
    const tag = m[0]; if (attr(tag, "type") === "hidden") continue;
    if (attr(tag, "aria-label") || attr(tag, "aria-labelledby") || (attr(tag, "id") && fors.has(attr(tag, "id"))) || inLabel(html, m.index)) continue;
    missing.push(attr(tag, "id") || tag);
  }
  assert.deepEqual(missing, []);
  // the ones the audit found without a name (L1)
  for (const id of ["name", "maps", "refPick", "charPick", "monsters", "chan", "msg", "groupName"])
    assert.match(html, new RegExp(`id="${id}"[^>]*aria-label="[^"]+"`), id);
});

test("every button whose text is only a sign has a name in words", () => {
  const unnamed = [];
  for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
    const text = m[2].replace(/<[^>]*>/g, "").trim();
    if (/[A-Za-z0-9]/.test(text)) continue;
    if (!/aria-label="[^"]+"/.test(m[1])) unnamed.push(m[1].trim());
  }
  assert.deepEqual(unnamed, []);
  // and those drawn by scripts: the token card, the monster card, the sheet and the builder
  assert.match(read("app.js"), /data-a="close" aria-label="Close the token card"/);
  assert.match(read("monsters.js"), /<button id="mClose" type="button" aria-label="Close the monster card"/);
  assert.match(read("sheet.js"), /<button id="closeSheet" type="button" aria-label="Close the sheet"/);
  assert.match(read("builder.js"), /id="bdClose"[^>]*aria-label="Close the builder without saving"/);
});

test("each hide/show button names the panel it controls and says whether it is open", () => {
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
  for (const [button, panel] of [["sceneHide", "scene"], ["sceneShow", "scene"], ["menuHide", "sidePanel"], ["menuShow", "sidePanel"], ["drawerBtn", "sidePanel"]]) {
    const tag = html.match(new RegExp(`<button id="${button}"[^>]*>`))[0];
    assert.equal(attr(tag, "aria-controls"), panel, button);
    assert.match(attr(tag, "aria-expanded"), /^(true|false)$/, button);
    assert.ok(ids.has(panel), panel);
  }
  assert.match(html, /<aside id="sidePanel" aria-label="Menu">/);
  assert.match(html, /<aside id="scene" class="dm-only" aria-label="Scene">/);
});

test("pictures and choices: palette tokens are buttons with the token's name, toggles say they are pressed", () => {
  const app = read("app.js");
  assert.match(app, /const i = document\.createElement\("button"\), pic = document\.createElement\("img"\); i\.type = "button"; i\.className = "pal"; i\.title = t\.name;\n    pic\.src = \(typeof ContentKey === "object" \? ContentKey\.src\(t\.url\) : t\.url\); pic\.alt = t\.name;/);
  assert.match(read("lair-groups.js"), /querySelectorAll\("\.pal"\)\)b\.hidden=/, "the lair filter hides the buttons, not their pictures");
  assert.match(app, /class="chip \$\{[^}]*\}" aria-pressed="\$\{\(t\.conds \|\| \[\]\)\.includes\(c\)\}"/, "condition chips");
  assert.match(app, /aria-pressed="\$\{url === viewMap\(\)\}" data-room=/, "the party-split room buttons");
  assert.match(read("builder.js"), /aria-current="step"/, "the builder's step being shown");
  assert.match(read("story.js"), /data-a="trust" aria-label="Trust \(secret\)"/);
  assert.match(read("story.js"), /class="done" title="Mark this stage done" aria-label="Mark this stage done: /);
});

test("what changes by itself is read out: chat is a log, the roll pop-up has a status line", () => {
  assert.match(html, /<div id="log" role="log" aria-label="Chat and dice"><\/div>/);
  assert.match(html, /<p id="toastAnnounce" class="visually-hidden" role="status" aria-live="polite"><\/p>/);
  assert.match(html, /<p id="tabAnnounce" class="visually-hidden" role="status" aria-live="polite"><\/p>/);
});

// ---------- colour ----------
const rootVars = Object.fromEntries([...css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {"))).matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6})/gi)].map(m => [m[1], m[2]]));
const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

test("the colour tokens keep their contrast on every background they are used on", () => {
  for (const k of ["bg", "panel", "control", "control-edge", "ink", "dim", "accent", "accent-ink", "ok", "warn", "bad"]) assert.ok(rootVars[k], k);
  // the focus ring is the accent (a campaign theme may set --focus of its own)
  rootVars.focus = rootVars.focus || rootVars.accent;
  const grounds = ["bg", "panel", "control"];
  for (const text of ["ink", "dim", "accent", "ok", "warn", "bad"]) for (const g of grounds)
    assert.ok(ratio(rootVars[text], rootVars[g]) >= 4.5, `${text} on ${g}: ${ratio(rootVars[text], rootVars[g]).toFixed(2)}`);
  for (const g of grounds) {
    assert.ok(ratio(rootVars["control-edge"], rootVars[g]) >= 3, `a control's outline on ${g}`);
    assert.ok(ratio(rootVars.focus, rootVars[g]) >= 3, `the focus ring on ${g}`);
  }
  assert.ok(ratio(rootVars["accent-ink"], rootVars.accent) >= 4.5, "text on an accent fill");
  assert.match(css, /^button, select, input \{[^}]*border: 1px solid var\(--control-edge\);/m, "every control is outlined in the control-edge colour");
});

// ---------- size and focus ----------
test("every control is at least 24 pixels; touch screens and the player's hero panel get more", () => {
  assert.match(css, /button, select, input:not\(\[type=checkbox\]\):not\(\[type=radio\]\):not\(\[type=range\]\):not\(\[type=file\]\) \{ min-height: 24px; \} button \{ min-width: 24px; \}/);
  assert.match(css, /^\.mini \{ padding: 3px 8px; font-size: var\(--fs-small\); min-height: 24px; \}/m);
  assert.match(css, /@media \(pointer: coarse\), \(max-width: 900px\) \{\n  button, select, input:not\(\[type=checkbox\]\):not\(\[type=radio\]\):not\(\[type=range\]\) \{ min-height: 38px; \}/);
  assert.match(css, /#myHero button, #myHero \.btn \{ min-height: 44px;/);
  assert.match(css, /#myHero button\.mini \{ min-height: 44px;/);
  // nothing shrinks a control below the minimum again
  assert.deepEqual([...css.matchAll(/min-height: ?0(px)?;/g)].map(m => css.slice(css.lastIndexOf("\n", m.index) + 1, m.index).split("{")[0].trim())
    .filter(sel => /button|input|select|\.mini|\.cue-x/.test(sel)), []);
});

test("one focus ring for every control, and none is taken away without one of the same strength", () => {
  assert.match(css, /^:focus-visible \{ outline: 2px solid var\(--focus, var\(--accent\)\); outline-offset: 2px; \}/m);
  const removed = [...css.matchAll(/([^{}\n]+)\{([^}]*outline: ?none[^}]*)\}/g)].map(m => [m[1].trim(), m[2]]);
  for (const [sel, body] of removed) assert.match(body, /stroke|box-shadow|border/, `${sel} needs another visible focus mark`);
});

test("hiding by role wins over any element's own display rule, so no DM control reaches a player's screen", () => {
  assert.match(css, /^body:not\(\.dm\) \.dm-only \{ display: none !important; \}/m);
  assert.match(css, /^body\.dm \.player-only \{ display: none !important; \}/m);
  // the case the audit found (X1): the Characters filter is DM-only and has an id rule that sets display
  assert.match(html, /<div id="charFilter" class="dm-only"/);
  assert.match(css, /#charFilter \{ display: flex;/);
});

test("the page loads the shared panel and window files last, after everything they watch", () => {
  const at = f => html.indexOf(`<script src="${f}"></script>`);
  for (const f of ["ui-dialogs.js", "ui-panels.js"]) { assert.ok(at(f) > at("builder.js"), f); assert.ok(at(f) > at("monsters.js"), f); }
  assert.ok(at("ui-dialogs.js") < at("ui-panels.js"), "a window's Escape comes before a card's");
});
