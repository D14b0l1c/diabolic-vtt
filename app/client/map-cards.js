"use strict";
// Diabolic VTT - the DM's card for a door, a light or a terrain area chosen on the map (Phase 3 modes). One card, in the token
// card's place and style: click a door marker, a light marker or an area's marker and its card shows what it is and the actions
// for it. Opening a card changes nothing; only its buttons act, through the requests the Map tab already uses (the room setup
// save for a door, the room lighting request for a light, the roll request form for an area). Quick keys stay: Shift+click on a
// door marker locks or unlocks it, Enter on it opens or closes it.
// The DM's alone: the card and the area markers are .dm-only and are drawn only for the DM; a player's screen has neither.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.MapCardsCore = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  // a door in words: "Closed · locked · secret: players see a wall"
  function doorFacts(d) {
    const out = [d.open ? "Open" : "Closed"];
    if (d.locked) out.push("locked");
    if (d.secret) out.push("secret: players see a wall");
    if (d.darknessOnly) out.push("shows only in darkness");
    if (d.exitSealed) out.push("sealed until the monsters are defeated");
    return out.join(" · ");
  }
  // the buttons of a door's card, in order: [action, label]
  function doorActions(d) {
    const out = [["door", d.open ? "Close" : "Open"], ["lock", d.locked ? "Unlock" : "Lock"]];
    if (d.secret) out.push(["reveal", "Reveal secret door"]);
    return out;
  }
  const ABILITY = { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma" };
  // a terrain area: its title, what it is, and the rolls that fit it (only those that apply: none for plain difficult ground)
  function areaFacts(a, index) {
    const title = String((a && a.label) || "").trim() || "Terrain area " + (index + 1), kinds = [], asks = [];
    if (a.hazard) { kinds.push("Hazard"); asks.push({ kind: "save", ability: "dex", skill: "", label: title + ": Dexterity saving throw" }); }
    if (a.difficultTerrain) kinds.push("Difficult ground (each foot costs 2)");
    if (a.obscured) { kinds.push("Obscured (heroes cannot see in or through)"); asks.push({ kind: "check", ability: "wis", skill: "Perception", label: title + ": Wisdom (Perception) check" }); }
    const slope = a.slope && typeof a.slope === "object" ? a.slope : null, h = Number.isFinite(a.elevation) ? a.elevation : null;
    if (slope) kinds.push("Stairs or ramp, " + slope.fromFt + " to " + slope.toFt + " ft");
    else if (h !== null && h !== 0) kinds.push(h > 0 ? "Raised ground, " + h + " ft up" : "Sunken ground, " + -h + " ft down");
    const climb = !slope && h !== null && Math.abs(h) >= 10; // a sheer edge of 10 feet or more is climbed; stairs and ramps are walked
    if (climb) asks.push({ kind: "check", ability: "str", skill: "Athletics", label: title + ": Strength (Athletics) check to climb" });
    if (!kinds.length) kinds.push("Marked area");
    return { title, kinds, asks };
  }
  const askText = q => "Ask for a " + (q.kind === "save" ? ABILITY[q.ability] + " save" : ABILITY[q.ability] + (q.skill ? " (" + q.skill + ")" : "") + " check");
  // where an area's marker sits: the middle of its corners (in the picture, 0..1)
  function centre(points) {
    const n = (points || []).length; if (!n) return null;
    let x = 0, y = 0; for (const p of points) { x += p.x; y += p.y; }
    return { x: x / n, y: y / n };
  }
  return Object.freeze({ doorFacts, doorActions, areaFacts, askText, centre, ABILITY });
});

// ---------- the page ----------
(function () {
  if (typeof document !== "object" || typeof $ !== "function" || typeof MapCardsCore !== "object") return;
  const card = $("#mapCard"), board = $("#board"), tokens = $("#tokens");
  if (!card || !board || !tokens) return;
  const C = MapCardsCore;
  const dm = () => typeof isDM === "function" && isDM();
  const editor = () => (typeof MapEditorPanel === "object" && MapEditorPanel ? MapEditorPanel : null);
  const editing = () => !!(editor() && editor().session);
  const preview = () => !!(typeof HeroPreviewPanel === "object" && HeroPreviewPanel && HeroPreviewPanel.heroId);
  const blocked = () => editing() || (typeof Ruler === "object" && Ruler.isOn && Ruler.isOn()) || (typeof MapPinsView === "object" && MapPinsView.isPlacing && MapPinsView.isPlacing());
  let pick = null, say = "", drawn = "", layer = null, layerKey = "";

  function open(kind, ref) {
    if (!dm() || !["door", "light", "area"].includes(kind)) return false;
    pick = { kind, ref, map: viewMap() }; say = "";
    if (typeof sel !== "undefined" && sel !== null) { sel = null; if (typeof renderTokens === "function") renderTokens(); } // one card at a time
    render(true);
    const first = card.querySelector("button[data-mc]:not([data-mc=close])"); if (first && first.focus) first.focus({ preventScroll: true });
    return true;
  }
  function close() { const was = pick; pick = null; say = ""; render(true); return !!was; }
  const picked = (kind, ref) => !!pick && pick.kind === kind && pick.ref === ref;
  const pickedKey = () => (pick ? pick.kind + ":" + pick.ref : "");

  // what is chosen, as it is now; null when it is gone, on another room, or this screen should not show it
  function subject() {
    if (!pick || !dm() || editing() || preview() || pick.map !== viewMap()) return null;
    if (typeof sel !== "undefined" && sel !== null) return null; // a token was chosen since: its card has the place
    if (pick.kind === "door") { const d = editor() && editor().doorInfo ? editor().doorInfo(pick.ref) : null; return d && { kind: "door", d }; }
    if (pick.kind === "light") { const rows = typeof RoomLightPanel === "object" && RoomLightPanel.rows ? RoomLightPanel.rows() : [], r = rows.find(x => x.id === pick.ref); return r && { kind: "light", r }; }
    const areas = editor() && editor().areas ? editor().areas() : [], a = areas[pick.ref];
    return a && { kind: "area", a, facts: C.areaFacts(a, pick.ref) };
  }
  const esc = s => String(s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
  const button = (a, label, cls) => `<button type="button" class="mini${cls ? " " + cls : ""}" data-mc="${a}">${esc(label)}</button>`;
  function markup(s) {
    let title, facts, actions, hint = "";
    if (s.kind === "door") {
      title = "Door " + s.d.number; facts = C.doorFacts(s.d);
      actions = C.doorActions(s.d).map(([a, l]) => button(a, l, a === "reveal" ? "enc" : "")).join(" ");
      hint = "Quick keys on the marker: Shift+click locks or unlocks, Enter opens or closes.";
    } else if (s.kind === "light") {
      title = "Light " + s.r.number; facts = s.r.lit ? "Lit" : "Unlit (put out)";
      actions = button("light", s.r.lit ? "Put out" : "Relight") + " " + button("lightReset", "Reset room lighting");
    } else {
      title = s.facts.title; facts = s.facts.kinds.join(" · ");
      actions = s.facts.asks.map((q, i) => button("ask" + i, C.askText(q))).join(" ") + (typeof DmModes === "object" && DmModes && DmModes.canBuild && !DmModes.canBuild() ? "" : " " + button("edit", "Edit in the Map Builder"));
      hint = s.facts.asks.length ? "Asking fills in the roll request in the Scene panel; you choose the hero and send it." : "";
    }
    return `<div class="tc-head"><b>${esc(title)}</b> <button class="mini" type="button" data-mc="close" aria-label="Close the card" title="Close">✕</button></div>`
      + `<p class="mc-facts">${esc(facts)}</p><div class="tc-row mc-actions">${actions}</div>`
      + (hint ? `<small class="hint">${esc(hint)}</small>` : "") + `<small class="mc-say" role="status">${esc(say)}</small>`;
  }
  function render(force) {
    const s = subject();
    if (!s) { if (pick && (!dm() || pick.map !== viewMap() || (typeof sel !== "undefined" && sel !== null))) pick = null; card.hidden = true; drawn = ""; areaLayer(); marks(); return; }
    const html = markup(s);
    if (force || html !== drawn) {
      const at = document.activeElement, kept = at && card.contains(at) && at.dataset ? at.dataset.mc : null;
      card.innerHTML = drawn = html; card.hidden = false;
      if (kept) { const b = card.querySelector(`[data-mc="${kept}"]`); if (b && b.focus) b.focus({ preventScroll: true }); }
    }
    card.dataset.kind = s.kind;
    areaLayer(); marks();
  }
  // the chosen door or light marker is marked; the others are not
  let marked = "";
  function marks() {
    if (marked === pickedKey()) return; marked = pickedKey();
    const svg = document.getElementById && document.getElementById("mapEditorOverlay"); if (svg && svg.querySelectorAll) decorate(svg);
    if (typeof RoomLightPanel === "object" && RoomLightPanel && RoomLightPanel.render) RoomLightPanel.render();
  }
  // the door marker of the open card is marked (map-editor.js calls this after each redraw of its overlay)
  function decorate(svg) {
    for (const m of svg.querySelectorAll(".door-marker")) m.classList.toggle("picked", picked("door", m.dataset.door));
  }

  // one small marker per saved terrain area, inside the tokens' layer before the first token (as darkness-overlay.js does), so a
  // token standing on a marker is drawn over it and takes the press; renderTokens empties that layer, so it is put back each time
  function areaLayer() {
    if (!layer) { layer = document.createElement("div"); layer.id = "areaMarkers"; layer.className = "dm-only"; }
    const first = tokens.querySelector ? tokens.querySelector(":scope > .token") : null;
    if (layer.parentElement !== tokens) tokens.insertBefore(layer, first || null);
    const areas = dm() && !blocked() && !preview() && editor() && editor().areas ? editor().areas() : [];
    const key = JSON.stringify([viewMap(), areas, pickedKey()]);
    layer.hidden = !areas.length;
    if (key === layerKey) return; layerKey = key;
    layer.replaceChildren();
    areas.forEach((a, i) => {
      const at = C.centre(a.points); if (!at) return;
      const f = C.areaFacts(a, i), m = document.createElement("button");
      m.type = "button"; m.className = "area-marker" + (a.hazard ? " hazard" : "") + (picked("area", i) ? " picked" : "");
      m.textContent = a.hazard ? "!" : "▱"; m.title = m.ariaLabel = f.title + ": " + f.kinds.join(", ") + ". Open its card";
      m.style.left = at.x * 100 + "%"; m.style.top = at.y * 100 + "%";
      m.onpointerdown = e => e.stopPropagation();
      m.onclick = e => { e.stopPropagation(); if (!blocked()) open("area", i); };
      layer.appendChild(m);
    });
  }

  async function act(a) {
    const s = subject(); if (!s) return;
    const ed = editor(), done = (ok, text) => { say = ok ? text : (ed && ed.notice) || "That did not work."; render(true); };
    if (s.kind === "door") {
      if (a === "door") done(await ed.toggleDoor(s.d.id), s.d.open ? "Closed." : "Opened.");
      else if (a === "lock") done(await ed.lockDoor(s.d.id), s.d.locked ? "Unlocked." : "Locked.");
      else if (a === "reveal") done(await ed.revealDoor(s.d.id), "Revealed: players now see a door.");
      return;
    }
    if (s.kind === "light") {
      if (a === "light") done(await RoomLightPanel.toggle(s.r.id), s.r.lit ? "Put out." : "Relit.");
      else if (a === "lightReset") { if (!confirm("Reset every light in this room to its saved lighting?")) return; done(await RoomLightPanel.reset(), "Room lighting reset."); }
      return;
    }
    const m = /^ask(\d+)$/.exec(a);
    if (m) {
      const q = s.facts.asks[Number(m[1])]; if (!q) return;
      const put = (id, v) => { const el = $("#" + id); if (el) el.value = v; };
      put("encounterKind", q.kind); put("encounterAbility", q.ability); put("encounterSkill", q.kind === "check" ? q.skill : ""); put("encounterLabel", q.label); put("encounterAdv", "");
      if (typeof encounterBonus === "function") encounterBonus();
      if (typeof UiNav === "object" && UiNav) UiNav.openScene("encounterControls");
      if ($("#encounterStatus")) $("#encounterStatus").textContent = "Request prepared from " + s.facts.title + ". Choose the hero and the DC, then Ask the player to roll.";
      say = "Filled in under Ask a hero to roll in the Scene panel."; render(true); return;
    }
    if (a === "edit") {
      const index = pick.ref, url = viewMap();
      if (typeof DmModes === "object" && DmModes) DmModes.set("build", "click");
      close();
      if (ed && ed.findFinding) await ed.findFinding(url, "area", index);
    }
  }
  card.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("[data-mc]"); if (!b) return;
    e.stopPropagation();
    if (b.dataset.mc === "close") return close();
    act(b.dataset.mc);
  });
  card.addEventListener("pointerdown", e => e.stopPropagation()); // a press in the card never pans the map or starts a tool
  card.addEventListener("keydown", e => { if (e.key === "Escape") { e.stopPropagation(); close(); } });
  globalThis.MapCards = Object.freeze({ open, close, render, decorate, picked, pickedKey, current: () => pick && { ...pick } });
})();
