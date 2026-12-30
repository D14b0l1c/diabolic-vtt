"use strict";
// Today's data folder, as the server lays it out (docs/engineering/storage-inventory.md): what each file in it is, by its path
// alone, and where each part of a game stands.

const { SWITCH, BARRIER } = require("../legacy/games-in-database.js");

const GAME_ID = /^(main|g-[a-z0-9]{10})$/, ROOT_ID = "main"; // as in engine/game-library.js
const SETUP = /^[0-9a-f]{64}\.json$/, HERO = /^[a-f0-9]{32}\.json$/, HERO_PICTURE = /^[a-f0-9]{64}\.(png|jpg|jpeg|webp|gif)$/, BACKUP_ID = /^[\w-][\w.-]{0,79}$/;
const BACKUPS = [["before-reset", "reset-copy", /^state-before-reset-.+$/], ["before-restore", "backup", /^before-restore-.+$/], ["manual", "backup", /^game-.+$/]];

// What a stopped server leaves of work it had not finished: made again or thrown away by the next one, never read as data.
const unfinished = parts => parts.some(p => /^\.(import-check|campaign-copy|export|map-upload|map-delete)-/.test(p)) || (parts[0] === "games" && /^\.(new|deleted|unsettled)-(g-|files\.json$)/.test(parts[1] || "")) || /\.tmp$/.test(parts.at(-1));

// Files that belong to the server and to no game, below the folder of this name. What is in them is known to the module that writes them.
const SERVER_FOLDERS = { atlas: "map-drawing", "workshop-imports": "workshop-import", "workshop-creators": "workshop-creators" };
// What only the owner of the files may read, as the server writes it
const PRIVATE = new Set(["sign-in", "map-drawing", "workshop-import", "workshop-creators", "backup-part"]);
const modeOf = kind => (PRIVATE.has(kind) ? 0o600 : 0o666);

// { kind, gameId, ... } for a path with "/". kind is one of the kinds of the inventory, or "other" for what the server does not know.
// A backup also has id and backup (which of the three kinds of copies).
function classify(path) {
  const parts = path.split("/"), [top, second] = parts;
  if (top === "db") return { kind: "database" };
  if (top === SWITCH) return { kind: "before-database" };
  if (path === BARRIER) return { kind: "temporary" }; // a file where the folder of the room setups was: made again whenever it is needed
  if (top === "campaigns") return { kind: "library-campaign" }; // also what an interrupted save left: the library puts it back
  if (top === "games" && parts.length > 2 && GAME_ID.test(second)) {
    if (second === ROOT_ID) return unfinished(parts) ? { kind: "temporary" } : { kind: parts.length === 3 && parts[2] === "game.json" ? "game-record" : "other", gameId: ROOT_ID };
    if (parts[2] === "campaign" && parts.length > 3) return { kind: "pinned-campaign", gameId: second };
    if (unfinished(parts)) return { kind: "temporary" };
    return parts.length === 3 && parts[2] === "game.json" ? { kind: "game-record", gameId: second } : { ...ofGame(parts.slice(2)), gameId: second };
  }
  if (unfinished(parts)) return { kind: "temporary" };
  if (path === "games/active.json") return { kind: "active-game" };
  if (path === "auth.json") return { kind: "sign-in" };
  if (Object.hasOwn(SERVER_FOLDERS, top) && parts.length > 1) return { kind: SERVER_FOLDERS[top] };
  if (top === "saved-heroes") return { kind: parts.length === 2 && HERO.test(second) ? "saved-hero" : parts.length === 3 && second === "pictures" && HERO_PICTURE.test(parts[2]) ? "hero-picture" : "other" };
  const game = top === "games" ? { kind: "other" } : ofGame(parts);
  return game.kind === "other" ? game : { ...game, gameId: ROOT_ID };
}
// a file by its path in the game's own folder
function ofGame(parts) {
  const [top, name] = parts;
  if (parts.length === 1) {
    if (top === "state.json") return { kind: "live-state" };
    if (top === "map-names.json") return { kind: "map-names" };
    if (top === "map-releases.json") return { kind: "map-release" };
    if (top === "map-atlas.json") return { kind: "region-map" };
    if (top === "restore-unfinished.json") return { kind: "unfinished-restore" }; // a restore that a stop cut short: whoever opens the game ends it
    if (top === "map-update-unfinished.json") return { kind: "unfinished-map-update" }; // an update of a drawn room that a stop cut short: the next start on files ends it
    if (/^state\.corrupt-.+\.json$/.test(top)) return { kind: "unread-state" };
    return copy(top, "reset-copy");
  }
  if (parts.length === 2) {
    if (top === "map-configs" && SETUP.test(name)) return { kind: "room-setup" };
    if (top === "uploads") return { kind: "token-picture" };
    if (top === "map-uploads") return { kind: "map-picture" };
    if (top === "backups") return copy(name, "backup");
  }
  // what a backup holds beside the game, in a folder with its id (engine/backup-parts.js)
  if (parts.length === 3 && top === "backups" && copy(name + ".json", "backup").id && /^[a-z][a-z0-9-]{0,39}\.json$/.test(parts[2])) return { kind: "backup-part" };
  return { kind: "other" };
}
function copy(name, where) {
  const id = name.endsWith(".json") ? name.slice(0, -5) : "", found = BACKUP_ID.test(id) && BACKUPS.find(([, kind, re]) => kind === where && re.test(id));
  return found ? { kind: where, id, backup: found[0] } : { kind: "other" };
}

// Where the parts of a game stand: record, state, names, setup(key), and at(name) for anything else.
function placesOf({ gameId, layout }) {
  const at = name => (layout === "root" ? "" : "games/" + gameId + "/") + name;
  return { record: "games/" + gameId + "/game.json", state: at("state.json"), names: at("map-names.json"), setup: key => at("map-configs/" + key + ".json"), at };
}
const ACTIVE = "games/active.json", heroFile = name => "saved-heroes/" + name + ".json", heroPicture = name => "saved-heroes/pictures/" + name;

// Whether files can have these paths in one folder of this system. Gives a function that is asked for one path after another and answers
// why not, or "": what a Linux disk holds can be more than a Windows disk does, which would write "a:b" and "a." into other files.
function placer(platform = process.platform) {
  const had = new Set();
  return name => {
    if (platform !== "win32") return "";
    if (name.split("/").some(p => /[<>:"|?*\\\x00-\x1f]|[. ]$/.test(p) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(p))) return "is not a name that Windows allows";
    const same = name.toUpperCase();
    if (had.has(same)) return "is the same as another but for capitals, and Windows keeps only one of them";
    had.add(same);
    return "";
  };
}

module.exports = { placer, modeOf, ROOT_ID, ACTIVE, classify, placesOf, heroFile, heroPicture };
