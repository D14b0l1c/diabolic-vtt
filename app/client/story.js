// Diabolic VTT - DM Story tab: campaign tracker, this room's runbook (stages you tick off), and reference notes
let storyMap = null, clueRows = null;
const openKeys = new Set(JSON.parse(localStorage.getItem("dvtt-open") || "[]"));
const saveOpen = () => localStorage.setItem("dvtt-open", JSON.stringify([...openKeys]));

function renderStory() {
  if (!isDM()) return;
  migrateTeams();
  renderDMDiceGuide();
  renderTracker();
  // parts outside the tracker that a campaign's switches hide: the Devil's Die hint of "Groups and lairs", the candy wording
  if (typeof CampaignFeatures === "object") for (const id of ["#lairGroups", "#monsterCombat"]) CampaignFeatures.apply($(id), catalog);
  if (storyMap !== viewMap()) { storyMap = viewMap(); drawRoomNotes(); }
  else markProgress();
  if (typeof CounterplayPanel === "object") CounterplayPanel.render($("#counterplay"), (state.counterplay || {})[storyMap], storyMap);
  if (!$("#refPick").options.length) renderRefPick();
}
// the Reference list: every menu note, or the ones of the map on screen (room-materials.js)
function renderRefPick() {
  const groups = {};
  const own = typeof RoomMaterials === "object" ? RoomMaterials : null;
  const add = n => (groups[n.group] = groups[n.group] || []).push(n);
  for (const n of menuNotes(catalog.notes)) if (!own || own.note(n.url)) add(n);
  if (own) own.extraNotes().forEach(add);
  $("#refPick").innerHTML = `<option value="">Open a note...</option>` + Object.entries(groups).map(([g, ns]) =>
    `<optgroup label="${esc(g)}">${ns.map(n => `<option value="${esc(n.url)}">${esc(n.name)}</option>`).join("")}</optgroup>`).join("");
  if (typeof refUrl === "string" && [...$("#refPick").options].some(o => o.value === refUrl)) $("#refPick").value = refUrl;
}

// ---------- campaign tracker ----------
// What "Reset the campaign" says it clears: only the parts this campaign has (campaign.json switches, client/campaign-features.js).
function resetHint() {
  const on = name => typeof CampaignFeatures !== "object" || CampaignFeatures.on(catalog, name);
  return (on("campaignClock") ? "Puts the clock back to 7:00 PM and clears " : "Clears ")
    + [on("devilsDie") && "the Devil's Die", on("essence") && "Essences", on("finalProgression") && "trust", on("essence") && "clues", "repeat visits", "ticked story steps", "fights", "monsters and the chat."].filter(Boolean).join(", ");
}
// A clue unlocks at each new highest count of unique bottled Essences and stays unlocked when an Essence is later sacrificed:
// the server keeps the highest count reached (campaign.essenceHigh).
function cluesUnlocked(c) { return Math.min(5, Math.max(Number(c && c.essenceHigh) || 0, ((c && c.essences) || []).length)); }
async function renderTracker() {
  const box = $("#tracker"), c = state.campaign || {}; if (!c || (box.contains(document.activeElement) && !document.activeElement.matches('button'))) return;
  if (!clueRows) {
    const story = (catalog.notes || []).find(n => n.name === "Storyline");
    const sec = section(await getNote(story && story.url), "Alistair clues");
    clueRows = sec.split(/\r?\n/).filter(l => /^\|\s*\d/.test(l)).slice(0, 5).map(l => l.replace(/^\||\|$/g, "").split("|").map(x => x.trim()));
  }
  const essences = [...new Set((catalog.monsters || []).map(m => m.essence).filter(Boolean))].sort();
  // the villain's powers by Essence: the campaign note whose name ends in "Essence Powers", read once the toll has rung
  const powerNoteRef = c.finale && c.finale.types && (catalog.notes || []).find(n => / Essence Powers$/.test(n.name));
  const powerNote = powerNoteRef ? await getNote(powerNoteRef.url) : "";
  const have = c.essences || [], n = have.length, open = cluesUnlocked(c), r = c.round || 0, trust = c.trust || 0;
  const time = Expedition.clockTime(c); // after the toll, the dawn countdown's time
  // what belongs to one room is on that map only (room-materials.js; "Show everything" brings it back)
  const here = tool => typeof RoomMaterials !== "object" || RoomMaterials.of("tools", tool);
  box.innerHTML = `<h3>Campaign tracker</h3>
    <div class="trk">
      <div class="clock-box" data-feature="campaignClock">
        <div class="clock-now">🕰 <b>${time}</b> · <b>${Expedition.roundLabel(r)}</b></div>
        <div class="clock-btns"><button class="mini" data-a="rminus" title="Move the clock back 30 minutes (one round)" ${r <= 0 ? "disabled" : ""}>− 30 min</button><button class="mini" data-a="rup" title="Move the clock forward 30 minutes (one round) without announcing it" ${r >= 10 ? "disabled" : ""}>+ 30 min</button><button class="mini" data-a="rreset" title="Back to 7:00 PM, expedition round 1 of 10">Reset clock</button></div>
        <label class="clock-set">Set the time <select data-a="rset">${[...Array(11)].map((_, i) => { const mm = 19 * 60 + 30 * i, hh = Math.floor(mm / 60); return `<option value="${i}" ${i === r ? "selected" : ""}>${((hh + 11) % 12) + 1}:${String(mm % 60).padStart(2, "0")} ${hh >= 12 && hh < 24 ? "PM" : "AM"} · ${i >= Expedition.ROUNDS ? "all rounds played" : "round " + Expedition.roundNow(i) + " of " + Expedition.ROUNDS}</option>`; }).join("")}</select></label>
        <div><button class="mini enc" data-a="rplus" title="This round is over: advance the clock 30 minutes and announce the next round to everyone" ${r >= 10 ? "disabled" : ""}>Next round (clock strikes)</button></div>
        <small class="dimtxt">+ / − and "Set the time" change the clock quietly. "Next round" tells the players.</small>
      </div>
      ${dieBox(c)}
      <div data-feature="essence">Essences bottled (unique): <b class="${n >= 5 ? "ok" : ""}">${n}/5</b>${n >= 5 ? " · ready to summon Umbraeth!" : ""}</div>
      ${typeof CampaignLedgerPanel === "object" ? `<div data-feature="essence">${CampaignLedgerPanel.html(c, state, { types: essences.filter(t => typeof RoomMaterials !== "object" || RoomMaterials.of("essences", t)), candy: here("candy"), toll: here("fifthToll"), revive: here("resurrection"), open: openKeys, powerNote, tier: typeof Scaling === "object" ? Scaling.tier(Number(c.finale && c.finale.level) || 1) : 1 })}</div>` : ""}
      <div data-feature="finalProgression">Trust (secret): <input type="range" min="-10" max="10" value="${trust}" data-a="trust" aria-label="Trust (secret)" ${c.finale && c.finale.types ? `disabled title="Frozen at the summoning"` : ""}> <b>${trust > 0 ? "+" : ""}${trust}</b></div>
      <details data-feature="essence" data-k="trk-clue" ${openKeys.has("trk-clue") ? "open" : ""}><summary>Clues revealed: ${(c.clues || []).filter(Boolean).length}/5 (<span title="One clue unlocks at each new highest count of unique bottled Essences. It stays unlocked if an Essence is later sacrificed.">unlocked: ${open}</span>)</summary>
        ${(clueRows || []).map((row, i) => `<label class="clue ${i < open ? "unlocked" : ""}"><input type="checkbox" data-clue="${i}" ${(c.clues || [])[i] ? "checked" : ""}>
          <span><b>${i + 1}.</b> ${inline(row[1] || "")} <small>${inline(row[2] || "")}</small></span></label>`).join("")}</details>
      <details data-k="trk-reset" ${openKeys.has("trk-reset") ? "open" : ""}><summary>Start the campaign over</summary>
        <p class="hint">${resetHint()}</p>
        <label><input type="radio" name="resetHeroes" value="keep" checked> Keep the heroes (healed, back in the first room, levels unchanged)</label><br>
        <label><input type="radio" name="resetHeroes" value="delete"> Delete the heroes and their companions too (NPC and monster sheets you built are kept)</label><br>
        <button class="mini danger" data-a="campReset">Reset the campaign</button></details>
    </div>`;
  // the clock, the summoning's count and trust are taken out on a map they do not belong to
  for (const [tool, part] of [["clock", ".clock-box"], ["fifthToll", '[data-feature="essence"]'], ["trust", '[data-feature="finalProgression"]']]) if (!here(tool)) box.querySelector(part)?.remove();
  // parts this campaign switched off in its campaign.json are hidden (client/campaign-features.js); without one all show
  if (typeof CampaignFeatures === "object") CampaignFeatures.apply(box, catalog);
}
// the expedition, step by step: 1 who goes together, 2 roll the Devil's Die (a d20 door, d4 monsters and d6 twist per group),
// 3 send each group through its door, go to that room and build the encounter
// the party: hero sheets only. The server stores a role only on NPC and monster sheets, which never join an expedition.
const partySheets = () => (state.sheets || []).filter(s => !s.role);
// Each hero's group number is kept by the server (state.teams), so it is the same on every device and the players see it.
// An older version kept it in this browser: that choice is handed to the server once, then forgotten here. The server only
// fills in heroes it has no group for, so a newer choice made elsewhere is never overwritten.
let teamsMoved = false;
function migrateTeams() {
  if (teamsMoved || !(state.sheets || []).length) return;
  teamsMoved = true;
  let old = null; try { old = JSON.parse(localStorage.getItem("dvtt-teams") || "null"); } catch {}
  if (!old || typeof old !== "object" || !Object.keys(old).length) return localStorage.removeItem("dvtt-teams");
  Promise.resolve(send({ type: "teamsImport", teams: old })).then(r => { if (r && r.ok) localStorage.removeItem("dvtt-teams"); }).catch(() => {});
}
// A campaign without the Devil's Die sends its groups by hand: each group to the map chosen beside it (teamRoom), its companions
// with it. The map picked for a group is kept while the box is drawn again.
const teamMapPick = {};
function teamSendStep(rows) {
  if (!rows.length) return "";
  const groups = [...new Set(rows.map(r => r.group))].sort((x, y) => x - y), maps = catalog.maps || [];
  return `<div class="step" data-feature="splitParty"><b>2. Send a group</b>` + groups.map(n => {
    const pick = teamMapPick[n] || viewMap(), names = rows.filter(r => r.group === n).map(r => esc(r.name)).join(", ");
    return `<div class="team"><span>Group ${n} <small>${names}</small></span><select data-team-map="${n}" aria-label="Map for group ${n}">${maps.map(m => `<option value="${esc(m.url)}" ${m.url === pick ? "selected" : ""}>${esc(m.name)}</option>`).join("")}</select> <button class="mini enc" data-team-send="${n}">Send</button></div>`;
  }).join("") + `<div class="team"><span>Send everyone <small>all heroes and companions</small></span><select data-team-map="all" aria-label="Map for everyone">${maps.map(m => `<option value="${esc(m.url)}" ${m.url === (teamMapPick.all || viewMap()) ? "selected" : ""}>${esc(m.name)}</option>`).join("")}</select> <button class="mini enc" data-team-send="all">Send</button></div>`
    + `<small>Each group goes to its map with its companions; its players see only that map. Send everyone moves the whole party to one map.</small></div>`;
}
function dieBox(c) {
  const dieOn = typeof CampaignFeatures !== "object" || CampaignFeatures.on(catalog, "devilsDie");
  const ex = state.expedition, L = c.L || 1, heroes = partySheets(), name = id => (heroes.find(s => s.id === id) || {}).name;
  // (a hero that stepped out, because its player left, goes with no group until it is back)
  const out = new Set(typeof awayHeroes === "undefined" ? [] : awayHeroes), going = (state.sheets || []).filter(s => !out.has(s.id));
  const rows = Expedition.teamRows(going, state.teams), groupsN = Math.max(1, Expedition.groupCount(going, state.teams));
  const hall = typeof RoomMaterials !== "object" || RoomMaterials.of("tools", "devilsDie");
  const over = (c.round || 0) >= Expedition.ROUNDS; // every round is played: the Devil's Die is not rolled again
  let h = `<div class="die"><b>Expedition</b> · monster level <b>L ${L}</b> ${c.lockL ? `<span class="lock" title="Monsters are built for the average hero level (${L}) until the round ends.">locked</span> <button class="mini" data-a="unlock" title="Use the current average hero level again">unlock</button>`
    : `<small>(average level${c.partyL ? "" : ", none yet"})</small>`}
    ${dieOn && !hall ? "" : `<div class="step" data-feature="splitParty"><b>1. Who goes together?</b>
      ${rows.length ? rows.map(s => `<label class="team"><span>${esc(s.name)} <small class="team-owner">${s.owner ? esc(s.owner) : "no player"}</small></span><select data-team="${esc(s.id)}">${[1, 2, 3, 4, 5, 6].map(n => `<option value="${n}" ${s.group === n ? "selected" : ""}>Group ${n}</option>`).join("")}</select></label>`
          + s.companions.map(c => `<div class="team-comp">↳ ${esc(c)} <small>companion, goes with ${esc(s.name)}</small></div>`).join("")).join("")
        + `<small>Same group number = same ${dieOn ? "door" : "map"}. Give a hero a number of their own to go solo. The players see their group.</small>`
        : `<small>No heroes yet. Players make them from their "My hero" tab.</small>`}</div>`}${dieOn ? "" : teamSendStep(rows)}
    ${!hall ? "" : `<div class="step" data-feature="devilsDie"><b>2. Roll for each group</b><br>
      <button class="mini enc" data-a="dieRoll" ${over ? `disabled title="All ${Expedition.ROUNDS} expedition rounds are played."` : ""}>Roll the Devil's Die (${groupsN} ${groupsN > 1 ? "groups" : "group"})</button>${over ? `<br><small>All ${Expedition.ROUNDS} expedition rounds are played: there is no round left to roll for.</small>` : ""}</div>`}`;
  const doors = ex ? ex.dest.filter(d => hall || d.map === viewMap()) : [];
  if (doors.length) h += `<div class="step die-res" data-feature="devilsDie"><b>${hall ? "3. Send them in" : "This room's group"}</b> <small>(expedition round ${ex.round} of ${Expedition.ROUNDS}, L ${ex.L})</small>` + doors.map(d => {
    // a door whose group went in and came back is done for this round: nothing more to send
    const qty = d.groups.reduce((s, g) => s + g.d4, 0), { ids, inside, here, back } = Expedition.doorState(d, state.sheets, viewMap());
    return `<div class="door ${back ? "done" : ""}"><b>Door ${d.n}</b> ${esc(d.lair || "?")}<br>
      ${d.groups.map(g => `<small>Group ${g.g}${(g.heroes || []).length ? ": " + g.heroes.map(name).filter(Boolean).map(esc).join(", ") : ""} · rolled ${g.d4}</small><br>`).join("")}
      <small>${d.groups.length > 1 ? "Same door: they enter together. " : ""}<b>${qty} × ${esc(d.monster || "?")}</b>${(state.visits || {})[d.lair] && !d.built ? " · repeat visit" : ""}</small><br>
      ${back ? `<small class="ok">Done for this round: the group went in and is back.</small> ` : ""}
      ${ids.length && !inside && !back && d.map ? `<button class="mini enc" data-embark="${d.n}">Send them in and go there</button>` : ""}
      ${(inside || !ids.length) && !here && d.map ? `<button class="mini" data-go="${esc(d.map)}">Go to this room</button>` : ""}
      ${here && inside ? `<small class="ok">Heroes are here.</small> ` : ""}
      ${d.built ? `<small>Encounter built.</small>` : here && d.monster && !back ? `<button class="mini enc" data-build="${esc(d.monster)}">Build the encounter</button>` : ""}</div>`;
  }).join("") + `</div>`;
  return h + `</div>`;
}
$("#tracker").addEventListener("click", e => {
  // an Essence card thumbnail: the card, with its buff and visual effect from the Essence handout, on the DM's screen only
  const card = e.target.closest && e.target.closest("[data-led-card]");
  if (card && typeof CardReveal === "object") {
    const type = card.dataset.ledCard, t = (state.essenceCards || {})[type] || {}, have = ((state.campaign || {}).essenceLedger || []).filter(x => x.type === type);
    return CardReveal.show(document, { kind: "essence", reveal: false, dm: true, name: type, status: have.length ? have[have.length - 1].status : "not awarded yet", visual: t.visual ? "Visual effect: " + t.visual : "", buff: t.buff || "" });
  }
  const a = e.target.dataset.a, r = (state.campaign || {}).round || 0;
  const led = e.target.tagName === "BUTTON" && typeof CampaignLedgerPanel === "object" && CampaignLedgerPanel.act(e.target, $("#tracker"), state.campaign || {});
  if (led) { if (e.target.disabled) return; const { confirm: ask, ...action } = led; if (ask && !confirm(ask)) return; return sendTold(action); }
  if (e.target.dataset.go) return jumpTo(e.target.dataset.go);
  if (e.target.dataset.build) {
    if (e.target.disabled) return;
    e.target.disabled = true;
    if (!buildEncounter(e.target.dataset.build)) e.target.disabled = false;
    return;
  }
  if (e.target.dataset.teamSend === "all") { const url = teamMapPick.all || viewMap(); if (mayMeet(url)) sendTold({ type: "map", url }); return; }
  if (e.target.dataset.teamSend) { const n = Number(e.target.dataset.teamSend), url = teamMapPick[n] || viewMap(); if (mayMeet(url, SheetRoles.present(state.sheets).filter(s => ((state.teams || {})[s.id] || 1) === n).map(s => s.id))) sendTold({ type: "teamRoom", group: n, url }); return; }
  if (e.target.dataset.embark) { const d = state.expedition.dest.find(x => String(x.n) === e.target.dataset.embark); send({ type: "embark", n: d.n }); return jumpTo(d.map); }
  if (a === "unlock") return send({ type: "campaign", lock: false });
  if (a === "dieRoll") {
    if (e.target.disabled || r >= Expedition.ROUNDS) return;
    if (state.expedition && state.expedition.round === r + 1 && !confirm("This round's Devil's Die was already rolled. Roll again?")) return;
    // the stored group numbers decide who goes together; a refusal (no heroes yet, all rounds played) is shown
    return (typeof sendTold === "function" ? sendTold : send)({ type: "expedition" });
  }
  if (a === "rplus") {
    // the same check as the "After the fight" checklist: who is still in a lair, in a fight or not through their door yet
    const busy = Expedition.stillBusy(state, catalog);
    if (busy.length && !confirm("Still busy: " + busy.join(", ") + ". Strike the clock and start the next round anyway?")) return;
    return send({ type: "campaign", round: r + 1, announce: true });
  }
  if (a === "rminus") return send({ type: "campaign", round: r - 1 });
  if (a === "rup") return send({ type: "campaign", round: r + 1 });
  if (a === "campReset") {
    const how = (document.querySelector('input[name="resetHeroes"]:checked') || {}).value || "keep";
    if (!confirm("Start the whole campaign over" + (how === "delete" ? " AND delete every hero and every hero's companion (the NPC and monster sheets you built are kept, off the map)" : " (heroes are kept)") + "? This cannot be undone from the screen.")) return;
    localStorage.removeItem("dvtt-teams"); // an old browser-kept choice must not come back; the server starts its groups over
    return send({ type: "campaignReset", heroes: how === "delete" ? "delete" : "keep" });
  }
  if (a === "rreset") { if (confirm("Reset the clock to 7:00 PM, expedition round 1 of 10? This also clears this round's Devil's Die rolls.")) send({ type: "campaign", round: 0, reset: true }); return; }
});
$("#tracker").addEventListener("change", e => {
  const c = state.campaign || {};
  if (e.target.dataset.teamMap) { teamMapPick[e.target.dataset.teamMap] = e.target.value; return; }
  if (e.target.dataset.team) { e.target.blur(); return send({ type: "team", id: e.target.dataset.team, group: Number(e.target.value) }); }
  if (e.target.dataset.a === "rset") { e.target.blur(); return send({ type: "campaign", round: Number(e.target.value) }); }
  if (e.target.dataset.a === "trust") { e.target.blur(); return send({ type: "campaign", trust: Number(e.target.value) }); }
  if (e.target.dataset.led === "holder") { e.target.blur(); return sendTold(CampaignLedgerPanel.act(e.target, $("#tracker"), c)); }
  if (e.target.dataset.ess !== undefined) {
    const set = new Set(c.essences || []); e.target.checked ? set.add(e.target.dataset.ess) : set.delete(e.target.dataset.ess);
    e.target.blur(); return send({ type: "campaign", essences: [...set] });
  }
  if (e.target.dataset.clue !== undefined) { const cl = [...(c.clues || [false, false, false, false, false])]; cl[+e.target.dataset.clue] = e.target.checked; e.target.blur(); send({ type: "campaign", clues: cl }); }
});
document.addEventListener("toggle", e => { const k = e.target.dataset && e.target.dataset.k; if (!k) return; e.target.open ? openKeys.add(k) : openKeys.delete(k); saveOpen(); }, true);

// ---------- this room: the lair note as tickable stages ----------
async function drawRoomNotes() {
  const box = $("#roomNotes"), map = catalog.maps.find(m => m.url === storyMap);
  $("#storyRoom").textContent = map ? `(${map.name})` : "";
  if (!map || !map.note) { box.innerHTML = `<p class="hint">No note for this room.</p>`; return; }
  box.innerHTML = `<p class="hint">Loading...</p>`;
  const text = await getNote(map.note);
  if (storyMap !== map.url) return;
  const boss = (catalog.monsters || []).find(m => m.lair === map.note);
  const top = md(noteIntro(text), { base: map.note }); // the lines above the first section: monster and Essence, "DM only" banners
  let html = top ? `<div class="note-body note-intro">${top}</div>` : "";
  for (const s2 of sections(text, 2)) {
    if (/^Tokens on this page/i.test(s2.title)) continue;
    const subs = sections(`## x\n${s2.body}`, 3), intro = s2.body.split(/\n###\s/)[0];
    const enc = /Encounter setup/i.test(s2.title), scene = /^Scene\b/i.test(s2.title);
    // the first quote of a Scene is its read-aloud text, with or without the "Read aloud" label
    let first = scene;
    const opts = t => { const o = { base: map.note, readAloud: first && /^>/m.test(t) }; if (o.readAloud) first = false; return o; };
    const plain = t => t.trim() ? `<div class="note-body">${md(t, opts(t))}</div>` : "";
    // a Scene without "###" headings: one stage per "- **Name:** text" bullet, the read-aloud quote first
    const split = !subs.length && scene ? sceneStages(s2.body) : null;
    html += `<div class="stage-group ${enc ? "enc-group" : ""}"><h4>${inline(s2.title)}</h4>`;
    if (enc && boss) html += `<button class="mini enc" data-enc="${esc(boss.name)}">⚔ Build ${esc(boss.name)} encounter here</button>`;
    if (subs.length) {
      html += plain(intro);
      for (const s3 of subs) html += stageHtml(s2.title + " / " + s3.title, s3.title, s3.body, opts(s3.body));
    } else if (split) {
      html += plain(split.intro);
      for (const st of split.stages) html += stageHtml(s2.title + " / " + st.title, st.title, st.body, { base: map.note, readAloud: !!st.readAloud });
      html += plain(split.outro);
    } else html += stageHtml(s2.title, enc ? "Encounter details" : s2.title, s2.body, opts(s2.body));
    html += `</div>`;
  }
  box.innerHTML = html || `<p class="hint">This note has no sections yet.</p>`;
  markProgress();
}
function stageHtml(key, title, body, opts) {
  const k = storyMap + "|" + key;
  return `<details class="stage" data-key="${esc(key)}" data-k="${esc(k)}" ${openKeys.has(k) ? "open" : ""}>
    <summary><input type="checkbox" class="done" title="Mark this stage done" aria-label="Mark this stage done: ${esc(String(title).replace(/[*_`[\]]/g, ""))}"> ${inline(title, opts)}</summary>
    <div class="note-body">${md(body, opts)}</div></details>`;
}
function markProgress() {
  const p = ((state.progress || {})[storyMap]) || {};
  document.querySelectorAll("#roomNotes .stage").forEach(d => { const done = !!p[d.dataset.key]; d.classList.toggle("is-done", done); d.querySelector(".done").checked = done; });
}
$("#roomNotes").addEventListener("click", e => {
  if (e.target.classList.contains("done")) { // tick without opening/closing the stage; the server's answer sets the box
    e.preventDefault(); const d = e.target.closest(".stage");
    send({ type: "progress", map: storyMap, key: d.dataset.key, done: !d.classList.contains("is-done") }); return;
  }
  if (e.target.dataset.enc) buildEncounter(e.target.dataset.enc);
});

// ---------- reference notes ----------
let refUrl = "";
async function openRefNote(url) {
  const box = $("#refNotes"); refUrl = url || "";
  if (!url) { box.innerHTML = ""; if (typeof Handouts === "object") Handouts.render(); return; }
  const text = await getNote(url);
  if (refUrl !== url) return;
  box.innerHTML = refNoteHtml(typeof RoomMaterials === "object" ? RoomMaterials.trim(text, url) : text, url);
  if (typeof Handouts === "object") Handouts.render(); // what of this note the DM can show the players
}
$("#refPick").onchange = e => openRefNote(e.target.value);
// a [[#Heading]] link in the open note: open that section and scroll to its heading
$("#refNotes").addEventListener("click", e => {
  const b = e.target.closest && e.target.closest("button.hjump[data-jump]");
  if (!b) return;
  e.preventDefault();
  jumpToHeading(b, $("#refNotes"));
});
// a link to another note the app can open (a [[wikilink]]) shows that note under Reference
document.addEventListener("click", e => {
  const a = e.target.closest && e.target.closest("a.wl[data-note]");
  if (!a || !isDM()) return;
  e.preventDefault();
  const url = a.dataset.note, pick = $("#refPick");
  pick.value = [...pick.options].some(o => o.value === url) ? url : "";
  openRefNote(url).then(() => { if ($("#scene").hidden) sceneOpen(true); if (typeof DmModes === "object") DmModes.reveal($("#refNotes")); $("#refNotes").scrollIntoView({ block: "start" }); });
});
// an image a note points at but the campaign does not have is dropped instead of showing as broken
document.addEventListener("error", e => { if (e.target && e.target.classList && e.target.classList.contains("note-img")) e.target.remove(); }, true);
