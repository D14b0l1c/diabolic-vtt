// Diabolic VTT - DM Story tab: campaign tracker, this room's runbook (stages you tick off), and reference notes
let storyMap = null, clueRows = null;
const openKeys = new Set(JSON.parse(localStorage.getItem("dvtt-open") || "[]"));
const saveOpen = () => localStorage.setItem("dvtt-open", JSON.stringify([...openKeys]));

function renderStory() {
  if (!isDM()) return;
  renderTracker();
  if (storyMap !== viewMap()) { storyMap = viewMap(); drawRoomNotes(); }
  else markProgress();
  if (!$("#refPick").options.length) {
    const groups = {};
    for (const n of catalog.notes || []) (groups[n.group] = groups[n.group] || []).push(n);
    $("#refPick").innerHTML = `<option value="">Open a note...</option>` + Object.entries(groups).map(([g, ns]) =>
      `<optgroup label="${esc(g)}">${ns.map(n => `<option value="${esc(n.url)}">${esc(n.name)}</option>`).join("")}</optgroup>`).join("");
  }
}

// ---------- campaign tracker ----------
async function renderTracker() {
  const box = $("#tracker"), c = state.campaign || {}; if (!c || box.contains(document.activeElement)) return;
  if (!clueRows) {
    const story = (catalog.notes || []).find(n => n.name === "Storyline");
    const sec = section(await getNote(story && story.url), "Alistair clues");
    clueRows = sec.split(/\r?\n/).filter(l => /^\|\s*\d/.test(l)).slice(0, 5).map(l => l.replace(/^\||\|$/g, "").split("|").map(x => x.trim()));
  }
  const essences = [...new Set((catalog.monsters || []).map(m => m.essence).filter(Boolean))].sort();
  const have = c.essences || [], n = have.length, r = c.round || 0, trust = c.trust || 0;
  const min = 19 * 60 + 30 * r, h = Math.floor(min / 60), time = `${((h + 11) % 12) + 1}:${String(min % 60).padStart(2, "0")} ${h >= 12 && h < 24 ? "PM" : "AM"}`;
  box.innerHTML = `<h3>Campaign tracker</h3>
    <div class="trk">
      <div>🕰 <b>${time}</b> · Round <b>${r}</b>/10
        <button class="mini" data-a="rminus">−</button><button class="mini" data-a="rplus">Next round (clock strikes)</button></div>
      ${dieBox(c)}
      <div>Essences bottled (unique): <b class="${n >= 5 ? "ok" : ""}">${n}/5</b>${n >= 5 ? " · ready to summon Umbraeth!" : ""}</div>
      <details data-k="trk-ess" ${openKeys.has("trk-ess") ? "open" : ""}><summary>Pick bottled Essences</summary>
        <div class="ess">${essences.map(e => `<label><input type="checkbox" data-ess="${esc(e)}" ${have.includes(e) ? "checked" : ""}> ${esc(e.replace(/^Essence of /, ""))}</label>`).join("")}</div></details>
      <div>Trust (secret): <input type="range" min="-10" max="10" value="${trust}" data-a="trust"> <b>${trust > 0 ? "+" : ""}${trust}</b></div>
      <details data-k="trk-clue" ${openKeys.has("trk-clue") ? "open" : ""}><summary>Clues revealed: ${(c.clues || []).filter(Boolean).length}/5 (unlocked: ${Math.min(n, 5)})</summary>
        ${(clueRows || []).map((row, i) => `<label class="clue ${i < n ? "unlocked" : ""}"><input type="checkbox" data-clue="${i}" ${(c.clues || [])[i] ? "checked" : ""}>
          <span><b>${i + 1}.</b> ${inline(row[1] || "")} <small>${inline(row[2] || "")}</small></span></label>`).join("")}</details>
    </div>`;
}
// the Devil's Die: one d20 + d4 (+ d6 twist) per declared group; results and "go / build" per door
let dieGroups = 1;
function dieBox(c) {
  const ex = state.expedition, L = c.L || 1;
  let h = `<div class="die"><b>Devil's Die</b> · monster level <b>L ${L}</b> ${c.lockL ? `<span class="lock">locked</span> <button class="mini" data-a="unlock" title="Use the current highest hero level again">unlock</button>`
    : `<small>(highest hero${c.partyL ? "" : ", none yet"})</small>`}
    <div>Groups declared: <select data-a="dieGroups">${[1, 2, 3, 4, 5, 6].map(n => `<option ${n === dieGroups ? "selected" : ""}>${n}</option>`).join("")}</select>
    <button class="mini enc" data-a="dieRoll">Roll the Devil's Die</button></div>`;
  if (ex) h += `<div class="die-res"><small>Round ${ex.round} rolls (L ${ex.L}):</small>` + ex.dest.map(d => {
    const qty = d.groups.reduce((s, g) => s + g.d4, 0), go = d.map && d.map !== viewMap();
    return `<div class="door ${d.built ? "done" : ""}"><b>Door ${d.n}</b> ${esc(d.lair || "?")}<br>
      <small>${d.groups.map(g => "Group " + g.g).join(" + ")} · ${d.groups.map(g => "d4 " + g.d4).join(" + ")} = <b>${qty} ${esc(d.monster || "?")}</b>${(state.visits || {})[d.lair] && !d.built ? " · repeat visit" : ""}</small>
      ${go ? `<button class="mini" data-go="${esc(d.map)}">Go there</button>` : ""}
      ${d.built ? " <small>built</small>" : d.monster && !go ? `<button class="mini enc" data-build="${esc(d.monster)}">Build here</button>` : ""}</div>`;
  }).join("") + `</div>`;
  return h + `</div>`;
}
$("#tracker").addEventListener("click", e => {
  const a = e.target.dataset.a, r = (state.campaign || {}).round || 0;
  if (e.target.dataset.go) return jumpTo(e.target.dataset.go);
  if (e.target.dataset.build) return buildEncounter(e.target.dataset.build);
  if (a === "unlock") return send({ type: "campaign", lock: false });
  if (a === "dieRoll") {
    if (state.expedition && state.expedition.round === r + 1 && !confirm("This round's Devil's Die was already rolled. Roll again?")) return;
    return send({ type: "expedition", groups: dieGroups });
  }
  if (a === "rplus") return send({ type: "campaign", round: r + 1, announce: true });
  if (a === "rminus") return send({ type: "campaign", round: r - 1 });
});
$("#tracker").addEventListener("change", e => {
  const c = state.campaign || {};
  if (e.target.dataset.a === "dieGroups") { dieGroups = Number(e.target.value); e.target.blur(); return renderTracker(); }
  if (e.target.dataset.a === "trust") { e.target.blur(); return send({ type: "campaign", trust: Number(e.target.value) }); }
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
  let html = "";
  for (const s2 of sections(text, 2)) {
    if (/^Tokens on this page/i.test(s2.title)) continue;
    const subs = sections(`## x\n${s2.body}`, 3), intro = s2.body.split(/\n###\s/)[0];
    const enc = /Encounter setup/i.test(s2.title);
    html += `<div class="stage-group ${enc ? "enc-group" : ""}"><h4>${inline(s2.title)}</h4>`;
    if (enc && boss) html += `<button class="mini enc" data-enc="${esc(boss.name)}">⚔ Build ${esc(boss.name)} encounter here</button>`;
    if (subs.length) {
      if (intro.trim()) html += `<div class="note-body">${md(intro)}</div>`;
      for (const s3 of subs) html += stageHtml(s2.title + " / " + s3.title, s3.title, s3.body);
    } else html += stageHtml(s2.title, enc ? "Encounter details" : s2.title, s2.body);
    html += `</div>`;
  }
  box.innerHTML = html || `<p class="hint">This note has no sections yet.</p>`;
  markProgress();
}
function stageHtml(key, title, body) {
  const k = storyMap + "|" + key;
  return `<details class="stage" data-key="${esc(key)}" data-k="${esc(k)}" ${openKeys.has(k) ? "open" : ""}>
    <summary><input type="checkbox" class="done" title="Mark this stage done"> ${inline(title)}</summary>
    <div class="note-body">${md(body)}</div></details>`;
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
$("#refPick").onchange = async e => {
  const url = e.target.value, box = $("#refNotes");
  if (!url) { box.innerHTML = ""; return; }
  const text = await getNote(url), secs = sections(text, 2);
  box.innerHTML = secs.length ? secs.map(s => `<details class="stage"><summary>${inline(s.title)}</summary><div class="note-body">${md(s.body)}</div></details>`).join("")
    : `<div class="note-body">${md(text)}</div>`;
};
