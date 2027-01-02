"use strict";
// The frame of the screens (docs/new-interface.md): the last script of a page, after places.js, parts.js, sections.js, library.js, about.js and table.js.
// The page itself says that it has these screens (ui-new on its body, in the HTML) and shows nothing until they are built: on the first screen the
// sections are put round the join card (shell/sections.js), then the page is marked ready, also when the building failed, so that it is never left blank.
// In a game the DM gets a Library and a Settings tab (shell/table.js); the rest of the table comes in a later step.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else { root.UiShell = factory(); root.UiShell.start(document, root); }
})(typeof globalThis === "object" ? globalThis : this, function () {
  function start(doc, win) {
    let built = null;
    try {
      if (win && win.UiTable) win.UiTable.start(doc, win);
      built = win && win.UiSections && win.UiParts ? win.UiSections.start(doc, win, win.UiParts) : null;
    } finally { doc.body.classList.add("ui-ready"); }
    if (built && built.shown) built.shown();
    return built;
  }
  return Object.freeze({ start });
});
