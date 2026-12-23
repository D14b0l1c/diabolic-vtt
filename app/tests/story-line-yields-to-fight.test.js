// Run from repository root: node --test app/tests/story-line-yields-to-fight.test.js
// The players' "what next" line stands beside the map, in the box at the top of the side panel, and the line that says
// what happens in a fight at the foot of the map: the two never lie on top of each other.
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const read = f => fs.readFileSync(path.join(__dirname, "..", "client", f), "utf8");

test("the what-next line stands beside the map, away from the fight line", () => {
  const page = read("index.html"), css = read("style.css");
  const box = page.indexOf('<div id="tellBox"'), next = page.indexOf('<p id="storyNow"'), end = page.indexOf("</div>", box);
  assert.ok(box > 0 && next > box && next < end, "the what-next line is inside the box beside the map");
  const rule = /#storyNow \{([^}]*)\}/.exec(css);
  assert.ok(rule, "the what-next line has its own rule");
  assert.doesNotMatch(rule[1], /position:\s*fixed/, "it is not laid over the map");
  assert.match(read("fight.js"), /el\.hidden = false;[\s\S]{0,120}el\.hidden = true;/, "the fight line is shown and put away with the hidden attribute");
});
