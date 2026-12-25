// Diabolic VTT - a small self-hosted virtual tabletop.
// No dependencies: Node's http server, Server-Sent Events for live sync, one JSON file for state.
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const Scaling = require("./client/scaling.js");
const RulesCatalog = require("./engine/rules-catalog.js");
const MapConfiguration = require("./engine/map-configuration.js");
const MapSetupBundle = require("./engine/map-setup-bundle.js");
const MapSetupStatus = require("./engine/map-setup-status.js");
const MapSetupLint = require("./engine/map-setup-lint.js");
const MapGrid = require("./engine/map-grid.js");
const Movement = require("./engine/movement.js");
const Terrain = require("./engine/terrain.js");
const TerrainCost = require("./engine/terrain-cost.js");
const Elevation = require("./engine/elevation.js");
const TurnGuide = require("./engine/turn-guide.js"); // what each hero in a fight has left to do this turn
const combatMovement = require("./engine/combat-movement.js").create({ baseSpeed: (t, own) => effectSpeed(t, own) }); // speed under active effects (effectSpeed)
const DoorInteraction = require("./engine/door-interaction.js");
const MapThings = require("./engine/map-things.js"); // what a hero can use on a map and try with an NPC
const GridStyle = require("./client/grid-style.js");
const BuildSheet = require("./engine/build-sheet.js");
const PictureUrl = require("./engine/picture-url.js");
const SavedHeroes = require("./engine/saved-heroes.js");
const VisionRuntime = require("./engine/vision-runtime.js");
const VisionElevation = require("./engine/vision-elevation.js"); // Phase 16D: sight, light and cover with height
const Flight = require("./engine/flight.js"), Area3d = require("./engine/area-3d.js"); // Phase 16E: flying, climbing and areas in 3D
const SightShape = require("./engine/sight-shape.js");
const WallArt = require("./engine/wall-art.js"); // the painted walls behind the traced ones, drawn with what is seen
const Exploration = require("./engine/exploration.js");
const ExplorationStore = require("./engine/exploration-store.js");
const HeroPreview = require("./engine/hero-preview.js");
const CarriedLight = require("./engine/carried-light.js");
const RoomLightState = require("./engine/room-light-state.js");
const DarknessDoors = require("./engine/darkness-doors.js");
const LairExitSeal = require("./engine/lair-exit-seal.js");
const Conditions = require("./engine/conditions-2014.js");
const Effects = require("./engine/effects.js");
const Concentration = require("./engine/concentration-2014.js");
const RevealAreas = require("./engine/reveal-areas.js");
const MapPins = require("./engine/map-pins.js");
const MapDrawings = require("./engine/map-drawings.js");
const LocalAi = require("./engine/local-ai.js");
const CreatureForms = require("./engine/creature-forms.js"), MapRegions = require("./engine/map-regions.js");
const CreatureProfiles = require("./engine/creature-profiles.js"); // the pack's own creature profiles (content/monster-profiles)
const CampaignManifest = require("./engine/campaign-manifest.js");
const AreaEvents = require("./engine/area-events.js");
const DmGuide = require("./engine/dm-guide.js"); // the DM's step-by-step guide (content/dm-guide.json)
const VillageTravel = require("./engine/village-travel.js"); // travel between places (content/village-paths.json)
const MapExits = require("./engine/map-exits.js"); // walking to another map (content/map-exits.json)
const VillainPowers = require("./engine/villain-powers.js"); // what the summoning Essences give the villain (content/villain-powers.json)
const EssencePowers = require("./engine/essence-powers.js"); // what an absorbed Essence does for its hero (the Essence note's Power lines)
const NightRun = require("./engine/night-run.js"); // a night that plays by itself (content/no-dm-night.json)
const Encounters = require("./engine/encounters.js"); // monsters the table rolls and places (content/encounters.json)
const RoomMaterials = require("./engine/room-materials.js"); // what belongs to each map (content/room-materials.json)
const GoalRules = require("./engine/goal-rules.js"); // Phase 10: goals that open or resolve by themselves
const Authentication = require("./engine/authentication.js");
const Authorization = require("./engine/authorization.js");
const CampaignLedger = require("./engine/campaign-ledger.js");
const PartyLedger = require("./engine/party-ledger.js"); // the party's list and coins, session notes, experience points and the goals the players know
const LairCounterplay = require("./engine/lair-counterplay.js");
const GameLibrary = require("./engine/game-library.js");
const CampaignExport = require("./engine/campaign-export.js");
const Creator = require("./engine/campaign-creator.js"), CampaignPackage = require("./engine/campaign-package.js"); // the Campaign Creator (docs/campaign-creator.md)
const CampaignTheme = require("./engine/campaign-theme.js");

const PORT = Number(process.env.PORT || 3000);
const CONTENT_DIR = path.resolve(process.env.CONTENT_DIR || "/content"); // the deployment's campaign pack (read-only)
// CONTENT_PACKS_DIR (optional): a folder of campaign packs, one subfolder each, all listed in the library (docs/dm-dashboard.md)
const DATA = path.resolve(process.env.DATA_DIR || "/data");          // the data volume: the game library and every game
const CLIENT = path.join(__dirname, "client");
const DEPLOYMENT_TITLE = process.env.GAME_TITLE || "Diabolic VTT";
// The version GET /api/version reports comes from package.json, the only source (version.js, docs/versioning.md). The image
// also sets APP_VERSION (checked against it) and APP_BUILD (the commit), reported as build. A contradicting APP_VERSION is
// a wrong build: the package.json version is still reported, and the console says so.
const APP = require("./version.js").resolveVersion({ packageVersion: require("./package.json").version,
  appVersion: process.env.APP_VERSION, appBuild: process.env.APP_BUILD });
if (APP.problem) console.warn("Version check: " + APP.problem + ". /api/version reports " + APP.version + ".");
const positiveLimit = (value, fallback) => Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : fallback;
const MAP_COUNT_LIMIT = positiveLimit(process.env.MAP_COUNT_LIMIT, 100);
const MAP_BYTES_LIMIT = positiveLimit(process.env.MAP_BYTES_LIMIT, 500e6);
// Player token pictures (/api/upload) are limited the same way as uploaded maps.
const UPLOAD_COUNT_LIMIT = positiveLimit(process.env.UPLOAD_COUNT_LIMIT, 500);
const UPLOAD_BYTES_LIMIT = positiveLimit(process.env.UPLOAD_BYTES_LIMIT, 250e6);
const PROFILES = path.join(__dirname, "monster-profiles");
const SRD = path.join(__dirname, "catalogs", "srd-5.1"); // System Reference Document 5.1 (CC BY 4.0): the free rules and catalogs
const BOOKS = path.resolve(process.env.BOOKS_DIR || "/books"); // optional read-only rulebook PDFs (never in the repo)
// Optional DM-only local AI (Ollama). Off unless OLLAMA_URL is set; see docs/local-ai-walkthrough.md.
const localAi = LocalAi.create({ env: process.env });
// ---------- the game the server runs (docs/dm-dashboard.md) ----------
// The campaign library and the game instances (engine/game-library.js). The server runs one game at a time: the one
// data/games/active.json names, else the root game (state.json and its folders at the root of the data folder, on the
// deployment's pack read live: a deployment that never uses the DM dashboard runs exactly as before). Everything below that
// names a game's files or its pack is bound to the running game, and useGame binds them to another one.
const library = GameLibrary.create({ dataDir: DATA, contentDir: CONTENT_DIR, packsDir: process.env.CONTENT_PACKS_DIR || "", title: DEPLOYMENT_TITLE, warn: m => console.warn(m) });
let GAME_ID = library.activeId();
let GAME_RECORD = GAME_ID === library.ROOT_ID ? null : library.game(GAME_ID); // the root game's record is made only when asked for
let GAME_DIR, CONTENT, TITLE, THEME = null, UPLOADS, MAP_UPLOADS, MAP_CONFIGS, MAP_NAMES, STATE_FILE, BACKUPS, MANIFEST = null;
let EXTRA_NOTES = [], NAVIGATION_MAPS = new Set(), LIBRARY = null;
let ROOM_MATERIALS = null; // the pack's content/room-materials.json (engine/room-materials.js); null without the file
let AREA_EVENTS = null; // the pack's content/area-events.json, checked once (engine/area-events.js); null without the file
let mapNames = {};
let CREATURE_FORMS = []; // campaign.json "creatureForms" checked on the disk (engine/creature-forms.js)
// The campaign pack's optional campaign.json: its feature switches go to every screen with the catalog, and the screens hide
// what is switched off. No campaign.json (the Halloween pack): no switches are sent and everything shows, as it always has.
// One that cannot be read is reported once and treated the same way.
function bindGame(rec) {
  GAME_ID = rec ? rec.id : library.ROOT_ID; GAME_RECORD = rec;
  GAME_DIR = rec ? library.gameDir(rec) : DATA;
  CONTENT = rec ? library.contentDir(rec) : CONTENT_DIR; // campaign pack (read-only)
  UPLOADS = path.join(GAME_DIR, "uploads");
  MAP_UPLOADS = path.join(GAME_DIR, "map-uploads");
  MAP_CONFIGS = path.join(GAME_DIR, "map-configs");
  MAP_NAMES = path.join(GAME_DIR, "map-names.json");
  STATE_FILE = path.join(GAME_DIR, "state.json");
  BACKUPS = path.join(GAME_DIR, "backups"); // the DM's saved-game backups (/api/v1/game/backups)
  MANIFEST = (() => { try { return CampaignManifest.loadManifest(CONTENT, m => console.error("campaign.json: " + m)); } catch (e) { console.error("campaign.json was not used: " + e.message); return null; } })();
  EXTRA_NOTES = checkedExtraNotes(MANIFEST ? MANIFEST.extraNotes : []); // campaign.json "extraNotes", checked on the disk once
  NAVIGATION_MAPS = new Set(((MANIFEST && MANIFEST.navigationMaps) || []).map(n => n.toLowerCase()));
  LIBRARY = checkedLibrary(MANIFEST ? MANIFEST.library : null); // campaign.json "library", its files checked on the disk once
  AREA_EVENTS = AreaEvents.load(CONTENT, m => console.error("content/area-events.json: " + m)); // the DM's Events panel
  { // the story's quests (content/map-things.json) are goals like any other
    const quests = typeof MapThings === "object" ? MapThings.load(CONTENT).quests : [];
    if (AREA_EVENTS && quests.length) AREA_EVENTS = Object.freeze({ count: AREA_EVENTS.count + quests.length, areas: Object.freeze([...AREA_EVENTS.areas, Object.freeze({ id: "story-quests", title: "Quests", events: Object.freeze(quests) })]) });
  }
  ROOM_MATERIALS = RoomMaterials.load(CONTENT, sayRoomMaterials); // what the DM's screen shows on each map
  // the campaign's colours (engine/campaign-theme.js: content/theme.json, else campaign.json "theme"), sent with the catalog
  THEME = (() => { try { return CampaignTheme.loadTheme(CONTENT); } catch (e) { console.error("content/theme.json was not used: " + e.message); return null; } })();
  TITLE = rec && rec.layout !== "root" ? (MANIFEST && MANIFEST.title) || rec.campaign.title || DEPLOYMENT_TITLE : DEPLOYMENT_TITLE;
  mapNames = {};
  try { mapNames = JSON.parse(fs.readFileSync(MAP_NAMES, "utf8")); } catch {}
  fs.mkdirSync(UPLOADS, { recursive: true });
  fs.mkdirSync(MAP_UPLOADS, { recursive: true });
  fs.mkdirSync(MAP_CONFIGS, { recursive: true });
  fs.mkdirSync(BACKUPS, { recursive: true });
  CREATURE_FORMS = CreatureForms.checked(MANIFEST ? MANIFEST.creatureForms : [], CONTENT, m => console.error(m));
}
bindGame(GAME_RECORD);
// The saved heroes (engine/saved-heroes.js, docs/saved-heroes.md): one folder for the whole server, whichever game is running.
const savedHeroes = SavedHeroes.create({ dir: path.join(DATA, "saved-heroes"), warn: m => console.warn(m) });

// ---------- who is asking (docs/security-model.md) ----------
// AUTH_MODE: trusted (the default, for a home table: everything works exactly as it always has) or protected (everybody signs
// in; every route is checked on the server against engine/authorization.js before it runs). A value that is neither mode, or
// protected without a DM passphrase of 8 characters or more, stops the server: a mistake never leaves a protected game open.
const AUTH_MODE = (() => { try { return Authorization.mode(process.env.AUTH_MODE); } catch (e) { console.error(e.message); process.exit(1); } })();
const PROTECTED = AUTH_MODE === "protected";
const AUTH_OPTIONS = { playerBooks: process.env.AUTH_PLAYER_BOOKS === "1" }; // rulebooks are the DM's unless opened to players
if (PROTECTED && String(process.env.DM_PASSPHRASE || "").length < 8) { console.error("AUTH_MODE=protected needs DM_PASSPHRASE, 8 characters or more."); process.exit(1); }
// Sign-in records (join-code hashes and session-token hashes, never the codes or tokens): a file of their own beside the saved
// game, never in it, so saved-game backups and exports never carry them. Written only in protected mode.
const AUTH_FILE = path.join(DATA, "auth.json");
const hoursEnv = (name, fallback) => { const n = Number(process.env[name]); return Number.isFinite(n) && n > 0 ? n * 3600e3 : fallback; };
let authSaveTimer = null;
function saveAuth() {
  clearTimeout(authSaveTimer); authSaveTimer = null;
  const tmp = AUTH_FILE + ".tmp";
  try { fs.writeFileSync(tmp, JSON.stringify(auth.toJSON()), { mode: 0o600 }); fs.renameSync(tmp, AUTH_FILE); }
  catch (e) { console.error("The sign-in records could not be saved: " + e.message); try { fs.unlinkSync(tmp); } catch {} }
}
const auth = PROTECTED ? Authentication.create({
  dmPassphrase: process.env.DM_PASSPHRASE, dmName: process.env.DM_NAME,
  idleMs: hoursEnv("AUTH_SESSION_IDLE_HOURS", Authentication.DEFAULTS.idleMs), maxAgeMs: hoursEnv("AUTH_SESSION_MAX_HOURS", Authentication.DEFAULTS.maxAgeMs),
  // a sign-in, sign-out or code change is saved at once; plain use (a session kept alive) at most every few seconds
  onChange: kind => { if (kind !== "touch") return saveAuth(); if (!authSaveTimer) { authSaveTimer = setTimeout(saveAuth, 5000); authSaveTimer.unref(); } },
}) : null;
if (auth) {
  try { auth.load(JSON.parse(fs.readFileSync(AUTH_FILE, "utf8"))); }
  catch (e) { if (e.code !== "ENOENT") console.error("The sign-in records could not be read; everybody signs in again: " + e.message); }
}
// The person behind a request in protected mode: { role, name, sessionId } from the session cookie or Bearer token, or null.
// Worked out once per request. Always null in trusted mode.
function principalOf(req) {
  if (!auth || !req) return null;
  if (req.principal !== undefined) return req.principal;
  const s = auth.verify(Authentication.tokenFrom(req.headers || {}));
  return req.principal = s ? { role: s.role, name: s.name, sessionId: s.id } : null;
}
// A request that changes something must come from this game's own page: a browser that says the request came from another
// site (Origin or Sec-Fetch-Site) is refused. The session cookie is SameSite=Strict as well; this is the second lock.
function sameSite(req) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return true;
  if (req.headers["sec-fetch-site"] === "cross-site") return false;
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}
// where a sign-in came from, for the failed sign-in limits: the socket's address; behind a proxy (TRUST_PROXY=1) the first
// address the proxy names
function remoteAddress(req) {
  const fwd = process.env.TRUST_PROXY === "1" && req.headers["x-forwarded-for"];
  return (typeof fwd === "string" && fwd.split(",")[0].trim()) || (req.socket && req.socket.remoteAddress) || "unknown";
}

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif",
  ".svg": "image/svg+xml", ".json": "application/json", ".md": "text/plain; charset=utf-8", ".pdf": "application/pdf" };
const IMG = /\.(png|jpe?g|webp|gif)$/i;
const enc = rel => "/content/" + encodeURI(rel);
const read = rel => { try { return fs.readFileSync(path.join(CONTENT, rel), "utf8"); } catch { return ""; } };

// ---------- catalog: maps, monsters, notes and tokens found in the campaign pack ----------
function listImages(dir) {
  try { return fs.readdirSync(path.join(CONTENT, dir)).filter(f => IMG.test(f)).map(f => ({ file: f, url: enc(dir + "/" + f) })); }
  catch { return []; }
}
const listMd = dir => { try { return fs.readdirSync(path.join(CONTENT, dir)).filter(f => f.endsWith(".md")).sort(); } catch { return []; } };
// monster profiles (app/monster-profiles/*.json): level 1-20 builds, matched to monsters by name
const profiles = {};
try { for (const f of fs.readdirSync(PROFILES).filter(f => f.endsWith(".json"))) {
  try { const pr = JSON.parse(fs.readFileSync(path.join(PROFILES, f), "utf8")); profiles[Scaling.key(pr.name)] = { file: f, data: pr }; }
  catch (e) { console.error("bad monster profile", f, e.message); }
} } catch {}
const profileOf = name => profiles[Scaling.key(name)];
// Read dimensions by signature, not filename: campaign artwork may use a different extension.
function imageDimensions(b, partial = false) {
  const dimensions = (width, height) => width > 0 && height > 0 ? { width, height } : null;
  if (b.length >= 24 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
      b.readUInt32BE(8) === 13 && b.toString("ascii", 12, 16) === "IHDR")
    return dimensions(b.readUInt32BE(16), b.readUInt32BE(20));
  if (b.length >= 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") {
    for (let i = 12; i + 8 <= b.length;) {
      const type = b.toString("ascii", i, i + 4), size = b.readUInt32LE(i + 4), p = i + 8;
      if (type === "VP8X" && size >= 10 && p + 10 <= b.length)
        return dimensions(1 + b.readUIntLE(p + 4, 3), 1 + b.readUIntLE(p + 7, 3));
      if (type === "VP8 " && size >= 10 && p + 10 <= b.length && !(b[p] & 1) &&
          b[p + 3] === 0x9d && b[p + 4] === 1 && b[p + 5] === 0x2a)
        return dimensions(b.readUInt16LE(p + 6) & 0x3fff, b.readUInt16LE(p + 8) & 0x3fff);
      if (type === "VP8L" && size >= 5 && p + 5 <= b.length && b[p] === 0x2f) {
        const bits = b.readUInt32LE(p + 1);
        return dimensions(1 + (bits & 0x3fff), 1 + ((bits >>> 14) & 0x3fff));
      }
      i = p + size + (size & 1);
    }
  }
  if (b.length >= 2 && b[0] === 0xff && b[1] === 0xd8) {
    const sof = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
    let dims = null, orientation = null, headerEnded = false;
    for (let i = 2; i < b.length;) {
      if (b[i++] !== 0xff) break;
      while (i < b.length && b[i] === 0xff) i++;
      if (i >= b.length) break;
      const marker = b[i++];
      if (marker === 0xd9 || marker === 0xda) { headerEnded = true; break; }
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (i + 2 > b.length) break;
      const size = b.readUInt16BE(i);
      if (size < 2 || i + size > b.length) break;
      if (marker === 0xe1 && orientation === null) orientation = jpegExifOrientation(b, i + 2, i + size);
      if (sof.has(marker) && size >= 8 && !dims)
        dims = dimensions(b.readUInt16BE(i + 5), b.readUInt16BE(i + 3));
      i += size;
    }
    // A partial header can contain SOF before its EXIF segment. Read through
    // the start of scan before caching dimensions from a prefix of the file.
    if (!dims || (partial && !headerEnded)) return null;
    return orientation >= 5 && orientation <= 8 ? { width: dims.height, height: dims.width } : dims;
  }
  return null;
}
// JPEG EXIF APP1: inspect only the bounded IFD0 orientation SHORT, accepting
// both TIFF byte orders. Ignore malformed or unrelated metadata.
function jpegExifOrientation(b, start, end) {
  if (end - start < 14 || b.toString("ascii", start, start + 6) !== "Exif\0\0") return null;
  const t = start + 6, order = b.toString("ascii", t, t + 2);
  if (order !== "II" && order !== "MM") return null;
  const u16 = i => order === "II" ? b.readUInt16LE(i) : b.readUInt16BE(i);
  const u32 = i => order === "II" ? b.readUInt32LE(i) : b.readUInt32BE(i);
  if (u16(t + 2) !== 42) return null;
  const offset = u32(t + 4);
  if (offset < 8 || offset > end - t - 2) return null;
  const ifd = t + offset, count = u16(ifd);
  if (count > Math.floor((end - ifd - 2) / 12)) return null;
  for (let i = 0; i < count; i++) {
    const entry = ifd + 2 + i * 12;
    if (u16(entry) !== 0x0112 || u16(entry + 2) !== 3 || u32(entry + 4) !== 1) continue;
    const value = u16(entry + 8);
    return value >= 1 && value <= 8 ? value : null;
  }
  return null;
}
const mapDimensionCache = new Map();
function mapDimensions(file) {
  if (!mapDimensionCache.has(file)) {
    let result = null, fd;
    try {
      fd = fs.openSync(file, "r");
      // Most headers fit in the first 64 KiB. Grow for JPEG metadata before SOF.
      const size = fs.fstatSync(fd).size;
      let limit = Math.min(size, 65536);
      while (limit > 0) {
        const header = Buffer.alloc(limit);
        const count = fs.readSync(fd, header, 0, limit, 0);
        result = imageDimensions(header.subarray(0, count), count < size);
        if (result || limit >= size || count < limit) break;
        limit = Math.min(size, limit * 2);
      }
    } catch {} finally { if (fd !== undefined) fs.closeSync(fd); }
    mapDimensionCache.set(file, result || { width: 1, height: 1 });
  }
  return mapDimensionCache.get(file);
}
// A one-pixel sentinel or a tiny built-in placeholder is not reliable battle-map geometry.
// Uploaded images retain their actual dimensions, including deliberately small test images.
function knownGridDimensions(room) {
  return !!room && [room.width,room.height].every(n=>Number.isInteger(n)&&n>= (room.custom?2:5)&&n<=100000);
}
function placementGrid(room,cols) {
  if (!knownGridDimensions(room)) return null;
  if (!Number.isInteger(cols)||cols<5||cols>120) return null;
  return MapGrid.createGrid(room.width,room.height,cols,room.calibration);
}
// ----- campaign.json "extraNotes" (engine/campaign-manifest.js checks their shape) -----
// Notes a campaign keeps outside the folders the catalog reads, listed for the DM's reference menu. Each must be a .md file
// inside the campaign folder (safeJoin, then its real path, so a link cannot lead out), never in the private map setups folder;
// one that is not is left out with one line in the log when the game is bound. A note is everybody's only when the list says
// audience "players" and its own front matter already says visibility: player-open (never under "DM Secrets/"): the list
// never opens a note its own front matter keeps back. Everything else is the DM's, as every note outside "Player Guide" is.
function checkedExtraNotes(list) {
  const out = [];
  for (const e of list || []) {
    const why = campaignFileProblem(e.path);
    if (why) { console.error(`campaign.json: extra note "${e.path.slice(0, 120)}" was left out: ${why}.`); continue; }
    out.push(e);
  }
  return out;
}
// Why a file campaign.json names cannot be used, or "": safeJoin inside the campaign folder, not the private map setups folder,
// and its real path (a link followed) still inside the folder and a file.
function campaignFileProblem(rel) {
  const within = (inner, outer) => { const a = process.platform === "win32" ? inner.toLowerCase() : inner, b = process.platform === "win32" ? outer.toLowerCase() : outer; return a.startsWith(b + path.sep); };
  let root; try { root = fs.realpathSync(CONTENT); } catch { root = CONTENT; }
  const full = safeJoin(CONTENT, rel), blocked = path.join(CONTENT, "content", "map-configs");
  if (!full) return "it is outside the campaign folder";
  if (full.toLowerCase() === blocked.toLowerCase() || full.toLowerCase().startsWith(blocked.toLowerCase() + path.sep)) return "it is in a private folder";
  let real; try { real = fs.realpathSync(full); } catch { return "there is no such file"; }
  if (!within(real, root)) return "it leads outside the campaign folder";
  try { if (!fs.statSync(real).isFile()) return "it is not a file"; } catch { return "there is no such file"; }
  return "";
}
// ----- campaign.json "library" (engine/campaign-manifest.js checks its shape; client/library-panel.js draws it) -----
// The DM's Library: book covers to choose the book the players' roll found, and each book's notes in one panel. Each file is
// checked on the disk as an extra note is: a book whose cover cannot be used is left out, a note that cannot be used leaves
// out that note, each with one line in the log. null without the key: no Library anywhere.
// state.library { found: [{ id, located, text, at }] }, there only once a book has been shown: the books shown to the players
// (cover and title; located: found but not yet reachable, so its text cannot be shared), and text: its manuscript note is
// shared with them. Saved with the game and forgotten by a campaign reset.
function checkedLibrary(lib) {
  if (!lib) return null;
  const say = m => console.error("campaign.json: " + m), books = [];
  const rules = list => list.filter(p => { const why = campaignFileProblem(p); if (why) say(`library rule note "${p.slice(0, 120)}" was left out: ${why}.`); return !why; });
  for (const b of lib.books) {
    const why = campaignFileProblem(b.cover);
    if (why) { say(`library book "${b.title.slice(0, 80)}" was left out: its cover: ${why}.`); continue; }
    const book = { ...b, rules: rules(b.rules) };
    for (const k of ["manuscript", "reference", "reward"]) if (book[k]) { const w = campaignFileProblem(book[k]); if (w) { say(`library book "${b.title.slice(0, 80)}": its ${k} note "${book[k].slice(0, 120)}" was left out: ${w}.`); delete book[k]; } }
    books.push(book);
  }
  return { title: lib.title, rules: rules(lib.rules), books };
}
// The DM's catalog of the Library: { title, rules: [note url], books: [{ id, title, cover, discovery, rarity, source,
// manuscript, reference, reward, rules }] } with addresses for paths. Never sent to a player.
function libraryCatalog() {
  if (!LIBRARY) return null;
  const nul = v => v === undefined ? null : v;
  return { title: LIBRARY.title, rules: LIBRARY.rules.map(enc), books: LIBRARY.books.map(b => ({ id: b.id, title: b.title, cover: enc(b.cover), discovery: b.discovery, rarity: b.rarity, source: b.source,
    manuscript: b.manuscript ? enc(b.manuscript) : null, reference: b.reference ? enc(b.reference) : null, reward: b.reward ? enc(b.reward) : null, rules: b.rules.map(enc) })).map(b => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, nul(v)]))) };
}
// The Library's notes as catalog notes (group "Library", hidden from the reference menu), so a [[link]] to one opens in the app.
function libraryNoteEntries(listed) {
  if (!LIBRARY) return [];
  const have = new Set(listed.map(n => Authorization.contentPath(n.url))), out = [];
  const add = p => { const url = enc(p), rel = Authorization.contentPath(url); if (!rel || have.has(rel)) return; have.add(rel); out.push({ group: "Library", name: path.posix.basename(p).slice(0, -3), url, extra: true, hidden: true }); };
  for (const p of LIBRARY.rules) add(p);
  for (const b of LIBRARY.books) { for (const k of ["manuscript", "reference", "reward"]) if (b[k]) add(b[k]); for (const p of b.rules) add(p); }
  return out;
}
// Every other note of a campaign pack (a folder with a campaign.json), for the DM: left out of the reference menu, but a
// [[link]] to one opens in the app like any listed note, so a pack's authoring folders (Storyline, Locations, Mechanics...) can
// be read at the table. Not read: README.md and other notes at the root that are not guides, folders whose name starts with a
// dot, content/, Planning/, Templates/ and Characters/Heroes/. A player's catalog never has them (catalogFor).
const PACK_NOTE_SKIP = new Set(["content", "planning", "templates"]), PACK_FILE_MAX = 2000;
// the files of the pack's folders (not its root) that pass the test, in a steady order: [path with "/"]
function packFiles(test) {
  const out = [];
  const walk = (dir, depth) => {
    let entries; try { entries = fs.readdirSync(path.join(CONTENT, dir), { withFileTypes: true }); } catch { return; }
    for (const e of entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
      if (e.name.startsWith(".")) continue;
      const rel = dir ? dir + "/" + e.name : e.name;
      if (e.isDirectory()) { if (depth < 8 && !(dir === "" && PACK_NOTE_SKIP.has(e.name.toLowerCase())) && rel.toLowerCase() !== "characters/heroes") walk(rel, depth + 1); }
      else if (e.isFile() && dir && out.length < PACK_FILE_MAX && test(e.name)) out.push(rel);
    }
  };
  walk("", 0);
  return out;
}
function packNoteEntries(listed) {
  if (typeof MANIFEST === "undefined" || !MANIFEST) return [];
  const have = new Set(listed.map(n => Authorization.contentPath(n.url))), out = [];
  for (const rel of packFiles(f => f.endsWith(".md"))) {
    const url = enc(rel), key = Authorization.contentPath(url);
    if (key && !have.has(key)) { have.add(key); out.push({ group: "Campaign notes", name: path.posix.basename(rel).slice(0, -3), url, extra: true, hidden: true }); }
  }
  return out;
}
// The pictures of a campaign pack by file name, for the DM's note reader: a note's ![[Picture.png]] is drawn from here
// (client/notes.js). The same folders as packNoteEntries; a name two pictures share goes to the first. The DM's alone (catalogFor).
function packPictureEntries() {
  if (typeof MANIFEST === "undefined" || !MANIFEST) return [];
  const seen = new Set(), out = [];
  for (const rel of packFiles(f => IMG.test(f))) { const name = path.posix.basename(rel), k = name.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push({ name, url: enc(rel) }); } }
  return out;
}
// The saved shelf, read safely: [{ id, located, text, at }] of books the Library still has, each once.
function libraryFound() {
  const raw = state.library && typeof state.library === "object" && Array.isArray(state.library.found) ? state.library.found : [];
  const known = new Set(LIBRARY ? LIBRARY.books.map(b => b.id) : []), seen = new Set(), out = [];
  for (const e of raw) if (e && typeof e.id === "string" && known.has(e.id) && !seen.has(e.id)) { seen.add(e.id); out.push({ id: e.id, located: e.located === true, text: e.text === true && e.located !== true, at: Number(e.at) || 0 }); }
  return out;
}
// What a player's screen is told of the shelf: { libraryShelf: { title, books: [{ title, cover, located, text? }] } }, text being the
// manuscript note's address once shared. Nothing without a Library or before a book is shown.
function libraryShelfFor() {
  const found = libraryFound(); if (!found.length) return {};
  const by = new Map(LIBRARY.books.map(b => [b.id, b]));
  return { libraryShelf: { title: LIBRARY.title, books: found.map(e => { const b = by.get(e.id); return { title: b.title, cover: enc(b.cover), located: e.located, ...(e.text && b.manuscript ? { text: enc(b.manuscript) } : {}) }; }) } };
}
// The front matter (between the first two "---" lines) says visibility: player-open.
function playerOpenNote(text) {
  const m = String(text || "").match(/^﻿?---\r?\n([\s\S]*?)\r?\n---[ \t]*(\r?\n|$)/);
  return !!m && /^visibility:[ \t]*["']?player-open["']?[ \t]*$/m.test(m[1]);
}
// The catalog's entries for the extra notes: { group, name, url, extra: true, players?: true, showable?: true }. A note gone from the disk since
// the game was bound, or one the catalog already lists, is left out quietly.
function extraNoteEntries(listed) {
  const have = new Set(listed.map(n => Authorization.contentPath(n.url))), out = [];
  for (const e of (typeof EXTRA_NOTES !== "undefined" && EXTRA_NOTES) || []) {
    const url = enc(e.path), rel = Authorization.contentPath(url);
    if (!rel || have.has(rel)) continue;
    let text; try { text = fs.readFileSync(path.join(CONTENT, e.path), "utf8"); } catch { continue; }
    have.add(rel);
    const open = rel.split("/")[0] !== "dm secrets" && playerOpenNote(text);
    const players = e.audience === "players" && !e.reveal && open, showable = e.reveal === "dm" && open; // showable: a handout, the players' once the DM shows it
    out.push({ group: e.group, name: path.posix.basename(e.path).slice(0, -3), url, extra: true, ...(players ? { players: true } : {}), ...(showable ? { showable: true } : {}) });
  }
  return out;
}
// The DM's guides. A campaign keeps them at its root (the original layout) or in a "Player Guide" and a "DM Secrets" folder;
// both are read, each folder one level deep only. Vault housekeeping notes (release review, search index, vault validation),
// at the root or in "Planning", are marked hidden: the reference menu leaves them out, a link to them still opens. Nothing
// else is read from "Planning" (session notes, private planning) and nothing from any other folder (heroes, raw sources).
const GUIDE_DIRS = ["", "Player Guide", "DM Secrets"];
const HOUSEKEEPING_NOTE = /^(Campaign Release Review|Campaign Search Index|Vault Validation)\.md$/i;
function guideNotes(listMd, enc) {
  const notes = [], note = (dir, f, hidden) => notes.push({ group: "Guides", name: f.slice(0, -3), url: enc(dir ? `${dir}/${f}` : f), ...(hidden ? { hidden: true } : {}) });
  for (const dir of GUIDE_DIRS) for (const f of listMd(dir)) if (f !== "README.md") note(dir, f, HOUSEKEEPING_NOTE.test(f));
  for (const f of listMd("Planning")) if (HOUSEKEEPING_NOTE.test(f)) note("Planning", f, true);
  return notes;
}
let catCache = null, catTime = 0;
// content/room-materials.json as the DM's screen reads it: checked against this catalog (engine/room-materials.js). The
// catalog is made again every few seconds, so each thing wrong with the file is said once.
const roomMaterialsSaid = new Set();
function sayRoomMaterials(m) { if (!roomMaterialsSaid.has(m)) { roomMaterialsSaid.add(m); console.error("content/room-materials.json: " + m); } }
function roomMaterialsCatalog(cat) {
  return RoomMaterials.resolve(ROOM_MATERIALS, {
    maps: cat.maps.map(m => m.name), creatures: [...cat.monsters.map(m => m.name), ...cat.tokens.filter(t => t.kind !== "player").map(t => t.name)],
    areas: typeof AREA_EVENTS !== "undefined" && AREA_EVENTS ? AREA_EVENTS.areas : [], books: typeof LIBRARY !== "undefined" && LIBRARY ? LIBRARY.books : [],
    essences: cat.monsters.map(m => m.essence).filter(Boolean), noteExists: p => !p.split("/").includes("..") && fs.existsSync(path.join(CONTENT, p)), url: enc }, sayRoomMaterials);
}
function materialsChoices() {
  const cat = catalog(), item = (value, label = value) => ({ value, label });
  const events = typeof AREA_EVENTS !== "undefined" && AREA_EVENTS ? AREA_EVENTS.areas.flatMap(a => [item(a.id, "All of " + a.title), ...a.events.map(e => item(e.id, a.title + ": " + e.title))]) : [];
  let file = null;
  try { file = RoomMaterials.normalize(JSON.parse(fs.readFileSync(path.join(CONTENT, RoomMaterials.FILE), "utf8"))); } catch {}
  return { maps: cat.maps.map(m => m.name), file, choices: {
    creatures: [...new Set([...cat.monsters.map(m => m.name), ...cat.tokens.filter(t => t.kind !== "player").map(t => t.name)])].map(n => item(n)),
    events, items: [], books: typeof LIBRARY !== "undefined" && LIBRARY ? LIBRARY.books.map(b => item(b.title)) : [],
    essences: [...new Set(cat.monsters.map(m => m.essence).filter(Boolean))].map(n => item(n)),
    tools: [["candy", "Candy: rolls, held candy and the Tricks ledger", "tricksOrTreats"], ["devilsDie", "The Devil's Die: groups, rolling, sending in", "devilsDie"], ["fifthToll", "The Fifth Toll (summoning)", "essence"],
      ["clock", "The campaign clock", "campaignClock"], ["resurrection", "Bringing a hero back", "essence"], ["trust", "Trust", "finalProgression"]].filter(([, , feature]) => (cat.features || {})[feature] !== false).map(([v, label]) => item(v, label)),
    notes: cat.notes.map(n => { const rel = decodeURIComponent(n.url).replace(/^\/content\//, ""); return item(rel, rel.replace(/\.md$/, "")); }).sort((a, b) => a.label.localeCompare(b.label)) } };
}
// A lair note's front matter "victory": one quoted line saying what counts as winning the fight there when not every monster
// is down (shown in the DM's "After the fight"). null without one; capped at 2000 characters.
function lairVictory(note) {
  const front = (String(note || "").match(/^---\r?\n([\s\S]*?)\r?\n---/) || [])[1] || "";
  const m = front.match(/^victory:[ \t]*"((?:[^"\\\r\n]|\\.)*)"[ \t]*\r?$/m);
  if (!m) return null;
  const v = m[1].replace(/\\(.)/g, "$1").trim();
  return v && v.length <= 2000 ? v : null;
}
function catalog() {
  if (catCache && Date.now() - catTime < 10000) return catCache;
  const maps = listImages("Lairs/images").filter(i => / map\./i.test(i.file)).map(i => {
    const name = i.file.replace(/ map\.\w+$/i, ""), note = read(`Lairs/${name}.md`);
    const g = note.match(/^[ \t]*Size:[ \t]*(\d{1,3})[ \t]*[x×][ \t]*\d{1,3}\b/im) || note.match(/(\d{1,3})\s*[x×]\s*\d{1,3}\s+map/i);
    // campaign.json "navigationMaps": a travel overview, drawn with no grid
    const nav = typeof NAVIGATION_MAPS !== "undefined" && NAVIGATION_MAPS.has(name.toLowerCase());
    return { name, url: i.url, cols: g && !nav ? Number(g[1]) : null, ...(nav ? { navigation: true, grid: false } : {}), ...mapDimensions(path.join(CONTENT, "Lairs/images", i.file)), note: note ? enc(`Lairs/${name}.md`) : null };
  });
  const monsters = [];
  for (const [dir, villain] of [["Monsters", false], ["Villain", true]]) {
    for (const f of listMd(dir)) {
      const text = read(`${dir}/${f}`);
      if (!/^type:\s*"?(monster|villain)"?\s*$/m.test(text)) continue;
      const name = f.slice(0, -3), lair = (text.match(/^lair:\s*"\[\[([^\]|]+)/m) || [])[1];
      const essence = (text.match(/^essence:\s*\n\s*-\s*"([^"]+)"/m) || [])[1] || null;
      const victory = lair ? lairVictory(read(`Lairs/${lair}.md`)) : null; // the DM's alone: a player's catalog has no monsters
      const pic = listImages(`${dir}/images`).find(i => i.file.replace(/\.\w+$/, "").toLowerCase() === (name + " token").toLowerCase());
      const pr = profileOf(name), pack = typeof packProfiles === "function" ? packProfiles().by[Scaling.key(name)] : null; // the pack's own profile comes first
      monsters.push({ name, villain, essence, ...(victory ? { victory } : {}), note: enc(`${dir}/${f}`), lair: lair ? enc(`Lairs/${lair}.md`) : null,
        token: pic ? pic.url : null, profile: pack ? pack.url : pr ? "/monster-profiles/" + pr.file : null, ...(pack ? { pack: true, ...packSize(pack.data) } : {}) });
    }
  }
  const notes = guideNotes(listMd, enc);
  for (const [dir, group] of [["Story & Rules", "Story & rules"], ["Handouts", "Handouts"], ["NPCs", "NPCs"], ["Villain", "Villain"]])
    for (const f of listMd(dir)) notes.push({ group, name: f.slice(0, -3), url: enc(`${dir}/${f}`) });
  notes.push(...extraNoteEntries(notes)); // campaign.json "extraNotes"
  if (typeof LIBRARY !== "undefined" && LIBRARY) notes.push(...libraryNoteEntries(notes)); // campaign.json "library"
  notes.push(...packNoteEntries([...notes, ...monsters.map(m => ({ url: m.note })), ...maps.filter(m => m.note).map(m => ({ url: m.note }))])); // the rest of a pack's notes, by link
  if (typeof packListed === "function") packListed(monsters); // creatures the pack gives a profile but no note in Monsters/ (after the notes: their stat blocks stay notes a link opens)
  const tokens = [];
  for (const [dir, kind] of [["Monsters/images", "monster"], ["NPCs/images", "npc"], ["Villain/images", "villain"]])
    for (const i of listImages(dir).filter(i => / token\./i.test(i.file)))
      tokens.push({ name: i.file.replace(/ token\.\w+$/i, ""), url: i.url, kind });
  const uploads = fs.readdirSync(UPLOADS).filter(f => IMG.test(f))
    .map(f => ({ name: f.replace(/^\w+-/, "").replace(IMG, ""), url: "/uploads/" + encodeURIComponent(f), kind: "player" }));
  const cover = listImages("Handouts").find(i => /cover/i.test(i.file));
  // the Devil's Die: d20 -> lair, from the Monster List's "Door roll" table
  const doors = [];
  for (const m of read("Handouts/Monster-List.md").matchAll(/^\|\s*(\d{1,2})\s*\|\s*\[\[([^\]|]+)/gm)) {
    const lair = m[2].trim(), mon = monsters.find(x => x.lair === enc(`Lairs/${lair}.md`)), map = maps.find(x => x.name === lair);
    doors.push({ n: Number(m[1]), lair, monster: mon ? mon.name : null, map: map ? map.url : null });
  }
  for (const f of fs.readdirSync(MAP_UPLOADS).filter(f => IMG.test(f))) {
    const match = f.match(/^[a-f0-9]{24}-(.+)\.(png|jpg|webp)$/);
    if (match) maps.push(uploadedMapEntry(f, nonShadowingMapName(mapNames[f] || match[1], maps), mapDimensions(path.join(MAP_UPLOADS, f))));
  }
  let books = [];
  if (fs.existsSync(path.join(SRD, "SRD_CC_v5.1.pdf"))) books.push({ name: "Free rules: System Reference Document 5.1", url: "/srd/SRD_CC_v5.1.pdf" });
  try { books = books.concat(fs.readdirSync(BOOKS).filter(f => /\.pdf$/i.test(f)).sort().map(f => ({ name: f.replace(/\.pdf$/i, ""), url: "/books/" + encodeURIComponent(f) }))); } catch {}
  for (const map of maps) {
    const grid = resolvedMapConfig(map.url).configuration?.grid;
    if (grid && knownGridDimensions(map)) {
      const g = MapGrid.createGrid(map.width, map.height, 30, grid);
      if (g.lastCol >= 0 && g.lastRow >= 0) map.calibration = grid;
    }
  }
  catCache = { title: TITLE, maps, monsters, notes, doors, books, tokens: tokens.concat(uploads), cover: cover && cover.url, ...(typeof MANIFEST !== "undefined" && MANIFEST ? { features: { ...MANIFEST.features } } : {}), ...(typeof THEME !== "undefined" && THEME ? { theme: { colors: { ...THEME.colors } } } : {}), ...(typeof LIBRARY !== "undefined" && LIBRARY ? { library: libraryCatalog() } : {}) }; // (tests run this function on its own, without MANIFEST)
  catTime = Date.now();
  if (typeof guideData === "function") { const guide = guideData(catCache); if (guide) catCache.guide = guide; } // the DM's alone (catalogFor)
  if (typeof exitData === "function") { const ways = exitData(maps); if (ways) catCache.exits = ways.exits.map(({ map, to, name, area }) => ({ map, to, name, area })); } // the DM's alone (catalogFor)
  if (typeof CREATURE_FORMS !== "undefined" && CREATURE_FORMS.length) catCache.forms = CreatureForms.catalogEntries(CREATURE_FORMS); // the DM's alone (catalogFor)
  const pictures = packPictureEntries(); if (pictures.length) catCache.pictures = pictures; // the DM's alone (catalogFor)
  if (typeof AREA_EVENTS !== "undefined" && AREA_EVENTS) catCache.areaEvents = AREA_EVENTS; // the DM's alone (catalogFor)
  if (typeof ROOM_MATERIALS !== "undefined" && ROOM_MATERIALS) catCache.roomMaterials = roomMaterialsCatalog(catCache); // the DM's alone (catalogFor)
  return catCache;
}

// The campaign as a player's screen may know it, for the read-only Campaign block under My hero (client/player-campaign.js):
// the clock's round, how many unique Essences are bottled, and the title of each clue the DM has marked revealed, in order.
// Never which Essences, the trust, the monster level, a clue not yet revealed or what a clue reveals. A title is the bold words
// of the "Clue discovered" cell of the Storyline note's "Alistair clues" table; a row without them is "Clue n".
let clueTitleCache = null, clueTitleTime = 0;
function clueTitles() {
  if (clueTitleCache && Date.now() - clueTitleTime < 10000) return clueTitleCache;
  const text = read("Story & Rules/Storyline.md"), out = [], at = text.search(/^#{1,6}[ \t]*Alistair clues\b/m);
  if (at >= 0) for (const line of text.slice(at).split(/\r?\n/).slice(1)) {
    if (/^#/.test(line) || out.length >= 5) break;
    if (!/^\|\s*\d/.test(line)) continue;
    const bold = (line.replace(/^\||\|$/g, "").split("|")[1] || "").match(/\*\*([^*]{1,60})\*\*/);
    out.push(bold ? bold[1].trim().replace(/^./, ch => ch.toUpperCase()) : null);
  }
  clueTitleCache = out; clueTitleTime = Date.now();
  return out;
}
// the encounter numbers of the fights running now (a crushed Trick is on the monsters of later encounters only)
const runningEncounters = () => Object.values(state.init || {}).map(it => it && it.encounter);
// c: the player's screen. Its own heroes' candy, absorbed powers and bottles come from the campaign ledger, never anyone else's.
function playerCampaign(c) {
  const camp = state.campaign || {}, titles = clueTitles(), revealed = Array.isArray(camp.clues) ? camp.clues : [];
  const mine = c ? state.sheets.filter(sh => !sh.role && ownHero(c, sh) && typeof sh.id === "string").map(sh => sh.id) : [];
  const ledger = Array.isArray(camp.essenceLedger) || Array.isArray(camp.candyLog) || camp.finale || camp.fallen ? CampaignLedger.playerView(camp, mine, { encounters: runningEncounters() }) : {};
  // the Essence cards a player may see: every awarded one with who has it, the visual effect once absorbed, and the buff only
  // for its own hero that absorbed it; the names of the heroes the cards and candy rolls speak of
  if (ledger.found && typeof essenceText === "function") {
    const text = essenceText(), named = new Set();
    ledger.found = ledger.found.map(e => { if (e.holder) named.add(e.holder); const t = text[e.type] || {}, took = e.status === "absorbed" || e.status === "faded";
      // a bottle its own hero carries (or nobody does): that hero's player may use it, and is told what it would give
      const user = e.status === "bottled" ? (e.holder ? (mine.includes(e.holder) ? e.holder : "") : mine.find(id => !(camp.fallen || {})[id]) || "") : "";
      const use = user && !(camp.fallen || {})[user] ? { use: { hero: user, gives: t.buff || "", ...CampaignLedger.useLimits(camp, e, user) } } : {};
      return { ...e, ...use, ...(took && t.visual ? { visual: t.visual } : {}), ...(e.status === "absorbed" && mine.includes(e.holder) && t.buff ? { buff: t.buff } : {}),
        // what the table applies of that power, and its button (essencePowerView), for the hero's own player
        ...(e.status === "absorbed" && mine.includes(e.holder) && t.power && state.sheets.some(sh => sh.id === e.holder) ? { power: essencePowerView(state.sheets.find(sh => sh.id === e.holder), e.type, t.power) } : {}) }; });
    for (const r of ledger.recentCandy || []) named.add(r.heroId);
    ledger.names = Object.fromEntries([...named].map(id => [id, (state.sheets.find(sh => sh.id === id) || {}).name || "a hero"]));
  }
  return { round: camp.round, essenceCount: Array.isArray(camp.essences) ? camp.essences.length : 0,
    revealedClues: [0, 1, 2, 3, 4].filter(i => revealed[i] === true).map(i => ({ n: i + 1, title: titles[i] || "Clue " + (i + 1) })), ...ledger };
}
// ----- the player's Journal (client/player-journal.js) -----
// A hero's room is added to its visits when views are about to be sent; a hero that is gone is forgotten.
function recordVisits() {
  let changed = false;
  for (const h of state.sheets) {
    if (h.role || typeof h.id !== "string" || typeof h.room !== "string" || !h.room.startsWith("/")) continue;
    const list = (state.visited && Object.hasOwn(state.visited, h.id) && state.visited[h.id]) || [];
    if (list.includes(h.room)) continue;
    (state.visited = state.visited || {})[h.id] = [...list, h.room].slice(-200); changed = true;
  }
  if (state.visited) {
    for (const id of Object.keys(state.visited)) if (!state.sheets.some(s => s.id === id && !s.role)) { delete state.visited[id]; changed = true; }
    if (!Object.keys(state.visited).length) delete state.visited;
  }
  if (changed) save();
}
// What a player's screen is told for its Journal besides the pins of the room it is in (which it has from pinsFor already):
// { journal: { pins: [{ map, title, note }] } }, the pins marked shown on the other maps its hero has visited (for a screen
// with no hero, the maps any hero has visited). Where vision is applied to such a map, only those on a square its hero has
// explored there (with the DM's hidden and revealed areas, as in the room itself), and none where vision cannot be worked
// out; where it is not, every shown pin. Never a pin that is not shown, in any form, and nothing at all, not even the key,
// when there is none to tell. The DM is told nothing here: the DM has every pin already.
let journalLogged = false;
function journalFor(c) {
  if (c.dm || !state.pins) return {};
  try {
    const hero = c.heroId ? state.sheets.find(s => s.id === c.heroId && !s.role) : null, room = (hero && hero.room) || state.map; // as in pinsFor
    const heroes = hero ? [hero] : state.sheets.filter(s => !s.role && typeof s.id === "string"), urls = new Set();
    for (const h of heroes) for (const u of (state.visited && Object.hasOwn(state.visited, h.id) && state.visited[h.id]) || []) if (u !== room) urls.add(u);
    if (![...urls].some(url => pinsOf(url).some(p => p.shown))) return {};
    const known = new Set(catalog().maps.map(m => m.url)), maps = visionMaps(), out = [];
    for (const url of urls) {
      if (!known.has(url) || !pinsOf(url).some(p => p.shown)) continue;
      let list;
      if (!maps.has(url)) list = shownPins(pinsOf(url));
      else { const squares = knownSquares(url, { at: [url, maps.get(url), [], heroes.map(h => h.id)] }); list = squares ? MapPins.forPlayer({ pins: pinsOf(url), ...squares }) : []; }
      for (const p of list) out.push({ map: url, title: p.title, note: p.note });
    }
    return out.length ? { journal: { pins: out } } : {};
  } catch (e) {
    if (!journalLogged) { journalLogged = true; console.error("The journal could not be sorted for a screen: it is sent none. " + (e && e.message)); }
    return {};
  }
}
// ---------- state ----------
let state = { visionEnabled: {}, revealAreas: {}, map: null, tokens: [], chat: [], sheets: [], grid: {}, gridStyle: {}, groups: [], init: {}, progress: {}, visits: {}, expedition: null, encounterRolls: [], monsterCombatRolls: [],
  teams: {}, sent: [], fought: {}, // expedition group per hero id (1-6) · groups sent into a lair and not back yet · rooms fought in this round
  liftedExitSeals: {}, // DM-only room overrides; reset for a new campaign
  darknessDoorState: {}, // discovered doors and their live state
  roomLightState: {}, // map URL -> extinguished saved light IDs; never part of a room setup
  counterplay: {}, // room name -> { visit, steps }: the DM's ticks of the lair's counterplay (engine/lair-counterplay.js)
  carriedLights: {}, // the light each hero carries: hero sheet id -> a key of engine/carried-light.js sources(); no entry: none
  campaign: { round: 0, trust: 0, essences: [], clues: [false, false, false, false, false], lockL: null } };
// a new, empty game; a saved game is laid over one of these (adoptStored)
const GAME_START = JSON.stringify(state), freshGame = () => JSON.parse(GAME_START);
// The saved game. No file yet: a new game. A file that cannot be read as a game (cut short by a full disk or a power cut, or
// not a game at all) is never overwritten: it is set aside as state.corrupt-<time>.json for repair by hand, the reason is
// logged, and the game starts empty. If it cannot even be set aside the server stops rather than save over it.
function loadState() {
  let text;
  try { text = fs.readFileSync(STATE_FILE, "utf8"); } catch (e) { if (e.code === "ENOENT") return null; return setAsideState(e); }
  try {
    const stored = JSON.parse(text);
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) throw new Error("the file does not hold a game");
    return stored;
  } catch (e) { return setAsideState(e); }
}
function setAsideState(reason) {
  const aside = path.join(GAME_DIR, "state.corrupt-" + new Date().toISOString().replace(/[:.]/g, "-") + ".json");
  try {
    try { fs.renameSync(STATE_FILE, aside); } catch { fs.copyFileSync(STATE_FILE, aside); }
  } catch (e) {
    console.error("\n*** THE SAVED GAME COULD NOT BE READ AND COULD NOT BE SET ASIDE ***\n" + STATE_FILE + ": " + reason.message + "\n" + e.message +
      "\nThe server stops here so that the file is not overwritten. Repair or move the file, then start again.\n");
    process.exit(1);
  }
  console.error("\n*** THE SAVED GAME COULD NOT BE READ ***\n" + STATE_FILE + ": " + reason.message +
    "\nIt was kept as " + aside + " and the game starts EMPTY.\nTo get the game back: stop the server, repair that file (or take a backup) and put it back as state.json.\n");
  return null;
}
// ----- rooms the campaign pack renumbered since the game was saved (docs/upgrade-guide.md) -----
// The Halloween lairs took their Devil's Die door numbers (the lair once numbered 01 is door 2 now). A game saved before
// keeps the old names and addresses: the room the party stands in, tokens, hero rooms, trackers (keyed by map address), the
// lairs' visits and counterplay (keyed by name), the Journal's rooms, the Devil's Die doors and the groups sent, pins, drawings,
// exploration, room lights, doors, exit seals, hand-made areas, vision switches, effect clocks, the rooms revealed to players.
// Every such name or address in the saved game, as a value or as a key, becomes the room's name or address now
// (MapConfiguration.renumberedRooms: the one campaign room with the same title), and an effect clock (keyed by a hash of the
// map address) follows its room. Only exact names and addresses are changed: chat lines keep their words. A key that is there
// under both the old and the new name keeps the new one and the old one is left out and said. Run on every load and restore;
// a game already up to date is not changed.
const ROOM_STRING = s => s.startsWith("/content/Lairs/") || /^\d{1,3} \S/.test(s);
function renumberSavedRooms(warn) {
  const seen = new Set();
  const collect = (v, depth) => {
    if (typeof v === "string") { if (v.length <= 1024 && ROOM_STRING(v)) seen.add(v); return; }
    if (!v || typeof v !== "object" || depth > 40) return;
    if (Array.isArray(v)) { for (const x of v) collect(x, depth + 1); return; }
    for (const [k, x] of Object.entries(v)) { if (k.length <= 1024 && ROOM_STRING(k)) seen.add(k); collect(x, depth + 1); }
  };
  collect(state, 0);
  if (!seen.size) return 0;
  const plan = MapConfiguration.renumberedRooms(catalog().maps, seen);
  if (!plan.size) return 0;
  const said = [...plan].filter(([from]) => !from.startsWith("/")).map(([from, to]) => from + " is " + to);
  for (const [from, to] of [...plan]) if (from.startsWith("/content/Lairs/images/")) plan.set(effectClockId(from), effectClockId(to));
  const swap = s => plan.has(s) ? plan.get(s) : s, dropped = [];
  const fix = (v, depth) => {
    if (!v || typeof v !== "object" || depth > 40) return;
    if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) if (typeof v[i] === "string") v[i] = swap(v[i]); else fix(v[i], depth + 1); return; }
    for (const k of Object.keys(v)) {
      const x = v[k], key = swap(k);
      if (typeof x === "string") v[k] = swap(x); else fix(x, depth + 1);
      if (key === k) continue;
      if (Object.hasOwn(v, key)) { dropped.push(k); delete v[k]; continue; }
      v[key] = v[k]; delete v[k];
    }
  };
  fix(state, 0);
  // lists of rooms (the Journal's per hero, the rooms revealed to players) name each room once
  const once = list => Array.isArray(list) ? [...new Set(list)] : list;
  if (state.visited && typeof state.visited === "object") for (const id of Object.keys(state.visited)) state.visited[id] = once(state.visited[id]);
  if (state.discovered && typeof state.discovered === "object" && !Array.isArray(state.discovered)) state.discovered.rooms = once(state.discovered.rooms);
  warn("Saved game: rooms the campaign renumbered were brought up to date (" + (said.length ? said.slice(0, 25).join(", ") : plan.size + " addresses") + ")." +
    (dropped.length ? " Kept under the new name only (the old entry was left out): " + dropped.slice(0, 10).join(", ") + "." : ""));
  return plan.size;
}
// The DM's own room setups (map-configs/<hash of the map address>.json) of rooms the campaign renumbered: each is moved to the
// room's address now, with the address inside it changed and nothing else. A room that already has a setup of its own under
// its new address keeps it, and the old file is left where it is and said. Run when a game is loaded, not on a dry run.
function renumberMapConfigs(warn) {
  let files;
  try { files = fs.readdirSync(MAP_CONFIGS).filter(f => /^[0-9a-f]{64}\.json$/.test(f)); } catch { return 0; }
  let moved = 0, maps = null;
  for (const f of files) {
    const file = path.join(MAP_CONFIGS, f);
    try {
      const raw = readMapConfigFile(file); if (!raw) continue;
      const config = JSON.parse(raw);
      if (!config || typeof config !== "object" || typeof config.map !== "string" || mapConfigFile(config.map) !== file) continue;
      const to = MapConfiguration.renumberedRooms(maps = maps || catalog().maps, [config.map]).get(config.map);
      if (!to) continue;
      const target = mapConfigFile(to), tmp = target + ".tmp";
      if (fs.existsSync(target)) { warn("The room setup saved for " + config.map + " was not moved: " + to + " has one of its own."); continue; }
      try { fs.writeFileSync(tmp, JSON.stringify({ ...config, map: to })); fs.renameSync(tmp, target); }
      finally { try { fs.unlinkSync(tmp); } catch {} }
      fs.unlinkSync(file); moved++;
      warn("The room setup saved for " + config.map + " now belongs to " + to + " (the campaign renumbered the room).");
    } catch (e) { warn("A saved room setup (" + f + ") could not be looked at for renumbered rooms: " + e.message); }
  }
  if (moved) { catCache = null; try { dropVision(); } catch {} } // (at start-up nothing is prepared yet)
  return moved;
}
// A saved game (from state.json at start, or a backup being restored) becomes the game: laid over a new one, and every part
// checked and repaired the same way. warn: told what was left out. The steps after this one (loadExplored, cleanStoredMarks,
// repairPictures, healSheet and repairBuilt, reconcileRoomStates, restoreLedger) finish the job; adoptGame runs them all in order.
function adoptStored(stored, warn) {
  const fresh = freshGame();
  state = freshGame();
  if (stored) {
    state = Object.assign(state, stored);
    // a part of the wrong kind (a list where a table belongs, or nothing at all) is replaced by an empty one, so the start-up cannot fail on it
    for (const [k, v] of Object.entries(fresh)) {
      if (k === "map" || k === "expedition") continue;
      if (Array.isArray(v) ? !Array.isArray(state[k]) : !state[k] || typeof state[k] !== "object" || Array.isArray(state[k])) state[k] = Array.isArray(v) ? [] : k === "campaign" ? v : {};
    }
    state.tokens = state.tokens.filter(t => t && typeof t === "object"); state.sheets = state.sheets.filter(s => s && typeof s === "object");
    renumberSavedRooms(warn); // before anything below checks a room against the catalog
  }
if (!state.visionEnabled || typeof state.visionEnabled !== "object" || Array.isArray(state.visionEnabled)) state.visionEnabled = {};
// The areas the DM revealed or hid by hand: map url -> list of patches (engine/reveal-areas.js). A list that cannot be read
// is left out and said; a save from before this has none.
for (const [url, list] of Object.entries(state.revealAreas)) {
  try { const kept = RevealAreas.validate(list); if (kept.length) state.revealAreas[url] = kept; else delete state.revealAreas[url]; }
  catch (e) { delete state.revealAreas[url]; warn("Saved hand-made areas for " + url + " could not be used and were left out. " + e.message); }
}
if (!state.map) { const m = catalog().maps[0]; state.map = m ? m.url : null; }
state.tokens.forEach(t => { if (!t.map) t.map = state.map; });
state.tokens.forEach(t => { if (Object.hasOwn(t, "fly") && !(Number.isInteger(t.fly) && t.fly >= -500 && t.fly <= 1000)) delete t.fly; }); // a flying height (Phase 16B) that cannot be read: on the ground
state.tokens.forEach(t => { if (Object.hasOwn(t, "flyHeld") && !(t.flyHeld === true && Number.isInteger(t.fly))) delete t.flyHeld; }); // Phase 16E: held aloft by the DM, only while flying
state.tokens.forEach(t => { if (Object.hasOwn(t, "level") && !(Number.isInteger(t.level) && t.level >= -500 && t.level <= 500)) { delete t.level; delete t.levelId; } if (Object.hasOwn(t, "levelId") && !(typeof t.levelId === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(t.levelId) && Object.hasOwn(t, "level"))) delete t.levelId; }); // Phase 16F: the level a token stands on
state.sheets.forEach(s => { if (!s.room) s.room = state.map; });
state.sheets.forEach(sh => { if (sh && !(sh.rev >= 1)) sh.rev = 1; }); // every stored sheet has a revision number (client/sheet-sync.js)
if (state.campaign && typeof state.campaign === "object") CampaignLedger.migrate(state.campaign); // candy saved before it was held: already used
if (state.party !== undefined && typeof PartyLedger !== "undefined") { const party = PartyLedger.cleanStored(state.party, warn); if (party) state.party = party; else delete state.party; }
// Older saved visits have no open flag; infer it from current hero occupancy once.
for (const room of catalog().maps) {
  const visit = state.visits[room.name];
  if (visit && visit.open === undefined) visit.open = state.sheets.some(sh => !sh.role && sh.room === room.url);
}
state.roomLightState=RoomLightState.cleanStored(state.roomLightState);
state.darknessDoorState=Object.fromEntries(Object.entries(state.darknessDoorState||{}).filter(([url])=>validMap(url)));
state.liftedExitSeals=Object.fromEntries(Object.entries(state.liftedExitSeals||{}).filter(([url,v])=>v===true&&validMap(url)));
// Active effects (engine/effects.js, effectApply): state.effects, there only once an effect has been put on. Each saved
// instance is checked the way a new one is; what fails is left out and said. A save from before this has none.
if (state.effects !== undefined) {
  const raw = state.effects, str = (v, n) => String(v ?? "").replace(/[<>]/g, "").slice(0, n);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) { warn("Saved effects could not be used and were left out."); delete state.effects; }
  else {
    const { ledger, dropped } = effectsEngine().restoreLedger(raw.ledger);
    if (dropped.length) warn("Saved effects: " + dropped.length + " could not be used and were left out. " + dropped.slice(0, 5).join("; "));
    const clocks = {}, given = raw.clocks && typeof raw.clocks === "object" && !Array.isArray(raw.clocks) ? raw.clocks : {};
    for (const [id, c] of Object.entries(given))
      if (/^room-[0-9a-f]{24}$/.test(id) && c && typeof c.map === "string" && Number.isSafeInteger(c.clock) && c.clock >= 0 && c.clock <= 100000000)
        clocks[id] = { map: c.map, clock: c.clock, ...(Number.isSafeInteger(c.round) && c.round >= 1 ? { round: c.round } : {}) };
    const ended = (Array.isArray(raw.ended) ? raw.ended : []).filter(x => x && typeof x === "object" && typeof x.name === "string" && typeof x.reason === "string").slice(-50)
      .map(x => ({ instanceId: str(x.instanceId, 120), name: str(x.name, 60), target: str(x.target, 60), source: str(x.source, 60), duration: str(x.duration, 80), reason: str(x.reason, 120), at: Number.isFinite(x.at) ? x.at : 0, ...(typeof x.tokenId === "string" && x.tokenId ? { tokenId: str(x.tokenId, 120) } : {}) }));
    // concentration (concentration-2014.js) and the creatures known to be dead (so death ends effects once)
    const conc = concentrationEngine().restoreTable(raw.concentration);
    if (conc.dropped.length) warn("Saved concentration: " + conc.dropped.length + " could not be used and was left out. " + conc.dropped.slice(0, 5).join("; "));
    const dead = [...new Set((Array.isArray(raw.dead) ? raw.dead : []).filter(k => typeof k === "string" && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,119}$/.test(k)))].slice(-500);
    // the turn each room's tracker has reached (effectsTick turn events): the round, whose turn it is, and the turns that
    // have started and ended in that round, so a restart never fires one twice
    for (const [cid, c] of Object.entries(given)) {
      const t = c && c.turn, ids = v => Array.isArray(v) ? [...new Set(v.filter(x => typeof x === "string" && x.length <= 200))].slice(0, 500) : [];
      if (clocks[cid] && t && typeof t === "object" && Number.isSafeInteger(t.round) && t.round >= 1 && typeof t.now === "string")
        clocks[cid].turn = { round: t.round, now: t.now, started: ids(t.started), ended: ids(t.ended) };
    }
    state.effects = { ledger, clocks, ended, ...(Object.keys(conc.table.by).length ? { concentration: conc.table } : {}), ...(dead.length ? { dead } : {}) };
    if (effectsIdle(state.effects)) delete state.effects;
  }
}
}
adoptStored(loadState(), m => console.warn(m));
renumberMapConfigs(m => console.warn(m));
function validMap(u) { return catalog().maps.some(m => m.url === u); }
// What each hero has explored: map url -> hero sheet id -> the squares that hero has seen there (engine/exploration-store.js).
// It is saved with the game under the one key "exploration", and only while there is something in it. Kept beside state, not
// in it: the store is replaced as a whole, never changed in place. From the saved game only entries for a map and a hero that
// still exist are taken; anything else, and anything that cannot be read, is left out and said once. A save from before
// this has no such key: nothing is explored yet.
function loadExplored(warn) {
  const kept = state.exploration; delete state.exploration;
  try {
    const store = ExplorationStore.create(kept, { maps: catalog().maps.map(m => m.url), heroIds: state.sheets.filter(s => !s.role && typeof s.id === "string").map(s => s.id) });
    if (store.warnings.length) warn("Saved exploration: " + store.warnings.length + " part(s) could not be used and were left out. " + store.warnings.slice(0, 5).join("; "));
    return store;
  } catch (e) { warn("Saved exploration could not be used and was left out. " + e.message); return ExplorationStore.reset(); }
}
let explored = loadExplored(m => console.warn(m));
// Map pins: the notes the DM sticks on a map (engine/map-pins.js). state.pins: map url -> that map's pins, 100 at most, saved
// with the game. The key is there only while some map has a pin, so a game without pins is saved exactly as it was before
// there were any. A saved list the module cannot read is left out and said once; the rest is kept.
function cleanStoredMarks(warn) {
if (state.pins !== undefined) {
  const kept = {}; let left = 0;
  if (state.pins && typeof state.pins === "object" && !Array.isArray(state.pins)) {
    for (const [url, list] of Object.entries(state.pins)) {
      try { if (!url.startsWith("/")) throw null; const pins = MapPins.validate(list); if (pins.length) kept[url] = pins; } catch { left++; }
    }
  } else left++;
  if (left) warn("Saved map pins: " + left + " part(s) could not be used and were left out.");
  if (Object.keys(kept).length) state.pins = kept; else delete state.pins;
}
cleanStoredDrawings(warn);
}
cleanStoredMarks(m => console.warn(m));
// The maps each hero has been in: state.visited, hero sheet id -> map urls (200 at most), for the player's Journal (journalFor).
// Saved with the game; the key is there only while some hero has a visit, and only for sheets that are heroes. A campaign
// reset forgets it. Recorded whenever views are about to be sent (recordVisits): a hero's room always is one of them.
if (state.visited !== undefined) {
  const kept = {};
  if (state.visited && typeof state.visited === "object" && !Array.isArray(state.visited))
    for (const [id, list] of Object.entries(state.visited)) {
      if (!Array.isArray(list) || !state.sheets.some(s => s.id === id && !s.role)) continue;
      const urls = [...new Set(list.filter(u => typeof u === "string" && u.startsWith("/") && u.length <= 1000))].slice(-200);
      if (urls.length) kept[id] = urls;
    }
  if (Object.keys(kept).length) state.visited = kept; else delete state.visited;
}
const pinsOf = url => (state.pins && typeof url === "string" && Object.hasOwn(state.pins, url) && state.pins[url]) || [];
function setPins(url, list) {
  if (list.length) (state.pins = state.pins || {})[url] = list;
  else if (state.pins) { delete state.pins[url]; if (!Object.keys(state.pins).length) delete state.pins; }
}
// Sketches: the lines, shapes and labels the DM draws on a map during play (engine/map-drawings.js). state.drawings: map url ->
// that map's sketches, 200 at most, saved with the game and kept as the pins are: the key is there only while some map has a
// sketch, and a saved list the module cannot read is left out and said once.
function cleanStoredDrawings(warn) {
if (state.drawings !== undefined) {
  const kept = {}; let left = 0;
  if (state.drawings && typeof state.drawings === "object" && !Array.isArray(state.drawings)) {
    for (const [url, list] of Object.entries(state.drawings)) {
      try { if (!url.startsWith("/")) throw null; const drawings = MapDrawings.validate(list); if (drawings.length) kept[url] = drawings; } catch { left++; }
    }
  } else left++;
  if (left) warn("Saved map sketches: " + left + " part(s) could not be used and were left out.");
  if (Object.keys(kept).length) state.drawings = kept; else delete state.drawings;
}
}
const drawingsOf = url => (state.drawings && typeof url === "string" && Object.hasOwn(state.drawings, url) && state.drawings[url]) || [];
function setDrawings(url, list) {
  if (list.length) (state.drawings = state.drawings || {})[url] = list;
  else if (state.drawings) { delete state.drawings[url]; if (!Object.keys(state.drawings).length) delete state.drawings; }
}
const exploredAt = new Map(); // map and hero -> where that hero was last recorded from, and with which engine
// Forget one map, one hero, one hero on one map, or (neither given) everything. Answers with a way to put it back, for a
// caller whose own save can fail. Saving is the caller's.
function forgetExplored(map, heroId) {
  const before = explored;
  let next;
  if (map !== undefined && heroId !== undefined) { const all = ExplorationStore.toJSON(before); if (all.maps[map]) delete all.maps[map][heroId]; next = ExplorationStore.create(all); }
  else next = map !== undefined ? ExplorationStore.forgetMap(before, map) : heroId !== undefined ? ExplorationStore.forgetHero(before, heroId) : ExplorationStore.reset();
  exploredAt.clear(); // whoever stands on a map now is recorded again, from where it stands
  if (ExplorationStore.changed(before, next)) explored = next;
  return () => { explored = before; };
}
// the game as it is written to disk
// Movement history is server-private, saved atomically with initiative.
function restoreLedger(mover) { mover.restore(state,state.movementLedger); delete state.movementLedger; }
restoreLedger(combatMovement);
const stateText = () => {
  const movementLedger=combatMovement.snapshot(state);
  return JSON.stringify({...state,...(Object.keys(explored.maps).length?{exploration:ExplorationStore.toJSON(explored)}:{}),...(movementLedger.length?{movementLedger}:{})});
};
// a hero with no picture gets a lettered token: first letter of the name, colour picked from the name
const letterUrl = PictureUrl.letterUrl;
// Pictures saved before addresses were checked (engine/picture-url.js): a token whose picture is not one the tabletop serves
// gets a lettered one; a sheet's is cleared with the other repairs below (healSheet). Good pictures are left exactly as saved.
function repairPictures() { state.tokens.forEach(t => { if (!PictureUrl.pictureUrl(t.url)) t.url = letterUrl(t.name); }); }
repairPictures();
const heroUrl = sh => sh.token || letterUrl(sh.name);
let sceneCache = { at: 0, rooms: {} };
function roomScenes() { // optional campaign data, re-read at most every 5 s
  if (Date.now() - sceneCache.at > 5000) {
    let rooms = {};
    try { const p = JSON.parse(read("content/room-scenes.json") || "{}"); if (p.version === 1 && p.rooms && typeof p.rooms === "object") rooms = p.rooms; } catch {}
    sceneCache = { at: Date.now(), rooms };
  }
  return sceneCache.rooms;
}
// The campaign's villain, placed hidden on a map: where room-scenes.json says for that room (villain.x / villain.y, the middle
// of the token as fractions of the map), otherwise the middle. Snapped to the room's own grid when it has a painted one.
function placeVillain(m, map, who, L) {
  const room = catalog().maps.find(x => x.url === map) || {}, cols = state.grid[map] || room.cols || 30;
  const grid = typeof placementGrid === "function" && room.calibration ? placementGrid(room, cols) : null;
  const spot = roomScenes()[room.name]?.villain;
  const at = spot && [spot.x, spot.y].every(v => typeof v === "number" && v >= 0 && v <= 1) ? { x: spot.x, y: spot.y } : { x: .5, y: .5 };
  const u = Scaling.umbraeth(L), t = { id: crypto.randomUUID(), url: m.token || "/minion.svg", name: m.name, kind: "villain", owner: who,
    map, ...(grid ? grid.snapNormalized({ x: at.x * room.width, y: at.y * room.height }, 2) : at), size: 2, hidden: true, conds: [], hpMax: u.hp, hp: u.hp };
  state.tokens.push(t);
  chat({ sys: true, secret: true, text: `🔒 ${m.name} (L ${L}): ${u.hp} HP, AC ${u.ac}. Placed hidden: right-click to reveal.` });
  return t;
}
// The room where the villain is summoned: the one room-scenes.json gives a villain spot, otherwise the first map (the hub).
function summoningRoom() {
  const maps = catalog().maps, scenes = roomScenes();
  return (maps.find(m => scenes[m.name] && scenes[m.name].villain) || maps[0] || {}).url || state.map;
}
const ledgerHeroes = () => state.sheets.filter(sh => !sh.role && typeof sh.id === "string").map(sh => sh.id);
const essenceTypes = () => [...new Set(catalog().monsters.map(m => m.essence).filter(Boolean))];
// ----- Essence cards: the campaign's Essence handout (the note named "Essence"), each "### n. <type>" section's Buff and
// Visual Effect lines. A player is told a buff only for its own hero that absorbed it; the visual effect once absorbed.
// The card pictures are Handouts/images/Essences/<type>.webp: served to a player only once that type was awarded (contentFacts).
let essenceNotes = { at: -1, rel: "", by: {} };
function essenceText() {
  const note = (catalog().notes || []).find(n => n.name === "Essence");
  const rel = note && typeof note.url === "string" && note.url.startsWith("/content/") ? decodeURI(note.url.slice(9)) : "";
  let at = -1; try { at = rel ? fs.statSync(path.join(CONTENT, rel)).mtimeMs : -1; } catch {}
  if (essenceNotes.rel === rel && essenceNotes.at === at) return essenceNotes.by;
  const by = {};
  for (const part of (rel ? read(rel) : "").split(/^###\s+\d+\.\s+/m).slice(1)) {
    const type = part.split(/\r?\n/)[0].trim(), line = k => ((part.match(new RegExp("^" + k + ":[ \\t]*(.+)$", "m")) || [])[1] || "").trim().slice(0, 400);
    if (!type) continue;
    // the Power line beside the Buff: what the table applies by itself (engine/essence-powers.js); a line that cannot be read is said once and left out
    const given = EssencePowers.read(((part.match(new RegExp("^" + EssencePowers.FIELD + ":[ \\t]*(.+)$", "m")) || [])[1] || "").trim().slice(0, 1200));
    if (given.error) console.error(`The Essence note's ${EssencePowers.FIELD} line of ${type} was not used: ${given.error}.`);
    by[type] = { buff: line("Buff"), visual: line("Visual Effect"), ...(given.power ? { power: given.power } : {}) };
  }
  essenceNotes = { at, rel, by };
  return by;
}
// ----- what an absorbed Essence does for its hero (engine/essence-powers.js) -----
// The powers come from the campaign's Essence note; which hero has which comes from the campaign ledger (status "absorbed").
// What a power gives all the time is one of the table's lasting helps (Powers.boons), worked out when asked and never stored:
// it ends by itself when the power fades. Its button is offered on the hero's own moves (engine/play-powers.js choices) and
// counted like a class power, until a long rest. What a power writes on the sheet (a skill, a learned spell) is kept in
// state.essenceGrants, so that exactly that is taken off again when the power fades.
let essenceSoon = { at: 0, root: null, by: {} };
function essenceTextSoon() {
  const now = Date.now();
  if (essenceSoon.root !== CONTENT || now - essenceSoon.at > 2000) essenceSoon = { at: now, root: CONTENT, by: essenceText() };
  return essenceSoon.by;
}
// the Essences a hero has absorbed and still has, each with its power: [{ type, power }] (a type without a power is left out)
function essencePowersOf(sheetId) {
  const led = (state.campaign || {}).essenceLedger;
  if (!Array.isArray(led) || !led.length || typeof CONTENT === "undefined") return [];
  const mine = led.filter(e => e && e.status === "absorbed" && e.holder === sheetId);
  if (!mine.length) return [];
  const text = essenceTextSoon();
  return [...new Set(mine.map(e => e.type))].map(type => ({ type, power: (text[type] || {}).power })).filter(x => x.power);
}
const essenceBoons = sheetId => essencePowersOf(sheetId).map(x => EssencePowers.boon(x.type, x.power)).filter(Boolean);
// (a spell's button takes the spell's own name and whether it needs concentration from the rules catalog)
const essenceButtons = sh => essencePowersOf(sh.id).map(x => EssencePowers.buttonOf(x.type, x.power)).filter(b => b && b.kind !== "learn").map(b => {
  const def = b.kind === "spell" ? (deriveCatalogs().spells || []).find(s => s.id === b.spell) : null;
  return def ? { ...b, name: def.name, concentration: def.concentration === true || /concentration/i.test(String(def.duration || "")) } : b;
});
// Advantage a hero's lasting powers give on a d20 roll, joined with what was asked for ("adv", "dis" or null): a check of a
// named skill or ability, or a death save. o: { kind, ability, skill, label }; the label is read for a skill's name.
function powerEdge(sh, o, asked = null) {
  if (!sh || sh.role || typeof Powers === "undefined") return asked;
  if (o.kind === "check" && typeof LorePlay !== "undefined" && LorePlay.edge(sh, o.label)) return asked === "dis" ? null : "adv"; // a roll a lore boost names (engine/lore-boosts.js)
  const boons = Powers.boons(sh);
  if (!boons.length) return asked;
  // advantage made ready for one check (a boon with checkAdv and once) is used up by the check it helps, whatever asked for the roll
  const one = o.kind === "check" ? boons.filter(b => b.checkAdv && b.once) : [];
  const lasting = o.kind === "check" && (boons.some(b => b.checkAdv && !b.once) || EssencePowers.checkAdv(boons, o.ability || null, o.skill || (o.label ? EssencePowers.skillIn(o.label) : null)));
  if (one.length && !lasting) for (const b of one) Powers.drop(sh, b.name);
  const adv = o.kind === "death-save" ? boons.some(b => b.deathAdv) : lasting || one.length > 0;
  return !adv ? asked : asked === "dis" ? null : "adv";
}
const skilled = (sh, skill) => (sh.build ? !!((((fightDerived(sh) || {}).skills || {})[skill]) || {}).proficient : Number((sh.skills || {})[skill]) >= 1);
// The sheets follow the ledger: a skill a held power gives is written on the hero (as "Add from the rulebooks" would), and
// what a power wrote is taken off when the hero no longer has it. Run after every action; nothing changes when all is in step.
function essenceSheetSync() {
  const grants = state.essenceGrants || {}, HeroAdd = require("./engine/hero-add.js");
  if (!Object.keys(grants).length && !((state.campaign || {}).essenceLedger || []).some(e => e && e.status === "absorbed")) return;
  for (const sh of state.sheets) {
    if (sh.role || typeof sh.id !== "string") continue;
    const powers = essencePowersOf(sh.id), held = new Set(powers.map(p => p.type));
    let have = grants[sh.id] || [];
    for (const g of have.filter(g => !held.has(g.type))) {
      if (g.key) try { growSheet(sh, HeroAdd.remove(sh, deriveCatalogs(), g.key).sheet); chat({ sys: true, hero: sh.id, text: `${sh.name} no longer has ${g.name}: the ${g.type} has faded.` }); } catch { /* the player took it off already */ }
      have = have.filter(x => x !== g);
    }
    for (const p of powers) for (const skill of p.power.proficient || []) {
      if (have.some(g => g.type === p.type && g.kind === "skill" && g.name === skill)) continue;
      let key = null;
      if (!skilled(sh, skill)) try {
        const before = new Set(HeroAdd.added(sh, deriveCatalogs()).map(x => x.key));
        growSheet(sh, HeroAdd.add(sh, deriveCatalogs(), { ref: "skill:" + skill }).sheet);
        key = (HeroAdd.added(sh, deriveCatalogs()).find(x => !before.has(x.key)) || {}).key || null;
        chat({ sys: true, hero: sh.id, text: `${sh.name} is now proficient in ${skill}: the ${p.type} gives it.` });
      } catch (e) { console.error("essence power: " + skill + " was not written on " + sh.name + ": " + e.message); }
      have = [...have, { type: p.type, kind: "skill", name: skill, key }];
    }
    if (have.length) grants[sh.id] = have; else delete grants[sh.id];
  }
  for (const id of Object.keys(grants)) if (!state.sheets.some(sh => sh.id === id)) delete grants[id];
  if (Object.keys(grants).length) state.essenceGrants = grants; else delete state.essenceGrants;
}
// The spells a hero may learn from a power's "learn" button: [{ id, name, level }], and the power it is for (or null).
function essenceLearnable(sh) {
  const p = essencePowersOf(sh.id).find(x => x.power.button && x.power.button.kind === "learn" && !((state.essenceGrants || {})[sh.id] || []).some(g => g.type === x.type && g.kind === "spell"));
  if (!p) return { of: null, list: [] };
  const HeroAdd = require("./engine/hero-add.js"), has = new Set(HeroAdd.options(sh, deriveCatalogs()).added.filter(x => x.kind === "spell").map(x => x.key));
  return { of: p, list: (deriveCatalogs().spells || []).filter(s => Number.isInteger(s.level) && s.level <= p.power.button.maxLevel && !has.has("spell:" + s.id)).map(s => ({ id: s.id, name: s.name, level: s.level })).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name)) };
}
// One absorbed power as its hero's player reads it: what is applied by itself, and its button with how it stands now
// ("ready", "armed": waiting for its moment, "used": back after a long rest; a spell to learn: "choose" or "chosen").
function essencePowerView(sh, type, power) {
  const d = EssencePowers.describe(type, power), b = EssencePowers.buttonOf(type, power);
  if (!b) return d;
  if (b.kind === "learn") {
    const got = ((state.essenceGrants || {})[sh.id] || []).find(g => g.type === type && g.kind === "spell");
    return { ...d, button: { ...d.button, state: got ? "chosen" : "choose", ...(got ? { spell: got.name } : { maxLevel: b.maxLevel }) } };
  }
  const used = (((state.fightUses || {})[sh.id]) || {})[b.key] || 0, armed = typeof Powers !== "undefined" && Powers.boons(sh).some(x => x.from === b.key);
  return { ...d, button: { ...d.button, state: armed ? "armed" : used > 0 ? "used" : "ready" } };
}
// ----- lair counterplay (engine/lair-counterplay.js): the campaign's content/counterplay.json, read again when it changes;
// state.counterplay[room name] keeps the current visit's ticks. DM only.
let counterplayFile = { at: -2, defs: {} };
function counterplayDefs() {
  let at = -1; try { at = fs.statSync(path.join(CONTENT, "content", "counterplay.json")).mtimeMs; } catch {}
  if (at !== counterplayFile.at) {
    let raw = null; try { raw = at < 0 ? null : JSON.parse(read("content/counterplay.json")); } catch (e) { console.error("content/counterplay.json cannot be read: " + e.message); }
    counterplayFile = { at, defs: LairCounterplay.definitions(raw) };
  }
  return counterplayFile.defs;
}
const counterplayCtx = room => ({ visit: (state.visits[room.name] || {}).count || 0, round: state.init[room.url] && !state.init[room.url].waiting ? state.init[room.url].round : undefined });
function dmCounterplay() {
  const defs = counterplayDefs(), out = {};
  for (const room of catalog().maps) if (defs[room.name]) out[room.url] = LairCounterplay.view(defs[room.name], (state.counterplay || {})[room.name], counterplayCtx(room));
  return out;
}
// ----- the dawn countdown after the toll (engine/campaign-ledger.js dawnAdvance): told in chat, signals once, dawn at the end
const villainDown = () => state.tokens.some(t => t.kind === "villain" && t.hpMax && t.hp <= 0);
function dawnTold(r) {
  if (!r) return;
  for (const n of r.signals) chat({ sys: true, text: `🕰 ${CampaignLedger.dawnTime(n)}. ${CampaignLedger.SIGNALS[n]}` });
  if (r.dawn) chat({ sys: true, text: "🌄 6:00 AM. Dawn breaks with the villain still standing. The souls of the mansion stay trapped." });
}
// the summoning room's initiative reached a new round
function dawnTick(map) {
  const c = state.campaign;
  if (!c.finale || c.finale.stage !== "summoned" || map !== summoningRoom()) return;
  const it = state.init[map];
  if (it && !it.waiting) dawnTold(CampaignLedger.dawnAdvance(c, { round: it.round, villainDown: villainDown(), at: Date.now() }));
}
function putSheetToken(sh, map, at) { // move (or create) a hero's token into a room; at: where on it, for a party coming by road
  let t = state.tokens.find(t => t.sheetId === sh.id);
  if (!t) { t = { id: crypto.randomUUID(), url: heroUrl(sh), name: sh.name, kind: "player", owner: sh.owner, sheetId: sh.id, size: 1, hidden: false }; state.tokens.push(t); if (typeof guidedArrive === "function") guidedArrive(sh, map); } // (a new hero has arrived in its first room)
  // heroes arrive side by side, not stacked: the squares the other characters with a sheet stand on are taken
  const occupied = state.tokens.filter(o => o !== t && o.map === map && o.sheetId), n = occupied.length;
  // A campaign can say where heroes arrive in a room (content/room-scenes.json: arrival.x / arrival.y as fractions of the map,
  // x = preferred columns, y = [first row, last row]); they fill free squares from the first row. Otherwise: the free square
  // nearest the middle of the map.
  let x, y;
  const room = catalog().maps.find(m => m.url === map), arr = room && (at || roomScenes()[room.name]?.arrival);
  if (arr && Array.isArray(arr.x) && Array.isArray(arr.y) && arr.x.length && arr.y.length === 2 && [...arr.x, ...arr.y].every(v => typeof v === "number" && v >= 0 && v <= 1)) {
    const cols = state.grid[map] || room.cols || 30;
    const grid = typeof placementGrid === "function" ? placementGrid(room,cols) : null;
    if (grid) {
      const candidates = grid.arrivalCandidates(arr);
      const spot = candidates.find(p => grid.isFree(p,occupied));
      ({x,y} = spot || candidates[n % candidates.length]);
    } else {
    const rows = cols * (room.height || 1) / (room.width || 1);
    const lastFullRow = Math.max(0, Math.floor(rows) - 1);
    const arrivalRow = y => Math.max(0, Math.min(lastFullRow, Math.floor(rows * y)));
    const r0 = arrivalRow(arr.y[0]), r1 = arrivalRow(arr.y[1]), step = r0 > r1 ? -1 : 1, candidates = [];
    for (let row = r0; step > 0 ? row <= r1 : row >= r1; row += step)
      for (const fx of arr.x.slice(0, 12)) candidates.push({ x: (Math.floor(cols * fx) + 0.5) / cols, y: (row + 0.5) / rows });
    const spot = candidates.find(p => !occupied.some(o => Math.abs(o.x - p.x) < 0.9 / cols && Math.abs(o.y - p.y) < 0.9 / rows));
    ({ x, y } = spot || candidates[n % candidates.length]);
    }
  } else ({ x, y } = freeSquare(map, 0.5, 0.5, occupied));
  Object.assign(t, { map, x, y, url: heroUrl(sh), name: sh.name });
}
let saveTimer = null;
// The game is always written to a second file first and then put in the place of state.json in one step, so a crash or a full
// disk in the middle of a save leaves the previous save whole. save() writes a moment later (many actions arrive together);
// save(true) writes now and lets a failure reach the caller. A later save that fails is logged and tried again.
// How the last save went, for GET /api/health: memory only. No save yet in this run counts as fine.
const saveHealth = { ok: true, at: null, error: null };
function writeState() {
  try { writeStateFile(); }
  catch (e) { Object.assign(saveHealth, { ok: false, error: e.message }); throw e; }
  Object.assign(saveHealth, { ok: true, at: new Date().toISOString(), error: null });
  if (typeof keepHeroes === "function") keepHeroes(); // (tests run the save on its own)
}
function writeStateFile() {
  const tmp = STATE_FILE + ".tmp";
  fs.writeFileSync(tmp, stateText());
  // On Windows the swap is refused for as long as another program (a backup, a virus scanner) has state.json open: try again at once
  for (let tries = 0; ; tries++) {
    try { return fs.renameSync(tmp, STATE_FILE); }
    catch (e) { if (tries >= 20 || !["EPERM", "EBUSY", "EACCES"].includes(e.code)) throw e; }
  }
}
// At a trusted table a screen is its chosen hero, not the name typed on it (docs/saved-heroes.md): the hero it chooses becomes
// that name's, so everything that goes by a hero's player (its token, rolls asked of it, private lines, deleting it, a group
// chat) reaches this screen. Only looking at a hero another screen is playing takes nothing from it (choosing: true);
// doing something with it does. Protected mode: signed-in owners stay.
function claimHero(c, choosing) {
  if (PROTECTED || !c || c.dm || !c.name || !c.heroId) return false;
  const sh = state.sheets.find(s => s.id === c.heroId && !s.role);
  if (!sh || sh.owner === c.name || [...clients].some(o => o.dm && o.name === sh.owner)) return false; // a hero the DM keeps stays the DM's
  // a hero this screen only remembers (nobody tapped it here) is not taken from anyone, nor beside a hero of its own
  if (!choosing && c.remembered === sh.id && heroToPlay(c, sh.id) !== sh.id) return false;
  if (choosing && [...clients].some(o => o !== c && !o.dm && o.heroId === sh.id && o.name === sh.owner)) return false;
  const was = sh.owner;
  sh.owner = c.name;
  for (const t of state.tokens) if (t.sheetId === sh.id) t.owner = c.name;
  for (const r of state.encounterRolls || []) if (r.sheetId === sh.id) r.owner = c.name;
  // the group chats of a name nobody is using any more go with its hero
  if (was && ![...clients].some(o => o.name === was) && !state.sheets.some(s => !s.role && s.owner === was))
    for (const g of state.groups || []) if (Array.isArray(g.members) && g.members.includes(was)) g.members = [...new Set(g.members.map(m => m === was ? c.name : m))];
  return true;
}
// The hero a screen plays when nobody has tapped one on it (id: what its browser remembers, which every tab of that browser
// shares): that hero, unless another connected screen is playing it. Names play no part: any player may play any hero.
// A hero stays with the browser tab that chose it (heroTabs): when that tab connects again it plays its hero as before, whoever
// else has joined in the meantime and under whatever name. Kept while the server runs, never saved.
const heroTabs = new Map(); // hero id -> the tabs that chose it
function holdHero(c, sh) {
  if (!c.tab) return;
  for (const tabs of heroTabs.values()) tabs.delete(c.tab);
  if (!sh) return;
  const tabs = heroTabs.get(sh.id) || new Set();
  tabs.add(c.tab); heroTabs.set(sh.id, new Set([...tabs].slice(-20)));
}
function heroToPlay(c, id) {
  const sh = state.sheets.find(s => s.id === id && !s.role);
  if (sh && c.tab && typeof heroTabs !== "undefined" && heroTabs.has(sh.id) && heroTabs.get(sh.id).has(c.tab)) return sh.id;
  return sh && ![...clients].some(o => o !== c && !o.dm && o.heroId === sh.id && o.played === sh.id) ? sh.id : "";
}
// The token picture of a hero as the saved heroes keep it: the sheet's own, else the one its token on the map shows.
function heroPictureOf(sh) {
  const t = state.tokens.find(t => t.sheetId === sh.id);
  const url = PictureUrl.pictureUrl(sh.token) || PictureUrl.pictureUrl(t && t.url);
  if (!url || url.startsWith("/letter/")) return null; // a lettered token is drawn again from the name
  if (url === "/minion.svg") return { url };
  const m = url.match(/^\/(uploads|content)\/(.+)$/);
  if (!m) return null;
  let rel; try { rel = decodeURIComponent(m[2]); } catch { return null; }
  const file = safeJoin(m[1] === "uploads" ? UPLOADS : CONTENT, rel);
  return file && IMG.test(file) ? { file, ext: path.extname(file).slice(1) } : null;
}
// Every hero of the running game goes to the saved heroes when it, or its picture, has changed. It never fails a save.
function keepHeroes() {
  try {
    const game = GAME_RECORD || library.games().find(g => g.id === library.ROOT_ID);
    savedHeroes.sync(state.sheets.filter(sh => !sh.role && typeof sh.id === "string").map(sh => ({ sheet: sh, player: sh.owner, picture: heroPictureOf(sh) })),
      { id: GAME_ID, name: game ? game.name : TITLE });
  } catch (e) { console.error("The saved heroes were not updated (" + e.message + ")."); }
}
// A saved hero's picture becomes an uploaded token picture of this game (the same picture already there is used again).
// Answers its address, or "" when there is none or no room for it.
function heroPictureIn(entry) {
  if (!entry.picture) return PictureUrl.pictureUrl(entry.token);
  try {
    const bytes = fs.readFileSync(savedHeroes.pictureFile(entry.picture)), ext = path.extname(entry.picture);
    const files = fs.readdirSync(UPLOADS, { withFileTypes: true }).filter(f => f.isFile());
    const f = "hero-" + entry.picture.slice(0, 16) + ext;
    if (!files.some(x => x.name === f)) {
      if (files.length >= UPLOAD_COUNT_LIMIT || files.reduce((sum, x) => sum + fs.statSync(path.join(UPLOADS, x.name)).size, 0) + bytes.length > UPLOAD_BYTES_LIMIT) return "";
      fs.writeFileSync(path.join(UPLOADS, f), bytes);
      catCache = null;
    }
    return "/uploads/" + f;
  } catch (e) { console.error("The saved picture could not be copied: " + e.message); return ""; }
}
// Which saved heroes a screen is offered: all of them, whatever name it typed. In protected mode a player is offered only
// their own. Never a sheet: name, class, level, picture.
const samePlayer = (a, b) => !!a && String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
function savedHeroList(who, dm) {
  const dms = new Set([...clients].filter(c => c.dm).map(c => c.name)), here = new Set(state.sheets.map(s => s.id));
  return savedHeroes.list().filter(e => dm || (PROTECTED ? samePlayer(e.player, who) : !dms.has(e.player)))
    .map(e => ({ id: e.id, name: e.sheet.name, cls: e.sheet.cls || "", level: e.sheet.level || 1, player: e.player, mine: PROTECTED && samePlayer(e.player, who),
      picture: e.picture ? "/saved-heroes/" + e.picture : e.token || "", game: e.gameName, updatedAt: e.updatedAt, inGame: here.has(e.id) }))
    .sort((a, b) => a.name.localeCompare(b.name) || b.updatedAt.localeCompare(a.updatedAt));
}
// heroLoad: a saved hero goes into this game, rested, as the hero of whoever chose it. Nothing already in the game is replaced:
// a hero that is here already is answered with its id, and the screen plays that one.
function loadHero(a, who, dm) {
  const entry = savedHeroes.get(a.id);
  if (!entry || (!dm && PROTECTED && !samePlayer(entry.player, who))) throw Error("That saved hero is no longer there.");
  const owner = dm ? clean(a.owner) || entry.player : who;
  if (!owner) throw Error("Say which player this hero is for.");
  const here = state.sheets.find(s => s.id === entry.id);
  if (here) return { ...(here.role ? {} : { id: here.id }), message: entry.sheet.name + " is already in this game." };
  const stored = JSON.parse(JSON.stringify(entry.sheet)), token = heroPictureIn(entry);
  // protected mode: a hero the DM gives to another player is a copy with an id of its own, and the one saved stays its player's
  const raw = { ...stored, id: PROTECTED && !samePlayer(entry.player, owner) ? crypto.randomBytes(8).toString("hex") : entry.id, token, hp: stored.build ? 999 : stored.hpMax };
  let s, plain = false;
  try { s = cleanSheet(raw); }
  catch { // a build this game cannot work out (another campaign's own options): the hero comes with its numbers as they were
    delete raw.build; delete raw.rolls; raw.hp = stored.hpMax; s = cleanSheet(raw); plain = true;
  }
  const xp = stored.xp;
  putSheet(s, dm, owner, who, "loaded");
  if (Number.isInteger(xp)) s.xp = xp; // experience is the hero's own
  const told = [plain ? "Some of its build choices are not in this game, so its sheet is filled in by hand now." : "", entry.picture && !token ? "There was no room for its picture." : ""].filter(Boolean).join(" ");
  return { id: s.id, ...(told ? { message: told } : {}) };
}
// A save waits for a quiet moment, but never longer than SAVE_MAX_WAIT_MS after the first change it holds: during steady play
// the file on disk stays within about a second of the game (the limit is two), and a burst is still written a few times only.
const SAVE_QUIET_MS = 300, SAVE_MAX_WAIT_MS = 1000;
let savePendingSince = 0;
function save(immediate = false) {
  clearTimeout(saveTimer); saveTimer = null;
  if (immediate) { savePendingSince = 0; return writeState(); }
  const now = Date.now();
  if (!savePendingSince) savePendingSince = now;
  saveTimer = setTimeout(() => {
    saveTimer = null; savePendingSince = 0;
    try { writeState(); }
    catch (e) { console.error("THE GAME WAS NOT SAVED (" + e.message + "). Trying again shortly."); saveTimer = setTimeout(() => save(), 1000); }
  }, Math.max(0, Math.min(SAVE_QUIET_MS, savePendingSince + SAVE_MAX_WAIT_MS - now)));
}
// a save that is still waiting is written now: when the server is told to stop
function flushSave() {
  if (!saveTimer) return;
  clearTimeout(saveTimer); saveTimer = null; savePendingSince = 0;
  try { writeState(); } catch (e) { console.error("THE GAME WAS NOT SAVED (" + e.message + ")."); }
}

// ---------- rules catalog: the option lists for building and equipping characters ----------
// One merged catalog (engine/rules-catalog.js) of the SRD 5.1 files, the campaign's optional content/rules-catalog.json and the
// custom entries people add at the table. Custom entries live in the game state under customContent, so they are saved with it
// and a campaign reset keeps them.
state.customContent = RulesCatalog.cleanStored(state.customContent);
let rulesCache = { at: 0, pack: "", cat: null, warned: "" }, srdFiles = null;
function rulesCatalog() { // rebuilt when a custom entry changes or the campaign file does (looked at no more than every 5 s)
  if (!rulesCache.cat || Date.now() - rulesCache.at > 5000) {
    const pack = read("content/rules-catalog.json"); // a campaign without the file simply has no pack
    if (pack !== rulesCache.pack) { rulesCache.pack = pack; rulesCache.cat = null; }
    rulesCache.at = Date.now();
  }
  if (!rulesCache.cat) {
    if (!srdFiles) {
      srdFiles = {};
      for (const f of ["weapons", "armor", "gear", "tools", "packs", "mounts-vehicles", "magic-items", "spells", "feats", "conditions"])
        try { srdFiles[f] = JSON.parse(fs.readFileSync(path.join(SRD, f + ".json"), "utf8")); } catch (e) { console.error("bad SRD catalog", f, e.message); }
    }
    const cat = rulesCache.cat = RulesCatalog.createRulesCatalog({ srd: srdFiles, campaign: rulesCache.pack, custom: state.customContent });
    // a campaign pack that is rejected is reported once, not on every rebuild
    const warning = cat.warnings.join("; ");
    if (warning && warning !== rulesCache.warned) console.warn(warning + " (content/rules-catalog.json is ignored until it is fixed)");
    rulesCache.warned = warning;
  }
  return rulesCache.cat;
}
// GET /api/rules-catalog[?kind=weapon][&text=1][&role=dm] and GET /api/rules-catalog/entry?id=srd-5-1:weapon:longsword[&role=dm].
// role=dm is the same honour-system flag the event stream uses: without it, entries marked for the DM only are left out.
function rulesCatalogRoute(p, query) {
  const role = query.get("role") === "dm" ? "dm" : "player", cat = rulesCatalog();
  if (p === "/api/rules-catalog/entry") {
    const entry = cat.get(query.get("id") || "", { role });
    return entry ? [200, entry] : [404, { error: { code: "NO_ENTRY", message: "No such entry" } }];
  }
  const kind = query.get("kind");
  if (!kind) return [200, { kinds: cat.kinds({ role }) }];
  if (!RulesCatalog.KINDS.includes(kind)) return [400, { error: { code: "UNKNOWN_KIND", message: "Unknown kind" } }];
  return [200, { kind, options: cat.list(kind, { role, text: query.get("text") === "1" }) }];
}
try { rulesCatalog(); } catch (e) { console.error("rules catalog unavailable", e.message); } // report a bad campaign pack at start
// What the derived-sheet engine reads for a sheet with a build: the SRD files as they are, plus the campaign's and the table's
// own entries (DM-only ones too: an item the DM handed out still counts). Rebuilt when the rules catalog is.
let deriveCache = { cat: null, out: null };
function deriveCatalogs() {
  const cat = rulesCatalog();
  if (deriveCache.cat !== cat) {
    const extras = BuildSheet.EXTRA_KINDS.flatMap(kind => cat.list(kind, { role: "dm" }).filter(o => o.source !== "srd"));
    deriveCache = { cat, out: BuildSheet.catalogsFor(srdFiles, extras) };
  }
  return deriveCache.out;
}

// ---------- the rules engine for the browser: GET /engine/bundle.js ----------
// The engine modules are CommonJS. The bundle wraps each one in a function and gives them a small require, then puts them on
// globalThis.DiabolicEngine (and the derived-sheet API on globalThis.DeriveSheet), so the character builder derives a sheet in
// the page with the very code the server uses on save. Built once per start; the ETag lets a browser keep its copy.
const ENGINE_MODULES = { races: "races-2014", classes: "classes-2014", subclasses: "subclasses-2014", backgrounds: "backgrounds-2014",
  multiclass: "multiclass-2014", build: "character-build", options: "class-options-2014", spellcasting: "spellcasting-2014", effects: "effects",
  abilities: "abilities-2014", featureNotes: "feature-notes-2014", derive: "derive-sheet", buildSheet: "build-sheet", heroGrowth: "hero-growth", heroSpells: "hero-spells" };
let engineBundleCache = null;
const ENGINE_LOADER = [
  "const cache={};",
  "function load(name){",
  " if(name===\"node:crypto\")return {randomInt:(a,b)=>a+Math.floor(Math.random()*(b-a))};",
  " name=String(name).replace(/^[.][/]/,\"\").replace(/[.]js$/,\"\");",
  " if(!cache[name]){if(!sources[name])throw new Error(\"engine: unknown module \"+name);const m=cache[name]={exports:{}};sources[name](m,m.exports,load);}",
  " return cache[name].exports;",
  "}"].join("\n");
function engineBundle() {
  if (engineBundleCache) return engineBundleCache;
  const source = n => JSON.stringify(n) + ":function(module,exports,require){\n" + fs.readFileSync(path.join(__dirname, "engine", n + ".js"), "utf8") + "\n}";
  const text = ["// Diabolic VTT rules engine for the browser. Generated from app/engine; rules data: SRD 5.1, CC BY 4.0 (LICENSE-SRD.md).",
    "(function(){", "const sources={", Object.values(ENGINE_MODULES).map(source).join(",\n"), "};", ENGINE_LOADER, "const E={};",
    ...Object.entries(ENGINE_MODULES).map(([k, n]) => "E." + k + "=load(" + JSON.stringify(n) + ");"),
    "globalThis.DiabolicEngine=E;globalThis.DeriveSheet=E.derive;", "})();", ""].join("\n");
  const body = Buffer.from(text, "utf8");
  return engineBundleCache = { body, etag: '"' + crypto.createHash("sha1").update(body).digest("hex") + '"' };
}

// engine/vision-check.js for the page: GET /engine/vision-check.js. The module is CommonJS with names of its own at the top;
// here it is wrapped the same way as exploration.js below, with the page's Vision (/engine/vision.js, loaded before it) as its
// one require, and put on globalThis.VisionCheck. The DM's wall editor checks a room with it before vision is switched on.
let visionCheckScript = null;
function visionCheckForBrowser() {
  if (visionCheckScript) return visionCheckScript;
  const text = ["// Diabolic VTT room check for the browser. Generated from app/engine/vision-check.js.", "(function(){",
    "const module={exports:{}},require=function(){return globalThis.Vision;};",
    "(function(module,require){", fs.readFileSync(path.join(__dirname, "engine", "vision-check.js"), "utf8"), "})(module,require);",
    "globalThis.VisionCheck=module.exports;", "})();", ""].join("\n");
  return visionCheckScript = Buffer.from(text, "utf8");
}
// ---------- end of the room check script ----------

// engine/exploration.js for the page: GET /engine/exploration.js. The module is CommonJS and reads base64 with Buffer; here
// it is wrapped the same way, with the page's Vision (/engine/vision.js, loaded before it) as its one require and a Buffer
// of the two calls it makes, and put on globalThis.Exploration. A player's page decodes its explored squares with it.
let explorationScript = null;
function explorationForBrowser() {
  if (explorationScript) return explorationScript;
  const text = ["// Diabolic VTT explored squares for the browser. Generated from app/engine/exploration.js.", "(function(){",
    "const module={exports:{}},require=function(){return globalThis.Vision;};",
    "const Buffer={from:function(v,enc){",
    " const a=enc===\"base64\"?Uint8Array.from(atob(v),function(c){return c.charCodeAt(0);}):Uint8Array.from(v);",
    " a.toString=function(){let s=\"\";for(const b of a)s+=String.fromCharCode(b);return btoa(s);};",
    " return a;",
    "}};",
    "(function(module,require,Buffer){", fs.readFileSync(path.join(__dirname, "engine", "exploration.js"), "utf8"), "})(module,require,Buffer);",
    "globalThis.Exploration=module.exports;", "})();", ""].join("\n");
  return explorationScript = Buffer.from(text, "utf8");
}

// ---------- what each screen may see ----------
const clients = new Set();
// Every screen has its own connection (c.id, told to that screen alone) and its own hero (c.heroId, the sheet that screen shows
// right now). Two screens under one name each keep their own. It lives on the connection only: gone when the screen leaves, never saved.
let heroPicks = 0; // counts hero choices, so the newest one of a name can be told
const isMonster = t => t.kind !== "player" && !t.sheetId;
// every hero's expedition group number (1 when the DM has not chosen one). Companions have none: they go with their hero.
function teamOf(id) { const of = state.teams || {}; return (Object.hasOwn(of, id) && num(of[id], 1, 6, 1)) || 1; } // only a number stored for that hero counts
function teamsView() { return Object.fromEntries(state.sheets.filter(s => !s.role).map(s => [s.id, teamOf(s.id)])); }
// What players may know of this round's Devil's Die: who is in which group, the door it rolled and that lair's name.
// Never the monster, how many there are, the twist or the locked level.
function playerExpedition() {
  const ex = state.expedition; if (!ex) return null;
  return { round: ex.round, groups: ex.dest.flatMap(x => x.groups.map(g => ({ g: g.g, heroes: g.heroes || [], door: x.n, lair: x.lair || null }))).sort((a, b) => a.g - b.g) };
}
// A room's initiative tracker as the players may see it. Hidden entries are left out altogether, so nothing tells how many
// hidden monsters there are or where they stand in the order. While a hidden one acts, nobody in the list has the turn
// (turn -1) and one flag says so: hiddenTurn, with no id, name or position. A revealed monster is an ordinary entry at its place.
// seen: in a room where vision is applied, the ids of the tokens this screen is sent. An entry whose token is not among them
// is treated exactly like a hidden one.
function playerInit(it, seen) {
  const hid = o => !!o.hidden || (!!seen && !seen.has(o.tokenId));
  const cur = it.waiting ? null : it.order[it.turn], shown = it.order.filter(o => !hid(o));
  const { order, turn, encounter, foes, auto, ...rest } = it; // encounter: the campaign ledger's count, the DM's
  return { ...rest, turn: it.waiting ? 0 : cur && !hid(cur) ? shown.indexOf(cur) : -1, ...(cur && hid(cur) ? { hiddenTurn: true } : {}),
    order: shown.map(o => ({ id: o.id, name: o.name, tokenId: o.tokenId, value: o.hero && !o.pending ? o.value : undefined, hero: o.hero, ...(o.pending ? { pending: true } : {}) })) };
}
// The character sheets a player is sent. Every hero, whole, and every hero's companion: the players run those (honour system,
// any player may open any hero). An NPC or monster the DM built stays with the DM until a token of it is shown on a map; then
// the players get what their screen draws for that token and nothing else, marked limited: the name, for an NPC its hit points
// (the health bar on the token), for a monster only whether it is down, as for the campaign's own monsters. Never its notes,
// numbers or attacks, and never a sheet whose token is hidden or was not placed. sight (sightFor): nor one whose tokens this
// screen's hero cannot see.
// What heroes carry is their own business: a player's screen is sent the inventory of its own heroes only (the one it plays and
// those owned under its name). Another hero's sheet goes without what it carries: the list, its text, a build's equipment and
// the attacks named after a thing it carries. Saving such a sheet keeps the stored ones (keepBelongings).
function ownHero(c, sh) { return !!c && ((typeof doorHero === "function" && doorHero(c) === sh) || (!!c.name && sh.owner === c.name && ((typeof PROTECTED !== "undefined" && PROTECTED) || !c.res))); } // a connected screen: the hero it chose
function belongingAttack(sh) {
  const names = typeof PartyLedger === "undefined" ? [] : PartyLedger.gear(sh).map(g => String(g.name || "").toLowerCase()).filter(n => n.length > 2);
  return a => names.some(n => String((a && a.name) || "").toLowerCase().includes(n));
}
function withoutBelongings(sh) {
  const theirs = belongingAttack(sh), { carried, loot, ...rest } = sh;
  if (rest.inventory) rest.inventory = "";
  if (Array.isArray(rest.attacks)) rest.attacks = rest.attacks.filter(a => !theirs(a));
  if (rest.build) { const { inventoryNotes, ...build } = rest.build; rest.build = { ...build, equipment: [] }; }
  return rest;
}
// a sheet sent back by a screen that was not sent the hero's belongings: they stay as stored
function keepBelongings(raw, stored) {
  const theirs = belongingAttack(stored);
  const out = { ...raw, inventory: stored.inventory, attacks: [...(Array.isArray(raw.attacks) ? raw.attacks.filter(a => !theirs(a)) : []), ...(stored.attacks || []).filter(theirs)] };
  if (raw.build && stored.build) out.build = { ...raw.build, equipment: stored.build.equipment || [], inventoryNotes: stored.build.inventoryNotes };
  return out;
}
function playerSheets(sight, c) {
  const shown = new Set(state.tokens.filter(t => !t.hidden && t.sheetId && !(sight && sight.unseen.has(t.id))).map(t => t.sheetId));
  const out = [];
  for (const sh of state.sheets) {
    if (!sh.role) out.push(ownHero(c, sh) ? sh : typeof sneakSheet === "function" ? sneakSheet(c, sh, withoutBelongings(sh)) : withoutBelongings(sh));
    else if (companionHero(sh)) out.push(sh);
    else if (shown.has(sh.id)) out.push({ id: sh.id, name: sh.name, role: sh.role, limited: true,
      ...(sh.role === "npc" ? { hp: sh.hp, hpMax: sh.hpMax } : Number.isFinite(sh.hp) && sh.hp <= 0 ? { down: true } : {}) });
  }
  return out;
}
// The campaign catalog as a screen may have it. The Devil's Die table (which door leads to which lair and monster) is the DM's:
// players learn a door's lair when the die is rolled (playerExpedition) and never the monster behind it. A lair's note is
// numbered by its door (door 4 is "04 <title>"), so a player's room list shows such a lair by title only, without the
// number, and those lairs keep their places in the list but in the order of their titles, so the order tells nothing
// either. name and url stay as they are (rooms, visits and room scenes are keyed by them). Without a door table (a
// campaign with no Devil's Die) the list is the DM's.
//
// A player's catalog also holds only what a player's screen uses and may know (docs/security-model.md, player information):
// the rooms the game has revealed (a numbered lair only once revealed, see hiddenRooms), the players' own token pictures,
// the guides under "Player Guide", and no monster list (its notes, lair links, Essences and profiles are the DM's).
function catalogFor(c) {
  const cat = catalog();
  if (c && c.dm) { // keptPictures: the pictures the campaign keeps for the DM (content/dm-only-pictures.json), which the DM may show by hand
    const kept = typeof dmOnlyList === "function" && typeof Authorization !== "undefined" ? dmOnlyList() : [];
    return kept.length ? { ...cat, keptPictures: kept } : cat;
  }
  const { doors, library: _dmLibrary, forms, pictures: _dmPictures, areaEvents: _dmEvents, roomMaterials: _dmRooms, exits: _dmExits, guide: _dmGuide, ...rest } = cat, lairs = new Set(doors.map(d => d.lair)), isLair = m => !m.custom && lairs.has(m.name);
  const hidden = typeof hiddenRooms === "function" ? hiddenRooms() : new Set(); // (tests run this function on its own)
  const shown = typeof shownPaths === "function" && typeof Authorization !== "undefined" ? shownPaths("note") : new Set(); // the handouts the DM has shown
  const maps = rest.maps.filter(m => !hidden.has(m.url));
  const titled = maps.filter(isLair).map(m => ({ ...m, title: m.name.replace(/^\d+\s+/, "") })).sort((x, y) => x.title.localeCompare(y.title));
  let next = 0;
  // the room's player-facing line (content/room-scenes.json "player"): the file itself is the DM's, so a player's screen is sent
  // only this line, for the rooms it is shown
  const scenes = typeof roomScenes === "function" ? roomScenes() : {}, line = m => Object.hasOwn(scenes, m.name) && typeof scenes[m.name]?.player === "string" ? { scene: scenes[m.name].player.slice(0, 2000) } : {};
  const plain = m => (typeof MANIFEST !== "undefined" && MANIFEST?.hideMapNumbers && /^\d\d /.test(m.name) ? { ...m, title: m.name.slice(3) } : m); // "hideMapNumbers"
  // each entry carries the line of the room it now names (the lairs are listed by name, not in door order)
  return { ...rest, maps: maps.map(m => (isLair(m) ? titled[next++] : plain(m))).map(m => ({ ...m, ...line(m) })), monsters: [], tokens: (rest.tokens || []).filter(t => t.kind === "player"),
    notes: (rest.notes || []).filter(n => typeof n.url === "string" && (n.extra ? n.players === true || (n.showable === true && shown.has(Authorization.contentPath(n.url))) : n.url.startsWith(PLAYER_GUIDE_URL)))
      .map(n => n.showable ? { group: n.group, name: n.name, url: n.url, extra: true, players: true } : n) };
}
const PLAYER_GUIDE_URL = "/content/" + encodeURI("Player Guide") + "/";
// ----- what the DM has shown the players by hand (the showContent action) -----
// state.shownContent [{ kind: "note" | "picture", name, url }], there only once something is shown: a handout (a note
// campaign.json lists under "extraNotes" with reveal "dm", whose own front matter says visibility: player-open) or a picture
// the campaign keeps for the DM (content/dm-only-pictures.json). Saved with the game and forgotten by a campaign reset.
// A player's screen is told of them as state.handouts and may load them from then on (contentFacts).
function shownContent() {
  return (Array.isArray(state.shownContent) ? state.shownContent : []).filter(e => e && typeof e === "object" && (e.kind === "note" || e.kind === "picture") && typeof e.name === "string" && typeof e.url === "string" && e.url.startsWith("/content/")).slice(0, 200);
}
const shownPaths = kind => new Set(shownContent().filter(e => e.kind === kind).map(e => Authorization.contentPath(e.url)).filter(Boolean));
// ----- what the DM gave or showed to chosen players (the grant action) -----
// state.grants [{ id, token, sheetId, kind: "book" | "handout" | "picture", ref, name, at }]: sheetId a hero, or "*" for
// everybody. Only the players it is for are told of it; its files are served from /granted/<token>/..., an address only they
// are sent, so the campaign's own files stay as closed as they were.
const GRANT_KINDS = new Set(["book", "handout", "picture"]);
const grantsList = () => (Array.isArray(state.grants) ? state.grants : []).filter(g => g && typeof g.token === "string" && /^[a-f0-9]{48}$/.test(g.token) && (GRANT_KINDS.has(g.kind) || g.kind === "story" || g.kind === "said" || g.kind === "pin" || (g.peek && g.kind === "card")) && typeof g.ref === "string" && (g.sheetId === "*" || state.sheets.some(s => s.id === g.sheetId && !s.role))).slice(0, 300);
// what an item's card says and shows (content/room-materials.json "itemCards"), or nothing
const itemCard = name => (typeof ROOM_MATERIALS !== "undefined" && ROOM_MATERIALS && ROOM_MATERIALS.cards && ROOM_MATERIALS.cards.get(String(name).toLowerCase())) || null;
// a picture by its name for a player: the name of the item it is the card of, else the file's without its "runtime" mark
function pictureName(picture) {
  const rel = Authorization.contentPath(picture.url), cards = typeof ROOM_MATERIALS !== "undefined" && ROOM_MATERIALS && ROOM_MATERIALS.cards;
  if (cards) for (const [name, card] of cards) if (card.art && Authorization.contentPath(enc(card.art)) === rel) return name.replace(/(^|\s)(\w)/g, (m, a, b) => a + b.toUpperCase());
  return picture.name.replace(/\s*-\s*runtime$/i, "");
}
// a handout the campaign keeps: a note it lists for its players, or a picture kept for the DM
function handoutEntry(url) {
  const rel = typeof url === "string" && url.length <= 600 ? Authorization.contentPath(url) : null;
  if (!rel) return null;
  const note = catalog().notes.find(n => n.showable && Authorization.contentPath(n.url) === rel);
  if (note) return { kind: "note", name: note.name, url: note.url, ...embedded(note.url) };
  const cover = typeof LIBRARY !== "undefined" && LIBRARY && LIBRARY.books.some(b => Authorization.contentPath(enc(b.cover)) === rel); // a book's cover is shown with its book
  if (cover || Authorization.contentKind(rel).kind !== "picture" || !Authorization.dmOnlyPicture(rel, dmOnlyList())) return null;
  const picture = campaignPicture(url);
  return picture ? { kind: "picture", ...picture, name: pictureName(picture) } : null;
}
// a picture file of the campaign by its address: { name, url } or null
function campaignPicture(address) {
  const url = typeof address === "string" ? address.replace(/[?#].*$/, "") : address; // the DM's page adds its key
  if (typeof url !== "string" || url.length > 600 || !url.startsWith("/content/") || !/\.(png|jpe?g|webp|gif)$/i.test(url)) return null;
  let parts = null; try { parts = url.slice(9).split("/").map(decodeURIComponent); } catch { return null; }
  const file = parts.every(p => p && p !== "." && p !== ".." && !/[\\/]/.test(p)) ? safeJoin(CONTENT, parts.join("/")) : null;
  let there = false; try { there = !!file && fs.statSync(file).isFile(); } catch {}
  return there ? { name: parts[parts.length - 1].replace(/\.[^.]*$/, "").slice(0, 120), url: enc(parts.join("/")) } : null;
}
// the pictures a note embeds (![[Picture.png]]), by the catalog's names: { pictures } or nothing
function embedded(url) {
  let text = ""; try { text = fs.readFileSync(safeJoin(CONTENT, decodeURI(url.slice(9))), "utf8"); } catch {}
  const names = [...text.matchAll(/!\[\[([^\]|#]+\.(?:png|jpe?g|webp|gif))\s*(?:\|[^\]]*)?\]\]/gi)].map(m => m[1].trim().split("/").pop().toLowerCase());
  const pics = [...new Set(names)].map(n => (catalog().pictures || []).find(p => String(p.name).toLowerCase() === n)).filter(Boolean).map(p => p.url).slice(0, 12);
  return pics.length ? { pictures: pics } : {};
}
// the campaign addresses a grant gives: { name, cover?, text?, pictures? }, or null when the campaign no longer has it
function grantFiles(g) {
  if (g.kind === "book") {
    const b = typeof LIBRARY !== "undefined" && LIBRARY ? LIBRARY.books.find(x => x.id === g.ref) : null;
    if (!b) return null;
    const text = b.manuscript ? enc(b.manuscript) : null;
    return { name: b.title, cover: enc(b.cover), ...(text ? { text, ...embedded(text) } : {}) };
  }
  if (g.kind === "picture") { const p = campaignPicture(g.ref); return p ? { name: pictureName(p), pictures: [p.url] } : null; }
  // a story told at the table (ref "<npc>|<event id>"), a line the DM answered with (ref "<npc>\n<words>") and a pinned
  // note a player opened (ref "<title>\n<note>")
  if (g.kind === "story") { const [npc, id] = g.ref.split("|"), e = storyEvent(id); if (!e) return null;
    const pack = MapThings.load(CONTENT), step = pack.story.find(s => s.event === id);
    const pictures = keptPictures(step && step.pictures.length ? step.pictures : (pack.npcs.get(String(npc).toLowerCase()) || {}).pictures);
    return { name: (npc ? npc + ": " : "") + e.title, words: e.readAloud, ...(pictures.length ? { pictures } : {}) }; }
  if (g.kind === "said" || g.kind === "pin") { const at = g.ref.indexOf("\n"), head = g.ref.slice(0, at), words = g.ref.slice(at + 1);
    const pictures = g.kind === "pin" ? keptPictures((MapThings.load(CONTENT).pins.get(head.toLowerCase()) || {}).pictures) : [];
    // somebody says it; a thing that is worked (a panel, a mechanism) does not speak: its own name is the title
    const speaks = g.kind === "said" && !/^You rolled /.test(head) && !(MapThings.load(CONTENT).npcs.get(head.toLowerCase()) || {}).object; // (a roll's result is not somebody speaking)
    return { name: speaks ? head + " says" : head, words, ...(pictures.length ? { pictures } : {}) }; }
  if (g.kind === "card") { const card = itemCard(g.ref) || {}; return { name: g.ref, words: card.text || "Nothing is written about it.", ...(card.art ? { pictures: [enc(card.art)] } : {}) }; }
  const e = handoutEntry(g.ref);
  return !e ? null : e.kind === "note" ? { name: e.name, text: e.url, pictures: e.pictures } : { name: e.name, pictures: [e.url] };
}
// What a held item reads and shows (content/room-materials.json "itemCards"), sent only for what this player's own heroes
// carry. Its picture has an address made for that hero and that item, good only while the hero carries it.
let itemKey = null; // made when first needed; a restart gives new addresses
const itemToken = (sheetId, name) => crypto.createHmac("sha256", itemKey = itemKey || crypto.randomBytes(32)).update(sheetId + "\n" + name).digest("hex").slice(0, 48);
function heldCards() {
  const cards = typeof ROOM_MATERIALS !== "undefined" && ROOM_MATERIALS ? ROOM_MATERIALS.cards : null;
  if (!cards || !cards.size || typeof PartyLedger === "undefined") return [];
  return state.sheets.filter(s => !s.role).flatMap(sh => PartyLedger.gear(sh).map(g => String(g.name || "").toLowerCase()).filter(n => cards.has(n)).map(name => ({ sh, name, card: cards.get(name), token: itemToken(sh.id, name) })));
}
function itemCardsFor(c) {
  const own = heldCards().filter(x => ownHero(c, x.sh));
  if (!own.length) return {};
  return { itemCards: Object.fromEntries(own.map(x => [x.name, { ...(x.card.text ? { text: x.card.text } : {}), ...(x.card.art ? { art: "/granted/" + x.token + "/item" + path.extname(x.card.art).toLowerCase() } : {}) }])) };
}
// a player's: what is for everybody, and what this screen's player's heroes hold, under each grant's own address
function grantedFor(c) {
  const list = grantsList();
  if (!list.length) return {};
  const own = new Set(["*", ...state.sheets.filter(s => !s.role && ownHero(c, s)).map(s => s.id)]);
  // one entry per picture: a picture that is the card of an item this player's hero carries is that item
  const carried = new Set(heldCards().filter(x => x.card.art && ownHero(c, x.sh)).map(x => Authorization.contentPath(enc(x.card.art))));
  const mine = list.filter(g => own.has(g.sheetId)); // what was only shown stays for the Journal
  const seen = new Set(), granted = mine.filter(g => !seen.has(!!g.peek + g.kind + g.ref) && seen.add(!!g.peek + g.kind + g.ref)).map(g => {
    const f = grantFiles(g); if (!f) return null;
    if (g.kind === "picture" && !g.peek && f.pictures && carried.has(Authorization.contentPath(f.pictures[0]))) return null;
    const at = (part, url) => "/granted/" + g.token + "/" + part + path.extname(url).toLowerCase();
    return { id: g.id, name: f.name, kind: g.kind, at: g.at, ...(g.peek ? { peek: true } : {}), ...((g.kind === "story" || g.kind === "pin" || g.kind === "said") && !g.read ? { unread: true } : {}), ...(f.words ? { words: typeof noDM === "function" && noDM() ? Guided.aloud(f.words) : f.words } : {}), files: {
      ...(f.cover ? { cover: at("cover", f.cover) } : {}), ...(f.text ? { text: at("text", f.text) } : {}), ...(f.pictures ? { pictures: f.pictures.map((u, i) => at("p" + i, u)) } : {}) } };
  }).filter(Boolean);
  return granted.length ? { granted } : {};
}
// GET /granted/<token>/<cover|text|p0...>.<ext>
function grantedRoute(res, p) {
  const item = p.match(/^\/granted\/([a-f0-9]{48})\/item\.[a-z]+$/), held = item && heldCards().find(x => x.token === item[1] && x.card.art);
  if (held) return sendFile(res, safeJoin(CONTENT, held.card.art), { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  const thing = p.match(/^\/granted\/([a-f0-9]{48})\/t(\d{1,2})\.[a-z]+$/), shown = thing && typeof thingPicture === "function" ? thingPicture(thing[1], Number(thing[2])) : null;
  if (shown) return sendFile(res, safeJoin(CONTENT, shown.slice(9).split("/").map(decodeURIComponent).join("/")), { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  const m = p.match(/^\/granted\/([a-f0-9]{48})\/(cover|text|p\d{1,2})\.[a-z]+$/), g = m && grantsList().find(x => x.token === m[1]), f = g && grantFiles(g);
  const url = f && (m[2] === "cover" ? f.cover : m[2] === "text" ? f.text : (f.pictures || [])[Number(m[2].slice(1))]);
  let file = null; try { file = url ? safeJoin(CONTENT, url.slice(9).split("/").map(decodeURIComponent).join("/")) : null; } catch {}
  if (!file) { res.writeHead(404); return res.end("not found"); }
  return sendFile(res, file, { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
}
function handoutsFor(c) {
  const list = shownContent();
  if (!list.length) return {};
  if (c.dm) return { shownContent: list };
  const notes = new Set(catalog().notes.filter(n => n.showable).map(n => n.url)); // a note no longer listed as a handout is not told
  // a shown note's own pictures (those it embeds, found when it was shown) come with it where a player may load them
  let facts = null; const may = u => Authorization.contentNeed(u, facts || (facts = contentFacts())) === "player";
  const out = list.filter(e => e.kind === "picture" || notes.has(e.url)).map(({ kind, name, url, pictures }) => {
    const pics = kind === "note" && Array.isArray(pictures) ? pictures.filter(u => typeof u === "string" && u.startsWith("/content/") && may(u)).slice(0, 12) : [];
    return { kind, name, url, ...(pics.length ? { pictures: pics } : {}) };
  });
  return out.length ? { handouts: out } : {};
}
function broadcastCatalog() { for (const c of clients) send(c, { type: "catalog", catalog: catalogFor(c) }); }
// ----- what the game has revealed to the players (docs/security-model.md, player information) -----
// state.discovered { rooms: [map url], creatures: [name in lower case] }, saved with the game and forgotten by a campaign reset:
// every room the table, a hero (the Journal's visits too), or a group the Devil's Die rolled has been in or sent to, and every creature (a picture under
// Monsters/, NPCs/ or Villain/) a token of which has been shown on a board. Recorded whenever views are about to be sent and
// before a player's file request is decided, so a revealed room or creature stays revealed after it is left, a reconnect or a
// restart. The key is there only once something is revealed. A numbered lair (one in the Devil's Die table) is shown to a
// player's screen only once revealed: its file name carries its door number.
function discoveredLists() {
  const d = state.discovered && typeof state.discovered === "object" && !Array.isArray(state.discovered) ? state.discovered : {};
  const list = v => Array.isArray(v) ? v.filter(x => typeof x === "string" && x.length <= 1000) : [];
  return { rooms: list(d.rooms), creatures: list(d.creatures) };
}
const creatureOf = url => { if (typeof Authorization === "undefined") return null; /* (source-extraction tests run the views without it) */ const k = Authorization.contentKind(Authorization.contentPath(url)); return k.kind === "creature" ? k.key : null; };
function recordDiscoveries() {
  const known = discoveredLists(), rooms = new Set(known.rooms), creatures = new Set(known.creatures), was = rooms.size + creatures.size;
  if (typeof state.map === "string") rooms.add(state.map);
  for (const h of state.sheets || []) if (!h.role && typeof h.room === "string" && h.room.startsWith("/")) rooms.add(h.room);
  for (const x of (state.expedition && state.expedition.dest) || []) if (x && typeof x.map === "string") rooms.add(x.map);
  for (const x of state.sent || []) if (x && typeof x.map === "string") rooms.add(x.map);
  for (const list of Object.values(state.visited || {})) if (Array.isArray(list)) for (const u of list) if (typeof u === "string") rooms.add(u); // (a game saved before this: the Journal's rooms)
  for (const t of state.tokens || []) if (!t.hidden && typeof t.url === "string") { const k = creatureOf(t.url); if (k) creatures.add(k); }
  if (rooms.size + creatures.size === was) return false;
  state.discovered = { rooms: [...rooms].slice(-500), creatures: [...creatures].slice(-500) };
  save();
  return true;
}
// A picture a token or a sheet may take from this sender: anybody's from the DM; from a player not a campaign picture the
// players may not load yet (a monster's, a room's, one the campaign keeps for the DM), because a token shown on the board
// reveals its picture to every player. Uploaded and built-in pictures are everybody's.
function playerPicture(url, dm) {
  if (dm || typeof url !== "string" || !url.startsWith("/content/") || typeof contentFacts !== "function") return true; // (tests run act on its own)
  return Authorization.contentNeed(url, contentFacts()) === "player";
}
// The rooms not yet revealed (their map urls): the numbered lairs of a Devil's Die table, and, in a pack that has a campaign.json
// and no such table, every map of the pack (a later map's name or picture gives the story away as a door number does).
// A pack with neither (an older custom pack) keeps every room open, as before. A map the DM uploaded is never hidden.
function hiddenRooms() {
  const cat = catalog(), lairs = new Set(cat.doors.map(d => d.lair)), seen = new Set(discoveredLists().rooms);
  const all = !cat.doors.length && typeof MANIFEST !== "undefined" && !!MANIFEST;
  return new Set(cat.maps.filter(m => !m.custom && (all || lairs.has(m.name)) && !seen.has(m.url)).map(m => m.url));
}
// The facts Authorization.contentAccess decides a player's file request by, all in lower case.
// The pictures the campaign keeps for the DM (content/dm-only-pictures.json, engine/authorization.js), read again when the file
// changes. A file that cannot be read keeps nothing back and is reported once.
let dmOnlyFile = { at: -2, rel: "", list: [], arrivals: [] };
function dmOnlyList() {
  const file = path.join(CONTENT, "content", "dm-only-pictures.json");
  let at = -1; try { at = fs.statSync(file).mtimeMs; } catch {}
  if (at !== dmOnlyFile.at || file !== dmOnlyFile.rel) {
    let raw = null; try { raw = at < 0 ? null : JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { console.error("content/dm-only-pictures.json was not used: " + e.message); }
    dmOnlyFile = { at, rel: file, list: Authorization.dmOnlyPictures(raw), arrivals: Authorization.arrivalPictures(raw) };
  }
  return dmOnlyFile.list;
}
// The listed pictures that are the players' without a token wearing them: those the DM has shown by hand, and those the file
// keeps only until the party has been on a map ("arrival") once that map is among the rooms the game has revealed.
function openedPictures() {
  const out = shownPaths("picture");
  if (!dmOnlyFile.arrivals.length) return out;
  const seen = new Set(discoveredLists().rooms), names = new Set(catalog().maps.filter(m => seen.has(m.url)).map(m => m.name.toLowerCase()));
  for (const e of dmOnlyFile.arrivals) if (names.has(e.map)) for (const p of e.paths) out.add(p);
  return out;
}
function contentFacts() {
  recordDiscoveries();
  const hidden = hiddenRooms(), rooms = new Set();
  for (const m of catalog().maps) if (!hidden.has(m.url) && typeof m.url === "string" && m.url.startsWith("/content/")) rooms.add(Authorization.contentPath(m.url));
  const dmOnly = dmOnlyList(); // a picture kept for the DM is the players' once a token they are shown wears it
  const shown = dmOnly.length ? new Set([...state.tokens.filter(t => !t.hidden && !hidden.has(t.map)).map(t => Authorization.contentPath(t.url)).filter(Boolean), ...openedPictures()]) : null;
  const handouts = shownPaths("note"); // the handouts the DM has shown (campaign.json "extraNotes" with reveal "dm")
  const openNotes = new Set(catalog().notes.filter(n => n.extra && (n.players === true || (n.showable === true && handouts.has(Authorization.contentPath(n.url))))).map(n => Authorization.contentPath(n.url)).filter(Boolean)); // campaign.json "extraNotes" open to players
  // the Library (campaign.json "library"): every cover is the DM's until its book is shown; a shared manuscript is the players'
  let books = {};
  if (typeof LIBRARY !== "undefined" && LIBRARY) {
    const rel = p => Authorization.contentPath(enc(p)), by = new Map(LIBRARY.books.map(b => [b.id, b])), shownCovers = new Set();
    for (const e of libraryFound()) { const b = by.get(e.id); shownCovers.add(rel(b.cover)); if (e.text && b.manuscript) openNotes.add(rel(b.manuscript)); }
    books = { bookCovers: new Set(LIBRARY.books.map(b => rel(b.cover))), shownCovers };
  }
  return { rooms, creatures: new Set(discoveredLists().creatures), ...(dmOnly.length ? { dmOnly, shown } : {}), ...(openNotes.size ? { openNotes } : {}), ...books,
    awarded: new Set((Array.isArray(state.campaign.essenceLedger) ? state.campaign.essenceLedger : []).map(e => String(e && e.type || "").toLowerCase()).filter(Boolean)) };
}
// ----- the DM's content key for campaign files in trusted-table mode -----
// Trusted-table mode has no sign-in, so the DM's screen is told this game's content key in its hello (you.contentKey), and only
// the DM's screen: never a player's. The DM's page keeps it for that tab alone, in memory, and adds it to every campaign file
// address it builds (client/content-key.js: ?ck=<key>); the DM's campaign files are served in trusted-table mode only with it.
// It is a random value made when the server starts or switches games, and again when the game's DM key is replaced, so an
// old key stops working. Nothing about it is in a cookie, so a player's tab in the same browser as the DM's is a player.
// role=dm in an address and the old x-role headers are not a key. Protected mode never uses it: the DM's session is the key.
let dmContentKey = crypto.randomBytes(32).toString("hex");
function newDmContentKey() { dmContentKey = crypto.randomBytes(32).toString("hex"); }
function hasDmContentKey(url) {
  const given = url.searchParams.get("ck");
  if (typeof given !== "string" || !/^[0-9a-f]{64}$/.test(given)) return false;
  const h = v => crypto.createHash("sha256").update(v).digest();
  return crypto.timingSafeEqual(h(given), h(dmContentKey));
}
// ----- runtime vision: a player's screen is sent only the tokens its hero can see (engine/vision-runtime.js) -----
// Applied to a map when the DM's preference is on (state.visionEnabled), the map has a vision setup and its picture size and
// grid are known. Everywhere else, and for the DM, nothing changes. One prepared engine per map is kept here, in memory only.
// It is made again when the map's configuration files or its grid change (sig), and dropped by every action that changes them.
const visionEngines = new Map(), visionLogged = new Set();
function dropVision(url) {
  if (url === undefined) { visionEngines.clear(); visionLogged.clear(); } else { visionEngines.delete(url); visionLogged.delete(url); }
}
// Failing closed is logged once for a map, until its engine is made again.
function visionFailed(url, e) {
  if (visionLogged.has(url)) return;
  visionLogged.add(url);
  console.error("Vision could not be worked out for " + url + ": players are sent only their own tokens there. " + (e && e.message));
}
// null: vision is not applied to this map. { failed: true }: it is on but cannot be worked out, so players get their own
// tokens only (never everything). Otherwise the map's vision configuration, its grid and the prepared engine.
function mapVision(url) {
  try {
    const room = catalog().maps.find(m => m.url === url), cols = state.grid[url] || (room && room.cols) || 30;
    const campaign = (() => { try { const n = MapConfiguration.campaignFilename(url); return n ? path.join(CONTENT, "content", "map-configs", n) : ""; } catch { return ""; } })();
    const stamp = f => { try { const st = fs.statSync(f); return st.mtimeMs + ":" + st.size; } catch (e) { return e.code || "?"; } };
    const sig = JSON.stringify([stamp(mapConfigFile(url)), campaign && stamp(campaign), room ? [room.width, room.height, room.calibration || null] : null, cols,state.roomLightState?.[url]?.extinguished||[],state.darknessDoorState?.[url]||null]);
    const kept = visionEngines.get(url);
    if (kept && kept.sig === sig) return kept.vision;
    visionLogged.delete(url);
    let vision = null;
    try {
      const r = resolvedMapConfig(url);
      if (hasVisionSetup(r.configuration)) {
        MapConfiguration.validatePlay(r.configuration); // all authored lights must fit, even while some are out
        const g = placementGrid(room, cols);
        if (g) {
          const grid = g.calibrated ? { width: g.width, height: g.height, squareSizePx: g.squareSizePx, offsetXPx: g.offsetXPx, offsetYPx: g.offsetYPx } : { squaresAcross: cols, width: g.width, height: g.height };
          const config=RoomLightState.effective(typeof DarknessDoors==="undefined"?r.configuration:DarknessDoors.effective(r.configuration,state.darknessDoorState),state.roomLightState||{});
          // Phase 16D: the raised and sunken areas (shaped) are given to the engine too: sight and light with height
          const shaped = (r.configuration.terrain || []).filter(Elevation.shaped);
          vision = { config, grid, obscured: r.configuration.terrain?.filter(a=>a.obscured) || [], shaped, engine: VisionRuntime.prepare(config, grid, r.configuration.terrain?.filter(a=>a.obscured) || [], shaped) };
        }
      // a stored configuration that cannot be read is not the same as no setup: the DM turned vision on for this map
      } else if (r.warnings.length) throw new Error(r.warnings.join("; "));
    } catch (e) { vision = { failed: true }; visionFailed(url, e); }
    visionEngines.set(url, { sig, vision });
    return vision;
  } catch (e) { visionFailed(url, e); return { failed: true }; }
}
// ----- carried lights: a hero's candle, torch, lamp, hooded lantern or light spell (engine/carried-light.js) -----
// state.carriedLights holds the choice by hero sheet id, not by token id: a hero has one token, which keeps its id from room
// to room but gets a new one when it is removed and placed again, and the choice goes with the hero. Where vision is applied
// to a map, the lights of the heroes whose shown token stands on it are added to that map's own lights (CarriedLight.merge),
// and sight, exploration and the DM's hero preview are worked out from the result. A hidden token gives no light away. A room
// in bright light, and a map nobody carries a light on, keep the engine mapVision made. The engine with the carried lights is
// kept with it (v.carried) until a carrier stands somewhere else or the choice changes. Lights a room has no place left
// for are left out, and the DM is told so once for that room.
const carriedTold = new Map(); // map -> how many carried lights the DM was last told are left out there
function carriedVision(url, v) {
  const of = state.carriedLights || {};
  if (!v || v.failed) return v;
  let vision = v, dropped = 0;
  if (v.config.ambient !== "bright" && Object.keys(of).length) try {
    const carried = Object.create(null);
    const tokens = state.tokens.filter(t => t.map === url && !t.hidden && typeof t.id === "string" && typeof t.sheetId === "string" && Object.hasOwn(of, t.sheetId) && state.sheets.some(s => s.id === t.sheetId && !s.role));
    for (const t of tokens) carried[t.id] = of[t.sheetId];
    const lights = CarriedLight.lights({ tokens, carried, map: url });
    // ----- Phase 16D: in a room with heights a carried light shines from its carrier's eye (heightFt above the ground under it) -----
    if (v.engine && v.engine.heights) for (const l of lights) {
      const t = tokens.find(t => t.x === l.position.x && t.y === l.position.y);
      if (t) { const above = Math.round(v.engine.tokenEye(t) - (typeof baseGroundAt === "function" ? baseGroundAt(url, t) : tokenGround(t))); if (above >= 0 && above <= 500) l.heightFt = above; } // baseGroundAt: Phase 16F
    }
    // ----- end Phase 16D -----
    if (lights.length) {
      const key = JSON.stringify(lights);
      if (!v.carried || v.carried.key !== key) {
        const budgetConfig=v.obscured?.length?VisionRuntime.obscuredConfig(v.config,v.obscured).config:v.config;
        const merged = CarriedLight.merge({ config: budgetConfig, lights });
        const config={...v.config,lights:merged.config.lights};
        v.carried = { key, dropped: merged.dropped, vision: merged.dropped === lights.length ? v : { config, grid: v.grid, obscured:v.obscured, shaped:v.shaped, engine: VisionRuntime.prepare(config, v.grid, v.obscured, v.shaped) } };
      }
      ({ vision, dropped } = v.carried);
    }
  } catch (e) {
    // the room is worked out without the carried lights: nobody is shown more than its own lights give
    if (!v.carriedLogged) { v.carriedLogged = true; console.error("Carried lights could not be added in " + url + ": that room is shown with its own lights only. " + (e && e.message)); }
    if(v.config.doors?.some(d=>d.darknessOnly)&&!v.darknessLightingTold){v.darknessLightingTold=true;chat({sys:true,secret:true,text:"Darkness doors stay hidden because the room lighting could not be worked out."});}
    return {...v,incompleteLighting:true};
  }
  if (!dropped) carriedTold.delete(url);
  else if (carriedTold.get(url) !== dropped) {
    carriedTold.set(url, dropped);
    chat({ sys: true, secret: true, text: "🔒 " + roomLabel(url, "A room") + " has no place left for " + (dropped === 1 ? "1 carried light" : dropped + " carried lights") + ": " + (dropped === 1 ? "it is" : "they are") + " not shown. Fewer lights or walls in that room's vision setup would make room." });
  }
  if(dropped&&v.config.doors?.some(d=>d.darknessOnly)&&!v.darknessBudgetTold){v.darknessBudgetTold=true;chat({sys:true,secret:true,text:"Darkness doors stay hidden until all carried lights can be counted."});}
  if(!dropped)v.darknessBudgetTold=false;
  return dropped?{...vision,incompleteLighting:true}:vision;
}
// the maps vision is applied to right now: url -> mapVision(url), with the lights the heroes carry there
function visionMaps() {
  const out = new Map();
  for (const [url, on] of Object.entries(state.visionEnabled || {})) { const v = on === true ? carriedVision(url, mapVision(url)) : null; if (v) out.set(url, v); }
  return out;
}
// What a screen is told of the carried lights, for the list on a hero's token card: { carriedLights: { hero sheet id: key } },
// the DM all of them, a player their own heroes'. Nothing at all, not even the key, when there is none to tell.
function carriedLightsFor(c) {
  const of = state.carriedLights || {}, out = {};
  if (!Object.keys(of).length) return out;
  const known = CarriedLight.sources();
  for (const s of state.sheets) if (!s.role && typeof s.id === "string" && Object.hasOwn(of, s.id) && Object.hasOwn(known, of[s.id]) && (c.dm || ownHero(c, s))) out[s.id] = of[s.id];
  return Object.keys(out).length ? { carriedLights: out } : {};
}
// A hero's darkvision in feet: the derived senses of a sheet with a build (race, items and effects). A hand-filled sheet has
// only a free-text race, which is not reliable: 0. Worked out once for each build.
const darkvisionOf = new WeakMap();
function darkvisionFeet(sh) {
  if (!sh || !sh.build || typeof sh.build !== "object") return 0;
  const catalogs = deriveCatalogs(), kept = darkvisionOf.get(sh.build);
  if (kept && kept.catalogs === catalogs) return kept.feet;
  let feet = 0;
  try { feet = within(require("./engine/derive-sheet.js").deriveSheet(sh.build, catalogs).senses.darkvision, 0, 1000, 0); } catch {}
  darkvisionOf.set(sh.build, { catalogs, feet });
  return feet;
}
// The painted walls of a map (engine/wall-art.js), worked out once for each set of walls: null when it cannot be done,
// and then the walls stay dark. Kept by the walls, so that the engine with the carried lights shares it.
const wallArts = new WeakMap();
const ART_RECTS = 600; // the most rectangles of wall art one screen is sent
function artFor(url, v) {
  const walls = v.config.walls, kept = wallArts.get(walls);
  if (kept && kept.ambient === v.config.ambient && kept.doors === v.config.doors) return kept.art;
  let art = null;
  try { art = WallArt.build(v.config, v.grid); }
  catch (e) { console.error("The painted walls could not be worked out for " + url + ": they are shown dark. " + (e && e.message)); }
  wallArts.set(walls, { ambient: v.config.ambient, doors: v.config.doors, art });
  return art;
}
// The explored squares of a map with the painted walls of what was explored
function withWallArt(url, v, squares) {
  const art = artFor(url, v), areas = areasFor(url, v);
  if (!art) return squares;
  try { return WallArt.remembered(art, squares, areas && areas.hidden); } catch { return squares; }
}
// The picture of what a screen's viewers see on one map (engine/sight-shape.js): { map, ambient, see }, polygons in fractions of
// the picture and nothing else; a large one is packed, { map, ambient, see, areas }, and passed on as it is. Walls, doors, lights
// and the configuration stay here. viewers: the same token positions the token filter looks from. Kept with the map's prepared
// engine, so it is worked out again only when a viewer stands somewhere else or the engine was made again. A shape that cannot
// be made (the engine failed) is one that sees nothing, never no shape: the screen then draws the whole room dark. Logged once
// for an engine, as is a shape that had to leave lit areas out (reduced).
function sightShapeFor(url, v, viewers) {
  let shape = false;
  if (!v.failed) {
    const key = JSON.stringify(viewers), kept = v.shapes || (v.shapes = new Map());
    if (kept.has(key)) shape = kept.get(key);
    else {
      try {
        shape = SightShape.sightShape({ engine: v.engine, grid: v.grid, viewers, ambient: v.config.ambient });
        const art = viewers.length && artFor(url, v), walls = art ? WallArt.seen(art, v.engine, viewers).slice(0, ART_RECTS) : [];
        if (walls.length) shape = { ...shape, art: walls };
        if (shape.reduced && !v.shapeLogged) { v.shapeLogged = true; console.error("What is seen in " + url + " is more than one shape holds: players are not shown the lit areas farthest from the heroes. Fewer lights or walls there would show all of it."); }
      }
      catch (e) {
        if (!v.shapeLogged) { v.shapeLogged = true; console.error("What is seen could not be drawn for " + url + ": players are shown that room dark. " + (e && e.message)); }
      }
      if (kept.size >= 64) kept.clear();
      kept.set(key, shape);
    }
  }
  const areas = areasFor(url, v);
  if (areas && !areas.hidden) shape = false; // hidden areas that cannot be worked out in squares: the whole room is dark
  return { map: url, ...(shape || { ambient: "dark", see: [] }), ...(areas && areas.hide ? { hide: areas.hide } : {}) };
}
// ----- areas the DM reveals or hides by hand (engine/reveal-areas.js, state.revealAreas) -----
// They change what players are sent on a map vision is applied to, and nothing else: not the DM's view, not a map with vision
// off, and not the stored exploration. For one map, null when it has none; otherwise, kept with the map's prepared engine
// until the list or the engine is another one: hidden, the squares a hide patch covers (never seen now, whatever a later
// reveal patch says of them: RevealAreas.apply) · hide, the same as the one line of text a screen is sent in its sight, so
// that it draws them dark · rects, the hide rectangles. hidden is null when the squares cannot be had (a grid of more than
// 120 squares a side): then the room is drawn dark and tokens are withheld by the rectangles alone.
function areasFor(url, v) {
  const list = state.revealAreas[url];
  if (!list || !list.length || v.failed) return null;
  if (v.areas && v.areas.list === list) return v.areas;
  const a = v.areas = { list, rects: list.filter(p => p.kind === "hide").map(p => p.rect), hidden: new Set(), hide: undefined, explored: new Map() };
  if (a.rects.length) try {
    const blank = Exploration.empty(v.grid), every = Array.from({ length: blank.cols * blank.rows }, (_, i) => i);
    const left = new Set(RevealAreas.apply({ patches: list, seen: every, explored: blank, grid: v.grid }).seen);
    a.cols = blank.cols; a.rows = blank.rows;
    for (const i of every) if (!left.has(i)) a.hidden.add(i);
    if (a.hidden.size) a.hide = Exploration.encode(Exploration.add(blank, a.hidden));
  } catch (e) { a.hidden = null; console.error("Hidden areas could not be worked out for " + url + ": players are shown that room dark. " + (e && e.message)); }
  return a;
}
// Is this token in a hidden area? Its centre, and for a token of several squares the centre of each square it covers, is
// looked up in the hide rectangles and in the hidden squares.
function inHiddenArea(areas, v, t) {
  if (!areas || !areas.rects.length) return false;
  const g = v.grid, sq = g.squareSizePx === undefined ? g.width / g.squaresAcross : g.squareSizePx, ox = g.offsetXPx || 0, oy = g.offsetYPx || 0;
  const n = Math.min(Math.max(1, Math.round(Number(t.size) || 1)), 12);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = t.x + (i - (n - 1) / 2) * sq / g.width, y = t.y + (j - (n - 1) / 2) * sq / g.height;
    if (areas.rects.some(r => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h)) return true;
    const col = Math.floor((x * g.width - ox) / sq), row = Math.floor((y * g.height - oy) / sq);
    if (areas.hidden && col >= 0 && row >= 0 && col < areas.cols && row < areas.rows && areas.hidden.has(row * areas.cols + col)) return true;
  }
  return false;
}
// A set of explored squares as a screen is sent it, as one line of text: without the squares of a hide patch and with those
// of a reveal patch, the later patch winning. The stored exploration is not changed by it.
function exploredText(url, v, squares) {
  const text = Exploration.encode(squares), areas = areasFor(url, v);
  if (!areas) return text;
  if (!areas.explored.has(text)) {
    if (areas.explored.size >= 64) areas.explored.clear();
    areas.explored.set(text, Exploration.encode(RevealAreas.apply({ patches: areas.list, seen: [], explored: squares, grid: v.grid }).explored));
  }
  return areas.explored.get(text);
}
// ----- exploration: the squares each hero has seen so far on the maps vision is applied to -----
// Recorded whenever views are about to be sent (explore), for every hero with a shown token on such a map, from the same
// engine, grid and viewer as its sight. It only grows; it is forgotten for a deleted map or hero, a cleared vision setup, a
// changed grid (the store also starts a hero's set anew by itself when the grid no longer matches), a campaign reset and
// when the DM says so (forgetExplored). A hero standing where it was last recorded is not worked out again (exploredAt). When the store
// refuses (its limits, a grid of more than 120 squares a side) play goes on without it, said once.
const exploreLogged = new Set();
function explore(maps) {
  if (!maps.size) return; // vision is applied nowhere: nothing is looked up
  let next = explored;
  for (const [url, v] of maps) {
    if (v.failed) continue;
    for (const h of state.sheets) {
      if (h.role || typeof h.id !== "string") continue;
      const t = state.tokens.find(t => t.map === url && !t.hidden && t.sheetId === h.id); if (!t) continue;
      const viewer = { position: { x: t.x, y: t.y }, darkvisionFeet: darkvisionFeet(h), ...(v.engine.heights ? { eyeFt: v.engine.tokenEye(t) } : {}) }, key = JSON.stringify(viewer), at = url + "\n" + h.id, last = exploredAt.get(at); // eyeFt: Phase 16D
      if (last && last.v === v && last.key === key) continue;
      exploredAt.set(at, { v, key });
      try {
        const kept = v.squares || (v.squares = new Map());
        if (!kept.has(key)) { if (kept.size >= 64) kept.clear(); kept.set(key, Exploration.squaresSeen({ engine: v.engine, grid: v.grid, viewer })); }
        const areas = areasFor(url, v), hidden = areas && areas.hidden; // what the DM hid is not seen, so it is not explored either
        next = ExplorationStore.record(next, { map: url, heroId: h.id, grid: v.grid, squares: hidden && hidden.size ? kept.get(key).filter(i => !hidden.has(i)) : kept.get(key) });
      } catch (e) {
        const text = "Exploration is not recorded for " + url + ": " + (e && e.message);
        if (!exploreLogged.has(text) && exploreLogged.size < 500) { exploreLogged.add(text); console.error(text); }
      }
    }
  }
  if (ExplorationStore.changed(explored, next)) { explored = next; save(); }
}
// What a screen is sent of it: the squares its hero has explored on the map it is on, for a screen with no hero what all the
// heroes have between them, as one line of text (Exploration.encode). Nothing when it cannot be had.
function exploredFor(url, v, viewers, heroIds) {
  if (v.failed) return undefined;
  try { return exploredText(url, v, withWallArt(url, v, ExplorationStore.table(explored, { map: url, heroIds, grid: v.grid }))); } catch { return undefined; }
}
// ----- what the players have in view (beyond a token the DM or an ambush keeps hidden) -----
// A monster is sent to the players only while a hero of the group can see it: on a map with no fog of war, a clear line within
// SIGHT_FEET (a map set up dark: what darkvision and light give instead). The group is the heroes some screen is playing; a table
// where no screen plays one (a shared picture) looks through every hero. An invisible creature is not sent at all until a roll
// finds it (t.located, lost when it moves). Where fog of war is on, each screen's own hero decides, as ever (sightFor).
const SIGHT_FEET = 60;
var veilSent = ""; // the creatures left out of the views last sent
const unfound = t => !t.located && (t.conds || []).includes("invisible");
// Whether the hero of token k can see the creature t: nothing solid between them and light enough. far: also beyond SIGHT_FEET.
function heroSees(k, t, far, vision) {
  const sh = heroSheetOf(k);
  if (!sh) return false;
  const v = vision !== undefined ? vision : carriedVision(t.map, mapVision(t.map));
  const dark = !!v && !v.failed && v.config.ambient === "dark";
  if (!far && !dark && (state.visionEnabled || {})[t.map] !== true && EncounterPlay.feet(k, t, fightGrid(t.map)) > SIGHT_FEET) return false;
  if (!v || v.failed) return clearLine(k, t);
  try {
    return VisionRuntime.visibleTokensFor({ config: v.config, grid: v.grid, engine: v.engine, tokens: [{ ...k, hidden: false }, { ...t, hidden: false, sheetId: "" }],
      viewer: { heroId: sh.id, darkvisionFeet: darkvisionFeet(sh), companionIds: [] }, isDM: false, enabled: true }).some(x => x.id === t.id);
  } catch { return clearLine(k, t); }
}
// the creatures of a fight that stand within 5 feet of a hero, with nothing between them: felt, if not seen
function nearFoes(url, hero, tokens) {
  const it = (state.init || {})[url], me = it && tokens.find(t => !t.hidden && t.sheetId === hero.id);
  if (!me || typeof isFoeToken !== "function") return [];
  const grid = fightGrid(url);
  return tokens.filter(t => !t.hidden && isFoeToken(t) && !unfound(t) && standing(t) && EncounterPlay.feet(me, t, grid) <= 5 && clearLine(me, t));
}
// the ids of the creatures no player's screen is sent, though nothing keeps their tokens hidden
function veiledTokens(viewer) { // viewer: a screen that may not be in the list yet
  if (typeof clients === "undefined" || typeof heroSheetOf !== "function") return new Set(); // (tests run functions on their own)
  const veiled = new Set(), playing = new Set([...clients, ...(viewer ? [viewer] : [])].filter(c => !c.dm && c.heroId).map(c => c.heroId)), looked = new Map();
  const anyPlaying = state.sheets.some(s => !s.role && playing.has(s.id));
  for (const t of state.tokens) {
    const sh = t.sheetId && state.sheets.find(s => s.id === t.sheetId);
    if (t.hidden || (sh && (!sh.role || companionHero(sh)))) continue;
    if (unfound(t)) { veiled.add(t.id); continue; }
    if ((t.kind !== "monster" && t.kind !== "villain") || (state.visionEnabled || {})[t.map] === true) continue;
    if (!looked.has(t.map)) looked.set(t.map, { v: carriedVision(t.map, mapVision(t.map)),
      heroes: state.tokens.filter(k => k.map === t.map && !k.hidden && heroSheetOf(k) && (!anyPlaying || playing.has(k.sheetId))) });
    const { v, heroes } = looked.get(t.map);
    if (!heroes.some(k => heroSees(k, t, false, v))) veiled.add(t.id);
  }
  return veiled;
}
// a screen came or went: every screen is told when that changes what the group can see
function veilMoved() { if ([...veiledTokens()].join() !== veilSent) broadcastState(); }
// A line of the game's own about a fight, as the players read it: a creature they cannot see is not named in it.
function unnamed(text, map) {
  const foes = state.tokens.filter(t => !t.sheetId && (t.kind === "monster" || t.kind === "villain") && (!map || t.map === map));
  if (!foes.length) return text;
  const veiled = veiledTokens(), base = t => String(t.name || "").replace(/ \d+$/, "").toLowerCase();
  const known = new Set(foes.filter(t => !t.hidden && !veiled.has(t.id)).map(base));
  let out = String(text);
  for (const name of new Set(foes.filter(t => t.hidden || veiled.has(t.id)).map(base))) {
    if (!name || known.has(name)) continue;
    out = out.replace(new RegExp("(?:\\b(?:the|a|an) )?\\b" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b(?: \\d+)?", "gi"), "something");
  }
  return out === String(text) ? out : out.replace(/(^|[.!?] )something/g, "$1Something");
}
// What one player's screen can see on the maps vision is applied to; null for the DM and when it is applied nowhere.
// The viewer is the hero this screen shows (c.heroId, while that sheet is still a hero) with its companions; a screen with no
// hero gets the table view, what all the heroes see together. seen: map -> ids of the tokens sent · unseen: ids of the tokens
// on those maps that are not sent · sees(id): false also for a token that is no longer on any map · at: for the room this
// screen is in (its hero's, or the party's), when vision is applied there: what sightShapeFor and exploredFor need.
function sightFor(c, maps = visionMaps(), veiled = typeof veiledTokens === "function" && !c.dm ? veiledTokens(c) : new Set()) {
  if (!c.dm && typeof sneakVeil === "function") veiled = sneakVeil(c, veiled); // heroes out of this player's sight (engine/sneak.js)
  if (c.dm || (!maps.size && !veiled.size)) return null;
  const describe = h => ({ heroId: h.id, darkvisionFeet: darkvisionFeet(h), companionIds: state.sheets.filter(s => companionHero(s) === h).map(s => s.id) });
  const hero = doorHero(c);
  const viewer = hero ? describe(hero) : { heroId: null, darkvisionFeet: 0, companionIds: [] }, heroes = hero ? [] : state.sheets.filter(s => !s.role && !(state.cloaks || {})[s.id]).map(describe); // the table view does not look through a hero out of sight
  const seen = new Map(), unseen = new Set(), felt = new Set(), room = (hero && hero.room) || state.map;
  let at = null;
  for (const [url, v] of maps) {
    const tokens = state.tokens.filter(t => t.map === url);
    // looked from where the token filter looks from (engine/vision-runtime.js): the hero's own shown token, for the table every hero's in the room
    if (url === room) at = [url, v, (hero ? [viewer] : heroes).flatMap(h => { const t = tokens.find(t => !t.hidden && t.sheetId === h.heroId); return t ? [{ position: { x: t.x, y: t.y }, darkvisionFeet: h.darkvisionFeet, ...(!v.failed && v.engine.heights ? { eyeFt: v.engine.tokenEye(t) } : {}) }] : []; }), (hero ? [viewer] : heroes).map(h => h.heroId)]; // eyeFt: Phase 16D
    // this screen's hero and companions (the table view: the heroes in the room and theirs): never withheld
    const own = () => new Set((hero ? [viewer] : heroes.filter(h => tokens.some(t => !t.hidden && t.sheetId === h.heroId))).flatMap(h => [h.heroId, ...h.companionIds]));
    let list;
    try {
      if (v.failed) throw null;
      list = VisionRuntime.visibleTokensFor({ config: v.config, grid: v.grid, tokens, viewer, heroes, isDM: false, enabled: true, engine: v.engine });
      // a token in an area the DM hid is withheld like one that is not seen
      const areas = areasFor(url, v);
      if (areas && areas.rects.length) { const mine = own(); list = list.filter(t => mine.has(t.sheetId) || !inHiddenArea(areas, v, t)); }
    } catch (e) {
      // failed closed: its own, nothing else
      if (e) visionFailed(url, e);
      const mine = own();
      list = tokens.filter(t => !t.hidden && mine.has(t.sheetId));
    }
    const ids = new Set(list.filter(t => !veiled.has(t.id)).map(t => t.id));
    // a creature right beside this screen's hero in a fight is known to be there though it is not seen: it can be struck at
    // (with disadvantage: fightChoices), so it is sent
    if (hero && typeof nearFoes === "function") for (const t of nearFoes(url, hero, tokens)) if (!ids.has(t.id)) { ids.add(t.id); felt.add(t.id); }
    seen.set(url, ids);
    for (const t of tokens) if (!ids.has(t.id)) unseen.add(t.id);
  }
  // maps with no fog of war: everything but the creatures out of view
  for (const url of new Set(state.tokens.filter(t => veiled.has(t.id) && !maps.has(t.map)).map(t => t.map))) {
    seen.set(url, new Set(state.tokens.filter(t => t.map === url && !veiled.has(t.id)).map(t => t.id)));
    for (const t of state.tokens) if (t.map === url && veiled.has(t.id)) unseen.add(t.id);
  }
  let all;
  return { seen, unseen, felt, at, fog: maps.size > 0, sees: id => !unseen.has(id) && (!maps.size || (all || (all = new Set(state.tokens.map(t => t.id)))).has(id)) };
}
// The DM's look at a room as one hero's player has it (GET /api/hero-preview, engine/hero-preview.js): the tokens that hero is
// sent, the shape of what it sees and what it has explored there, from the configuration, grid, darkvision and switch the
// players' views are made with (mapVision with the carried lights, darkvisionFeet, state.visionEnabled). It only reads: nothing is recorded as
// explored (explore is not called), nothing is saved and nothing is sent to any screen. choices: the heroes with a shown
// token in the room, for the page's list; always there.
function heroPreview(url, heroId) {
  const heroes = state.sheets.filter(s => !s.role && typeof s.id === "string").map(h => ({ heroId: h.id, name: h.name, darkvisionFeet: darkvisionFeet(h), companionIds: state.sheets.filter(s => companionHero(s) === h).map(s => s.id) }));
  const choices = HeroPreview.choices({ tokens: state.tokens, heroes, map: url });
  const enabled = state.visionEnabled[url] === true, v = enabled ? carriedVision(url, mapVision(url)) : null;
  // on, but it cannot be worked out (players get their own tokens only there): no configuration or grid is handed over, so
  // the module answers that the room could not be previewed. Not set up at all: the stored configuration, for its own words.
  let config = null, grid = null;
  if (v && !v.failed) ({ config, grid } = v);
  else if (v) config = {};
  else if (enabled) { try { config = resolvedMapConfig(url).configuration?.vision || null; } catch { config = {}; } }
  const r = HeroPreview.preview({ config, grid, tokens: state.tokens, heroes, heroId, enabled, store: explored, map: url, engine: v&&!v.failed?v.engine:undefined, obscured: !!v?.obscured?.length });
  let text = null;
  if (!r.ok) return { ...r, explored: text, map: url, choices };
  // the DM's hand-made areas, as the hero's player has them: tokens withheld, hidden squares dark, revealed ones explored
  const areas = areasFor(url, v), hero = heroes.find(h => h.heroId === heroId), mine = new Set([heroId, ...hero.companionIds]);
  const tokenIds = areas && areas.rects.length ? r.tokenIds.filter(id => { const t = state.tokens.find(t => t.id === id); return mine.has(t.sheetId) || !inHiddenArea(areas, v, t); }) : r.tokenIds;
  const art = v && !v.failed && artFor(url, v), walls = art ? WallArt.seen(art, v.engine, r.viewers).slice(0, ART_RECTS) : [];
  const drawn = walls.length ? { ...r.sight, art: walls } : r.sight;
  const sight = areas && !areas.hidden ? { ambient: "dark", see: [] } : areas && areas.hide ? { ...drawn, hide: areas.hide } : drawn;
  let exploredCount = r.exploredCount;
  try { text = exploredText(url, v, withWallArt(url, v, r.explored)); if (areas) exploredCount = Exploration.count(Exploration.decode(text, v.grid)); } catch {}
  const previewHero=state.sheets.find(h=>h.id===heroId&&!h.role);
  const doors=typeof playerDoorsFor==="function"&&previewHero?playerDoorsFor({dm:false,name:previewHero.owner,heroId}):{};
  return { ...r, tokenIds, sight, explored: text, exploredCount, map: url, choices, ...doors };
}
// What a screen is told of the map pins: { pins: { map url: [pin] } }, and nothing at all, not even the key, when there is
// none to tell. The DM: every pin of every map that has any, whole (the DM looks at any map, and which one is the page's own
// business). A player: for the room that screen is in only, the pins marked shown, as { id, x, y, title, note }. Where
// vision is applied to that room, only those on a square this screen's hero sees now or has explored (MapPins.forPlayer),
// from the viewers and heroes its sight is made from (sight.at: its hero, or for a screen with no hero all of them). Where it
// is on but cannot be worked out, or the pins cannot be sorted, none. A square the DM hid by hand counts as never seen and one
// the DM revealed as explored (areasFor). A pin that is not shown is never part of a player's
// answer in any form: no count, no id, no empty list.
let pinsLogged = false;
const shownPins = list => MapPins.forDM(list).filter(p => p.shown).map(({ id, x, y, title, note }) => ({ id, x, y, title, note }));
function pinsFor(c, sight) {
  if (!state.pins) return {};
  try {
    if (c.dm) {
      const out = {};
      for (const url of Object.keys(state.pins)) { const list = MapPins.forDM(pinsOf(url)).filter(p => !(typeof finaleHides === "function" && finaleHides("pins", p.title, p.shown !== true))); if (list.length) out[url] = list; }
      return Object.keys(out).length ? { pins: out } : {};
    }
    const hero = c.heroId ? state.sheets.find(s => s.id === c.heroId && !s.role) : null, room = (hero && hero.room) || state.map; // as in sightFor
    const all = pinsOf(room);
    if (!all.some(p => p.shown)) return {};
    const known = knownSquares(room, sight);
    if (known === false) return {};
    const list = known ? MapPins.forPlayer({ pins: all, ...known }) : shownPins(all);
    return list.length ? { pins: { [room]: list } } : {};
  } catch (e) {
    if (!pinsLogged) { pinsLogged = true; console.error("Map pins could not be sorted for a screen: it is sent none. " + (e && e.message)); }
    return {};
  }
}
// The squares a player's screen knows of its room, for what is pinned or sketched there (pinsFor, drawingsFor):
// { seen, explored, grid }, the squares its viewers see now and its explored set. null: vision is not applied to that room.
// false: it is on but cannot be worked out, and the screen is to be sent nothing.
function knownSquares(room, sight) {
  if (!sight || !sight.at) return null;
  const [url, v, viewers, heroIds] = sight.at;
  if (url !== room || v.failed) return false;
  const kept = v.squares || (v.squares = new Map()); // the squares each viewer sees, as explore keeps them
  const seen = viewers.flatMap(viewer => {
    const key = JSON.stringify(viewer);
    if (!kept.has(key)) { if (kept.size >= 64) kept.clear(); kept.set(key, Exploration.squaresSeen({ engine: v.engine, grid: v.grid, viewer })); }
    return kept.get(key);
  });
  let known = ExplorationStore.table(explored, { map: url, heroIds, grid: v.grid }), now = seen;
  // the areas the DM hid or revealed by hand change what this screen is shown, and its pins and sketches follow: as its sight and its explored line do
  const areas = areasFor(url, v);
  if (areas) {
    if (!areas.hidden) return false; // they cannot be worked out: the room is drawn dark
    now = seen.filter(i => !areas.hidden.has(i)); known = Exploration.decode(exploredText(url, v, known), v.grid);
  }
  return { seen: now, explored: known, grid: v.grid };
}
// What a screen is told of the sketches: { drawings: { map url: [drawing] } }, by the rule of the pins above. The DM: every
// sketch of every map, whole. A player: for the room that screen is in only, the sketches marked shown, without that mark;
// where vision is applied, only those with a point (an end, a corner, a circle's centre, a label's place) on a square the
// screen knows (MapDrawings.forPlayer). Where vision is on but cannot be worked out, or the sketches cannot be sorted, none.
// A sketch that is not shown is never part of a player's answer in any form: no count, no id, no empty list.
let drawingsLogged = false;
function drawingsFor(c, sight) {
  if (!state.drawings) return {};
  try {
    if (c.dm) {
      const out = {};
      for (const url of Object.keys(state.drawings)) { const list = MapDrawings.forDM(drawingsOf(url)); if (list.length) out[url] = list; }
      return Object.keys(out).length ? { drawings: out } : {};
    }
    const hero = c.heroId ? state.sheets.find(s => s.id === c.heroId && !s.role) : null, room = (hero && hero.room) || state.map; // as in sightFor
    const all = drawingsOf(room);
    if (!all.some(d => d.shown)) return {};
    const known = knownSquares(room, sight);
    if (known === false) return {};
    const list = MapDrawings.forPlayer({ drawings: all, ...known }).map(({ shown, ...d }) => d);
    return list.length ? { drawings: { [room]: list } } : {};
  } catch (e) {
    if (!drawingsLogged) { drawingsLogged = true; console.error("Map sketches could not be sorted for a screen: it is sent none. " + (e && e.message)); }
    return {};
  }
}
// Only the selected hero's room; a companion uses its owning hero's sight.
function doorHero(c) {
  return c.heroId?state.sheets.find(h=>!h.role&&h.id===c.heroId)||null:null;
}
function doorContext(c, lights=false) {
  try {
    const hero=doorHero(c),url=hero?.room||state.map;
    if(!url)return null;
    const saved=resolvedMapConfig(url),authored=saved.configuration,config=typeof DarknessDoors==="undefined"?authored:DarknessDoors.effective(authored,state.darknessDoorState);
    if(saved.warnings.length||!(lights?config?.vision.lights.length:config?.vision.doors.length))return null;
    const room=catalog().maps.find(m=>m.url===url),cols=state.grid[url]||room?.cols||30;
    const g=placementGrid(room,cols);
    if(!g)return null;
    const grid=g.calibrated?{width:g.width,height:g.height,squareSizePx:g.squareSizePx,offsetXPx:g.offsetXPx,offsetYPx:g.offsetYPx}:{width:g.width,height:g.height,squaresAcross:cols};
    const tokens=state.tokens.filter(t=>t.map===url&&!t.hidden);
    const heroes=hero?[hero]:state.sheets.filter(h=>!h.role);
    const origins=heroes.flatMap(h=>{const t=tokens.find(t=>t.sheetId===h.id);return t?[{token:t,hero:h}]:[];});
    const owned=hero?.owner===c.name?tokens.filter(t=>t.sheetId===hero.id||companionOwner(t)===c.name&&companionHero(state.sheets.find(s=>s.id===t.sheetId))===hero):[];
    const enabled=state.visionEnabled?.[url]===true,v=enabled?carriedVision(url,mapVision(url)):null;
    if(enabled&&(!v||v.failed))return null;
    return {url,hero,config,authored,grid,owned,origins,v,enabled};
  }catch{return null;}
}
function doorVisible(ctx,d) {
  if(d.secret===true)return false;
  if(d.darknessOnly){
    if(typeof DarknessDoors==="undefined"||!ctx.enabled)return false;
    const point=DoorInteraction.midpoint(d);
    return DarknessDoors.revealed({enabled:ctx.enabled,vision:ctx.v,point,origins:ctx.origins.map(({token})=>({x:token.x,y:token.y})),hidden:inHiddenArea(areasFor(ctx.url,ctx.v),ctx.v,{...point,size:1})});
  }
  if(!ctx.enabled)return true;
  const point=DoorInteraction.midpoint(d),v=ctx.v;
  if(inHiddenArea(areasFor(ctx.url,v),v,{...point,size:1}))return false;
  return ctx.origins.some(({token,hero})=>{
    const level=v.engine.classify({position:{x:token.x,y:token.y},darkvisionFeet:darkvisionFeet(hero)},point);
    return level==="bright"||level==="dim";
  });
}
// Remembered squares can retain a marker, but never authorize an action.
function doorRemembered(ctx,d){
  if(!ctx.enabled||d.secret===true||d.darknessOnly===true)return false;
  try{
    const point=DoorInteraction.midpoint(d),v=ctx.v,g=v.grid;
    if(inHiddenArea(areasFor(ctx.url,v),v,{...point,size:1}))return false;
    const heroIds=ctx.hero?[ctx.hero.id]:state.sheets.filter(h=>!h.role).map(h=>h.id);
    const known=ExplorationStore.table(explored,{map:ctx.url,heroIds,grid:g});
    const size=g.squareSizePx??g.width/g.squaresAcross;
    const col=Math.floor((point.x*g.width-(g.offsetXPx??0))/size),row=Math.floor((point.y*g.height-(g.offsetYPx??0))/size);
    return col>=0&&row>=0&&col<known.cols&&row<known.rows&&Exploration.has(known,row*known.cols+col);
  }catch{return false;}
}
// A process-local secret makes room-specific handles opaque even if saved IDs
// are guessable. No saved IDs or list positions are sent to players.
const doorHandleKey=crypto.randomBytes(32);
function doorHandle(url,id) {
  return crypto.createHmac("sha256",doorHandleKey).update(JSON.stringify([url,id])).digest("hex").slice(0,32);
}
// A marker needs only a midpoint, state and an opaque handle.
function playerDoorsFor(c) {
  if(c.dm)return {};
  try {
    const ctx=doorContext(c);if(!ctx)return {};
    const doors=ctx.config.vision.doors.flatMap((d,i)=>{
      const visible=doorVisible(ctx,d);
      if(!visible&&!doorRemembered(ctx,d))return [];
      const token=visible&&!(typeof MANIFEST!=="undefined"&&MANIFEST&&MANIFEST.features.interactiveDoors!==true)&&ctx.owned.find(t=>DoorInteraction.inReach(d,t,ctx.grid)&&(typeof heightReach!=="function"||heightReach(t,ctx.url,[d.a,d.b]))); // doors switched off: seen, not worked
      return [{handle:doorHandle(ctx.url,ctx.config.doorIds[i]),...DoorInteraction.midpoint(d),state:d.state,...(d.darknessOnly?{outline:{a:d.a,b:d.b}}:{}),...(token?{tokenId:token.id}:{})}];
    });
    return doors.length?{playerDoors:{map:ctx.url,markers:doors}}:{};
  }catch{return {};}
}
// Compare only the public projection, so invisible changes (including a
// secret door) do not generate a marker event. No new state broadcast is needed.
// Saved fixtures use a separate handle namespace, never the authored ID.
function lightHandle(url,id){return doorHandle(url,"light:"+id);}
function lightVisible(ctx,l){
  if(!ctx.enabled)return true;
  const point=l.position,v=ctx.v;
  if(inHiddenArea(areasFor(ctx.url,v),v,{...point,size:1}))return false;
  return ctx.origins.some(({token,hero})=>{
    const level=v.engine.classify({position:{x:token.x,y:token.y},darkvisionFeet:darkvisionFeet(hero)},point);
    return level==="bright"||level==="dim";
  });
}
function lightReach(ctx,l,t){
  return DoorInteraction.inReach({a:l.position,b:l.position},t,ctx.grid)&&(typeof heightReach!=="function"||heightReach(t,ctx.url,[l.position])); // Phase 16C: height
}
function playerLightsFor(c){
  if(c.dm)return {};
  try{
    const ctx=doorContext(c,true);if(!ctx)return {};
    const off=new Set(RoomLightState.extinguished(state.roomLightState||{},ctx.url,ctx.config));
    const markers=ctx.config.vision.lights.flatMap((l,i)=>{
      if(!lightVisible(ctx,l))return [];
      const id=ctx.config.lightIds[i],token=ctx.owned.find(t=>lightReach(ctx,l,t));
      return [{handle:lightHandle(ctx.url,id),...l.position,lit:!off.has(id),...(token?{tokenId:token.id}:{})}];
    });
    return markers.length?{playerLights:{map:ctx.url,markers}}:{};
  }catch{return {};}
}
function playerLightAction(a,who){
  const c=clientsForDoor(a.connection,who);if(!c)return;
  const ctx=doorContext(c,true);
  if(!ctx||a.map!==ctx.url||typeof a.handle!=="string"||typeof a.lit!=="boolean")return;
  const i=ctx.config.lightIds.findIndex(id=>lightHandle(ctx.url,id)===a.handle),l=ctx.config.vision.lights[i];
  if(!l||!lightVisible(ctx,l))return;
  const token=ctx.owned.find(t=>t.id===a.tokenId);
  if(!token||!lightReach(ctx,l,token))return;
  const previous=state.roomLightState;
  const next=RoomLightState.change(previous||{},ctx.url,ctx.config,{map:ctx.url,mode:"set",ids:[ctx.config.lightIds[i]],lit:a.lit});
  state.roomLightState=next;
  try{save(true);}catch(e){state.roomLightState=previous;throw e;}
  dropVision(ctx.url);broadcastState();
}
// ----- things on a map (books, handouts, pictures, items) and NPCs: what a player's hero can use (engine/map-things.js) -----
// The campaign's content/map-things.json says where a pack's own things lie; the DM puts more down by hand. state.things
// { "<id>": { map, x, y, kind, ref, name } for one the DM put down, and for any: hidden?, holder? (a hero), gone? }.
const thingId = d => "c-" + crypto.createHash("sha256").update(JSON.stringify([d.map, d.kind, d.ref, d.col, d.row])).digest("hex").slice(0, 16);
function thingList() {
  const kept = state.things && typeof state.things === "object" ? state.things : {}, out = [], seen = new Set();
  for (const d of MapThings.load(CONTENT, m => console.warn("content/map-things.json: " + m)).things) {
    const room = catalog().maps.find(m => m.name === d.map), id = thingId(d);
    if (!room || seen.has(id)) continue;
    seen.add(id);
    let ref = d.ref, name = d.ref;
    if (d.kind === "book") {
      const b = typeof LIBRARY !== "undefined" && LIBRARY ? LIBRARY.books.find(x => x.id === d.ref.toLowerCase() || x.title.toLowerCase() === d.ref.toLowerCase()) : null;
      if (!b) continue;
      ref = b.id; name = b.title;
    } else if (d.kind !== "item") {
      ref = enc(d.ref);
      const f = grantFiles({ kind: d.kind, ref });
      if (!f) continue;
      name = f.name;
    }
    const cols = state.grid[room.url] || room.cols || 30, g = placementGrid(room, cols);
    if (!g) continue;
    const size = g.calibrated ? g.squareSizePx : g.width / cols;
    const x = ((g.calibrated ? g.offsetXPx : 0) + (d.col - 0.5) * size) / g.width, y = ((g.calibrated ? g.offsetYPx : 0) + (d.row - 0.5) * size) / g.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) continue;
    const own = Object.hasOwn(kept, id) ? kept[id] : {};
    out.push({ id, map: room.url, x, y, kind: d.kind, ref, name, ...(d.find ? { find: d.find } : {}), ...(d.party ? { party: true } : {}), ...(d.reveal ? { reveal: d.reveal, at: d.at, opens: d.opens } : {}), hidden: own.hidden ?? !!d.hidden, ...(own.holder ? { holder: own.holder } : {}), ...(own.gone ? { gone: true } : {}) });
  }
  for (const t of out) { const at = (kept[t.id] || {}).at; if (Array.isArray(at)) [t.x, t.y] = at; }
  for (const [id, t] of Object.entries(kept)) if (t && !seen.has(id) && MapThings.KINDS.includes(t.kind) && typeof t.map === "string") out.push({ ...t, id, hidden: !!t.hidden });
  // a holder that is no longer a hero of the game holds nothing: the thing lies there again
  return out.filter(t => !t.gone).map(t => t.holder && !state.sheets.some(s => s.id === t.holder && !s.role) ? { ...t, holder: undefined } : t);
}
function thingSet(id, change) {
  const all = { ...(state.things || {}) }, next = { ...(all[id] || {}), ...change };
  for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
  all[id] = next;
  state.things = all;
}
// a book the Library only knows the place of cannot be reached yet
const thingReachable = t => !t.hidden && !t.holder && !(t.kind === "book" && typeof libraryFound === "function" && libraryFound().some(e => e.id === t.ref && e.located));
function thingGrid(url) {
  const room = catalog().maps.find(m => m.url === url), cols = state.grid[url] || room?.cols || 30, g = placementGrid(room, cols);
  if (!g) return null;
  return g.calibrated ? { width: g.width, height: g.height, squareSizePx: g.squareSizePx, offsetXPx: g.offsetXPx, offsetYPx: g.offsetYPx } : { width: g.width, height: g.height, squaresAcross: cols };
}
// where a player's screen stands: its hero's map, grid, sight and own token there (as for doors and lights)
function thingContext(c) {
  try {
    const hero = doorHero(c), url = hero?.room || state.map;
    const grid = hero && url && thingGrid(url);
    if (!grid) return null;
    const here = state.tokens.filter(t => t.map === url && !t.hidden && t.sheetId === hero.id);
    const enabled = state.visionEnabled?.[url] === true, v = enabled ? carriedVision(url, mapVision(url)) : null;
    if (enabled && (!v || v.failed)) return null;
    return { url, hero, grid, enabled, v, origins: here.map(token => ({ token, hero })), owned: hero.owner === c.name ? here : [] };
  } catch { return null; }
}
const thingSeen = (ctx, t) => lightVisible(ctx, { position: { x: t.x, y: t.y } });
const thingNear = (ctx, t, token) => lightReach(ctx, { position: { x: t.x, y: t.y } }, token);
const thingHandle = t => doorHandle(t.map, "thing:" + t.id);
// What a player's screen is told: a marker for each thing its hero sees, with its name (read from afar too, so nobody walks
// past it); tokenId only when the hero stands next to it and may open it. With them, the ways out of the map (playerExits).
function playerThingsFor(c) {
  if (c.dm) return {};
  try {
    const ctx = thingContext(c);
    if (!ctx) return {};
    const markers = thingList().filter(t => t.map === ctx.url && thingReachable(t) && thingSeen(ctx, t)).map(t => {
      const token = ctx.owned.find(o => thingNear(ctx, t, o));
      return { handle: thingHandle(t), x: t.x, y: t.y, kind: t.kind, name: t.name, ...(token ? { tokenId: token.id } : {}) };
    });
    const exits = typeof playerExitsFor === "function" ? playerExitsFor(ctx) : [];
    return { ...(markers.length ? { playerThings: { map: ctx.url, markers } } : {}), ...(exits.length ? { playerExits: { map: ctx.url, exits } } : {}) };
  } catch (e) { console.error("things on the map: " + e.message); return {}; }
}
// the thing a player's request is about, only while it may have it
function thingAsked(a, who) {
  const c = clientsForDoor(a.connection, who), ctx = c && thingContext(c);
  if (!ctx || a.map !== ctx.url || typeof a.handle !== "string") return null;
  const t = thingList().find(t => t.map === ctx.url && thingHandle(t) === a.handle);
  const token = ctx.owned.find(o => o.id === a.tokenId);
  return t && token && thingReachable(t) && thingSeen(ctx, t) && thingNear(ctx, t, token) ? { ctx, t } : null;
}
// The pictures of a thing being looked at have an address made for that hero and thing, good only while the hero stands there.
const thingKey = crypto.randomBytes(32);
const thingToken = (sheetId, id) => crypto.createHmac("sha256", thingKey).update(sheetId + "\n" + id).digest("hex").slice(0, 48);
function thingFiles(t) {
  if (t.kind === "item") {
    const card = typeof ROOM_MATERIALS !== "undefined" && ROOM_MATERIALS && ROOM_MATERIALS.cards ? ROOM_MATERIALS.cards.get(t.ref.toLowerCase()) : null;
    return { words: card?.text || "", pictures: card?.art ? [enc(card.art)] : [] };
  }
  const f = grantFiles({ kind: t.kind, ref: t.ref });
  if (!f) return null;
  let words = "";
  if (f.text) try { words = fs.readFileSync(safeJoin(CONTENT, f.text.slice(9).split("/").map(decodeURIComponent).join("/")), "utf8").replace(/\r\n?/g, "\n").replace(/^---\n[\s\S]*?\n---\n/, "").replace(/!\[\[[^\]]*\]\]/g, "").slice(0, 200000); } catch {}
  return { words, pictures: [...(f.cover ? [f.cover] : []), ...(f.pictures || [])] };
}
function thingLook(a, who) {
  const found = thingAsked(a, who), files = found && thingFiles(found.t);
  if (!files) return { message: "You cannot reach that now." };
  const { t, ctx } = found, token = thingToken(ctx.hero.id, t.id);
  return { thing: { name: t.name, kind: t.kind, text: files.words, pictures: files.pictures.map((u, i) => "/granted/" + token + "/t" + i + path.extname(u).toLowerCase()) } };
}
// GET /granted/<token>/t<n>.<ext>: a picture of a thing some hero stands next to
function thingPicture(token, index) {
  for (const t of thingList()) for (const sh of state.sheets) {
    if (sh.role || thingToken(sh.id, t.id) !== token) continue;
    const at = state.tokens.find(o => o.sheetId === sh.id && o.map === t.map && !o.hidden), grid = at && thingGrid(t.map);
    if (!thingReachable(t) || !grid || !DoorInteraction.inReach({ a: t, b: t }, at, grid)) return null;
    return (thingFiles(t)?.pictures || [])[index] || null;
  }
  return null;
}
const thingTool = (action, party) => PartyLedger.act(action, { dm: true, party, sheets: state.sheets, events: AREA_EVENTS, id: () => crypto.randomUUID(), ...PARTY_TOOLS });
function thingKeep(out) {
  if (out.party) state.party = out.party; else delete state.party;
  for (const next of out.sheets) state.sheets = state.sheets.map(s => s.id === next.id ? next : s);
}
// a hero gets a thing: an item goes to what the hero carries, a book, handout or picture to what the hero was given
function thingGiveTo(t, sh) {
  if (t.kind === "item") {
    const added = thingTool({ type: "partyLoot", op: "add", name: t.ref, qty: 1 }, state.party);
    thingKeep(thingTool({ type: "partyTake", id: added.party.items[added.party.items.length - 1].id, sheetId: sh.id }, added.party));
  } else {
    const list = grantsList();
    if (!list.some(g => (g.sheetId === sh.id || g.sheetId === "*") && g.kind === t.kind && g.ref === t.ref)) {
      if (list.length >= 300) return false;
      state.grants = [...list, { id: crypto.randomUUID(), token: crypto.randomBytes(24).toString("hex"), sheetId: sh.id, kind: t.kind, ref: t.ref, name: t.name, at: Date.now() }];
    }
  }
  thingSet(t.id, { holder: sh.id });
  return true;
}
// back on the map: the holder no longer has it
function thingPutBack(t) {
  const sh = state.sheets.find(s => s.id === t.holder);
  if (t.kind !== "item") {
    const list = grantsList().filter(g => !(g.sheetId === t.holder && g.kind === t.kind && g.ref === t.ref));
    if (list.length) state.grants = list; else delete state.grants;
  } else if (sh) {
    const row = PartyLedger.gear(sh).find(g => String(g.name).toLowerCase() === t.ref.toLowerCase());
    if (row) {
      thingKeep(thingTool({ type: "partyPut", sheetId: sh.id, index: row.index, key: row.key, qty: 1 }, state.party));
      const listed = state.party.items.find(x => String(x.name).toLowerCase() === t.ref.toLowerCase());
      if (listed) {
        const less = thingTool(listed.qty > 1 ? { type: "partyLoot", op: "edit", id: listed.id, qty: listed.qty - 1 } : { type: "partyLoot", op: "remove", id: listed.id }, state.party);
        thingKeep(less);
      }
    }
  }
  thingSet(t.id, { holder: undefined });
}
function thingTake(a, who) {
  const found = thingAsked(a, who);
  if (!found) return { message: "You cannot reach that now." };
  const { t, ctx } = found;
  if (!thingGiveTo(t, ctx.hero)) return { message: "Too much has been given out already." };
  chat({ sys: true, text: `${ctx.hero.name} takes ${t.name}.` });
  save(); broadcastState();
  openFor(ctx.hero, t);
  return { message: `${t.name} is yours. It is in your Items.` };
}
// ----- NPCs -----
function isNpcToken(t) {
  const sh = t.sheetId && state.sheets.find(s => s.id === t.sheetId);
  return sh ? sh.role === "npc" && !companionHero(sh) : t.kind === "npc";
}
// the languages a hero speaks: a built hero's own, and any of those asked about that its sheet writes on a languages line
function heroLanguages(sh, asked) {
  let out = [];
  if (sh.build) try { out = require("./engine/derive-sheet.js").deriveSheet(sh.build, deriveCatalogs()).languages || []; } catch {}
  const written = [sh.features, sh.notes].filter(x => typeof x === "string").join("\n").split("\n").filter(l => /languages?\b/i.test(l)).join(" ").toLowerCase();
  return [...out, ...asked.filter(l => written.includes(l.toLowerCase()))];
}
const storyEvent = id => (typeof AREA_EVENTS !== "undefined" && AREA_EVENTS ? AREA_EVENTS.areas.flatMap(x => x.events).find(e => e.id === id && e.readAloud) : null) || null;
const keptPictures = list => (list || []).map(enc).filter(u => campaignPicture(u));
const happened = id => (state.npcHeard || []).includes(id) || (state.areaEvents?.status || {})[id] === "resolved";
// gives a story or a spoken line to heroes who do not have it: it opens on their screens and stays in their Journal
function tellGrant(kind, ref, heroes) {
  const files = grantFiles({ kind, ref }); if (!files) return false;
  let list = grantsList(); const fresh = heroes.filter(sh => !list.some(g => g.sheetId === sh.id && g.kind === kind && g.ref === ref));
  // no more than 300 are kept: the oldest spoken lines that were already read make room, so the story's own cards are never
  // refused late in a long game for the answers and finds that came before
  const over = list.length + fresh.length - 300;
  if (over > 0) {
    const spare = new Set(list.filter(g => g.kind === "said" && g.read).sort((a, b) => (a.at || 0) - (b.at || 0)).slice(0, over));
    if (spare.size < over) return false;
    list = list.filter(g => !spare.has(g));
  }
  state.grants = [...list, ...fresh.map(sh => ({ id: crypto.randomUUID(), token: crypto.randomBytes(24).toString("hex"), sheetId: sh.id, kind, ref, name: files.name, at: Date.now() }))];
  return true;
}
const granted = (hero, kind, ref) => (grantsList().find(g => g.sheetId === hero.id && g.kind === kind && g.ref === ref) || {}).id;
// a player opens a pinned note they can see on their hero's map: it is kept for them, once, with its pictures
function pinRead(a, who) {
  const c = clientsForDoor(a.connection, who), ctx = c && thingContext(c);
  const pin = ctx && ((viewFor(c).pins || {})[ctx.url] || []).find(p => p.id === a.id);
  if (!pin || !pin.note) return { message: "You cannot read that now." };
  const ref = String(pin.title).replace(/\n/g, " ") + "\n" + pin.note;
  if (!tellGrant("pin", ref, [ctx.hero])) return { message: "That could not be opened." };
  save(); broadcastState();
  return { open: granted(ctx.hero, "pin", ref) };
}
// ----- the story that plays by itself (content/map-things.json "story") -----
// finale controls stay off the DM's screen until the DM shows them
const finaleList = () => (typeof CONTENT === "undefined" ? { pins: [], tokens: [] } : MapThings.load(CONTENT).finale);
const finaleHides = (kind, name, unseen) => !state.finale && unseen && finaleList()[kind].includes(name);
const finaleHere = () => Object.values(state.pins || {}).some(list => list.some(p => p.shown !== true && finaleList().pins.includes(p.title)));
const storySteps = () => (typeof CONTENT === "undefined" ? [] : MapThings.load(CONTENT).story);
const roomHeroes = url => state.sheets.filter(sh => !sh.role && state.tokens.some(t => t.sheetId === sh.id && t.map === url));
const mapUrlOf = name => (catalog().maps.find(m => m.name === name) || {}).url || "";
// what a step gives a hero: the pinned note it names, or its event's read-aloud
function storyRef(step) {
  if (step.ask) return ["said", (step.npc || "") + "\n" + step.ask];
  if (step.pin) {
    const pin = ((state.pins || {})[mapUrlOf(step.map)] || []).find(p => p.title === step.pin);
    return pin && pin.note ? ["pin", pin.title + "\n" + pin.note] : null;
  }
  return storyEvent(step.event) ? ["story", (step.npc || "") + "|" + step.event] : null;
}
function markHappened(event) {
  state.npcHeard = [...new Set([...(state.npcHeard || []), event])].slice(-200);
  if (typeof AREA_EVENTS !== "undefined" && AREA_EVENTS && AREA_EVENTS.areas.some(a => a.events.some(e => e.id === event)))
    state.areaEvents = { status: { ...((state.areaEvents || {}).status || {}), [event]: "resolved" } };
}
const atScreen = heroes => heroes.filter(sh => [...clients].some(c => !c.dm && c.name === sh.owner));
function playStep(step, heroes) {
  const what = storyRef(step); if (!what) return false;
  if (!tellGrant(what[0], what[1], heroes)) return false;
  markHappened(step.event);
  delete state.storyAsked;
  state.storyAt = step.id;
  for (const id of step.quests) state.party = PartyLedger.tell(state.party, id);
  chat({ sys: true, secret: true, text: `🔒 Story: ${grantFiles({ kind: what[0], ref: what[1] }).name}.` });
  return true;
}
function storyRun() {
  if (state.autoStory === false) return false;
  const steps = storySteps(); if (!steps.length) return false;
  let changed = false;
  for (const step of steps) {
    if (happened(step.event)) {
      // a hero who joined late gets what the others were told
      const what = !step.ask && storyRef(step); if (!what || !(state.npcHeard || []).includes(step.event)) continue;
      const late = state.sheets.filter(sh => !sh.role && state.tokens.some(t => t.sheetId === sh.id) && !grantsList().some(g => g.sheetId === sh.id && g.kind === what[0] && g.ref === what[1]));
      if (late.length && tellGrant(what[0], what[1], late)) changed = true;
      continue;
    }
    const before = step.after && steps.find(s => s.id === step.after);
    if (step.talk || (step.after && !(before && happened(before.event)))) continue;
    if (step.ask) {
      if (state.storyAsked === step.id) continue;
      const npc = state.tokens.find(t => t.name === step.npc && !t.hidden && isNpcToken(t));
      const here = npc ? roomHeroes(npc.map) : [], playing = atScreen(here), read = new Set((state.storyRead || {})[before.event] || []);
      if (!playing.length || !playing.every(sh => read.has(sh.id)) || !tellGrant(...storyRef(step), here)) continue;
      state.storyAsked = state.storyAt = step.id; changed = true;
      chat({ sys: true, secret: true, text: `🔒 ${step.npc} asks for questions. Answer them, then press "Questions are done".` });
      break;
    }
    let heroes = [];
    if (!before || (step.map && !step.npc)) heroes = roomHeroes(mapUrlOf(step.map));
    else {
      const npc = state.tokens.find(t => t.name === step.npc && !t.hidden && isNpcToken(t));
      if (!npc) continue;
      const here = roomHeroes(npc.map), read = new Set((state.storyRead || {})[before.event] || []);
      const cols = state.grid[npc.map] || (catalog().maps.find(m => m.url === npc.map) || {}).cols || 30;
      const near = here.some(sh => state.tokens.some(t => t.sheetId === sh.id && t.map === npc.map && Math.max(Math.abs(t.x - npc.x), Math.abs(t.y - npc.y)) * cols <= 1.6));
      const playing = atScreen(here);
      // walking up to the NPC brings on a step only after a pinned note: one story is read before the next
      if ((near && before.pin) || (playing.length && playing.every(sh => read.has(sh.id)))) heroes = here;
    }
    if (heroes.length && playStep(step, heroes)) { changed = true; break; } // one step at a time: each is read before the next
  }
  if (changed) save();
  return changed;
}
// a player closed something told to them: what comes next waits for this
function storyReadBy(a, who) {
  const c = clientsForDoor(a.connection, who), hero = c && doorHero(c);
  const g = hero && grantsList().find(g => g.id === a.id && g.sheetId === hero.id && (g.kind === "story" || g.kind === "pin" || g.kind === "said"));
  if (!g) return;
  const step = g.kind === "pin" && storySteps().find(s => { const what = storyRef(s); return what && what[0] === g.kind && what[1] === g.ref; });
  const event = g.kind === "story" ? g.ref.split("|")[1] : step && step.event;
  g.read = true;
  if (!event) return;
  const read = state.storyRead = state.storyRead || {};
  read[event] = [...new Set([...(read[event] || []), hero.id])];
}
// what a door the story keeps shut still waits for, or "" when players may open it
function storyLocked(map, at) {
  if (state.autoStory === false || !at) return "";
  for (const s of storySteps()) {
    if (!s.lock || mapUrlOf(s.lock.map) !== map || Math.hypot(s.lock.door[0] - at[0], s.lock.door[1] - at[1]) >= 0.03) continue;
    const here = atScreen(roomHeroes(map)), read = state.storyRead || {};
    const left = s.lock.needs.find(n => !happened(n.event) || grantsList().some(g => g.kind === "story" && g.ref.endsWith("|" + n.event) && here.some(sh => sh.id === g.sheetId) && !(read[n.event] || []).includes(g.sheetId)));
    if (left) return "The doors will not open yet. " + left.say;
  }
  return "";
}
// a door the story kept shut opens by itself once everything it needs has happened and been read; once, so the DM can close it
function storyDoors() {
  if (state.autoStory === false) return;
  for (const s of storySteps()) {
    if (!s.lock || (state.storyOpened || []).includes(s.id)) continue;
    const url = mapUrlOf(s.lock.map); if (!url || storyLocked(url, s.lock.door)) continue;
    state.storyOpened = [...(state.storyOpened || []), s.id];
    openMapDoor(url, s.lock.door);
  }
}
function openMapDoor(url, at) {
  const config = resolvedMapConfig(url).configuration, doors = (config && config.vision && config.vision.doors) || [];
  const near = d => Math.hypot((d.a.x + d.b.x) / 2 - at[0], (d.a.y + d.b.y) / 2 - at[1]) < 0.03;
  if (!doors.some(d => near(d) && d.state !== "open")) return;
  const next = { ...config, vision: { ...config.vision, doors: doors.map(d => near(d) ? { ...d, state: "open", locked: false } : d) } };
  try {
    const before = mapGridText(url);
    writeMapConfiguration(url, checkedMapSave(url, next));
    mapConfigChanged(url, before, false);
    broadcastCatalog(); broadcast({ type: "mapConfiguration" }, true);
    chat({ sys: true, text: "The doors swing open.", fight: true, at: url });
  } catch (e) { console.error("story door: " + e.message); }
}
// the same for a player's press on a door
function storyDoorWaits(a, who) {
  if (a.state !== "open") return "";
  const c = storySteps().some(s => s.lock) && clientsForDoor(a.connection, who), ctx = c && doorContext(c);
  const i = ctx ? ctx.config.doorIds.findIndex(id => doorHandle(ctx.url, id) === a.handle) : -1;
  if (i < 0) return "";
  const m = DoorInteraction.midpoint(ctx.config.vision.doors[i]);
  return storyLocked(ctx.url, [m.x, m.y]);
}
const storyNow = () => { if (state.ending && state.ending.next) return state.ending.next; if (state.night && state.night.now && typeof nightOn === "function" && nightOn() && noDM()) return state.night.now; const s = storySteps().find(s => s.id === state.storyAt); return !s ? "" : (s.ask && happened(s.event) ? s.doneNow : s.now) || ""; };
// ----- the ending that plays by itself with no DM (content/map-things.json "ending") -----
// Steps in order; each waits for what it needs (things the heroes hold, a creature beaten, everybody in the room, a player's
// choice on the NPC's card) and then tells what happens and what to do next. state.ending { done: [step id], next: words }.
const endingData = () => (typeof CONTENT === "undefined" || typeof MapThings !== "object" || state.autoStory === false ? null : MapThings.load(CONTENT).ending);
const playingHeroes = () => atScreen(state.sheets.filter(sh => !sh.role && state.tokens.some(t => t.sheetId === sh.id)));
function heldByParty(name) {
  const key = GoalRules.nameKey(name);
  return ((state.party && state.party.items) || []).some(x => x.shown && GoalRules.nameKey(x.name) === key) ||
    state.sheets.some(sh => !sh.role && PartyLedger.gear(sh).some(g => GoalRules.nameKey(g.name) === key));
}
function beaten(name) {
  const all = state.tokens.filter(t => isFoeToken(t) && GoalRules.creatureKey(t.name) === GoalRules.creatureKey(name));
  return all.length > 0 && !all.some(standing);
}
const endingHas = step => step.items.every(heldByParty) && (!step.defeated || beaten(step.defeated));
function endingGathered(end) {
  const url = mapUrlOf(end.map), heroes = playingHeroes();
  return heroes.length > 0 && heroes.every(sh => state.tokens.some(t => t.sheetId === sh.id && t.map === url));
}
// the next step that may happen now: an optional one that is not ready is passed over, any other one is waited for
function endingStep(end) {
  const done = (state.ending || {}).done || [], at = end.steps.reduce((n, s, i) => (done.includes(s.id) ? i + 1 : n), 0);
  for (const step of end.steps.slice(at)) {
    if (endingHas(step)) return step;
    if (!step.optional) return null;
  }
  return null;
}
// ----- milestone levels (engine/milestone-levels.js): what the campaign's own data counts as a milestone gives every hero a
// level, once. With no DM at work (no DM screen, or one that sits quiet) the level is given by itself; a DM at work is told
// and gives it (or has switched on "Milestone levels by themselves"). Each hero's own player takes the level on the level-up screen.
function milestoneRun() {
  if (typeof CONTENT === "undefined" || typeof MapThings !== "object" || !clients.size) return false;
  const Milestones = require("./engine/milestone-levels.js"), things = MapThings.load(CONTENT), all = Milestones.list(things);
  if (!all.length) return false;
  const reached = Milestones.due(all, state.milestones, { held: heldByParty, beaten, stepDone: id => ((state.ending || {}).done || []).includes(id) });
  // A game saved before milestone levels were kept (or one just begun) has no record: what the party reached before now is
  // written down as given and nothing is paid for it, so an old save never hands out several levels at once.
  if (!state.milestones || typeof state.milestones !== "object" || Array.isArray(state.milestones)) { state.milestones = { done: reached.map(m => m.id) }; return true; }
  if (!reached.length) return false;
  // given by itself with no DM at work: no DM screen at the table, or one open that has sat quiet for the idle time. A DM who
  // is at work is told and gives the level by hand, unless the DM switched it on. Either way it is written down once.
  const quiet = typeof noDM === "function" ? noDM() : ![...clients].some(c => c.dm);
  const record = Milestones.clean(state.milestones), given = quiet || record.auto === true;
  for (const m of reached) {
    record.done.push(m.id);
    if (!given) { chat({ sys: true, secret: true, text: `🔒 Milestone reached: ${Milestones.words(m)}. Give the level with "+1 level to all", or tick "Milestone levels by themselves".` }); continue; }
    const got = Milestones.award(state.sheets);
    chat({ sys: true, text: `⭐ ${Milestones.words(m)}! ${got.length ? "Every hero gains a level. Press Level up! on your hero and choose what it gets." : "Your heroes are already as strong as they can be."}` });
    chat({ sys: true, secret: true, text: `🔒 Milestone level given by itself: ${Milestones.words(m)} (${got.map(sh => sh.name).join(", ") || "nobody"}).` });
  }
  state.milestones = record;
  return true;
}
function endingRun() {
  const end = noDM() && endingData();
  if (!end || !playingHeroes().length) return false;
  const step = endingStep(end);
  if (!step || step.press || (step.here && (!endingGathered(end) || state.init[mapUrlOf(end.map)]))) return false;
  endingPlay(end, step);
  return true;
}
// What a step of the ending tells (its story cards and its spoken line) is read before what the step brings on: a fight it
// starts waits until every hero at a screen has closed those cards, or AUTO.cards have passed, so the cards never queue behind
// "Roll Initiative"; and the ending's last question waits for each hero's own cards (no longer than any unanswered question).
const cardsUnread = (ids, sheetId) => grantsList().some(g => ids.includes(g.id) && !g.read && (sheetId ? g.sheetId === sheetId : !!screenOf(g.sheetId)));
// the table's clock: a held fight starts, and cards nobody closed stop holding the question. true when something changed
function endingHeld() {
  const e = state.ending, c = e && e.cards;
  if (!c) return false;
  if (c.summon && !(Date.now() - c.at < AUTO.cards && cardsUnread(c.ids))) {
    delete c.summon;
    const end = endingData(); if (end) endingSummon(end);
    return true;
  }
  if (!c.summon && Date.now() - c.at >= AUTO.answer) { delete e.cards; return true; }
  return false;
}
function endingPlay(end, step) {
  const heroes = state.sheets.filter(sh => !sh.role), url = mapUrlOf(end.map), had = new Set(grantsList().map(g => g.id));
  for (const id of step.events) { if (storyEvent(id)) tellGrant("story", end.npc + "|" + id, heroes); markHappened(id); }
  if (step.tell) { tellGrant("said", end.npc + "\n" + step.tell, heroes); chat({ sys: true, text: `💬 ${end.npc}: "${step.tell}"` }); }
  if (step.pin && url && !pinsOf(url).some(p => p.title === step.pin.title)) try {
    state.pins = { ...(state.pins || {}), [url]: MapPins.add(pinsOf(url), { id: crypto.randomUUID(), ...step.pin, shown: true }) };
  } catch (e) { console.error("the ending's note: " + e.message); }
  if (step.becomes) for (const t of state.tokens.filter(t => t.map === url && t.name === end.boss)) {
    Object.assign(t, { name: step.becomes.name, url: enc(step.becomes.art), kind: "npc", conds: [] });
    delete t.stat; delete t.hp; delete t.hpMax;
  }
  const ids = grantsList().filter(g => !had.has(g.id)).map(g => g.id);
  state.ending = { done: [...((state.ending || {}).done || []), step.id], next: step.next, ...(ids.length ? { cards: { at: Date.now(), ids, ...(step.summon ? { summon: true } : {}) } } : {}) };
  fightSay(step.next);
  if (step.summon && !(ids.length && cardsUnread(ids))) { if (state.ending.cards) delete state.ending.cards.summon; endingSummon(end); }
}
// the boss steps out in the middle of the room; heroes standing there are moved back first, and the fight starts
function endingSummon(end) {
  const url = mapUrlOf(end.map), [x, y] = end.spot;
  if (!url || !end.boss) return;
  let boss = state.tokens.find(t => t.map === url && t.name === end.boss && isFoeToken(t));
  if (!boss) {
    const m = catalog().monsters.find(m => m.name === end.boss);
    state.tokens.push(boss = { id: crypto.randomUUID(), url: (m && m.token) || "/minion.svg", name: end.boss, kind: "villain", owner: "DM", map: url, x, y, size: (m && m.size) || 2, hidden: true, conds: [] });
  }
  Object.assign(boss, { x, y, hidden: false });
  const grid = fightGrid(url), spots = [...end.stand];
  for (const t of state.tokens.filter(t => t.map === url && heroSheetOf(t))) if (EncounterPlay.feet(boss, t, grid) <= 5 && spots.length) [t.x, t.y] = spots.shift();
  state.finale = true; // a DM who sits down now has the finale's controls
  if (state.calm) delete state.calm[url];
  if (state.autoFight !== false && !state.init[url]) startFight(url, [boss], `${end.boss} stands in the middle of the room.`);
}
// every hero fell to the boss: it waits, unseen and whole again, until the players choose to try once more
function endingRetreat(foes) {
  const end = endingData(), boss = end && foes.find(t => t.name === end.boss);
  const step = boss && end.steps.find(s => s.summon);
  if (!step || !((state.ending || {}).done || []).includes(step.id)) return;
  boss.hidden = true;
  state.ending = { done: state.ending.done.filter(id => id !== step.id), next: step.again || step.next };
  fightSay(state.ending.next);
}
// the last question of a finished ending: each hero's own, with a button for each answer. null when there is none to ask.
function endingFarewell() {
  const end = endingData(), done = (state.ending || {}).done || [];
  return (end && end.steps.find(s => s.farewell && done.includes(s.id)) || {}).farewell || null;
}
function farewellAnswer(a, who) {
  const c = clientsForDoor(a.connection, who), sh = c && doorHero(c), ask = noDM() && endingFarewell();
  const choice = ask && ask.choices.find(x => x.key === a.key);
  if (!sh || !choice || (state.ending.chose || {})[sh.id]) return { message: "That moment has passed." };
  state.ending.chose = { ...state.ending.chose, [sh.id]: choice.key };
  const line = choice.line.split("{name}").join(sh.name);
  fightSay(line);
  if (ask.closing && playingHeroes().every(h => state.ending.chose[h.id])) { state.ending.next = ask.closing; fightSay(ask.closing); }
  return { message: line };
}
// what the ending's NPC offers on the card: the choice that is waiting, and what to do now
function endingChoices(name) {
  const end = noDM() && endingData();
  if (!end || end.npc !== name) return [];
  const step = endingStep(end), out = [];
  if (step && step.press) out.push({ key: "story:ending", label: step.press, story: { ending: step.id } });
  if (state.ending && state.ending.next) out.push({ key: "story:ending-next", label: "What do we do now?", story: { ending: "" } });
  return out;
}
function endingAsked(id, name) {
  const end = endingData(), step = id && end && endingStep(end);
  if (!id) return { message: state.ending.next };
  if (!step || step.id !== id || !step.press) return { message: "That moment has passed." };
  if (!endingGathered(end)) return { message: "Wait for everyone. All the heroes must be here first." };
  if (state.init[mapUrlOf(end.map)]) return { message: "Finish the fight first." };
  chat({ sys: true, text: `${name} chooses: ${step.press}` });
  endingPlay(end, step);
  save(); broadcastState();
  return { message: step.next };
}
// who the story waits for: the NPC of the next step heroes bring on by talking
const storyTarget = () => state.autoStory === false ? "" : (storySteps().find(s => (s.talk || s.ask) && !happened(s.event)) || {}).npc || "";
// what the DM is told while the NPC takes questions
function storyAsking() {
  const s = storySteps().find(s => s.id === state.storyAsked && s.ask && !happened(s.event));
  return s ? { id: s.id, npc: s.npc || "", guide: s.guide, answers: s.answers } : null;
}
function npcAsked(a, who) {
  const c = clientsForDoor(a.connection, who), ctx = c && thingContext(c);
  if (!ctx) return null;
  const npc = state.tokens.find(t => t.id === a.npcId && t.map === ctx.url && !t.hidden && !t.hostile && isNpcToken(t));
  if (!npc || sightFor(c)?.unseen.has(npc.id)) return null;
  // next to it: within 5 ft of the near edge of its square, however large it is
  const token = ctx.owned.find(o => DoorInteraction.distance({ a: npc, b: npc }, o, ctx.grid) - (npc.size - 1) * 2.5 <= 5 + 1e-8
    && (typeof heightReach !== "function" || heightReach(o, ctx.url, [{ x: npc.x, y: npc.y }])));
  const known = MapThings.load(CONTENT).npcs.get(String(npc.name).toLowerCase()) || { languages: [], skills: [], animal: false };
  const options = token ? MapThings.options({ skills: ctx.hero.skills, spells: ctx.hero.spells, languages: heroLanguages(ctx.hero, known.languages) }, known) : [];
  const tried = state.tried || [];
  // with no DM a question that was answered in words is not offered again (state.askedOf: "<npc>|<question>")
  const askedOf = noDM() ? state.askedOf || [] : [];
  const told = token ? MapThings.story(known, happened).filter(c => (!c.event || storyEvent(c.event)) && !(c.once && tried.includes(ctx.hero.id + "|" + npc.name + "|" + c.key)) && !askedOf.includes(npc.name + "|" + c.key)) : [];
  // what the story waits for is first and stands out
  const needed = storySteps().flatMap(s => [s.talk ? s.event : "", ...((s.lock || {}).needs || []).map(n => n.event)]).find(id => id && !happened(id) && told.some(c => c.event === id));
  const stories = told.map(c => ({ key: "story:" + c.key, label: c.label, story: c, ...(needed && c.event === needed ? { next: true } : {}) })).sort((a, b) => !!b.next - !!a.next);
  const asking = token && storySteps().find(s => s.id === state.storyAsked && s.npc === npc.name);
  if (asking && typeof waits !== "undefined") waits.delete("asked:" + asking.id);
  if (asking) asking.answers.filter(x => x.say).map((x, i) => ({ ...x, i })).filter(x => !askedOf.includes(npc.name + "|" + x.q)).forEach(({ i, ...x }) => stories.unshift({ key: "story:ask-" + i, label: x.q, story: { key: "ask-" + i, label: x.q, tell: x.say, public: true } }));
  // the choice that moves the story on while questions are taken: marked "ready", so the card always shows it up front
  if (asking) stories.push({ key: "story:no-more", label: "I'm ready to go", ready: true, story: { key: "no-more", label: "I'm ready to go", tell: asking.doneNow || "Then let us go on.", marks: asking.event } });
  const ending = token ? endingChoices(npc.name).map((c, i) => ({ ...c, ...(c.story.ending ? { next: true } : {}) })) : [];
  // somebody the story is told through, or whom the campaign protects, is a friend: the card keeps Attack out of the way
  const friendly = !!known.protected || stories.length > 0 || ending.length > 0 || storySteps().some(s => s.npc === npc.name);
  return { ctx, npc, token, known, friendly, options: [...ending, ...stories, ...(told.length ? options.filter(o => o.key !== "talk") : options)] };
}
const protectedNpc = t => !!t && typeof CONTENT !== "undefined" && (MapThings.load(CONTENT).npcs.get(String(t.name).toLowerCase()) || {}).protected === true;
const ALIGNMENTS = ["good", "neutral", "evil"];
function attackPenalty(hero, name) {
  const lost = Math.floor(Math.max(0, hero.hp || 0) / 2), before = (state.alignment || {})[hero.id] || "good";
  const after = ALIGNMENTS[Math.min(ALIGNMENTS.indexOf(before) + 1, ALIGNMENTS.length - 1)];
  hero.hp = (hero.hp || 0) - lost;
  (state.alignment = state.alignment || {})[hero.id] = after;
  state.penalties = [...(state.penalties || []), { id: crypto.randomUUID(), sheetId: hero.id, hero: hero.name, npc: name, lost, before, after }].slice(-10);
  chat({ sys: true, secret: true, text: `🔒 ${hero.name} attacked ${name}: ${name} is unharmed. ${hero.name} lost ${lost} hit points and turns from ${before} to ${after}. Undo is on your screen.` });
  save(); broadcastState();
  return { message: "A cold light throws you back. You feel weaker." };
}
function npcCard(a, who) {
  const found = npcAsked(a, who);
  if (!found) return { message: "You cannot see them now." };
  const { npc, known, options, token, friendly } = found;
  // the jobs of something to work (each choice that marks its own event once): how many are done, of how many
  const jobs = known.object ? known.choices.filter(c => c.marks && c.before === c.marks) : [];
  const progress = jobs.length ? { done: jobs.filter(c => happened(c.marks)).length, of: jobs.length } : null;
  return { npc: { ...(progress ? { progress } : {}), ...(known.object ? { object: true } : {}), id: npc.id, name: npc.name, picture: npc.url, about: known.about || "", near: !!token, options: options.map(({ key, label, next, ready }) => ({ key, label: noDM() ? String(label).replace(/\s*\((Perception|Insight|History|Arcana|Medicine|Investigation|Religion|Nature|Survival|Persuasion|Deception|Intimidation|Performance|Athletics|Acrobatics|Stealth|Animal Handling|Sleight of Hand)\)$/, "") : label, ...(next ? { next } : {}), ...(ready ? { ready } : {}) })), ...(token && !known.object ? { attack: true, ...(friendly ? { friendly: true } : {}) } : {}) } };
}
// the hero tries something: the DM is told who, what and, where a die applies, the result. The DM says what happens.
function npcDo(a, who) {
  if (a.key === "attack") {
    const near = npcAsked(a, who);
    if (!near || !near.token || near.known.object || a.confirm !== true) return { message: "You cannot do that from here." };
    if (protectedNpc(near.npc)) return attackPenalty(near.ctx.hero, near.npc.name);
    // the campaign says nothing about this one: the DM is told and decides; with no DM nothing comes of it
    const hero = near.ctx.hero;
    if (noDM()) { chat({ sys: true, text: `${hero.name} moves against ${near.npc.name}, who steps out of reach. No harm is done.` }); return { message: `${near.npc.name} steps out of reach. No harm is done.` }; }
    state.penalties = [...(state.penalties || []), { id: crypto.randomUUID(), sheetId: hero.id, hero: hero.name, npc: near.npc.name, tokenId: near.npc.id, pending: true }].slice(-10);
    chat({ sys: true, secret: true, text: `🔒 ${hero.name} attacks ${near.npc.name}. Choose what happens on your screen.` });
    save(); broadcastState();
    return { message: "The DM will say what happens." };
  }
  const found = npcAsked(a, who), option = found && found.options.find(o => o.key === a.key);
  if (!option) return { message: "You cannot do that from here." };
  const { ctx, npc } = found, hero = ctx.hero, words = clean(a.say, 200).trim(), said = words ? ` "${words}"` : "";
  const step = option.story;
  if (step && step.ending !== undefined) return endingAsked(step.ending, hero.name);
  if (step && step.event) {
    const here = state.sheets.filter(sh => !sh.role && (sh.room || state.map) === npc.map);
    const ref = npc.name + "|" + step.event, part = !happened(step.event) && storySteps().find(s => s.event === step.event);
    if (part ? !playStep(part, here) : !tellGrant("story", ref, here)) return { message: "That could not be told now." };
    markHappened(step.event);
    state.npcHeard = [...new Set([...(state.npcHeard || []), step.event])].slice(-200);
    chat({ sys: true, secret: true, text: `🔒 ${hero.name} chose "${step.label}" with ${npc.name}. The story is shown to ${here.map(sh => sh.name).join(", ")}.${said}` });
    save(); broadcastState();
    return { open: granted(hero, "story", ref) };
  }
  if (step && step.gives) {
    const book = typeof LIBRARY !== "undefined" && LIBRARY && LIBRARY.books.find(b => b.title === step.gives || b.id === step.gives.toLowerCase());
    if (!book || !tellGrant("book", book.id, state.sheets.filter(s => !s.role))) return { message: "That could not be given now." };
    markBook(book.id, false); markHappened("given:" + book.id);
    if (step.marks) markHappened(step.marks);
    chat({ sys: true, text: `📖 ${npc.name} gives the heroes a book: ${book.title}.${step.tell ? " " + step.tell : ""}` });
    save(); broadcastState();
    return { open: granted(hero, "book", book.id) };
  }
  // something to work (a panel, a mechanism) with jobs to do: its card stays open and says what happened and how far the
  // work is, so nothing else opens over the map and the next job is one press away
  if (step && step.tell && found.known.object) {
    if (step.marks) markHappened(step.marks);
    chat({ sys: true, text: `🔧 ${hero.name} at the ${npc.name}: ${step.label}. ${step.tell}` });
    save(); broadcastState();
    return { stay: true, said: step.tell };
  }
  if (step && step.tell) {
    const ref = npc.name + "\n" + step.tell;
    if (!tellGrant("said", ref, roomHeroes(npc.map))) return { message: "That could not be told now." };
    if (step.marks) markHappened(step.marks);
    if (step.key !== "no-more" && !step.marks && !found.known.object) state.askedOf = [...new Set([...(state.askedOf || []), npc.name + "|" + (step.public ? step.label : step.key)])].slice(-300);
    if (step.public) chat({ sys: true, text: `💬 ${hero.name} asks: ${step.label} ${npc.name}: "${step.tell}"` });
    else chat({ sys: true, secret: true, text: `🔒 ${hero.name} chose "${step.label}" with ${npc.name}.${said}` });
    if (step.key === "no-more") chat({ sys: true, text: `💬 The heroes are ready to go: they have no more questions. ${npc.name}: "${step.tell}"` });
    save(); broadcastState();
    return { open: granted(hero, "said", ref) };
  }
  if (step && !step.check && noDM()) {
    if (step.marks) markHappened(step.marks);
    chat({ who, sys: true, text: `💬 ${hero.name} to ${npc.name}: ${step.label}.${said}` });
    save(); broadcastState();
    return { message: `${npc.name} nods thoughtfully.` };
  }
  if (step && !step.check) {
    state.npcAsks = [...(state.npcAsks || []), { id: crypto.randomUUID(), sheetId: hero.id, hero: hero.name, npc: npc.name, label: step.label, words, ...(step.marks ? { marks: step.marks } : {}), at: Date.now() }].slice(-20);
    chat({ who, sys: true, text: `💬 ${hero.name} to ${npc.name}: ${step.label}.${said}` });
    save(); broadcastState();
    return { message: "The DM will answer." };
  }
  const skill = step ? step.check : option.skill ? option : null;
  if (skill) {
    const fight = state.autoFight !== false && state.init && state.init[npc.map], line = fight && ctx.owned[0] && fight.order.find(o => o.tokenId === ctx.owned[0].id);
    if (fight && (fight.waiting || !line || fight.order[fight.turn] !== line)) return { message: fight.waiting || !line ? "Roll initiative first!" : "Wait for your turn." };
    const bonus = require("./client/hero-cues.js").checkBonus(hero, "check", skill.ability, skill.skill);
    const request = { type: "roll", expr: "1d20" + Scaling.sign(bonus), label: `${hero.name}: ${skill.skill} check` };
    const adv = powerEdge(hero, { kind: "check", ability: skill.ability, skill: skill.skill }, ["adv", "dis"].includes(a.adv) ? a.adv : null);
    const context = typeof rollContext === "function" ? rollContext(request, request.label, false, who) : null;
    const rules = context ? conditionRoll(context.kind, context.ability, context.token, context.target, adv) : null;
    const r = roll(request.expr, rules ? rules.mode : adv);
    if (rules && rules.autoFail) r.autoFail = rules.autoFail;
    chat({ who, roll: r, label: `${hero.name}: ${skill.skill} with ${npc.name}${said}`, ...(rules && rules.publicWhy ? { why: rules.publicWhy } : {}) });
    save(); broadcastState();
    // a check the campaign wrote answers the hero; the number to beat is never sent
    if (!step) {
      if (!noDM()) return { message: "The DM has your roll." };
      const reply = (option.label !== option.skill ? `You try: ${option.label}. ` : "") + (!r.autoFail && r.total >= 12 ? `Success! ${npc.name} listens and seems to agree.` : `Not this time. ${npc.name} is not persuaded.`);
      chat({ sys: true, text: `${hero.name} talks with ${npc.name}. ${reply}` }); save();
      return { message: reply };
    }
    if (step.once) state.tried = [...(state.tried || []), hero.id + "|" + npc.name + "|" + step.key].slice(-500);
    // the card says the roll and, in a word, whether it worked, before what came of it
    const worked = !r.autoFail && r.total >= skill.dc;
    const found = npc.name + "\n" + hero.name + " tries: " + step.label.replace(/\s*\([A-Z][A-Za-z ]+\)$/, "") + ".\nRolled " + r.total + ": " + (worked ? "Success!" : "Not this time.") + "\n" + (worked ? skill.pass : skill.fail);
    if (!tellGrant("said", found, roomHeroes(npc.map))) return { message: "That could not be told now." };
    save(); broadcastState();
    return { open: granted(hero, "said", found) };
  }
  const what = option.key === "talk" ? "wants to talk to" : `wants to ${option.label.charAt(0).toLowerCase() + option.label.slice(1)} with`;
  chat({ who, sys: true, text: `💬 ${hero.name} ${what} ${npc.name}.${said}` });
  save(); broadcastState();
  return { message: noDM() ? `${npc.name} smiles but has nothing to add.` : "The DM has been told." };
}
// the DM's: everything that lies on a map or was taken from one
function thingsForDM() {
  const list = typeof CONTENT === "undefined" ? [] : thingList();
  return { ...(list.length ? { things: list.map(({ id, map, x, y, kind, name, hidden, holder }) => ({ id, map, x, y, kind, name, hidden, ...(holder ? { holder } : {}) })) } : {}), ...((state.npcAsks || []).length ? { npcAsks: state.npcAsks } : {}), ...((state.penalties || []).length ? { penalties: state.penalties } : {}),
    ...(typeof CONTENT !== "undefined" && storySteps().length ? { story: { on: state.autoStory !== false, steps: storySteps().map(s => ({ id: s.id, title: (storyEvent(s.event) || {}).title || s.pin || s.ask || s.id, done: happened(s.event) })), ...(storyAsking() ? { asking: storyAsking() } : {}) } } : {}) };
}
function doorMarkerSnapshot(urls) {
  const rooms=new Set(urls),before=new Map();
  for(const c of clients)if(!c.dm&&rooms.has(doorHero(c)?.room||state.map))before.set(c,JSON.stringify({...playerDoorsFor(c),...(typeof playerLightsFor==="function"?playerLightsFor(c):{}),...(typeof playerThingsFor==="function"?playerThingsFor(c):{})}));
  return before;
}
function refreshDoorMarkers(before) {
  for(const [c,old] of before){
    const next={...playerDoorsFor(c),...(typeof playerLightsFor==="function"?playerLightsFor(c):{}),...(typeof playerThingsFor==="function"?playerThingsFor(c):{})};
    if(JSON.stringify(next)!==old)send(c,{type:"playerDoorMarkers",...next});
  }
}
function playerDoorAction(a,who) {
  const story = typeof storyDoorWaits === "function" ? storyDoorWaits(a, who) : "";
  if (story) return { message: story };
  const c=clientsForDoor(a.connection,who);
  if(!c)return;
  const ctx=doorContext(c);
  if(!ctx||a.map!==ctx.url||typeof a.handle!=="string"||!["open","closed"].includes(a.state))return;
  const i=ctx.config.doorIds.findIndex(id=>doorHandle(ctx.url,id)===a.handle),d=ctx.config.vision.doors[i];
  if(!d||!doorVisible(ctx,d))return;
  const token=ctx.owned.find(t=>t.id===a.tokenId);
  if(!token||!DoorInteraction.inReach(d,token,ctx.grid)||(typeof heightReach==="function"&&!heightReach(token,ctx.url,[d.a,d.b])))return; // Phase 16C: height
  if(d.locked===true)return {message:"This door is locked.",...(typeof doorTries==="function"&&doorHero(c)?{tries:doorTries(doorHero(c))}:{})};
  if(d.state===a.state)return;
  if(a.state==="closed"){
    const sight=sightFor(c);
    const visible=state.tokens.filter(t=>t.map===ctx.url&&!t.hidden&&!(sight&&sight.unseen.has(t.id)));
    if(DoorInteraction.occupied(d,visible,ctx.grid))return {message:"The doorway is occupied."};
  }
  setDoor(ctx,i,a.state);
}
// writes a door's new state; unlocking is part of opening a locked one
function openDoor(ctx,i){setDoor(ctx,i,"open");}
function setDoor(ctx,i,to){
  if(ctx.authored?.vision.doors[i]?.darknessOnly&&typeof DarknessDoors!=="undefined"){
    const previous=state.darknessDoorState;
    state.darknessDoorState=DarknessDoors.change(previous||{},ctx.url,ctx.config.doorIds[i],to);
    try{save(true);}catch(e){state.darknessDoorState=previous;throw e;}
    dropVision(ctx.url);broadcastState();return;
  }
  const original=ctx.authored||ctx.config;
  const next={...original,vision:{...original.vision,doors:original.vision.doors.map((door,j)=>j===i?{...door,state:to,...(to==="open"?{locked:false}:{})}:door)}};
  const before=mapGridText(ctx.url);
  writeMapConfiguration(ctx.url,checkedMapSave(ctx.url,next));
  mapConfigChanged(ctx.url,before,false);
  broadcastCatalog();broadcast({type:"mapConfiguration"},true);
  broadcastState();
}
function clientsForDoor(id,who) {
  return typeof id==="string"&&id?[...clients].find(c=>c.id===id&&!c.dm&&c.name===who):null;
}
// For the DM's status line: each map vision is switched on for, "on" where players are sent what their heroes see, "failed"
// where it cannot be worked out (they are sent their own tokens only). The DM's alone; nothing, not even the key, when vision
// is on nowhere.
function visionOnView() {
  const out = {};
  for (const [url, on] of Object.entries(state.visionEnabled || {})) if (on === true) { const v = mapVision(url); if (v) out[url] = v.failed ? "failed" : "on"; }
  return Object.keys(out).length ? { visionOn: out } : {};
}
// The party's list, coins and goals for a screen ({ party } or nothing): a player is never sent a hidden thing, hidden coins, a
// session note or a goal it has not been told of (engine/party-ledger.js view).
function partyView(c) {
  if (typeof PartyLedger === "undefined" || !state.party) return {};
  const events = typeof AREA_EVENTS !== "undefined" ? AREA_EVENTS : null;
  const held = state.sheets.filter(s => !s.role).flatMap(s => PartyLedger.gear(s).map(g => g.name)); // a quest counts what heroes carry too
  return PartyLedger.view(state.party, { dm: c.dm, events, held, status: events ? AreaEvents.statusOf(state.areaEvents, events) : {} });
}
// The rules entry of exactly this name that players may see, as an equipment row of the builder names it, or null; and whether
// an entry is ordinary gear, which is counted in one row.
const PARTY_TOOLS = { match: name => partyEntry(o => o.name.toLowerCase() === name.toLowerCase(), ["weapon", "armor", "item", "magic-item"]), plain: id => !!partyEntry(o => partyRef(o) === id, ["item"]),
  derive: sh => { sh.build = BuildSheet.cleanBuild(sh.build); BuildSheet.applyBuild(sh, deriveCatalogs()); } }; // a built hero is worked out again after its things change
const partyRef = o => o.source === "srd" ? String(o.id).split(":").pop() : o.id;
function partyEntry(test, kinds) { for (const kind of kinds) { const o = rulesCatalog().list(kind, { role: "player" }).find(test); if (o) return partyRef(o); } return null; }
function viewFor(c, sight = sightFor(c)) {
  // a private group chat is its members' business: each screen is sent only the groups its own name is in
  const base = { map: state.map, sheets: c.dm ? state.sheets : playerSheets(sight, c), grid: state.grid, gridStyle: state.gridStyle, groups: state.groups.filter(g => g && Array.isArray(g.members) && g.members.includes(c.name)), teams: teamsView(), ...carriedLightsFor(c), ...pinsFor(c, sight), ...drawingsFor(c, sight) };
  if (typeof partyView === "function") Object.assign(base, partyView(c));
  if (typeof sneakView === "function") Object.assign(base, sneakView(c)); // badges on heroes out of sight: the DM's, and a player's own
  if (typeof grantedFor === "function" && !c.dm) Object.assign(base, grantedFor(c), itemCardsFor(c));
  if (!c.dm && typeof storyNow === "function" && typeof CONTENT !== "undefined" && storyNow()) base.storyNow = (typeof nightNowFor === "function" && !(state.ending && state.ending.next) && nightNowFor(c)) || storyNow();
  // the ending's words follow the party: on a map with a step of its own (a ward to set, a guardian, a thing to take) that step is the line
  if (!c.dm && base.storyNow && state.ending && state.ending.next && typeof nextStepOf === "function" && typeof CONTENT !== "undefined") {
    // (never on the ending's own map: there the ending's words are the step, whatever else lies or waits in that room)
    const sh = doorHero(c), end = typeof endingData === "function" ? endingData() : null, home = !!(end && sh && sheetToken(sh) && mapUrlOf(end.map) === mapOfHero(sh));
    const own = home ? "" : nextStepOf(sh, true); if (own) base.storyNow = own;
  }
  if (!c.dm && base.storyNow && typeof storyGoFor === "function" && typeof CONTENT !== "undefined") { const go = storyGoFor(doorHero(c)); if (go) base.storyGo = go.label; }
  if (!c.dm && !base.storyNow && typeof nextStepFor === "function" && typeof CONTENT !== "undefined") { const next = nextStepFor(c); if (next) base.storyNow = next; }
  if (!c.dm && typeof noDM === "function" && noDM()) base.selfRun = true; // the table runs itself: the next step pops up on the player's screen
  if (!c.dm && typeof nightView === "function" && typeof CONTENT !== "undefined") { const v = nightView(c); if (v) base.night = v; }
  if (!c.dm && typeof storyTarget === "function" && typeof CONTENT !== "undefined" && storyTarget()) base.storyTarget = storyTarget();
  if (c.dm && typeof finaleHides === "function" && typeof CONTENT !== "undefined") {
    const unseen = t => finaleHides("tokens", t.name, t.hidden === true);
    if (base.tokens) base.tokens = base.tokens.filter(t => !unseen(t));
    if (finaleHere() || (state.tokens || []).some(t => finaleList().tokens.includes(t.name) && t.hidden)) base.finale = { shown: state.finale === true };
  }
  if (c.dm) return { ...base, ...(typeof thingsForDM === "function" ? thingsForDM() : {}), ...(state.autoTravel === false ? { autoTravel: false } : {}), ...(state.milestones && state.milestones.auto ? { milestones: { auto: true } } : {}), ...(typeof grantsList === "function" && state.grants ? { grants: grantsList().map(({ id, sheetId, kind, ref, name }) => ({ id, sheetId, kind, ref, name })) } : {}), ...visionOnView(), ...(Object.keys(state.darknessDoorState||{}).length?{darknessDoorState:state.darknessDoorState}:{}), ...(Object.keys(state.liftedExitSeals||{}).length?{liftedExitSeals:state.liftedExitSeals}:{}), ...(Object.keys(state.roomLightState||{}).length?{roomLightState:state.roomLightState}:{}), ...(typeof travelView === "function" ? travelView() : {}), ...(state.guideAt ? { guideAt: state.guideAt } : {}), revealAreas: state.revealAreas, tokens: typeof withGround === "function" ? state.tokens.map(t => withGround(t, c)) : state.tokens, init: state.init, progress: state.progress, ...(typeof dmCounterplay === "function" ? { counterplay: dmCounterplay(), essenceCards: essenceText() } : {}), campaign: { ...state.campaign, partyL: partyL(), L: monsterL() },
    ...(typeof LIBRARY !== "undefined" && LIBRARY ? { library: { found: libraryFound() } } : {}), ...(typeof handoutsFor === "function" ? handoutsFor(c) : {}), ...(typeof loreFor === "function" ? loreFor(c) : {}),
    ...(typeof AREA_EVENTS !== "undefined" && AREA_EVENTS ? { areaEvents: { status: AreaEvents.statusOf(state.areaEvents, AREA_EVENTS) } } : {}), // the DM's alone: a player's view has no such key
    expedition: state.expedition, sent: state.sent || [], fought: state.fought || {}, visits: state.visits, encounterRolls: state.encounterRolls, monsterCombatRolls: state.monsterCombatRolls, ...(typeof turnGuideFor === "function" ? turnGuideFor(c) : {}), ...((state.dmAsks || []).length ? { dmAsks: state.dmAsks } : {}), ...(state.pendingHit ? { pendingHit: { id: state.pendingHit.id, map: state.pendingHit.map, sheetId: state.pendingHit.sheetId } } : {}),
    ...(typeof effectsView === "function" ? effectsView(c, sight) : {}) };
  // a numbered lair not yet revealed is not named to a player's screen in any form: no tokens, grid, grid style or tracker of it
  const hidden = typeof hiddenRooms === "function" ? hiddenRooms() : new Set(), openKeys = o => Object.fromEntries(Object.entries(o || {}).filter(([url]) => !hidden.has(url)));
  base.grid = openKeys(base.grid); if (base.gridStyle) base.gridStyle = openKeys(base.gridStyle);
  // a screen playing a hero is sent only the rooms its player's heroes are in (the hero it plays and the player's others), whatever
  // the vision setting; a screen with no hero chosen (the table view) is sent every revealed room, as before (docs/security-model.md)
  const playing = typeof doorHero === "function" ? doorHero(c) : null;
  const rooms = playing ? new Set(state.sheets.filter(s => !s.role && ownHero(c, s)).map(s => typeof s.room === "string" ? s.room : state.map)) : null;
  const tokens = state.tokens.filter(t => !t.hidden && (!rooms || rooms.has(t.map)) && !hidden.has(t.map) && !(sight && sight.unseen.has(t.id))).map(t => isMonster(t) ? { ...t, hp: undefined, hpMax: undefined, ac: undefined, form: undefined, stat: undefined, temp: undefined, group: undefined, copies: undefined, returned: undefined, summoned: undefined, healed: undefined, raisedBy: undefined, ...(t.hpMax && t.hp <= 0 ? { down: true } : {}) } : t.form ? { ...t, form: undefined } : t).map(t => typeof withGround === "function" ? withGround(t, c) : t);
  if (typeof sneakMarkers === "function") tokens.push(...sneakMarkers(c)); // "someone is here": an invisible hero this screen has only located
  const init = {};
  for (const [m, it] of Object.entries(state.init)) if ((!rooms || rooms.has(m)) && !hidden.has(m)) init[m] = playerInit(it, sight ? sight.seen.get(m) : undefined);
  // sight: where vision is applied to this screen's room, the shape of what it sees there. Without it everything is shown, as ever.
  // explored: with it, the squares its hero (or the table) has seen there before.
  return { ...base, ...playerDoorsFor(c), ...(typeof playerLightsFor==="function"?playerLightsFor(c):{}),...(typeof playerThingsFor==="function"?playerThingsFor(c):{}), ...(typeof handoutsFor === "function" ? handoutsFor(c) : {}), tokens, init, ...(sight && sight.at ? { sight: sightShapeFor(...sight.at), explored: exploredFor(...sight.at) } : {}), encounterRolls: state.encounterRolls.filter(r => r.status === "pending" && state.sheets.some(sh => sh.id === r.sheetId && ownHero(c, sh) && sh.room === r.map)).map(({id,label,sheetId,expr,adv})=>({id,label,sheetId,expr,adv})), campaign: typeof playerCampaign === "function" ? playerCampaign(c) : { round: state.campaign.round }, ...(typeof journalFor === "function" ? journalFor(c) : {}), ...(typeof LIBRARY !== "undefined" && LIBRARY ? libraryShelfFor() : {}), ...(typeof loreFor === "function" ? loreFor(c) : {}),
    expedition: playerExpedition(), sent: (state.sent || []).map(({ key, lair, heroes }) => ({ key, lair, heroes })), ...(typeof turnGuideFor === "function" ? turnGuideFor(c, hidden) : {}), ...(typeof fightAskFor === "function" ? fightAskFor(c) : {}), ...(typeof effectsView === "function" ? effectsView(c, sight, tokens) : {}) };
}
function send(c, msg) { c.res.write(`data: ${JSON.stringify(msg)}\n\n`); }
function broadcast(msg, dmOnly) { for (const c of clients) if (!dmOnly || c.dm) send(c, msg); }
// each screen gets its own view; the maps with vision are looked up once for all of them
function broadcastState() { if(typeof combatMovement!=="undefined")combatMovement.reconcile(state); if (typeof recordVisits === "function") recordVisits(); if (typeof recordDiscoveries === "function" && recordDiscoveries()) broadcastCatalog(); if (typeof runGoalRules === "function") runGoalRules(); if (typeof storyRun === "function") storyRun(); if (typeof guidedRun === "function") guidedRun(); const maps = visionMaps(); explore(maps); const veiled = typeof veiledTokens === "function" ? veiledTokens() : new Set(); veilSent = [...veiled].join(); for (const c of clients) send(c, { type: "state", state: viewFor(c, sightFor(c, maps, veiled)) }); }

// who may see a chat entry: public, DM-only (secret rolls), to the DM, private to people, or a group
function canSee(e, c) {
  if (e.hero) { const sh = state.sheets.find(s => s.id === e.hero); return c.dm || (!!sh && ownHero(c, sh)); }
  if (e.who && e.who === c.name) return true;
  if (e.secret) return c.dm;
  if (e.toDM) return c.dm;
  if (e.to) return e.to.includes(c.name);
  if (e.group) { const g = state.groups.find(g => g.id === e.group); return !!g && g.members.includes(c.name); }
  // a line about what happens in one room (e.at, a map): only the players whose hero is there (the table view: the party's room)
  if (e.at && !c.dm) { const h = doorHero(c); if (((h && h.room) || state.map) !== e.at) return false; }
  if (e.heroes && !c.dm) { const h = doorHero(c); if (!h || !e.heroes.includes(h.id)) return false; } // a line for some heroes only (those help carried home)
  return true;
}
// A line the server writes about tokens says which: named = { lead, parts: [[token ids, text]...], tail }, the text being lead +
// the parts joined by ", " + tail (one part: the whole line). Where vision is applied a player is sent only the parts whose
// tokens that screen can see, or nothing. Kept in memory only, with the parts each name was sent, so the history a returning
// screen gets never holds less than it was shown. Nothing of it is saved.
const chatNamed = new WeakMap();
// Lines from before the last start have no such record. Those of the kinds that name tokens are left out for players for as
// long as vision is applied to any map.
const OLD_NAMED = /( falls!$|^Initiative: |^Monsters roll initiative: | rolls to hit .+ on the die, | save: \d+ on the die, (made|failed)\.$|^Roll initiative! Waiting for: | was removed from the game\.$)/;
function chatFor(entry, c, sight, live) {
  if (c.dm) return entry;
  if (entry.heard !== undefined) { const { heard, ...rest } = entry; return { ...rest, text: heard }; }
  const n = chatNamed.get(entry);
  if (n === undefined) return sight && sight.fog !== false && entry.sys && !entry.to && !entry.group && OLD_NAMED.test(String(entry.text)) ? null : entry;
  if (!n) return entry;
  const had = n.sent.get(c.name), keep = n.parts.map(([ids], i) => !sight || (!!had && had.has(i)) || ids.every(sight.sees));
  if (live) n.sent.set(c.name, new Set([...(had || []), ...keep.flatMap((k, i) => k ? [i] : [])]));
  if (keep.every(Boolean)) return entry;
  if (!keep.some(Boolean)) return null;
  return { ...entry, text: (n.lead || "") + n.parts.filter((p, i) => keep[i]).map(p => p[1]).join(", ") + (n.tail || "") };
}
// ===== Phase 10: goals that open or resolve by themselves (engine/goal-rules.js, docs/campaign-creator.md#goals) =====
// Run whenever views are about to be sent, after the discoveries are recorded. A goal whose opensWhen holds is told to the players
// once (as goalShow does); one whose doneWhen holds is marked resolved once, after it has been told. state.goalAuto { opened,
// resolved, fallen } is the record (saved with the game, the DM's alone, forgotten by a campaign reset): a step done once, or done
// by the DM by hand, is never done again, so the DM can always undo it. fallen: the creatures (and maps) a token of which has been
// seen at 0 hit points, so a token removed or hidden is never taken for a defeat.
function goalFacts() {
  const maps = new Set();
  for (const u of discoveredLists().rooms) { const k = GoalRules.mapKey(u); maps.add(k); maps.add(k.replace(/^\d+\s+/, "")); }
  for (const u of discoveredLists().rooms) if (mapNames && typeof mapNames[u] === "string") maps.add(GoalRules.nameKey(mapNames[u])); // a map the DM named
  const items = new Set();
  for (const x of (state.party && state.party.items) || []) if (x && x.shown && typeof x.name === "string") items.add(GoalRules.nameKey(x.name));
  for (const sh of state.sheets || []) if (!sh.role) for (const g of PartyLedger.gear(sh)) if (g && typeof g.name === "string") items.add(GoalRules.nameKey(g.name));
  const fallen = new Set(GoalRules.cleanAuto(state.goalAuto).fallen), standing = new Set();
  for (const t of state.tokens || []) {
    const sh = t.sheetId ? state.sheets.find(s => s.id === t.sheetId) : null;
    if (sh ? !(sh.role === "monster" || sh.role === "npc") : !(t.kind === "monster" || t.kind === "villain")) continue;
    const hp = sh ? sh.hp : t.hp, max = sh ? sh.hpMax : t.hpMax, down = Number.isFinite(hp) && hp <= 0 && (sh || (Number.isFinite(max) && max > 0));
    const keys = [...new Set([GoalRules.creatureKey(t.name), creatureOf(t.url)].filter(Boolean))], map = GoalRules.mapKey(t.map), plain = map.replace(/^\d+\s+/, "");
    for (const k of keys) for (const m of [map, plain, "*"]) (down ? fallen : standing).add(k + "|" + m);
  }
  return { maps, items, fallen, standing, status: AreaEvents.statusOf(state.areaEvents, AREA_EVENTS), told: new Set((state.party && state.party.goals) || []) };
}
function runGoalRules() {
  if (typeof AREA_EVENTS === "undefined" || !AREA_EVENTS || !AREA_EVENTS.areas.some(a => a.events.some(e => e.opensWhen || e.doneWhen))) return;
  const facts = goalFacts(), r = GoalRules.step(AREA_EVENTS, facts, state.goalAuto), was = JSON.stringify(GoalRules.cleanAuto(state.goalAuto));
  const auto = { ...r.auto, fallen: [...facts.fallen].slice(-1000) };
  for (const g of r.open) { state.party = PartyLedger.tell(state.party, g.id); chat({ sys: true, text: `🎯 A goal for the party: ${g.title}.` }); }
  for (const g of r.resolve) {
    const set = AreaEvents.setStatus(state.areaEvents, AREA_EVENTS, g.id, "resolved");
    if (set) { if (Object.keys(set.status).length) state.areaEvents = { status: set.status }; else delete state.areaEvents; }
    chat({ sys: true, text: `✅ Goal done: ${g.title}.` });
    chat({ sys: true, secret: true, text: `🔒 Goal resolved by itself (its conditions held): ${g.title}. Mark it available in Events to undo.` });
  }
  if (JSON.stringify(auto) !== was || r.open.length || r.resolve.length) { state.goalAuto = auto; save(); }
}
// ===== end Phase 10 =====
function chat(entry, named) {
  entry.t = Date.now(); state.chat.push(entry); state.chat = state.chat.slice(-300);
  // heard: the players' wording, kept with the line, when it speaks of a creature they cannot see
  if ((entry.fight || entry.dice) && !named && !entry.secret && typeof unnamed === "function") { const heard = unnamed(entry.text, entry.at); if (heard !== entry.text) entry.heard = heard; }
  chatNamed.set(entry, named ? { ...named, sent: new Map() } : null);
  const maps = named ? visionMaps() : null;
  for (const c of clients) if (canSee(entry, c)) { const e = named ? chatFor(entry, c, sightFor(c, maps), true) : entry; if (e) send(c, { type: "chat", entry: e }); }
}
// the chat a screen is sent when it connects
function chatHistory(c, sight) { return state.chat.filter(e => canSee(e, c)).map(e => chatFor(e, c, sight)).filter(Boolean); }
// A chat line's or roll's channel: channel "public" | "dm" | "to:<name>" | "group:<id>" (what the page sends), or the fields API v1
// documents: dmOnly true (to the DM), to (a name or a list of names), group (a group's id). Without either, public.
function channel(a) {
  if (a.channel === undefined || a.channel === null) {
    if (a.dmOnly === true) return { toDM: true };
    const names = (Array.isArray(a.to) ? a.to : a.to !== undefined && a.to !== null ? [a.to] : []).map(n => clean(n).trim()).filter(Boolean).slice(0, 12);
    if (names.length) return { to: [...new Set(names)] };
    const g = typeof a.group === "string" && state.groups.find(g => g.id === a.group);
    if (g) return { group: g.id, groupName: g.name };
    if (a.to !== undefined || a.group !== undefined) return { toDM: true }; // a private line whose people are not known goes to the DM, never to everybody
  }
  const ch = String(a.channel || "public");
  if (ch === "dm") return { toDM: true };
  if (ch.startsWith("to:")) return { to: [clean(ch.slice(3))] };
  const g = ch.startsWith("group:") && state.groups.find(g => g.id === ch.slice(6));
  return g ? { group: g.id, groupName: g.name } : {};
}
// who is connected, and for a player the hero their screen shows (when they have told us and it is still a hero)
function presenceUsers() {
  // one line for each name: when two screens share a name, the hero chosen last is the one shown
  const hero = n => {
    const c = [...clients].filter(c => !c.dm && c.name === n && c.heroId && state.sheets.some(s => s.id === c.heroId && !s.role)).sort((a, b) => b.heroPick - a.heroPick)[0];
    return c ? { playing: c.heroId } : {};
  };
  return [...new Map([...clients].filter(c => c.name).map(c => [c.name, { name: c.name, dm: c.dm, ...(c.dm ? {} : hero(c.name)) }])).values()];
}
// A name nobody connected has and no sheet belongs to, so two people who typed no name do not share one (and each other's heroes).
function guestName() {
  const taken = new Set([...[...clients].map(c => c.name), ...state.sheets.map(s => s.owner)]);
  for (let n = 1; ; n++) { const name = n > 1 ? "Adventurer " + n : "Adventurer"; if (!taken.has(name)) return name; }
}
// The name a guest (somebody who typed none) connects under, settled at the moment of connecting, when the server knows who
// is here. The name the screen asks for is kept unless another screen is connected under it: two people who asked for a
// name at the same moment, or a guest who comes back after the name was given to somebody else, would otherwise share it and
// with it each other's heroes. device tells a person's own screens apart from other people's: the same browser reconnecting,
// or a second tab, keeps its name.
function guestNameFor(wanted, device) {
  const others = [...clients].filter(c => !(device && c.device === device));
  return wanted && !others.some(c => c.name === wanted) ? wanted : guestName();
}
function presence() { broadcast({ type: "presence", users: presenceUsers() }); }

// A critical hit's damage: every die rolled twice, the modifiers once ("1d8+3" is "2d8+3").
const critDice = expr => String(expr).replace(/(\d*)d(\d+)/gi, (_, n, d) => 2 * Number(n || 1) + "d" + d);
// After a natural 20, the attack whose next damage roll is a critical, by sender and "<hero>: <attack>"; used once.
const critReady = new Map();
function roll(expr, adv) {
  const e = String(expr).replace(/\s/g, "").toLowerCase();
  if (!/^[+-]?(\d{0,2}d\d{1,3}|\d{1,3})([+-](\d{0,2}d\d{1,3}|\d{1,3}))*$/.test(e)) return null;
  let dice = [], total = 0, count = 0, d20s = 0, nat = null, dropped = null; const parts = [];
  for (const m of e.matchAll(/([+-]?)(?:(\d{0,2})d(\d{1,3})|(\d{1,3}))/g)) {
    const sign = m[1] === "-" ? -1 : 1;
    if (m[3]) {
      const n = Math.max(1, Number(m[2] || 1)), sides = Math.max(2, Number(m[3]));
      if ((count += n) > 50) return null;
      for (let i = 0; i < n; i++) {
        let v = crypto.randomInt(1, sides + 1);
        if (sides === 20 && n === 1 && adv && dropped === null) {
          const w = crypto.randomInt(1, 21), keep = adv === "adv" ? Math.max(v, w) : Math.min(v, w);
          dropped = v === keep ? w : v; v = keep;
        }
        if (sides === 20) { d20s++; nat = v; }
        dice.push(v); total += sign * v;
      }
      parts.push(`${m[1] || "+"}${n}d${sides}`);
    } else { total += sign * Number(m[4]); parts.push(`${m[1] || "+"}${m[4]}`); }
  }
  return { expr: parts.join("").replace(/^\+/, ""), dice, total, nat: d20s === 1 ? nat : null, dropped, adv: dropped !== null ? adv : null };
}

// ---------- character sheets (2014 5E) ----------
const num = (v, lo, hi, d) => { v = Number(v); return Number.isFinite(v) ? Math.min(Math.max(Math.round(v), lo), hi) : d; };
const clean = (s, n = 40) => String(s || "").replace(/[<>]/g, "").slice(0, n);
const ABIL = ["str", "dex", "con", "int", "wis", "cha"];
// Class lists are explicit opt-in; legacy free-text sheets remain manual.
function applyHeroClasses(s, entries) {
  if (!Array.isArray(entries)) return s;
  const { CLASSES, VERSION, RULESET, summarizeBuild } = require("./engine/character-build");
  const { validateHistory } = require("./engine/multiclass-2014");
  const advancement = [];
  for (const e of entries) {
    if (!e || !CLASSES.includes(e.classId) || !Number.isInteger(e.level) || e.level < 1) continue;
    if (advancement.length + e.level > 20) throw new RangeError("Total class level cannot exceed 20");
    for (let i = 0; i < e.level; i++) advancement.push({ classId: e.classId });
  }
  if (!advancement.length) return s;
  // The engine requires build metadata for its summary; this transient record
  // does not infer or persist race, background, or base ability choices.
  const summary = summarizeBuild({ version: VERSION, ruleset: RULESET,
    race: { id: "unspecified" }, baseAbilities: Object.fromEntries(ABIL.map(k => [k, 10])), advancement });
  // Prerequisite issues are deliberately advisory for this sheet editor.
  const dice = validateHistory(advancement, { enabled: true }).hitDice;
  s.classes = summary.classes.map(({ id, level }) => ({ classId: id, level }));
  s.level = summary.totalLevel;
  s.cls = s.classes.map(c => c.classId[0].toUpperCase() + c.classId.slice(1) + " " + c.level).join(" / ");
  s.hitDice = Object.entries(dice).sort((a, b) => Number(b[0]) - Number(a[0])).map(([die, count]) => count + "d" + die).join(" + ");
  return s;
}
function cleanSheet(a) {
  const t = (v, n) => String(v ?? "").slice(0, n);
  const s = {
    // an id that is also the name of something every object has ("constructor", "__proto__", "toString"...) is not taken: the
    // sheet gets an id of its own, like any other sheet whose id cannot be used
    id: typeof a.id === "string" && /^[\w-]{6,40}$/.test(a.id) && !(a.id in Object.prototype) ? a.id : crypto.randomBytes(8).toString("hex"),
    name: t(a.name, 40) || "New hero", cls: t(a.cls, 40), race: t(a.race, 40), level: num(a.level, 1, 20, 1),
    ac: num(a.ac, 0, 40, 10), hp: num(a.hp, -999, 999, 10), hpMax: num(a.hpMax, 1, 999, 10), temp: num(a.temp, 0, 999, 0),
    speed: num(a.speed, 0, 200, 30), hitDice: t(a.hitDice, 40), conditions: t(a.conditions, 200), insp: !!a.insp,
    abil: {}, saves: {}, skills: {}, spellAbil: ["int", "wis", "cha"].includes(a.spellAbil) ? a.spellAbil : "",
    // an attack row may carry save { dc, abil }: no attack roll, the target rolls that saving throw (client/hero-cues.js attackInfo)
    attacks: (Array.isArray(a.attacks) ? a.attacks : []).slice(0, 12).map(x => ({ name: t(x && x.name, 40), hit: num(x && x.hit, -10, 30, 0), dmg: t(x && x.dmg, 40),
      ...(x && x.save && typeof x.save === "object" && ABIL.includes(x.save.abil) && num(x.save.dc, 1, 40, 0) ? { save: { dc: num(x.save.dc, 1, 40, 0), abil: x.save.abil } } : {}) })),
    death: { s: num(a.death && a.death.s, 0, 3, 0), f: num(a.death && a.death.f, 0, 3, 0) },
    features: t(a.features, 6000), spells: t(a.spells, 6000), inventory: t(a.inventory, 6000), notes: t(a.notes, 6000),
    token: require("./engine/picture-url.js").pictureUrl(a.token), // only a picture the tabletop serves itself
  };
  for (const k of ABIL) { s.abil[k] = num(a.abil && a.abil[k], 1, 30, 10); s.saves[k] = !!(a.saves && a.saves[k]); }
  for (const [k, v] of Object.entries(a.skills || {}).slice(0, 30)) s.skills[t(k, 20)] = num(v, 0, 2, 0);
  // Who the sheet is for. A hero has no role field (so every older sheet is a hero); "npc" and "monster" are characters the DM
  // built by hand. Anything else means hero. Everywhere below, "!sheet.role" therefore reads "this is a hero".
  if (a.role === "npc" || a.role === "monster") s.role = a.role;
  // an NPC may be the companion of one hero: that hero's sheet id
  if (s.role === "npc" && typeof a.companionOf === "string" && /^[\w-]{6,40}$/.test(a.companionOf) && a.companionOf !== s.id) s.companionOf = a.companionOf;
  Object.assign(s, require("./client/sheet-sync.js").storyFields(a)); // the story boxes of the standard sheet layout: only the ones filled in
  if (typeof PartyLedger !== "undefined") Object.assign(s, PartyLedger.sheetFields(a)); // purse, experience points, things from the party's list (putSheet keeps the stored ones)
  Object.assign(s, require("./engine/lore-boosts.js").sheetFields(a, typeof LorePlay !== "undefined" ? LorePlay.data() : null)); // what the hero earned from the campaign's books (putSheet keeps the stored record)
  // A sheet with a build record: the numbers above are worked out from the build (and its overrides) on every save, so the rest
  // of the tabletop keeps reading the same flat fields. A sheet without one is exactly the hand-filled sheet it always was.
  if (a.build != null) {
    try { s.build = BuildSheet.cleanBuild(a.build); s.play = a.play; BuildSheet.applyBuild(s, deriveCatalogs()); }
    catch (e) { throw new Error("Character build not saved: " + e.message); }
    return s;
  }
  applyHeroClasses(s, a.classes);
  if (a.repaired === 1 && !s.role) s.repaired = 1; // an old quick-made hero put right once (engine/legacy-level.js repair): never again
  // what the hero chose as it grew and what was added from the rulebooks (engine/hero-growth.js); only a hero has it
  const grown = !s.role && a.growth && typeof a.growth === "object" && !Array.isArray(a.growth);
  if (grown) s.growth = require("./engine/hero-growth.js").clean(a.growth);
  // the spells and spell slots of a quick-made hero (engine/hero-spells.js), and with growth the counters of its features; a
  // sheet without them stays without
  const casts = a.casting && typeof a.casting === "object" && !Array.isArray(a.casting);
  if (casts || grown) { const magic = require("./engine/hero-spells.js").clean({ ...s, casting: a.casting, play: a.play }, deriveCatalogs()); s.play = magic.play; if (casts) s.casting = magic.casting; }
  return s;
}
// A stored sheet that lacks a part cleanSheet always writes (an older save, or one damaged by an earlier campaign reset) gets that
// part back in the same shape, so every screen can count on it. Everything else on the sheet is left as it is.
function healSheet(sh) {
  if (!sh || typeof sh !== "object") return sh;
  const part = v => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
  sh.abil = part(sh.abil); sh.saves = part(sh.saves); sh.skills = part(sh.skills);
  for (const k of ABIL) { sh.abil[k] = num(sh.abil[k], 1, 30, 10); sh.saves[k] = !!sh.saves[k]; }
  if (!Array.isArray(sh.attacks)) sh.attacks = [];
  sh.death = { s: num(sh.death && sh.death.s, 0, 3, 0), f: num(sh.death && sh.death.f, 0, 3, 0) };
  if (typeof PartyLedger !== "undefined") PartyLedger.healSheet(sh);
  if (sh.lore !== undefined) { const lore = require("./engine/lore-boosts.js").clean(sh.lore, typeof LorePlay !== "undefined" ? LorePlay.data() : null); if (lore) sh.lore = lore; else delete sh.lore; }
  require("./engine/legacy-level.js").repair(sh); // a quick-made hero saved with a stale damage modifier or without its skills
  if (sh.token && !require("./engine/picture-url.js").pictureUrl(sh.token)) sh.token = ""; // a picture address from before they were checked
  return sh;
}
// A stored sheet with a build is worked out again (BuildSheet.repairStored); one that cannot be is left as stored and said.
function repairBuilt(sh, warn) {
  if (sh && sh.build) { try { BuildSheet.repairStored(sh, deriveCatalogs); } catch (e) { warn("sheet not derived again:", sh.id, e.message); } }
}

// ---------- scaling (Lair Scaling / Umbraeth Scaling) ----------
// L = average active hero level (to the nearest whole, at least 1); frozen for an expedition round once the Devil's Die is rolled (unfrozen when the clock strikes)
// NPC and monster sheets are not the party and never count.
// the level monsters are built for: the heroes' average, halves rounded up (levels 10, 4, 4 and 4 give 6)
const averageLevel = list => Math.max(1, Math.round(list.reduce((n, s) => n + (Number(s.level) || 1), 0) / (list.length || 1)));
const partyL = () => averageLevel(state.sheets.filter(s => !s.role));
const monsterL = () => state.campaign.lockL || partyL();
const CONDS = ["blinded", "charmed", "deafened", "frightened", "grappled", "incapacitated", "invisible", "paralyzed",
  "petrified", "poisoned", "prone", "restrained", "stunned", "unconscious", "exhaustion 1", "exhaustion 2", "exhaustion 3",
  "exhaustion 4", "exhaustion 5", "exhaustion 6", "concentrating", "bloodied"];
// a token's conditions as sent: known names only, each once; a creature has one level of exhaustion, so the last level named
// (the chip just pressed, which the card adds at the end) replaces any other
function tokenConds(list) {
  const known = [...new Set(list.filter(c => CONDS.includes(c)))];
  const level = known.filter(c => c.startsWith("exhaustion ")).at(-1);
  return known.filter(c => !c.startsWith("exhaustion ") || c === level);
}
state.sheets.forEach(healSheet); // sheets loaded from the state file: repair any that were saved incomplete
// A sheet with a build that was saved before the bonus of each roll was stored with it (sheet.rolls), or before the build was
// checked as it is now (BuildSheet.repairStored): cleaned and worked out again now, so the hero panel and the initiative tracker
// use the derived numbers from the first roll. One that cannot be is left as stored.
state.sheets.forEach(sh => repairBuilt(sh, (...m) => console.error(...m)));

// lair note -> its d6 twist table (rows like "| 1-2 | **Name:** effect |")
function lairTwists(lairUrl) {
  const rel = lairUrl ? decodeURI(lairUrl.replace(/^\/content\//, "")) : "";
  const text = read(rel), i = text.indexOf("## Encounter setup");
  const sec = i < 0 ? "" : text.slice(i, (text.indexOf("\n## ", i + 5) + 1 || text.length + 1) - 1);
  return [...sec.matchAll(/^\|\s*(\d)(?:\s*[-–]\s*(\d))?\s*\|\s*(.+?)\s*\|\s*$/gm)].map(m => ({ lo: +m[1], hi: +(m[2] || m[1]), text: m[3].replace(/\*\*/g, "") }));
}
const d = n => crypto.randomInt(1, n + 1);

// ---------- initiative (per room) ----------
// A sheet's initiative modifier comes from one function (client/hero-cues.js initMod), shared with the player's screen: the
// derived initiative of a sheet with a build, the Dexterity modifier of any other.
function tokenInitMod(t) {
  const sh = t.sheetId && state.sheets.find(s => s.id === t.sheetId);
  return sh ? require("./client/hero-cues.js").initMod(sh) : (typeof packInit === "function" ? packInit(t) : null) ?? Math.ceil(monsterL() / 2);
}
// ---------- conditions in play (engine/conditions-2014.js) ----------
// (Source-extracting tests run this part without the module loaded at the top: it is required here then.)
function conditionsEngine() { return typeof Conditions !== "undefined" ? Conditions : require("./engine/conditions-2014.js"); }
// A token's conditions change the d20 rolls made for it and its speed, worked out from its list each time: nothing is kept
// anywhere else, so a condition taken off is gone with everything it did, and a saved game needs nothing new.
// the token that stands for a sheet: the one in the sheet's room first
function sheetToken(sh) { return sh ? state.tokens.find(t => t.sheetId === sh.id && t.map === sh.room) || state.tokens.find(t => t.sheetId === sh.id) || null : null; }
// Whether two tokens are within 5 feet: on one map, with their edges at most half a square apart (diagonals count, as on the
// grid) and their heights at most 5 feet apart (Phase 16C). null when it cannot be told (another map, a room without a usable grid).
function withinFive(a, b) {
  try {
    if (!a || !b || a.map !== b.map) return null;
    const room = catalog().maps.find(m => m.url === a.map), g = placementGrid(room, state.grid[a.map] || (room && room.cols) || 30);
    if (!g) return null;
    const sq = g.squareSizePx ?? g.width / g.squaresAcross, half = t => within(t.size, 0.5, 6, 1) * sq / 2;
    return Math.max(Math.abs(a.x - b.x) * g.width, Math.abs(a.y - b.y) * g.height) - half(a) - half(b) <= sq / 2 + 1e-6 &&
      (typeof heightGap !== "function" || heightGap(a, b) <= 5); // Phase 16C: and at most 5 ft apart in height
  } catch { return null; }
}
// a d20 roll under the conditions of the token rolling and, for an attack, of its target, and under the roller's active effects
// (effectRoll): their advantage and disadvantage count with the conditions', and bonus is what they add to the roll.
// why: the whole reason, for the DM. publicWhy: the reason a line players can read says. An effect players may not know of
// (secret, or on a hidden token: effectPublic) still counts in full, but publicWhy never names it: it gives the mode rolled
// ("straight roll" when a secret advantage cancels a disadvantage that is seen) and the public effects only. secretWhy: what
// the effects players may not know of did, for a line to the DM alone (effectSecretNote); null when there are none.
function conditionRoll(kind, ability, self, target, requested) {
  const on = self ? effectsOn(self) : [], tag = n => "effect " + n, E = effectsEngine();
  const of = list => list.length ? E.rollEffects({ version: 1, effects: list, seen: [] }, list[0].targetId, kind) : null;
  const d20 = fx => conditionsEngine().d20({ kind, ability, self: self ? self.conds : [], target: target ? target.conds || [] : null,
    near: self && target ? withinFive(self, target) : null, requested, extra: fx ? { advantage: fx.advantage.map(tag), disadvantage: fx.disadvantage.map(tag) } : null });
  const partsWhy = fx => fx && fx.parts.length ? fx.parts.map(p => effectSign(p.value) + " " + tag(p.name)).join(", ") : "";
  const fx = of(on), rules = d20(fx);
  rules.bonus = fx ? fx.bonus : 0;
  if (fx && fx.parts.length) rules.why = [rules.why, partsWhy(fx)].filter(Boolean).join("; ");
  rules.publicWhy = rules.why; rules.secretWhy = null;
  const hiddenOn = on.filter(e => !effectPublic(e)), hfx = of(hiddenOn);
  if (hfx && (hfx.parts.length || hfx.advantage.length || hfx.disadvantage.length)) {
    const pfx = of(on.filter(effectPublic)), seen = d20(pfx);
    const mode = rules.mode === "adv" ? "advantage" : rules.mode === "dis" ? "disadvantage" : "straight roll";
    rules.publicWhy = [seen.mode === rules.mode ? seen.why : mode, partsWhy(pfx)].filter(Boolean).join("; ") || undefined;
    rules.secretWhy = [...hfx.advantage.map(n => "advantage from " + tag(n)), ...hfx.disadvantage.map(n => "disadvantage from " + tag(n)), partsWhy(hfx)].filter(Boolean).join(", ");
    rules.hiddenBonus = rules.bonus - (pfx ? pfx.bonus : 0); // what effects players may not know of add (publicExpr folds it in)
  }
  return rules;
}
// The DM alone is told what effects the players may not know of did to a roll they can read (conditionRoll's secretWhy).
function effectSecretNote(label, rules) {
  if (rules && rules.secretWhy) chat({ sys: true, secret: true, text: `🔒 ${label}: ${rules.secretWhy} (secret, not shown to players).` });
}
// a roll's dice with what effects add to it ("1d20+5" and +1: "1d20+5+1")
const withBonus = (expr, bonus) => bonus ? String(expr) + effectSign(bonus) : expr;
// The dice of a roll players read: what effects they may not know of add (conditionRoll's hiddenBonus) is folded into the
// roll's own modifier, so no term of its own gives it away ("1d20+4" with a secret -1 and a public +1: "1d20+3+1"). A roll
// only the DM reads (secret) keeps every term.
function publicExpr(expr, rules, secret) {
  if (!rules) return expr;
  const hidden = rules.hiddenBonus || 0, m = String(expr).replace(/\s/g, "").toLowerCase().match(/^\+?(1?d20)((?:[+-]\d{1,3})*)$/);
  if (secret || !hidden || !m) return withBonus(expr, rules.bonus);
  let flat = hidden;
  for (const x of m[2].matchAll(/([+-])(\d{1,3})/g)) flat += (x[1] === "-" ? -1 : 1) * Number(x[2]);
  return withBonus(m[1] + (flat ? effectSign(flat) : ""), rules.bonus - hidden);
}
// a d20 and flat modifiers only ("1d20+5", "d20-1"): the rolls conditions change
const singleD20 = expr => /^[+]?(1)?d20([+-]\d{1,3})*$/.test(String(expr).replace(/\s/g, "").toLowerCase());
// Who a "roll" is for and what it is, so the conditions apply even when a screen sends only the dice and the label.
// The sheet: sheetId, else the name before the label's ": " (a sheet, or one token of that name the sender can see), else
// (a player) the hero the sending screen plays. The kind: what the label says ("Strength save", "Stealth", "Longsword to hit"),
// else kind and ability. The target of an attack: targetId, a token on the same map the sender can see.
function rollContext(a, label, dm, who) {
  if (!singleD20(a.expr)) return null;
  const colon = label.indexOf(": "), name = colon > 0 ? label.slice(0, colon) : "", rest = colon > 0 ? label.slice(colon + 2) : label;
  const said = conditionsEngine().kindOf(rest) || (conditionsEngine().KINDS.includes(a.kind) ? { kind: a.kind, ability: ABIL.includes(a.ability) ? a.ability : null } : null);
  if (!said || (said.kind === "save" && !said.ability)) return null;
  let sh = typeof a.sheetId === "string" ? state.sheets.find(s => s.id === a.sheetId) : null, token = sh ? sheetToken(sh) : null;
  if (!token && name) {
    sh = state.sheets.find(s => s.name === name && sheetToken(s)) || null; token = sheetToken(sh);
    const named = token ? [] : state.tokens.filter(t => t.name === name && (dm || !t.hidden));
    if (named.length === 1) token = named[0];
  }
  if (!token && typeof a.tokenId === "string") token = state.tokens.find(t => t.id === a.tokenId && (dm || !t.hidden)) || null;
  if (!token && !dm && typeof clientsForDoor === "function") { const c = clientsForDoor(a.connection, who); sh = c ? doorHero(c) : null; token = sheetToken(sh); }
  if (!token) return null;
  const target = said.kind === "attack" && typeof a.targetId === "string"
    ? state.tokens.find(t => t.id === a.targetId && t.id !== token.id && t.map === token.map && (dm || !t.hidden)) || null : null;
  return { ...said, token, target, name: sh ? sh.name : token.name };
}
// One d20 for an initiative entry, under the token's conditions (poisoned: disadvantage). why: what the conditions did.
function initiativeDie(t) {
  const rules = conditionRoll("initiative", "dex", t, null, typeof Powers !== "undefined" && Powers.initAdv(t) ? "adv" : null), v = crypto.randomInt(1, 21);
  const out = { why: rules.why, publicWhy: rules.publicWhy, secretWhy: rules.secretWhy };
  if (!rules.mode) return { die: v, ...out };
  const w = crypto.randomInt(1, 21);
  return { die: rules.mode === "adv" ? Math.max(v, w) : Math.min(v, w), ...out };
}
// ask: the DM asked the players to roll. A hero whose token the players can see then waits for its player (pending, no value yet).
function initEntry(t, ask) {
  const mod = tokenInitMod(t) + effectInitBonus(t); // what active effects add to initiative is part of the modifier shown
  // a hidden NPC or monster with a sheet is rolled in secret, like any other hidden monster
  const sh = t.sheetId && state.sheets.find(s => s.id === t.sheetId), secret = t.hidden && sh && sh.role;
  const pending = !!ask && !!sh && !sh.role && !t.hidden, rolled = pending ? null : initiativeDie(t), r = rolled && rolled.die;
  const e = { id: crypto.randomBytes(4).toString("hex"), tokenId: t.id, name: t.name, value: pending ? null : r + mod, mod, die: r, hero: !!t.sheetId && !secret, hidden: !!t.hidden, ...(pending ? { pending: true } : {}) };
  return whyOnce(e, rolled);
}
// what the conditions did to an entry's die, for the announcement only: not enumerable, so never saved or sent. rolled:
// initiativeDie's answer (why for the DM's line, publicWhy for the players', secretWhy for the DM's note)
function whyOnce(e, rolled) {
  for (const k of ["why", "publicWhy", "secretWhy"]) if (rolled && rolled[k]) Object.defineProperty(e, k, { value: rolled[k], configurable: true });
  return e;
}
// highest first; a hero still waiting for its roll stands at the end
const sortInit = o => o.sort((a, b) => !!a.pending - !!b.pending || b.value - a.value || b.mod - a.mod || a.name.localeCompare(b.name));
// after a value changed: sort again and keep the turn on whoever had it (while rolls are awaited nobody has the turn yet)
function initResort(it, cur) { sortInit(it.order); it.turn = it.waiting ? 0 : Math.max(0, it.order.indexOf(cur)); }
// what a creature has again when its turn starts
function newTurn(o) { for (const k of ["did", "deathRolled", "swings", "dodge", "sneaked", "helped", "disengaged", "reckless", "attacked", "bonusSpell", "leveledSpell", "gwm", "lightUsed", "meleed", "martial", "loaded", "struck", "colossus", "shield", "readied", "horde", "slayer"]) delete o[k]; }
// one step through the order, forward or back: the DM's Next and Previous, and a player's "End my turn"
function initStep(it, dir) {
  // what ends with this creature's turn ends; what starts with the next one's starts
  const room = dir > 0 && typeof Powers !== "undefined" && !it.waiting ? Object.keys(state.init).find(m => state.init[m] === it) : null;
  if (room) Powers.turnEnd(room, it.order[it.turn]);
  if (dir > 0) { it.turn++; if (it.turn >= it.order.length) { it.turn = 0; it.round++; } if (it.order[it.turn]) newTurn(it.order[it.turn]); if (room) Powers.turnStart(room, it.order[it.turn]); } // whose turn starts has its action, bonus action and reaction again (engine/turn-guide.js)
  else if (it.turn <= 0 && it.round <= 1) return; // the first turn of round 1: there is nothing before it
  else { it.turn--; if (it.turn < 0) { it.turn = it.order.length - 1; it.round = Math.max(1, it.round - 1); } }
}
// Entries leave a tracker (a token was removed, a sheet deleted, a hero walked into another room, the DM took one out).
// Whoever has the turn keeps it. When the one whose turn it was leaves, the turn passes to the next one still in the order;
// after the last, that is the first, and a new round begins. Nobody gets a second turn out of somebody else leaving.
function initDrop(it, gone) {
  if (!it || !Array.isArray(it.order)) return;
  const kept = it.order.filter(o => !gone(o));
  if (kept.length === it.order.length) return;
  const cur = it.order[it.turn], after = it.order.slice(it.turn + 1);
  it.order = kept;
  if (it.waiting || !kept.length || !cur) { it.turn = 0; return; } // nobody has the turn yet, or nobody is left
  if (kept.includes(cur)) { it.turn = kept.indexOf(cur); return; }
  const next = after.find(o => kept.includes(o));
  if (next) it.turn = kept.indexOf(next);
  else { it.turn = 0; it.round = (Number(it.round) || 1) + 1; }
  newTurn(kept[it.turn]); // its turn starts now, as in initStep
}
// Ends the fight of one room: what lasts until the end of a fight ends for every token there.
function endFight(map) {
  if (state.init[map] && typeof effectEvent === "function") {
    const here = state.tokens.filter(t => t.map === map).map(effectTarget);
    effectEvent("encounter-end", here, "the fight ended");
    // an effect waiting for a turn in this fight ends with it: there are no more turns
    const inRoom = new Set(here);
    if (state.effects) effectDrop(state.effects.ledger.effects.filter(e => e.definition.duration.kind === "turn" && (inRoom.has(e.targetId) || inRoom.has(e.turnOf))), "the fight ended");
  }
  if (state.init[map] && typeof Powers !== "undefined") Powers.fightEnd(map);
  if (state.init[map] && typeof fightReward === "function") fightReward(map);
  if (state.init[map] && typeof winReveal === "function") winReveal(map);
  delete state.init[map];
}
// ---------- the turn helper (engine/turn-guide.js, client/turn-helper.js): a guide, it never refuses a roll or a move ----------
// Marks a part of the turn of the hero whose token this is. The action and the bonus action only on its own turn.
function turnUsed(t, part, how) {
  if (typeof TurnGuide === "undefined") return false; // (tests run act on its own)
  const it = t && state.init[t.map], o = TurnGuide.entryOf(it, t ? [t.id] : []);
  if (!o || !state.sheets.some(s => s.id === t.sheetId && !s.role) || (part !== "reaction" && !TurnGuide.isUp(it, o))) return false;
  return TurnGuide.mark(o, part, how);
}
// A Dash takes the action, except where a class may Dash as a bonus action (rogue's Cunning Action, monk's Step of the Wind):
// then the player says which it was.
function dashTakesAction(t) {
  const sh = t && state.sheets.find(s => s.id === t.sheetId);
  return !(sh && ((Array.isArray(sh.classes) && sh.classes.some(c => c && ["rogue", "monk"].includes(c.classId) && c.level >= 2)) || /rogue|monk/i.test(sh.cls || "") && !Array.isArray(sh.classes)));
}
// what a screen is told: the DM every hero in a fight, a player the heroes that are theirs and the one they play
function turnGuideFor(c, hidden) {
  const veiled = !c.dm && typeof veiledTokens === "function" ? veiledTokens() : null;
  if (typeof TurnGuide === "undefined") return {}; // (tests run viewFor on its own)
  const list = TurnGuide.rows({ ...state, sheets: state.sheets.filter(s => c.dm || ownHero(c, s) || s.id === c.heroId), tokens: state.tokens.filter(t => c.dm || !t.hidden && !(hidden && hidden.has(t.map)) && !(veiled && veiled.has(t.id))) }, (sh, t, up) => {
    const stuck = typeof Conditions === "undefined" ? null : Conditions.incapacitated(t.conds), move = up ? combatMovement.allowance(state, t, sh.owner, companionOwner) : null;
    const left = move ? combatMovement.remaining(state, t, sh.owner, companionOwner) : null;
    return { ...(stuck ? { stuck } : {}), ...(move ? { move: { speed: Math.ceil(move.speed - 1e-9), ...(left === null ? {} : { left: Math.ceil(left - 1e-9) }), ...(combatMovement.dashed(state, t) ? { dash: true } : {}) } } : {}) };
  });
  return list.length ? { turnGuide: list } : {};
}
function initAnnounce(entries) {
  const heroes = entries.filter(e => e.hero), others = entries.filter(e => !e.hero);
  // the heroes' line is read by players: only what they may know (publicWhy); the DM is told the rest (effectSecretNote)
  const fmt = (e, why) => `${e.name} ${e.value} (d20 ${e.die}${e.mod >= 0 ? "+" : ""}${e.mod}${why ? "; " + why : ""})`;
  if (heroes.length) chat({ sys: true, text: "Initiative: " + heroes.map(e => fmt(e, e.publicWhy)).join(", ") }, { lead: "Initiative: ", parts: heroes.map(e => [[e.tokenId], fmt(e, e.publicWhy)]) });
  for (const e of heroes) effectSecretNote(e.name + ": Initiative", e);
  if (others.length) chat({ sys: true, secret: true, text: "🔒 Monster initiative: " + others.map(e => fmt(e, e.why)).join(", ") });
  const shown = others.filter(e => state.tokens.some(t => t.id === e.tokenId && !t.hidden));
  if (shown.length) { const line = e => `${e.name} (d20 ${e.die})`; chat({ sys: true, text: "Monsters roll initiative: " + shown.map(line).join(", "), dice: true }, { lead: "Monsters roll initiative: ", parts: shown.map(e => [[e.tokenId], line(e)]) }); }
}

// Movement uses the saved room setup even when its vision is off.
// A room transfer has no authored destination door today. The marked
// exits identify a sealed room; explicit transfers use its nearest
// reachable, discovered open exit for the return position.
function exitSealContext(map){
  if(typeof LairExitSeal==="undefined")return null;
  if(LairExitSeal.lifted(state.liftedExitSeals,map)||LairExitSeal.cleared(map,state.tokens,state.sheets))return null;
  const saved=resolvedMapConfig(map),config=(typeof DarknessDoors==="undefined"?saved.configuration:DarknessDoors.effective(saved.configuration,state.darknessDoorState))?.vision;
  if(!LairExitSeal.exits(config).length)return null;
  const room=catalog().maps.find(m=>m.url===map),cols=state.grid[map]||room?.cols||30;
  const mapGrid=placementGrid(room,cols);
  const grid=mapGrid&&(mapGrid.calibrated?{width:mapGrid.width,height:mapGrid.height,squareSizePx:mapGrid.squareSizePx,offsetXPx:mapGrid.offsetXPx,offsetYPx:mapGrid.offsetYPx}:{width:mapGrid.width,height:mapGrid.height,squaresAcross:cols});
  return {config,grid,mapGrid,tokens:state.tokens.filter(t=>t.map===map)};
}
function exitSealReturn(t,ctx,door){
  if(!t||!door||!ctx.grid)return;
  Object.assign(t,LairExitSeal.returnSquare({...ctx,door,token:t}));
}
function sealedMove(t,to){
  const hero=state.sheets.find(s=>!s.role&&s.id===t.sheetId&&s.room===t.map);
  if(!hero||t.hidden)return null;
  const ctx=exitSealContext(t.map);
  if(!ctx?.grid)return null;
  const door=LairExitSeal.crossing(ctx.config,ctx.grid,t,to);
  if(!door)return null;
  exitSealReturn(t,ctx,door);
  return LairExitSeal.MESSAGE;
}
function sealedDepartures(heroes,destination){
  if(typeof LairExitSeal==="undefined")return false;
  const blocked=[];
  for(const sh of heroes){
    if(sh.room===destination)continue;
    const ctx=exitSealContext(sh.room);if(!ctx)continue;
    blocked.push(sh);
  }
  for(const sh of blocked){
    const recipients=[...new Set([sh.owner,...[...clients].filter(c=>!c.dm&&doorHero(c)===sh).map(c=>c.name)].filter(Boolean))];
    if(recipients.length)chat({sys:true,to:recipients,text:LairExitSeal.MESSAGE});
  }
  return blocked.length>0;
}
function playerMoveBlocked(t, to) { return moveBlocker(t)({ x: t.x, y: t.y }, to); }
// the same for many steps of one token: the map's setup is read once
function moveBlocker(t, over) { // over: what stands low (it stops a walk, not a look) is left out
  const open = () => false;
  try {
    const saved = resolvedMapConfig(t.map);
    const config = (typeof DarknessDoors==="undefined"?saved.configuration:DarknessDoors.effective(saved.configuration,state.darknessDoorState))?.vision;
    if (saved.warnings.length || !config || !(config.walls.length || config.windows.length || config.doors.some(d => d.state === "closed"))) return open;
    const room = catalog().maps.find(m => m.url === t.map), cols = state.grid[t.map] || (room && room.cols) || 30;
    const g = placementGrid(room, cols);
    if (!g) return open;
    const grid = g.calibrated ? { width: g.width, height: g.height, squareSizePx: g.squareSizePx, offsetXPx: g.offsetXPx, offsetYPx: g.offsetYPx } : { squaresAcross: cols, width: g.width, height: g.height };
    const level = typeof levelWalls === "function" ? levelWalls(config, t) : config; // Phase 16F: only the walls at its height, on a map with levels
    const kept = over ? { ...level, walls: (level.walls || []).filter(w => w.blocksSight !== false) } : level;
    const size = Math.max(1, within(t.size, 0.5, 6, 1));
    return (from, to) => { try { return Movement.blocked({ config: kept, grid, from, to, size, escapeOverlap: true }).blocked; } catch { return false; } };
  } catch { return open; } // an unreadable setup or grid must not prevent movement
}

// Terrain is advisory only, and uses the actual token footprint.
// A single DM-only log entry for the hazards encountered by this accepted move.
// Use the existing footprint rule, not the centre-path cost estimate.
function promptHazards(t,args) {
  if(t.hidden||typeof chat!=="function")return;
  const hazards=Terrain.movement(args).filter(h=>!h.starts&&(h.ends||h.crosses)&&args.areas[h.index].hazard);
  if(!hazards.length)return;
  const labels=[...new Set(hazards.map(h=>args.areas[h.index].label||"Unnamed hazard"))];
  const hero=state.sheets.find(sh=>sh.id===t.sheetId&&!sh.role&&sh.owner&&sh.room===t.map);
  if(hero&&typeof noDM==="function"&&noDM())return springHazard(t,hero,labels.join(", "));
  chat({sys:true,secret:true,text:(t.name||"A hero")+" entered a hazard: "+labels.join(", ")+". Call for a save if you wish.",...(hero?{hazardSave:{id:crypto.randomUUID(),tokenId:t.id,sheetId:hero.id,map:t.map}}:{})});
}
// With no DM a hazard is a Dexterity save, rolled before any damage. A house rule, as the map only says where it is:
// DC 12 and one more for every four levels, and a d6 and one more for every four levels, half on a made save.
function springHazard(t,sh,label){
  const level=Math.max(1,Number(sh.level)||1),move={abil:"dex",dc:12+Math.floor(level/4),half:true,type:"bludgeoning"};
  const dice=Array.from({length:1+Math.floor((level-1)/4)},()=>1+crypto.randomInt(6)),amount=dice.reduce((a,b)=>a+b,0);
  chat({sys:true,text:sh.name+" steps into a hazard: "+label+". "+dice.length+"d6 is at stake: "+dice.join(" + ")+"."});
  const result=Powers.save(sh,t,move);
  chat({sys:true,text:Powers.suffer(sh,t,move,result,amount)});
}
// elev: what the move does in height (elevationMove), its climbing cost added to the movement and its words to the message.
function playerTerrainMessage(t,to,who,elev) {
  try {
    const saved=resolvedMapConfig(t.map), areas=saved.configuration?.terrain;
    const level=elev?.text?.replace(/the ground here is -(\d+(?:\.\d+)?) ft/,"you are $1 ft below the main floor"); // a minus height reads oddly
    const budget=typeof combatMovement!=="undefined"&&combatMovement.allowance(state,t,who,companionOwner);
    if(saved.warnings.length||(!areas?.length&&!budget)||(t.x===to.x&&t.y===to.y))return level?level[0].toUpperCase()+level.slice(1)+".":null;
    const room=catalog().maps.find(m=>m.url===t.map),cols=state.grid[t.map]||(room&&room.cols)||30;
    const g=placementGrid(room,cols);
    if(!g)return null;
    const grid=g.calibrated?{width:g.width,height:g.height,squareSizePx:g.squareSizePx,offsetXPx:g.offsetXPx,offsetYPx:g.offsetYPx}:{squaresAcross:cols,width:g.width,height:g.height};
    const from={x:t.x,y:t.y};
    const contact={areas,grid,from,to,size:within(t.size,0.5,6,1)};
    const advice=areas?.length?Terrain.message(contact):null;
    if(areas?.some(a=>a.hazard))promptHazards(t,contact);
    const cost=TerrainCost.pathCost({areas:areas??[],grid,path:[from,to]});
    const climb=elev?.climbExtra>0?elev.climbExtra:0,total=cost.costFeet+climb;
    const warning=budget?combatMovement.add(state,t,who,companionOwner,total):null;
    if(!(cost.difficultFeet>0)&&!advice&&!elev?.text)return warning;
    // with no DM: outside a fight a walk says nothing of feet and heights; in a fight, in a child's words
    if(typeof noDM==="function"&&noDM()){
      if(!state.init[t.map])return warning;
      const plain=[cost.difficultFeet>0||/difficult/.test(advice||"")?"Slow ground here: you can move less.":"",/hazard/.test(advice||"")?"Careful: this ground can hurt you.":""].filter(Boolean).join(" ");
      return [plain,warning].filter(Boolean).join(" ")||null;
    }
    const feet=n=>String(Math.ceil(n-1e-9));
    const detail=climb>0?" ("+feet(total)+" feet of movement"+(cost.difficultFeet>0?" with difficult terrain":"")+", climbing "+Elevation.feetText(elev.climbFeet)+" ft)"
      :cost.difficultFeet>0?" ("+feet(cost.costFeet)+" feet of movement through difficult terrain)":"";
    const tail=[advice&&advice.slice(0,-1),level].filter(Boolean).map(x=>"; "+x[0].toLowerCase()+x.slice(1)).join("");
    const message="You moved "+feet(cost.distanceFeet)+" feet"+detail+tail+".";
    return warning?message.slice(0,-1)+"; "+warning[0].toLowerCase()+warning.slice(1):message;
  }catch{return null;}
}

// ---------- terrain elevation (engine/elevation.js, Phase 16A and 16B) ----------
// The areas with a height or a slope on a map, read once per moment (many screens are sent the same view at once). A map whose
// setup cannot be read has no elevation: every token is on 0 ft ground there, as on a map with no elevation at all.
let elevationSeen = null;
const elevationDrags = new Map(); // token id -> where the DM's drag of it started (not saved)
function elevationAreas(url) {
  if (!elevationSeen) { elevationSeen = new Map(); const forget = () => { elevationSeen = null; }; if (typeof setImmediate === "function") setImmediate(forget); else Promise.resolve().then(forget); }
  if (!elevationSeen.has(url)) {
    let list = [];
    try { const r = resolvedMapConfig(url); if (!r.warnings.length) list = (r.configuration?.terrain || []).filter(Elevation.shaped); } catch {}
    elevationSeen.set(url, list);
  }
  return elevationSeen.get(url);
}
// the ground under a token, in whole feet (0 where nothing is raised or sunk)
function tokenGround(t) {
  const areas = elevationAreas(t.map);
  if (!areas.length) return 0;
  try { return Math.round(Elevation.groundAt(areas, { x: within(t.x, 0, 1, 0.5), y: within(t.y, 0, 1, 0.5) }, t.level, t.levelId)); } catch { return 0; } // level, levelId: Phase 16F
}
// Whose token this is for a flying height: a hero's player, a companion's hero's player, or whoever put down a player token
// that has no sheet. The DM is asked separately.
function ownsToken(t, who) {
  const sh = t.sheetId && state.sheets.find(s => s.id === t.sheetId);
  if (sh && !sh.role) return sh.owner === who;
  if (companionOwner(t) === who) return true;
  return !sh && t.kind === "player" && t.owner === who;
}
// What a move does in height, worked out before the token is put down at its new place. A flying token neither climbs nor
// falls: it lands where the ground at the end reaches its height, and is told when its line runs into higher ground. A token
// on the ground walks stairs and ramps, climbs a sheer rise (2014: each foot climbed costs 1 extra foot) and drops off a sheer
// edge: a drop of 10 feet or more asks the DM about the fall (DM-only chat line with Apply and Dismiss, "fallResolve").
// start: where the DM's drag began, else the token's place. Answers { climbFeet, climbExtra, text, land } or null when height
// plays no part. Never throws: elevation must not stop a move.
function elevationMove(t, to, start) {
  try {
    const areas = elevationAreas(t.map), at = start || t;
    if (!areas.length || (at.x === to.x && at.y === to.y)) return null;
    const from = { x: within(at.x, 0, 1, 0.5), y: within(at.y, 0, 1, 0.5) }, ft = Elevation.feetText;
    if (Number.isInteger(t.fly)) {
      const ground = Elevation.groundAt(areas, to, t.fly); // Phase 16F: the surface at or below its height (the top one on a map without levels)
      if (ground >= t.fly) return { climbFeet: 0, climbExtra: 0, land: true, text: "landed on ground " + ft(ground) + " ft high" };
      return Elevation.highest({ areas, from, to, flyFt: t.fly, tallFt: VisionElevation.eyeFt(t.size) }) > t.fly ? { climbFeet: 0, climbExtra: 0, text: "the flight runs into ground higher than " + ft(t.fly) + " ft" } : null;
    }
    const w = Elevation.walk({ areas, from, to, levelFt: t.level, levelId: t.levelId }); // level, levelId: Phase 16F
    if (!w.steps.length && Math.round(w.fromFt) === Math.round(w.toFt)) return null;
    const drop = w.drops.reduce((n, d) => n + d, 0), dice = Elevation.fallDice(w.drops), parts = [];
    const climber = w.climbFeet > 0 && typeof movementModes === "function" && movementModes(t).climb > 0; // Phase 16E: a climbing speed pays no extra
    if (w.climbFeet > 0) parts.push("climbed " + ft(w.climbFeet) + " ft" + (climber ? " with its climbing speed" : ""));
    if (drop > 0) parts.push("dropped " + ft(drop) + " ft" + (dice ? " (the DM decides the fall)" : ""));
    parts.push("the ground here is " + ft(w.toFt) + " ft");
    if (dice && typeof noDM === "function" && noDM()) startFall(t, Math.round(drop), dice);
    else if (dice) chat({ sys: true, secret: true, text: (t.name || "A token") + " dropped " + ft(drop) + " ft: a fall of " + dice + "d6 bludgeoning, landing prone if it takes damage. Apply or dismiss.",
      fall: { id: crypto.randomUUID(), tokenId: t.id, map: t.map, feet: Math.round(drop), dice } });
    return { climbFeet: w.climbFeet, climbExtra: Elevation.climbCost(w.climbFeet, climber), text: parts.join(", ") };
  } catch { return null; }
}
// fallResolve { fallId, apply }: the DM's answer to a fall request. apply true: the dice are rolled here, the damage is taken
// off the creature's sheet (temporary hit points first) or its token's hit points, and it lands prone when it took damage.
// Anything else dismisses the fall (it climbed down, or the DM rules otherwise): nothing changes. Each request is answered once.
function fallResolve(a) {
  const entry = state.chat.find(e => e.secret && e.fall && e.fall.id === a.fallId), fall = entry && entry.fall;
  if (!fall || fall.used) throw Error("This fall is no longer waiting for the DM.");
  const t = state.tokens.find(x => x.id === fall.tokenId && x.map === fall.map);
  if (a.apply !== true) { fall.used = "dismissed"; chat({ sys: true, secret: true, text: "Fall dismissed" + (t ? " for " + t.name : "") + ": no damage." }); return { message: "Fall dismissed." }; }
  if (!t) throw Error("That creature is no longer in that room.");
  const r = roll(fall.dice + "d6"), damage = r.total;
  const sh = t.sheetId && state.sheets.find(s => s.id === t.sheetId);
  let hurt = false;
  if (sh) {
    require("./client/sheet-sync.js").hpChange(sh, "damage", damage); sh.rev = (sh.rev || 0) + 1; hurt = true;
    tellOwner(sh, "damage", damage);
    if (typeof concentrationDamage === "function") concentrationDamage("sheet:" + sh.id, damage);
  } else if (Number.isFinite(t.hpMax) && t.hpMax > 0) {
    const before = Number.isFinite(t.hp) ? t.hp : t.hpMax; t.hp = Math.max(-999, before - damage); hurt = true;
    monsterFalls(t, before);
    if (typeof concentrationDamage === "function") concentrationDamage(effectTarget(t), damage);
  }
  if (damage > 0) t.conds = tokenConds([...(t.conds || []), "prone"]);
  fall.used = "applied"; fall.result = { total: damage, dice: r.dice };
  chat({ sys: true, secret: true, text: `${t.name} takes ${damage} bludgeoning damage from the ${fall.feet} ft fall (${fall.dice}d6: ${r.dice.join(", ")})${hurt ? "" : ", which has no hit points to take it from"} and lands prone.` });
  return { message: `${t.name} takes ${damage} falling damage and lands prone.` };
}
// tokenFly { id, feet }: a token's flying height, in whole feet above the map's ground level (-500 to 1000). The DM for any
// token, a player for their own hero, companion or player token only. A height at or below the ground under it, or none (null
// or ""), lands it.
function tokenFly(a, who, dm) {
  const t = state.tokens.find(x => x.id === a.id);
  if (!t) throw Error("That token is no longer on the map.");
  if (!dm && !ownsToken(t, who)) throw refusal(403, "NOT_YOUR_TOKEN", "Only the DM or this token's own player can set its flying height.");
  let ground = tokenGround(t); const before = tokenHeight(t), name = t.name || "The token"; // before: Phase 16E
  const landOn = ft => { const g = surfaceBelow(t, ft); if (g) { setLevel(t, g); ground = Math.round(g.ft); } }; // Phase 16F: lands on the surface below
  if (a.feet === null || a.feet === undefined || a.feet === "") { if (Number.isInteger(t.fly)) landOn(t.fly); delete t.fly; delete t.flyHeld; return { message: flyMoved(t, who, dm, before, ground, name + " is on the ground (" + ground + " ft)") }; }
  const feet = a.feet;
  if (typeof feet !== "number" || !Number.isInteger(feet) || feet < -500 || feet > 1000) throw Error("A flying height is a whole number of feet from -500 to 1000.");
  { const g = surfaceBelow(t, feet); if (g) ground = Math.round(g.ft); } // Phase 16F
  if (feet <= ground) { landOn(feet); delete t.fly; delete t.flyHeld; return { message: flyMoved(t, who, dm, before, ground, name + " lands on the ground (" + ground + " ft)") }; }
  // ----- Phase 16E: a player lifts a creature off the ground only with a flying speed, and not while it cannot fly (prone,
  // speed 0, 0 hit points) unless it hovers. The DM may set any height; to put up a creature that cannot fly the DM says so
  // (held: true, the DM's ruling: magic, a rope, a grab), and it is held aloft (flyHeld) until it lands or can fly on its own
  // again. Never automatic, so a creature the DM set flying by hand still falls when it loses its flight.
  if (a.held !== undefined && typeof a.held !== "boolean") throw Error("held is true or false.");
  if (a.held === true && !dm) throw refusal(403, "DM_ONLY", "Only the DM can hold a creature aloft.");
  const modes = movementModes(t), lost = flightLostOf(t);
  if (!dm && !(modes.fly > 0)) throw refusal(409, "NO_FLY_SPEED", name + " has no flying speed.");
  if (lost && !modes.hover) {
    if (a.held !== true) throw refusal(409, "CANNOT_FLY", name + " cannot fly now: " + lost + "." + (dm ? " Tick Held aloft to hold it up (magic, a rope, a grab)." : ""));
    t.flyHeld = true;
  } else delete t.flyHeld;
  // ----- end Phase 16E -----
  t.fly = feet;
  return { message: flyMoved(t, who, dm, before, feet, name + " flies at " + feet + " ft") };
}
// ----- Phase 16E: flying, hovering, climbing and areas in 3D (engine/flight.js, engine/area-3d.js) -----
// Moving up or down counts as movement (2014): a player's change of height on their own turn in a fight is added to the turn's
// movement (engine/combat-movement.js), with the same warning as any other move past the speed. The DM's changes are not
// counted, as the DM's moves are not. Answers the message to send: words, then the feet used and the warning, if any.
function flyMoved(t, who, dm, from, to, words) {
  try {
    const feet = Flight.verticalFeet(from, to), budget = !dm && feet > 0 && typeof combatMovement !== "undefined" && combatMovement.allowance(state, t, who, companionOwner);
    if (!budget) return words + ".";
    const warning = combatMovement.add(state, t, who, companionOwner, feet);
    return words + " (" + Math.round(feet) + " feet of movement)" + (warning ? "; " + warning[0].toLowerCase() + warning.slice(1) : ".");
  } catch { return words + "."; }
}
// A creature's fly and climb speeds and whether it hovers (engine/flight.js modes): a hero or companion with a build from its
// derived speeds (race, items, features), a campaign creature from its profile's speed line ("30 ft., fly 40 ft. (hover)").
// A hand-filled sheet or a creature without a speed line has none as far as the table knows: the DM sets its height.
const movementModesOf = new WeakMap();
function movementModes(t) {
  try {
    const sh = t.sheetId && state.sheets.find(s => s.id === t.sheetId);
    if (sh) {
      if (!sh.build || typeof sh.build !== "object") return Flight.modes({});
      const catalogs = deriveCatalogs(), kept = movementModesOf.get(sh.build);
      if (kept && kept.catalogs === catalogs) return kept.modes;
      let speeds = null;
      try { speeds = require("./engine/derive-sheet.js").deriveSheet(sh.build, catalogs).speeds; } catch {}
      const modes = Flight.modes({ speeds });
      movementModesOf.set(sh.build, { catalogs, modes });
      return modes;
    }
    const p = typeof packProfileFor === "function" ? packProfileFor(t) : null;
    return Flight.modes({ text: p && p.speed });
  } catch { return Flight.modes({}); }
}
// Why a token cannot keep itself up by flying now (engine/flight.js flightLost): prone, speed 0 (its conditions and effects,
// tokenSpeed), or 0 hit points (its sheet's, else its own). null when it can.
function flightLostOf(t) {
  const sh = t.sheetId && state.sheets.find(s => s.id === t.sheetId);
  const down = sh ? Number.isFinite(sh.hp) && sh.hp <= 0 : Number.isFinite(t.hpMax) && t.hpMax > 0 && Number.isFinite(t.hp) && t.hp <= 0;
  let speed = null;
  try { speed = tokenSpeed(t); } catch {}
  return Flight.flightLost({ speed, conds: t.conds, down });
}
// After every action: a flying token that has lost its flight and neither hovers nor is held aloft by the DM falls to the ground
// (a token held aloft is held only until it can fly on its own again: then the hold ends, and a later loss makes it fall)
// under it. It lands at once; a fall of 10 feet or more is the DM's fall request (fallResolve, as a drop off an edge), a
// shorter one a note in the DM's log. Its own player is told it falls, never the distance of the ground below.
function flyingFalls() {
  for (const t of state.tokens) {
    if (!Number.isInteger(t.fly)) continue;
    const lost = flightLostOf(t);
    if (t.flyHeld === true) { if (!lost) delete t.flyHeld; continue; } // held up by the DM until it can fly on its own again
    if (!lost || movementModes(t).hover) continue;
    const below = surfaceBelow(t, t.fly); if (below) setLevel(t, below); // Phase 16F: it falls onto the surface below it
    const ground = below ? Math.round(below.ft) : tokenGround(t), drop = Math.max(0, t.fly - ground), dice = Elevation.fallDice(drop), name = t.name || "A token";
    delete t.fly;
    if (dice && typeof noDM === "function" && noDM()) { startFall(t, drop, dice); continue; }
    if (dice) chat({ sys: true, secret: true, text: name + " falls " + drop + " ft out of the air (" + lost + "): a fall of " + dice + "d6 bludgeoning, landing prone if it takes damage. Apply or dismiss.",
      fall: { id: crypto.randomUUID(), tokenId: t.id, map: t.map, feet: drop, dice } });
    else chat({ sys: true, secret: true, text: name + " drops " + drop + " ft out of the air (" + lost + ") and lands: too short a fall to hurt." });
    const sh = t.sheetId && state.sheets.find(s => s.id === t.sheetId);
    const owner = sh ? (sh.role ? companionOwner(t) : sh.owner) : t.kind === "player" ? t.owner : null;
    if (owner && !t.hidden) chat({ sys: true, to: [owner], text: name + " cannot stay in the air (" + lost + ") and falls" + (dice ? ": the DM decides the fall." : ".") });
  }
}
// The tokens an area of effect touches (engine/area-3d.js), for the DM: GET /api/area. q: the query, read here.
//   shape sphere | cylinder | cone | line; size: radius or length in feet; height: a cylinder's; width: a line's (5)
//   origin: a token id (a sphere or cylinder is centred at the token's own height, a cone or line starts at the middle of its
//           body and leaves it out) or x,y on the picture of map= (at the ground there)
//   toward: a cone's or a line's aim, a token id (the middle of its body) or x,y (the ground there)
// Answers { map, shape, origin: { x, y, z }, tokens: [{ id, name, hidden? }], words }. Heights stay on the DM's screen.
function areaQuery(q) {
  const get = k => { const v = q.get(k); return typeof v === "string" && v.length <= 120 ? v : ""; };
  const int = k => get(k) === "" ? undefined : Number(get(k));
  const shape = Area3d.check({ kind: get("shape"), size: int("size"), ...(get("shape") === "cylinder" ? { height: int("height") } : {}), ...(get("shape") === "line" && get("width") ? { width: int("width") } : {}) });
  const byId = id => state.tokens.find(t => t.id === id);
  const caster = byId(get("origin")), map = caster ? caster.map : get("map");
  if (!validMap(map)) throw Error("Give a token or a map for the point of origin.");
  const room = catalog().maps.find(m => m.url === map), g = placementGrid(room, state.grid[map] || (room && room.cols) || 30);
  if (!g) throw Error("This room has no grid to measure on.");
  const sq = g.squareSizePx ?? g.width / g.squaresAcross, fx = g.width / sq * 5, fy = g.height / sq * 5;
  const areas = elevationAreas(map);
  const groundFt = p => areas.length ? Math.round(Elevation.groundAt(areas, p)) || 0 : 0;
  const pointOf = text => { const parts = text.split(",").map(Number); if (parts.length !== 2 || !parts.every(n => Number.isFinite(n) && n >= 0 && n <= 1)) return null; return { x: parts[0], y: parts[1] }; };
  const middle = t => tokenHeight(t) + VisionElevation.eyeFt(t.size) / 2;
  const at = (p, z) => ({ x: p.x * fx, y: p.y * fy, z });
  const pointed = shape.kind === "cone" || shape.kind === "line";
  let origin;
  if (caster) origin = at(caster, pointed ? middle(caster) : tokenHeight(caster));
  else { const p = pointOf(get("origin")); if (!p) throw Error("The point of origin is a token or x,y from 0 to 1."); origin = at(p, groundFt(p)); }
  let toward = null;
  if (pointed) {
    const aim = byId(get("toward"));
    if (aim && aim.map === map) toward = at(aim, middle(aim));
    else { const p = pointOf(get("toward")); if (!p) throw Error("A cone or a line needs an aim: a token or x,y from 0 to 1."); toward = at(p, groundFt(p)); }
  }
  const here = state.tokens.filter(t => t.map === map);
  const ids = new Set(Area3d.within({ shape, origin, toward, exclude: pointed && caster ? [caster.id] : [],
    creatures: here.map(t => ({ id: t.id, x: within(t.x, 0, 1, 0.5) * fx, y: within(t.y, 0, 1, 0.5) * fy, z: tokenHeight(t), size: within(t.size, 0.5, 6, 1), tall: VisionElevation.eyeFt(t.size) })) }));
  const tokens = here.filter(t => ids.has(t.id)).map(t => ({ id: t.id, name: t.name || "A token", ...(t.hidden ? { hidden: true } : {}) }));
  const what = { sphere: shape.size + " ft sphere", cylinder: shape.size + " ft cylinder, " + (shape.height || 0) + " ft high", cone: shape.size + " ft cone", line: shape.size + " ft line" }[shape.kind];
  return { map, shape, origin: { x: Math.round(origin.x * 10) / 10, y: Math.round(origin.y * 10) / 10, z: Math.round(origin.z * 10) / 10 }, tokens,
    words: tokens.length ? "In the " + what + ": " + tokens.map(t => t.name + (t.hidden ? " (hidden)" : "")).join(", ") + "." : "No creature is in the " + what + "." };
}
// ----- end Phase 16E -----
// ----- Phase 16D: cover between two tokens (engine/vision-elevation.js), the DM's advice only -----
// Worked out from the room's vision setup as it stands now (doors open or closed, lights out), its raised and sunken areas and
// both tokens' heights: { level, blocked, lines, acBonus, from, words }. null when the two are not on the same map or the
// room has no vision setup that can be read. Never applied to a roll, never sent to a player.
function coverFor(attacker, target) {
  if (!attacker || !target || attacker.map !== target.map || attacker.id === target.id) return null;
  try {
    const v = mapVision(attacker.map);
    if (!v || v.failed) return null;
    return VisionElevation.coverBetween({ config: v.config, areas: v.shaped || [], grid: v.grid, attacker, target });
  } catch { return null; }
}
// ----- end Phase 16D -----
// ----- Phase 16F: several levels on one map (engine/elevation.js level surfaces) -----
// A token on a spot with more than one surface (the ground under a bridge and the bridge) records the surface it stands on:
// level, its height in whole feet, and levelId, the surface's level id when it has one. Elsewhere it records nothing, so a
// map without level surfaces saves exactly as before. A token that recorded nothing stands on the top surface.
function levelAreas(map) { try { const areas = elevationAreas(map); return areas.length && areas.some(Elevation.isLevel) ? areas : null; } catch { return null; } } // never throws: levels must not stop a move
const levelPoint = t => ({ x: within(t.x, 0, 1, 0.5), y: within(t.y, 0, 1, 0.5) });
// s: { ft, levelId? } a surface at the token's place, or null to forget its level
function setLevel(t, s) {
  const areas = levelAreas(t.map);
  let stack = [];
  try { stack = areas && s ? Elevation.stackAt(areas, levelPoint(t)) : []; } catch {}
  if (stack.length > 1) { t.level = Math.round(s.ft); if (typeof s.levelId === "string") t.levelId = s.levelId; else delete t.levelId; }
  else { delete t.level; delete t.levelId; }
}
// The surface at or below a height at the token's place ({ ft, levelId? }), or null on a map without level surfaces.
function surfaceBelow(t, ft) {
  const areas = levelAreas(t.map);
  if (!areas) return null;
  try { const stack = Elevation.stackAt(areas, levelPoint(t)); return stack.slice().reverse().find(s => s.ft <= ft + Elevation.STEP_FEET) || stack[0]; } catch { return null; }
}
// The surface a walk ends on (engine/elevation.js walk), for setLevel after the token is put down; undefined when the map has
// no level surfaces or the token flies (a flyer keeps what it had until it lands).
function levelAfterMove(t, to, start, elev) {
  const areas = levelAreas(t.map);
  if (!areas) return undefined;
  if (Number.isInteger(t.fly)) { // a flyer that lands takes the surface at or below its height where it lands
    if (!elev || !elev.land) return undefined;
    try { const stack = Elevation.stackAt(areas, levelPoint(to)); return stack.length > 1 ? stack.slice().reverse().find(s => s.ft <= t.fly + Elevation.STEP_FEET) || stack[0] : null; } catch { return undefined; }
  }
  try {
    const at = start || t, w = Elevation.walk({ areas, from: levelPoint(at), to: levelPoint(to), levelFt: t.level, levelId: t.levelId });
    return w.level === undefined ? null : { ft: w.level, ...(w.levelId ? { levelId: w.levelId } : {}) };
  } catch { return undefined; }
}
// The DM's view of the surfaces at a token's place: [whole feet, from the lowest up], or null when there is only one.
function tokenLevels(t) {
  const areas = levelAreas(t.map);
  if (!areas) return null;
  try { const stack = Elevation.stackAt(areas, levelPoint(t)); return stack.length > 1 ? stack.map(s => Math.round(s.ft)) : null; } catch { return null; }
}
// The ground below the level surfaces at a place (fixed and carried lights stand on it, engine/vision-elevation.js).
function baseGroundAt(map, p) {
  const areas = elevationAreas(map);
  if (!areas.length) return 0;
  try { return Elevation.baseGround(areas)(levelPoint(p)); } catch { return 0; }
}
// tokenLevel { id, feet } (DM only): put a token on the surface at its place whose height is feet (whole feet). A flying token
// is not on a level; land it first.
function tokenLevel(a) {
  const t = state.tokens.find(x => x.id === a.id);
  if (!t) throw Error("That token is no longer on the map.");
  if (Number.isInteger(t.fly)) throw Error((t.name || "The token") + " is flying: land it first.");
  const areas = levelAreas(t.map), stack = areas ? Elevation.stackAt(areas, levelPoint(t)) : [];
  if (stack.length < 2) throw Error("There is only one level here.");
  const s = stack.find(s => Math.round(s.ft) === a.feet);
  if (!s) throw Error("The levels here are " + stack.map(s => Math.round(s.ft) + " ft").join(", ") + ".");
  setLevel(t, s);
  return { message: (t.name || "The token") + " is on the " + Math.round(s.ft) + " ft level." };
}
// A player's move on a map with levels: the walls whose height band meets the token's body (its height up to its eye) stop
// it; a wall on a level above or a low wall below it does not. Doors and windows stop it as ever. A map without level
// surfaces: the configuration unchanged.
function levelWalls(config, t) {
  const areas = levelAreas(t.map);
  if (!areas || !config.walls.length) return config;
  const band = VisionElevation.wallBands(areas), lo = tokenHeight(t), hi = lo + VisionElevation.eyeFt(t.size);
  return { ...config, walls: config.walls.filter(w => { const b = band(w); return lo < b.top && hi > (b.bottom === undefined ? -Infinity : b.bottom); }) };
}
// ----- end Phase 16F -----
// What a screen is sent of a token's height: its flying height is on the token itself (anyone who sees the token sees it fly);
// the ground under it ("ground", whole feet, left out at 0) goes to the DM for every token and to a player for their own only,
// so a player never learns the height of an area anywhere else.
function withGround(t, c) {
  if (!c.dm && Object.hasOwn(t, "flyHeld")) { t = { ...t }; delete t.flyHeld; } // Phase 16E: the DM's ruling stays on the DM's screen
  if (!c.dm && !ownsToken(t, c.name)) { if (Object.hasOwn(t, "level") || Object.hasOwn(t, "levelId")) { t = { ...t }; delete t.level; delete t.levelId; } return t; } // Phase 16F
  const ground = tokenGround(t);
  const levels = c.dm && typeof tokenLevels === "function" ? tokenLevels(t) : null; // Phase 16F: the DM sees the surfaces at its spot
  return ground || levels ? { ...t, ...(ground ? { ground } : {}), ...(levels ? { levels } : {}) } : t;
}

// ---------- the 3D ruler and reach with height (Phase 16C) ----------
// Rules distance with height (owner approved, 2026-12-17): the longer of the flat grid distance and the height difference,
// unrounded (client/ruler-core.js rulesFeet). A token's height is its flying height, else the ground under it. On a map with
// no elevation and nothing flying every height is 0, so every check below answers exactly as before.
function tokenHeight(t) { return Number.isInteger(t.fly) ? t.fly : tokenGround(t); }
// The height difference between two tokens, in feet (0 when it cannot be worked out).
function heightGap(a, b) { try { return Math.abs(tokenHeight(a) - tokenHeight(b)); } catch { return 0; } }
// How far a token's height is from the ground at a door or a light switch (its points, picture fractions): 0 when the token's
// height lies between the lowest and the highest ground there. A 5 ft reach needs this to be 5 ft or less.
function reachHeightGap(t, map, points) {
  try {
    const areas = elevationAreas(map);
    if (!areas.length && !Number.isInteger(t.fly)) return 0;
    const h = tokenHeight(t);
    if (areas.some(Elevation.isLevel)) // Phase 16F: on a map with levels, the nearest surface at any of the points
      return Math.min(...points.flatMap(p => Elevation.stackAt(areas, { x: within(p.x, 0, 1, 0.5), y: within(p.y, 0, 1, 0.5) }).map(s => Math.abs(h - s.ft))));
    const ground = points.map(p => areas.length ? Elevation.groundAt(areas, { x: within(p.x, 0, 1, 0.5), y: within(p.y, 0, 1, 0.5) }) : 0);
    const lo = Math.min(...ground), hi = Math.max(...ground);
    return h < lo ? lo - h : h > hi ? h - hi : 0;
  } catch { return 0; }
}
const heightReach = (t, map, points) => reachHeightGap(t, map, points) <= 5;
// GET /api/elevation-ground?map=&points=x,y;x,y (the DM's ruler): the ground under up to 64 points of a map's picture, whole
// feet, or feet null when the map has no elevation at all. DM only: area heights never go to a player's screen.
const ELEVATION_GROUND_POINTS = 64;
function elevationGround(url, text) {
  if (!validMap(url)) throw Error("Unknown map");
  const points = String(text || "").split(";").filter(Boolean).map(pair => {
    const parts = pair.split(",").map(Number), [x, y] = parts;
    if (parts.length !== 2 || ![x, y].every(n => Number.isFinite(n) && n >= 0 && n <= 1)) throw Error("A point is two numbers from 0 to 1, x,y.");
    return { x, y };
  });
  if (!points.length || points.length > ELEVATION_GROUND_POINTS) throw Error("Give 1 to " + ELEVATION_GROUND_POINTS + " points.");
  const areas = elevationAreas(url);
  return { map: url, feet: areas.length ? points.map(p => Math.round(Elevation.groundAt(areas, p)) || 0) : null };
}
// ---------- end of the 3D ruler block ----------

// ---------- active effects in play (engine/effects.js) ----------
// The DM puts effects on tokens (effectApply): a definition checked by engine/effects.js, on one target, from a source, for a
// number of rounds, until an event, or until taken off. They live in one ledger, state.effects, which is saved with the game
// only once an effect has been put on: a game without one is saved exactly as before. Players cannot put effects on anything
// or take them off (DM_ACTIONS); they are sent the effects on their own heroes and companions.
// - Target: a token with a sheet is targeted through its sheet ("sheet:<id>"), so the effect stays with a hero whose token is
//   put down again; any other token by its own id ("token:<id>"). A target that leaves the game takes its effects with it.
// - Rounds: each room has its own round counter (state.effects.clocks). It moves on when that room's initiative tracker
//   reaches a round it has not reached before, so split parties each count their own fight. An effect counts on the room its
//   target stands in; a target that changes room keeps the rounds it has left.
// - Rolls: an effect's advantage and disadvantage join the conditions' (conditionRoll) and cancel with them under the 2014
//   rules; its additions are added to the roll. The chat line says why. AC and speed are worked out the same way.
// - Ends: its rounds are up, an event (the fight ends, a long rest, the DM's effectEvent), another of its group replaces it,
//   the DM takes it off, its target leaves the game. Every end is said in chat and kept in state.effects.ended for the DM.
function effectsEngine() { return typeof Effects !== "undefined" ? Effects : require("./engine/effects.js"); }
function concentrationEngine() { return typeof Concentration !== "undefined" ? Concentration : require("./engine/concentration-2014.js"); }
// Nothing left worth saving: no active effect, no record of an ended one, nobody concentrating.
function effectsIdle(fx) { return !fx.ledger.effects.length && !fx.ended.length && !(fx.concentration && Object.keys(fx.concentration.by).length); }
// state.effects, made when the first effect or concentration is put on. dead: the creatures already dead then, so their
// death is not taken for a new one (effectDeaths).
function effectsMade() {
  if (!state.effects) state.effects = { ledger: effectsEngine().createLedger(), clocks: {}, ended: [], dead: effectDeadNow() };
  return state.effects;
}
const EFFECT_LIMIT = 300, EFFECT_ENDED = 50, EFFECT_SEEN = 2000, EFFECT_ID = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,119}$/;
// What the tabletop applies in play. Anything else is refused when the effect is put on, so nothing sits on a token doing nothing.
const EFFECT_LIVE = { add: ["attack", "saves", "abilityChecks", "initiative", "ac", "speed"], bound: ["ac", "speed"],
  events: ["short-rest", "long-rest", "encounter-end", "death", "campaign-end", "dismiss", "concentration-end"] };
const EFFECT_EVENT_WORDS = { "short-rest": "a short rest", "long-rest": "a long rest", "encounter-end": "the end of the fight", death: "death",
  "campaign-end": "the end of the campaign", dismiss: "the DM takes it off", "concentration-end": "the end of its source's concentration", unequip: "unequipping" };
function effectTarget(t) { return !t ? null : typeof t.sheetId === "string" && t.sheetId ? "sheet:" + t.sheetId : "token:" + t.id; }
function effectToken(target) {
  if (target.startsWith("sheet:")) return sheetToken(state.sheets.find(s => s.id === target.slice(6)));
  return state.tokens.find(t => t.id === target.slice(6)) || null;
}
function effectTargetKnown(target) { return target.startsWith("sheet:") ? state.sheets.some(s => s.id === target.slice(6)) : state.tokens.some(t => t.id === target.slice(6)); }
const effectName = e => e.definition.name || e.definition.id;
function effectsOn(t) { const k = effectTarget(t); return state.effects && k ? state.effects.ledger.effects.filter(e => e.targetId === k) : []; }
const effectSign = n => (n >= 0 ? "+" : "") + n;
// A stat (ac, speed) of a token under its effects: add, then set, then minimum and maximum. names: the effects that touch it.
function effectStat(t, stat, base) {
  const own = effectStatOwn(t, stat, base);
  if (typeof Powers === "undefined" || (stat !== "ac" && stat !== "speed")) return own;
  return { ...own, value: Powers.stat(t, stat, own.value) };
}
function effectStatOwn(t, stat, base) {
  const on = effectsOn(t).filter(e => !e.definition.resource && e.definition.operations.some(o => o.stat === stat));
  if (!on.length) return { value: base, names: [] };
  try {
    const value = effectsEngine().applyStat(effectsEngine().summarizeEffects({ version: 1, effects: on, seen: [] }, on[0].targetId), stat, base);
    return { value, names: on.map(effectName) };
  } catch { return { value: base, names: [] }; } // conflicting values are refused when put on; a saved game can still hold them
}
// What a token's effects do to one d20 roll (effects.js rollEffects), or null when it has none.
function effectRoll(kind, t) {
  const on = t ? effectsOn(t) : [];
  return on.length ? effectsEngine().rollEffects({ version: 1, effects: on, seen: [] }, on[0].targetId, kind) : null;
}
const effectInitBonus = t => { const fx = effectRoll("initiative", t); return fx ? fx.bonus : 0; };
// A token's speed before and after its conditions, with the reasons (the move check; combat movement asks effectSpeed).
function effectSpeed(t, own) { return Math.max(0, effectStat(t, "speed", own).value); }
function tokenSpeed(t) {
  const sh = t.sheetId && state.sheets.find(s => s.id === t.sheetId), own = sh && Number.isFinite(sh.speed) && sh.speed >= 0 && sh.speed <= 200 ? sh.speed : 30;
  const fx = effectStat(t, "speed", own), s = conditionsEngine().speed(t.conds, Math.max(0, fx.value));
  return s.speed === 0 && !s.reasons.length ? { speed: 0, reasons: fx.names.map(n => "effect " + n) } : s;
}
// Each room counts its own rounds. The id an effect keeps is made from the room's address (an address is no ledger id).
function effectClockId(map) { return "room-" + crypto.createHash("sha256").update(String(map)).digest("hex").slice(0, 24); }
function effectClock(map) { const c = state.effects && state.effects.clocks[effectClockId(map)]; return c ? c.clock : 0; }
function effectRoundsLeft(e) { const c = state.effects && state.effects.clocks[e.clock]; return e.expiresAt === null ? null : Math.max(0, e.expiresAt - (c ? c.clock : 0)); }
function effectDuration(e) {
  const d = e.definition.duration;
  if (d.kind === "rounds") return d.rounds + (d.rounds === 1 ? " round" : " rounds");
  if (d.kind === "event") return "until " + EFFECT_EVENT_WORDS[d.event];
  // never the creature's name: a player may be sent this for a source it cannot see
  if (d.kind === "turn") return "until the " + d.at + " of " + (d.of === "source" ? "its source's" : "its") + " next turn";
  return "until taken off";
}
// The line that says an effect was put on. Players read only the name and its source (never its duration: they are sent
// nobody's durations but their own heroes', on the hero panel); the DM's own line, for a hidden token or a secret effect, says it.
function effectStartLine(e, target) {
  const src = e.note && e.note.source, t = effectToken(e.targetId), dmOnly = !t || t.hidden || (e.note && e.note.secret);
  return `${target}: ${effectName(e)}${dmOnly ? " (" + effectDuration(e) + (src ? ", from " + src : "") + ")" : src ? " (from " + src + ")" : ""}.`;
}
// One line about an effect: to everyone when its target's token is on the map for all to see (and only to the screens that
// can see it), to the DM alone when the token is hidden or the effect was put on in secret.
function effectSay(e, text) {
  const t = effectToken(e.targetId);
  if (!t || t.hidden || (e.note && e.note.secret)) chat({ sys: true, secret: true, text: "🔒 " + text });
  else chat({ sys: true, text }, { parts: [[[t.id]]] });
}
// Effects that have ended: said, and kept (the newest EFFECT_ENDED) with the reason for the DM. said: the reason a line
// players can read gives instead, when the reason names something they may not know of.
function effectsEnded(gone, reason, said) {
  const fx = state.effects; if (!fx) return;
  for (const e of gone) {
    const why = typeof reason === "function" ? reason(e) : reason, t = effectToken(e.targetId);
    const target = t ? t.name : (e.note && e.note.target) || "a token that has left";
    fx.ended.push({ instanceId: e.instanceId, ...(t ? { tokenId: t.id } : {}), name: effectName(e), target, source: (e.note && e.note.source) || "the DM", duration: effectDuration(e), reason: why, at: Date.now() });
    const told = said != null && effectPublic(e) ? said : why; // said "": the players' line gives no reason
    effectSay(e, `${effectName(e)} on ${target} has ended${told ? ": " + told : ""}.`);
  }
  fx.ended = fx.ended.slice(-EFFECT_ENDED);
}
function effectDrop(gone, reason) {
  if (!gone.length) return;
  const ids = new Set(gone.map(e => e.instanceId)), fx = state.effects;
  fx.ledger = { ...fx.ledger, effects: fx.ledger.effects.filter(e => !ids.has(e.instanceId)) };
  effectsEnded(gone, reason);
}
// An event for some targets (ledger ids): every effect it ends goes, with the reason, and limited uses it brings back are
// regained. Answers how many ended (effectEventCounts: also how many regained uses).
function effectEvent(event, targets, reason) { return effectEventCounts(event, targets, reason).ended; }
function effectEventCounts(event, targets, reason) {
  const fx = state.effects; if (!fx) return { ended: 0, regained: 0 };
  const before = fx.ledger.effects; let l = fx.ledger;
  for (const k of new Set(targets.filter(Boolean))) l = effectsEngine().processEvent(l, { event, targetId: k });
  const kept = new Set(l.effects.map(e => e.instanceId)), gone = before.filter(e => !kept.has(e.instanceId));
  fx.ledger = l; effectsEnded(gone, reason);
  // limited uses regained on their recovery event, said as an end is (to whoever may know of the effect)
  const was = new Map(before.map(e => [e.instanceId, e.remaining]));
  let regained = 0;
  for (const e of l.effects) if (e.definition.resource && was.has(e.instanceId) && e.remaining > was.get(e.instanceId)) {
    const t = effectToken(e.targetId); regained++;
    effectSay(e, `${effectName(e)} on ${t ? t.name : (e.note && e.note.target) || "a token"}: uses back to ${e.remaining} (${reason}).`);
  }
  return { ended: gone.length, regained };
}
// After every action (act): effects follow their targets to other rooms, leave with them, and count the rounds.
function effectsTick() {
  const fx = state.effects; if (!fx) return;
  const E = effectsEngine(), clockOf = map => fx.clocks[effectClockId(map)] || (fx.clocks[effectClockId(map)] = { map, clock: 0 });
  concentrationChecks(); // a concentration its creature can no longer hold ends, with every effect it holds
  effectDeaths(); // a creature that has died: what ends on death ends, once
  effectDrop(fx.ledger.effects.filter(e => !effectTargetKnown(e.targetId)), "its target left the game");
  for (const e of fx.ledger.effects) {
    const t = effectToken(e.targetId);
    if (!t || e.clock === undefined || e.clock === effectClockId(t.map) || typeof t.map !== "string") continue;
    const from = fx.clocks[e.clock];
    fx.ledger = E.rebase(fx.ledger, e.instanceId, { clock: effectClockId(t.map), round: clockOf(t.map).clock, fromRound: from ? from.clock : 0 });
  }
  for (const [map, it] of Object.entries(state.init || {})) {
    const c = clockOf(map), round = Number.isSafeInteger(it.round) && it.round >= 1 ? it.round : 1;
    // whose turn ended and whose started: the end first, then the new round, then the start
    const step = effectTurnStep(c, it, round);
    if (step.end) effectTurn(step.end, "end");
    if (c.round === undefined) c.round = round; // a new fight: its first round is no new round for effects put on before it
    else if (round > c.round) { // the DM stepping back and forward again does not count a round twice
      c.clock += round - c.round; c.round = round;
      const before = fx.ledger.effects;
      fx.ledger = E.advanceRound(fx.ledger, c.clock, effectClockId(map));
      const kept = new Set(fx.ledger.effects.map(e => e.instanceId));
      effectsEnded(before.filter(e => !kept.has(e.instanceId)), e => effectDuration(e) + (e.definition.duration.rounds === 1 ? " is" : " are") + " up");
    }
    if (step.start) effectTurn(step.start, "start");
  }
  for (const [id, c] of Object.entries(fx.clocks)) {
    if (!state.init[c.map]) { delete c.round; delete c.turn; }
    if (c.round === undefined && !fx.ledger.effects.some(e => e.clock === id)) delete fx.clocks[id];
  }
  concentrationChips();
  fx.ledger = { ...fx.ledger, seen: fx.ledger.seen.slice(-EFFECT_SEEN) };
  if (effectsIdle(fx)) delete state.effects;
}
// A fight starts (initRoll, initAsk): its first round is round 1 again for the room's counter, and the turn of whoever goes
// first is a turn that starts (turn null: effectTurnStep fires it).
function effectsNewFight(map) {
  const fx = state.effects; if (!fx) return;
  const c = fx.clocks[effectClockId(map)] || (fx.clocks[effectClockId(map)] = { map, clock: 0 });
  delete c.round; c.turn = null;
}
// Turns (an effect "until the start or end of a creature's next turn", effects.js processTurn). c.turn: the round the room's
// tracker has reached, whose turn it is (now: a token id) and the turns that have started and ended in that round. A turn
// starts only when the tracker reaches a creature whose turn has not started yet in the newest round reached, and the one
// before it then ends; stepping back, and forward again over turns that have started, fires nothing. Answers { end, start }
// (token ids). Without a record (effects first put on in the middle of a fight) the place is only noted.
function effectTurnStep(c, it, round) {
  if (it.waiting || !Array.isArray(it.order) || !it.order.length) return {};
  const cur = it.order[it.turn], X = cur && typeof cur.tokenId === "string" ? cur.tokenId : null, t = c.turn;
  if (!X) return {};
  if (t === undefined) { c.turn = { round, now: X, started: [X], ended: [] }; return {}; }
  if (t === null) { c.turn = { round, now: X, started: [X], ended: [] }; return { start: X }; }
  if (round < t.round) return {};
  const end = t.ended.includes(t.now) ? null : t.now;
  if (round > t.round) { c.turn = { round, now: X, started: [X], ended: [] }; return { end, start: X }; }
  if (X === t.now || t.started.includes(X)) return {};
  if (end) t.ended.push(end);
  t.started.push(X); t.now = X;
  t.started = t.started.slice(-500); t.ended = t.ended.slice(-500);
  return { end, start: X };
}
// A token's turn starts or ends: the effects timed on it end (effects.js processTurn), said with the reason.
function effectTurn(tokenId, at) {
  const fx = state.effects, t = state.tokens.find(x => x.id === tokenId), k = effectTarget(t);
  if (!fx || !k || !EFFECT_ID.test(k)) return;
  const r = effectsEngine().processTurn(fx.ledger, { creature: k, at });
  fx.ledger = r.ledger;
  // the players' line names the creature only when they may know of it
  effectsEnded(r.expired, "the " + at + " of " + t.name + "'s turn", t.hidden ? "its time is up" : null);
}
// The creatures that are dead now (ledger ids): a hero or NPC with three failed death saves, a monster at 0 hit points.
function effectDead(k) {
  if (k.startsWith("sheet:")) {
    const sh = state.sheets.find(s => s.id === k.slice(6)); if (!sh) return false;
    return sh.role === "monster" ? Number.isFinite(sh.hp) && sh.hp <= 0 : !!(sh.death && sh.death.f >= 3);
  }
  const t = state.tokens.find(x => x.id === k.slice(6));
  return !!t && isFoeToken(t) && Number.isFinite(t.hpMax) && Number.isFinite(t.hp) && t.hp <= 0;
}
function effectDeadNow() {
  const all = [...state.sheets.map(s => "sheet:" + s.id), ...state.tokens.filter(t => !t.sheetId).map(t => "token:" + t.id)];
  return all.filter(k => EFFECT_ID.test(k) && effectDead(k)).slice(-500);
}
// Death as an event: each creature that has died since the last action, once (state.effects.dead remembers who is dead).
function effectDeaths() {
  const fx = state.effects, now = effectDeadNow(), before = new Set(fx.dead || []);
  for (const k of now) if (!before.has(k)) effectEvent("death", [k], "death");
  if (now.length) fx.dead = now; else delete fx.dead;
}
// The words that refuse a definition the tabletop cannot run in play, or null.
function effectNotLive(d) {
  for (const ev of [...d.removeOn, ...(d.duration.kind === "event" ? [d.duration.event] : [])])
    if (!EFFECT_LIVE.events.includes(ev)) return `The tabletop does not end effects on ${EFFECT_EVENT_WORDS[ev]} yet.`;
  // limited uses (effectSpend): a bonus die for one roll, or a use that gives a spell or ability the DM rules on. Never a
  // passive number: that would count on every roll while uses are left, or never while none are.
  if (d.resource) {
    for (const o of d.operations) {
      if (o.kind === "bonus-die" || (o.kind === "grant" && ["spell", "ability"].includes(o.category))) continue;
      return `An effect with limited uses holds bonus dice ("bonus-die") and uses that give a spell or ability ("grant") only: "${o.kind}${o.stat ? " " + o.stat : o.category ? " " + o.category : ""}" would be a lasting modifier. Put that on as an effect without uses.`;
    }
    return null;
  }
  for (const o of d.operations) {
    if (o.kind === "roll-mode") continue;
    if (o.kind === "add" && EFFECT_LIVE.add.includes(o.stat)) continue;
    if (["set", "minimum", "maximum"].includes(o.kind) && EFFECT_LIVE.bound.includes(o.stat)) continue;
    return `The tabletop does not apply "${o.kind}${o.stat ? " " + o.stat : o.damage ? " " + o.damage : o.category ? " " + o.category : ""}" in play yet. ` +
      "It applies advantage and disadvantage, additions to attack rolls, saving throws, ability checks and initiative, and AC and speed.";
  }
  return null;
}
// effectApply: a token, a definition, an optional source token, an optional instance id (a repeated request with the same id
// changes nothing) and secret. concentration: "new" (a new casting by the source token: any concentration it held ends, with
// its effects) or the id of the source's casting now (one more target of the same casting). Answers the words for the DM.
function effectApply(t, a) {
  const E = effectsEngine(), target = effectTarget(t);
  if (!EFFECT_ID.test(target)) throw Error(`${t.name || "This token"} cannot hold effects: its id is not one the effects ledger can keep. Make the sheet or token again.`);
  let d; try { d = E.normalizeDefinition(a.effect); } catch (e) { throw Error("That is not an effect the tabletop can use: " + e.message + "."); }
  const off = effectNotLive(d); if (off) throw Error(off);
  const src = a.sourceId == null || a.sourceId === "" ? null : state.tokens.find(s => s.id === a.sourceId);
  if (a.sourceId != null && a.sourceId !== "" && !src) throw Error("The source token is no longer on the map.");
  const sourceId = src ? effectTarget(src) : "dm";
  if (!EFFECT_ID.test(sourceId)) throw Error("The source token's id is not one the effects ledger can keep.");
  if (d.duration.kind === "turn" && d.duration.of === "source" && !src) throw Error("An effect that ends on its source's turn needs a source token: the DM has no turn.");
  const instanceId = a.instanceId == null || a.instanceId === "" ? "fx-" + crypto.randomUUID() : a.instanceId;
  if (typeof instanceId !== "string" || !EFFECT_ID.test(instanceId)) throw Error("An effect's instance id is 1 to 120 letters, digits, '.', '_', ':' or '-'.");
  if (state.effects && state.effects.ledger.seen.includes(instanceId)) return `That effect (${instanceId}) was already put on: nothing changed.`;
  const fx = state.effects || { ledger: E.createLedger(), clocks: {}, ended: [] };
  if (fx.ledger.effects.length >= EFFECT_LIMIT) throw Error(`The game holds ${EFFECT_LIMIT} active effects at most. Take some off first.`);
  const clock = effectClockId(t.map), c = fx.clocks[clock], name = d.name || d.id;
  // held by concentration: the casting it joins, or the new one it starts
  const held = a.concentration == null || a.concentration === "" ? null : effectHeldBy(src, a, name, fx);
  const note = { target: String(t.name || "").replace(/[<>]/g, "").trim().slice(0, 60) || null, source: src ? String(src.name || "").replace(/[<>]/g, "").trim().slice(0, 60) || null : null, secret: a.secret === true };
  // tried first on the ledger as it will be (a new casting takes the old casting's effects off), so a refusal changes nothing
  const base = held && held.ending ? E.removeLinked(fx.ledger, held.ending.id).ledger : fx.ledger;
  const opts = { instanceId, targetId: target, sourceId, round: c ? c.clock : 0, clock, note, ...(held ? { link: held.id } : {}) };
  const r = E.applyEffect(base, d, opts);
  if (r.status === "applied") {
    try { E.summarizeEffects(r.ledger, target); } catch (e) { throw Error(`${name} cannot go on ${t.name}: it conflicts with an effect already there (${e.message}).`); }
  }
  if (r.status === "blocked") {
    const made = effectsMade(); made.clocks[clock] = made.clocks[clock] || { map: t.map, clock: 0 };
    made.ledger = { ...made.ledger, seen: [...made.ledger.seen, instanceId] };
    return `${t.name} already has an effect of the group "${d.group}", which does not stack: ${name} was not put on.`;
  }
  const made = effectsMade(); made.clocks[clock] = made.clocks[clock] || { map: t.map, clock: 0 };
  if (held && held.start) concentrationBegin(held.start); // ends the old casting with its effects first
  const now = E.applyEffect(made.ledger, d, opts);
  made.ledger = now.ledger;
  const e = now.ledger.effects.at(-1);
  // a secret effect that replaces a public one is not named in the line the players read
  effectsEnded(now.replaced, "replaced by " + name, effectPublic(e) ? null : "replaced by another effect");
  effectSay(e, effectStartLine(e, t.name));
  return `${name} is on ${t.name}${held ? `, held by ${src.name}'s concentration` : ""}.`;
}
// What the active effects do to a token's numbers: AC and speed before and after, and each roll's bonus and advantage.
function effectNumbers(t) {
  const out = {}, sh = t.sheetId && state.sheets.find(s => s.id === t.sheetId);
  if (sh && Number.isFinite(sh.ac)) { const ac = effectStat(t, "ac", sh.ac); if (ac.names.length) out.ac = { base: sh.ac, value: ac.value }; }
  const own = sh && Number.isFinite(sh.speed) ? sh.speed : 30, sp = effectStat(t, "speed", own);
  if (sp.names.length) out.speed = { base: own, value: Math.max(0, sp.value) };
  for (const kind of ["attack", "check", "save", "initiative"]) {
    const r = effectRoll(kind, t); if (!r) break;
    const mode = r.advantage.length && r.disadvantage.length ? null : r.advantage.length ? "adv" : r.disadvantage.length ? "dis" : null;
    if (r.bonus || mode) (out.rolls = out.rolls || {})[kind] = { bonus: r.bonus, mode };
  }
  return out;
}
// What an effect does, in words, one line per operation: "+2 AC", "advantage on attack rolls", "speed 0 ft".
const EFFECT_STAT_WORDS = { ac: "AC", speed: "speed", attack: "attack rolls", saves: "saving throws", abilityChecks: "ability checks", initiative: "initiative" };
const EFFECT_ROLL_WORDS = { attack: "attack rolls", check: "ability checks", save: "saving throws", initiative: "initiative", "death-save": "death saving throws" };
function effectDoes(e) {
  return e.definition.operations.map(o => {
    const stat = EFFECT_STAT_WORDS[o.stat] || o.stat, ft = o.stat === "speed" ? " ft" : "";
    if (o.kind === "roll-mode") return o.mode + " on " + (EFFECT_ROLL_WORDS[o.roll] || o.roll);
    if (o.kind === "add") return ["ac", "speed"].includes(o.stat) ? effectSign(o.value) + ft + " " + stat : effectSign(o.value) + " to " + stat;
    if (o.kind === "set") return stat + " " + o.value + ft;
    if (o.kind === "minimum") return stat + " at least " + o.value + ft;
    if (o.kind === "maximum") return stat + " at most " + o.value + ft;
    if (o.kind === "bonus-die") return "a " + o.die + " added to one " + effectList(o.rolls.map(r => EFFECT_BONUS_WORDS[r])) + " per use";
    if (o.kind === "grant") return "each use: the " + o.category + " " + o.id;
    return o.kind;
  });
}
const EFFECT_BONUS_WORDS = { attack: "attack roll", check: "ability check", save: "saving throw" };
const effectList = a => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " or " + a.at(-1);
// Limited uses, in words: "2 of 3 uses left, back on a long rest".
const EFFECT_RECOVERY_WORDS = { "short-rest": "back on a short or long rest", "long-rest": "back on a long rest", "encounter-end": "back at the end of a fight", never: "not regained" };
function effectUses(e) {
  const r = e.definition.resource; if (!r) return null;
  const die = (e.definition.operations.find(o => o.kind === "bonus-die") || {}).die;
  return { remaining: e.remaining, max: r.max, recovery: r.recovery, ...(die ? { die } : {}), words: `${e.remaining} of ${r.max} ${r.max === 1 ? "use" : "uses"} left, ${EFFECT_RECOVERY_WORDS[r.recovery]}` };
}
// Who may spend a use of an effect: the DM; the player of the hero or companion it is on, while it is public (effectPublic).
function effectMaySpend(e, dm, who) {
  if (dm) return true;
  const t = effectToken(e.targetId);
  return !!t && effectPublic(e) && effectOwnedBy(t, who);
}
// effectSpend: one use of a limited-use effect (effects.js useEffect), spent once per useId. roll: the kind of d20 roll its
// bonus die is added to (the roll action), or null (effectUse: after a roll, or a use that gives a spell or ability). The
// server checks who may spend it, that it has a use left, and (roll) that its die is for that roll; a refusal changes
// nothing. A use of a "never" effect that leaves none ends it. Answers { status: "spent" | "duplicate", e, die } (die: the
// bonus die it adds, or null).
// The useId is the sender's own (by: "dm" or the player's name): the same useId from someone else, or for another effect,
// is refused, never taken for a repeat. check(e): more to check before the use is spent (a roll it is added to).
function effectSpend(instanceId, useId, { dm, who, roll = null, check = null }) {
  const fx = state.effects, e = fx && fx.ledger.effects.find(x => x.instanceId === instanceId);
  if (typeof useId !== "string" || !EFFECT_ID.test(useId)) throw Error("A use needs its own useId: 1 to 120 letters, digits, '.', '_', ':' or '-'.");
  const by = dm ? "dm" : String(who || "").replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, 60) || "someone";
  const prior = fx && (fx.ledger.spent || []).find(s => s.useId === useId);
  if (prior && (prior.instanceId !== instanceId || prior.by !== by)) throw Error("That useId was already used for another request: send a new one.");
  if (prior) return { status: "duplicate", e: e || null, die: null };
  if (!e || !effectMaySpend(e, dm, who)) throw Error("That effect is not one you can use: it has ended, or it is not on your hero.");
  if (check) check(e);
  let r; try { r = effectsEngine().useEffect(fx.ledger, instanceId, { useId, roll, by }); }
  catch (err) { throw Error(`${effectName(e)}: ${err.message === "No uses left" ? "no uses left" + (e.definition.resource && e.definition.resource.recovery !== "never" ? " (" + EFFECT_RECOVERY_WORDS[e.definition.resource.recovery] + ")" : "") : err.message.toLowerCase()}.`); }
  fx.ledger = r.ledger;
  const die = roll ? effectsEngine().bonusDie(r.effect, roll) : (r.effect.definition.operations.find(o => o.kind === "bonus-die") || {}).die || null;
  return { status: "spent", e: r.effect, die };
}
// After a use is said: an effect whose uses are not regained ends with its last one.
function effectSpentOut(use) {
  if (use && use.status === "spent" && use.e.remaining === 0 && use.e.definition.resource.recovery === "never") effectDrop([use.e], "its last use was spent");
}
// The roll action's useEffect: checked before anything is rolled. The roll needs a token (rollContext) the effect is on,
// and a secret effect's die (or one on a hidden token) goes only on the DM's secret roll, so the dice never tell players of it.
function rollUse(a, ctx, rules, hush, dm, who) {
  if (!ctx || !rules) throw Error("A bonus die is added to a d20 roll for a token: an attack roll, ability check or saving throw (\"Hero A: Wisdom save\").");
  const e = state.effects && state.effects.ledger.effects.find(x => x.instanceId === a.useEffect);
  if (e && e.targetId !== effectTarget(ctx.token)) throw Error(`${effectName(e)} is not on ${ctx.name}: its bonus die is for the creature it is on.`);
  if (e && dm && !hush && !effectPublic(e)) throw Error(`${effectName(e)} is secret (or its token is hidden): add its die to a secret roll only, so players are not told of it.`);
  return effectSpend(a.useEffect, a.useId, { dm, who, roll: ctx.kind });
}
// A bonus die added after the roll (effectUse rollId): the 2014 rules allow it once the d20 is seen, before the outcome is
// declared. The tabletop cannot see the DM declare it, so only a creature's newest d20 roll made with the roll action takes
// one, within EFFECT_LATE_MS of being rolled; a newer roll of that creature closes the older one. Kept in memory only: a
// restart closes them all. Each effect adds its die to a roll once; different effects (a bard's die and a cleric's) may both.
const effectRolls = new Map(), effectNewest = new Map(), EFFECT_LATE_MS = 120000; // rollId -> roll; creature -> its newest rollId
function effectRollMade(ctx, r, entry, use) {
  const target = effectTarget(ctx.token); if (!EFFECT_ID.test(target)) return;
  const rollId = "roll-" + crypto.randomUUID(); entry.rollId = rollId;
  effectNewest.set(target, rollId);
  effectRolls.set(rollId, { rollId, target, kind: ctx.kind, total: r.total, nat: r.nat, label: entry.label || "A roll", at: Date.now(),
    secret: !!entry.secret, channel: { ...(entry.to ? { to: entry.to } : {}), ...(entry.group ? { group: entry.group, groupName: entry.groupName } : {}), ...(entry.toDM ? { toDM: true } : {}) },
    added: new Set(use && use.e ? [use.e.instanceId] : []) });
  while (effectRolls.size > 200) { const old = effectRolls.keys().next().value; const rec = effectRolls.get(old); effectRolls.delete(old); if (effectNewest.get(rec.target) === old) effectNewest.delete(rec.target); }
}
// The roll a late bonus die goes on (rollId, or "latest": the newest roll of the creature the effect is on), checked.
function effectLateRoll(e, rollId) {
  const rec = effectRolls.get(rollId === "latest" ? effectNewest.get(e.targetId) : rollId);
  const name = effectName(e);
  if (!rec) throw Error(`${name}: there is no roll to add it to. Roll first (an attack roll, ability check or saving throw for the creature it is on), then use it.`);
  if (rec.target !== e.targetId) throw Error(`${name} is not on the creature that made that roll.`);
  if (effectNewest.get(rec.target) !== rec.rollId) throw Error(`${name}: that roll is no longer the newest of its creature; add the die to the newest roll only.`);
  if (Date.now() - rec.at > EFFECT_LATE_MS) throw Error(`${name}: that roll was made more than ${EFFECT_LATE_MS / 60000} minutes ago; its outcome is settled.`);
  if (!effectsEngine().bonusDie(e, rec.kind)) throw Error(`${name}: that effect gives no bonus die for this roll.`);
  if (rec.added.has(e.instanceId)) throw Error(`${name} was already added to that roll.`);
  if (!rec.secret && !effectPublic(e)) throw Error(`${name} is secret (or its token is hidden): add its die to a secret roll only, so players are not told of it.`);
  return rec;
}
// An effect the players may know of: not put on in secret, on a token on the map that is not hidden.
function effectPublic(e) { const t = effectToken(e.targetId); return !!t && !t.hidden && !(e.note && e.note.secret); }
// Whose an effect's token is: a hero's player, for a companion its hero's player.
function effectOwnedBy(t, name) {
  const sh = t && t.sheetId && state.sheets.find(s => s.id === t.sheetId);
  return !!sh && !!name && (sh.role ? companionOwner(t) === name : sh.owner === name);
}
// The same for a screen: its hero's, or its hero's companion's.
function effectMine(c, t) {
  const sh = t && t.sheetId && state.sheets.find(s => s.id === t.sheetId), hero = sh && sh.role ? companionHero(sh) : sh;
  return !!hero && ownHero(c, hero);
}
// What a screen is sent. The DM: every active effect (source, target, duration, rounds left, what it does, secret) and the
// ended ones with their reasons. A player, only of public effects (effectPublic) on the tokens that screen is sent (tokens:
// the tokens of its view, so never a hidden one or one its hero cannot see) in the room it is in, or its own: onTokens, the names on each token, for the
// marks on the map; active, the whole of each effect on the player's own heroes and companions (source, duration, rounds
// left, what it does). Nobody else's operations, numbers or durations, and nothing secret.
function effectsView(c, sight, tokens) {
  const fx = state.effects; if (!fx) return {};
  const shown = e => { const t = effectToken(e.targetId); return { instanceId: e.instanceId, id: e.definition.id, name: effectName(e), tokenId: t ? t.id : null, map: t ? t.map : null,
    target: t ? t.name : (e.note && e.note.target) || null, source: (e.note && e.note.source) || "the DM", duration: effectDuration(e), roundsLeft: effectRoundsLeft(e), does: effectDoes(e),
    ...(e.definition.resource ? { uses: effectUses(e) } : {}) }; };
  if (c.dm) {
    const numbers = {}, conc = typeof concentrationView === "function" ? concentrationView(c) : {};
    for (const e of fx.ledger.effects) { const t = effectToken(e.targetId); if (t && !numbers[t.id]) numbers[t.id] = effectNumbers(t); }
    return { effects: { active: fx.ledger.effects.map(e => ({ ...shown(e), operations: e.definition.operations, stack: e.definition.stack, group: e.definition.group,
      removeOn: e.definition.removeOn, ...(e.note && e.note.secret ? { secret: true } : {}), ...(e.link ? { concentration: e.link } : {}) })), numbers, ended: fx.ended, ...conc } };
  }
  // only the room this screen is in (its chosen hero's, else its player's heroes' rooms, else the table's) and its own
  // heroes and companions wherever they are: a token of another room is sent for the party, its effects are not
  const hero = typeof doorHero === "function" ? doorHero(c) : null;
  const rooms = new Set(hero ? [hero.room] : state.sheets.filter(s => !s.role && ownHero(c, s)).map(s => s.room));
  rooms.delete(undefined); rooms.delete(null); if (!rooms.size) rooms.add(state.map);
  const sent = new Set((tokens || []).filter(t => rooms.has(t.map) || effectMine(c, t)).map(t => t.id)), onTokens = {};
  const pub = fx.ledger.effects.filter(effectPublic).map(e => [e, effectToken(e.targetId)]).filter(([, t]) => sent.has(t.id));
  for (const [e, t] of pub) { const list = onTokens[t.id] || (onTokens[t.id] = []); if (!list.includes(effectName(e))) list.push(effectName(e)); }
  // the source is named only when this screen may know it: the DM, or a token it is sent
  const sourceKnown = e => { if (e.sourceId === "dm") return true; const src = effectToken(e.sourceId); return !!src && sent.has(src.id); };
  const mine = pub.filter(([, t]) => effectMine(c, t)).map(([e]) => { const v = shown(e); if (!sourceKnown(e)) delete v.source; return v; });
  const out = { ...(pub.length ? { ...(mine.length ? { active: mine } : {}), onTokens } : {}), ...(typeof concentrationView === "function" ? concentrationView(c, sent) : {}) };
  return Object.keys(out).length ? { effects: out } : {};
}
// effectSecret: the DM marks an effect secret or public. Made public, it is announced to those who can see its token;
// made secret, it is no longer sent to players (what was said before stays said).
function effectMark(e, secret) {
  const fx = state.effects, note = { ...(e.note || {}) };
  if (!!note.secret === secret) return false;
  if (secret) note.secret = true; else delete note.secret;
  fx.ledger = { ...fx.ledger, effects: fx.ledger.effects.map(x => x.instanceId === e.instanceId ? { ...x, note } : x) };
  const now = fx.ledger.effects.find(x => x.instanceId === e.instanceId), t = effectToken(e.targetId);
  if (!secret && t) effectSay(now, effectStartLine(now, t.name));
  return true;
}

// ---------- concentration in play (engine/concentration-2014.js) ----------
// state.effects.concentration: who concentrates on what, one casting per creature (by ledger id, as effects are targeted),
// each with its own id. The effects of a casting are linked to that id (effectApply concentration) and all come off, on every
// target, when it ends; so do the effects from that creature that end "on the end of its source's concentration".
// - Ends: the DM (concentrationEnd), a new casting by the same creature, a failed Constitution save, an incapacitating
//   condition, 0 hit points, death, the creature leaving the game (concentrationChecks after every action).
// - Damage (sheetHp, encounterHP, a confirmed monster attack, the DM lowering a token's hit points) asks for one save at
//   DC max(10, half the damage). A hero with a player, whose concentration is not secret and whose token is not hidden, is
//   asked through the requested-save flow (encounterRolls, rolled under its conditions and effects); every other save the
//   DM answers from the token card (concentrationSave). An answer for a casting that has ended changes nothing.
// - Who is told: visibility "secret" (the DM alone), "indicator" (the default: everybody who can see the token sees the
//   concentrating chip, which the server sets and clears; the spell's name only the DM and the creature's own player) or
//   "named" (the name too, to those who can see the token).
function concentrationTable() { const fx = state.effects; return fx && fx.concentration ? fx.concentration : concentrationEngine().createTable(); }
const concentrationWho = rec => { const t = effectToken(rec.creature); return t ? t.name : rec.source || "a creature that has left"; };
// The player of the creature that concentrates: a hero's, for a companion its hero's.
function concentrationOwner(rec) {
  if (!rec.creature.startsWith("sheet:")) return null;
  const sh = state.sheets.find(s => s.id === rec.creature.slice(6)); if (!sh) return null;
  return sh.role ? (companionHero(sh) || {}).owner || null : sh.owner || null;
}
// A line about a concentration: full (with the spell's name) to whoever may know it, short (without) to the others.
function concentrationSay(rec, full, short) {
  const t = effectToken(rec.creature);
  if (!t || t.hidden || rec.visibility === "secret") { chat({ sys: true, secret: true, text: "🔒 " + full }); return; }
  if (rec.visibility === "named") { chat({ sys: true, text: full }, { parts: [[[t.id]]] }); return; }
  chat({ sys: true, text: short }, { parts: [[[t.id]]] });
  chat({ sys: true, secret: true, text: "🔒 " + full });
  const owner = concentrationOwner(rec); if (owner) chat({ sys: true, to: [owner], text: full });
}
// effectApply's concentration: { id } (the casting the effect joins), with start (the new casting's record) and ending
// (the casting it replaces) for "new".
function effectHeldBy(src, a, name, fx) {
  if (!src) throw Error("An effect held by concentration needs its source: the token that concentrates on it.");
  const k = effectTarget(src), table = fx.concentration, cur = table && table.by[k];
  if (!EFFECT_ID.test(k)) throw Error("The source token's id is not one the effects ledger can keep.");
  if (a.concentration === "new") {
    const id = a.concentrationId == null || a.concentrationId === "" ? "conc-" + crypto.randomUUID() : a.concentrationId;
    if (typeof id !== "string" || !EFFECT_ID.test(id)) throw Error("A concentration id is 1 to 120 letters, digits, '.', '_', ':' or '-'.");
    if (table && table.seen.includes(id)) { if (cur && cur.id === id) return { id }; throw Error("That concentration has already ended."); }
    const cannot = concentrationBroken(k); if (cannot) throw Error(`${src.name} cannot concentrate: ${cannot}.`);
    return { id, start: { id, creature: k, name, visibility: a.secret === true ? "secret" : "indicator", since: Date.now(), source: src.name }, ending: cur || null };
  }
  if (typeof a.concentration === "string" && cur && cur.id === a.concentration) return { id: cur.id };
  throw Error(`${src.name} is not concentrating on that casting now. Start a new one ("new").`);
}
// A creature starts concentrating (rec: concentration-2014.js begin's record). Whatever it concentrated on before ends
// first. Answers false when that id was started before (nothing changes).
function concentrationBegin(rec) {
  const fx = effectsMade(), C = concentrationEngine(), table = concentrationTable();
  if (table.seen.includes(rec.id)) return false;
  const cur = table.by[rec.creature];
  if (cur) concentrationEnd(rec.creature, "it began concentrating on " + rec.name, "it began concentrating on something else");
  fx.concentration = C.begin(fx.concentration || C.createTable(), rec).table;
  const now = fx.concentration.by[rec.creature], who = concentrationWho(now);
  concentrationSay(now, `${who} is concentrating on ${now.name}.`, `${who} is concentrating.`);
  return true;
}
// A creature's concentration ends: every effect it holds comes off its targets, the creature's effects that end with its
// concentration end, its saves still asked for are cancelled and the concentrating chip comes off. why: the reason for the
// DM (and for whoever may know the spell); said: the reason for the others. Answers the record that ended, or null.
function concentrationEnd(k, why, said) {
  const fx = state.effects; if (!fx || !fx.concentration) return null;
  const r = concentrationEngine().end(fx.concentration, k); if (!r.ended) return null;
  const rec = r.ended, who = concentrationWho(rec), E = effectsEngine();
  fx.concentration = r.table;
  const open = rec.visibility !== "secret" && effectToken(k) && !effectToken(k).hidden;
  const lk = E.removeLinked(fx.ledger, rec.id); fx.ledger = lk.ledger;
  effectsEnded(lk.removed, `${who}'s concentration on ${rec.name} ended (${why})`, !open ? "" : rec.visibility === "named" ? null : `${who}'s concentration ended`);
  // the effects from this creature that last until its concentration ends
  const before = fx.ledger.effects; let l = fx.ledger;
  for (const target of new Set(before.filter(e => e.sourceId === k).map(e => e.targetId))) l = E.processEvent(l, { event: "concentration-end", targetId: target, sourceId: k });
  const kept = new Set(l.effects.map(e => e.instanceId)); fx.ledger = l;
  effectsEnded(before.filter(e => !kept.has(e.instanceId)), `${who}'s concentration ended`, open ? null : "");
  for (const q of state.encounterRolls) if (q.status === "pending" && q.concentration && q.concentration.id === rec.id) q.status = "cancelled";
  const t = effectToken(k); if (t && Array.isArray(t.conds)) t.conds = t.conds.filter(c => c !== "concentrating");
  concentrationSay(rec, `${who}'s concentration on ${rec.name} has ended: ${why}.`, `${who} is no longer concentrating: ${said || why}.`);
  return rec;
}
// After every action: a concentration its creature can no longer hold ends.
function concentrationBroken(k) {
  if (!effectTargetKnown(k)) return "it left the game";
  if (effectDead(k)) return "it died";
  const t = effectToken(k), sh = k.startsWith("sheet:") ? state.sheets.find(s => s.id === k.slice(6)) : null;
  const hp = sh ? sh.hp : t && Number.isFinite(t.hpMax) ? t.hp : null;
  if (Number.isFinite(hp) && hp <= 0) return "it dropped to 0 hit points";
  const b = t && concentrationEngine().breaker(t.conds); if (b) return "it is " + b;
  return null;
}
function concentrationChecks() {
  for (const rec of Object.values(concentrationTable().by)) { const why = concentrationBroken(rec.creature); if (why) concentrationEnd(rec.creature, why); }
}
// The concentrating chip on the token of each creature that concentrates (not in secret): set by the server, so it is no
// second record of its own. A chip the DM sets by hand on a token that is not concentrating stays a label.
function concentrationChips() {
  for (const rec of Object.values(concentrationTable().by)) {
    if (rec.visibility === "secret") continue;
    const t = effectToken(rec.creature);
    if (t && !(Array.isArray(t.conds) && t.conds.includes("concentrating"))) t.conds = tokenConds([...(Array.isArray(t.conds) ? t.conds : []), "concentrating"]);
  }
}
// Damage taken by a creature (ledger id k): a concentrating one is asked for a Constitution save.
function concentrationDamage(k, damage) {
  const fx = state.effects, rec = fx && fx.concentration && k && fx.concentration.by[k];
  if (!rec || !Number.isInteger(damage) || damage < 1) return;
  if (k.startsWith("sheet:") && (state.sheets.find(s => s.id === k.slice(6)) || {}).hp <= 0) return; // down: it just ends (concentrationChecks)
  const C = concentrationEngine(), saveId = "save-" + crypto.randomUUID(), dc = C.saveDc(damage), who = concentrationWho(rec);
  const t = effectToken(k), sh = k.startsWith("sheet:") ? state.sheets.find(s => s.id === k.slice(6)) : null;
  const player = !!sh && !sh.role && !!sh.owner && rec.visibility !== "secret" && !!t && !t.hidden;
  let request = null;
  if (player) {
    const own = require("./client/hero-cues.js").derivedBonus(sh, "save", "con");
    const bonus = own !== null ? own : Math.floor(((sh.abil && sh.abil.con) ?? 10) / 2 - 5) + (2 + Math.floor((sh.level - 1) / 4)) * Number(!!(sh.saves && sh.saves.con));
    request = crypto.randomUUID();
    state.encounterRolls.push({ id: request, sheetId: sh.id, owner: sh.owner, name: sh.name, map: sh.room, label: "Constitution save (concentration)", dc, expr: "1d20" + effectSign(bonus),
      adv: HeroOptions.feats(sh, fightDerived(sh)).has("war-caster") ? "adv" : null, kind: "save", ability: "con", status: "pending", created: Date.now(), concentration: { id: rec.id, save: saveId } });
    state.encounterRolls = state.encounterRolls.slice(-300);
  }
  fx.concentration = C.damaged(fx.concentration, k, { saveId, damage, ...(request ? { request } : {}) }).table;
  chat({ sys: true, secret: true, text: `🔒 ${who} took ${damage} damage while concentrating on ${rec.name}: Constitution save DC ${dc}${player ? ", asked of " + sh.owner : "; answer it on the token card"}.` });
}
// A concentration save answered (the player's requested save, or the DM's). Answers "held", "ended" or "stale" (the casting
// has ended, or the save was answered before).
function concentrationSaved(concentrationId, saveId, passed, detail) {
  const fx = state.effects, C = concentrationEngine(); if (!fx || !fx.concentration) return "stale";
  const rec = C.find(fx.concentration, concentrationId), sv = rec && rec.saves.find(x => x.id === saveId);
  if (!sv) return "stale";
  const r = C.resolve(fx.concentration, { concentrationId, saveId, passed });
  if (r.status === "held") { fx.concentration = r.table; chat({ sys: true, secret: true, text: `🔒 ${concentrationWho(rec)} keeps concentrating on ${rec.name}: Constitution save DC ${sv.dc} passed${detail ? " (" + detail + ")" : ""}.` }); return "held"; }
  concentrationEnd(rec.creature, `it failed a Constitution save (DC ${sv.dc}${detail ? ", " + detail : ""})`, "it failed a Constitution save");
  return "ended";
}
// What a screen is sent of concentration (effectsView): the DM, every one with its saves still asked for; a player, the
// concentration of their own heroes and companions (not secret), and the names of "named" ones on the tokens it is sent.
function concentrationView(c, sent) {
  const list = Object.values(concentrationTable().by); if (!list.length) return {};
  const fx = state.effects, holds = rec => fx.ledger.effects.filter(e => e.link === rec.id).length;
  if (c.dm) return { concentration: list.map(rec => { const t = effectToken(rec.creature); return { id: rec.id, tokenId: t ? t.id : null, map: t ? t.map : null, target: concentrationWho(rec), name: rec.name,
    visibility: rec.visibility, since: rec.since, holds: holds(rec), saves: rec.saves.map(({ id, dc, damage, request }) => ({ id, dc, damage, ...(request ? { request } : {}) })) }; }) };
  const mine = [], named = {};
  for (const rec of list) {
    const t = effectToken(rec.creature); if (rec.visibility === "secret" || !t || t.hidden) continue;
    if (effectMine(c, t)) mine.push({ tokenId: t.id, target: t.name, name: rec.name, saves: rec.saves.length });
    else if (rec.visibility === "named" && sent.has(t.id)) named[t.id] = rec.name;
  }
  return { ...(mine.length ? { concentration: mine } : {}), ...(Object.keys(named).length ? { concentrationOn: named } : {}) };
}

// ---------- actions ----------

// ---------- encounter play: one press does it (engine/encounter-play.js, engine/hero-options.js, client/fight.js) ----------
// A player taps a monster (or "My moves") and is offered only what their own sheet can do there, right now, in plain words;
// the player picks, the server rolls, checks and applies it (the 2014 rules). Before a fight nobody has turn limits. A fight
// starts when a hero does something hostile, when a monster that can see a hero has it within reach of its attack, or when
// an ambush springs; the heroes roll their own initiative. Leaving an enemy's reach, being surprised and being hit while
// holding something that helps are all asked or applied by themselves. The DM's own tools are never limited. Numbers of
// monsters (hit points, Armor Class, saves) never leave the server for a player's screen.
const EncounterPlay = require("./engine/encounter-play.js");
const HeroOptions = require("./engine/hero-options.js");
const AbilityCoverage = require("./engine/ability-coverage.js");
const d20Plus = n => "1d20" + Scaling.sign(Math.round(n) || 0);
const standing = t => !(Number.isFinite(t.hp) && t.hp <= 0);
const heroSheetOf = t => (t && t.sheetId && state.sheets.find(s => s.id === t.sheetId && !s.role)) || null;
const spoken = t => EncounterPlay.theName(t.name, isFoeToken(t));
// one sentence every screen is told, and shows large
function fightSay(text, map) { chat({ sys: true, text: EncounterPlay.capital(text), fight: true, ...(map ? { at: map } : {}) }); }
const fightNote = text => chat({ sys: true, secret: true, text: "🔒 " + text });
// what everybody at the table may see of a monster's die: the number on it and how it went, never its bonuses, armour or health
function tableRoll(t, text) { if (!t.hidden) chat({ sys: true, text: EncounterPlay.capital(text), dice: true, at: t.map }, { parts: [[[t.id]]] }); }
function fightGrid(map) {
  const room = catalog().maps.find(m => m.url === map);
  return thingGrid(map) || { width: 1000, height: 1000, squaresAcross: state.grid[map] || (room && room.cols) || 30 };
}
// what the rules need of a monster: the campaign's own profile, else the tabletop's, else a plain creature
function monsterNumbers(t) {
  const p = packProfileFor(t);
  if (p) {
    if (!CreatureProfiles.tracked(t)) packLock(t, p);
    const s = packShown(t, p);
    return { ac: s.ac, hp: s.hp, saves: s.saves || {}, count: s.attacks || 1, defenses: p.defenses, speed: parseInt(p.speed, 10) || 30,
      wis: p.abilities ? Math.floor((p.abilities.wis - 10) / 2) : 0, ...HeroOptions.senses(p),
      attacks: s.attackList.filter(a => a.expr).map(a => ({ name: a.name, kind: a.kind, reach: a.reach || 5, range: a.range || 60, bonus: a.bonus, expr: a.expr, type: a.damageType || "" })) };
  }
  const data = profileOf(t.name)?.data, whole = t.group && data ? Scaling.build(data, t.group.L) : null;
  if (whole && t.kind !== "villain") { // one of a lair's group the table set down: the group is the fight, not each creature
    const g = Scaling.group(t.group.L, t.group.P, t.group.N), mates = state.tokens.filter(k => k.map === t.map && k.group && k.kind !== "villain" && standing(k));
    const it = (state.init || {})[t.map], count = Scaling.share(g.P, mates.length, Math.max(0, mates.indexOf(t)), it ? it.round : 0);
    return { ac: g.ac, hp: g.hp, saves: whole.saves, count, speed: 30, wis: whole.saves.wis || 0, ...HeroOptions.senses(data), attacks: [{ name: "attack", kind: "melee", reach: 5, bonus: g.atk, expr: g.dmg, type: "" }] };
  }
  const s = data ? Scaling.build(data, monsterL()) : t.kind === "villain" ? villainBase(t) : null;
  const kit = !data && s && typeof villainKit === "function" ? villainKit(t) : null; // the summoning Essences: a longer reach, an attack from afar
  return s ? { ac: s.ac, hp: s.hp, saves: typeof s.saves === "object" ? s.saves : {}, count: s.attacks || s.claws || 1, defenses: s.defenses, speed: 30, wis: (s.saves && s.saves.wis) || 0, ...HeroOptions.senses(data),
    attacks: [{ name: "attack", kind: "melee", reach: 5 + (kit ? kit.reach : 0), bonus: s.atk, expr: s.dmg || s.claw, type: "" }, ...(kit && kit.ranged ? [kit.ranged] : [])] }
    : { ac: 12, hp: t.hpMax || 10, saves: {}, count: 1, defenses: {}, speed: 30, wis: 0, ...HeroOptions.senses(null), attacks: [{ name: "attack", kind: "melee", reach: 5, bonus: 3, expr: "1d6+1", type: "" }] };
}
function monsterReady(t) {
  if (Number.isFinite(t.hp) && t.hpMax) return;
  const n = monsterNumbers(t);
  if (!Number.isFinite(t.hp) || !t.hpMax) { t.hpMax = t.hpMax || n.hp || 10; t.hp = Number.isFinite(t.hp) ? t.hp : t.hpMax; }
}
// damage to a monster; at 0 it is down: its turn leaves the order
function hurtMonster(t, amount) {
  const left = typeof CreatureProfiles === "undefined" ? amount : amount - CreatureProfiles.absorb(t, amount);
  const kit = left >= t.hp && t.hp > 0 && typeof villainKit === "function" ? villainKit(t) : null;
  if (kit && kit.returns > (t.returned || 0)) { // an Essence of his summoning: a Constitution save (5 + the damage) keeps him at 1 hit point, a few times
    t.returned = (t.returned || 0) + 1;
    const r = kit.stand ? null : roll(d20Plus(Scaling.umbraeth(monsterL()).saves)), it = (state.init || {})[t.map] || { round: 0 };
    if (kit.stand) { t.hp = 0; villainHeal(t, it, kit.stand, true); }
    if (kit.stand && t.hp > 0) return ` ${EncounterPlay.capital(spoken(t))} will not fall: the shadow knits itself together again!`;
    if (r && r.total >= 5 + left) { t.hp = 1; return ` ${EncounterPlay.capital(spoken(t))} will not fall: the shadow knits itself together again!`; }
  }
  t.hp = Math.max(0, t.hp - left);
  if (t.hp > 0) return "";
  if (t.kind === "villain") { const raised = state.tokens.filter(k => k.raisedBy === t.id); for (const k of raised) initDrop(state.init[t.map], o => o.tokenId === k.id); if (raised.length) dropTokens(raised); } // what he raised falls with him
  initDrop(state.init[t.map], o => o.tokenId === t.id);
  return ` ${EncounterPlay.capital(spoken(t))} is down!`;
}
// a halfling rolls a 1 again, once
function luckyRoll(derived, expr, mode) {
  const r = roll(expr, mode);
  return r.nat === 1 && ((derived && derived.features) || []).some(f => f.source === "race" && f.id === "lucky") ? roll(expr, mode) : r;
}
function hurtHero(sh, amount, critical) {
  let shaped = "";
  if (typeof Powers !== "undefined") { const s = Powers.soak(sh, amount); amount = s.amount; shaped = s.text; }
  const before = sh.hp, absorbed = Math.min(sh.temp || 0, amount);
  // damage while down is a failed death save (two for a critical hit); as much as all its health again kills outright
  if (before <= 0 && amount > 0) sh.death = { s: 0, f: Math.min(3, ((sh.death || {}).f || 0) + (critical ? 2 : 1)) };
  if (amount - absorbed - Math.max(0, before) >= sh.hpMax) sh.death = { s: 0, f: 3 };
  sh.temp = (sh.temp || 0) - absorbed;
  sh.hp = Math.max(0, sh.hp - (amount - absorbed));
  let held = "";
  if (before > 0 && sh.hp <= 0 && typeof nightGuard === "function") { const g = nightGuard(sh, before, amount - absorbed); if (g) { sh.hp = g.hp; if (g.hp > 0) held = g.text; else shaped += g.text; } }
  // a half-orc's refusal to fall: once until a long rest, by itself
  if (before > 0 && sh.hp <= 0) {
    const derived = fightDerived(sh);
    if (heroFeature(derived, "relentless-endurance")) { const u = powerUses(sh, derived, "relentless-endurance", 1); if (u.left > 0) { u.spend(); sh.hp = 1; held = ` ${sh.name} will not fall: 1 health left!`; } }
  }
  if (!held && before > 0 && sh.hp <= 0 && typeof Powers !== "undefined") held = Powers.dropped(sh);
  sh.rev = (sh.rev || 0) + 1;
  tellOwner(sh, "damage", amount);
  if (amount && typeof concentrationDamage === "function") concentrationDamage("sheet:" + sh.id, amount);
  return shaped + (held || (before > 0 && sh.hp <= 0 ? ` ${sh.name} is knocked down!` : ""));
}
function healHero(sh, amount) {
  const before = sh.hp;
  sh.hp = Math.min(sh.hpMax, Math.max(0, sh.hp) + amount);
  if (before <= 0 && sh.hp > 0) sh.death = { s: 0, f: 0 };
  sh.rev = (sh.rev || 0) + 1;
  tellOwner(sh, "heal", sh.hp - before);
  return sh.hp - before;
}
// What a hero's classes, people and feats give, as the builder's engine works them out. A quick-made hero (no build record)
// is seen as a build of its classes and ability scores, so that its class features are known too.
function fightDerived(sh) {
  try {
    const HeroSpells = require("./engine/hero-spells.js");
    if (sh.build || sh.casting) { const d = HeroSpells.derivedOf(sh, deriveCatalogs()); if (d && sh.build) return d; }
    const build = HeroSpells.buildOf({ ...sh, build: undefined, casting: sh.casting || { spells: [] } });
    return build ? require("./engine/derive-sheet.js").deriveSheet(build, deriveCatalogs()) : null;
  } catch { return null; }
}
const heroFeature = (derived, id) => ((derived && derived.features) || []).find(f => f.id === id) || null;
// an entry on the tracker: the one whose turn it is when it is this token (a thief may have two)
const DM_IDLE_MS = Number(process.env.AUTO_DM_IDLE_MS) || 60000;
var dmActed = 0; // when a DM screen last did something
// Nobody runs the table: no DM screen, or a DM screen whose DM has done nothing for the idle time (noDM, below). What the game
// then does by itself with the monsters stops again at the DM's next action. screenless: no DM screen at all; only then is a
// token ever taken away or hidden again by the game, never one a DM at the table placed or showed.
const alone = () => noDM();
const screenless = () => ![...clients].some(c => c.dm);
const noDM = () => ![...clients].some(c => c.dm) || Date.now() - dmActed > DM_IDLE_MS;
const entryOf = (it, tokenId) => (!it ? null : (it.order[it.turn] && it.order[it.turn].tokenId === tokenId ? it.order[it.turn] : it.order.find(o => o.tokenId === tokenId)) || null);
// limited powers: a builder's hero, and a hand-filled one that has grown (sheet.growth), counts them in sheet.play, where the
// sheet shows them; any other quick-made hero's are counted here until a long rest
function powerUses(sh, derived, id, quickMax) {
  const Build = require("./engine/build-sheet.js");
  const t = (sh.build || sh.growth) && derived ? Build.trackers(derived).find(t => t.group === "feature" && t.key.endsWith(":" + id)) : null;
  if (t) {
    const used = (Build.cleanPlay(sh.play, derived).used[t.key]) || 0;
    return { left: t.max - used, spend(n = 1) { const now = Build.cleanPlay(sh.play, derived).used; sh.play = { used: { ...now, [t.key]: (now[t.key] || 0) + n } }; sh.rev = (sh.rev || 0) + 1; } };
  }
  const used = (((state.fightUses || {})[sh.id]) || {})[id] || 0;
  return { left: quickMax - used, spend(n = 1) { ((state.fightUses = state.fightUses || {})[sh.id] = state.fightUses[sh.id] || {})[id] = used + n; } };
}
// Walks a player's hero square by square with the ordinary move, so walls, doors and movement left count as for a drag.
function walkHero(token, path, sender) {
  for (const p of path) {
    const was = token.x + "," + token.y;
    act({ type: "move", id: token.id, x: p.x, y: p.y }, sender);
    if (token.x + "," + token.y === was) return false;
  }
  return true;
}
const overlaps = (spot, size, o, grid) => {
  const sq = grid.squareSizePx ?? grid.width / grid.squaresAcross;
  return Math.max(Math.abs(spot.x - o.x) * grid.width / sq, Math.abs(spot.y - o.y) * grid.height / sq) < (size + (o.size || 1)) / 2 - 0.25;
};
// anyway: as if nobody stood in the way (whether there is a way at all, not whether a square is free now)
function pathTo(t, target, reach, squares, grid, anyway, lined) { // lined: only a square it can strike from will do
  const others = anyway ? [] : state.tokens.filter(o => o.map === t.map && o !== t && !o.hidden && standing(o));
  const wall = moveBlocker(t);
  return EncounterPlay.walk({ from: t, grid, squares, near: target,
    done: at => EncounterPlay.feet({ ...at, size: t.size }, target, grid) <= reach && (!lined || overLine({ ...t, ...at }, target)),
    free: at => !others.some(o => overlaps(at, t.size || 1, o, grid)),
    blocked: (from, to) => wall({ x: from.x, y: from.y }, to) });
}
// The squares of this turn's walk on the whole way round the walls to the first of these heroes it can get to. That way may
// lead away from them at first. null: there is no way to any of them; []: there is one, and no square to stop on now.
function wayRound(t, targets, reach, squares, grid, lined) {
  for (const k of targets) {
    if (!pathTo(t, k, reach, 40, grid, true, lined).found) continue;
    const whole = pathTo(t, k, reach, 40, grid, false, lined), path = (whole.found ? whole : pathTo(t, k, reach, 40, grid, true, lined)).path.slice(0, squares);
    const others = state.tokens.filter(o => o.map === t.map && o !== t && !o.hidden && standing(o));
    while (path.length && others.some(o => overlaps(path[path.length - 1], t.size || 1, o, grid))) path.pop();
    return path;
  }
  return null;
}
// a way to hurt one of these heroes, by walking there or by a shot from where it stands
function hasWay(m, targets) {
  const grid = fightGrid(m.map), ranged = monsterNumbers(m).attacks.filter(a => a.kind === "ranged");
  return targets.some(k => pathTo(m, k, 5, 40, grid, true).found || ranged.some(a => EncounterPlay.feet(m, k, grid) <= a.range && clearLine(m, k)));
}

// ----- noticing each other -----
// a line from the middle of one to the middle of the other: a big creature's whole body is not what has to fit along it (a
// Large one beside a hero could otherwise neither strike nor throw past the corner its own shoulder touched)
const clearLine = (a, b) => !playerMoveBlocked({ ...a, size: 1 }, { x: b.x, y: b.y });
// A swing or a shot goes over what stands low (a lectern, a rail, a table): only a wall that also stops a look is in its way.
const overLine = (a, b) => !moveBlocker({ ...a, size: 1 }, true)({ x: a.x, y: a.y }, { x: b.x, y: b.y });
const heroBonus = (sh, ability, skill) => require("./client/hero-cues.js").checkBonus(sh, "check", ability, skill);
function passiveSight(sh) {
  // disadvantage on looking (poisoned) takes 5 off, as advantage adds it
  const token = sheetToken(sh), poor = token && (token.conds || []).some(c => c === "poisoned" || c === "frightened") ? 5 : 0;
  const helped = typeof Powers !== "undefined" && Powers.boons(sh).some(b => b.checkAdv && !b.once) ? 5 : 0; // (not advantage made ready for one check)
  return 10 + heroBonus(sh, "wis", "Perception") + (HeroOptions.feats(sh, fightDerived(sh)).has("observant") ? 5 : 0) + helped - poor;
}
const quietOf = sh => { const n = (state.sneak || {})[sh.id]; return Number.isFinite(n) ? n : null; };
function lurkingRoll(m) {
  if (!Number.isFinite(m.stealth)) m.stealth = roll(d20Plus(monsterNumbers(m).stealth)).total;
  return m.stealth;
}
// Whether a monster sees a hero's token: nothing solid between them, light enough for it, and the hero not sneaking past it.
function monsterSees(m, k, grid) {
  const sh = heroSheetOf(k);
  if (!sh || !clearLine(m, k)) return false;
  let dark = false;
  try { dark = !!(state.visionEnabled || {})[m.map] && resolvedMapConfig(m.map).configuration.vision.ambient === "dark"; } catch { /* no setup: light */ }
  if (dark && EncounterPlay.feet(m, k, grid) > 60 && !(state.carriedLights || {})[sh.id]) return false;
  const quiet = quietOf(sh);
  return quiet === null || monsterNumbers(m).passive >= quiet;
}
// how far a monster can strike this turn: a shot's range, or a step up and a swing
const strikeRange = n => Math.max(...n.attacks.map(a => (a.kind === "ranged" ? a.range : a.reach + n.speed)), 5);
// The boss of the ending waits out of the story until the step that calls it: a hero's magic does not find it, and it is in
// no fight that starts by itself. Beaten by it, the party may begin again: it waits again.
function reserved(t) {
  const end = typeof endingData === "function" ? endingData() : null;
  if (!end || !end.boss || t.name !== end.boss || t.map !== mapUrlOf(end.map)) return false;
  const step = end.steps.find(s => s.summon);
  return !!step && !((state.ending || {}).done || []).includes(step.id);
}
function reveal(m) {
  m.hidden = false; delete m.ambush;
  for (const it of Object.values(state.init)) it.order.forEach(o => { if (o.tokenId === m.id) o.hidden = false; });
}

// ----- starting a fight -----
// The screen playing this hero, when one is connected: it is asked for its own rolls and choices.
const screenOf = sheetId => [...clients].find(c => !c.dm && doorHero(c) && doorHero(c).id === sheetId) || null;
// foes: the monsters in it. why: a sentence for the DM. Heroes at a screen roll their own initiative.
function startFight(map, foes, why) {
  foes = foes.filter(m => !asleep(m));
  if (!foes.length) return;
  for (const m of foes) delete m.lost;
  if (typeof markHappened === "function") for (const m of foes) markHappened("met:" + String(m.name).replace(/ \d+$/, "").replace(/(?: \d+)? - .+ Form$/, "")); // one creature, whatever form it wears
  const here = state.tokens.filter(t => t.map === map && !t.hidden && (foes.includes(t) || (t.sheetId && state.sheets.some(s => s.id === t.sheetId && (!s.role || companionHero(s))))));
  for (const m of foes) if (!here.includes(m)) here.push(m);
  if (typeof packFightStarts === "function") packFightStarts(map);
  for (const t of foes) monsterReady(t);
  const lurkers = foes.filter(m => m.ambush), heroes = here.filter(t => heroSheetOf(t));
  const quietFoes = foes.map(m => (m.ambush ? lurkingRoll(m) : null));
  const quietHeroes = heroes.map(t => quietOf(heroSheetOf(t)));
  for (const m of lurkers) reveal(m);
  Powers.fightStart(map);
  // with no DM a hero who is down is not waited for: the table rolls for them
  const entries = here.map(t => initEntry(t, !!(t.sheetId && screenOf(t.sheetId) && !(noDM() && (heroSheetOf(t) || {}).hp <= 0))));
  const shared = new Map();
  for (const e of entries) {
    if (e.hero || e.pending) continue; // identical creatures act together, on one roll
    const first = shared.get(e.name);
    if (first) { e.die = first.die; e.value = first.die + e.mod; } else shared.set(e.name, e);
  }
  const unaware = [];
  for (const e of entries) {
    const t = here.find(k => k.id === e.tokenId), sh = heroSheetOf(t), alert = sh && HeroOptions.feats(sh, fightDerived(sh)).has("alert");
    if (sh) {
      if (alert && !e.pending) e.value += 5;
      if (quietOf(sh) !== null) e.unseen = true;
      if (!alert && lurkers.length && HeroOptions.surprised(passiveSight(sh), quietFoes)) { e.surprised = true; unaware.push(sh.name); }
    } else if (isFoeToken(t) && !t.ambush && HeroOptions.surprised(monsterNumbers(t).passive, quietHeroes)) { e.surprised = true; unaware.push(t.name); }
  }
  for (const m of foes) delete m.stealth;
  const waiting = entries.filter(e => e.pending);
  // a thief's reflexes: a second turn in the first round
  for (const e of [...entries]) {
    const sh = heroSheetOf(here.find(k => k.id === e.tokenId));
    if (sh && !e.pending && heroFeature(fightDerived(sh), "thiefs-reflexes")) entries.push({ ...e, id: crypto.randomBytes(4).toString("hex"), value: e.value - 10, extra: true });
  }
  state.init[map] = { round: 1, turn: 0, order: sortInit(entries), auto: true, foes: foes.map(t => t.id), ...(waiting.length ? { waiting: true } : {}), ...(typeof CampaignLedger !== "undefined" ? { encounter: CampaignLedger.encounterBegins(state.campaign) } : {}) };
  (state.fought = state.fought || {})[map] = true;
  if (typeof effectsNewFight === "function") effectsNewFight(map);
  if (state.sneak) for (const t of heroes) delete state.sneak[t.sheetId];
  initAnnounce(entries.filter(e => !e.pending)); if (!waiting.length) formTurn(map);
  fightSay(waiting.length ? "A fight starts! Everyone roll initiative." : `A fight starts! ${entries[0].name} goes first.`, map);
  if (unaware.length) fightSay(`Surprise! ${unaware.join(", ")} ${unaware.length > 1 ? "are" : "is"} caught off guard.`, map);
  dmPrompt(map, why || "A fight has started.", "");
  if (!waiting.length) skipSurprised(map);
}
// a surprised creature loses its first turn: it is passed over, and may react again afterwards
function skipSurprised(map) {
  deathTurn(map);
  const it = state.init[map];
  for (let i = 0; it && !it.waiting && i < it.order.length; i++) {
    const o = it.order[it.turn];
    if (!o || !o.surprised) return;
    delete o.surprised;
    fightSay(`${o.name} is surprised and misses this turn.`, map);
    initStep(it, 1); formTurn(map);
  }
}
// ----- placed out of sight -----
// A creature the campaign placed hidden on a map (not rolled, not kept for a later part of the story) waits for a DM to show
// it. With no DM something always brings it out: a hero comes near and it springs (it lies in ambush); a fight on its map
// calls it in on a later round; and when nothing else stands there, it shows itself. Never a villain, and never a token
// the campaign keeps for its story ("hidden": "story" on its start token). One written for another party size
// ("heroes" on its start token) is not in this game, nor one that "fades" with a creature that has fallen. One or two heroes
// meet them one at a time.
const placedLurker = t => isFoeToken(t) && t.kind !== "villain" && !t.story && t.hidden && standing(t) && !t.encounter && (!t.ambush || t.placed) && !reserved(t) && !asleep(t); // not one a DM laid in ambush: that keeps its own way
const fewHeroes = () => state.sheets.filter(s => !s.role).length < 3;
function placedNames(list) {
  const n = new Map(); for (const m of list) n.set(m.name, (n.get(m.name) || 0) + 1);
  const many = name => (name.includes(" of ") ? name.replace(" of ", "s of ") : name + "s");
  return EncounterPlay.capital([...n].map(([name, k]) => (k > 1 ? k + " " + many(name) : (/^[aeiou]/i.test(name) ? "an " : "a ") + name)).join(" and "));
}
function placedWatch(heroesOn) {
  if (!alone() || (typeof nightOn === "function" && nightOn()) || !state.tokens.some(placedLurker)) return; // a night of doors has its own way with what it hides
  const party = Math.min(5, Math.max(1, state.sheets.filter(s => !s.role).length)), few = fewHeroes();
  // one that is there only while another creature stands ("fades" on its start token) goes when that one has fallen
  // (with a DM screen at the table nothing is taken away: such a token only stays hidden)
  const faded = t => !!t.fades && !state.tokens.some(k => isFoeToken(k) && k.name === t.fades && standing(k));
  const notDue = t => faded(t) || (Array.isArray(t.heroes) && !t.heroes.includes(party));
  if (screenless()) dropTokens(state.tokens.filter(t => placedLurker(t) && faded(t)));
  for (const map of new Set(state.tokens.filter(placedLurker).map(t => t.map))) {
    const here = heroesOn(map); if (!here.length) continue;
    if (screenless()) dropTokens(state.tokens.filter(t => t.map === map && placedLurker(t) && notDue(t)));
    const far = t => Math.min(...here.map(k => Math.hypot(k.x - t.x, k.y - t.y)));
    const hid = state.tokens.filter(t => t.map === map && placedLurker(t) && !notDue(t)).sort((a, b) => far(a) - far(b));
    if (!hid.length) continue;
    for (const t of hid) if (!t.ambush) { t.ambush = true; t.placed = true; }
    const it = state.init[map], out = list => { for (const m of list) { reveal(m); delete m.stealth; } return placedNames(list); };
    if (it) {
      // reinforcements: from the second round, one a round; for one or two heroes one only (the others wait their turn)
      if (!it.auto || it.waiting || !(it.round >= 2) || it.cameRound === it.round || (few && it.came)) continue;
      it.cameRound = it.round; it.came = (it.came || 0) + 1;
      const names = out(hid.slice(0, 1)); fightSay(`${names} appears and joins the fight!`, map);
    } else if (!state.tokens.some(t => t.map === map && isFoeToken(t) && !t.hidden && standing(t) && !asleep(t) && !t.waits)) {
      const list = few ? hid.slice(0, 1) : hid, names = out(list);
      fightSay(`Something was hiding here! ${names} ${list.length > 1 ? "appear" : "appears"}!`, map);
    }
  }
}
// After every action: ambushes spring or are spotted, monsters that can strike a hero start the fight, and a fight with no
// monster left standing is over. A fight the DM ended does not start again for the same monsters (state.calm).
function fightWatch() {
  if (state.autoFight === false) return;
  const screens = [...clients].filter(c => !c.dm && doorHero(c) && doorHero(c).hp > 0);
  const heroesOn = map => state.tokens.filter(t => t.map === map && !t.hidden && screens.some(c => c.heroId === t.sheetId));
  if (typeof chamberWake === "function") chamberWake(); // a creature that keeps to its chamber waits there until provoked
  easeWatch();
  placedWatch(heroesOn);
  bossHelp();
  // attacked: it is out in the open
  for (const m of state.tokens.filter(t => isFoeToken(t) && t.hidden && t.ambush && t.hp < t.hpMax)) { reveal(m); delete m.stealth; }
  // lurking monsters: a watchful hero close by spots them; else they spring when a hero they see comes within their reach
  // (30 feet at the most, so never from across the map)
  for (const m of state.tokens.filter(t => isFoeToken(t) && t.hidden && t.ambush && standing(t))) {
    const grid = fightGrid(m.map), near = heroesOn(m.map).filter(k => clearLine(m, k));
    if (!near.length) continue;
    const spotter = !unfound(m) && near.find(k => EncounterPlay.feet(m, k, grid) <= 30 && passiveSight(heroSheetOf(k)) >= lurkingRoll(m));
    if (spotter) { reveal(m); delete m.stealth; fightSay(`You spot something! ${heroSheetOf(spotter).name} sees ${spoken(m)}.`, m.map); continue; }
    const reach = Math.min(strikeRange(monsterNumbers(m)), 30);
    if (near.some(k => monsterSees(m, k, grid) && EncounterPlay.feet(m, k, grid) <= reach)) {
      const pack = state.tokens.filter(t => t.map === m.map && isFoeToken(t) && standing(t) && (t === m || (t.hidden && t.ambush && t.encounter === m.encounter && !(m.placed && fewHeroes()))));
      if (state.init[m.map]) {
        for (const t of pack) { reveal(t); delete t.stealth; monsterReady(t); state.init[m.map].foes?.push(t.id); const it = state.init[m.map], cur = it.order[it.turn]; it.order.push(initEntry(t)); initResort(it, cur); }
        fightSay(`Ambush! ${EncounterPlay.capital(spoken(m))} jumps out.`, m.map);
      } else { fightSay("Ambush!", m.map); startFight(m.map, pack, `An ambush: ${pack.map(t => t.name).join(", ")} sprang at ${near.map(k => k.name).join(", ")}.`); }
    }
  }
  // shown before its time (a game saved that way): with no DM it goes out of sight again, and out of any turn order
  for (const t of screenless() ? state.tokens.filter(t => isFoeToken(t) && !t.hidden && reserved(t)) : []) {
    t.hidden = true;
    for (const it of Object.values(state.init)) if (it.auto && it.order.some(o => o.tokenId === t.id)) { initDrop(it, o => o.tokenId === t.id); if (it.foes) it.foes = it.foes.filter(id => id !== t.id); }
  }
  const foes = state.tokens.filter(t => isFoeToken(t) && !t.hidden && standing(t) && !asleep(t) && !t.waits && !(screenless() && reserved(t)));
  for (const [map, it] of Object.entries(state.init)) {
    if (!it.auto) continue;
    for (const t of foes.filter(t => t.map === map && !it.foes.includes(t.id) && !t.lost)) {
      it.foes.push(t.id); monsterReady(t);
      if (!it.order.some(o => o.tokenId === t.id)) { const cur = it.order[it.turn]; it.order.push(initEntry(t)); initResort(it, cur); }
    }
    if (!state.tokens.some(t => t.map === map && it.foes.includes(t.id) && standing(t))) { endFight(map); fightTidy(map); fightSay("You won! The fight is over.", map); continue; }
    skipSurprised(map);
  }
  for (const map of new Set(foes.map(t => t.map))) {
    if (state.init[map]) continue;
    const here = heroesOn(map);
    if (!here.length) continue;
    const calm = new Set((state.calm || {})[map]), grid = fightGrid(map), inPlay = foes.filter(t => t.map === map && !calm.has(t.id) && (!t.lost || hasWay(t, here)));
    const strikes = inPlay.find(m => { const reach = Math.min(strikeRange(monsterNumbers(m)), SIGHT_FEET); return here.some(k => EncounterPlay.feet(m, k, grid) <= reach && monsterSees(m, k, grid)); });
    if (strikes) startFight(map, inPlay.filter(m => m === strikes || here.some(k => clearLine(m, k))), `${EncounterPlay.capital(spoken(strikes))} saw a hero and attacks.`);
  }
}
// what was being asked in a fight goes with it
function fightTidy(map) {
  if (state.reactions) state.reactions = state.reactions.filter(r => r.map !== map);
  if (state.pendingHit && state.pendingHit.map === map) delete state.pendingHit;
  if (state.dmAsks) state.dmAsks = state.dmAsks.filter(x => x.map !== map);
}

// ----- moving in a fight -----
// Why a player may not make this move now, or "". The DM's drags are never refused.
function moveRefused(t, to, who) {
  if (state.autoFight === false) return "";
  const it = state.init[t.map], sh = t.sheetId && state.sheets.find(s => s.id === t.sheetId);
  if (sh && !(sh.hp > 0)) return "You are knocked out. You cannot move until you are healed.";
  if (!it || !sh) return "";
  if (it.waiting) return "Roll initiative first!";
  const o = it.order.find(x => x.tokenId === t.id);
  if (!o) return sh.role ? "" : "Roll initiative first!";
  if (state.pendingHit && state.pendingHit.map === t.map) return "Wait: a hit is being decided.";
  if (it.order[it.turn] !== o) return "Wait for your turn.";
  const left = combatMovement.remaining(state, t, who, companionOwner);
  let cost = HeroOptions.moveFeet(t, to, fightGrid(t.map));
  try {
    const areas = resolvedMapConfig(t.map).configuration?.terrain, g = areas?.length && placementGrid(catalog().maps.find(m => m.url === t.map), fightGrid(t.map).squaresAcross);
    if (g) cost = TerrainCost.pathCost({ areas, grid: { squaresAcross: fightGrid(t.map).squaresAcross, width: g.width, height: g.height }, path: [{ x: t.x, y: t.y }, to] }).costFeet;
  } catch {}
  if (left !== null && cost > left + 2.5) return left < 5 ? "You have no movement left this turn." : `You can only move ${Math.floor(left / 5) * 5} more feet this turn.`;
  return "";
}
// The hero's melee weapons, for a swing at a creature that leaves (or enters) reach.
function meleeRows(sh, derived) {
  const HandSpells = require("./engine/hand-spells.js");
  return (sh.attacks || []).map((row, i) => {
    const info = require("./client/hero-cues.js").attackInfo(row || {}), line = sh.build && derived ? (derived.attacks || []).find(a => a.name === row.name) : null;
    if (!row || !row.name || !info.expr || info.save || /\(spell\)/i.test(row.name) || (line && line.kind === "spell") || (!sh.build && EncounterPlay.featureRow(row))) return null;
    if (!sh.build && (HandSpells.healRow(row, deriveCatalogs()) || HandSpells.combatSpell(row, deriveCatalogs()))) return null;
    const w = EncounterPlay.reachOf(row.name, line);
    return w.melee ? { row, i, info, line, reach: w.melee } : null;
  }).filter(Boolean);
}
const canReact = o => !!o && !(o.did && o.did.reaction) && !o.surprised;
// A creature has moved from one place to another on its own turn: whoever it walked away from may swing at it.
// Answers a sentence for the mover, or "".
function provoke(mover, from) {
  const map = mover.map, it = state.init[map];
  if (!it || it.waiting || state.autoFight === false) return "";
  const me = it.order[it.turn];
  if (!me || me.tokenId !== mover.id || (mover.x === from.x && mover.y === from.y)) return ""; // not its own movement: nothing
  const grid = fightGrid(map), hero = heroSheetOf(mover);
  let said = "";
  if (hero) {
    const mobile = HeroOptions.feats(hero, fightDerived(hero)).has("mobile");
    for (const o of it.order) {
      const m = state.tokens.find(t => t.id === o.tokenId && t.map === map);
      if (!m || !isFoeToken(m) || m.hidden || !standing(m) || !canReact(o) || (typeof Conditions !== "undefined" && Conditions.incapacitated(m.conds))) continue;
      if (me.disengaged || me.unseen || (mobile && (me.attacked || []).includes(m.id))) continue;
      const n = monsterNumbers(m), use = n.attacks.find(a => a.kind !== "ranged");
      if (!use || !HeroOptions.leaves(from, mover, m, use.reach, grid) || !clearLine(m, from)) continue;
      o.did = { ...o.did, reaction: "attack" };
      const rules = conditionRoll("attack", null, m, mover, me.dodge || me.reckless ? (me.reckless ? "adv" : "dis") : null);
      const r = roll(d20Plus(use.bonus + rules.bonus), rules.mode), ac = effectStat(mover, "ac", Number(hero.ac) || 10).value + (me.shield ? 5 : 0);
      const hit = r.nat === 20 || (r.nat !== 1 && r.total >= ac);
      let text = `${EncounterPlay.capital(spoken(m))} swings as ${hero.name} moves away, and misses.`;
      if (hit) {
        const d = roll(r.nat === 20 || rules.critical ? critDice(use.expr) : use.expr), dealt = eased(m, d.total), amount = me.raging && /bludgeoning|piercing|slashing/i.test(use.type) ? Math.floor(dealt / 2) : dealt;
        text = `${EncounterPlay.capital(spoken(m))} hits ${hero.name} on the way out for ${amount} damage.` + hurtHero(hero, amount);
      }
      fightNote(`${m.name} opportunity attack: ${r.total} vs ${hero.name}'s AC ${ac}.`);
      fightSay(text, map); said = text;
      if (hero.hp <= 0) { mover.x = from.x; mover.y = from.y; break; } // it falls where it was about to leave
    }
  } else if (isFoeToken(mover)) {
    for (const o of it.order) {
      const k = state.tokens.find(t => t.id === o.tokenId && t.map === map), sh = k && heroSheetOf(k);
      if (!sh || sh.hp <= 0 || !canReact(o) || (typeof Conditions !== "undefined" && Conditions.incapacitated(k.conds))) continue;
      const derived = fightDerived(sh), has = HeroOptions.feats(sh, derived), rows = meleeRows(sh, derived);
      const sentinel = has.has("sentinel");
      const out = rows.some(w => HeroOptions.leaves(from, mover, k, w.reach, grid)) && (!me.disengaged || (sentinel && HeroOptions.within(from, k, 5, grid)));
      const pole = has.has("polearm-master") && rows.some(w => /glaive|halberd|quarterstaff|spear|pike/i.test(w.row.name) && HeroOptions.enters(from, mover, k, w.reach, grid));
      if (!out && !pole) continue;
      state.reactions = [...(state.reactions || []).filter(r => !(r.sheetId === sh.id && r.targetId === mover.id)),
        { id: crypto.randomUUID(), map, sheetId: sh.id, targetId: mover.id, why: out ? "leaves" : "enters" }].slice(-20);
    }
  }
  return said;
}

// ----- what this hero can do -----
// Each choice: { key, group, label, sub, off (why not, "" = ready), run() }. The groups attack, magic and power are shown
// large; trick and extra behind "More". opt.reaction: the swing at a creature that leaves reach (weapons only).
function fightChoices(sh, token, target, sender, opt = {}) {
  const SpellOutcomes = require("./engine/spell-outcomes.js"), PlayPowers = require("./engine/play-powers.js"), HandSpells = require("./engine/hand-spells.js");
  const map = token.map, it = state.init[map] || null, entry = it && !it.waiting ? it.order.find(o => o.tokenId === token.id) : null;
  const up = !!entry && it.order[it.turn] === entry, did = (entry && entry.did) || {};
  const derived = fightDerived(sh), grid = fightGrid(map), who = sender.who;
  const HeroSpells = require("./engine/hero-spells.js");
  const spellDerived = sh.build ? derived : HeroSpells.derivedOf(sh, deriveCatalogs());
  const has = HeroOptions.feats(sh, derived);
  const foe = isFoeToken(target), friend = !foe && heroSheetOf(target), self = target === token;
  const dist = self ? 0 : EncounterPlay.feet(token, target, grid);
  const walled = !self && !overLine(token, target);
  const stuck = typeof Conditions === "undefined" ? null : Conditions.incapacitated(token.conds);
  const lv = id => EncounterPlay.classLevel(sh, id);
  const level = Number(sh.level) || 1, prof = (derived && derived.proficiencyBonus) || 2 + Math.floor((level - 1) / 4);
  const mod = a => (derived && sh.build ? derived.abilities[a].mod : Math.floor((Number((sh.abil || {})[a] ?? 10) - 10) / 2));
  const feature = id => heroFeature(derived, id);
  const subclass = (cls, id) => !!derived && (derived.classes || []).some(c => c.id === cls && c.subclassId === id);
  const perAction = (sh.build && derived && derived.attacksPerAction) || (["fighter", "barbarian", "paladin", "ranger", "monk"].some(c => lv(c) >= 5) ? 2 : 1);
  const swings = (entry && entry.swings) || 0, moveLeft = () => { const m = combatMovement.remaining(state, token, who, companionOwner); return m === null ? (Number(sh.speed) || 30) : m; };
  const blockedBy = (cost, swing) => {
    if (stuck) return `You are ${stuck}: you cannot act.`;
    if (!it) return "";
    if (it.waiting || !entry) return "Roll initiative first!";
    if (cost === "reaction") return did.reaction || entry.surprised ? "You cannot react right now." : "";
    if (!up) return "Wait for your turn.";
    if (state.pendingHit && state.pendingHit.map === map) return "Wait: a hit is being decided.";
    if (cost === "action" && did.action && !(swing && swings > 0 && swings < perAction)) return "You already did your big thing this turn.";
    if (cost === "bonus" && did.bonus) return "You already used your quick extra this turn.";
    return "";
  };
  const spend = (cost, how) => { if (cost !== "free" && it) turnUsed(token, cost, how); };
  const out = [], add = c => out.push(c);
  const said = text => { fightSay(text, map); return EncounterPlay.capital(text); };
  // a thing only the DM can judge: told to the DM with a default answer, so one press settles it
  const askDM = (text, answer) => dmPrompt(map, text, answer);
  const rogue = lv("rogue"), mine = () => entry || {};
  const sneakDice = EncounterPlay.sneakDice(rogue) || (sh.build ? "" : EncounterPlay.sneakRow(sh.attacks)); // a sheet whose class text does not read as rogue: its own Sneak Attack row
  const targetEntry = () => (it && !it.waiting && it.order.find(o => o.tokenId === target.id)) || null;
  const foesHere = () => state.tokens.filter(o => o.map === map && isFoeToken(o) && !o.hidden && standing(o));
  const nearFoe = () => foesHere().some(o => EncounterPlay.feet(token, o, grid) <= 5);
  const seenByFoe = () => foesHere().some(o => clearLine(o, token));
  const assassin = subclass("rogue", "assassin");
  const raging = () => !!mine().raging;
  // the first hostile thing outside a fight: the fight starts first, initiative is rolled, and it is done on the hero's turn
  const starts = () => !it && state.autoFight !== false;
  const declare = () => {
    const pack = foesHere().filter(m => m === target || (EncounterPlay.feet(m, target, grid) <= 60 && clearLine(m, target)));
    startFight(map, pack, `${sh.name} chose to attack ${spoken(target)}. The heroes are rolling initiative.`);
    return "Roll initiative! Then do it on your turn.";
  };
  // advantage and disadvantage that come from where everybody is, before the conditions
  const edge = (shot, reckless) => {
    let adv = 0, dis = 0; const why = [];
    if (mine().unseen || (!it && quietOf(sh) !== null)) { adv++; why.push("hidden"); }
    if (!(target.conds || []).includes("invisible") && !heroSees(token, target, true)) { dis++; why.push("you cannot see it"); } // invisible: the conditions say so
    const te = targetEntry();
    if (te && te.helped && te.helped !== sh.id) { adv++; why.push("a friend helps"); }
    if (assassin && te && it.round === 1 && it.order.indexOf(te) > it.turn) { adv++; why.push("strikes first"); }
    if (reckless) { adv++; why.push("reckless"); }
    if (has.has("grappler") && !shot && (target.conds || []).includes("grappled")) { adv++; why.push("has hold of it"); }
    if (shot && ((shot.long && !has.has("sharpshooter")) || (nearFoe() && !has.has("crossbow-expert")))) { dis++; why.push(shot.long ? "far away" : "an enemy is right next to you"); }
    return { mode: adv && !dis ? "adv" : dis && !adv ? "dis" : null, why };
  };
  // one attack roll against the monster, and its damage when it hits
  function strike(o) {
    const { name, expr, type, melee, finesse, shot } = o;
    monsterReady(target);
    if (!standing(target)) return "";
    const n = monsterNumbers(target), side = edge(shot, o.reckless);
    if (Powers.first(sh, "adv")) { side.why.push("magic help"); side.mode = side.mode === "dis" ? null : "adv"; }
    const rules = conditionRoll("attack", null, token, target, side.mode);
    const inspire = o.inspire ? roll("1" + o.inspire).total : 0;
    const helped = Powers.boons(sh).reduce((t, b) => t + (b.hit ? Powers.die(b.hit) : 0) + (Number(b.hitPlus) || 0), 0) - (token.shaky ? 2 : 0);
    const sure = Powers.first(sh, "sureHit");
    let r = luckyRoll(derived, d20Plus(o.bonus + rules.bonus + inspire + helped), rules.mode);
    const te = targetEntry(), threshold = (derived && sh.build && derived.criticalRange) || 20;
    const jinx = typeof villainJinx === "function" ? villainJinx(target, token) : 0;
    const lands = x => x.nat !== 1 && (x.nat >= threshold || x.total - jinx >= n.ac);
    let hit = lands(r);
    // a miss the hero made ready to roll again (a lasting power's button): the roll is made once more, and that one counts
    const again = !hit && Powers.first(sh, "rerollMiss");
    if (again) { Powers.drop(sh, again.name); chat({ who, roll: r, label: `${sh.name}: ${name} to hit (a miss, rolled again)` }); r = luckyRoll(derived, d20Plus(o.bonus + rules.bonus + inspire + helped), rules.mode); hit = lands(r); }
    if (hit && typeof villainCopy === "function" && villainCopy(target)) hit = false;
    if (!hit && sure) { hit = true; Powers.drop(sh, sure.name); }
    for (const b of Powers.boons(sh).filter(b => b.once && (b.adv || b.hit || b.hitPlus))) Powers.drop(sh, b.name);
    for (const b of Powers.boons(sh).filter(b => b.invisible && !b.stays)) { Powers.drop(sh, b.name); Powers.lift(token, "invisible"); }
    const critical = hit && (r.nat >= threshold || !!rules.critical || (assassin && !!te && !!te.surprised));
    chat({ who, roll: r, label: `${sh.name}: ${name} to hit` });
    delete mine().unseen; if (te) delete te.helped;
    if (state.sneak) delete state.sneak[sh.id];
    if (entry) entry.attacked = [...(entry.attacked || []), target.id];
    let text = `${sh.name} misses ${spoken(target)} with ${name}.`;
    if (hit) {
      const dice = x => roll(critical ? critDice(x) : x).total;
      const heavyHands = !o.spell && melee && JSON.stringify((feature("fighting-style") || {}).choices || []).includes('"great-weapon-fighting"') && /great|maul|glaive|halberd|pike|two-handed/i.test(name);
      let total = Math.max(0, dice(expr) + (heavyHands ? rerollLow(expr) : 0)), extra = "";
      const ally = state.tokens.some(x => x.map === map && x !== token && heroSheetOf(x) && heroSheetOf(x).hp > 0 && EncounterPlay.feet(x, target, grid) <= 5);
      if (sneakDice && finesse && (opt.reaction || !mine().sneaked) && (rules.mode === "adv" || (ally && rules.mode !== "dis"))) {
        total += dice(sneakDice); extra += " Sneak Attack!"; if (entry) entry.sneaked = true;
      }
      const weaponDie = /d(\d+)/.exec(expr);
      if (melee && !o.spell) {
        if (raging() && mod("str") >= (finesse ? mod("dex") : -99)) total += lv("barbarian") >= 16 ? 4 : lv("barbarian") >= 9 ? 3 : 2;
        if (lv("paladin") >= 11) total += dice("1d8");
        if (critical && weaponDie && lv("barbarian") >= 9) total += roll((lv("barbarian") >= 17 ? 3 : lv("barbarian") >= 13 ? 2 : 1) + "d" + weaponDie[1]).total;
        if (critical && weaponDie && feature("savage-attacks")) total += roll("1d" + weaponDie[1]).total;
      }
      if (!o.spell && subclass("cleric", "life") && lv("cleric") >= 8 && !mine().struck) { total += dice((lv("cleric") >= 14 ? 2 : 1) + "d8"); if (entry) entry.struck = true; }
      const prey = feature("hunters-prey");
      if (!o.spell && prey && JSON.stringify(prey.choices || []).includes("colossus") && target.hp < target.hpMax && !mine().colossus) { total += dice("1d8"); if (entry) entry.colossus = true; }
      if (o.smite) { o.smite.spend(); total += dice(HeroOptions.smiteDice(o.smite.level) + "d8"); extra += " Divine Smite!"; }
      if (o.power) total += 10;
      for (const b of Powers.boons(sh).filter(b => b.dmg && (!o.spell || b.name === "hunters-mark"))) { total += /d/.test(String(b.dmg)) ? dice(String(b.dmg)) : Number(b.dmg); if (b.once) Powers.drop(sh, b.name); }
      if (feature("foe-slayer") && entry && !entry.slayer) { entry.slayer = true; total += Math.max(0, mod("wis")); }
      if (o.spell) total += spellExtra(type, o.level);
      if (o.pact && JSON.stringify((feature("eldritch-invocations") || {}).choices || []).includes("lifedrinker")) total += Math.max(1, mod("cha"));
      const hurl = Powers.first(sh, "hurl");
      if (hurl) { Powers.drop(sh, hurl.name); total += dice("10d10"); extra += " It tumbles through a nightmare!"; }
      // lasting powers: more of the attack's own die on a critical hit, and damage of another type on every hit (strike) or
      // on the one hit it was made ready for (strikeOnce); that damage meets the monster's defenses as its own type
      if (critical && weaponDie) for (const b of Powers.boons(sh).filter(b => b.critDice)) total += roll(b.critDice + "d" + weaponDie[1]).total;
      const got = EncounterPlay.harm(typeof villainTaken === "function" ? villainTaken(target, total, type, { weapon: !o.spell && !o.pact, name }) : total, type, n.defenses);
      for (const b of Powers.boons(sh).filter(b => b.strike || b.strikeOnce)) {
        const x = b.strike || b.strikeOnce, rolled = dice(x.dice), more = EncounterPlay.harm(typeof villainTaken === "function" ? villainTaken(target, rolled, x.type, {}) : rolled, x.type, n.defenses).amount;
        if (b.strikeOnce) Powers.drop(sh, b.name);
        got.amount += more; if (more) extra += ` (${more} of it ${x.type})`;
      }
      let down = hurtMonster(target, got.amount);
      if (melee && typeof villainBack === "function") down += villainBack(target, token, sh);
      if (down && !standing(target) && feature("dark-ones-blessing")) { sh.temp = Math.max(sh.temp || 0, Math.max(1, mod("cha") + lv("warlock"))); sh.rev = (sh.rev || 0) + 1; down += ` ${sh.name} feels a rush of dark strength.`; }
      // a hit whose dice and modifier come to nothing (1d6-1 that rolls 1) does no damage by the rules: said as a glancing blow
      text = `${sh.name} ${critical ? "lands a huge hit on" : "hits"} ${spoken(target)} with ${name} ${got.amount || got.word === "immune" ? `for ${got.amount} damage!` : "but the blow glances off: no damage this time."}${extra}`
        + (got.word === "immune" ? " It does nothing to it." : got.word === "resists" ? " It shrugs some of it off." : got.word === "weak" ? " It really hurts!" : "") + down;
      if (melee && !o.spell && (critical || down) && entry) entry.gwm = true;
      if (opt.reaction && has.has("sentinel") && te) te.stopped = true;
      if (o.stun && standing(target)) {
        o.stun.spend();
        const save = roll(d20Plus(Number(n.saves.con) || 0));
        if (save.total < 8 + prof + mod("wis")) { target.conds = [...new Set([...(target.conds || []), "stunned"])]; if (te) te.stunned = true; text += " It is stunned!"; }
      }
    }
    fightNote(`${sh.name} ${name}: ${r.total} vs AC ${n.ac}${rules.why || side.why.length ? " (" + [rules.why, ...side.why].filter(Boolean).join("; ") + ")" : ""}; ${target.name} ${target.hp} of ${target.hpMax} HP.`);
    return said(text);
  }
  // great weapon fighting: a 1 or a 2 on a damage die is rolled once more; answers what that changes
  function rerollLow(expr) {
    const m = /(\d+)d(\d+)/.exec(expr); let change = 0;
    for (let k = 0; m && k < Number(m[1]); k++) { const first = roll("1d" + m[2]).total; if (first <= 2) change += roll("1d" + m[2]).total - first; }
    return change;
  }
  // what a caster's own gifts add to one damage roll
  function spellExtra(type, level) {
    let more = 0;
    const ancestor = (((feature("dragon-ancestor") || {}).choices || [])[0]) || "";
    if (feature("elemental-affinity") && PlayPowers.DRAGON[String(ancestor.id || ancestor)] === String(type).toLowerCase()) more += Math.max(0, mod("cha"));
    if (feature("empowered-evocation") && level !== undefined) more += Math.max(0, mod("int"));
    return more;
  }
  // the creature rolls against a spell or a breath; half: what a success still takes
  function saveOrSuffer({ name, dice, type, save, half, level, disadvantage }) {
    monsterReady(target);
    const n = monsterNumbers(target), r = roll(d20Plus(Number(n.saves[save.abil]) || 0), disadvantage ? "dis" : null), made = r.total >= save.dc;
    tableRoll(target, `${spoken(target)} rolls a ${save.abil.toUpperCase()} save: ${r.nat} on the die, ${made ? "made" : "failed"}.`);
    if (feature("potent-cantrip") && level === 0) half = true;
    const d = roll(dice), dealt = made ? (half ? Math.floor(d.total / 2) : 0) : d.total + (level === undefined ? 0 : spellExtra(type, level));
    const got = EncounterPlay.harm(typeof villainTaken === "function" ? villainTaken(target, dealt, type, {}) : dealt, type, n.defenses);
    // the caster's pop-up shows what happened, not only the dice: what the creature took after its save
    chat({ who, roll: d, label: `${sh.name}: ${name} damage`, ...(got.amount !== d.total ? { shown: got.amount, why: made ? (got.amount ? "it saved: half" : "it dodged: no damage") : got.amount ? "what it took" : "no damage" } : {}) });
    if (state.sneak) delete state.sneak[sh.id];
    const text = got.amount ? `${sh.name}'s ${name} ${made ? "clips" : "catches"} ${spoken(target)} for ${got.amount} damage!` + hurtMonster(target, got.amount) : `${EncounterPlay.capital(spoken(target))} dodges ${sh.name}'s ${name}.`;
    fightNote(`${target.name} ${save.abil.toUpperCase()} save ${r.total} vs DC ${save.dc}: ${made ? "made" : "failed"}; ${target.hp} of ${target.hpMax} HP.`);
    return said(text);
  }
  // (a spell two of the hero's classes both have is one button: the first class's)
  const spellList = (spellDerived ? HeroSpells.list(spellDerived, sh.play, deriveCatalogs()) : []).filter((s, i, all) => all.findIndex(x => x.id === s.id) === i);
  const spellNamed = n => spellList.some(s => s.name.toLowerCase() === String(n).replace(/ \(spell\)$/i, "").toLowerCase() && s.ways.some(w => w.roll));
  // the spell slots left, for a smite
  const slotCounters = () => {
    if (!spellDerived) return [];
    const Build = require("./engine/build-sheet.js"), used = Build.cleanPlay(sh.play, spellDerived).used;
    return Build.trackers(spellDerived).filter(t => (t.group === "slot" || t.group === "pact") && t.max - (used[t.key] || 0) > 0)
      .map(t => ({ level: t.level, spend() { const now = Build.cleanPlay(sh.play, spellDerived).used; sh.play = { used: { ...now, [t.key]: (now[t.key] || 0) + 1 } }; sh.rev = (sh.rev || 0) + 1; } }));
  };
  const ki = () => (lv("monk") >= 2 ? powerUses(sh, derived, "ki", lv("monk")) : null);

  // ----- weapons -----
  const rows = (sh.attacks || []).map((row, i) => {
    const info = require("./client/hero-cues.js").attackInfo(row || {});
    if (!row || !row.name || !info.expr || spellNamed(row.name) || (!sh.build && (EncounterPlay.featureRow(row) || HandSpells.healRow(row, deriveCatalogs()) || HandSpells.combatSpell(row, deriveCatalogs())))) return null;
    const line = sh.build && derived ? (derived.attacks || []).find(a => a.name === row.name) : null;
    // a hand-filled row tells by its own attack bonus that it is used with Dexterity (a finesse weapon of any name)
    const uses = sh.build ? null : { hit: Number(row.hit), prof: 2 + Math.floor((Math.min(20, Math.max(1, Number(sh.level) || 1)) - 1) / 4), str: mod("str"), dex: mod("dex") };
    return { row, i, info, line, name: row.name.replace(/ \(spell\)$/i, ""), w: EncounterPlay.reachOf(row.name, line, uses), props: (line && line.properties) || [] };
  }).filter(Boolean);
  const unarmed = x => /unarmed|punch|fist/i.test(x.name);
  const ammoLeft = x => {
    const kind = HeroOptions.ammoKind(x.name, x.line), carried = kind ? HeroOptions.ammoCarried(sh, kind) : null;
    return { kind, left: carried === null ? Infinity : carried - ((((state.ammoUsed || {})[sh.id]) || {})[kind] || 0) };
  };
  const useAmmo = x => { const { kind } = ammoLeft(x); if (kind) { const a = (state.ammoUsed = state.ammoUsed || {}); a[sh.id] = { ...a[sh.id], [kind]: (((a[sh.id] || {})[kind]) || 0) + 1 }; } };
  const light = x => x.props.includes("light") || /dagger|shortsword|scimitar|handaxe|club|sickle|light hammer/i.test(x.name);
  const heavy = x => x.props.includes("heavy") || /greatsword|greataxe|maul|glaive|halberd|pike/i.test(x.name);
  if (opt.reaction) {
    for (const x of rows) if (x.w.melee && !x.info.save) add({ key: "atk:" + x.i, group: "attack", label: "Hit with " + x.name, sub: "Uses your reaction", off: blockedBy("reaction"),
      run() { spend("reaction", "hand"); return strike({ name: x.name, bonus: Number(x.row.hit) || 0, expr: x.info.expr, type: x.info.type, melee: true, finesse: x.w.finesse, shot: null }); } });
    return out;
  }
  if (foe && standing(target)) for (const x of rows) {
    const { row, i, info, name, w } = x;
    if (info.save) {
      add({ key: "atk:" + i, group: "attack", label: name, sub: "It tries to dodge", off: blockedBy("action") || (dist > 60 || walled ? "Too far away. Move closer first." : ""), run() { if (starts()) return declare(); spend("action", "attack"); return saveOrSuffer({ name, dice: info.expr, type: info.type, save: info.save, half: false }); } });
      continue;
    }
    const close = w.melee && dist <= w.melee && !walled, far = !close && w.range && dist <= w.range[1] && !walled;
    let path = null, off = blockedBy("action", true), sub = close ? "Up close" : "From far away";
    if (!close && !far) {
      const go = w.melee && !(entry && entry.stopped) ? pathTo(token, target, w.melee, it && up ? Math.floor((moveLeft() + 1e-6) / 5) : 8, grid) : null;
      if (go && go.found) { path = go.path; sub = "Walk up and hit"; } else { off = off || (w.melee ? "Too far away. Move closer first." : walled ? "Something is in the way." : "Too far to shoot. Move closer first."); sub = ""; }
    }
    const shoots = !close && !path;
    if (shoots && ammoLeft(x).left <= 0) off = off || `You have no ${ammoLeft(x).kind}s left.`;
    if (x.props.includes("loading") && entry && entry.loaded && !has.has("crossbow-expert")) off = off || "It needs loading: one shot a turn.";
    const attack = extra => () => {
      if (starts()) return declare();
      if (path && !walkHero(token, path, sender)) return "You could not get there. Move your hero and try again.";
      if (!(sh.hp > 0)) return `${sh.name} is down.`;
      if (entry) {
        entry.swings = swings + 1;
        if (shoots && x.props.includes("loading")) entry.loaded = true;
        if (w.melee && !shoots) { entry.meleed = i; if (light(x)) entry.lightUsed = i; }
        if (unarmed(x) || (x.line && !x.props.includes("two-handed") && !x.props.includes("heavy") && !x.props.includes("ammunition"))) entry.martial = true;
      }
      spend("action", "attack");
      if (shoots) useAmmo(x);
      if (extra.reckless && entry) entry.reckless = true;
      if (extra.inspire) delete state.inspired[sh.id];
      return strike({ name, bonus: (Number(row.hit) || 0) - (extra.power ? 5 : 0), expr: info.expr, type: info.type, melee: !shoots, finesse: w.finesse, shot: shoots ? { long: dist > w.range[0] } : null, ...extra });
    };
    add({ key: "atk:" + i, group: "attack", label: "Attack with " + name, sub, off, run: attack({}) });
    if (off) continue;
    // the choices a hero may add to this attack: the player picks, never the game
    const variant = (key, label, hint, extra) => add({ key: "atk:" + i + ":" + key, group: "extra", label, sub: hint, off: "", run: attack(extra) });
    if (lv("barbarian") >= 2 && !shoots && entry && !swings && !did.action && (!w.finesse || mod("str") >= mod("dex"))) variant("reckless", `Wild swing with ${name}`, "Easier to hit; enemies hit you easier too", { reckless: true });
    if (lv("paladin") >= 2 && !shoots && !raging()) for (const s of slotCounters()) if (!out.some(c => c.key === `atk:${i}:smite:${s.level}`)) variant("smite:" + s.level, `${name} + Divine Smite`, `Extra light damage if you hit (level ${s.level} slot)`, { smite: s });
    if (lv("monk") >= 5 && !shoots && it) { const u = ki(); if (u && u.left > 0) variant("stun", `${name} + Stunning Strike`, `May stun it (${u.left} ki left)`, { stun: u }); }
    if (has.has("great-weapon-master") && !shoots && heavy(x)) variant("power", `Big swing with ${name}`, "Harder to hit, 10 more damage", { power: true });
    if (has.has("sharpshooter") && shoots) variant("power", `Trick shot with ${name}`, "Harder to hit, 10 more damage", { power: true });
    if ((state.inspired || {})[sh.id]) variant("inspire", `${name} + your inspiration`, `Add a ${state.inspired[sh.id]} to the hit roll`, { inspire: state.inspired[sh.id] });
  }
  // quick extra attacks: only the ones something on this sheet gives
  if (foe && standing(target) && entry && !walled) {
    const bonusAttack = (key, label, hint, o, uses) => add({ key, group: "attack", label, sub: hint, off: blockedBy("bonus") || (dist > (o.reach || 5) ? "Move next to it first." : ""),
      run() { if (uses) uses.spend(); spend("bonus", "attack"); const blow = () => strike({ melee: true, shot: null, ...o }); const first = blow(); return o.twice && standing(target) ? first + " " + blow() : first; } });
    const took = did.action === "attack";
    const first = rows.find(x => x.i === entry.lightUsed);
    if (took && first) {
      const other = rows.find(x => x.i !== first.i && x.w.melee && (light(x) || has.has("dual-wielder")) && !unarmed(x) && x.name.replace(/ \(two-handed\)$/, "") !== first.name);
      if (other) bonusAttack("bonus:offhand", `Other hand: ${other.name}`, "A quick second hit", { name: other.name, bonus: Number(other.row.hit) || 0, expr: derived && JSON.stringify(sh.build && sh.build.choices || {}).includes("two-weapon-fighting") ? other.info.expr : HeroOptions.noModifier(other.info.expr), type: other.info.type, finesse: other.w.finesse });
    }
    const fist = rows.find(unarmed) || { row: { hit: mod("dex") + prof }, info: { expr: "1d4" + Scaling.sign(Math.max(mod("dex"), mod("str"))) } };
    if (lv("monk") && took && entry.martial) {
      const punch = { bonus: Number(fist.row.hit) || 0, expr: fist.info.expr, type: "bludgeoning", finesse: true };
      bonusAttack("bonus:fist", "Quick punch or kick", "A martial arts extra", { name: "a quick strike", ...punch });
      const u = ki(); if (u && u.left > 0) bonusAttack("bonus:flurry", "Flurry of Blows", `Two quick strikes (${u.left} ki left)`, { name: "a flurry", ...punch, twice: true }, u);
    }
    const pole = rows.find(x => x.i === entry.meleed && /glaive|halberd|quarterstaff|spear/i.test(x.name));
    if (took && pole && has.has("polearm-master")) bonusAttack("bonus:butt", `Butt end of ${pole.name}`, "A quick bonk", { name: "the butt end", reach: pole.w.melee, bonus: Number(pole.row.hit) || 0, expr: "1d4" + Scaling.sign(mod("str")), type: "bludgeoning", finesse: false });
    const sword = rows.find(x => x.w.melee && !unarmed(x));
    if (sword && entry.gwm && has.has("great-weapon-master")) bonusAttack("bonus:cleave", `Follow through: ${sword.name}`, "One more swing", { name: sword.name, bonus: Number(sword.row.hit) || 0, expr: sword.info.expr, type: sword.info.type, finesse: sword.w.finesse });
    if (sword && entry.raging && entry.frenzy) bonusAttack("bonus:frenzy", `Frenzy: ${sword.name}`, "One more angry swing", { name: sword.name, bonus: Number(sword.row.hit) || 0, expr: sword.info.expr, type: sword.info.type, finesse: sword.w.finesse });
  }

  // ----- spells -----
  const noCast = raging() ? "You cannot cast while raging." : Powers.shapeOf(sh) && !feature("beast-spells") ? "A beast cannot cast." : sh.build && derived && (derived.warnings || []).some(w => w.code === "armor-not-proficient") ? "You cannot cast in that armor." : "";
  const sorc = lv("sorcerer"), picks = JSON.stringify((feature("metamagic") || {}).choices || []);
  const points = () => powerUses(sh, derived, "font-of-magic", sorc);
  const cardFor = () => ({ sh, token, target, sender, map, it, entry, up, did, derived, add, said, self, friend, foe, saveDc: 8 + prof + Math.max(mod("int"), mod("wis"), mod("cha")) });
  for (const s of noCast ? [] : spellList) {
    if (s.time === "reaction") continue; // answered when its moment comes: an attack or a fall
    const effect = SpellOutcomes.outcome(s.id), slow = s.time === "long";
    if (slow && (it || !effect)) continue; // a long casting: only outside a fight
    const ways = s.ways.filter(w => w.way !== "ritual" || (effect && !it));
    const usable = ways.filter(w => w.left === null || w.left > 0), first = usable[0] || ways[0];
    if (!first) continue;
    const roll1 = first.roll, heal = !!(roll1 && roll1.heal), missile = s.id === "magic-missile";
    const special = !!effect && !missile && !(roll1 && (s.attack !== undefined || s.save || heal));
    const harmful = special ? effect.on === "foe" || effect.on === "area" : !heal && (s.attack !== undefined || !!s.save || missile);
    if (harmful ? !foe || !standing(target) : foe && !(special && (effect.on === "any" || effect.dispel))) continue;
    if (special && effect.on === "fallen" && !(friend && friend.hp <= 0)) continue;
    if (special && effect.on === "self" && !self) continue;
    if (entry && entry.bonusSpell && !(s.level === 0 && s.time === "action")) continue;
    if (entry && entry.leveledSpell && s.time === "bonus") continue;
    const range = EncounterPlay.spellReach(s.range), selfOnly = /^self/i.test(s.range) && !harmful && !heal;
    if (selfOnly && !self) continue;
    const cast = (way, meta = {}) => () => {
      if (harmful && starts()) return declare();
      const done = HeroSpells.cast(spellDerived, sh.play, deriveCatalogs(), { spell: s.id, way: way.way, classId: s.classId || undefined });
      if (done.error) return done.error;
      if (way.left !== null) { sh.play = done.play; sh.rev = (sh.rev || 0) + 1; }
      for (const b of Powers.boons(sh).filter(b => b.invisible && !b.stays && b.name !== s.name)) { Powers.drop(sh, b.name); Powers.lift(token, "invisible"); } // casting ends being unseen, as attacking does
      if (meta.cost) points().spend(meta.cost);
      spend(meta.quickened ? "bonus" : slow ? "free" : s.time, "spell");
      if (s.concentration) concentrationBegin({ creature: effectTarget(token), id: "conc-" + crypto.randomUUID(), name: s.name, source: sh.name, visibility: "named" });
      if (entry) { if (s.time === "bonus") entry.bonusSpell = true; else if (s.level > 0) entry.leveledSpell = true; }
      const dice = way.roll;
      if (special) return Powers.outcome(cardFor(), s, effect);
      if (dice && dice.heal) {
        const slot = Number((/(\d+)/.exec(way.way) || [])[1]) || s.level, more = subclass("cleric", "life") && s.level > 0 ? 2 + slot : 0;
        const most = feature("supreme-healing") && /(\d+)d(\d+)/.exec(dice.dice);
        const rolled = roll(dice.dice);
        const got = healHero(heroSheetOf(target), (most ? Number(most[1]) * Number(most[2]) + Number((/\+(\d+)/.exec(dice.dice) || [])[1] || 0) : rolled.total) + more);
        chat({ who, roll: rolled, label: `${sh.name}: ${s.name} healing`, ...(got !== rolled.total ? { shown: got, why: "health given back" } : {}) }); // the pop-up shows the health given back
        if (more && !self && feature("blessed-healer")) healHero(sh, 2 + slot);
        return said(`${sh.name} heals ${self ? "up" : target.name} with ${s.name}: ${got} health back!`);
      }
      if (missile) {
        monsterReady(target);
        const darts = parseInt(dice.each, 10) || 3; let total = 0; for (let k = 0; k < darts; k++) total += roll(dice.dice).total;
        return said(`${sh.name}'s magic darts hit ${spoken(target)} for ${total} damage!` + hurtMonster(target, total));
      }
      if (dice && s.attack !== undefined) {
        const shot = range > 5 ? { long: false } : null, times = s.id === "eldritch-blast" ? HeroOptions.beams(level) : parseInt(dice.each, 10) || 1; // the rays of Scorching Ray
        const lines = []; for (let k = 0; k < times && standing(target); k++) lines.push(strike({ name: s.name, bonus: s.attack, expr: meta.empowered ? dice.dice + "+" + Math.max(1, mod("cha")) : dice.dice, type: dice.type, melee: range <= 5, finesse: false, shot, spell: true, level: s.level }));
        if (s.id === "eldritch-blast" && standing(target) && JSON.stringify((feature("eldritch-invocations") || {}).choices || []).includes("repelling-blast")) pushAway(token, target, 10);
        const other = meta.twinned && foesHere().find(m => m !== target && EncounterPlay.feet(token, m, grid) <= range && clearLine(token, m));
        if (other) {
          monsterReady(other);
          const a2 = roll(d20Plus(s.attack)), d2 = roll(dice.dice);
          chat({ who, roll: a2, label: `${sh.name}: ${s.name} at the second target` });
          lines.push(a2.total >= monsterNumbers(other).ac ? `It also hits ${spoken(other)} for ${d2.total} damage!` + hurtMonster(other, d2.total) : `The second one misses ${spoken(other)}.`);
        }
        return lines.join(" ");
      }
      if (dice && s.save) {
        const def = (deriveCatalogs().spells || []).find(x => x.id === s.id) || {};
        return saveOrSuffer({ name: s.name, dice: meta.empowered ? dice.dice + "+" + Math.max(1, mod("cha")) : dice.dice, type: dice.type, save: s.save, half: /half as much/i.test([].concat(def.description || []).join(" ")), level: s.level, disadvantage: meta.heightened });
      }
      if (state.sneak && harmful) delete state.sneak[sh.id];
      return said(`${sh.name} casts ${s.name}!`);
    };
    const offFor = way => blockedBy(slow ? "free" : s.time) || (heal && friend && dead(friend) ? BEYOND : "") || (way.left !== null && way.left <= 0 ? "No magic left for this. Rest to get it back." : !self && (dist > range || walled) ? "Too far away. Move closer first." : heal && friend && friend.hp >= friend.hpMax ? "Already at full health." : heal && self && sh.hp >= sh.hpMax ? "Already at full health." : "");
    add({ key: "spell:" + s.id, group: (heal || harmful) && roll1 ? "magic" : "extra", label: (heal ? "Heal with " : "Cast ") + s.name, sub: first.left === null ? "As often as you like" : first.left + " left", off: offFor(first), run: cast(first) });
    // a stronger slot, when the hero has one and wants to spend it
    for (const way of usable.slice(1)) add({ key: "spell:" + s.id + ":" + way.way, group: "extra", label: `${s.name}: ${way.label.toLowerCase()}`, sub: (way.roll ? way.roll.dice + " " : "") + `(${way.left} left)`, off: offFor(way), run: cast(way) });
    // a sorcerer's ways of bending a spell, paid with sorcery points
    if (picks !== "[]" && sorc >= 3 && !slow) {
      const reachOff = first.left !== null && first.left <= 0 ? "No magic left for this." : !self && (dist > range || walled) ? "Too far away. Move closer first." : "";
      const bend = (id, label, hint, cost, meta, off) => { if (picks.includes(id)) add({ key: "spell:" + s.id + ":" + id, group: "extra", label: `${s.name}: ${label}`, sub: `${hint} (${cost} point${cost > 1 ? "s" : ""}, ${points().left} left)`, off: points().left < cost ? "Not enough sorcery points." : off === undefined ? offFor(first) : off, run: cast(first, { ...meta, cost }) }); };
      if (s.time === "action") bend("quickened", "fast", "Uses your quick extra instead", 2, { quickened: true }, blockedBy("bonus") || reachOff);
      if (harmful && roll1) bend("empowered", "stronger", "More damage", 1, { empowered: true });
      if (harmful && s.save) bend("heightened", "harder to dodge", "It rolls two dice and keeps the worse", 3, { heightened: true });
      if (harmful && s.attack !== undefined && s.id !== "eldritch-blast" && !/cone|line|radius/i.test(s.range)) bend("twinned", "two targets", "A second monster is hit too", Math.max(1, s.level), { twinned: true });
    }
  }

  // ----- a sheet filled in by hand: the spells its rows and its text name (engine/hand-spells.js) -----
  if (!sh.build) handMagic();
  function handMagic() {
    if (noCast) return;
    const catalogs = deriveCatalogs(), known = new Set(spellList.map(s => s.id));
    // the slots: the sheet's own counters when its spells were chosen in the app, else counted here until a long rest
    const counted = slotCounters(), own = spellDerived ? null : HandSpells.slotsOf(sh, catalogs);
    const slots = def => (def.level === 0 ? [{ level: 0 }]
      : own ? Object.entries(own).map(([level, max]) => ({ level: Number(level), uses: powerUses(sh, null, "slot:" + level, max) })).filter(x => x.level >= def.level).map(x => ({ level: x.level, left: x.uses.left, spend: () => x.uses.spend() })).filter(x => x.left > 0)
        : counted.filter(x => x.level >= def.level).map(x => ({ level: x.level, spend: () => x.spend() })));
    const timeOf = def => (HeroSpells.timeOf(def.castingTime) === "long" ? "free" : HeroSpells.timeOf(def.castingTime));
    // what stops this casting: the turn, the rule of one quick spell a turn, the slots, the distance
    const offFor = (def, way, range) => {
      const time = timeOf(def);
      return blockedBy(time) || (entry && ((entry.bonusSpell && !(def.level === 0 && time === "action")) || (entry.leveledSpell && time === "bonus")) ? "After a quick spell you can only cast a cantrip this turn." : "")
        || (!way ? "No magic left for this. Rest to get it back." : !self && (dist > range || walled) ? "Too far away. Move closer first." : "");
    };
    const pay = (def, way) => {
      if (way.spend) way.spend();
      spend(timeOf(def), "spell");
      if (entry) { if (timeOf(def) === "bonus") entry.bonusSpell = true; else if (def.level > 0) entry.leveledSpell = true; }
      sh.rev = (sh.rev || 0) + 1;
    };
    const sub = way => (!way ? "" : way.level === 0 ? "As often as you like" : way.left !== undefined ? way.left + " left" : "Level " + way.level + " slot");
    if (self || friend) for (const def of HandSpells.helpers(sh, catalogs)) {
      if (known.has(def.id)) continue;
      const hero = heroSheetOf(target), range = EncounterPlay.spellReach(def.range);
      if (def.id === "spare-the-dying") {
        if (self || hero.hp > 0 || dead(hero) || (hero.death || {}).s >= 3) continue;
        add({ key: "hand:" + def.id, group: "magic", label: "Cast " + def.name, sub: "As often as you like", off: offFor(def, { level: 0 }, range),
          run() { pay(def, { level: 0 }); hero.death = { s: 3, f: 0 }; hero.rev = (hero.rev || 0) + 1; return said(`${sh.name} steadies ${hero.name}: safe for now.`); } });
        continue;
      }
      const ways = slots(def);
      for (const [i, way] of (ways.length ? ways : [null]).entries()) {
        const off = (dead(hero) ? BEYOND : "") || offFor(def, way, range) || (hero.hp >= hero.hpMax ? "Already at full health." : "");
        add({ key: "hand:" + def.id + (i ? ":" + way.level : ""), group: i ? "extra" : "magic", label: i ? `${def.name}: level ${way.level} slot` : "Heal with " + def.name, sub: sub(way), off, run() {
          pay(def, way);
          const rolled = roll(HandSpells.healDice(sh, def, way.level)), got = healHero(hero, rolled.total);
          chat({ who, roll: rolled, label: `${sh.name}: ${def.name} healing`, ...(got !== rolled.total ? { shown: got, why: "health given back" } : {}) });
          return said(`${sh.name} heals ${self ? "up" : target.name} with ${def.name}: ${got} health back!`);
        } });
      }
    }
    if (!foe || !standing(target)) return;
    (sh.attacks || []).forEach((row, i) => {
      const def = row && HandSpells.combatSpell(row, catalogs), info = def && require("./client/hero-cues.js").attackInfo(row);
      if (!def || !info.expr || known.has(def.id)) return;
      const range = EncounterPlay.spellReach(def.range), words = [].concat(def.description || []).join(" "), way = slots(def)[0];
      const asked = /(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw/i.exec(words);
      const save = info.save || (def.id !== "magic-missile" && !/(ranged|melee) spell attack/i.test(words) && asked
        ? { abil: asked[1].slice(0, 3).toLowerCase(), dc: (info.typed && info.typed.dc) || 8 + prof + HandSpells.castMod(sh) } : null);
      const name = row.name.replace(/ \(spell\)$/i, "");
      // the darts, rays and beams of the casting, and the dice the slot and the hero's level give it (engine/hand-spells.js)
      const cast = HandSpells.castRoll(info.expr, def, way ? way.level : def.level, level);
      add({ key: "atk:" + i, group: "magic", label: "Cast " + name, sub: sub(way), off: offFor(def, way, range), run() {
        if (starts()) return declare();
        pay(def, way);
        if (def.id === "magic-missile") {
          monsterReady(target);
          const d = roll(cast.expr); chat({ who, roll: d, label: `${sh.name}: ${name} damage (${cast.times} darts)` });
          return said(`${sh.name}'s ${cast.times} magic darts hit ${spoken(target)} for ${d.total} damage!` + hurtMonster(target, d.total));
        }
        if (save) return saveOrSuffer({ name, dice: cast.expr, type: info.type, save, half: /half as much/i.test(words), level: def.level });
        const lines = [];
        for (let k = 0; k < cast.times && standing(target); k++) lines.push(strike({ name, bonus: Number(row.hit) || 0, expr: cast.each, type: info.type, melee: range <= 5, finesse: false, shot: range > 5 ? { long: false } : null, spell: true, level: def.level }));
        return lines.join(" ");
      } });
    });
  }

  // ----- class, people's and feats' powers -----
  const power = (key, label, sub, cost, uses, off, run, group = "power") => add({ key: "power:" + key, group, label, sub: sub + (uses && Number.isFinite(uses.left) ? ` (${uses.left} left)` : ""), off: blockedBy(cost) || (uses && uses.left <= 0 ? "Used up. Rest to get it back." : off || ""), run() { if (uses) uses.spend(); spend(cost, "hand"); return run(); } });
  const fighter = lv("fighter"), barbarian = lv("barbarian"), paladin = lv("paladin"), monk = lv("monk"), bard = lv("bard"), cleric = lv("cleric");
  const enemyAt = reach => (dist > reach || walled ? "Too far away. Move closer first." : "");
  const channel = () => powerUses(sh, derived, "channel-divinity", cleric >= 18 ? 3 : cleric >= 6 ? 2 : 1);
  if (self && fighter) power("second-wind", "Second Wind", "Heal yourself", "bonus", powerUses(sh, derived, "second-wind", 1), sh.hp >= sh.hpMax ? "You are at full health." : "", () => said(`${sh.name} takes a second wind: ${healHero(sh, roll("1d10+" + fighter).total)} health back!`));
  if (self && fighter >= 2 && it) power("action-surge", "Action Surge", "Do a big thing again", "free", powerUses(sh, derived, "action-surge", 1), did.action ? "" : "Use your big thing first.", () => { if (entry) { delete entry.swings; delete entry.loaded; if (entry.did) delete entry.did.action; } return said(`${sh.name} surges and can act again!`); });
  if (self && barbarian && it) {
    const uses = powerUses(sh, derived, "rage", barbarian >= 6 ? 4 : barbarian >= 3 ? 3 : 2), heavyArmor = sh.build && derived && /chain|splint|plate|ring mail/i.test((derived.ac || {}).formula || "");
    const off = raging() ? "You are already raging." : heavyArmor ? "You cannot rage in heavy armor." : "";
    power("rage", "Rage", "Hit harder, get hurt less", "bonus", uses, off, () => { if (entry) entry.raging = true; return said(`${sh.name} flies into a rage!`); });
    if (subclass("barbarian", "berserker")) power("frenzy", "Frenzied rage", "Rage, with an extra swing each turn", "bonus", uses, off, () => { if (entry) { entry.raging = true; entry.frenzy = true; } return said(`${sh.name} flies into a frenzy!`); }, "extra");
  }
  if (!foe && (self || friend) && paladin) {
    const u = powerUses(sh, derived, "lay-on-hands", paladin * 5), hero = heroSheetOf(target), amount = Math.min(u.left, hero.hpMax - Math.max(0, hero.hp));
    add({ key: "power:lay-on-hands", group: "power", label: "Healing touch", sub: `${u.left} health left to give`, off: blockedBy("action") || (u.left <= 0 ? "Used up. Rest to get it back." : amount <= 0 ? "Already at full health." : !self && dist > 5 ? "Move next to them first." : ""),
      run() { u.spend(amount); spend("action", "hand"); return said(`${sh.name} lays hands on ${self ? "their own wounds" : target.name}: ${healHero(hero, amount)} health back!`); } });
  }
  if (self && paladin) power("divine-sense", "Divine Sense", "Feel for great evil nearby", "action", powerUses(sh, derived, "divine-sense", Math.max(1, 1 + mod("cha"))), "", () => {
    const found = state.tokens.filter(m => m.map === map && isFoeToken(m) && standing(m) && /zombie|skeleton|ghost|ghoul|wraith|wight|vampire|spirit|specter|banshee|reaper|undead|demon|devil|fiend/i.test(m.name) && EncounterPlay.feet(token, m, grid) <= 60);
    for (const m of found) if (m.hidden) { reveal(m); delete m.stealth; }
    return said(found.length ? `You spot something! ${sh.name} feels ${found.map(m => m.name).join(", ")} nearby.` : `${sh.name} feels nothing strange nearby.`);
  }, "extra");
  if (friend && !self && bard) power("inspire", "Inspire them", "They add a die to one hit roll", "bonus", powerUses(sh, derived, "bardic-inspiration", Math.max(1, mod("cha"))), (state.inspired || {})[friend.id] ? "They are already inspired." : enemyAt(60), () => {
    (state.inspired = state.inspired || {})[friend.id] = "d" + (bard >= 15 ? 12 : bard >= 10 ? 10 : bard >= 5 ? 8 : 6);
    return said(`${sh.name} inspires ${friend.name}!`);
  });
  if (subclass("cleric", "life") && cleric >= 2 && !foe && (self || friend)) {
    const hero = heroSheetOf(target), amount = Math.max(0, Math.min(cleric * 5, Math.floor(hero.hpMax / 2) - Math.max(0, hero.hp)));
    power("preserve-life", "Preserve Life", "Holy healing for the badly hurt", "action", channel(), amount <= 0 ? "They are not badly hurt." : enemyAt(30), () => said(`${sh.name} calls on holy light: ${self ? sh.name : hero.name} gets ${healHero(hero, amount)} health back!`));
  }
  if (derived) for (const f of derived.features || []) {
    if (f.id === "breath-weapon") {
      if (!foe || !standing(target) || !f.values || !f.values.damage) continue;
      const reach = parseInt(f.values.range, 10) || 15;
      power("breath-weapon", "Breath attack", String(f.values.damageType || "") + " breath", "action", powerUses(sh, derived, f.id, 1), enemyAt(reach), () => { if (starts()) return declare(); return saveOrSuffer({ name: "breath", dice: f.values.damage, type: f.values.damageType, save: { dc: f.values.saveDc, abil: String(f.values.save || "dex").slice(0, 3).toLowerCase() }, half: true }); });
    }
  }

  // ----- what everybody can do -----
  const trick = (key, label, sub, cost, off, run, group = "trick") => add({ key: "trick:" + key, group, label, sub, off: blockedBy(cost) || off || "", run() { spend(cost, "hand"); return run(); } });
  const quick = rogue >= 2 ? "bonus" : "action";
  const check = (skill, ability) => {
    let more = heroBonus(sh, ability, skill) + (skill === "Stealth" ? Powers.sum(sh, "stealth") : 0);
    for (const b of Powers.boons(sh).filter(b => b.check)) { more += Powers.die(b.check); if (b.once) Powers.drop(sh, b.name); }
    const r = luckyRoll(derived, d20Plus(more), (skill === "Stealth" && feature("supreme-sneak")) ? "adv" : Powers.checkMode(sh, ability, skill));
    for (const b of Powers.boons(sh).filter(b => b.checkAdv && b.once)) Powers.drop(sh, b.name); // advantage made ready for one check is used up by it
    if (skill === "Athletics" && feature("indomitable-might")) r.total = Math.max(r.total, Number((sh.abil || {}).str) || 0);
    // a rogue's reliable talent: the die never counts as less than 10 on a trained skill
    if (feature("reliable-talent") && r.nat < 10 && ((derived && derived.skills && derived.skills[skill]) || {}).proficient) r.total += 10 - r.nat;
    return r;
  };
  const plus = (skill, ability) => `${skill} ${Scaling.sign(heroBonus(sh, ability, skill))}`;
  // a check the DM judges; without a DM's number, 12 or more works
  const judged = (skill, ability, what) => { const r = check(skill, ability); chat({ who, roll: r, label: `${sh.name}: ${skill}` }); askDM(`${sh.name} ${what} (${skill} ${r.total}). Say what happens.`, r.total >= 12 ? `It works for ${sh.name}!` : `It does not work this time.`); return r.total >= 12 ? "It works!" : "No luck this time."; };
  if (foe && standing(target)) {
    const te = targetEntry();
    if (it) trick("scare", "Scare it", plus("Intimidation", "cha"), "action", dist > 30 ? "Too far away. Move closer first." : te && te.shaken ? "It is already scared." : "", () => {
      const r = check("Intimidation", "cha"), ok = r.total >= 10 + monsterNumbers(target).wis;
      chat({ who, roll: r, label: `${sh.name}: Scare` }); if (ok && te) te.shaken = true;
      return said(ok ? `${sh.name} scares ${spoken(target)}: its next attack is shaky.` : `${spoken(target)} is not scared of ${sh.name}.`);
    });
    if (it) trick("help", "Help a friend hit it", "Your friend rolls two dice", "action", dist > 5 ? "Move next to it first." : "", () => { if (te) te.helped = sh.id; return said(`${sh.name} distracts ${spoken(target)}: the next friend to attack it has advantage!`); });
    // a grab or a shove takes the place of one attack
    const contest = (key, label, cond, done) => { if (it) add({ key: "trick:" + key, group: "trick", label, sub: plus("Athletics", "str"), off: blockedBy("action", true) || (dist > 5 ? "Move next to it first." : (target.conds || []).includes(cond) ? "Already done." : ""),
      run() {
        if (entry) entry.swings = swings + 1; spend("action", "attack"); monsterReady(target);
        const r = check("Athletics", "str"), n = monsterNumbers(target), theirs = roll(d20Plus(Math.max(Number(n.saves.str) || 0, Number(n.saves.dex) || 0)));
        chat({ who, roll: r, label: `${sh.name}: ${label}` });
        if (r.total <= theirs.total) return said(`${spoken(target)} shakes ${sh.name} off.`);
        target.conds = [...new Set([...(target.conds || []), cond])]; return said(`${sh.name} ${done} ${spoken(target)}!`);
      } }); };
    contest("shove", "Push it over", "prone", "knocks down");
    contest("grab", "Grab it", "grappled", "grabs hold of");
    const known = (state.learned || []).includes(sh.id + "|" + target.name);
    for (const skill of ["Arcana", "Nature", "Religion", "History"]) add({ key: "trick:learn:" + skill, group: "extra", label: `What is it? (${skill})`, sub: plus(skill, "int"), off: known ? "You already thought about this one." : "", run() {
      const r = check(skill, "int"), n = monsterNumbers(target);
      state.learned = [...(state.learned || []), sh.id + "|" + target.name].slice(-300);
      chat({ who, roll: r, label: `${sh.name}: ${skill}` });
      if (r.total < 11) return "You are not sure what it is.";
      const weak = ((n.defenses || {}).vulnerabilities || []).join(", "), tough = [...((n.defenses || {}).resistances || []), ...((n.defenses || {}).damageImmunities || [])].join(", ");
      return `${n.ac >= 16 ? "It is hard to hit." : n.ac <= 12 ? "It is easy to hit." : "It is not too hard to hit."}${weak ? " It is weak against " + weak + "." : ""}${tough ? " Do not count on " + tough + "." : ""}`;
    } });
    add({ key: "trick:talk", group: "trick", label: "Talk to it", sub: "See if it answers", off: "", run() { said(`${sh.name} calls out to ${spoken(target)}.`); askDM(`${sh.name} wants to talk to ${target.name}.`, `${EncounterPlay.capital(spoken(target))} does not answer.`); return `You call out to ${spoken(target)}.`; } });
    for (const [skill, ability, label, what] of [["Persuasion", "cha", "Try to calm it", "tries to calm"], ["Deception", "cha", "Try to trick it", "tries to trick"], ["Animal Handling", "wis", "Soothe it like an animal", "tries to soothe"]])
      add({ key: "trick:talk:" + skill, group: "extra", label, sub: plus(skill, ability), off: blockedBy("action"), run() { spend("action", "hand"); return judged(skill, ability, `${what} ${target.name}`); } });
  }
  if (friend && !self && friend.hp <= 0 && !(friend.death && (friend.death.s >= 3 || friend.death.f >= 3))) trick("stabilize", "Stop the bleeding", plus("Medicine", "wis"), "action", dist > 5 ? "Move next to them first." : "", () => {
    const r = check("Medicine", "wis"); chat({ who, roll: r, label: `${sh.name}: Medicine` });
    if (r.total < 10) return said(`${sh.name} tries to help ${friend.name}, but it does not work yet.`);
    friend.death = { s: 3, f: 0 }; friend.rev = (friend.rev || 0) + 1; return said(`${sh.name} steadies ${friend.name}: safe for now.`);
  });
  // with no DM nobody is out for good: a friend beside a hero who has fallen (or lies steadied) helps them up
  if (friend && !self && friend.hp <= 0 && friend.death && (friend.death.s >= 3 || friend.death.f >= 3) && typeof neverOut === "function" && neverOut()) trick("helpup", "Help them up", plus("Medicine", "wis"), "action", dist > 5 ? "Move next to them first." : "", () => {
    const r = check("Medicine", "wis"); chat({ who, roll: r, label: `${sh.name}: Medicine` });
    if (r.total < 10) return said(`${sh.name} tries to help ${friend.name} up, but it does not work yet.`);
    wakeHero(friend, false); return said(`${sh.name} helps ${friend.name} up! ${friend.name} has 1 HP.`);
  });
  const potions = ((sh.build && sh.build.equipment) || []).reduce((n, e) => n + (/potion[- ]of[- ]healing$/i.test(typeof e === "string" ? e : e.id || e.name || "") ? (e.quantity || 1) : 0), 0) - (((state.potionsUsed || {})[sh.id]) || 0);
  if (potions > 0 && (self || friend)) trick("potion", self ? "Drink a healing potion" : "Give them a healing potion", `${potions} left`, "action", !self && dist > 5 ? "Move next to them first." : "", () => {
    (state.potionsUsed = state.potionsUsed || {})[sh.id] = ((state.potionsUsed || {})[sh.id] || 0) + 1;
    return said(`${sh.name} ${self ? "drinks" : "gives " + target.name} a healing potion: ${healHero(heroSheetOf(target), roll("2d4+2").total)} health back!`);
  });
  if (self) {
    // nobody hides from a creature that can see them; before a fight a hero may creep along, and monsters may notice
    const hideOff = it && entry && entry.unseen ? "You are already hidden." : !it && quietOf(sh) !== null ? "You are already sneaking." : it && seenByFoe() ? "Move behind something first." : "";
    trick("hide", it ? "Hide" : "Sneak", "Others must roll to notice you · " + plus("Stealth", "dex"), it ? quick : "free", hideOff, () => {
      const r = check("Stealth", "dex"); chat({ who, roll: r, label: `${sh.name}: Hide`, to: [who] }); // the number is the hider's own: the others roll against it
      if (!it) { (state.sneak = state.sneak || {})[sh.id] = r.total; return "You move quietly. Monsters may not notice you, and your friends must roll to keep sight of you."; }
      const ok = foesHere().every(o => r.total >= monsterNumbers(o).passive); if (ok && entry) { entry.unseen = true; entry.stealth = r.total; }
      return said(ok ? `${sh.name} slips out of sight!` : `${sh.name} tries to hide, but is spotted.`);
    });
    if ((it && entry && entry.unseen) || (!it && quietOf(sh) !== null)) trick("unhide", "Stop hiding", "Step back into view", "free", "", () => { sneakStop(sh); return "You step back into view."; });
    // with no DM the table answers a search itself, one action and one roll at a time (guided exploration)
    if (noDM()) guidedTricks({ sh, token, map, it, who, trick, check, plus, said });
    else for (const [skill, ability] of [["Perception", "wis"], ["Investigation", "int"], ["Survival", "wis"]]) trick("search:" + skill, `Search (${skill})`, plus(skill, ability), it ? "action" : "free", "", () => {
      const r = check(skill, ability); chat({ who, roll: r, label: `${sh.name}: ${skill}` });
      const found = state.tokens.filter(m => m.map === map && isFoeToken(m) && ((m.hidden && m.ambush) || (!m.hidden && unfound(m))) && EncounterPlay.feet(token, m, grid) <= 60 && clearLine(token, m) && r.total >= lurkingRoll(m));
      for (const m of found) { if (unfound(m)) m.located = true; reveal(m); delete m.stealth; }
      const friends = skill === "Perception" ? sneakSearch(sh, token, r.total) : ""; // heroes out of sight: told to this player alone
      if (found.length) return [said(`You spot something! ${sh.name} sees ${found.map(m => m.name).join(", ")}.`), friends].filter(Boolean).join(" ");
      const loot = searchFinds(sh, token, skill, r.total);
      if (loot) return [loot, friends].filter(Boolean).join(" ");
      if (friends) return friends;
      askDM(`${sh.name} searches (${skill} ${r.total}). Say what they find.`, `${sh.name} finds nothing more.`); return "You don't notice anything.";
    }, skill === "Perception" ? "trick" : "extra");
  }
  if (self && it) {
    if (up && !did.action && !did.bonus) {
      const friendTied = it.order[it.turn + 1];
      if (friendTied && friendTied.hero && friendTied.value === entry.value) add({ key: "trick:tie", group: "trick", label: `Let ${friendTied.name} go first`, sub: "You both rolled the same", off: "", run() {
        it.order.splice(it.turn, 2, friendTied, entry); formTurn(map); return said(`${friendTied.name} goes first.`);
      } });
    }
    trick("dodge", "Dodge", "Harder to hit until your next turn", "action", "", () => { if (entry) entry.dodge = true; return said(`${sh.name} gets ready to dodge.`); });
    const dash = (key, label, cost, uses) => add({ key: "trick:" + key, group: "trick", label, sub: "Move twice as far" + (uses ? ` (${uses.left} ki left)` : ""), off: blockedBy(cost) || (combatMovement.dashed(state, token) ? "You are already running." : ""), run() {
      const message = combatMovement.dash(state, token, who, companionOwner);
      if (!message.startsWith("Dash used.")) return message;
      if (uses) uses.spend(); spend(cost, "dash"); return "You can move twice as far this turn.";
    } });
    const away = (key, label, cost, uses) => trick(key, label, "No swings at you as you leave" + (uses ? ` (${uses.left} ki left)` : ""), cost, entry && entry.disengaged ? "You are already being careful." : "", () => { if (uses) uses.spend(); if (entry) entry.disengaged = true; return said(`${sh.name} backs away carefully.`); });
    const u = monk >= 2 ? ki() : null;
    dash("dash", "Run further", quick);
    away("disengage", "Step away safely", quick);
    if (u && u.left > 0) {
      dash("dash:ki", "Run further, quickly (ki)", "bonus", u);
      away("disengage:ki", "Step away, quickly (ki)", "bonus", u);
      trick("dodge:ki", "Dodge, quickly (ki)", `Harder to hit (${u.left} ki left)`, "bonus", "", () => { u.spend(); if (entry) entry.dodge = true; return said(`${sh.name} gets ready to dodge.`); });
    }
    if ((token.conds || []).includes("prone")) add({ key: "trick:stand", group: "power", label: "Stand up", sub: "Uses half your movement", off: blockedBy("free") || (moveLeft() < (Number(sh.speed) || 30) / 2 ? "You do not have enough movement left." : ""), run() {
      combatMovement.add(state, token, who, companionOwner, (Number(sh.speed) || 30) / 2); token.conds = token.conds.filter(c => c !== "prone"); return said(`${sh.name} gets up.`);
    } });
  }
  const bestMelee = rows.find(x => x.w.melee && !unarmed(x) && !x.info.save), bestShot = rows.find(x => (!x.w.melee || x.w.range) && !unarmed(x) && !x.info.save);
  // one weapon swing at another monster (whirlwind, volley, horde breaker): strike() works on `target`
  const strikeAt = (monster, x) => {
    const kept = target; target = monster;
    try {
      const near = x.w.melee && EncounterPlay.feet(token, monster, grid) <= x.w.melee;
      return strike({ name: x.name, bonus: Number(x.row.hit) || 0, expr: x.info.expr, type: x.info.type, finesse: x.w.finesse, melee: !!near, shot: near ? null : { long: false } });
    } finally { target = kept; }
  };
  const fistRow = rows.find(unarmed);
  if (friend && !self) {
    const band = bandOf(sh.id);
    if (!band || !band.members.includes(friend.id)) add({ key: "group:join", group: "trick", label: "Ask to join their group", sub: "Travel together", off: "", run: () => askToJoin(sh, friend) });
    for (const t of heldThings(sh).slice(0, 6)) add({ key: "give:" + t.id, group: "extra", label: `Give them ${t.name}`, sub: "Hand it over", off: dist > 5 && map ? "Move next to them first." : "", run: () => said(giveThing(sh, t, friend)) });
  }
  if (self && bandOf(sh.id)) add({ key: "group:leave", group: "extra", label: "Go on your own", sub: "Leave your group", off: "", run: () => { const b = bandOf(sh.id); setBand(sh.id, []); state.bands = (state.bands || []).filter(x => x.members.length > 1); return said(`${sh.name} goes their own way.`); } });
  if (foe && typeof villainVials === "function") for (const v of villainVials(target, sh)) add({ key: "vial:" + v.id, group: "extra", label: `Smash the vial of ${v.type.replace(/^Essence of /, "")}`, sub: `Stops ${v.power} until the end of his next turn. The vial is gone.`,
    off: blockedBy("action") || (dist > 60 ? "Too far away." : ""), run() { spend("action", "hand"); return said(villainSmash(target, sh, v)); } });
  Powers.choices({ sh, token, target, sender, map, it, entry, up, did, derived, add, power, said, spend, blockedBy, lv, feature, mod, prof, dist, walled, foe, friend, self, has, grid,
    starts, declare, strike, strikeAt, bestMelee, bestShot, fistExpr: fistRow ? fistRow.info.expr : "1d4" + Scaling.sign(Math.max(mod("dex"), mod("str"))), targetEntry, slotCounters,
    saveDc: 8 + prof + Math.max(mod("int"), mod("wis"), mod("cha")) });
  return out;
}

// what a search turns up that the map was given to hide (the discovery section); "" when nothing
function searchFinds(sh, token, skill, total) {
  if (typeof discover !== "function") return "";
  return discover(sh, token, skill, total) || shelfSearch(sh, token);
}
// ----- a library's shelves, a room's own checks, guardians and what a victory leaves (content/map-things.json) -----
const campaignThings = () => (typeof CONTENT === "undefined" || typeof MapThings !== "object" ? { shelves: null, guardians: [] } : MapThings.load(CONTENT));
const roomNameOf = url => (catalog().maps.find(m => m.url === url) || {}).name || "";
const booksFound = () => libraryFound();
function markBook(id, located) {
  const found = libraryFound(), e = found.find(x => x.id === id);
  if (e) e.located = located; else found.push({ id, located, text: false, at: Date.now() });
  state.library = { found };
}
// One search of the shelves: a d20 and a d10 name a book by its discovery number. A book shelved in this room is taken
// down and opens for the finder alone; one shelved elsewhere, or behind a ward, is only located. A book already found
// gives a catalog note, and three notes pay for one book of the finder's choosing from these shelves.
function shelfSearch(sh, token) {
  const shelves = campaignThings().shelves, here = roomNameOf(token.map);
  if (!shelves || !shelves.maps.includes(here) || typeof LIBRARY === "undefined" || !LIBRARY) return "";
  const shelved = thingList().filter(t => t.kind === "book" && !t.holder), lock = shelves.restricted;
  const shut = t => !!lock && roomNameOf(t.map) === lock.map && !happened(lock.until);
  const take = t => {
    thingSet(t.id, { hidden: false });
    if (!thingGiveTo(t, sh)) return "";
    markBook(t.ref, false); openFor(sh, t);
    chat({ sys: true, text: `📖 ${sh.name} finds a book: ${t.name}.` });
    return `You find ${t.name}!`;
  };
  const known = booksFound(), waiting = shelved.find(t => t.map === token.map && !shut(t) && known.some(e => e.id === t.ref && e.located));
  if (waiting) return take(waiting);
  const d20 = 1 + crypto.randomInt(20), d10 = crypto.randomInt(10), roll = d20 + (d20 === 20 && d10 === 0 ? 10 : d10);
  chat({ sys: true, text: `${sh.name} searches the shelves: ${d20} on the d20 and ${d10} on the d10, ${roll} in all.` });
  const book = LIBRARY.books.find(b => Number(b.discovery) === roll), thing = book && shelved.find(t => t.ref === book.id);
  if (!book || !thing || known.some(e => e.id === book.id)) {
    state.catalogNotes = (Number(state.catalogNotes) || 0) + 1;
    const next = state.catalogNotes >= 3 && shelved.find(t => t.map === token.map && !shut(t) && !known.some(e => e.id === t.ref));
    if (next) { state.catalogNotes -= 3; return take(next); }
    chat({ sys: true, text: `${sh.name} finds a catalog note (${Math.min(3, state.catalogNotes)} of 3).` });
    return "Nothing new this time, but you find a catalog note.";
  }
  if (thing.map === token.map && !shut(thing)) return take(thing);
  markBook(book.id, true);
  const where = shut(thing) ? "behind a ward" : "in " + roomNameOf(thing.map).replace(/^\d+ /, "");
  chat({ sys: true, text: `📖 ${sh.name} finds where a book lies: ${book.title}, ${where}.` });
  return `${book.title} lies ${where}.`;
}
// a guardian that waits for its room's puzzle: no fight starts with it and no blow reaches it. It waits whoever is at the
// table, a DM who looks in during a fight too: only the room's own events wake it, or a DM who does so on purpose (shows
// that token, starts a fight on its map, adds it to one, or sends update { woken: true }; t.woken). Where the DM has taken
// the story or the fights into their own hands (autoStory or autoFight off) nothing sleeps.
function asleep(t) {
  if (!t || t.encounter || t.woken || state.autoStory === false || state.autoFight === false) return null; // only the placed guardians wait: what a table rolled acts, whatever its name
  const list = campaignThings().guardians || [];
  if (!list.length) return null;
  const room = roomNameOf(t.map), name = String(t.name).replace(/ \d+$/, "");
  return list.find(g => g.map === room && g.names.includes(name) && !g.until.every(happened)) || null;
}
// the fight in a room is won: what waited for that is laid out (the guardian's own, where the room has one)
function winReveal(map) {
  const foes = state.tokens.filter(t => t.map === map && isFoeToken(t)), room = roomNameOf(map);
  const guards = (campaignThings().guardians || []).filter(g => g.map === room).flatMap(g => g.names);
  const must = guards.length ? foes.filter(t => guards.includes(String(t.name).replace(/ \d+$/, ""))) : foes.filter(t => !t.hidden);
  if (!foes.some(t => !standing(t)) || must.some(standing)) return;
  const fallen = foes.filter(t => !standing(t)).sort((a, b) => (b.hpMax || 0) - (a.hpMax || 0))[0];
  for (const thing of thingList().filter(t => t.map === map && t.reveal === "victory" && t.hidden && !t.holder)) {
    thingSet(thing.id, { hidden: false, ...(thing.at === "fallen" ? { at: [fallen.x, fallen.y] } : {}) });
    chat({ sys: true, text: `✨ ${thing.name} is here to be taken.` });
    if (thing.opens) openMapDoor(map, thing.opens);
  }
}

// ----- class features, spells, rests and monster moves (engine/play-powers.js) -----
function spellsOfHero(sh) {
  const HeroSpells = require("./engine/hero-spells.js"), derived = sh.build ? fightDerived(sh) : HeroSpells.derivedOf(sh, deriveCatalogs());
  return { derived, list: derived ? HeroSpells.list(derived, sh.play, deriveCatalogs()) : [] };
}
const spellWay = s => s && s.ways.find(w => w.way !== "ritual" && (w.left === null || w.left > 0));
function spellReady(sh, id) {
  try { return !!spellWay(spellsOfHero(sh).list.find(s => s.id === id)); } catch { return false; }
}
function spendSpell(sh, id) {
  const HeroSpells = require("./engine/hero-spells.js"), { derived, list } = spellsOfHero(sh), s = list.find(x => x.id === id), way = spellWay(s);
  if (!way) return false;
  const done = HeroSpells.cast(derived, sh.play, deriveCatalogs(), { spell: id, way: way.way, classId: s.classId || undefined });
  if (way.left !== null && !done.error) { sh.play = done.play; sh.rev = (sh.rev || 0) + 1; }
  return !done.error;
}
// A profile's power or spell a monster uses on its own turn: paid from its pools and uses as when the DM presses it, and the
// DM told. dry: only asked whether it can. null when it cannot.
function payMove(t, move, dry) {
  const p = packProfileFor(t); if (!p) return null;
  const on = dry ? structuredClone(t) : t, form = packForm(t);
  let done;
  try { done = move.power ? CreatureProfiles.usePower(on, p, move.power, { form }) : CreatureProfiles.castSpell(on, p, move.cast, { form }); } catch { return null; }
  if (!dry) chat({ sys: true, secret: true, text: "🔒 " + done.text });
  return done;
}
// a monster's spell as a move: the ones a hero answers with a saving throw
function spellMove(name, dc) {
  const def = (deriveCatalogs().spells || []).find(s => String(s.name).toLowerCase() === String(name).toLowerCase());
  if (!def) return null;
  const HeroSpells = require("./engine/hero-spells.js"), words = [].concat(def.description || []).join(" "), save = /(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw/.exec(words);
  const entry = require("./engine/spell-outcomes.js").outcome(def.id), d = HeroSpells.diceOf(def, 3), dice = d ? HeroSpells.scaled(d, 0) : "";
  if (!save || HeroSpells.timeOf(def.castingTime) !== "action" || (!dice && !(entry && entry.cond))) return null;
  return { name: def.name, abil: save[1].slice(0, 3).toLowerCase(), dc, dice, type: d ? d.type : "", half: /half as much/i.test(words), cond: !dice && entry ? entry.cond : "",
    area: /radius|cube|cone|line/i.test(words), range: EncounterPlay.spellReach(def.range), once: def.level > 0, magic: true, spell: true };
}
const slotKeys = (sh, derived) => { const Build = require("./engine/build-sheet.js"); return derived ? { trackers: Build.trackers(derived), used: Build.cleanPlay(sh.play, derived).used } : { trackers: [], used: {} }; };
// gives back one use of a counter: a spell slot of this level ("pact": the pact slots)
function restoreSlot(sh, level) {
  const { trackers, used } = slotKeys(sh, spellsOfHero(sh).derived);
  const t = trackers.find(t => (level === "pact" ? t.group === "pact" : t.group === "slot" && t.level === level) && used[t.key] > 0);
  if (!t) return false;
  const next = { ...used, [t.key]: level === "pact" ? 0 : used[t.key] - 1 };
  if (!next[t.key]) delete next[t.key];
  sh.play = { used: next }; sh.rev = (sh.rev || 0) + 1; return true;
}
const slotSpent = (sh, level) => { const { trackers, used } = slotKeys(sh, spellsOfHero(sh).derived); return trackers.some(t => t.group === "slot" && t.level === level && used[t.key] > 0); };
function giveBack(sh, derived, id, n) {
  const uses = powerUses(sh, derived, id, Number(sh.level) || 1), most = Number(sh.level) || 1;
  uses.spend(-Math.max(0, Math.min(n, most - uses.left)));
}
// weapons a built hero carries but does not hold, and taking one out instead of the held ones
function spareWeapons(sh) {
  const list = (sh.build && sh.build.equipment) || [], weapons = deriveCatalogs().weapons || [];
  return list.flatMap(e => {
    if (!e || typeof e !== "object" || e.equipped !== false) return [];
    const w = weapons.find(x => x.id === e.id || x.id === e.baseItemId);
    return w ? [{ id: e.id || e.baseItemId, name: e.name || w.name }] : [];
  }).slice(0, 4);
}
function drawWeapon(sh, id) {
  const weapons = deriveCatalogs().weapons || [], isWeapon = e => weapons.some(w => w.id === (typeof e === "string" ? e : e.id) || w.id === (e && e.baseItemId));
  const equipment = sh.build.equipment.map(e => {
    if (!isWeapon(e)) return e;
    const item = typeof e === "string" ? { id: e } : e;
    return { ...item, equipped: (item.id || item.baseItemId) === id };
  });
  sh.build = BuildSheet.cleanBuild({ ...sh.build, equipment });
  BuildSheet.applyBuild(sh, deriveCatalogs()); sh.rev = (sh.rev || 0) + 1;
}
function restHeroPlay(sh, kind) {
  const derived = spellsOfHero(sh).derived;
  if (derived) sh.play = require("./engine/build-sheet.js").restPlay(sh.play, derived, kind);
  if (kind === "long") { if (state.fightUses) delete state.fightUses[sh.id]; }
  else if (state.fightUses && state.fightUses[sh.id]) for (const id of ["second-wind", "action-surge", "channel-divinity", "ki", "bardic-inspiration", "wild-shape", "dark-ones-own-luck", "stroke-of-luck"]) delete state.fightUses[sh.id][id];
  sh.rev = (sh.rev || 0) + 1;
}
// a whole night: the sheet, what was counted here and every lasting help or harm
function nightRest(sh) {
  require("./client/sheet-sync.js").longRest(sh);
  for (const k of ["fightUses", "ammoUsed", "inspired"]) if (state[k]) delete state[k][sh.id];
  sh.rev = (sh.rev || 0) + 1;
  if (typeof effectEvent === "function") effectEvent("long-rest", ["sheet:" + sh.id], "a long rest"); // and so do effects that end on one
  if (typeof Powers !== "undefined") Powers.longRest(sh);
  if (typeof LorePlay !== "undefined") LorePlay.rested(sh); // a night counts toward the next stage of a studied book
}
// what a spell that looks for things finds: monsters lying in wait come out
function revealNear(token, feet, o = {}) {
  const grid = fightGrid(token.map), found = [];
  // with no DM screen: what lies in wait or was placed to come out is found; a token kept out of sight for a later part of
  // the story is not on the map yet. With a DM screen: whatever is hidden there, as the DM's table always had it
  for (const m of state.tokens.filter(t => t.map === token.map && isFoeToken(t) && t.hidden && (!alone() || ((t.ambush || placedLurker(t)) && !reserved(t))) && standing(t) && EncounterPlay.feet(token, t, grid) <= feet)) { reveal(m); delete m.stealth; found.push(m.name); }
  if (typeof sneakReveal === "function") found.push(...sneakReveal(token, feet === true ? 120 : feet, !!o.invisible || !!o.truesight));
  return found.length ? `You spot something! ${found.join(", ")}.` : o.traps ? "No traps are waiting close by." : "Nothing is hiding close by.";
}
// the nearest closed door within reach of an opening spell; knock opens a locked one too
function openNear(sh, token, how) {
  const c = screenOf(sh.id), ctx = c && doorContext(c);
  if (!ctx || ctx.url !== token.map) return "";
  const grid = fightGrid(token.map), far = how === "knock" ? 60 : 30;
  const found = ctx.config.vision.doors.map((d, i) => ({ d, i, feet: EncounterPlay.feet(token, { x: (d.a.x + d.b.x) / 2, y: (d.a.y + d.b.y) / 2, size: 1 }, grid) }))
    .filter(x => x.d.state !== "open" && x.feet <= far && doorVisible(ctx, x.d) && (how === "knock" || x.d.locked !== true)).sort((a, b) => a.feet - b.feet)[0];
  if (!found) return "There is no door here that needs opening.";
  openDoor(ctx, found.i);
  return "A door swings open.";
}
// pushes a monster straight away from a hero, square by square, as far as walls let it
function pushAway(from, m, feet) {
  const grid = fightGrid(m.map), sq = grid.squareSizePx ?? grid.width / grid.squaresAcross;
  const dx = Math.sign(Math.round((m.x - from.x) * grid.width / sq)), dy = Math.sign(Math.round((m.y - from.y) * grid.height / sq));
  for (let i = 0; i < feet / 5; i++) {
    const to = { x: m.x + dx * sq / grid.width, y: m.y + dy * sq / grid.height };
    if (to.x < 0 || to.x > 1 || to.y < 0 || to.y > 1 || playerMoveBlocked(m, to)) break;
    Object.assign(m, to);
  }
}
var Powers = require("./engine/play-powers.js").create({
  state: () => state, roll, d20Plus, say: fightSay, grid: fightGrid, feet: EncounterPlay.feet, clear: (a, b) => clearLine(a, b), isFoe: t => isFoeToken(t), standing, heroSheetOf, spoken,
  capital: EncounterPlay.capital, harm: EncounterPlay.harm, derived: fightDerived, featsOf: sh => HeroOptions.feats(sh, fightDerived(sh)), uses: powerUses, heal: healHero, hurt: hurtHero,
  hurtMonster, numbers: monsterNumbers, ready: monsterReady, conditionRoll: (...a) => conditionRoll(...a), saveBonus: (sh, a) => require("./client/hero-cues.js").checkBonus(sh, "save", a),
  checkBonus: (sh, a, s) => heroBonus(sh, a, s), holds: (by, name) => ((concentrationTable().by["sheet:" + by] || {}).name === name), screenOf: id => screenOf(id), sheetToken: sh => sheetToken(sh),
  canReact: o => canReact(o), prompt: ask => { state.pendingHit = { id: crypto.randomUUID(), at: Date.now(), ...ask }; return { message: "Waiting for a hero to choose." }; },
  monsterDone: (...a) => monsterDone(...a), monsterGo: a => monsterGo(a), monsterL: () => monsterL(), ease: (t, n) => eased(t, n),
  monsterSave: (m, abil) => roll(d20Plus(Number((monsterNumbers(m).saves || {})[abil]) || 0)).total,
  packStats: t => { const p = packProfileFor(t); return p ? packShown(t, p) : null; }, profile: name => (profileOf(name) || {}).data || null, scalingDC: data => Scaling.saveDC(data, monsterL()).dc, fitMoves: (t, moves) => groupMoves(t, moves), moveUsed: t => { const it = state.init[t.map]; if (it && t.group && t.kind !== "villain") it.groupPower = true; }, alsoAttacks: t => !!(t.group && t.kind === "villain") || bossAlso(t),
  villainMoves: t => { const kit = villainKit(t), it = state.init[t.map]; return kit ? VillainPowers.rotate(kit.moves, it ? Math.floor(it.round / 2) : 0) : []; },
  spellMove, pay: payMove, spellReady, spendSpell, spareWeapons, draw: drawWeapon, restPlay: restHeroPlay, restoreSlot, slotSpent, giveBack, longRest: sh => nightRest(sh), restOff: (sh, kind) => (typeof nightRestOff === "function" ? nightRestOff(sh, kind) : ""), rested: sh => { if (typeof nightSlept === "function") nightSlept(sh); },
  light: sh => { (state.carriedLights = state.carriedLights || {})[sh.id] = "light"; }, reveal: revealNear, openNear, push: pushAway,
  endConcentration: t => concentrationEnd(effectTarget(t), "dispelled", "it was dispelled"),
  lasting: sheetId => essenceBoons(sheetId), granted: sh => [...essenceButtons(sh), ...(typeof LorePlay !== "undefined" ? LorePlay.buttons(sh) : [])], // an absorbed Essence's power (engine/essence-powers.js), and the lore boosts
  concentrate: (sh, token, name) => concentrationBegin({ creature: effectTarget(token), id: "conc-" + crypto.randomUUID(), name, source: sh.name, visibility: "named" })
});

// ----- lore boosts (engine/lore-boosts.js rules, engine/lore-play.js table): what a hero earns by studying the campaign's
// books (content/lore-boosts.json). A campaign without the file has none, and nothing below does anything. -----
var LorePlay = require("./engine/lore-play.js").create({
  state: () => state, root: () => (typeof CONTENT === "undefined" ? "" : CONTENT), read: rel => read(rel), roll, d20Plus, chat, warn: m => console.error(m), refusal,
  bonus: (sh, ability, skill) => heroBonus(sh, ability, skill), trained: (sh, skill) => skilled(sh, skill), grow: (sh, raw) => growSheet(sh, raw),
  // advantage a help gives on this roll
  mode: (sh, ability, skill, label) => powerEdge(sh, { kind: "check", ability, skill, label }),
  hasBook: (sh, title) => { const b = typeof LIBRARY !== "undefined" && LIBRARY ? LIBRARY.books.find(x => x.title === title) : null; return !!b && (grantsList().some(g => (g.sheetId === sh.id || g.sheetId === "*") && g.kind === "book" && g.ref === b.id && !g.peek) || libraryFound().some(e => e.id === b.id && e.text)); },
  inFight: sh => state.tokens.some(t => t.sheetId === sh.id && state.init[t.map]),
  mine: (a, who, sh) => sh.owner === who || doorHero(clientsForDoor(a.connection, who) || {}) === sh,
  spell: id => (deriveCatalogs().spells || []).find(s => s.id === id) || null, hasOutcome: id => !!require("./engine/spell-outcomes.js").outcome(id),
  uses: (sh, key, max) => powerUses(sh, null, key, max)
});
const loreFor = c => LorePlay.shown(sh => !c.dm && ownHero(c, sh), !!c.dm);

// ----- falling with no DM (2014: 1d6 bludgeoning for each full 10 feet, 20d6 at most; prone after taking damage) -----
// The sheet's own helps come first (flying, Slow Fall, rage and resistance), then a hero who has Feather Fall in range is
// asked, then the one falling may try to tumble (a house rule: an Acrobatics check of 15 halves it).
const TUMBLE_DC = 15;
function canCatch(sh) { return !!sh && sh.hp > 0 && spellReady(sh, "feather-fall") && !!screenOf(sh.id); }
function startFall(t, feet, dice) {
  const sh = heroSheetOf(t) || (t.sheetId && state.sheets.find(s => s.id === t.sheetId)), name = sh ? sh.name : EncounterPlay.capital(spoken(t));
  const rolled = roll(dice + "d6"), fall = { map: t.map, tokenId: t.id, feet, amount: rolled.total };
  chat({ who: (sh && sh.owner) || "The table", roll: rolled, label: `${name}: falling ${feet} feet` });
  if (!sh) return landFall(t, null, fall);
  const derived = fightDerived(sh), flies = (derived && derived.speeds && derived.speeds.fly > 0) || !!Powers.first(sh, "fly");
  if (flies && !(t.conds || []).some(c => c === "prone" || c === "incapacitated" || c === "unconscious")) return fightSay(`${sh.name} opens up and flies: no fall.`, t.map);
  if (heroFeature(derived, "slow-fall")) { fall.amount = Math.max(0, fall.amount - 5 * EncounterPlay.classLevel(sh, "monk")); fightSay(`${sh.name} slows the fall like a monk.`, t.map); }
  if (!fall.amount || !(sh.hp > 0) || state.pendingHit) return landFall(t, sh, fall);
  const grid = fightGrid(t.map);
  const catcher = state.tokens.filter(k => k.map === t.map && k !== t && heroSheetOf(k) && EncounterPlay.feet(k, t, grid) <= 60).map(heroSheetOf).find(canCatch);
  state.fall = fall;
  if (catcher) return askFall(catcher, `${sh.name} is falling! Catch them?`, [{ key: "feather", label: "Feather Fall!", sub: "They float down safely" }, { key: "take", label: "Not now", sub: "" }]);
  askFaller(t, sh);
}
function askFall(sh, text, options) { state.pendingHit = { id: crypto.randomUUID(), at: Date.now(), kind: "fall", map: state.fall.map, sheetId: sh.id, text, options }; }
function askFaller(t, sh) {
  if (!screenOf(sh.id)) return landFall(t, sh, state.fall);
  const feather = canCatch(sh) ? [{ key: "feather", label: "Feather Fall!", sub: "Float down safely" }] : [];
  askFall(sh, `You are falling ${state.fall.feet} feet!`, [...feather, { key: "tumble", label: "Tumble and roll", sub: "Try to take half" }, { key: "take", label: "Just land", sub: "" }]);
}
function landFall(t, sh, fall) {
  delete state.fall;
  let amount = fall.amount;
  if (!sh) {
    monsterReady(t);
    fightSay(`${EncounterPlay.capital(spoken(t))} falls and takes ${amount} damage.` + hurtMonster(t, amount), fall.map);
  } else {
    amount = Powers.lessen(sh, amount, "bludgeoning");
    fightSay(`${sh.name} falls ${fall.feet} feet${amount ? ` and takes ${amount} damage` : " and lands safely"}.` + (amount ? hurtHero(sh, amount) : ""), fall.map);
  }
  if (amount) t.conds = [...new Set([...(t.conds || []), "prone"])];
}
function fallAnswer(p, key) {
  const fall = state.fall; delete state.pendingHit;
  const t = fall && state.tokens.find(k => k.id === fall.tokenId), sh = t && state.sheets.find(s => s.id === t.sheetId);
  if (!t || !sh) { delete state.fall; return { message: "That moment has passed." }; }
  const asked = state.sheets.find(s => s.id === p.sheetId);
  if (key === "feather" && asked && spendSpell(asked, "feather-fall")) {
    delete state.fall;
    fightSay(`${asked.name} casts Feather Fall: ${sh.name} drifts down like a feather and is not hurt.`, fall.map);
    return { message: "Floating down safely." };
  }
  if (asked !== sh) { askFaller(t, sh); return { message: "All right." }; }
  if (key === "tumble") {
    const r = luckyRoll(fightDerived(sh), d20Plus(heroBonus(sh, "dex", "Acrobatics")));
    chat({ who: sh.owner || "The table", roll: r, label: `${sh.name}: Acrobatics to tumble` });
    if (r.total >= TUMBLE_DC) { fall.amount = Math.floor(fall.amount / 2); fightSay(`${sh.name} tumbles and rolls: half the hurt!`, fall.map); }
    else fightSay(`${sh.name} tries to tumble but lands hard.`, fall.map);
  }
  landFall(t, sh, fall);
  return { message: "Landed." };
}

// ----- groups: who goes with whom (no DM needed) -----
// state.bands: [{ leader: sheet id, members: [sheet id] }]; a hero in none of them is with whoever is on its map.
const heroById = id => state.sheets.find(s => s.id === id && !s.role) || null;
const mapOfHero = sh => (sheetToken(sh) || {}).map || sh.room || state.map;
const bandOf = id => (state.bands || []).find(b => b.members.includes(id)) || null;
// who leads now: the one who started it, else the first of its members whose screen is here
const leaderOf = band => (screenOf(band.leader) && band.members.includes(band.leader) ? band.leader : band.members.find(id => screenOf(id)) || band.members[0]);
function setBand(leader, members) {
  const ids = [...new Set([leader, ...members])];
  const rest = (state.bands || []).map(b => ({ leader: b.leader, members: b.members.filter(id => !ids.includes(id)) }))
    .map(b => (b.members.includes(b.leader) ? b : { leader: b.members[0], members: b.members })).filter(b => b.members.length > 1);
  state.bands = [...rest, ...(ids.length > 1 ? [{ leader, members: ids }] : [])];
}
// the other heroes with a screen who are in this hero's group and on its map
function companionsAsked(sh) {
  const band = bandOf(sh.id), here = mapOfHero(sh);
  return state.sheets.filter(o => !o.role && o.id !== sh.id && screenOf(o.id) && o.hp > 0 && !helpless(sheetToken(o) || {}) && mapOfHero(o) === here && (!band || band.members.includes(o.id)) && !sneakUnseenBy(sh, o)); // nor a hero this one has lost sight of
}
// Leaving on your own is asked first: out of a fight, or away from heroes who stay behind (standing, down or unable to act).
function askToLeave(sh, t, stop, map, at) {
  const fight = !!state.init[t.map];
  if (!fight && !state.tokens.some(k => k.map === t.map && k.sheetId !== sh.id && !k.hidden && state.sheets.some(o => o.id === k.sheetId && !o.role))) return null;
  if (!screenOf(sh.id)) return fight ? { back: true, message: "Choose your hero on your own screen to leave the fight." } : null;
  const place = publicRoomLabel(map, "the next place");
  (state.leaveAsks = state.leaveAsks || {})[sh.id] = { id: crypto.randomUUID(), stop, map, at: at || null, from: t.map, x: t.x, y: t.y, since: Date.now(), text: fight ? `Leave the fight and go to ${place}?` : `Go to ${place} on your own?` };
  return { message: state.leaveAsks[sh.id].text };
}
// the answer of the one asked; leaving a fight, whoever is still in reach swings as the hero goes (2014: opportunity attack)
function leaveAnswer(sh, ask, key) {
  const drop = () => { delete state.leaveAsks[sh.id]; };
  if (key === "stay") { drop(); return { message: "You stay." }; }
  if (fightHolds(sh, ask.from)) { drop(); return { message: "Finish the fight first." }; } // (asked before the fight began)
  if (ask.choice && key !== "ask" && key !== "quiet") return { message: "Choose how to leave." };
  if (ask.choice) (state.exitPick = state.exitPick || {})[sh.id] = key; // remembered: the next time it is the one marked
  const t = state.tokens.find(k => k.sheetId === sh.id && k.map === ask.from);
  if (!t || t.x !== ask.x || t.y !== ask.y) { drop(); return { message: "That moment has passed." }; }
  if (!(sh.hp > 0) || helpless(t)) { drop(); return { message: "You cannot leave now." }; }
  const it = state.init[t.map], o = it && !it.waiting && it.order.find(x => x.tokenId === t.id);
  if (it && o && it.order[it.turn] !== o) return { message: "Wait for your turn." };
  drop();
  let hit = "";
  if (o) {
    const here = { x: t.x, y: t.y };
    t.x += 100; hit = provoke(t, here); Object.assign(t, here); // out through the way: beyond every reach
    if (!(sh.hp > 0)) return { message: hit };
  }
  if (ask.choice && key === "ask") {
    sneakStop(sh); // calling out to the others gives a hider away
    if (askWhoComes(sh, ask.stop, ask.map, ask.at || undefined)) return { message: "Who's with you? Waiting for an answer." };
    leaveFor(sh, ask.stop, ask.map, ask.at || undefined);
    return { message: "Off you go." };
  }
  setBand(sh.id, []);
  leaveFor(sh, ask.stop, ask.map, ask.at || undefined, [], ask.choice && key === "quiet");
  return { message: hit || (ask.choice ? "You slip away quietly." : "Off you go.") };
}
function askWhoComes(sh, stop, map, at) {
  if (!noDM() || state.init[mapOfHero(sh)] || !screenOf(sh.id)) return false;
  if (state.exitAsk && state.exitAsk.leader === sh.id) return true;
  const others = companionsAsked(sh);
  if (!others.length) return false;
  if (state.exitAsk) leaveNow(); // the last question is settled before a new one is asked
  state.exitAsk = { id: crypto.randomUUID(), leader: sh.id, stop, map, at: at || null, since: Date.now(), ask: others.map(o => o.id), joins: [], stays: [] };
  chat({ sys: true, text: `${sh.name} asks: who's with me to ${publicRoomLabel(map, "the next place")}?` });
  return true;
}
// the travelling group leaves: the leader and whoever said yes; the rest keep together
function leaveNow() {
  const x = state.exitAsk; delete state.exitAsk;
  const lead = x && heroById(x.leader); if (!lead) return;
  // whoever said yes, and whoever said nothing: only a hero who chose to stay is left behind
  const from = mapOfHero(lead), came = x.ask.filter(id => !x.stays.includes(id)).map(heroById).filter(o => o && mapOfHero(o) === from && o.hp > 0);
  const stayed = x.ask.filter(id => !came.some(o => o.id === id));
  setBand(lead.id, came.map(o => o.id));
  if (stayed.length) setBand(stayed[0], stayed);
  for (const id of stayed) (state.behind = state.behind || {})[id] = { from, to: x.map }; // each is offered "Join your party"
  leaveFor(lead, x.stop, x.map, x.at || undefined, came);
}
function exitAnswer(a, who) {
  const c = clientsForDoor(a.connection, who), sh = c && doorHero(c), x = state.exitAsk;
  const own = sh && (state.leaveAsks || {})[sh.id];
  if (own && own.id === a.id) return leaveAnswer(sh, own, a.key);
  const woke = sh && (state.wakeAsks || {})[sh.id];
  if (woke && woke.id === a.id) return wakeAnswer(sh, a.key);
  const notice = sh && (state.noticeAsks || []).find(n => n.id === a.id && n.viewer === sh.id);
  if (notice) return noticeAnswer(sh, notice);
  if (sh && String(a.id).startsWith("rejoin:")) return rejoinAnswer(sh, a.key);
  if (sh && String(a.id).startsWith("places:")) return placeAnswer(sh, a.key);
  if (sh && String(a.id).startsWith("onward:")) return onwardAnswer(sh, a.key);
  if (!sh || !x || x.id !== a.id) return { message: "That moment has passed." };
  if (fightHolds(sh, mapOfHero(sh))) { delete state.exitAsk; return { message: "Finish the fight first." }; }
  if (sh.id === x.leader) {
    if (a.key === "stay") { delete state.exitAsk; return { message: "You stay." }; }
    leaveNow(); return { message: "Off you go." };
  }
  if (!x.ask.includes(sh.id)) return { message: "That moment has passed." };
  x.joins = x.joins.filter(id => id !== sh.id); x.stays = x.stays.filter(id => id !== sh.id);
  (a.key === "join" ? x.joins : x.stays).push(sh.id);
  if (x.ask.every(id => x.joins.includes(id) || x.stays.includes(id))) leaveNow();
  return { message: a.key === "join" ? "You go along." : "You stay here." };
}
// A hero the travelling group left behind (it chose to stay, or could not come), with no DM to bring it along: where the
// group went, or null. state.behind { hero id: { from, to } } is written when the group leaves and dropped when the hero
// moves on, joins, or says it stays.
function partyElsewhere(sh) {
  const rec = (state.behind || {})[sh.id];
  if (!rec || !noDM() || !(sh.hp > 0) || !sheetToken(sh)) return null;
  const here = mapOfHero(sh);
  if (here !== rec.from || !state.sheets.some(o => !o.role && o.id !== sh.id && mapOfHero(o) === rec.to)) { delete state.behind[sh.id]; return null; }
  return state.init[here] || state.exitAsk ? null : rec.to;
}
function rejoinAnswer(sh, key) {
  const map = partyElsewhere(sh);
  if (!map) return { message: "That moment has passed." };
  delete state.behind[sh.id];
  if (key !== "rejoin") return { message: "You stay here." };
  const friend = state.sheets.find(o => !o.role && o.id !== sh.id && mapOfHero(o) === map), ft = friend && sheetToken(friend);
  moveHero(sh, map, ft ? { x: [ft.x], y: [Math.max(0, ft.y - 0.08), Math.min(1, ft.y + 0.08)] } : undefined); // beside a friend
  const band = friend && bandOf(friend.id);
  if (friend) setBand(friend.id, [...(band ? band.members : []), sh.id]);
  chat({ sys: true, text: `${sh.name} joins the party in ${publicRoomLabel(map, "another room")}.` });
  return { message: "You are with your party again." };
}
// ----- with no DM, the next step is never missing -----
// The places a hero out on the roads may go to: the buildings of the campaign's travel file (content/village-paths.json),
// offered on a road's map and on a map whose ways out lead to several of them. null anywhere else, and in a fight.
function placesFor(sh) {
  const data = noDM() && state.autoTravel !== false && typeof travelData === "function" ? travelData() : null;
  if (!data || !sheetToken(sh) || !(sh.hp > 0)) return null;
  const map = mapOfHero(sh), name = roomNameOf(map);
  if (state.init[map]) return null;
  // (both files are kept with their maps as addresses)
  const builds = data.stops.filter(p => p.building && p.map);
  const road = data.paths.some(p => p.map === map) || ((exitData() || {}).exits || []).filter(e => e.map === map && builds.some(b => b.id === e.stop)).length > 1;
  const list = road ? builds.filter(b => b.map !== map && !(b.maps || []).includes(map)) : [];
  return list.length ? list : null;
}
// The ending's words send the group somewhere far (they name a place of the campaign's roads): with no DM the place they
// name is offered as one button, and a press takes the hero and everyone with it there. No road is rolled. Where that place
// is the ending's own and the words name the ending's NPC, the button says who to go back to.
function storyGoFor(sh) {
  const data = noDM() && state.autoTravel !== false && state.ending && state.ending.next && typeof travelData === "function" ? travelData() : null;
  if (!data || !sh || !sheetToken(sh) || !(sh.hp > 0)) return null;
  const map = mapOfHero(sh), text = String(state.ending.next).toLowerCase();
  if (state.init[map]) return null;
  const place = data.stops.find(p => p.building && p.map && text.includes(String(p.name).replace(/^the /i, "").toLowerCase()));
  if (!place || place.map === map || (place.maps || []).includes(map)) return null;
  const end = endingData(), who = end && end.npc && mapUrlOf(end.map) === place.map && text.includes(String(end.npc).toLowerCase()) ? end.npc : "";
  return { place, label: who ? "Go back to " + who : "Go to " + placeLabel(place) };
}
// A friend of the hero's group who lies at 0 hit points on the same map and can still be helped up (not one who has died):
// a button that takes the whole group somewhere does not leave that friend behind without a word.
function friendDown(sh, map) {
  const band = bandOf(sh.id);
  return state.sheets.find(o => !o.role && o.id !== sh.id && !(o.hp > 0) && !dead(o) && sheetToken(o) && mapOfHero(o) === map && (!band || band.members.includes(o.id))) || null;
}
const downWords = o => ({ message: `${o.name} is down. Help them up first.` });
function storyGo(sh) {
  const go = storyGoFor(sh), map = sh && mapOfHero(sh);
  if (!go) return { message: "That moment has passed." };
  const down = friendDown(sh, map); if (down) return downWords(down);
  const band = bandOf(sh.id);
  const came = state.sheets.filter(o => !o.role && o.id !== sh.id && o.hp > 0 && sheetToken(o) && mapOfHero(o) === map && (!band || band.members.includes(o.id)));
  if (state.exitAsk) delete state.exitAsk;
  setBand(sh.id, came.map(o => o.id));
  leaveFor(sh, go.place.id, go.place.map, undefined, came);
  return { went: sh.id };
}
const placeLabel = p => { const n = String(p.name).replace(/^the /i, ""); return n.charAt(0).toUpperCase() + n.slice(1); };
// the hero and everyone of its group on the same map go to the place together (nobody is left on the road)
function placeAnswer(sh, key) {
  const list = placesFor(sh), map = mapOfHero(sh);
  if (!list) return { message: "That moment has passed." };
  if (key === "open") { if (state.placeShut) delete state.placeShut[sh.id]; return { message: "" }; }
  const place = list.find(p => p.id === key);
  if (!place) { (state.placeShut = state.placeShut || {})[sh.id] = map; return { message: "You stay here. Tap the yellow line above the map to pick a place later." }; }
  const down = friendDown(sh, map); if (down) return downWords(down);
  const band = bandOf(sh.id);
  const came = state.sheets.filter(o => !o.role && o.id !== sh.id && o.hp > 0 && sheetToken(o) && mapOfHero(o) === map && (!band || band.members.includes(o.id)));
  if (state.exitAsk) delete state.exitAsk;
  for (const o of [sh, ...came]) { if (state.placeShut) delete state.placeShut[o.id]; if (state.onward) delete state.onward[o.id]; }
  setBand(sh.id, came.map(o => o.id));
  // the journey's road roll, as for a group that walks: on a road into the place that is not the map they stand on. When the
  // roll puts something on that road the group lands there with it, and goes on to the place once the road is clear.
  const data = travelData(), going = [sh, ...came];
  // One road for a journey, the same each time from the same place: the road that joins where the group stands to the place,
  // else the first road into it. A road into the place that was walked before this game is not rolled again, so a place
  // reached once is reached without a second road fight; and no journey has more than one.
  const roads = data.paths.filter(r => r.ends.includes(place.id) && r.map !== map), here = data.stops.find(p => p.map === map || (p.maps || []).includes(map));
  const walked = roads.some(r => (state.rolledRooms || []).includes(r.map));
  for (const road of walked ? [] : [roads.find(r => here && r.ends.includes(here.id)) || roads[0]].filter(Boolean)) {
    const from = road.ends.find(id => id !== place.id), at = road.enter[from] || undefined;
    const ahead = at ? encounterAhead(road.map, going, at, true) : null;
    if (!ahead || !(ahead.parts || [{ rolled: ahead.rolled }]).some(p => p.rolled && p.rolled.squares.length)) break; // (one roll, or one per table of the map)
    for (const o of going) { moveHero(o, road.map, at); (state.onward = state.onward || {})[o.id] = place.id; }
    chat({ sys: true, text: `On the way to ${place.name}, something is on the road!` });
    encounterArrives(ahead);
    return { went: sh.id, message: "Something is on the road! Beat it, then keep going." };
  }
  leaveFor(sh, place.id, place.map, undefined, came);
  return { went: sh.id, message: "You go to " + place.name + "." };
}
// Are there monsters left on this map for the players to beat? Only what they can see and fight, as the automatic fight
// counts them: one that is hidden, asleep or waiting for its moment does not keep a road shut or a room unfinished.
const foesLeft = map => state.tokens.some(t => t.map === map && isFoeToken(t) && !t.hidden && standing(t) && !asleep(t) && !t.waits && !t.lost);
// a group stopped on the road by what the roll put there: where it was going, once the road is clear (null until then)
function onwardFor(sh) {
  const id = (state.onward || {})[sh.id], data = id && typeof travelData === "function" ? travelData() : null, map = mapOfHero(sh);
  if (!id) return null;
  const place = data && data.stops.find(p => p.id === id);
  if (!place || !data.paths.some(r => r.map === map && r.ends.includes(id))) { delete state.onward[sh.id]; return null; }
  if (!noDM()) return null;
  if (state.init[map] || !(sh.hp > 0) || foesLeft(map)) return { place, clear: false };
  return { place, clear: true };
}
function onwardAnswer(sh, key) {
  const on = onwardFor(sh), map = mapOfHero(sh);
  if (!on || !on.clear) return { message: "That moment has passed." };
  if (key === "go") { const down = friendDown(sh, map); if (down) return downWords(down); }
  const mates = state.sheets.filter(o => !o.role && o.id !== sh.id && o.hp > 0 && sheetToken(o) && mapOfHero(o) === map && (state.onward || {})[o.id] === on.place.id);
  for (const o of [sh, ...mates]) delete state.onward[o.id];
  if (key !== "go") return { message: "You stay here." };
  leaveFor(sh, on.place.id, on.place.map, undefined, mates);
  return { went: sh.id, message: "You go to " + on.place.name + "." };
}
// What the hero's own place asks for, when no story step says what is next: the puzzle that keeps a door shut, the guardian,
// what lies there to take, the places to visit. For a player's screen with no DM.
const nextStepFor = c => nextStepOf(doorHero(c));
// only: just what this very map must have done before the story goes on (its locked door, its guardian), or nothing: a thing
// that lies there to take is not such a step
function nextStepOf(sh, only, bare) {
  if (!noDM() || state.autoStory === false) return "";
  if (!sh || !sheetToken(sh)) return "";
  const map = mapOfHero(sh), name = roomNameOf(map);
  if (state.init[map]) return "";
  for (const st of storySteps()) {
    // (on the map of the locked door, and on the map the step itself belongs to: a floor plan that leads to that door)
    if (!st.lock || (mapUrlOf(st.lock.map) !== map && !(st.map && mapUrlOf(st.map) === map))) continue;
    const left = st.lock.needs.find(n => !happened(n.event));
    if (left) return left.say;
  }
  const foes = state.tokens.filter(t => t.map === map && isFoeToken(t) && standing(t) && !t.hidden);
  const guards = (campaignThings().guardians || []).filter(g => g.map === name).flatMap(g => g.names);
  const boss = foes.find(t => guards.includes(String(t.name).replace(/ \d+$/, "")));
  if (boss) return `Now face ${boss.name}. Tap it to fight!`;
  if (only) return "";
  const item = thingList().find(x => x.map === map && x.kind === "item" && thingReachable(x));
  if (item) return `Take the ${item.name}. Tap it on the map.`;
  const onward = onwardFor(sh);
  if (onward) return onward.clear ? `The road is clear. Keep going to ${onward.place.name}.` : "Monsters are on the road! Tap one to fight.";
  // what the ending waits for (the campaign's first ending step, content/map-things.json "ending"): how much of it is found
  const end = typeof MapThings === "object" ? MapThings.load(CONTENT).ending : null, need = end && end.steps[0] ? end.steps[0].items : [];
  const have = need.filter(heldByParty).length, count = need.length && have < need.length ? ` You have ${have} of the ${need.length} things you need.` : "";
  if (placesFor(sh)) return "Pick a place to visit." + count;
  if (guards.length) return "All done here! Go out through the door and pick the next place.";
  // at the place of the ending without everything: say so, instead of nothing
  if (count && end && mapUrlOf(end.map) === map && !(state.ending && state.ending.next)) return `You need all ${need.length} first: ${need.join(", ")}.${count} Go out through the door and pick a place.`;
  // never empty: with nothing else to say, the ways on from here are named (the rooms nobody has to visit among them);
  // bare: not for the room's first words, which then say nothing of it
  if (bare) return "";
  let ways = [];
  try { ways = (typeof playerExitsFor === "function" ? playerExitsFor({ url: map, hero: sh }) : []).map(e => e.name).filter((n, i, all) => n && n !== "Exit" && all.indexOf(n) === i); } catch { ways = []; }
  if (ways.length === 1) return `Look around, then go on through the ${ways[0]}.`;
  if (ways.length) return `Look around, then pick a way to go: ${ways.slice(0, 5).join(", ")}${ways.length > 5 ? " and more" : ""}.`;
  return "Look around. Tap anything on the map to see what it is.";
}
// ask to join another hero's group (from that hero's card); its leader says yes or no
function askToJoin(sh, other) {
  const band = bandOf(other.id), leader = heroById(band ? leaderOf(band) : other.id);
  if (!leader || !screenOf(leader.id)) { setBand(other.id, [...(band ? band.members : []), sh.id]); return `You join ${other.name}.`; }
  state.joinAsks = [...(state.joinAsks || []).filter(j => j.from !== sh.id), { id: crypto.randomUUID(), from: sh.id, leader: leader.id, since: Date.now() }].slice(-10);
  return `You asked ${leader.name} to let you join.`;
}
function joinAnswer(a, who) {
  const c = clientsForDoor(a.connection, who), sh = c && doorHero(c), j = (state.joinAsks || []).find(x => x.id === a.id);
  if (!sh || !j || j.leader !== sh.id) return { message: "That moment has passed." };
  state.joinAsks = state.joinAsks.filter(x => x !== j);
  const from = heroById(j.from); if (!from) return { message: "That moment has passed." };
  if (a.key !== "yes") { chat({ sys: true, to: [from.owner], text: `${sh.name} says not now.` }); return { message: "Not now." }; }
  const band = bandOf(sh.id);
  setBand(sh.id, [...(band ? band.members : []), from.id]);
  chat({ sys: true, text: `${from.name} joins ${sh.name}.` });
  return { message: `${from.name} is with you.` };
}
// what a player's screen is asked about going and joining
// A fight on this map that this hero shares with another hero, with no DM: nobody leaves it alone (a hero alone in a fight
// may still run, and is asked first).
const fightHolds = (sh, map) => noDM() && !!state.init[map] && state.sheets.some(o => !o.role && o.id !== sh.id && mapOfHero(o) === map && !!sheetToken(o));
function groupAsks(sh) {
  // a fight has begun where this hero stands, with no DM: a question about leaving that was still up is closed
  if (fightHolds(sh, mapOfHero(sh))) {
    if ((state.leaveAsks || {})[sh.id]) delete state.leaveAsks[sh.id];
    if (state.exitAsk && [state.exitAsk.leader, ...state.exitAsk.ask].includes(sh.id)) delete state.exitAsk;
  }
  const out = {}, x = state.exitAsk, lead = x && heroById(x.leader);
  if (lead && x.leader === sh.id) out.exit = { id: x.id, text: `Who's with you? ${x.joins.length} of ${x.ask.length} said yes.`, options: [{ key: "go", label: "Go now", sub: "With everyone who did not say Stay" }, { key: "stay", label: "Stay here", sub: "" }] };
  else if (lead && x.ask.includes(sh.id) && !x.joins.includes(sh.id) && !x.stays.includes(sh.id)) out.exit = { id: x.id, text: `${lead.name} is going to ${publicRoomLabel(x.map, "the next place")}. Go together?`, options: [{ key: "join", label: "Go", sub: "Go together", pick: true }, { key: "stay", label: "Stay", sub: "" }] };
  const woke = (state.wakeAsks || {})[sh.id];
  if (woke && !out.exit && Date.now() - woke.at < 600000) out.exit = { id: woke.id, text: WOKE, options: [{ key: "rest", label: "Rest", sub: "Feel better", pick: true }, { key: "later", label: "Not now", sub: "" }] };
  const own = (state.leaveAsks || {})[sh.id];
  if (own) out.exit = { id: own.id, text: own.text, options: own.choice ? Sneak.exitOptions(exitPreferred(sh)) : [{ key: "go", label: "Go", sub: "" }, { key: "stay", label: "Stay", sub: "" }] };
  const away = !out.exit && partyElsewhere(sh);
  if (away) out.exit = { id: "rejoin:" + away, text: `Your party is in ${publicRoomLabel(away, "another room")}.`, options: [{ key: "rejoin", label: "Join your party", sub: "Go to them" }, { key: "apart", label: "Stay here", sub: "" }] };
  const onward = !out.exit && typeof CONTENT !== "undefined" ? onwardFor(sh) : null;
  if (onward && onward.clear) out.exit = { id: "onward:" + onward.place.id, text: "The road is clear!", options: [{ key: "go", label: "Keep going to " + placeLabel(onward.place), sub: "Everyone goes in", pick: true }, { key: "later", label: "Stay here", sub: "" }] };
  const places = !out.exit && !onward && !state.exitAsk && (state.placeShut || {})[sh.id] !== mapOfHero(sh) && placesFor(sh);
  if (places) out.exit = { id: "places:" + mapOfHero(sh), text: "Pick a place to visit.", options: [...places.map(p => ({ key: p.id, label: placeLabel(p), sub: "Go there", pick: true })), { key: "later", label: "Stay here", sub: "Look around first" }] };
  // a hero went out of sight: one button rolls this hero's Wisdom (Perception); the number to reach is never told
  const notice = (state.noticeAsks || []).find(n => n.viewer === sh.id), hider = notice && heroById(notice.hider), cloak = hider && (state.cloaks || {})[hider.id];
  if (cloak) out.notice = { id: notice.id, text: `${hider.name} ${cloak.hidden ? "slips out of sight" : "turns invisible"}! Roll to notice where they are.`, options: [{ key: "roll", label: "Roll to notice", sub: "Perception " + Scaling.sign(heroBonus(sh, "wis", "Perception")) }] };
  const j = (state.joinAsks || []).find(j => j.leader === sh.id), from = j && heroById(j.from);
  if (from) out.join = { id: j.id, text: `${from.name} asks to join your group.`, options: [{ key: "yes", label: "Yes, come along", sub: "" }, { key: "no", label: "Not now", sub: "" }] };
  return out;
}

// ----- sneaking between players (engine/sneak.js) -----
// A hero who hides or turns invisible is kept from the other players' screens the way a monster out of sight is: each
// other hero on the map rolls Wisdom (Perception) against the hider's Stealth, on their own screen, and each roll decides
// for that player alone. state.cloaks { hero id: record }, state.noticeAsks [{ id, cloak, hider, viewer, since }], state.quiet
// { hero id: true } for a hero who left alone without a word, state.exitPick { hero id: "ask" | "quiet" }. The DM sees everybody.
const Sneak = require("./engine/sneak.js");
const NOTICE_MS = Number(process.env.NOTICE_MS) || Sneak.NOTICE_MS;
const heroTokenOn = sh => state.tokens.find(t => t.sheetId === sh.id && t.map === (sh.room || state.map)) || null;
const stealthBonus = sh => heroBonus(sh, "dex", "Stealth") + (typeof Powers !== "undefined" ? Powers.sum(sh, "stealth") : 0);
const privately = (sh, text) => { if (sh.owner) chat({ sys: true, to: [sh.owner], text }); };
// how the hero stands now: hiding (sneaking before a fight, unseen in one) and the invisible condition, whatever put it there
function cloakNow(sh, t) {
  const it = state.init[t.map], o = it && it.order.find(x => x.tokenId === t.id), quiet = quietOf(sh);
  return { hidden: quiet !== null || !!(o && o.unseen), invisible: (t.conds || []).includes("invisible"), total: quiet !== null ? quiet : o && o.unseen && Number.isFinite(o.stealth) ? o.stealth : null };
}
function sneakSenses(v, vt, ht) {
  const derived = fightDerived(v), feet = vt && ht && vt.map === ht.map ? EncounterPlay.feet(vt, ht, fightGrid(ht.map)) : Infinity;
  return { all: typeof Powers !== "undefined" && !!Powers.first(v, "truesight"), aware: (!!heroFeature(derived, "blindsense") && feet <= 10) || (!!heroFeature(derived, "feral-senses") && feet <= 30) };
}
// what this screen is sent of a cloaked hero: "clear", "marker" or "none"
function sneakSight(c, sh, rec) {
  if (c.dm || ownHero(c, sh)) return "clear";
  const viewer = doorHero(c);
  return viewer ? Sneak.status(rec, viewer.id, sneakSenses(viewer, heroTokenOn(viewer), heroTokenOn(sh))) : Sneak.table(rec);
}
// whether one hero has lost sight of another (who is asked to come along, whose card can be opened)
function sneakUnseenBy(viewer, sh) {
  const rec = (state.cloaks || {})[sh.id];
  return !!rec && Sneak.status(rec, viewer.id, sneakSenses(viewer, heroTokenOn(viewer), heroTokenOn(sh))) !== "clear";
}
// The tokens a screen is not sent because of it, added to those out of view for everybody (sightFor). What only an unseen
// hero can see on a map without fog of war is that hero's player's alone, so a monster does not give the hero away.
function sneakVeil(c, veiled) {
  const cloaks = Object.entries(state.cloaks || {});
  if (!cloaks.length || typeof clients === "undefined") return veiled;
  const out = new Set(veiled), unseen = [];
  for (const [id, rec] of cloaks) {
    const sh = heroById(id), t = sh && heroTokenOn(sh);
    if (t && sneakSight(c, sh, rec) !== "clear") { out.add(t.id); unseen.push(t); }
  }
  for (const map of new Set(unseen.map(t => t.map))) {
    if ((state.visionEnabled || {})[map] === true) continue;
    const v = carriedVision(map, mapVision(map)), eyes = state.tokens.filter(k => k.map === map && !k.hidden && heroSheetOf(k) && !unseen.includes(k));
    for (const m of state.tokens) if (m.map === map && !m.sheetId && (m.kind === "monster" || m.kind === "villain") && !m.hidden && !out.has(m.id) && !eyes.some(k => heroSees(k, m, false, v))) out.add(m.id);
  }
  return out.size === veiled.size ? veiled : out;
}
// "someone is here": all a screen is sent of an invisible hero it has only located
function sneakMarkers(c) {
  const out = [];
  for (const [id, rec] of Object.entries(state.cloaks || {})) {
    const sh = heroById(id), t = sh && heroTokenOn(sh), mine = doorHero(c);
    if (!t || !mine || (mine.room || state.map) !== t.map || sneakSight(c, sh, rec) !== "marker") continue;
    out.push({ id: "sensed-" + crypto.createHash("sha256").update(rec.id + "|" + mine.id).digest("hex").slice(0, 12), kind: "sensed", name: "Someone is here", url: "", owner: "", sheetId: "", map: t.map, x: t.x, y: t.y, size: t.size || 1, conds: [] });
  }
  return out;
}
// For the page: the badge on a cloaked hero's token (the DM: every one; a player: their own) and the hider's reminder.
function sneakView(c) {
  const tokens = {}; let note = "";
  for (const [id, rec] of Object.entries(state.cloaks || {})) {
    const sh = heroById(id), t = sh && heroTokenOn(sh);
    if (!t || !(c.dm || ownHero(c, sh))) continue;
    tokens[t.id] = Sneak.badge(rec);
    if (!c.dm && doorHero(c) === sh) note = Sneak.reminder(rec);
  }
  return Object.keys(tokens).length ? { sneak: { tokens, ...(note ? { note } : {}) } } : {};
}
// another hero's sheet as a player is sent it: where a hero went who left without a word is not told
function sneakSheet(c, sh, sent) {
  if (!(state.quiet || {})[sh.id]) return sent;
  const mine = doorHero(c);
  if (mine && (mine.room || state.map) === (sh.room || state.map) && !sneakUnseenBy(mine, sh)) return sent;
  const { room, ...rest } = sent;
  return rest;
}
// a hero steps out of hiding of their own accord (the invisible condition is its spell's or power's to end)
function sneakStop(sh) {
  if (state.sneak) delete state.sneak[sh.id];
  for (const it of Object.values(state.init || {})) for (const o of it.order) if (o.unseen && (state.tokens.find(t => t.id === o.tokenId) || {}).sheetId === sh.id) delete o.unseen;
}
// One viewer's roll to notice: everything the sheet gives a Wisdom (Perception) check, under the viewer's conditions and
// effects. how.silent: a hero who came later and was never shown the hider; told only when the roll finds something.
function noticeRoll(v, hider, rec, how = {}) {
  const vt = heroTokenOn(v), derived = fightDerived(v);
  let more = heroBonus(v, "wis", "Perception");
  if (typeof Powers !== "undefined") for (const b of Powers.boons(v).filter(b => b.check)) { more += Powers.die(b.check); if (b.once) Powers.drop(v, b.name); }
  const rules = conditionRoll("check", "wis", vt, null, typeof Powers !== "undefined" && Powers.first(v, "checkAdv") ? "adv" : null);
  const r = luckyRoll(derived, d20Plus(more + rules.bonus), rules.mode);
  if (heroFeature(derived, "reliable-talent") && r.nat < 10 && ((derived && derived.skills && derived.skills.Perception) || {}).proficient) r.total += 10 - r.nat;
  const ok = Sneak.settle(rec, v.id, r.total);
  const text = ok ? (rec.invisible && !(rec.clear || []).includes(v.id) ? "You can tell someone is there." : how.silent ? `You notice ${hider.name} hiding.` : `You still see ${hider.name}.`) : how.silent ? "" : "You lose sight of them.";
  if (v.owner && (ok || !how.silent)) chat({ who: v.owner, roll: r, label: `${v.name}: Perception`, to: [v.owner] });
  chat({ sys: true, secret: true, text: `🔒 ${v.name} rolls Perception ${r.total} against ${hider.name}'s ${rec.hidden ? "Stealth" : "passive Stealth"} ${rec.dc}: ${ok ? "notices" : "does not notice"}.` });
  if (text && (how.auto || how.silent)) privately(v, text);
  return text;
}
// After every action and on the clock: who has gone out of sight (the roll to notice is asked of each other hero on the
// map), who has come back, who moved, and the rolls nobody pressed in time. Answers whether anything changed.
function sneakWatch() {
  if (typeof clients === "undefined") return false; // (tests run act on its own)
  const cloaks = state.cloaks = state.cloaks || {};
  let asks = state.noticeAsks || [], changed = false;
  const heroes = state.sheets.filter(s => !s.role).map(sh => [sh, heroTokenOn(sh)]).filter(([, t]) => t && !t.hidden);
  for (const id of Object.keys(cloaks)) if (!heroes.some(([sh]) => sh.id === id)) { delete cloaks[id]; changed = true; }
  for (const [sh, t] of heroes) {
    const now = cloakNow(sh, t), rec = cloaks[sh.id], others = heroes.filter(([v, vt]) => v !== sh && vt.map === t.map);
    if (!now.hidden && !now.invisible) {
      if (rec) { delete cloaks[sh.id]; changed = true; privately(sh, "You are in plain sight again."); }
      continue;
    }
    if (rec && rec.map === t.map && (rec.hidden || !now.hidden) && (rec.invisible || !now.invisible)) {
      if (rec.hidden !== now.hidden || rec.invisible !== now.invisible) { rec.hidden = now.hidden; rec.invisible = now.invisible; if (!now.hidden) rec.dc = 10 + stealthBonus(sh); changed = true; }
      if (Sneak.moved(rec, t.x, t.y)) changed = true;
    } else {
      // gone out of sight just now (or onto another map): everybody here is asked to roll
      const dc = now.hidden ? (now.total !== null ? now.total : rec && rec.hidden ? rec.dc : 10 + stealthBonus(sh)) : 10 + stealthBonus(sh);
      const next = cloaks[sh.id] = Sneak.fresh(crypto.randomBytes(6).toString("hex"), { ...now, dc, map: t.map, x: t.x, y: t.y });
      const came = !!rec && rec.map !== t.map; // walked in unseen: nobody here watched it happen
      changed = true;
      if (!came) for (const [v, vt] of others) {
        const s = sneakSenses(v, vt, t);
        if (s.all || s.aware) { Sneak.grant(next, v.id, s.all); privately(v, `You still see ${sh.name}.`); }
        else if (!(v.hp > 0)) Sneak.settle(next, v.id, -Infinity);
        else asks = [...asks, { id: crypto.randomUUID(), cloak: next.id, hider: sh.id, viewer: v.id, since: Date.now() }];
      }
      chat({ sys: true, secret: true, text: `🔒 ${sh.name} is ${Sneak.badge(next).toLowerCase().replace(" · ", " and ")}: the others roll Perception against ${next.dc}.` });
    }
    // a hero who came to the map later: one roll, made by the table, told only when it finds the hider
    const cur = cloaks[sh.id];
    for (const [v, vt] of others) {
      if (Sneak.judged(cur, v.id) || asks.some(x => x.cloak === cur.id && x.viewer === v.id)) continue;
      const s = sneakSenses(v, vt, t);
      if (s.all || s.aware) Sneak.grant(cur, v.id, s.all); else if (v.hp > 0) noticeRoll(v, sh, cur, { silent: true }); else Sneak.settle(cur, v.id, -Infinity);
      changed = true;
    }
  }
  // the rolls asked for: gone with their cloak, rolled by the table for a screen that is away or too slow
  for (const x of [...asks]) {
    const rec = cloaks[x.hider], v = heroById(x.viewer), hider = heroById(x.hider);
    const stale = !rec || rec.id !== x.cloak || !v || !hider || (v.room || state.map) !== rec.map;
    if (!stale && screenOf(v.id) && Date.now() - x.since < NOTICE_MS) continue;
    asks = asks.filter(y => y !== x); changed = true;
    if (!stale && !Sneak.judged(rec, v.id)) noticeRoll(v, hider, rec, { auto: true });
  }
  if (asks.length) state.noticeAsks = asks.slice(-60); else delete state.noticeAsks;
  // a hero who left without a word and is in company again is nobody's secret any more
  for (const id of Object.keys(state.quiet || {})) {
    const pair = heroes.find(([sh]) => sh.id === id);
    if (!pair || heroes.some(([v, vt]) => v.id !== id && vt.map === pair[1].map && screenOf(v.id) && !sneakUnseenBy(v, pair[0]))) { delete state.quiet[id]; changed = true; }
  }
  return changed;
}
// the player pressed "Roll to notice"
function noticeAnswer(sh, ask) {
  state.noticeAsks = (state.noticeAsks || []).filter(x => x !== ask);
  const rec = (state.cloaks || {})[ask.hider], hider = heroById(ask.hider);
  if (!rec || rec.id !== ask.cloak || !hider) return { message: "That moment has passed." };
  return { message: Sneak.judged(rec, sh.id) ? "That moment has passed." : noticeRoll(sh, hider, rec) };
}
// Look around: a Perception roll also looks for the heroes this one has lost sight of (and settles a roll still asked for).
function sneakSearch(sh, token, total) {
  const grid = fightGrid(token.map), found = [];
  for (const [id, rec] of Object.entries(state.cloaks || {})) {
    const hider = heroById(id), t = hider && heroTokenOn(hider);
    if (!t || hider === sh || t.map !== token.map || EncounterPlay.feet(token, t, grid) > Sneak.SEARCH_FEET) continue;
    const before = Sneak.status(rec, sh.id), asked = (state.noticeAsks || []).some(x => x.cloak === rec.id && x.viewer === sh.id);
    if (!asked && before !== "none") continue;
    state.noticeAsks = (state.noticeAsks || []).filter(x => !(x.cloak === rec.id && x.viewer === sh.id));
    const ok = Sneak.settle(rec, sh.id, total);
    if (ok && before === "none") found.push(`You spot ${rec.invisible && !(rec.clear || []).includes(sh.id) ? "someone you cannot see" : hider.name}!`);
    else if (asked) found.push(ok ? `You still see ${hider.name}.` : "You lose sight of them.");
  }
  return found.join(" ");
}
// a spell that looks for what is near also finds the heroes out of sight in its reach (outright: one that shows the invisible)
function sneakReveal(token, feet, outright) {
  const viewer = heroSheetOf(token), grid = fightGrid(token.map), found = [];
  if (!viewer) return found;
  for (const [id, rec] of Object.entries(state.cloaks || {})) {
    const hider = heroById(id), t = hider && heroTokenOn(hider);
    if (!t || hider === viewer || t.map !== token.map || EncounterPlay.feet(token, t, grid) > feet) continue;
    const before = Sneak.status(rec, viewer.id);
    Sneak.grant(rec, viewer.id, outright);
    state.noticeAsks = (state.noticeAsks || []).filter(x => !(x.cloak === rec.id && x.viewer === viewer.id));
    if (before === "none") found.push(rec.invisible && !outright ? "someone you cannot see" : hider.name);
  }
  return found;
}
// At a way out with friends near, the one leaving chooses: ask them along, or go alone without a word.
function exitChoice(sh, t, stop, map, at) {
  if (!noDM() || state.init[t.map] || !screenOf(sh.id) || (state.exitAsk && state.exitAsk.leader === sh.id) || !companionsAsked(sh).length) return null;
  const text = `Go to ${publicRoomLabel(map, "the next place")}: how do you want to leave?`;
  (state.leaveAsks = state.leaveAsks || {})[sh.id] = { id: crypto.randomUUID(), stop, map, at: at || null, from: t.map, x: t.x, y: t.y, since: Date.now(), text, choice: true };
  return { message: text };
}
const exitPreferred = sh => ((state.cloaks || {})[sh.id] ? "quiet" : (state.exitPick || {})[sh.id] || "ask");
// Whether a hero's going is kept from the others: chosen at the way out, or the hero is out of sight or already off alone.
function sneakLeaves(sh, quiet, came) {
  const hush = !came.length && (quiet || !!(state.cloaks || {})[sh.id] || !!(state.quiet || {})[sh.id]);
  if (hush) (state.quiet = state.quiet || {})[sh.id] = true; else if (state.quiet) delete state.quiet[sh.id];
  return hush;
}

// ----- guided exploration (engine/guided-exploration.js) -----
// With no DM the table is the DM of an area. A hero who arrives is told the room's line and what a watchful eye picks up at
// once (passive Perception: 10 and the hero's Perception bonus, against creatures lying in wait, hidden things, traps and
// the room's Perception clues, within 60 feet and in view), and is asked "What would you like to do?" with a few plain
// actions (fightAsk.explore, drawn where every question to a player is). An action is one roll of its skill, which settles
// every clue of the room written for that skill (content/room-checks.json); a clue is tried once by each hero, a success is
// everybody's, and leaving and coming back changes nothing. With nothing written, a roll that reaches the area's number is
// told what the game itself knows, and never anything made up. With a DM at the table none of this runs.
//   state.guided { map: { id, level, heroes: { hero id: { ask, open, more, intro, back, said, noticed, used: [skills], seen: [ids], sig } } } }
//   state.guidedDue [hero ids that have just arrived] · state.loreDone { "room|label": { tried: [hero ids], by? } }
const Guided = require("./engine/guided-exploration.js");
let guidedOnly = "", guidedFinds = []; // one named roll: the name it was offered under; what a roll has just found, one line each
let guidedCache = { at: 0, dir: "", rooms: {} }, guidedLast = null; // guidedLast: the roll an action has just made
function guidedRows(map) {
  if (typeof CONTENT === "undefined") return [];
  if (Date.now() - guidedCache.at > 5000 || guidedCache.dir !== CONTENT) {
    let rooms = {};
    try { rooms = JSON.parse(fs.readFileSync(path.join(CONTENT, "content", "room-checks.json"), "utf8")).rooms || {}; } catch { /* a campaign without room checks */ }
    guidedCache = { at: Date.now(), dir: CONTENT, rooms };
  }
  const rows = guidedCache.rooms[roomNameOf(map)];
  return Array.isArray(rows) ? rows : [];
}
// the area's record: its numbers are those of the group's average level when the area is first entered
function guidedRoom(map) {
  const all = state.guided = state.guided || {};
  if (!all[map]) all[map] = { id: crypto.randomUUID(), level: state.campaign.lockL || partyL(), heroes: {} };
  return all[map];
}
const guidedHero = (rec, id) => (rec.heroes[id] = rec.heroes[id] || { used: [], seen: [] });
const guidedNums = rec => Guided.numbers(rec.level);
// a room the campaign marks as open ground or a cave (content/room-scenes.json "ground"): tracks can be looked for there
const guidedGround = map => { const g = (roomScenes()[roomNameOf(map)] || {}).ground; return g === "outdoors" || g === "cave"; };
function guidedCtx(sh, token, rec) {
  const map = token.map, h = guidedHero(rec, sh.id);
  const watched = state.tokens.some(o => o.map === map && isFoeToken(o) && !o.hidden && standing(o) && clearLine(o, token));
  return { room: roomNameOf(map), done: state.loreDone || {}, heroId: sh.id, nums: guidedNums(rec), used: h.used, tracks: guidedGround(map),
    social: state.tokens.some(t => t.map === map && !t.hidden && isNpcToken(t)), unseen: !state.init[map] && quietOf(sh) === null && !watched };
}
const guidedShape = map => { const room = catalog().maps.find(m => m.url === map), cols = state.grid[map] || (room && room.cols) || 30; return { cols, rows: room && room.width ? cols * (room.height || 1) / room.width : cols }; };
const guidedWay = (token, p) => { const g = guidedShape(token.map); return Guided.direction(token, p, g.cols, g.rows); };
const guidedSpot = (map, p, id) => ({ id: "guided:" + id, map, x: p.x, y: p.y, size: 1, kind: "monster" });
// within a look's reach and in this hero's view: walls, the room's light and what the hero carries all count
const guidedSees = (token, t) => EncounterPlay.feet(token, t, fightGrid(token.map)) <= Sneak.SEARCH_FEET && heroSees(token, t, true);
// the traps a map's setup marks (its hazard areas), each where its middle is
function guidedTraps(map) {
  try {
    return (resolvedMapConfig(map).configuration?.terrain || []).map((a, i) => ({ a, i })).filter(x => x.a && x.a.hazard && Array.isArray(x.a.points) && x.a.points.length)
      .map(({ a, i }) => ({ id: "trap:" + i, name: a.label || "A hazard", x: a.points.reduce((n, p) => n + p.x, 0) / a.points.length, y: a.points.reduce((n, p) => n + p.y, 0) / a.points.length }));
  } catch { return []; }
}
const guidedHidden = map => (typeof thingList !== "function" || typeof CONTENT === "undefined" ? [] : thingList().filter(t => t.map === map && t.hidden && !t.holder && t.find && t.reveal !== "victory"));
const guidedLurkers = map => state.tokens.filter(m => m.map === map && isFoeToken(m) && standing(m) && ((m.hidden && m.ambush) || (!m.hidden && unfound(m))));
// What this hero's eye picks up without trying: each thing is judged once, when it is first in reach and in view. A creature
// lying in wait is shown to everybody and keeps its Stealth roll: who is surprised is still decided hero by hero.
function guidedPassive(sh, token, rec) {
  const map = token.map, h = guidedHero(rec, sh.id), nums = guidedNums(rec), lurkers = guidedLurkers(map), things = guidedHidden(map).filter(t => !t.find.skill || t.find.skill === "Perception"), traps = guidedTraps(map);
  const rows = guidedRows(map), ctx = guidedCtx(sh, token, rec), clues = Guided.open(rows, "Perception", ctx).filter(c => (c.skills || []).includes("Perception"));
  const sig = JSON.stringify([token.x, token.y, lurkers.map(m => m.id), things.map(t => t.id), traps.length, clues.map(c => c.label)]);
  if (h.sig === sig) return false;
  h.sig = sig;
  const score = passiveSight(sh), fresh = id => !h.seen.includes(id), told = [];
  const judge = (id, spot, dc) => { if (!fresh(id) || (spot && !guidedSees(token, spot))) return false; h.seen.push(id); return score >= dc; };
  for (const m of lurkers) {
    if (!fresh(m.id) || !(m.hidden ? guidedSees(token, m) : EncounterPlay.feet(token, m, fightGrid(map)) <= Sneak.SEARCH_FEET && clearLine(token, m))) continue;
    h.seen.push(m.id);
    if (score < lurkingRoll(m)) continue;
    if (m.hidden) { m.hidden = false; for (const it of Object.values(state.init)) it.order.forEach(o => { if (o.tokenId === m.id) o.hidden = false; }); } else m.located = true;
    told.push(`${spoken(m)} ${guidedWay(token, m)}`);
  }
  for (const t of things) if (judge("thing:" + t.id, guidedSpot(map, t, t.id), (t.find && t.find.dc) || 10)) { thingSet(t.id, { hidden: false }); told.push(`something ${guidedWay(token, t)}: ${t.name}`); }
  const seenTraps = new Set();
  for (const t of traps) if (judge(t.id, guidedSpot(map, t, t.id), nums.table.normal) && !seenTraps.has(t.name)) { seenTraps.add(t.name); told.push(`a trap ${guidedWay(token, t)}: ${t.name}`); }
  const found = [];
  if (clues.length) {
    const done = { ...(state.loreDone || {}) };
    for (const c of clues) if (judge("clue:" + c.label, null, Guided.dcOf(c, nums))) { const key = Guided.keyOf(ctx.room, c); done[key] = { tried: (done[key] || {}).tried || [], by: sh.id }; if (!found.includes(Guided.told(c))) found.push(Guided.told(c)); }
    state.loreDone = done;
  }
  if (!told.length && !found.length) return false;
  const line = [told.length ? `${sh.name} notices ${told.join("; ")}.` : "", ...found.map(x => `${sh.name} notices: ${x}`)].filter(Boolean).join(" ");
  chat({ sys: true, text: "👀 " + line, at: map });
  h.noticed = [h.noticed, [told.length ? `You notice ${told.join("; ")}.` : "", ...found].filter(Boolean).join(" ")].filter(Boolean).join(" ").slice(-600);
  return true;
}
// a hero has just changed room (moveHero): settled before the next state is sent, when whatever met them there is in place
function guidedArrive(sh, map) {
  if (sh.role || !noDM() || typeof CONTENT === "undefined") return;
  state.guidedDue = [...new Set([...(state.guidedDue || []), sh.id])].slice(-40);
}
function guidedRun() {
  if (typeof CONTENT === "undefined" || !noDM()) { if (state.guidedDue) delete state.guidedDue; return; }
  for (const id of state.guidedDue || []) {
    const sh = heroById(id), token = sh && heroTokenOn(sh); if (!token) continue;
    const rec = guidedRoom(token.map), h = guidedHero(rec, id);
    Object.assign(h, { ask: crypto.randomUUID(), open: true, more: false, back: !!h.ask, intro: true, said: "", noticed: "", sig: "" });
  }
  delete state.guidedDue;
  // the eye keeps working as a hero walks on: only heroes the table has welcomed to their room
  for (const [map, rec] of Object.entries(state.guided || {})) for (const id of Object.keys(rec.heroes)) {
    const sh = rec.heroes[id].ask ? heroById(id) : null, token = sh && sh.hp > 0 ? heroTokenOn(sh) : null;
    if (token && token.map === map) guidedPassive(sh, token, rec);
  }
}
// the question on this hero's screen, when there is one: never in a fight, and not once the player has put it away
function guidedOffer(sh) {
  if (typeof CONTENT === "undefined" || !noDM() || !(sh.hp > 0)) return null;
  const token = heroTokenOn(sh), rec = token && (state.guided || {})[token.map], h = rec && rec.heroes[sh.id];
  if (!h || !h.ask || !h.open || state.init[token.map]) return null;
  return { token, rec, h, offer: Guided.offer(guidedRows(token.map), guidedCtx(sh, token, rec)) };
}
// the skill of a clue this hero is best at, with what is added to the die
function guidedBest(sh, c) {
  return Guided.skillsOf(c).map(skill => ({ skill, bonus: heroBonus(sh, (Guided.actionOf(skill) || {}).ability || c.ability || "int", skill) })).sort((a, b) => b.bonus - a.bonus)[0];
}
function guidedAsk(sh) {
  const v = guidedOffer(sh); if (!v) return null;
  const { token, h, offer } = v, label = publicRoomLabel(token.map, "this place"), scene = (roomScenes()[roomNameOf(token.map)] || {}).player;
  const intro = h.back ? `You are back in ${label}.` : (typeof scene === "string" && Guided.describe(scene)) || `You are in ${label}.`;
  // on arriving, the room's line is followed by what there is to do here (the next step, where the story has no line of its own)
  const step = h.intro && !h.said && typeof storyNow === "function" && !storyNow() && typeof nextStepOf === "function" ? nextStepOf(sh, false, true) : "";
  const text = h.said ? `${h.said} What would you like to do next?` : [h.intro ? intro : "", h.noticed, step && !/^Pick a place/.test(step) ? "What to do here: " + step : "", "What would you like to do?"].filter(Boolean).join(" ");
  // the rolls this room recommends, by name, first: one press rolls the hero's best skill for it
  // (the room's rows are taken once: read again from the file in between, the same clue is another object and has no place in the list)
  const rows = guidedRows(token.map);
  const own = h.more ? [] : Guided.named(rows, guidedCtx(sh, token, v.rec)).filter(c => rows.indexOf(c) >= 0).map(c => { const k = guidedBest(sh, c); return { key: "named:" + rows.indexOf(c), label: c.ask.trim().slice(0, 60), sub: `Roll ${k.skill} ${Scaling.sign(k.bonus)}`, pick: true }; });
  return { id: h.ask, text: text.slice(0, 1400), options: [...own, ...Guided.buttons(offer, h.more).slice(0, own.length ? Math.max(2, Guided.MAX - own.length) : Guided.MAX), { key: "close", label: "Keep exploring", sub: "Close this" }] };
}
// a friend in the room who could still try what this hero has tried
function guidedFriend(sh, map, skill, rec) {
  const rows = guidedRows(map);
  return state.sheets.some(o => !o.role && o !== sh && o.hp > 0 && mapOfHero(o) === map && (Guided.open(rows, skill, { room: roomNameOf(map), done: state.loreDone || {}, heroId: o.id, nums: guidedNums(rec) }).length > 0 || !guidedHero(rec, o.id).used.includes(skill)));
}
// What the game itself knows, for a roll with no clue behind it that reaches the area's number. Never anything made up.
function guidedKnown(skill, sh, token) {
  const map = token.map, foes = state.tokens.filter(m => m.map === map && isFoeToken(m) && standing(m));
  if (skill === "Perception") {
    const seen = foes.filter(m => !m.hidden && !unfound(m) && heroSees(token, m, true)), traps = guidedTraps(map).filter(t => guidedSees(token, guidedSpot(map, t, t.id)));
    const names = [...new Map(traps.map(t => [t.name, t])).values()];
    if (!seen.length && !names.length) return "You look and listen carefully. You see no creatures and no traps.";
    return [seen.length ? `You see ${Guided.count(seen.map(m => guidedWay(token, m)))}.` : "You see no creatures.", ...names.map(t => `There is a trap ${guidedWay(token, t)}: ${t.name}.`)].join(" ");
  }
  if (skill === "Investigation") return guidedHidden(map).length ? "Something is hidden in this place, but not right here. Try searching in another spot." : "You search carefully but find nothing hidden.";
  if (skill === "Insight") {
    const near = state.tokens.filter(t => t.map === map && !t.hidden && t.id !== token.id && (isNpcToken(t) || (isFoeToken(t) && standing(t) && !unfound(t))) && heroSees(token, t, true)).slice(0, 3);
    if (!near.length) return "There is nobody here to read.";
    return near.map(t => (isFoeToken(t) ? (asleep(t) ? `${EncounterPlay.capital(spoken(t))} does not stir.` : `${EncounterPlay.capital(spoken(t))} is hostile.`) : t.hostile ? `${t.name} is hostile.` : `${t.name} is not hostile to you right now.`)).join(" ");
  }
  if (skill === "Arcana") return guidedRows(map).some(c => c && (c.skills || []).includes("Arcana")) ? "You sense magic at work in this place." : "You find no sign of magic here.";
  if (skill === "Survival") {
    const grid = fightGrid(map), near = foes.slice().sort((a, b) => EncounterPlay.feet(token, a, grid) - EncounterPlay.feet(token, b, grid))[0];
    return near ? `You find fresh tracks leading ${guidedWay(token, near).replace(/^to the /, "")}.`.replace("leading right beside you", "all around you") : "You find no fresh tracks here.";
  }
  return ["Nature", "History", "Religion"].includes(skill) ? "There is nothing more to learn here." : "Nothing more comes of it.";
}
// One action: one roll of its skill. x: what a hero's card gives its buttons (fightChoices).
function guidedAct(x, b) {
  // (a roll the room names is about one thing: only the clues offered under that name are settled by it, guidedOnly)
  const { sh, token, map, who, check, said } = x, skill = b.skill, rec = guidedRoom(map), h = guidedHero(rec, sh.id), rows = guidedOnly ? guidedRows(map).filter(c => c && c.ask === guidedOnly) : guidedRows(map), ctx = guidedCtx(sh, token, rec);
  const first = !h.used.includes(skill), grid = fightGrid(map);
  // what is told to this player alone is in their log too, as every result is
  const own = text => { privately(sh, text); return text; };
  if (skill !== "Perception" && !first && !Guided.open(rows, skill, ctx).length) return own(Guided.again(skill, guidedFriend(sh, map, skill, rec)));
  const r = check(skill, b.ability); chat({ who, roll: r, label: `${sh.name}: ${skill}` });
  guidedLast = { skill, total: r.total };
  if (first) h.used.push(skill);
  const parts = [];
  if (skill === "Perception") {
    const found = guidedLurkers(map).filter(m => EncounterPlay.feet(token, m, grid) <= Sneak.SEARCH_FEET && clearLine(token, m) && r.total >= lurkingRoll(m));
    for (const m of found) { if (unfound(m)) m.located = true; reveal(m); delete m.stealth; }
    if (found.length) parts.push(said(`You spot something! ${sh.name} sees ${found.map(m => m.name).join(", ")}.`));
    const friends = sneakSearch(sh, token, r.total); if (friends) parts.push(friends);
  }
  if (["Perception", "Investigation", "Survival"].includes(skill) && typeof discover === "function") { const thing = discover(sh, token, skill, r.total); if (thing) parts.push(thing); }
  // a clue with no skill of its own is a plain ability check: the same die, the ability alone added
  const totalFor = c => (Array.isArray(c.skills) && c.skills.length ? r.total : r.total - heroBonus(sh, b.ability, skill) + heroBonus(sh, c.ability || b.ability, null));
  const s = Guided.settle(rows, skill, r.total, { ...ctx, totalFor });
  state.loreDone = s.done;
  for (const c of s.found) { const text = Guided.told(c); chat({ sys: true, text: `🔎 ${sh.name} finds out: ${text}` }); parts.push(text); guidedFinds.push(text); }
  if (skill === "Investigation" && !parts.length) { const book = shelfSearch(sh, token); if (book) parts.push(book); }
  if (parts.length) return parts.join(" ");
  // a clue was there and the roll did not reach it: a plain line that gives nothing away
  const miss = () => Guided.miss(skill) + (guidedFriend(sh, map, skill, rec) ? " A friend can still try." : "");
  if (s.missed.length) return own(miss());
  if (!first) return own(Guided.again(skill, false));
  return own(r.total >= guidedNums(rec).table.normal ? guidedKnown(skill, sh, token) : miss());
}
// the buttons of a hero's own card: every action this room offers, and one that brings the question back
function guidedTricks(x) {
  const { sh, token, map, it, trick, plus } = x, rec = guidedRoom(map), h = guidedHero(rec, sh.id), o = Guided.offer(guidedRows(map), guidedCtx(sh, token, rec));
  for (const b of [...o.main, ...o.more]) if (b.key !== "sneak") trick("search:" + b.skill, b.label, plus(b.skill, b.ability), it ? "action" : "free", "", () => guidedAct(x, b), b.skill === "Perception" ? "trick" : "extra");
  if (!it && !(h.ask && h.open)) trick("explore", "What can I do here?", "See what this place offers", "free", "", () => { Object.assign(h, { ask: h.ask || crypto.randomUUID(), open: true, more: false, intro: !h.ask, said: "" }); return "Choose what your hero does."; });
}
function exploreDo(a, who) {
  const c = clientsForDoor(a.connection, who), sh = c && doorHero(c), v = sh && guidedOffer(sh);
  if (!v || v.h.ask !== a.id) return { message: "That moment has passed." };
  const { token, h, offer } = v;
  if (a.key === "close") { h.open = false; return { message: "Tap My moves when you want to try something here." }; }
  if (a.key === "more" || a.key === "back") { h.more = a.key === "more" && offer.more.length > 0; return {}; }
  // a roll the room recommends by name: the hero's best skill for it, and whether it worked is said in a word
  const named = String(a.key).startsWith("named:"), rows = named ? guidedRows(token.map) : [], at = named && /^named:[0-9]+$/.test(a.key) ? Number(String(a.key).slice(6)) : -1;
  const row = named ? Guided.named(rows, guidedCtx(sh, token, v.rec)).find(c => rows.indexOf(c) === at && at >= 0) || null : null;
  if (named && !row) return { message: "You cannot do that now." };
  const b = row ? { key: a.key, skill: guidedBest(sh, row).skill } : [...offer.main, ...offer.more].find(b => b.key === a.key);
  if (!b || helpless(token)) return { message: "You cannot do that now." };
  const choice = fightChoices(sh, token, token, { who, dm: false, connection: c }).find(x => x.key === (b.key === "sneak" ? "trick:hide" : "trick:search:" + b.skill));
  if (!choice) return { message: "You cannot do that now." };
  if (choice.off) return { message: choice.off };
  guidedLast = null; guidedFinds = []; guidedOnly = row ? row.ask : "";
  let message; try { message = choice.run(); } finally { guidedOnly = ""; }
  const rolled = guidedLast, finds = guidedFinds; guidedLast = null; guidedFinds = [];
  const won = row ? !!((state.loreDone || {})[Guided.keyOf(roomNameOf(token.map), row)] || {}).by : null;
  const head = (rolled ? `You rolled ${rolled.total} for ${rolled.skill}.` : "") + (won === null ? "" : won ? " Success!" : " Not this time.");
  // What was found is shown once, as cards in the middle of the screen, one find to a card (kept in the Journal): not also
  // as a pop-up line, and not inside the list of things to try, which only says how the roll went.
  if (finds.length && rolled) {
    // (the card is the roller's own: "You rolled..." is true of nobody else, and the others read the find in the log)
    const title = `You rolled ${rolled.total} for ${rolled.skill}. Success!`;
    const shown = finds.filter(text => tellGrant("said", title + "\n" + text, [sh])).length;
    if (shown === finds.length) {
      Object.assign(h, { said: title, more: false, intro: false, noticed: "" });
      save(); broadcastState();
      return { found: finds.length };
    }
  }
  Object.assign(h, { said: (head ? head.trim() + " " : "") + message, more: false, intro: false, noticed: "" });
  return { message: h.said };
}

// ----- finding things by looking (no DM needed) -----
// A search turns up what lies within 10 feet: a thing the map shows, or a hidden one whose "find" number the roll reaches.
// A book, a note or a picture opens at once on the finder's own screen and stays in that hero's Journal.
function discover(sh, token, skill, total) {
  if (typeof thingList !== "function" || typeof CONTENT === "undefined") return "";
  const grid = fightGrid(token.map);
  const found = thingList().find(t => t.map === token.map && !t.holder && EncounterPlay.feet(token, { x: t.x, y: t.y, size: 1 }, grid) <= 10 && clearLine(token, { x: t.x, y: t.y }) &&
    (!t.find || !t.find.skill || t.find.skill === skill) && total >= ((t.find && t.find.dc) || 10) && (!t.hidden || !!t.find));
  if (!found) return "";
  thingSet(found.id, { hidden: false });
  if (!thingGiveTo(found, sh)) return "";
  chat({ sys: true, text: `${sh.name} finds ${found.name}!` });
  openFor(sh, found);
  return `You find ${found.name}!`;
}
// what can be read opens on that hero's screen alone; a thing marked for the whole party is everybody's to read
function openFor(sh, thing) {
  if (thing.kind === "item") return;
  if (thing.party) tellGrant(thing.kind, thing.ref, state.sheets.filter(s => !s.role));
  const id = granted(sh, thing.kind, thing.ref) || (grantsList().find(g => g.sheetId === "*" && g.kind === thing.kind && g.ref === thing.ref) || {}).id, c = screenOf(sh.id);
  if (id && c) setImmediate(() => { if (clients.has(c)) send(c, { type: "openGiven", id }); });
}
// what this hero found and may hand to a friend beside them
function heldThings(sh) { return typeof thingList !== "function" || typeof CONTENT === "undefined" ? [] : thingList().filter(t => t.holder === sh.id && !t.party); }
function giveThing(sh, thing, friend) {
  if (thing.kind === "item") { thingPutBack(thing); thingGiveTo(thing, friend); }
  else { state.grants = grantsList().filter(g => !(g.sheetId === sh.id && g.kind === thing.kind && g.ref === thing.ref)); thingGiveTo(thing, friend); openFor(friend, thing); }
  return `${sh.name} gives ${thing.name} to ${friend.name}.`;
}

// ----- experience for a fight, the same to every hero -----
// The pack's monsters carry no challenge rating, so the amount follows their hit points (the 2014 rating table by size).
const XP_BY_HP = [[6, 10], [35, 25], [49, 50], [70, 100], [85, 200], [100, 450], [115, 700], [130, 1100], [145, 1800], [160, 2300], [175, 2900], [190, 3900], [205, 5000], [220, 5900], [235, 7200], [250, 8400], [265, 10000], [280, 11500], [295, 13000], [310, 15000], [325, 18000], [340, 20000], [355, 22000], [Infinity, 25000]];
function fightReward(map) {
  if (!noDM()) return; // the DM who is there gives experience as before
  if (typeof nightOn === "function" && nightOn()) return; // a night with levels of its own (one for each new kind of Essence bottled)
  const beaten = state.tokens.filter(t => t.map === map && isFoeToken(t) && !standing(t) && !t.rewarded);
  const heroes = state.sheets.filter(s => !s.role && state.tokens.some(t => t.sheetId === s.id));
  if (!beaten.length || !heroes.length) return;
  let total = 0;
  for (const t of beaten) { t.rewarded = true; total += XP_BY_HP.find(([hp]) => (Number(t.hpMax) || 1) <= hp)[1]; }
  const each = Math.floor(total / heroes.length); if (each < 1) return;
  const r = PartyLedger.act({ type: "partyXp", xp: each, heroes: heroes.map(s => s.id) }, { dm: true, party: state.party, sheets: state.sheets, events: AREA_EVENTS, id: () => crypto.randomUUID(), ...PARTY_TOOLS });
  thingKeep(r);
  chat({ sys: true, text: `Every hero gets ${each} experience points.`, xpNote: each });
  // who has enough for the next level is told so; their own screen offers it
  const ready = state.sheets.filter(s => heroes.some(h => h.id === s.id) && (PartyLedger.xpView(s) || {}).ready).map(s => s.name);
  if (ready.length) chat({ sys: true, text: `⭐ ${ready.join(", ")} ${ready.length > 1 ? "have" : "has"} enough experience to level up!` });
}

// ----- what only the DM can judge -----
// The DM is told what happened and what to do, with one button. answer: what the table is told when the DM just presses it, so
// every such step has a default.
function dmPrompt(map, text, answer) {
  if (noDM()) { if (answer) fightSay(answer, map); return; }
  state.dmAsks = [...(state.dmAsks || []), { id: crypto.randomUUID(), map, text, answer: answer || "" }].slice(-12);
  fightNote(text);
}
// a hero who is down and whose turn it is rolls to hang on
// a hero with three failed death saves is dead: no healing spell brings it back
const dead = sh => !!sh && !(sh.hp > 0) && ((sh.death || {}).f || 0) >= 3;
const BEYOND = "They are beyond healing magic.";
const dying = sh => !!sh && !sh.role && !(sh.hp > 0) && !((sh.death || {}).s >= 3) && !((sh.death || {}).f >= 3);
function deathTurn(map) {
  const it = state.init[map], o = it && !it.waiting && it.order[it.turn], token = o && state.tokens.find(t => t.id === o.tokenId), sh = token && heroSheetOf(token);
  if (state.autoFight === false || noDM() || !dying(sh) || o.deathAsked === it.round) return;
  o.deathAsked = it.round;
  dmPrompt(map, `${sh.name} is down and must roll a death save. Press to roll it for them.`, "");
  state.dmAsks[state.dmAsks.length - 1].death = sh.id;
}
// 10 or more is a success; a 1 is two failures and a 20 gets the hero up with 1 health
function deathSave(sh) {
  if (!dying(sh)) return "";
  const r = roll("1d20", typeof powerEdge === "function" ? powerEdge(sh, { kind: "death-save" }) : null), d = sh.death || { s: 0, f: 0 };
  let text;
  if (r.nat === 20) { healHero(sh, 1); text = `${sh.name} wakes up!`; }
  else if (r.total >= 10) { sh.death = { s: d.s + 1, f: d.f }; text = sh.death.s >= 3 ? `${sh.name} is safe for now.` : `${sh.name} hangs on (${sh.death.s} of 3).`; }
  else { sh.death = { s: d.s, f: Math.min(3, d.f + (r.nat === 1 ? 2 : 1)) }; text = sh.death.f >= 3 ? `${sh.name} has fallen.` : `${sh.name} is slipping (${sh.death.f} of 3).`; }
  sh.rev = (sh.rev || 0) + 1;
  state.dmAsks = (state.dmAsks || []).filter(x => x.death !== sh.id);
  chat({ who: sh.owner, roll: r, label: `${sh.name}: death save` });
  fightSay(text, sh.room || state.map);
  return text;
}
function dmAnswer(a) {
  const ask = (state.dmAsks || []).find(x => x.id === a.id);
  if (!ask) return;
  state.dmAsks = state.dmAsks.filter(x => x !== ask);
  if (ask.death) deathSave(state.sheets.find(s => s.id === ask.death));
  if (ask.answer) fightSay(ask.answer, ask.map);
}

// ----- what a player's screen is shown -----
// Only what can be done: a choice that is off is left out, unless it teaches what to do about it.
const TEACHES = /^(Too far|Move |Something is in the way|You have no |It needs loading)/;
// the hero a player's screen plays, its token, and the token asked about, when the player may act on it
function fightAsked(a, who) {
  const c = clientsForDoor(a.connection, who), ctx = c && thingContext(c);
  if (!ctx || !ctx.owned.length) return null;
  const token = ctx.owned[0], target = state.tokens.find(t => t.id === (a.targetId || token.id) && t.map === ctx.url && !t.hidden);
  if (!target || (!isFoeToken(target) && !heroSheetOf(target)) || (target !== token && sightFor(c)?.unseen.has(target.id))) return null;
  return { sh: ctx.hero, token, target, sender: { who, dm: false, connection: c } };
}
function fightView(found) {
  const { sh, token, target, sender } = found, it = state.init[token.map], o = it && !it.waiting && it.order[it.turn];
  const down = !(sh.hp > 0), mine = !!o && o.tokenId === token.id, did = (mine && o.did) || {};
  const hero = heroSheetOf(target), health = isFoeToken(target) ? (Number.isFinite(target.hp) && target.hpMax ? EncounterPlay.healthWord(target.hp, target.hpMax) : "not hurt") : EncounterPlay.healthWord(hero.hp, hero.hpMax);
  const rolling = !!it && (it.waiting || !it.order.some(x => x.tokenId === token.id));
  const stuck = helpless(token);
  const choices = down ? (mine && dying(sh) && !o.deathRolled ? [{ key: "death", group: "power", label: "Roll to hang on", sub: "Death save" }] : []) : rolling || stuck ? [] : fightChoices(sh, token, target, sender).filter(c => !c.off || TEACHES.test(c.off)).map(({ key, group, label, sub, off }) => ({ key, group: Sneak.groupOf(key, group), label, sub, ...(off ? { off } : {}) }));
  const note = down ? (typeof neverOut === "function" && neverOut() ? "You are knocked out. A friend next to you can help you up, and you wake up when the fight is over." : "You are knocked out. You cannot do anything until you are healed.") : stuck ? `You are ${stuck}: you cannot move or act.` : !it ? "" : rolling ? "Roll initiative first!" : !mine ? "Wait for your turn."
    : did.action ? "It is your turn. You did your big thing: move, use a quick extra, or end your turn." : "It is your turn!";
  return { targetId: target.id, name: target === token ? "My moves" : target.name, picture: target.url, health, kind: isFoeToken(target) ? "monster" : target === token ? "self" : "friend", note, canEnd: mine, choices };
}
// paralyzed, stunned, unconscious and the like: nothing to choose
const helpless = token => (typeof Conditions === "undefined" ? null : Conditions.incapacitated(token.conds));
function fightCard(a, who) {
  const found = fightAsked(a, who);
  return found ? { card: fightView(found) } : { message: "You cannot see that now." };
}
function fightDo(a, who) {
  const found = fightAsked(a, who);
  if (found && a.key === "death" && dying(found.sh)) {
    const it = state.init[found.token.map], o = it && !it.waiting && it.order[it.turn];
    if (!o || o.tokenId !== found.token.id || o.deathRolled) return { message: "Wait for your turn." };
    o.deathRolled = true;
    return { message: deathSave(found.sh), card: fightView(found) };
  }
  if (!found || !(found.sh.hp > 0) || helpless(found.token)) return { message: "You cannot do that now." };
  const sleeping = found.target && found.target.id !== found.token.id && isFoeToken(found.target) && asleep(found.target);
  if (sleeping) return { message: sleeping.say || "It does not stir yet." };
  const choice = fightChoices(found.sh, found.token, found.target, found.sender).find(c => c.key === a.key);
  if (!choice) return { message: "You cannot do that now." };
  if (choice.off) return { message: choice.off };
  const message = choice.run();
  return { message, card: fightView(found) };
}
// the creature a hero may swing at as it walks away
function reactionChoices(r, sh, sender) {
  const token = state.tokens.find(t => t.sheetId === sh.id && t.map === r.map), target = state.tokens.find(t => t.id === r.targetId && t.map === r.map);
  return token && target && !target.hidden && !sightFor(sender.connection)?.unseen.has(target.id) && standing(target) ? { target, choices: fightChoices(sh, token, target, sender, { reaction: true }).filter(c => !c.off) } : null;
}
// What a screen is asked right now: initiative, a hit coming in, or a creature walking away.
function fightAskFor(c) {
  const sh = doorHero(c);
  if (!sh) return {};
  const out = {}, p = state.pendingHit;
  if (typeof groupAsks === "function") Object.assign(out, groupAsks(sh));
  // help that came is told to the screens that were there: one that joins afterwards is not shown old news
  if (state.rescue && Date.now() - state.rescue.at < 120000 && !(state.rescue.stage === "safe" && c.since > state.rescue.at) && (!state.rescue.who || (sh && state.rescue.who.includes(sh.id)))) out.rescue = { id: state.rescue.id, text: state.rescue.text };
  // the story's last question, to each hero who has not answered
  // (asked once this hero has closed the cards the ending's last step gave: the cards first, then the question)
  const bye = typeof endingFarewell === "function" && state.ending && noDM() && !(state.ending.chose || {})[sh.id] && !(state.ending.cards && cardsUnread(state.ending.cards.ids, sh.id)) && endingFarewell();
  if (bye) out.farewell = { text: bye.question, options: bye.choices.map(({ key, label }) => ({ key, label })) };
  // a question of its own (a hit, a fall, a save) is shown with or without a fight
  const exploring = typeof guidedAsk === "function" ? guidedAsk(sh) : null;
  if (exploring) out.explore = exploring;
  if (p && p.sheetId === sh.id) out.defend = { id: p.id, text: p.text || `${p.from} is about to hit you!`, options: p.options.map(({ key, label, sub }) => ({ key, label, sub })) };
  const token = state.tokens.find(t => t.sheetId === sh.id && t.map === (sh.room || state.map));
  const it = token && state.init[token.map];
  if (!it || !(sh.hp > 0)) return Object.keys(out).length ? { fightAsk: out } : {};
  const o = it.order.find(x => x.tokenId === token.id);
  if (!o || o.pending) out.roll = { sheetId: sh.id, name: sh.name };
  const sender = { who: c.name, dm: false, connection: c };
  for (const r of state.reactions || []) {
    if (r.sheetId !== sh.id || r.map !== token.map || (it.order[it.turn] === o && !it.waiting)) continue;
    const can = reactionChoices(r, sh, sender);
    if (!can || !can.choices.length) continue;
    out.react = { id: r.id, text: `${EncounterPlay.capital(spoken(can.target))} ${r.why === "enters" ? "comes close!" : "is moving away!"}`, options: can.choices.map(({ key, label, sub }) => ({ key, label, sub })) };
    break;
  }
  const lost = typeof turnLost === "function" && !out.react && !out.roll && turnLost(c, sh, token);
  if (lost) out.lost = { id: `lost:${it.round}:${it.turn}`, text: "Your turn! You cannot see a monster from here.", options: [{ key: "closer", label: "Move toward the fight" }, { key: "skip", label: "Skip my turn" }] };
  return Object.keys(out).length ? { fightAsk: out } : {};
}
// With no DM: it is this hero's turn and no monster of the fight is in its sight. Answers the monsters it could walk toward
// (or, with none standing in the open, the friends in the fight).
function turnLost(c, sh, token) {
  const it = token && state.init[token.map], o = it && !it.waiting && it.order[it.turn];
  if (!noDM() || !o || o.tokenId !== token.id || !(sh.hp > 0) || (state.pendingHit && state.pendingHit.map === token.map)) return null;
  const foes = state.tokens.filter(t => t.map === token.map && isFoeToken(t) && !t.hidden && standing(t));
  let unseen = new Set(); try { unseen = (c && sightFor(c).unseen) || unseen; } catch {}
  if (foes.some(t => !unseen.has(t.id))) return null;
  const friends = state.tokens.filter(t => t.map === token.map && t !== token && heroSheetOf(t) && heroSheetOf(t).hp > 0);
  return foes.length ? foes : friends;
}
// A player who has done anything on the hero's own turn (a move, a press, a card opened) is at work on it: that turn is not
// passed for "nothing to do". busyTurns: hero id -> the turn it was seen at work on (not saved: a restart forgets it).
const busyTurns = new Map();
const turnKey = (map, it) => `${map}:${it.round}:${it.turn}`;
function turnTouched(c) {
  const sh = c && typeof doorHero === "function" ? doorHero(c) : null, token = sh && state.tokens.find(t => t.sheetId === sh.id && t.map === (sh.room || state.map));
  const it = token && state.init[token.map], o = it && !it.waiting && it.order[it.turn];
  if (o && o.tokenId === token.id) busyTurns.set(sh.id, turnKey(token.map, it));
}
// Nothing at all for this hero to do on its turn: no monster in sight, no friend down on the map to help, and its player
// has not moved or done anything this turn. Only such a turn passes by itself.
function turnIdle(c, sh, token) {
  if (!turnLost(c, sh, token)) return false;
  if (state.tokens.some(t => t.map === token.map && t !== token && heroSheetOf(t) && !heroSheetOf(t).role && !(heroSheetOf(t).hp > 0))) return false;
  return busyTurns.get(sh.id) !== turnKey(token.map, state.init[token.map]);
}
function fightLost(a, who) {
  const c = clientsForDoor(a.connection, who), sh = c && doorHero(c), token = sh && state.tokens.find(t => t.sheetId === sh.id && t.map === (sh.room || state.map));
  const toward = token && turnLost(c, sh, token);
  if (!toward) return { message: "That moment has passed." };
  if (a.key === "skip") { fightSay(`${sh.name} skips this turn.`, token.map); act({ type: "initNext", map: token.map }, TABLE); return { message: "You skip this turn." }; }
  // the nearest monster that can be walked toward, else the nearest friend in the fight
  const friends = state.tokens.filter(t => t.map === token.map && t !== token && heroSheetOf(t) && heroSheetOf(t).hp > 0);
  const far = (p, q) => Math.hypot(p.x - token.x, p.y - token.y) - Math.hypot(q.x - token.x, q.y - token.y), was = { x: token.x, y: token.y };
  for (const near of [...toward.slice().sort(far), ...friends.filter(t => !toward.includes(t)).sort(far)]) {
    if (!walkRoute(token, near, true)) continue;
    const went = walkThere(token, { x: near.x, y: near.y, near: true }, { who, dm: false, connection: c }) || {};
    if (token.x !== was.x || token.y !== was.y) return { message: "You move closer." };
    if (went.message) return { message: went.message };
  }
  return { message: "Your hero cannot find a way to the fight. Skip your turn." };
}
function fightReact(a, who) {
  const c = clientsForDoor(a.connection, who), sh = c && doorHero(c), r = sh && (state.reactions || []).find(x => x.id === a.id && x.sheetId === sh.id);
  if (!r) return { message: "That moment has passed." };
  state.reactions = state.reactions.filter(x => x !== r);
  if (a.key === "no") return { message: "You let it go." };
  const can = reactionChoices(r, sh, { who, dm: false, connection: c }), choice = can && can.choices.find(x => x.key === a.key);
  return { message: choice ? choice.run() : "That moment has passed." };
}

// ----- the monster's turn: one press -----
// What a hero could do about a hit before it lands, from its own sheet; empty when there is nothing, and nobody is asked.
function defenses(sh, token, hit) {
  const it = state.init[token.map], o = it && it.order.find(x => x.tokenId === token.id);
  if (!canReact(o) || (typeof Conditions !== "undefined" && Conditions.incapacitated(token.conds))) return [];
  const derived = fightDerived(sh), has = HeroOptions.feats(sh, derived), out = [];
  const lv = id => EncounterPlay.classLevel(sh, id);
  const prof = (derived && derived.proficiencyBonus) || 2, natural = hit.nat === 20;
  const spellDerived = sh.build ? derived : require("./engine/hero-spells.js").derivedOf(sh, deriveCatalogs());
  const spells = spellDerived ? require("./engine/hero-spells.js").list(spellDerived, sh.play, deriveCatalogs()) : [];
  const ready = id => { const s = spells.find(x => x.id === id), w = s && s.ways.find(x => x.way !== "ritual" && (x.left === null || x.left > 0)); return !!w && !o.raging; };
  if (ready("shield") && !natural && hit.total < hit.ac + 5) out.push({ key: "shield", label: "Shield spell: block it!", sub: "+5 to your armor until your turn" });
  if (lv("rogue") >= 5 || JSON.stringify((heroFeature(derived, "superior-hunters-defense") || {}).choices || []).includes("uncanny-dodge")) out.push({ key: "uncanny", label: "Uncanny Dodge", sub: "Take half the hurt" });
  if (lv("monk") >= 3 && hit.ranged) out.push({ key: "deflect", label: "Catch it!", sub: "Take much less from a thrown or shot thing" });
  if (has.has("defensive-duelist") && !hit.ranged && !natural && hit.total < hit.ac + prof && (sh.attacks || []).some(x => /rapier|dagger|shortsword|scimitar|whip/i.test(x.name))) out.push({ key: "parry", label: "Parry!", sub: "Your blade may turn it aside" });
  const lore = derived && (derived.classes || []).some(c => c.id === "bard" && c.subclassId === "lore") && lv("bard") >= 3;
  if (lore && !natural && powerUses(sh, derived, "bardic-inspiration", 1).left > 0) out.push({ key: "cutting", label: "Cutting Words", sub: "Distract it so the swing may miss" });
  if (has.has("lucky") && powerUses(sh, derived, "lucky", 3).left > 0) out.push({ key: "lucky", label: "Use your luck", sub: "Make it roll again" });
  if (ready("hellish-rebuke")) out.push({ key: "rebuke", label: "Take it, and burn them back", sub: "Hellish Rebuke" });
  return out;
}
function record(turn, sh, t, hit, status) {
  state.monsterCombatRolls = [...(state.monsterCombatRolls || []), { id: crypto.randomUUID(), map: turn.map, tokenId: t.id, sheetId: sh.id, monster: t.name, hero: sh.name, L: monsterL(), ac: hit.ac, attack: hit.attack, hit: status === "applied", damage: hit.damage, created: Date.now(), status, attackName: turn.use.name }].slice(-300);
  fightNote(`${t.name} ${turn.use.name}: ${hit.total} vs ${sh.name}'s AC ${hit.ac}, ${status === "applied" ? "hit for " + hit.damage.total : "miss"}.`);
}
function landHit(turn, sh, token, t, hit) {
  const mine = state.init[turn.map].order.find(x => x.tokenId === token.id) || {};
  const amount = Powers.lessen(sh, hit.amount, turn.use.type);
  turn.hits++; turn.total += amount; turn.down += hurtHero(sh, amount, hit.nat === 20);
  if (mine.tokenId && EncounterPlay.feet(t, token, fightGrid(turn.map)) <= 5) turn.note = (turn.note || "") + Powers.thorns(t, sh);
  record(turn, sh, t, hit, "applied");
}
// the next turn of the tracker, after what the monster did is told
function monsterDone(map, it, o, text) {
  delete state.monsterTurn; delete state.monsterMove;
  if (text) fightSay(text, map);
  if (it.order.includes(o)) { delete o.shaken; delete o.stopped; delete o.powered; initStep(it, 1); formTurn(map); if (typeof dawnTick === "function") dawnTick(map); skipSurprised(map); }
  return { message: text ? EncounterPlay.capital(text) : "" };
}
// the monster's swings, one by one; stops to ask a hero who can do something about a hit
function monsterSwings() {
  const turn = state.monsterTurn, it = turn && state.init[turn.map], o = it && it.order[it.turn];
  const t = turn && state.tokens.find(x => x.id === turn.tokenId), token = turn && state.tokens.find(x => x.id === turn.targetId), sh = token && heroSheetOf(token);
  if (!o || !t || !sh || o.tokenId !== t.id) { delete state.monsterTurn; delete state.pendingHit; return {}; }
  const mine = it.order.find(x => x.tokenId === token.id) || {};
  while (turn.left > 0 && sh.hp > 0) {
    turn.left--;
    const crowded = turn.use.kind === "ranged" && state.tokens.some(x => x.map === turn.map && (heroSheetOf(x) || {}).hp > 0 && EncounterPlay.feet(t, x, fightGrid(turn.map)) <= 5);
    // protection: a shield beside the one attacked
    const guard = state.tokens.find(k => k.map === turn.map && k !== token && heroSheetOf(k) && heroSheetOf(k).hp > 0 && EncounterPlay.feet(k, token, fightGrid(turn.map)) <= 5 && canReact(entryOf(it, k.id)) &&
      JSON.stringify((heroFeature(fightDerived(heroSheetOf(k)), "fighting-style") || {}).choices || []).includes('"protection"'));
    if (guard) { const e = entryOf(it, guard.id); e.did = { ...e.did, reaction: "hand" }; fightSay(`${heroSheetOf(guard).name} raises a shield to protect ${sh.name}.`, turn.map); }
    const quiet = mine.dodge || o.shaken || mine.unseen || crowded || !!guard;
    const unseen = !(t.conds || []).includes("invisible") && !heroSees(token, t, true), keen = mine.reckless || unseen; // invisible: the conditions say so
    const mode = keen && !quiet ? "adv" : quiet && !keen ? "dis" : null;
    if ((t.conds || []).includes("invisible")) t.located = true; // its attack gives away where it is
    const poor = Powers.hardToHit(t, sh), rules = conditionRoll("attack", null, t, token, poor ? "dis" : mode);
    if (typeof villainFrenzy === "function" && villainFrenzy(t, sh, it)) rules.mode = rules.mode === "dis" ? null : "adv";
    if (rules.mode === "adv" && Powers.elusive(sh)) rules.mode = null;
    const attack = roll(d20Plus(turn.use.bonus + rules.bonus - (t.shaky ? 2 : 0)), rules.mode), ac = effectStat(token, "ac", Number(sh.ac) || 10).value + (mine.shield ? 5 : 0);
    const hit = { attack, ac, total: attack.total, nat: attack.nat, ranged: turn.use.kind === "ranged", damage: null, amount: 0 };
    if (!(attack.nat === 20 || (attack.nat !== 1 && attack.total >= ac))) { record(turn, sh, t, hit, "miss"); tableRoll(t, `${spoken(t)} rolls to hit ${sh.name}: ${attack.nat} on the die, a miss.`); continue; }
    hit.damage = roll(attack.nat === 20 || rules.critical ? critDice(turn.use.expr) : turn.use.expr); hit.amount = eased(t, hit.damage.total);
    const rider = turn.use.kind !== "ranged" && typeof villainRider === "function" ? villainRider(t, it) : null; // one empowered hit each round
    // the rider's damage has a type of its own: a hero who takes half of that type (and not already of the blow itself) takes half of it
    if (rider) { const rolled = rider.flat || roll(rider.dice).total, more = rider.type && Powers.lessen(sh, 2, turn.use.type) === 2 ? Powers.lessen(sh, rolled, rider.type) : rolled; hit.amount += more; turn.note = (turn.note || "") + ` ${rider.name}: ${more} more ${rider.type ? rider.type + " " : ""}damage.` + villainHeal(t, it, rider.heal); }
    // what the empowered hit also does to the hero: a save, or a condition for a round (never one that takes a lone hero's turn)
    if (rider && rider.cond && t.strikeRound !== it.round && !(["paralyzed", "stunned", "incapacitated"].includes(rider.cond) && state.tokens.filter(k => k.map === t.map && (heroSheetOf(k) || {}).hp > 0).length < 2)) {
      t.strikeRound = it.round;
      const move = { name: rider.name, abil: rider.abil, dc: rider.dc, cond: rider.cond, rounds: 1, magic: true };
      turn.note += " " + Powers.suffer(sh, token, move, Powers.save(sh, token, move), 0);
    }
    if (typeof villainStrike === "function") turn.note = (turn.note || "") + villainStrike(t, it, sh, token, attack.nat === 20);
    tableRoll(t, `${spoken(t)} rolls to hit ${sh.name}: ${attack.nat} on the die, a hit for ${hit.amount} ${turn.use.type ? turn.use.type + " " : ""}damage (${turn.use.expr}).`);
    const options = screenOf(sh.id) ? defenses(sh, token, hit) : [];
    if (options.length) {
      state.pendingHit = { id: crypto.randomUUID(), map: turn.map, sheetId: sh.id, from: veiledTokens().has(t.id) ? "Something" : EncounterPlay.capital(spoken(t)), hit, options: [...options, { key: "take", label: "Take the hit", sub: "" }] };
      return { message: `Waiting for ${sh.name} to choose.` };
    }
    landHit(turn, sh, token, t, hit);
  }
  delete mine.unseen; delete state.monsterTurn;
  afterSwings(turn, it, t, token, sh);
  // what the villain throws from afar is named: it is one of his Essences at work
  const thrown = t.kind === "villain" && turn.use && turn.use.kind === "ranged" && turn.use.name ? `hurls ${turn.use.name} and ` : "";
  const line = `${spoken(t)} ${thrown || (turn.walked ? "rushes up and " : "")}${turn.hits ? `hits ${sh.name} for ${turn.total} damage.` + turn.down : `misses ${sh.name}.`}${turn.note || ""}`;
  const more = turn.more > 0 && standing(t) ? groupNext(turn, it, t) : null;
  if (more) { fightSay(line, turn.map); state.monsterTurn = more; return monsterSwings(); }
  return monsterDone(turn.map, it, o, line);
}
const offerReaction = (map, sh, t, why) => { state.reactions = [...(state.reactions || []).filter(r => !(r.sheetId === sh.id && r.targetId === t.id)), { id: crypto.randomUUID(), map, sheetId: sh.id, targetId: t.id, why, at: Date.now() }].slice(-20); };
// what a monster's attack lets other heroes do: a swing back, a sentinel's swing, a giant killer's, or the hydra's way
// of striking past a ranger who was missed
function afterSwings(turn, it, t, token, sh) {
  const grid = fightGrid(turn.map), ask = (k, why) => {
    const h = heroSheetOf(k);
    if (h && h.hp > 0 && canReact(entryOf(it, k.id)) && standing(t)) offerReaction(turn.map, h, t, why);
  };
  const near = (k, feet) => EncounterPlay.feet(t, k, grid) <= feet;
  const derived = fightDerived(sh), picked = id => JSON.stringify((heroFeature(derived, id) || {}).choices || []);
  if (turn.hits && near(token, 5) && heroFeature(derived, "retaliation")) ask(token, "back");
  if (Number(t.size) >= 2 && near(token, 5) && picked("hunters-prey").includes("giant-killer")) ask(token, "giant");
  for (const k of state.tokens.filter(k => k.map === turn.map && k !== token && heroSheetOf(k) && near(k, 5))) if (HeroOptions.feats(heroSheetOf(k), fightDerived(heroSheetOf(k))).has("sentinel")) ask(k, "guard");
  // stand against the tide: a miss becomes a swing at another monster beside the attacker
  if (!turn.hits && picked("superior-hunters-defense").includes("stand-against-the-tide")) {
    const other = state.tokens.find(m => m.map === turn.map && m !== t && isFoeToken(m) && !m.hidden && standing(m) && EncounterPlay.feet(t, m, grid) <= 5);
    if (other) { monsterReady(other); const d = roll(turn.use.expr).total; turn.note = (turn.note || "") + ` ${sh.name} turns the swing into ${spoken(other)} for ${d} damage!` + hurtMonster(other, d); }
  }
}
// the hero's choice about the hit that is waiting; the DM may answer "take" for a hero whose player is away
function fightDefend(a, who, dm) {
  const p = state.pendingHit, turn = state.monsterTurn;
  if (p && p.kind && p.id === a.id) {
    if (!dm) { const c = clientsForDoor(a.connection, who); if (!c || (doorHero(c) || {}).id !== p.sheetId) return { message: "That is another player's hero." }; }
    const key = dm ? "take" : a.key;
    return p.options.some(x => x.key === key) ? (p.kind === "fall" ? fallAnswer(p, key) : Powers.answer(p, key)) : { message: "You cannot do that now." };
  }
  if (!p || !turn || p.id !== a.id) return { message: "That moment has passed." };
  const sh = state.sheets.find(s => s.id === p.sheetId), token = state.tokens.find(x => x.id === turn.targetId), t = state.tokens.find(x => x.id === turn.tokenId);
  if (!dm) { const c = clientsForDoor(a.connection, who); if (!c || doorHero(c) !== sh) return { message: "That is another player's hero." }; }
  const key = dm ? "take" : a.key;
  if (!p.options.some(x => x.key === key)) return { message: "You cannot do that now." };
  const it = state.init[p.map], o = it && it.order.find(x => x.tokenId === token.id), hit = p.hit, derived = fightDerived(sh);
  delete state.pendingHit;
  if (key !== "take" && o) o.did = { ...o.did, reaction: "hand" };
  const cast = id => {
    const HeroSpells = require("./engine/hero-spells.js"), d = sh.build ? derived : HeroSpells.derivedOf(sh, deriveCatalogs());
    const s = HeroSpells.list(d, sh.play, deriveCatalogs()).find(x => x.id === id), way = s.ways.find(w => w.way !== "ritual" && (w.left === null || w.left > 0));
    const done = HeroSpells.cast(d, sh.play, deriveCatalogs(), { spell: id, way: way.way, classId: s.classId || undefined });
    if (way.left !== null) { sh.play = done.play; sh.rev = (sh.rev || 0) + 1; }
    return { s, way };
  };
  const missed = text => { record(turn, sh, t, hit, "miss"); fightSay(text, p.map); };
  const unless = (avoided, text) => { if (avoided) missed(text); else landHit(turn, sh, token, t, hit); };
  if (key === "shield") {
    cast("shield"); if (o) o.shield = true;
    unless(hit.total < hit.ac + 5, `${sh.name}'s shield of magic blocks it!`);
  } else if (key === "parry") unless(hit.total < hit.ac + ((derived && derived.proficiencyBonus) || 2), `${sh.name} parries!`);
  else if (key === "cutting") {
    powerUses(sh, derived, "bardic-inspiration", 1).spend();
    const level = EncounterPlay.classLevel(sh, "bard"), die = roll("1d" + (level >= 15 ? 12 : level >= 10 ? 10 : level >= 5 ? 8 : 6)).total;
    unless(hit.total - die < hit.ac, `${sh.name}'s sharp words put it off: it misses!`);
  } else if (key === "lucky") {
    powerUses(sh, derived, "lucky", 3).spend();
    const again = roll(d20Plus(turn.use.bonus));
    unless(again.nat === 1 || (again.nat !== 20 && again.total < hit.ac), `${sh.name} gets lucky: it misses!`);
  } else {
    if (key === "uncanny") { hit.amount = Math.floor(hit.amount / 2); fightSay(`${sh.name} twists away: only half the hurt.`, p.map); }
    if (key === "deflect") {
      const dex = derived && sh.build ? derived.abilities.dex.mod : Math.floor((Number((sh.abil || {}).dex ?? 10) - 10) / 2);
      hit.amount = Math.max(0, hit.amount - roll("1d10").total - dex - EncounterPlay.classLevel(sh, "monk"));
      fightSay(hit.amount ? `${sh.name} knocks most of it aside.` : `${sh.name} catches it!`, p.map);
    }
    landHit(turn, sh, token, t, hit);
    if (key === "rebuke" && sh.hp > 0) {
      const { s, way } = cast("hellish-rebuke"), n = monsterNumbers(t), saved = roll(d20Plus(Number(n.saves.dex) || 0)).total >= ((s.save && s.save.dc) || 13);
      const d = roll((way.roll && way.roll.dice) || "2d10").total, got = EncounterPlay.harm(saved ? Math.floor(d / 2) : d, "fire", n.defenses);
      turn.note = ` ${sh.name}'s flames burn it for ${got.amount}!` + hurtMonster(t, got.amount);
      if (!standing(t)) { delete state.monsterTurn; fightSay(`${spoken(t)} hits ${sh.name}.${turn.note}`, p.map); return { message: "It is down!" }; }
    }
  }
  return monsterSwings();
}
function monsterGo(a) {
  const it = state.init[a.map], o = it && !it.waiting && it.order[it.turn], t = o && state.tokens.find(t => t.id === o.tokenId && t.map === a.map);
  if (!t || !isFoeToken(t)) return { message: "It is not a monster's turn." };
  if (state.pendingHit && state.pendingHit.map === a.map) return { message: "Waiting for the hero to choose." };
  const next = text => monsterDone(a.map, it, o, text);
  if (!standing(t)) { initDrop(it, x => x === o); return {}; }
  monsterReady(t);
  if (typeof villainSummon === "function") villainSummon(t, it);
  if (typeof villainKit === "function" && o.regrown !== it.round) {
    o.regrown = it.round;
    if (t.suppressed) for (const [type, age] of Object.entries(t.suppressed)) { if (age >= 2) { delete t.suppressed[type]; const p = ((villainData() || {}).powers || {})[type]; if (p) fightSay(`${p.power} stirs again.`, a.map); } else t.suppressed[type] = 2; }
    const kit = villainKit(t);
    if (kit && kit.regen && t.seared) { delete t.seared; fightSay(`The burns keep ${spoken(t)}'s wounds open this turn.`, a.map); }
    else { delete t.seared; const back = kit && kit.regen ? villainHeal(t, it, kit.regen) : ""; if (back) fightSay(`${EncounterPlay.capital(spoken(t))}'s wounds close.` + back, a.map); }
  }
  const stuck = typeof Conditions === "undefined" ? null : Conditions.incapacitated(t.conds);
  if (stuck) { if (o.stunned) { delete o.stunned; t.conds = t.conds.filter(c => c !== "stunned"); } return next(`${spoken(t)} is ${stuck} and cannot act.`); }
  if ((t.conds || []).includes("charmed")) return next(`${spoken(t)} is friendly now and does not attack.`);
  if (t.turned) { if (!(t.conds || []).includes("frightened")) delete t.turned; else return next(`${spoken(t)} cowers and keeps away.`); }
  const grid = fightGrid(a.map), n = monsterNumbers(t);
  const heroes = state.tokens.filter(k => k.map === a.map && !k.hidden && (heroSheetOf(k) || {}).hp > 0);
  if (!heroes.length) return next(`${spoken(t)} looks around: no hero is standing.`);
  const unseen = k => ((it.order.find(x => x.tokenId === k.id) || {}).unseen ? 1 : 0);
  // the hero it can see, the nearest one, and of two as near the one with the most health
  heroes.sort((x, y) => unseen(x) - unseen(y) || EncounterPlay.feet(t, x, grid) - EncounterPlay.feet(t, y, grid) || heroSheetOf(y).hp - heroSheetOf(x).hp);
  const special = Powers.monsterSpecial(a.map, it, t);
  if (special) return special;
  // a ward may turn an attacker aside: it picks somebody else
  // a fight the table sized for the heroes: each hero takes at most one of the group's attacks in a round
  const fair = t.group ? groupStruck(it) : null;
  // and it strikes at a hero it has in reach before it walks after a nearer one it cannot get to
  if (fair) { const reach = Math.max(5, ...n.attacks.filter(x => x.kind !== "ranged").map(x => x.reach || 5)), near = k => (EncounterPlay.feet(t, k, grid) <= reach && overLine(t, k) ? 0 : 1); heroes.sort((x, y) => near(x) - near(y)); }
  const target = heroes.find(k => !(fair && fair.includes(k.id)) && !Powers.warded(t, heroSheetOf(k)));
  if (!target) return next(fair && heroes.some(k => fair.includes(k.id)) ? `${spoken(t)} circles, waiting for an opening.` : `${spoken(t)} cannot bring itself to attack.`);
  const sh = heroSheetOf(target);
  let speed = typeof Conditions === "undefined" ? n.speed : Conditions.speed(t.conds, n.speed).speed;
  if ((t.conds || []).includes("prone") && speed) { t.conds = t.conds.filter(c => c !== "prone"); speed = Math.floor(speed / 2); fightSay(`${spoken(t)} gets up.`, a.map); }
  const squares = o.stopped ? 0 : Math.floor(speed / 5);
  const melee = n.attacks.filter(x => x.kind !== "ranged"), ranged = n.attacks.filter(x => x.kind === "ranged");
  let dist = EncounterPlay.feet(t, target, grid), use = null, walked = false, shut = false, stepped = 0;
  const inReach = list => list.find(x => dist <= (x.kind === "ranged" ? x.range : x.reach) && overLine(t, target));
  use = inReach(melee);
  if (!use && fair && t.kind === "villain") use = inReach(ranged); // nobody beside him: what his Essences let him throw
  if (!use) {
    // a square it can strike from, when this turn's walk gets to one; else as near as it gets
    const struck = melee.length && squares ? pathTo(t, target, melee[0].reach, squares, grid, false, true) : null;
    const go = struck && struck.found ? struck : melee.length && squares ? pathTo(t, target, melee[0].reach, squares, grid) : null;
    if (!(go && go.found)) use = inReach(ranged);
    if (!use && squares) {
      let path = go && go.path.length ? go.path : pathTo(t, target, 5, squares, grid).path;
      if (!(go && go.found)) {
        // out of this turn's reach: the way round the walls, to the nearest hero there is a way to
        const all = [target, ...heroes.filter(k => k !== target)], far = melee.length ? melee[0].reach : 5;
        const round = wayRound(t, all, far, squares, grid, true) || wayRound(t, all, far, squares, grid);
        if (round) path = round; else shut = true;
      }
      const to = path[path.length - 1];
      if (to) { act({ type: "move", id: t.id, x: to.x, y: to.y }, { dm: true, who: "DM" }); walked = true; stepped = path.length; dist = EncounterPlay.feet(t, target, grid); use = inReach(melee) || inReach(ranged); }
    }
  }
  if (fair && !use && !walked && !shut && squares && melee.length) {
    // A way to the hero there is, and no square of it to stop on: beside the hero but for the corner of a wall, where neither
    // can strike the other, or a step from a hero who fills the only way through. It comes round, to the nearest free square
    // beside the hero that has a clear line, no further than it may walk this turn. With no such square it is shut off.
    const cols = Math.round(grid.squaresAcross), rows = Math.max(1, Math.round(cols * grid.height / grid.width)), others = state.tokens.filter(k => k.map === t.map && k !== t), spots = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) spots.push({ map: t.map, x: target.x + dx / cols, y: target.y + dy / rows });
    const to = spots.filter(p => p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1 && !others.some(k => Math.abs(k.x - p.x) < 0.5 / cols && Math.abs(k.y - p.y) < 0.5 / rows) && clearLine(p, target) && EncounterPlay.feet(t, p, grid) <= squares * 5)
      .sort((p, q) => EncounterPlay.feet(t, p, grid) - EncounterPlay.feet(t, q, grid))[0];
    if (to) { act({ type: "move", id: t.id, x: to.x, y: to.y }, { dm: true, who: "DM" }); walked = true; stepped = squares; dist = EncounterPlay.feet(t, target, grid); use = inReach(melee); }
    else shut = true;
  }
  if (!use && shut && !walked) {
    // shut off from every hero, and unhurt since its last turn: after a second such turn it is out of the fight, and a
    // fight with nothing else left in it ends
    o.shutOut = o.shutHp === t.hp ? (o.shutOut || 0) + 1 : 1; o.shutHp = t.hp;
    if (o.shutOut >= 2) t.lost = true;
    if (state.tokens.filter(m => m.map === a.map && (it.foes || []).includes(m.id) && standing(m)).every(m => m.lost)) {
      endFight(a.map); fightTidy(a.map); fightSay(`${spoken(t)} cannot get to anyone. The fight is over.`, a.map);
      return { message: "The fight is over." };
    }
  } else { delete o.shutOut; delete t.lost; }
  if (!use) return next(walked ? `${spoken(t)} moves closer to ${sh.name}.` : `${spoken(t)} cannot reach anyone.`);
  if (t.group && n.count === 0) return next(`${spoken(t)} circles, waiting for an opening.`); // the group's attacks of this round are with the others
  // a hero waiting with a readied swing gets it as the monster comes close
  if (walked) for (const k of heroes) {
    const e = entryOf(it, k.id), h = heroSheetOf(k);
    if (e && e.readied && canReact(e) && EncounterPlay.feet(t, k, grid) <= 5) { delete e.readied; offerReaction(a.map, h, t, "ready"); }
  }
  if (fair) fair.push(target.id);
  state.monsterTurn = { map: a.map, tokenId: t.id, targetId: target.id, left: t.slow || fair ? 1 : Math.max(1, n.count), ...(fair && !t.slow ? { more: Math.max(0, n.count - 1), walkLeft: Math.max(0, squares - stepped) } : {}), walked, use, hits: 0, total: 0, down: "" };
  return monsterSwings();
}
// the heroes (token ids) the group has struck at in this round of the fight
function groupStruck(it) {
  if (!it.struck || it.struck.round !== it.round) it.struck = { round: it.round, ids: [] };
  return it.struck.ids;
}
// The next of a creature's attacks in a fair fight goes to another hero: the nearest one not struck at this round that it has
// in reach, or can still walk to with what is left of its movement. With nobody left, the rest of its attacks are lost.
function groupNext(turn, it, t) {
  const grid = fightGrid(turn.map), n = monsterNumbers(t), struck = groupStruck(it);
  const melee = n.attacks.filter(x => x.kind !== "ranged"), ranged = n.attacks.filter(x => x.kind === "ranged");
  const heroes = state.tokens.filter(k => k.map === turn.map && !k.hidden && (heroSheetOf(k) || {}).hp > 0 && !struck.includes(k.id) && !Powers.warded(t, heroSheetOf(k)))
    .sort((x, y) => EncounterPlay.feet(t, x, grid) - EncounterPlay.feet(t, y, grid));
  let left = turn.walkLeft || 0;
  for (const k of heroes) {
    const reach = list => list.find(x => EncounterPlay.feet(t, k, grid) <= (x.kind === "ranged" ? x.range : x.reach) && clearLine(t, k));
    let use = reach(melee), walked = false;
    if (!use && melee.length && left > 0) {
      const go = pathTo(t, k, melee[0].reach, left, grid), to = go && go.found && go.path[go.path.length - 1];
      if (to) { act({ type: "move", id: t.id, x: to.x, y: to.y }, { dm: true, who: "DM" }); left -= go.path.length; walked = true; use = reach(melee); }
    }
    if (!use) use = reach(ranged);
    if (!use) continue;
    struck.push(k.id);
    return { map: turn.map, tokenId: t.id, targetId: k.id, left: 1, more: turn.more - 1, walkLeft: Math.max(0, left), walked, use, hits: 0, total: 0, down: "" };
  }
  return null;
}
// ----- a locked door -----
// What this hero can try on it; the DM opens the door or not.
function doorTries(sh) {
  const derived = fightDerived(sh), tools = ((derived && derived.proficiencies && derived.proficiencies.tools) || []).some(x => /thieves/i.test(x.id || x));
  const knows = id => { try { const H = require("./engine/hero-spells.js"), d = H.derivedOf(sh, deriveCatalogs()); return !!d && H.list(d, sh.play, deriveCatalogs()).some(s => s.id === id && s.ways.some(w => w.left === null || w.left > 0)); } catch { return false; } };
  return [...(tools ? [{ key: "pick", label: "Pick the lock" }] : []), { key: "force", label: "Force it open" }, ...(knows("knock") ? [{ key: "knock", label: "Cast Knock" }] : [])];
}
function doorTry(a, who) {
  const c = clientsForDoor(a.connection, who), sh = c && doorHero(c), ctx = c && doorContext(c);
  if (!sh || !ctx) return { message: "You cannot do that now." };
  const i = ctx.config.doorIds.findIndex(id => doorHandle(ctx.url, id) === a.handle), d = ctx.config.vision.doors[i];
  const token = ctx.owned.find(t => t.sheetId === sh.id);
  if (!d || d.locked !== true || !token || !DoorInteraction.inReach(d, token, ctx.grid)) return { message: "Move next to the door first." };
  const tried = doorTries(sh).find(x => x.key === a.key);
  if (!tried) return { message: "You cannot do that." };
  const mid = DoorInteraction.midpoint(d), held = typeof storyLocked === "function" ? storyLocked(ctx.url, [mid.x, mid.y]) : "";
  if (held) return { message: held }; // what the story keeps shut is not picked or forced
  const it = state.init[token.map];
  if (it && state.autoFight !== false) {
    const o = it.order.find(x => x.tokenId === token.id);
    if (it.waiting || !o || it.order[it.turn] !== o) return { message: "Wait for your turn." };
    if (o.did && o.did.action) return { message: "You already did your big thing this turn." };
    turnUsed(token, "action", "hand");
  }
  if (noDM()) {
    let line = `${sh.name} casts Knock.`, ok = true;
    if (a.key === "knock") { if (!spendSpell(sh, "knock")) return { message: "You have no spell slot left for that." }; }
    else {
      // a plain lock: 15 to pick it or to force it
      const skill = a.key === "pick" ? "Sleight of Hand" : "Athletics", r = roll(d20Plus(heroBonus(sh, a.key === "pick" ? "dex" : "str", skill)), powerEdge(sh, { kind: "check", ability: a.key === "pick" ? "dex" : "str", skill }));
      ok = r.total >= 15; line = `${sh.name} tries to ${tried.label.toLowerCase()}: ${r.dice[0]} on the die, ${r.total} in all.`;
    }
    const said = ok ? "The door opens." : "The lock holds. Try again.";
    if (ok) openDoor(ctx, i);
    chat({ sys: true, text: `${line} ${said}` });
    save(); broadcastState();
    return { message: said };
  }
  if (a.key === "knock") { dmPrompt(token.map, `${sh.name} casts Knock at a locked door. Open it if it works.`, ""); return { message: "The DM has been told." }; }
  const skill = a.key === "pick" ? "Sleight of Hand" : "Athletics", r = roll(d20Plus(heroBonus(sh, a.key === "pick" ? "dex" : "str", skill)), powerEdge(sh, { kind: "check", ability: a.key === "pick" ? "dex" : "str", skill }));
  chat({ who, roll: r, label: `${sh.name}: ${tried.label}`, toDM: true });
  dmPrompt(token.map, `${sh.name} tries to ${tried.label.toLowerCase()} (${r.total}). Open the door if that is enough.`, "");
  return { message: "The DM has your roll." };
}


// sender: who sent the action, worked out by the server from the sender's event-stream connection (actionSender), never from the
// body. Without it (source-extraction tests that run act on its own) the body's role and who are used, as before.
function act(a) {
  const sender = arguments[1] || { dm: a.role === "dm", who: clean(a.who) }; // see the note above act; tests read "function act(a)"
  const who = sender.who || "Someone", dm = !!sender.dm;
  if (sender.connection) a.connection = sender.connection.id; // a screen speaks for its own connection only
  if (dm && !sender.auto) dmActed = Date.now(); // the game's own presses do not count as a DM at work
  if (!dm && DM_ACTIONS.has(a.type) && !(a.type === "team" && typeof nightGroups === "function" && nightGroups())) throw dmRequired(); // a night with no DM: a player's own group
  // a campaign.json that switches a part of the campaign off closes its actions on the server too, not only on the screens
  if (typeof MANIFEST !== "undefined" && MANIFEST) { const off = CampaignManifest.switchedOff(MANIFEST, a); if (off) throw refusal(409, "FEATURE_OFF", "This campaign has " + off.label + " switched off, so that action is not available."); }
  if (!dm && sender.principal && typeof heroOwnership === "function") heroOwnership(a, who); // protected mode: a player's own characters only
  if (!dm && a.type !== "playing" && a.type !== "playerDoorMarkers" && typeof turnTouched === "function") turnTouched(sender.connection || clientsForDoor(a.connection, who)); // the player is at work on this turn
  // the screen's chosen hero is its own for whatever it does, even if another screen chose it since
  if (!dm && a.type !== "playing" && a.type !== "playerDoorMarkers" && typeof claimHero === "function" && claimHero(sender.connection)) { save(); broadcastState(); }
  let reply; // what the sender is told in the answer to its request; most actions answer with nothing
  // Track departures across every room-changing action, independent of how the DM moves heroes.
  const priorRooms = ["move", "map", "room", "teamRoom", "travel", "embark", "lairGroupOpen", "sheetDelete", "campaignReset"].includes(a.type)
    ? new Set(state.sheets.filter(sh => !sh.role).map(sh => sh.room)) : null;
  switch (a.type) {
    case "map": if (dm && validMap(a.url)) { if(typeof sealedDepartures==="function"&&sealedDepartures(state.sheets.filter(s=>!s.role),a.url)){reply={message:LairExitSeal.MESSAGE};break;} const meet = typeof encounterSent === "function" ? encounterSent(a.url, state.sheets.filter(s => !s.role)) : () => {}; state.map = a.url; state.sheets.filter(s => !s.role).forEach(s => moveHero(s, a.url)); chat({ sys: true, text: `The whole party moves to ${publicRoomLabel(a.url, "a new room")}.` }); meet(); } break;
    case "room": { const sh = state.sheets.find(s => s.id === a.id); if (!dm || !sh || sh.role || !validMap(a.url)) return; if(typeof sealedDepartures==="function"&&sealedDepartures([sh],a.url)){reply={message:LairExitSeal.MESSAGE};break;} const meet = typeof encounterSent === "function" ? encounterSent(a.url, [sh]) : () => {}; moveHero(sh, a.url); chat({ sys: true, text: `${sh.name} is sent to ${publicRoomLabel(a.url, "another room")}.` }); meet(); break; }
    case "place": { const sh = state.sheets.find(s => s.id === a.id); if (!sh || sh.role) return; /* NPC and monster sheets are placed by the DM with "add" */ putSheetToken(sh, sh.room || state.map); break; }
    case "add": {
      const Pictures = require("./engine/picture-url.js");
      const t = { id: crypto.randomUUID(), url: Pictures.pictureUrl(a.url), name: clean(a.name), kind: clean(a.kind, 10), owner: who,
        sheetId: clean(a.sheetId), map: validMap(a.map) ? a.map : state.map, x: within(a.x, 0, 1, 0.5), y: within(a.y, 0, 1, 0.5),
        size: within(a.size, 0.5, 6, 1), hidden: !!a.hidden, conds: [] };
      roomFor("tokens", state.tokens.length);
      if (dm && a.hpMax) { t.hpMax = num(a.hpMax, 1, 9999, 10); t.hp = t.hpMax; }
      // the DM placing an NPC or monster sheet: the token takes the sheet's name and picture, as a hero's token does
      const sh = dm && t.sheetId && state.sheets.find(s => s.id === t.sheetId && s.role);
      // and it stands on the free square nearest the spot asked for, not on top of a token that is already there
      if (sh) { t.name = sh.name; t.url = heroUrl(sh); Object.assign(t, freeSquare(t.map, t.x, t.y, state.tokens.filter(o => o.map === t.map))); }
      // a picture the tabletop does not serve itself is never stored: the token gets a lettered one instead
      else if (!t.url) t.url = Pictures.letterUrl(t.name);
      // nor, from a player, a campaign picture the players may not load yet: a token shown on the board would reveal it
      else if (!playerPicture(t.url, dm)) t.url = Pictures.letterUrl(t.name);
      state.tokens.push(t);
      if (dm && typeof formMoved === "function") formMoved(t, null); // a creature with forms put down in a region takes its form
      break;
    }
    case "move": {
      const t = state.tokens.find(t => t.id === a.id);
      // walk: true (a player's "go there"): the hero finds its own way round the walls, as ordinary moves (walkThere)
      if (t && !dm && a.walk === true && t.kind === "player" && typeof walkThere === "function") return walkThere(t, a, sender);
      if (t && (dm || t.kind === "player" || companionOwner(t) === who)) {
        const to = { x: within(a.x, 0, 1, within(t.x, 0, 1, 0.5)), y: within(a.y, 0, 1, within(t.y, 0, 1, 0.5)) };
        // speed 0 (grappled, restrained, paralyzed, stunned, unconscious, petrified, exhaustion 5): a player cannot move it; the DM can
        // (or speed 0 from an active effect: tokenSpeed)
        const stuck = dm || (to.x === t.x && to.y === t.y) || typeof Conditions === "undefined" ? null : tokenSpeed(t);
        const held = dm || (to.x === t.x && to.y === t.y) || typeof moveRefused !== "function" ? "" : moveRefused(t, to, who);
        if (stuck && stuck.speed === 0) reply = { message: (t.name || "This token") + " cannot move: speed 0 (" + stuck.reasons.join(", ") + ")." };
        else if (held) reply = { message: held };
        else if (!dm && playerMoveBlocked(t, to)) reply = { message: "A wall is in the way." };
        else {
          const sealed=!dm&&typeof sealedMove==="function"?sealedMove(t,to):null;
          if(sealed){reply={message:sealed};break;}
          // what the move does in height (Phase 16B); a fall request goes to the DM's chat. The DM's drag sends the token along
          // as it goes (drag: true) and then where it is let go (dragged: true): the height is worked out once, from where it started.
          let start=null;
          if(dm&&a.drag===true){if(!elevationDrags.has(t.id))elevationDrags.set(t.id,{x:t.x,y:t.y,map:t.map});}
          else{start=dm&&a.dragged===true?elevationDrags.get(t.id):null;elevationDrags.delete(t.id);if(start&&start.map!==t.map)start=null;}
          const elev=dm&&a.drag===true?null:elevationMove(t,to,start);
          const message=dm?(elev&&elev.text?(t.name||"The token")+": "+(elev.climbExtra>0?elev.text.replace(/^climbed (\d+) ft/,"climbed $1 ft ("+Elevation.feetText(elev.climbExtra)+" extra feet of movement)"):elev.text)+".":null):playerTerrainMessage(t,to,who,elev);
          if(message)reply={message};
          const level=dm&&a.drag===true?undefined:typeof levelAfterMove==="function"?levelAfterMove(t,to,start,elev):undefined; // Phase 16F
          if(elev&&elev.land){delete t.fly;delete t.flyHeld;} // flyHeld: Phase 16E
          const was = { x: t.x, y: t.y }; Object.assign(t,to);
          if (to.x !== was.x || to.y !== was.y) delete t.located; // an invisible creature that moves has to be found again
          if(level!==undefined)setLevel(t,level); // Phase 16F
          if (typeof formMoved === "function") formMoved(t, was); // a creature with forms that crossed into another region
          // walking out of an enemy's reach (the DM's drags of a hero only place it; a monster moving on its turn counts)
          if (typeof provoke === "function" && !(dm && (a.drag === true || heroSheetOf(t)))) { const hit = provoke(t, start || was); if (hit) reply = { ...reply, message: hit }; }
          // a player's own move through a door or off a road's end (the DM's drags only place tokens)
          if (!dm && typeof walkThrough === "function") { const walked = walkThrough(t, was); if (walked) reply = { ...reply, ...walked }; }
          if (!dm && typeof standApart === "function") standApart(t, was);
        }
      }
      break; // even a refusal broadcasts the unchanged position
    }
    // tokenFly { id, feet }: a token's flying height (tokenFly above) · fallResolve { fallId, apply }: the DM applies or dismisses a fall
    case "tokenFly": { reply = tokenFly(a, who, dm); break; }
    case "tokenLevel": { if (!dm) throw dmRequired(); reply = tokenLevel(a); break; } // Phase 16F: the DM puts a token on another level
    case "fallResolve": { if (!dm) throw dmRequired(); reply = fallResolve(a); break; }
    case "playerDoorMarkers": { const c=clientsForDoor(a.connection,who); return !dm&&c?{...playerDoorsFor(c),...(typeof playerLightsFor==="function"?playerLightsFor(c):{}),...(typeof playerThingsFor==="function"?playerThingsFor(c):{})}:undefined; }
    case "thingLook": return dm ? undefined : thingLook(a, who);
    case "thingTake": return dm ? undefined : thingTake(a, who);
    case "npcCard": return dm ? undefined : npcCard(a, who);
    case "fightCard": return dm ? undefined : fightCard(a, who);
    case "fightDo": { if (dm) return; reply = fightDo(a, who); break; }
    case "monsterGo": { if (!dm) return; reply = monsterGo(a); break; }
    case "fightReact": { if (dm) return; reply = fightReact(a, who); break; }
    case "fightLost": { if (dm) return; reply = fightLost(a, who); break; }
    case "fightDefend": { reply = fightDefend(a, who, dm); break; }
    case "exitAnswer": { if (dm) return; reply = exitAnswer(a, who); break; }
    case "storyGo": { if (dm) return; const c = clientsForDoor(a.connection, who), sh = c && doorHero(c); if (!sh) return; reply = storyGo(sh); break; }
    case "joinAnswer": { if (dm) return; reply = joinAnswer(a, who); break; }
    // exploreDo { connection, id, key }: a player's answer to "What would you like to do?" in an area with no DM
    case "exploreDo": { if (dm) return; reply = exploreDo(a, who); break; }
    case "farewell": { if (dm) return; reply = farewellAnswer(a, who); break; }
    case "fightSeen": { if (!dm) return; dmAnswer(a); break; }
    case "doorTry": { if (dm) return; reply = doorTry(a, who); break; }
    case "autoFight": { if (!dm) return; if (a.on === false) state.autoFight = false; else delete state.autoFight; delete state.calm; break; }
    case "npcDo": return dm ? undefined : npcDo(a, who);
    case "pinRead": return dm ? undefined : pinRead(a, who);
    // storyAnswer { id, text?, done? }: the DM answers the NPC's questions, or says they are done and the story goes on
    case "storyAnswer": {
      if (!dm) return;
      const step = storySteps().find(s => s.id === a.id && s.ask); if (!step) return;
      const npc = state.tokens.find(t => t.name === step.npc && !t.hidden && isNpcToken(t)), text = clean(a.text, 600).trim(), q = clean(a.q, 120).trim();
      const heroes = npc ? roomHeroes(npc.map) : state.sheets.filter(sh => !sh.role && state.tokens.some(t => t.sheetId === sh.id));
      if (text && !tellGrant("said", (step.npc || "") + "\n" + (q ? q + "\n" : "") + text, heroes)) { reply = { message: "That could not be told." }; break; }
      if (a.done === true) { markHappened(step.event); delete state.storyAsked; state.storyAt = step.id; }
      break;
    }
    // penaltyApply { id, what }: the DM's choice after an attack on someone the campaign says nothing about
    case "penaltyApply": {
      if (!dm) return;
      const p = (state.penalties || []).find(x => x.id === a.id && x.pending), hero = p && state.sheets.find(s => s.id === p.sheetId);
      if (!p || !["half", "evil", "hostile", "none"].includes(a.what)) break;
      if (a.what === "hostile") { const t = state.tokens.find(t => t.id === p.tokenId); if (t) { t.kind = "monster"; t.hostile = true; } }
      if (hero && a.what === "half") hero.hp = (hero.hp || 0) - Math.floor(Math.max(0, hero.hp || 0) / 2);
      if (hero && a.what === "evil") (state.alignment = state.alignment || {})[hero.id] = ALIGNMENTS[Math.min(ALIGNMENTS.indexOf((state.alignment || {})[hero.id] || "good") + 1, 2)];
      chat({ sys: true, secret: true, text: `🔒 ${p.hero} and ${p.npc}: ${{ half: "half hit points lost", evil: "one step toward evil", hostile: p.npc + " turns hostile", none: "nothing happens" }[a.what]}.` });
      state.penalties = state.penalties.filter(x => x !== p);
      break;
    }
    case "penaltyUndo": {
      if (!dm) return;
      const p = (state.penalties || []).find(x => x.id === a.id), hero = p && state.sheets.find(s => s.id === p.sheetId);
      if (!p) break;
      if (hero) { hero.hp = Math.min(hero.hpMax || 9999, (hero.hp || 0) + p.lost); state.alignment[p.sheetId] = p.before; }
      state.penalties = state.penalties.filter(x => x !== p);
      break;
    }
    case "finale": { if (!dm) return; if (a.show === true) state.finale = true; else delete state.finale; break; }
    case "storyRead": { if (dm) return; storyReadBy(a, who); break; }
    case "autoStory": { if (!dm) return; if (a.on === false) state.autoStory = false; else delete state.autoStory; break; }
    // storyPlay { id }: the DM plays a step now (skip ahead), or shows it again
    case "storyPlay": {
      if (!dm) return;
      const step = storySteps().find(s => s.id === a.id);
      const heroes = state.sheets.filter(sh => !sh.role && state.tokens.some(t => t.sheetId === sh.id));
      if (!step || !heroes.length) { reply = { message: "There is no hero to tell." }; break; }
      const what = storyRef(step);
      if (what) state.grants = grantsList().filter(g => !(g.kind === what[0] && g.ref === what[1])); // again: it opens anew
      if (!playStep(step, heroes)) reply = { message: "That step cannot be played." };
      break;
    }
    // npcReply { id, text }: the DM answers what a hero asked an NPC; it opens on that hero's screen. No text: put aside.
    case "npcReply": {
      if (!dm) return;
      const ask = (state.npcAsks || []).find(x => x.id === a.id);
      if (!ask) { reply = { message: "That was already answered." }; break; }
      const text = clean(a.text, 500).trim(), sh = state.sheets.find(s => s.id === ask.sheetId && !s.role);
      const at = sh && (state.tokens.find(t => t.sheetId === sh.id) || {}).map;
      if (text && sh && !tellGrant("said", ask.npc + "\n" + ask.hero + " asks: " + ask.label + ".\n" + text, at ? roomHeroes(at) : [sh])) { reply = { message: "It could not be sent." }; break; }
      if (ask.marks) markHappened(ask.marks);
      state.npcAsks = state.npcAsks.filter(x => x !== ask);
      break;
    }
    case "thingAdd": {
      if (!dm || !validMap(a.map) || !MapThings.KINDS.includes(a.kind)) return;
      const ref = typeof a.ref === "string" ? a.ref.slice(0, 600) : "";
      const name = a.kind === "item" ? clean(ref, 80).trim() : grantFiles({ kind: a.kind, ref })?.name;
      if (!name) { reply = { message: "That cannot be put on the map." }; break; }
      if (Object.keys(state.things || {}).length >= 300) { reply = { message: "Too many things are on the maps. Remove some first." }; break; }
      thingSet("d-" + crypto.randomBytes(8).toString("hex"), { map: a.map, x: within(a.x, 0, 1, 0.5), y: within(a.y, 0, 1, 0.5), kind: a.kind, ref: a.kind === "item" ? name : ref, name });
      break;
    }
    case "thingUpdate": {
      if (!dm) return;
      const t = thingList().find(t => t.id === a.id);
      if (!t) { reply = { message: "That is no longer on the map." }; break; }
      if (a.op === "hide" || a.op === "show") thingSet(t.id, { hidden: a.op === "hide" });
      else if (a.op === "give") {
        const sh = state.sheets.find(s => s.id === a.sheetId && !s.role);
        if (!sh || t.holder || !thingGiveTo(t, sh)) { reply = { message: "It could not be given." }; break; }
        chat({ sys: true, secret: true, text: `🔒 ${sh.name} gets ${t.name}.` });
      } else if (a.op === "back" && t.holder) thingPutBack(t);
      else if (a.op === "remove") {
        if (t.id.startsWith("c-")) thingSet(t.id, { gone: true });
        else { const all = { ...state.things }; delete all[t.id]; state.things = all; }
      } else return;
      break;
    }
    case "playerLight": { if(!dm)return playerLightAction(a,who); return; }
    case "playerDoor": { if(!dm)return playerDoorAction(a,who); return; }
    case "update": {
      const t = state.tokens.find(t => t.id === a.id); if (!t) return;
      // size and conditions: the DM for any token, a player for a player token only (as the token menu and card offer)
      if ((dm || t.kind === "player") && "size" in a) t.size = within(a.size, 0.5, 6, within(t.size, 0.5, 6, 1));
      // lying in wait: hidden, and it springs (or is spotted) by itself as heroes come near
      if (dm && "ambush" in a) { if (a.ambush) { t.ambush = true; a = { ...a, hidden: true }; } else delete t.ambush; }
      if (dm && !sender.auto && (a.hidden === false || a.woken === true)) t.woken = true; else if (dm && !sender.auto && a.woken === false) delete t.woken;
      if (dm && !sender.auto && "story" in a) { if (a.story) t.story = true; else delete t.story; } // kept out of sight for the story: nothing brings it out by itself
      if (dm && "hidden" in a) { t.hidden = !!a.hidden; for (const it of Object.values(state.init)) it.order.forEach(o => { if (o.tokenId === t.id) o.hidden = t.hidden; }); }
      if (dm && "hpMax" in a) t.hpMax = num(a.hpMax, 1, 9999, 10);
      if (dm && "hp" in a) {
        const before = t.hp; t.hp = num(a.hp, -999, t.hpMax || 9999, 0); monsterFalls(t, before);
        // a token without a sheet that loses hit points has taken damage: a concentrating one is asked for a save
        if (!t.sheetId && Number.isFinite(before) && t.hp < before && typeof concentrationDamage === "function") concentrationDamage(effectTarget(t), before - t.hp);
      }
      if ((dm || t.kind === "player") && Array.isArray(a.conds)) t.conds = tokenConds(a.conds);
      break;
    }
    // creatureForm { id, form?, auto? }: the DM sets a creature's form by hand (form: a form tag) or turns its automatic change
    // on or off (engine/creature-forms.js)
    case "creatureForm": { if (!dm) throw dmRequired(); reply = formAction(a); break; }
    // monsterLevel { map, tokenId?, level? }, monsterPower { tokenId, power | spell, spellLevel?, undo? }, monsterTrack { tokenId,
    // temp?, pools?, used?, influence? }: the DM's hand on a creature that has a profile in the pack (engine/creature-profiles.js)
    case "monsterLevel": case "monsterPower": case "monsterTrack": { if (!dm) throw dmRequired(); reply = packAction(a, who); break; }
    case "remove": { // the DM removes any token; a player only a player token, as the player's screen offers
      const gone = state.tokens.filter(t => t.id === a.id);
      if (!dm && gone.some(t => t.kind !== "player")) throw dmRequired();
      dropTokens(gone); break;
    }
    // which hero a player's screen shows: kept for that screen's connection, told to the DM's Online list, not saved, no state change
    case "playing": {
      if (dm) return; // the DM plays no hero
      const c = typeof a.connection === "string" && a.connection ? [...clients].find(c => c.id === a.connection) : null;
      if (!c || c.dm || c.name !== who) throw Error("This screen is not connected under that name. Reload the page.");
      // remembered: the page says nobody tapped this hero, it is what the browser kept; heroToPlay settles which it is
      if (typeof a.screen === "string" && /^[a-z0-9]{8,40}$/.test(a.screen)) c.tab = a.screen; // the browser tab, the same after a reconnect
      const id = a.remembered === true ? heroToPlay(c, a.id) : a.id;
      const sh = state.sheets.find(s => s.id === id && !s.role);
      c.remembered = a.remembered === true && sh ? sh.id : null;
      c.played = sh ? sh.id : null; // this screen is now playing it: another's memory does not take it
      c.heroId = sh ? sh.id : null; // viewFor(c) reads c.heroId for what this screen's hero can see
      c.heroPick = ++heroPicks;
      if (typeof holdHero === "function" && (sh || a.remembered !== true)) holdHero(c, sh);
      if (a.remembered === true && (sh ? sh.id : "") !== (typeof a.id === "string" ? a.id : "")) reply = { play: sh ? sh.id : "" };
      const claimed = typeof claimHero === "function" && claimHero(c, true);
      presence();
      // whose eyes the group has changed with it: every screen is told when that shows or hides a creature
      if (claimed || (typeof veiledTokens === "function" && [...veiledTokens()].join() !== veilSent)) { if (claimed) save(); broadcastState(); return reply; }
      // the screen's own view follows its hero: what that hero sees, carries, was told and is asked
      const maps = visionMaps();
      if (maps.size) { explore(maps); send(c, { type: "state", state: viewFor(c, sightFor(c, maps)) }); }
      // with vision off the game looks the same to every hero, but what this one was told is its own
      else if (sh && typeof grantedFor === "function" && (grantedFor(c).granted || []).length) send(c, { type: "state", state: viewFor(c, sightFor(c, maps)) });
      return reply;
    }
    // ----- expedition groups: the DM gives each hero a group number (1-6); it is stored with the game -----
    case "team": {
      const sh = state.sheets.find(s => s.id === a.id); if (!sh || sh.role) return; // heroes only: a companion goes with its hero
      if (!dm) { // with no DM a player says which group their own hero goes with, while everybody is in the hall
        if (!(typeof nightGroups === "function" && nightGroups()) || (sh.owner !== who && doorHero(clientsForDoor(a.connection, who) || {}) !== sh)) return;
      }
      if (sh.id in Object.prototype) throw Error("This hero's sheet has an id that cannot be used for groups. Make the hero again."); // only a sheet from an old save can have one
      (state.teams = state.teams || {})[sh.id] = num(a.group, 1, 6, 1); break;
    }
    // teamRoom { group, url }: every hero with that group number goes to the room, its companions with it, as "room" moves one
    // hero. A campaign without the Devil's Die sends its groups this way (two groups on two roads, then together again).
    case "teamRoom": {
      if (!dm || !validMap(a.url)) return;
      const g = num(a.group, 1, 6, 1), who2 = state.sheets.filter(s => !s.role && teamOf(s.id) === g);
      if (!who2.length) return { message: `Group ${g} has no heroes.` };
      if (typeof sealedDepartures === "function" && sealedDepartures(who2, a.url)) { reply = { message: LairExitSeal.MESSAGE }; break; }
      const meet = typeof encounterSent === "function" ? encounterSent(a.url, who2) : () => {};
      who2.forEach(s => moveHero(s, a.url));
      chat({ sys: true, text: `Group ${g} (${who2.map(s => s.name).join(", ")}) ${who2.length > 1 ? "go" : "goes"} to ${publicRoomLabel(a.url, "another room")}.` }); meet();
      break;
    }
    // travel { op, group, to, road, status }: a group goes from stop to stop along the campaign's paths (engine/village-travel.js)
    case "travel": {
      if (!dm) return;
      const refused = travel(a); if (refused) { reply = { message: refused }; }
      break;
    }
    // autoTravel { on }: whether a player's move through an exit takes the hero to the other map
    case "autoTravel": { if (!dm) return; if (a.on === false) state.autoTravel = false; else delete state.autoTravel; break; }
    // guide { group, step }: where a group is in the campaign's step-by-step guide (engine/dm-guide.js)
    case "guide": {
      if (!dm) return;
      if (!catalog().guide?.steps.some(s => s.id === a.step)) { reply = { message: "That step is not in the campaign's guide." }; break; }
      (state.guideAt = state.guideAt || {})[num(a.group, 1, 6, 1)] = a.step; break;
    }
    // carryLight { id, source }: the light a hero carries. id: the hero's sheet id · source: a key of engine/carried-light.js
    // sources(), or "" or null for none. The DM for any hero; a player for a hero that is theirs: the sheet's owner, the same
    // test that makes a companion's token its hero's player's to move (companionOwner). Anything else is refused in words.
    case "carryLight": {
      const sh = state.sheets.find(s => s.id === a.id && !s.role && typeof s.id === "string");
      if (!sh) throw Error("That hero is no longer in the game.");
      if (!dm && sh.owner !== who) throw Error("Only the DM or this hero's own player can change the light it carries.");
      const none = a.source === null || a.source === "";
      if (!none && (typeof a.source !== "string" || !Object.hasOwn(CarriedLight.sources(), a.source))) throw Error("That is not a light a hero can carry.");
      if (sh.id in Object.prototype) throw Error("This hero's sheet has an id that cannot be used here. Make the hero again."); // only a sheet from an old save can have one
      if (none) delete state.carriedLights[sh.id]; else state.carriedLights[sh.id] = a.source;
      break;
    }
    // ----- map pins (DM only; a player's request does nothing, as for the other DM actions): engine/map-pins.js checks them -----
    // pinAdd { map, x, y, title, note, shown } · pinUpdate { map, id, changes } · pinMove { map, id, x, y } · pinRemove { map, id }.
    // x and y are fractions of the picture. The id of a new pin is made here. A refusal is a sentence for the DM.
    case "pinAdd": case "pinUpdate": case "pinMove": case "pinRemove": {
      if (!dm) return;
      if (!validMap(a.map)) throw Error("That map is no longer in the game.");
      const list = pinsOf(a.map), adding = a.type === "pinAdd";
      if (!adding && !list.some(p => p.id === a.id)) throw Error("That pin is no longer on this map.");
      if (adding && list.length >= MapPins.MAX_PINS) throw Error("A map holds " + MapPins.MAX_PINS + " pins at most. Delete one that is no longer needed first.");
      let next;
      try {
        next = adding ? MapPins.add(list, { id: crypto.randomUUID(), x: a.x, y: a.y, title: a.title, note: a.note, shown: a.shown })
          : a.type === "pinUpdate" ? MapPins.update(list, a.id, a.changes) : a.type === "pinMove" ? MapPins.move(list, a.id, a.x, a.y) : MapPins.remove(list, a.id);
      } catch (e) {
        const said = [[/title/, "A pin needs a title of 1 to 60 characters."], [/note/, "A pin's note can be 2000 characters long at most."], [/position/, "A pin has to be on the map picture."],
          [/control character/, "A pin's title and note cannot hold control characters."]].find(([re]) => re.test(e.message));
        throw Error(said ? said[1] : "That pin could not be saved as it was sent.");
      }
      setPins(a.map, next);
      break;
    }
    // ----- sketches on the map (DM only, as the pins): engine/map-drawings.js checks them -----
    // drawingAdd { map, drawing } (a drawing without its id, which is made here) · drawingUpdate { map, id, changes } ·
    // drawingMove { map, id, dx, dy } · drawingRemove { map, id } · drawingsClear { map }. Places are fractions of the picture.
    case "drawingAdd": case "drawingUpdate": case "drawingMove": case "drawingRemove": case "drawingsClear": {
      if (!dm) return;
      if (!validMap(a.map)) throw Error("That map is no longer in the game.");
      const list = drawingsOf(a.map), adding = a.type === "drawingAdd";
      if (a.type === "drawingsClear") { setDrawings(a.map, []); break; }
      if (!adding && !list.some(d => d.id === a.id)) throw Error("That sketch is no longer on this map.");
      if (adding && list.length >= MapDrawings.MAX_DRAWINGS) throw Error("A map holds " + MapDrawings.MAX_DRAWINGS + " sketches at most. Remove one that is no longer needed first.");
      let next;
      try {
        if (adding && (!a.drawing || typeof a.drawing !== "object" || Array.isArray(a.drawing))) throw Error("not a drawing");
        next = adding ? MapDrawings.add(list, { ...a.drawing, id: crypto.randomUUID() })
          : a.type === "drawingUpdate" ? MapDrawings.update(list, a.id, a.changes) : a.type === "drawingMove" ? MapDrawings.move(list, a.id, a.dx, a.dy) : MapDrawings.remove(list, a.id);
      } catch (e) {
        const said = [[/text/, "A label needs 1 to 40 characters, all on one line."], [/colour/, "A sketch can be white, black, cyan, orange, blue or green."],
          [/point [xy]|movement/, "A sketch has to stay on the map picture."], [/radius/, "A circle needs a size, and cannot be wider than the map."]].find(([re]) => re.test(e.message));
        throw Error(said ? said[1] : "That sketch could not be saved as it was sent.");
      }
      setDrawings(a.map, next);
      break;
    }
    // once, from a DM browser that used to keep the groups itself: fills in only the heroes the game has no group for yet
    case "teamsImport": {
      if (!dm || !a.teams || typeof a.teams !== "object") return;
      const of = state.teams = state.teams || {};
      for (const s of state.sheets) if (!s.role && !Object.hasOwn(of, s.id) && Object.hasOwn(a.teams, s.id) && Number.isFinite(Number(a.teams[s.id]))) of[s.id] = num(a.teams[s.id], 1, 6, 1);
      break;
    }
    // a message or a plain roll changes nothing the screens draw from the state, but it is part of the saved game
    case "chat": if (clean(a.text, 500)) { chat({ who, text: clean(a.text, 500), ...channel(a) }); save(); } return;
    case "group": {
      const name = clean(a.name, 30), members = [...new Set([who, ...(Array.isArray(a.members) ? a.members : []).map(m => clean(m)).filter(Boolean)])].slice(0, 12);
      if (!name || members.length < 2) return;
      roomFor("groups", state.groups.length);
      const g = { id: crypto.randomBytes(4).toString("hex"), name, members }; state.groups.push(g);
      chat({ sys: true, text: `${who} started the group chat "${name}" (${members.join(", ")}).`, group: g.id, groupName: name });
      break;
    }
    // a roll: a d20 roll for a token with conditions is rolled under them (rollContext), and the chat line says why
    case "roll": {
      const requested = ["adv", "dis"].includes(a.adv) ? a.adv : null, label = clean(a.label, 90), ctx = rollContext(a, label, dm, who);
      // an attack aimed at someone protected is not rolled: it does nothing to them, and costs the hero
      if (!dm && ctx && ctx.target && typeof protectedNpc === "function" && protectedNpc(ctx.target)) {
        const hero = state.sheets.find(s => !s.role && s.id === ctx.token.sheetId && s.owner === who);
        if (hero) { reply = attackPenalty(hero, ctx.target.name); break; }
      }
      // a hero's lasting powers (an absorbed Essence): advantage on the check its label names, or on a death save
      const edged = ctx && typeof powerEdge === "function" ? powerEdge(heroSheetOf(ctx.token), { kind: ctx.kind, ability: ctx.ability, label }, requested) : requested;
      const rules = ctx ? conditionRoll(ctx.kind, ctx.ability, ctx.token, ctx.target, edged) : null;
      if (rules && rules.cannotAct && !dm) return { message: ctx.name + " cannot attack: " + rules.cannotAct + " (no actions)." };
      const hush = dm && !!a.secret;
      // useEffect + useId: one use of a limited-use effect on the rolling token adds its bonus die to this d20 roll (effectSpend)
      const use = a.useEffect == null || a.useEffect === "" ? null : rollUse(a, ctx, rules, hush, dm, who);
      if (use && use.status === "duplicate") return { message: "That use was already spent: nothing was rolled again." };
      // a critical hit (2014): "<hero>: <attack> damage" right after a natural 20 on "<hero>: <attack> to hit" by the same
      // sender, or marked by hand (crit: true), rolls the damage dice twice and adds the modifiers once
      const attackOf = label.endsWith(" to hit") ? label.slice(0, -7) : null, damageOf = (label.match(/^(.+) damage(?: \([^()]*\))?$/) || [])[1] ?? null;
      const critKey = who + "\n" + (attackOf ?? damageOf), armed = damageOf !== null && critReady.delete(critKey);
      const crit = damageOf !== null && !rules && (armed || a.crit === true);
      const expr = rules ? publicExpr(a.expr, rules, hush) : crit ? critDice(a.expr) : a.expr, r = roll(use ? expr + "+1" + use.die : expr, rules ? rules.mode : requested);
      if (r && attackOf !== null) { if (critReady.size >= 1000) critReady.clear(); if (r.nat === 20) critReady.set(critKey, true); else critReady.delete(critKey); }
      // a DM-only roll says the whole reason; any other says only what its readers may know (conditionRoll's publicWhy)
      let why = rules ? (hush ? rules.why : rules.publicWhy) : null;
      const told = crit ? label + " · critical hit: damage dice doubled" : label;
      // the uses left are the DM's and the owner's to know: the answer, not the line everyone reads
      if (use) { why = [why, `+1${use.die} effect ${effectName(use.e)}`].filter(Boolean).join("; "); reply = { message: `${effectName(use.e)}: +1${use.die} added (${effectUses(use.e).words}).` }; }
      if (r) {
        if (rules && rules.autoFail) r.autoFail = rules.autoFail;
        const entry = { who, roll: r, label: told, ...(why ? { why } : {}), secret: hush, ...channel(a) };
        if (ctx && typeof effectRollMade === "function") effectRollMade(ctx, r, entry, use); // a bonus die may still be added after it (effectUse rollId)
        chat(entry); if (!hush) effectSecretNote(label || "A roll", rules);
        // on the hero's own turn an attack roll, or the damage of a cantrip the target saves against, is its action
        const saver = typeof TurnGuide === "undefined" || ctx ? null : TurnGuide.savedAgainst(label), actor = a.turn === false ? null : ctx && ctx.kind === "attack" ? ctx.token : saver ? sheetToken(state.sheets.find(s => !s.role && s.name === saver)) : null;
        const marked = !!actor && typeof turnUsed === "function" && turnUsed(actor, "action", "attack");
        save(); if (marked && !use) broadcastState();
      }
      if (use) { effectSpentOut(use); break; } // a use spent changes the state every screen is sent
      return;
    }
    case "monsterCombatRoll": {
      if(!dm||!validMap(a.map))throw Error("DM room required");
      const t=state.tokens.find(t=>t.id===a.tokenId&&t.map===a.map&&!t.sheetId&&["monster","villain"].includes(t.kind));
      const sh=state.sheets.find(s=>s.id===a.sheetId&&s.room===a.map);
      if(!t||!sh||!(t.hp>0))throw Error("Select active monster and hero in room");
      const pack=typeof packAttack==="function"?packAttack(t,a):null; // a creature of the pack's own profiles (engine/creature-profiles.js)
      const p=pack?null:profileOf(t.name)?.data, L=pack?pack.L:monsterL(), boss=!pack&&t.kind==="villain";
      if(!pack&&!p&&!boss)throw Error("Monster profile unavailable");
      const stats=pack||(boss?Scaling.umbraeth(L):Scaling.build(p,L));
      // acMode: "sheet" (the hero's sheet AC, then its active effects), "base" (the AC typed is the base: effects are added
      // once) or "final" (the AC typed is used as it is). Without acMode: "base" when ac is given, else "sheet", as before.
      const acMode=a.acMode??(a.ac==null?"sheet":"base");
      if(!["sheet","base","final"].includes(acMode))throw Error("acMode is sheet, base or final");
      if(acMode!=="sheet"&&a.ac==null)throw Error("Type the Armor Class to use");
      const adj=Number(a.adjustment??0);let ac=Number(acMode==="sheet"?sh.ac:a.ac);const acBase=ac;
      if(!Number.isInteger(adj)||Math.abs(adj)>99||!Number.isInteger(ac)||ac<0||ac>100)throw Error("Invalid attack adjustment");
      // the monster's conditions and the hero's (its token's): advantage and disadvantage, and a critical hit from within 5 feet
      const rules=conditionRoll("attack",null,t,sheetToken(sh),["adv","dis"].includes(a.adv)?a.adv:null);
      const bonus=stats.atk+adj+rules.bonus;
      // the hero's AC under its active effects: the AC given is the base the effects change
      // ("final": the AC typed is the AC used, and no effect is added to it)
      const heroAC=acMode==="final"?{value:ac,names:[]}:effectStat(sheetToken(sh),"ac",ac),changed=heroAC.names.length&&heroAC.value!==ac;
      const acWhy=changed?"AC "+ac+" → "+heroAC.value+": "+heroAC.names.map(n=>"effect "+n).join(", "):"";
      // the AC used and why, kept with the attack and said in the DM's chat line
      const acReason=(acMode==="sheet"?"AC "+acBase+" from the sheet":acMode==="base"?"AC "+acBase+" typed as the base":"AC "+acBase+" typed as the final AC (effects not added)")+(changed?" → "+heroAC.value+": "+heroAC.names.map(n=>"effect "+n).join(", "):"");
      const condWhy=rules.why;
      if(changed){rules.why=[rules.why,acWhy].filter(Boolean).join("; ");ac=heroAC.value;}
      const attack=roll("1d20"+Scaling.sign(bonus),rules.mode);
      const hit=attack.nat===20||(attack.nat!==1&&attack.total>=ac);
      const critical=attack.nat===20||(hit&&!!rules.critical);
      const expr=boss?stats.claw:stats.dmg, named=pack?t.name+": "+pack.name:t.name;
      const damage=hit?roll(critical?expr.replace(/(\d+)d(\d+)/g,(_,n,d)=>2*Number(n)+"d"+d):expr):null;
      const rec={id:crypto.randomUUID(),map:a.map,tokenId:t.id,sheetId:sh.id,monster:t.name,hero:sh.name,L,ac,attack,hit,critical,damage,created:Date.now(),status:hit?"pending":"miss",acMode,acBase,acReason,...(rules.why?{why:rules.why}:{}),...(pack?{attackName:pack.name,...(pack.type?{damageType:pack.type}:{})}:{})};
      state.monsterCombatRolls.push(rec);state.monsterCombatRolls=state.monsterCombatRolls.slice(-300);
      // Phase 16D: the cover the hero has from this monster, as advice for the DM (never added to the AC here)
      const cover=typeof coverFor==="function"?coverFor(t,sheetToken(sh)):null,coverWhy=cover&&cover.level!=="none"?"Cover (advice): "+cover.words:"";
      chat({who,roll:attack,label:named+" vs "+sh.name+" (AC "+ac+")",why:[condWhy,acReason,coverWhy].filter(Boolean).join("; "),secret:true});
      if(damage)chat({who,roll:damage,label:named+" baseline damage"+(pack&&pack.typeText?", "+pack.typeText:"")+" (before defenses)",secret:true});
      break;
    }
    case "monsterCombatResolve": {
      if(!dm)throw Error("DM required");
      const r=state.monsterCombatRolls.find(r=>r.id===a.id&&r.status==="pending");
      if(!r)throw Error("Attack already resolved or unavailable");
      if(a.discard===true){r.status="discarded";break;}
      const sh=state.sheets.find(s=>s.id===r.sheetId&&s.room===r.map);
      const amount=Number(a.amount);
      if(!sh||!Number.isInteger(amount)||amount<0||amount>999||sh.death?.f>=3)throw Error("Invalid damage or target");
      if(!Number.isFinite(sh.hp)||!Number.isFinite(sh.hpMax)||sh.hp<=0)throw Error("Target at zero HP requires manual death adjudication");
      const before=sh.hp, absorbed=Math.min(sh.temp||0,amount);
      sh.temp=(sh.temp||0)-absorbed;
      sh.hp=Math.max(0,sh.hp-(amount-absorbed));
      sh.rev=(sh.rev||0)+1;
      r.status="applied";r.applied={amount,absorbed,before,after:sh.hp};
      tellOwner(sh,"damage",amount);
      chat({sys:true,secret:true,text:r.monster+" → "+sh.name+": "+amount+" confirmed damage; HP "+before+" → "+sh.hp+". Review concentration, massive damage and other consequences."});
      if(typeof concentrationDamage === "function")concentrationDamage("sheet:"+sh.id,amount);
      break;
    }
    case "encounterRequest": {
      if (!dm) throw Error("DM required");
      const hazard=a.hazardId!==undefined;
      const prompt=hazard&&state.chat.find(e=>e.secret&&e.hazardSave?.id===a.hazardId)?.hazardSave;
      if(hazard&&(!prompt||prompt.used))throw Error("This hazard request is no longer available.");
      const sh=state.sheets.find(s=>s.id===(hazard?prompt.sheetId:a.sheetId));
      const map=hazard?prompt.map:a.map;
      if(!sh || !validMap(map) || sh.room!==map) throw Error("Select hero in this room");
      if(hazard&&(sh.role||!sh.owner||!state.tokens.some(t=>t.id===prompt.tokenId&&t.sheetId===sh.id&&t.map===map&&!t.hidden)))throw Error("This hero is no longer available.");
      if(hazard&&!ABIL.includes(a.ability))throw Error("Choose an ability for the save.");
      const bonus=hazard?require("./client/hero-cues.js").checkBonus(sh,"save",a.ability):Number(a.bonus);
      const dc=hazard&&(a.dc===undefined||a.dc===null||a.dc==="")?null:Number(a.dc);
      if(!Number.isInteger(bonus)||Math.abs(bonus)>99||(dc!==null&&(!Number.isInteger(dc)||dc<1||dc>40)))throw Error("Invalid check");
      const adv=!hazard&&["adv","dis"].includes(a.adv)?a.adv:null;
      const label=hazard?({str:"Strength",dex:"Dexterity",con:"Constitution",int:"Intelligence",wis:"Wisdom",cha:"Charisma"}[a.ability]+" saving throw"):clean(a.label,90)||"Ability check";
      // what is rolled, for the conditions: a hazard's saving throw, else the kind and ability chosen, else what the label says
      const said=hazard?{kind:"save",ability:a.ability}:["check","save"].includes(a.kind)?{kind:a.kind,ability:ABIL.includes(a.ability)?a.ability:null}:conditionsEngine().kindOf(label);
      const rolled=said&&["check","save"].includes(said.kind)&&(said.kind==="check"||said.ability)?{kind:said.kind,...(said.ability?{ability:said.ability}:{})}:{};
      const r={id:crypto.randomUUID(),sheetId:sh.id,owner:sh.owner,name:sh.name,map,label,dc,expr:"1d20"+(bonus>=0?"+":"")+bonus,adv,...rolled,status:"pending",created:Date.now()};
      state.encounterRolls.push(r); state.encounterRolls = state.encounterRolls.slice(-300); if(hazard)prompt.used=true; break;
    }
    case "encounterRespond": {
      const r=state.encounterRolls.find(x=>x.id===a.id);
      if(!r||r.status!=="pending"||(!dm&&r.owner!==who))throw Error("Invalid request");
      const sh=state.sheets.find(s=>s.id===r.sheetId);
      if(!sh||sh.room!==r.map||sh.owner!==r.owner)throw Error("Hero moved or changed");
      // the hero's conditions as they are now (a request made before them still gets them): kind and ability as asked
      const said=r.kind?{kind:r.kind,ability:r.ability||null}:conditionsEngine().kindOf(r.label);
      const rules=said&&["check","save"].includes(said.kind)&&(said.kind==="check"||said.ability)?conditionRoll(said.kind,said.ability,sheetToken(sh),null,typeof powerEdge==="function"?powerEdge(sh,{kind:said.kind,ability:said.ability,label:r.label},r.adv):r.adv):null;
      r.result=roll(rules?publicExpr(r.expr,rules,false):r.expr,rules?rules.mode:r.adv);r.status="rolled";
      r.success=rules&&rules.autoFail?false:r.dc===null?null:r.result.total>=r.dc;
      if(rules&&rules.autoFail)r.result.autoFail=rules.autoFail;
      if(rules&&rules.why)r.why=rules.why;
      // the player who rolled reads this line too: only what they may know (publicWhy); the DM is told the rest
      chat({who,roll:r.result,label:r.name+": "+r.label,...(rules&&rules.publicWhy?{why:rules.publicWhy}:{}),toDM:true});effectSecretNote(r.name+": "+r.label,rules);
      // a concentration save: a failure ends the casting it was asked for (never a newer one)
      if(r.concentration&&typeof concentrationSaved==="function")concentrationSaved(r.concentration.id,r.concentration.save,r.success===true,"rolled "+r.result.total);
      break;
    }
    case "encounterCancel": {
      const r=state.encounterRolls.find(x=>x.id===a.id);
      if(!dm||!r||r.status!=="pending")throw Error("Invalid cancellation");
      r.status="cancelled";break;
    }
    case "encounterHP": {
      if(!dm||!validMap(a.map))throw Error("DM room required");
      const amount=Number(a.amount);
      if(!Number.isInteger(amount)||amount<1||amount>999||!["damage","heal"].includes(a.mode))throw Error("Invalid HP adjustment");
      const sh=state.sheets.find(s=>s.id===a.sheetId&&s.room===a.map);
      const t=state.tokens.find(t=>t.id===a.tokenId&&t.map===a.map&&!t.sheetId);
      if(Boolean(sh)===Boolean(t))throw Error("Select one target");
      const target=sh||t;
      if(!Number.isFinite(target.hp)||!Number.isFinite(target.hpMax))throw Error("Target lacks HP");
      if(sh&&sh.death?.f>=3)throw Error("Confirmed death requires separate adjudication");
      const before=target.hp;
      if(a.mode==="heal"){
        target.hp=Math.min(target.hpMax,Math.max(0,target.hp)+amount);
        if(sh&&target.hp>0)sh.death={s:0,f:0};
      }else{
        const absorbed=sh?Math.min(sh.temp||0,amount):typeof CreatureProfiles!=="undefined"?CreatureProfiles.absorb(t,amount):0; // a token's temporary hit points go first, as a sheet's do
        if(sh)sh.temp=(sh.temp||0)-absorbed;
        target.hp=Math.max(0,target.hp-(amount-absorbed));
        if(t){monsterFalls(t,before);if(absorbed)chat({sys:true,secret:true,text:"🔒 "+t.name+": "+absorbed+" of the damage was taken by temporary hit points ("+(t.temp||0)+" left)."});}
      }
      if(sh){sh.rev=(sh.rev||0)+1;tellOwner(sh,a.mode,amount);}
      chat({sys:true,secret:true,text:target.name+": "+a.mode+" "+amount+"; HP "+before+" → "+target.hp+". Review death, concentration and other consequences."});
      if(a.mode==="damage"&&typeof concentrationDamage === "function")concentrationDamage(sh?"sheet:"+sh.id:effectTarget(t),amount);break;
    }
    // ----- character sheets: see client/sheet-sync.js for the patch paths and the revision rule -----
    // sheet { sheet, owner? }: the whole sheet. Makes a new sheet; the guided builder saves this way, and so does a client from
    // before patches. sheet.rev is the revision the sender last received: when the stored sheet has moved on since, the play state
    // (hit points, temporary hit points, death saves, conditions, inspiration, counters) stays as the server has it, the rest is
    // saved, and the sender is answered { stale: true, id, rev, kept } so it shows the sheet as it now is.
    case "sheet": {
      const Sync = require("./client/sheet-sync.js");
      let raw = a.sheet || {};
      const stored = typeof raw.id === "string" ? state.sheets.find(x => x.id === raw.id) : null;
      const stale = !!stored && Sync.isStale(raw.rev, stored.rev);
      if (stale) raw = Sync.keepPlay(raw, stored);
      if (!dm && stored && !stored.role && typeof ownHero === "function" && !ownHero(sender.connection || { name: who }, stored)) raw = keepBelongings(raw, stored);
      // things that moved between this hero and the party while the builder was open (buildRev) stay where they are now
      const party = typeof PartyLedger !== "undefined" ? PartyLedger.mergeSave(raw, stored, a.buildRev, PARTY_TOOLS) : { raw, kept: false };
      raw = party.raw;
      // Two hands (2014): a build that takes more weapons and shields in hand than two hands can hold is refused. A hero saved
      // before the rule and sent back with the same equipment is kept: its extra weapons count as carried (BuildSheet.overHands).
      if (raw.build != null) {
        let over = [], b = null;
        try { b = BuildSheet.cleanBuild(raw.build); over = BuildSheet.overHands(b, deriveCatalogs()); } catch {} // an unreadable build is refused by cleanSheet
        if (over.length && !(stored && stored.build && JSON.stringify(stored.build.equipment) === JSON.stringify(b.equipment)))
          throw Error("Character build not saved: a hero has two hands. Untick In hand on " + over.join(" and ") + " (or on something else held) first.");
      }
      // a sheet sent without hit points (a program; the page always sends them): a new hero of the guided builder starts at its
      // maximum, as the page's does, and a sheet already in the game keeps the hit points it has, never the plain default
      if (raw.hp === undefined || raw.hp === null || raw.hp === "") {
        if (stored && Number.isFinite(stored.hp)) raw = { ...raw, hp: stored.hp };
        else if (!stored && raw.build != null) raw = { ...raw, hp: 9999 };
      }
      // what a hero chose as it grew changes only by gaining a level or adding from the rulebooks: a saved sheet keeps the stored one
      // (a new quick-made hero brings what its kit chose at level 1; a sheet with a build keeps such things in the build)
      raw = { ...raw, growth: stored ? stored.growth : raw.build == null && !raw.role ? raw.growth : undefined, repaired: stored ? stored.repaired : undefined };
      if (stored && stored.lore) raw = require("./engine/lore-boosts.js").mergeSave(raw, stored, dm, stale); // what a lore boost wrote on the sheet outlasts a save made from an older copy; a fresh save is taken as typed
      let s = cleanSheet(raw); const old = state.sheets.find(x => x.id === s.id);
      if (!stored && !old) s = quickGrown(raw, s); // a quick-made hero that starts above level 1 gains those levels one by one
      if (s.token !== (old ? old.token : "") && !playerPicture(s.token, dm)) s.token = old ? old.token || "" : ""; // (the picture it already has is kept)
      putSheet(s, dm, dm ? clean(a.owner) : "", who);
      // a built sheet whose level changed in the builder: the same note a level up gives
      if (old && s.build && old.level !== s.level) tellLevel([{ sheet: s, text: levelNote(s.name, { to: s.level, hpMaxFrom: old.hpMax, hpMaxTo: s.hpMax, proficiency: 2 + Math.floor((s.level - 1) / 4) }) }]);
      if (stale) reply = { stale: true, id: s.id, rev: s.rev, kept: Sync.PLAY_FIELDS };
      if (party.kept) reply = { ...reply, message: "Things moved between " + s.name + " and the party while you were working, so the equipment is kept as it is now. Everything else is saved." };
      break;
    }
    // sheetPatch { id, patch: { path: value }, owner? }: only the fields somebody changed, applied to the sheet as it is now and
    // then cleaned (and, with a build, derived) exactly like a whole sheet. Nothing else on the sheet is touched.
    case "sheetPatch": {
      const old = state.sheets.find(x => x.id === a.id);
      if (!old) throw Error("That character sheet is no longer in the game.");
      const raw = require("./client/sheet-sync.js").applyPatch(old, a.patch, { dm });
      if (!Object.keys(a.patch).length && !(dm && clean(a.owner))) return;
      const next = cleanSheet(!dm && !old.role && typeof ownHero === "function" && !ownHero(sender.connection || { name: who }, old) ? keepBelongings(raw, old) : raw);
      if (next.token !== old.token && !playerPicture(next.token, dm)) next.token = old.token || "";
      putSheet(next, dm, dm ? clean(a.owner) : "", who);
      break;
    }
    // sheetHp { id, mode: "damage" | "heal", amount }: hit points by amount, worked out here from the sheet as it is now, so
    // taps from two screens at the same moment both count. Honour system, like every sheet edit: no owner check.
    case "sheetHp": {
      const sh = state.sheets.find(x => x.id === a.id);
      if (!sh) throw Error("That character sheet is no longer in the game.");
      const amount = Number(a.amount);
      if (!Number.isInteger(amount)) throw Error("Invalid HP change");
      require("./client/sheet-sync.js").hpChange(sh, a.mode, amount);
      sh.rev = (sh.rev || 0) + 1;
      if (a.mode === "damage" && typeof concentrationDamage === "function") concentrationDamage("sheet:" + sh.id, amount); // a concentrating hero is asked for a save
      break;
    }
    // sheetRest { id }: a long rest
    case "sheetRest": {
      const sh = state.sheets.find(x => x.id === a.id);
      if (!sh) throw Error("That character sheet is no longer in the game.");
      // a player's hero does not sleep in the middle of a fight (the DM's own rest is the DM's call)
      if (!dm && state.tokens.some(t => t.sheetId === sh.id && state.init[t.map])) { reply = { message: "You can rest when the fight is over." }; break; }
      if (!dm && typeof nightRestOff === "function") { const off = nightRestOff(sh, "long"); if (off) { reply = { message: off }; break; } nightSlept(sh); }
      if (typeof nightRest === "function") nightRest(sh);
      else { require("./client/sheet-sync.js").longRest(sh); sh.rev = (sh.rev || 0) + 1; }
      break;
    }
    // castSpell { id, spell, way, classId? }: a hero casts a spell it has ready (engine/hero-spells.js list). way: what pays for it,
    // "free" (a cantrip), "slot:1".., "pact", "once" or "ritual". The slot is spent, everyone reads it in the chat, and in a
    // fight the turn helper marks what the casting time takes. Dice are rolled apart, with the ordinary roll.
    case "castSpell": {
      const HeroSpells = require("./engine/hero-spells.js"), sh = state.sheets.find(x => x.id === a.id);
      if (!sh) throw Error("That character sheet is no longer in the game.");
      if (!dm && sh.owner !== who && doorHero(clientsForDoor(a.connection, who) || {}) !== sh && !(companionHero(sh) && companionHero(sh).owner === who)) throw Error("That is another player's hero.");
      const t = sheetToken(sh), stuck = t && typeof Conditions !== "undefined" ? Conditions.incapacitated(t.conds) : null;
      if (stuck && !dm) return { message: `${sh.name} cannot cast: ${stuck} (no actions).` };
      if (!(sh.hp > 0) && !dm) return { message: `${sh.name} is knocked out and cannot cast.` };
      const inFight = !dm && state.autoFight !== false && t && state.init[t.map], mine = inFight && state.init[t.map].order.find(o => o.tokenId === t.id);
      const catalogs = deriveCatalogs(), done = HeroSpells.cast(HeroSpells.derivedOf(sh, catalogs), sh.play, catalogs, { spell: a.spell, way: a.way, classId: a.classId });
      if (done.error) return { message: done.error };
      if (inFight && (done.spell.time === "action" || done.spell.time === "bonus")) {
        const it = state.init[t.map];
        if (it.waiting || !mine) return { message: "Roll initiative first!" };
        if (it.order[it.turn] !== mine) return { message: "Wait for your turn." };
        if (mine.did && mine.did[done.spell.time]) return { message: done.spell.time === "action" ? "You already did your big thing this turn." : "You already used your quick extra this turn." };
        if (mine.raging) return { message: "You cannot cast while raging." };
        if ((mine.bonusSpell && !(done.spell.level === 0 && done.spell.time === "action")) || (mine.leveledSpell && done.spell.time === "bonus")) return { message: "After a quick spell you can only cast a cantrip this turn." };
        if (done.spell.time === "bonus") mine.bonusSpell = true; else if (done.spell.level > 0) mine.leveledSpell = true;
      }
      if (done.way.left !== null) { sh.play = done.play; sh.rev = (sh.rev || 0) + 1; }
      if (done.spell.time !== "long" && done.way.way !== "ritual") turnUsed(t, done.spell.time, "spell");
      chat({ who, sys: true, text: `${sh.name} casts ${done.spell.name}${done.how ? ` (${done.how})` : ""}.${done.spell.concentration ? " It needs concentration." : ""}`, ...(sh.role && !companionHero(sh) ? { secret: true } : {}) });
      break;
    }
    // sheetClasses { id, classes: [{ classId, level }], text?: { field, value } }: the class editor. A sheet with a build gets
    // the levels in its build and is derived again. Any other sheet gets the new class list and what follows from the level
    // (engine/legacy-level.js); text carries the old hand-typed class text into Features or Notes.
    case "sheetClasses": {
      const i = state.sheets.findIndex(x => x.id === a.id), old = state.sheets[i];
      if (!old) throw Error("That character sheet is no longer in the game.");
      if (!Array.isArray(a.classes)) throw Error("Invalid classes");
      let next, info;
      if (old.build) {
        next = { ...old, build: BuildSheet.cleanBuild(BuildSheet.setClassLevels(old.build, a.classes)) };
        const derived = BuildSheet.applyBuild(next, deriveCatalogs());
        info = { to: next.level, hpMaxFrom: old.hpMax, hpMaxTo: next.hpMax, proficiency: derived.proficiencyBonus };
      } else {
        const text = a.text && ["features", "notes"].includes(a.text.field) ? { [a.text.field]: a.text.value } : {};
        // A class the hero did not have: its first level is taken the way the level-up takes it (engine/level-up.js), so its
        // level 1 features, spells and slots are on the sheet and the fight card; the other levels follow as before.
        let from = old;
        const Legacy = require("./engine/legacy-level.js"), had = new Set((Legacy.rowsOf(old) || []).map(r => r.classId));
        if (had.size && !old.role) for (const c of a.classes) {
          if (!c || had.has(c.classId) || !(Number(c.level) >= 1) || !((Number(from.level) || 1) < 20)) continue;
          try {
            const done = require("./engine/level-up.js").apply(from, deriveCatalogs(), { classId: c.classId, add: true, force: true }); // the editor is the adult's override: no minimum scores
            if (!(done.sheet.classes || []).some(r => r.classId === c.classId)) continue;
            from = cleanSheet(done.sheet); had.add(c.classId);
          } catch (e) { if (typeof console === "object") console.error("add class", old.name, e.message); }
        }
        next = cleanSheet({ ...JSON.parse(JSON.stringify(from)), ...text, classes: a.classes });
        if (!Array.isArray(next.classes) || !next.classes.length) return; // no class was chosen: nothing changes
        info = Legacy.relevel(from, next);
        if (from !== old) { Object.assign(info, { from: Number(old.level) || 1, hpMaxFrom: old.hpMax, hpFrom: old.hp, proficiencyFrom: Legacy.proficiency(old.level) }); }
        next.owner = old.owner; next.room = old.room;
      }
      next.rev = (old.rev || 0) + 1; state.sheets[i] = next;
      tellLevel([{ sheet: next, text: levelNote(next.name, info) }]);
      break;
    }
    case "heroLoad": reply = loadHero(a, who, dm); break;
    case "heroRemove": {
      if (!savedHeroes.remove(a.id)) throw Error("That saved hero is no longer there.");
      break;
    }
    case "sheetDelete": {
      const x = state.sheets.find(x => x.id === a.id); if (!x) return;
      if (!dm && x.owner !== who) throw dmRequired(); // a player deletes only a sheet of their own, as their sheet's Delete button offers
      // an NPC or monster of the DM's: the line names its tokens, so it is said while they are still on the map
      const shown = x.role && !companionHero(x) ? state.tokens.filter(t => t.sheetId === x.id && !t.hidden).map(t => t.id) : [];
      state.sheets = state.sheets.filter(y => y !== x);
      if (typeof forgetExplored === "function" && typeof x.id === "string" && x.id) forgetExplored(undefined, x.id); // what it had explored goes with it
      chat({ sys: true, text: `${x.name} was removed from the game.` }, shown.length ? { parts: [[shown]] } : undefined);
      if (state.carriedLights) delete state.carriedLights[x.id]; // and the light it carried
      dropTokens(state.tokens.filter(t => t.sheetId === x.id)); break;
    }
    case "grid": {
      if (dm && validMap(a.url)) {
        const cols = Number(a.cols), was = state.grid[a.url];
        if (!Number.isFinite(cols) || cols === 0) delete state.grid[a.url];
        else state.grid[a.url] = num(cols, 5, 120, 30);
        if (typeof dropVision === "function") dropVision(a.url); // the engine was prepared for the old grid
        if (typeof forgetExplored === "function" && state.grid[a.url] !== was) forgetExplored(a.url); // and the explored squares were the old grid's
      }
      break;
    }
    case "gridStyle": { // the colour and strength of a map's grid lines: DM only, and only what client/grid-style.js accepts
      if (!dm || !validMap(a.url)) return;
      try { state.gridStyle[a.url] = GridStyle.validate(a.style); } catch { return; }
      break;
    }
    case "kick": {
      const name = clean(a.name); if (!dm || !name || name === who) return;
      for (const c of [...clients]) if (c.name === name) { send(c, { type: "kicked" }); c.res.end(); clients.delete(c); }
      if (typeof auth !== "undefined" && auth) auth.revokeName(name, "player"); // protected mode: they sign in again to come back
      presence(); chat({ sys: true, text: `${name} was sent back to the entrance.` }); save(); return;
    }
    // levelMine { sheetId, classId?, picks?, preview? }: a player's own hero with enough experience takes its next level, with or
    // without a DM at the table (engine/level-up.js). preview: answers { plan }, what the level gives and the choices it leaves
    // to the player, each with its default, and changes nothing. classId: the class of a multiclass hero that grows. picks: the
    // choices made; whatever is left out is chosen by default, so the level never waits for anybody.
    case "levelMine": {
      const own = state.sheets.find(s => s.id === a.sheetId && !s.role), c = clientsForDoor(a.connection, who), x = own && PartyLedger.xpView(own);
      if (dm || !c || doorHero(c) !== own || !x || !x.ready) return { message: "You cannot level up yet." };
      const LevelUp = require("./engine/level-up.js"), was = { hp: own.hp, hpMax: own.hpMax };
      if (a.preview) return { plan: LevelUp.plan(own, deriveCatalogs(), { classId: a.classId, add: a.add === true }) }; // add: the first level of a new class
      let done; const owed = x.owed || 0;
      try { done = LevelUp.apply(own, deriveCatalogs(), { classId: a.classId, picks: a.picks, add: a.add === true }); growSheet(own, done.sheet); }
      catch (e) { if (typeof console === "object") console.error("level up", own.name, e.message); return { message: /^Not yet: /.test(e.message) ? e.message + " Nothing was changed." : `${own.name} could not gain the level (${e.message}). Nothing was changed.` }; }
      if (owed > 1) own.levelsOwed = owed - 1; else delete own.levelsOwed; // a level the party was given is taken now
      // the hit points gained are there at once (a hero at 0 stays down)
      if (was.hp > 0 && own.hpMax > was.hpMax && own.hp <= was.hp) own.hp = Math.min(own.hpMax, was.hp + own.hpMax - was.hpMax);
      const told = LevelUp.note(own.name, { ...done.plan, hp: { ...done.plan.hp, from: was.hpMax, to: own.hpMax } }, done.lines);
      chat({ sys: true, text: `${own.name} gains a level!` });
      tellLevel([{ sheet: own, text: told }]);
      reply = { message: told, level: own.level, again: !!(PartyLedger.xpView(own) || {}).ready };
      break;
    }
    // sheetAdd { id, op: "options" | "add" | "remove", entry?, key? }: "Add from the rulebooks" (engine/hero-add.js). A player
    // adds a feature, feat, spell, skill, language or other proficiency to a hero of their own, from the rules catalog
    // (entry.ref) or written by hand (entry.kind, name, note, uses, level), and removes what was added this way (key).
    // options: answers the list to choose from and what was added, and changes nothing. No DM is asked.
    case "sheetAdd": {
      const sh = state.sheets.find(x => x.id === a.id && !x.role);
      if (!sh) throw Error("That hero is no longer in the game.");
      if (!dm && sh.owner !== who && doorHero(clientsForDoor(a.connection, who) || {}) !== sh) throw Error("That is another player's hero.");
      const HeroAdd = require("./engine/hero-add.js");
      if (a.op === "options") return { options: HeroAdd.options(sh, deriveCatalogs()) };
      let done;
      try { done = a.op === "remove" ? HeroAdd.remove(sh, deriveCatalogs(), String(a.key || "")) : HeroAdd.add(sh, deriveCatalogs(), a.entry); growSheet(sh, done.sheet); }
      catch (e) { return { message: e.message }; }
      chat({ who, sys: true, text: a.op === "remove" ? `${sh.name} no longer has ${done.name}.` : `${sh.name} adds ${done.name} from the rulebooks.` });
      reply = { message: a.op === "remove" ? `${done.name} was removed.` : `${done.name} was added: see ${done.where} on the sheet.`, done: true, added: HeroAdd.added(sh, deriveCatalogs()) };
      break;
    }
    case "levelUp": {
      const own = null;
      if (!dm || !state.sheets.length) return;
      const notes = [], gained = [], skipped = []; // skipped: the heroes who got no level, each with the reason
      state.sheets.forEach(x => {
        if (x.role || (own && x !== own)) return; // heroes only
        if (x.level >= 20) { skipped.push(`${x.name} (already level 20)`); return; }
        const before = JSON.parse(JSON.stringify(x));
        try {
          // A hero of several classes: which class grows is the player's to say, on the level-up screen of the screen that
          // plays the hero. With nobody at that screen the starting class grows, so the game never waits.
          let asks = false; // any doubt, and the level is given as before
          // The same holds for every hero whose player is at the table: the level is owed, and taken on that player's own
          // level-up screen with everything it gives and every choice (engine/level-up.js), never a bare level.
          try { asks = [...clients].some(c => !c.dm && (doorHero(c) === x || (x.owner && c.name === x.owner))) && !!require("./engine/level-up.js").plan(x, deriveCatalogs(), {}); } catch { asks = false; }
          if (asks) {
            x.levelsOwed = Math.min(19, (Number.isInteger(x.levelsOwed) ? x.levelsOwed : 0) + 1);
            notes.push({ sheet: x, text: `${x.name} can gain a level! Press Level up! and choose what your hero gets.` });
            x.rev = (x.rev || 0) + 1; gained.push(x.name); return;
          }
          if (x.build) { // a built hero gains the level in its build; hit points are not refilled
            const build = BuildSheet.cleanBuild(BuildSheet.levelUp(x.build)), next = { ...x, build }, hpMaxFrom = x.hpMax;
            const derived = BuildSheet.applyBuild(next, deriveCatalogs()); Object.assign(x, next);
            notes.push({ sheet: x, text: levelNote(x.name, { to: x.level, hpMaxFrom, hpMaxTo: x.hpMax, proficiency: derived.proficiencyBonus }) });
          } else {
            // Any other hero: the level, and with it the hit points and the quick builder's attack bonuses (engine/legacy-level.js).
            if (Array.isArray(x.classes) && x.classes.length) {
              // Party-wide advancement goes to the starting class; players can edit it later.
              const classes = x.classes.map((c, i) => ({ ...c, level: c.level + (i === 0 ? 1 : 0) }));
              applyHeroClasses(x, classes);
            } else x.level = Math.min(20, x.level + 1);
            const Legacy = require("./engine/legacy-level.js");
            notes.push({ sheet: x, text: Legacy.note(x.name, Legacy.relevel(before, x)) });
          }
          x.rev = (x.rev || 0) + 1; gained.push(x.name);
        } catch (e) {
          // this hero stays exactly as it was; the others still get their level, and the DM is told who did not
          for (const k of Object.keys(x)) delete x[k];
          Object.assign(x, before);
          if (typeof console === "object") console.error("level up", x.name, e.message);
          skipped.push(`${x.name} (${e.message})`);
        }
      });
      if (!gained.length && !skipped.length) throw Error("There are no heroes yet, so nobody gains a level.");
      // "every hero" is only said when it is true; otherwise the heroes who gained a level are named. A player's own press is
      // one hero's level. The Essence is named only by a campaign that has it.
      const surge = typeof MANIFEST !== "undefined" && MANIFEST && MANIFEST.features && MANIFEST.features.essence === false ? "Level up! " : "The Essence surges through the party: ";
      if (gained.length) chat({ sys: true, text: own ? `${own.name} gains a level!` : surge + (skipped.length ? `${gained.join(", ")} ${gained.length > 1 ? "gain" : "gains"} a level!` : `${surge === "Level up! " ? "Every" : "every"} hero gains a level!`) });
      if (skipped.length) chat({ sys: true, secret: true, text: `🔒 No level gained: ${skipped.join("; ")}. ${skipped.length > 1 ? "Their sheets are" : "That sheet is"} unchanged; raise the level on the sheet or in the guided builder.` });
      tellLevel(notes); break;
    }

    // ----- the Devil's Die: every declared group rolls d20 (door), d4 (how many) and d6 (twist); L freezes -----
    case "expedition": {
      if (!dm) return;
      const ROUNDS = require("./client/expedition.js").ROUNDS;
      if (state.campaign.round >= ROUNDS) throw Error(`All ${ROUNDS} expedition rounds are played: the Devil's Die is not rolled again.`);
      // teams: which heroes travel together, e.g. [["id1","id2"],["id3"]]; without it, just a number of groups
      const ids = new Set(state.sheets.filter(s => !s.role).map(s => s.id)), seen = new Set();
      if (!ids.size) throw Error("There are no heroes yet, so there is nobody to roll the Devil's Die for. Make a hero first.");
      let teams = (Array.isArray(a.teams) ? a.teams : []).slice(0, 6).map(t => (Array.isArray(t) ? t : []).filter(id => ids.has(id) && !seen.has(id) && seen.add(id))).filter(t => t.length);
      // the usual way: neither teams nor a number of groups is sent, and the stored group numbers decide. Each group keeps its number.
      let numbers = null;
      if (!Array.isArray(a.teams) && a.groups === undefined) {
        const by = {}; for (const id of ids) { const k = teamOf(id); (by[k] = by[k] || []).push(id); }
        numbers = Object.keys(by).map(Number).sort((x, y) => x - y); teams = numbers.map(k => by[k]);
      }
      const n = teams.length || num(a.groups, 1, 6, 1), doors = catalog().doors;
      if (!doors.length) return;
      const L = state.campaign.lockL = partyL();
      // with no DM every round is a new lair, so every monster has its night: a door whose lair was visited already is rolled
      // again while a lair is left that was not (the same as one of those doors picked by the die)
      const fresh = typeof noDM === "function" && noDM() ? doors.filter(x => x.map && x.monster && !state.visits[x.lair]) : [];
      const door = () => { const n = d(20), x = doors.find(x => x.n === n); return fresh.length && x && state.visits[x.lair] ? fresh[d(fresh.length) - 1].n : n; };
      const groups = [...Array(n)].map((_, i) => ({ g: numbers ? numbers[i] : i + 1, d20: door(), d4: d(4), d6: d(6), heroes: teams[i] || [] }));
      const dest = {};
      for (const g of groups) { const door = doors.find(x => x.n === g.d20) || {}; (dest[g.d20] = dest[g.d20] || { ...door, n: g.d20, groups: [], built: false }).groups.push(g); }
      state.expedition = { round: state.campaign.round + 1, L, groups, dest: Object.values(dest).sort((x, y) => x.n - y.n) };
      chat({ sys: true, text: `🎲 The Devil's Die (expedition round ${state.campaign.round + 1} of ${ROUNDS}): ` + groups.map(g => `Group ${g.g} → door ${g.d20}`).join(", ") +
        (state.expedition.dest.some(x => x.groups.length > 1) ? ". Matching doors: those groups enter together." : ".") });
      chat({ sys: true, secret: true, text: `🔒 Monster level locked at L ${L} until the clock strikes. ` + state.expedition.dest.map(x =>
        `Door ${x.n} ${x.lair || "?"}: ${x.groups.map(g => g.d4).join(" + ")} = ${x.groups.reduce((s, g) => s + g.d4, 0)} ${x.monster || "?"}` +
        ` (twist d6 ${x.groups.map(g => g.d6).join(", ")})${state.visits[x.lair] ? " · REPEAT VISIT" : ""}`).join(" · ") });
      break;
    }

    // send every hero of the groups that rolled this door into its lair
    case "embark": {
      const x = dm && state.expedition && state.expedition.dest.find(x => x.n === Number(a.n));
      if (!x || !validMap(x.map)) return;
      const who2 = state.sheets.filter(s => !s.role && x.groups.some(g => (g.heroes || []).includes(s.id)));
      if (!who2.length) return;
      if(typeof sealedDepartures==="function"&&sealedDepartures(who2,x.map)){reply={message:LairExitSeal.MESSAGE};break;}
      who2.forEach(s => moveHero(s, x.map));
      markSent(x.map, x.lair || roomLabel(x.map, "a lair"), who2.map(s => s.id));
      chat({ sys: true, text: `${who2.map(s => s.name).join(", ")} ${who2.length > 1 ? "step" : "steps"} through door ${x.n}.` });
      break;
    }

    // ----- one-click encounter: d4 monsters per group at the locked level, hidden, with a secret summary -----
    case "lairGroupOpen":
    case "encounter": {
      if (!dm) return;
      const groupOpen = a.type === "lairGroupOpen";
      let selected = [];
      const m = catalog().monsters.find(m => m.name === a.monster); if (!m) return;
      const map = validMap(a.map) ? a.map : state.map, L = monsterL();
      if (groupOpen) {
        const room = catalog().maps.find(x=>x.url===a.map);
        if (!room || !m.lair || m.lair!==room.note || m.villain) throw Error("Select a linked monster lair");
        if (!Array.isArray(a.members) || !a.members.length || new Set(a.members).size!==a.members.length) throw Error("Select unique group members");
        selected = a.members.map(id=>state.sheets.find(sh=>sh.id===id&&!sh.role));
        if (selected.some(sh=>!sh)) throw Error("Unknown hero");
        const ex = state.expedition, dest = ex?.dest.find(x=>x.map===map && x.monster===m.name);
        if (ex) {
          const committed = [...new Set((dest?.groups||[]).flatMap(g=>g.heroes||[]))];
          if (!dest || committed.length!==a.members.length || committed.some(id=>!a.members.includes(id))) throw Error("Use the complete committed destination group");
          if (dest.built) throw Error("This expedition encounter has already been built. Open the existing lair group instead.");
        } else if (a.manual!==true) throw Error("Manual encounter requires confirmation");
        if (state.init[map]?.order?.length) throw Error("End existing initiative before opening a new encounter");
        if (state.sheets.some(sh=>!sh.role&&sh.room===map&&!a.members.includes(sh.id))) throw Error("Lair already contains another hero");
        if(typeof sealedDepartures==="function"&&sealedDepartures(selected,map)){reply={message:LairExitSeal.MESSAGE};break;}
        if (selected.some(sh=>sh.room!==map && state.init[sh.room]?.order?.length)) throw Error("A selected hero is in another active combat");
        // the group's own tokens may already stand in the lair (sent in through its door first): the members' and their companions'
        const party=new Set([...a.members,...state.sheets.filter(c=>selected.includes(companionHero(c))).map(c=>c.id)]);
        if (state.tokens.some(t=>t.map===map&&(!t.sheetId||!party.has(t.sheetId)))) throw Error("Clear existing unrelated or prior encounter tokens before opening");
      }
      if (state.campaign.lockL == null) state.campaign.lockL = L;
      const encounterRoom=catalog().maps.find(x=>x.url===map)||{};
      const cols=state.grid[map]||encounterRoom.cols||30,cell=1/cols;
      const encounterGrid=typeof placementGrid==="function"&&encounterRoom.calibration?placementGrid(encounterRoom,cols):null;
      const centre={x:.5,y:.5};
      const encounterPosition=(p,size=1)=>encounterGrid?encounterGrid.snapNormalized({x:p.x*encounterRoom.width,y:p.y*encounterRoom.height},size):p;
      const ring=(i,n,r)=>{
        const ang=2*Math.PI*i/n, dx=encounterGrid?1/encounterGrid.cols:cell,dy=encounterGrid?1/encounterGrid.rows:cell;
        const p={x:Math.min(Math.max(.5+Math.cos(ang)*dx*r,0),1),y:Math.min(Math.max(.5+Math.sin(ang)*dy*r,0),1)};
        if(!encounterGrid)return p;
        return freeSquare(map,p.x,p.y,state.tokens.filter(t=>t.map===map));
      };
      if (m.villain) { placeVillain(m, map, who, L); break; }
      const lairName = m.lair ? decodeURI(m.lair).replace(/^.*\/|\.md$/g, "") : m.name;
      // use this round's Devil's Die rolls for this lair if there are any; otherwise roll for the declared groups now
      const ex = state.expedition, dest = ex && (groupOpen || !a.fresh) && ex.dest.find(x => x.monster === m.name && !x.built && (!groupOpen || x.map===map));
      const groups = dest ? dest.groups : [...Array(groupOpen ? 1 : num(a.groups, 1, 6, 1))].map((_, i) => ({ g: i + 1, d4: d(4), d6: d(6) }));
      if (dest) dest.built = true;
      const qty = groups.reduce((s, g) => s + g.d4, 0), st = (typeof packStats === "function" && packStats(m.name, map)) || Scaling.build((profileOf(m.name) || {}).data, L);
      const prev = state.visits[lairName], twists = lairTwists(m.lair), rowOf = r => twists.findIndex(x => r >= x.lo && r <= x.hi);
      const previousCount = prev?.count || 0;
      const newVisit = !previousCount || prev.open === false;
      const repeatVisit = previousCount > 0 && newVisit;
      const visitCount = previousCount + (newVisit ? 1 : 0);
      // twists: each group's d6; identical effects apply once; on a repeat visit a twist used last time moves to the next distinct one
      const used = [];
      for (const g of groups) {
        let i = rowOf(g.d6);
        if (i >= 0 && repeatVisit && prev.twists.includes(i)) for (let k = 1; k <= twists.length; k++) { const j = (i + k) % twists.length; if (!prev.twists.includes(j)) { i = j; break; } }
        if (i >= 0 && !used.includes(i)) used.push(i);
      }
      // Keep the full twist history of this visit, in first-seen order, until the next visit begins.
      state.visits[lairName] = { count: visitCount, twists: newVisit ? used : [...new Set([...prev.twists, ...used])], open: true };
      const r = qty <= 4 ? 3 : qty <= 8 ? 4 : 5;
      for (let i = 0; i < qty; i++) {
        const t = { id: crypto.randomUUID(), url: m.token || "/minion.svg", name: qty > 1 ? `${m.name} ${i + 1}` : m.name, kind: "monster", owner: who,
          map, ...(qty > 1 ? ring(i, qty, r) : encounterPosition(centre)), size: 1, hidden: true, conds: [], hpMax: st.hp, hp: st.hp };
        state.tokens.push(t);
      }
      if (groupOpen) {
        selected.forEach(sh=>moveHero(sh,map));
        markSent(map, lairName, selected.map(sh=>sh.id));
        chat({sys:true,secret:true,text:"Opened lair group: "+selected.map(sh=>sh.name).join(", ")+" → "+lairName+(dest?" (committed expedition)":" (manual encounter setup; no expedition credit)")});
      }
      chat({ sys: true, secret: true, text: `🔒 Encounter in ${lairName} (L ${L}): ` +
        `${groups.length > 1 ? groups.map(g => "d4 " + g.d4).join(" + ") + " = " : "d4 = "}${qty} × ${m.name}, each ${st.hp} HP, AC ${st.ac}, ` +
        `+${st.atk} to hit ×${st.attacks}, ${st.dmg}, DC ${st.dc}. ` +
        (used.length ? "Twist: " + used.map(i => twists[i].text.replace(/\.\s*$/, "")).join(" | ") + ". " : "") +
        (repeatVisit ? `Repeat visit #${visitCount}: familiar trap checks have advantage; add one telegraphed hard trap. ` : "") +
        (groups.length > 1 ? "Groups merged: no Shadeclaw solo aid. " : "") + "All placed hidden: right-click to reveal." });
      break;
    }

    // ----- initiative -----
    case "initRoll": {
      if (!dm || !validMap(a.map)) return;
      const entries = state.tokens.filter(t => t.map === a.map).map(t => initEntry(t));
      if (!entries.length) return;
      if (typeof packFightStarts === "function") packFightStarts(a.map); // creatures with a pack profile take the fight's level
      state.init[a.map] = { round: 1, turn: 0, order: sortInit(entries), ...(typeof CampaignLedger !== "undefined" ? { encounter: CampaignLedger.encounterBegins(state.campaign) } : {}) };
      (state.fought = state.fought || {})[a.map] = true;
      if (typeof effectsNewFight === "function") effectsNewFight(a.map);
      initAnnounce(entries); formTurn(a.map); break;
    }
    // "Ask players to roll initiative": monsters, NPCs and companions are rolled now; each hero waits for its player's own roll
    // (initMine). The DM can roll for whoever is missing (initFill), type a value (initSet) or roll for everyone (initRoll).
    case "initAsk": {
      if (!dm || !validMap(a.map)) return;
      if (!sender.auto) for (const t of state.tokens) if (t.map === a.map && isFoeToken(t)) t.woken = true; // a DM's own fight: everything on the map is in it
      const entries = state.tokens.filter(t => t.map === a.map).map(t => initEntry(t, true));
      if (!entries.length) return;
      if (typeof packFightStarts === "function") packFightStarts(a.map); // creatures with a pack profile take the fight's level
      const waiting = entries.filter(e => e.pending);
      state.init[a.map] = { round: 1, turn: 0, order: sortInit(entries), ...(waiting.length ? { waiting: true } : {}), ...(typeof CampaignLedger !== "undefined" ? { encounter: CampaignLedger.encounterBegins(state.campaign) } : {}) };
      (state.fought = state.fought || {})[a.map] = true;
      if (typeof effectsNewFight === "function") effectsNewFight(a.map);
      initAnnounce(entries.filter(e => !e.pending));
      if (waiting.length) chat({ sys: true, text: `Roll initiative! Waiting for: ${waiting.map(e => e.name).join(", ")}.` }, { lead: "Roll initiative! Waiting for: ", parts: waiting.map(e => [[e.tokenId], e.name]), tail: "." });
      break;
    }
    // a player's own "Roll initiative": fills in the hero the tracker is waiting for, or joins a fight that is already going.
    // A hero that already has a value is not rolled again. The owner, DM, or screen playing that hero may roll.
    case "initMine": {
      const sh = state.sheets.find(s => s.id === a.sheetId && !s.role), t = sh && state.tokens.find(t => t.sheetId === sh.id), it = t && state.init[t.map];
      if (!sh || (!dm && sh.owner !== who && doorHero(clientsForDoor(a.connection,who)||{}) !== sh)) return {message:"Choose that hero before rolling initiative."};
      if (!it) return;
      let o = it.order.find(o => o.tokenId === t.id);
      if (o && !o.pending) return;
      const cur = it.order[it.turn];
      if (!o) { o = initEntry(t, true); it.order.push(o); }
      o.mod = tokenInitMod(t) + effectInitBonus(t); // the effects on the hero now, not when the DM asked
      const rules = conditionRoll("initiative", "dex", t, null, typeof Powers !== "undefined" && Powers.initAdv(t) ? "adv" : null), r = roll("1d20" + (o.mod >= 0 ? "+" : "") + o.mod, rules.mode);
      o.die = r.nat; o.value = r.total; delete o.pending;
      chat({ who, roll: r, label: `${sh.name}: Initiative`, ...(rules.publicWhy ? { why: rules.publicWhy } : {}) });
      effectSecretNote(`${sh.name}: Initiative`, rules);
      initResort(it, cur); break;
    }
    case "initFill": { // the DM rolls for every hero still waiting
      const it = state.init[a.map]; if (!dm || !it) return;
      const missing = it.order.filter(o => o.pending); if (!missing.length) return;
      for (const o of missing) { const t = state.tokens.find(t => t.id === o.tokenId), r = t ? initiativeDie(t) : { die: crypto.randomInt(1, 21) }; if (t) o.mod = tokenInitMod(t) + effectInitBonus(t); o.die = r.die; o.value = o.die + o.mod; delete o.pending; whyOnce(o, r); }
      initAnnounce(missing); initResort(it, it.order[it.turn]); break;
    }
    case "initAdd": {
      const it = state.init[a.map], t = state.tokens.find(t => t.id === a.tokenId);
      if (!dm || !it || !t || it.order.some(o => o.tokenId === t.id)) return;
      if (!sender.auto && isFoeToken(t)) t.woken = true;
      if (typeof packFightStarts === "function") packFightStarts(a.map, t);
      const cur = it.order[it.turn], e = initEntry(t); it.order.push(e); sortInit(it.order);
      it.turn = Math.max(0, it.order.indexOf(cur)); initAnnounce([e]); break;
    }
    case "initSet": {
      const it = state.init[a.map]; if (!dm || !it) return;
      const o = it.order.find(o => o.id === a.id); if (!o) return;
      const cur = it.order[it.turn], v = num(a.value, -10, 60, o.value);
      if (v !== null) { o.value = v; if (o.pending) { delete o.pending; o.die = null; } } // a typed value also answers for a hero still waiting
      initResort(it, cur); break;
    }
    case "initRemove": {
      const it = state.init[a.map]; if (!dm || !it) return;
      if (it.waiting && !it.met) it.met = it.order.filter(o => o.hero).map(o => o.tokenId); // (trackRound: one taken out is not put back)
      initDrop(it, o => o.id === a.id); break;
    }
    case "initNext": case "initPrev": {
      const it = state.init[a.map]; if (!dm || !it || !it.order.length || it.waiting) return; // no turns while rolls are awaited
      initStep(it, a.type === "initNext" ? 1 : -1); if (a.type === "initNext") { formTurn(a.map); if (typeof skipSurprised === "function") { delete state.pendingHit; delete state.monsterTurn; skipSurprised(a.map); } }
      if (typeof dawnTick === "function") dawnTick(a.map);
      break;
    }
    // a player's "End my turn": only while the named hero is the one whose turn it is; then exactly the DM's Next.
    // Read-only and private: the current owned token in this screen's room.
    case "initDash": {
      const denied={message:"You can only Dash on your own turn."};
      const it=state.init[a.map],entry=it&&!it.waiting&&it.order[it.turn];
      const t=entry&&state.tokens.find(t=>t.id===entry.tokenId&&t.map===a.map);
      if(!t||t.id!==a.tokenId)return denied;
      if(!dm){
        const c=clientsForDoor(a.connection,who),hero=c&&doorHero(c);
        if(!hero||hero.owner!==who||a.map!==(hero.room||state.map)||t.hidden)return denied;
        if(t.sheetId!==hero.id&&companionHero(state.sheets.find(s=>s.id===t.sheetId))!==hero)return denied;
      }
      const message=combatMovement.dash(state,t,who,companionOwner,dm);
      if(!message.startsWith("Dash used."))return {message};
      if(typeof turnUsed==="function"&&dashTakesAction(t))turnUsed(t,"action","dash");
      reply={message};break; // every screen's turn helper shows the new allowance
    }
    case "initMovementRemaining": {
      if(dm)return;
      const c=clientsForDoor(a.connection,who);
      const hero=c&&doorHero(c);
      if(!hero||hero.owner!==who||a.map!==(hero.room||state.map))return;
      const it=state.init[a.map],entry=it&&!it.waiting&&it.order[it.turn];
      const t=entry&&state.tokens.find(t=>t.id===entry.tokenId&&t.map===a.map&&!t.hidden);
      if(!t||t.id!==a.tokenId)return;
      if(t.sheetId!==hero.id&&companionHero(state.sheets.find(s=>s.id===t.sheetId))!==hero)return;
      const feet=combatMovement.remaining(state,t,who,companionOwner);
      if(feet===null)return;
      return {message:"You have "+Math.ceil(feet-1e-9)+" feet of movement left this turn."};
    }
    case "initDone": {
      const it = state.init[a.map], o = it && !it.waiting && it.order[it.turn], t = o && state.tokens.find(t => t.id === o.tokenId);
      const sh = t && t.sheetId && state.sheets.find(s => s.id === t.sheetId && !s.role);
      if (!sh || sh.id !== a.sheetId) return;
      initStep(it, 1); formTurn(a.map); if (typeof dawnTick === "function") dawnTick(a.map); if (typeof skipSurprised === "function") skipSurprised(a.map); break;
    }
    // turnMark { map, sheetId, part, used }: the turn helper. Marks the action, bonus action, reaction or movement of a hero in
    // a fight as used or as available again, or takes a Dash back (part "dash", used false). The DM for any hero; a player for
    // a hero of theirs or the one their screen plays.
    case "turnMark": {
      const sh = state.sheets.find(s => s.id === a.sheetId && !s.role), t = sh && state.tokens.find(t => t.sheetId === sh.id && t.map === a.map);
      if (!sh || (!dm && sh.owner !== who && doorHero(clientsForDoor(a.connection, who) || {}) !== sh)) throw Error("That is another player's hero.");
      if (![...TurnGuide.PARTS, "movement", "dash"].includes(a.part) || typeof a.used !== "boolean" || (a.part === "dash" && a.used)) throw Error("Say what was used: the action, the bonus action, the reaction or the movement.");
      const it = state.init[a.map], o = t && TurnGuide.entryOf(it, [t.id]);
      if (!o) return { message: sh.name + " is not in a fight here." };
      if (a.part !== "reaction" && !TurnGuide.isUp(it, o)) return { message: "That counts on " + sh.name + "'s own turn. Only the reaction can be used on other turns." };
      if (a.part === "movement") { const m = combatMovement.allowance(state, t, sh.owner, companionOwner); combatMovement.correct(state, t, a.used ? "used" : "free", m ? m.speed : 0); }
      else if (a.part === "dash") { combatMovement.correct(state, t, "dash", 0); if (o.did && o.did.action === "dash") TurnGuide.mark(o, "action", null); }
      else TurnGuide.mark(o, a.part, a.used ? "hand" : null);
      break;
    }
    case "initEnd": if (!dm) return;
      endFight(a.map); if (typeof fightTidy === "function") fightTidy(a.map); if (a.removeDefeated) removeDefeated(a.map);
      // the monsters still standing there do not start a fight again by themselves
      (state.calm = state.calm || {})[a.map] = state.tokens.filter(t => t.map === a.map && isFoeToken(t)).map(t => t.id);
      break;
    // take the defeated (0 HP) campaign monsters of one room off the map; nothing else is touched
    case "removeDefeated": if (!dm || !validMap(a.map)) return; removeDefeated(a.map); break;

    // ----- campaign tracker and story progress (DM) -----
    // start the campaign over: clock, Devil's Die, Essences, trust, clues, visits, story ticks, fights, monsters and roll history.
    // Heroes are kept (healed, back in the first room, same level) unless a.heroes === "delete".
    // The previous state is written next to the state file first (backupBeforeReset), so a mistaken reset can be undone by hand.
    case "campaignReset": {
      if (!dm) return;
      if (typeof backupBeforeReset === "function") backupBeforeReset(); // source-extraction tests run this case without the helper
      if (typeof dropVision === "function") dropVision();
      if (typeof forgetExplored === "function") forgetExplored(); // a new night: nothing is explored yet
      const first = (catalog().maps[0] || {}).url || state.map;
      state.campaign = { round: 0, trust: 0, essences: [], clues: [false, false, false, false, false], lockL: null };
      state.expedition = null; for (const k of ["sneak", "night", "rolledRooms", "reactions", "pendingHit", "monsterTurn", "monsterMove", "moveRound", "fall", "rescue", "leftSaid", "behind", "askedOf", "placeShut", "onward", "counted", "bands", "exitAsk", "leaveAsks", "joinAsks", "loreDone", "guided", "guidedDue", "catalogNotes", "boons", "shapes", "timed", "hitDice", "picked", "dmAsks", "ammoUsed", "potionsUsed", "inspired"]) delete state[k]; state.visits = {}; state.progress = {}; state.counterplay = {}; state.init = {}; state.encounterRolls = []; state.monsterCombatRolls = [];
      // every active effect ends with the campaign, and so does the record of ended ones
      if (state.effects && state.effects.concentration) for (const k of Object.keys(state.effects.concentration.by)) { const t = effectToken(k); if (t && Array.isArray(t.conds)) t.conds = t.conds.filter(c => c !== "concentrating"); }
      if (state.effects) { const n = state.effects.ledger.effects.length; delete state.effects; if (n) chat({ sys: true, secret: true, text: `🔒 ${n} active ${n === 1 ? "effect" : "effects"} ended: the campaign was reset.` }); }
      delete state.visited; // the maps the heroes have been in (the Journal): a new night
      delete state.discovered; // the rooms and creatures revealed to the players: a new night
      delete state.library; // the books shown to the players (campaign.json "library")
      delete state.appeared; delete state.bossHelped; delete state.wakeAsks; // what the dice brought, which guardians called for help, who was asked to rest
      delete state.shownContent; // the handouts and pictures the DM showed by hand
      delete state.things; delete state.npcHeard; delete state.npcAsks; delete state.storyRead; delete state.storyAsked; delete state.finale; delete state.ending; delete state.storyAt; delete state.alignment; delete state.penalties; delete state.tried; delete state.autoStory; // what lay on the maps lies there again
      delete state.grants; // what was given to chosen players
      if (typeof PartyLedger !== "undefined") { const kept = PartyLedger.afterReset(state.party); if (kept) state.party = kept; else delete state.party; } // only the DM's session notes stay
      delete state.areaEvents; // the events the DM marked resolved or deferred (content/area-events.json)
      delete state.milestones; // the milestone levels given (engine/milestone-levels.js): a new campaign gives them again
      delete state.guideAt; // the step of the guide each group is on
      delete state.travel; // where each hero is on the village paths, and the DM's marks on its roads
      delete state.goalAuto; // Phase 10: what the goals did by themselves
      if(state.roomLightState)state.roomLightState={};
      if(state.darknessDoorState)state.darknessDoorState={};
      if(state.liftedExitSeals)state.liftedExitSeals={};
      state.teams = {}; state.sent = []; state.fought = {}; // every hero is back in group 1, nobody is in a lair
      state.map = first;
      if (a.heroes === "delete") {
        // the heroes go, and each companion with its hero. The NPC and monster sheets the DM built are kept (healed, off the map).
        state.sheets = state.sheets.filter(sh => sh.role && !companionHero(sh)); state.tokens = [];
        for (const sh of state.sheets) { if (Number.isFinite(sh.hpMax)) sh.hp = sh.hpMax; sh.temp = 0; sh.death = { s: 0, f: 0 }; sh.room = first; sh.rev = (sh.rev || 0) + 1; }
      } else {
        // hand-built NPC and monster sheets are kept and healed too, but their tokens leave the map with the other monsters
        // (a companion goes with its hero instead)
        const built = new Set(state.sheets.filter(sh => sh.role && !companionHero(sh)).map(sh => sh.id));
        state.tokens = state.tokens.filter(t => t.sheetId && !built.has(t.sheetId));
        for (const sh of state.sheets) {
          if (Number.isFinite(sh.hpMax)) sh.hp = sh.hpMax;
          sh.temp = 0; sh.death = { s: 0, f: 0 }; sh.rev = (sh.rev || 0) + 1; if (sh.role) continue;
          moveHero(sh, first);
        }
        state.tokens.forEach(t => { t.conds = []; t.hidden = false; });
      }
      if (typeof seedTokensAgain === "function") seedTokensAgain(); // what the campaign itself puts on its maps stands there again
      state.chat = [];
      broadcast({ type: "chatReset" });
      chat({ sys: true, text: typeof MANIFEST !== "undefined" && MANIFEST && MANIFEST.features && MANIFEST.features.campaignClock === false ? "The campaign starts over, from the beginning." : "🕰 A new night begins. The Grandfather Clock reads 7:00 PM." });
      break;
    }
    // ----- area events (content/area-events.json, engine/area-events.js): DM only, and a player is sent nothing of them -----
    // areaEvent { event, status }: the DM marks an event available, resolved or deferred. state.areaEvents { status: { <event id>:
    // "resolved" | "deferred" } }, there only while an event is marked; saved with the game and forgotten by a campaign reset.
    // areaEventReadAloud { event }: the event's read-aloud text goes to everybody as a chat line, and only by this.
    // areaEventCheck { event, check, sheetId, skill?, adv? }: asks a hero for check number `check` of the event, in the hero's
    // own room, through the encounterRequest action. The request is named by the event's title and nothing else.
    case "areaEvent": case "areaEventReadAloud": case "areaEventCheck": {
      if (!dm) return;
      const hit = AREA_EVENTS && AreaEvents.find(AREA_EVENTS, a.event);
      if (!hit) { reply = { message: "That event is not in the campaign's events." }; break; }
      if (a.type === "areaEventCheck") {
        const sh = state.sheets.find(s => s.id === a.sheetId && !s.role);
        if (!sh || !validMap(sh.room)) { reply = { message: "Choose a hero who is in a room." }; break; }
        let ask; try { ask = AreaEvents.checkRequest(AREA_EVENTS, a, sh, monsterL()); } catch (e) { reply = { message: e.message }; break; }
        return act({ type: "encounterRequest", map: sh.room, sheetId: sh.id, ...ask }, sender);
      }
      if (a.type === "areaEventReadAloud") {
        if (!hit.event.readAloud) { reply = { message: `${hit.event.title} has no read-aloud text of its own.` }; break; }
        chat({ sys: true, text: "🗣 " + hit.event.readAloud });
        if (typeof PartyLedger !== "undefined" && hit.event.type === PartyLedger.GOAL) state.party = PartyLedger.tell(state.party, hit.event.id); // from now on it is among the players' goals
        break;
      }
      const set = AreaEvents.setStatus(state.areaEvents, AREA_EVENTS, a.event, a.status);
      if (!set) { reply = { message: "An event is available, resolved or deferred." }; break; }
      if (!set.changed) { reply = { message: "Nothing changed." }; break; }
      if (Object.keys(set.status).length) state.areaEvents = { status: set.status }; else delete state.areaEvents;
      chat({ sys: true, secret: true, text: `🔒 Event ${a.status}: ${hit.event.title}.` });
      break;
    }
    // ----- the party's list (engine/party-ledger.js act, which checks each request and works out the whole change first) -----
    // The DM: partyLoot { op: "add" | "edit" | "show" | "hide" | "remove", id?, name?, qty?, note?, shown? } · partyCoins { op: "add" |
    // "remove" | "show", coins?, shown?, hidden? } · partySplit { heroes } · partyXp { heroes, xp, split? } · sessionNote { op: "add" |
    // "edit" | "remove", id?, date?, title?, text? } · goalShow { event, shown? }.
    // A player for an own hero, and the DM: partyTake { id, sheetId, qty? } · partyPut { sheetId, index, key, qty? } · partyPurse
    // { sheetId, op: "take" | "put" | "spend", coins }. A player's own hero is one it owns or plays on this screen, as for candy.
    case "partyLoot": case "partyCoins": case "partySplit": case "partyXp": case "sessionNote": case "goalShow": case "partyTake": case "partyPut": case "partyPurse": {
      const r = PartyLedger.act(a, { dm, party: state.party, sheets: state.sheets, events: AREA_EVENTS, id: () => crypto.randomUUID(), ...PARTY_TOOLS,
        mine: sh => sh.owner === who || doorHero(clientsForDoor(a.connection, who) || {}) === sh });
      // nothing was refused: the list and every changed sheet are stored together
      if (r.party) state.party = r.party; else delete state.party;
      for (const sh of r.sheets) state.sheets[state.sheets.findIndex(x => x.id === sh.id)] = sh;
      for (const { text, secret, hero } of r.chat) chat({ sys: true, ...(secret ? { secret: true } : {}), ...(hero ? { hero } : {}), text });
      if (r.message) reply = { message: r.message };
      break;
    }
    // the Library (campaign.json "library"): the DM shows a book to the players, cover and title (show), or only as found but not
    // yet reachable (locate); shares its manuscript note (share) or takes that back (unshare); or takes the book off the shelf
    // (hide). A book already on the shelf is not added twice: the sender is told, and applies the campaign's duplicate rule.
    case "libraryBook": {
      if (!dm) return;
      const book = LIBRARY && LIBRARY.books.find(b => b.id === (typeof a.book === "string" ? a.book.toLowerCase() : ""));
      if (!book) { reply = { message: "That book is not in the campaign's Library." }; break; }
      const found = libraryFound(), at = found.findIndex(e => e.id === book.id), entry = found[at];
      if (a.op === "show" || a.op === "locate") {
        const located = a.op === "locate";
        if (entry && entry.located === located) { reply = { message: `${book.title} is already on the players' shelf${located ? " as located" : ""}. Use the duplicate rule.` }; break; }
        if (entry) { entry.located = located; if (located) entry.text = false; }
        else found.push({ id: book.id, located, text: false, at: Date.now() });
        chat({ sys: true, text: located ? `📖 A book is located: ${book.title}. It cannot be reached yet.` : `📖 A book is found: ${book.title}.` });
      } else if (a.op === "share" || a.op === "unshare") {
        if (!entry) { reply = { message: `Show ${book.title} to the players first.` }; break; }
        if (a.op === "share" && entry.located) { reply = { message: `${book.title} is only located: the players cannot read it until it is recovered.` }; break; }
        if (a.op === "share" && !book.manuscript) { reply = { message: `${book.title} has no manuscript note to share.` }; break; }
        entry.text = a.op === "share";
        if (entry.text) chat({ sys: true, text: `📖 The text of ${book.title} can be read under Found books.` });
      } else if (a.op === "hide") {
        if (!entry) return;
        found.splice(at, 1);
      } else return;
      if (found.length) state.library = { found }; else delete state.library;
      break;
    }
    // showContent { url, shown? }: the DM shows the players a handout (a note campaign.json lists under "extraNotes" with reveal
    // "dm" and whose front matter says visibility: player-open) or a picture the campaign keeps for the DM
    // (content/dm-only-pictures.json), or with shown false takes it back. From then on a player's screen may load it and lists
    // it under Handouts. Anything else is refused with a message: a note is never opened to players by this alone.
    // grant { kind: "book" | "handout" | "picture" | "item", ref, to: "all" | [sheetIds] }: gives or shows it to those players.
    // A thing goes through the party's list to each hero (engine/party-ledger.js). grantTake { id } takes the others back.
    case "grant": {
      if (!dm) return;
      const party = state.sheets.filter(s => !s.role), everyone = a.to === "all";
      const heroes = everyone ? party : Array.isArray(a.to) ? [...new Set(a.to)].map(id => party.find(s => s.id === id)) : [];
      if (heroes.includes(undefined) || (!everyone && !heroes.length) || (a.kind === "item" && !heroes.length)) { reply = { message: "Choose who gets it." }; break; }
      // show: it opens on those screens and they close it; nobody is given anything
      if (a.show === true) {
        const kind = a.kind === "item" ? "card" : a.kind, ref = typeof a.ref === "string" ? a.ref.slice(0, 600) : "";
        const files = ref && (GRANT_KINDS.has(a.kind) || kind === "card") ? grantFiles({ kind, ref }) : null;
        if (!files) { reply = { message: "That cannot be shown." }; break; }
        const list = grantsList().filter(g => !(g.peek && g.kind === kind && g.ref === ref));
        const targets = everyone ? ["*"] : heroes.map(s => s.id);
        if (list.length + targets.length > 300) { reply = { message: "Too much has been given out. Take some back first." }; break; }
        state.grants = [...list, ...targets.map(sheetId => ({ id: crypto.randomUUID(), token: crypto.randomBytes(24).toString("hex"), sheetId, kind, ref, name: files.name, at: Date.now(), peek: true }))];
        chat({ sys: true, secret: true, text: `🔒 ${files.name} shown to ${everyone ? "all players" : heroes.map(s => s.name).join(", ")}.` });
        break;
      }
      if (a.kind === "item") {
        const tool = (action, p) => PartyLedger.act(action, { dm, party: p, sheets: state.sheets, events: AREA_EVENTS, id: () => crypto.randomUUID(), ...PARTY_TOOLS });
        for (const sh of heroes) {
          const added = tool({ type: "partyLoot", op: "add", name: a.ref, qty: 1 }, state.party);
          const given = tool({ type: "partyTake", id: added.party.items[added.party.items.length - 1].id, sheetId: sh.id }, added.party);
          if (given.party) state.party = given.party; else delete state.party;
          for (const next of given.sheets) state.sheets = state.sheets.map(s => s.id === next.id ? next : s);
          for (const { text, hero } of given.chat) chat({ sys: true, ...(hero ? { hero } : { secret: true }), text });
        }
        break;
      }
      const ref = typeof a.ref === "string" ? a.ref : "", files = GRANT_KINDS.has(a.kind) ? grantFiles({ kind: a.kind, ref }) : null;
      if (!files) { reply = { message: "Only a Library book, a campaign picture, or a handout the campaign lists for its players can be given this way." }; break; }
      const list = grantsList(), targets = (everyone ? ["*"] : heroes.map(s => s.id)).filter(id => !list.some(g => !g.peek && g.sheetId === id && g.kind === a.kind && g.ref === ref));
      if (!targets.length) { reply = { message: "They already have it." }; break; }
      if (list.length + targets.length > 300) { reply = { message: "Too much has been given out. Take some back first." }; break; }
      state.grants = [...list, ...targets.map(sheetId => ({ id: crypto.randomUUID(), token: crypto.randomBytes(24).toString("hex"), sheetId, kind: a.kind, ref, name: files.name, at: Date.now() }))];
      chat({ sys: true, secret: true, text: `🔒 ${files.name} for ${everyone ? "all players" : heroes.map(s => s.name).join(", ")}.` });
      break;
    }
    case "grantTake": {
      if (!dm) return;
      const list = grantsList().filter(g => g.id !== a.id), taken = grantsList().find(g => g.id === a.id);
      // a thing taken from a map lies there again once the DM takes it back
      if (taken && typeof thingList === "function") for (const t of thingList()) if (t.holder === taken.sheetId && t.kind === taken.kind && t.ref === taken.ref) thingSet(t.id, { holder: undefined });
      if (list.length) state.grants = list; else delete state.grants;
      break;
    }
    case "showContent": {
      if (!dm) return;
      const rel = typeof a.url === "string" && a.url.length <= 600 ? Authorization.contentPath(a.url) : null, list = shownContent();
      const at = rel ? list.findIndex(e => Authorization.contentPath(e.url) === rel) : -1;
      if (a.shown === false) {
        if (at < 0) return;
        list.splice(at, 1);
      } else {
        if (at >= 0) { reply = { message: "The players already have it." }; break; }
        const entry = handoutEntry(a.url);
        if (!entry) { reply = { message: "Only a handout the campaign lists for its players, or a picture it keeps for the DM, can be shown this way." }; break; }
        if (list.length >= 200) { reply = { message: "At most 200 handouts and pictures can be shown. Take one back first." }; break; }
        list.push(entry);
        chat({ sys: true, text: entry.kind === "note" ? `📜 A handout for the players: ${entry.name}. It is under Handouts.` : `🖼 A picture for the players: ${entry.name}. It is under Handouts.` });
      }
      if (list.length) state.shownContent = list; else delete state.shownContent;
      if (typeof broadcastCatalog === "function") broadcastCatalog(); // a shown handout joins the players' notes
      break;
    }
    // the DM has the heroes forget what they explored: on one map, for one hero, or (neither named) everywhere
    case "forgetExploration": {
      if (!dm || typeof forgetExplored !== "function") return;
      if (a.map !== undefined && !validMap(a.map)) return;
      if (a.heroId !== undefined && !state.sheets.some(s => s.id === a.heroId && !s.role && typeof s.id === "string")) return;
      forgetExplored(a.map, a.heroId);
      break;
    }
    // the DM reveals or hides an area of a map by hand (engine/reveal-areas.js): one more patch, one taken out by its place
    // in the list, or all of the map's cleared. What the module refuses (a 201st patch, a rectangle outside the picture) is
    // told to the sender.
    case "revealAreaAdd": case "revealAreaRemove": case "revealAreasClear": {
      if (!dm || !validMap(a.map)) return;
      const list = state.revealAreas[a.map] || [];
      const next = a.type === "revealAreaAdd" ? RevealAreas.add(list, a.patch) : a.type === "revealAreaRemove" ? RevealAreas.remove(list, a.index) : RevealAreas.clear(list);
      if (next.length) state.revealAreas[a.map] = next; else delete state.revealAreas[a.map];
      exploredAt.clear(); // whoever stands on the map is recorded again: a hidden area that is shown again is seen from now on
      break;
    }
    case "campaign": {
      if (!dm) return; const c = state.campaign;
      if ("round" in a) { const r = num(a.round, 0, 10, c.round); if (r !== c.round) { c.lockL = null; if (r > c.round) { state.expedition = null; state.sent = []; state.fought = {}; clearEmptyLairs(); } } c.round = r; }
      if (a.reset) { c.round = 0; c.lockL = null; state.expedition = null; state.sent = []; state.fought = {}; state.encounterRolls = []; chat({ sys: true, secret: true, text: "🔒 Clock reset to 7:00 PM (expedition round 1 of 10)." }); }
      if ("lock" in a) c.lockL = a.lock ? partyL() : null;
      if ("trust" in a && !(typeof CampaignLedger !== "undefined" && CampaignLedger.summoned(c))) c.trust = num(a.trust, -10, 10, c.trust); // trust is frozen at the summoning
      if (Array.isArray(a.essences) && !Array.isArray(c.essenceLedger)) { // once the ledger keeps the Essences, the list follows it // milestones are never revoked: essenceHigh keeps the most unique Essences bottled at once (campaignReset starts a new campaign object)
        const was = (c.essences || []).length; c.essences = [...new Set(a.essences.map(e => clean(e, 40)))].slice(0, 20);
        c.essenceHigh = Math.min(5, Math.max(Number(c.essenceHigh) || 0, was, c.essences.length));
      }
      if (Array.isArray(a.clues)) c.clues = [0, 1, 2, 3, 4].map(i => !!a.clues[i]);
      if ("milestoneAuto" in a) { if (!state.milestones) milestoneRun(); /* an old save: what was reached before is written down first */ state.milestones = require("./engine/milestone-levels.js").clean({ ...(state.milestones || {}), auto: a.milestoneAuto === true }); } // milestone levels given by themselves with a DM at the table
      // c.round counts the rounds that are over; the round now beginning is the next one (client/expedition.js roundLabel)
      if (a.announce) chat({ sys: true, text: `🕰 The Grandfather Clock strikes. ${require("./client/expedition.js").roundLabel(c.round)}.` });
      break;
    }
    // ----- the campaign ledger (engine/campaign-ledger.js): Essences, candy, death and revival, the Fifth Toll, the endings -----
    // essenceAdd { essence: type, status: "bottled"|"absorbed", holder? } · essenceChange { id, status?, holder? }
    case "essenceAdd": case "essenceChange": {
      if (!dm) return;
      const c = state.campaign, high = Number(c.essenceHigh) || 0, heroes = ledgerHeroes(), name = id => (state.sheets.find(sh => sh.id === id) || {}).name || "the party";
      if (a.type === "essenceAdd") {
        const e = CampaignLedger.addEssence(c, { type: a.essence, status: a.status, holder: a.holder ?? null }, { id: crypto.randomUUID(), at: Date.now(), types: essenceTypes(), heroes });
        chat({ sys: true, secret: true, text: `🔒 ${e.type}: ${e.status === "absorbed" ? "absorbed by " + name(e.holder) : "bottled" + (e.holder ? ", carried by " + name(e.holder) : "")}.` });
      } else {
        const e = CampaignLedger.changeEssence(c, a.id, { ...("status" in a ? { status: a.status } : {}), ...("holder" in a ? { holder: a.holder ?? null } : {}) }, { heroes });
        chat({ sys: true, secret: true, text: `🔒 ${e.type}: ${e.status === "bottled" ? "now carried by " + name(e.holder) : e.status}.` });
      }
      if ((Number(c.essenceHigh) || 0) > high) chat({ sys: true, secret: true, text: `🔒 New highest count of unique bottled Essences: ${c.essenceHigh}. Reveal clue ${c.essenceHigh} and award the milestone level.` });
      break;
    }
    // candy { heroId, source?, d4?, d20?, d6? }: one Trick-or-Treat roll on the campaign's table (content/candy.json). Dice the
    // DM does not give are rolled here; source "discovery" (the hidden opening reward) has no d4 and is always a Treat.
    case "candy": {
      if (!dm) return;
      let table = null; try { table = JSON.parse(read("content/candy.json") || "null"); } catch {}
      if (!table || table.version !== 1) throw Error("This campaign has no candy table.");
      const discovery = a.source === "discovery", given = v => v === undefined || v === null || v === "" ? null : Number(v);
      const d4 = discovery ? null : given(a.d4) ?? d(4), d20 = given(a.d20) ?? d(20), d6 = given(a.d6) ?? d(6);
      const r = CampaignLedger.candyRoll(state.campaign, { heroId: a.heroId, d4, d20, d6, source: discovery ? "discovery" : a.source }, { id: crypto.randomUUID(), at: Date.now(), heroes: ledgerHeroes(), table });
      const sh = state.sheets.find(x => x.id === r.heroId);
      chat({ sys: true, text: `🍬 ${sh.name}: ${r.d4 ? "d4 " + r.d4 + ", " : ""}d20 ${r.d20}${r.d6 ? ", d6 " + r.d6 : ""} → ${r.name}${r.kind === "trick" ? " (held: crush it to curse the monsters of later encounters)" : r.restore ? " (held: feed it to a hero at 0 hit points)" : " (held: eat it, or hand it to a hero within 5 ft)"}.` });
      break;
    }
    // ----- held candy (engine/campaign-ledger.js useCandy, giveCandy, feedRestoration). A player acts only for its own hero
    // (the one it owns or plays on this screen); the DM for anyone. In a fight the hero's room has a running tracker.
    // candyUse { heroId, id }: crush a Trick (bonus action in combat, free outside it) or eat a Treat (the same)
    // candyGive { heroId, id, to }: hand a held candy to a hero within 5 ft (free object interaction)
    // candyFeed { heroId, id, to }: Candy of Restoration fed to a hero at 0 hit points within 5 ft (an action in combat)
    // essenceUse { heroId, id }: a hero uses a bottled Essence it carries (or one nobody carries). The Essence goes into the
    // hero, who has its power from then on; the bottle is consumed and no longer counts as bottled.
    case "essenceUse": {
      const sh = state.sheets.find(x => x.id === a.heroId && !x.role);
      if (!sh) throw Error("Pick one of the heroes.");
      if (!dm && sh.owner !== who && doorHero(clientsForDoor(a.connection, who) || {}) !== sh) throw refusal(403, "NOT_YOUR_CHARACTER", "You can only use your own hero's Essence.");
      if (!dm && Number.isFinite(sh.hpMax) && Number(sh.hp) <= 0) throw Error(`${sh.name} is at 0 hit points and cannot act.`);
      const e = CampaignLedger.absorbBottle(state.campaign, a.id, { heroId: sh.id }, { heroes: ledgerHeroes() });
      chat({ sys: true, text: `🌫 ${sh.name} uses the bottled ${e.type}: it sinks into ${sh.name}, and the bottle is gone.` });
      break;
    }
    // essenceLearn { heroId, spell? }: the spell an absorbed Essence lets its hero learn (a power with a "learn" button,
    // engine/essence-powers.js). Without spell: answers the spells to choose from and changes nothing. With one: it is added to
    // the hero as "Add from the rulebooks" adds a spell, once; it leaves the hero again when the power fades.
    case "essenceLearn": {
      const sh = state.sheets.find(x => x.id === a.heroId && !x.role);
      if (!sh) throw Error("Pick one of the heroes.");
      if (!dm && sh.owner !== who && doorHero(clientsForDoor(a.connection, who) || {}) !== sh) throw refusal(403, "NOT_YOUR_CHARACTER", "You can only choose for your own hero.");
      const can = essenceLearnable(sh);
      if (a.spell === undefined || a.spell === null || a.spell === "") return { options: can.list };
      if (!can.of) throw Error(`${sh.name} has no spell to learn from an Essence.`);
      const pick = can.list.find(s => s.id === a.spell);
      if (!pick) throw Error("That spell cannot be learned this way. Choose one from the list.");
      const HeroAdd = require("./engine/hero-add.js");
      // a hero with no casting class casts it with the best of its Intelligence, Wisdom and Charisma
      const best = ["int", "wis", "cha"].reduce((a, k) => (Number((sh.abil || {})[k] ?? 10) > Number((sh.abil || {})[a] ?? 10) ? k : a), "int");
      const learned = HeroAdd.add({ ...sh, spellAbil: best }, deriveCatalogs(), { ref: "spell:" + pick.id }).sheet;
      if (sh.spellAbil === undefined) delete learned.spellAbil; else learned.spellAbil = sh.spellAbil;
      growSheet(sh, learned);
      (state.essenceGrants = state.essenceGrants || {})[sh.id] = [...(state.essenceGrants[sh.id] || []), { type: can.of.type, kind: "spell", name: pick.name, key: "spell:" + pick.id }];
      chat({ sys: true, text: `✨ ${sh.name} learns ${pick.name} from the ${can.of.type}.` });
      reply = { message: `${pick.name} was added: see Spells on the sheet.`, done: true };
      break;
    }
    // lore boosts (engine/lore-play.js): study a book in hand, make a choice that waits, make a book ready; loreSet is the DM's
    case "loreStudy": case "loreChoose": case "loreReady": case "loreSet": { reply = LorePlay.act(a, { dm, who }); break; }
    case "candyUse": case "candyGive": case "candyFeed": {
      const sh = state.sheets.find(x => x.id === a.heroId && !x.role);
      if (!sh) throw Error("Pick one of the heroes.");
      if (!dm && sh.owner !== who && doorHero(clientsForDoor(a.connection, who) || {}) !== sh) throw refusal(403, "NOT_YOUR_CHARACTER", "You can only use or give your own hero's candy.");
      if (!dm && Number.isFinite(sh.hpMax) && Number(sh.hp) <= 0) throw Error(`${sh.name} is at 0 hit points and cannot act.`);
      const heroes = ledgerHeroes(), at = Date.now(), c = state.campaign, inFight = !!state.init[sh.room || state.map];
      const other = a.type === "candyUse" ? null : state.sheets.find(x => x.id === a.to && !x.role);
      if (a.type !== "candyUse" && !other) throw Error(a.type === "candyFeed" ? "Pick the downed hero." : "Pick the hero who takes it.");
      if (other && !dm && withinFive(sheetToken(sh), sheetToken(other)) === false) throw Error(`${other.name} is not within 5 feet of ${sh.name}.`);
      if (a.type === "candyUse") {
        const r = CampaignLedger.useCandy(c, a.id, { heroId: sh.id }, { at, heroes });
        chat({ sys: true, text: r.kind === "trick"
          ? `🎃 ${sh.name} crushes ${r.name}${inFight ? " (bonus action)" : ""}: enchanted dust sinks into the mansion. ${inFight ? "It curses the monsters of later encounters, not this one." : "It curses the monsters of every later encounter."}`
          : `🍬 ${sh.name} eats ${r.name}${inFight ? " (bonus action)" : ""}${require("./client/card-reveal.js").effect(r) ? ": " + require("./client/card-reveal.js").effect(r) : ""}.` });
      } else if (a.type === "candyGive") {
        const r = CampaignLedger.giveCandy(c, a.id, { heroId: sh.id, to: other.id }, { heroes, dm });
        chat({ sys: true, text: `🍬 ${sh.name} gives ${r.name} to ${other.name}.` });
      } else {
        if (!(Number.isFinite(other.hpMax) && Number(other.hp) <= 0)) throw Error(`${other.name} is not at 0 hit points: Candy of Restoration works only on a downed hero.`);
        const r = CampaignLedger.feedRestoration(c, a.id, { heroId: sh.id, to: other.id }, { at, heroes });
        other.hp = other.hpMax; other.death = { s: 0, f: 0 }; other.rev = (other.rev || 0) + 1;
        chat({ sys: true, text: `✨ ${sh.name} feeds ${r.name} to ${other.name}${inFight ? " (action)" : ""}: ${other.name} is back to full hit points.` });
      }
      break;
    }
    // heroFell { heroId }: the DM confirms a hero's death · heroRevive { heroId, bottleId? }: brought back, at half hit points
    case "heroFell": {
      if (!dm) return;
      const lost = CampaignLedger.fall(state.campaign, a.heroId, { at: Date.now(), heroes: ledgerHeroes(), id: crypto.randomUUID() });
      const sh = state.sheets.find(x => x.id === a.heroId);
      chat({ sys: true, secret: true, text: `🔒 ${sh.name} is dead: ${lost.candy} eaten ${lost.candy === 1 ? "Treat" : "Treats"} and ${lost.powers.length ? "the absorbed " + lost.powers.join(", ") : "no absorbed power"} lost. Bottles stay with the party; hand on the ones ${sh.name} carried${lost.held ? `, and the ${lost.held} held ${lost.held === 1 ? "candy" : "candies"} (Give in the tracker)` : ""}.` });
      break;
    }
    case "heroRevive": {
      if (!dm) return;
      const { bottle } = CampaignLedger.revive(state.campaign, a.heroId, { bottleId: a.bottleId ?? null });
      const sh = state.sheets.find(x => x.id === a.heroId);
      if (sh && Number.isFinite(sh.hpMax)) { sh.hp = Math.max(1, Math.floor(sh.hpMax / 2)); sh.death = { s: 0, f: 0 }; sh.rev = (sh.rev || 0) + 1; }
      chat({ sys: true, text: `✨ ${sh ? sh.name : "A hero"} returns to life.` });
      if (bottle) chat({ sys: true, secret: true, text: `🔒 ${bottle.type} bottle sacrificed. Unique bottled types now ${state.campaign.essences.length}.` });
      break;
    }
    // fifthToll { types? }: the summoning. Five distinct bottled types (the party's choice when there are more), no fight running.
    case "fifthToll": {
      if (!dm) return;
      if (Object.values(state.init || {}).some(it => it && it.order && it.order.length)) throw Error("End the fight first.");
      const c = state.campaign, level = monsterL(), hall = summoningRoom();
      const finale = CampaignLedger.toll(c, { types: a.types }, { at: Date.now(), level });
      c.lockL = c.lockL ?? level; state.expedition = null; state.sent = []; state.fought = {};
      for (const sh of state.sheets.filter(sh => !sh.role)) moveHero(sh, hall);
      state.map = hall;
      const villain = catalog().monsters.find(m => m.villain);
      if (villain && !state.tokens.some(t => t.kind === "villain" && t.map === hall)) placeVillain(villain, hall, who, c.lockL);
      chat({ sys: true, text: "🔔 The Fifth Toll. The Grandfather Clock strikes midnight." });
      chat({ sys: true, text: `⏳ ${CampaignLedger.DAWN} final rounds until dawn at 6:00 AM: each completed round costs the mansion 30 minutes. Defeat the villain before dawn.` });
      chat({ sys: true, secret: true, text: `🔒 Summoned with ${finale.types.join(", ")} (monster level L ${c.lockL}, trust ${finale.trust} frozen). Reveal the villain when you are ready, then call for initiative.` });
      break;
    }
    // campaignEnd { outcome: "victory"|"midnight"|"defeat" }: the DM confirms how the night ends
    // dawnStep { by: 1 | -1 }: the DM moves the dawn countdown by one final round (a fight run without the tracker, a correction)
    case "dawnStep": {
      if (!dm) return;
      // always a step (a missing or odd by is null, never the tracker's undefined), so the ledger refuses before anything
      // changes: no toll yet, the night over, or a step that is not one round either way
      const step = a.by === 1 || a.by === -1 ? a.by : null;
      const r = CampaignLedger.dawnAdvance(state.campaign, { step, villainDown: villainDown(), at: Date.now() });
      chat({ sys: true, secret: true, text: `🔒 Dawn countdown ${a.by > 0 ? "moved on" : "moved back"} by hand: ${r.done} of ${CampaignLedger.DAWN} final rounds completed (${CampaignLedger.dawnTime(r.done)}).` });
      dawnTold(r);
      break;
    }
    // counterplay { map, step, on }: tick a step of the room's counterplay for this visit · counterplayReset { map }: start it over
    case "counterplay": case "counterplayReset": {
      if (!dm) return;
      const room = catalog().maps.find(m => m.url === a.map), def = room && counterplayDefs()[room.name];
      if (!def) throw Error("This room has no counterplay to track.");
      const ctx = counterplayCtx(room), was = (state.counterplay || {})[room.name];
      (state.counterplay = state.counterplay || {})[room.name] = a.type === "counterplayReset" ? { visit: ctx.visit, steps: {} } : LairCounterplay.set(def, was, String(a.step || ""), !!a.on, ctx);
      const before = was ? LairCounterplay.view(def, was, ctx).complete : false, now = LairCounterplay.view(def, state.counterplay[room.name], ctx);
      if (now.complete && !before) chat({ sys: true, secret: true, text: `🔒 ${room.name}: ${now.title} complete.${now.done ? " " + now.done : ""}` });
      break;
    }
    case "campaignEnd": {
      if (!dm) return;
      const c = state.campaign, heroes = ledgerHeroes();
      CampaignLedger.finish(c, a.outcome, { at: Date.now(), villainDown: state.tokens.some(t => t.kind === "villain" && t.hpMax && t.hp <= 0), allFallen: heroes.length > 0 && heroes.every(id => c.fallen && c.fallen[id]) });
      chat({ sys: true, text: { victory: "🌅 The shadow breaks apart. Dawn comes to the mansion.", midnight: "🕛 The twelfth chime falls silent. The altar stays empty.", defeat: "🕯 The last light in the hall fades. The clock begins to tick again." }[a.outcome] });
      break;
    }
    case "progress": {
      if (!dm || !validMap(a.map)) return;
      const p = state.progress[a.map] = state.progress[a.map] || {};
      p[clean(a.key, 80)] = !!a.done; break;
    }

    // ----- custom rules-catalog entries: what people add to the option lists (weapons, armor, items, spells, feats...) -----
    // customAdd { entry: { kind, name, text, ...fields } } · customEdit { id, entry } · customRemove { id }
    // Who may do what is decided in RulesCatalog.mayChangeCustom; a refusal or a bad entry is an error the sender is shown.
    case "customAdd": case "customEdit": case "customRemove": {
      const list = state.customContent, actor = { who, dm };
      const e = a.type === "customAdd" ? RulesCatalog.customAdd(list, a.entry, actor)
        : a.type === "customEdit" ? RulesCatalog.customEdit(list, a.id, a.entry, actor) : RulesCatalog.customRemove(list, a.id, actor);
      rulesCache.cat = null;
      broadcast({ type: "rulesCatalog", kind: e.kind }); // open screens fetch that kind's list again; no entry details are sent here
      break;
    }
    // ----- active effects (DM): put on, take off, and the events that end them (engine/effects.js; see effectApply) -----
    // effectApply { tokenId, effect, sourceId?, instanceId?, secret? }: the answer says what happened, in words
    case "effectApply": {
      const t = state.tokens.find(t => t.id === a.tokenId);
      if (!t) throw Error("That token is no longer on the map.");
      reply = { message: effectApply(t, a) }; break;
    }
    // effectRemove { instanceId }: the DM takes an effect off
    case "effectRemove": {
      const e = state.effects && state.effects.ledger.effects.find(e => e.instanceId === a.instanceId);
      if (!e) { reply = { message: "That effect has already ended." }; break; }
      effectDrop([e], "the DM took it off"); break;
    }
    // effectEvent { tokenId, event }: a short rest, a long rest, death or the end of a fight for one token, as the DM rules it
    case "effectEvent": {
      const t = state.tokens.find(t => t.id === a.tokenId);
      if (!t) throw Error("That token is no longer on the map.");
      if (!["short-rest", "long-rest", "death", "encounter-end"].includes(a.event)) throw Error("The event is one of short-rest, long-rest, death or encounter-end.");
      const { ended: n, regained: back } = effectEventCounts(a.event, [effectTarget(t)], EFFECT_EVENT_WORDS[a.event]);
      if (a.event === "death" && typeof concentrationEnd === "function") concentrationEnd(effectTarget(t), "it died"); // the DM rules it dead
      const said = [n ? `${n} ${n === 1 ? "effect" : "effects"} on ${t.name} ended.` : "", back ? `${back} ${back === 1 ? "effect" : "effects"} on ${t.name} regained ${back === 1 ? "its" : "their"} uses.` : ""].filter(Boolean).join(" ");
      reply = { message: said || `No effect on ${t.name} ends on ${EFFECT_EVENT_WORDS[a.event]}.` }; break;
    }
    // effectSecret { instanceId, secret }: the DM marks an active effect secret (DM only) or public
    case "effectSecret": {
      if (typeof a.secret !== "boolean") throw Error("secret is true or false.");
      const e = state.effects && state.effects.ledger.effects.find(e => e.instanceId === a.instanceId);
      if (!e) { reply = { message: "That effect has already ended." }; break; }
      reply = { message: effectMark(e, a.secret) ? `${effectName(e)} is now ${a.secret ? "secret: only the DM is told of it" : "public: players who can see the token see its name"}.` : `${effectName(e)} was already ${a.secret ? "secret" : "public"}.` }; break;
    }
    // effectUse { instanceId, useId }: one use of a limited-use effect, by the DM or the player of the hero or companion it is
    // on (effectSpend). A bonus die is rolled on its own (added after the d20 was seen); any other use is said. A repeated
    // useId spends nothing.
    case "effectUse": {
      const late = a.rollId == null || a.rollId === "" ? null : String(a.rollId);
      let rec = null;
      const use = effectSpend(a.instanceId, a.useId, { dm, who, roll: null, check: e => {
        const die = e.definition.operations.some(o => o.kind === "bonus-die");
        if (die && !late) throw Error(`${effectName(e)} is a bonus die: add it on the roll itself (useEffect) or to a roll just made (rollId, or "latest").`);
        if (late && !die) throw Error(`${effectName(e)} has no bonus die to add to a roll.`);
        if (late) rec = effectLateRoll(e, late);
      } });
      if (use.status === "duplicate") { reply = { message: "That use was already spent: nothing changed." }; break; }
      const e = use.e, t = effectToken(e.targetId), name = effectName(e), on = t ? t.name : (e.note && e.note.target) || "A token";
      if (rec) {
        // the die goes on that roll: a line of its own with the new total, said where the roll was; the natural d20 is unchanged
        const die = effectsEngine().bonusDie(e, rec.kind), r = roll("1" + die), was = rec.total;
        rec.total += r.total; rec.added.add(e.instanceId);
        chat({ who, roll: r, label: `${rec.label} + ${name}`, why: `${was} + ${r.total} (${die}) = ${rec.total}${rec.nat != null ? "; the natural d20 stays " + rec.nat : ""}`, rollOf: rec.rollId, secret: rec.secret, ...rec.channel });
        reply = { message: `${name}: +${r.total} on the ${die}, the roll is now ${rec.total} (${effectUses(e).words}).` };
      } else {
        const gives = e.definition.operations.filter(o => o.kind === "grant").map(o => o.category + " " + o.id).join(", ");
        effectSay(e, `${on} uses ${name}${gives ? ": " + gives : ""}.`);
        reply = { message: `${name} used (${effectUses(e).words}).` };
      }
      effectSpentOut(use); break;
    }
    // ----- concentration (DM): see concentrationBegin -----
    // concentrationStart { tokenId, name, concentrationId?, visibility? }: the creature starts concentrating on a spell
    case "concentrationStart": {
      const t = state.tokens.find(t => t.id === a.tokenId); if (!t) throw Error("That token is no longer on the map.");
      const k = effectTarget(t); if (!EFFECT_ID.test(k)) throw Error(`${t.name} cannot concentrate here: its id is not one the effects ledger can keep.`);
      const id = a.concentrationId == null || a.concentrationId === "" ? "conc-" + crypto.randomUUID() : a.concentrationId;
      if (typeof id !== "string" || !EFFECT_ID.test(id)) throw Error("A concentration id is 1 to 120 letters, digits, '.', '_', ':' or '-'.");
      const visibility = a.visibility == null ? "indicator" : a.visibility;
      if (!concentrationEngine().VISIBILITY.includes(visibility)) throw Error("visibility is secret, indicator or named.");
      const name = typeof a.name === "string" ? a.name.replace(/[\u0000-\u001f\u007f<>]/g, "").trim() : "";
      if (!name || name.length > 60) throw Error("Name the spell: 1 to 60 characters.");
      // a creature that is dead, at 0 hit points or incapacitated cannot start concentrating (a repeated request is answered below)
      const cannot = !concentrationTable().seen.includes(id) && concentrationBroken(k); if (cannot) throw Error(`${t.name} cannot concentrate: ${cannot}.`);
      if (!concentrationBegin({ id, creature: k, name, visibility, since: Date.now(), source: String(t.name || "").replace(/[<>]/g, "").trim().slice(0, 60) || "a creature" }))
        reply = { message: `That concentration (${id}) was already started: nothing changed.` };
      else reply = { message: `${t.name} is concentrating on ${name}.`, concentrationId: id };
      break;
    }
    // concentrationEnd { tokenId }: the DM ends a creature's concentration
    case "concentrationEnd": {
      const t = state.tokens.find(t => t.id === a.tokenId); if (!t) throw Error("That token is no longer on the map.");
      const rec = concentrationEnd(effectTarget(t), "the DM ended it");
      reply = { message: rec ? `${t.name} is no longer concentrating on ${rec.name}.` : `${t.name} is not concentrating.` }; break;
    }
    // concentrationSave { tokenId, saveId?, passed? | bonus? }: the DM answers a concentration save (the oldest one without
    // saveId): passed as rolled at the table, or rolled here with the Constitution save bonus typed, under the token's
    // conditions and effects
    case "concentrationSave": {
      const t = state.tokens.find(t => t.id === a.tokenId); if (!t) throw Error("That token is no longer on the map.");
      const rec = concentrationTable().by[effectTarget(t)];
      if (!rec) { reply = { message: `${t.name} is not concentrating.` }; break; }
      const sv = a.saveId == null ? rec.saves[0] : rec.saves.find(x => x.id === a.saveId);
      if (!sv) { reply = { message: "That save has already been answered." }; break; }
      let passed, detail;
      if (typeof a.passed === "boolean") { passed = a.passed; detail = "as the DM recorded it"; }
      else {
        const bonus = a.bonus == null ? 0 : Number(a.bonus);
        if (!Number.isInteger(bonus) || bonus < -20 || bonus > 30) throw Error("The Constitution save bonus is a whole number from -20 to 30.");
        const rules = conditionRoll("save", "con", t, null, null), r = roll(withBonus("1d20" + effectSign(bonus), rules.bonus), rules.mode);
        if (rules.autoFail) r.autoFail = rules.autoFail;
        passed = !rules.autoFail && r.total >= sv.dc; detail = "rolled " + r.total;
        chat({ who, roll: r, label: `${t.name}: Constitution save (concentration on ${rec.name}, DC ${sv.dc})`, ...(rules.why ? { why: rules.why } : {}), secret: true });
      }
      if (sv.request) { const q = state.encounterRolls.find(x => x.id === sv.request); if (q && q.status === "pending") q.status = "cancelled"; }
      const out = concentrationSaved(rec.id, sv.id, passed, detail);
      reply = { message: out === "held" ? `${t.name} keeps concentrating on ${rec.name}.` : out === "ended" ? `${t.name} loses concentration on ${rec.name}.` : "That save has already been answered." }; break;
    }
    // concentrationShow { tokenId, visibility }: who is told of a creature's concentration (secret, indicator, named)
    case "concentrationShow": {
      const t = state.tokens.find(t => t.id === a.tokenId); if (!t) throw Error("That token is no longer on the map.");
      if (!concentrationEngine().VISIBILITY.includes(a.visibility)) throw Error("visibility is secret, indicator or named.");
      const fx = state.effects, k = effectTarget(t), rec = fx && fx.concentration && fx.concentration.by[k];
      if (!rec) { reply = { message: `${t.name} is not concentrating.` }; break; }
      if (rec.visibility === a.visibility) { reply = { message: "Nothing changed." }; break; }
      fx.concentration = { ...fx.concentration, by: { ...fx.concentration.by, [k]: { ...rec, visibility: a.visibility } } };
      if (a.visibility === "secret" && Array.isArray(t.conds)) t.conds = t.conds.filter(c => c !== "concentrating");
      else if (rec.visibility === "secret" || a.visibility === "named") { const now = fx.concentration.by[k]; concentrationSay(now, `${t.name} is concentrating on ${now.name}.`, `${t.name} is concentrating.`); }
      reply = { message: { secret: `${t.name}'s concentration is now secret: only the DM is told of it.`, indicator: `Players who can see ${t.name} see that it concentrates; only its own player sees on what.`, named: `Players who can see ${t.name} see that it concentrates on ${rec.name}.` }[a.visibility] }; break;
    }
    default: throw refusal(400, "UNKNOWN_ACTION", "That is not an action this table knows."); // nothing has changed yet
  }
  if (priorRooms) {
    const occupied = new Set(state.sheets.filter(sh => !sh.role).map(sh => sh.room));
    for (const room of catalog().maps) {
      const visit = state.visits[room.name];
      if (visit && priorRooms.has(room.url) && !occupied.has(room.url)) visit.open = false;
    }
  }
  trackRound();
  if (typeof effectsTick === "function") effectsTick();
  if (typeof storyDoors === "function" && typeof CONTENT !== "undefined") storyDoors();
  if (typeof fightWatch === "function" && state.init) fightWatch();
  if (typeof sneakWatch === "function" && state.init) sneakWatch(); // who went out of sight, and who is asked to roll
  if (typeof flyingFalls === "function") flyingFalls(); // Phase 16E: a flyer that lost its speed falls
  if (typeof essenceSheetSync === "function") essenceSheetSync(); // what an absorbed Essence writes on its hero's sheet follows the ledger
  save(); broadcastState();
  return reply;
}
// The actions only the DM may take. From any other screen they are refused (403 DM_REQUIRED) before anything is looked at.
const DM_ACTIONS = new Set(["heroRemove", "grant", "grantTake", "map", "room", "team", "teamRoom", "travel", "autoTravel", "guide", "teamsImport", "pinAdd", "pinUpdate", "pinMove", "pinRemove",
  "drawingAdd", "drawingUpdate", "drawingMove", "drawingRemove", "drawingsClear", "monsterCombatRoll", "monsterCombatResolve",
  "encounterRequest", "encounterCancel", "fallResolve", "tokenLevel", "encounterHP", "grid", "gridStyle", "kick", "levelUp", "expedition", "embark",
  "lairGroupOpen", "encounter", "initRoll", "initAsk", "initFill", "initAdd", "initSet", "initRemove", "initNext", "initPrev",
  "initEnd", "removeDefeated", "campaignReset", "forgetExploration", "revealAreaAdd", "revealAreaRemove", "revealAreasClear",
  "campaign", "progress", "dawnStep", "counterplay", "counterplayReset", "effectApply", "effectRemove", "effectEvent", "effectSecret", "concentrationStart", "concentrationEnd", "concentrationSave", "concentrationShow", "libraryBook", "showContent", "thingAdd", "thingUpdate", "npcReply", "autoStory", "storyPlay", "storyAnswer", "finale", "penaltyUndo", "penaltyApply",
  "areaEvent", "areaEventReadAloud", "areaEventCheck", "partyLoot", "partyCoins", "partySplit", "partyXp", "sessionNote", "goalShow",
  // the campaign ledger's DM steps: refused with 403 like every other DM action (they used to end in a silent 204)
  "monsterGo", "autoFight", "fightSeen",
  "essenceAdd", "essenceChange", "candy", "heroFell", "heroRevive", "fifthToll", "campaignEnd"]);
// A refusal the sender is answered with as {"error":{"code","message"}} and the given status; nothing has changed.
function refusal(status, code, message) { const e = Error(message); e.refusal = { status, code }; return e; }
const dmRequired = () => refusal(403, "DM_REQUIRED", "Only the DM can do that.");
// ----- limits: how much one game may hold, so a mistake or a stuck script cannot fill the state file -----
// Generous for a family game; each can be changed with an environment variable. A refusal says which limit was reached.
const GAME_LIMITS = {
  sheets: ["SHEET_COUNT_LIMIT", 200, n => `The game holds ${n} character ${n === 1 ? "sheet" : "sheets"} at most. Delete one that is no longer needed first.`],
  tokens: ["TOKEN_COUNT_LIMIT", 500, n => `The game holds ${n} ${n === 1 ? "token" : "tokens"} at most. Remove tokens that are no longer needed first.`],
  groups: ["GROUP_COUNT_LIMIT", 50, n => `The game holds ${n} group ${n === 1 ? "chat" : "chats"} at most. No new group chat was started.`],
};
function gameLimit(what) {
  const [name, fallback] = GAME_LIMITS[what], v = typeof process === "object" && process.env ? Number(process.env[name]) : NaN;
  return Number.isSafeInteger(v) && v > 0 ? v : fallback;
}
function roomFor(what, have) { const n = gameLimit(what); if (have >= n) throw Error(GAME_LIMITS[what][2](n)); }
// a number kept inside a range; anything that is not a number (also NaN and Infinity) becomes the fallback
function within(v, lo, hi, fallback) { const n = v === null || v === "" || typeof v === "boolean" ? NaN : Number(v); return Number.isFinite(n) ? Math.min(Math.max(n, lo), hi) : fallback; }
// Before a campaign reset the whole game is written next to the state file as state-before-reset-<time>.json. Each reset gets
// a file of its own (a second reset does not replace the first backup); the newest ten are kept. Without a backup: no reset.
function backupBeforeReset() {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  let written = false;
  for (let i = 0; i < 20 && !written; i++) {
    try { fs.writeFileSync(path.join(GAME_DIR, `state-before-reset-${stamp}${i ? "-" + (i + 1) : ""}.json`), typeof stateText === "function" ? stateText() : JSON.stringify(state), { flag: "wx" }); written = true; }
    catch (e) { if (e.code !== "EEXIST") throw Error("The game could not be backed up first (" + e.message + "), so it was not reset."); }
  }
  if (!written) throw Error("The game could not be backed up first, so it was not reset.");
  try {
    const old = fs.readdirSync(GAME_DIR).filter(f => /^state-before-reset-.+\.json$/.test(f)).sort().reverse().slice(10);
    for (const f of old) fs.unlinkSync(path.join(GAME_DIR, f));
  } catch {} // older backups that could not be tidied away do no harm
}
// ----- what follows from an action, kept in one place -----
// A cleaned sheet goes into the game: a new one is added (and a player's new hero walks onto the map); an existing one replaces
// the stored sheet, keeps its owner and room, and takes the next revision number.
function putSheet(s, dm, owner, who, made = "created") {
  const i = state.sheets.findIndex(x => x.id === s.id), old = state.sheets[i] || {};
  // Only the DM assigns a sheet: to a player (owner, when building for someone or handing a hero over), or as an NPC or monster.
  // From anyone else the stored assignment is kept, whatever the request says.
  if (!dm) { delete s.role; delete s.companionOf; if (old.role) s.role = old.role; if (old.companionOf) s.companionOf = old.companionOf; }
  if (typeof PartyLedger !== "undefined") PartyLedger.keep(s, old); // these change only through the party actions
  require("./engine/lore-boosts.js").keep(s, old, typeof LorePlay !== "undefined" ? LorePlay.data() : null); // and the lore record only through the lore actions
  s.rev = (old.rev || 0) + 1;
  if (i < 0) roomFor("sheets", state.sheets.length);
  if (i < 0) { s.owner = owner || who; s.room = state.map; state.sheets.push(s);
    if (!s.role && (!dm || s.owner !== who)) putSheetToken(s, state.map); // a player's new hero walks straight onto the map, also when the DM built it for them
    chat({ sys: true, text: s.role ? `${who} created a character sheet.` : `${who} ${made} the hero ${s.name}${s.owner !== who ? " for " + s.owner : ""}.` }); }
  else { s.owner = owner || old.owner; s.room = old.room; state.sheets[i] = s;
    // A token already on the map follows the sheet. When the DM changes who the sheet is for, the token becomes what a new
    // token for that sheet would be: a hero's or NPC's is shown, a monster's is hidden, and a hero's is its player's to move,
    // in the room the hero is now in. A save that does not change the role leaves hidden alone: the DM may have revealed it.
    const reassigned = old.role !== s.role, as = require("./client/sheet-roles.js").tokenFor(s);
    state.tokens.forEach(t => {
      if (t.sheetId !== s.id) return;
      t.name = s.name; t.url = heroUrl(s);
      if (reassigned) {
        t.kind = as.kind; t.hidden = as.hidden;
        for (const it of Object.values(state.init)) it.order.forEach(o => { if (o.tokenId === t.id) o.hidden = t.hidden; });
        if (!s.role && validMap(t.map)) s.room = t.map;
      }
      if (reassigned || old.owner !== s.owner) t.owner = s.owner;
    }); }
  return s;
}
// "Test Hero A is now level 3: HP 12 → 28, proficiency +2"
// A hero's sheet as the level-up or the add-from-the-rulebooks engine left it: cleaned like any saved sheet and put in the
// place of the stored one, which stays the same object for everything that holds it. Throws, and changes nothing, when the
// sheet cannot be worked out.
// A hero the quick maker made above level 1 arrives as its level 1 kit with a higher level written on it: hit points and
// attack bonuses moved, and nothing else of the levels between (ability improvements, paths, features, spells). It is taken
// back to level 1 and gains each level the way a level-up does, with the choices "Choose for me" makes; the player changes
// what they like on the sheet. raw: the sheet as sent; s: the same, cleaned. Any other sheet is answered as it is.
function quickGrown(raw, s) {
  try {
    const Legacy = require("./engine/legacy-level.js"), rows = Array.isArray(s.classes) ? s.classes : [];
    const kit = Array.isArray(raw.attacks) && raw.attacks.length > 0 && raw.attacks.every(a => a && Object.hasOwn(Legacy.KIT_ATTACKS, a.name));
    if (s.build || s.role || !(s.level > 1) || !rows.length || !kit || !raw.growth || typeof raw.growth !== "object") return s;
    const first = rows[0].classId, con = Number((s.abil || {}).con) || 10, moved = Legacy.proficiency(s.level) - 2;
    const hp = Math.max(1, (Number(raw.hpMax) || 1) - (Legacy.hpFor(rows, con) - Legacy.hpFor([{ classId: first, level: 1 }], con)));
    let now = cleanSheet({ ...raw, classes: [{ classId: first, level: 1 }], level: 1, cls: first[0].toUpperCase() + first.slice(1) + " 1", hp, hpMax: hp,
      attacks: raw.attacks.map(a => ({ ...a, hit: (Number(a.hit) || 0) - moved })) });
    const cats = deriveCatalogs(), level = id => ((now.classes || []).find(r => r.classId === id) || { level: 0 }).level;
    for (const row of rows) for (let i = 0; i < 20 && level(row.classId) < row.level; i++) {
      const had = level(row.classId), done = require("./engine/level-up.js").apply(now, cats, { classId: row.classId, add: had === 0, force: true });
      now = cleanSheet(done.sheet);
      if (level(row.classId) !== had + 1) return s; // a class that cannot be grown this way: the sheet as it was sent
    }
    if (now.level !== s.level) return s;
    const seen = new Set(); now.attacks = (now.attacks || []).filter(a => !seen.has(a.name) && seen.add(a.name)); // a cantrip row the maker and the class both wrote
    now.hp = now.hpMax; delete now.levelsOwed;
    return now;
  } catch (e) { console.error("quick hero levels:", e.message); return s; }
}
function growSheet(old, raw) {
  const next = cleanSheet(raw);
  next.owner = old.owner; next.room = old.room; next.rev = (old.rev || 0) + 1;
  if (typeof PartyLedger !== "undefined") PartyLedger.keep(next, old);
  for (const k of Object.keys(old)) delete old[k];
  return Object.assign(old, next);
}
function levelNote(name, info) { return require("./engine/legacy-level.js").note(name, info); }
// A level or class change is told to the hero's player (one private line, shown as a pop-up too) and, in one line, to the DM.
function tellLevel(notes) {
  if (!notes.length) return;
  const by = new Map();
  for (const n of notes) if (n.sheet.owner && !n.sheet.role) by.set(n.sheet.owner, [...(by.get(n.sheet.owner) || []), n.text]);
  for (const [owner, lines] of by) chat({ sys: true, to: [owner], levelNote: true, text: lines.join(" · ") });
  chat({ sys: true, secret: true, text: "🔒 " + notes.map(n => n.text).join(" · ") });
}
// a group that was sent into a lair (embark, or a lair group opened by hand): the players of its heroes are told
function markSent(map, lair, heroes) {
  state.sent = (state.sent || []).filter(x => x.map !== map);
  state.sent.push({ key: crypto.randomBytes(4).toString("hex"), map, lair, heroes });
}
function trackRound() {
  const heroes = state.sheets.filter(sh => !sh.role), ids = new Set(heroes.map(sh => sh.id)), room = id => (heroes.find(sh => sh.id === id) || {}).room;
  // a group number belongs to a hero: it goes when the hero is deleted or stops being a hero
  const of = state.teams = state.teams || {};
  for (const id of Object.keys(of)) if (!ids.has(id)) delete of[id];
  // this round's doors: sent once every hero of the door is in its lair (however they got there), back once they have all left again
  for (const x of (state.expedition && state.expedition.dest) || []) {
    const who = [...new Set(x.groups.flatMap(g => g.heroes || []))].filter(id => ids.has(id));
    if (!who.length || !x.map) continue;
    if (who.every(id => room(id) === x.map)) { x.sent = true; x.back = false; }
    else if (x.sent && !who.some(id => room(id) === x.map)) x.back = true;
  }
  // a sent group is forgotten when none of its heroes is in that lair any more
  state.sent = (state.sent || []).map(x => ({ ...x, heroes: x.heroes.filter(id => ids.has(id)) })).filter(x => x.heroes.some(id => room(id) === x.map));
  // a tracker that was waiting for rolls starts as soon as nobody is waiting (the last roll came in, or that hero was taken out)
  for (const [where, it] of Object.entries(state.init || {})) {
    // a hero who came in while the rolls are awaited rolls too: the order is built once everybody there has rolled
    // (each hero once: one the DM took out of the order is not put back)
    if (it.waiting && it.auto && typeof screenOf === "function" && typeof initEntry === "function") {
      it.met = it.met || it.order.filter(o => o.hero).map(o => o.tokenId);
      for (const t of state.tokens.filter(t => t.map === where && !t.hidden && heroSheetOf(t) && heroSheetOf(t).hp > 0 && !it.met.includes(t.id))) { it.met.push(t.id); if (!it.order.some(o => o.tokenId === t.id)) it.order.push(initEntry(t, !!screenOf(t.sheetId))); }
    }
    if (!it.waiting || it.order.some(o => o.pending)) continue;
    delete it.waiting; sortInit(it.order); it.turn = 0;
    if (it.order.length) chat({ sys: true, text: "Everyone has rolled initiative. The fight begins!" });
    if (typeof formTurn === "function") formTurn(where); // the first turn starts now
    if (typeof skipSurprised === "function") skipSurprised(where);
  }
}
// The middle of the free grid square nearest a spot on a map (x and y as fractions of the map), given the tokens whose squares
// count as taken. Used wherever a sheet's token is put down without a square being chosen: a hero arriving in a room with no
// arrival squares, and an NPC or monster sheet the DM places. Squares at the same distance are tried side by side first.
function freeSquare(map, x, y, taken) {
  const room = catalog().maps.find(m => m.url === map) || {}, cols = state.grid[map] || room.cols || 30;
  // Source-extraction tests have no module binding; retain their legacy path.
  const grid = typeof placementGrid === "function" ? placementGrid(room,cols) : null;
  const rows = cols * (room.height || 1) / (room.width || 1);
  const lastCol = grid ? grid.lastCol : Math.max(0, Math.floor(cols) - 1), lastRow = grid ? grid.lastRow : Math.max(0, Math.floor(rows) - 1); // whole squares only
  const cellOf = (v, last) => Math.max(0, Math.min(last, Math.floor(Number.isFinite(v) ? v : 0)));
  const q = grid ? grid.arrivalSquare({x,y}) : {col:cellOf(cols*x,lastCol),row:cellOf(rows*y,lastRow)};
  const c0 = q.col, r0 = q.row;
  const middle = (c, r) => grid ? grid.arrivalSquareToPoint(c,r) : ({ x: (c + 0.5) / cols, y: (r + 0.5) / rows });
  const free = p => grid ? grid.isFree(p,taken) : !taken.some(o => Math.abs(o.x - p.x) < 0.9 / cols && Math.abs(o.y - p.y) < 0.9 / rows);
  for (let ring = 0; ring <= Math.max(lastCol, lastRow); ring++) {
    const cells = [];
    for (let r = Math.max(0, r0 - ring); r <= Math.min(lastRow, r0 + ring); r++)
      for (let c = Math.max(0, c0 - ring); c <= Math.min(lastCol, c0 + ring); c++)
        if (Math.max(Math.abs(c - c0), Math.abs(r - r0)) === ring) cells.push([c - c0, r - r0]);
    cells.sort((a, b) => (a[0] ** 2 + a[1] ** 2) - (b[0] ** 2 + b[1] ** 2) || Math.abs(a[1]) - Math.abs(b[1]) || b[0] - a[0] || b[1] - a[1]);
    const spot = cells.map(([dc, dr]) => middle(c0 + dc, r0 + dr)).find(free);
    if (spot) return spot;
  }
  return middle(c0, r0); // every square is taken
}
// Two characters never end on one square, where one token would hide the other: a player's move that ends on one goes on to
// the free square beside it, ahead first, never through a wall.
function standApart(t, was) {
  if (!t.sheetId || t.map === undefined || (t.x === was.x && t.y === was.y)) return;
  if (typeof fightGrid !== "function") return; // (tests run the move action on its own)
  const others = state.tokens.filter(o => o !== t && o.map === t.map && !o.hidden && o.kind !== "object" && !(o.hp <= 0 && !o.sheetId)); // (the fallen lie underfoot)
  const grid = fightGrid(t.map), sq = grid.squareSizePx ?? grid.width / grid.squaresAcross, sx = sq / grid.width, sy = sq / grid.height;
  const taken = p => others.some(o => Math.abs(o.x - p.x) < sx * 0.5 && Math.abs(o.y - p.y) < sy * 0.5);
  if (!taken(t)) return;
  const ahead = { x: t.x + Math.sign(Math.round((t.x - was.x) / sx)) * sx, y: t.y + Math.sign(Math.round((t.y - was.y) / sy)) * sy };
  const far = (p, q) => Math.hypot((p.x - q.x) / sx, (p.y - q.y) / sy), wall = moveBlocker(t);
  for (let ring = 1; ring <= 3; ring++) {
    const around = [];
    for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++)
      if (Math.max(Math.abs(i), Math.abs(j)) === ring) around.push({ x: t.x + i * sx, y: t.y + j * sy });
    const spot = around.filter(p => p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1 && !taken(p) && !wall({ x: t.x, y: t.y }, p))
      .sort((p, q) => far(p, ahead) - far(q, ahead) || far(p, was) - far(q, was))[0];
    if (spot) { Object.assign(t, spot); return; }
  }
}
const roomLabel = (url, otherwise) => (catalog().maps.find(m => m.url === url) || {}).name || otherwise;
// the same in a line every player reads: a Devil's Die lair by its title, since its number is its door (die-numbered-lairs),
// and every map so in a campaign whose campaign.json says "hideMapNumbers"
const publicRoomLabel = (url, otherwise) => { const n = roomLabel(url, ""); return !n ? otherwise : (typeof MANIFEST !== "undefined" && MANIFEST?.hideMapNumbers) || (catalog().doors || []).some(d => d.lair === n) ? n.replace(/^\d\d /, "") : n; };
// ----- companions: an NPC sheet whose companionOf is a hero travels with that hero and never counts as party -----
function companionHero(sh) { return (sh && sh.role === "npc" && sh.companionOf && state.sheets.find(h => h.id === sh.companionOf && !h.role)) || null; }
function companionOwner(t) { const hero = t.sheetId && companionHero(state.sheets.find(s => s.id === t.sheetId)); return hero ? hero.owner : null; }
// Every way a hero changes room goes through here: the hero's sheet and token move, and each companion's sheet moves the same
// way. A companion's token that is on a map is put on a free square next to the hero; one the DM never placed stays unplaced.
// A hero who leaves a room leaves that room's fight: the hero's entry and the companions' come out of every other room's
// initiative order (the turn moves on as for any entry that leaves).
function moveHero(sh, map, at) {
  const party = new Set([sh.id, ...state.sheets.filter(c => companionHero(c) === sh).map(c => c.id)]);
  const leaving = new Set(state.tokens.filter(t => party.has(t.sheetId)).map(t => t.id));
  for (const [room, it] of Object.entries(state.init || {})) if (room !== map) {
    const pending=it.order.some(o=>o.pending&&leaving.has(o.tokenId));
    initDrop(it, o => leaving.has(o.tokenId));
    if(pending){
      const text=sh.name+" left the room and no longer needs to roll initiative there.";
      chat({sys:true,secret:true,text});
      const recipients=[...new Set([sh.owner,...[...clients].filter(c=>!c.dm&&doorHero(c)===sh).map(c=>c.name)].filter(Boolean))];
      if(recipients.length)chat({sys:true,to:recipients,text});
    }
  }
  sh.room = map; putSheetToken(sh, map, at);
  const ht = state.tokens.find(t => t.sheetId === sh.id) || {};
  for (const c of state.sheets) {
    if (companionHero(c) !== sh) continue;
    c.room = map;
    const t = state.tokens.find(t => t.sheetId === c.id); if (!t) continue;
    // the free square nearest the hero: the hero stands on its own square, so that is a square beside it
    Object.assign(t, { map }, freeSquare(map, Number.isFinite(ht.x) ? ht.x : 0.5, Number.isFinite(ht.y) ? ht.y : 0.5, state.tokens.filter(o => o !== t && o.map === map)));
  }
  if (typeof encounterJoin === "function") encounterJoin(sh, map); // (tests run this function on its own)
  if (typeof guidedArrive === "function") guidedArrive(sh, map);
}
// ----- the DM's guide (engine/dm-guide.js; content/dm-guide.json), part of the DM's catalog -----
function guideData(cat) {
  if (typeof CONTENT === "undefined") return null; // (tests run the catalog on its own)
  let raw;
  try { raw = JSON.parse(fs.readFileSync(path.join(CONTENT, DmGuide.FILE), "utf8")); }
  catch (e) { if (e.code !== "ENOENT") console.error(DmGuide.FILE + " was not used: " + e.message); return null; }
  const file = rel => typeof rel === "string" && !rel.split("/").includes("..") && fs.existsSync(path.join(CONTENT, rel)) ? rel : "";
  let scenes = {}; // read here: the catalog is first built before roomScenes() has its cache
  try { const d = JSON.parse(fs.readFileSync(path.join(CONTENT, "content", "room-scenes.json"), "utf8")); scenes = d.rooms || d; } catch {}
  return DmGuide.normalize(raw, {
    map: name => cat.maps.find(m => m.name === name)?.url || "",
    note: rel => (file(rel) ? enc(rel) : ""), picture: rel => (file(rel) ? enc(rel) : ""),
    read: rel => (file(rel) ? fs.readFileSync(path.join(CONTENT, rel), "utf8") : ""),
    room: name => (Object.hasOwn(scenes, name) && typeof scenes[name]?.player === "string" ? scenes[name].player : ""),
    event: id => (AREA_EVENTS && AreaEvents.find(AREA_EVENTS, id)?.event) || null,
    creature: name => {
      const rel = `content/monster-profiles/${name}.json`;
      if (!file(rel)) return null;
      try {
        const p = JSON.parse(fs.readFileSync(path.join(CONTENT, rel), "utf8"));
        return { attacks: (p.attacks || []).map(x => x.name), powers: (p.powers || []).filter(x => x.name !== "Multiattack").map(x => ({ name: x.name, level: x.level || 1, once: x.uses === 1 })) };
      } catch { return null; }
    }
  }, sayGuide);
}
const guideSaid = new Set();
function sayGuide(m) { if (!guideSaid.has(m)) { guideSaid.add(m); console.error("content/dm-guide.json: " + m); } }
// ----- travel between places (engine/village-travel.js; content/village-paths.json) -----
// Read again when the file or the maps change. state.travel: { heroes: { sheet id: place }, roads: { map address: mark } }.
let travelFile = { key: "", data: null };
function travelData() {
  if (typeof CONTENT === "undefined") return null; // (tests run act and viewFor on their own)
  const file = path.join(CONTENT, VillageTravel.FILE);
  let at = -1; try { at = fs.statSync(file).mtimeMs; } catch {}
  const maps = catalog().maps, key = [file, at, maps.map(m => m.url).join("|")].join("|");
  if (key === travelFile.key) return travelFile.data;
  let data = null;
  if (at >= 0) try {
    const say = m => console.error(VillageTravel.FILE + ": " + m);
    data = VillageTravel.normalize(JSON.parse(fs.readFileSync(file, "utf8")), name => maps.find(m => m.name === name)?.url || "", say);
    if (data) data.picture = data.picture && !data.picture.split("/").includes("..") && fs.existsSync(path.join(CONTENT, data.picture)) ? enc(data.picture) : "";
  } catch (e) { console.error(VillageTravel.FILE + " was not used: " + e.message); }
  travelFile = { key, data };
  return data;
}
// a group is the heroes with one group number; it stands where they all stand, or nowhere the screen can offer paths from
function travelGroup(data, group) {
  const heroes = state.sheets.filter(s => !s.role && teamOf(s.id) === group), kept = state.travel?.heroes || {};
  const places = heroes.map(s => VillageTravel.positionOf(data, Object.hasOwn(kept, s.id) ? kept[s.id] : null, s.room || state.map));
  const same = places.length > 0 && places.every(p => p && p.stop === places[0].stop && p.toward === places[0].toward && p.map === places[0].map);
  return { heroes, places, place: same ? places[0] : null };
}
function travelRoadName(data, map) {
  const p = data.paths.find(p => p.map === map), n = p && /^\d+/.exec(p.mapName);
  return p ? p.road + (n ? " (map " + n[0] + ")" : "") : "another road";
}
function travelView() {
  const data = travelData();
  if (!data) return {};
  const roads = state.travel?.roads || {}, name = id => VillageTravel.stopOf(data, id)?.name || "";
  const number = map => Number(/^\d+/.exec(data.paths.find(p => p.map === map)?.mapName || "")?.[0] ?? NaN);
  const groups = [...new Set(state.sheets.filter(s => !s.role).map(s => teamOf(s.id)))].sort((a, b) => a - b).map(group => {
    const { heroes, places, place } = travelGroup(data, group);
    const out = { group, heroes: heroes.map(s => s.name), heroId: heroes[0].id, options: [] };
    if (!place) {
      const at = [...new Set(places.map((p, i) => heroes[i].name + ": " + (p ? name(p.stop) : "not on the village paths")))];
      return { ...out, note: places.every(p => !p) ? "Not on a village road or at one of its buildings. Set where this group is." : "This group is not all in one place (" + at.join("; ") + "). Set where it is to bring it together." };
    }
    const rolled = place.rolled || null, road = map => ({ map, number: number(map), mark: roads[map] || "" });
    out.at = place.stop;
    if (place.toward) {
      const path = VillageTravel.pathBetween(data, place.stop, place.toward);
      out.toward = place.toward;
      out.road = { ...road(path.map), name: path.road, text: path.text, roll: roadRoll(path.map, VillageTravel.roll(roads[path.map], rolled === path.map ? null : rolled, path.map, m => travelRoadName(data, m))) };
    } else {
      const here = data.paths.find(p => p.map === place.map && p.ends.includes(place.stop));
      if (here) out.road = { ...road(here.map), name: here.road, text: here.text };
      out.options = VillageTravel.options(data, place.stop).map(o => ({ to: o.to, name: o.name, building: o.building, direction: o.direction, road: o.road, ...road(o.path.map), text: o.path.text,
        roll: roadRoll(o.path.map, VillageTravel.roll(roads[o.path.map], rolled, o.path.map, m => travelRoadName(data, m))) }));
    }
    const back = VillageTravel.stepBack(place);
    if (back) out.back = place.toward ? "Turn back to " + name(back.stop) : "Undo: back to " + name(back.stop);
    return out;
  });
  return { travel: { title: data.title, picture: data.picture, size: data.size, rule: data.rule,
    stops: data.stops.map(({ id, name, x, y, building }) => ({ id, name, x, y, building })), paths: data.paths.map(p => p.ends), groups } };
}
// one step of travel; answers the sentence the DM is told when it cannot be done
function travel(a) {
  const data = travelData();
  if (!data) return "This campaign has no village paths.";
  const store = state.travel = state.travel || {}, kept = store.heroes = store.heroes || {}, roads = store.roads = store.roads || {};
  if (a.op === "road") {
    if (!data.paths.some(p => p.map === a.road)) return "That road is not one of the village paths.";
    if (VillageTravel.STATUSES.includes(a.status)) roads[a.road] = a.status; else delete roads[a.road];
    return "";
  }
  const group = num(a.group, 1, 6, 1), { heroes, place } = travelGroup(data, group);
  if (!heroes.length) return `Group ${group} has no heroes.`;
  if (heroes.some(s => s.id in Object.prototype)) return "A hero's sheet has an id that cannot be used here. Make the hero again.";
  let next, map, at, due = false; // due: this step is where the journey's one roll falls
  if (a.op === "set") {
    const stop = VillageTravel.stopOf(data, a.to); if (!stop) return "That place is not on the village paths.";
    const room = heroes[0].room || state.map;
    map = heroes.every(s => (s.room || state.map) === room) && stop.maps.includes(room) ? room : stop.map;
    next = VillageTravel.step(place, { stop: stop.id, map, rolled: stop.building ? null : place?.rolled || null });
  } else if (!place) return "This group is not in one place on the village paths. Set where it is first.";
  else if (a.op === "go") {
    if (place.toward) return "This group is still on the road. Arrive, or turn back.";
    const path = VillageTravel.pathBetween(data, place.stop, a.to), stop = path && VillageTravel.stopOf(data, a.to);
    if (!path || place.stop === a.to) return "That place cannot be reached from here in one step.";
    map = path.map; at = path.enter[place.stop];
    due = VillageTravel.roll(roads[map], place.rolled, map, m => travelRoadName(data, m)).due;
    // toward a building the group stands on the road until it arrives; a crossing is reached at once
    next = VillageTravel.step(place, { ...(stop.building ? { stop: place.stop, toward: stop.id } : { stop: stop.id }), map, rolled: VillageTravel.rolledAfter(roads[map], place.rolled, map) });
  } else if (a.op === "arrive") {
    const stop = place.toward && VillageTravel.stopOf(data, place.toward); if (!stop) return "This group is not on the way to a building.";
    map = stop.map;
    next = VillageTravel.step(place, { stop: stop.id, map, rolled: null }); // the journey ends here
  } else if (a.op === "back") {
    next = VillageTravel.stepBack(place); if (!next) return "There is no step to go back.";
    map = next.map;
    at = data.paths.find(p => p.map === map && p.ends.includes(next.stop))?.enter[next.stop];
  } else return "That is not a travel step.";
  if (typeof sealedDepartures === "function" && sealedDepartures(heroes, map)) return LairExitSeal.MESSAGE;
  const moving = heroes.filter(s => (s.room || state.map) !== map);
  const first = state.autoFight !== false && !(state.rolledRooms || []).includes(map); // a first arrival always meets something
  const ahead = (due || first) && moving.length ? encounterAhead(map, heroes, at, true) : null;
  for (const s of moving) moveHero(s, map, at);
  for (const s of heroes) kept[s.id] = next;
  if (moving.length) chat({ sys: true, text: `Group ${group} (${moving.map(s => s.name).join(", ")}) ${moving.length > 1 ? "go" : "goes"} to ${publicRoomLabel(map, "another room")}.` });
  encounterArrives(ahead);
  return "";
}
// ----- encounters the table rolls by itself (engine/encounters.js; content/encounters.json) -----
// The dice are rolled when a group sets out for a map and the creatures are put down as it gets there, so nobody, the DM
// included, reads the result in advance. Their numbers are their profiles' at the level of the campaign's average hero.
var encounterFile; // var: read by functions that may run before this line is reached
function encounterData() {
  if (typeof CONTENT === "undefined") return null; // (tests run act on its own)
  const file = path.join(CONTENT, Encounters.FILE);
  let at = -1; try { at = fs.statSync(file).mtimeMs; } catch { return null; }
  const maps = catalog().maps, key = [file, at, maps.map(m => m.url).join("|")].join("|");
  if (encounterFile?.key === key) return encounterFile.data;
  let data = null;
  try {
    data = Encounters.normalize(JSON.parse(fs.readFileSync(file, "utf8")), name => maps.find(m => m.name === name)?.url || "", m => console.error(Encounters.FILE + ": " + m));
  } catch (e) { console.error(Encounters.FILE + " was not used: " + e.message); }
  encounterFile = { key, data };
  return data;
}
const encounterTable = map => { const data = encounterData(); return data ? Encounters.tableFor(data, map) : null; };
// every table that names the map: several creatures may share it (the first roams it; one with an area keeps to that)
const encounterTables = map => { const data = encounterData(); return data ? Encounters.tablesFor(data, map) : []; };
const encounterOwn = (t, map, tables) => t.map === map && tables.some(x => x.name === t.encounter);
// What the travel screen says of a road's roll: with a table of its own there is nothing for the DM to roll or to read.
const roadRoll = (map, roll) => encounterTable(map) ? { due: false, words: "The table rolls for this road and places whatever is there when the group arrives." } : roll;
// The journey's roll for a group of hero sheets going to a map: null when the map has no table, or the table has rolled for it
// before: what still stands there waits where it is, and a map that was cleared stays clear.
function encounterAhead(map, heroes, at, walking) {
  const tables = encounterTables(map), table = tables.find(t => !t.maps[map].area) || tables[0];
  if (!table || state.tokens.some(t => encounterOwn(t, map, tables) && !(t.hp <= 0))) return null;
  // a room of its own is rolled that once only; with no DM, so is every map, so a cleared one stays clear
  const room = table.maps[map], been = (state.rolledRooms || []).includes(map);
  if (been && (room.once || noDM())) return null;
  if (!been) state.rolledRooms = [...(state.rolledRooms || []), map];
  // who was counted: a hero who gets there later adds their own (encounterJoin)
  state.counted = { ...(state.counted || {}), [map]: heroes.map(s => s.id) };
  const all = state.sheets.filter(s => !s.role), level = state.campaign.lockL || (alone() ? Math.min(averageLevel(all), middleLevel(all)) : averageLevel(all)); // (fightLevel)
  // the first road a party walks always has a fight; after it, and for heroes the DM sends, the dice decide
  const sure = !room.once && !!walking && state.autoFight !== false && !state.roadMet;
  if (walking && !room.once) state.roadMet = true;
  return { table, map, level, parts: Encounters.generateAll(tables, map, { level, heroes: heroes.length, party: all.length, from: at ? { x: at.x[0], y: at.y[0] } : null, sure, ...openGround(map, at) }, n => crypto.randomInt(1, n + 1)) };
}
// A hero who was not counted when a map's creatures were put down brings their own (a d4, halved) on getting there, while any
// of them still stands. A boss or a lone guardian stays one. A party coming back finds the defeated gone.
function encounterJoin(sh, map) {
  const every = encounterTables(map), tables = every.filter(t => !t.maps[map].area), table = tables[0]; if (!every.length || sh.role) return;
  const theirs = state.tokens.filter(t => encounterOwn(t, map, every));
  const others = state.tokens.some(t => t.map === map && t.sheetId && t.sheetId !== sh.id && state.sheets.some(s => s.id === t.sheetId && !s.role));
  if (!others && noDM() && !(state.init || {})[map]) dropTokens(theirs.filter(t => !standing(t)));
  const counted = (state.counted || {})[map];
  if (!counted || counted.includes(sh.id) || state.autoFight === false) return;
  counted.push(sh.id);
  const up = theirs.filter(t => standing(t) && !t.waits && tables.some(x => x.name === t.encounter));
  if (!table || !up.length || table.maps[map].one) return;
  const level = (up.find(t => t.stat) || {}).stat?.L || state.campaign.lockL || averageLevel(state.sheets.filter(s => !s.role));
  const token = state.tokens.find(t => t.sheetId === sh.id && t.map === map), from = token && { x: token.x, y: token.y };
  const parts = Encounters.generateAll(tables, map, { level, heroes: 1, from, sure: true, ...openGround(map, from && { x: [from.x], y: [from.y] }) }, n => crypto.randomInt(1, n + 1), "roaming");
  if (up.every(t => t.hidden && t.ambush)) for (const p of parts) p.rolled.group = "ambush"; // they lie in wait with the others
  encounterArrives({ table, map, level, parts, more: sh.name });
}
// heroes the DM sends to a map meet what is there, unless the DM switched off monsters and fights coming by themselves
// The squares of a map the dice may pick: inside the picture's whole squares and not cut off by a wall from where the
// heroes come in (from the middle, when that is not known).
function openGround(map, at, shut) { // shut: doors that count as walls
  try {
    const grid = fightGrid(map), cols = Math.round(grid.squaresAcross), rows = Math.max(1, Math.round(cols * grid.height / grid.width));
    const walls = [...((resolvedMapConfig(map).configuration?.vision?.walls) || []), ...(shut || [])];
    if (!walls.length) return { grid: [cols, rows] };
    const side = (a, b, c) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
    const crosses = (p, q) => walls.some(w => w.a && w.b && side(p, q, w.a) * side(p, q, w.b) < 0 && side(w.a, w.b, p) * side(w.a, w.b, q) < 0);
    const mid = (c, r) => ({ x: (c + 0.5) / cols, y: (r + 0.5) / rows }), done = new Set();
    const flood = from => {
      const seen = new Set([from[0] + "," + from[1]]), queue = [from];
      for (let i = 0; i < queue.length && i < 20000; i++) {
        const [c, r] = queue[i];
        for (const [x, y] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]]) {
          if (x < 0 || y < 0 || x >= cols || y >= rows || seen.has(x + "," + y) || crosses(mid(c, r), mid(x, y))) continue;
          seen.add(x + "," + y); queue.push([x, y]);
        }
      }
      return seen;
    };
    // where the heroes come in is not known: the largest piece of floor, never the inside of a piece of furniture
    let seen = new Set();
    if (at) seen = flood([Math.floor(at.x[0] * cols), Math.floor(at.y[0] * rows)]);
    else for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if (done.has(c + "," + r)) continue;
      const piece = flood([c, r]); for (const k of piece) done.add(k);
      if (piece.size > seen.size) seen = piece;
    }
    return { grid: [cols, rows], open: (col, row) => seen.has((col - 1) + "," + (row - 1)) };
  } catch { return {}; }
}
function encounterSent(map, moving) {
  if (state.autoFight === false || typeof encounterAhead !== "function" || !moving.length || moving.every(sh => sh.room === map)) return () => {};
  const ahead = encounterAhead(map, moving);
  return () => encounterArrives(ahead);
}
// The group has arrived: the creatures are put down, each kind with its own token and profile, and only now is the DM told.
// What came is kept with the game (state.appeared, by map) and every player there is told in one large line, with the dice;
// those lying in ambush are left out of it until they spring.
function encounterArrives(ahead) {
  if (!ahead) return;
  const parts = ahead.parts || [{ table: ahead.table, rolled: ahead.rolled }];
  for (const p of parts) encounterPlaced({ table: p.table, map: ahead.map, level: ahead.level, rolled: p.rolled });
  const kept = parts.filter(p => p.rolled.count > 0).map(({ table, rolled }) => ({ creature: table.creature, count: rolled.count, ...(rolled.number ? { number: rolled.number, dice: rolled.numberDice.n + "d" + rolled.numberDice.die } : {}), ...(rolled.area ? { chamber: true } : {}), ...(rolled.group === "ambush" ? { hidden: true } : {}) }));
  if (!kept.length) return;
  const lead = parts.find(p => !p.rolled.area), text = Encounters.words(kept, lead && { rolls: lead.rolled.countRolls, die: lead.table.dice.count, one: !!lead.table.maps[ahead.map].one }, ahead.more);
  const was = ahead.more ? (state.appeared || {})[ahead.map] : null;
  state.appeared = { ...(state.appeared || {}), [ahead.map]: { list: [...(was ? was.list : []), ...kept], text: [was && was.text, text].filter(Boolean).join(" ") } };
  if (text) { (appearedTell.due = appearedTell.due || []).push({ map: ahead.map, text }); setImmediate(appearedTell); }
}
// Told a moment later, as the last large line of what just happened, so that a fight starting at once does not cover it.
// The creatures are named as rolled, in view or not: the players are told who came.
function appearedTell() {
  const due = (appearedTell.due || []).splice(0);
  for (const { map, text } of due) chat({ sys: true, text, fight: true, at: map, appeared: true }, { parts: [[[], text]] });
  if (due.length) save();
}
// A creature that keeps to a chamber (t.waits: that part of the map, as fractions of the picture) starts no fight and joins
// none until a hero attacks it or one of its chamber, or steps into the chamber; from then on it is a creature like any other.
function chamberWake() {
  for (const t of state.tokens.filter(t => t.waits && isFoeToken(t))) {
    const [x1, y1, x2, y2] = t.waits, it = state.init[t.map];
    const provoked = !standing(t) || t.hp < t.hpMax || (it && (it.foes || []).includes(t.id)) || state.tokens.some(k => k.map === t.map && heroSheetOf(k) && k.x >= x1 && k.x <= x2 && k.y >= y1 && k.y <= y2);
    if (provoked) for (const o of state.tokens) if (o.map === t.map && o.encounter === t.encounter && o.waits) delete o.waits;
  }
}
function encounterPlaced(ahead) {
  const { table, map, level, rolled } = ahead, label = publicRoomLabel(map, "this road");
  const say = text => chat({ sys: true, secret: true, text: "🔒 " + text });
  for (const spot of rolled.squares) {
    roomFor("tokens", state.tokens.length);
    const t = { id: crypto.randomUUID(), url: require("./engine/picture-url.js").pictureUrl(table.token), name: table.creature, kind: "monster", owner: "", sheetId: "", map,
      ...freeSquare(map, spot.x, spot.y, state.tokens.filter(o => o.map === map)), size: 1, hidden: rolled.group === "ambush", ...(rolled.group === "ambush" ? { ambush: true } : {}), conds: [], encounter: table.name, ...(rolled.passive && rolled.box ? { waits: rolled.box } : {}) };
    state.tokens.push(t);
    // a creature with forms takes the form of the ground it stands on, quietly: nothing changed that anyone had seen
    const forms = typeof CREATURE_FORMS !== "undefined" ? CREATURE_FORMS : [], who = forms.length ? CreatureForms.identify(t, forms) : null;
    if (who) {
      const change = CreatureForms.onMove(t, null, spot, formRegions(map), forms);
      if (change) CreatureForms.apply(t, change, n => crypto.randomInt(1, n + 1));
      const form = who.creature.forms.find(f => f.tag === (t.form?.tag || who.form?.tag));
      if (form?.entryRoll && rolled.element) t.form = { creature: who.creature.creature, tag: form.tag, auto: true, rolled: { n: rolled.element, ...(form.entryRoll.results?.[rolled.element - 1] ? { result: form.entryRoll.results[rolled.element - 1] } : {}) } };
    }
    const p = packProfileFor(t);
    if (p) { const n = Math.max(1, state.sheets.filter(s => !s.role && (s.room || state.map) === map).length); CreatureProfiles.lock(t, p, { L: level, heroes: n }); if (alone() && state.autoFight !== false && n < 3) packEase(t, n / 3, 0); } // few heroes: a smaller fight
  }
  say(`${label}: ${rolled.count} ${table.creature}${rolled.count > 1 ? " tokens" : ""}, ${rolled.area ? "waiting in its chamber" : rolled.group === "ambush" ? "hidden in ambush" : rolled.behaviour.toLowerCase()}, level ${level}. Dice: d${table.dice.encounter} ${rolled.encounter}, d${table.dice.count} ${rolled.countRolls.join(" + ")} (each halved), d${table.dice.behaviour} ${rolled.behaviourRoll}${rolled.number ? `, its share ${rolled.numberDice.n}d${rolled.numberDice.die} ${rolled.number}${rolled.total ? " of " + rolled.total + " in all" : ""}` : ""}.`);
}
// ----- walking to another map (engine/map-exits.js; content/map-exits.json) -----
// Read again when the file or the maps change. state.autoTravel === false: the DM has switched it off.
var exitFile; // var: the catalog is first built while the server starts, before this line is reached
function exitData(maps) {
  if (typeof CONTENT === "undefined") return null; // (tests run act on its own)
  const file = path.join(CONTENT, MapExits.FILE);
  let at = -1; try { at = fs.statSync(file).mtimeMs; } catch {}
  maps = maps || catalog().maps;
  const key = [file, at, maps.map(m => m.url).join("|")].join("|");
  if (exitFile?.key === key) return exitFile.data;
  let data = null;
  if (at >= 0) try {
    data = MapExits.normalize(JSON.parse(fs.readFileSync(file, "utf8")), name => maps.find(m => m.name === name)?.url || "", m => console.error(MapExits.FILE + ": " + m));
  } catch (e) { console.error(MapExits.FILE + " was not used: " + e.message); }
  exitFile = { key, data };
  return data;
}
// the door of a map's setup at a point an exit names, as it stands now; null when the setup has no door there
function exitDoor(map, at) {
  try {
    const saved = resolvedMapConfig(map), config = (typeof DarknessDoors === "undefined" ? saved.configuration : DarknessDoors.effective(saved.configuration, state.darknessDoorState))?.vision;
    return (config?.doors || []).find(d => Math.hypot((d.a.x + d.b.x) / 2 - at[0], (d.a.y + d.b.y) / 2 - at[1]) < 0.03) || null;
  } catch { return null; }
}
// Where the hero now is on the village paths, and for a road the DM's one roll of this journey (as travel() keeps them).
function walkTravel(sh, stop, map, at, going) {
  const data = stop && typeof travelData === "function" ? travelData() : null;
  if (!data || !VillageTravel.stopOf(data, stop) || sh.id in Object.prototype) return null;
  const store = state.travel = state.travel || {}, kept = store.heroes = store.heroes || {}, roads = store.roads = store.roads || {};
  const place = VillageTravel.positionOf(data, Object.hasOwn(kept, sh.id) ? kept[sh.id] : null, sh.room || state.map);
  let rolled = null, due = false;
  if (data.paths.some(p => p.map === map)) {
    // a hero of the same group already on this road has had the DM told
    const mate = state.sheets.find(s => s !== sh && !s.role && teamOf(s.id) === teamOf(sh.id) && s.room === map && kept[s.id]?.map === map);
    const before = place?.rolled || mate && kept[mate.id].rolled || null;
    const roll = VillageTravel.roll(roads[map], before, map, m => travelRoadName(data, m));
    due = roll.due && !mate;
    if (!mate && !encounterTable(map)) chat({ sys: true, secret: true, text: `${sh.name} is on ${travelRoadName(data, map)}. ${roll.words}` });
    rolled = VillageTravel.rolledAfter(roads[map], before, map);
  }
  kept[sh.id] = VillageTravel.step(place, { stop, map, rolled });
  return due ? encounterAhead(map, going, at, true) : null;
}
// The ways out of the map a player's hero is on, for travel points every player can see and press (client/interact.js):
// [{ name, to (the other map, as players read it), x, y (the middle of its squares), area, shut? (why it will not open yet) }].
// A passage the story has not opened (exit.after) is left out, and so is a spot with no door while the lair seal holds.
function playerExitsFor(ctx) {
  if (state.autoTravel === false || !ctx || !ctx.hero) return [];
  const data = exitData(); if (!data) return [];
  const out = [];
  for (const exit of data.exits) {
    if (exit.map !== ctx.url) continue;
    if (exit.after && !((state.ending || {}).done || []).includes(exit.after)) continue;
    let map = exit.to;
    if (exit.closed && (exitDoor(exit.to, exit.closed.door) || {}).state === "closed") map = exit.closed.to;
    const sealed = typeof sealedDepartures === "function" && sealedDepartures([ctx.hero], map);
    if (sealed && !exit.door) continue;
    const waits = typeof storyLocked === "function" ? storyLocked(exit.map, exit.door) : "", door = exit.door && exitDoor(exit.map, exit.door);
    const shut = waits || (sealed ? LairExitSeal.MESSAGE : door && door.state !== "open" ? (door.locked ? "This door is locked." : "The door is closed. Open it first.") : "");
    out.push({ name: exit.name, to: publicRoomLabel(map, "another place"), x: (exit.area[0] + exit.area[2]) / 2, y: (exit.area[1] + exit.area[3]) / 2, area: exit.area, ...(shut ? { shut } : {}), ...(shut && !waits && !sealed && door && !door.locked ? { door: { x: exit.door[0], y: exit.door[1] } } : {}) });
  }
  return out.slice(0, 40);
}
// ----- "go there": a player's hero finds its own way round the walls (move { walk: true }) -----
// The squares of the map are searched from the hero's own square for the shortest way that no wall, closed door or other
// token stops, to the square asked for (near: to a free square beside it). The hero then walks it as ordinary moves, corner by
// corner, so everything a move does still happens (movement in a fight, terrain, an exit at the end), and stops at the first
// move that is refused or when a fight starts.
const WALK_SQUARES = 4000;
// strict: beside it only where nothing stands between (for a way out: never the far side of a wall)
function walkRoute(t, goal, near, every, strict) {
  const grid = thingGrid(t.map); if (!grid) return null;
  const size = grid.squareSizePx || grid.width / grid.squaresAcross; if (!(size > 0)) return null;
  const dx = size / grid.width, dy = size / grid.height, ox = (((grid.offsetXPx || 0) % size) / grid.width), oy = (((grid.offsetYPx || 0) % size) / grid.height);
  const cellOf = p => [Math.floor((p.x - ox) / dx), Math.floor((p.y - oy) / dy)], mid = ([c, r]) => ({ x: ox + (c + 0.5) * dx, y: oy + (r + 0.5) * dy });
  const inside = ([c, r]) => { const p = mid([c, r]); return p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1; }, key = ([c, r]) => c + "," + r;
  // (a wall between two squares is worked out once for a walk, whichever of the passes below asks; and a pass looks at no
  // more than WALK_SQUARES squares, so a place that cannot be walked to is refused quickly)
  const wall = moveBlocker(t), walls = new Map(), start = cellOf(t), end = cellOf(goal);
  const blocked = (a, b) => { const k = a.x + "," + a.y + ">" + b.x + "," + b.y; if (!walls.has(k)) walls.set(k, wall(a, b)); return walls.get(k); };
  // a friend's square is walked through and never stopped on (pals: the heroes' own squares, for a hero that walks)
  const friend = o => !!t.sheetId && !!o.sheetId && !isFoeToken(o), pals = new Set(state.tokens.filter(o => o !== t && o.map === t.map && !o.hidden && !o.down && friend(o)).map(o => key(cellOf(o))));
  // (a fallen monster lies underfoot, as where two tokens stand apart: its square is walked over and stood on)
  const taken = new Set(state.tokens.filter(o => o !== t && o.map === t.map && !o.hidden && !(o.hp <= 0 && !o.sheetId) && !friend(o)).map(o => key(cellOf(o))));
  // the squares of the other ways out are walked round: a hero on the way somewhere does not leave by accident
  // (a square is in a way out exactly as a move into it is judged: MapExits.over with half a square)
  const half = { x: dx / 2, y: dy / 2 }, data = exitData(), others = (data ? data.exits : []).filter(e => e.map === t.map && !MapExits.over(e, goal, half));
  const leaves = cell => { const p = mid(cell); return others.some(e => MapExits.over(e, p, half)); };
  // beside it: first a free square next to it with nothing between (a wall, a rail); where what is asked for stands walled
  // in (a relic on its pedestal), any free square next to it; and where none can be walked to, the nearest within two squares
  const beside = (cell, loose) => Math.max(Math.abs(cell[0] - end[0]), Math.abs(cell[1] - end[1])) <= (loose > 1 ? 2 : 1) && !taken.has(key(cell)) && !pals.has(key(cell)) && (loose > 0 || !blocked(mid(cell), { x: goal.x, y: goal.y }));
  if (!inside(start) || (!near && (!inside(end) || taken.has(key(end)) || pals.has(key(end))))) return null;
  let from, found = null;
  for (const loose of near && !strict ? [0, 1, 2] : [0]) {
    const arrived = cell => near ? beside(cell, loose) : cell[0] === end[0] && cell[1] === end[1];
    from = new Map([[key(start), null]]); const queue = [start];
    found = arrived(start) ? start : null;
    for (let i = 0; i < queue.length && !found && i < WALK_SQUARES; i++) {
      const at = queue[i];
      for (const [a, b] of [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const next = [at[0] + a, at[1] + b], k = key(next);
        if (from.has(k) || !inside(next) || taken.has(k) || leaves(next) || blocked(mid(at), mid(next))) continue;
        from.set(k, at);
        if (arrived(next)) { found = next; break; }
        queue.push(next);
      }
    }
    if (found) break;
  }
  if (!found) return null;
  const cells = []; for (let at = found; at; at = from.get(key(at))) cells.unshift(at);
  if (every) return cells.slice(1).map(mid); // (every square of the way, for a walk that goes only as far as a turn allows)
  // corners only: from each stop, the farthest square of the way that a straight walk reaches
  const way = []; let i = 0;
  while (i < cells.length - 1) {
    let j = cells.length - 1;
    while (j > i + 1 && (blocked(mid(cells[i]), mid(cells[j])) || pals.has(key(cells[j])) || cells.slice(i + 1, j).some(c => taken.has(key(c)) || leaves(c)))) j--;
    // (a stop is never a friend's square: the walk goes on past it to the next free one)
    while (j < cells.length - 1 && pals.has(key(cells[j]))) j++;
    way.push(mid(cells[j])); i = j;
  }
  return way;
}
function walkThere(t, a, sender) {
  const goal = { x: within(a.x, 0, 1, 0.5), y: within(a.y, 0, 1, 0.5) }, map = t.map, fighting = !!state.init[map];
  // a walk ordered to a way out always ends at it: where its own square cannot be stood on, the nearest that can be
  const data = a.near === true ? null : exitData(), out = (data && (data.exits.find(e => e.map === map && MapExits.inside(e, goal)) || data.exits.find(e => e.map === map && MapExits.over(e, goal, halfSquare(map))))) || null, began = { x: t.x, y: t.y };
  // (beside a way out only with nothing between the hero and it: a walk never ends by leaving through a wall. A way out
  // behind its own door that is shut, or that the story keeps shut, is walked up to all the same: the leave step then says
  // why the hero cannot go, and takes nobody through)
  const shut = !!(out && out.door && ((typeof storyLocked === "function" && storyLocked(out.map, out.door)) || ((exitDoor(out.map, out.door) || {}).state || "open") !== "open"));
  const way = walkRoute(t, goal, a.near === true) || (out ? walkRoute(t, goal, true, false, !shut) : null);
  if (!way) {
    // a friend stands on the very square: say who, instead of "no way"
    const h = halfSquare(map), pal = h && state.tokens.find(o => o !== t && o.map === map && o.sheetId && !o.hidden && !isFoeToken(o) && Math.abs(o.x - goal.x) <= h.x && Math.abs(o.y - goal.y) <= h.y);
    return { message: pal ? `${pal.name} is in the way. Ask them to move, or wait.` : "Your hero cannot find a way there. Walk closer first." };
  }
  let reply = { arrived: true };
  for (const step of way) {
    const told = act({ type: "move", id: t.id, x: step.x, y: step.y }, sender) || {};
    // in a fight, farther than this turn's movement reaches: the hero goes as far along the way as the turn allows
    if (fighting && /^You can only move \d+ more feet this turn\.$/.test(told.message || "")) {
      let moved = 0;
      for (const sq of walkRoute(t, goal, a.near === true || !!out, true, !!out && a.near !== true && !shut) || []) {
        act({ type: "move", id: t.id, x: sq.x, y: sq.y }, sender);
        if (Math.abs(t.x - sq.x) > 1e-9 || Math.abs(t.y - sq.y) > 1e-9) break;
        moved++;
      }
      return { ...reply, arrived: false, message: moved ? "You move closer." : told.message };
    }
    reply = { ...reply, ...told };
    if (told.went || t.map !== map) return reply;
    if (Math.abs(t.x - step.x) > 1e-9 || Math.abs(t.y - step.y) > 1e-9 || (!fighting && state.init[map])) return { ...reply, arrived: false };
  }
  const half = out && halfSquare(map);
  // (not when a step of the walk has already been answered by the way out: its question is up, or it said why not)
  if (out && !reply.went && !reply.left && !reply.message && !(state.leaveAsks || {})[t.sheetId] && !state.exitAsk && t.map === map && (!MapExits.over(out, t, half) || MapExits.over(out, began, half))) { const told = walkThrough(t, { x: t.x, y: t.y }, out); if (told) { reply = { ...reply, ...told }; save(); broadcastState(); } }
  return reply;
}
// A player's move of a hero's token has ended at t: an exit it walked into takes the hero (and companions) to the other map.
// was: where the move began. Answers what the player is told: { message } when the way is shut, { went: sheet id } when the
// hero has gone (their screen turns to that hero), or nothing.
// (ordered: the way out a walk was ordered to; the hero then stands as near it as can be walked, which counts as in it)
const halfSquare = map => { const g = typeof thingGrid === "function" && thingGrid(map), size = g && (g.squareSizePx || g.width / g.squaresAcross); return size > 0 ? { x: size / g.width / 2, y: size / g.height / 2 } : null; };
function walkThrough(t, was, ordered) {
  if (state.autoTravel === false) return null;
  const sh = t.sheetId && state.sheets.find(s => s.id === t.sheetId && !s.role);
  if (!sh || (sh.room || state.map) !== t.map) return null;
  const data = exitData(), exit = ordered || (data && MapExits.entered(data, t.map, was, t, halfSquare(t.map)));
  if (!exit) return null;
  if (exit.after && !((state.ending || {}).done || []).includes(exit.after)) return null; // a passage not yet opened
  // with no DM nobody walks out on friends in a fight that is starting or running: the group stays together until it is over
  if (fightHolds(sh, t.map)) { Object.assign(t, was); return { message: "Finish the fight first." }; }
  const waits = typeof storyLocked === "function" ? storyLocked(exit.map, exit.door) : "";
  if (waits) { Object.assign(t, was); return { message: waits }; }
  const door = exit.door && exitDoor(exit.map, exit.door);
  if (door && door.state !== "open") { Object.assign(t, was); return { message: door.locked ? "This door is locked." : "The door is closed." }; }
  // something to take still lies in plain sight on this map: whoever walks out is told once for each thing, and stays for now
  // (with no DM only, and once for a map: every thing still there is named in the one line)
  const lying = noDM() && typeof thingList === "function" && typeof CONTENT !== "undefined" && !(((state.leftSaid || {})[sh.id]) || []).includes(t.map) ? thingList().filter(x => x.map === t.map && x.kind === "item" && thingReachable(x)) : [];
  if (lying.length) {
    state.leftSaid = { ...(state.leftSaid || {}), [sh.id]: [...((state.leftSaid || {})[sh.id] || []), t.map].slice(-50) };
    Object.assign(t, was);
    const names = lying.map(x => "the " + x.name), all = names.length > 1 ? names.slice(0, -1).join(", ") + " and " + names.at(-1) : names[0], one = lying.length === 1;
    return { message: `Wait! ${all.charAt(0).toUpperCase() + all.slice(1)} ${one ? "is" : "are"} still here. Take ${one ? "it" : "them"} with you, or leave again to go without ${one ? "it" : "them"}.`, left: { name: lying[0].name, handle: thingHandle(lying[0]), x: lying[0].x, y: lying[0].y } };
  }
  let map = exit.to, at = exit.arrive;
  if (exit.closed && (exitDoor(exit.to, exit.closed.door) || {}).state === "closed") ({ to: map, arrive: at } = exit.closed);
  // the lair exit seal: a spot with no door (a trapdoor, a passage not yet there) simply does nothing while it holds
  if (typeof sealedDepartures === "function" && sealedDepartures([sh], map)) { if (!exit.door) return null; Object.assign(t, was); return { message: LairExitSeal.MESSAGE }; }
  // with no DM, whoever leaves asks the others of the group first ("Who's with me?")
  if (state.leaveAsks) delete state.leaveAsks[sh.id];
  // the one leaving chooses first: ask the others along, or go alone without a word
  const pick = typeof exitChoice === "function" ? exitChoice(sh, t, exit.stop, map, at) : null;
  if (pick) return pick;
  if (typeof askWhoComes === "function" && askWhoComes(sh, exit.stop, map, at)) return { message: "Who's with you? Waiting for an answer." };
  const asked = typeof askToLeave === "function" ? askToLeave(sh, t, exit.stop, map, at) : null;
  if (asked) { if (asked.back) Object.assign(t, was); return { message: asked.message }; }
  return leaveFor(sh, exit.stop, map, at);
}
// a hero walks on to another map: the road rolled or met on the way, the move itself and what is told
function leaveFor(sh, stop, map, at, came = [], quiet = false) {
  // whoever is there already and whoever is going now: nobody else is counted
  const going = [sh, ...came, ...state.sheets.filter(s => !s.role && s !== sh && !came.includes(s) && s.room === map)];
  let ahead = walkTravel(sh, stop, map, at, going);
  // a first arrival always meets something, also on a road this journey takes no roll for
  if (!ahead && state.autoFight !== false && !(state.rolledRooms || []).includes(map) && encounterTable(map)) ahead = encounterAhead(map, going, at ? { x: [at.x?.[0] ?? at.x], y: [at.y?.[0] ?? at.y] } : null);
  const hush = typeof sneakLeaves === "function" && sneakLeaves(sh, quiet, came); // gone alone without a word: the DM alone is told
  moveHero(sh, map, at || undefined);
  chat(hush ? { sys: true, secret: true, text: `🔒 ${sh.name} slips away to ${publicRoomLabel(map, "another room")} without a word.` } : { sys: true, text: `${sh.name} goes to ${publicRoomLabel(map, "another room")}.` });
  for (const o of came) { moveHero(o, map, at || undefined); chat({ sys: true, text: `${o.name} goes with ${sh.name}.` }); }
  encounterArrives(ahead);
  return { went: sh.id };
}
// ----- creatures with forms (engine/creature-forms.js, engine/map-regions.js) -----
// campaign.json "creatureForms" names a creature's forms; the DM marks regions with tags on a map in the Map Builder (the map's
// room setup, "regions", the DM's alone). A token of such a creature that ends a move, or is put down, in a region whose tag
// names another of its forms changes form on the same token: picture, name and form, nothing else. Its hit points,
// conditions, effects (kept by token id), concentration and initiative place stay as they are; its initiative entry takes
// the new name. The DM is told in the log; the players, only when the token is shown, their hero is in that room and can see it.
DM_ACTIONS.add("creatureForm");
function formRegions(map) { try { return resolvedMapConfig(map).configuration?.regions || []; } catch { return []; } }
function formChanged(t, said) {
  if (t.stat) delete t.stat.influence; // (engine/creature-profiles.js) the influence the DM chose belongs to the form it left
  for (const it of Object.values(state.init || {})) for (const o of it.order || []) if (o.tokenId === t.id) o.name = t.name;
  chat({ sys: true, secret: true, text: "🔒 " + said.dm });
  if (!t.hidden) chat({ sys: true, text: said.players, at: t.map }, { parts: [[[t.id]]] });
}
function formMoved(t, from) {
  if (typeof CREATURE_FORMS === "undefined" || !CREATURE_FORMS.length) return; // (tests run act on its own)
  const regions = formRegions(t.map); if (!regions.length) return;
  const change = CreatureForms.onMove(t, from, { x: t.x, y: t.y }, regions, CREATURE_FORMS);
  if (change) return formChanged(t, CreatureForms.apply(t, change, n => crypto.randomInt(1, n + 1)));
  // regions with different tags overlap where it stopped: no change, and the DM is told
  if (CreatureForms.identify(t, CREATURE_FORMS) && !(t.form && t.form.auto === false) && MapRegions.overlapAt(regions, { x: t.x, y: t.y }))
    chat({ sys: true, secret: true, text: `🔒 ${t.name} stands where regions of different elements overlap: its form was not changed.` });
}
// The start of a turn in a room's initiative: a living creature whose form has an entry roll rolls it again (the Convergence
// form's influence for that turn). The DM is told the die; players who can see the token, the result's name alone.
function formTurn(map) {
  if (typeof CREATURE_FORMS === "undefined" || !CREATURE_FORMS.length) return;
  const it = state.init && state.init[map], o = it && !it.waiting && it.order[it.turn], t = o && state.tokens.find(t => t.id === o.tokenId && t.map === map);
  const said = t && CreatureForms.turnRoll(t, CREATURE_FORMS, n => crypto.randomInt(1, n + 1)); if (!said) return;
  if (t.stat) delete t.stat.influence; // a new roll: the influence the DM chose for the last one is forgotten
  chat({ sys: true, secret: true, text: "🔒 " + said.dm });
  if (!t.hidden && said.players) chat({ sys: true, text: said.players, at: t.map }, { parts: [[[t.id]]] });
}
function formAction(a) {
  const t = state.tokens.find(t => t.id === a.id); if (!t) throw Error("That token is no longer on the map.");
  if (Object.keys(a).some(k => !["type", "id", "form", "auto", "role", "who", "connection"].includes(k))) throw Error("creatureForm takes id, form and auto.");
  const who = typeof CREATURE_FORMS === "undefined" ? null : CreatureForms.identify(t, CREATURE_FORMS); if (!who) throw Error(`${t.name} is not a creature with forms in this campaign.`);
  if (a.auto !== undefined && typeof a.auto !== "boolean") throw Error("auto is true or false.");
  if (a.form === undefined && a.auto === undefined) throw Error("Give a form or auto.");
  let next = null;
  if (a.form !== undefined) { next = who.creature.forms.find(f => f.tag === a.form); if (!next) throw Error(`${who.creature.creature} has no form "${String(a.form).slice(0, 40)}".`); }
  if (next && !(who.form && who.form.tag === next.tag)) formChanged(t, CreatureForms.apply(t, { creature: who.creature, from: who.form, to: next, manual: true }, n => crypto.randomInt(1, n + 1)));
  // a creature in no form yet (its own picture) that only has its automatic change switched keeps no form: no tag
  if (!t.form || t.form.creature !== who.creature.creature) t.form = { creature: who.creature.creature, ...(next || who.form ? { tag: (next || who.form).tag } : {}), auto: true };
  if (a.auto !== undefined) t.form.auto = a.auto;
  return { message: `${t.name}: ${t.form.auto ? "changes form by region" : "automatic form change is off"}.` };
}
// ----- creature profiles of the pack (engine/creature-profiles.js) -----
// A campaign pack may bring the statistics of its own creatures, content/monster-profiles/*.json: stat lines by level, attacks,
// powers and, for a creature with forms, what each form changes. Such a creature is never built by client/scaling.js. Its
// level is chosen when the fight starts in its room (initiative is rolled, or its first attack or power) and kept on the token
// from then on, t.stat: the campaign's locked level when there is one (monsterL), else the average level of the heroes in
// that room, else the party's. A later level-up changes nothing for it; the DM may choose again (monsterLevel). The token's hit
// points and armor class become the profile's then (damage already taken stays taken) and the DM is told in the log. t.stat and
// t.temp (temporary hit points) are the DM's alone (viewFor). Files are read once per campaign folder; a bad one is left out.
DM_ACTIONS.add("monsterLevel"); DM_ACTIONS.add("monsterPower"); DM_ACTIONS.add("monsterTrack");
function packProfiles() {
  if (typeof CONTENT === "undefined" || typeof path === "undefined") return { by: {}, list: [] }; // (tests run act on its own)
  const kept = packProfiles.cache; // (a function's own field: the catalog is read before this part of the file runs)
  if (kept && kept.content === CONTENT) return kept;
  const by = {}, list = [], dir = path.join(CONTENT, "content", "monster-profiles");
  let files = []; try { files = fs.readdirSync(dir).filter(f => f.endsWith(".json")).sort().slice(0, 200); } catch {}
  for (const f of files) {
    try {
      if (fs.statSync(path.join(dir, f)).size > 400000) throw Error("the file is too large");
      const data = CreatureProfiles.check(JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")), m => console.error(`content/monster-profiles/${f}: ${m}`)); if (!data) continue;
      for (const k of ["note", "powersNote", "token"]) if (data[k] && !safeJoin(CONTENT, data[k])) delete data[k];
      const e = { file: f, url: enc("content/monster-profiles/" + f), data }; list.push(e);
      for (const n of [data.name, ...data.tokenNames]) { const k = CreatureProfiles.key(n); if (!by[k]) by[k] = e; }
    } catch (e) { console.error(`content/monster-profiles/${f} was not used: ${e.message}`); }
  }
  return packProfiles.cache = { content: CONTENT, by, list };
}
// how wide the monster list puts a pack creature down: a profile whose type starts Large, Huge or Gargantuan gives { size: 2, 3 or 4 }
function packSize(p) {
  const m = /^\s*(large|huge|gargantuan)\b/i.exec(String((p && p.type) || ""));
  return m ? { size: { large: 2, huge: 3, gargantuan: 4 }[m[1].toLowerCase()] } : {};
}
// creatures with a profile and no note in Monsters/ (a final boss kept elsewhere) join the DM's monster list
function packListed(monsters) {
  for (const e of packProfiles().list) {
    const p = e.data; if (monsters.some(m => Scaling.key(m.name) === Scaling.key(p.name))) continue;
    monsters.push({ name: p.name, villain: false, essence: null, note: p.note ? enc(p.note) : null, lair: null, token: p.token ? enc(p.token) : null, profile: e.url, pack: true, ...packSize(p),
      ...(p.tokenNames[0] ? { tokenName: p.tokenNames[0] } : {}) });
  }
}
// The profile of a campaign monster's token: by the creature it is a form of, else by its name ("Hollow Spirit 2"), else by
// the longest creature name its own name begins with ("Corrupted Elf - Spirit Form" under a picture that is not a form's).
function packProfileFor(t) {
  if (!t || !isFoeToken(t)) return null;
  const { by, list } = packProfiles(); if (!list.length) return null;
  const who = typeof CREATURE_FORMS !== "undefined" && CREATURE_FORMS.length ? CreatureForms.identify(t, CREATURE_FORMS) : null;
  let e = (who && by[CreatureProfiles.key(who.creature.creature)]) || by[CreatureProfiles.key(t.name)];
  if (!e) {
    const n = String(t.name || "").toLowerCase(); let best = 0;
    for (const x of list) for (const c of [x.data.name, ...x.data.tokenNames].map(s => s.toLowerCase()))
      if (c.length > best && n.startsWith(c) && !/[a-z]/.test(n[c.length] || "")) { best = c.length; e = x; }
  }
  return e ? e.data : null;
}
// The tag of the form a token is in (a token put down in a form it never changed carries no t.form): by its picture, else by
// its name ("Corrupted Elf - Fire Form").
function packForm(t) {
  const forms = typeof CREATURE_FORMS !== "undefined" ? CREATURE_FORMS : [], who = forms.length ? CreatureForms.identify(t, forms) : null;
  if (who && who.form) return who.form.tag;
  const n = String(t.name || "").toLowerCase();
  for (const c of forms) for (const f of c.forms) if (n === (c.creature + " - " + f.name).toLowerCase()) return f.tag;
  return undefined;
}
// The level a fight in this room is played at, and how many heroes are in it.
function fightLevel(map) {
  const heroes = state.sheets.filter(s => !s.role), here = heroes.filter(s => (s.room || state.map) === map);
  const whole = typeof encounterData === "function" && encounterData()?.level === "campaign" && heroes.length;
  // with no DM one hero far ahead of the others does not lift the fight above what they can take: the lower of the average
  // level and the middle one (an even party: the same number)
  const level = list => (alone() ? Math.min(averageLevel(list), middleLevel(list)) : averageLevel(list));
  return { L: state.campaign.lockL || (whole ? level(heroes) : here.length ? level(here) : alone() && heroes.length ? level(heroes) : partyL()), heroes: (here.length ? here : heroes).length };
}
function middleLevel(list) {
  const v = list.map(s => Number(s.level) || 1).sort((a, b) => a - b), m = v.length >> 1;
  return Math.max(1, Math.floor(v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2));
}
// One or two heroes at a table with no DM meet a third, or two thirds, of a fight that is written for three: a creature's
// hit points (never under what the game start gave its token, never over what is written) and the damage it deals. Three
// heroes or more, or a DM at the table: as written. Kept on the token (t.stat.ease, t.stat.floor) for as long as its level is.
function packEase(t, share, floor) {
  if (!t.stat || !(share > 0 && share < 1) || !Number.isFinite(t.hpMax)) return "";
  const lost = Number.isFinite(t.hp) ? Math.max(0, t.hpMax - t.hp) : 0, hp = Math.min(t.hpMax, Math.max(1, floor || 0, Math.round(t.hpMax * share)));
  t.stat.ease = share; if (floor) t.stat.floor = floor;
  t.hpMax = hp; t.hp = t.hp <= 0 ? 0 : Math.max(1, hp - lost);
  return ` Few heroes here: HP ${t.hp}/${t.hpMax}, and its damage is multiplied by ${share.toFixed(2)}.`;
}
// With no DM and three heroes or more in its fight, a guardian or boss (a placed creature whose profile has legendary powers)
// makes its attacks as well as its power in a turn: a power alone, one a round, was a few points against four heroes and the
// fight was over before its attacks came. One or two heroes, or a DM at the table: as before.
function bossAlso(t) {
  if (t.encounter || !alone() || state.autoFight === false || (t.stat && t.stat.ease)) return false;
  const p = packProfileFor(t);
  return !!p && (p.powers || []).some(w => w.kind === "legendary") && fightLevel(t.map).heroes >= 3;
}
// A guardian or boss met with nobody at its side (its helpers fell at the door before it woke) calls some back: with no DM and
// three heroes or more, on the second round of its fight, once in a game for each map, never more than one for each hero.
function bossHelp() {
  if (!alone()) return;
  for (const [map, it] of Object.entries(state.init || {})) {
    if (!it.auto || it.waiting || !(it.round >= 2) || (state.bossHelped || []).includes(map)) continue;
    const boss = state.tokens.find(t => t.map === map && (it.foes || []).includes(t.id) && standing(t) && bossAlso(t)); if (!boss) continue;
    const tables = encounterTables(map).filter(t => !t.maps[map].area); if (!tables.length) continue;
    state.bossHelped = [...(state.bossHelped || []), map];
    const here = state.tokens.filter(t => t.map === map && !t.hidden && (heroSheetOf(t) || {}).hp > 0);
    const need = fightLevel(map).heroes - state.tokens.filter(t => t.map === map && isFoeToken(t) && t.encounter && standing(t) && !t.waits).length;
    if (need < 2 || !here.length) continue;
    fightSay(`${EncounterPlay.capital(spoken(boss))} calls for help!`, map);
    const level = (boss.stat || {}).L || fightLevel(map).L, from = { x: here[0].x, y: here[0].y };
    for (let i = 0; i < Math.floor(need / 2); i++) encounterArrives({ table: tables[0], map, level, parts: Encounters.generateAll(tables, map, { level, heroes: 1, from, sure: true, ...openGround(map, { x: [from.x], y: [from.y] }) }, k => crypto.randomInt(1, k + 1), "roaming") });
  }
}
// More heroes have come to where an eased creature stands (one went ahead, the others followed): it is the fight for that
// many now, with the damage it took. Three or more: as written.
function easeWatch() {
  if (!alone()) return;
  for (const t of state.tokens) {
    if (!t.stat || !(t.stat.ease > 0) || !isFoeToken(t) || !standing(t)) continue;
    const n = fightLevel(t.map).heroes, p = n > t.stat.heroes ? packProfileFor(t) : null; if (!p) continue;
    const lost = Number.isFinite(t.hp) ? Math.max(0, t.hpMax - t.hp) : 0, { L, floor } = t.stat;
    delete t.stat; t.hp = t.hpMax; // (its numbers are taken anew: what it lost is taken off again below)
    CreatureProfiles.lock(t, p, { L, heroes: n });
    if (n < 3) packEase(t, n / 3, floor); else if (floor) t.stat.floor = floor;
    t.hp = Math.max(1, t.hpMax - lost);
    chat({ sys: true, secret: true, text: `🔒 ${t.name}: ${n} heroes are here now: HP ${t.hp}/${t.hpMax}${n < 3 ? "" : ", as written"}.` });
  }
}
const eased = (t, n) => (t && t.stat && t.stat.ease > 0 && t.stat.ease < 1 ? Math.max(1, Math.round(n * t.stat.ease)) : n);
function packLock(t, p, level) {
  const f = fightLevel(t.map), old = t.stat || {};
  const floor = old.floor || (!Number.isInteger(old.L) && !t.encounter && Number.isFinite(t.hpMax) ? t.hpMax : 0);
  const share = old.ease || (alone() && state.autoFight !== false && f.heroes < 3 ? f.heroes / 3 : 0);
  const text = CreatureProfiles.lock(t, p, { L: level || f.L, heroes: f.heroes });
  chat({ sys: true, secret: true, text: "🔒 " + text + packEase(t, share, floor) });
}
// A token's numbers for a roll. A form of several influences whose roll named none takes one of them by itself, so no damage
// waits for a choice; the DM may still change it on the creature's card.
function packShown(t, p) {
  const s = CreatureProfiles.tokenStats(t, p, undefined, packForm(t));
  if (!s.choosing || !(s.influences || []).length || !CreatureProfiles.tracked(t)) return s;
  t.stat.influence = s.influences[crypto.randomInt(s.influences.length)];
  chat({ sys: true, secret: true, text: `🔒 ${t.name} takes the ${t.stat.influence} influence.` });
  return CreatureProfiles.tokenStats(t, p, undefined, packForm(t));
}
// Initiative is rolled in a room (or one token joins it): each creature with a profile that has no level yet takes the fight's.
function packFightStarts(map, only) {
  if (!state.campaign.lockL && !state.sheets.some(s => !s.role)) return; // no hero in the game and no locked level: there is no level to take yet
  for (const t of only ? [only] : state.tokens.filter(t => t.map === map)) { const p = packProfileFor(t); if (p && !CreatureProfiles.tracked(t)) packLock(t, p); }
}
function packInit(t) { const p = packProfileFor(t); return p ? CreatureProfiles.stats(p, 1).init : null; }
// A monster of the list at the level a fight in this room would have (an encounter built before initiative).
function packStats(name, map) {
  const all = packProfiles(); if (!all.list.length) return null;
  const e = all.by[CreatureProfiles.key(name)], f = fightLevel(map);
  return e ? CreatureProfiles.stats(e.data, f.L, { heroes: f.heroes }) : null;
}
// The attack the DM rolls for a token (monsterCombatRoll { attack? }): null when the token has no pack profile.
function packAttack(t, a) {
  const p = packProfileFor(t); if (!p) return null;
  if (!CreatureProfiles.tracked(t)) packLock(t, p);
  const s = packShown(t, p), at = a.attack === undefined || a.attack === "" ? s.attackList[0] : s.attackList.find(x => x.name === a.attack);
  if (!at) throw Error(`${t.name} has no attack "${String(a.attack).slice(0, 60)}".`);
  if (!at.expr) throw Error(`${at.name} has no damage dice at level ${s.L} in the profile.`);
  const typeText = [at.damageType, at.extraType ? "the added part " + at.extraType : ""].filter(Boolean).join(", ");
  return { L: s.L, atk: at.bonus, dmg: at.expr, name: at.name, type: at.damageType, typeText };
}
function packAction(a, who) {
  const say = text => { chat({ sys: true, secret: true, text: "🔒 " + text }); return { message: text }; };
  if (a.type === "monsterLevel") {
    if (a.level !== undefined && !(Number.isInteger(a.level) && a.level >= 1 && a.level <= 20)) throw Error("level is 1 to 20.");
    const list = (a.tokenId ? state.tokens.filter(t => t.id === a.tokenId) : state.tokens.filter(t => t.map === a.map)).map(t => [t, packProfileFor(t)]).filter(x => x[1]);
    if (!list.length) throw Error("No creature with a profile to choose a level for.");
    for (const [t, p] of list) packLock(t, p, a.level);
    return { message: `Level chosen for ${list.length} ${list.length > 1 ? "creatures" : "creature"}.` };
  }
  const t = state.tokens.find(t => t.id === a.tokenId); if (!t || !isFoeToken(t)) throw Error("That is not a monster token on the map.");
  const p = packProfileFor(t);
  if (a.type === "monsterTrack") {
    if (!p && ["pools", "used", "influence"].some(k => a[k] !== undefined)) throw Error(`${t.name} has no creature profile: only its temporary hit points are kept.`);
    return say(CreatureProfiles.adjust(t, p, a, packForm(t)));
  }
  if (!p) throw Error(`${t.name} has no creature profile.`);
  if (!CreatureProfiles.tracked(t)) packLock(t, p);
  if (a.spell !== undefined) return say(CreatureProfiles.castSpell(t, p, String(a.spell), { spellLevel: a.spellLevel, form: packForm(t) }).text);
  const r = CreatureProfiles.usePower(t, p, String(a.power), { undo: a.undo === true, form: packForm(t) }), w = r.power, out = say(r.text);
  if (a.undo !== true && w.expr) { const d = roll(w.expr); if (d) chat({ who, roll: d, label: `${t.name}: ${w.name} damage${w.damageType ? ", " + w.damageType : ""}${w.attack ? " (on a hit)" : ""}`, secret: true }); }
  return out;
}
// ----- monsters left behind -----
// A campaign monster's token: placed from the monster list or by an encounter. Never a hero, an NPC, a companion or any token with a sheet.
function isFoeToken(t) { return !t.sheetId && (t.kind === "monster" || t.kind === "villain"); }
function dropTokens(gone) {
  if (!gone.length) return;
  const ids = new Set(gone.map(t => t.id));
  state.tokens = state.tokens.filter(t => !ids.has(t.id));
  for (const it of Object.values(state.init || {})) initDrop(it, o => ids.has(o.tokenId));
}
function removeDefeated(map) {
  const gone = state.tokens.filter(t => t.map === map && isFoeToken(t) && Number.isFinite(t.hp) && t.hp <= 0);
  dropTokens(gone);
  if (gone.length) chat({ sys: true, secret: true, text: `🔒 Removed ${gone.length} defeated ${gone.length > 1 ? "monsters" : "monster"}: ${gone.map(t => t.name).join(", ")}.` });
  return gone.length;
}
// When the clock strikes: a lair the heroes visited and have all left loses its monster tokens and its initiative tracker.
// A room with a hero in it (by sheet or by token) is never touched, nor is a room no encounter was built in: the DM may be preparing it.
function clearEmptyLairs() {
  const heroes = state.sheets.filter(sh => !sh.role), heroIds = new Set(heroes.map(sh => sh.id));
  const cleared = [];
  for (const room of catalog().maps) {
    const visit = (state.visits || {})[room.name];
    if (!visit || visit.open !== false) continue;
    if (heroes.some(sh => sh.room === room.url) || state.tokens.some(t => t.map === room.url && (t.kind === "player" || heroIds.has(t.sheetId)))) continue;
    const gone = state.tokens.filter(t => t.map === room.url && isFoeToken(t));
    const fight = !!(state.init || {})[room.url];
    if (!gone.length && !fight) continue;
    dropTokens(gone); if (fight) delete state.init[room.url];
    cleared.push(`${room.name} (${gone.length})`);
  }
  if (cleared.length) chat({ sys: true, secret: true, text: `🔒 Monsters cleared from lairs the heroes have left: ${cleared.join(", ")}.` });
  return cleared.length;
}
// ----- the villain's Essence powers (engine/villain-powers.js; content/villain-powers.json) -----
// Once the toll has rung, the five types that summoned the villain decide what he can do. The table plays what the campaign's
// file gives each type; a DM who runs the fight by hand is not held to it.
var villainFile; // var: read by functions that may run before this line is reached
function villainData() {
  if (typeof CONTENT === "undefined" || typeof VillainPowers === "undefined") return null;
  const file = path.join(CONTENT, VillainPowers.FILE);
  let at = -1; try { at = fs.statSync(file).mtimeMs; } catch { return null; }
  if (villainFile && villainFile.key === file + "|" + at) return villainFile.data;
  let data = null;
  try { data = VillainPowers.normalize(JSON.parse(fs.readFileSync(file, "utf8"))); } catch (e) { console.error(VillainPowers.FILE + " was not used: " + e.message); }
  villainFile = { key: file + "|" + at, data };
  return data;
}
function villainKit(t) {
  const all = t && t.kind === "villain" && state.campaign.finale && state.campaign.finale.types;
  const data = all && villainData();
  if (!data) return null;
  const types = t.suppressed ? all.filter(x => !t.suppressed[x]) : all; // a smashed vial stops its power for a while
  const u = villainBase(t), kit = VillainPowers.build(data, types, u);
  return u.budget ? VillainPowers.limit(kit, u) : kit;
}
// his own numbers: those of the fair fight for the heroes who met him when the table set him down, else the campaign's old ones
function villainBase(t) { return t && t.group ? Scaling.villain(t.group.L, t.group.P) : Scaling.umbraeth(monsterL()); }
// A lair group's powers under the fair-fight ruling: the whole group has one use of an area or condition power in a fight;
// its damage is the group's own, a condition holds one hero for one round.
function groupMoves(t, moves) {
  if (!t.group || t.kind === "villain") return moves;
  const it = (state.init || {})[t.map]; if (it && it.groupPower) return [];
  const g = Scaling.group(t.group.L, t.group.P, t.group.N);
  return Scaling.fit(moves, g);
}
// What a blow does to him: fire and acid stop his wounds closing on his next turn, the light the host let in doubles radiant
// damage for a round, and weapons that are not magical do half while an Essence makes him so.
function villainTaken(target, amount, type, o) {
  const kit = amount > 0 ? villainKit(target) : null; if (!kit || !target.group) return amount;
  const kind = String(type || "").toLowerCase().split(/[ ,]/)[0], it = (state.init || {})[target.map];
  if (kit.stops.includes(kind)) target.seared = true;
  if (kind === "radiant" && it && target.lit === it.round) amount *= 2;
  if (kit.weapons && o.weapon && ["bludgeoning", "piercing", "slashing"].includes(kind) && !/\+\d|magic|silver|holy|blessed/i.test(o.name || "")) {
    amount = Math.floor(amount / 2);
    if (!target.toldWeapons) { target.toldWeapons = true; fightSay(`Plain weapons only half bite into ${spoken(target)}.`, target.map); }
  }
  return amount;
}
// once a round a hero who hits him from close by is hurt in turn (half on a save)
function villainBack(target, token, sh) {
  const kit = villainKit(target), it = kit && kit.back && target.group && (state.init || {})[target.map];
  if (!it || target.backRound === it.round || !standing(target) || !(sh.hp > 0)) return "";
  target.backRound = it.round;
  const move = { name: kit.back.name, abil: kit.back.abil, dc: kit.back.dc, dice: kit.back.dice, type: kit.back.type, half: true, magic: true };
  return ` ${kit.back.name}: ` + Powers.suffer(sh, token, move, Powers.save(sh, token, move), roll(kit.back.dice).total);
}
// The vials a hero may smash at him: a bottled Essence of a type that summoned him, carried by this hero or by nobody. One of
// each type is offered.
function villainVials(target, sh) {
  const c = state.campaign, f = c.finale, data = target.kind === "villain" && target.group && f && f.stage === "summoned" && f.types ? villainData() : null;
  if (!data) return [];
  const seen = new Set();
  return (c.essenceLedger || []).filter(e => e.status === "bottled" && f.types.includes(e.type) && data.powers[e.type] && (!e.holder || e.holder === sh.id) && !seen.has(e.type) && seen.add(e.type))
    .map(e => ({ id: e.id, type: e.type, power: data.powers[e.type].power }));
}
function villainSmash(target, sh, v) {
  const c = state.campaign, e = (c.essenceLedger || []).find(x => x.id === v.id && x.status === "bottled");
  if (!e) return "That vial is gone.";
  e.status = "destroyed"; CampaignLedger.sync(c);
  (target.suppressed = target.suppressed || {})[v.type] = 1;
  // what the power had raised falls with it
  const raised = state.tokens.filter(k => k.raisedBy === target.id), kit = villainKit(target);
  if (raised.length && !(kit && kit.summon)) { for (const k of raised) initDrop(state.init[target.map], o => o.tokenId === k.id); dropTokens(raised); }
  return `${sh.name} smashes the vial of ${v.type}! ${v.power} is stopped until the end of ${spoken(target)}'s next turn.`;
}
// the rider of this round's one empowered hit, each of his riders in its turn; null once the round has had one
function villainRider(t, it) {
  const kit = villainKit(t);
  if (!kit || !kit.riders.length || t.riderRound === it.round) return null;
  if (kit.total && (it.order[it.turn] || {}).powered) return null; // a burst and an empowered hit never come in one turn
  t.riderRound = it.round;
  return VillainPowers.rotate(kit.riders, it.round)[0];
}
// health an Essence gives back: never above his full health, and in one round never more than his level allows
function villainHeal(t, it, amount, fallen) {
  const kit = amount > 0 && villainKit(t); if (!kit || !(t.hp > 0 || fallen)) return "";
  if (!t.healed || (!kit.total && t.healed.round !== it.round)) t.healed = { round: it.round, n: 0 }; // one budget for the whole fight under the fair-fight ruling
  const n = Math.max(0, Math.min(amount, kit.healCap - t.healed.n, t.hpMax - t.hp));
  if (!n) return "";
  t.healed.n += n; t.hp += n;
  return ` ${EncounterPlay.capital(spoken(t))} draws ${n} health back.`;
}

// his first claw of a turn against a hero who is already hurt is rolled twice
function villainFrenzy(t, sh, it) {
  const kit = villainKit(t);
  if (!kit || !kit.frenzy || t.frenzyRound === it.round || !(sh.hp < sh.hpMax)) return false;
  t.frenzyRound = it.round; return true;
}
// what else a hit of his does: on a critical hit a frenzy gives health back; once a round the hit asks a saving throw
function villainStrike(t, it, sh, token, critical) {
  const kit = villainKit(t); if (!kit) return "";
  let out = critical && kit.frenzy ? villainHeal(t, it, kit.frenzy.heal) : "";
  if (kit.strikes.length && t.strikeRound !== it.round) {
    t.strikeRound = it.round;
    const move = VillainPowers.rotate(kit.strikes, it.round)[0], res = Powers.save(sh, token, move);
    out += ` ${move.name}: ` + Powers.suffer(sh, token, move, res, 0);
  }
  return out;
}
// the first attack on him each round by a hero close by loses a die (never a natural 20 or 1)
function villainJinx(target, token) {
  const kit = villainKit(target), it = kit && kit.luck && (state.init || {})[target.map];
  if (!it || target.jinxRound === it.round || EncounterPlay.feet(target, token, fightGrid(target.map)) > kit.luck.feet) return 0;
  target.jinxRound = it.round;
  const n = crypto.randomInt(1, kit.luck.die + 1);
  fightSay(`${kit.luck.name}: bad luck takes ${n} from the roll.`, target.map);
  return n;
}
// a blow that would hit may tear through one of his false shapes instead; that shape is gone
function villainCopy(target) {
  const kit = villainKit(target); if (!kit || !kit.copies) return false;
  if (target.copies === undefined) target.copies = kit.copies;
  if (!(target.copies > 0) || crypto.randomInt(1, 21) < VillainPowers.COPY[target.copies]) return false;
  target.copies--;
  fightSay(`The blow tears through a false shape of ${spoken(target)}: it fades${target.copies ? "" : ", and no other is left"}.`, target.map);
  return true;
}
// a creature of the campaign rises beside him, one at a time, as often as his tier allows
function villainSummon(t, it) {
  const kit = villainKit(t); if (!kit || !kit.summon || (t.summoned || 0) >= kit.summon.uses) return;
  if (state.tokens.some(k => k.map === t.map && k.raisedBy === t.id && standing(k))) return;
  const m = catalog().monsters.find(k => k.name === kit.summon.monster); if (!m) return;
  t.summoned = (t.summoned || 0) + 1;
  const L = t.group ? t.group.L : monsterL(), g = Scaling.group(L, 1, 1);
  const k = { id: crypto.randomUUID(), url: m.token || "/minion.svg", name: m.name, kind: "monster", owner: "", sheetId: "", map: t.map,
    ...freeSquare(t.map, t.x, t.y, state.tokens.filter(x => x.map === t.map)), size: 1, hidden: false, conds: [], hpMax: g.hp, hp: g.hp, group: { L: g.L, P: 1, N: 1 }, raisedBy: t.id };
  roomFor("tokens", state.tokens.length); state.tokens.push(k);
  monsterReady(k); it.foes?.push(k.id);
  const cur = it.order[it.turn]; it.order.push(initEntry(k)); initResort(it, cur);
  fightSay(`${kit.summon.name}: ${EncounterPlay.capital(spoken(t))} calls, and a ${m.name} claws its way up beside him!`, t.map);
}

// ----- the night that plays by itself with no DM (engine/night-run.js; content/no-dm-night.json) -----
// A campaign with a Devil's Die table may say how its night goes when nobody is the DM. Then the table does what the DM would:
// the host's welcome and the first candy; the die, rolled when every hero stands around it (the door is told, and a lair visited
// this night is not rolled again while another is left; how many wait behind it is told as the group steps in, the twist is
// not); the lair's own monsters at the heroes' average level, seen once a hero has them in view;
// the Essence of a cleared lair and the save that bottles it; the clue and the level of each new count; candy, a short rest
// and the clock; the summoning at five, the final fight, and the words of whichever ending comes. state.night keeps where it is.
var nightFile; // var: read by functions that may run before this line is reached
function nightData() {
  if (typeof CONTENT === "undefined" || typeof NightRun === "undefined") return null; // (tests run act on its own)
  const file = path.join(CONTENT, NightRun.FILE);
  let at = -1; try { at = fs.statSync(file).mtimeMs; } catch { return null; }
  if (nightFile && nightFile.key === file + "|" + at) return nightFile.data;
  let data = null;
  try { data = NightRun.normalize(JSON.parse(fs.readFileSync(file, "utf8"))); } catch (e) { console.error(NightRun.FILE + " was not used: " + e.message); }
  nightFile = { key: file + "|" + at, data };
  return data;
}
// the final fight of such a night, or its end: nobody is carried home from there
const nightFinale = () => !!nightOn() && !!state.campaign.finale;
const nightOn = () => (state.autoStory !== false && catalog().doors.length ? nightData() : null);
function nightRun() {
  const N = nightOn(); if (!N) return false;
  const c = state.campaign, hall = mapUrlOf(N.hall) || summoningRoom(), n = state.night = state.night || {};
  if (n.out) { n.outs = [n.out]; delete n.out; } // a game saved when the heroes always went as one group
  const heroes = state.sheets.filter(sh => !sh.role && sheetToken(sh)), playing = atScreen(heroes);
  if (!playing.length) return false;
  const press = a => act(a, TABLE), inHall = sh => mapOfHero(sh) === hall, up = sh => sh.hp > 0;
  const say = text => { if (text) chat({ sys: true, text }); };
  const tell = (text, to = heroes) => { if (!text) return; tellGrant("said", N.host + "\n" + text, to); chat({ sys: true, text: `💬 ${N.host}: "${text}"` }); };
  const types = () => CampaignLedger.bottledTypes(c);
  // the night is over: the last words, once
  if (CampaignLedger.over(c)) {
    if (n.ended) return false;
    n.ended = c.finale.stage; delete n.outs;
    if (state.init[hall]) { endFight(hall); fightTidy(hall); }
    if (n.ended !== "victory") for (const t of state.tokens.filter(t => t.kind === "villain" && t.map === hall)) t.hidden = true;
    tell(N.endings[n.ended]); n.now = N.words.now.over;
    return true;
  }
  // the final fight: the villain steps out, and it ends when he falls or the last hero does
  if (CampaignLedger.summoned(c)) {
    const boss = state.tokens.find(t => t.kind === "villain" && t.map === hall);
    if (!boss) return false;
    if (villainDown()) { press({ type: "campaignEnd", outcome: "victory" }); return true; }
    if (heroes.every(sh => !up(sh))) { press({ type: "campaignEnd", outcome: "defeat" }); return true; }
    if (!boss.hidden) { const it = state.init[hall]; return !!it && nightAid(N, n, boss, it, heroes); }
    { const P = heroes.filter(up).length || 1, u = Scaling.villain(monsterL(), P); boss.group = { L: u.L, P }; boss.hpMax = boss.hp = u.hp; }
    boss.hidden = false; n.now = N.words.now.finale;
    { const data = villainData(), kit = data && villainKit(boss); if (kit) say(VillainPowers.shape(data, kit, boss.name)); }
    if (state.calm) delete state.calm[hall];
    if (state.autoFight !== false && !state.init[hall]) startFight(hall, [boss], `${boss.name} stands in the hall.`);
    return true;
  }
  // whoever comes into the hall for the first time is welcomed; before the first door, with a first candy
  const fresh = heroes.filter(sh => inHall(sh) && !(n.greeted || []).includes(sh.id));
  if (fresh.length) {
    n.greeted = [...(n.greeted || []), ...fresh.map(sh => sh.id)];
    tell(N.opening, fresh);
    if (!c.round && !state.expedition) for (const sh of fresh) try { press({ type: "candy", heroId: sh.id }); } catch (e) { console.error("the first candy: " + e.message); }
    if (hall && !pinsOf(hall).some(p => p.title === N.die.title)) try {
      state.pins = { ...(state.pins || {}), [hall]: MapPins.add(pinsOf(hall), { id: crypto.randomUUID(), x: N.die.x, y: N.die.y, title: N.die.title, note: N.die.note, shown: true }) };
    } catch (e) { console.error("the die's note: " + e.message); }
    if (!(n.outs || []).length) n.now = N.words.now[types().length >= CampaignLedger.SUMMON ? "summon" : "gather"];
    return true;
  }
  if (n.outs && n.outs.length) return nightLairs(N, n, hall, heroes, { press, say, tell, types, up });
  if (state.init[hall] || state.expedition) return false;
  // midnight with too few: the night is lost
  if (c.round >= CampaignLedger.ROUNDS && types().length < CampaignLedger.SUMMON) { press({ type: "campaignEnd", outcome: "midnight" }); return true; }
  // the die is rolled (or, with five, the toll rung) once every hero who is playing and on their feet stands around it
  const room = catalog().maps.find(m => m.url === hall) || {}, cols = state.grid[hall] || room.cols || 30, rows = cols * (room.height || 1) / (room.width || 1);
  const ready = playing.filter(up);
  if (!ready.length || !ready.every(sh => inHall(sh) && NightRun.near(sheetToken(sh), N.die, cols, rows))) return false;
  if (types().length >= CampaignLedger.SUMMON) {
    press({ type: "fifthToll", types: types().slice(0, CampaignLedger.SUMMON) });
    tell(N.words.midnight);
    return true;
  }
  // each group the players made rolls its own door; groups with the same door go in together
  const going = heroes.filter(sh => inHall(sh) && up(sh)), teams = NightRun.groups(going.map(sh => sh.id), teamOf);
  press({ type: "expedition", teams: teams.map(g => g.heroes) });
  const ex = state.expedition;
  if (!ex || !ex.dest.length || ex.dest.some(x => !x.map || !x.monster)) { state.expedition = null; return true; }
  n.outs = [];
  // doors that lead to the same lair are one visit of it
  const visits = [];
  for (const d of ex.dest) { const v = visits.find(v => v.map === d.map); if (v) { v.ns.push(d.n); v.groups.push(...d.groups); } else visits.push({ ...d, ns: [d.n], groups: [...d.groups] }); }
  for (const x of visits) {
    const ids = x.groups.flatMap(g => g.heroes || []), team = going.filter(sh => ids.includes(sh.id));
    for (const door of x.ns) press({ type: "embark", n: door });
    const before = new Set(state.tokens.map(t => t.id));
    press({ type: "encounter", monster: x.monster, map: x.map });
    // nothing is shown by hand: each is seen once a hero has it in view
    const came = state.tokens.filter(t => !before.has(t.id) && t.map === x.map && isFoeToken(t));
    for (const t of came) t.hidden = false;
    { const g = Scaling.group(monsterL(), team.length, came.length); for (const t of came) { t.group = { L: g.L, P: g.P, N: g.N }; t.hpMax = t.hp = g.hp; } }
    nightScatter(x.map, came, state.tokens.filter(t => t.map === x.map && ids.includes(t.sheetId)));
    // the group is told how many wait behind its door, with the dice (the twist is not told)
    if (came.length && typeof appearedTell === "function") { (appearedTell.due = appearedTell.due || []).push({ map: x.map, text: Encounters.words([{ creature: x.monster, count: came.length }], { rolls: x.groups.map(g => g.d4), die: 4, whole: true }) }); setImmediate(appearedTell); }
    n.outs.push({ map: x.map, lair: x.lair || "", monster: x.monster, heroes: ids });
    nightLights(N, x.map, team, press, say);
    // a host who trusts the heroes has a word of advice for each group
    for (const hint of (N.hints[x.lair] || []).slice(0, NightRun.trust(c.trust).hints)) tell(NightRun.fill(N.words.hint, { hint }), team);
  }
  n.now = N.words.now.lair;
  fightWatch();
  return true;
}
// A pitch-dark lair, and nobody to hand out torches: a hero who cannot see in the dark lights one. It is the hero's own
// carried light, and can be put out again (the light list on the hero's token).
function nightLights(N, map, heroes, press, say) {
  const v = typeof mapVision === "function" ? mapVision(map) : null;
  if (!v || v.failed || !v.config || v.config.ambient !== "dark") return;
  const lit = heroes.filter(sh => !darkvisionFeet(sh) && !(state.carriedLights || {})[sh.id]);
  for (const sh of lit) try { press({ type: "carryLight", id: sh.id, source: "torch" }); } catch (e) { console.error("a torch: " + e.message); }
  if (lit.length) say("🔥 " + NightRun.fill(N.words.torch, { heroes: lit.map(sh => sh.name).join(", ") }));
}
// While groups are out, what a screen is told to do next is its own hero's: fight in this lair, leave it, or wait in the
// hall for the others (a hero who is back, or who never went).
function nightNowFor(c) {
  const N = nightOn() && noDM() ? nightOn() : null, n = state.night || {}, sh = N && (n.outs || []).length ? doorHero(c) : null;
  if (!sh) return "";
  const o = n.outs.find(o => o.heroes.includes(sh.id));
  return !o || o.back || mapOfHero(sh) !== o.map ? N.words.now.wait : N.words.now[o.won ? "leave" : "lair"];
}
// the players may sort themselves into groups while everybody is in the hall and no door is open
const nightGroups = () => !!nightOn() && noDM() && !state.expedition && !((state.night || {}).outs || []).length && !state.campaign.finale && (Number(state.campaign.round) || 0) < CampaignLedger.ROUNDS;
// Rests on such a night follow the campaign: a short rest is the one the table gives after a cleared lair; a long rest is
// taken once, before the first door. What the button says when it is not the time; "" when it is.
function nightRestOff(sh, kind) {
  const N = nightOn() && noDM() ? nightOn() : null; if (!N) return "";
  const c = state.campaign, n = state.night || {};
  if (kind === "short") return N.words.shortRest;
  return (Number(c.round) || 0) > 0 || state.expedition || (n.outs || []).length || c.finale || (n.slept || []).includes(sh.id) ? N.words.longRest : "";
}
function nightSlept(sh) { if (nightOn() && noDM()) { const n = state.night = state.night || {}; n.slept = [...new Set([...(n.slept || []), sh.id])]; } }
// what a player's screen is told of it: whether groups can be chosen now, and why a long rest is not to be had
function nightView(c) {
  if (!(nightOn() && noDM())) return null;
  const sh = typeof doorHero === "function" ? doorHero(c) : null;
  return { groups: nightGroups(), ...(sh && nightRestOff(sh, "long") ? { rest: nightRestOff(sh, "long") } : {}) };
}
// The lair's twist and its trap, with nobody to run them (ruling of 2026-12-23). The twist is named when the fight starts;
// if the lair's checks give it a saving throw, every hero on their feet rolls it once when round 2 has begun, and that is
// the group's one area or condition power of the fight. The lair's hard trap springs once a visit, on one hero, in round 3.
function nightHazards(N, o, it, group) {
  const lead = state.tokens.find(t => t.map === o.map && t.group && t.kind !== "villain"); if (!lead) return false;
  const G = Scaling.group(lead.group.L, lead.group.P, lead.group.N), MonsterMoves = require("./engine/monster-moves.js");
  const here = () => group.filter(sh => sh.hp > 0 && mapOfHero(sh) === o.map).map(sh => ({ sh, token: sheetToken(sh) })).filter(x => x.token);
  const checks = () => { try { return (JSON.parse(fs.readFileSync(path.join(CONTENT, "content", "room-checks.json"), "utf8")).rooms || {})[o.lair] || []; } catch { return []; } };
  const kindOf = text => ["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"].find(k => new RegExp("\\b" + k + "\\b", "i").test(text)) || "";
  let did = false;
  if (o.twist === undefined) {
    o.twist = "";
    try { const m = catalog().monsters.find(m => m.name === o.monster), rows = m ? lairTwists(m.lair) : [], i = (((state.visits || {})[o.lair] || {}).twists || [])[0]; if (rows[i]) o.twist = String(rows[i].text).split(":")[0].trim(); } catch (e) { console.error("the lair's twist: " + e.message); }
    if (o.twist) fightSay("🎭 " + NightRun.fill(N.words.twist, { twist: o.twist }), o.map);
    did = true;
  }
  if (it.round >= 2 && !o.twisted) {
    o.twisted = true; did = true;
    const c = o.twist && checks().find(c => c && c.kind === "save" && c.dc === "monster" && String(c.label).toLowerCase() === o.twist.toLowerCase());
    if (c && !it.groupPower) {
      it.groupPower = true;
      const dice = /\bd\d/.test(c.failure || "") ? G.area : "", cond = MonsterMoves.condOf(c.failure || "");
      const move = { name: c.label, abil: c.ability, dc: G.twist, dice, type: kindOf(c.failure || ""), half: false, cond, rounds: 1, magic: false }, amount = dice ? roll(dice).total : 0;
      if (dice || cond) for (const x of here()) fightSay(`${c.label}: ` + Powers.suffer(x.sh, x.token, move, Powers.save(x.sh, x.token, move), amount), o.map);
    }
  }
  if (it.round >= 3 && !o.trapped) {
    o.trapped = true; did = true;
    const c = checks().find(c => c && c.kind === "save" && c.dc === "hard"), list = here(), x = list.length ? list[crypto.randomInt(list.length)] : null;
    if (c && x) {
      const move = { name: c.label, abil: c.ability, dc: G.trap, dice: G.dmg, type: kindOf(c.failure || ""), half: false, cond: "", magic: false };
      fightSay("⚠ " + NightRun.fill(N.words.trap, { trap: c.label }) + " " + Powers.suffer(x.sh, x.token, move, Powers.save(x.sh, x.token, move), roll(G.dmg).total), o.map);
    }
  }
  return did;
}
// The host in the final fight, by the trust he had in the heroes when the master was woken. Once a round: one who trusts
// them ends one condition on one hero, and once lets in the light (radiant damage is doubled for that round); a neutral one
// joins when the master is under half his health; one who distrusts them is made to strike at a hero in the first round (the
// first two, if hostile), which takes one of the master's own attacks, and then collapses.
function nightAid(N, n, boss, it, heroes) {
  const a = n.aid = n.aid || {};
  if (it.waiting || a.round === it.round || !standing(boss)) return false;
  a.round = it.round;
  const T = NightRun.trust((state.campaign.finale || {}).trust), words = N.aid.host, map = boss.map, fill = (line, names) => NightRun.fill(line, { host: N.host, villain: boss.name, ...names });
  const awake = heroes.filter(sh => sh.hp > 0).map(sh => ({ sh, token: sheetToken(sh) })).filter(x => x.token && x.token.map === map);
  if (T.blasts) {
    if (a.fell) return false;
    if (it.round > T.blasts) { a.fell = true; fightSay(fill(words.falls, {}), map); return true; }
    const struck = groupStruck(it), free = awake.filter(x => !struck.includes(x.token.id)), x = free.length ? free[crypto.randomInt(free.length)] : null;
    if (!x) return false;
    struck.push(x.token.id);
    const u = villainBase(boss), r = roll(d20Plus(u.atk)), hit = r.nat === 20 || (r.nat !== 1 && r.total >= (Number(x.sh.ac) || 10)), dmg = hit ? roll(u.claw).total : 0;
    fightSay(fill(words.blast, { hero: x.sh.name }) + (hit ? ` ${x.sh.name} takes ${dmg} force damage.` + hurtHero(x.sh, dmg) : " The blast goes wide."), map);
    return true;
  }
  let did = false;
  if (!a.joined) {
    if (T.from === "half" && !(boss.hp * 2 < boss.hpMax)) return false;
    a.joined = true; did = true;
    if (T.from === "half") fightSay(fill(words.joins, {}), map);
  }
  if (!a.lit && (T.tier === "devoted" || boss.hp * 2 < boss.hpMax)) { a.lit = true; boss.lit = it.round; fightSay("☀ " + fill(words.light, {}), map); did = true; }
  for (const cond of ["paralyzed", "stunned", "incapacitated", "charmed", "frightened", "restrained", "blinded", "poisoned"]) {
    const x = awake.find(x => (x.token.conds || []).includes(cond));
    if (!x) continue;
    Powers.lift(x.token, cond);
    fightSay(fill(words.ends, { hero: x.sh.name, condition: cond }), map);
    return true;
  }
  return did;
}
// The host's companion. In the final fight, once: the first hero a blow would drop stays at 1 hit point. For a hero who went
// into a lair alone, once in that lair: the first blow that would drop them is lessened by 1d6 + their proficiency bonus.
function nightGuard(sh, before, taken) {
  const N = nightOn() && noDM() ? nightOn() : null, n = N && state.night, who = N && N.aid.companion;
  if (!n || !who.name) return null;
  const fill = (line, more) => " " + NightRun.fill(line, { name: who.name, hero: sh.name, ...more });
  if (state.campaign.finale) {
    if (n.guarded || CampaignLedger.over(state.campaign)) return null;
    n.guarded = true;
    return { hp: 1, text: fill(who.guard, {}) };
  }
  const o = (n.outs || []).find(o => o.heroes.includes(sh.id) && !o.back);
  if (!o || o.heroes.length !== 1 || o.guarded) return null;
  o.guarded = true;
  const less = Math.min(taken, roll("1d6").total + 2 + Math.floor(((Number(sh.level) || 1) - 1) / 4));
  return { hp: Math.max(0, before - (taken - less)), text: fill(who.shield, { amount: less }) };
}
// Where a lair's creatures stand is new in every game: open squares picked by the dice all over the map, as the table does it
// for every map with creatures of its own (Encounters.squares) - not the outer ring, not close to where the heroes come in,
// and not walled off from them.
function nightScatter(map, foes, heroes) {
  if (!foes.length || !heroes.length) return;
  const from = { x: heroes.reduce((n, t) => n + t.x, 0) / heroes.length, y: heroes.reduce((n, t) => n + t.y, 0) / heroes.length };
  // nobody is there to open a door for a creature, or to show the heroes a door they cannot find: the squares are picked from
  // the ground the heroes can walk to as the doors stand; if that is too small, from all but what is locked, sealed or secret
  const at = { x: heroes.map(t => t.x), y: heroes.map(t => t.y) }, doors = ((resolvedMapConfig(map).configuration || {}).vision?.doors || []).filter(d => d && d.a && d.b && d.state !== "open");
  const pick = shut => { const ground = openGround(map, at, shut); return Encounters.squares(ground.grid, from, foes.length, n => crypto.randomInt(1, n + 1), ground.open); };
  let spots = pick(doors);
  if (spots.length < foes.length) spots = pick(doors.filter(d => d.locked === true || d.darknessOnly || d.exitSealed));
  foes.forEach((t, i) => { if (spots[i]) Object.assign(t, freeSquare(map, spots[i].x, spots[i].y, state.tokens.filter(o => o.map === map && o !== t))); });
}
// Nobody is there to drag a monster out of a wall. The lair's creatures are set down around the middle of its map, and on
// some maps that is behind a wall, inside a piece of furniture or out in the rock. One that has no short walk to a hero who
// has just come in is put on the nearest free square that has one, not right next to the heroes.
function nightPlace(map, foes, heroes) {
  if (!foes.length || !heroes.length) return;
  const room = catalog().maps.find(m => m.url === map) || {}, cols = state.grid[map] || room.cols || 30;
  const rows = Math.max(1, Math.floor(cols * (room.height || 1) / (room.width || 1))), grid = fightGrid(map);
  const close = t => heroes.some(k => pathTo(t, k, 5, Math.ceil(EncounterPlay.feet(t, k, grid) / 5) + 4, grid, true).found);
  for (const t of foes) {
    if (close(t)) continue;
    const from = { x: t.x, y: t.y }, cells = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < Math.floor(cols); c++) cells.push({ x: (c + 0.5) / cols, y: (r + 0.5) / rows });
    cells.sort((p, q) => Math.hypot(p.x - from.x, (p.y - from.y) * rows / cols) - Math.hypot(q.x - from.x, (q.y - from.y) * rows / cols));
    const taken = p => state.tokens.some(o => o !== t && o.map === map && Math.abs(o.x - p.x) < 0.9 / cols && Math.abs(o.y - p.y) < 0.9 / rows);
    const spot = cells.find(p => { if (taken(p)) return false; Object.assign(t, p); return heroes.every(k => EncounterPlay.feet(t, k, grid) >= 15) && close(t); });
    Object.assign(t, spot || from);
  }
}
// The groups are in their lairs. A lair whose monsters are beaten opens its way out; a group with nobody left on their feet
// has lost its lair (the creatures let the fallen lie, the death saves are rolled to their end, and they are carried home).
// Once every group is back, the hall settles what the round brought, once.
function nightLairs(N, n, hall, heroes, { press, say, tell, types, up }) {
  const c = state.campaign;
  let changed = false;
  for (const o of n.outs) {
    if (o.back) continue;
    const group = heroes.filter(sh => o.heroes.includes(sh.id)), foes = () => state.tokens.filter(t => t.map === o.map && isFoeToken(t)), it = state.init[o.map];
    if (!o.won && foes().length && !foes().some(standing) && !it) { o.won = true; fightSay(N.words.won, o.map); changed = true; continue; }
    if (!o.placed && !o.won && !it) { // once for each lair, a game saved before it was looked at included
      o.placed = true;
      nightPlace(o.map, foes().filter(standing), state.tokens.filter(t => t.map === o.map && o.heroes.includes(t.sheetId)));
      fightWatch();
      changed = true; continue;
    }
    // nobody is there to say when the fight begins: the creatures have heard the door, and come. (Left to a creature seeing
    // a hero, it began at once in one game and only after a search of the lair in the next.)
    if (o.placed && !o.won && !o.begun && !it && foes().some(standing) && group.some(sh => up(sh) && mapOfHero(sh) === o.map)) {
      o.begun = true;
      startFight(o.map, foes().filter(standing), "The lair's creatures heard the door open.");
      changed = true; continue;
    }
    if (it && !it.waiting && !o.won && nightHazards(N, o, it, group)) changed = true;
    const here = group.filter(sh => mapOfHero(sh) === o.map);
    if (here.some(up)) continue;
    if (!o.won && here.length) { o.lost = true; say(N.words.wiped); }
    if (state.init[o.map]) { endFight(o.map); fightTidy(o.map); }
    for (const k of ["pendingHit", "monsterTurn", "monsterMove"]) if (state[k] && state[k].map === o.map) delete state[k];
    for (const sh of group) { for (let i = 0; i < 12 && dying(sh); i++) deathSave(sh); if (mapOfHero(sh) !== hall) moveHero(sh, hall); } // the fallen are carried back
    dropTokens(foes()); if (state.calm) delete state.calm[o.map];
    o.back = true; changed = true;
  }
  if (n.outs.some(o => !o.back)) { n.now = N.words.now[n.outs.some(o => !o.back && !o.won) ? "lair" : "leave"]; return changed; }
  // ---- everybody is back: the reunion
  const outs = n.outs; delete n.outs;
  const high = Number(c.essenceHigh) || 0, HeroCues = require("./client/hero-cues.js"), gone = new Set(heroes.filter(dead).map(sh => sh.id));
  for (const o of outs) {
    const type = (catalog().monsters.find(m => m.name === o.monster) || {}).essence;
    if (!(o.won && type)) { say(N.words.lost); continue; }
    // the Essence of the cleared lair is always bottled, and carried by the hero with the steadiest hand (the best of the
    // campaign's bottling save); nothing is rolled. To take it in is that hero's player's own choice (essenceUse).
    const may = heroes.filter(sh => mapOfHero(sh) === hall && up(sh) && !(c.fallen || {})[sh.id]);
    const who = N.bottle && NightRun.collector(may.map(sh => ({ sh, bonus: HeroCues.checkBonus(sh, "save", N.bottle.ability) })));
    const kept = true, holder = who ? who.sh : may[0] || null;
    press({ type: "essenceAdd", essence: type, status: kept || !holder ? "bottled" : "absorbed", holder: holder ? holder.id : null });
    say((kept ? "🧪 " : "🌫 ") + NightRun.fill(kept ? N.words.bottled : N.words.absorbed, { hero: holder ? holder.name : "The party", essence: type, count: types().length }));
  }
  // one counted among the dead who stands again is no longer counted
  for (const sh of heroes) if ((c.fallen || {})[sh.id] && !dead(sh)) CampaignLedger.revive(c, sh.id, { bottleId: null });
  // a hero who died is brought back for a bottle, a spare one first
  for (const sh of heroes.filter(dead)) {
    if (!(c.fallen || {})[sh.id]) press({ type: "heroFell", heroId: sh.id });
    const bottle = NightRun.sacrifice((c.essenceLedger || []).filter(e => e.status === "bottled"));
    if (!bottle) { say(NightRun.fill(N.words.unrevived, { hero: sh.name })); continue; }
    press({ type: "heroRevive", heroId: sh.id, bottleId: bottle.id });
    say(NightRun.fill(N.words.revived, { hero: sh.name, essence: bottle.type }));
  }
  // nobody left alive: the house keeps them all
  if (heroes.length && heroes.every(dead)) { say(N.words.claimed); press({ type: "campaignEnd", outcome: "defeat" }); return true; }
  // each new count of different bottled Essences: its clue and a level for every hero
  for (let i = high; i < (Number(c.essenceHigh) || 0); i++) {
    press({ type: "campaign", clues: [0, 1, 2, 3, 4].map(k => !!(c.clues || [])[k] || k === i) });
    tell(N.clues[i]);
    press({ type: "levelUp" }); say(N.words.level);
  }
  // candy and a short rest for the living who cleared a lair (not for one who was dead when it was cleared)
  const rested = outs.filter(o => o.won).flatMap(o => heroes.filter(sh => o.heroes.includes(sh.id) && !gone.has(sh.id) && !dead(sh)));
  for (const sh of rested) { try { press({ type: "candy", heroId: sh.id }); } catch (e) { console.error("candy after a lair: " + e.message); } Powers.shortRest(sh); }
  if (rested.length) say(N.words.rest);
  // the living who are still at 0 hit points wake in the hall
  for (const sh of heroes) if (!dead(sh) && !(sh.hp > 0)) { sh.hp = 1; sh.death = { s: 0, f: 0 }; sh.rev = (sh.rev || 0) + 1; say(NightRun.fill(N.words.woke, { hero: sh.name })); }
  // the clock strikes once for the round, whatever it brought
  press({ type: "campaign", round: Math.min(CampaignLedger.ROUNDS, (Number(c.round) || 0) + 1), announce: true });
  say(N.hours[c.round]);
  const five = types().length >= CampaignLedger.SUMMON;
  if (five) tell(N.words.toll); else if (c.round < CampaignLedger.ROUNDS) say(`💬 ${N.host}: "${N.words.welcome}"`);
  n.now = N.words.now[five ? "summon" : "gather"];
  return true;
}
// ----- hit point news -----
// A revealed campaign monster dropping to 0 HP is announced to everyone; a hidden one says nothing.
function monsterFalls(t, before) {
  if (isFoeToken(t) && !t.hidden && Number.isFinite(before) && before > 0 && t.hp <= 0) chat({ sys: true, text: `${t.name} falls!` }, { parts: [[[t.id]]] });
}
// The hero's player is told, privately, what the DM's damage or healing did.
function tellOwner(sh, mode, amount) {
  if (!sh.owner || sh.role) return;
  chat({ sys: true, to: [sh.owner], hpNote: mode, text: mode === "heal" ? `${sh.name}: you are healed for ${amount} (${sh.hp} HP now).` : `${sh.name}: you take ${amount} damage (${sh.hp} HP left).` });
}

// ---------- http ----------
function sendFile(res, file, extra = {}) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end("not found"); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream",
      ...extra, "Content-Length": st.size, "Cache-Control": extra["Cache-Control"] || (file.startsWith(CLIENT) ? "no-cache" : "max-age=300") }); // app files: always check for a new version
    fs.createReadStream(file).on("error", () => res.destroy()).pipe(res); // a file that vanished or cannot be read ends that one answer
  });
}
function safeJoin(root, rel) { const p = path.resolve(root, "." + path.sep + rel); return p.startsWith(root + path.sep) ? p : null; }

// Map configuration and the DM's opt-in preference. Runtime vision (mapVision) reads both.
function mapConfigFile(url) {
  return path.join(MAP_CONFIGS, crypto.createHash("sha256").update(url).digest("hex") + ".json");
}
function readMapConfigFile(file) {
  if (!file) return null;
  try {
    if (fs.statSync(file).size > MapConfiguration.MAX_BYTES) throw new Error("Configuration exceeds size limit");
    return fs.readFileSync(file,"utf8");
  } catch(e) { if(e.code==="ENOENT") return null; throw e; }
}
function resolvedMapConfig(url) {
  return MapConfiguration.resolveConfiguration(url,
    () => readMapConfigFile(mapConfigFile(url)),
    () => { const name=MapConfiguration.campaignFilename(url); return name ? readMapConfigFile(path.join(CONTENT,"content","map-configs",name)) : null; });
}
function hasVisionSetup(config) {
  const v=config?.vision;
  return !!v && (v.ambient!=="bright" || v.walls.length+v.doors.length+v.windows.length+v.lights.length>0 || !!config.terrain?.some(a=>a.obscured));
}
// The revision describes the effective saved setup, not the runtime vision
// preference. A canonical digest needs no extra field in room files.
function mapConfigRevision(r) {
  return crypto.createHash("sha256").update(JSON.stringify([r.source,r.configuration,r.warnings])).digest("hex");
}
function mapConfigStatus(url) {
  const r=resolvedMapConfig(url), visionSetup=hasVisionSetup(r.configuration);
  // runtimeActive: players really are sent only what their heroes see on this map (not when it failed closed).
  const applied=state.visionEnabled[url]===true ? mapVision(url) : null;
  return {...r, revision:mapConfigRevision(r), visionSetup, enabled: visionSetup && state.visionEnabled[url]===true, runtimeActive:!!applied && !applied.failed};
}
function writeMapConfiguration(url,config) {
  const raw=JSON.stringify(MapConfiguration.validateEnvelope(config,url));
  if(Buffer.byteLength(raw)>MapConfiguration.MAX_BYTES) throw new Error("Configuration exceeds stored size limit");
  const file=mapConfigFile(url),tmp=file+".tmp";
  try { fs.writeFileSync(tmp,raw); fs.renameSync(tmp,file); }
  finally { try { fs.unlinkSync(tmp); } catch(e) { if(e.code!=="ENOENT") console.error("Configuration temporary file cleanup failed",e); } }
}
// The checks of a save, with nothing written. Shared by the save action and a loaded room setup file.
function checkedMapSave(url,configuration) {
  const config=MapConfiguration.validateEnvelope(configuration,url);
  MapConfiguration.validatePlay(config);
  if (config.grid) {
    const room=catalog().maps.find(m=>m.url===url);
    if(knownGridDimensions(room)) {
      const g=MapGrid.createGrid(room.width,room.height,30,config.grid);
      if(g.lastCol<0||g.lastRow<0) throw new Error("Grid must contain a complete square inside the map");
    }
  }
  return config;
}
const mapGridText=url=>{ try { return JSON.stringify(resolvedMapConfig(url).configuration?.grid ?? null); } catch { return "?"; } };
// After a map's configuration or preference changed: the catalog and the prepared engine are made again.
function mapConfigChanged(url,gridBefore,cleared) {
  catCache=null; dropVision(url);
  // What the heroes explored there is forgotten when the grid it was counted in changed, and when the vision setup is gone.
  if(state.roomLightState?.[url]){
    const previousLights=state.roomLightState||{};
    const nextLights=RoomLightState.reconcile(previousLights,url,resolvedMapConfig(url).configuration);
    if(JSON.stringify(nextLights)!==JSON.stringify(previousLights)){state.roomLightState=nextLights;save();}
  }
  if(typeof DarknessDoors!=="undefined"&&state.darknessDoorState?.[url]){
    state.darknessDoorState=DarknessDoors.reconcile(state.darknessDoorState,url,resolvedMapConfig(url).configuration);save();
  }
  const status=mapConfigStatus(url);
  if(cleared || !status.visionSetup || mapGridText(url)!==gridBefore) { const was=explored; forgetExplored(url); if(explored!==was) save(); }
  return status;
}
function mapConfigAction(a) {
  if (!a || typeof a!=="object" || Array.isArray(a) || !validMap(a.url)) throw new Error("Unknown map");
  const keys = a.type==="save" ? ["type","url","configuration","revision"] : a.type==="toggle" ? ["type","url","enabled"] : a.type==="regions" ? ["type","url","regions","revision"] : ["type","url"];
  if(Object.keys(a).some(k=>!keys.includes(k))) throw new Error("Unknown map configuration action field");
  const gridBefore=mapGridText(a.url);
  if(a.type==="save") {
    if(Object.hasOwn(a,"revision")){
      if(typeof a.revision!=="string"||!/^[a-f0-9]{64}$/.test(a.revision))throw new Error("Invalid room revision");
      if(a.revision!==mapConfigRevision(resolvedMapConfig(a.url))){
        const e=new Error("This room was changed elsewhere. Reopen the editor before saving.");
        e.code="ROOM_REVISION_CONFLICT";throw e;
      }
    }
    let configuration=a.configuration;
    // Older wall and grid editors do not send terrain. Keep the saved areas
    // unless the request explicitly supplies a replacement list (including []).
    if(configuration && typeof configuration==="object" && !Object.hasOwn(configuration,"terrain")){
      const terrain=resolvedMapConfig(a.url).configuration?.terrain;
      if(terrain?.length)configuration={...configuration,terrain};
    }
    // The wall editor does not send the regions (engine/map-regions.js): the saved ones are kept.
    if(configuration && typeof configuration==="object" && !Object.hasOwn(configuration,"regions")){
      const regions=resolvedMapConfig(a.url).configuration?.regions;
      if(regions?.length)configuration={...configuration,regions};
    }
    writeMapConfiguration(a.url,checkedMapSave(a.url,configuration));
    // Publishing configuration never enables vision.
  } else if(a.type==="regions") {
    // the DM's regions for creature forms, drawn in the Map Builder: the whole list, the rest of the setup unchanged
    if(Object.hasOwn(a,"revision")&&a.revision!==mapConfigRevision(resolvedMapConfig(a.url))){
      const e=new Error("This room was changed elsewhere. Reopen it before changing its regions.");e.code="ROOM_REVISION_CONFLICT";throw e;
    }
    const regions=MapRegions.validate(a.regions), current=resolvedMapConfig(a.url).configuration;
    const next={...(current||{version:1,map:a.url,vision:{ambient:"bright",walls:[],doors:[],windows:[],lights:[]},doorIds:[],lightIds:[]})};
    if(regions.length) next.regions=regions; else delete next.regions;
    writeMapConfiguration(a.url,next);
  } else if(a.type==="clear") {
    const file=mapConfigFile(a.url);
    try { fs.unlinkSync(file); } catch(e) { if(e.code!=="ENOENT") throw e; }
    if (!resolvedMapConfig(a.url).configuration) {
      delete state.visionEnabled[a.url]; save(true);
    }
  } else if(a.type==="resetGrid") {
    const resolved=resolvedMapConfig(a.url), current=resolved.configuration;
    if(current && resolved.source==="override") {
      const name=MapConfiguration.campaignFilename(a.url);
      const defaults=MapConfiguration.resolveConfiguration(a.url,()=>null,()=>name?readMapConfigFile(path.join(CONTENT,"content","map-configs",name)):null).configuration;
      const next={...current};
      if(defaults?.grid) next.grid=defaults.grid; else delete next.grid;
      const sameVision=defaults && JSON.stringify([next.vision,next.doorIds,next.lightIds,next.terrain,next.regions])===JSON.stringify([defaults.vision,defaults.doorIds,defaults.lightIds,defaults.terrain,defaults.regions]);
      if(sameVision || (!defaults && !hasVisionSetup(next) && !next.grid && !next.terrain?.length && !next.regions?.length)) {
        fs.unlinkSync(mapConfigFile(a.url));
        if(!resolvedMapConfig(a.url).configuration) { delete state.visionEnabled[a.url]; save(true); }
      } else writeMapConfiguration(a.url,next);
    }
  } else if(a.type==="toggle") {
    if(typeof a.enabled!=="boolean") throw new Error("enabled must be boolean");
    if(a.enabled){
      const config=resolvedMapConfig(a.url).configuration;
      if(!hasVisionSetup(config))throw new Error("Valid map configuration required; set up vision first");
      MapConfiguration.validatePlay(config);
    }
    const previous=state.visionEnabled;
    state.visionEnabled={...previous};
    if(a.enabled) state.visionEnabled[a.url]=true; else delete state.visionEnabled[a.url];
    try { save(true); } catch(e) { state.visionEnabled=previous; throw e; }
  } else throw new Error("Unknown map configuration action");
  return mapConfigChanged(a.url,gridBefore,a.type==="clear");
}
// ----- room setups carried from one game to another (engine/map-setup-bundle.js) -----
// The file holds the saved setup (the override file) of every map of this game that has one, and nothing else.
function mapSetupsExport() {
  const entries=[];
  for(const m of catalog().maps) {
    const saved=MapConfiguration.resolveConfiguration(m.url,()=>readMapConfigFile(mapConfigFile(m.url)),()=>null).configuration;
    if(saved) entries.push({map:m.url,configuration:saved});
  }
  return MapSetupBundle.pack(entries);
}
// What an uploaded file would do here, with nothing changed. Only what unpack lets through is looked at, and each entry
// for a map of this game then passes the checks of an ordinary save.
function mapSetupsPlan(text) {
  const read=MapSetupBundle.unpack(text), maps=catalog().maps;
  const {applicable,missing}=MapSetupBundle.plan(read.entries,maps.map(m=>m.url));
  const jobs=[], problems=[...read.problems];
  for(const e of applicable) {
    const name=maps.find(m=>m.url===e.map).name, file=mapConfigFile(e.map);
    try { jobs.push({url:e.map,name,file,config:checkedMapSave(e.map,e.configuration),replaces:fs.existsSync(file)}); }
    catch(e) { problems.push(e.message==="Grid must contain a complete square inside the map"?"The setup for "+name+" was left out because its grid does not fit this game's picture of that map.":"The setup for "+name+" was left out: "+e.message); }
  }
  return {jobs,answer:{rooms:jobs.map(j=>({map:j.url,name:j.name,replaces:j.replaces})),missing:missing.map(e=>e.map),problems}};
}
// All or nothing. Each file is written as a save writes it; when one cannot be written, those already written are put
// back as they were (or taken away, where there was none) before anything else is told of them.
function mapSetupsApply(jobs) {
  const before=jobs.map(j=>{ try { return fs.readFileSync(j.file); } catch(e) { if(e.code==="ENOENT") return null; throw e; } });
  const grids=jobs.map(j=>mapGridText(j.url));
  let done=0;
  try { for(;done<jobs.length;done++) writeMapConfiguration(jobs[done].url,jobs[done].config); }
  catch(e) {
    console.error("Room setups could not be loaded",e);
    let lost=0;
    while(done-->0) {
      const file=jobs[done].file,tmp=file+".tmp";
      try { if(before[done]===null) fs.unlinkSync(file); else { fs.writeFileSync(tmp,before[done]); fs.renameSync(tmp,file); } }
      catch(x) { lost++; console.error("Room setup could not be put back",jobs[done].url,x); }
    }
    catCache=null; for(const j of jobs) dropVision(j.url);
    throw new Error("Nothing was loaded: a room setup could not be written. "+(lost
      ? lost+" of the setups written before it could not be put back as "+(lost===1?"it was":"they were")+". Check those rooms."
      : "The setups written before it were put back as they were."));
  }
  jobs.forEach((j,i)=>mapConfigChanged(j.url,grids[i],false));
}
// ----- how far each room's setup is (engine/map-setup-status.js) -----
// Every map of the game in the order of the map list. It only reads: the saved setup is the override file as the export reads
// it (one that cannot be read counts as none; campaign defaults are not looked at), and nothing is written or filled in.
function mapSetupsStatus() {
  const list=[], maps=catalog().maps.map(m=>{
    const {configuration:config,source:setupSource,warnings}=resolvedMapConfig(m.url);
    // the picture's own size with the squares across recorded for this map: the DM's choice, else the room note's
    const cols=state.grid[m.url] || m.cols;
    const grid=knownGridDimensions(m) ? {width:m.width,height:m.height,...(cols ? {squaresAcross:cols} : {})} : undefined;
    const s=MapSetupStatus.status({map:m.url,config,grid,visionEnabled:state.visionEnabled[m.url],pins:state.pins?.[m.url],areas:state.revealAreas[m.url]});
    const findings=config?MapSetupLint.lint({configuration:config,grid}):null;
    // a readable setup that is too detailed for sight in play: a finding, and the vision step is not done, with the reason
    // A rejected override can fall back to a valid shipped setup; only the
    // effective envelope's play validation can mark sight as blocked.
    if(config){
      try { MapConfiguration.validatePlay(config); }
      catch(e){
        const message=setupSource+": "+e.message;
        findings.push({code:"effective-geometry",message});
        const vision=s.steps.find(x=>x.key==="vision");
        if(vision){vision.done=false;vision.note=message;}
      }
    }
    list.push(s);
    const setupState=config?"readable":warnings.length?"unreadable":"missing";
    let doorDetails=null,lightsOut=null,lightDetails=null,lowObstacles=null,sealedExits=null,exitSealLifted=null;
    if(config){
      // The saved calibration takes precedence, just as in the grid step.
      // Locate the nearest grid line and the one-based squares along its span.
      const g=s.steps.find(x=>x.key==="grid")?.done
        ? MapGrid.createGrid(m.width,m.height,config.grid?30:cols,config.grid) : null;
      const doors=config.vision.doors;
      const doorLocation=(d,i)=>{
        const id=config.doorIds[i];
        const unknown={id,axis:null,between:null,from:null,to:null};
        if(!g)return unknown;
        const point=p=>({x:(p.x*g.width-g.offsetXPx)/g.squareSizePx,y:(p.y*g.height-g.offsetYPx)/g.squareSizePx});
        const a=point(d.a),b=point(d.b);
        // For diagonal doors use the dominant physical axis.
        const vertical=Math.abs(b.y-a.y)>Math.abs(b.x-a.x);
        const cross=vertical?"x":"y",along=vertical?"y":"x";
        const between=Math.round((a[cross]+b[cross])/2);
        const lastAcross=vertical?g.lastCol:g.lastRow,lastAlong=vertical?g.lastRow:g.lastCol;
        // Endpoints on a crossing delimit the squares, not the next square.
        const start=Math.round(Math.min(a[along],b[along])),end=Math.round(Math.max(a[along],b[along]));
        const from=Math.max(1,start+1),to=Math.min(lastAlong+1,Math.max(start+1,end));
        if(between<1||between>lastAcross||from>to)return unknown;
        return {id,axis:vertical?"vertical":"horizontal",between,from,to};
      };
      const hidden=doors.flatMap((d,i)=>d.secret===true?[doorLocation(d,i)]:[]);
      sealedExits=doors.flatMap((d,i)=>d.exitSealed===true?[doorLocation(d,i)]:[]);
      exitSealLifted=state.liftedExitSeals?.[m.url]===true;
      doorDetails={secret:hidden.length,locked:doors.filter(d=>d.locked===true).length,hidden};
      lightsOut=RoomLightState.extinguished(state.roomLightState||{},m.url,config).length;
      const squareLocation=p=>{
        const square=g?g.squareOf({x:p.x*g.width,y:p.y*g.height}):null;
        const inside=square&&square.col>=0&&square.col<=g.lastCol&&square.row>=0&&square.row<=g.lastRow;
        return {col:inside?square.col+1:null,row:inside?square.row+1:null};
      };
      lightDetails=config.vision.lights.map((light,i)=>({id:config.lightIds[i],...squareLocation(light.position),brightFeet:light.brightFeet,dimFeet:light.dimFeet}));
      lowObstacles=config.vision.walls.flatMap((w,i)=>w.blocksSight===false&&w.blocksMovement!==false?
        [{wall:i+1,a:squareLocation(w.a),b:squareLocation(w.b)}]:[]);
    }
    return {map:m.url,name:m.name,steps:s.steps,findings,setupState,setupSource,doorDetails,lightsOut,lightDetails,lowObstacles,sealedExits,exitSealLifted,visionEnabled:state.visionEnabled[m.url]===true};
  });
  return {maps,summary:MapSetupStatus.summary(list)};
}
function localAiRoute(req, res, p) {
  // A result (200 or 202, ok true or false: the model answered or did not) is the module's own JSON. A refusal (4xx, 5xx) is the
  // API's one error shape, its code the module's in upper case ("bad-model" is BAD_MODEL); a busy download also says its progress.
  const answer = (status, out) => {
    if (res.headersSent || res.destroyed) return;
    const refusal = status >= 400 ? { error: { code: String(out.code || "server").toUpperCase().replace(/-/g, "_"), message: String(out.error || "") }, ...(out.pull ? { pull: out.pull } : {}) } : out;
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(refusal));
  };
  const failed = e => { console.error("Local AI request failed", e); answer(500, { code: "server", error: "The server could not do that." }); };
  if (!mapDM(req)) return answer(403, { code: "DM_REQUIRED", error: "DM connection required" });
  if (p === "/api/local-ai/status" && req.method === "GET") return void localAi.status().then(out => answer(200, out), failed);
  const post = handle => body(req, res, 1e4, b => {
    let input;
    try { input = JSON.parse(b.toString("utf8") || "{}"); } catch { return answer(400, { code: "bad-request", error: "The request could not be read." }); }
    Promise.resolve().then(() => handle(input)).then(r => answer(r.status, r.body), failed);
  }, () => answer(413, { code: "too-large", error: "The request is larger than the 10 kB this address takes." }));
  if (p === "/api/local-ai/test" && req.method === "POST") return post(input => localAi.test(input));
  if (p === "/api/local-ai/pull" && req.method === "POST") return post(input => localAi.startPull(input));
  return answer(404, { code: "not-found", error: "Unknown local AI request" });
}
// The screen a request comes from: the event-stream connection named in its x-connection header (each screen is told its own
// id in the hello, and only it). An unknown or closed connection is nobody.
// In protected mode the connection must also be one this request's own session opened: a connection id is no key by itself.
function senderConnection(req) {
  const id = req && req.headers ? req.headers["x-connection"] : null;
  const c = typeof id === "string" && id ? [...clients].find(c => c.id === id) || null : null;
  if (c && typeof PROTECTED !== "undefined" && PROTECTED) { const who = principalOf(req); if (!who || c.sessionId !== who.sessionId) return null; }
  return c;
}
// Who sent an action: the DM only from a DM connection; the name is the connection's. A request without a connection is a
// player, under the name in its body. Protected mode: who and whether it is the DM come from the signed-in session only.
function actionSender(req, a) {
  const c = senderConnection(req);
  if (typeof PROTECTED !== "undefined" && PROTECTED) { const who = principalOf(req); return { dm: !!who && who.role === "dm", who: who ? who.name : "", connection: c, principal: who }; }
  return { dm: !!c && c.dm, who: c ? c.name : clean(a && a.who), connection: c };
}
// A request from the DM's screen. With an x-connection header that connection must be a DM's. Without one, the old x-role and
// x-name headers are still accepted for one release (a page loaded before the update); that is logged once as deprecated.
// Protected mode: the DM's signed-in session, and nothing else.
let mapDMNameWarned = false;
function mapDM(req) {
  if (typeof PROTECTED !== "undefined" && PROTECTED) { const who = principalOf(req); return !!who && who.role === "dm" && (!req.headers["x-connection"] || !!senderConnection(req)); }
  if (req.headers["x-connection"]) { const c = senderConnection(req); return !!c && c.dm; }
  const ok = req.headers["x-role"] === "dm" && [...clients].some(c => c.dm && c.name === clean(req.headers["x-name"]));
  if (ok && !mapDMNameWarned) { mapDMNameWarned = true; console.warn("Deprecated: a DM request named the DM by x-role and x-name without x-connection. Reload the DM's page."); }
  if (ok) deprecated(req, "x-role and x-name name the DM: send x-connection");
  return ok;
}
// DM_PASSPHRASE (optional): when set, a screen joins as the DM only with the passphrase (x-dm-key header or key= in the
// address); without it the screen is connected as a player. Unset: whoever asks to be the DM is (the honor system).
// Compared in constant time; never saved, never sent to a screen.
// Wrong passphrases are limited per address: after 20 in 15 minutes that address is connected as a player, without checking,
// until the window passes (req.dmKeyWait says how long, for the screen's hello), and that is logged once per address and window.
// No passphrase given is not a guess (the page connects once without one before it asks).
const dmKeyGuesses = Authentication.createLimiter({ max: 20, windowMs: 15 * 60e3 }), dmKeyWarned = new Set();
function dmKeyAccepted(req, url) {
  const want = process.env.DM_PASSPHRASE;
  if (!want) return true;
  const given = req.headers["x-dm-key"] || url.searchParams.get("key") || "";
  if (!req.headers["x-dm-key"] && url.searchParams.get("key")) deprecated(req, "key= in the address: send the x-dm-key header");
  if (!given) return false;
  const address = remoteAddress(req), wait = dmKeyGuesses.wait(address);
  if (wait) {
    req.dmKeyWait = Math.ceil(wait / 1000);
    if (!dmKeyWarned.has(address)) { dmKeyWarned.add(address); console.warn("Too many wrong DM passphrases from " + address + ": connected as a player for " + req.dmKeyWait + " s."); }
    return false;
  }
  dmKeyWarned.delete(address);
  const h = v => crypto.createHash("sha256").update(String(v)).digest();
  const ok = crypto.timingSafeEqual(h(given), h(want));
  if (!ok) dmKeyGuesses.fail(address);
  return ok;
}
// ---------- protected mode: hero ownership, sign-in routes, ended sessions ----------
// A player's action on a character must be on one of their own: their hero, or their hero's companion (engine/authorization.js
// controlsSheet). A new sheet is the sender's own. Trusted mode never calls this (the honour system, as before).
function heroOwnership(a, who) {
  const me = { role: "player", name: who }, sheet = id => typeof id === "string" && id ? state.sheets.find(s => s.id === id) || null : null;
  const deny = () => { throw refusal(403, "NOT_YOUR_CHARACTER", "That is another player's character."); };
  let sh = null;
  switch (a.type) {
    case "sheet": sh = sheet(a.sheet && a.sheet.id); break;
    case "sheetPatch": case "sheetHp": case "sheetRest": case "sheetClasses": case "sheetDelete": case "carryLight": case "castSpell": case "place": case "playing": case "sheetAdd": case "team": sh = sheet(a.id); break;
    case "initMine": case "initDone": case "levelMine": case "turnMark": case "partyTake": case "partyPut": case "partyPurse": case "add": sh = sheet(a.sheetId); break; // add: a token tied to a sheet
    case "candyUse": case "candyGive": case "candyFeed": case "essenceUse": case "essenceLearn": case "loreStudy": case "loreChoose": case "loreReady": sh = sheet(a.heroId); break; // held candy: the giver's or user's own hero
    case "move": case "update": case "remove": case "tokenFly": {
      const t = state.tokens.find(t => t.id === a.id);
      if (!t) return;
      const of = sheet(t.sheetId);
      if (of) { if (!of.role || companionHero(of)) sh = of; break; } // a hero's or companion's token: its sheet decides
      if (t.kind === "player" && t.owner !== who) deny();             // a player token without a sheet: whoever put it down
      return;
    }
    default: return;
  }
  if (sh && !Authorization.controlsSheet(me, sh, companionHero)) deny();
}
// Ended sessions (signed out, revoked, expired, a code reset): their open screens are told and closed.
function endStreams(sessionIds) {
  const ended = new Set(sessionIds);
  let any = false;
  for (const c of [...clients]) if (c.sessionId && ended.has(c.sessionId)) { try { send(c, { type: "signedOut" }); c.res.end(); } catch {} clients.delete(c); any = true; }
  if (any) presence();
}
// A screen whose session has ended (idle too long, at its full age, or ended in another way) is closed. Each minute. An open
// screen does not keep its session alive by itself: only requests do (an action, a picture, a reconnect).
if (auth) setInterval(() => { endStreams([...clients].filter(c => c.sessionId && !auth.sessionAlive(c.sessionId)).map(c => c.sessionId)); }, 60e3).unref();
// /api/auth/...: the sign-in routes. The route gate has already let only the DM through to players and sessions.
function authRoute(req, res, p) {
  const json = (status, out, headers = {}) => { res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers }); res.end(JSON.stringify(out)); };
  const secure = process.env.AUTH_COOKIE_SECURE === "1";
  const input = handle => body(req, res, 4096, b => {
    let a; try { a = JSON.parse(b.toString("utf8") || "{}"); } catch { a = null; }
    if (!a || typeof a !== "object" || Array.isArray(a)) return fail(res, 400, "BAD_REQUEST", "The request could not be read.");
    try { handle(a); } catch (e) {
      if (e && typeof e.code === "string" && /^[A-Z_]+$/.test(e.code)) return fail(res, e.code === "NO_PLAYER" ? 404 : e.code === "NAME_TAKEN" ? 409 : 400, e.code, e.message);
      console.error("Sign-in request failed", e); answerError(res, 500, "The server could not do that."); // never an uncaught error
    }
  });
  const who = principalOf(req);
  if (p === "/api/auth/session" && req.method === "GET") {
    const now = who && auth.listSessions().find(s => s.id === who.sessionId);
    return json(200, { mode: AUTH_MODE, signedIn: !!who, ...(who ? { role: who.role, name: who.name, expiresAt: now ? now.expiresAt : null } : {}) });
  }
  if (!PROTECTED) return fail(res, 404, "AUTH_OFF", "Sign-in is off: this game runs in trusted-table mode.");
  if (p === "/api/auth/login" && req.method === "POST") return input(a => {
    const r = auth.login({ role: a.role, name: a.name, secret: a.secret, address: remoteAddress(req) });
    if (!r.ok) {
      if (r.code === "RATE_LIMITED") { res.setHeader("Retry-After", String(r.retryAfterS)); return fail(res, 429, r.code, r.message); }
      return fail(res, r.code === "BAD_REQUEST" ? 400 : 401, r.code, r.message);
    }
    // the token goes in the HttpOnly cookie; it is in the body only for a program that asks for it ("bearer": true)
    json(200, { role: r.session.role, name: r.session.name, expiresAt: r.session.expiresAt, ...(a.bearer === true ? { token: r.token } : {}) },
      { "Set-Cookie": Authentication.sessionCookie(r.token, { maxAgeS: auth.options.maxAgeMs / 1000, secure }) });
  });
  if (p === "/api/auth/logout" && req.method === "POST") {
    auth.logout(Authentication.tokenFrom(req.headers));
    if (who) endStreams([who.sessionId]);
    return json(200, { signedIn: false }, { "Set-Cookie": Authentication.clearedCookie({ secure }) });
  }
  // the DM's: players and their join codes. A code is in the answer once, when it is made or reset, and never again.
  if (p === "/api/auth/players") {
    if (req.method === "GET") return json(200, { players: auth.listPlayers() });
    if (req.method === "POST") return input(a => {
      if (a.action === "add") return json(200, auth.addPlayer(a.name));
      if (a.action === "reset") { const r = auth.resetCode(a.name); endStreams(r.endedSessions); return json(200, { name: r.name, code: r.code }); }
      if (a.action === "remove") { const r = auth.removePlayer(a.name); endStreams(r.endedSessions); return json(200, { name: r.name, removed: true }); }
      fail(res, 400, "BAD_ACTION", "action is add, reset or remove.");
    });
  }
  // the DM's: who is signed in, and ending sessions
  if (p === "/api/auth/sessions") {
    if (req.method === "GET") return json(200, { sessions: auth.listSessions().map(s => ({ ...s, current: s.id === who.sessionId })) });
    if (req.method === "POST") return input(a => {
      let ended;
      if (a.action === "revoke" && typeof a.id === "string") ended = auth.revokeSession(a.id);
      else if (a.action === "revokePlayer" && typeof a.name === "string") ended = auth.revokeName(a.name, "player");
      else if (a.action === "revokeOthers") ended = auth.revokeAll({ keep: who.sessionId });
      else return fail(res, 400, "BAD_ACTION", "action is revoke (with id), revokePlayer (with name) or revokeOthers.");
      endStreams(ended);
      json(200, { ended: ended.length });
    });
  }
  return fail(res, 404, "NOT_FOUND", "Unknown sign-in request.");
}
const mb = bytes => String(Math.round(bytes / 1e5) / 10); // a size in MB (20 MB = 20e6 bytes, as the upload limit is written), one decimal at most
// This is also used while the startup catalog is built, before clean is initialized.
function mapName(value) { return String(value || "").replace(/[<>]/g, "").slice(0, 80).replace(/[^\w -]/g, "").trim() || "Custom map"; }
function campaignMapNameTaken(name, maps) {
  const key = mapName(name).toLowerCase();
  return maps.some(m => !m.custom && mapName(m.name).toLowerCase() === key);
}
function nonShadowingMapName(name, maps) {
  // Old saves may already contain a colliding uploaded name. Keep its URL
  // intact, but do not let its display name key campaign room scenes.
  if (!campaignMapNameTaken(name, maps)) return name;
  const base = mapName(name);
  for (let i = 1; ; i++) {
    const suffix = i === 1 ? " - uploaded" : " - uploaded " + i;
    const candidate = base.slice(0, 80 - suffix.length).trimEnd() + suffix;
    if (!campaignMapNameTaken(candidate, maps)) return candidate;
  }
}
function uploadedMapEntry(file, name, dims) {
  return { name, url: "/map-uploads/" + encodeURIComponent(file), cols: null, ...dims, note: null, custom: true };
}
function cleanupMapStage(dir) {
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 2, retryDelay: 10 }); }
  catch (e) { console.error("Private map staging cleanup failed", e); }
}
function writeUploadedMap(full, bytes) {
  // Stage in the private data directory, never in a served map filename.
  const dir = fs.mkdtempSync(path.join(GAME_DIR, ".map-upload-")), tmp = path.join(dir, "image.tmp");
  try {
    fs.writeFileSync(tmp, bytes, { flag: "wx" });
    if (fs.existsSync(full)) throw new Error("Map filename collision");
    fs.renameSync(tmp, full);
  } finally { cleanupMapStage(dir); }
}
function retireUploadedMap(full) {
  // Called only after the game no longer references the room on disk.
  // Rename atomically out of the published directory, then clean up privately.
  // If cleanup is denied, the complete retired file is no longer a map.
  const dir = fs.mkdtempSync(path.join(GAME_DIR, ".map-delete-"));
  try { fs.renameSync(full, path.join(dir, "image")); }
  finally { cleanupMapStage(dir); }
}
function writeMapNames(names) {
  const tmp = MAP_NAMES + ".tmp";
  try { fs.writeFileSync(tmp, JSON.stringify(names)); fs.renameSync(tmp, MAP_NAMES); }
  finally { try { fs.unlinkSync(tmp); } catch (e) { if (e.code !== "ENOENT") console.error("Map name staging cleanup failed", e); } }
}
function refreshMapClients(includeState) {
  catCache = null;
  if (includeState) {
    try { broadcastState(); } catch (e) { console.error("Map state broadcast failed", e); }
  }
  try { broadcastCatalog(); } catch (e) { console.error("Map catalog broadcast failed", e); }
}
// Every request body is read here, and only here (tests/security/malformed-requests.test.js). At most limit bytes are kept.
// A body declared larger (Content-Length) is refused with 413 before a byte of it is read (and before "100 Continue" is sent
// to a sender that asked for it); one sent without a length is refused the moment it passes the limit. One 413 is sent and
// nothing more is kept or handed to the route. The rest is read and dropped so the sender reads the answer rather than a broken
// connection (closing at once resets a sender still sending, as browsers and fetch are), but at most BODY_DRAIN_BYTES and for
// at most BODY_DRAIN_MS: past either the connection is closed. A body declared larger than that is answered with
// Connection: close and not drained. tooBig(res) answers the 413 in the route's own form; the default is the API's
// {"error":{"code":"TOO_LARGE","message"}}.
const BODY_DRAIN_BYTES = 25e6, BODY_DRAIN_MS = 10e3;
const sizeText = n => n >= 1e6 ? Math.round(n / 1e6) + " MB" : Math.max(1, Math.round(n / 1e3)) + " kB";
const bodyTooBig = (res, limit) => fail(res, 413, "TOO_LARGE", `The request is larger than the ${sizeText(limit)} this address takes.`);
function body(req, res, limit, cb, tooBig = r => bodyTooBig(r, limit)) {
  const parts = []; let size = 0, refused = false, ended = false;
  const refuse = close => {
    refused = true; parts.length = 0;
    const timer = setTimeout(() => { if (!ended) req.destroy(); }, BODY_DRAIN_MS); timer.unref();
    req.once("end", () => clearTimeout(timer)); req.once("close", () => clearTimeout(timer));
    if (res.headersSent || res.destroyed) return;
    try { if (close) res.setHeader("Connection", "close"); tooBig(res); } catch { answerError(res, 413, "The request is too large."); }
  };
  const declared = Number(req.headers["content-length"]);
  if (Number.isFinite(declared) && declared > limit) refuse(declared > limit + BODY_DRAIN_BYTES);
  else if (/^100-continue$/i.test(req.headers.expect || "") && !res.headersSent) res.writeContinue();
  req.on("data", d => {
    size += d.length;
    if (refused) { if (size > limit + BODY_DRAIN_BYTES) req.destroy(); return; }
    if (size > limit) refuse(false); else parts.push(d);
  });
  req.on("end", () => {
    ended = true;
    if (refused) return;
    try { cb(Buffer.concat(parts)); } catch (e) { console.error("Request failed", e); answerError(res, 500, "The server could not do that."); }
  });
  req.on("error", () => {});
}
// The map, picture and setup routes: their 413 says the route's own limit in words, in the API's one error shape (body reads the body).
function mapBody(req, res, limit, cb, tooBig = "Map request exceeds size limit") {
  return body(req, res, limit, cb, r => fail(r, 413, "TOO_LARGE", tooBig));
}
// A refused request: {"error":{"code","message"}} with its status. code is a fixed word a program can test (DM_REQUIRED,
// UNKNOWN_ACTION...); message is the sentence a person is shown.
function fail(res, status, code, message) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify({ error: { code, message } }));
}
// The methods app/openapi.json lists for an /api/ path ({id} matches one part of the path), upper case; none for a path it
// does not have. Read once; tests/openapi.test.js keeps the file and the routes in step.
let apiPathTable = null;
function apiMethods(p) {
  if (!apiPathTable) {
    apiPathTable = [];
    try {
      const spec = JSON.parse(fs.readFileSync(path.join(__dirname, "openapi.json"), "utf8"));
      for (const [k, item] of Object.entries(spec.paths || {})) apiPathTable.push({ re: new RegExp("^" + k.split(/\{\w+\}/).map(x => x.replace(/[.*+?^$()|[\]\\]/g, "\\$&")).join("[^/]+") + "$"),
        methods: Object.keys(item).filter(m => ["get", "post", "put", "patch", "delete"].includes(m)).map(m => m.toUpperCase()) });
    } catch (e) { console.error("openapi.json could not be read", e.message); }
  }
  const row = apiPathTable.find(r => r.re.test(p));
  return row ? row.methods : [];
}
// When something goes wrong while answering: say so if nothing was sent yet, otherwise end that one answer. Never an uncaught error.
// The answer is the API's one error shape; its code follows the status (an address that cannot be read, too large, the server).
const ANSWER_CODES = { 400: "BAD_ADDRESS", 413: "TOO_LARGE", 500: "SERVER" };
function answerError(res, status, text) {
  try {
    if (res.headersSent) return res.destroy();
    fail(res, status, ANSWER_CODES[status] || "SERVER", text);
  } catch { try { res.destroy(); } catch {} }
}
// Structural completeness checks; these are not a full image decoder.
function completeMapImage(b, ext) {
  if (ext === "png") {
    let data = false;
    for (let i = 8; i + 12 <= b.length;) {
      const size = b.readUInt32BE(i), end = i + 12 + size, type = b.toString("ascii", i + 4, i + 8);
      if (end > b.length) return false;
      if (type === "IDAT" && size) data = true;
      if (type === "IEND") return data && size === 0 && end === b.length;
      i = end;
    }
    return false;
  }
  if (ext === "jpg") return b.length > 12 && b[b.length-2] === 255 && b[b.length-1] === 217 && b.includes(Buffer.from([255,218]));
  if (ext === "webp") {
    if (b.length < 20 || b.readUInt32LE(4) + 8 !== b.length) return false;
    let image = false, i = 12;
    for (; i + 8 <= b.length;) {
      const type = b.toString("ascii", i, i+4), size = b.readUInt32LE(i+4);
      if ((type === "VP8 " && size > 10) || (type === "VP8L" && size > 5) || (type === "ANMF" && size > 16)) image = true;
      i += 8 + size + (size & 1);
      if (i > b.length) return false;
    }
    return image && i === b.length;
  }
  return false;
}
// Token pictures (/api/upload): the declared Content-Type must name an accepted picture type (the whole media type, not a match
// anywhere in the header), and the bytes must be a whole picture of that same type. Returns the stored file's extension, or a
// refusal. The extension then decides the type /uploads/ sends it back as; the bytes are never sniffed again.
const TOKEN_TYPES = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
const TOKEN_FORMAT_NAMES = { png: "PNG", jpg: "JPEG", webp: "WebP", gif: "GIF" };
function tokenImageFormat(b) {
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "png";
  if (b.length >= 3 && b[0] === 255 && b[1] === 216 && b[2] === 255) return "jpg";
  if (b.length >= 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "webp";
  if (b.length >= 6 && /^GIF8[79]a$/.test(b.toString("ascii", 0, 6))) return "gif";
  return null;
}
function completeTokenImage(b, ext) {
  if (ext === "gif") return b.length >= 14 && b.readUInt16LE(6) > 0 && b.readUInt16LE(8) > 0 && b.includes(0x2c, 13) && b[b.length - 1] === 0x3b;
  return !!imageDimensions(b) && completeMapImage(b, ext);
}
function checkTokenUpload(contentType, b) {
  const declared = TOKEN_TYPES[String(contentType || "").split(";")[0].trim().toLowerCase()];
  if (!declared || !b.length) return { status: 400, text: "PNG, JPG, WEBP or GIF up to 5 MB" };
  const actual = tokenImageFormat(b);
  if (!actual) return { status: 400, text: `This file is not a ${TOKEN_FORMAT_NAMES[declared]} picture: a token picture must be a real PNG, JPG, WEBP or GIF image.` };
  if (actual !== declared) return { status: 400, text: `This file was sent as ${TOKEN_FORMAT_NAMES[declared]} but is a ${TOKEN_FORMAT_NAMES[actual]} picture: its type and its contents must match.` };
  if (!completeTokenImage(b, actual)) return { status: 400, text: `This ${TOKEN_FORMAT_NAMES[actual]} file is damaged or incomplete and cannot be used as a token picture.` };
  return { ext: actual };
}

// Security headers on every answer, pages and API alike (docs/security-model.md, tests/security/security-headers.test.js).
// The pages run only the app's own files: no inline script, no inline event handler, no eval, and nothing from another site. An
// inline <style> block in a page the app serves is allowed by its hash, worked out here from the file itself; style attributes
// are not allowed, so the client sets styles through element.style. Pictures may be the app's own, data: or blob: (a token
// picture being cut out in the browser). No other site may frame a page (clickjacking), no answer is sniffed into another type,
// and an address (a join code or content key in it) is never sent to another site as a referrer.
function inlineStyleHashes() {
  const hashes = new Set();
  for (const name of ["index.html", "api-docs.html"]) {
    let html = ""; try { html = fs.readFileSync(path.join(CLIENT, name), "utf8"); } catch {}
    for (const m of html.matchAll(/<style>([\s\S]*?)<\/style>/g)) hashes.add("'sha256-" + crypto.createHash("sha256").update(m[1], "utf8").digest("base64") + "'");
  }
  return [...hashes];
}
const CONTENT_SECURITY_POLICY = ["default-src 'self'", "script-src 'self'", "style-src 'self' " + inlineStyleHashes().join(" "), "img-src 'self' data: blob:",
  "connect-src 'self'", "font-src 'self'", "media-src 'self'", "object-src 'none'", "worker-src 'none'", "base-uri 'none'", "form-action 'self'",
  "frame-ancestors 'none'"].map(d => d.trim()).join("; ");
const SECURITY_HEADERS = { "Content-Security-Policy": CONTENT_SECURITY_POLICY, "X-Frame-Options": "DENY", "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin" }; // not no-referrer: with it a browser may send "Origin: null" on some of the page's own requests, which sameSite() refuses
function securityHeaders(res) { for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v); }

// One request. An address that cannot be read (a broken %-code, a stray zero byte) is answered 400, and nothing a request does
// may stop the server: whatever goes wrong inside is answered 500 and logged.
// A request that asks for "100 Continue" is answered as any other: body() sends the 100 only to a body it will read.
const handleRequest = (req, res) => {
  securityHeaders(res);
  let url, p;
  try {
    url = new URL(req.url, "http://x"); p = decodeURIComponent(url.pathname);
    if (p.includes("\0")) throw new URIError("zero byte in the address");
  } catch { return answerError(res, 400, "That address cannot be read."); }
  heardFrom(req); // a DM screen that still asks for things is there (ONE_CODE)
  try { return route(req, res, url, p); }
  catch (e) { console.error("Request failed", req.method, req.url, e); return answerError(res, 500, "The server could not do that."); }
};
http.createServer(handleRequest).on("checkContinue", handleRequest).on("clientError", (e, socket) => { try { socket.destroy(); } catch {} }) // a request that is not HTTP at all
  .listen(PORT, function () { console.log(`${TITLE} on :${this.address().port} (content ${CONTENT}) Diabolic VTT ${APP.version}${APP.build ? " build " + APP.build : ""}`); });
// API versioning (docs/versioning.md): every /api answer says the API generation it speaks in API-Version. A request that leans
// on something deprecated is still answered as before, with Deprecation: true and a Warning that says what to send instead.
const API_VERSION = "1";
function deprecated(req, what) {
  const res = req.dvttRes;
  if (!res || res.headersSent) return;
  res.setHeader("Deprecation", "true"); res.setHeader("Warning", `299 - "Deprecated: ${what}."`);
}
function route(req, res, url, p) {
  req.dvttRes = res;
  if (p.startsWith("/api/")) res.setHeader("API-Version", API_VERSION);
  // Versioned names: every /api/<path> also answers as /api/v1/<path>, by the very same handler below, so the answer is the same.
  // /api/v1/game/... are v1's own routes and keep their names; /api/v1/v1/... is not a second alias.
  if (p.startsWith("/api/v1/") && !/^\/api\/v1\/(game|v1)(\/|$)/.test(p)) p = "/api/" + p.slice(8);
  // Protected mode: what the route needs (engine/authorization.js), decided here for every request before any route runs, the
  // event stream included. Trusted mode skips this: the routes keep their own checks, as before.
  if (PROTECTED) {
    const d = Authorization.decide({ mode: AUTH_MODE, need: Authorization.requirement(req.method, p, AUTH_OPTIONS), principal: principalOf(req) });
    if (!d.ok) return fail(res, d.status, d.code, d.message);
    if (!sameSite(req)) return fail(res, 403, "CROSS_SITE", "That request came from another site.");
  }
  if (p.startsWith("/api/auth/")) return authRoute(req, res, p);
  if (p === "/api/events") {
    const c = { res, id: crypto.randomUUID(), since: Date.now(), heroId: null, dm: url.searchParams.get("role") === "dm" && dmKeyAccepted(req, url), name: clean(url.searchParams.get("name")), device: clean(url.searchParams.get("device"), 40) };
    // protected: the role and name are the session's, whatever the address asks for; no guest names
    const signedIn = principalOf(req);
    if (signedIn) Object.assign(c, { dm: signedIn.role === "dm", name: signedIn.name, sessionId: signedIn.sessionId, device: "" });
    // A game started from the DM dashboard: its DM is whoever has its DM key (or the deployment's passphrase), and a player
    // needs its join code. The root game keeps the deployment's rule (docs/dm-dashboard.md, permissions). Protected mode: the
    // signed-in session decides, so a DM's session is the DM of every game and a signed-in player needs no game code.
    if (!signedIn && url.searchParams.get("role") === "dm" && GAME_RECORD && GAME_RECORD.dmKeyHash) c.dm = dmOfGame(req, url, GAME_RECORD);
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
    if (!signedIn && url.searchParams.get("role") === "dm" && !c.dm && GAME_RECORD && GAME_RECORD.layout !== "root") {
      send(c, { type: "refused", code: "DM_KEY", message: ONE_CODE ? codeLimited(req) ? "Too many wrong codes from this device. Wait a few minutes." : "That is not the code of the game being played." : GAME_RECORD.openDm && !process.env.DM_PASSPHRASE ? "To be this game's DM, press Join as DM and type the game's join code." : "This game takes its DM only with its DM key." });
      return res.end();
    }
    const seated = c.dm && !signedIn ? seatedDM(req, url) : null; c.seen = Date.now();
    if (seated) { send(c, { type: "refused", code: "DM_SEATED", message: seatTaken(seated) }); return res.end(); }
    if (!c.dm && (url.searchParams.get("role") !== "dm" || signedIn) && GAME_RECORD && GAME_RECORD.mode === "authoring") {
      send(c, { type: "refused", code: "AUTHORING", message: "The DM is building a campaign. Players join once a game of it is started." });
      return res.end();
    }
    if (!signedIn && url.searchParams.get("role") !== "dm" && (codeLimited(req) || !joinCodeAccepted(url))) {
      if (!codeLimited(req)) codeMissed(req);
      send(c, { type: "refused", code: "JOIN_CODE", message: codeLimited(req) ? "Too many wrong join codes from this device. Wait a few minutes." : "That join code is not the code of the game being played. Check it with your DM." });
      return res.end();
    }
    if (!signedIn && url.searchParams.get("guest") === "1") c.name = guestNameFor(c.name, c.device);
    // A player's screen may name the hero it remembers, so its very first view is that hero's and not the table's. It counts
    // only when it is the id of a sheet that is a hero now; anything else is the same as no hero. Kept for this connection, never saved.
    // Protected: only a hero of this player's own.
    const asked = c.dm ? [] : url.searchParams.getAll("hero");
    let hero = asked.length === 1 && /^[\w-]{6,40}$/.test(asked[0]) ? state.sheets.find(s => s.id === asked[0] && !s.role) : null;
    if (hero && signedIn && !Authorization.controlsSheet(signedIn, hero)) hero = null;
    if (hero) { c.heroId = c.remembered = hero.id; c.heroPick = ++heroPicks; }
    // you: the name this screen is connected under (a guest's may differ from the one it asked for) and its connection id,
    // which only this screen is told and which it sends back with its hero choice
    recordDiscoveries(); const maps = visionMaps(); explore(maps);
    const sight = sightFor(c, maps);
    send(c, { type: "hello", you: { name: c.name, connection: c.id, dm: c.dm, ...(req.dmKeyWait ? { dmKeyWait: req.dmKeyWait } : {}), ...(c.dm && !PROTECTED ? { contentKey: dmContentKey } : {}) }, game: helloGame(c), catalog: catalogFor(c), state: { ...viewFor(c, sight), chat: chatHistory(c, sight) } });
    clients.add(c); presence(); veilMoved(); req.on("close", () => { clients.delete(c); presence(); veilMoved(); }); return;
  }
  const lt = p.match(/^\/letter\/([A-Z0-9_])-(\d{1,3})\.svg$/);
  if (lt) { // lettered hero token, drawn on request
    const ch = lt[1] === "_" ? "?" : lt[1], h = Number(lt[2]) % 360;
    res.writeHead(200, { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400" });
    return res.end(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h},55%,48%)"/><stop offset="1" stop-color="hsl(${h},60%,24%)"/></linearGradient></defs>` +
      `<circle cx="128" cy="128" r="120" fill="url(#g)" stroke="#b89c7c" stroke-width="14"/><circle cx="128" cy="128" r="112" fill="none" stroke="#0008" stroke-width="2"/>` +
      `<text x="128" y="136" font-family="Georgia,serif" font-size="150" font-weight="bold" fill="#fff" stroke="#0009" stroke-width="3" text-anchor="middle" dominant-baseline="middle">${ch}</text></svg>`);
  }
  if (p === "/favicon.ico") { res.writeHead(204, { "Cache-Control": "public, max-age=86400" }); return res.end(); } // no icon: an empty answer, not a 404
  // the name for somebody who joins without typing one: "Adventurer", then "Adventurer 2", "Adventurer 3"...
  if (p === "/api/guest-name") { res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }); return res.end(guestName()); }
  // Is the server well (for a container health check, or a look before the session): no sign-in. 503 while the game cannot be saved.
  if (p === "/api/health") {
    let writable = true;
    try { fs.accessSync(DATA, fs.constants.W_OK); } catch { writable = false; }
    const ok = saveHealth.ok && writable;
    res.writeHead(ok ? 200 : 503, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    return res.end(JSON.stringify({ ok, uptimeS: Math.round(process.uptime()), clients: clients.size, dmConnected: [...clients].some(c => c.dm),
      lastSaveOk: saveHealth.ok, lastSaveAt: saveHealth.at, ...(writable ? {} : { dataWritable: false }) }));
  }
  if (p === "/api/version") {
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    return res.end(JSON.stringify({ app: "diabolic-vtt", version: APP.version, build: APP.build, api: API_VERSION, node: process.version, campaign: TITLE }));
  }
  // The API as OpenAPI 3.1 (app/openapi.json; tests/openapi.test.js keeps it and the routes in step), and a page that shows it.
  if (p === "/api/openapi.json") return sendFile(res, path.join(__dirname, "openapi.json"));
  if (p === "/api/docs") return sendFile(res, path.join(CLIENT, "api-docs.html"));
  // Saved-game backups (DM connection only): list, back up now, import a file, download one, restore one.
  if (p === "/api/v1/game/backups" || p.startsWith("/api/v1/game/backups/")) return backupRoute(req, res, p);
  // The DM dashboard (docs/dm-dashboard.md): the campaign library, the games, Start, Resume; and a player's join code.
  if (p === "/api/games" || p.startsWith("/api/games/") || p === "/api/library/campaigns" || p === "/api/join") return dashboardRoute(req, res, url, p);
  if (LIBRARY_CHANGES.has(p)) return dashboardRoute(req, res, url, p); // rename, duplicate or delete a campaign
  // The Campaign Creator (docs/campaign-creator.md): the draft being edited, and campaign packages (check, export, import).
  if (p === "/api/creator" || p.startsWith("/api/creator/")) return creatorRoute(req, res, url, p);
  if (p === "/api/library/validate" || p === "/api/library/export" || p === "/api/library/import") return libraryPackageRoute(req, res, url, p);
  // The game as it is now, read only (DM connection only): view=dm the whole game with exploration; view=player exactly the
  // state message a player's screen is sent, for the hero given (none: the table's view). Nothing is recorded or saved.
  if (p === "/api/v1/game/state") {
    if (!mapDM(req)) return v1Error(res, 403, "DM_REQUIRED", "DM connection required");
    if (req.method !== "GET") return v1Error(res, 405, "METHOD_NOT_ALLOWED", "Use GET.");
    const view = url.searchParams.get("view") || "dm", heroId = url.searchParams.get("hero");
    if (view === "dm") return v1Json(res, 200, { ...state, exploration: ExplorationStore.toJSON(explored) });
    if (view !== "player") return v1Error(res, 400, "BAD_VIEW", "view is dm or player.");
    let hero = null;
    if (heroId !== null) {
      hero = /^[\w-]{1,60}$/.test(heroId) ? state.sheets.find(s => s.id === heroId && !s.role) : null;
      if (!hero) return v1Error(res, 404, "NO_HERO", "There is no hero with that id.");
    }
    // a screen that is not connected: the hero's player, with that hero chosen, as a player's screen is
    const c = { id: "inspect", dm: false, name: hero ? clean(hero.owner) : "", heroId: hero ? hero.id : null };
    return v1Json(res, 200, viewFor(c, sightFor(c, visionMaps())));
  }
  // The join screen asks for this before anybody has a role: it gets the players' catalog. Only a connected DM is sent the DM's.
  if (p === "/api/catalog") { res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" }); recordDiscoveries(); return res.end(JSON.stringify(catalogFor({ dm: mapDM(req) }))); }
  if (p === "/api/rules-catalog" || p === "/api/rules-catalog/entry") {
    let status, out;
    if (PROTECTED && (principalOf(req) || {}).role !== "dm") url.searchParams.delete("role"); // role=dm is the DM's session's, not the address's
    try { [status, out] = rulesCatalogRoute(p, url.searchParams); } catch (e) { console.error(e); [status, out] = [500, { error: { code: "RULES_UNAVAILABLE", message: "Rules catalog unavailable" } }]; }
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }); return res.end(JSON.stringify(out));
  }
  if (p.startsWith("/granted/")) return grantedRoute(res, p);
  if (p === "/engine/map-grid.js") return sendFile(res,path.join(__dirname,"engine","map-grid.js"));
  if (p === "/engine/creature-profiles.js") return sendFile(res,path.join(__dirname,"engine","creature-profiles.js")); // the DM's panel reads a pack profile with the server's own engine
  if (p === "/engine/party-ledger.js") return sendFile(res,path.join(__dirname,"engine","party-ledger.js")); // the page reads a hero's things and points with the server's own rules
  if (p === "/engine/map-drawings.js") return sendFile(res,path.join(__dirname,"engine","map-drawings.js")); // the page thins a freehand stroke with the module's own simplify
  if (p === "/engine/vision.js") return sendFile(res,path.join(__dirname,"engine","vision.js")); // the DM's wall editor checks limits with the server's own engine
  if (p === "/engine/vision-check.js") {
    let script;
    try { script = visionCheckForBrowser(); } catch (e) { console.error(e); res.writeHead(500); return res.end("engine unavailable"); }
    res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache", "Content-Length": script.length }); return res.end(req.method === "HEAD" ? undefined : script);
  }
  if (p === "/engine/exploration.js") {
    let script;
    try { script = explorationForBrowser(); } catch (e) { console.error(e); res.writeHead(500); return res.end("engine unavailable"); }
    res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache", "Content-Length": script.length }); return res.end(req.method === "HEAD" ? undefined : script);
  }
  if (p === "/engine/bundle.js") {
    let bundle;
    try { bundle = engineBundle(); } catch (e) { console.error(e); res.writeHead(500); return res.end("engine unavailable"); }
    const headers = { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache", ETag: bundle.etag }; // kept by the browser, checked on each load
    if (req.headers["if-none-match"] === bundle.etag) { res.writeHead(304, headers); return res.end(); }
    res.writeHead(200, { ...headers, "Content-Length": bundle.body.length }); return res.end(req.method === "HEAD" ? undefined : bundle.body);
  }
  if (p === "/api/action" && req.method === "POST") return body(req, res, 1e5, b => {
    // What a thrown refusal says to whoever asked: its own words, which the app writes for people (also on a RangeError, such
    // as "Total class level cannot exceed 20"). Only a fault of the engine itself is replaced by a plain line; the log has it.
    const refusalWords = e => (((e instanceof TypeError || e instanceof ReferenceError) && /is not a function|is not defined|is not iterable|Cannot read|Cannot set|undefined|null/.test(String(e && e.message))) || (e instanceof RangeError && /call stack|Invalid (array|string) length|out of memory/i.test(String(e && e.message))) ? "That did not work. Try again." : String((e && e.message) || "That did not work. Try again."));
    try {
      // who sent it comes from the sender's connection (x-connection), not from the body's role and who
      let a; try { a = JSON.parse(b); } catch { a = null; }
      if (!a || typeof a !== "object" || Array.isArray(a)) return fail(res, 400, "BAD_REQUEST", "An action must be a JSON object.");
      // A screen of a game that is no longer running (its connection ended when the server changed game), or one that has
      // disconnected, is refused rather than taken as a player of the game now running. A game started from the dashboard
      // takes actions only from a connected screen (which needed its join code or DM key).
      if (typeof staleAction === "function") { const stale = staleAction(req); if (stale) return fail(res, stale[0], stale[1], stale[2]); }
      const sender = typeof actionSender === "function" ? actionSender(req, a) : undefined;
      const out = act(a, sender); // most actions answer with nothing (204); a sheet action may have something to tell its sender
      if (out === undefined) { res.writeHead(204); res.end(); }
      else { res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(out)); }
    } catch (e) {
      if (e && e.refusal) return fail(res, e.refusal.status, e.refusal.code, e.message);
      // a fault of the program is never read out to the table as it is: a plain line instead (the log has the fault)
      console.error(e); fail(res, 400, "ACTION_REFUSED", refusalWords(e));
    }
  });
  // Local AI setup checks (DM only). Answers are JSON for this screen only; nothing is broadcast and no game state is sent to the model.
  if (p.startsWith("/api/local-ai/")) return localAiRoute(req, res, p);
  // ----- Phase 16D: GET /api/cover?attacker=<token id>&target=<token id> (DM only): the cover advice between two tokens -----
  if (p === "/api/cover" && req.method === "GET") {
    if (!mapDM(req)) return fail(res, 403, "DM_REQUIRED", "DM connection required");
    const id = k => { const v = url.searchParams.get(k); return typeof v === "string" && v.length <= 80 ? v : ""; };
    const a = state.tokens.find(t => t.id === id("attacker")), b = state.tokens.find(t => t.id === id("target"));
    if (!a || !b) return fail(res, 404, "NO_TOKEN", "That token is no longer on the map.");
    const cover = coverFor(a, b);
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    return res.end(JSON.stringify({ attacker: a.id, target: b.id, cover }));
  }
  // ----- end Phase 16D -----
  // ----- Phase 16E: GET /api/area?shape=&size=&height=&width=&origin=&toward=&map= (DM only): who an area of effect touches -----
  if (p === "/api/area" && req.method === "GET") {
    if (!mapDM(req)) return fail(res, 403, "DM_REQUIRED", "DM connection required");
    try {
      const text = JSON.stringify(areaQuery(url.searchParams));
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" }); return res.end(text);
    } catch (e) { return fail(res, 400, "BAD_REQUEST", e.message); }
  }
  // ----- end Phase 16E -----
  // The saved heroes a connected screen is offered (docs/saved-heroes.md).
  if (p === "/api/saved-heroes" && req.method === "GET") {
    const c = senderConnection(req);
    if (!c) return fail(res, 403, "JOIN_REQUIRED", "Join the game first.");
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    return res.end(JSON.stringify({ heroes: savedHeroList(c.name, c.dm) }));
  }
  if (p === "/api/hero-preview" && req.method === "GET") {
    if (!mapDM(req)) return fail(res, 403, "DM_REQUIRED", "DM connection required");
    try {
      const map = url.searchParams.get("map"), hero = url.searchParams.get("hero");
      if (!validMap(map)) throw new Error("Unknown map");
      const out = JSON.stringify(heroPreview(map, typeof hero === "string" && hero.length <= 60 ? hero : ""));
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" }); return res.end(out);
    } catch (e) { return fail(res, 400, "BAD_REQUEST", e.message); }
  }
  // Live lighting is game state, not an editor save. Use the same connected DM
  // check as the room setup API; the authored setup and revision stay untouched.
  if(p==="/api/darkness-door"&&req.method==="POST"){
    if (!mapDM(req)) return fail(res, 403, "DM_REQUIRED", "DM connection required");
    return mapBody(req,res,4096,b=>{
      try{
        const a=JSON.parse(b);
        if(!a||Object.keys(a).some(k=>!["map","id","state"].includes(k))||!validMap(a.map)||!["open","closed"].includes(a.state))throw Error("Choose a darkness door.");
        const config=resolvedMapConfig(a.map).configuration,i=config?.doorIds.indexOf(a.id);
        if(!config?.vision.doors[i]?.darknessOnly)throw Error("Choose a darkness door.");
        if(a.state==="closed"&&!DarknessDoors.entry(state.darknessDoorState,a.map,a.id))throw Error("Open the door first.");
        const previous=state.darknessDoorState;
        state.darknessDoorState=DarknessDoors.change(previous||{},a.map,a.id,a.state);
        try{save(true);}catch(e){state.darknessDoorState=previous;throw e;}
        dropVision(a.map);broadcastState();res.writeHead(204);res.end();
      }catch(e){fail(res,400,"BAD_REQUEST",e.message);}
    });
  }
  if (p === "/api/exit-seal" && req.method === "POST") {
    if (!mapDM(req)) return fail(res, 403, "DM_REQUIRED", "DM connection required");
    return mapBody(req,res,4096,b=>{
      try{
        const a=JSON.parse(b);
        if(!a||typeof a!=="object"||Array.isArray(a)||Object.keys(a).some(k=>!["map","lifted"].includes(k))||!validMap(a.map)||typeof a.lifted!=="boolean")throw Error("Choose a room and whether to lift its exit seal.");
        if(!LairExitSeal.exits(resolvedMapConfig(a.map).configuration?.vision).length)throw Error("This room has no marked exit.");
        const previous=state.liftedExitSeals,next={...previous};
        if(a.lifted)next[a.map]=true;else delete next[a.map];
        state.liftedExitSeals=next;
        try{save(true);}catch(e){state.liftedExitSeals=previous;throw e;}
        broadcastState();res.writeHead(204);res.end();
      }catch(e){fail(res,400,"BAD_REQUEST",e.message);}
    });
  }
  if (p === "/api/room-light-state" && req.method === "POST") {
    if (!mapDM(req)) return fail(res, 403, "DM_REQUIRED", "DM connection required");
    return mapBody(req,res,16384,b=>{
      try {
        const a=JSON.parse(b);
        if(!a||typeof a!=="object"||Array.isArray(a)||!validMap(a.map))throw Error("Choose a room in this game.");
        const r=resolvedMapConfig(a.map);
        if(!r.configuration||r.warnings.length)throw Error("Set up the room lighting first.");
        MapConfiguration.validatePlay(r.configuration);
        const next=RoomLightState.change(state.roomLightState||{},a.map,r.configuration,a);
        const previous=state.roomLightState;
        state.roomLightState=next;
        try{save(true);}catch(e){state.roomLightState=previous;throw e;}
        dropVision(a.map);
        broadcastState();
        res.writeHead(200,{"Content-Type":"application/json","Cache-Control":"no-store"});
        res.end(JSON.stringify({map:a.map,extinguished:RoomLightState.extinguished(next,a.map,r.configuration)}));
      }catch(e){fail(res,400,"BAD_REQUEST",e.message);}
    });
  }
  if (p === "/api/map-configuration" && ["GET","POST"].includes(req.method)) {
    if (!mapDM(req)) return fail(res, 403, "DM_REQUIRED", "DM connection required");
    const reply = result => { res.writeHead(200,{"Content-Type":"application/json","Cache-Control":"no-store"}); res.end(JSON.stringify(result)); };
    const refused = e => e.code==="ROOM_REVISION_CONFLICT" ? fail(res,409,"ROOM_REVISION_CONFLICT",e.message) : fail(res,400,"BAD_REQUEST",e.message);
    if(req.method==="GET") {
      try {
        const url=new URL(req.url,"http://localhost").searchParams.get("map");
        if(!validMap(url)) throw new Error("Unknown map");
        return reply(mapConfigStatus(url));
      } catch(e) { return refused(e); }
    }
    return mapBody(req,res,MapConfiguration.MAX_BYTES,b=>{
      try {
        // players of a map where vision was or now is applied get their new view at once
        const a=JSON.parse(b), was=!!a && visionMaps().has(a.url);
        const markers=doorMarkerSnapshot([a?.url]);
        const result=mapConfigAction(a); catCache=null; reply(result); broadcastCatalog(); broadcast({type:"mapConfiguration"},true);
        if(was || visionMaps().has(a.url)) broadcastState();
        else refreshDoorMarkers(markers);
      }
      catch(e) { refused(e); }
    });
  }
  if (p === "/api/map-setups/export" && req.method === "GET") {
    if (!mapDM(req)) return fail(res, 403, "DM_REQUIRED", "DM connection required");
    try {
      const text=mapSetupsExport();
      res.writeHead(200,{"Content-Type":"application/json","Content-Disposition":'attachment; filename="map-setups.json"',"Cache-Control":"no-store"}); return res.end(text);
    } catch(e) { return fail(res,400,"BAD_REQUEST",e.message); }
  }
  if (p === "/api/map-setups/status" && req.method === "GET") {
    if (!mapDM(req)) return fail(res, 403, "DM_REQUIRED", "DM connection required");
    try {
      const text=JSON.stringify(mapSetupsStatus());
      res.writeHead(200,{"Content-Type":"application/json","Cache-Control":"no-store"}); return res.end(text);
    } catch(e) { return fail(res,400,"BAD_REQUEST",e.message); }
  }
  // ---- Phase 16C: the DM's ruler asks for the ground under its ends (elevationGround) ----
  if (p === "/api/elevation-ground" && req.method === "GET") {
    if (!mapDM(req)) return fail(res, 403, "DM_REQUIRED", "DM connection required");
    try {
      const q=new URL(req.url,"http://localhost").searchParams, text=JSON.stringify(elevationGround(q.get("map"),q.get("points")));
      res.writeHead(200,{"Content-Type":"application/json","Cache-Control":"no-store"}); return res.end(text);
    } catch(e) { return fail(res,400,"BAD_REQUEST",e.message); }
  }
  // step=check answers what the file would do and changes nothing; step=apply, with the same text, does it.
  if (p === "/api/map-setups/import" && req.method === "POST") {
    if (!mapDM(req)) return fail(res, 403, "DM_REQUIRED", "DM connection required");
    const step=url.searchParams.get("step");
    if (step!=="check" && step!=="apply") return fail(res,400,"BAD_STEP","Unknown step");
    return mapBody(req,res,MapSetupBundle.MAX_BYTES,b=>{
      try {
        const {jobs,answer}=mapSetupsPlan(b.toString("utf8")), write=step==="apply" && jobs.length>0;
        // players of a map where vision was or now is applied get their new view at once
        const before=write ? visionMaps() : new Map(), was=jobs.some(j=>before.has(j.url));
        const markers=write?doorMarkerSnapshot(jobs.map(j=>j.url)):null;
        if(write) { mapSetupsApply(jobs); catCache=null; }
        res.writeHead(200,{"Content-Type":"application/json","Cache-Control":"no-store"}); res.end(JSON.stringify({...answer,loaded:write}));
        if(!write) return;
        broadcastCatalog(); broadcast({type:"mapConfiguration"},true);
        const now=visionMaps();
        if(was || jobs.some(j=>now.has(j.url))) broadcastState();
        else refreshDoorMarkers(markers);
      } catch(e) { fail(res,500,"IMPORT_FAILED",e.message); }
    },"A room setup file may be 5 MB at most.");
  }
  if (p === "/api/map-manage" && req.method === "POST") {
    if (!mapDM(req)) return fail(res, 403, "DM_REQUIRED", "DM connection required");
    return mapBody(req, res, 10000, b => {
      try {
        const action = JSON.parse(b), map = catalog().maps.find(m => m.custom && m.url === action.url);
        if (!map) return fail(res, 404, "NO_MAP", "Uploaded map not found");
        if (typeof dropVision === "function") dropVision(map.url); // source-extraction tests run this route without it
        const file = decodeURIComponent(map.url.slice(13)), full = safeJoin(MAP_UPLOADS, file);
        if (action.type === "rename") {
          // Keep the original filename and URL stable; only the display name changes.
          const name = mapName(action.name);
          if (campaignMapNameTaken(name, catalog().maps)) return fail(res, 409, "NAME_TAKEN", "A campaign room already uses that name.");
          const names = { ...mapNames, [file]: name };
          writeMapNames(names); mapNames = names;
        } else if (action.type === "delete") {
          const start = catalog().maps.find(m => !m.custom && /^00 Start\b/i.test(m.name)) || catalog().maps.find(m => !m.custom);
          if (!start) return fail(res, 409, "NO_START_MAP", "A campaign start map is required before deletion");
          // Prepare relocation on a copy; retain the original state if preparation or persistence fails.
          const previous = state;
          let undoForget = null;
          state = JSON.parse(JSON.stringify(state));
          try {
          for (const sh of state.sheets.filter(sh => !sh.role && sh.room === map.url)) moveHero(sh, start.url);
          for (const sh of state.sheets) if (sh.room === map.url) sh.room = start.url;
          // Heroes and their companions have moved (moveHero). Whatever is still on the deleted map goes with it: monsters,
          // hidden ones too, and every other token that is not a hero's or a companion's.
          dropTokens(state.tokens.filter(t => t.map === map.url));
          if (state.map === map.url) state.map = start.url;
          delete state.grid[map.url]; if (state.gridStyle) delete state.gridStyle[map.url]; delete state.init[map.url]; delete state.progress[map.url];
          delete state.visionEnabled[map.url];
          if(state.roomLightState)delete state.roomLightState[map.url];
          if(state.darknessDoorState)delete state.darknessDoorState[map.url];
          if(state.liftedExitSeals)delete state.liftedExitSeals[map.url];
          if (state.revealAreas) delete state.revealAreas[map.url];
          if (typeof setPins === "function") setPins(map.url, []); // its pins go with it
          if (typeof setDrawings === "function") setDrawings(map.url, []); // and its sketches
          if (typeof forgetExplored === "function") undoForget = forgetExplored(map.url); // saved with the rest just below
          state.encounterRolls = state.encounterRolls.filter(r => r.map !== map.url);
          state.monsterCombatRolls = state.monsterCombatRolls.filter(r => r.map !== map.url);
          save(true);
          } catch (e) { state = previous; if (undoForget) undoForget(); throw e; }
          // The persisted state no longer references this room. If moving the
          // image out of the catalog fails, the intact map remains retryable,
          // but clients must still receive the already-saved relocation.
          try { retireUploadedMap(full); }
          catch (e) {
            console.error("Map retirement failed", e);
            mapDimensionCache.delete(full);
            refreshMapClients(true);
            return fail(res, 500, "MAP_DELETE_FAILED", "Could not remove map; game state was saved. Retry deletion.");
          }
          try { fs.unlinkSync(mapConfigFile(map.url)); } catch(e) { if(e.code!=="ENOENT") console.error("Map configuration cleanup failed",e); }
          mapDimensionCache.delete(full);
          delete mapNames[file];
          try { writeMapNames(mapNames); } catch (e) { console.error("Map name cleanup failed", e); }
        } else return fail(res, 400, "BAD_ACTION", "Unknown map action");
        refreshMapClients(true);
        res.writeHead(204); res.end();
      } catch (e) { console.error("Map management failed", e); fail(res, 400, "MAP_MANAGE_FAILED", "Map management failed"); }
    });
  }
  if (p === "/api/map-upload" && req.method === "POST") {
    if (!mapDM(req)) return fail(res, 403, "DM_REQUIRED", "DM connection required");
    return mapBody(req, res, 20e6, b => {
      const png = b.length >= 24 && b.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
      const jpg = b.length >= 4 && b[0] === 255 && b[1] === 216 && b[2] === 255;
      const webp = b.length >= 16 && b.toString("ascii",0,4) === "RIFF" && b.toString("ascii",8,12) === "WEBP";
      const ext = png ? "png" : jpg ? "jpg" : webp ? "webp" : null, dims = imageDimensions(b);
      // say which limit was hit
      const refuse = (status, text, code) => fail(res, status, code || (status === 409 ? "NAME_TAKEN" : status === 500 ? "STORE_FAILED" : "BAD_MAP"), text);
      if (!ext) return refuse(400, "This file type is not accepted: the map must be a PNG, JPEG or WebP image.");
      if (!dims || !completeMapImage(b, ext)) return refuse(400, `This ${ext.toUpperCase()} file is damaged or incomplete and cannot be used as a map.`);
      if (dims.width > 16000 || dims.height > 16000) return refuse(400, `The image is ${dims.width} × ${dims.height} px: a map may be at most 16000 px on its longest side.`);
      if (dims.width * dims.height > 64000000) return refuse(400, `The image is ${dims.width} × ${dims.height} px (${Math.round(dims.width * dims.height / 1e6)} megapixels): a map may be at most 64 megapixels.`);
      let map, full;
      try {
        const files = fs.readdirSync(MAP_UPLOADS, { withFileTypes: true }).filter(f => f.isFile());
        if (files.length >= MAP_COUNT_LIMIT) return refuse(507, `Map storage is full: ${MAP_COUNT_LIMIT} uploaded ${MAP_COUNT_LIMIT === 1 ? "map" : "maps"} at most. Delete unused maps first.`, "MAP_COUNT_LIMIT");
        if (files.reduce((sum, f) => sum + fs.statSync(path.join(MAP_UPLOADS, f.name)).size, 0) + b.length > MAP_BYTES_LIMIT)
          return refuse(507, `Map storage is full: uploaded maps may take ${mb(MAP_BYTES_LIMIT)} MB in all. Delete unused maps first.`, "MAP_BYTES_LIMIT");
        const name = mapName(req.headers["x-map-name"]);
        if (campaignMapNameTaken(name, catalog().maps)) return refuse(409, "A campaign room already uses that name.");
        const f = `${crypto.randomBytes(12).toString("hex")}-${name}.${ext}`;
        full = path.join(MAP_UPLOADS, f);
        map = uploadedMapEntry(f, name, dims);
        writeUploadedMap(full, b);
      } catch (e) {
        catCache = null;
        console.error("Map upload failed", e);
        return refuse(500, "Could not store map");
      }
      // Publication is committed. A later catalog/broadcast failure must not
      // report a failed upload for a complete, successfully stored image.
      mapDimensionCache.set(full, dims);
      refreshMapClients(false);
      res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify(map));
    }, "The file is larger than 20 MB: a map may be at most 20 MB.");
  }
  if (p === "/api/upload" && req.method === "POST") return mapBody(req, res, 5e6, b => {
    const refuse = (status, text, code) => fail(res, status, code || (status === 500 ? "STORE_FAILED" : "BAD_PICTURE"), text);
    const checked = checkTokenUpload(req.headers["content-type"], b);
    if (!checked.ext) return refuse(checked.status, checked.text);
    const files = fs.readdirSync(UPLOADS, { withFileTypes: true }).filter(f => f.isFile());
    if (files.length >= UPLOAD_COUNT_LIMIT) return refuse(507, `Picture storage is full: ${UPLOAD_COUNT_LIMIT} uploaded token ${UPLOAD_COUNT_LIMIT === 1 ? "picture" : "pictures"} at most. Ask the DM to delete unused ones from the uploads folder.`, "UPLOAD_COUNT_LIMIT");
    if (files.reduce((sum, f) => sum + fs.statSync(path.join(UPLOADS, f.name)).size, 0) + b.length > UPLOAD_BYTES_LIMIT)
      return refuse(507, `Picture storage is full: uploaded token pictures may take ${mb(UPLOAD_BYTES_LIMIT)} MB in all. Ask the DM to delete unused ones from the uploads folder.`, "UPLOAD_BYTES_LIMIT");
    const name = clean(req.headers["x-name"], 30).replace(/[^\w -]/g, "") || "token";
    const f = `${crypto.randomBytes(3).toString("hex")}-${name}.${checked.ext}`;
    try { fs.writeFileSync(path.join(UPLOADS, f), b); } catch (e) { console.error("Token upload write failed", e); return refuse(500, "The picture could not be stored on the server."); }
    catCache = null;
    res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ url: "/uploads/" + encodeURIComponent(f), name }));
    broadcastCatalog();
  }, "The picture is larger than 5 MB: a token picture may be at most 5 MB.");
  if (p.startsWith("/content/")) {
    const f=safeJoin(CONTENT,p.slice(9)), privateDir=path.join(CONTENT,"content","map-configs");
    // Reject case aliases on every platform, including case-insensitive volumes.
    const candidate=f?.toLowerCase(),blocked=privateDir.toLowerCase();
    if(!f||candidate===blocked||candidate.startsWith(blocked+path.sep)){res.writeHead(403);return res.end();}
    // which campaign files a player's screen may have: engine/authorization.js contentAccess, in both modes (a refusal is a 404)
    const d=Authorization.contentAccess({mode:AUTH_MODE,path:url.pathname,principal:principalOf(req),dm:!PROTECTED&&hasDmContentKey(url),facts:contentFacts()});
    if(!d.ok){res.writeHead(d.status,{"Cache-Control":"no-store"});return res.end(d.status===404?"not found":"");}
    // a file that is not everybody's is never kept by a shared cache, and by the browser only while the page uses it
    return sendFile(res,f,{"Cache-Control":Authorization.contentNeed(url.pathname)==="player"?"private, max-age=300":"private, no-store"});
  }
  if (p.startsWith("/srd/")) { const f = safeJoin(SRD, p.slice(5)); return f ? sendFile(res, f) : (res.writeHead(403), res.end()); }
  if (p.startsWith("/books/")) { const f = safeJoin(BOOKS, p.slice(7)); return f ? sendFile(res, f) : (res.writeHead(403), res.end()); }
  if (p.startsWith("/monster-profiles/")) { const f = safeJoin(PROFILES, p.slice(18)); return f ? sendFile(res, f) : (res.writeHead(403), res.end()); }
  if (p.startsWith("/map-uploads/")) { const f = safeJoin(MAP_UPLOADS, p.slice(13)); return f ? sendFile(res, f, { "X-Content-Type-Options": "nosniff" }) : (res.writeHead(403), res.end()); }
  if (p.startsWith("/saved-heroes/")) { // a saved hero's picture; its name (the hash of its contents) is told only in the list
    const f = savedHeroes.pictureFile(p.slice(14));
    if (!f) { res.writeHead(404, { "X-Content-Type-Options": "nosniff" }); return res.end("not found"); }
    return sendFile(res, f, { "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=300" });
  }
  if (p.startsWith("/uploads/")) { // only picture files, sent as the type their checked extension names, never sniffed
    const f = safeJoin(UPLOADS, p.slice(9));
    if (!f) { res.writeHead(403); return res.end(); }
    if (!IMG.test(f)) { res.writeHead(404, { "X-Content-Type-Options": "nosniff" }); return res.end("not found"); }
    return sendFile(res, f, { "X-Content-Type-Options": "nosniff" });
  }
  // An /api/ address no route above answered is the API's own refusal, never a page file: 405 when it is a route that takes
  // other methods (app/openapi.json names them in Allow), 404 when there is no such route.
  if (p.startsWith("/api/")) {
    const allow = apiMethods(p);
    if (allow.length) { res.setHeader("Allow", allow.join(", ")); return fail(res, 405, "METHOD_NOT_ALLOWED", `${p} takes ${allow.join(" or ")}.`); }
    return fail(res, 404, "NOT_FOUND", "There is no such API address.");
  }
  const f = safeJoin(CLIENT, p === "/" ? "index.html" : p.slice(1));
  return f ? sendFile(res, f) : (res.writeHead(403), res.end());
}
// ----- saved-game backups: /api/v1/game/backups (DM only) -----
// Three kinds, all whole games as stateText() writes them: "manual" (data/backups/game-<time>.json: Back up now, or a file the DM
// imported; newest 20 kept), "before-restore" (data/backups/before-restore-<time>.json, written before every restore; newest 10
// kept) and "before-reset" (data/state-before-reset-<time>.json, written by a campaign reset; see backupBeforeReset). The id of a
// backup is its file name without .json.
const BACKUP_ID = /^[\w.-]{1,80}$/;
// (the folders are the running game's: read when asked, as useGame can change them)
const backupKinds = () => [["before-reset", /^state-before-reset-.+$/, GAME_DIR, 10], ["before-restore", /^before-restore-.+$/, BACKUPS, 10], ["manual", /^game-.+$/, BACKUPS, 20]];
function backupKind(id) { return typeof id === "string" && BACKUP_ID.test(id) && !id.startsWith(".") ? backupKinds().find(([, re]) => re.test(id)) || null : null; }
function backupFile(id) { const k = backupKind(id); return k ? safeJoin(k[2], id + ".json") : null; }
function listBackups() {
  const out = [];
  for (const [kind, re, dir] of backupKinds()) {
    let names = [];
    try { names = fs.readdirSync(dir); } catch {}
    for (const f of names) {
      if (!f.endsWith(".json")) continue;
      const id = f.slice(0, -5);
      if (!re.test(id) || !BACKUP_ID.test(id)) continue;
      try { const st = fs.statSync(path.join(dir, f)); if (st.isFile()) out.push({ id, at: st.mtime.toISOString(), bytes: st.size, kind }); } catch {}
    }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
}
// Writes text as a new backup of the kind given (never over another file) and keeps that kind's newest ones. Answers its entry.
function writeBackup(prefix, text) {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  for (let i = 0; i < 50; i++) {
    const id = prefix + stamp + (i ? "-" + (i + 1) : ""), file = path.join(BACKUPS, id + ".json");
    try { fs.writeFileSync(file, text, { flag: "wx" }); }
    catch (e) { if (e.code === "EEXIST") continue; throw e; }
    const [kind, re, , keep] = backupKind(id);
    try {
      const old = fs.readdirSync(BACKUPS).filter(f => f.endsWith(".json") && re.test(f.slice(0, -5))).sort().reverse().slice(keep);
      for (const f of old) fs.unlinkSync(path.join(BACKUPS, f));
    } catch {} // older backups that could not be tidied away do no harm
    return { id, bytes: Buffer.byteLength(text), at: fs.statSync(file).mtime.toISOString(), kind };
  }
  throw Error("No free backup name.");
}
// Text that is to become the game (a backup to restore, a file to import), read and checked the way state.json is at start.
// Throws when it cannot be read as a game.
function parseGame(text) {
  let stored;
  try { stored = JSON.parse(text); } catch (e) { throw Error("The file is not a saved game (" + e.message + ")."); }
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) throw Error("The file does not hold a game.");
  return stored;
}
// A saved game becomes the game, through the same steps as state.json at start (adoptStored and the ones after it). Nothing is
// half done: when a step fails the game is exactly as it was. dryRun: only checked, the game is left as it is. Answers what was
// left out or repaired. Saving, telling the screens and the caches are the caller's.
function adoptGame(stored, { dryRun = false } = {}) {
  const warnings = [], warn = (...m) => { if (warnings.length < 50) warnings.push(m.join(" ")); };
  const before = { state, explored, ledger: combatMovement.snapshot(state) };
  const undo = () => { state = before.state; explored = before.explored; };
  try {
    adoptStored(stored, warn);
    explored = loadExplored(warn);
    cleanStoredMarks(warn);
    repairPictures();
    state.customContent = RulesCatalog.cleanStored(state.customContent);
    state.sheets.forEach(healSheet); state.sheets.forEach(sh => repairBuilt(sh, warn));
    reconcileRoomStates();
    restoreLedger(dryRun ? require("./engine/combat-movement.js").create() : combatMovement);
    JSON.stringify(state); // what cannot be written as a game is not taken either
  } catch (e) {
    undo(); if (!dryRun) combatMovement.restore(state, before.ledger);
    throw e;
  }
  if (dryRun) undo();
  else renumberMapConfigs(warn); // the room setups of rooms the campaign renumbered (files: never on a dry run)
  return warnings;
}
// Restore: the current game is backed up first, then the chosen one is taken and saved at once. A save that fails puts the
// previous game back. Every screen is then sent the restored game afresh (as when it connects), chat included.
function restoreBackup(id) {
  const file = backupFile(id);
  let text;
  try { text = fs.readFileSync(file, "utf8"); } catch (e) { if (e.code === "ENOENT") return [404, "NOT_FOUND", "There is no backup " + id + "."]; throw e; }
  let stored;
  try { stored = parseGame(text); adoptGame(parseGame(text), { dryRun: true }); }
  catch (e) { return [409, "BAD_BACKUP", "Backup " + id + " cannot be restored: " + e.message + " The game was not changed."]; }
  let safety;
  try { safety = writeBackup("before-restore-", stateText()); }
  catch (e) { return [507, "BACKUP_FAILED", "The current game could not be backed up first (" + e.message + "), so nothing was restored."]; }
  const before = { state, explored, ledger: combatMovement.snapshot(state) };
  const warnings = adoptGame(stored);
  try { save(true); }
  catch (e) {
    state = before.state; explored = before.explored; combatMovement.restore(state, before.ledger);
    return [507, "SAVE_FAILED", "The restored game could not be saved (" + e.message + "), so the game was left as it was."];
  }
  dropVision(); exploredAt.clear(); rulesCache.cat = null;
  for (const c of clients) {
    if (c.heroId && !state.sheets.some(s => s.id === c.heroId && !s.role)) c.heroId = null;
  }
  recordDiscoveries(); // a game saved before the rooms revealed to players were kept: its heroes' rooms and visits are revealed
  const maps = visionMaps(); explore(maps);
  for (const c of clients) {
    const sight = sightFor(c, maps);
    send(c, { type: "hello", you: { name: c.name, connection: c.id, ...(c.dm && !PROTECTED ? { contentKey: dmContentKey } : {}) }, game: helloGame(c), catalog: catalogFor(c), state: { ...viewFor(c, sight), chat: chatHistory(c, sight) } });
  }
  console.log("Game restored from backup " + id + " (the game before it: " + safety.id + ").");
  return [200, { restored: id, before: safety.id, warnings }];
}

// The answers of the /api/v1 routes: JSON, and a refusal is {"error":{"code","message"}}.
function v1Json(res, status, out, extra = {}) { res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", ...extra }); res.end(JSON.stringify(out)); }
function v1Error(res, status, code, message) { v1Json(res, status, { error: { code, message } }); }
const BACKUP_IMPORT_BYTES = 10e6;
function backupRoute(req, res, p) {
  if (!mapDM(req)) return v1Error(res, 403, "DM_REQUIRED", "DM connection required");
  const one = p.match(/^\/api\/v1\/game\/backups\/([^/]+)(\/restore)?$/);
  if (p === "/api/v1/game/backups") {
    if (req.method === "GET") return v1Json(res, 200, listBackups());
    if (req.method !== "POST") return v1Error(res, 405, "METHOD_NOT_ALLOWED", "Use GET or POST.");
    let made;
    try { made = writeBackup("game-", stateText()); }
    catch (e) { console.error("Backup failed", e); return v1Error(res, 507, "BACKUP_FAILED", "The game could not be backed up (" + e.message + ")."); }
    const { id, bytes, at } = made;
    return v1Json(res, 201, { id, bytes, at });
  }
  if (p === "/api/v1/game/backups/import") {
    if (req.method !== "POST") return v1Error(res, 405, "METHOD_NOT_ALLOWED", "Use POST.");
    return body(req, res, BACKUP_IMPORT_BYTES, b => {
      const text = b.toString("utf8");
      let warnings;
      try { warnings = adoptGame(parseGame(text), { dryRun: true }); }
      catch (e) { return v1Error(res, 400, "BAD_BACKUP", "That file cannot be used as a saved game: " + e.message); }
      let made;
      try { made = writeBackup("game-", text); }
      catch (e) { console.error("Backup import failed", e); return v1Error(res, 507, "BACKUP_FAILED", "The file could not be stored (" + e.message + ")."); }
      const { id, bytes, at } = made;
      return v1Json(res, 201, { id, bytes, at, warnings });
    }, r => v1Error(r, 413, "TOO_LARGE", "A saved game may be 10 MB at most."));
  }
  const id = one && one[1], file = id ? backupFile(id) : null;
  if (!file) return v1Error(res, one ? 400 : 404, one ? "BAD_ID" : "NOT_FOUND", one ? "That is not the id of a backup." : "Not found.");
  if (one[2]) {
    if (req.method !== "POST") return v1Error(res, 405, "METHOD_NOT_ALLOWED", "Use POST.");
    const [status, out, message] = restoreBackup(id);
    return status === 200 ? v1Json(res, 200, out) : v1Error(res, status, out, message);
  }
  if (req.method !== "GET") return v1Error(res, 405, "METHOD_NOT_ALLOWED", "Use GET.");
  let st;
  try { st = fs.statSync(file); } catch {}
  if (!st || !st.isFile()) return v1Error(res, 404, "NOT_FOUND", "There is no backup " + id + ".");
  res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store", "Content-Length": st.size, "Content-Disposition": `attachment; filename="${id}.json"`, "X-Content-Type-Options": "nosniff" });
  fs.createReadStream(file).on("error", () => res.destroy()).pipe(res);
}
// ----- the DM dashboard: the campaign library and the game instances (docs/dm-dashboard.md) -----
// The running game's record (the root game's is made when first asked for).
const runningGame = () => GAME_RECORD || library.rootGame();
// ONE_CODE=1 (trusted table only, off unless it is set): a game has one code for everybody. Whoever has the join code may be its
// player or its DM, and one DM is in the game at a time. The DM key keeps working. A wrong code counts as a wrong join code does.
const ONE_CODE = !PROTECTED && process.env.ONE_CODE === "1";
function codeOfGame(req, url, rec) {
  if (!rec || !rec.joinCode || codeLimited(req)) return false;
  const codes = gameKeysOf(req, url).map(k => k.toUpperCase()).filter(k => /^[A-Z0-9]{6}$/.test(k));
  if (codes.includes(rec.joinCode)) return true;
  if (!req.codeMissed && codes.some(k => !library.byCode(k))) { req.codeMissed = true; codeMissed(req); }
  return false;
}
// The DM's place (ONE_CODE). It is held by a connected DM screen, never by an open dashboard, and the same browser may hold it
// with several screens or come back to it. A screen that closes frees it at once. One whose computer slept or lost the network
// looks connected for a long time, so a DM's page says every 20 seconds that it is there (x-connection on any request), and a
// place not heard from for SEAT_MS is free for the next DM. (A browser may slow a hidden page to one call a minute.)
const SEAT_MS = Number(process.env.DM_SEAT_MS) || 150000;
function heardFrom(req) { const id = req.headers["x-connection"]; if (ONE_CODE && id) for (const c of clients) if (c.id === id) c.seen = Date.now(); }
function seatedDM(req, url) {
  if (!ONE_CODE) return null;
  const device = clean(req.headers["x-device"] || (url && url.searchParams.get("device")) || "", 40);
  let held = null;
  for (const c of [...clients]) {
    if (!c.dm || (device && c.device === device)) continue;
    if (Date.now() - c.seen < SEAT_MS) { held = held || c; continue; }
    retiredConnections.add(c.id); clients.delete(c);
    try { send(c, { type: "refused", code: "DM_SEAT_FREED", message: "This screen was away for a while, so the DM's place was given up. Join as DM again." }); c.res.end(); } catch {}
  }
  return held;
}
const seatTaken = c => (c.name || "Somebody") + " is the DM of this game now. There is one DM at a time: join as a player, or ask them to press Leave first.";
// DM authority over a game: its own DM key (x-game-key, or gamekey= on the event stream), or the deployment's DM_PASSPHRASE
// when one is set. A game without a DM key (the root game) is on the deployment's rule: the passphrase when set, else the
// honor system, exactly as before game instances.
// A DM who holds the keys of several games (leaving one game for another needs both) sends them comma-separated.
function gameKeysOf(req, url) { return String(req.headers["x-game-key"] || (url && url.searchParams.get("gamekey")) || "").split(",").map(k => k.trim()).filter(Boolean).slice(0, 10); }
function dmOfGame(req, url, rec) {
  if (PROTECTED) return (principalOf(req) || {}).role === "dm"; // protected mode: the DM's signed-in session, for every game
  if (ONE_CODE && codeOfGame(req, url, rec)) return true;
  // a game a player started to play with no DM: its join code lets a DM sit down from any device, and get up again. A
  // deployment with a DM passphrase keeps its passphrase.
  if (rec && rec.openDm && !process.env.DM_PASSPHRASE && codeOfGame(req, url, rec)) return true;
  if (rec && rec.dmKeyHash && gameKeysOf(req, url).some(k => library.dmKeyMatches(rec, k))) return true;
  if (process.env.DM_PASSPHRASE) return dmKeyAccepted(req, url || new URL("http://x/"));
  return !rec || !rec.dmKeyHash;
}
// The dashboard itself (the library, the list of games, Start, Create): the passphrase when one is set, else anybody.
const dashboardAllowed = req => PROTECTED ? (principalOf(req) || {}).role === "dm" : !process.env.DM_PASSPHRASE || dmKeyAccepted(req, new URL("http://x/"));
// why not: no passphrase or a wrong one, or too many wrong ones, when the right one is not looked at either until the wait is over
const dashboardRefusal = req => req.dmKeyWait ? [429, "TOO_MANY", "Too many wrong DM passphrases from this device. Wait " + Math.ceil(req.dmKeyWait / 60) + " minutes and try again."] : [403, "DM_REQUIRED", "The DM dashboard needs the DM passphrase."];
// A player's join code for the running game. A game started from the dashboard asks for it; the root game takes a player
// without one, as it always has, but a code that is given must be its own.
function joinCodeAccepted(url) {
  const given = String(url.searchParams.get("code") || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!GAME_RECORD || GAME_RECORD.layout === "root") {
    if (!given) return true;
    const root = library.games().find(g => g.id === library.ROOT_ID);
    return !root || root.joinCode === given;
  }
  return given === GAME_RECORD.joinCode;
}
// The creatures and people the campaign puts on its maps (content/game-start.json "tokens"): for a new game, and again when the
// campaign starts over. known: the addresses of the campaign's maps.
function seedTokens(list, known) {
  for (const t of Array.isArray(list) ? list.slice(0, 500) : []) {
    if (!t || typeof t !== "object" || !known.has(t.map) || !PictureUrl.pictureUrl(t.url)) continue;
    const kind = ["monster", "villain", "npc"].includes(t.kind) ? t.kind : "monster";
    const sheetId = typeof t.sheetId === "string" && state.sheets.some(s => s.id === t.sheetId) ? t.sheetId : undefined;
    state.tokens.push({ id: crypto.randomUUID(), url: t.url, name: clean(t.name), kind, size: num(t.size, 1, 4, 1), hidden: t.hidden !== false,
      map: t.map, x: within(t.x, 0, 1, 0.5), y: within(t.y, 0, 1, 0.5), ...(sheetId ? { sheetId } : {}),
      ...(Number.isFinite(t.hp) ? { hp: num(t.hp, 0, 9999, 1), hpMax: num(t.hpMax ?? t.hp, 1, 9999, 1) } : {}), ...(Number.isFinite(t.ac) ? { ac: num(t.ac, 0, 40, 10) } : {}),
      ...(Array.isArray(t.heroes) ? { heroes: t.heroes.map(Number).filter(n => Number.isInteger(n) && n > 0 && n < 9) } : {}) }); // the party sizes it is written for
    if (t.hidden === "story") state.tokens[state.tokens.length - 1].story = true; // kept out of sight until the story shows it: nothing else brings it out
    if (typeof t.fades === "string" && t.fades.trim()) state.tokens[state.tokens.length - 1].fades = clean(t.fades); // gone once that creature has fallen
    // a creature with forms (campaign.json "creatureForms") starts in the form its picture names, as one put down from the menu does
    const put = state.tokens[state.tokens.length - 1], who = typeof CREATURE_FORMS !== "undefined" && CREATURE_FORMS.length ? CreatureForms.identify(put, CREATURE_FORMS) : null;
    if (who && who.form) put.form = { creature: who.creature.creature, tag: who.form.tag, auto: true };
  }
}
// The campaign starts over: what it had on its maps in a new game stands there again (the reset has just cleared every other
// token), each person with a sheet on their map. One whose sheet the DM deleted is not brought back. A pack without the file: nothing.
function seedTokensAgain() {
  let start = null; try { start = JSON.parse(read("content/game-start.json") || "null"); } catch { return; } // said when the game was made
  if (!start || typeof start !== "object" || start.version !== 1 || !Array.isArray(start.tokens)) return;
  const known = new Set(catalog().maps.map(m => m.url)), sheet = t => t && typeof t.sheetId === "string" ? state.sheets.find(s => s.id === t.sheetId) : null;
  const list = start.tokens.filter(t => t && (!t.sheetId || sheet(t)));
  seedTokens(list, known);
  for (const t of list) { const sh = sheet(t); if (sh && known.has(t.map)) sh.room = t.map; }
}
// A new game's fresh state may start from what the campaign brings (content/game-start.json, written by the campaign
// builder): its NPC and monster sheets, its encounter tokens, its map pins and its table content. A pack without the file
// starts empty.
function seedNewGame() {
  let start = null;
  try { start = JSON.parse(read("content/game-start.json") || "null"); } catch (e) { console.warn("content/game-start.json was not used: " + e.message); }
  if (!start || typeof start !== "object" || start.version !== 1) return;
  const known = new Set(catalog().maps.map(m => m.url));
  for (const raw of Array.isArray(start.sheets) ? start.sheets.slice(0, 200) : []) {
    if (!raw || (raw.role !== "npc" && raw.role !== "monster")) continue;
    const sh = cleanSheet(raw); sh.id = /^[\w-]{6,40}$/.test(raw.id) ? raw.id : crypto.randomUUID(); sh.role = raw.role; sh.owner = "";
    if (typeof raw.room === "string" && known.has(raw.room)) sh.room = raw.room; else sh.room = state.map;
    healSheet(sh); state.sheets.push(sh);
  }
  seedTokens(start.tokens, known);
  if (start.customContent) state.customContent = RulesCatalog.cleanStored(start.customContent);
  // The notes the campaign pins on its maps (engine/map-pins.js): { map, x, y, title, note, shown }. One with shown false stays
  // the DM's until the DM shows it. Each is checked as a pin the DM adds is; one that does not check is left out.
  for (const p of Array.isArray(start.pins) ? start.pins.slice(0, 500) : []) {
    if (!p || typeof p !== "object" || !known.has(p.map)) continue;
    try { setPins(p.map, MapPins.add(pinsOf(p.map), { id: crypto.randomUUID(), x: p.x, y: p.y, title: p.title, note: typeof p.note === "string" ? p.note : "", shown: p.shown === true })); }
    catch (e) { console.warn("content/game-start.json: a pin was left out (" + e.message + ")."); }
  }
}
// campaign.json "visionAtStart": true: a new game starts with vision switched on for every map whose shipped room setup has a
// vision setup (the test the DM's own switch uses), and off for the others (an overview, a navigation map). Only when a game
// is first made: a saved game keeps what it has, and the DM switches any map as before. A setup that cannot be played is left
// off and said. With the switch false or left out every map starts off. A pack with no campaign.json (the Halloween pack) ships
// its room setups to be played with vision: it starts on, as with the switch.
function visionAtStart() {
  if (MANIFEST && !MANIFEST.visionAtStart) return;
  for (const m of catalog().maps) {
    try { const config = resolvedMapConfig(m.url).configuration; if (!hasVisionSetup(config)) continue; MapConfiguration.validatePlay(config); state.visionEnabled[m.url] = true; }
    catch (e) { console.warn("Vision was left switched off for " + m.name + " at the start: " + e.message); }
  }
}
// The server leaves the running game and runs another: the one left is saved first, every screen is told the game changed
// and disconnected (each goes back to its join screen), and the other game is loaded through the same checks as state.json
// at start. A game that has never been played starts fresh from its pinned campaign. Nothing of the game left is changed.
function useGame(rec) {
  clearTimeout(saveTimer); saveTimer = null;
  try { writeState(); } // the game left is saved now; when that fails nothing is switched
  catch (e) { throw Object.assign(new Error("The running game could not be saved (" + e.message + "), so it was not left."), { code: "SAVE_FAILED" }); }
  const before = GAME_RECORD;
  bindGame(rec && rec.layout === "root" ? null : rec);
  catCache = null; clueTitleCache = null; sceneCache = { at: 0, rooms: {} }; rulesCache = { at: 0, pack: "", cat: null, warned: "" }; mapDimensionCache.clear();
  try {
    const stored = loadState();
    adoptGame(stored);
    if (!stored) { seedNewGame(); visionAtStart(); }
    reconcileRoomStates();
  } catch (e) {
    bindGame(before);
    catCache = null; clueTitleCache = null; sceneCache = { at: 0, rooms: {} }; rulesCache = { at: 0, pack: "", cat: null, warned: "" }; mapDimensionCache.clear();
    adoptGame(loadState());
    throw e;
  }
  dropVision(); exploredAt.clear(); carriedTold.clear(); newDmContentKey(); // the DM's content key is the game's own
  if (!fs.existsSync(STATE_FILE)) save(true); // a new game is on disk from its first moment (autosave keeps it there)
  library.setActive(GAME_ID); library.touch(GAME_ID);
  keepHeroes();
  for (const c of [...clients]) { retiredConnections.add(c.id); try { send(c, { type: "gameChanged", game: { id: GAME_ID, title: TITLE } }); c.res.end(); } catch {} clients.delete(c); }
  if (retiredConnections.size > 5000) retiredConnections.clear();
  presence();
  console.log("Now running game " + GAME_ID + " (" + TITLE + ", content " + CONTENT + ").");
}
// The running game as a screen is told it in its hello: id, name and mode, and the players' join code for the DM's screen
// only. Read only: the root game's record is not made here.
function helloGame(c) {
  const rec = GAME_RECORD || library.games().find(g => g.id === library.ROOT_ID) || null;
  return { id: GAME_ID, name: rec ? rec.name : TITLE, mode: rec ? rec.mode : "play", ...(c.dm && rec && rec.joinCode ? { joinCode: rec.joinCode } : {}) };
}
// Leaving the running game for another needs DM authority over it, whether or not anybody is connected: a table that has
// stepped away does not lose its game. (The root game is on the deployment's rule: the passphrase, or the honor system.)
const mayLeaveRunningGame = (req, url) => dmOfGame(req, url, runningGame());
// A table with no DM: a player may start a campaign, or open a saved game with its code, when nobody else is at the game
// running now (it is saved first, as always). Screens of the asking browser do not count.
function tableIdle(req, url) {
  if (PROTECTED) return false;
  const device = clean(req.headers["x-device"] || (url && url.searchParams.get("device")) || "", 40);
  return ![...clients].some(c => !device || c.device !== device);
}
// The connection ids of the screens of games the server has left (useGame): an action from one of them is refused in every
// game, so a screen left behind can never act in the game running now. Any other unknown id is as before: nobody, a player.
const retiredConnections = new Set();
function staleAction(req) {
  const id = req.headers["x-connection"];
  if (id && retiredConnections.has(id)) return [409, "STALE_CONNECTION", "This screen is not connected to the game being played. Reload the page and join again."];
  if (!PROTECTED && !req.headers["x-connection"] && GAME_RECORD && GAME_RECORD.layout !== "root") return [403, "JOIN_REQUIRED", "Join this game first: a game started from the DM dashboard takes actions only from a connected screen."];
  return null;
}
// Wrong join codes are counted per address: 20 in 10 minutes and that address is refused for the rest of the 10 minutes.
const codeMisses = new Map();
function codeLimited(req) {
  const ip = req.socket.remoteAddress || "?", now = Date.now(), e = codeMisses.get(ip);
  return !!e && now - e.at < 600000 && e.n >= 20;
}
function codeMissed(req) {
  const ip = req.socket.remoteAddress || "?", now = Date.now(), e = codeMisses.get(ip);
  if (!e || now - e.at >= 600000) codeMisses.set(ip, { at: now, n: 1 }); else e.n++;
  if (codeMisses.size > 10000) codeMisses.clear();
}
const DASHBOARD_BYTES = 1e4;
function dashboardRoute(req, res, url, p) {
  const json = (status, out) => v1Json(res, status, out), refuse = (status, code, message) => v1Error(res, status, code, message);
  const post = handle => body(req, res, DASHBOARD_BYTES, b => {
    let input;
    try { input = JSON.parse(b.toString("utf8") || "{}"); if (!input || typeof input !== "object" || Array.isArray(input)) throw 0; }
    catch { return refuse(400, "BAD_REQUEST", "The request could not be read."); }
    try { return handle(input); }
    catch (e) { console.error("Dashboard request failed", e); return refuse(500, "SERVER", "The server could not do that. Its log says why."); }
  });
  // The join screen, before anybody has a role: the running game's name and whether a player needs its code. No code is told.
  if (p === "/api/games/running") {
    if (req.method !== "GET") return refuse(405, "METHOD_NOT_ALLOWED", "Use GET.");
    const g = runningGame();
    return json(200, { id: g.id, name: g.name, title: TITLE, mode: g.mode, needsCode: g.layout !== "root", dmProtected: !!g.dmKeyHash || !!process.env.DM_PASSPHRASE, oneCode: ONE_CODE, ...(PROTECTED ? { session: true } : {}) }); // Phase 10: session: the DM's signed-in session is the DM's authority (protected mode)
  }
  // A player's code: which game it is and whether that game is the one running now.
  if (p === "/api/join") {
    if (req.method !== "GET" && req.method !== "POST") return refuse(405, "METHOD_NOT_ALLOWED", "Use GET or POST.");
    if (codeLimited(req)) return refuse(429, "TOO_MANY", "Too many wrong join codes from this device. Wait a few minutes.");
    const found = code => { const g = library.byCode(code); if (!g) { codeMissed(req); refuse(404, "NO_GAME", "No game has that code. Check it and try again."); } return g; };
    if (req.method === "GET") { const g = found(url.searchParams.get("code")); return g && json(200, { id: g.id, name: g.name, title: g.campaign.title, running: g.id === GAME_ID }); }
    // POST: a player's code of a saved game that is not the one running. It is opened when nobody else is playing.
    return post(input => {
      const g = found(input.code); if (!g) return;
      if (g.id !== GAME_ID) {
        if (g.mode === "authoring" || !dashboardAllowed(req)) return refuse(409, "NOT_RUNNING", "That game is not open now. Ask its DM to open it.");
        if (!mayLeaveRunningGame(req, url) && !tableIdle(req, url)) return refuse(409, "GAME_IN_PROGRESS", "Another game is being played now. Wait until it is over, or join it with its own code.");
        try { useGame(g); }
        catch (e) { if (e.code === "SAVE_FAILED") return refuse(507, "SAVE_FAILED", e.message); throw e; }
      }
      return json(200, { id: g.id, name: g.name, title: g.campaign.title, running: true });
    });
  }
  if (!dashboardAllowed(req)) return refuse(...dashboardRefusal(req));
  if (LIBRARY_CHANGES.has(p) || /^\/api\/games\/[^/]+(\/(rename|duplicate|delete))?$/.test(p)) return manageRoute(req, res, url, p, post);
  if (p === "/api/library/campaigns") {
    if (req.method === "GET") return json(200, library.campaigns().map(GameLibrary.publicCampaign));
    if (req.method !== "POST") return refuse(405, "METHOD_NOT_ALLOWED", "Use GET or POST.");
    return post(input => {
      let c;
      try { c = library.createCustomCampaign({ title: input.title, description: input.description, ruleset: input.ruleset, features: input.features, theme: input.theme, visionAtStart: input.visionAtStart }); }
      catch (e) { if (e instanceof TypeError) return refuse(400, "BAD_CAMPAIGN", e.message); throw e; }
      return json(201, GameLibrary.publicCampaign(c));
    });
  }
  if (p === "/api/games") {
    if (req.method === "GET") {
      library.rootGame(); // the game from before game instances is always listed
      // a deployment that mounts only a folder of packs (CONTENT_PACKS_DIR) has no campaign of its own: its root game has nothing to play and is not listed
      const bare = g => g.id === library.ROOT_ID && !fs.existsSync(CONTENT_DIR);
      return json(200, { running: GAME_ID, games: library.games().filter(g => !bare(g)).map(g => GameLibrary.publicGame(g, { withCode: true })) });
    }
    if (req.method !== "POST") return refuse(405, "METHOD_NOT_ALLOWED", "Use GET or POST.");
    // Start: a new game of a campaign in the library (mode "authoring": the campaign builder's working game, see Create)
    return post(input => {
      const c = typeof input.campaign === "string" ? library.campaign(input.campaign) : null;
      if (!c) return refuse(404, "NO_CAMPAIGN", "There is no campaign " + clean(input.campaign, 100) + " in the library.");
      const mode = input.mode === "authoring" ? "authoring" : "play";
      if (mode === "authoring" && c.kind !== "custom") return refuse(409, "READ_ONLY_CAMPAIGN", "Only a custom campaign can be edited. A prebuilt or mounted campaign is read-only.");
      if (mode === "play" && c.status === "draft") return refuse(409, "DRAFT_CAMPAIGN", "This campaign has not been saved to the library yet. Open it in Create and use Save to library first.");
      if (!mayLeaveRunningGame(req, url) && !(mode === "play" && tableIdle(req, url))) return refuse(409, "GAME_IN_PROGRESS", "A game is being played. Only its DM can leave it for another.");
      const seated = seatedDM(req, url); if (seated) return refuse(409, "DM_SEATED", seatTaken(seated));
      const { game, dmKey } = library.createGame({ campaignRef: c.ref, name: input.name, mode, openDm: input.by === "player" });
      try { useGame(game); }
      catch (e) { if (e.code === "SAVE_FAILED") return refuse(507, "SAVE_FAILED", e.message + " The new game is kept and can be resumed."); throw e; }
      // Phase 10: in protected mode the DM's signed-in session is the DM of every game, so no DM key goes to the browser to keep.
      // The game still has one (only its hash is stored), for a deployment that goes back to the trusted table: the passphrase
      // then gives a new one (POST /api/games/{id}/dm-key).
      return json(201, { game: GameLibrary.publicGame(library.game(game.id), { withCode: true }), ...(PROTECTED ? {} : { dmKey }) });
    });
  }
  const act2 = p.match(/^\/api\/games\/([^/]+)\/(dm-key|save-to-library)$/);
  if (act2) {
    if (req.method !== "POST") return refuse(405, "METHOD_NOT_ALLOWED", "Use POST.");
    const g = library.game(act2[1]);
    if (!g) return refuse(404, "NO_GAME", "There is no game " + clean(act2[1], 60) + ".");
    // A new DM key for a game whose key was lost: only with the deployment's passphrase (docs/dm-dashboard.md, recovery)
    if (act2[2] === "dm-key") {
      if (!process.env.DM_PASSPHRASE || !dmKeyAccepted(req, url)) return refuse(403, "PASSPHRASE_REQUIRED", "A new DM key needs the deployment's DM passphrase.");
      if (g.layout === "root") return refuse(409, "ROOT_GAME", "The original game has no DM key: it uses the deployment's passphrase.");
      const dmKey = library.newDmKey(g.id);
      if (g.id === GAME_ID) { GAME_RECORD = library.game(g.id); newDmContentKey(); } // the running game takes only the new key from now on, and the old DM's content key ends
      return json(200, { game: GameLibrary.publicGame(g), dmKey });
    }
    if (!dmOfGame(req, url, g)) return refuse(403, "DM_KEY_REQUIRED", "Saving to the library needs this game's DM key.");
    if (g.mode !== "authoring") return refuse(409, "NOT_AUTHORING", "Only a Create session can save to the library. A played game never changes its campaign.");
    if (g.id !== GAME_ID) return refuse(409, "NOT_RUNNING", "Resume this Create session first.");
    const c = library.campaign(g.campaign.ref);
    if (!c || c.kind !== "custom") return refuse(409, "READ_ONLY_CAMPAIGN", "Only a custom campaign can be saved to the library.");
    let out;
    try { out = CampaignExport.exportCampaign({ base: CONTENT, gameDir: GAME_DIR, target: c.dir, state, expectVersion: g.campaign.templateVersion ?? 0, startedAs: g.campaign.title }); }
    catch (e) {
      if (e.code === "TEMPLATE_CHANGED") return refuse(409, "TEMPLATE_CHANGED", e.message);
      console.error("Save to library failed", e); return refuse(500, "SAVE_FAILED", "The campaign could not be saved (" + e.message + "). The library is as it was.");
    }
    library.repin(g.id, out.templateVersion, MANIFEST && MANIFEST.title);
    console.log("Campaign " + c.ref + " saved to the library as version " + out.templateVersion + ".");
    return json(200, { campaign: GameLibrary.publicCampaign(library.campaign(c.ref)), ...out });
  }
  const one = p.match(/^\/api\/games\/([^/]+)\/(resume)$/);
  if (one) {
    if (req.method !== "POST") return refuse(405, "METHOD_NOT_ALLOWED", "Use POST.");
    const g = library.game(one[1]);
    if (!g) return refuse(404, "NO_GAME", "There is no game " + clean(one[1], 60) + ".");
    if (!dmOfGame(req, url, g)) return refuse(403, "DM_KEY_REQUIRED", "Resuming this game as its DM needs its DM key.");
    const seated = seatedDM(req, url); if (seated) return refuse(409, "DM_SEATED", seatTaken(seated));
    if (g.id !== GAME_ID) {
      if (!mayLeaveRunningGame(req, url)) return refuse(409, "GAME_IN_PROGRESS", "A game is being played. Only its DM can leave it for another.");
      try { useGame(g); }
      catch (e) { if (e.code === "SAVE_FAILED") return refuse(507, "SAVE_FAILED", e.message); throw e; }
    } else library.touch(g.id);
    return json(200, { game: GameLibrary.publicGame(library.game(g.id), { withCode: true }) });
  }
  return refuse(404, "NOT_FOUND", "Not found.");
}

// ----- managing the library (docs/dm-dashboard.md, Managing the library): what a saved game holds; rename, duplicate and delete a
// saved game or a campaign -----
// The dashboard's authority is checked before this. On top of it: a saved game answers to its own DM, and the campaigns, and a
// game without a DM key of its own (the root game), to the DM of the game being played, so a player at a trusted table changes
// nothing while a game with a key runs. A request from a player's screen is always refused. Each change is one synchronous
// step, so two requests never meet halfway. The log has the reason of a failure; the screen is never told a path.
const LIBRARY_CHANGES = new Set(["rename", "duplicate", "delete"].map(x => "/api/library/campaigns/" + x));
function manageRoute(req, res, url, p, post) {
  const json = (status, out) => v1Json(res, status, out), refuse = (status, code, message) => v1Error(res, status, code, message);
  const from = senderConnection(req);
  if (from && !from.dm) return refuse(403, "DM_REQUIRED", "Only the DM can change saved games and campaigns.");
  const change = fn => post(input => {
    const seated = seatedDM(req, url); if (seated) return refuse(409, "DM_SEATED", seatTaken(seated));
    try { return fn(input); }
    catch (e) {
      if (e.refused) return refuse(e.status, e.code, e.message);
      console.error("The library could not be changed (" + p + ")", e);
      return refuse(e.code === "ENOSPC" ? 507 : 500, "LIBRARY_FAILED", (e.code === "ENOSPC" ? "The server's disk is full." : "The server could not do that.") + " Nothing was changed. The server's log says why.");
    }
  });
  const title = v => v === undefined || typeof v === "string"; // a name that is not words is refused, never guessed at
  const badName = () => refuse(400, "BAD_NAME", "The name must be text.");

  if (LIBRARY_CHANGES.has(p)) {
    if (req.method !== "POST") return refuse(405, "METHOD_NOT_ALLOWED", "Use POST.");
    if (!mayLeaveRunningGame(req, url)) return refuse(403, "DM_KEY_REQUIRED", "Changing the campaign library needs the DM key of the game being played.");
    if (p === "/api/library/campaigns/rename") return change(input => {
      if (!title(input.title)) return badName();
      const c = library.renameCampaign(input.ref, input.title);
      console.log("Campaign " + c.ref + " renamed.");
      return json(200, { campaign: GameLibrary.publicCampaign(c) });
    });
    if (p === "/api/library/campaigns/duplicate") return change(input => {
      if (!title(input.title)) return badName();
      const c = library.duplicateCampaign(input.ref, input.title);
      console.log("Campaign " + c.ref + " made as a copy of " + input.ref + ".");
      return json(201, { campaign: GameLibrary.publicCampaign(c) });
    });
    if (p === "/api/library/campaigns/delete") return change(input => {
      const c = library.deleteCampaign(input.ref);
      console.log("Campaign " + c.ref + " deleted.");
      return json(200, { deleted: { ref: c.ref, title: c.title } });
    });
  }
  const m = p.match(/^\/api\/games\/([^/]+)(?:\/(rename|duplicate|delete))?$/), g = library.game(m[1]), what = m[2];
  if (req.method !== (what ? "POST" : "GET")) return refuse(405, "METHOD_NOT_ALLOWED", what ? "Use POST." : "Use GET.");
  if (!g) return refuse(404, "NO_GAME", "There is no game " + clean(m[1], 60) + ".");
  if (!dmOfGame(req, url, g) || (!g.dmKeyHash && !mayLeaveRunningGame(req, url))) return refuse(403, "DM_KEY_REQUIRED", g.dmKeyHash ? "This needs the game's DM key." : "This needs the DM key of the game being played.");
  if (!what) return json(200, { game: GameLibrary.publicGame(g, { withCode: true }), open: g.id === GAME_ID, ...library.contents(g.id) });
  return change(input => {
    if (what === "delete") {
      // The open game, when the DM asked for it to be closed: the server goes back to its first game, as it does when there is no
      // other, and the game is deleted from there. Not while a player is in it.
      const closing = input.close === true && g.id === GAME_ID && g.layout !== "root";
      if (closing) {
        const players = [...clients].filter(c => !c.dm).length;
        if (players) return refuse(409, "GAME_IN_USE", (players === 1 ? "1 player is" : players + " players are") + " still connected to " + g.name + ". Ask them to leave first. Nothing was deleted.");
        try { useGame(library.rootGame()); }
        catch (e) { if (e.code === "SAVE_FAILED") return refuse(507, "SAVE_FAILED", e.message + " Nothing was deleted."); throw e; }
      }
      let gone;
      try { gone = library.deleteGame(g.id, GAME_ID); }
      catch (e) {
        if (!closing || e.refused) throw e;
        console.error("The closed game could not be deleted", e);
        return refuse(500, "LIBRARY_FAILED", g.name + " was closed but could not be deleted. It is still in the list. The server's log says why.");
      }
      console.log("Game " + gone.id + " deleted.");
      return json(200, { deleted: { id: gone.id, name: gone.name } });
    }
    if (!title(input.name)) return badName();
    if (what === "rename") {
      library.renameGame(g.id, input.name);
      if (GAME_RECORD && GAME_RECORD.id === g.id) GAME_RECORD = library.game(g.id);
      return json(200, { game: GameLibrary.publicGame(library.game(g.id), { withCode: true }) });
    }
    if (g.id === GAME_ID) { // the open game is copied as it is now, not as it was last saved
      try { save(true); } catch (e) { console.error("The game was not saved", e); return refuse(507, "SAVE_FAILED", "The open game could not be saved, so it was not duplicated."); }
    }
    const { game, dmKey } = library.duplicateGame(g.id, input.name);
    console.log("Game " + game.id + " made as a copy of " + g.id + ".");
    return json(201, { game: GameLibrary.publicGame(game, { withCode: true }), ...(PROTECTED ? {} : { dmKey }) }); // Phase 10: no key to keep in protected mode
  });
}

// ----- the Campaign Creator (docs/campaign-creator.md) -----
// The routes of a Create session. The campaign being made is the Create session's own folder (CONTENT: the game's pinned copy of
// the draft), so everything written here is in the game's data and is written to the library by Save to library. Only the DM of
// the running Create session may use them (mapDM: the DM's own connection; in protected mode, a signed-in DM): a player, a screen
// that has not joined and an anonymous request are refused, in both modes.
const CREATOR_JSON_BYTES = 2e5;
function creatorChanged() {
  catCache = null; packProfiles.cache = null; rulesCache.at = 0;
  bindGame(GAME_RECORD); // campaign.json, the theme, the area events: read again
  try { broadcastCatalog(); } catch (e) { console.error("Catalog broadcast failed", e); }
}
function creatorRoute(req, res, url, p) {
  const json = (status, out) => v1Json(res, status, out), refuse = (status, code, message) => v1Error(res, status, code, message);
  if (!mapDM(req)) return refuse(403, "DM_REQUIRED", "Only the DM of a Create session can use the Campaign Creator.");
  if (!GAME_RECORD || GAME_RECORD.mode !== "authoring") return refuse(409, "NOT_AUTHORING", "The Campaign Creator works in a Create session. Open a draft campaign from Create on the DM dashboard.");
  const guard = fn => { try { return fn(); } catch (e) { if (e instanceof Creator.CreatorError) return refuse(e.status, e.code, e.message); console.error("Creator request failed", e); return refuse(500, "SERVER", "The server could not do that. Its log says why."); } };
  const tellRules = () => { for (const r of Creator.RULE_FORM) broadcast({ type: "rulesCatalog", kind: r.kind }); }; // open screens fetch the option lists again
  const post = (fn, after) => req.method !== "POST" ? refuse(405, "METHOD_NOT_ALLOWED", "Use POST.") : body(req, res, CREATOR_JSON_BYTES, b => {
    let input; try { input = JSON.parse(b.toString("utf8") || "{}"); if (!input || typeof input !== "object" || Array.isArray(input)) throw 0; } catch { return refuse(400, "BAD_REQUEST", "The request could not be read."); }
    guard(() => { const out = fn(input); creatorChanged(); if (after) after(); return json(200, out); });
  });
  const overview = () => ({
    campaign: Creator.getSettings(CONTENT), creatures: Creator.listCreatures(CONTENT), pictures: Creator.listPictures(CONTENT), handouts: Creator.listHandouts(CONTENT), events: Creator.listEvents(CONTENT),
    goals: Creator.listGoals(CONTENT), rules: Creator.listRules(CONTENT), ruleForm: Creator.RULE_FORM,
    maps: catalog().maps.map(m => { let setup = false; try { setup = !!resolvedMapConfig(m.url).configuration; } catch {} return { name: m.name, url: m.url, uploaded: !!m.custom, setup }; }),
    limits: { picture: Creator.LIMITS.tokenBytes, map: 20e6, pack: Creator.LIMITS.packBytes, creatures: Creator.LIMITS.creatures, handouts: Creator.LIMITS.handouts }, packBytes: Creator.folderBytes(CONTENT),
  });
  if (p === "/api/creator") return req.method === "GET" ? guard(() => json(200, overview())) : refuse(405, "METHOD_NOT_ALLOWED", "Use GET.");
  // what belongs to each map (content/room-materials.json): the campaign's full lists to choose from, and one map's save
  if (p === "/api/creator/materials") {
    if (req.method === "GET") return guard(() => json(200, materialsChoices()));
    return post(input => {
      try { RoomMaterials.save(CONTENT, input.map, input.lists === null ? null : input.lists); } catch (e) { if (e.code === "BAD_MATERIALS") throw new Creator.CreatorError(e.message, e.code, 400); throw e; }
      return { saved: true };
    });
  }
  if (p === "/api/creator/validate") return req.method === "GET" ? guard(() => json(200, Creator.validatePack(CONTENT))) : refuse(405, "METHOD_NOT_ALLOWED", "Use GET.");
  if (p === "/api/creator/settings") return post(input => { Creator.putSettings(CONTENT, input); return { campaign: Creator.getSettings(CONTENT) }; });
  if (p === "/api/creator/creature") return post(input => ({ creature: Creator.putCreature(CONTENT, input) }));
  if (p === "/api/creator/creature/remove") return post(input => Creator.removeCreature(CONTENT, input));
  if (p === "/api/creator/handout") return post(input => Creator.putHandout(CONTENT, input));
  if (p === "/api/creator/handout/remove") return post(input => Creator.removeHandout(CONTENT, input.name));
  if (p === "/api/creator/event") return post(input => ({ events: Creator.putEvent(CONTENT, input) }));
  if (p === "/api/creator/event/remove") return post(input => ({ events: Creator.removeEvent(CONTENT, input) }));
  if (p === "/api/creator/goal") return post(input => ({ goals: Creator.putGoal(CONTENT, input) })); // removed as any event: /api/creator/event/remove
  if (p === "/api/creator/rule") return post(input => ({ rules: Creator.putRule(CONTENT, input) }), tellRules);
  if (p === "/api/creator/rule/remove") return post(input => ({ rules: Creator.removeRule(CONTENT, input) }), tellRules);
  if (p === "/api/creator/picture/remove") return post(input => Creator.removePicture(CONTENT, input));
  // a token or handout picture: the body is the picture, its Content-Type must name it and the bytes must be that whole picture
  if (p === "/api/creator/picture") {
    if (req.method !== "POST") return refuse(405, "METHOD_NOT_ALLOWED", "Use POST.");
    return body(req, res, Creator.LIMITS.tokenBytes, b => {
      const checked = checkTokenUpload(req.headers["content-type"], b);
      if (!checked.ext) return refuse(checked.status, "BAD_PICTURE", checked.text);
      guard(() => { const out = Creator.putPicture(CONTENT, { kind: url.searchParams.get("kind"), name: url.searchParams.get("name"), ext: checked.ext, bytes: b }); creatorChanged(); return json(200, out); });
    }, r => fail(r, 413, "TOO_LARGE", "A picture may be at most " + mb(Creator.LIMITS.tokenBytes) + " MB."));
  }
  return refuse(404, "NOT_FOUND", "Not found.");
}
// Check, export and import a campaign of the library (the DM dashboard's authority: the passphrase when there is one, in protected
// mode a signed-in DM). Export and import move a whole campaign as one ZIP (engine/campaign-package.js).
function libraryPackageRoute(req, res, url, p) {
  const json = (status, out) => v1Json(res, status, out), refuse = (status, code, message) => v1Error(res, status, code, message);
  if (!dashboardAllowed(req)) return refuse(...dashboardRefusal(req));
  const customDir = path.join(library.campaignsDir, "custom");
  if (p === "/api/library/import") {
    if (req.method !== "POST") return refuse(405, "METHOD_NOT_ALLOWED", "Use POST.");
    // step=check: the same unpacking and checks, in a folder of its own that is removed at once; the library is not touched
    const step = url.searchParams.get("step") || "apply";
    if (step !== "check" && step !== "apply") return refuse(400, "BAD_STEP", "step is check or apply.");
    return body(req, res, CampaignPackage.LIMITS.zipBytes, b => {
      if (step === "check") {
        const scratch = path.join(DATA, ".import-check-" + crypto.randomBytes(6).toString("hex"));
        try {
          const out = CampaignPackage.importZip(b, { customDir: scratch, taken: id => library.campaigns().some(c => c.kind === "custom" && c.id === id) });
          return json(200, { ...out, imported: false });
        } catch (e) {
          if (e instanceof CampaignPackage.PackageError) return v1Json(res, e.status, { error: { code: e.code, message: e.message, details: e.details } });
          console.error("Campaign import check failed", e); return refuse(500, "SERVER", "The campaign could not be checked (" + e.message + ").");
        } finally { fs.rmSync(scratch, { recursive: true, force: true }); }
      }
      try {
        const out = CampaignPackage.importZip(b, { customDir, taken: id => library.campaigns().some(c => c.kind === "custom" && c.id === id) });
        console.log("Campaign custom/" + out.id + " imported from a ZIP.");
        return json(201, { ...out, campaign: GameLibrary.publicCampaign(library.campaign("custom/" + out.id)) });
      } catch (e) {
        if (e instanceof CampaignPackage.PackageError) return v1Json(res, e.status, { error: { code: e.code, message: e.message, details: e.details } });
        console.error("Campaign import failed", e); return refuse(500, "SERVER", "The campaign could not be imported (" + e.message + ").");
      }
    }, r => fail(r, 413, "TOO_LARGE", "A campaign ZIP may be at most " + sizeText(CampaignPackage.LIMITS.zipBytes) + "."));
  }
  if (req.method !== "GET") return refuse(405, "METHOD_NOT_ALLOWED", "Use GET.");
  const c = library.campaign(String(url.searchParams.get("ref") || ""));
  if (!c) return refuse(404, "NO_CAMPAIGN", "There is no such campaign in the library.");
  if (p === "/api/library/validate") return json(200, Creator.validatePack(c.dir));
  const tmp = path.join(DATA, ".export-" + crypto.randomBytes(6).toString("hex") + ".zip");
  // a pack without campaign.json (the Halloween campaign) plays with every feature on: its export says so, as a copy of it does
  const manifest = { version: 1, ruleset: "5e-2014", id: c.id, title: c.title, ...(c.description ? { description: c.description } : {}), schemaVersion: GameLibrary.SCHEMA_VERSION,
    status: "published", features: Object.fromEntries(CampaignManifest.FEATURES.map(k => [k, true])) };
  try { const out = CampaignPackage.exportZip(c.dir, tmp, { top: c.id, manifest }); if (out.left.length) console.log("Campaign " + c.ref + " exported without " + out.left.length + " file(s) a campaign does not have (" + out.left.slice(0, 3).join(", ") + ")."); }
  catch (e) { try { fs.unlinkSync(tmp); } catch {} return e instanceof CampaignPackage.PackageError ? refuse(e.status, e.code, e.message) : (console.error("Campaign export failed", e), refuse(500, "SERVER", "The campaign could not be exported (" + e.message + ").")); }
  res.writeHead(200, { "Content-Type": "application/zip", "Content-Length": fs.statSync(tmp).size, "Cache-Control": "no-store", "Content-Disposition": `attachment; filename="${c.id}.zip"`, "X-Content-Type-Options": "nosniff" });
  const done = () => { try { fs.unlinkSync(tmp); } catch {} };
  const file = fs.createReadStream(tmp).on("error", () => { res.destroy(); done(); }).on("close", done);
  res.on("close", () => file.destroy()); // a download cancelled halfway must not leave the file behind
  file.pipe(res);
}

// A campaign pack can have changed while the server was stopped (or since a backup was taken). True when something changed.
function reconcileRoomStates() {
let changed=false;
for(const url of Object.keys(state.darknessDoorState||{})){
  const r=validMap(url)?resolvedMapConfig(url):null;
  if(!r||r.configuration||!r.warnings.length){const next=DarknessDoors.reconcile(state.darknessDoorState,url,r?.configuration);if(JSON.stringify(next)!==JSON.stringify(state.darknessDoorState)){state.darknessDoorState=next;changed=true;}}
}
for(const url of Object.keys(state.roomLightState||{})){
  const r=validMap(url)?resolvedMapConfig(url):null;
  if(!r||r.configuration||!r.warnings.length){
    const next=RoomLightState.reconcile(state.roomLightState||{},url,r?.configuration);
    if(JSON.stringify(next)!==JSON.stringify(state.roomLightState)){state.roomLightState=next;changed=true;}
  }
}
return changed;
}
if (reconcileRoomStates()) save();
keepHeroes(); // the heroes of the game now running are in the saved heroes from the start
setInterval(() => broadcast({ type: "ping" }), 25000);

// ----- everybody down with no DM: help comes, so the game goes on -----
// The heroes in play: those with a token that a player here plays or owns, and whoever stands in the same room as one of them.
function heroesInPlay() {
  const names = new Set([...clients].filter(c => !c.dm).map(c => c.name)), all = state.sheets.filter(s => !s.role && sheetToken(s));
  const theirs = all.filter(s => screenOf(s.id) || names.has(s.owner)), rooms = new Set(theirs.map(mapOfHero));
  return all.filter(s => theirs.includes(s) || rooms.has(mapOfHero(s)));
}
const partyDown = () => { const heroes = heroesInPlay(); return heroes.length > 0 && heroes.every(s => !(s.hp > 0)); };
// where the campaign starts: its "00 Start" map, else its first one
function safeRoom() {
  const maps = catalog().maps;
  return (maps.find(m => !m.custom && /^00 Start\b/i.test(m.name)) || maps.find(m => !m.custom) || maps[0] || {}).url || state.map;
}
// what every player's screen shows until OK is pressed, and the same words in the chat
// who: the heroes it is for (a group carried home while the others play on); without it, everybody
function tellRescue(stage, text, who) {
  state.rescue = { id: crypto.randomUUID(), stage, text, at: Date.now(), ...(who ? { who } : {}) };
  if (who) chat({ sys: true, text: EncounterPlay.capital(text), fight: true, heroes: who }); else fightSay(text);
}
// The fight ends, every fallen hero wakes at the start as after a long rest, and whoever beat them waits where it was, with
// the damage it took. What the party has (things, experience, story, goals) is not touched.
// only: the maps whose fallen are carried home (a group beaten while other heroes are elsewhere); without it, everybody down.
function rescueParty(only) {
  const down = () => state.sheets.filter(s => !s.role && !(s.hp > 0) && sheetToken(s) && (!only || only.has(mapOfHero(s))));
  const rooms = new Set(down().map(mapOfHero)), home = safeRoom();
  for (const map of rooms) endFight(map); // experience for what they did beat is still theirs
  // read again: giving that experience puts new sheets in the old ones' place, and a change to an old one is lost
  const fallen = down(), ids = new Set(fallen.map(s => s.id));
  const foes = state.tokens.filter(t => rooms.has(t.map) && isFoeToken(t) && standing(t));
  for (const t of foes) {
    const profile = t.stat && packProfileFor(t);
    // its powers are unused again; what the heroes did to it stays done, so whoever keeps trying gets there
    if (profile) { const { L, heroes, ease, floor } = t.stat; delete t.stat; CreatureProfiles.lock(t, profile, { L, heroes }); packEase(t, ease, floor); }
    delete t.slow; delete t.turned;
    t.conds = (t.conds || []).filter(c => c === "invisible" || c === "concentrating");
  }
  // nothing is left asking about the moment that has passed
  // (one group carried home while others play on: only what was asked where they fell)
  for (const k of ["pendingHit", "monsterTurn", "monsterMove", "fall", "exitAsk"]) if (!only || (state[k] && (rooms.has(state[k].map) || ids.has(state[k].sheetId) || ids.has(state[k].leader)))) delete state[k];
  state.reactions = (state.reactions || []).filter(r => !ids.has(r.sheetId) && !rooms.has(r.map));
  state.joinAsks = (state.joinAsks || []).filter(j => !ids.has(j.from) && !ids.has(j.leader));
  state.dmAsks = (state.dmAsks || []).filter(x => !ids.has(x.death) && !rooms.has(x.map));
  for (const sh of fallen) {
    for (const k of ["leaveAsks", "sneak"]) if (state[k]) delete state[k][sh.id];
    if (state.travel && state.travel.heroes) delete state.travel.heroes[sh.id];
    nightRest(sh);
    if (state.wakeAsks) delete state.wakeAsks[sh.id];
    moveHero(sh, home); // not a walk: no road is rolled and no sealed door holds them
    for (const c of state.sheets) if (companionHero(c) === sh && !(c.hp > 0)) nightRest(c);
  }
  endingRetreat(foes);
  trackRound();
  const name = publicRoomLabel(home, "").replace(/^\d+ /, ""), place = !name || /^start$/i.test(name) ? "back where the adventure began" : "in the " + name;
  tellRescue("safe", `Help came! Your heroes wake up safe ${place}, rested and healthy. You keep everything you found.` +
    (foes.length ? " The monsters that beat you are still out there." : ""), only ? [...ids] : null);
}

// With no DM a hero is never out for good (a night that plays by itself keeps its own rule for the dead). A hero at 0 hit
// points, fallen or not, wakes with 1 when the fight where they lie is over, and their player is asked to rest.
const WOKE = "You wake up! You have 1 HP. Rest to feel better.";
const neverOut = () => noDM() && state.autoFight !== false && !(typeof nightOn === "function" && nightOn());
function wakeHero(sh, ask = true) {
  sh.hp = 0; sh.death = { s: 0, f: 0 }; healHero(sh, 1);
  if (ask) (state.wakeAsks = state.wakeAsks || {})[sh.id] = { id: crypto.randomUUID(), at: Date.now() };
}
function wakeAnswer(sh, key) {
  delete state.wakeAsks[sh.id];
  if (key !== "rest") return { message: "You can rest later, under My hero." };
  if (state.init[mapOfHero(sh)]) return { message: "Not in the middle of a fight. Rest when it is over." };
  nightRest(sh);
  return { message: "Fully rested!" };
}
// ----- playing without a DM: nothing waits for a press that nobody is there to make -----
// While no DM screen is connected (and at least one player's is), monsters take their turns, a question a player does not
// answer gets its ordinary answer, and a player who has left is passed over. A DM screen that connects takes all of it back.
const AUTO = { step: Number(process.env.AUTO_STEP_MS) || 1500, gone: Number(process.env.AUTO_GONE_MS) || 10000,
  answer: Number(process.env.AUTO_ANSWER_MS) || 60000, turn: Number(process.env.AUTO_TURN_MS) || 180000,
questions: Number(process.env.AUTO_QUESTIONS_MS) || 600000, wipe: Number(process.env.AUTO_WIPE_MS) || 8000, cards: Number(process.env.AUTO_CARDS_MS) || 20000 };
const TABLE = Object.freeze({ dm: true, auto: true, who: "The table" });
const waits = new Map(); // what is being waited for -> since when
// A monster the table never moves or sends away by itself: a villain, a room's guardian (asleep or awake), the boss of the
// ending, one kept for later or kept to its place, and one that a condition stops from walking.
function keepsPlace(m) {
  const name = String(m.name).replace(/ \d+$/, ""), room = roomNameOf(m.map), end = typeof endingData === "function" ? endingData() : null;
  if (m.kind === "villain" || m.waits || m.turned || asleep(m) || (end && end.boss && (m.name === end.boss || name === end.boss))) return true;
  if (typeof reserved === "function" && reserved(m)) return true;
  if ((campaignThings().guardians || []).some(g => g.map === room && g.names.includes(name))) return true;
  return typeof Conditions !== "undefined" && (!!Conditions.incapacitated(m.conds) || Conditions.speed(m.conds, 30).speed === 0);
}
function autoTick() {
  if (milestoneRun()) { save(); broadcastState(); }
  if (typeof endingHeld === "function" && endingHeld()) { save(); broadcastState(); }
  if (!clients.size || !noDM() || state.autoFight === false) {
    waits.clear();
    if (state.rescue && state.rescue.stage === "coming") { delete state.rescue; save(); broadcastState(); }
    return;
  }
  const seen = new Set(), live = id => !!screenOf(id);
  const after = (key, ms, run) => {
    seen.add(key);
    if (!waits.has(key)) waits.set(key, Date.now());
    if (Date.now() - waits.get(key) < ms) return false;
    waits.delete(key); run(); return true;
  };
  const done = () => { save(); broadcastState(); };
  const press = a => act(a, TABLE);
  let changed = false;
  if (endingRun()) changed = true;
  if (typeof nightRun === "function" && nightRun()) changed = true;
  // everybody down: nobody has anything left to press, so after a short pause help comes
  if (partyDown() && !(nightOn() && noDM())) {
    if (!state.rescue || state.rescue.stage !== "coming") { tellRescue("coming", "Everyone is down! Hold on, help is on the way."); changed = true; }
    after("wipe", AUTO.wipe, () => { rescueParty(); changed = true; });
  } else if (state.rescue && state.rescue.stage === "coming") { delete state.rescue; changed = true; }
  // questions left over from a DM screen that has gone
  for (const ask of [...(state.dmAsks || [])]) { dmAnswer({ id: ask.id }); state.dmAsks = (state.dmAsks || []).filter(x => x !== ask && x.id !== ask.id); changed = true; }
  for (const r of [...(state.reactions || [])]) after("react:" + r.id, live(r.sheetId) ? AUTO.answer : AUTO.gone, () => { state.reactions = state.reactions.filter(x => x.id !== r.id); changed = true; });
  if (state.exitAsk) {
    const x = state.exitAsk, slow = x.ask.some(id => !x.joins.includes(id) && !x.stays.includes(id) && live(id));
    after("exit:" + x.id, slow ? Math.min(AUTO.answer, 20000) : AUTO.step, () => { leaveNow(); changed = true; }); // no answer in a short time: the group goes together
  }
  for (const [id, x] of Object.entries(state.leaveAsks || {})) after("leave:" + x.id, live(id) ? AUTO.answer : AUTO.gone, () => { delete state.leaveAsks[id]; changed = true; });
  for (const j of [...(state.joinAsks || [])]) after("join:" + j.id, live(j.leader) ? AUTO.answer : AUTO.gone, () => { state.joinAsks = state.joinAsks.filter(x => x.id !== j.id); changed = true; });
  // the questions an NPC invited: the players say when they are done; only a table long gone quiet is moved on (opening the
  // NPC's card or asking starts the wait again)
  if (state.storyAsked) { const step = storySteps().find(s => s.id === state.storyAsked); if (step) after("asked:" + step.id, AUTO.questions, () => { markHappened(step.event); delete state.storyAsked; state.storyAt = step.id; changed = true; }); }
  const p = state.pendingHit;
  if (p) after("hit:" + p.id, live(p.sheetId) ? AUTO.answer : AUTO.gone, () => press({ type: "fightDefend", id: p.id, key: "take" }));
  for (const [map, it] of Object.entries(state.init || {})) {
    if (state.pendingHit && state.pendingHit.map === map) continue;
    const here = state.tokens.filter(t => t.map === map), heroes = here.map(t => heroSheetOf(t)).filter(Boolean);
    const foes = here.filter(t => isFoeToken(t) && !t.hidden && standing(t));
    // A fight never traps the party. With nothing left to fight that anyone can see, it is over at once: the game's own
    // fight and a DM's alike, once no DM is at work (no screen, or one that sits quiet). While a DM is at work nothing
    // here runs at all, so a fight is that DM's to end and to change.
    if (!foes.length) { endFight(map); fightTidy(map); fightSay("Nothing is left to fight here. The fight is over.", map); changed = true; continue; }
    if (it.waiting) {
      const slow = it.order.some(o => o.pending && live((state.tokens.find(t => t.id === o.tokenId) || {}).sheetId));
      after("roll:" + map, slow ? Math.min(AUTO.answer, 20000) : AUTO.gone, () => press({ type: "initFill", map })); // soon: one slow roll does not hold up the fight
      continue;
    }
    // And where nobody has been hurt for two whole rounds, the monsters of this fight that stand away from every hero come to
    // them; one that cannot is out of this fight (it stays on the map), and a fight with only such monsters in it ends.
    // Only what the fight itself counts and what is free to walk: never a guardian, a villain, the boss of the ending, one
    // that sleeps or keeps to its place, or one a condition holds still. On a map with no grid nothing is moved.
    const hurt = here.filter(t => isFoeToken(t) || heroSheetOf(t)).map(t => (heroSheetOf(t) || t).hp).join(",");
    if (!it.quiet || it.quiet.hurt !== hurt) it.quiet = { hurt, round: Number(it.round) || 1 };
    else if ((Number(it.round) || 1) - it.quiet.round >= 2) {
      it.quiet.round = Number(it.round) || 1;
      const up = here.filter(t => { const sh = heroSheetOf(t); return sh && !sh.role && sh.hp > 0; }), g = thingGrid(map), step = g ? (g.squareSizePx || g.width / g.squaresAcross) : 0;
      const next = (m, h) => !!step && Math.abs(m.x - h.x) * g.width <= step * 1.6 && Math.abs(m.y - h.y) * g.height <= step * 1.6;
      const roam = step ? foes.filter(m => (it.foes || []).includes(m.id) && !keepsPlace(m)) : [];
      for (const m of roam.filter(m => !up.some(h => next(m, h)))) {
        const way = up.map(h => walkRoute(m, h, true)).find(w => w && w.length);
        if (way) { Object.assign(m, { x: way.at(-1).x, y: way.at(-1).y }); it.quiet.came = true; }
      }
      const away = up.length ? roam.filter(m => !up.some(h => next(m, h))) : [];
      if (away.length) {
        fightSay(away.length > 1 ? "The monsters that could not reach you give up." : `${EncounterPlay.capital(spoken(away[0]))} could not reach you and gives up.`, map);
        const ids = new Set(away.map(m => m.id));
        for (const m of away) m.lost = true;
        it.foes = it.foes.filter(id => !ids.has(id)); initDrop(it, o => ids.has(o.tokenId));
        if (!state.tokens.some(t => t.map === map && it.foes.includes(t.id) && standing(t))) { endFight(map); fightTidy(map); fightSay(`${away.length > 1 ? "The monsters" : EncounterPlay.capital(spoken(away[0]))} cannot get to anyone. The fight is over.`, map); }
        else delete it.quiet;
        changed = true; continue;
      }
      if (it.quiet.came) { delete it.quiet.came; fightSay("The monsters come closer!", map); changed = true; }
    }
    if (heroes.length && !heroes.some(sh => sh.hp > 0 || dying(sh))) { after("over:" + map, AUTO.step, () => { endFight(map); fightSay("The fight is over.", map); changed = true; }); continue; }
    if (foes.length && foes.every(t => (t.conds || []).includes("charmed") || t.turned)) { after("calm:" + map, AUTO.step, () => { endFight(map); fightSay("The monsters give up the fight.", map); changed = true; }); continue; }
    const o = it.order[it.turn], token = o && here.find(t => t.id === o.tokenId);
    if (!o) continue;
    const key = `turn:${map}:${it.round}:${it.turn}:${o.id || o.tokenId}`, next = () => press({ type: "initNext", map });
    if (!token) { after(key, AUTO.step, next); continue; }
    if (isFoeToken(token)) { after(key, AUTO.step, () => press({ type: "monsterGo", map })); continue; }
    const sh = token.sheetId && state.sheets.find(s => s.id === token.sheetId);
    if (!sh) { after(key, AUTO.step, next); continue; }
    if (!sh.role && !(sh.hp > 0)) {
      if (dying(sh) && o.deathAsked !== it.round && !o.deathRolled) after(key, live(sh.id) ? AUTO.step * 2 : AUTO.gone, () => { o.deathAsked = it.round; deathSave(sh); changed = true; });
      else after(key, AUTO.step, next);
      continue;
    }
    if (typeof Conditions !== "undefined" && Conditions.incapacitated(token.conds)) { after(key, AUTO.step * 2, () => { fightSay(`${sh.name} cannot act this turn.`, map); next(); }); continue; }
    const owner = sh.role ? companionHero(sh) : sh;
    // a hero with nothing at all to do (no monster in sight, no friend down, and its player has not touched the turn): after
    // the wait every unanswered question gets, the turn passes by itself, and says so. A player who is reading, moving or
    // choosing keeps the turn: the long wait of any turn below is theirs.
    const screen = owner && screenOf(owner.id);
    if (!sh.role && screen && typeof turnIdle === "function" && turnIdle(screen, sh, token)) { after("lost:" + key, AUTO.answer, () => { fightSay(`${sh.name} cannot see a monster and waits this turn out.`, map); next(); }); continue; }
    after(key, owner && live(owner.id) ? AUTO.turn : AUTO.gone, () => { fightSay(`${sh.name} waits this turn out.`, map); next(); });
  }
  // outside a fight: the fallen still fight for their lives, and the steady ones come round
  for (const sh of state.sheets.filter(s => !s.role && !(s.hp > 0))) {
    const token = sheetToken(sh);
    if (!token || (state.init || {})[token.map]) continue;
    if (neverOut() && !partyDown()) {
      // no fight where they lie: with nothing hostile left there they wake; left alone among what beat them, help carries them home
      const hostile = state.tokens.some(t => t.map === token.map && isFoeToken(t) && !t.hidden && standing(t) && !asleep(t) && !t.waits && !(t.conds || []).includes("charmed") && !t.turned);
      const friendUp = state.sheets.some(o => !o.role && o.hp > 0 && mapOfHero(o) === token.map && sheetToken(o));
      // (with something hostile still about and a friend on their feet a fight is about to start, or the friend helps: only a long quiet wakes them)
      if (!hostile || (friendUp && !dying(sh))) { after("wake:" + sh.id, hostile ? AUTO.answer : AUTO.step * 2, () => { wakeHero(sh); fightSay(`${sh.name} wakes up!`, token.map); changed = true; }); continue; }
      if (!friendUp) { after("carry:" + token.map, AUTO.wipe, () => { rescueParty(new Set([token.map])); changed = true; }); continue; }
    }
    if (dying(sh)) after("death:" + sh.id + ":" + ((sh.death || {}).s || 0) + ":" + ((sh.death || {}).f || 0), AUTO.step * 4, () => { deathSave(sh); changed = true; });
    else if ((sh.death || {}).s >= 3 && !partyDown()) after("wake:" + sh.id, AUTO.step * 4, // soon: the others walk on (a whole party down is help's to carry home)
      () => { healHero(sh, 1); fightSay(`${sh.name} wakes up, weak but alive.`, token.map); changed = true; });
  }
  for (const key of [...waits.keys()]) if (!seen.has(key)) waits.delete(key);
  if (changed) done();
}
setInterval(() => { try { if (((state.noticeAsks || []).length || Object.keys(state.cloaks || {}).length) && sneakWatch()) { save(); broadcastState(); } } catch (e) { console.error("rolls to notice: " + e.stack); } }, 500).unref(); // a roll to notice nobody pressed is made by the table, with or without a DM; and whoever walks in on a hider is judged
setInterval(() => { try { autoTick(); } catch (e) { console.error("playing by itself: " + e.stack); } }, Math.max(50, Math.min(500, AUTO.step / 3))).unref();
// Told to stop (docker stop, Ctrl+C): write a save that is still waiting, then go.
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => { flushSave(); process.exit(0); });
