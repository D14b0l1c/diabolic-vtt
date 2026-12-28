"use strict";
// The small JSON files that are written whole (a game's record, which game runs, a campaign's campaign.json): how they are read
// and put in place.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const SafeWrite = require("../../engine/safe-write.js");

const MAX_BYTES = 65536;

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + "." + crypto.randomBytes(4).toString("hex") + ".tmp";
  SafeWrite.replaceFile(file, JSON.stringify(value, null, 2) + "\n", { tmp, flag: "wx", retries: 20 });
}
function readJson(file) {
  const raw = fs.readFileSync(file);
  if (raw.length > MAX_BYTES) throw new RangeError("file too large");
  return JSON.parse(raw.toString("utf8"));
}

module.exports = { readJson, writeJson };
