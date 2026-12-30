// Diabolic VTT - active effects on the page (the server's effectApply, effectRemove, effectEvent and effectSecret; see
// docs/effects-engine.md "Active effects in play"). Nothing is worked out here: the server decides what an effect does and
// who is told of it, and this file only shows what this screen was sent and sends the DM's requests.
// - The DM: an Effects fold on the token card, under Conditions. Put an effect on (a few presets, or any definition as JSON),
//   from the DM or a token, public or secret; each effect on the token with its source, duration, rounds left, what it does
//   and how it ends; take it off, mark it public or secret; a short rest, long rest, death or end of fight for this token;
//   and the effects on this token that have ended, with the reason. Concentration (the server's concentrationStart,
//   concentrationEnd, concentrationSave, concentrationShow): what the token concentrates on, who is told, the saves damage
//   asked for (rolled here with a bonus, or passed or failed as rolled at the table), and an effect put on as held by its
//   source's casting (a new one, or the one going on). The Combat tab lists the effects and concentration in the room.
// - A player: the names of the public effects on the tokens their screen is sent (a mark under the token), and on the hero
//   panel the whole of each effect on their own hero and its companions, and what they concentrate on. The server never
//   sends a player anything else (others see only the concentrating chip, which the server sets).
const ActiveEffects = (() => {
  const h = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  // A few presets the tabletop runs as written (2014 rules). Anything else: Custom, as JSON. A concentration spell is put on
  // as held by its caster's concentration (choose the caster as the source), so it ends when the concentration does.
  const PRESETS = [
    { id: "shield-of-faith", name: "Shield of Faith", stack: "unique", operations: [{ kind: "add", stat: "ac", value: 2 }],
      hint: "+2 AC until taken off (concentration, up to 10 minutes: choose the caster and Held by concentration)." },
    { id: "shield", name: "Shield", stack: "unique", duration: { kind: "turn", at: "start", of: "target" }, operations: [{ kind: "add", stat: "ac", value: 5 }],
      hint: "+5 AC until the start of its next turn." },
    { id: "longstrider", name: "Longstrider", stack: "unique", operations: [{ kind: "add", stat: "speed", value: 10 }],
      hint: "+10 feet of speed until taken off (1 hour)." },
    { id: "advantage-attacks", name: "Advantage on attacks", operations: [{ kind: "roll-mode", roll: "attack", mode: "advantage" }],
      hint: "Advantage on its attack rolls until taken off." },
    { id: "disadvantage-attacks", name: "Disadvantage on attacks", operations: [{ kind: "roll-mode", roll: "attack", mode: "disadvantage" }],
      hint: "Disadvantage on its attack rolls until taken off." },
    // limited uses: spent with Use (or on a roll), never a lasting bonus
    { id: "bardic-inspiration", name: "Bardic Inspiration", stack: "unique", resource: { max: 1, recovery: "never" },
      operations: [{ kind: "bonus-die", die: "d6", rolls: ["attack", "check", "save"] }],
      hint: "One d6 (d8 from bard level 5, d10 at 10, d12 at 15: change \"die\") for one attack roll, ability check or saving throw; it ends once used. One at a time per creature. The 10 minutes are the DM's to keep: take it off when they pass. Choose the bard as the source. Its player adds it to their newest roll after seeing the d20, before the DM says the outcome." }
  ];
  let homebrew = []; // the effects of the collections this game uses, as the server sent them to the DM's screen
  const setHomebrew = list => { const had = homebrew.length; homebrew = Array.isArray(list) ? list : []; if (!had && !homebrew.length) return; if (dm() && typeof renderTokCard === "function") renderTokCard(); };
  const presetOf = id => [...PRESETS, ...homebrew].find(p => p.id === id);
  const definition = p => { const { hint, ...d } = p; return d; };
  const EVENTS = [["short-rest", "Short rest"], ["long-rest", "Long rest"], ["death", "Death"], ["encounter-end", "End of the fight"]];
  const EVENT_WORDS = { "short-rest": "a short rest", "long-rest": "a long rest", "encounter-end": "the end of the fight", death: "death",
    "campaign-end": "the end of the campaign", dismiss: "the DM takes it off", "concentration-end": "the end of its source's concentration" };
  const VISIBILITY = [["indicator", "Others see the chip"], ["named", "Others see the spell"], ["secret", "Secret: the DM only"]];
  // the concentration of a token this screen was sent (the DM: every one; a player: their own heroes')
  const concOn = id => (fx().concentration || []).find(c => c.tokenId === id) || null;
  const fx = () => (typeof state === "object" && state && state.effects) || {};
  const dm = () => typeof isDM === "function" && isDM();
  // the effects on a token this screen was sent (the DM: all; a player: none here, only names)
  const on = id => (fx().active || []).filter(e => e.tokenId === id);
  // What the mark under a token reads: the names, a secret one marked for the DM's eyes.
  function namesOn(t) {
    if (!t) return [];
    if (dm()) return on(t.id).map(e => e.secret ? "🔒 " + e.name : e.name);
    const of = fx().onTokens || {};
    return Object.hasOwn(of, t.id) && Array.isArray(of[t.id]) ? of[t.id].map(String) : [];
  }
  // Added to a token on the map (renderTokens): a small mark with the effect names, under the token.
  function badge(el, t) {
    const names = namesOn(t); if (!el || !names.length) return;
    const d = document.createElement("div"); d.className = "fxmark";
    d.textContent = names.length > 2 ? names.slice(0, 2).join(" · ") + " +" + (names.length - 2) : names.join(" · ");
    d.title = "Effects: " + names.join(", ");
    el.appendChild(d);
  }
  const rounds = e => e.roundsLeft === null || e.roundsLeft === undefined ? "" : e.roundsLeft + (e.roundsLeft === 1 ? " round left" : " rounds left");
  // Limited uses, as the server words them ("2 of 3 uses left, back on a long rest"), and whether one is left to spend.
  const usesWords = e => e && e.uses && typeof e.uses.words === "string" ? e.uses.words : "";
  const usable = e => !!(e && e.uses && Number.isInteger(e.uses.remaining) && e.uses.remaining > 0);
  // Each use has its own id, so a request sent twice (a double tap, a retry) spends one use only (the server's effectUse).
  const useId = () => "use-" + (typeof crypto === "object" && crypto && typeof crypto.randomUUID === "function" ? crypto.randomUUID()
    : Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12));
  // A bonus die goes on the newest roll of the creature it is on (the 2014 rules: after the d20 is seen, before the outcome is
  // said); the server refuses it when there is no such roll, or it is too old. Any other use is spent on its own.
  const use = e => ask({ type: "effectUse", instanceId: e.instanceId, useId: useId(), ...(e.uses && e.uses.die ? { rollId: "latest" } : {}) });
  const useLabel = e => e.uses && e.uses.die ? "Add " + e.uses.die + " to the last roll" : "Use";
  // One effect, opened: everything the DM is sent about it.
  function inspect(e) {
    const row = (k, v) => v ? `<dt>${h(k)}</dt><dd>${h(v)}</dd>` : "";
    return `<dl class="fx-inspect">${row("Source", e.source)}${row("Target", e.target)}${row("Duration", e.duration)}${row("Rounds left", e.roundsLeft === null ? "" : String(e.roundsLeft))}
      ${row("Does", (e.does || []).join("; "))}${row("Uses", usesWords(e))}${row("Stacking", e.stack + (e.group && e.group !== e.id ? " (group " + e.group + ")" : ""))}
      ${row("Also ends on", (e.removeOn || []).map(x => EVENT_WORDS[x] || x).join(", "))}${row("Held by", heldBy(e))}${row("Instance", e.instanceId)}</dl>`;
  }
  function heldBy(e) {
    if (!e.concentration) return "";
    const c = (fx().concentration || []).find(c => c.id === e.concentration);
    return c ? c.target + "'s concentration on " + c.name : "a concentration";
  }
  // The card's Effects fold keeps what the DM was doing while the card is drawn again from each update.
  const draft = { token: null, text: "", preset: "", source: "", secret: false, held: "", spell: "", open: null, inspect: new Set() };
  function fold(t) {
    if (draft.token !== t.id) Object.assign(draft, { token: t.id, text: "", preset: "", source: "", secret: false, held: "", spell: "", inspect: new Set() });
    const list = on(t.id), ended = (fx().ended || []).filter(x => x.tokenId === t.id).slice(-5).reverse();
    const sources = ((typeof state === "object" && state.tokens) || []).filter(x => x.map === t.map && x.id !== t.id);
    const open = draft.open === null ? !(typeof phone === "function" && phone()) : draft.open;
    return `<details class="tc-fold tc-effects" data-fx="fold"${open ? " open" : ""}><summary>Effects${list.length ? ": " + h(list.map(e => e.name).join(", ")) : ""}</summary>
      ${list.length ? `<ul class="fx-list">${list.map(e => `<li data-fx-id="${h(e.instanceId)}"><b>${h(e.name)}</b>${e.secret ? ` <small class="fx-secret">secret</small>` : ""}
        <small>${h(e.duration)}${rounds(e) ? " · " + h(rounds(e)) : ""}${e.source ? " · from " + h(e.source) : ""}</small>${usesWords(e) ? `<small class="fx-uses">${h(usesWords(e))}</small>` : ""}
        <span class="tc-row">${usable(e) ? `<button class="mini" type="button" data-fx="use">${h(useLabel(e))}</button>` : ""}<button class="mini" type="button" data-fx="inspect">${draft.inspect.has(e.instanceId) ? "Close" : "Inspect"}</button>
        <button class="mini" type="button" data-fx="secret">${e.secret ? "Make public" : "Make secret"}</button>
        <button class="mini danger" type="button" data-fx="remove">Remove</button></span>
        ${draft.inspect.has(e.instanceId) ? inspect(e) : ""}</li>`).join("")}</ul>` : `<p class="hint">No active effects.</p>`}
      <div class="fx-apply">
        <label class="tc-row">Effect <select data-fx="preset"><option value="">Custom (JSON below)</option>${PRESETS.map(p => `<option value="${h(p.id)}"${draft.preset === p.id ? " selected" : ""}>${h(p.name)}</option>`).join("")}${homebrew.length ? `<optgroup label="Homebrew">${homebrew.map(p => `<option value="${h(p.id)}"${draft.preset === p.id ? " selected" : ""}>${h(p.name)}</option>`).join("")}</optgroup>` : ""}</select></label>
        <p class="hint" data-fx="hint">${h((presetOf(draft.preset) || {}).hint || "Any effect definition: id, name, operations, duration, stack, removeOn.")}</p>
        <textarea data-fx="json" rows="4" spellcheck="false" aria-label="Effect definition as JSON" placeholder='{"id":"bless-ish","name":"Blessed","operations":[{"kind":"add","stat":"saves","value":1}],"duration":{"kind":"rounds","rounds":10}}'>${h(draft.text)}</textarea>
        <label class="tc-row">From <select data-fx="source"><option value="">the DM</option>${sources.map(x => `<option value="${h(x.id)}"${draft.source === x.id ? " selected" : ""}>${h(x.name)}</option>`).join("")}</select></label>
        <label class="tc-row">Held by <select data-fx="held">${heldOptions()}</select></label>
        <label class="tc-row"><input type="checkbox" data-fx="hush"${draft.secret ? " checked" : ""}> Secret: only the DM is told</label>
        <button class="mini" type="button" data-fx="apply">Put on ${h(t.name)}</button></div>
      <div class="tc-row fx-events"><select data-fx="event" aria-label="Event for this token">${EVENTS.map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}</select>
        <button class="mini" type="button" data-fx="fire">Send event</button></div>
      ${concentration(t)}
      ${ended.length ? `<details class="fx-ended"><summary>Ended here</summary><ul>${ended.map(x => `<li>${h(x.name)}: ${h(x.reason)}</li>`).join("")}</ul></details>` : ""}
    </details>`;
  }
  // Held by: nothing, a new casting by the chosen source, or the casting the source is concentrating on now.
  function heldOptions() {
    const cur = draft.source ? concOn(draft.source) : null;
    if (draft.held && draft.held !== "new" && (!cur || cur.id !== draft.held)) draft.held = "";
    return [["", "Not held by concentration"], ...(draft.source ? [["new", "A new casting by the source (ends its other one)"]] : []),
      ...(cur ? [[cur.id, "The source's casting of " + cur.name]] : [])]
      .map(([v, n]) => `<option value="${h(v)}"${draft.held === v ? " selected" : ""}>${h(n)}</option>`).join("");
  }
  // The token's concentration: what on, how many effects it holds, who is told, the saves still asked for; or a start.
  function concentration(t) {
    const c = concOn(t.id);
    if (!c) return `<div class="fx-conc tc-row"><input data-fx="spell" maxlength="60" placeholder="Spell" aria-label="Spell to concentrate on" value="${h(draft.spell)}">
      <button class="mini" type="button" data-fx="cstart">Start concentration</button></div>`;
    return `<div class="fx-conc"><p><b>Concentrating on ${h(c.name)}</b> <small>holds ${c.holds} ${c.holds === 1 ? "effect" : "effects"}</small></p>
      <span class="tc-row"><select data-fx="cvis" aria-label="Who is told of this concentration">${VISIBILITY.map(([v, n]) => `<option value="${v}"${c.visibility === v ? " selected" : ""}>${n}</option>`).join("")}</select>
      <button class="mini danger" type="button" data-fx="cend">End concentration</button></span>
      ${(c.saves || []).length ? `<ul class="fx-saves">${c.saves.map(sv => `<li data-fx-save="${h(sv.id)}">Constitution save DC ${h(sv.dc)} <small>(${h(sv.damage)} damage${sv.request ? ", asked of the player" : ""})</small>
        <span class="tc-row"><input type="number" data-fx="bonus" min="-20" max="30" value="0" aria-label="Constitution save bonus" class="fx-bonus">
        <button class="mini" type="button" data-fx="croll">Roll</button><button class="mini" type="button" data-fx="cpass">Passed</button><button class="mini danger" type="button" data-fx="cfail">Failed</button></span></li>`).join("")}</ul>` : ""}</div>`;
  }
  // What the server answered, said on the screen.
  function told(r) {
    if (!r || !r.ok || r.status !== 200 || typeof r.json !== "function") return r;
    return r.json().then(b => { if (b && b.message) { if (typeof toast === "function") toast(b.message); else if (typeof alertLog === "function") alertLog(b.message); } return r; }).catch(() => r);
  }
  const ask = a => typeof sendTold === "function" ? Promise.resolve(sendTold(a)).then(told).catch(() => null) : null;
  // The definition the DM put in the box: JSON, an object. Answers { effect } or { error }.
  function parse(text) {
    let d; try { d = JSON.parse(String(text || "")); } catch { return { error: "The effect is not valid JSON." }; }
    if (!d || typeof d !== "object" || Array.isArray(d)) return { error: "The effect is one JSON object: id, name, operations..." };
    return { effect: d };
  }
  // Added to the DM's token card each time it is drawn (renderTokCard).
  function decorate(card, t) {
    if (!card || !t || !dm()) return;
    const box = document.createElement("div"); box.className = "tc-fx"; box.innerHTML = fold(t);
    const now = () => ((typeof state === "object" && state.tokens) || []).find(x => x.id === t.id);
    const field = q => box.querySelector(`[data-fx="${q}"]`);
    box.addEventListener("toggle", e => { if (e.target && e.target.dataset && e.target.dataset.fx === "fold") draft.open = e.target.open; }, true);
    box.addEventListener("input", e => { const k = e.target && e.target.dataset && e.target.dataset.fx; if (k === "json") draft.text = e.target.value; if (k === "spell") draft.spell = e.target.value; });
    box.addEventListener("change", e => {
      const k = e.target && e.target.dataset && e.target.dataset.fx;
      if (k === "preset") {
        const p = presetOf(e.target.value); draft.preset = e.target.value;
        if (p) { draft.text = JSON.stringify(definition(p), null, 1); field("json").value = draft.text; }
        field("hint").textContent = p ? p.hint : "Any effect definition: id, name, operations, duration, stack, removeOn.";
      }
      if (k === "source") { draft.source = e.target.value; field("held").innerHTML = heldOptions(); }
      if (k === "held") draft.held = e.target.value;
      if (k === "cvis") { const tok = now(); if (tok) ask({ type: "concentrationShow", tokenId: tok.id, visibility: e.target.value }); }
      if (k === "hush") draft.secret = !!e.target.checked;
    });
    box.addEventListener("click", e => {
      const b = e.target, k = b && b.dataset && b.dataset.fx, tok = now(); if (!k || !tok || !dm()) return;
      const li = b.closest ? b.closest("[data-fx-id]") : null, id = li && li.dataset.fxId, eff = id && on(tok.id).find(x => x.instanceId === id);
      if (k === "inspect" && id) { draft.inspect.has(id) ? draft.inspect.delete(id) : draft.inspect.add(id); if (typeof renderTokCard === "function") renderTokCard(); return; }
      if (k === "remove" && eff) { if (typeof confirm !== "function" || confirm(`Take ${eff.name} off ${tok.name}?`)) ask({ type: "effectRemove", instanceId: id }); return; }
      if (k === "secret" && eff) { ask({ type: "effectSecret", instanceId: id, secret: !eff.secret }); return; }
      if (k === "use" && eff && usable(eff)) { use(eff); return; }
      if (k === "fire") { ask({ type: "effectEvent", tokenId: tok.id, event: field("event").value }); return; }
      if (k === "cstart") {
        const name = String(field("spell").value || "").trim(); if (!name) return;
        const sent = ask({ type: "concentrationStart", tokenId: tok.id, name }); if (sent) sent.then(r => { if (r && r.ok) draft.spell = ""; }); return;
      }
      if (k === "cend") { const c = concOn(tok.id); if (c && (typeof confirm !== "function" || confirm(`End ${tok.name}'s concentration on ${c.name}? Every effect it holds ends.`))) ask({ type: "concentrationEnd", tokenId: tok.id }); return; }
      const row = b.closest ? b.closest("[data-fx-save]") : null, saveId = row && row.dataset && row.dataset.fxSave;
      if (saveId && (k === "cpass" || k === "cfail")) { ask({ type: "concentrationSave", tokenId: tok.id, saveId, passed: k === "cpass" }); return; }
      if (saveId && k === "croll") {
        const input = row.querySelector ? row.querySelector('[data-fx="bonus"]') : null, bonus = Math.trunc(Number(input ? input.value : 0)) || 0;
        ask({ type: "concentrationSave", tokenId: tok.id, saveId, bonus }); return;
      }
      if (k === "apply") {
        const p = parse(field("json").value);
        if (p.error) { if (typeof toast === "function") toast(p.error, "bad"); else if (typeof alertLog === "function") alertLog(p.error); return; }
        const a = { type: "effectApply", tokenId: tok.id, effect: p.effect, ...(draft.source ? { sourceId: draft.source } : {}), ...(draft.secret ? { secret: true } : {}),
          ...(draft.source && draft.held ? { concentration: draft.held } : {}) };
        const sent = ask(a);
        if (sent) sent.then(r => { if (r && r.ok) Object.assign(draft, { text: "", preset: "", secret: false, held: "" }); });
      }
    });
    card.appendChild(box);
  }
  // The player's hero panel: the effects on this hero and its companions, whole (the server sends a player only their own).
  function heroPanel(s, companions = []) {
    if (dm() || !s) return "";
    const ids = new Set([s.id, ...companions.map(c => c.id)]);
    const tokens = ((typeof state === "object" && state.tokens) || []).filter(t => ids.has(t.sheetId));
    const list = (fx().active || []).filter(e => tokens.some(t => t.id === e.tokenId));
    const conc = (fx().concentration || []).filter(c => tokens.some(t => t.id === c.tokenId));
    const held = conc.length ? `<p class="mh-conc">${conc.map(c => `<b>${h(c.target === s.name ? "Concentrating" : c.target + " concentrates")} on ${h(c.name)}</b>${c.saves ? ` <small>${c.saves === 1 ? "a Constitution save is" : c.saves + " Constitution saves are"} asked for</small>` : ""}`).join("<br>")}</p>` : "";
    if (!list.length) return held ? `<h3>Concentration</h3>${held}` : "";
    return `<h3>Effects on ${companions.length ? "my hero and companions" : "my hero"}</h3>${held}<ul class="mh-effects">${list.map(e => `<li><b>${h(e.name)}</b>${e.target && e.target !== s.name ? ` <small>on ${h(e.target)}</small>` : ""}
      <small>${h((e.does || []).join("; "))}</small><small>${h(e.duration)}${rounds(e) ? " · " + h(rounds(e)) : ""}${e.source ? " · from " + h(e.source) : ""}</small>${usesWords(e) ? `<small class="fx-uses">${h(usesWords(e))}</small>` : ""}
      ${usable(e) ? `<button class="mini" type="button" data-fx-use="${h(e.instanceId)}">${h(e.uses.die ? "Add " + e.name + " (" + e.uses.die + ") to my last roll" : "Use " + e.name)}</button>` : ""}</li>`).join("")}</ul>`;
  }
  // The hero panel is drawn by player.js: its Use buttons are answered here, once for the page. The button is off until the
  // server answers, and the server checks again that the effect is this player's and has a use left.
  function heroClick(ev) {
    const b = ev && ev.target && typeof ev.target.closest === "function" ? ev.target.closest("[data-fx-use]") : null;
    if (!b || dm() || b.disabled) return;
    const id = b.getAttribute("data-fx-use"), e = (fx().active || []).find(x => x.instanceId === id);
    if (!e || !usable(e)) return;
    b.disabled = true;
    const sent = use(e); if (sent) sent.then(() => { b.disabled = false; }); else b.disabled = false;
  }
  if (typeof document === "object" && document && typeof document.addEventListener === "function") document.addEventListener("click", heroClick);
  // The DM's Combat tab: every effect in the room on screen, with rounds left.
  function renderRoom(box, map) {
    if (!box) return;
    const list = dm() ? (fx().active || []).filter(e => e.map === map) : [], conc = dm() ? (fx().concentration || []).filter(c => c.map === map) : [];
    box.hidden = !list.length && !conc.length;
    box.innerHTML = list.length || conc.length ? `<h3>Active effects <small>(this room)</small></h3>${list.length ? `<ul class="fx-room">${list.map(e => `<li><b>${h(e.name)}</b> on ${h(e.target)}${e.secret ? ` <small class="fx-secret">secret</small>` : ""} <small>${h(rounds(e) || e.duration)}</small></li>`).join("")}</ul>` : ""}
      ${conc.length ? `<ul class="fx-room">${conc.map(c => `<li>${h(c.target)} concentrates on <b>${h(c.name)}</b>${c.visibility === "secret" ? ` <small class="fx-secret">secret</small>` : ""}${c.saves.length ? ` <small>${c.saves.length} save${c.saves.length === 1 ? "" : "s"} to answer</small>` : ""}</li>`).join("")}</ul>` : ""}
      <p class="hint">Select a token to inspect, remove or end its effects and concentration.</p>` : "";
  }
  return { PRESETS, setHomebrew, namesOn, badge, decorate, heroPanel, heroClick, renderRoom, parse };
})();
if (typeof module === "object" && module.exports) module.exports = ActiveEffects;
