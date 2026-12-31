"use strict";
// The game's screen in the new interface (docs/new-interface.md). So far it does one thing, for the DM: what is about the
// library and the server leaves the Characters tab for two tabs of its own, Library and Settings, and the settings of this screen go with them. The panels are moved whole,
// with their ids, so the scripts that fill them work as before. A player's screen is not changed.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(); else root.UiTable = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  // the DM's two new tabs and the panels each takes, in order; a heading stands above a panel that has none of its own
  const TABS = Object.freeze([
    { id: "library", label: "Library", panels: [["#booksBox", ""], ["#workshop", "Homebrew files and collections"]],
      empty: "Rulebooks of this server and the Workshop's collections show here when the server has them. Campaigns, monsters, maps and homebrew are made in Create, on the first screen." },
    { id: "settings", label: "Settings", panels: [["#settingsBox", "This screen"], ["#gameBackups", "This game"], ["#signIns", "People and access"], ["#localAi", "The server"]], empty: "" }
  ].map(Object.freeze));
  const moved = () => TABS.flatMap(t => t.panels.map(([s]) => s));

  function start(doc, win) {
    const $ = s => doc.querySelector(s), bar = $("#tabs"), aside = bar && bar.closest("aside");
    if (!bar || !aside || typeof win.showTab !== "function") return null;
    // The two tabs are made at once, so that the tab this screen had open last is found when the game opens; they are the
    // DM's, as their class says. The panels move when the screen turns out to be the DM's: a player keeps the rulebooks where they are.
    const last = [...aside.querySelectorAll(".tab")].pop(), chat = bar.querySelector('[data-tab="chat"]'), pages = {};
    for (const t of TABS) {
      const button = doc.createElement("button"), page = doc.createElement("div");
      button.type = "button"; button.id = "tab-" + t.id; button.dataset.tab = t.id; button.className = "dm-only ui-added"; button.textContent = t.label; button.tabIndex = -1;
      button.setAttribute("role", "tab"); button.setAttribute("aria-selected", "false"); button.setAttribute("aria-controls", "panel-" + t.id);
      button.addEventListener("click", () => win.showTab(t.id));
      (chat || bar.lastElementChild).before(button);
      page.id = "panel-" + t.id; page.className = "tab dm-only ui-tab"; page.dataset.tab = t.id; page.hidden = true;
      page.setAttribute("role", "tabpanel"); page.setAttribute("aria-labelledby", button.id);
      (pages[TABS[0].id] && t !== TABS[0] ? pages[TABS[0].id] : last).after(page); pages[t.id] = page;
    }
    let done = false;
    function build() {
      if (done || !doc.body.classList.contains("dm")) return;
      done = true;
      for (const t of TABS) {
        for (const [selector, heading] of t.panels) {
          const panel = $(selector); if (!panel) continue;
          if (heading) { const h = doc.createElement("h3"); h.className = "ui-added"; h.textContent = heading; pages[t.id].append(h); }
          pages[t.id].append(panel);
          // in a tab of its own it has no need to be folded, and stays open when the page folds it after a jump
          if (selector === "#settingsBox") { panel.open = true; panel.addEventListener("toggle", () => { if (!panel.open) panel.open = true; }); }
        }
        if (t.empty) { const p = doc.createElement("p"); p.className = "hint ui-added"; p.textContent = t.empty; pages[t.id].append(p); }
      }
    }
    new win.MutationObserver(build).observe(doc.body, { attributes: true, attributeFilter: ["class"] });
    build();
    return { build, get done() { return done; } };
  }
  return Object.freeze({ TABS, moved, start });
});
