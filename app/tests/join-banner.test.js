// Run from repository root: node --test app/tests/join-banner.test.js
// The join screen is one framed panel, like the cover of a game box: the Diabolic VTT banner (the cover at the top of the
// README), whole and never drawn larger than its own pixels, with the name box and two big join buttons joined under it,
// on a backdrop drawn in CSS from the banner's colours. The picture ships inside app/client, so the image build (whose
// context is app/) carries it, and the server hands it out like every other page file.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { apiFixture } = require("./api-test-kit.js");

const root = path.join(__dirname, "..", "..");
const client = path.join(root, "app", "client");
const read = name => fs.readFileSync(path.join(client, name), "utf8").replace(/\r/g, "");

test("the join screen is a framed panel: the whole banner, never enlarged, with the name box and join buttons under it", () => {
  const html = read("index.html");
  const card = html.match(/<div id="join" class="banner-bg">\s*<div class="card">([\s\S]*?)<\/div>\s*<\/div>\s*<p class="hint" id="toCharacters"><a href="characters\.html">[^<]+<\/a><\/p>\s*<p class="hint" id="toMonsters" hidden><a href="monsters\.html">[^<]+<\/a><\/p>\s*<p class="hint" id="toHomebrew" hidden><a href="homebrew\.html"[^>]*>[^<]+<\/a><\/p>\s*<p class="hint" id="toMaps" hidden><a href="maps\.html">[^<]+<\/a><\/p>\s*<\/div>/); // under the panel: the pages of the builders
  assert.ok(card, "the join panel sits on the banner backdrop");
  // the game's title is there for screen readers only (app.js writes the game's name into it), then the banner, then the
  // name box and the two buttons, and for protected mode (docs/security-model.md) the join code box and the sign-in hint,
  // both hidden until the server says sign-in is on: no campaign cover, nothing else
  // and the game's join code box (docs/dm-dashboard.md), hidden until the running game needs one. Under the strip: the
  // line that says why a join was refused, and the DM dashboard, hidden until Join as DM opens it.
  const tags = [...card[1].matchAll(/<(\w+)[ >]/g)].map(m => m[1]);
  assert.deepEqual(tags.slice(0, 11), ["h1", "img", "div", "input", "input", "input", "div", "button", "button", "p", "div"]);
  // under the strip: what Join as Player asks (start a campaign, or join a game with its code), hidden until it is pressed
  assert.match(card[1], /<div id="playChoice" hidden>[\s\S]*<button type="button" id="playStart">Start a campaign<\/button><button type="button" id="playJoin" class="ghost">Join a game<\/button>/);
  assert.match(card[1], /<p id="joinMsg"[^>]*>\s*<\/p>\s*<div id="dashboard" hidden>/);
  assert.match(card[1], /<input id="secret" type="password"[^>]* hidden>/);
  assert.match(card[1], /<p class="hint" id="joinHint" role="status" hidden><\/p>/);
  assert.match(card[1], /<h1 id="title" class="visually-hidden">/);
  assert.match(card[1], /<img class="join-banner" src="diabolic-vtt-cover\.webp" width="2172" height="724" alt="Diabolic VTT\. [^"]+">/);
  assert.match(card[1], /<button data-role="player">Join as Player<\/button>/);
  assert.match(card[1], /<button data-role="dm" class="ghost">Join as DM<\/button>/);
  assert.doesNotMatch(html, /id="cover"/);
  assert.doesNotMatch(read("app.js"), /#cover/);

  const css = read("style.css");
  // never wider than the picture's own 2172 pixels, and narrow enough on a short screen for the whole panel to fit
  assert.match(css, /^#join \.card \{ width: min\(92vw, 2172px, calc\(\(100vh - 4vh - 110px\) \* 3\)\);[^}]*border: 2px solid var\(--gold\);/m);
  assert.match(css, /^\.join-banner \{ display: block; width: 100%; height: auto;/m);
  assert.match(css, /^#join \{[^}]*place-items: start;/m, "the panel is in the middle of every screen");
  // the backdrop: the banner's colours, drawn in CSS, and embers that stay still for reduced motion
  const rule = css.match(/^\.banner-bg \{[^}]*\}/m);
  assert.ok(rule, "a .banner-bg rule, so other start screens can use the same backdrop");
  assert.match(rule[0], /--accent: #b3122e; --accent-ink: #fff;/, "a crimson Join as Player button with white text");
  assert.match(rule[0], /background: radial-gradient\(/);
  assert.doesNotMatch(css.slice(css.indexOf(".banner-bg {"), css.indexOf(".ghost {")), /url\(/, "no stretched picture behind the panel");
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.banner-bg::before \{ animation: none; \} \}/);
  assert.match(css, /#join \.row button \{ min-height: 56px;/, "big join buttons");
  assert.match(css, /@media \(max-width: 640px\) \{[^@]*#join \.row button \{ min-height: 64px;/, "bigger still on a phone");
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

test("in the new screens the banner keeps its own shape, and Home is one block that fills the window", () => {
  const css = read("shell/shell.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const banner = css.match(/^body\.ui-new #join \.card \.join-banner \{([^}]*)\}/m);
  assert.ok(banner, "a rule for the banner");
  assert.match(banner[1], /width: 100%; height: auto; aspect-ratio: 3 \/ 1;/, "as wide as its column, three wide to one high");
  assert.doesNotMatch(banner[1], /object-fit|clamp\(|\d(px|vh)/, "no fixed height that would cut the picture");
  assert.equal(2172 / 724, 3, "the picture itself is three wide to one high");
  // the page frame takes the whole width: the old join screen's place-items would shrink it to its content
  assert.match(css, /^body\.ui-new #join \{ display: block; padding: 0; place-items: normal; \}/m);
  // the card looks like the other panels of these screens
  assert.match(css, /^body\.ui-new #join \.card \{[^}]*background: var\(--panel\); border: 1px solid var\(--line\); border-radius: var\(--radius-card\); box-shadow: none; \}/m);
  // Home: the card is as wide as the window and at least as high. The whole picture shows, never cut and never stretched: as wide
  // as the window where the window is high enough for it and the buttons at their smallest, else smaller as a whole, in the
  // middle; on a low window it keeps three tenths of the height. Only its last edge fades. The styles bring no second picture
  assert.match(css, /^body\.ui-new #join\[data-ui-view=home\] \.card \{ --ui-need: calc\(17rem\);[^}]*min-height: 100vh; min-height: 100dvh; margin: 0;/m);
  assert.match(css, /^body\.ui-new #join\[data-ui-view=home\] \.card:has\(> \.ui-home > div:not\(\[hidden\]\)\) \{ --ui-need: calc\(17rem \+ 6rem\); \}/m, "more room where the way back to a game is shown");
  const wide = css.match(/^body\.ui-new #join\[data-ui-view=home\] \.card \.join-banner \{([^}]*)\}/m);
  assert.match(wide[1], /align-self: center; width: auto; max-width: 100%; height: max\(min\(calc\(100vw \/ 3\), calc\(100dvh - var\(--ui-need\)\)\), min\(calc\(100vw \/ 3\), 30dvh\)\); aspect-ratio: 3 \/ 1; object-fit: contain;/);
  assert.match(wide[1], /mask-image: linear-gradient\(to bottom, black 95%, transparent\);/);
  assert.doesNotMatch(wide[1], /cover|object-position|fill/, "nothing that cuts or stretches it");
  assert.doesNotMatch(css, /url\(/);
  // Home has no name box and no join buttons: they show in Play. A word about a refused join still shows
  assert.match(css, /^body\.ui-new #join\[data-ui-view=home\] \.card :is\(\.join-strip, #joinMsg:empty\) \{ display: none; \}/m);
  assert.match(css, /^body\.ui-new #join \.ui-tiles \{[^}]*grid-auto-rows: minmax\(max\(var\(--target-player\), 5\.5rem\), 1fr\);/m, "a button is never lower than a finger needs");
  // the buttons grow with the window and stack on a narrow one; nothing of them has a fixed width
  assert.match(css, /^body\.ui-new #join \.ui-tiles \{[^}]*grid-template-columns: repeat\(auto-fit, minmax\(clamp\(200px, 21vw, 520px\), 1fr\)\);/m);
  // no section menu at the side or the foot: Back stands at the top left of every screen but Home
  assert.match(css, /^body\.ui-new \.ui-page \.ui-sections \{ display: none; \}/m);
  assert.match(css, /^body\.ui-new \.ui-back \{[^}]*min-height: var\(--target-player\);/m);
});
