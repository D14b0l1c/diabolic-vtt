"use strict";
// Diabolic VTT - the DM's campaign ledger in the Campaign tracker (server: engine/campaign-ledger.js) and the Fifth Toll on
// every screen. The tracker shows:
//   the Essence ledger   every Essence earned: bottled (who carries it), absorbed (by whom), smashed or faded; add one
//   candy                Trick-or-Treat rolls on the campaign's table: each hero's held candy (crush a Trick, eat a Treat,
//                        give it to another hero, feed Candy of Restoration to a hero at 0 hit points), the Treats each
//                        hero has eaten, the party's shared crushed Tricks (and those that wait for the next encounter)
//   death and revival    confirm a hero's death (candy and absorbed powers are lost), bring a hero back (a sacrificed bottle,
//                        or by magic)
//   the end of the night the Fifth Toll at five types; after it the five types, the villain's powers for them from the
//                        campaign's power note, the dawn countdown (12 final rounds; the DM can step it) and the endings
//   Essence cards        a thumbnail of each Essence's card in the ledger, and every type's card, for the DM to open
// html() is pure (tested); act() turns a click or change into the action the server checks.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CampaignLedgerPanel = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  const SUMMON = 5, ROUNDS = 10, DAWN = 12;
  const e = v => String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const short = t => String(t || "").replace(/^Essence of /, "");
  const heroesOf = st => (st.sheets || []).filter(s => s && !s.role && typeof s.id === "string");
  const bottled = c => [...new Set((c.essenceLedger || []).filter(x => x.status === "bottled").map(x => x.type))].sort();
  const STATUS = { bottled: "bottled", absorbed: "absorbed", destroyed: "smashed", faded: "faded" };
  const LABEL = { str: "STR", dex: "DEX", con: "CON", int: "INT", wis: "WIS", cha: "CHA", speed: "ft speed", ac: "AC", attack: "to attack", crit: "crit range" };
  // signed totals of candy rolls by what they change: "+2 STR, +1 AC"
  function tally(list) {
    const t = {}; for (const r of list) if (r.stat) t[r.stat] = (t[r.stat] || 0) + r.delta;
    return Object.keys(t).filter(k => t[k]).map(k => `${t[k] > 0 ? "+" : ""}${t[k]} ${LABEL[k] || k}`).join(", ");
  }

  // The villain's powers for the summoning types, from a table in the campaign's power note: | # | Essence | Power | T1 | T2 | T3 |
  function powerRows(noteText, types, tier) {
    const want = new Set(types.map(short)), out = [];
    for (const line of String(noteText || "").split(/\r?\n/)) {
      if (!/^\|\s*\d+\s*\|/.test(line)) continue;
      const cells = line.replace(/^\||\|$/g, "").split("|").map(x => x.trim());
      if (cells.length >= 6 && want.has(cells[1])) out.push({ essence: cells[1], power: cells[2], detail: cells[2 + Math.min(3, Math.max(1, tier))] });
    }
    return out;
  }

  function finaleBox(c, st, opts) {
    if (opts.toll === false) return ""; // false on a map the summoning does not belong to (room-materials.js)
    const f = c.finale, have = bottled(c), round = Number(c.round) || 0;
    if (f && f.stage !== "summoned") return `<div class="finale ended"><b>${{ victory: "🌅 Victory", midnight: "🕛 Midnight failure", defeat: "🕯 Defeat", dawn: "🌄 Dawn: the souls stay trapped" }[f.stage] || e(f.stage)}</b>. The night is over. Read the ending from the campaign notes; reset the campaign to play again.</div>`;
    if (f) {
      const down = (st.tokens || []).some(t => t.kind === "villain" && t.hpMax && t.hp <= 0);
      const rows = powerRows(opts.powerNote, f.types || [], opts.tier || 1);
      return `<div class="finale"><b>🔔 Summoned</b> at midnight with ${(f.types || []).map(t => e(short(t))).join(", ")} · trust ${e(f.trust)} and L ${e(f.level)} frozen
        ${dawnBox(f, down)}
        ${rows.length ? `<ul class="powers">${rows.map(r => `<li><b>${e(r.power)}</b> (${e(r.essence)}): ${e(r.detail)}</li>`).join("")}</ul>` : ""}
        <div><button class="mini enc" data-led="end" data-v="victory" ${down ? "" : `disabled title="When the villain is at 0 hit points"`}>Victory</button>
        <button class="mini danger" data-led="end" data-v="defeat">Defeat</button></div></div>`;
    }
    const allDead = heroesOf(st).length > 0 && heroesOf(st).every(h => c.fallen && c.fallen[h.id]);
    const pick = have.length > SUMMON ? `<div class="ess">Choose five: ${have.map(t => `<label><input type="checkbox" data-toll="${e(t)}"> ${e(short(t))}</label>`).join("")}</div>` : "";
    return `<div class="finale"><button class="mini enc" data-led="toll" ${have.length >= SUMMON ? "" : `disabled title="${SUMMON} different bottled Essences are needed"`}>Ring the Fifth Toll (summon)</button>${pick}
      ${round >= ROUNDS && have.length < SUMMON ? `<button class="mini danger" data-led="end" data-v="midnight">Midnight failure</button>` : ""}
      ${allDead ? `<button class="mini danger" data-led="end" data-v="defeat">Every hero is dead: defeat</button>` : ""}</div>`;
  }

  // the dawn countdown: the mansion's time, the final round and what is left; the DM's one-round corrections
  function dawnBox(f, down) {
    const done = Math.min(DAWN, Math.max(0, Number(f.dawn) || 0)), m = 30 * done, h = Math.floor(m / 60), time = `${h === 0 ? 12 : h}:${String(m % 60).padStart(2, "0")} AM`;
    return `<div class="dawn">🌄 Until dawn: <b>${time}</b> · final round ${Math.min(DAWN, done + 1)} of ${DAWN} · ${DAWN - done} left${down ? " · <b>the villain is down: the countdown stands still</b>" : ""}
      <button class="mini" data-led="dawn" data-v="-1" ${done && !down ? "" : "disabled"} title="Take back one completed final round">−1</button>
      <button class="mini" data-led="dawn" data-v="1" ${down ? "disabled" : ""} title="One final round completed (the summoning room's initiative counts its rounds by itself)">+1</button></div>`;
  }
  // a small card thumbnail that opens the card (client/card-reveal.js); a missing picture leaves the name
  const cardButton = (type, label) => `<button class="mini led-card" data-led-card="${e(type)}" title="Show the card of ${e(type)}"><img src="${e((typeof ContentKey === "object" ? ContentKey.src("/content/Handouts/images/Essences/" + encodeURIComponent(type) + ".webp") : "/content/Handouts/images/Essences/" + encodeURIComponent(type) + ".webp"))}" alt="" data-pic>${label ? `<span>${e(label)}</span>` : ""}</button>`;

  function html(c, st, opts = {}) {
    c = c || {}; st = st || {};
    const heroes = heroesOf(st), types = opts.types || [], over = !!(c.finale && c.finale.stage !== "summoned");
    const name = id => (heroes.find(h => h.id === id) || {}).name || "nobody";
    const heroOpts = (sel, none) => (none ? `<option value="">${e(none)}</option>` : "") + heroes.map(h => `<option value="${e(h.id)}" ${h.id === sel ? "selected" : ""}>${e(h.name)}</option>`).join("");
    const ledger = c.essenceLedger || [], fallen = c.fallen || {}, log = c.candyLog || [];
    const candy = opts.candy !== false; // false on a map the candy does not belong to (room-materials.js)
    const used = r => !r.state || r.state === "used";
    const treats = id => log.filter(r => r.kind === "treat" && used(r) && (r.eater || r.heroId) === id && !r.lost && !r.restore);
    const crushed = log.filter(r => r.kind === "trick" && used(r)), tricks = tally(crushed);
    // crushed during a fight still running: on the monsters of the next encounter, not that one
    const running = Object.values(st.init || {}).map(it => it && Number.isInteger(it.encounter) ? it.encounter : 0);
    const waiting = running.length ? tally(crushed.filter(r => (Number(r.crushedIn) || 0) >= Math.min(...running))) : "";
    const held = id => log.filter(r => r.state === "held" && r.holder === id);
    const downed = heroes.filter(h => !fallen[h.id] && Number.isFinite(h.hpMax) && Number(h.hp) <= 0);
    const rows = ledger.map(x => `<tr><td>${cardButton(x.type, "")} ${e(short(x.type))}</td><td>${STATUS[x.status] || e(x.status)}</td><td>${x.status === "bottled" && !over
      ? `<select data-led="holder" data-id="${e(x.id)}">${heroOpts(x.holder, "nobody")}</select> <button class="mini" data-led="smash" data-id="${e(x.id)}" title="The bottle is smashed or sacrificed">Smash</button>`
      : x.status === "absorbed" ? e(name(x.holder)) + (over ? "" : ` <button class="mini" data-led="fade" data-id="${e(x.id)}" title="The power ends">Fade</button>`) : ""}</td></tr>`).join("");
    const add = over || !types.length ? "" : `<div class="led-add"><select data-led-in="type">${types.map(t => `<option value="${e(t)}">${e(short(t))}</option>`).join("")}</select>
      <select data-led-in="status"><option value="bottled">bottled</option><option value="absorbed">absorbed</option></select>
      <select data-led-in="holder">${heroOpts(null, "nobody")}</select> <button class="mini enc" data-led="add">Add Essence</button></div>`;
    const heroRows = heroes.map(h => {
      const dead = !!fallen[h.id], spare = ledger.filter(x => x.status === "bottled");
      const life = over ? "" : dead && opts.revive === false ? `<b class="dead">dead</b>` : dead
        ? `<b class="dead">dead</b> <select data-led-in="price-${e(h.id)}"><option value="">by magic (no bottle)</option>${c.finale ? "" : spare.map(x => `<option value="${e(x.id)}">sacrifice ${e(short(x.type))}${x.holder ? ", carried by " + e(name(x.holder)) : ""}</option>`).join("")}</select> <button class="mini" data-led="revive" data-id="${e(h.id)}">Revive</button>`
        : `<button class="mini danger" data-led="fell" data-id="${e(h.id)}" title="Confirmed death: the Treats eaten and absorbed powers are lost; held candy stays with the hero">Dead</button>`;
      const powers = [...new Set(ledger.filter(x => x.status === "absorbed" && x.holder === h.id).map(x => short(x.type)))];
      const mine = treats(h.id);
      const bag = held(h.id).map(r => `<li class="${r.kind}">${e(r.name)}${over ? "" : `${dead ? "" : r.restore
          ? (downed.some(x => x.id !== h.id) ? ` <select data-led-in="feed-${e(r.id)}">${downed.filter(x => x.id !== h.id).map(x => `<option value="${e(x.id)}">${e(x.name)}</option>`).join("")}</select> <button class="mini" data-led="feed" data-id="${e(r.id)}" data-hero="${e(h.id)}" title="Feed it to a hero at 0 hit points within 5 ft: back to full hit points">Feed</button>` : "")
          : ` <button class="mini" data-led="use" data-id="${e(r.id)}" data-hero="${e(h.id)}" title="${r.kind === "trick" ? "Crush it: on every monster of later encounters" : "Eat it: the effect goes to this hero"}">${r.kind === "trick" ? "Crush" : "Eat"}</button>`}
          <select data-led-in="give-${e(r.id)}">${heroes.filter(x => x.id !== h.id && !fallen[x.id]).map(x => `<option value="${e(x.id)}">${e(x.name)}</option>`).join("")}</select> <button class="mini" data-led="give" data-id="${e(r.id)}" data-hero="${e(h.id)}" title="Hand it to that hero">Give</button>`}</li>`).join("");
      return `<tr><td>${e(h.name)}</td>${!candy ? "" : `<td><b>${mine.length}</b> eaten ${e(tally(mine))}${bag ? `<ul class="candy-held">${bag}</ul>` : ""}${over || dead ? "" : `<br><input type="number" min="1" max="4" placeholder="d4" data-led-in="c4-${e(h.id)}" title="Leave empty to roll here"> <input type="number" min="1" max="20" placeholder="d20" data-led-in="c20-${e(h.id)}" title="Leave empty to roll here"> <button class="mini" data-led="candy" data-id="${e(h.id)}" title="One Trick-or-Treat roll: d4 odd Trick, even Treat; empty dice are rolled. The candy goes into the hero's inventory">Candy roll</button> <button class="mini" data-led="discovery" data-id="${e(h.id)}" title="The hidden opening reward: one Treat roll, no d4">Hidden Treat</button>`}</td>`}
        <td>${powers.map(e).join(", ") || "-"}</td><td>${life}</td></tr>`;
    }).join("");
    return `${finaleBox(c, st, opts)}
      <details data-k="trk-led" ${opts.open && opts.open.has("trk-led") ? "open" : ""}><summary>Essence ledger (${ledger.length})</summary>
        <table class="ledger"><tr><th>Essence</th><th>Now</th><th>Carried by / absorbed by</th></tr>${rows || `<tr><td colspan="3">None yet.</td></tr>`}</table>${add}</details>
      ${types.length ? `<details data-k="trk-cards" ${opts.open && opts.open.has("trk-cards") ? "open" : ""}><summary>Essence cards (DM: every type; players see a card once it is awarded)</summary>
        <div class="led-cards">${types.map(t => cardButton(t, short(t))).join("")}</div></details>` : ""}
      <details data-k="trk-heroes" ${opts.open && opts.open.has("trk-heroes") ? "open" : ""}><summary>Heroes: ${candy ? "candy, " : ""}powers, death</summary>
        <table class="ledger"><tr><th>Hero</th>${candy ? "<th>Treats</th>" : ""}<th>Absorbed</th><th></th></tr>${heroRows || `<tr><td colspan="4">No heroes yet.</td></tr>`}</table>
        ${!candy ? "" : `<div>Crushed Tricks on every monster of later encounters: ${tricks ? `<b>${e(tricks)}</b>` : "none yet"}${waiting ? ` · not on the fight running now: <b>${e(waiting)}</b>` : ""}</div>`}
        ${candy && log.length ? `<details data-k="trk-candylog" ${opts.open && opts.open.has("trk-candylog") ? "open" : ""}><summary>Candy rolls (${log.length})</summary><ol class="candy-log">${log.slice(-40).map(r => `<li>${e(name(r.heroId))}: ${r.d4 ? "d4 " + e(r.d4) + ", " : ""}d20 ${e(r.d20)} → ${e(r.name)}${r.state === "held" ? " (held" + (r.holder && r.holder !== r.heroId ? " by " + e(name(r.holder)) : "") + ")" : r.kind === "trick" ? " (crushed)" : r.eater && r.eater !== r.heroId ? " (eaten by " + e(name(r.eater)) + ")" : " (eaten)"}${r.lost ? " (lost)" : ""}</li>`).join("")}</ol></details>` : ""}</details>`;
  }

  // The action for a click on a ledger control, read from the tracker box; null when the click was not on one.
  function act(target, box, c) {
    const k = target && target.dataset && target.dataset.led; if (!k) return null;
    const val = n => { const el = box.querySelector(`[data-led-in="${n}"]`); return el ? el.value : ""; };
    const id = target.dataset.id;
    if (k === "add") return { type: "essenceAdd", essence: val("type"), status: val("status"), holder: val("holder") || null };
    if (k === "smash") return { type: "essenceChange", id, status: "destroyed", confirm: "Smash this bottle? It cannot be used again." };
    if (k === "fade") return { type: "essenceChange", id, status: "faded" };
    if (k === "holder") return { type: "essenceChange", id, holder: target.value || null };
    if (k === "candy") { const d4 = val("c4-" + id), d20 = val("c20-" + id); return { type: "candy", heroId: id, ...(d4 ? { d4: Number(d4) } : {}), ...(d20 ? { d20: Number(d20) } : {}) }; }
    if (k === "discovery") { const d20 = val("c20-" + id); return { type: "candy", heroId: id, source: "discovery", ...(d20 ? { d20: Number(d20) } : {}) }; }
    if (k === "use") return { type: "candyUse", heroId: target.dataset.hero, id };
    if (k === "give") { const to = val("give-" + id); return to ? { type: "candyGive", heroId: target.dataset.hero, id, to } : null; }
    if (k === "feed") { const to = val("feed-" + id); return to ? { type: "candyFeed", heroId: target.dataset.hero, id, to } : null; }
    if (k === "fell") return { type: "heroFell", heroId: id, confirm: "Confirm this hero's death? The Treats they have eaten and their absorbed powers are lost; the candy they hold stays with them for you to hand on." };
    if (k === "revive") { const b = val("price-" + id); return { type: "heroRevive", heroId: id, ...(b ? { bottleId: b } : {}) }; }
    if (k === "toll") {
      const chosen = [...box.querySelectorAll("[data-toll]")].filter(x => x.checked).map(x => x.dataset.toll);
      return { type: "fifthToll", ...(chosen.length ? { types: chosen } : {}), confirm: "Ring the Fifth Toll? The clock strikes midnight, every hero goes to the hall and the villain is summoned. This cannot be undone." };
    }
    if (k === "dawn") return Number(target.dataset.v) > 0
      ? { type: "dawnStep", by: 1, confirm: "Count one more final round as completed? The mansion moves 30 minutes; at the twelfth, dawn ends the night." }
      : { type: "dawnStep", by: -1, confirm: "Take back one completed final round?" };
    if (k === "end") return { type: "campaignEnd", outcome: target.dataset.v, confirm: "End the night with this outcome? Only a campaign reset starts it again." };
    return null;
  }

  // The Fifth Toll on this screen: once per summoning, if it rang in the last minute. Six seconds; a click skips it.
  function tollOverlay(doc, store, campaign, now) {
    const f = campaign && campaign.finale;
    if (!f || !f.at || !doc || !doc.body) return false;
    const key = "dvtt-toll-" + f.at;
    if (Math.abs(now - f.at) > 60000 || (store && store.getItem(key))) return false;
    if (store) store.setItem(key, "1");
    const o = doc.createElement("div");
    o.className = "toll-overlay"; o.setAttribute("role", "dialog"); o.setAttribute("aria-label", "The Fifth Toll");
    o.innerHTML = `<div class="toll-bells">${"<span>🔔</span>".repeat(5)}</div><div class="toll-lights">${"<i></i>".repeat(5)}</div>
      <p class="toll-text">The Grandfather Clock strikes midnight.</p><p class="toll-skip">Click to continue</p>`;
    const close = () => { if (o.parentNode) o.parentNode.removeChild(o); };
    o.addEventListener("click", close);
    doc.body.appendChild(o);
    setTimeout(close, 6000);
    return true;
  }

  return Object.freeze({ html, act, powerRows, tollOverlay });
});
// In the page (after app.js): the Fifth Toll on every screen, DM and players alike, checked with every update.
if (typeof window === "object" && typeof renderAll === "function")
  renderAll = (base => function () { base(); CampaignLedgerPanel.tollOverlay(document, localStorage, state.campaign, Date.now()); })(renderAll);
