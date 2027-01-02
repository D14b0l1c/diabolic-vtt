// The new screens (docs/new-interface.md): which pages have them and what each of those pages loads for them, in this order.
// The pages name the style sheet and the scripts themselves; tests hold them to this list. Pure: no state, no I/O.
"use strict";
const FOLDER = "/shell/", STYLE = "shell/shell.css";
const SCRIPTS = Object.freeze(["shell/places.js","shell/parts.js","shell/sections.js","shell/library.js","shell/about.js","shell/table.js","shell/shell.js"]);
const PAGES = Object.freeze(["index.html", "characters.html", "maps.html", "monsters.html", "homebrew.html", "campaign.html"]);

module.exports = { FOLDER, STYLE, SCRIPTS, PAGES };
