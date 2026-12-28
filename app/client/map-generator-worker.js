"use strict";
// Makes a map (engine/map-generators.js) beside the drawing page, so that the page goes on answering and can stop it. It is sent
// { scene, ask, kits } and answers { percent } as it goes and { done } or { failed } at the end. It reads and saves nothing.
importScripts("/engine/map-grid.js", "/engine/scene-geometry.js", "/engine/scene-model.js", "/engine/scene-commands.js", "/engine/environment.js", "/engine/map-noise.js", "/engine/map-reach.js", "/engine/map-generators.js");
self.onmessage = ev => {
  const { scene, ask, kits } = ev.data;
  try { self.postMessage({ done: MapGenerators.propose(scene, ask, kits, percent => self.postMessage({ percent })) }); }
  catch (e) { self.postMessage({ failed: e.code ? e.message : "The map could not be made." }); }
};
