// Diabolic VTT - the DM's Events panel (a campaign pack's content/area-events.json, checked by engine/area-events.js and sent
// in the DM's catalog as catalog.areaEvents). Only a campaign with the file has the panel; a player's screen is sent nothing
// of it and draws nothing here.
//   The Scene panel's Events: choose an area, then an event by its title (the list can leave out the resolved ones). The open
//   event shows its trigger, read-aloud, play text with its tables, checks, encounters, how the fight is won, reward, what to record, limits and
//   what the DM runs by hand. Its buttons mark it available, resolved or deferred (state.areaEvents.status, saved with the
//   game), send its read-aloud to the players as a chat line, and ask a chosen hero for one of its checks: the server makes
//   the roll request and names it by the event's title only, so the player's screen never reads a check's own label.
//   An event's key is never drawn as text: it is only what the buttons send.
// rowsOf, listHtml, eventHtml and statusWords are pure (tests/area-events-panel.test.js).
const AreaEventsPanel = (() => {
  const h = v => String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const ABILITY = { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma" };
  const statusOf = (table, id) => (table && (table[id] === "resolved" || table[id] === "deferred") ? table[id] : "available");
  // the words after an event's title in the list: "Resolved" (a once-only event: it will not come up again), "Deferred" or ""
  const statusWords = (e, st) => st === "resolved" ? (e.once ? "Resolved, once only" : "Resolved") : st === "deferred" ? "Deferred" : "";
  // the events of an area the list shows: all of them, or only those not yet resolved (and the open one, so that marking it
  // resolved does not take it from under the DM's eyes)
  const rowsOf = (area, table, openOnly, openId) => (area ? area.events : []).filter(e => !openOnly || e.id === openId || statusOf(table, e.id) !== "resolved");
  const dcOf = (r, L) => Number.isInteger(r.dc) ? r.dc : ({ easy: 10 + Math.floor(L / 4), medium: 12 + Math.floor(L / 3), hard: 14 + Math.floor(L / 2) })[r.dc];
  const skillAbility = (r, s) => r.fixedAbility ? r.ability : ((typeof SKILLS === "object" && SKILLS && (SKILLS.find(x => x[0] === s) || [])[1]) || r.ability);
  function listHtml(area, table, openOnly, openId) {
    const rows = rowsOf(area, table, openOnly, openId);
    if (!rows.length) return `<p class="hint">${area && area.events.length ? "Every event of this area is resolved." : "This area has no events."}</p>`;
    return rows.map(e => {
      const st = statusOf(table, e.id), words = [e.frequency || "", e.required ? "Required" : "", statusWords(e, st)].filter(Boolean).join(" · ");
      return `<button type="button" class="ev-row ${st}" data-event="${h(e.id)}" aria-expanded="${e.id === openId}"><b>${st === "resolved" ? "✓ " : ""}${h(e.title)}</b>${words ? `<small>${h(words)}</small>` : ""}</button>`;
    }).join("");
  }
  const para = (label, text) => text ? `<p class="ev-text"><b>${h(label)}:</b> ${h(text)}</p>` : "";
  function tableHtml(t) {
    return `${t.title ? `<h5>${h(t.title)}</h5>` : ""}<div class="ev-scroll"><table class="ev-table"><thead><tr>${t.columns.map(c => `<th>${h(c)}</th>`).join("")}</tr></thead><tbody>` +
      t.rows.map(r => `<tr>${r.map(c => `<td>${h(c)}</td>`).join("")}</tr>`).join("") + `</tbody></table></div>`;
  }
  function checkHtml(r, i, L, picked) {
    const rolled = r.kind === "save" ? ABILITY[r.ability] + " saving throw" : r.skills.length ? r.skills.map(s => ABILITY[skillAbility(r, s)] + " (" + s + ")").join(" or ") : ABILITY[r.ability] + " check";
    const dc = dcOf(r, L), tier = Number.isInteger(r.dc) ? "" : " (" + r.dc + " at level " + L + ")";
    return `<li><b>${h(r.label)}</b> <span class="ev-dc">DC ${h(dc)}${h(tier)} · ${h(rolled)}</span>${para("When", r.trigger)}${para("Success", r.success)}${para("Failure", r.failure)}` +
      (r.skills.length > 1 ? `<label>Skill <select data-skill="${i}">${r.skills.map(s => `<option value="${h(s)}"${s === picked ? " selected" : ""}>${h(s)}</option>`).join("")}</select></label> ` : "") +
      `<button type="button" class="mini" data-check="${i}">Ask this check</button></li>`;
  }
  // The open event. st: its status. heroes: [{ id, name }]. L: the encounter level (for an easy, medium or hard DC).
  // pick: { hero, adv, skills: { <row>: skill } }, what the DM chose before a redraw. asked: the roll requests made from this event, newest first.
  // noteOf(path): { name, url } of a campaign note the app can open, or null (the notes an event names are links the Reference opens).
  const baseName = path => String(path).split("/").pop().replace(/\.md$/i, "");
  function noteLinks(e, noteOf) {
    const paths = [...(e.notes || []), ...(e.creatures || []).map(c => c.note).filter(Boolean)].filter((p, i, all) => all.indexOf(p) === i);
    if (!paths.length) return "";
    return `<h5>Notes</h5><ul class="ev-plain">${paths.map(p => { const n = noteOf(p); return `<li>${n ? `<a class="wl" href="${h(n.url)}" data-note="${h(n.url)}">${h(n.name || baseName(p))}</a>` : h(baseName(p))}</li>`; }).join("")}</ul>`;
  }
  function eventHtml(e, st, heroes, L, pick = {}, asked = [], noteOf = () => null) {
    const head = e.context || [e.type, e.frequency, e.required ? "Required" : ""].filter(Boolean).join(" · ");
    let html = `<p class="hint">${h(head)}${e.where ? `${head ? " · " : ""}Where: ${h(e.where)}` : ""}</p>` +
      `<div class="ev-actions" role="group" aria-label="Status of this event">` + [["available", "Available"], ["resolved", "Resolved"], ["deferred", "Deferred"]].map(([v, t]) =>
        `<button type="button" class="mini" data-status="${v}" aria-pressed="${st === v}">${t}</button>`).join("") + `</div>` +
      (st === "resolved" && e.once ? `<p class="hint">Resolved: it happens once and will not come up again.</p>` : "") + para("Trigger", e.trigger);
    if (e.readAloud) html += `<blockquote class="ev-read">${h(e.readAloud)}</blockquote><button type="button" class="mini" data-read="1" title="Sends these words to every player as a chat line">Show read-aloud to players</button>`;
    else if (e.readAloudFrom) html += para("Read-aloud, from the notes", e.readAloudFrom);
    html += para("Play", e.play) + (e.more || []).map(m => para(m.label, m.text)).join("") + (e.tables || []).map(tableHtml).join("");
    if (e.checks) html += `<h5>Checks</h5>` + (heroes.length ? `<label>Hero <select data-hero="1">${heroes.map(s => `<option value="${h(s.id)}"${s.id === pick.hero ? " selected" : ""}>${h(s.name)}</option>`).join("")}</select></label> ` +
      `<label>Mode <select data-adv="1">${[["", "Normal"], ["adv", "Advantage"], ["dis", "Disadvantage"]].map(([v, t]) => `<option value="${v}"${v === (pick.adv || "") ? " selected" : ""}>${t}</option>`).join("")}</select></label>` : `<p class="hint">No hero is in the game yet, so no check can be asked.</p>`) +
      `<p class="hint">The player is asked to roll for "${h(e.title)}": the check's own name, outcomes and DC stay here.</p>` +
      `<ul class="ev-checks">${e.checks.map((r, i) => checkHtml(r, i, L, (pick.skills || {})[i])).join("")}</ul>` +
      (asked.length ? `<p class="ev-text"><b>Asked:</b> ${asked.map(h).join("; ")}</p>` : "");
    if (e.encounters) html += `<h5>Encounters</h5><ul class="ev-plain">${e.encounters.map(n => `<li><b>${h(n.name)}</b>${n.room ? " (" + h(n.room) + ")" : ""}: ${n.sizes.map(z => h(z.size + ": " + z.creatures)).join("; ")}</li>`).join("")}</ul>`;
    html += para("Won when", e.victory) + para("Reward", e.reward) + para("Record", e.record) + para("Limits", e.limits) + para("At the table", e.tabletop);
    if (e.byHand) html += `<h5>Run by hand</h5><ul class="ev-plain">${e.byHand.map(t => `<li>${h(t)}</li>`).join("")}</ul>`;
    html += noteLinks(e, noteOf);
    return html + `<p data-say="1" role="status" class="hint"></p>`;
  }

  // ---------- the page ----------
  let areaId = "", openId = "", openOnly = false, listSig = "", bodySig = "", areaSig = "";
  const pick = { hero: "", adv: "", skills: {} }, body = typeof document === "object" ? Object.assign(document.createElement("div"), { className: "ev-body" }) : null;
  const pack = () => (typeof catalog === "object" && catalog && catalog.areaEvents) || null;
  // the areas and events of the map on screen (room-materials.js); the open event stays while the DM stays on its map
  let openMap = null;
  function here(P) {
    const R = typeof RoomMaterials === "object" ? RoomMaterials : null;
    if (!P || !R) return P;
    const vm = viewMap();
    if (vm !== openMap) { if (openId && !R.of("events", openId)) openId = ""; openMap = vm; }
    if (!R.active()) return P;
    return { ...P, areas: P.areas.map(a => ({ ...a, events: a.events.filter(e => e.id === openId || R.of("events", e.id)) })).filter(a => a.events.length) };
  }
  const table = () => ((typeof state === "object" && state && state.areaEvents) || {}).status || {};
  const say = t => { const s = body && body.querySelector("[data-say]"); if (s) s.textContent = t; };
  function render() {
    if (typeof document !== "object" || typeof $ !== "function") return;
    const box = $("#areaEventsBox"); if (!box) return;
    const P = isDM() ? here(pack()) : null;
    box.hidden = !P || !P.areas.length;
    if (box.hidden) return;
    const T = table(), area = P.areas.find(a => a.id === areaId) || P.areas[0]; areaId = area.id;
    const left = a => a.events.filter(e => statusOf(T, e.id) !== "resolved").length;
    const sigA = JSON.stringify([P.areas.map(a => [a.id, a.events.length, left(a)]), areaId]);
    if (sigA !== areaSig) {
      areaSig = sigA;
      $("#areaEventsArea").innerHTML = P.areas.map(a => `<option value="${h(a.id)}"${a.id === areaId ? " selected" : ""}>${h(a.title)} (${left(a)} of ${a.events.length} not resolved)</option>`).join("");
      $("#areaEventsSummary").textContent = area.summary || "";
      $("#areaEventsAbout").hidden = !area.summary;
    }
    if (openId && !area.events.some(e => e.id === openId)) openId = "";
    const sigL = JSON.stringify([areaId, openOnly, openId, area.events.map(e => [e.id, statusOf(T, e.id)])]);
    if (sigL !== listSig) {
      listSig = sigL;
      const focused = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.event : "";
      body.remove();
      $("#areaEventsList").innerHTML = listHtml(area, T, openOnly, openId);
      if (focused) { const again = [...$("#areaEventsList").querySelectorAll("button[data-event]")].find(b => b.dataset.event === focused); if (again) again.focus(); }
    }
    const e = openId ? area.events.find(x => x.id === openId) : null, row = e && [...$("#areaEventsList").querySelectorAll("button[data-event]")].find(b => b.dataset.event === openId);
    if (!e) { body.remove(); bodySig = ""; return; }
    const heroes = SheetRoles.heroes(state.sheets || []).map(s => ({ id: s.id, name: s.name })), L = Math.max(1, Math.min(20, Number(state.campaign && state.campaign.L) || 1));
    if (!heroes.some(s => s.id === pick.hero)) pick.hero = heroes.length ? heroes[0].id : "";
    // the roll requests this event made (named by its title), newest first
    const asked = (state.encounterRolls || []).filter(r => r.label === e.title).slice(-4).reverse().map(r => r.name + ": " + (r.status === "rolled" ? r.result.total + (r.dc === null ? "" : r.success ? ", success" : ", failure") : r.status));
    const noteOf = path => { const url = "/content/" + encodeURI(path), c = typeof catalog === "object" && catalog ? catalog : {}, n = (c.notes || []).find(x => x && x.url === url) || (c.monsters || []).find(x => x && x.note === url); return n ? { name: n.name, url } : null; }; // a creature's note is the monster's, not a Reference note
    const sigB = JSON.stringify([e.id, statusOf(T, e.id), heroes, L, asked]);
    if (sigB !== bodySig) { bodySig = sigB; body.innerHTML = eventHtml(e, statusOf(T, e.id), heroes, L, pick, asked, noteOf); }
    if (row && row.nextSibling !== body) row.after(body);
  }
  async function act(action, done) {
    try {
      const r = await send(action);
      if (!r.ok) { say((await refusalText(r)).trim() || "That could not be done."); return; }
      const reply = r.status === 200 ? await r.json().catch(() => ({})) : {};
      say(reply && reply.message ? reply.message : done);
    } catch { say("Connection failed. Try again."); }
  }
  if (typeof document === "object" && typeof $ === "function" && $("#areaEventsBox")) {
    $("#areaEventsArea").addEventListener("change", ev => { areaId = ev.target.value; openId = ""; areaSig = listSig = ""; pick.skills = {}; render(); });
    $("#areaEventsOpenOnly").addEventListener("change", ev => { openOnly = ev.target.checked; render(); });
    $("#areaEventsList").addEventListener("change", ev => {
      const d = ev.target.dataset || {};
      if (d.hero) pick.hero = ev.target.value; else if (d.adv) pick.adv = ev.target.value; else if (d.skill !== undefined) pick.skills[d.skill] = ev.target.value;
    });
    $("#areaEventsList").addEventListener("click", ev => {
      const row = ev.target.closest("button[data-event]");
      if (row) { openId = row.dataset.event === openId ? "" : row.dataset.event; pick.skills = {}; bodySig = ""; render(); if (openId) row.scrollIntoView({ block: "nearest" }); return; }
      const b = ev.target.closest("button"), P = pack(), e = b && openId && P ? P.areas.flatMap(a => a.events).find(x => x.id === openId) : null;
      if (!e || b.disabled) return;
      if (b.dataset.status) act({ type: "areaEvent", event: e.id, status: b.dataset.status }, "");
      else if (b.dataset.read) act({ type: "areaEventReadAloud", event: e.id }, "The read-aloud was sent to the players' chat.");
      else if (b.dataset.check !== undefined) {
        const i = Number(b.dataset.check), hero = SheetRoles.heroes(state.sheets || []).find(s => s.id === pick.hero);
        if (!hero) { say("Choose a hero first."); return; }
        act({ type: "areaEventCheck", event: e.id, check: i, sheetId: hero.id, skill: pick.skills[i] || "", adv: pick.adv }, `${hero.name} is asked to roll for "${e.title}". The result comes to your chat.`);
      }
    });
  }
  // Opens one event by its key, from another part of the DM's screen (lair-combat-guide.js): its area, the event, and its place in the panel.
  function open(id) {
    const P = pack(), area = P && P.areas.find(a => a.events.some(e => e.id === id)); if (!area || !isDM()) return false;
    areaId = area.id; openId = id; openMap = viewMap(); pick.skills = {}; areaSig = listSig = bodySig = ""; render();
    if ($("#scene").hidden) sceneOpen(true);
    if (typeof DmModes === "object") DmModes.reveal($("#areaEventsBox"));
    const row = [...$("#areaEventsList").querySelectorAll("button[data-event]")].find(b => b.dataset.event === id);
    if (row) { row.scrollIntoView({ block: "start" }); row.focus({ preventScroll: true }); }
    return true;
  }
  return { render, open, rowsOf, listHtml, eventHtml, statusWords };
})();
// drawn with everything else a state update redraws (app.js renderAll)
if (typeof renderAll === "function") renderAll = (base => function () { base(); AreaEventsPanel.render(); })(renderAll);
