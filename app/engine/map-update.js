"use strict";
// A room of the game takes the newer drawing of it (docs/map-publishing.md, "Bringing a change into the game"): what of the room's setup
// is play and stays, and what was changed in the game by hand. Setups are those of
// engine/map-configuration.js, already checked. And the note of an update under way, for a game in files that is stopped in the middle of one.
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const SafeWrite = require("./safe-write.js");

const door = ({ state, locked, secret }) => (state || "closed") + (locked ? " locked" : "") + (secret ? " secret" : "");
// What is remembered of a setup when it is put in: { setup: a digest of all but the doors' state and the DM's regions, doors: { id: state } }
function marks(config) {
  const { map, regions, vision, version, ...rest } = config, plain = JSON.stringify([rest, { ...vision, doors: vision.doors.map(({ state, locked, secret, ...d }) => d) }], (k, v) =>
    (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(n => [n, v[n]])) : v));
  return { setup: crypto.createHash("sha256").update(plain).digest("hex"), doors: Object.fromEntries(config.doorIds.map((id, i) => [id, door(vision.doors[i])])) };
}
// Was the setup changed in the game since then? true also when nothing was remembered: a map of an earlier version.
const changed = (config, had) => !had || !had.setup || !config || marks(config).setup !== had.setup;
// next: the setup of the newer drawing; now: the one in the game; had: what was remembered of the one before. A door of both stays as it is
// at the table, unless the drawing itself has it another way than before. The regions of creature forms, which no drawing has, stay.
function keepPlay(next, now, had) {
  if (!now) return next;
  const doors = next.vision.doors.map((d, i) => {
    const id = next.doorIds[i], j = now.doorIds.indexOf(id), before = had && had.doors && had.doors[id]; if (j < 0 || (before !== undefined && before !== door(d))) return d;
    const { state, locked, secret, ...rest } = d, live = now.vision.doors[j]; return { ...rest, state: live.state, ...(live.locked ? { locked: true } : {}), ...(live.secret ? { secret: true } : {}) };
  });
  return { ...next, vision: { ...next.vision, doors }, ...(now.regions && now.regions.length && !next.regions ? { regions: now.regions } : {}) };
}

// An update writes the setup, then the record of the drawn rooms, then the picture. Before the first of them a note lies in the game's folder,
// with the setup and the record as they were. A server that finds it when it starts was stopped on the way: when the new picture is not
// there, the setup and the record are put back, so a room is always the old one or the new one. (Games in the database need no note.)
const MARK = "map-update-unfinished.json", RECORDS = "map-releases.json";
const print = b => crypto.createHash("sha256").update(b).digest("hex"), text = file => { try { return fs.readFileSync(file, "utf8"); } catch (e) { if (e.code === "ENOENT") return null; throw e; } };
// was, next: the setup's text before (null: none) and after; key: the room's in the record; record: what it had there; old: the picture's bytes
const begin = (dir, { url, picture, old, was, next, key, record }) => SafeWrite.replaceFile(path.join(dir, MARK), JSON.stringify({ schemaVersion: 1, setup: "map-configs/" + print(url) + ".json", was, next: print(next), key, record: record || null, picture: path.relative(dir, picture).split(path.sep).join("/"), old: print(old) }), { mode: 0o600, retries: 20 });
const end = dir => fs.rmSync(path.join(dir, MARK), { force: true });
// true: an update had been cut short, and is taken back. What was changed since the note was written is left alone.
function settle(dir) {
  const noted = text(path.join(dir, MARK)); if (noted === null) return false;
  let n; try { n = JSON.parse(noted); } catch { n = null; }
  const inside = p => typeof p === "string" && !path.isAbsolute(p) && !p.split(/[\\/]/).includes("..");
  if (!n || n.schemaVersion !== 1 || !inside(n.picture) || !/^map-configs\/[0-9a-f]{64}\.json$/.test(n.setup)) { end(dir); return false; }
  const setup = path.join(dir, n.setup), now = text(setup); let bytes = null; try { bytes = fs.readFileSync(path.join(dir, n.picture)); } catch (e) { if (e.code !== "ENOENT") throw e; }
  const undo = bytes !== null && print(bytes) === n.old && now !== null && print(now) === n.next && now !== n.was;
  if (undo) {
    const file = path.join(dir, RECORDS), kept = text(file); let all = null; try { all = JSON.parse(kept); } catch {}
    if (all && typeof all === "object" && !Array.isArray(all)) { const { [n.key]: gone, ...rest } = all; SafeWrite.replaceFile(file, JSON.stringify(n.record ? { ...rest, [n.key]: n.record } : rest), { retries: 20 }); }
    if (n.was === null) fs.rmSync(setup, { force: true }); else SafeWrite.replaceFile(setup, n.was, { retries: 20 }); // last: until then the note is not settled
  }
  end(dir); return undo;
}
// every game of a data folder, before anything reads them
function settleAll(data, say) {
  let games = []; try { games = fs.readdirSync(path.join(data, "games")); } catch {}
  for (const dir of [data, ...games.filter(g => !g.startsWith(".")).map(g => path.join(data, "games", g))])
    try { if (settle(dir)) say("An update of a drawn room had been cut short: the room is as it was before it."); } catch (e) { if (e.code !== "ENOTDIR") say("An unfinished update of a drawn room could not be taken back: " + e.message); }
}
// What a DM was asked about, in short: sent with the question and back with the yes, so that a yes never covers a change made after the question.
const seen = what => print(JSON.stringify(what)).slice(0, 32), SEEN = /^[0-9a-f]{32}$/;
module.exports = { MARK, SEEN, seen, marks, changed, keepPlay, begin, end, settle, settleAll };
