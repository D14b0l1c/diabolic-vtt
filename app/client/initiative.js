// Diabolic VTT - initiative tracker (one per room), shown as a strip in its own row above the map
// The room jumper is stage-relative, but the scene/menu tabs are viewport-relative.
// The strip has its own row above the map, so the map is fitted again when that row appears, goes or changes its height.
let initRowHeight = 0;
function syncInitOverlayOffset() {
  const bar = $("#initBar"), stage = $("#stage"), root = document.documentElement;
  const height = bar.hidden ? 0 : bar.offsetHeight || 0;
  if (Math.abs(height - initRowHeight) > 4) { initRowHeight = height; if (typeof fit === "function" && $("#map").naturalWidth) fit(); }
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
// The token whose turn it is in the room on screen, when this player may ask how much movement it has left: their own hero,
// or that hero's companion with a speed. Used by the strip over the map and by the Combat block under My hero.
function movementAskToken(it) {
  if (isDM() || !it || it.waiting) return null;
  const hero=playing(), activeToken=it.order[it.turn]&&state.tokens.find(t=>t.id===it.order[it.turn].tokenId&&t.map===viewMap()&&!t.hidden);
  const activeSheet=activeToken&&state.sheets.find(s=>s.id===activeToken.sheetId);
  return hero&&mySheet(hero)&&activeSheet&&(activeSheet.id===hero.id||activeSheet.companionOf===hero.id&&Number.isFinite(activeSheet.speed))?activeToken:null;
}
function renderInit() {
  const bar = $("#initBar"), it = (state.init || {})[viewMap()];
  if (!it || !it.order.length) { bar.hidden = true; syncInitOverlayOffset(); return; }
  if (document.activeElement?.matches("input[data-id]") && bar.contains(document.activeElement)) { syncInitOverlayOffset(); return; } // DM is typing a value
  bar.hidden = false;
  const dm = isDM(), waiting = !!it.waiting, mine = dm || waiting ? null : myTurnHere();
  // Players are sent no hidden entries. While a hidden one acts nobody in their list has the turn: one line says so.
  const hiddenTurn = !dm && !waiting && !!it.hiddenTurn;
  // While the DM waits for the players' rolls there are no turns yet: the DM can roll for whoever is missing.
  const activeToken=movementAskToken(it), canAsk=!!activeToken;
  const dashToken=!waiting&&it.order[it.turn]?.tokenId;
  const dash=(dm||canAsk)&&dashToken?`<button data-dash="${esc(dashToken)}">Dash</button>`:"";
  const movement=canAsk?`<button data-movement="${esc(activeToken.id)}">Movement left?</button>`:"";
  const ctl = dm ? (waiting ? `<button data-a="initFill" class="next" title="Roll for every hero whose player has not rolled yet">Roll for those still waiting</button><button data-a="initEnd">End the fight</button>`
      : dash+`<button data-a="initPrev" aria-label="Previous turn">◀</button><button data-a="initNext" class="next">Next turn ▶</button><button data-a="initEnd">End the fight</button>`)
    : movement+dash+(mine ? `<button data-end="${esc(mine.hero.id)}" class="next">End my turn</button>` : "");
  bar.innerHTML = `<div class="init-head"><span class="rnd">${waiting ? "Waiting for initiative rolls" : "Round " + it.round}</span>` + (hiddenTurn ? `<span class="hid-turn" title="hidden enemy">A hidden enemy acts</span>` : "") + (ctl ? `<span class="ctl">${ctl}</span>` : "") + `</div><div class="init-list" aria-label="Initiative order">` + it.order.map((o, i) => {
    const t = state.tokens.find(t => t.id === o.tokenId);
    const img = t && !o.hidden || dm ? (t ? `<img src="${esc((typeof ContentKey === "object" ? ContentKey.src(t.url) : t.url))}">` : "") : `<span class="unk">?</span>`;
    return `<div class="ini ${!waiting && i === it.turn ? "now" : ""} ${o.hidden ? "hid" : ""} ${o.pending ? "wait" : ""}" data-tok="${esc(o.tokenId || "")}">
      ${img}<span class="nm">${esc(o.name)}</span>${t && !t.sheetId && t.hpMax && Number.isFinite(t.hp) ? `<small class="ini-hp">${esc(t.hp)} / ${esc(t.hpMax)} HP</small>` : ""}
      ${dm ? `<input type="number" data-id="${o.id}" value="${o.pending ? "" : o.value}" ${o.pending ? `placeholder="…" title="Waiting for the player's roll. Type a value to set it yourself."` : ""}><button class="x" data-rm="${o.id}" title="Remove">✕</button>`
           : o.pending ? `<b class="waiting">waiting</b>` : o.value !== undefined && o.value !== null ? `<b>${o.value}</b>` : ""}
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
// The turn in the room on screen, when it belongs to a hero this player answers for: that player may end it.
function myTurnHere() {
  if (!HeroCues.turns(state).some(t => t.map === viewMap() && t.sheetId)) return null;
  const p = playing();
  return HeroCues.turnCues(state, screenName(), p && p.id).find(c => c.map === viewMap()) || null;
}
// "End my turn": moves the tracker on exactly like the DM's Next, and only while that hero is still the one who is up
function endMyTurn(map, sheetId) { return send({ type: "initDone", map, sheetId }); }
// Only an explicit request returns a private line; ending the turn stays separate.
async function askMovementRemaining(map,tokenId){
  const r=await sendTold({type:"initMovementRemaining",map,tokenId,connection});
  if(r.ok&&r.status===200){const result=await r.json();if(result.message)alertLog(result.message);}
}
async function declareDash(map,tokenId){
  const r=await sendTold({type:"initDash",map,tokenId,connection});
  if(r.ok&&r.status===200){const result=await r.json();if(result.message)alertLog(result.message);}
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
  if (e.target.dataset.dash) return declareDash(viewMap(),e.target.dataset.dash);
  if (e.target.dataset.movement) return askMovementRemaining(viewMap(),e.target.dataset.movement);
  if (e.target.dataset.end) return endMyTurn(viewMap(), e.target.dataset.end);
  if (a === "initEnd") { if (confirm("End the fight in this room?")) send(endCombatAction(viewMap())); return; }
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
$("#initAsk").onclick = () => askInitiative(viewMap());
// The DM asks the players to roll: the tracker opens with every hero "waiting" and everyone else already rolled.
function askInitiative(map) {
  if (!isDM()) return null;
  if (!state.tokens.some(t => t.map === map)) { alertLog("Place some tokens in this room first."); return null; }
  if ((state.init || {})[map] && !confirm("Start initiative again in this room? The players roll again.")) return null;
  return send({ type: "initAsk", map });
}
$("#removeDefeated").onclick = () => {
  const n = HeroCues.defeated(state.tokens, viewMap()).length;
  if (!n) return alertLog("No monsters at 0 HP in this room.");
  if (confirm(defeatedQuestion(n))) send({ type: "removeDefeated", map: viewMap() });
};
