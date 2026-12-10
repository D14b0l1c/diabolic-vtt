// Diabolic VTT - the player's read-only Campaign block under My hero: the clock and expedition round, the unique Essences
// bottled out of 5, and the titles of the clues the DM has revealed. The server sends a player only these
// (state.campaign: round, essenceCount, revealedClues); the DM's tracker stays in the Scene panel. Redrawn on every update.
const PlayerCampaign = (() => {
  const clock = r => {
    const min = 19 * 60 + 30 * r, h = Math.floor(min / 60);
    return `${((h + 11) % 12) + 1}:${String(min % 60).padStart(2, "0")} ${h >= 12 && h < 24 ? "PM" : "AM"}`;
  };
  function render() {
    const box = $("#playerCampaign"); if (!box) return;
    const c = state.campaign;
    if (isDM() || !c) { box.hidden = true; return; }
    const r = Number(c.round) || 0, n = Number(c.essenceCount) || 0, clues = Array.isArray(c.revealedClues) ? c.revealedClues : [];
    box.hidden = false;
    box.innerHTML = `<h3>Campaign</h3>
      <div class="pc-line">🕰 <b data-f="clock"></b> · <span data-f="round"></span></div>
      <div class="pc-line">Essences bottled: <b data-f="ess"></b></div>
      <div class="pc-line">Clues found: <span data-f="none"></span></div><ol class="pc-clues"></ol>`;
    box.querySelector('[data-f="clock"]').textContent = clock(r);
    box.querySelector('[data-f="round"]').textContent = Expedition.roundLabel(r);
    box.querySelector('[data-f="ess"]').textContent = `${n}/5`;
    box.querySelector('[data-f="none"]').textContent = clues.length ? String(clues.length) : "none yet";
    const list = box.querySelector(".pc-clues");
    for (const clue of clues) { const li = document.createElement("li"); li.value = Number(clue.n) || 0; li.textContent = String(clue.title || ""); list.appendChild(li); }
  }
  return { render };
})();
// drawn with everything else a state update redraws (app.js renderAll)
renderAll = (base => function () { base(); PlayerCampaign.render(); })(renderAll);
