"use strict";
// The new interface's frame (docs/new-interface.md): loaded after places.js, and only in a browser that chose it. It will move
// the present panels, whole and with their ids, to where places.js says. For now it marks the page and moves nothing.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else { root.UiShell = factory(); root.UiShell.start(document); }
})(typeof globalThis === "object" ? globalThis : this, function () {
  function start(doc) { doc.body.classList.add("ui-new"); }
  return Object.freeze({ start });
});
