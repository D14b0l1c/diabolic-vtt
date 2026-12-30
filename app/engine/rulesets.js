"use strict";
// The rulesets this version of the tabletop plays. This is the one place that writes a ruleset's id: everything that saves,
// checks or offers a ruleset asks here (app/tests/rulesets.test.js holds the other files to that). Today there is one.
// Pure data and functions: no files, no network. The server requires it; the pages load it as /engine/rulesets.js
// (globalThis.Rulesets), and the rules engine bundle carries it as DiabolicEngine.rulesets.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Rulesets = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  "use strict";
  // id: as records and campaign.json write it. label: as the wizards show it. coreNamespace: the content catalog's namespace
  // kept for the ruleset's own core content. databaseId: how the database spells the same ruleset; files, saves and the API keep id.
  const DEFAULT = "5e-2014";
  const RULESETS = Object.freeze([
    Object.freeze({ id: DEFAULT, label: "Fifth edition (2014 rules)", coreNamespace: "srd-5-1", databaseId: "dnd-5e-2014" }),
  ]);
  const list = () => RULESETS;
  // the ruleset with this id, or null. Only the exact text counts: nothing is turned into text first.
  const get = id => RULESETS.find(r => r.id === id) || null;
  const isSupported = id => get(id) !== null;
  // The ruleset under either spelling, or null. Only the content contract (content-contract.js) and the readers of hero files
  // (hero-file.js) and monster files (monster-statblock.js) read with it: campaign.json, saves and builds
  // go through get and isSupported, which take id alone.
  const fromAnySpelling = id => RULESETS.find(r => r.id === id || r.databaseId === id) || null;
  return Object.freeze({ DEFAULT, list, get, isSupported, fromAnySpelling });
});
