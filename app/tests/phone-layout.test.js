const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// Checked on a phone-width screen (360 to 390 px) with the Winter Wonderland pack: the Events panel's Area list was
// wider than the Scene panel and its end ("... not resolved") was cut off; the token card's fold-outs (Conditions,
// Effects, a creature's powers) and the map's pins were only about 17 and 10 to 18 px tall, too small for a fingertip;
// and the amount box of the token card showed "amo". Each is a rule of the style sheet.

const css = fs.readFileSync(path.join(__dirname, "../client/style.css"), "utf8");
const body = selector => {
  const at = css.indexOf(selector + " {");
  assert.ok(at >= 0, `style.css has a rule for ${selector}`);
  return css.slice(at + selector.length + 2, css.indexOf("}", at));
};
const decl = (text, name) => (text.match(new RegExp(`(?:^|;)\\s*${name}:\\s*([^;]+)`)) || [])[1]?.trim();
// a rule inside the block that applies to a phone: (pointer: coarse), (max-width: 900px)
const phoneRule = selector => {
  const start = css.indexOf("@media (pointer: coarse), (max-width: 900px) {\n"), block = css.slice(start, css.indexOf("\n}", start));
  const at = block.indexOf(selector + " {");
  assert.ok(at >= 0, `a phone rule for ${selector}`);
  return block.slice(at + selector.length + 2, block.indexOf("}", at));
};

test("the Events panel's Area list stays inside the panel", () => {
  const select = body("#areaEventsBox select");
  assert.equal(decl(select, "width"), "100%");
  assert.equal(decl(select, "max-width"), "100%");
  assert.equal(decl(select, "box-sizing"), "border-box");
});

test("the token card's fold-outs are a fingertip tall on a phone", () => {
  const rule = phoneRule("#tokCard summary, #mpanel summary");
  assert.ok(parseInt(decl(rule, "padding-block"), 10) >= 8, "padding above and below the line of text");
});

test("a map pin has a fingertip's press area on a phone", () => {
  const rule = phoneRule(".map-pin::after");
  assert.equal(decl(rule, "position"), "absolute");
  assert.ok(Math.abs(parseInt(decl(rule, "inset"), 10)) >= 12, "the press area reaches at least 12 px past the marker");
});

test("the token card's amount box is wide enough for its word", () => {
  assert.ok(parseInt(decl(body('.tc-row input[data-a="amt"]'), "width"), 10) >= 84);
});

test("a hero's room list shrinks with its row instead of running past the panel", () => {
  assert.equal(decl(body(".roomrow select"), "min-width"), "0");
});
