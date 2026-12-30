// The Workshop: the address homebrew files will be checked, reviewed and installed through (docs/workshop.md). It is off unless
// the server is started with WORKSHOP=1. Today it says what it can do, keeps files apart (import-staging.js), shows what the
// entries in them would add (import-check.js), and with WORKSHOP_STORE=1 installs them (workshop-library.js). Pure: no state,
// no I/O. server.js finds out who asks and answers.
"use strict";
const Kinds = require("./homebrew-kinds.js");

const PREFIX = "/api/v1/workshop";
const VERSION = 1; // of what the Workshop answers, not of the app or of a homebrew file

// The Workshop's own addresses: the prefix itself and what is under it, and nothing that only begins with the same letters.
const owns = p => p === PREFIX || String(p).startsWith(PREFIX + "/");

// Who asks and for which game, taken once when the request arrives and never changed: what a request may do is decided from this,
// not from anything the request says about itself. who: { dm, name, keeper }, keeper being whose homebrew a DM keeps, from the open screen or the signed-in session.
function actorFor(who, gameId, requestId) {
  return who ? Object.freeze({ role: who.dm ? "dm" : "player", name: String(who.name || ""), ...(who.dm ? { keeper: who.keeper || "dm" } : {}), gameId, requestId }) : null;
}

// What this server's Workshop does for this actor. A kind or a format is listed only once files of it can really be checked.
function capabilities(actor, { store = false, creators = false, share = false } = {}) {
  return { version: VERSION, role: actor.role, game: actor.gameId, operations: actor.role === "dm" ? ["capabilities", "imports", ...(store ? ["install", "sources", ...(share ? ["share"] : [])] : []), ...(creators ? ["creators"] : [])] : ["capabilities"], kinds: [...Kinds.KINDS], formats: ["homebrew-json", "csv", "rooms-zip", "bundle-zip"] };
}

module.exports = { PREFIX, VERSION, owns, actorFor, capabilities };
