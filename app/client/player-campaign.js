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
    if (f) line({ summoned: "🔔 Midnight: the Fifth Toll has rung.", victory: "🌅 Dawn: the shadow is broken.", midnight: "🕛 Midnight: the altar stayed empty.", defeat: "🕯 The last light has faded.", dawn: "🌄 6:00 AM: dawn broke with the villain still standing. The souls of the mansion stay trapped." }[f.stage] || "");
    if (f && f.stage === "summoned" && f.dawn) line(dawnLine(f.dawn));
    collections(box, c);
  }
  // the dawn countdown after the toll: "Until dawn: 3:30 AM · final round 8 of 12 · 5 rounds left"
  function dawnLine(d) {
    const left = Number(d.left) || 0;
    return `🌄 Until dawn: ${d.time} · final round ${Math.min(d.of, d.done + 1)} of ${d.of} · ${left} ${left === 1 ? "round" : "rounds"} left. Defeat the villain before 6:00 AM.`;
  }
  // My Treats (each of this player's heroes), the party's Shared Tricks and the Essences discovered so far, as thumbnails
  // that open their card (client/card-reveal.js); a missing picture leaves the name.
  function collections(box, c) {
    if (typeof CardReveal !== "object") return;
    const recent = c.recentCandy || [], names = c.names || {};
    const strip = (title, items) => {
      if (!items.length) return;
      const d = document.createElement("div"); d.className = "pc-strip";
      const h = document.createElement("div"); h.className = "pc-line"; h.textContent = title; d.appendChild(h);
      const ul = document.createElement("ul"); ul.className = "pc-thumbs";
      for (const it of items) {
        const li = document.createElement("li"); li.className = "pc-thumb" + (it.cls ? " " + it.cls : ""); li.tabIndex = 0; li.title = it.title || it.label;
        const img = document.createElement("img"); img.src = it.src; img.alt = it.label; img.setAttribute("data-pic", ""); li.appendChild(img);
        const s = document.createElement("span"); s.textContent = it.label; li.appendChild(s);
        if (it.n > 1) { const b = document.createElement("b"); b.textContent = "×" + it.n; li.appendChild(b); }
        const open = () => CardReveal.show(document, it.card);
        li.addEventListener("click", open); li.addEventListener("keydown", ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); open(); } });
        ul.appendChild(li);
      }
      d.appendChild(ul); box.appendChild(d);
    };
    const candyCard = (name, trick, heroName) => { const r = [...recent].reverse().find(x => x.name === name); return { kind: "candy", name, trick, heroName: heroName || (r && (names[r.heroId] || "a hero")) || "", dice: "", effect: r ? CardReveal.effect(r) : "" }; };
    for (const [id, h] of Object.entries(c.heroes || {})) {
      const sh = (state.sheets || []).find(s => s.id === id); if (!sh || !h) continue;
      strip(`🍬 ${sh.name}'s Treats`, Object.entries(h.treatNames || {}).map(([n, k]) => ({ label: n, n: k, src: CardReveal.candyPicture(n), card: candyCard(n, false, sh.name) })));
    }
    strip("🎃 Shared Tricks", Object.entries(c.trickNames || {}).map(([n, k]) => ({ label: n, n: k, cls: "trick", src: CardReveal.candyPicture(n), card: candyCard(n, true) })));
    const byType = new Map();
    for (const x of c.found || []) (byType.get(x.type) || byType.set(x.type, []).get(x.type)).push(x);
    strip(`🧪 Essences discovered (${Number(c.essenceCount) || 0}/5 bottled)`, [...byType].map(([type, list]) => {
      const last = list[list.length - 1], states = list.map(x => (CardReveal.STATUS[x.status] || x.status) + (x.holder && (x.status === "bottled" || x.status === "absorbed") ? " (" + (names[x.holder] || "a hero") + ")" : ""));
      const mine = list.find(x => x.buff);
      return { label: type.replace(/^Essence of /, ""), title: type + ": " + states.join(", "), n: list.length, cls: "pc-ess " + (list.some(x => x.status === "bottled" || x.status === "absorbed") ? last.status : "gone " + last.status),
        src: CardReveal.essencePicture(type), card: { kind: "essence", reveal: false, name: type, status: (mine || last).status, holderName: (mine || last).holder ? names[(mine || last).holder] || "" : "", visual: (list.find(x => x.visual) || {}).visual || "", buff: mine ? mine.buff : "" } };
    }));
  }
  return { render, dawnLine };
})();
// drawn with everything else a state update redraws (app.js renderAll)
renderAll = (base => function () { base(); PlayerCampaign.render(); })(renderAll);
