// Diabolic VTT - ways from the side panel's tabs to the DM's Scene panel. Navigation only: the Scene panel's own controls and
// the game state are not touched; a closed fold-out at the place opened is unfolded so its controls can be seen.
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
  root.UiNav = { openScene };
})(this);
