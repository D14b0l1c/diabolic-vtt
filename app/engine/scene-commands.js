"use strict";
// Edits of a drawn room (engine/scene-model.js) as commands, for the page and the server. Pure: apply() leaves the drawing it is
// given alone and answers the new one, the commands that take it back, and the ids that changed. A batch succeeds or fails as a
// whole. docs/map-scenes.md lists the commands.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./scene-model.js"));
  else root.SceneCommands = factory(root.SceneModel);
})(typeof globalThis === "object" ? globalThis : this, function (SceneModel) {
  const MAX_COMMANDS = 2500;
  const { SceneError } = SceneModel;
  const fail = (code, message, ...ids) => { throw new SceneError(code, message, ids); };
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const isRecord = o => !!o && typeof o === "object" && !Array.isArray(o);

  function fields(c, required, optional = []) {
    for (const k of Object.keys(c)) if (k !== "type" && !required.includes(k) && !optional.includes(k)) fail("BAD_COMMAND", c.type + " has an unknown field: " + k + ".");
    for (const k of required) if (!own(c, k)) fail("BAD_COMMAND", c.type + " has no " + k + ".");
  }
  function place(v, length, type) {
    if (v === undefined) return length;
    if (!Number.isInteger(v) || v < 0 || v > length) fail("BAD_COMMAND", type + ": index must be a whole number from 0 to " + length + ".");
    return v;
  }
  const at = (list, id, what) => {
    const i = list.findIndex(x => x.id === id);
    if (i < 0) fail("NOT_THERE", "There is no " + what + " " + String(id).slice(0, 40) + " in this drawing.", String(id).slice(0, 40));
    return i;
  };
  // set and unset on a copy, and what puts the old values back
  function patched(old, c, locked) {
    const set = own(c, "set") ? c.set : {}, unset = own(c, "unset") ? c.unset : [];
    if (!isRecord(set) || !Array.isArray(unset) || !unset.every(k => typeof k === "string")) fail("BAD_COMMAND", c.type + ": set is an object and unset a list of names.");
    const names = [...Object.keys(set), ...unset];
    if (!names.length || new Set(names).size !== names.length) fail("BAD_COMMAND", c.type + " must name each field it changes once.");
    if (names.some(k => locked.includes(k) || k === "__proto__")) fail("BAD_COMMAND", c.type + " cannot change " + locked.join(" or ") + ".");
    const next = { ...old, ...set }, back = { set: {}, unset: [] };
    for (const k of unset) delete next[k];
    for (const k of names) if (own(old, k)) back.set[k] = old[k]; else back.unset.push(k);
    return { next, back };
  }

  // Each takes the working copy s, the command and touch(entity); it changes s and answers the command that undoes it.
  const COMMANDS = {
    addEntity(s, c, touch) {
      fields(c, ["entity"], ["index"]);
      if (!isRecord(c.entity)) fail("BAD_COMMAND", "addEntity: entity must be an object.");
      s.entities.splice(place(c.index, s.entities.length, c.type), 0, c.entity); touch(c.entity);
      return { type: "removeEntity", id: c.entity.id };
    },
    changeEntity(s, c, touch) {
      fields(c, ["id"], ["set", "unset"]);
      const i = at(s.entities, c.id, "thing"), old = s.entities[i], { next, back } = patched(old, c, ["id", "kind"]);
      touch(old); s.entities[i] = next; touch(next);
      return { type: "changeEntity", id: c.id, ...back };
    },
    moveOpening(s, c, touch) {
      fields(c, ["id", "offsetTicks"]);
      if (s.entities[at(s.entities, c.id, "thing")].kind !== "opening") fail("BAD_COMMAND", c.id + " is not a door or a window.", c.id);
      return COMMANDS.changeEntity(s, { type: "changeEntity", id: c.id, set: { offsetTicks: c.offsetTicks } }, touch);
    },
    // what hangs on it (a wall's doors) must go in the same batch, or the drawing is refused: nothing is deleted unasked
    removeEntity(s, c, touch) {
      fields(c, ["id"]);
      const index = at(s.entities, c.id, "thing"), [entity] = s.entities.splice(index, 1); touch(entity);
      return { type: "addEntity", entity, index };
    },
    orderEntity(s, c, touch) {
      fields(c, ["id", "index"]);
      const from = at(s.entities, c.id, "thing"), [entity] = s.entities.splice(from, 1); touch(entity);
      s.entities.splice(place(c.index, s.entities.length, c.type), 0, entity);
      return { type: "orderEntity", id: c.id, index: from };
    },
    addLayer(s, c) {
      fields(c, ["layer"], ["index"]);
      if (!isRecord(c.layer)) fail("BAD_COMMAND", "addLayer: layer must be an object.");
      s.layers.splice(place(c.index, s.layers.length, c.type), 0, c.layer);
      return { type: "removeLayer", id: c.layer.id };
    },
    changeLayer(s, c) {
      fields(c, ["id"], ["set", "unset"]);
      const i = at(s.layers, c.id, "layer"), { next, back } = patched(s.layers[i], c, ["id"]);
      s.layers[i] = next;
      return { type: "changeLayer", id: c.id, ...back };
    },
    removeLayer(s, c) {
      fields(c, ["id"]);
      const index = at(s.layers, c.id, "layer"), [layer] = s.layers.splice(index, 1);
      return { type: "addLayer", layer, index };
    },
    // the light, the heights and the grid of the whole room, and how the computer made it
    changeRoom(s, c) {
      fields(c, [], ["set", "unset"]);
      const room = {}; for (const k of ["grid", "frame", "environmentId", "ambient", "background", "generated"]) if (own(s, k)) room[k] = s[k];
      const { next, back } = patched(room, c, ["schemaVersion", "boardId", "role", "packRefs", "layers", "entities"]);
      if ((next.grid !== room.grid || next.background !== room.background) && s.entities.length) fail("GRID_IN_USE", "The grid and the picture under it can change only while nothing is drawn on them.");
      for (const k of Object.keys(room)) delete s[k];
      Object.assign(s, next);
      return { type: "changeRoom", ...back };
    },
    setPacks(s, c) {
      fields(c, ["packRefs"]);
      const old = s.packRefs; s.packRefs = c.packRefs;
      return { type: "setPacks", packRefs: old };
    },
  };

  // scene: a checked drawing. commands: 1 to 2500 of the above, done in order; only the drawing they end with has to be right.
  function apply(scene, commands) {
    if (!Array.isArray(commands) || !commands.length || commands.length > MAX_COMMANDS) fail("BAD_COMMAND", "Send 1 to " + MAX_COMMANDS + " commands at a time.");
    const s = { ...scene, layers: scene.layers.slice(), entities: scene.entities.slice() }, inverse = [], changed = new Set();
    const touch = e => {
      const layer = s.layers.find(l => l.id === e.layerId);
      if (layer && layer.locked) fail("LAYER_LOCKED", "The layer " + layer.id + " is locked.", ...(typeof e.id === "string" ? [e.id] : []));
      changed.add(e.id); if (e.kind === "opening") changed.add(e.parentId); // the wall looks different too
    };
    for (const c of commands) {
      if (!isRecord(c) || typeof c.type !== "string" || !own(COMMANDS, c.type)) fail("BAD_COMMAND", "A command's type is one of " + Object.keys(COMMANDS).join(", ") + ".");
      inverse.unshift(COMMANDS[c.type](s, c, touch));
    }
    return { scene: SceneModel.validateScene(s), inverse, changedIds: [...changed].sort() };
  }

  return Object.freeze({ MAX_COMMANDS, TYPES: Object.freeze(Object.keys(COMMANDS)), apply });
});
