// Navigation only: keep the existing scene and group state intact.
document.getElementById("openPlayerGroups").addEventListener("click", () => {
  if (!isDM()) return;
  sceneOpen(true);
  document.getElementById("lairGroups").scrollIntoView({block:"start"});
});
