// The new interface beside the present one (docs/new-interface.md). On unless the server is started with NEW_UI=0: the
// pages below get one more script, which lets each browser choose. With NEW_UI=0 every page is sent as it is in client/, byte
// for byte, and the new interface's own files are not served. Pure: no state, no I/O.
"use strict";
const VARIABLE = "NEW_UI", FOLDER = "/shell/", LOADER = `<script src="${FOLDER.slice(1)}choice.js"></script>\n`;
const PAGES = Object.freeze(["index.html", "characters.html", "maps.html", "monsters.html", "homebrew.html", "campaign.html"]);

// Only 0 switches it off; a variable that is not set or is empty (Docker Compose passes an empty one on) leaves it on.
const enabled = env => String(env[VARIABLE] === undefined ? "" : env[VARIABLE]).trim() !== "0";
// rel: a path as asked for, without the first slash
const takesLoader = rel => PAGES.includes(rel);
// The page with the loader as its last script, so that it runs after everything it may move.
function withLoader(html) {
  const at = html.lastIndexOf("</body>");
  return at < 0 ? html : html.slice(0, at) + LOADER + html.slice(at);
}

module.exports = { VARIABLE, FOLDER, LOADER, PAGES, enabled, takesLoader, withLoader };
