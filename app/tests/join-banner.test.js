// Run from repository root: node --test app/tests/join-banner.test.js
// The join screen shows the Diabolic VTT banner (the cover at the top of the README) full screen behind the join card.
// The picture ships inside app/client, so the image build (whose context is app/) carries it, and the server hands it out
// like every other page file. The card on top is small: a name box and two big join buttons.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { apiFixture } = require("./api-test-kit.js");

const root = path.join(__dirname, "..", "..");
const client = path.join(root, "app", "client");
const read = name => fs.readFileSync(path.join(client, name), "utf8").replace(/\r/g, "");

test("the join screen's background is the banner over the whole screen, with the card on its tabletop", () => {
  const css = read("style.css");
  // one self-contained class, so other start screens can sit on the same banner
  const rule = css.match(/^\.banner-bg \{[^}]*\}/m);
  assert.ok(rule, "a .banner-bg rule");
  assert.match(rule[0], /--art: url\("diabolic-vtt-cover\.webp"\);/);
  // the sharp banner is never cropped: as wide as the screen (3:1), or as tall as it on a screen wider than 3:1
  assert.match(rule[0], /--art-w: min\(100vw, 300vh\); --art-h: calc\(var\(--art-w\) \/ 3\);/);
  assert.match(css, /^\.banner-bg::after \{[^}]*width: var\(--art-w\); height: var\(--art-h\); background-size: 100% 100%;/m);
  // behind it the same picture fills the whole screen, blurred, so no shape is left with an empty band
  assert.match(css, /^\.banner-bg::before \{ inset: -40px; filter: blur\(18px\)/m);
  assert.match(rule[0], /--accent: #b3122e; --accent-ink: #fff;/, "a crimson Join as Player button with white text");
  assert.match(css, /^#join \{[^}]*padding: var\(--card-top\) 16px 16px;/m, "the card sits where the banner says");
  assert.match(css, /^#join \.card \{[^}]*backdrop-filter: blur\(8px\)/m, "a see-through card");
  assert.match(css, /#join \.row button \{[^}]*min-height: 56px/, "large join buttons");
  assert.match(css, /@media \(orientation: portrait\) \{\s*#join input \{[^}]*\}\s*#join \.row button \{ min-height: 64px;/, "larger still on a phone");
  const html = read("index.html");
  // the card holds only the name box and the two join buttons: no campaign cover, nothing else. The game's title is
  // still there for screen readers (app.js writes the game's name into it) but hidden, since the banner shows it.
  assert.match(html, /<h1 id="title" class="visually-hidden">/);
  const card = html.match(/<div id="join" class="banner-bg">\s*<div class="card">([\s\S]*?)<\/div>\s*<\/div>\s*<\/div>/);
  assert.ok(card, "the banner is behind the join card");
  assert.deepEqual([...card[1].matchAll(/<(\w+)[ >]/g)].map(m => m[1]), ["h1", "input", "div", "button", "button"]);
  assert.match(card[1], /<button data-role="player">Join as Player<\/button>/);
  assert.match(card[1], /<button data-role="dm" class="ghost">Join as DM<\/button>/);
  assert.doesNotMatch(html, /id="cover"/);
  assert.doesNotMatch(read("app.js"), /#cover/);
});

test("the banner in the app is the README's banner and is inside the image build", () => {
  const shipped = fs.readFileSync(path.join(client, "diabolic-vtt-cover.webp"));
  assert.ok(shipped.equals(fs.readFileSync(path.join(root, "assets", "diabolic-vtt-cover.webp"))), "same picture as the README's");
  assert.match(fs.readFileSync(path.join(root, "app", "Dockerfile"), "utf8"), /^COPY client \.\/client$/m);
});

test("the server hands out the banner as a WebP picture", async t => {
  const f = await apiFixture(t);
  const r = await f.get("/diabolic-vtt-cover.webp");
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "image/webp");
  const b = Buffer.from(await r.arrayBuffer());
  assert.equal(b.toString("ascii", 0, 4), "RIFF");
  assert.equal(b.toString("ascii", 8, 12), "WEBP");
});
