// Diabolic VTT - getting around the side panel. Navigation only: no control, panel or game state is changed by it.
// - Buttons with data-scene open the DM's Scene panel at that place; a closed fold-out there is unfolded.
// - The tab bar is a set of tabs for screen readers and the keyboard (docs/ui-design-system.md): one Tab stop, Left and Right
//   (Home, End) move to the next tab and open it. A player's screen skips the DM's tabs.
// - Alt+1 ... Alt+5 (Option on a Mac) choose the tabs in the order of their buttons: the number belongs to the button, so a
//   player's keys for the DM's tabs (Map, Combat) do nothing. Not while typing in a field. These keys use no letter, so the
//   map editor's V W R D N L A X O and the ruler's M are untouched.
// - A status line read out by screen readers names the tab that was opened.
// - Dice, beside Measure above the map, opens Chat at the dice row (no panel of its own: the rolls are Chat's as before).
// - Find, beside Dice, and the / key put the cursor in the Find box at the top of the menu (lookup.js). / does nothing while
//   typing in a field.
(function (root) {
  function openScene(id) {
    if (typeof isDM === "function" && !isDM()) return false;
    const place = document.getElementById(id); if (!place) return false;
    if (typeof DmGuide === "object" && DmGuide && DmGuide.unfold) DmGuide.unfold();
    if (typeof DmModes === "object" && DmModes) DmModes.reveal(place); // a section folded below the mode divider comes back (dm-modes.js)
    if (typeof sceneOpen === "function") sceneOpen(true);
    const fold = place.tagName === "DETAILS" ? place : place.querySelector(":scope > details");
    if (fold) fold.open = true;
    for (let up = place.parentElement; up; up = up.parentElement) if (up.tagName === "DETAILS") up.open = true; // a place inside a closed fold
    if (place.scrollIntoView) place.scrollIntoView({ block: "start" });
    return true;
  }
  // every button with data-scene="<id>" opens the Scene panel at that place
  for (const b of document.querySelectorAll("button[data-scene]")) b.addEventListener("click", () => openScene(b.dataset.scene));

  const dmScreen = () => typeof isDM === "function" && isDM();
  const buttons = () => [...document.querySelectorAll("#tabs button")];
  const mine = b => !(b.classList.contains("dm-only") && !dmScreen()); // a tab this screen has
  // the name on the tab's button for this role, without the unread count
  function tabName(name) {
    const b = buttons().find(x => x.dataset.tab === name); if (!b) return "";
    const part = b.querySelector(dmScreen() ? ".dm-only" : ".player-only");
    return String(part ? part.textContent : b.firstChild ? b.firstChild.textContent : "").trim();
  }
  function announce(name) {
    const line = document.getElementById("tabAnnounce"), label = tabName(name);
    if (line && label) line.textContent = label + " tab open";
  }
  const typing = () => {
    const at = document.activeElement, tag = (at && at.tagName) || "";
    return /^(INPUT|TEXTAREA|SELECT)$/.test(tag) || !!(at && at.isContentEditable);
  };
  // the tab Alt+<digit> asks for, or null; e.code, so the key is the same on every keyboard layout and with Option on a Mac
  function keyTab(e) {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat) return null;
    const m = /^Digit([1-9])$/.exec(e.code || ""); if (!m) return null;
    if (typing()) return null;
    const b = buttons()[Number(m[1]) - 1];
    if (!b || !mine(b)) return null;
    return b.dataset.tab;
  }
  // The tab an arrow key on a tab moves to: names is this screen's tabs in order. Left and Right wrap; Home and End go to the
  // ends. null for any other key.
  function arrowTab(names, current, key) {
    const i = names.indexOf(current), n = names.length; if (!n) return null;
    if (key === "Home") return names[0];
    if (key === "End") return names[n - 1];
    if (key === "ArrowRight") return names[(i + 1 + n) % n];
    if (key === "ArrowLeft") return names[(Math.max(i, 0) - 1 + n) % n];
    return null;
  }
  // what each tab holds, as its tooltip (the same words for both roles; a player sees only their own three tabs)
  const TAB_TIPS = Object.freeze({
    party: "Characters and heroes: sheets, rolls and, for a new player, how to play",
    map: "Maps: choose a room, the grid, walls, lights and what the players see",
    tokens: "Token pictures: put one on the map",
    combat: "Combat: initiative, turns and the monsters in the fight",
    chat: "Chat and dice: messages, rolls and their results",
  });
  // The tab bar's roles, once: tabs on the buttons, a panel for each .tab, linked both ways (showTab in app.js keeps
  // aria-selected and the single Tab stop).
  (function tablist() {
    const bar = document.getElementById("tabs"); if (!bar || !bar.setAttribute) return;
    bar.setAttribute("role", "tablist"); bar.setAttribute("aria-label", "Menu tabs");
    for (const b of buttons()) {
      const name = b.dataset.tab, panel = document.querySelector && document.querySelector(`aside .tab[data-tab="${name}"]`);
      b.id = "tab-" + name; b.setAttribute("role", "tab"); b.setAttribute("type", "button");
      if (TAB_TIPS[name] && b.getAttribute && !b.getAttribute("title")) { b.setAttribute("title", TAB_TIPS[name]); if (b.dataset) b.dataset.tip = TAB_TIPS[name]; } // combat-tab.js puts it back after a fight
      if (panel) { panel.id = "panel-" + name; panel.setAttribute("role", "tabpanel"); panel.setAttribute("aria-labelledby", b.id); b.setAttribute("aria-controls", panel.id); }
    }
  })();
  // the side panel is shown before a tab is opened in it: the drawer on a phone, the menu when it was tucked away
  function showMenu() {
    if (typeof phone === "function" && phone()) { if (typeof drawer === "function") drawer(true); }
    else if (typeof menuOpen === "function" && document.body.classList.contains("menu-closed")) menuOpen(true);
  }
  // the Find box at the top of the menu (lookup.js), with the cursor in it
  function openFind() {
    showMenu();
    const box = document.querySelector && document.querySelector("#lookupQ");
    if (box) { box.focus(); if (box.select) box.select(); }
    return !!box;
  }
  document.addEventListener("keydown", e => {
    const name = keyTab(e);
    if (name) { e.preventDefault(); showMenu(); showTab(name); return; }
    // / anywhere but a field: Find
    if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !typing()) { e.preventDefault(); openFind(); return; }
    // the arrow keys on a tab
    const on = e.target && e.target.closest ? e.target.closest("#tabs button") : null;
    if (!on || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const next = arrowTab(buttons().filter(mine).map(b => b.dataset.tab), on.dataset.tab, e.key); if (!next) return;
    e.preventDefault(); showTab(next);
    const b = buttons().find(x => x.dataset.tab === next); if (b && b.focus) b.focus();
  });
  function openDice() {
    showMenu();
    showTab("chat");
    const row = document.querySelector(".tab.chat .qty");
    if (row && row.scrollIntoView) row.scrollIntoView({ block: "nearest" });
  }
  const dice = document.getElementById("diceBtn");
  if (dice) dice.addEventListener("click", openDice);
  const find = document.getElementById("findBtn");
  if (find) find.addEventListener("click", openFind);
  root.UiNav = { openScene, tabName, announce, keyTab, arrowTab, openDice, openFind };
})(this);
