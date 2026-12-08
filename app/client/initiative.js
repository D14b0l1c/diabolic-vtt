// Diabolic VTT - initiative tracker (one per room), shown as a strip across the top of the map
// The room jumper is stage-relative, but the scene/menu tabs are viewport-relative.
function syncInitOverlayOffset() {
  const bar = $("#initBar"), stage = $("#stage"), root = document.documentElement;
  if (bar.hidden) {
    root.removeAttribute("data-init-visible");
    root.style.removeProperty("--init-overlay-top");
    stage.style.removeProperty("--init-room-top");
    return;
  }
  const bottom = bar.getBoundingClientRect().bottom, gap = 8;
  root.style.setProperty("--init-overlay-top", Math.ceil(bottom + gap) + "px");
  stage.style.setProperty("--init-room-top", Math.ceil(bottom - stage.getBoundingClientRect().top - stage.clientTop + gap) + "px");
  root.setAttribute("data-init-visible", "");
}
function renderInit() {
  const bar = $("#initBar"), it = (state.init || {})[viewMap()];
  if (!it || !it.order.length) { bar.hidden = true; syncInitOverlayOffset(); return; }
  if (document.activeElement?.matches("input[data-id]") && bar.contains(document.activeElement)) { syncInitOverlayOffset(); return; } // DM is typing a value
  bar.hidden = false;
  const dm = isDM();
  bar.innerHTML = `<div class="init-head"><span class="rnd">Round ${it.round}</span>` + (dm ? `<span class="ctl"><button data-a="initPrev" aria-label="Previous turn">◀</button><button data-a="initNext" class="next">Next turn ▶</button><button data-a="initEnd">End</button></span>` : "") + `</div><div class="init-list" aria-label="Initiative order">` + it.order.map((o, i) => {
    const t = state.tokens.find(t => t.id === o.tokenId);
    const img = t && !o.hidden || dm ? (t ? `<img src="${esc(t.url)}">` : "") : `<span class="unk">?</span>`;
    return `<div class="ini ${i === it.turn ? "now" : ""} ${o.hidden ? "hid" : ""}" data-tok="${esc(o.tokenId || "")}">
      ${img}<span class="nm">${esc(o.name)}</span>
      ${dm ? `<input type="number" data-id="${o.id}" value="${o.value}"><button class="x" data-rm="${o.id}" title="Remove">✕</button>`
           : o.value !== undefined ? `<b>${o.value}</b>` : ""}
    </div>`;
  }).join("") + `</div>`;
  const list = bar.querySelector(".init-list"), active = list.querySelector(".ini.now");
  if (active) {
    // Scroll only the combatant list, not the map, its ancestors or the page.
    const viewport = list.getBoundingClientRect(), entry = active.getBoundingClientRect();
    if (entry.left < viewport.left || entry.right > viewport.right)
      list.scrollTo({ left: list.scrollLeft + entry.left - viewport.left, behavior: "instant" });
  }
  syncInitOverlayOffset();
}
// Recalculate when wrapping, viewport resizing or layout changes alter the strip size.
if (typeof ResizeObserver !== "undefined") {
  const initOverlayObserver = new ResizeObserver(syncInitOverlayOffset);
  initOverlayObserver.observe($("#initBar"));
  initOverlayObserver.observe($("#stage"));
}
window.addEventListener("resize", syncInitOverlayOffset);
// Ending a fight: when monsters at 0 HP are still on that map, the DM is offered to take them off with the same action.
// Only campaign monster tokens at 0 HP go; heroes, NPCs, companions and anything still standing stay.
const defeatedQuestion = n => `Remove the ${n} defeated ${n > 1 ? "monsters" : "monster"} (0 HP) from this room? Heroes, NPCs, companions and monsters still standing stay.`;
function endCombatAction(map) {
  const n = HeroCues.defeated(state.tokens, map).length;
  return { type: "initEnd", map, ...(n && confirm(defeatedQuestion(n)) ? { removeDefeated: true } : {}) };
}
$("#initBar").addEventListener("click", e => {
  const a = e.target.dataset.a, rm = e.target.dataset.rm;
  if (a === "initEnd") { if (confirm("End combat in this room?")) send(endCombatAction(viewMap())); return; }
  if (a) return send({ type: a, map: viewMap() });
  if (rm) return send({ type: "initRemove", map: viewMap(), id: rm });
  const card = e.target.closest(".ini");
  if (card && card.dataset.tok && e.target.tagName !== "INPUT") { sel = card.dataset.tok; renderTokens(); }
});
$("#initBar").addEventListener("change", e => { if (e.target.dataset.id) send({ type: "initSet", map: viewMap(), id: e.target.dataset.id, value: Number(e.target.value) }); });
$("#initRoll").onclick = () => {
  const n = state.tokens.filter(t => t.map === viewMap()).length;
  if (!n) return alertLog("Place some tokens in this room first.");
  if ((state.init || {})[viewMap()] && !confirm("Re-roll initiative for everyone in this room?")) return;
  send({ type: "initRoll", map: viewMap() });
};
$("#removeDefeated").onclick = () => {
  const n = HeroCues.defeated(state.tokens, viewMap()).length;
  if (!n) return alertLog("No monsters at 0 HP in this room.");
  if (confirm(defeatedQuestion(n))) send({ type: "removeDefeated", map: viewMap() });
};
