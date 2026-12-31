"use strict";
// The new interface's frame (docs/new-interface.md): loaded after places.js, parts.js and sections.js, and only in a browser
// that did not go back to the old screens. It marks the page and, on the first screen, puts the five sections round the join card (shell/sections.js).
// In a game the screens are still the present ones: the table comes in a later step.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else { root.UiShell = factory(); root.UiShell.start(document, root); }
})(typeof globalThis === "object" ? globalThis : this, function () {
  function start(doc, win) {
    doc.body.classList.add("ui-new");
    return win && win.UiSections && win.UiParts ? win.UiSections.start(doc, win, win.UiParts) : null;
  }
  return Object.freeze({ start });
});
