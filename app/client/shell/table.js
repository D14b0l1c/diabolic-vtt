"use strict";
// The game's screen in the new interface (docs/new-interface.md). So far it does two things. A TV gets a screen of its own
// (below). And for the DM: what is about the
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

  // ---------- the TV ----------
  // A screen that only watches (the first screen's link opens it): ?screen=tv in the address, kept by the page over a reload.
  // how long a card of these words stays on a TV: time to read it aloud, between 10 seconds and a minute and a half
  const readTime = words => Math.min(90000, Math.max(10000, 4000 + String(words || "").trim().split(/\s+/).length * 450));
  const isTv = search => new URLSearchParams(search || "").get("screen") === "tv";
  // The whole screen is the map, with whose turn it is, the story cards and what the game announces. Nothing to press shows;
  // a move of the mouse, a touch or a key shows one small way out for a few seconds.
  function tv(doc, win) {
    const $ = s => doc.querySelector(s), body = doc.body;
    if (!isTv(win.location.search)) return null;
    let on = false, hide = 0;
    const out = doc.createElement("div"), words = doc.createElement("span"), leave = doc.createElement("button");
    out.id = "uiTvOut"; out.hidden = true; words.textContent = "This screen only watches. "; leave.type = "button"; leave.textContent = "Leave";
    leave.addEventListener("click", () => { const real = $("#leave"); if (real) real.click(); else win.location.href = win.location.pathname; });
    out.append(words, leave);
    const wake = () => { if (!on) return; out.hidden = false; win.clearTimeout(hide); hide = win.setTimeout(() => { if (!out.contains(doc.activeElement)) out.hidden = true; }, 4000); };
    // "Who is your hero?" is answered for it: it watches. The page's own button is pressed, so the page knows.
    const ask = $("#heroAsk"), watch = () => { const b = on && ask && ask.querySelector('button[data-a="watch"]'); if (b) b.click(); };
    function look() {
      const now = !$("#app").hidden && !body.classList.contains("dm"); // the DM's screen is never a TV
      if (now === on) return; on = now; body.classList.toggle("ui-tv", on);
      if (!on) { out.hidden = true; return; }
      if (!out.parentNode) body.append(out);
      watch(); win.setTimeout(() => win.dispatchEvent(new win.Event("resize")), 50); // the map is fitted to its new room
    }
    // A story card stays long enough to be read aloud, then its own OK is pressed for it: nobody stands at a TV to press it.
    const card = $("#tellCard"); let shown = "", read = 0;
    const turn = () => {
      const ok = on && card && !card.hidden && card.querySelector(".tell-ok"), sig = ok ? card.dataset.sig || "" : "";
      if (sig === shown) return; shown = sig; win.clearTimeout(read);
      if (ok) read = win.setTimeout(() => { shown = ""; const b = on && !card.hidden && card.querySelector(".tell-ok"); if (b) b.click(); }, readTime(card.textContent));
    };
    if (card) new win.MutationObserver(turn).observe(card, { attributes: true, attributeFilter: ["hidden", "data-sig"], childList: true });
    for (const type of ["mousemove", "pointerdown", "keydown"]) doc.addEventListener(type, wake, { passive: true });
    if (ask) new win.MutationObserver(watch).observe(ask, { childList: true, subtree: true });
    new win.MutationObserver(look).observe($("#app"), { attributes: true, attributeFilter: ["hidden"] });
    new win.MutationObserver(look).observe(body, { attributes: true, attributeFilter: ["class"] });
    look();
    return { get on() { return on; } };
  }

  // Asked from the first screen before the game is open: which tab, and what in it, to show when it opens.
  let want = null;
  const open = (tab, show) => { want = TABS.some(t => t.id === tab) ? { tab, show: moved().includes(show) ? show : "" } : null; return !!want; };
  function start(doc, win) {
    tv(doc, win);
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
    // what Play asked to have open when the game opens (the open game's backups): done once, on the DM's screen
    function bring() {
      if (!done || !want || !doc.body.classList.contains("dm") || $("#app").hidden) return;
      const { tab, show } = want, panel = show && $(show); want = null;
      win.showTab(tab);
      // the menu is brought out where it is put away: the drawer on a phone, the folded menu on a wide screen (the page's own buttons)
      const shown = e => e && !e.hidden && e.getClientRects().length > 0, body = doc.body;
      if (shown($("#menuShow"))) $("#menuShow").click();
      if (!body.classList.contains("drawer-open") && shown($("#drawerBtn"))) $("#drawerBtn").click();
      if (panel) { if ("open" in panel) panel.open = true; if (panel.scrollIntoView) panel.scrollIntoView({ block: "start" }); const first = panel.querySelector("summary, button"); if (first) first.focus(); }
    }
    const both = () => { build(); bring(); };
    new win.MutationObserver(both).observe(doc.body, { attributes: true, attributeFilter: ["class"] });
    new win.MutationObserver(both).observe($("#app"), { attributes: true, attributeFilter: ["hidden"] });
    both();
    return { build, get done() { return done; } };
  }
  return Object.freeze({ TABS, moved, isTv, readTime, open, start });
});
