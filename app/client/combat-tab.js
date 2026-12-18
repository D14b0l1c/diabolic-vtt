// Diabolic VTT - the fight in the side panel. The DM's Combat tab button stands out while the room on screen has an initiative
// order, so it can be found. A player gets a read-only Combat block under My hero while initiative runs in their hero's room:
// the order, whose turn it is and the Movement left? button. It shows what the strip over the map shows, from the same state;
// hidden entries are never sent to players, so they are not here either.
function renderCombatTab() {
  const it = (state.init || {})[viewMap()], on = !!(it && it.order && it.order.length);
  const button = document.querySelector('#tabs button[data-tab="combat"]');
  if (button) { button.classList.toggle("fight", isDM() && on); button.title = isDM() && on ? "A fight is on in this room" : (button.dataset && button.dataset.tip) || ""; /* else the tab's own tooltip (ui-navigation.js) */ }
  if (typeof ActiveEffects === "object") ActiveEffects.renderRoom($("#combatEffects"), viewMap()); // the DM's: the effects in this room (active-effects.js)
  const box = $("#playerCombat"); if (!box) return;
  if (isDM() || !on) { box.hidden = true; box.innerHTML = ""; return; }
  box.hidden = false;
  const waiting = !!it.waiting, now = !waiting && it.order[it.turn];
  const turn = waiting ? "Waiting for initiative rolls." : it.hiddenTurn ? "A hidden enemy acts." : now ? `Now: <b>${esc(now.name)}</b>` : "";
  const token = movementAskToken(it);
  box.innerHTML = `<h3>Combat <small>${waiting ? "" : "round " + esc(it.round)}</small></h3><p class="combat-turn">${turn}</p>`
    + `<ol class="combat-order" aria-label="Initiative order">` + it.order.map((o, i) => `<li${!waiting && i === it.turn ? ` class="now" aria-current="true"` : ""}>${esc(o.name)}`
      + (o.pending ? ` <small>waiting</small>` : o.value !== undefined && o.value !== null ? ` <small>${esc(o.value)}</small>` : "") + `</li>`).join("") + `</ol>`
    + (token ? `<button class="mini" type="button" data-movement="${esc(token.id)}">Movement left?</button>` : "");
}
$("#playerCombat").addEventListener("click", e => { const id = e.target.dataset && e.target.dataset.movement; if (id) askMovementRemaining(viewMap(), id); });
