"use strict";
// The Campaign Creator's file work (docs/campaign-creator.md): what a DM edits in a draft campaign, written into the campaign
// folder the Create session runs on (the game's pinned copy of the draft, which Save to library then writes to the library).
// Pure file work: no network, no game state. The caller checks who is asking and then calls these.
//
//   settings        campaign.json: title, description, ruleset, colours, feature switches, vision at start
//   creatures       a monster or NPC: its note (Monsters/ or NPCs/) and, when it can attack, a creature profile
//                   (content/monster-profiles/<name>.json, engine/creature-profiles.js) so its attack button rolls
//   pictures        token pictures (Monsters/images, NPCs/images) and handout pictures (Handouts/)
//   handouts        text notes the DM shows to the players (Handout Notes/, listed in campaign.json "extraNotes")
//   area events     content/area-events.json (engine/area-events.js), as far as that format goes
//   validatePack    every check a campaign must pass before it is published, shared, imported or started
// Every name becomes a plain file name, every path is built here and checked to stay inside the folder, every file is written
// whole through a temporary file, and the folder as a whole is capped.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const CampaignManifest = require("./campaign-manifest.js");
const CampaignTheme = require("./campaign-theme.js");
const CreatureProfiles = require("./creature-profiles.js");
const AreaEvents = require("./area-events.js");
const MapConfiguration = require("./map-configuration.js");

const LIMITS = Object.freeze({
  packBytes: 300e6,        // the whole campaign folder
  tokenBytes: 5e6,         // one token or handout picture
  noteChars: 20000,        // one handout or creature note
  creatures: 200, handouts: 100, pictures: 400, attacks: 8, powers: 12,
  areas: 60, areaEvents: 200, textChars: 6000,
});
const PICTURE = /\.(png|jpe?g|webp|gif)$/i;
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
// A name as a plain file name: letters, digits, spaces, brackets, apostrophes and hyphens. Never empty, never starts with a dot.
const fileName = (v, fallback) => String(v == null ? "" : v).replace(/[^\w ()'-]/g, "").replace(/\s+/g, " ").trim().replace(/^[.\s]+/, "").slice(0, 60) || fallback || "";
const short = (v, n) => String(v == null ? "" : v).replace(/[<>\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, n);
const ROLES = Object.freeze({ monster: { folder: "Monsters", type: "monster" }, npc: { folder: "NPCs", type: "npc" } });
const PROFILES = "content/monster-profiles";
const DICE = /^(\d{1,2}d\d{1,3}|\d{1,3})([+-](\d{1,2}d\d{1,3}|\d{1,3})){0,5}$/;

class CreatorError extends Error {
  constructor(message, code = "BAD_REQUEST", status = 400) { super(message); this.code = code; this.status = status; }
}
const bad = (message, code, status) => { throw new CreatorError(message, code, status); };

function writeAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + "." + crypto.randomBytes(4).toString("hex") + ".tmp";
  fs.writeFileSync(tmp, data, { flag: "wx" });
  try { fs.renameSync(tmp, file); } catch (e) { try { fs.unlinkSync(tmp); } catch {} throw e; }
}
const writeJson = (file, v) => writeAtomic(file, JSON.stringify(v, null, 2) + "\n");
// A path inside the campaign folder, built from known parts. Throws when it would leave the folder.
function inside(dir, ...parts) {
  const root = path.resolve(dir), full = path.resolve(root, ...parts);
  if (full !== root && !full.startsWith(root + path.sep)) bad("That path is outside the campaign folder.", "BAD_PATH");
  return full;
}
function folderBytes(dir) {
  let total = 0;
  const walk = d => { let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; } for (const e of es) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (e.isFile()) { try { total += fs.statSync(f).size; } catch {} } } };
  walk(dir); return total;
}
function room(dir, add) { if (folderBytes(dir) + add > LIMITS.packBytes) bad("The campaign folder would be over " + Math.round(LIMITS.packBytes / 1e6) + " MB. Remove something first.", "PACK_FULL", 507); }
const listFiles = (dir, re) => { try { return fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isFile() && !d.name.startsWith(".") && (!re || re.test(d.name))).map(d => d.name).sort(); } catch { return []; } };
const readManifestRaw = dir => { const raw = JSON.parse(fs.readFileSync(path.join(dir, "campaign.json"), "utf8")); if (!record(raw)) throw new TypeError("campaign.json is not an object"); return raw; };

// ---------- settings ----------
const FEATURE_LABELS = Object.freeze({
  dynamicLighting: "Dynamic lighting and vision", individualFog: "Fog of war for each hero", interactiveDoors: "Doors heroes can open", dynamicScaling: "Monsters scale to the party's level",
  splitParty: "Heroes in different rooms", campaignClock: "A campaign clock", devilsDie: "The Devil's Die lair table", tricksOrTreats: "Tricks and treats (candy)",
  essence: "Essences and clues", finalProgression: "A final progression (toll and dawn)",
});
function getSettings(dir) {
  const raw = readManifestRaw(dir), m = CampaignManifest.normalizeManifest(raw);
  let theme = null; try { theme = CampaignTheme.loadTheme(dir); } catch {}
  return { id: m.id, title: m.title, description: short(raw.description, 500), ruleset: m.ruleset, features: { ...m.features }, visionAtStart: m.visionAtStart,
    theme: theme ? { name: theme.name || "", colors: { ...theme.colors } } : null, status: raw.status === "draft" ? "draft" : "published", templateVersion: Number.isSafeInteger(raw.templateVersion) ? raw.templateVersion : null,
    featureLabels: FEATURE_LABELS, themeColors: CampaignTheme.COLORS };
}
// input: any of { title, description, ruleset, features: { name: boolean }, visionAtStart, theme: { name?, colors: {} } | null }.
// Only what is given changes; everything else in campaign.json (library, extraNotes, creatureForms, ...) is kept as it is.
function putSettings(dir, input) {
  if (!record(input)) bad("The settings were not an object.");
  const raw = readManifestRaw(dir), next = { ...raw };
  if (input.title !== undefined) { const t = short(input.title, 120); if (!t) bad("A campaign needs a title."); next.title = t; }
  if (input.description !== undefined) next.description = short(input.description, 500);
  if (input.ruleset !== undefined) { if (input.ruleset !== "5e-2014") bad('The ruleset must be "5e-2014": it is the one this version of the tabletop plays.', "BAD_RULESET"); next.ruleset = "5e-2014"; }
  if (input.features !== undefined) {
    if (!record(input.features)) bad("The features were not a list of switches.");
    const f = { ...(record(raw.features) ? raw.features : {}) };
    for (const [k, v] of Object.entries(input.features)) { if (!CampaignManifest.FEATURES.includes(k)) bad("There is no feature " + short(k, 40) + "."); if (typeof v !== "boolean") bad("The feature " + k + " must be on or off."); f[k] = v; }
    next.features = f;
  }
  if (input.visionAtStart !== undefined) { if (typeof input.visionAtStart !== "boolean") bad("Vision at the start must be on or off."); if (input.visionAtStart) next.visionAtStart = true; else delete next.visionAtStart; }
  if (input.theme !== undefined) {
    if (input.theme === null) delete next.theme;
    else { try { const t = CampaignTheme.normalizeTheme({ version: 1, name: input.theme.name, colors: input.theme.colors }); if (Object.keys(t.colors).length) next.theme = t; else delete next.theme; } catch (e) { bad(e.message, "BAD_THEME"); } }
    // a theme file of the pack would win over campaign.json, so the Creator's colours must not be hidden by an old one
    try { fs.unlinkSync(path.join(dir, "content", "theme.json")); } catch (e) { if (e.code !== "ENOENT") throw e; }
  }
  next.updatedAt = new Date().toISOString();
  try { CampaignManifest.normalizeManifest(next); } catch (e) { bad(e.message); }
  writeJson(path.join(dir, "campaign.json"), next);
  const home = path.join(dir, "00 Campaign Home.md");
  if (input.title !== undefined || input.description !== undefined) {
    let have = ""; try { have = fs.readFileSync(home, "utf8"); } catch {}
    // the home note is the DM's own text once it has been written to: only the note the Creator made is rewritten
    if (!have || have === "# " + short(raw.title, 120) + "\n\n" + short(raw.description, 500) + "\n") writeAtomic(home, "# " + next.title + "\n\n" + short(next.description, 500) + "\n");
  }
  return getSettings(dir);
}

// ---------- pictures ----------
const PICTURE_KINDS = Object.freeze({
  monster: { folder: "Monsters/images", suffix: " token", label: "monster token" },
  npc: { folder: "NPCs/images", suffix: " token", label: "NPC token" },
  handout: { folder: "Handouts", suffix: "", label: "handout picture" },
});
function putPicture(dir, { kind, name, ext, bytes }) {
  const k = PICTURE_KINDS[kind]; if (!k) bad("The picture kind must be monster, npc or handout.");
  if (!["png", "jpg", "webp", "gif"].includes(ext)) bad("A picture must be a PNG, JPG, WEBP or GIF image.", "BAD_TYPE", 415);
  if (!Buffer.isBuffer(bytes) || !bytes.length) bad("The picture was empty.");
  if (bytes.length > LIMITS.tokenBytes) bad("A " + k.label + " may be at most " + LIMITS.tokenBytes / 1e6 + " MB.", "TOO_LARGE", 413);
  const base = fileName(name, ""); if (!base) bad("Give the picture a name.");
  if (kind === "handout" && /^(cover)$/i.test(base)) bad('"Cover" is the campaign cover: upload it as "Cover picture".', "BAD_NAME");
  const folder = inside(dir, ...k.folder.split("/"));
  const have = listFiles(folder, PICTURE).filter(f => f.replace(PICTURE, "").toLowerCase() !== (base + k.suffix).toLowerCase());
  if (have.length >= LIMITS.pictures) bad("There are already " + LIMITS.pictures + " pictures in " + k.folder + ".", "TOO_MANY", 507);
  room(dir, bytes.length);
  // a picture of the same name replaces the old one, whatever its extension
  for (const f of listFiles(folder, PICTURE)) if (f.replace(PICTURE, "").toLowerCase() === (base + k.suffix).toLowerCase()) fs.unlinkSync(path.join(folder, f));
  const file = base + k.suffix + "." + ext;
  writeAtomic(inside(folder, file), bytes);
  return { kind, name: base, file, path: k.folder + "/" + file, url: "/content/" + encodeURI(k.folder + "/" + file), bytes: bytes.length };
}
function removePicture(dir, { kind, name }) {
  const k = PICTURE_KINDS[kind]; if (!k) bad("The picture kind must be monster, npc or handout.");
  const base = fileName(name, ""); if (!base) bad("Say which picture.");
  const folder = inside(dir, ...k.folder.split("/")); let gone = 0;
  for (const f of listFiles(folder, PICTURE)) if (f.replace(PICTURE, "").toLowerCase() === (base + k.suffix).toLowerCase()) { fs.unlinkSync(path.join(folder, f)); gone++; }
  if (!gone) bad("There is no such picture.", "NOT_FOUND", 404);
  return { removed: gone };
}
function listPictures(dir) {
  const out = [];
  for (const [kind, k] of Object.entries(PICTURE_KINDS)) {
    for (const f of listFiles(path.join(dir, ...k.folder.split("/")), PICTURE)) {
      if (kind === "handout" && /cover/i.test(f)) continue;
      let size = 0; try { size = fs.statSync(path.join(dir, ...k.folder.split("/"), f)).size; } catch {}
      out.push({ kind, name: f.replace(PICTURE, "").replace(/ token$/i, ""), file: f, path: k.folder + "/" + f, url: "/content/" + encodeURI(k.folder + "/" + f), bytes: size });
    }
  }
  return out;
}

// ---------- handout notes ----------
const HANDOUT_DIR = "Handout Notes";
function putHandout(dir, { name, text }) {
  const base = fileName(name, ""); if (!base) bad("Give the handout a name.");
  const body = String(text == null ? "" : text).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "");
  if (body.length > LIMITS.noteChars) bad("A handout may be at most " + LIMITS.noteChars + " characters.", "TOO_LARGE", 413);
  const rel = HANDOUT_DIR + "/" + base + ".md", existing = listFiles(inside(dir, HANDOUT_DIR), /\.md$/i);
  if (!existing.some(f => f.toLowerCase() === (base + ".md").toLowerCase()) && existing.length >= LIMITS.handouts) bad("There are already " + LIMITS.handouts + " handouts.", "TOO_MANY", 507);
  room(dir, body.length * 2);
  // front matter that opens the note to players once the DM shows it (campaign.json extraNotes with reveal "dm")
  writeAtomic(inside(dir, ...rel.split("/")), "---\nvisibility: player-open\n---\n# " + base + "\n\n" + body.trim() + "\n");
  const raw = readManifestRaw(dir), list = Array.isArray(raw.extraNotes) ? raw.extraNotes.filter(e => record(e) && e.path !== rel) : [];
  list.push({ path: rel, group: "Handouts", audience: "players", reveal: "dm" });
  raw.extraNotes = list; CampaignManifest.normalizeManifest(raw);
  writeJson(path.join(dir, "campaign.json"), raw);
  return { name: base, path: rel };
}
function removeHandout(dir, name) {
  const base = fileName(name, ""), rel = HANDOUT_DIR + "/" + base + ".md", file = inside(dir, ...rel.split("/"));
  if (!base || !fs.existsSync(file)) bad("There is no such handout.", "NOT_FOUND", 404);
  fs.unlinkSync(file);
  const raw = readManifestRaw(dir);
  if (Array.isArray(raw.extraNotes)) { raw.extraNotes = raw.extraNotes.filter(e => !(record(e) && e.path === rel)); if (!raw.extraNotes.length) delete raw.extraNotes; writeJson(path.join(dir, "campaign.json"), raw); }
  return { removed: 1 };
}
function listHandouts(dir) { return listFiles(path.join(dir, HANDOUT_DIR), /\.md$/i).map(f => ({ name: f.replace(/\.md$/i, ""), path: HANDOUT_DIR + "/" + f })); }

// ---------- monsters and NPCs ----------
const ABIL = ["str", "dex", "con", "int", "wis", "cha"];
const int = (v, lo, hi, what) => { const n = Number(v); if (!Number.isInteger(n) || n < lo || n > hi) bad(what + " must be a whole number from " + lo + " to " + hi + "."); return n; };
function attackOf(a, i) {
  if (!record(a)) bad("Attack " + (i + 1) + " was not readable.");
  const name = short(a.name, 60); if (!name) bad("Attack " + (i + 1) + " needs a name.");
  const kind = a.kind === "ranged" ? "ranged" : "melee";
  const dmg = String(a.damage == null ? "" : a.damage).replace(/\s/g, "").toLowerCase();
  if (!DICE.test(dmg)) bad('The damage of "' + name + '" must be dice or a number, like 1d8+3.');
  const out = { name, kind, fixedDamage: dmg };
  const type = short(a.damageType, 40); if (type) out.damageType = type;
  if (kind === "melee") out.reach = a.reach === undefined || a.reach === "" ? 5 : int(a.reach, 1, 100, 'The reach of "' + name + '"'); else out.range = a.range === undefined || a.range === "" ? 60 : int(a.range, 1, 1000, 'The range of "' + name + '"');
  if (a.bonus !== undefined && a.bonus !== "") out.bonus = int(a.bonus, -10, 10, 'The attack bonus of "' + name + '"');
  return out;
}
// A creature as the Creator form gives it:
//   { role: "monster" | "npc", name, type?, speed?, senses?, ac, hp, attackBonus?, saveDc?, abilities?: {str..cha}, description?,
//     attacks?: [{ name, kind, damage, damageType?, reach?, range?, bonus? }], powers?: [{ name, text }] }
// It becomes the creature's note, and a profile when it has an attack or a power, so its attack button rolls in the tabletop.
// The numbers are one stat line for every level (a creature of this kind does not scale).
function putCreature(dir, input) {
  if (!record(input)) bad("The creature was not an object.");
  const role = ROLES[input.role] ? input.role : null; if (!role) bad("A creature is a monster or an NPC.");
  const name = fileName(input.name, ""); if (!name) bad("Give the creature a name.");
  if (!/[a-z]/i.test(name)) bad("A creature's name needs at least one letter.");
  const ac = int(input.ac, 1, 40, "Armor class"), hp = int(input.hp, 1, 9999, "Hit points");
  const attackBonus = input.attackBonus === undefined || input.attackBonus === "" ? 4 : int(input.attackBonus, -5, 30, "The attack bonus");
  const dc = input.saveDc === undefined || input.saveDc === "" ? 12 : int(input.saveDc, 1, 40, "The save DC");
  const attacks = (Array.isArray(input.attacks) ? input.attacks : []).slice(0, LIMITS.attacks).map(attackOf);
  const seen = new Set(); for (const a of attacks) { const k = a.name.toLowerCase(); if (seen.has(k)) bad('Two attacks are called "' + a.name + '".'); seen.add(k); }
  const powers = (Array.isArray(input.powers) ? input.powers : []).slice(0, LIMITS.powers).map((p, i) => {
    const pn = record(p) ? short(p.name, 60) : ""; if (!pn) bad("Power " + (i + 1) + " needs a name.");
    return { name: pn, level: 1, kind: "action", ...(short(p.text, 600) ? { text: short(p.text, 600) } : {}) };
  });
  const profile = { version: 1, name, note: ROLES[role].folder + "/" + name + ".md" };
  const type = short(input.type, 120), speed = short(input.speed, 120), senses = short(input.senses, 160);
  if (type) profile.type = type; if (speed) profile.speed = speed; if (senses) profile.senses = senses;
  if (record(input.abilities) && ABIL.some(k => input.abilities[k] !== undefined && input.abilities[k] !== "")) profile.abilities = Object.fromEntries(ABIL.map(k => [k, int(input.abilities[k] === undefined || input.abilities[k] === "" ? 10 : input.abilities[k], 1, 30, "The " + k.toUpperCase() + " score")]));
  profile.attacks = attacks; if (powers.length) profile.powers = powers;
  profile.statLines = [{ levels: "1-20", pb: 2, hp, ac, attack: attackBonus, dc, attacksPerAction: 1 }];
  const checked = CreatureProfiles.check(profile, m => { throw new CreatorError(m.replace(/ was left out:/, " cannot be used:"), "BAD_PROFILE"); });
  if (!checked) bad("The creature's statistics could not be used.", "BAD_PROFILE");
  const existing = new Set([...listFiles(inside(dir, "Monsters"), /\.md$/i).map(f => "m:" + f.toLowerCase()), ...listFiles(inside(dir, "NPCs"), /\.md$/i).map(f => "n:" + f.toLowerCase())]);
  const mine = (role === "monster" ? "m:" : "n:") + (name + ".md").toLowerCase(), other = (role === "monster" ? "n:" : "m:") + (name + ".md").toLowerCase();
  if (existing.has(other)) bad("There is already " + (role === "monster" ? "an NPC" : "a monster") + " called " + name + ".", "NAME_TAKEN", 409);
  if (!existing.has(mine) && listCreatures(dir).length >= LIMITS.creatures) bad("There are already " + LIMITS.creatures + " creatures.", "TOO_MANY", 507);
  room(dir, 30000);
  const lines = ["---", "type: " + JSON.stringify(ROLES[role].type), "ac: " + ac, "hp: " + hp, "---", "# " + name, ""];
  const facts = [type, speed && "Speed " + speed, senses && "Senses " + senses].filter(Boolean); if (facts.length) lines.push("*" + facts.join(". ") + "*", "");
  for (const a of attacks) lines.push("- **" + a.name + "** (" + a.kind + "): " + a.fixedDamage + (a.damageType ? " " + a.damageType : "") + ".");
  for (const p of powers) lines.push("- **" + p.name + ".** " + (p.text || ""));
  const desc = short(input.description, LIMITS.noteChars).replace(/\r\n?/g, "\n"); if (desc) lines.push("", desc);
  writeAtomic(inside(dir, ROLES[role].folder, name + ".md"), lines.join("\n").replace(/\n{3,}/g, "\n\n") + "\n");
  // a creature with nothing to roll has no profile (and loses an old one)
  const profileFile = inside(dir, ...PROFILES.split("/"), name + ".json");
  if (attacks.length || powers.length) writeJson(profileFile, profile); else { try { fs.unlinkSync(profileFile); } catch (e) { if (e.code !== "ENOENT") throw e; } }
  return creatureOf(dir, role, name);
}
function creatureOf(dir, role, name) {
  const folder = ROLES[role].folder;
  let profile = null; try { profile = JSON.parse(fs.readFileSync(path.join(dir, ...PROFILES.split("/"), name + ".json"), "utf8")); } catch {}
  const line = profile && profile.statLines && profile.statLines[0] || {};
  const pic = listFiles(path.join(dir, folder, "images"), PICTURE).find(f => f.replace(PICTURE, "").toLowerCase() === (name + " token").toLowerCase());
  return { role, name, path: folder + "/" + name + ".md", ac: line.ac ?? null, hp: line.hp ?? null, attacks: profile ? (profile.attacks || []).map(a => ({ name: a.name, kind: a.kind, damage: a.fixedDamage, damageType: a.damageType || "", reach: a.reach, range: a.range, bonus: a.bonus })) : [],
    powers: profile ? (profile.powers || []).map(p => ({ name: p.name, text: p.text || "" })) : [], type: profile && profile.type || "", speed: profile && profile.speed || "", senses: profile && profile.senses || "", abilities: profile && profile.abilities || null,
    attackBonus: line.attack ?? null, saveDc: line.dc ?? null, profile: !!profile, token: pic ? "/content/" + encodeURI(folder + "/images/" + pic) : null };
}
function listCreatures(dir) {
  const out = [];
  for (const role of Object.keys(ROLES)) for (const f of listFiles(path.join(dir, ROLES[role].folder), /\.md$/i)) {
    let text = ""; try { text = fs.readFileSync(path.join(dir, ROLES[role].folder, f), "utf8"); } catch {}
    if (role === "monster" && !/^type:\s*"?(monster|villain)"?\s*$/m.test(text)) continue;
    out.push(creatureOf(dir, role, f.replace(/\.md$/i, "")));
  }
  return out;
}
function removeCreature(dir, { role, name }) {
  if (!ROLES[role]) bad("A creature is a monster or an NPC.");
  const base = fileName(name, ""), note = inside(dir, ROLES[role].folder, base + ".md");
  if (!base || !fs.existsSync(note)) bad("There is no such creature.", "NOT_FOUND", 404);
  fs.unlinkSync(note);
  try { fs.unlinkSync(inside(dir, ...PROFILES.split("/"), base + ".json")); } catch (e) { if (e.code !== "ENOENT") throw e; }
  const images = inside(dir, ROLES[role].folder, "images");
  for (const f of listFiles(images, PICTURE)) if (f.replace(PICTURE, "").toLowerCase() === (base + " token").toLowerCase()) fs.unlinkSync(path.join(images, f));
  return { removed: 1 };
}

// ---------- area events (content/area-events.json) ----------
// The Creator edits areas and events with their title, trigger, read-aloud, play text, reward and one check at most; the rest of
// the format is kept as it is when an event is edited.
const EVENTS_FILE = "content/area-events.json";
const slugOf = (v, fb) => String(v || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || fb;
function readEvents(dir) {
  try { const raw = JSON.parse(fs.readFileSync(path.join(dir, ...EVENTS_FILE.split("/")), "utf8")); if (record(raw) && raw.version === 1 && Array.isArray(raw.areas)) return raw; } catch {}
  return { version: 1, areas: [] };
}
function listEvents(dir) { const f = readEvents(dir); return f.areas.map(a => ({ id: a.id, title: a.title, summary: a.summary || "", events: (a.events || []).map(e => ({ id: e.id, title: e.title, trigger: e.trigger || "", readAloud: e.readAloud || "", play: e.play || "", reward: e.reward || "" })) })); }
function putEvent(dir, input) {
  if (!record(input)) bad("The event was not an object.");
  const areaTitle = short(input.area, 120), title = short(input.title, 120);
  if (!areaTitle) bad("Name the area the event happens in."); if (!title) bad("Give the event a title.");
  const file = readEvents(dir), areaId = slugOf(areaTitle, "area");
  let area = file.areas.find(a => a.id === areaId);
  if (!area) { if (file.areas.length >= LIMITS.areas) bad("There are already " + LIMITS.areas + " areas.", "TOO_MANY", 507); area = { id: areaId, title: areaTitle, events: [] }; file.areas.push(area); }
  if (input.summary !== undefined) area.summary = short(input.summary, 600);
  area.events = Array.isArray(area.events) ? area.events : [];
  const id = input.id && area.events.some(e => e.id === input.id) ? input.id : slugOf(title, "event");
  let event = area.events.find(e => e.id === id);
  if (!event) {
    if (area.events.length >= LIMITS.areaEvents) bad("This area has " + LIMITS.areaEvents + " events already.", "TOO_MANY", 507);
    let n = id, i = 2; const used = new Set(file.areas.flatMap(a => (a.events || []).map(e => e.id))); while (used.has(n)) n = id.slice(0, 56) + "-" + i++;
    event = { id: n, title }; area.events.push(event);
  }
  event.title = title;
  for (const k of ["trigger", "readAloud", "play", "reward"]) if (input[k] !== undefined) { const v = String(input[k]).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, LIMITS.textChars); if (v) event[k] = v; else delete event[k]; }
  if (input.check !== undefined) {
    if (input.check === null) delete event.checks;
    else {
      const c = input.check, ability = ABIL.includes(c && c.ability) ? c.ability : null, dc = c && (["easy", "medium", "hard"].includes(c.dc) ? c.dc : Number(c.dc));
      if (!record(c) || !short(c.label, 90) || !ability || !(["easy", "medium", "hard"].includes(dc) || (Number.isInteger(dc) && dc >= 1 && dc <= 30))) bad("A check needs a label, an ability and a DC (easy, medium, hard or a number).");
      event.checks = [{ label: short(c.label, 90), kind: c.kind === "save" ? "save" : "check", ability, skills: [], dc, trigger: short(c.trigger, 400) || "When the heroes try it.", success: short(c.success, 400) || "It works.", failure: short(c.failure, 400) || "It does not." }];
    }
  }
  const warnings = []; const probe = path.join(dir, "content", ".area-events-probe-" + crypto.randomBytes(4).toString("hex"));
  fs.mkdirSync(path.join(probe, "content"), { recursive: true });
  try { fs.writeFileSync(path.join(probe, "content", "area-events.json"), JSON.stringify(file)); const loaded = AreaEvents.load(probe, m => warnings.push(m)); if (warnings.length || !loaded) bad("The event could not be used: " + (warnings[0] || "it was empty") + ".", "BAD_EVENT"); }
  finally { fs.rmSync(probe, { recursive: true, force: true }); }
  room(dir, 20000);
  writeJson(inside(dir, ...EVENTS_FILE.split("/")), file);
  return listEvents(dir);
}
function removeEvent(dir, { area, id }) {
  const file = readEvents(dir), a = file.areas.find(x => x.id === area);
  if (!a) bad("There is no such area.", "NOT_FOUND", 404);
  if (id) { const n = (a.events || []).length; a.events = (a.events || []).filter(e => e.id !== id); if (a.events.length === n) bad("There is no such event.", "NOT_FOUND", 404); }
  if (!id || !a.events.length) file.areas = file.areas.filter(x => x !== a);
  if (file.areas.length) writeJson(inside(dir, ...EVENTS_FILE.split("/")), file); else { try { fs.unlinkSync(inside(dir, ...EVENTS_FILE.split("/"))); } catch (e) { if (e.code !== "ENOENT") throw e; } }
  return listEvents(dir);
}

// ---------- validation ----------
// Everything that must be true before a campaign is published, exported or imported. { errors, warnings, summary }.
// An error means the campaign cannot be used as it is; a warning means it can, but something is missing or left out.
const MAP_FILE = /^(.+) map\.(png|jpe?g|webp|gif)$/i;
function validatePack(dir) {
  const errors = [], warnings = [], err = m => errors.push(m), warn = m => warnings.push(m);
  const summary = { maps: 0, monsters: 0, npcs: 0, profiles: 0, handouts: 0, areas: 0, events: 0, tokensAtStart: 0, bytes: 0 };
  let raw = null, manifest = null;
  try { raw = readManifestRaw(dir); manifest = CampaignManifest.normalizeManifest(raw, m => warn("campaign.json: " + m)); } catch (e) { err(e.code === "ENOENT" ? "There is no campaign.json." : "campaign.json cannot be used: " + e.message); }
  if (raw) {
    const version = raw.schemaVersion === undefined ? 1 : raw.schemaVersion;
    if (!Number.isSafeInteger(version) || version < 1) err("campaign.json: schemaVersion is not a whole number from 1.");
    else if (version > require("./game-library.js").SCHEMA_VERSION) err("campaign.json: this campaign needs a newer Diabolic VTT (pack schema " + version + ").");
    if (!short(raw.description, 500)) warn("The campaign has no description: the Start list shows only its title.");
    try { CampaignTheme.loadTheme(dir); } catch (e) { err("The colour theme cannot be used: " + e.message); }
  }
  // the folder: no links, nothing hidden that the tabletop would serve, nothing absurdly large
  const walkAll = (d, rel = "") => {
    let es = []; try { es = fs.readdirSync(path.join(d, rel), { withFileTypes: true }); } catch { return; }
    for (const e of es) {
      const r = rel ? rel + "/" + e.name : e.name;
      if (e.isSymbolicLink()) { err("The folder holds a link (" + r + "): links are not part of a campaign."); continue; }
      if (e.isDirectory()) { walkAll(d, r); continue; }
      if (e.isFile()) { try { summary.bytes += fs.statSync(path.join(d, r)).size; } catch {} if (/\.(exe|dll|bat|cmd|sh|ps1|js|mjs|html?|svg)$/i.test(e.name)) err("The folder holds a file the tabletop would never use and a campaign must not carry: " + r + "."); }
    }
  };
  walkAll(dir);
  if (summary.bytes > LIMITS.packBytes) err("The campaign is " + Math.round(summary.bytes / 1e6) + " MB: the limit is " + Math.round(LIMITS.packBytes / 1e6) + " MB.");
  // maps and their setups
  const mapUrls = new Set();
  for (const f of listFiles(path.join(dir, "Lairs", "images"), PICTURE)) { const m = f.match(MAP_FILE); if (m) { summary.maps++; mapUrls.add("/content/" + encodeURI("Lairs/images/" + f)); } }
  if (!summary.maps) warn("The campaign has no map yet: a game needs at least one to be played.");
  for (const f of listFiles(path.join(dir, "content", "map-configs"), /\.json$/i)) {
    try {
      const env = JSON.parse(fs.readFileSync(path.join(dir, "content", "map-configs", f), "utf8"));
      MapConfiguration.validateEnvelope(env, env.map);
      if (!mapUrls.has(env.map)) warn("The map setup " + f + " is for a map the campaign does not have (" + short(env.map, 120) + ").");
    } catch (e) { err("The map setup " + f + " cannot be used: " + e.message); }
  }
  // creatures and profiles
  const creatures = listCreatures(dir); summary.monsters = creatures.filter(c => c.role === "monster").length; summary.npcs = creatures.filter(c => c.role === "npc").length;
  const profileNames = new Set();
  for (const f of listFiles(path.join(dir, ...PROFILES.split("/")), /\.json$/i)) {
    try {
      if (fs.statSync(path.join(dir, ...PROFILES.split("/"), f)).size > 400000) throw new Error("the file is too large");
      const p = CreatureProfiles.check(JSON.parse(fs.readFileSync(path.join(dir, ...PROFILES.split("/"), f), "utf8")), m => { throw new Error(m); });
      if (p) { summary.profiles++; profileNames.add(CreatureProfiles.key(p.name)); }
    } catch (e) { err("The creature profile " + f + " cannot be used: " + e.message); }
  }
  for (const c of creatures) if (!c.token) warn((c.role === "monster" ? "The monster " : "The NPC ") + c.name + " has no token picture: its token is a lettered one.");
  // what a new game starts from
  let start = null;
  try { start = JSON.parse(fs.readFileSync(path.join(dir, "content", "game-start.json"), "utf8")); } catch (e) { if (e.code !== "ENOENT") err("content/game-start.json cannot be read: " + e.message); }
  if (start && record(start)) {
    if (start.version !== 1) err("content/game-start.json: its version is not 1.");
    for (const [i, t] of (Array.isArray(start.tokens) ? start.tokens : []).entries()) {
      summary.tokensAtStart++;
      if (!record(t) || !mapUrls.has(t.map)) { warn("A starting token (" + short(record(t) && t.name, 60) + ", number " + (i + 1) + ") stands on a map the campaign does not have: a new game leaves it out."); continue; }
      const m = typeof t.url === "string" && t.url.match(/^\/content\/(.+)$/);
      if (m) { let rel; try { rel = decodeURIComponent(m[1]); } catch { rel = null; } if (!rel || !fs.existsSync(path.join(dir, ...rel.split("/")))) warn("The starting token " + short(t.name, 60) + " uses a picture the campaign does not have."); }
    }
  }
  // handouts and extra notes
  summary.handouts = listHandouts(dir).length;
  for (const e of (raw && Array.isArray(raw.extraNotes) ? raw.extraNotes : [])) if (record(e) && typeof e.path === "string" && !fs.existsSync(path.join(dir, ...e.path.split("/")))) warn("campaign.json lists the note " + short(e.path, 120) + ", which is not in the folder.");
  // area events
  const warned = []; const ae = fs.existsSync(path.join(dir, ...EVENTS_FILE.split("/"))) ? AreaEvents.load(dir, m => warned.push(m)) : null;
  for (const m of warned) err("content/area-events.json: " + m);
  if (ae && ae.areas) { summary.areas = ae.areas.length; summary.events = ae.areas.reduce((n, a) => n + (a.events || []).length, 0); }
  // the manifest's own references
  if (manifest && manifest.creatureForms) for (const cf of manifest.creatureForms) if (!profileNames.has(CreatureProfiles.key(cf.creature)) && !creatures.some(c => CreatureProfiles.key(c.name) === CreatureProfiles.key(cf.creature))) warn("creatureForms names " + cf.creature + ", a creature the campaign does not have.");
  return { ok: !errors.length, errors, warnings, summary, id: manifest && manifest.id || null, title: manifest && manifest.title || null };
}

module.exports = { LIMITS, FEATURE_LABELS, CreatorError, fileName, getSettings, putSettings, putPicture, removePicture, listPictures, putHandout, removeHandout, listHandouts,
  putCreature, listCreatures, removeCreature, listEvents, putEvent, removeEvent, validatePack, folderBytes };
