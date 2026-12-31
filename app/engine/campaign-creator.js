"use strict";
// The Campaign Creator's file work (docs/campaign-creator.md): what a DM edits in a draft campaign, written into the campaign
// folder the Create session runs on (the game's pinned copy of the draft, which Save to library then writes to the library).
// Pure file work: no network, no game state. The caller checks who is asking and then calls these.
//
//   settings        campaign.json: title, description, ruleset, colours, feature switches, vision at start
//   creatures       a monster or NPC: its note (Monsters/ or NPCs/) and, when it can attack, a creature profile
//                   (content/monster-profiles/<name>.json, engine/creature-profiles.js) so its attack button rolls
//   stat blocks     a monster written or imported as a whole stat block (engine/monster-statblock.js): the same note and profile,
//                   made from it, with the stat block itself kept in the profile file as "statBlock" (docs/monster-builder.md)
//   pictures        token pictures (Monsters/images, NPCs/images) and handout pictures (Handouts/)
//   handouts        text notes the DM shows to the players (Handout Notes/, listed in campaign.json "extraNotes")
//   area events     content/area-events.json (engine/area-events.js), as far as that format goes
//   goals           the campaign's goals by chapter: area events of the type "Goal", so the Events panel runs and tracks them
//   house rules     text rules: handouts in the group "House rules", the DM's until the DM shows them
//   rules options   the campaign's own items, weapons, spells, feats... (content/rules-catalog.json, engine/rules-catalog.js)
//   improvised      what heroes can try beyond the listed actions: rulings and things on maps (content/improvised-actions.json)
//   validatePack    every check a campaign must pass before it is published, shared, imported or started
// Every name becomes a plain file name, every path is built here and checked to stay inside the folder, every file is written
// whole through a temporary file, and the folder as a whole is capped.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const EncounterSpawn = require("./encounter-spawn.js");
const MonsterScaling = require("./monster-scaling.js");
const CampaignManifest = require("./campaign-manifest.js");
const CampaignCollections = require("./campaign-collections.js");
const CampaignTheme = require("./campaign-theme.js");
const CreatureProfiles = require("./creature-profiles.js");
const MonsterStatblock = require("./monster-statblock.js");
const AreaEvents = require("./area-events.js");
const RoomMaterials = require("./room-materials.js");
const MapConfiguration = require("./map-configuration.js");
const MapAtlasPack = require("./map-atlas-pack.js");
const RulesCatalog = require("./rules-catalog.js");
const HomebrewFields = require("./homebrew-fields.js");
const GoalRules = require("./goal-rules.js");
const Rulesets = require("./rulesets.js");
const Homebrew = require("./homebrew-builder.js");
const ImprovisedActions = require("./improvised-actions.js");

const LIMITS = Object.freeze({
  packBytes: 300e6,        // the whole campaign folder
  tokenBytes: 5e6,         // one token or handout picture
  noteChars: 20000,        // one handout or creature note
  creatures: 200, handouts: 100, pictures: 400, attacks: 8, powers: 12,
  areas: 60, areaEvents: 200, textChars: 6000,
  rules: 300,              // the campaign's own rules options
  homebrew: 1000, homebrewBytes: 5e6, // content/homebrew.json
  rulesBytes: 2e6,         // content/rules-catalog.json
});
const PICTURE = /\.(png|jpe?g|webp|gif)$/i;
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
// A name as a plain file name: letters, digits, spaces, brackets, apostrophes and hyphens. Never empty, never starts with a dot.
const fileName = (v, fallback) => String(v == null ? "" : v).replace(/[^\w ()'-]/g, "").replace(/\s+/g, " ").trim().replace(/^[.\s]+/, "").slice(0, 60) || fallback || "";
// The name of a thing the campaign has already, spelled as its file is (a campaign written by hand may use a comma or another
// sign a new name may not: "Astravex, the Hope Eater"), or else the name as a new file is called.
const nameOn = (folder, v, ext) => { const want = String(v == null ? "" : v).trim().toLowerCase(), hit = want && listFiles(folder, ext).find(f => f.slice(0, f.lastIndexOf(".")).toLowerCase() === want); return hit ? hit.slice(0, hit.lastIndexOf(".")) : fileName(v, ""); };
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
// unwritten: what a campaign without a campaign.json (Halloween Haunted Mansion) would have in it, so that a game of one can be changed
// too (campaign-manifest.js). It is written with the first change that belongs in the file. Not given: such a folder is an error.
const readManifestRaw = (dir, unwritten) => { let text; try { text = fs.readFileSync(path.join(dir, "campaign.json"), "utf8"); } catch (e) { if (e.code === "ENOENT" && unwritten) return structuredClone(unwritten); throw e; } const raw = JSON.parse(text); if (!record(raw)) throw new TypeError("campaign.json is not an object"); return raw; };

// ---------- settings ----------
// The switches the Creator offers: those that do something (engine/campaign-manifest.js). The others are kept as they are.
const FEATURE_LABELS = Object.freeze({
  interactiveDoors: "Doors heroes can open",
  splitParty: "Heroes in different rooms", campaignClock: "A campaign clock", devilsDie: "The Devil's Die lair table", tricksOrTreats: "Tricks and treats (candy)",
  essence: "Essences and clues", finalProgression: "A final progression (toll and dawn)",
});
function getSettings(dir, unwritten) {
  const raw = readManifestRaw(dir, unwritten), m = CampaignManifest.normalizeManifest(raw);
  let theme = null; try { theme = CampaignTheme.loadTheme(dir); } catch {}
  return { id: m.id, title: m.title, description: short(raw.description, 500), ruleset: m.ruleset, features: { ...m.features }, visionAtStart: m.visionAtStart,
    theme: theme ? { name: theme.name || "", colors: { ...theme.colors } } : null, status: raw.status === "draft" ? "draft" : "published", templateVersion: Number.isSafeInteger(raw.templateVersion) ? raw.templateVersion : null,
    featureLabels: FEATURE_LABELS, themeColors: CampaignTheme.COLORS };
}
// input: any of { title, description, ruleset, features: { name: boolean }, visionAtStart, theme: { name?, colors: {} } | null }.
// Only what is given changes; everything else in campaign.json (library, extraNotes, creatureForms, ...) is kept as it is.
function putSettings(dir, input, unwritten) {
  if (!record(input)) bad("The settings were not an object.");
  const raw = readManifestRaw(dir, unwritten), next = { ...raw };
  if (input.title !== undefined) { const t = short(input.title, 120); if (!t) bad("A campaign needs a title."); next.title = t; }
  // an empty description is not written into a campaign.json that has none (a re-save of the form changes nothing)
  if (input.description !== undefined) { const d = short(input.description, 500); if (d || raw.description !== undefined) next.description = d; }
  if (input.ruleset !== undefined) { if (!Rulesets.isSupported(input.ruleset)) bad(`The ruleset must be "${Rulesets.DEFAULT}": it is the one this version of the tabletop plays.`, "BAD_RULESET"); next.ruleset = input.ruleset; }
  if (input.features !== undefined) {
    if (!record(input.features)) bad("The features were not a list of switches.");
    const f = { ...(record(raw.features) ? raw.features : {}) };
    for (const [k, v] of Object.entries(input.features)) { if (!CampaignManifest.FEATURES.includes(k)) bad("There is no feature " + short(k, 40) + "."); if (typeof v !== "boolean") bad("The feature " + k + " must be on or off."); f[k] = v; }
    next.features = f;
  }
  if (input.visionAtStart !== undefined) { if (typeof input.visionAtStart !== "boolean") bad("Vision at the start must be on or off."); if (input.visionAtStart) next.visionAtStart = true; else delete next.visionAtStart; }
  // The colours: those the form gives (the accent and the background) change, the campaign's other colours stay, and a colour
  // written as one of the changed ones with an alpha ("accent-soft": the accent and "33") follows it. The theme stays where the
  // campaign keeps it (content/theme.json, which wins over campaign.json, or campaign.json) and is written only when it changed.
  // null: the standard colours, so the campaign's theme goes from both places.
  const themeFile = path.join(dir, "content", "theme.json");
  let themeOut;
  if (input.theme !== undefined) {
    if (input.theme === null) { delete next.theme; themeOut = null; }
    else {
      let have = null; try { have = CampaignTheme.loadTheme(dir); } catch {}
      try {
        const given = CampaignTheme.normalizeTheme({ version: 1, name: record(input.theme) && input.theme.name !== undefined ? input.theme.name : have && have.name || undefined, colors: record(input.theme) ? input.theme.colors : undefined });
        const colors = { ...(have ? have.colors : {}) };
        for (const [k, v] of Object.entries(given.colors)) {
          const was = colors[k]; colors[k] = v;
          if (was && /^#[0-9a-f]{6}$/.test(was) && was !== v && /^#[0-9a-f]{6}$/.test(v)) for (const [o, x] of Object.entries(colors)) if (o !== k && x.length === 9 && x.startsWith(was)) colors[o] = v + x.slice(7);
        }
        const t = CampaignTheme.normalizeTheme({ version: 1, ...(given.name ? { name: given.name } : {}), colors });
        if (!Object.keys(t.colors).length) { delete next.theme; themeOut = null; }
        else if (!have || JSON.stringify(t) !== JSON.stringify(have)) { if (fs.existsSync(themeFile)) themeOut = t; else next.theme = t; }
      } catch (e) { bad(e.message, "BAD_THEME"); }
    }
  }
  try { CampaignManifest.normalizeManifest(next); } catch (e) { bad(e.message); }
  // nothing changed: nothing is written (a campaign made by hand keeps its files as they are)
  if (JSON.stringify(next) !== JSON.stringify(raw)) { next.updatedAt = new Date().toISOString(); writeJson(path.join(dir, "campaign.json"), next); }
  if (themeOut === null) { try { fs.unlinkSync(themeFile); } catch (e) { if (e.code !== "ENOENT") throw e; } }
  else if (themeOut) writeJson(themeFile, themeOut);
  const home = path.join(dir, "00 Campaign Home.md");
  if (input.title !== undefined || input.description !== undefined) {
    let have = ""; try { have = fs.readFileSync(home, "utf8"); } catch {}
    // the home note is the DM's own text once it has been written to: only the note the Creator made is rewritten
    if (!have || have === "# " + short(raw.title, 120) + "\n\n" + short(raw.description, 500) + "\n") writeAtomic(home, "# " + next.title + "\n\n" + short(next.description, 500) + "\n");
  }
  return getSettings(dir, unwritten);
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
  const base = kind === "handout" ? fileName(name, "") : nameOn(inside(dir, ROLES[kind].folder), name, /\.md$/i); if (!base) bad("Give the picture a name.");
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
  const base = kind === "handout" ? fileName(name, "") : nameOn(inside(dir, ROLES[kind].folder), name, /\.md$/i); if (!base) bad("Say which picture.");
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
// A house rule is a handout in the group "House rules": the same file, the same showing to the players, listed apart.
const HANDOUT_DIR = "Handout Notes", HANDOUT_GROUP = "Handouts", RULE_GROUP = "House rules";
const handoutGroup = (raw, rel) => { const e = (record(raw) && Array.isArray(raw.extraNotes) ? raw.extraNotes : []).find(x => record(x) && x.path === rel); return e && typeof e.group === "string" ? e.group : HANDOUT_GROUP; };
function putHandout(dir, { name, text, houseRule }, unwritten) {
  const rule = houseRule === true, word = rule ? "house rule" : "handout";
  const base = fileName(name, ""); if (!base) bad("Give the " + word + " a name.");
  const body = String(text == null ? "" : text).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "");
  if (body.length > LIMITS.noteChars) bad("A " + word + " may be at most " + LIMITS.noteChars + " characters.", "TOO_LARGE", 413);
  const existing = listFiles(inside(dir, HANDOUT_DIR), /\.md$/i), same = existing.find(f => f.toLowerCase() === (base + ".md").toLowerCase());
  const raw = readManifestRaw(dir, unwritten), rel = HANDOUT_DIR + "/" + (same || base + ".md"); // the name as it is already spelled on the disk
  if (same && (handoutGroup(raw, rel) === RULE_GROUP) !== rule) bad("There is already a " + (rule ? "handout" : "house rule") + " called " + base + ".", "NAME_TAKEN", 409);
  if (!same && existing.length >= LIMITS.handouts) bad("There are already " + LIMITS.handouts + " handouts.", "TOO_MANY", 507);
  room(dir, body.length * 2);
  // front matter that opens the note to players once the DM shows it (campaign.json extraNotes with reveal "dm")
  // a note whose text is as it was shown is not written again (its own front matter and heading stay)
  const was = same ? listHandouts(dir).find(h => h.path === rel) : null;
  if (!was || was.text !== body.trim()) writeAtomic(inside(dir, ...rel.split("/")), "---\nvisibility: player-open\n---\n# " + base + "\n\n" + body.trim() + "\n");
  const list = Array.isArray(raw.extraNotes) ? raw.extraNotes.filter(e => record(e)) : [], entry = { path: rel, group: rule ? RULE_GROUP : HANDOUT_GROUP, audience: "players", reveal: "dm" };
  const at = list.findIndex(e => e.path === rel), before = JSON.stringify(raw.extraNotes);
  if (at >= 0) list[at] = { ...entry, ...list[at], group: entry.group }; else list.push(entry); // in its place in the list, with who it is for as it was
  raw.extraNotes = list; CampaignManifest.normalizeManifest(raw);
  if (JSON.stringify(raw.extraNotes) !== before) writeJson(path.join(dir, "campaign.json"), raw);
  return { name: base, path: rel };
}
function removeHandout(dir, name, unwritten) {
  const base = fileName(name, ""), rel = HANDOUT_DIR + "/" + base + ".md", file = inside(dir, ...rel.split("/"));
  if (!base || !fs.existsSync(file)) bad("There is no such handout.", "NOT_FOUND", 404);
  fs.unlinkSync(file);
  const raw = readManifestRaw(dir, unwritten);
  if (Array.isArray(raw.extraNotes)) { raw.extraNotes = raw.extraNotes.filter(e => !(record(e) && e.path === rel)); if (!raw.extraNotes.length) delete raw.extraNotes; writeJson(path.join(dir, "campaign.json"), raw); }
  return { removed: 1 };
}
// { name, path, text, houseRule }: text is what was typed, without the lines putHandout writes above it
function listHandouts(dir) {
  let raw = null; try { raw = readManifestRaw(dir); } catch {}
  return listFiles(path.join(dir, HANDOUT_DIR), /\.md$/i).map(f => {
    const rel = HANDOUT_DIR + "/" + f; let text = ""; try { text = fs.readFileSync(path.join(dir, HANDOUT_DIR, f), "utf8"); } catch {}
    return { name: f.replace(/\.md$/i, ""), path: rel, text: text.replace(/\r\n?/g, "\n").replace(/^---\n[\s\S]*?\n---\n/, "").replace(/^# [^\n]*\n+/, "").trim(), houseRule: handoutGroup(raw, rel) === RULE_GROUP };
  });
}

// ---------- monsters and NPCs ----------
const ABIL = ["str", "dex", "con", "int", "wis", "cha"];
const int = (v, lo, hi, what) => { const n = Number(v); if (!Number.isInteger(n) || n < lo || n > hi) bad(what + " must be a whole number from " + lo + " to " + hi + "."); return n; };
// An attack of the form. old: the attack of the same name the creature has already; what the form has no field for (a damage
// that scales by level, extra damage, a note, multiattack) is kept, and a damage left empty keeps the one it scales with.
function attackOf(a, i, old) {
  if (!record(a)) bad("Attack " + (i + 1) + " was not readable.");
  const name = short(a.name, 60); if (!name) bad("Attack " + (i + 1) + " needs a name.");
  const kind = a.kind === "ranged" ? "ranged" : "melee";
  const dmg = String(a.damage == null ? "" : a.damage).replace(/\s/g, "").toLowerCase();
  const scaled = !dmg && old && old.fixedDamage === undefined && old.damage !== undefined;
  if (!scaled && !DICE.test(dmg)) bad('The damage of "' + name + '" must be dice or a number, like 1d8+3.');
  const out = { ...(old || {}), name, kind };
  if (!scaled) out.fixedDamage = dmg;
  const type = short(a.damageType, 40); if (type) out.damageType = type; else delete out.damageType;
  if (kind === "melee") { delete out.range; out.reach = a.reach === undefined || a.reach === "" ? (old && Number.isInteger(old.reach) ? old.reach : 5) : int(a.reach, 1, 100, 'The reach of "' + name + '"'); }
  else { delete out.reach; out.range = a.range === undefined || a.range === "" ? (old && Number.isInteger(old.range) ? old.range : 60) : int(a.range, 1, 1000, 'The range of "' + name + '"'); }
  if (a.bonus !== undefined && a.bonus !== "") out.bonus = int(a.bonus, -10, 10, 'The attack bonus of "' + name + '"');
  return out;
}
// A profile whose numbers are the Creator's one stat line for every level; any other scales with the party's level and its
// numbers are kept as they are (they are changed in its file, engine/creature-profiles.js).
const oneLine = p => !p || !Array.isArray(p.statLines) || (p.statLines.length === 1 && record(p.statLines[0]) && p.statLines[0].levels === "1-20");
// A creature as the Creator form gives it:
//   { role: "monster" | "npc", name, type?, speed?, senses?, ac, hp, attackBonus?, saveDc?, abilities?: {str..cha}, description?,
//     attacks?: [{ name, kind, damage, damageType?, reach?, range?, bonus? }], powers?: [{ name, text }] }
// It becomes the creature's note, and a profile when it has an attack or a power, so its attack button rolls in the tabletop.
// The numbers are one stat line for every level (a creature of this kind does not scale).
// A creature that is there already is changed, not written anew (docs/campaign-creator.md, "Round trip"): its profile keeps
// every field the form has none for, its attacks and powers keep theirs (matched by name), a profile that scales by level keeps
// its stat lines (and refuses other numbers), its note keeps its own front matter, heading and text where the form left them as
// they were shown, and a file whose content does not change is not written at all.
function putCreature(dir, input) {
  if (!record(input)) bad("The creature was not an object.");
  const role = ROLES[input.role] ? input.role : null; if (!role) bad("A creature is a monster or an NPC.");
  const name = nameOn(inside(dir, ROLES[role].folder), input.name, /\.md$/i); if (!name) bad("Give the creature a name.");
  if (!/[a-z]/i.test(name)) bad("A creature's name needs at least one letter.");
  const folder = ROLES[role].folder, noteFile = inside(dir, folder, name + ".md"), profileFile = inside(dir, ...PROFILES.split("/"), name + ".json");
  let oldText = null; try { oldText = fs.readFileSync(noteFile, "utf8").replace(/\r\n?/g, "\n"); } catch {}
  let oldProfile = null; try { const v = JSON.parse(fs.readFileSync(profileFile, "utf8")); if (record(v)) oldProfile = v; } catch {}
  const shown = oldText !== null || oldProfile ? creatureOf(dir, role, name) : null, scales = !oneLine(oldProfile);
  if (shown && shown.statBlock) bad(name + " was made as a full stat block: change it there, so its numbers and its text stay the same.", "STAT_BLOCK", 409);
  const given = k => input[k] !== undefined && input[k] !== "" && input[k] !== null;
  let ac = null, hp = null, attackBonus = null, dc = null;
  if (scales) {
    for (const [k, what] of [["ac", "armor class"], ["hp", "hit points"], ["attackBonus", "attack bonus"], ["saveDc", "save DC"]])
      if (given(k) && Number(input[k]) !== shown[k]) bad(name + "'s " + what + " changes with the party's level (its profile has " + oldProfile.statLines.length + " stat lines): change it in " + PROFILES + "/" + name + ".json.", "SCALING_PROFILE", 409);
  } else {
    // a creature whose note gives no armor class or hit points may be saved without them, as it was
    ac = given("ac") || !(shown && shown.ac == null) ? int(input.ac, 1, 40, "Armor class") : null;
    hp = given("hp") || !(shown && shown.hp == null) ? int(input.hp, 1, 9999, "Hit points") : null;
    attackBonus = !given("attackBonus") ? 4 : int(input.attackBonus, -5, 30, "The attack bonus");
    dc = !given("saveDc") ? 12 : int(input.saveDc, 1, 40, "The save DC");
  }
  // a row left empty is passed over, so a message names an attack or a power by the row it was typed in
  const rows = (list, max, text) => (Array.isArray(list) ? list : []).slice(0, max).map((x, i) => [x, i]).filter(([x]) => !record(x) || short(x.name, 60) || String(x[text] ?? "").trim());
  const oldOf = (list, n) => (oldProfile && Array.isArray(oldProfile[list]) ? oldProfile[list] : []).find(x => record(x) && String(x.name).toLowerCase() === String(n).toLowerCase());
  const attacks = rows(input.attacks, LIMITS.attacks, "damage").map(([a, i]) => attackOf(a, i, record(a) ? oldOf("attacks", short(a.name, 60)) : null));
  const seen = new Set(); for (const a of attacks) { const k = a.name.toLowerCase(); if (seen.has(k)) bad('Two attacks are called "' + a.name + '".'); seen.add(k); }
  const powers = rows(input.powers, LIMITS.powers, "text").map(([p, i]) => {
    const pn = record(p) ? short(p.name, 60) : ""; if (!pn) bad("Power " + (i + 1) + " needs a name.");
    const old = oldOf("powers", pn), text = short(p.text, Math.max(600, old && typeof old.text === "string" ? old.text.length : 0));
    const out = old ? { ...old, name: pn } : { name: pn, level: 1, kind: "action" };
    if (text) out.text = text; else delete out.text;
    return out;
  });
  const profile = oldProfile ? { ...oldProfile } : { version: 1, name, note: folder + "/" + name + ".md" };
  const type = short(input.type, 120), speed = short(input.speed, 120), senses = short(input.senses, 160);
  for (const [k, v] of [["type", type], ["speed", speed], ["senses", senses]]) if (v) profile[k] = v; else delete profile[k];
  if (record(input.abilities) && ABIL.some(k => input.abilities[k] !== undefined && input.abilities[k] !== "")) profile.abilities = Object.fromEntries(ABIL.map(k => [k, int(input.abilities[k] === undefined || input.abilities[k] === "" ? 10 : input.abilities[k], 1, 30, "The " + k.toUpperCase() + " score")]));
  else delete profile.abilities;
  profile.attacks = attacks; if (powers.length) profile.powers = powers; else delete profile.powers;
  if (!scales) {
    const was = oldProfile && record(oldProfile.statLines[0]) ? oldProfile.statLines[0] : { pb: 2, attacksPerAction: 1 };
    profile.statLines = [{ ...was, levels: "1-20", pb: Number.isInteger(was.pb) ? was.pb : 2, hp: hp ?? 1, ac: ac ?? 10, attack: attackBonus, dc, attacksPerAction: Number.isInteger(was.attacksPerAction) ? was.attacksPerAction : 1 }];
  }
  const keepProfile = attacks.length || powers.length || scales;
  if (keepProfile) {
    const checked = CreatureProfiles.check(profile, m => { throw new CreatorError(m.replace(/ was left out:/, " cannot be used:"), "BAD_PROFILE"); });
    if (!checked) bad("The creature's statistics could not be used.", "BAD_PROFILE");
  }
  const existing = new Set([...listFiles(inside(dir, "Monsters"), /\.md$/i).map(f => "m:" + f.toLowerCase()), ...listFiles(inside(dir, "NPCs"), /\.md$/i).map(f => "n:" + f.toLowerCase())]);
  const mine = (role === "monster" ? "m:" : "n:") + (name + ".md").toLowerCase(), other = (role === "monster" ? "n:" : "m:") + (name + ".md").toLowerCase();
  if (existing.has(other)) bad("There is already " + (role === "monster" ? "an NPC" : "a monster") + " called " + name + ".", "NAME_TAKEN", 409);
  if (!existing.has(mine) && listCreatures(dir).length >= LIMITS.creatures) bad("There are already " + LIMITS.creatures + " creatures.", "TOO_MANY", 507);
  room(dir, 30000);
  const descLimit = Math.max(LIMITS.noteChars, shown ? shown.description.length : 0);
  // the note's text is Markdown the notes view escapes, so "<" and ">" (a quotation) are kept; only control characters go
  const desc = String(input.description == null ? "" : input.description).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, descLimit);
  const head = () => headLines({ type, speed, senses, attacks, powers });
  let note;
  if (oldText === null) {
    const lines = ["---", "type: " + JSON.stringify(ROLES[role].type), ...(ac != null ? ["ac: " + ac] : []), ...(hp != null ? ["hp: " + hp] : []), "---", "# " + name, "", ...head()];
    if (desc) lines.push("", desc);
    note = lines.join("\n").replace(/\n{3,}/g, "\n\n") + "\n";
  } else {
    // the note there: its front matter keeps every line but those the form changed, its body is rewritten only when the form changed it
    const fm = oldText.match(/^---\n([\s\S]*?)\n---\n/), body = oldText.slice(fm ? fm[0].length : 0);
    let front = fm ? fm[1].split("\n") : [];
    const setLine = (k, v) => { const i = front.findIndex(l => new RegExp("^" + k + ":").test(l)); if (v === null) { if (i >= 0) front.splice(i, 1); } else if (i >= 0) front[i] = k + ": " + v; else front.push(k + ": " + v); };
    const typeNow = (front.find(l => /^type:/.test(l)) || "").replace(/^type:\s*/, "").replace(/^"|"$/g, "");
    if (!(role === "monster" ? /^(monster|villain)$/ : /^npc$/).test(typeNow)) setLine("type", JSON.stringify(ROLES[role].type));
    const facts = noteFacts(oldText);
    if (!scales) for (const [k, v] of [["ac", ac], ["hp", hp]]) if (v !== facts[k] && (facts[k] != null || v !== shown[k])) setLine(k, v === null ? null : v);
    const parts = noteHead(body), style = parts.head.length > 0; // the note the Creator made: a facts line or attack lines under the heading
    const sameHead = !style || JSON.stringify(parts.head) === JSON.stringify(head().filter(l => l !== ""));
    let newBody = body;
    if (desc !== facts.description || !sameHead) {
      const lines = [parts.heading || "# " + name, "", ...(style ? head() : [])]; if (desc) lines.push("", desc);
      newBody = lines.join("\n").replace(/\n{3,}/g, "\n\n") + "\n";
    }
    note = (fm || front.length ? "---\n" + front.join("\n") + "\n---\n" : "") + newBody;
  }
  if (note !== oldText) writeAtomic(noteFile, note);
  // a creature with nothing to roll has no profile (and loses an old one); a profile that does not change is not written
  if (keepProfile) { if (JSON.stringify(profile) !== JSON.stringify(oldProfile)) writeJson(profileFile, profile); }
  else { try { fs.unlinkSync(profileFile); } catch (e) { if (e.code !== "ENOENT") throw e; } }
  return creatureOf(dir, role, name);
}
// what a creature's note says under its heading: a line of facts, then its attacks and powers
function headLines({ type, speed, senses, attacks, powers }) {
  const out = [], facts = [type, speed && "Speed " + speed, senses && "Senses " + senses].filter(Boolean); if (facts.length) out.push("*" + facts.join(". ") + "*", "");
  for (const a of attacks) out.push("- **" + a.name + "** (" + a.kind + "): " + (a.fixedDamage !== undefined ? a.fixedDamage : "scales") + (a.damageType ? " " + a.damageType : "") + ".");
  for (const p of powers) out.push("- **" + p.name + ".** " + (p.text || ""));
  return out;
}
// Monsters as whole stat blocks, one from the builder or many from a file:
//   { monsters: [{ role?: "monster" | "npc", data, description? }], replace?: true }
// data has the fields of engine/monster-statblock.js; description is the DM's own text, kept under "## Notes" in the creature's
// note. Every monster is checked before the first file is written, so a refused list writes nothing. A creature of the same name is
// replaced only with replace, and never one whose profile holds what a stat block has no place for (levels, forms, pools).
const NOTES = "## Notes";
function putMonsters(dir, input) {
  const list = record(input) && Array.isArray(input.monsters) ? input.monsters : null;
  if (!list || !list.length) bad("There is no monster to save.");
  if (list.length > LIMITS.creatures) bad("A campaign holds up to " + LIMITS.creatures + " creatures.", "TOO_MANY", 507);
  const ready = [], names = new Set(), taken = [], count = new Set();
  for (const role of Object.keys(ROLES)) for (const f of listFiles(inside(dir, ROLES[role].folder), /\.md$/i)) count.add(role + "/" + f.replace(/\.md$/i, "").toLowerCase());
  for (const m of list) {
    const role = record(m) && m.role === "npc" ? "npc" : "monster", { data, findings } = MonsterStatblock.check(record(m) ? m.data : null);
    const label = record(m) && record(m.data) && short(m.data.name, 60) || "A monster";
    if (!data) { const f = findings.find(x => x.severity === "error"); bad(label + ": " + f.message + (f.path ? " (" + f.path + ")" : ""), "BAD_MONSTER"); }
    const folder = inside(dir, ROLES[role].folder), name = nameOn(folder, data.name.replace(/\//g, "-"), /\.md$/i); // "Succubus/Incubus": a file name has no slash
    if (!name || !/[a-z]/i.test(name)) bad(label + ": its name needs at least one letter from a to z.", "BAD_MONSTER");
    if (names.has(name.toLowerCase())) bad('Two of these monsters are called "' + name + '".', "BAD_MONSTER"); names.add(name.toLowerCase());
    if (count.has((role === "monster" ? "npc" : "monster") + "/" + name.toLowerCase())) bad("There is already " + (role === "monster" ? "an NPC" : "a monster") + " called " + name + ".", "NAME_TAKEN", 409);
    const profileFile = inside(dir, ...PROFILES.split("/"), name + ".json"); let old = null; try { const v = JSON.parse(fs.readFileSync(profileFile, "utf8")); if (record(v)) old = v; } catch {}
    const there = count.has(role + "/" + name.toLowerCase()); if (there || old) taken.push(name);
    if (old && !old.statBlock && data.form !== "levels" && (!oneLine(old) || ["forms", "pools", "spellcasting"].some(k => old[k] !== undefined))) bad(name + "'s profile has levels, forms or pools that a stat block cannot hold: change it in " + PROFILES + "/" + name + ".json.", "SCALING_PROFILE", 409);
    data.name = name;
    const whole = data.form === "levels" ? ownPaths(dir, data.profile) : MonsterStatblock.compile(data).profile;
    const full = { version: 1, ...whole, name, note: ROLES[role].folder + "/" + name + ".md", ...(old ? Object.fromEntries(["token", "tokenNames"].filter(k => old[k] !== undefined).map(k => [k, old[k]])) : {}), ...(data.form ? {} : { statBlock: data }) };
    if (!CreatureProfiles.check(full, m => { throw new CreatorError(m.replace(/ was left out:/, " cannot be used:"), "BAD_PROFILE"); })) bad(name + "'s statistics could not be used.", "BAD_PROFILE");
    count.add(role + "/" + name.toLowerCase());
    ready.push({ role, name, data, full, profileFile, description: record(m) ? m.description : undefined });
  }
  if (taken.length && input.replace !== true) bad((taken.length === 1 ? taken[0] + " is" : taken.slice(0, 8).join(", ") + (taken.length > 8 ? " and " + (taken.length - 8) + " more are" : " are")) + " in this campaign already. Choose to replace, or change the name.", "NAME_TAKEN", 409);
  if (count.size > LIMITS.creatures) bad("The campaign would have more than " + LIMITS.creatures + " creatures.", "TOO_MANY", 507);
  for (const r of ready) r.note = statBlockNote(dir, r);
  room(dir, ready.reduce((n, r) => n + Buffer.byteLength(r.note) + 2 * JSON.stringify(r.full).length, 0));
  if (input.check === true) return ready.map(r => ({ role: r.role, name: r.name })); // only asked whether it would do
  for (const r of ready) { writeAtomic(inside(dir, ROLES[r.role].folder, r.name + ".md"), r.note); writeJson(r.profileFile, r.full); }
  return ready.map(r => creatureOf(dir, r.role, r.name));
}
// The note of a stat block: its front matter (the lines a note there has already stay), the stat block, then the DM's own text.
// a profile from a file names files of the campaign it came from: only those that are here too are kept
function ownPaths(dir, profile) {
  const out = { ...profile };
  for (const k of ["token", "powersNote"]) if (out[k] !== undefined) { let here = false; try { here = fs.statSync(inside(dir, ...String(out[k]).split("/"))).isFile(); } catch {} if (!here) delete out[k]; }
  return out;
}
function statBlockNote(dir, { role, name, data, full, description }) {
  let old = ""; try { old = fs.readFileSync(path.join(dir, ROLES[role].folder, name + ".md"), "utf8").replace(/\r\n?/g, "\n"); } catch {}
  const fm = old.match(/^---\n([\s\S]*?)\n---\n/), front = (fm ? fm[1].split("\n") : []).filter(l => !/^(type|ac|hp):/.test(l));
  const levels = data.form === "levels", line = levels && oneLine(full) ? full.statLines[0] : data;
  const own = description === undefined ? (!old ? "" : levels ? creatureOf(dir, role, name).description : ownText(old)) : String(description).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, LIMITS.noteChars);
  return ["---", "type: " + JSON.stringify(ROLES[role].type), ...(line.ac === undefined || typeof line.hp !== "number" ? [] : ["ac: " + line.ac, "hp: " + line.hp]), ...front, "---", "# " + name, "",
    ...(levels ? headLines({ type: short(full.type, 120), speed: short(full.speed, 120), senses: short(full.senses, 160), attacks: full.attacks, powers: (full.powers || []).map(p => ({ name: p.name, text: short(p.text, 600) })) }) : [MonsterStatblock.markdown(data)]),
    ...(own ? ["", ...(levels ? [] : [NOTES, ""]), own] : [])].join("\n") + "\n";
}
// The DM's own text in a creature's note: what is under "## Notes", or, in a note no stat block wrote, everything below its head.
function ownText(text) {
  const at = text.indexOf("\n" + NOTES + "\n"); return at >= 0 ? text.slice(at + NOTES.length + 2).trim() : /^\| STR \| DEX \|/m.test(text) ? "" : noteFacts(text).description;
}
// The top of a note's body as putCreature writes it: { heading: "# Name" or "", head: the facts line and the attack and power lines }.
function noteHead(body) {
  const lines = body.split("\n"), out = { heading: "", head: [] }; let i = 0;
  const blank = () => { while (i < lines.length && !lines[i].trim()) i++; };
  blank(); if (/^# /.test(lines[i] || "")) out.heading = lines[i++]; blank();
  if (/^\*[^*].*\*$/.test(lines[i] || "")) { out.head.push(lines[i++]); blank(); }
  while (/^- \*\*/.test(lines[i] || "")) out.head.push(lines[i++]);
  return out;
}
// What putCreature wrote above and into a creature's note, read back for the form: the numbers of a creature without a profile and the DM's own text.
function noteFacts(text) {
  const front = text.match(/^---\n([\s\S]*?)\n---\n/), nr = k => { const m = front && front[1].match(new RegExp("^" + k + ":\\s*\"?(\\d{1,4})\"?\\s*$", "m")); return m ? Number(m[1]) : null; };
  const lines = text.slice(front ? front[0].length : 0).split("\n"), out = { ac: nr("ac"), hp: nr("hp"), type: "", speed: "", senses: "" };
  const blank = () => { while (lines.length && !lines[0].trim()) lines.shift(); };
  blank(); if (/^# /.test(lines[0] || "")) lines.shift(); blank();
  if (/^\*[^*].*\*$/.test(lines[0] || "")) { for (const part of lines.shift().slice(1, -1).split(". ")) { if (part.startsWith("Speed ")) out.speed = part.slice(6); else if (part.startsWith("Senses ")) out.senses = part.slice(7); else out.type = out.type ? out.type + ". " + part : part; } blank(); }
  while (/^- \*\*/.test(lines[0] || "")) lines.shift();
  return { ...out, description: lines.join("\n").trim() };
}
// a profile's attacks or powers as the Creator lists them: a campaign may come from anywhere, so what is not a list of records is
// passed over here; the check of the profile itself (validatePack) says what is wrong with it
const listOf = v => (Array.isArray(v) ? v : []).filter(record);
function creatureOf(dir, role, name) {
  const folder = ROLES[role].folder;
  let profile = null; try { profile = JSON.parse(fs.readFileSync(path.join(dir, ...PROFILES.split("/"), name + ".json"), "utf8")); } catch {}
  const line = oneLine(profile) && profile && profile.statLines && profile.statLines[0] || {}; // a profile that scales has no one set of numbers
  let text = ""; try { text = fs.readFileSync(path.join(dir, folder, name + ".md"), "utf8").replace(/\r\n?/g, "\n"); } catch {}
  const note = noteFacts(text);
  // a stat block kept in the profile: checked again, because a campaign may come from anywhere
  const statBlock = profile && profile.statBlock ? MonsterStatblock.check(profile.statBlock).data : null;
  if (statBlock) note.description = ownText(text);
  const pic = listFiles(path.join(dir, folder, "images"), PICTURE).find(f => f.replace(PICTURE, "").toLowerCase() === (name + " token").toLowerCase());
  return { role, name, path: folder + "/" + name + ".md", ac: line.ac ?? note.ac, hp: line.hp ?? note.hp, description: note.description, attacks: profile ? listOf(profile.attacks).map(a => ({ name: a.name, kind: a.kind, damage: a.fixedDamage, damageType: a.damageType || "", reach: a.reach, range: a.range, bonus: a.bonus })) : [],
    powers: profile ? listOf(profile.powers).map(p => ({ name: p.name, text: p.text || "" })) : [], type: profile && profile.type || note.type, speed: profile && profile.speed || note.speed, senses: profile && profile.senses || note.senses, abilities: profile && profile.abilities || null,
    attackBonus: line.attack ?? null, saveDc: line.dc ?? null, profile: !!profile, scales: !oneLine(profile), ...(statBlock ? { statBlock } : {}), token: pic ? "/content/" + encodeURI(folder + "/images/" + pic) : null };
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
// The note and the profile go. The token picture stays while a token still uses it: one of the campaign's starting tokens
// (content/game-start.json) or one of usedByTokens, the picture addresses of the running game's tokens.
function removeCreature(dir, { role, name }, usedByTokens = []) {
  if (!ROLES[role]) bad("A creature is a monster or an NPC.");
  const base = nameOn(inside(dir, ROLES[role].folder), name, /\.md$/i), note = inside(dir, ROLES[role].folder, base + ".md");
  if (!base || !fs.existsSync(note)) bad("There is no such creature.", "NOT_FOUND", 404);
  fs.unlinkSync(note);
  try { fs.unlinkSync(inside(dir, ...PROFILES.split("/"), base + ".json")); } catch (e) { if (e.code !== "ENOENT") throw e; }
  const images = inside(dir, ROLES[role].folder, "images");
  let start = null; try { start = JSON.parse(fs.readFileSync(path.join(dir, "content", "game-start.json"), "utf8")); } catch {}
  const plain = u => { try { return decodeURIComponent(u); } catch { return u; } };
  const used = new Set([...usedByTokens, ...(start && Array.isArray(start.tokens) ? start.tokens : []).map(t => t && t.url)].filter(u => typeof u === "string").map(plain));
  for (const f of listFiles(images, PICTURE)) if (f.replace(PICTURE, "").toLowerCase() === (base + " token").toLowerCase() && !used.has("/content/" + ROLES[role].folder + "/images/" + f)) fs.unlinkSync(path.join(images, f));
  return { removed: 1 };
}

// ---------- area events (content/area-events.json) ----------
// The Creator edits areas and events with their title, trigger, read-aloud, play text, how a fight is won (victory), reward and
// one check at most; the rest of the format is kept as it is when an event is edited.
const EVENTS_FILE = "content/area-events.json";
const slugOf = (v, fb) => String(v || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || fb;
function readEvents(dir) {
  try { const raw = JSON.parse(fs.readFileSync(path.join(dir, ...EVENTS_FILE.split("/")), "utf8")); if (record(raw) && raw.version === 1 && Array.isArray(raw.areas)) return raw; } catch {}
  return { version: 1, areas: [] };
}
function listEvents(dir) { const f = readEvents(dir); return f.areas.map(a => ({ id: a.id, title: a.title, summary: a.summary || "", events: (a.events || []).map(e => ({ id: e.id, title: e.title, trigger: e.trigger || "", readAloud: e.readAloud || "", play: e.play || "", victory: e.victory || "", reward: e.reward || "", goal: e.type === GOAL })) })); }
// was: the text there already, which may be longer than the form's limit (a campaign written by hand) and is not cut short
const eventText = (v, was) => String(v ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, Math.max(LIMITS.textChars, typeof was === "string" ? was.length : 0));
// Writes the events file once the Events panel's own reader takes every part of it.
function writeEvents(dir, file, what) {
  if (JSON.stringify(file) === JSON.stringify(readEvents(dir))) return; // nothing changed: the file stays as it is written
  const warnings = [], loaded = AreaEvents.normalize(file, m => warnings.push(m)), raw = JSON.stringify(file, null, 2) + "\n";
  if (Buffer.byteLength(raw) > AreaEvents.MAX_BYTES) warnings.push("the events file would be larger than " + AreaEvents.MAX_BYTES + " bytes");
  if (warnings.length || !loaded) bad("The " + what + " could not be used: " + (warnings[0] || "it was empty").replace(/\.$/, "") + ".", "BAD_EVENT");
  room(dir, 20000);
  writeAtomic(inside(dir, ...EVENTS_FILE.split("/")), raw);
}
// An event id no area of the file uses yet.
function freeEventId(file, id) { const used = new Set(file.areas.flatMap(a => (a.events || []).map(e => e.id))); let n = id; for (let i = 2; used.has(n); i++) n = id.slice(0, 56) + "-" + i; return n; }
function putEvent(dir, input) {
  if (!record(input)) bad("The event was not an object.");
  const areaTitle = short(input.area, 120), title = short(input.title, 120);
  if (!areaTitle) bad("Name the area the event happens in."); if (!title) bad("Give the event a title.");
  const file = readEvents(dir), areaId = slugOf(areaTitle, "area");
  // the area of that id, or of that title (a campaign written by hand may give its areas other ids)
  let area = file.areas.find(a => a.id === areaId) || file.areas.find(a => String(a.title || "").trim().toLowerCase() === areaTitle.toLowerCase());
  if (!area) { if (file.areas.length >= LIMITS.areas) bad("There are already " + LIMITS.areas + " areas.", "TOO_MANY", 507); area = { id: areaId, title: areaTitle, events: [] }; file.areas.push(area); }
  if (input.summary !== undefined) area.summary = short(input.summary, 600);
  area.events = Array.isArray(area.events) ? area.events : [];
  const id = input.id && area.events.some(e => e.id === input.id) ? input.id : slugOf(title, "event");
  let event = area.events.find(e => e.id === id);
  if (!event) {
    if (area.events.length >= LIMITS.areaEvents) bad("This area has " + LIMITS.areaEvents + " events already.", "TOO_MANY", 507);
    event = { id: freeEventId(file, id), title }; area.events.push(event);
  }
  event.title = title;
  for (const k of ["trigger", "readAloud", "play", "victory", "reward"]) if (input[k] !== undefined) { const v = eventText(input[k], event[k]); if (v) event[k] = v; else delete event[k]; }
  if (input.check !== undefined) {
    if (input.check === null) delete event.checks;
    else {
      const c = input.check, ability = ABIL.includes(c && c.ability) ? c.ability : null, dc = c && (["easy", "medium", "hard"].includes(c.dc) ? c.dc : Number(c.dc));
      if (!record(c) || !short(c.label, 90) || !ability || !(["easy", "medium", "hard"].includes(dc) || (Number.isInteger(dc) && dc >= 1 && dc <= 30))) bad("A check needs a label, an ability and a DC (easy, medium, hard or a number).");
      event.checks = [{ label: short(c.label, 90), kind: c.kind === "save" ? "save" : "check", ability, skills: [], dc, trigger: short(c.trigger, 400) || "When the heroes try it.", success: short(c.success, 400) || "It works.", failure: short(c.failure, 400) || "It does not." }];
    }
  }
  writeEvents(dir, file, "event");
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

// ---------- goals ----------
// What the campaign asks of the heroes, by chapter. A goal is an area event, so no new format is needed and the DM's Events panel
// already does the rest: each chapter is an area ("Goals: <chapter>") whose list counts what is not resolved yet, the goal is
// marked resolved or deferred there (kept in the saved game), and what the players are told reaches their chat when the DM sends
// the read-aloud. Until then nothing of a goal leaves the DM's screen.
//   { id?, chapter?, title, required?, opens?, tell?, play?, reward? }: opens = when it starts (trigger), tell = what the players
//   are told (readAloud), play = how it is reached, for the DM. id: the goal to change; its other fields are kept.
const GOAL = "Goal", GOAL_AREA = "Goals: ", GOAL_CHAPTER = "Main story";
//   opensWhen, doneWhen: the conditions for opening and resolving by itself (engine/goal-rules.js), as a list or as the lines the
//   Goals tab shows ("map: Cottage", "goal: <title>", "event: <title>", "defeated: Goblin Scout on Cottage", "item: Silver Key");
//   an empty text or list takes them away. listGoals gives them as those lines, goals and events by their titles.
function listGoals(dir) {
  const file = readEvents(dir), titleOf = id => { for (const a of file.areas) for (const e of a.events || []) if (e.id === id) return e.title; return ""; };
  const lines = v => { const list = GoalRules.conditionsOf(v); return list ? GoalRules.toLines(list, titleOf) : ""; };
  return file.areas.flatMap(a => (a.events || []).filter(e => e.type === GOAL).map(e => ({ id: e.id, area: a.id, chapter: e.chapters || "", title: e.title, required: e.required === true, opens: e.trigger || "", tell: e.readAloud || "", play: e.play || "", reward: e.reward || "",
    opensWhen: lines(e.opensWhen), doneWhen: lines(e.doneWhen) })));
}
// A goal's or an event's id from its title or its id (the first of the same title), or null.
function eventLookup(file, goalsOnly) {
  const all = file.areas.flatMap(a => a.events || []).filter(e => !goalsOnly || e.type === GOAL);
  return v => { const t = String(v).trim().toLowerCase(), hit = all.find(e => e.id === t) || all.find(e => String(e.title).trim().toLowerCase() === t); return hit ? hit.id : null; };
}
function putGoal(dir, input) {
  if (!record(input)) bad("The goal was not an object.");
  const title = short(input.title, 200), chapter = short(input.chapter, 200).replace(/\s+/g, " ") || GOAL_CHAPTER;
  if (!title) bad("Give the goal a title."); if (title.length > 90) bad("A goal's title may be at most 90 characters."); if (chapter.length > 60) bad("A chapter's name may be at most 60 characters.");
  if (input.required !== undefined && typeof input.required !== "boolean") bad("A goal is required or it is not.");
  const file = readEvents(dir), areaTitle = GOAL_AREA + chapter, areaId = slugOf(areaTitle, "goals");
  const from = input.id === undefined ? null : file.areas.find(a => (a.events || []).some(e => e.id === input.id && e.type === GOAL));
  if (input.id !== undefined && !from) bad("There is no such goal.", "NOT_FOUND", 404);
  // a chapter of the same letters is the same chapter; one whose name only looks alike as an id ("Part 1!") joins it too
  let area = file.areas.find(a => a.id === areaId);
  if (!area) { if (file.areas.length >= LIMITS.areas) bad("There are already " + LIMITS.areas + " areas.", "TOO_MANY", 507); area = { id: areaId, title: areaTitle, events: [] }; file.areas.push(area); }
  area.events = Array.isArray(area.events) ? area.events : [];
  let goal = from ? from.events.find(e => e.id === input.id) : null;
  if (from !== area) {
    if (area.events.length >= LIMITS.areaEvents) bad("This chapter has " + LIMITS.areaEvents + " goals already.", "TOO_MANY", 507);
    if (goal) { from.events = from.events.filter(e => e !== goal); if (!from.events.length) file.areas = file.areas.filter(a => a !== from); }
    else goal = { id: freeEventId(file, slugOf(title, "goal")), title };
    area.events.push(goal);
  }
  Object.assign(goal, { title, type: GOAL, chapters: area.title.startsWith(GOAL_AREA) ? area.title.slice(GOAL_AREA.length) : chapter, frequency: "Once" });
  if (input.required !== undefined || goal.required === undefined) goal.required = input.required === true;
  for (const [from2, to] of [["opens", "trigger"], ["tell", "readAloud"], ["play", "play"], ["reward", "reward"]]) if (input[from2] !== undefined) { const v = eventText(input[from2], goal[to]); if (v) goal[to] = v; else delete goal[to]; }
  const lookup = { goal: eventLookup(file, true), event: eventLookup(file, false) };
  for (const [k, words] of [["opensWhen", "When it opens by itself"], ["doneWhen", "When it is done by itself"]]) {
    if (input[k] === undefined) continue;
    let list;
    if (Array.isArray(input[k])) { list = GoalRules.conditionsOf(input[k], why => bad(words + ": the list " + why + ".", "BAD_GOAL")); }
    else { try { list = GoalRules.parseLines(input[k], lookup); } catch (e) { bad(words + ": " + e.message + ".", "BAD_GOAL"); } }
    if (list && list.some(c => c.kind === "goal" && c.goal === goal.id)) bad(words + ": a goal cannot wait on itself.", "BAD_GOAL");
    if (list && list.length) goal[k] = list; else delete goal[k];
  }
  const ring = GoalRules.cycle({ areas: file.areas });
  if (ring.length) bad("These goals would wait on each other, so none of them could open or resolve by itself: " + ring.map(id => (file.areas.flatMap(a => a.events || []).find(e => e.id === id) || { title: id }).title).join(", ") + ".", "GOAL_CYCLE", 409);
  writeEvents(dir, file, "goal");
  return listGoals(dir);
}

// ---------- rules options (content/rules-catalog.json) ----------
// The campaign's own entries in the rules catalog: what a hero can be built and equipped with, with the numbers the sheet counts.
// The form below is what the Creator edits; a field of an entry that is not in it (a pack made by hand) is kept when the entry is
// changed. Races, subclasses (a "class" entry with subclassOf) and backgrounds have forms of their own fields: lists typed with
// commas, the six ability bonuses, and a subclass's features by level ("3: Shadow Step", one a line). What a field may hold is
// decided by engine/rules-catalog.js, which checks the whole file before it is written; the skills a race or background gives
// are the rules' own skill names, so the hero builder can use them.
const RULES_FILE = "content/rules-catalog.json";
const nr = (key, label) => ({ key, label, type: "number" }), txt = (key, label) => ({ key, label, type: "text" }), flag = (key, label) => ({ key, label, type: "flag" }), pick = (key, label, ...options) => ({ key, label, type: "pick", options });
const list = (key, label, most) => ({ key, label, type: "list", most }), abilities = (key, label) => ({ key, label, type: "abilities" }), levels = (key, label) => ({ key, label, type: "levels" });
const SKILL_NAMES = Object.freeze(["Acrobatics", "Animal Handling", "Arcana", "Athletics", "Deception", "History", "Insight", "Intimidation", "Investigation", "Medicine", "Nature", "Perception", "Performance", "Persuasion", "Religion", "Sleight of Hand", "Stealth", "Survival"]);
const CLASS_IDS = Object.freeze(["barbarian", "bard", "cleric", "druid", "fighter", "monk", "paladin", "ranger", "rogue", "sorcerer", "warlock", "wizard"]);
const BONUSES = [nr("acBonus", "Bonus to armor class"), nr("attackBonus", "Bonus to attacks"), nr("damageBonus", "Bonus to damage"), nr("saveBonus", "Bonus to saves")];
const RULE_FORM = Object.freeze([
  { kind: "magic-item", fields: [{ ...pick("rarity", "Rarity", "common", "uncommon", "rare", "very rare", "legendary", "artifact"), list: true }, flag("attunement", "Needs attunement"), ...BONUSES] },
  { kind: "item", fields: BONUSES },
  { kind: "weapon", fields: [pick("category", "Category", "simple", "martial"), pick("weaponKind", "Melee or ranged", "melee", "ranged"), txt("damage", "Damage (1d8)"), txt("damageType", "Damage type"), nr("attackBonus", "Bonus to attacks"), nr("damageBonus", "Bonus to damage")] },
  { kind: "armor", fields: [pick("category", "Category", "light", "medium", "heavy", "shield"), nr("baseAc", "Armor class"), pick("dex", "Dexterity counts", "full", "max2", "none"), nr("acBonus", "Bonus to armor class")] },
  { kind: "spell", fields: [nr("level", "Level (0 is a cantrip)"), txt("school", "School"), txt("castingTime", "Casting time"), txt("range", "Range"), txt("duration", "Duration"), flag("concentration", "Concentration"), flag("ritual", "Ritual")] },
  { kind: "feat", fields: [txt("prerequisite", "Prerequisite"), nr("acBonus", "Bonus to armor class"), nr("saveBonus", "Bonus to saves"), nr("initiativeBonus", "Bonus to initiative"), nr("speedBonus", "Bonus to speed (ft.)"), nr("hpPerLevel", "Hit points a level")] },
  { kind: "race", fields: [pick("size", "Size", "small", "medium", "large"), nr("speed", "Speed (ft.)"), nr("darkvision", "Darkvision (ft.)"), abilities("abilityBonus", "Ability score bonuses"),
    list("languages", "Languages", 8), { ...list("skills", "Skills it is proficient in", 6), skills: true }, list("tools", "Tools", 6), list("weapons", "Weapons it is trained with", 12),
    list("resistances", "Damage resistances", 10), list("traits", "Traits", 12), nr("hpPerLevel", "Extra hit points a level")] },
  { kind: "class", label: "Subclass", fields: [{ ...pick("subclassOf", "Subclass of the class", ...CLASS_IDS), required: true }, levels("featuresByLevel", "Features by class level (one a line: 3: Shadow Step)")] },
  { kind: "background", fields: [{ ...list("skills", "Two skills", 2), skills: true, exactly: 2 }, list("tools", "Tools", 2), nr("toolChoices", "Tools of the hero's choice"), nr("languageChoices", "Languages of the hero's choice"), txt("feature", "Its feature")] },
  { kind: "ability", fields: [] },
].map(r => Object.freeze({ ...r, label: r.label || RulesCatalog.LABELS[r.kind] })));
let srdFiles = null;
const srdCatalog = () => { // the free rules a campaign's entries may refer to, read once
  if (!srdFiles) { srdFiles = {}; for (const f of ["weapons", "armor", "gear", "tools", "packs", "mounts-vehicles", "magic-items", "spells", "feats", "conditions"]) srdFiles[f] = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "catalogs", "srd-5.1", f + ".json"), "utf8")); }
  return srdFiles;
};
// The file as it is: { version: 1, entries: [] } when there is none. Throws with words for a person when it cannot be used as it is.
function readRules(dir) { const h = holds(dir); return h ? h.rules || (h.rules = rulesFile(dir)) : rulesFile(dir); }
function rulesFile(dir) {
  const file = path.join(dir, ...RULES_FILE.split("/")); let raw;
  try { if (fs.statSync(file).size > LIMITS.rulesBytes) throw new Error("it is larger than " + LIMITS.rulesBytes / 1e6 + " MB"); raw = fs.readFileSync(file, "utf8"); } catch (e) { if (e.code === "ENOENT") return { version: 1, entries: [] }; throw e; }
  if (!raw.trim()) return { version: 1, entries: [] };
  const v = JSON.parse(raw); checkRules(v); return v;
}
function checkRules(v) {
  if (Buffer.byteLength(JSON.stringify(v)) > LIMITS.rulesBytes) throw new Error("it is larger than " + LIMITS.rulesBytes / 1e6 + " MB");
  const { warnings } = RulesCatalog.createRulesCatalog({ srd: srdCatalog(), campaign: v });
  if (warnings.length) throw new Error(warnings[0].replace(/^Campaign rules catalog rejected: /, ""));
}
const ruleKey = e => e.kind + ":" + e.id;
// { entries, problem }: the options as the form shows them; problem says why the file cannot be used (then the form changes nothing)
function listRules(dir) {
  const whole = readHomebrew(dir), more = whole.entries.map(({ kind, id, name, dmOnly }) => ({ kind, id, name, ...(dmOnly ? { dmOnly } : {}), key: Homebrew.keyOf({ kind, id }), label: HomebrewFields.called(kind), editable: false }));
  const problem = whole.problems.length ? HOMEBREW_FILE + ": " + whole.problems[0] + (whole.problems.length > 1 ? ` (and ${whole.problems.length - 1} more)` : "") : "";
  try { return { entries: [...readRules(dir).entries.map(e => ({ ...e, key: ruleKey(e), editable: RULE_FORM.some(r => r.kind === e.kind) })), ...more], problem }; }
  catch (e) { return { entries: more, problem: "content/rules-catalog.json cannot be used: " + e.message }; }
}
// Many of these at once (campaign-send.js): work() puts them in, and what the two files hold is read, checked and written once instead of for each.
// When something in it is refused, work() runs again one by one, so the refusal names the thing. Then nothing is held back.
let held = null;
const holds = dir => held && held.dir === dir ? held : null;
function together(dir, work) {
  held = { dir, things: [] }; let all = null;
  try { work(); all = held; } catch {} finally { held = null; }
  try {
    if (!all) throw 0;
    if (all.brewed) { usefulHomebrew(all.homebrew.entries, { credit: all.homebrew.credit, things: all.things }, ""); writeHomebrew(dir, all.homebrew.entries, { credit: all.homebrew.credit, things: all.things }); }
    if (all.ruled) writeRules(dir, all.rules);
  } catch { work(); }
}
const usableRules = dir => { try { return readRules(dir); } catch (e) { bad("content/rules-catalog.json cannot be used, so nothing was changed: " + e.message, "BAD_RULES"); } };
// { key?, kind, name, text?, dmOnly?, ...fields of RULE_FORM }. key: the entry to change ("weapon:bone-club"); its kind stays.
function putRule(dir, input) {
  if (!record(input)) bad("The rules option was not an object.");
  const file = usableRules(dir), old = input.key === undefined ? null : file.entries.find(e => ruleKey(e) === input.key);
  if (input.key !== undefined && !old) bad("There is no such rules option.", "NOT_FOUND", 404);
  const form = RULE_FORM.find(r => r.kind === (old ? old.kind : input.kind));
  if (!form) bad("A rules option is one of: " + RULE_FORM.map(r => r.label.toLowerCase()).join(", ") + ".");
  if (old && input.kind !== undefined && input.kind !== old.kind) bad("The kind of a rules option cannot be changed: remove it and make a new one.");
  const name = short(input.name, 200); if (!name) bad("Give the " + form.label.toLowerCase() + " a name."); if (name.length > RulesCatalog.LIMITS.name) bad("A name may be at most " + RulesCatalog.LIMITS.name + " characters.");
  if (file.entries.some(e => e !== old && e.kind === form.kind && e.name.toLowerCase() === name.toLowerCase())) bad("The campaign already has a " + form.label.toLowerCase() + " called " + name + ".", "NAME_TAKEN", 409);
  if (!old && file.entries.length >= LIMITS.rules) bad("There are already " + LIMITS.rules + " rules options.", "TOO_MANY", 507);
  if (input.dmOnly !== undefined && typeof input.dmOnly !== "boolean") bad("A rules option is for the DM only or it is not.");
  const used = new Set(file.entries.filter(e => e.kind === form.kind).map(e => e.id)), slug = slugOf(name, "entry").slice(0, 50).replace(/-+$/, "");
  let id = old ? old.id : slug; if (!old) for (let i = 2; used.has(id); i++) id = slug + "-" + i;
  const entry = { ...(old || {}), kind: form.kind, id, name };
  if (input.text !== undefined) { const t = eventText(input.text, entry.text); if (t) entry.text = t; else delete entry.text; }
  if (input.dmOnly !== undefined) { if (input.dmOnly) entry.dmOnly = true; else delete entry.dmOnly; }
  for (const f of form.fields) {
    const v = input[f.key]; if (v === undefined) continue;
    if (v === "" || v === null || v === false) { delete entry[f.key]; continue; }
    if (f.type === "list") {
      let items = (Array.isArray(v) ? v : String(v).split(",")).map(x => short(x, 60)).filter(Boolean);
      if (f.skills) items = items.map(x => SKILL_NAMES.find(n => n.toLowerCase() === x.toLowerCase()) || bad(x + " is not a skill. The skills are: " + SKILL_NAMES.join(", ") + "."));
      items = [...new Set(items)];
      if (items.length > f.most) bad(f.label + ": at most " + f.most + ".");
      if (f.exactly && items.length && items.length !== f.exactly) bad(f.label + ": exactly " + f.exactly + ".");
      if (items.length) entry[f.key] = items; else delete entry[f.key];
      continue;
    }
    if (f.type === "abilities") {
      if (!record(v)) bad(f.label + " must be a bonus for each ability.");
      const out = {};
      for (const [k, x] of Object.entries(v)) { if (!ABIL.includes(k)) bad("There is no ability " + short(k, 10) + "."); if (x === "" || x == null) continue; const n = Number(x); if (typeof x === "boolean" || !Number.isInteger(n)) bad(f.label + " must be whole numbers."); if (n) out[k] = n; }
      if (Object.keys(out).length) entry[f.key] = out; else delete entry[f.key];
      continue;
    }
    if (f.type === "levels") {
      const rows = Array.isArray(v) ? v : String(v).split("\n").filter(x => x.trim()).map(line => { const m = line.match(/^\s*(?:level\s*)?(\d{1,2})\s*[:.)-]\s*(.+)$/i); if (!m) bad('Write each feature as "level: name", for example "3: Shadow Step".'); return { level: Number(m[1]), name: m[2] }; });
      const out = rows.map(r => { if (!record(r) || !Number.isInteger(Number(r.level)) || Number(r.level) < 1 || Number(r.level) > 20) bad("A feature's level is a whole number from 1 to 20."); const name = short(r.name, 120); if (!name) bad("Each feature needs a name."); return { level: Number(r.level), name }; });
      if (out.length > 40) bad(f.label + ": at most 40.");
      if (out.length) entry[f.key] = out.sort((a, b) => a.level - b.level); else delete entry[f.key];
      continue;
    }
    if (f.type === "number") { const n = Number(v); if (typeof v === "boolean" || !Number.isInteger(n)) bad(f.label + " must be a whole number."); entry[f.key] = n; }
    else if (f.type === "flag") { if (v !== true) bad(f.label + " must be on or off."); entry[f.key] = true; }
    else { const s = short(v, 400); if (f.options && !f.options.includes(s)) bad(f.label + " must be one of: " + f.options.join(", ") + "."); entry[f.key] = f.list ? [s] : f.key === "damage" ? s.replace(/\s/g, "").toLowerCase() : s; }
  }
  for (const f of form.fields) {
    if (f.required && entry[f.key] === undefined) bad(form.label + ": " + f.label.toLowerCase() + " is needed.");
    if (f.exactly && entry[f.key] === undefined) bad(form.label + ": " + f.label.toLowerCase() + " are needed.");
  }
  if (old) file.entries[file.entries.indexOf(old)] = entry; else file.entries.push(entry);
  writeRules(dir, file);
  return listRules(dir);
}
// A thing of the Homebrew Builder (homebrew-builder.js forCampaign), whole: with the fields the form above has no box for. One of that name is
// replaced only when replace says so; it keeps its id, so heroes who have it go on having it. check: only looks whether it can be done.
function addRule(dir, option, { replace = false, check = false } = {}) {
  const file = usableRules(dir), at = file.entries.findIndex(e => e.kind === option.kind && e.name.toLowerCase() === option.name.toLowerCase()), old = file.entries[at];
  const label = (RULE_FORM.find(r => r.kind === option.kind) || { label: option.kind }).label.toLowerCase();
  if (old) { const { id, ...rest } = old; if (JSON.stringify(Object.entries(rest).sort()) === JSON.stringify(Object.entries(option).sort())) return { entry: old, replaced: false, same: true }; }
  if (old && !replace) bad("The campaign already has a " + label + " called " + old.name + ". Put this one in its place?", "NAME_TAKEN", 409);
  if (!old && file.entries.length >= LIMITS.rules) bad("There are already " + LIMITS.rules + " rules options.", "TOO_MANY", 507);
  const used = new Set(file.entries.filter(e => e.kind === option.kind).map(e => e.id)), slug = slugOf(option.name, "entry").slice(0, 50).replace(/-+$/, "");
  let id = old ? old.id : slug; if (!old) for (let i = 2; used.has(id); i++) id = slug + "-" + i;
  const entry = { ...option, id }; if (old) file.entries[at] = entry; else file.entries.push(entry);
  if (check) checkedRules(file); else writeRules(dir, file);
  return { entry, replaced: !!old };
}
// ---------- what the rules options have no place for (content/homebrew.json, homebrew-builder.js readCampaign) ----------
const HOMEBREW_FILE = "content/homebrew.json";
function readHomebrew(dir) { const h = holds(dir); return h ? h.homebrew || (h.homebrew = homebrewFile(dir)) : homebrewFile(dir); }
function homebrewFile(dir) {
  const file = path.join(dir, ...HOMEBREW_FILE.split("/"));
  try { if (fs.statSync(file).size > LIMITS.homebrewBytes) return { entries: [], credit: "", problems: ["it is larger than " + LIMITS.homebrewBytes / 1e6 + " MB"] }; return Homebrew.readCampaign(fs.readFileSync(file, "utf8")); }
  catch (e) { if (e.code === "ENOENT") return { entries: [], credit: "", problems: [] }; throw e; }
}
// to change it: nothing that cannot be read is written over
const usableHomebrew = dir => { const v = readHomebrew(dir); if (v.problems.length) bad(HOMEBREW_FILE + " cannot be used as it is, so nothing was changed: " + v.problems[0] + ".", "BAD_RULES"); return v; };
const hasHomebrew = (dir, { kind, id }) => readHomebrew(dir).entries.some(e => e.kind === kind && e.id === id);
function writeHomebrew(dir, entries, about) {
  const h = holds(dir); if (h) { h.homebrew = { entries, credit: about.credit, problems: [] }; h.things.push(...(about.things || [])); h.brewed = true; return; }
  const out = inside(dir, ...HOMEBREW_FILE.split("/"));
  if (!entries.length) { try { fs.unlinkSync(out); } catch (e) { if (e.code !== "ENOENT") throw e; } return; }
  room(dir, 20000); writeJson(out, Homebrew.campaignFile(entries, about));
}
// can a campaign have these? name: whose refusal it is
function usefulHomebrew(next, { credit, things }, name) {
  if (next.length > LIMITS.homebrew) bad("A campaign holds up to " + LIMITS.homebrew + " of these.", "TOO_MANY", 507);
  if (Buffer.byteLength(JSON.stringify(Homebrew.campaignFile(next, { credit, things }), null, 2)) > LIMITS.homebrewBytes) bad("The campaign's homebrew would be over " + LIMITS.homebrewBytes / 1e6 + " MB.", "TOO_LARGE", 507);
  const { warnings } = RulesCatalog.createRulesCatalog({ srd: srdCatalog(), homebrew: { [Homebrew.NAMESPACE]: next.map(e => Homebrew.inGame(e).option).filter(Boolean) } });
  if (warnings.length) bad(name + " refers to something the campaign does not have, so it was not added.", "NOT_USABLE", 422);
}
// Things of the Homebrew Builder as they are, the one that was asked for first and then what it cannot do without: all of them or none.
function addHomebrew(dir, things, { replace = false, check = false } = {}) {
  const { entries, credit } = usableHomebrew(dir), first = things[0], next = Homebrew.placed(entries, things, { where: "campaign", replace });
  // the same thing may be among the rules options, from when it held nothing else
  const option = Homebrew.inGame(first).option, rules = option ? usableRules(dir) : null, old = option && !entries.some(e => e.kind === first.kind && e.id === first.id) ? rules.entries.find(e => e.kind === option.kind && !e.subclassOf === !option.subclassOf && e.name.toLowerCase() === option.name.toLowerCase()) : null;
  // and so may what comes along with it: then it is there once, here
  const alike = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort()), along = things.slice(1).filter(t => !entries.some(e => e.kind === t.kind && e.id === t.id) && Homebrew.inGame(t).option && !Homebrew.keptWhole(t)).map(Homebrew.forCampaign);
  const listed = along.length ? usableRules(dir) : rules, twice = new Set(listed ? listed.entries.filter(e => { const { id, ...rest } = e; return e === old || along.some(o => alike(o, rest)); }) : []);
  if (old && !replace) bad("The campaign has a rules option called " + old.name + " already. Put this one in its place?", "NAME_TAKEN", 409);
  if (!holds(dir)) usefulHomebrew(next, { credit, things }, first.name);
  if (!check) {
    if (JSON.stringify(next) !== JSON.stringify(entries)) writeHomebrew(dir, next, { credit, things });
    const now = listed && listed.entries.filter(e => !twice.has(e) && !(old && e.kind === old.kind && e.id === old.id)); if (now && now.length < listed.entries.length) writeRules(dir, { ...listed, entries: now });
  }
  return { name: first.name };
}
function removeHomebrew(dir, key) {
  const { entries, credit } = usableHomebrew(dir), gone = entries.find(e => Homebrew.keyOf(e) === key), kept = entries.filter(e => e !== gone);
  if (!gone) bad("There is no such rules option.", "NOT_FOUND", 404);
  const needs = Homebrew.needing(kept, key); if (needs.length) bad(needs[0].name + " needs " + gone.name + ". Remove " + needs[0].name + " first.", "IN_USE", 409);
  writeHomebrew(dir, kept, { credit });
}
function removeRule(dir, { key }) {
  if (typeof key === "string" && key.startsWith(Homebrew.NAMESPACE + ":")) { removeHomebrew(dir, key); return listRules(dir); }
  const file = usableRules(dir), kept = file.entries.filter(e => ruleKey(e) !== key);
  if (kept.length === file.entries.length) bad("There is no such rules option.", "NOT_FOUND", 404);
  file.entries = kept; writeRules(dir, file);
  return listRules(dir);
}
function checkedRules(file) {
  try { checkRules(file); } catch (e) { bad("The rules option could not be used: " + e.message.replace(/^entry \d+ \([^)]*\): /, "").replace(/^Invalid (\w+)$/, (m, k) => { const f = RULE_FORM.flatMap(r => r.fields).find(x => x.key === k); return (f ? f.label : k) + " has a value the tabletop cannot use"; }) + ".", "BAD_RULE"); }
}
function writeRules(dir, file) {
  const h = holds(dir); if (h) { h.rules = file; h.ruled = true; return; }
  if (JSON.stringify(file) === JSON.stringify(readRules(dir))) return; // nothing changed: the file stays as it is written
  checkedRules(file);
  room(dir, 20000);
  const out = inside(dir, ...RULES_FILE.split("/"));
  if (file.entries.length) writeJson(out, file); else { try { fs.unlinkSync(out); } catch (e) { if (e.code !== "ENOENT") throw e; } }
}

// ---------- validation ----------
// Everything that must be true before a campaign is published, exported or imported. { errors, warnings, summary }.
// An error means the campaign cannot be used as it is; a warning means it can, but something is missing or left out.
const MAP_FILE = /^(.+) map\.(png|jpe?g|webp|gif)$/i;
// available: the content collections there are, as engine/campaign-collections.js takes them (without it, all that come with the
// application). A campaign that names collections gets them back with their state, as `collections`.
// The campaign's monster scaling and the encounters of its maps (monster-scaling.js), as every game of it starts with. Null takes the file away.
const SCALING_FILE = "content/scaling.json";
function putScaling(dir, input) {
  const out = inside(dir, ...SCALING_FILE.split("/"));
  if (input.settings === null) { try { fs.unlinkSync(out); } catch (e) { if (e.code !== "ENOENT") throw e; } return { settings: null }; }
  const { settings, findings } = MonsterScaling.settings(input.settings, EncounterSpawn.validate);
  if (!settings) { const f = findings.find(x => x.severity === "error"); throw new CreatorError(f.message, "BAD_REQUEST", 400); }
  room(dir, 20000); writeJson(out, settings); return { settings };
}

function validatePack(dir, { available = CampaignCollections.builtIn(), unwritten } = {}) {
  const errors = [], warnings = [], err = m => errors.push(m), warn = m => warnings.push(m);
  const summary = { maps: 0, monsters: 0, npcs: 0, profiles: 0, handouts: 0, houseRules: 0, rules: 0, areas: 0, events: 0, goals: 0, tokensAtStart: 0, bytes: 0 };
  let raw = null, manifest = null;
  try { raw = readManifestRaw(dir, unwritten); manifest = CampaignManifest.normalizeManifest(raw, m => warn("campaign.json: " + m)); } catch (e) { err(e.code === "ENOENT" ? "There is no campaign.json." : "campaign.json cannot be used: " + e.message); }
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
  try { MapAtlasPack.read(dir); MapAtlasPack.travel(dir); } catch (e) { err("The drawings of its rooms (content/atlas) cannot be used: " + e.message + "."); }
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
  const handouts = listHandouts(dir); summary.houseRules = handouts.filter(h => h.houseRule).length; summary.handouts = handouts.length - summary.houseRules;
  for (const e of (raw && Array.isArray(raw.extraNotes) ? raw.extraNotes : [])) if (record(e) && typeof e.path === "string" && !fs.existsSync(path.join(dir, ...e.path.split("/")))) warn("campaign.json lists the note " + short(e.path, 120) + ", which is not in the folder.");
  // area events
  const warned = []; const ae = fs.existsSync(path.join(dir, ...EVENTS_FILE.split("/"))) ? AreaEvents.load(dir, m => warned.push(m)) : null;
  for (const m of warned) err("content/area-events.json: " + m);
  RoomMaterials.load(dir, m => warnings.push(RoomMaterials.FILE + ": " + m));
  if (ae && ae.areas) { summary.areas = ae.areas.length; summary.events = ae.areas.reduce((n, a) => n + (a.events || []).length, 0); }
  if (ae && ae.areas) summary.goals = ae.areas.reduce((n, a) => n + a.events.filter(e => e.type === GOAL).length, 0);
  if (ae && ae.areas) for (const m of GoalRules.problems(ae)) (/wait on each other|after itself/.test(m) ? err : warn)(m);
  // the campaign's own rules options
  const rules = listRules(dir); summary.rules = rules.entries.length; if (rules.problem) err(rules.problem + ".");
  // improvised actions: a ruling or a thing that cannot be read is left out in play
  try { const f = inside(dir, "content", "improvised-actions.json"); if (fs.existsSync(f)) { const r = ImprovisedActions.readFile(JSON.parse(fs.readFileSync(f, "utf8"))); summary.improvised = r.data.actions.length + Object.values(r.data.things).reduce((n, l) => n + l.length, 0); for (const m of r.errors.slice(0, 20)) warn("Improvised actions, " + m); } } catch { err("content/improvised-actions.json cannot be read."); }
  // the manifest's own references
  if (manifest && manifest.creatureForms) for (const cf of manifest.creatureForms) if (!profileNames.has(CreatureProfiles.key(cf.creature)) && !creatures.some(c => CreatureProfiles.key(c.name) === CreatureProfiles.key(cf.creature))) warn("creatureForms names " + cf.creature + ", a creature the campaign does not have.");
  const named = manifest && manifest.collections ? CampaignCollections.resolve(manifest.collections, manifest.ruleset, available) : null;
  if (named) for (const f of named.findings) warn(f.message + " It can be played all the same: the tabletop does not use collections yet.");
  return { ok: !errors.length, errors, warnings, summary, ...(named ? { collections: named.collections } : {}), id: manifest && manifest.id || null, title: manifest && manifest.title || null };
}

// The campaign's improvised actions (improvised-actions.js): its settings, its own rulings and the things on its maps. Null takes the file away.
const IMPROVISED_FILE = "content/improvised-actions.json";
function putImprovised(dir, file) {
  const out = inside(dir, ...IMPROVISED_FILE.split("/"));
  if (file === null) { try { fs.unlinkSync(out); } catch (e) { if (e.code !== "ENOENT") throw e; } return { file: null }; }
  const { data, errors } = ImprovisedActions.readFile(file);
  if (errors.length) throw new CreatorError(errors.slice(0, 5).join(" "), "BAD_REQUEST", 400);
  room(dir, 60000); writeJson(out, data); return { file: data };
}

// ----- what stands on the maps when a game starts (content/game-start.json "tokens") -----
// At the table the DM places creatures in the open game, and Save to library writes them down. For a Create session that has never been
// at the table (docs/campaign-creator.md, "Beside a game") they are written here directly: the same entries, which a new game reads.
const START_FILE = "content/game-start.json", START_TOKENS = 500;
const SQUARES = { large: 2, huge: 3, gargantuan: 4 };
const fraction = v => (Number.isFinite(v) ? Math.round(Math.min(1, Math.max(0, v)) * 10000) / 10000 : bad("A place on the map is two numbers from 0 to 1.", "BAD_PLACE"));
function readStart(dir) {
  let start = null; try { start = JSON.parse(fs.readFileSync(inside(dir, ...START_FILE.split("/")), "utf8")); } catch (e) { if (e.code !== "ENOENT") bad("content/game-start.json cannot be read, so nothing can be placed.", "BAD_START", 409); }
  if (start === null) return { version: 1, sheets: [], tokens: [] };
  if (!record(start) || start.version !== 1) bad("content/game-start.json is of a kind this version cannot change.", "BAD_START", 409);
  return { ...start, tokens: Array.isArray(start.tokens) ? start.tokens : [] };
}
// The start tokens as the placing board shows them: index is the token's place in the file, which move and remove name.
function listPlaced(dir) {
  let start; try { start = readStart(dir); } catch { return []; }
  return start.tokens.map((t, index) => (record(t) ? { index, name: short(t.name, 80), kind: t.kind === "npc" ? "npc" : t.kind === "villain" ? "villain" : "monster", url: typeof t.url === "string" ? t.url : "", map: typeof t.map === "string" ? t.map : "", x: Number.isFinite(t.x) ? t.x : 0.5, y: Number.isFinite(t.y) ? t.y : 0.5, size: Number.isInteger(t.size) ? t.size : 1, hidden: t.hidden !== false } : null)).filter(Boolean);
}
// input: { add: { role, name, map, count, hidden } }, { move: { index, name, x, y } } or { remove: { index, name } }. maps: the addresses of
// the campaign's maps. letter(name): the address of a lettered token for a creature without a picture. name guards a list that changed
// meanwhile. Answers { placed: listPlaced() }.
function place(dir, input, { maps = [], letter } = {}) {
  const start = readStart(dir), tokens = [...start.tokens];
  const at = v => { const t = record(v) && Number.isInteger(v.index) ? tokens[v.index] : null; if (!record(t) || t.name !== v.name) bad("The tokens changed meanwhile. Look again.", "PLACED_CHANGED", 409); return v.index; };
  if (record(input.add)) {
    const a = input.add, c = listCreatures(dir).find(x => x.role === a.role && x.name === a.name) || bad("This campaign has no such creature.", "NO_CREATURE", 404);
    if (!maps.includes(a.map)) bad("This campaign has no such map.", "NO_MAP", 404);
    const n = Number.isInteger(a.count) && a.count >= 1 && a.count <= 20 ? a.count : bad("Put 1 to 20 at a time.", "BAD_COUNT");
    if (tokens.length + n > START_TOKENS) bad("A campaign starts with " + START_TOKENS + " tokens at most.", "TOO_MANY", 507);
    const size = SQUARES[(/^\s*(large|huge|gargantuan)\b/i.exec(String(c.type || "")) || ["", ""])[1].toLowerCase()] || 1, on = tokens.filter(t => record(t) && t.map === a.map).length;
    for (let i = on; i < on + n; i++) tokens.push({ name: c.name, kind: c.role === "npc" ? "npc" : "monster", url: c.token || letter(c.name), map: a.map, x: fraction(Math.min(0.9, 0.2 + (i % 8) * 0.08)), y: fraction(Math.min(0.9, 0.3 + (Math.floor(i / 8) % 6) * 0.1)), size, hidden: a.hidden !== false,
      ...(Number.isFinite(c.hp) ? { hp: c.hp, hpMax: c.hp } : {}), ...(Number.isFinite(c.ac) ? { ac: c.ac } : {}) });
  } else if (record(input.move)) { const i = at(input.move); tokens[i] = { ...tokens[i], x: fraction(input.move.x), y: fraction(input.move.y) }; }
  else if (record(input.remove)) tokens.splice(at(input.remove), 1);
  else bad("Say what to add, move or remove.");
  writeJson(inside(dir, ...START_FILE.split("/")), { ...start, tokens });
  return { placed: listPlaced(dir) };
}

module.exports = { LIMITS, PROFILES, FEATURE_LABELS, SKILL_NAMES, CLASS_IDS, CreatorError, fileName, getSettings, putSettings, putPicture, removePicture, listPictures, putHandout, removeHandout, listHandouts,
  putCreature, putMonsters, listCreatures, removeCreature, listEvents, putEvent, removeEvent, RULE_FORM, listGoals, putGoal, listRules, putRule, addRule, removeRule, putScaling, SCALING_FILE, putImprovised, IMPROVISED_FILE, hasHomebrew, addHomebrew, validatePack, folderBytes,
  listPlaced, place,
  readEvents, writeEvents, readRules, writeRules, readHomebrew, together, writeAtomic, writeJson }; // for campaign-send.js, which writes the same files
