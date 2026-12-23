// Diabolic VTT - the Journal. A player's, read only, under My hero: the notes the DM pinned for the players on the maps their
// hero has visited, as the server chose them (state.pins for the room the hero is in, state.journal.pins for the others), and
// the clues revealed so far (state.campaign.revealedClues).
// Everything in it is written as text. The DM's: a "This room notes" button on the room line that opens the Scene panel at
// This room. Redrawn on every update.
const PlayerJournal = (() => {
  let open = false; // the player's fold, kept across redraws
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = String(text); return e; };
  const mapName = url => { const m = (catalog.maps || []).find(m => m.url === url) || {}; return m.title || m.name || "A room"; };
  function render() {
    const dmLink = $("#thisRoomNotes"); if (dmLink) dmLink.hidden = !isDM();
    const box = $("#playerJournal"); if (!box) return;
    if (isDM()) { box.hidden = true; return; }
    // the room the hero is in first (the pins the map shows, state.pins), then the other rooms visited (state.journal)
    const here = Object.entries(state.pins || {}).flatMap(([map, list]) => (Array.isArray(list) ? list : []).map(p => ({ map, title: p.title, note: p.note })));
    let pins = [...here, ...((state.journal || {}).pins || [])].filter(p => p && typeof p.map === "string");
    const clues = ((state.campaign || {}).revealedClues || []).filter(Boolean);
    // everything told or shown to this player, newest first (given.js opens it); carried books and items are under Items
    const told = (state.granted || []).filter(g => g.peek || g.kind !== "book").sort((a, b) => b.at - a.at);
    const opened = new Set(told.filter(g => g.kind === "pin").map(g => g.name)); // listed once: as what was opened
    pins = pins.filter(p => !opened.has(p.title));
    box.hidden = false; box.innerHTML = "";
    const fold = el("details", "pj"), head = el("summary", "", `Journal (${told.length + pins.length + clues.length})`);
    fold.open = open; fold.addEventListener("toggle", () => { open = fold.open; });
    fold.appendChild(head);
    if (!told.length && !pins.length && !clues.length) fold.appendChild(el("p", "hint", "Nothing yet. What your hero is told, the notes on the maps your hero visits and the clues you find appear here."));
    for (const g of told) {
      const line = el("p", "gv-mine"), b = el("button", "mini", "Open");
      b.type = "button"; b.setAttribute("data-gv", "open"); b.setAttribute("data-key", g.id);
      // words that were said: how they begin, so two lines of the same speaker can be told apart
      const begins = typeof g.words === "string" && g.words.trim() ? ": " + g.words.trim().replace(/\s+/g, " ").slice(0, 48).replace(/\s\S*$/, "") + "…" : "";
      line.appendChild(b); line.appendChild(el("span", "", " " + g.name + begins)); fold.appendChild(line);
    }
    const byMap = new Map();
    for (const p of pins) { if (!byMap.has(p.map)) byMap.set(p.map, []); byMap.get(p.map).push(p); }
    for (const [url, list] of byMap) {
      fold.appendChild(el("h4", "", mapName(url)));
      for (const p of list) {
        const item = el("div", "pj-pin");
        item.appendChild(el("b", "", p.title));
        if (p.note) item.appendChild(el("div", "pj-note", p.note));
        fold.appendChild(item);
      }
    }
    if (clues.length) {
      fold.appendChild(el("h4", "", "Clues"));
      const ol = el("ol", "pj-clues");
      for (const c of clues) { const li = el("li", "", c.title); li.value = Number(c.n) || 0; ol.appendChild(li); }
      fold.appendChild(ol);
    }
    box.appendChild(fold);
  }
  // the DM's way to the current room's notes: the Scene panel opens and shows This room
  function openRoomNotes() {
    if (!isDM()) return;
    if ($("#scene").hidden) sceneOpen(true);
    const notes = $("#roomNotes"), at = notes && ((notes.closest && notes.closest("section")) || notes);
    if (at && typeof DmModes === "object") DmModes.reveal(at);
    if (at && at.scrollIntoView) at.scrollIntoView({ block: "start" });
  }
  if ($("#thisRoomNotes")) $("#thisRoomNotes").onclick = openRoomNotes;
  return { render, openRoomNotes };
})();
// drawn with everything else a state update redraws (app.js renderAll)
renderAll = (base => function () { base(); PlayerJournal.render(); })(renderAll);
