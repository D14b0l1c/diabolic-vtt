"use strict";
// The game's screen in the new interface (docs/new-interface.md), one role at a time. A TV gets a screen of its own. The DM:
// what is about the library and the server leaves the Characters tab for two tabs of its own, Library and Settings. A player:
// the journal and the party's things get tabs of their own, and a bar under the map leads to each thing a hero does. The
// panels are moved whole, with their ids, so the scripts that fill them work as before.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(); else root.UiTable = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  // the DM's two new tabs and the panels each takes, in order; a heading stands above a panel that has none of its own
  const TABS = Object.freeze([
    { id: "library", label: "Library", panels: [["#booksBox", ""], ["#homebrewShelf", ""], ["#workshop", "Homebrew files and collections"]],
      empty: "Rulebooks of this server and the Workshop's collections show here when the server has them. Campaigns, monsters, maps and homebrew are made in Create, on the first screen." },
    { id: "settings", label: "Settings", panels: [["#settingsBox", "This screen"], ["#gameBackups", "This game"], ["#signIns", "People and access"], ["#localAi", "The server"]], empty: "" }
  ].map(Object.freeze));
  const moved = () => TABS.flatMap(t => t.panels.map(([s]) => s));
  // The DM's table: the Scene panel, which stood left of the map, is the first tab of the one panel on the right, and the
  // tools above the map stand in a column on its left, with Library and Settings (their tabs leave the row).
  const DESK = Object.freeze({ id: "scene", label: "Scene", panel: "#scene" });
  // a player's two new tabs: what was told and found, and what the party holds together; My hero keeps the hero alone
  const SEAT = Object.freeze([
    { id: "journal", label: "Journal", panels: [["#playerJournal", ""], ["#playerGuide", ""], ["#howTo", ""], ["#booksBox", ""], ["#homebrewShelf", ""]], empty: "" },
    { id: "group", label: "Party", panels: [["#playerParty", ""]], empty: "" }
  ].map(Object.freeze));
  // The bar under a player's map: each button brings one part of the side panel into view. sec is a folded part of My hero by
  // its heading (it is opened), show any other part (unfold: its first folded list is opened); a part the hero does not
  // have (Spells) gets no button.
  const ACTIONS = Object.freeze([
    { id: "hero", label: "My hero", tab: "party", show: "#myHero" },
    { id: "fight", label: "Fight", tab: "party", sec: "Fight" },
    { id: "spells", label: "Spells", tab: "party", sec: "Spells" },
    { id: "roll", label: "Roll", tab: "party", sec: "Roll a die" },
    { id: "try", label: "Try something", tab: "party", sec: "Try something" },
    { id: "items", label: "Items", tab: "party", show: "#heroItems" },
    { id: "journal", label: "Journal", tab: "journal", show: "#playerJournal", unfold: true },
    { id: "group", label: "Party", tab: "group", show: "#playerParty", unfold: true },
    { id: "chat", label: "Chat", tab: "chat", show: "#msg" }
  ].map(Object.freeze));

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

  // ---------- a player's seat ----------
  // The bar under the map. It shows while this screen plays a hero; a press brings the menu out, opens the tab and the part,
  // and puts the keyboard there. Nothing of the page is replaced: every part stays where the page's scripts fill it.
  const partOf = (doc, a) => (a.sec ? [...doc.querySelectorAll("#myHero details.mh-sec")].find(d => String(d.dataset.sec || "").startsWith(a.sec)) : doc.querySelector(a.show)) || null;
  function seat(doc, win, out) {
    const $ = s => doc.querySelector(s), col = $("#stageCol"), hero = $("#myHero"); if (!col || !hero || $("#uiActions")) return null;
    const nav = doc.createElement("nav"); nav.id = "uiActions"; nav.className = "player-only"; nav.setAttribute("aria-label", "What your hero can do"); nav.hidden = true;
    const buttons = ACTIONS.map(a => {
      const b = doc.createElement("button"); b.type = "button"; b.dataset.act = a.id; b.textContent = a.label;
      b.addEventListener("click", () => {
        out(); win.showTab(a.tab);
        const part = partOf(doc, a); if (!part) return;
        if (a.sec) part.open = true;
        if (a.unfold) { const d = part.querySelector("details"); if (d) d.open = true; }
        if (part.scrollIntoView) part.scrollIntoView({ block: "start" });
        const to = part.matches("input, button") ? part : part.querySelector("summary, button, input, select, a[href]"); if (to) to.focus({ preventScroll: true });
      });
      nav.append(b); return b;
    });
    col.append(nav);
    const playing = () => { try { return typeof win.playing === "function" && !!win.playing(); } catch { return false; } };
    function look() {
      const on = playing() && !doc.body.classList.contains("ui-tv"), was = !nav.hidden;
      nav.hidden = !on; doc.body.classList.toggle("ui-seat", on);
      ACTIONS.forEach((a, i) => { buttons[i].hidden = !!a.sec && !partOf(doc, a); });
      if (on !== was) win.setTimeout(() => win.dispatchEvent(new win.Event("resize")), 50); // the map is fitted to its new room
    }
    new win.MutationObserver(look).observe(hero, { childList: true });
    new win.MutationObserver(look).observe(doc.body, { attributes: true, attributeFilter: ["class"] });
    // The drawer stands on the bar, however tall the bar is: a browser that draws its scrollbars takes room for one in it.
    const tall = () => { const h = nav.offsetHeight; if (h) doc.body.style.setProperty("--ui-bar", h + "px"); else doc.body.style.removeProperty("--ui-bar"); };
    if (typeof win.ResizeObserver === "function") new win.ResizeObserver(tall).observe(nav);
    look();
    return nav;
  }

  // ---------- the DM's table ----------
  // The page's scripts open the Scene panel by sceneOpen(true), many of them only when it is hidden, and then scroll to what
  // they put there. So the panel keeps saying it is hidden, and sceneOpen opens its tab instead, at once, with the menu out.
  // One caller is left out: choosing Combat opens the Combat tab and then asks for the Scene panel beside it; with one panel
  // the Combat tab stays.
  function desk(doc, win, pages, out) {
    const $ = s => doc.querySelector(s), scene = $(DESK.panel), dock = $("#dock"), bar = $("#tabs");
    if (!scene || !dock || !pages[DESK.id] || typeof win.sceneOpen !== "function") return null;
    pages[DESK.id].append(scene);
    scene.hidden = true; doc.body.classList.remove("scene-open"); doc.body.classList.add("ui-desk");
    const show = $("#sceneShow"); if (show) show.hidden = true;
    // Library and Settings: from the tab row to the tools
    const rail = TABS.map(t => {
      const b = doc.createElement("button"); b.type = "button"; b.id = "uiRail-" + t.id; b.className = "mini dm-only ui-added"; b.textContent = t.label; b.setAttribute("aria-pressed", "false");
      b.title = t.id === "library" ? "Rulebooks and homebrew collections" : "This screen, backups, sign-ins and the server";
      b.addEventListener("click", () => { win.showTab(t.id); out(); });
      dock.append(b); return b;
    });
    const row = () => [...bar.querySelectorAll("button")].filter(b => b.getClientRects().length > 0);
    const paint = () => {
      const now = (bar.querySelector('button[aria-selected="true"]') || { dataset: {} }).dataset.tab;
      rail.forEach((b, i) => b.setAttribute("aria-pressed", String(TABS[i].id === now)));
      // the row keeps one Tab stop when the open tab's button is not in it (Library, Settings)
      const shown = row(); if (shown.length && !shown.some(b => b.tabIndex === 0)) shown[0].tabIndex = 0;
    };
    // the arrow keys walk the tabs that show; the page's own walk would also stop at the three that left the row
    doc.addEventListener("keydown", e => {
      const on = e.target && e.target.closest ? e.target.closest("#tabs button") : null;
      if (!on || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const shown = row(), i = shown.indexOf(on), n = shown.length; if (i < 0) return;
      const to = e.key === "ArrowRight" ? shown[(i + 1) % n] : e.key === "ArrowLeft" ? shown[(i - 1 + n) % n] : e.key === "Home" ? shown[0] : e.key === "End" ? shown[n - 1] : null;
      if (!to) return;
      e.preventDefault(); e.stopPropagation(); win.showTab(to.dataset.tab); to.focus();
    }, true);
    // Tokens: from a tab of its own into the Map tab, folded; whatever asks for the Tokens tab gets it there, open
    const tokens = bar.querySelector('[data-tab="tokens"]'), tokensPage = tokens && [...doc.querySelectorAll("aside .tab")].find(t => t.dataset.tab === "tokens"), mapPage = [...doc.querySelectorAll("aside .tab")].find(t => t.dataset.tab === "map");
    let fold = null;
    if (tokensPage && mapPage) {
      fold = doc.createElement("details"); fold.id = "uiTokens"; fold.className = "ui-added";
      const sum = doc.createElement("summary"); sum.textContent = "Tokens"; fold.append(sum, ...tokensPage.childNodes); mapPage.append(fold);
    }
    const tab = win.showTab; let last = "", fresh = false;
    win.showTab = name => {
      const asked = name; if (name === "tokens" && fold) { name = "map"; fold.open = true; }
      tab(name); if (asked === "tokens" && fold && fold.scrollIntoView) fold.scrollIntoView({ block: "start" }); last = name; fresh = true; Promise.resolve().then(() => { fresh = false; }); paint();
    };
    if (fold && (bar.querySelector('button[aria-selected="true"]') || { dataset: {} }).dataset.tab === "tokens") win.showTab("tokens");
    win.sceneOpen = open => { if (!open || (fresh && last === "combat")) return; win.showTab(DESK.id); out(); };
    paint();
    win.setTimeout(() => win.dispatchEvent(new win.Event("resize")), 50); // the map is fitted to its new room
    return scene;
  }

  // Asked from the first screen before the game is open: which tab, and what in it, to show when it opens.
  let want = null;
  const open = (tab, show) => { want = TABS.some(t => t.id === tab) ? { tab, show: moved().includes(show) ? show : "" } : null; return !!want; };
  function start(doc, win) {
    tv(doc, win);
    const $ = s => doc.querySelector(s), bar = $("#tabs"), aside = bar && bar.closest("aside");
    if (!bar || !aside || typeof win.showTab !== "function") return null;
    // The tabs are made at once, so that the tab this screen had open last is found when the game opens; whose they are their
    // class says. The panels move when the screen turns out to be the DM's or a player's.
    const last = [...aside.querySelectorAll(".tab")].pop(), chat = bar.querySelector('[data-tab="chat"]'), pages = {};
    const make = (t, who, after, first) => {
      const button = doc.createElement("button"), page = doc.createElement("div");
      button.type = "button"; button.id = "tab-" + t.id; button.dataset.tab = t.id; button.className = who + " ui-added"; button.textContent = t.label; button.tabIndex = -1;
      button.setAttribute("role", "tab"); button.setAttribute("aria-selected", "false"); button.setAttribute("aria-controls", "panel-" + t.id);
      button.addEventListener("click", () => win.showTab(t.id));
      if (first) bar.prepend(button); else (chat || bar.lastElementChild).before(button);
      page.id = "panel-" + t.id; page.className = "tab " + who + " ui-tab"; page.dataset.tab = t.id; page.hidden = true;
      page.setAttribute("role", "tabpanel"); page.setAttribute("aria-labelledby", button.id);
      after.after(page); pages[t.id] = page; return page;
    };
    let at = last;
    at = make(DESK, "dm-only", at, true);
    for (const t of TABS) at = make(t, "dm-only", at);
    for (const t of SEAT) at = make(t, "player-only", at);
    const fill = list => {
      for (const t of list) {
        for (const [selector, heading] of t.panels) {
          const panel = $(selector); if (!panel) continue;
          if (heading) { const h = doc.createElement("h3"); h.className = "ui-added"; h.textContent = heading; pages[t.id].append(h); }
          pages[t.id].append(panel);
          // in a tab of its own it has no need to be folded, and stays open when the page folds it after a jump
          if (selector === "#settingsBox") { panel.open = true; panel.addEventListener("toggle", () => { if (!panel.open) panel.open = true; }); }
        }
        if (t.empty) { const p = doc.createElement("p"); p.className = "hint ui-added"; p.textContent = t.empty; pages[t.id].append(p); }
      }
    };
    const tabNow = () => { const b = bar.querySelector('button[aria-selected="true"]'); return b ? b.dataset.tab : ""; };
    let done = false, whose = "";
    function build() {
      if (done || $("#app").hidden) return;
      const dm = doc.body.classList.contains("dm");
      done = true; whose = dm ? "dm" : "player";
      fill(dm ? TABS : SEAT);
      // a tab of the other role, kept by this browser from before, has nothing in it: the role's first tab instead
      if ((dm ? SEAT : [DESK, ...TABS]).some(t => t.id === tabNow())) win.showTab(dm ? "map" : "party");
      if (dm) desk(doc, win, pages, out); else seat(doc, win, out);
    }
    // the menu is brought out where it is put away: the drawer on a phone, the folded menu on a wide screen (the page's own buttons)
    const shown = e => !!e && !e.hidden && e.getClientRects().length > 0;
    function out() {
      if (shown($("#menuShow"))) $("#menuShow").click();
      if (!doc.body.classList.contains("drawer-open") && shown($("#drawerBtn"))) $("#drawerBtn").click();
    }
    // what Play asked to have open when the game opens (the open game's backups): done once, on the DM's screen
    function bring() {
      if (!done || !want || whose !== "dm" || !doc.body.classList.contains("dm") || $("#app").hidden) return;
      const { tab, show } = want, panel = show && $(show); want = null;
      win.showTab(tab); out();
      if (panel) { if ("open" in panel) panel.open = true; if (panel.scrollIntoView) panel.scrollIntoView({ block: "start" }); const first = panel.querySelector("summary, button"); if (first) first.focus(); }
    }
    const both = () => { build(); bring(); };
    new win.MutationObserver(both).observe(doc.body, { attributes: true, attributeFilter: ["class"] });
    new win.MutationObserver(both).observe($("#app"), { attributes: true, attributeFilter: ["hidden"] });
    both();
    return { build, get done() { return done; }, get whose() { return whose; } };
  }
  return Object.freeze({ TABS, SEAT, ACTIONS, DESK, moved, isTv, readTime, open, start });
});
