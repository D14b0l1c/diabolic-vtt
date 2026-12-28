"use strict";
// The files of today's layout that the database keeps in parts: how each is taken apart, and put together again as the server
// writes it. Everything else is kept as the text it was.
const crypto = require("node:crypto");
const RulesCatalog = require("../../engine/rules-catalog.js");

const sha256 = v => crypto.createHash("sha256").update(v).digest("hex");
const SECRETS = ["joinCode", "dmKeyHash"];

// A game's record: the two secrets are taken out, and null stands in their place, so that the order of the keys is kept.
function splitRecord(value) {
  const secret = k => typeof value[k] === "string" ? value[k] : undefined;
  return { record: JSON.stringify(Object.fromEntries(Object.entries(value).map(([k, v]) => [k, SECRETS.includes(k) ? null : v]))), joinCode: secret("joinCode"), dmKeyHash: secret("dmKeyHash") };
}
// null for a game that has no record yet
function joinRecord({ record, joinCode, dmKeyHash }) {
  const value = JSON.parse(record), secrets = { joinCode, dmKeyHash };
  if (!Object.keys(value).length) return null;
  return JSON.stringify(Object.fromEntries(Object.entries(value).map(([k, v]) => [k, SECRETS.includes(k) ? secrets[k] ?? null : v])), null, 2) + "\n";
}

// A saved hero: what each game last held of it goes into rows, and "seen" is left empty.
const splitHero = value => ({ text: JSON.stringify({ ...value, seen: {} }), seen: Object.entries(value.seen).map(([gameId, hash]) => ({ gameId, hash })) });
const joinHero = ({ text, seen }) => JSON.stringify({ ...JSON.parse(text), seen: Object.fromEntries(seen.map(s => [s.gameId, s.hash])) });
const heroName = heroId => sha256(heroId).slice(0, 32);

const splitNames = value => Object.entries(value).map(([file, name]) => ({ file, name }));
const joinNames = names => JSON.stringify(Object.fromEntries(names.map(n => [n.file, n.name])));

// The rules entries of the table in a live game, as the server reads them, with every field they have: a row for each. The live game
// stays their owner. raw: its customContent.
function customEntries(raw) {
  const list = Array.isArray(raw) ? raw : [], out = [];
  let from = 0;
  for (const e of RulesCatalog.cleanStored(list)) {
    const position = list.findIndex((x, i) => i >= from && x && x.id === e.id && x.kind === e.kind);
    from = position + 1;
    out.push({ key: ["custom", e.kind, e.id].join(":"), position, kind: e.kind, name: e.name.toWellFormed(), body: JSON.stringify(list[position]) });
  }
  return out;
}

const setupKey = map => sha256(map);

module.exports = { SECRETS, splitRecord, joinRecord, splitHero, joinHero, heroName, splitNames, joinNames, customEntries, setupKey, sha256 };
