const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// The menu header holds the game title beside the screen's name, the DM's join
// code and Leave, which never wrap. With a title of several words (the
// Halloween deployment's "Halloween Haunted Mansion"), the title was squeezed
// to a sliver beside them and its words were drawn over the DM's name and code.
// Now the name row moves under the title when the two do not fit side by side.

const css = fs.readFileSync(path.join(__dirname, "../client/style.css"), "utf8");
const rule = selector => {
  const at = css.indexOf(selector + " {");
  assert.ok(at >= 0, `style.css has a rule for ${selector}`);
  return css.slice(at + selector.length + 2, css.indexOf("}", at));
};
const decl = (body, name) => (body.match(new RegExp(`(?:^|;)\\s*${name}:\\s*([^;]+)`)) || [])[1]?.trim();

test("the menu header wraps the name row under the game title instead of squeezing the title", () => {
  assert.equal(decl(rule(".menu-head"), "flex-wrap"), "wrap", "the header may wrap");
  assert.match(decl(rule(".menu-head .who"), "white-space") || "", /^nowrap$/, "the name row stays on one line");
  const title = decl(rule(".menu-head #gtitle"), "flex") || "";
  const [grow, shrink, basis] = title.split(/\s+/);
  assert.equal(grow, "1", "the title takes the free width");
  assert.ok(shrink !== undefined && basis !== undefined, "the title keeps a basis of its own");
  const em = /^([\d.]+)em$/.exec(basis);
  assert.ok(em && Number(em[1]) >= 8, `the title is never squeezed below about two words (basis ${basis})`);
});
