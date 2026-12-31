"use strict";
// Which interface this browser shows (docs/new-interface.md). The server adds this script to the pages only when it was started
// with NEW_UI=1. Then the new screens are what every browser gets; "Back to the old screens" is remembered in this browser
// alone and sends nothing. ?ui=old in the address always leads back, also when a new screen does not work.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else { root.UiChoice = factory(); root.UiChoice.start(document, window); }
})(typeof globalThis === "object" ? globalThis : this, function () {
  const KEY = "dvtt-ui", SCRIPTS = Object.freeze(["shell/places.js", "shell/parts.js", "shell/sections.js", "shell/library.js", "shell/about.js", "shell/table.js", "shell/shell.js"]), STYLE = "shell/shell.css";
  const read = store => { try { return store.getItem(KEY) === "old" ? "old" : "new"; } catch { return "new"; } };
  // the new screens are no entry at all, so only a browser that went back keeps something; false: this browser keeps nothing
  const write = (store, choice) => { try { if (choice === "old") store.setItem(KEY, "old"); else store.removeItem(KEY); return true; } catch { return false; } };
  // ?ui=old or ?ui=new in the address; anything else says nothing
  const asked = search => { const v = new URLSearchParams(search || "").get("ui"); return v === "old" || v === "new" ? v : null; };

  function offer(doc, win, choice) {
    const line = doc.createElement("p"), button = doc.createElement("button"), note = doc.createElement("span");
    line.id = "uiChoice"; line.className = "hint";
    button.type = "button"; button.className = "ghost mini"; button.textContent = choice === "new" ? "Back to the old screens" : "Try the new screens";
    note.setAttribute("role", "status");
    note.textContent = choice === "new" ? " The new screens are being built. Until a part is ready it looks as before." : "";
    button.addEventListener("click", () => {
      const to = choice === "new" ? "old" : "new", url = new win.URL(win.location.href);
      // the button's choice, not the address's; a browser that keeps nothing carries the choice in the address instead
      if (write(win.localStorage, to)) url.searchParams.delete("ui"); else url.searchParams.set("ui", to);
      if (url.href === win.location.href) win.location.reload(); else win.location.replace(url.href);
    });
    line.append(button, note);
    return line;
  }
  function start(doc, win) {
    let store = null; try { store = win.localStorage; } catch {}
    const want = asked(win.location.search);
    if (want) write(store, want);
    const choice = want || read(store);
    // on the first screen and, in a game, with the settings of this screen; on a builder's page at its end
    const homes = ["#join", "#settingsBox"].map(s => doc.querySelector(s)).filter(Boolean);
    for (const home of homes.length ? homes : [doc.querySelector("main") || doc.body]) { const line = offer(doc, win, choice); if (home.id === "settingsBox") line.id = "uiChoiceTable"; home.append(line); }
    if (choice !== "new") return choice;
    const css = doc.createElement("link"); css.rel = "stylesheet"; css.href = STYLE; doc.head.append(css);
    for (const src of SCRIPTS) { const s = doc.createElement("script"); s.src = src; s.async = false; doc.body.append(s); }
    return choice;
  }
  return Object.freeze({ KEY, SCRIPTS, STYLE, read, write, asked, start });
});
