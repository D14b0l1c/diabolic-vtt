// Diabolic VTT - the player's read-only Campaign block under My hero: the clock and expedition round, the unique Essences
// bottled out of 5, and the titles of the clues the DM has revealed. The server sends a player only these
// (state.campaign: round, essenceCount, revealedClues, and from the campaign ledger its own heroes' candy, bottles and absorbed
// powers, and the ending's stage); the DM's tracker stays in the Scene panel. Redrawn on every update.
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
    // the campaign ledger for this player's own heroes (candy, bottles carried, absorbed powers) and how the night stands
    const short = t => String(t).replace(/^Essence of /, "");
    const line = text => { const d = document.createElement("div"); d.className = "pc-line"; d.textContent = text; box.appendChild(d); };
    for (const [id, h] of Object.entries(c.heroes || {})) {
      const sh = (state.sheets || []).find(s => s.id === id); if (!sh || !h) continue;
      const t = Object.entries(h.treats || {}).filter(([, v]) => v).map(([k, v]) => `${v > 0 ? "+" : ""}${v} ${k === "speed" ? "ft speed" : k === "attack" ? "to attack" : k === "crit" ? "crit range" : k.toUpperCase()}`).join(", ");
      line(`${sh.name}${h.fallen ? " (dead)" : ""}: ${Number(h.candy) || 0} ${Number(h.candy) === 1 ? "Treat" : "Treats"}${t ? " (" + t + ")" : ""}` + ((h.bottles || []).length ? ` · carries ${h.bottles.map(short).join(", ")}` : "") + ((h.absorbed || []).length ? ` · absorbed ${h.absorbed.map(short).join(", ")}` : ""));
    }
    const tricks = Object.entries(c.tricks || {}).filter(([, v]) => v).map(([k, v]) => `${v} ${k === "speed" ? "ft speed" : k === "attack" ? "to attack" : k === "crit" ? "crit range" : k.toUpperCase()}`).join(", ");
    if (tricks) line("Tricks on every monster: " + tricks);
    const f = c.finale;
    if (f) line({ summoned: "🔔 Midnight: the Fifth Toll has rung.", victory: "🌅 Dawn: the shadow is broken.", midnight: "🕛 Midnight: the altar stayed empty.", defeat: "🕯 The last light has faded." }[f.stage] || "");
  }
  return { render };
})();
// drawn with everything else a state update redraws (app.js renderAll)
renderAll = (base => function () { base(); PlayerCampaign.render(); })(renderAll);
