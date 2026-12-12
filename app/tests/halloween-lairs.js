// Run from repository root: node --test app/tests/*.test.js (a helper, not a test file)
// The Halloween lair notes are named "NN Title". NN is the lair's Devil's Die door number; before that it was the order
// the lairs were made in. Tests name a lair by its title (any "NN " in front is dropped) and get the name it has in the
// campaign now, so they hold under either numbering.
"use strict";
const fs = require("node:fs");
const path = require("node:path");

const CAMPAIGN = path.join(__dirname, "..", "..", "campaigns", "halloween-haunted-mansion");

function lairName(title, lairs = path.join(CAMPAIGN, "Lairs")) {
  const bare = String(title).replace(/^\d\d /, "");
  const file = fs.readdirSync(lairs).find(f => /^\d\d /.test(f) && f.slice(3) === bare + ".md");
  if (!file) throw new Error("no Halloween lair note is named " + bare);
  return file.slice(0, -3);
}
// the address the catalog gives the lair's note
const lairNote = (title, lairs) => "/content/Lairs/" + encodeURIComponent(lairName(title, lairs)) + ".md";
// an object keyed by lair names, re-keyed to today's names
const byLairName = (rows, lairs) => Object.fromEntries(Object.entries(rows).map(([k, v]) => [lairName(k, lairs), v]));

module.exports = { CAMPAIGN, lairName, lairNote, byLairName };
