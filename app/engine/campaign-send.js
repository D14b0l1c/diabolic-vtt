"use strict";
// What the DM made or changed in a game being played, put into a campaign of the library when the DM asks for it
// (docs/campaign-creator.md, "Into the library"). A game plays its own copy of its campaign, so nothing goes there by itself.
//   look()  the things that differ between the game and the campaign, each with a key
//   send()  the chosen ones into the campaign's folder, and into the Create sessions that write that folder again when they are saved
// The campaign's folder is copied for send() beforehand, a file at a time, while the game goes on (game-library.js copyOf): the one part that takes long.
// Only what belongs to a campaign is looked at: its settings, creatures, handouts, events, goals, rules options, what belongs to each
// map, and maps with their setups. Never the live game: tokens, heroes, hit points, chat, explored ground, keys. Nothing is ever
// taken out of the campaign: what the game does not have is only named, since it may have come to the library after the game began.
// The new version is made in the copy, checked and put in its place by two renames, as Save to library does
// (campaign-export.js); a stop between them is undone when the library is next read. look() and send() run in one go, so nothing
// changes under them; the players' requests wait for them, so they read no picture twice and no list once for each thing in it. Pure file work: the caller checks who asks.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const Creator = require("./campaign-creator.js");
const CampaignManifest = require("./campaign-manifest.js");
const CampaignTheme = require("./campaign-theme.js");
const GoalRules = require("./goal-rules.js");
const HomebrewBuilder = require("./homebrew-builder.js");
const MapConfiguration = require("./map-configuration.js");
const EncounterSpawn = require("./encounter-spawn.js");
const MonsterScaling = require("./monster-scaling.js");
const Pack = require("./map-atlas-pack.js");
const RoomMaterials = require("./room-materials.js");
const ImprovisedActions = require("./improvised-actions.js");
const { printOf, printsOf, copyOf, moveFolder } = require("./game-library.js");

const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
const sha = v => crypto.createHash("sha256").update(v).digest("hex");
// the same text for the same content, whatever order its fields were written in
const same = v => JSON.stringify(v, (k, x) => record(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x);
const at = (dir, rel) => path.join(dir, ...rel.split("/"));
const bytesOf = file => { try { return fs.readFileSync(file); } catch (e) { if (e.code === "ENOENT") return null; throw e; } };
const textOf = file => { const b = bytesOf(file); return b && b.toString("utf8").replace(/\r\n?/g, "\n"); };
const jsonOf = file => { try { const v = JSON.parse(textOf(file) || "null"); return record(v) ? v : null; } catch { return null; } };
const timeOf = file => { try { return fs.statSync(file).mtimeMs; } catch { return 0; } };
const refuse = (message, code = "NOT_USABLE", status = 409) => { throw new Creator.CreatorError(message, code, status); };
// Whether a picture is the same is asked of every picture at every look: its hash is kept for as long as the file is the same one.
const HASHES = 5000, hashes = new Map();
const keepHash = (key, h) => { if (hashes.size >= HASHES) hashes.clear(); hashes.set(key, h); return h; };
function hashOf(file) { // null: there is none
  let s; try { s = fs.statSync(file); } catch (e) { if (e.code === "ENOENT") return null; throw e; }
  const key = printOf(file, s); return hashes.get(key) || keepHash(key, sha(fs.readFileSync(file)));
}
// The same ahead of time, a piece at a time, with the game going on in between.
async function warm({ from, to, game }) {
  const files = [from, to].flatMap(dir => Creator.listPictures(dir).map(p => at(dir, p.path))), own = (game.maps || []).map(m => m.file).filter(Boolean);
  if (own.length) { const sizes = new Set(own.map(f => fs.statSync(f).size)); files.push(...own, ...mapFiles(to).map(f => at(to, LAIRS + "/" + f)).filter(f => sizes.has(fs.statSync(f).size))); }
  for (const file of files) {
    let s; try { s = await fs.promises.stat(file); } catch { continue; } // look() says what is wrong with it
    const key = printOf(file, s); if (hashes.has(key)) continue;
    const h = crypto.createHash("sha256"); try { for await (const part of fs.createReadStream(file)) h.update(part); } catch { continue; }
    keepHash(key, h.digest("hex"));
  }
}
// The lists of a campaign that many things are in: read once for one look(), and anew for everything else.
let lists = null;
function listed(kind, dir, read) {
  if (!lists) return read(dir);
  const key = kind + "\n" + dir; if (!lists.has(key)) lists.set(key, read(dir));
  return lists.get(key);
}
const PICTURE = /\.(png|jpe?g|webp|gif)$/i, MAP = /^(.+) map\.(png|jpe?g|webp|gif)$/i;

// ---------- the kinds of things ----------
// Each gives a list of { key, group, name, is, there(dir), write(dir), file }: is and there() are a text that says what the thing is, in the
// game and in a campaign folder (null: it is not there); file: where it is kept, to see when that was last written.

const SETTINGS = [["title", "title"], ["description", "description"], ["ruleset", "rules"], ["visionAtStart", "vision at the start"], ["features", "features"], ["theme", "colours"]];
const hasManifest = dir => fs.existsSync(at(dir, "campaign.json"));
const settingsOf = dir => { const { title, description, ruleset, features, visionAtStart, theme } = Creator.getSettings(dir); return { title, description, ruleset, features, visionAtStart, theme }; };
// a campaign without a campaign.json (the Halloween campaign) plays with everything on, and has no description; it says nothing of its title: the game's is not another one
function settingsThere(dir, mine) {
  if (hasManifest(dir)) return settingsOf(dir);
  const { ruleset, features, visionAtStart } = CampaignManifest.unwritten({ id: "x", title: "x" }); let theme = null; try { theme = CampaignTheme.loadTheme(dir); } catch {}
  return { ...mine, description: "", ruleset, features, visionAtStart, theme: theme ? { name: theme.name || "", colors: { ...theme.colors } } : null };
}
function settings(from) {
  if (!hasManifest(from)) return [];
  const mine = settingsOf(from);
  return [{ key: "settings", group: "Campaign", name: "Name, look and features", is: same(mine), file: "campaign.json",
    there: dir => same(settingsThere(dir, mine)),
    detail(dir) { const v = settingsThere(dir, mine); return SETTINGS.filter(([k]) => same(mine[k]) !== same(v[k])).map(([, word]) => word).join(", "); },
    write(dir) { Creator.putSettings(dir, { ...mine, theme: null }); if (mine.theme) Creator.putSettings(dir, { theme: mine.theme }); } }];
}

const FOLDERS = { monster: "Monsters", npc: "NPCs" };
const tokenOf = (dir, role, name) => { let files = []; try { files = fs.readdirSync(at(dir, FOLDERS[role] + "/images")); } catch {} return files.filter(f => PICTURE.test(f) && f.replace(PICTURE, "").toLowerCase() === (name + " token").toLowerCase()); };
function creatures(from) {
  return Creator.listCreatures(from).map(({ role, name }) => {
    const note = FOLDERS[role] + "/" + name + ".md", profile = Creator.PROFILES + "/" + name + ".json";
    const what = dir => { const text = textOf(at(dir, note)); if (text === null) return null; const token = tokenOf(dir, role, name)[0]; return sha(same([text, jsonOf(at(dir, profile)), token ? hashOf(at(dir, FOLDERS[role] + "/images/" + token)) : ""])); };
    return { key: "creature:" + role + "/" + name, group: "Monsters and people", name, is: what(from), there: what, file: note,
      write(dir) {
        otherRole(dir, role, name);
        copy(from, dir, note);
        if (fs.existsSync(at(from, profile))) copy(from, dir, profile); else fs.rmSync(at(dir, profile), { force: true });
        const token = tokenOf(from, role, name)[0]; if (!token) return;
        for (const f of tokenOf(dir, role, name)) if (f !== token) fs.rmSync(at(dir, FOLDERS[role] + "/images/" + f));
        copy(from, dir, FOLDERS[role] + "/images/" + token);
      } };
  });
}
function otherRole(dir, role, name) {
  const other = role === "monster" ? "npc" : "monster";
  if (fs.existsSync(at(dir, FOLDERS[other] + "/" + name + ".md"))) refuse("The campaign already has " + (other === "npc" ? "an NPC" : "a monster") + " called " + name + ".", "NAME_TAKEN");
}
function copy(from, to, rel) { Creator.writeAtomic(at(to, rel), fs.readFileSync(at(from, rel))); }
// A monster of the Monster Builder that was added to the game: it is in the saved game and not in a folder.
function added(list) {
  return (Array.isArray(list) ? list : []).filter(c => record(c) && record(c.profile) && Creator.fileName(c.name)).map(c => {
    const name = Creator.fileName(c.name), note = "Monsters/" + name + ".md", file = Creator.PROFILES + "/" + name + ".json";
    // what a campaign keeps beside the statistics: the stat block they were made from, and the names of its own files
    const bare = p => { const { version: _v, name: _n, note: _t, token: _k, tokenNames: _s, statBlock: _b, ...rest } = p; return same(rest); };
    const line = Array.isArray(c.profile.statLines) && c.profile.statLines.length === 1 ? c.profile.statLines[0] : {};
    return { key: "added:" + name, group: "Monsters and people", name, is: bare(c.profile), file: note, there: dir => { const p = jsonOf(at(dir, file)); return p ? bare(p) : fs.existsSync(at(dir, note)) ? "" : null; },
      write(dir) {
        otherRole(dir, "monster", name);
        const had = jsonOf(at(dir, file)) || {}, own = Object.fromEntries(["token", "tokenNames"].filter(k => had[k] !== undefined).map(k => [k, had[k]]));
        Creator.writeAtomic(at(dir, note), ["---", 'type: "monster"', ...["ac", "hp"].filter(k => Number.isFinite(line[k])).map(k => k + ": " + line[k]), "---", "# " + name, "", String(c.note || "").trim()].join("\n").trim() + "\n");
        Creator.writeJson(at(dir, file), { version: 1, ...c.profile, ...own, name, note });
      } };
  });
}

function handouts(from) {
  const entryOf = (dir, rel) => { const raw = jsonOf(at(dir, "campaign.json")) || {}; return (Array.isArray(raw.extraNotes) ? raw.extraNotes : []).find(e => record(e) && e.path === rel) || null; };
  const notes = Creator.listHandouts(from).map(h => {
    const what = dir => { const text = textOf(at(dir, h.path)); return text === null ? null : same([text, entryOf(dir, h.path)]); };
    return { key: "note:" + h.path, group: h.houseRule ? "House rules" : "Handouts", name: h.name, is: what(from), there: what, file: h.path,
      write(dir) {
        copy(from, dir, h.path);
        const entry = entryOf(from, h.path), raw = jsonOf(at(dir, "campaign.json")), list = Array.isArray(raw.extraNotes) ? [...raw.extraNotes] : [], i = list.findIndex(e => record(e) && e.path === h.path);
        if (!entry || same(list[i] || null) === same(entry)) return;
        if (i >= 0) list[i] = entry; else list.push(entry);
        const next = { ...raw, extraNotes: list }; CampaignManifest.normalizeManifest(next); Creator.writeJson(at(dir, "campaign.json"), next);
      } };
  });
  const people = new Set(Creator.listCreatures(from).map(c => c.role + "/" + c.name.toLowerCase())); // whose token goes with them
  const pictures = Creator.listPictures(from).filter(p => !people.has(p.kind + "/" + p.name.toLowerCase())).map(p => {
    const what = dir => hashOf(at(dir, p.path));
    return { key: "picture:" + p.path, group: "Pictures", name: p.name, is: what(from), there: what, file: p.path, write: dir => copy(from, dir, p.path) };
  });
  return [...notes, ...pictures];
}

const EVENTS = "content/area-events.json";
function events(from) {
  const all = dir => listed("events", dir, Creator.readEvents).areas.flatMap(a => (a.events || []).map(e => ({ a, e }))), what = x => x ? same([x.a.id, x.e]) : null;
  return all(from).map(({ a, e }) => ({ key: "event:" + e.id, group: e.type === "Goal" ? "Goals" : "Events", name: e.title, is: what({ a, e }), there: dir => what(all(dir).find(x => x.e.id === e.id)), file: EVENTS,
    write(dir) {
      const file = Creator.readEvents(dir), { events: _events, ...about } = a; let area = file.areas.find(x => x.id === a.id);
      if (!area) { area = { ...about, events: [] }; file.areas.push(area); }
      area.events = Array.isArray(area.events) ? area.events : [];
      for (const x of file.areas) if (x !== area && (x.events || []).some(o => o.id === e.id)) x.events = x.events.filter(o => o.id !== e.id);
      const i = area.events.findIndex(o => o.id === e.id); if (i >= 0) area.events[i] = e; else area.events.push(e);
      file.areas = file.areas.filter(x => x === area || !Array.isArray(x.events) || x.events.length);
      if (GoalRules.cycle(file).length) refuse("With “" + e.title + "” some goals of the campaign would wait on each other, so none of them could open.", "GOAL_CYCLE");
      Creator.writeEvents(dir, file, e.type === "Goal" ? "goal" : "event");
    } }));
}

const RULES = "content/rules-catalog.json", kindName = kind => kind === "class" ? "subclass" : kind.replace(/-/g, " ");
const bareRule = ({ id: _id, ...rest }) => same(rest);
function rules(from) {
  const find = (dir, e) => { const list = listed("rules", dir, Creator.readRules).entries; return list.find(o => o.kind === e.kind && o.id === e.id) || list.find(o => o.kind === e.kind && o.name.toLowerCase() === e.name.toLowerCase()); };
  return Creator.readRules(from).entries.map(e => ({ key: "rule:" + e.kind + ":" + e.id, group: "Items, spells and other options", name: e.name, note: kindName(e.kind), is: bareRule(e), file: RULES,
    there: dir => { const o = find(dir, e); return o ? bareRule(o) : null; },
    write(dir) {
      const file = Creator.readRules(dir), old = find(dir, e), i = old ? file.entries.findIndex(o => o.kind === old.kind && o.id === old.id) : -1;
      if (i < 0 && file.entries.length >= Creator.LIMITS.rules) refuse("There are already " + Creator.LIMITS.rules + " rules options.", "TOO_MANY", 507);
      if (i >= 0) file.entries[i] = { ...e, id: old.id }; else file.entries.push(e); // heroes know it by the id it has there
      Creator.writeRules(dir, file);
    } }));
}
// Things of the Homebrew Builder: those added to the game (list), and those its campaign brings (content/homebrew.json), which goes after them as
// it does in play (builderEntriesRaw in server.js). A campaign has a thing whole, in that file, or as a rules option (builder-kinds.js toCampaign).
// kept: those that cannot be used as they are
const homebrewIn = dir => listed("homebrew", dir, Creator.readHomebrew).entries;
const HOMEBREW = "content/homebrew.json", bareThing = e => same([e.kind, e.name, !!e.dmOnly, e.data]);
function things(from, list, kept) {
  const own = (Array.isArray(list) ? list : []).filter(record), has = new Set(own.map(HomebrewBuilder.keyOf)), all = [...own, ...homebrewIn(from).filter(e => !has.has(HomebrewBuilder.keyOf(e)))];
  return all.flatMap(t => {
    // a monster is among them for the NPC that uses its numbers
    let option = null; const whole = t.kind === "monster" || HomebrewBuilder.keptWhole(t); try { HomebrewBuilder.campaignFile([...HomebrewBuilder.needs(t, all), t]); if (!whole) option = HomebrewBuilder.forCampaign(t); } catch { kept.push(String(t.name || "A thing").slice(0, 80)); return []; }
    const held = dir => { const l = homebrewIn(dir); return l.find(e => e.kind === t.kind && e.id === t.id) || l.find(e => e.kind === t.kind && e.name.toLowerCase() === t.name.toLowerCase()); };
    const among = dir => option && listed("rules", dir, Creator.readRules).entries.find(o => o.kind === option.kind && o.name.toLowerCase() === option.name.toLowerCase()), is = bareThing(t);
    return [{ key: "thing:" + t.kind + ":" + t.id, group: "Items, spells and other options", name: t.name, note: kindName(t.kind), is,
      there: dir => { const e = held(dir); if (e) return bareThing(e); const o = among(dir); return o ? bareRule(o) === same(option) ? is : bareRule(o) : null; },
      fileIn: dir => held(dir) ? HOMEBREW : RULES,
      // what it needs comes along when the campaign has none of it; one that is there otherwise is a thing of the list of its own
      write(dir) {
        if (!whole && !held(dir)) return void Creator.addRule(dir, option, { replace: true });
        const there = new Set(Creator.readHomebrew(dir).entries.map(HomebrewBuilder.keyOf));
        try { Creator.addHomebrew(dir, [t, ...HomebrewBuilder.needs(t, all).filter(e => !there.has(HomebrewBuilder.keyOf(e)))], { replace: true }); }
        catch (e) { if (e instanceof HomebrewBuilder.BuilderError) refuse(e.message, e.code, e.status); throw e; }
      } }];
  });
}
const homebrewOnly = (to, from, list) => { const has = new Set([...(Array.isArray(list) ? list : []).filter(record), ...homebrewIn(from)].flatMap(e => [HomebrewBuilder.keyOf(e), e.kind + "/" + String(e.name).toLowerCase()])); return homebrewIn(to).filter(e => !has.has(HomebrewBuilder.keyOf(e)) && !has.has(e.kind + "/" + e.name.toLowerCase())).map(e => e.name); };

// The monster scaling the DM set for this saved game becomes the campaign's own, so that every new game of it starts with it (monster-scaling.js).
// What the game's own copy of the campaign says holds where the saved game says nothing. A monster from the builder's list has a number for an id in
// the game (creatures); in the campaign it goes by its name.
const SCALING = Creator.SCALING_FILE;
function scaling(from, set, list) {
  const read = v => (record(v) ? MonsterScaling.settings(v, EncounterSpawn.validate).settings : null), own = read(jsonOf(at(from, SCALING))), mine = read(set); if (!own && !mine) return [];
  const names = new Map((Array.isArray(list) ? list : []).filter(record).map(c => [c.id, "campaign:monster:" + MonsterScaling.slug(c.name)])), id = k => names.get(k) || k, all = MonsterScaling.merge(own, mine), whole = o => Object.keys(o).length > 0;
  const is = { schemaVersion: MonsterScaling.SCHEMA, ...((own && own.mode) || (mine && mine.mode) ? { mode: all.mode } : {}), ...(all.difficulty ? { difficulty: all.difficulty } : {}), ...(whole(all.presets) ? { presets: all.presets } : {}),
    ...(whole(all.monsters) ? { monsters: Object.fromEntries(Object.entries(all.monsters).map(([k, v]) => [id(k), v])) } : {}),
    ...(whole(all.encounters) ? { encounters: Object.fromEntries(Object.entries(all.encounters).map(([k, v]) => [k, { ...v, entries: v.entries.map(e => ({ ...e, monster: id(e.monster) })) }])) } : {}) };
  return [{ key: "scaling", group: "Campaign", name: "Monster scaling and encounters", is: same(is), file: SCALING, there: dir => { const v = jsonOf(at(dir, SCALING)); return v ? same(v) : null; }, write(dir) { Creator.writeJson(at(dir, SCALING), is); } }];
}

function materials(from) {
  const read = dir => { const raw = jsonOf(at(dir, RoomMaterials.FILE)); return raw && record(raw.rooms) ? raw : { version: 1, rooms: {} }; };
  const what = map => dir => { const { rooms } = read(dir); return Object.hasOwn(rooms, map) ? same(rooms[map]) : null; };
  return Object.keys(read(from).rooms).map(map => ({ key: "materials:" + map, group: "What belongs to a map", name: map, is: what(map)(from), there: what(map), file: RoomMaterials.FILE,
    write(dir) { const raw = read(dir); Creator.writeJson(at(dir, RoomMaterials.FILE), { ...raw, rooms: { ...raw.rooms, [map]: read(from).rooms[map] } }); } }));
}

// ---------- maps ----------
const LAIRS = "Lairs/images", CONFIGS = "content/map-configs", addressOf = rel => "/content/" + encodeURI(rel);
const configAt = url => { const f = MapConfiguration.campaignFilename(url); return f && CONFIGS + "/" + f; };
// a setup without the address of the map it is for
const ANY = "/content/Lairs/images/Any map.png";
const setupOf = text => { if (!text) return ""; const v = JSON.parse(text); try { return same(MapConfiguration.validateEnvelope({ ...v, map: ANY }, ANY)); } catch { return same({ ...v, map: ANY }); } };
const mapFiles = dir => { let l = []; try { l = fs.readdirSync(at(dir, LAIRS)); } catch {} return l.filter(f => MAP.test(f)); };
// maps: [{ url, name, file, setup }] of the game: file is its picture for one put in by the DM, null for one the campaign brought; setup is
// the text of the DM's own setup of it, or null. sent: is told of each picture that has its place: sent(dir, url in the game, url there)
function maps(list, sent) {
  return list.flatMap(m => {
    if (!m.file) { // the campaign's own map: only its setup can have been changed in the game
      if (!m.setup || !configAt(m.url)) return [];
      const rel = configAt(m.url), here = dir => fs.existsSync(at(dir, decodeURIComponent(m.url.slice(9))));
      return [{ key: "setup:" + m.url, group: "Maps", name: m.name, note: "its walls, doors, lights and grid", is: setupOf(m.setup), file: rel, there: dir => here(dir) ? setupOf(textOf(at(dir, rel))) : undefined, write: dir => setUp(dir, m.url, m.setup) }];
    }
    const size = fs.statSync(m.file).size, print = hashOf(m.file);
    const find = dir => mapFiles(dir).find(f => { const p = at(dir, LAIRS + "/" + f); return fs.statSync(p).size === size && hashOf(p) === print; });
    return [{ key: "map:" + path.basename(m.file), group: "Maps", name: m.name, is: setupOf(m.setup), there: dir => { const f = find(dir); return f ? !m.setup ? "" : setupOf(textOf(at(dir, configAt(addressOf(LAIRS + "/" + f))))) : null; }, fileIn: dir => { const f = find(dir); return f && configAt(addressOf(LAIRS + "/" + f)); },
      write(dir) {
        let f = find(dir);
        if (!f) {
          const taken = new Set(mapFiles(dir).map(x => x.match(MAP)[1].toLowerCase())), base = Creator.fileName(m.name, "Map"); let name = base;
          for (let i = 2; taken.has(name.toLowerCase()); i++) name = base.slice(0, 55) + " " + i;
          f = name + " map" + path.extname(m.file).toLowerCase(); Creator.writeAtomic(at(dir, LAIRS + "/" + f), fs.readFileSync(m.file));
        }
        const url = addressOf(LAIRS + "/" + f); if (m.setup) setUp(dir, url, m.setup); sent(dir, m.url, url);
      } }];
  });
}
function setUp(dir, url, text) { const env = JSON.parse(text); env.map = url; Creator.writeJson(at(dir, configAt(url)), MapConfiguration.validateEnvelope(env, url)); }

// Improvised actions (improvised-actions.js): what the DM set, the rulings they kept and the things they put on maps in this game.
const IMPROVISED = Creator.IMPROVISED_FILE;
function improvised(from, file) {
  const own = file || jsonOf(at(from, IMPROVISED)); if (!own) return [];
  const { data } = ImprovisedActions.readFile(own); if (!data.actions.length && !Object.keys(data.things).length && !Object.keys(data.settings).length) return [];
  return [{ key: "improvised", group: "Campaign", name: "Improvised actions: rulings and things on maps", is: same(data), file: IMPROVISED, there: dir => { const v = jsonOf(at(dir, IMPROVISED)); return v ? same(ImprovisedActions.readFile(v).data) : null; }, write(dir) { Creator.writeJson(at(dir, IMPROVISED), data); } }];
}

// ---------- both together ----------
// game: { creatures, entries, maps } beside the folder: the things the saved game holds (state.builderCreatures, state.builderEntries), the maps
function everything(from, game, { kept = [], sent = () => {} } = {}) {
  return [...settings(from), ...scaling(from, game.scaling, game.creatures), ...improvised(from, game.improvised), ...maps(game.maps || [], sent), ...materials(from), ...creatures(from), ...added(game.creatures), ...events(from), ...handouts(from), ...rules(from), ...things(from, game.entries, kept)];
}
// What differs. from: the game's copy of its campaign; to: the campaign in the library; since: when the game began (ms).
// { items: [{ key, group, name, note?, change: "new" | "changed", newer }], only: names of what the campaign has and the game has not,
//   kept: names of what was added to the game and cannot be used, seen }. newer: the library's own was written after the game began, so the game's may
// be the older one. seen: a mark for send(), another one as soon as anything here is not as it was.
function look(about) { lists = new Map(); try { return compare(about); } finally { lists = null; } }
function compare({ from, to, game, since = 0 }) {
  const kept = [], items = [], mark = [], done = new Set();
  for (const t of everything(from, game, { kept })) {
    const there = t.there(to); if (there === undefined || there === t.is || done.has(t.key)) continue;
    done.add(t.key); mark.push([t.key, t.is, there]);
    const file = t.fileIn ? t.fileIn(to) : t.file, note = t.detail ? t.detail(to) : t.note;
    items.push({ key: t.key, group: t.group, name: t.name, ...(note ? { note } : {}), change: there === null ? "new" : "changed", newer: there !== null && !!file && timeOf(at(to, file)) > since });
  }
  const only = [...materials(to), ...creatures(to), ...events(to), ...handouts(to), ...rules(to)].filter(t => t.there(from) === null).map(t => t.name).concat(homebrewOnly(to, from, game.entries));
  return { items, only, kept, seen: sha(JSON.stringify(mark)).slice(0, 32) };
}
// The things with these keys into the campaign at `to`. copy: what copyOf() gave; it becomes the campaign, and what was the campaign is left in
// its place. sessions: the folders of its Create sessions, which are written into the library when they are saved: each gets the same, but
// keeps a thing that was changed there. drawings(dir, addressOf): writes the drawings of the maps that went. make(fill): for a new campaign
// instead, which it makes of the copy; fill(dir) puts the things into that one before it is in the library. Everything is checked before
// anything is changed. Answers { sent: names, left } (left: how many things a Create session kept as they were).
function send({ from, to, game, keys, seen, copy, sessions = [], drawings, make }) {
  if (!Array.isArray(keys) || !keys.length || !keys.every(k => typeof k === "string")) refuse("Tick at least one thing.", "BAD_REQUEST", 400);
  const now = look({ from, to, game }); if (now.seen !== seen || copy.prints !== printsOf(to)) refuse("Something was changed meanwhile. Look at the list again.", "CHANGED");
  const want = new Set(keys), offered = new Set(now.items.map(i => i.key)); if (keys.some(k => !offered.has(k))) refuse("That is not in the list any more. Look at it again.", "CHANGED");
  const urls = new Map(), all = everything(from, game, { sent: (dir, was, is) => { if (!urls.has(dir)) urls.set(dir, new Map()); urls.get(dir).set(was, is); } }).filter(t => want.has(t.key));
  const into = (dir, list) => { const options = list.filter(t => /^(rule|thing):/.test(t.key)); for (const t of list) if (!options.includes(t)) t.write(dir); if (options.length) Creator.together(dir, () => { for (const t of options) t.write(dir); }); if (drawings && urls.has(dir)) drawings(dir, urls.get(dir)); };
  const fill = dir => {
    const before = new Set(Creator.validatePack(dir).errors); into(dir, all);
    const wrong = Creator.validatePack(dir).errors.filter(e => !before.has(e)); if (wrong.length) refuse("The campaign could not be used with this in it: " + wrong[0]);
  };
  if (make) { make(fill); return { sent: all.map(t => t.name), left: 0 }; }
  fill(copy.dir);
  const raw = JSON.parse(fs.readFileSync(at(copy.dir, "campaign.json"), "utf8")); Creator.writeJson(at(copy.dir, "campaign.json"), { ...raw, updatedAt: new Date().toISOString() });
  // the Create sessions first: when it stops here they only have more than the library, and the DM can do it again
  const was = new Map(all.map(t => [t.key, t.there(to)])); let left = 0;
  for (const dir of sessions) {
    const mine = all.filter(t => { const has = t.there(dir); if (has === t.is) return false; if (has === was.get(t.key)) return true; left++; return false; });
    into(dir, mine);
  }
  const old = to + ".old-" + crypto.randomBytes(4).toString("hex"); moveFolder(to, old);
  try { moveFolder(copy.dir, to); } catch (e) { moveFolder(old, to); throw e; }
  try { fs.renameSync(old, copy.dir); } catch {} // out of the library, or the library tidies it when it is next read
  return { sent: all.map(t => t.name), left };
}
// The drawings of maps that went into a campaign folder, beside those it has. projects: as map-drafts.js pack() gives them
function writeDrawings(dir, projects) {
  if (!projects.length) return;
  const ids = new Set(projects.map(p => p.id)), travel = Pack.travel(dir);
  Pack.write(dir, [...Pack.read(dir).filter(p => !ids.has(p.id)), ...projects], travel);
}
module.exports = { look, warm, send, writeDrawings };
