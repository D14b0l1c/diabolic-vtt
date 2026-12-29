"use strict";
// A room of the game takes the newer drawing of it (docs/map-publishing.md, "Bringing a change into the game"): what of the room's setup
// is play and stays, and what was changed in the game by hand. Pure. Setups are those of engine/map-configuration.js, already checked.
const crypto = require("node:crypto");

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
module.exports = { marks, changed, keepPlay };
