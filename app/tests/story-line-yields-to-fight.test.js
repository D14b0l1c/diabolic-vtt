// Run from repository root: node --test app/tests/story-line-yields-to-fight.test.js
// The players' "what next" line and the line that says what happens in a fight sit at the same place at the foot of
// the map. While the fight line is on screen the other is not drawn, so the two never lie on top of each other.
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const read = f => fs.readFileSync(path.join(__dirname, "..", "client", f), "utf8");

test("the what-next line is not drawn while the fight line shows", () => {
  const page = read("index.html"), css = read("style.css");
  // both stand at the top level of the page, the fight line first: the rule below is for a later sibling
  const fight = page.indexOf('\n<div id="fightBanner"'), next = page.indexOf('\n<p id="storyNow"');
  assert.ok(fight > 0 && next > fight, "the fight line comes before the what-next line, both at the top level of the page");
  assert.match(css, /#fightBanner:not\(\[hidden\]\) ~ #storyNow \{ visibility: hidden; \}/);
  assert.match(read("fight.js"), /el\.hidden = false;[\s\S]{0,120}el\.hidden = true;/, "the fight line is shown and put away with the hidden attribute");
});
