// Diabolic VTT - getting around the side panel. Navigation only: no control, panel or game state is changed by it.
// - Buttons with data-scene open the DM's Scene panel at that place; a closed fold-out there is unfolded.
// - Alt+1 ... Alt+5 (Option on a Mac) choose the tabs in the order of their buttons: the number belongs to the button, so a
//   player's keys for the DM's tabs (Map, Combat) do nothing. Not while typing in a field. These keys use no letter, so the
//   map editor's V W R D N L A X O and the ruler's M are untouched.
// - A status line read out by screen readers names the tab that was opened.
// - Dice, beside Measure above the map, opens Chat at the dice row (no panel of its own: the rolls are Chat's as before).
(function (root) {
  function openScene(id) {
    if (typeof isDM === "function" && !isDM()) return false;
    const place = document.getElementById(id); if (!place) return false;
    if (typeof sceneOpen === "function") sceneOpen(true);
    const fold = place.tagName === "DETAILS" ? place : place.querySelector(":scope > details");
    if (fold) fold.open = true;
    if (place.scrollIntoView) place.scrollIntoView({ block: "start" });
    return true;
  }
  // every button with data-scene="<id>" opens the Scene panel at that place
  for (const b of document.querySelectorAll("button[data-scene]")) b.addEventListener("click", () => openScene(b.dataset.scene));

  const dmScreen = () => typeof isDM === "function" && isDM();
  const buttons = () => [...document.querySelectorAll("#tabs button")];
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
  // the tab Alt+<digit> asks for, or null; e.code, so the key is the same on every keyboard layout and with Option on a Mac
  function keyTab(e) {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat) return null;
    const m = /^Digit([1-9])$/.exec(e.code || ""); if (!m) return null;
    const at = document.activeElement, tag = (at && at.tagName) || "";
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag) || (at && at.isContentEditable)) return null;
    const b = buttons()[Number(m[1]) - 1];
    if (!b || (b.classList.contains("dm-only") && !dmScreen())) return null;
    return b.dataset.tab;
  }
  // the side panel is shown before a tab is opened in it: the drawer on a phone, the menu when it was tucked away
  function showMenu() {
    if (typeof phone === "function" && phone()) { if (typeof drawer === "function") drawer(true); }
    else if (typeof menuOpen === "function" && document.body.classList.contains("menu-closed")) menuOpen(true);
  }
  document.addEventListener("keydown", e => {
    const name = keyTab(e); if (!name) return;
    e.preventDefault();
    showMenu();
    showTab(name);
  });
  function openDice() {
    showMenu();
    showTab("chat");
    const row = document.querySelector(".tab.chat .qty");
    if (row && row.scrollIntoView) row.scrollIntoView({ block: "nearest" });
  }
  const dice = document.getElementById("diceBtn");
  if (dice) dice.addEventListener("click", openDice);
  root.UiNav = { openScene, tabName, announce, keyTab, openDice };
})(this);
