// Diabolic VTT - the Campaign Creator panel (docs/campaign-creator.md), for the DM of a Create session.
// One panel with seven tabs: Campaign (title, colours, features), Maps (upload, Map Builder, remove), Monsters and NPCs (a form
// that also makes the profile the attack buttons roll from, and a token picture), Encounter (put a creature on a map), Handouts,
// Events, and Check and export. Everything is written on the server (routes /api/creator/...), which checks who asks, what is
// sent and how large it is; this page only asks. No inline style or handler (the page's security policy allows none).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CreatorPanel = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  // a number field's value as the server wants it: a whole number, or undefined when empty
  const num = v => (v === "" || v == null || !Number.isFinite(Number(v)) ? undefined : Number(v));
  // The creature the form describes, as POST /api/creator/creature takes it. Pure, so the tests can run it.
  function creatureFromForm(f) {
    const get = k => (f[k] == null ? "" : String(f[k]).trim());
    const attacks = [1, 2, 3].map(i => ({ name: get("atk" + i + "Name"), kind: get("atk" + i + "Kind") === "ranged" ? "ranged" : "melee", damage: get("atk" + i + "Damage"), damageType: get("atk" + i + "Type"), ...(get("atk" + i + "Reach") ? { [get("atk" + i + "Kind") === "ranged" ? "range" : "reach"]: num(get("atk" + i + "Reach")) } : {}) })).filter(a => a.name || a.damage);
    const powers = get("powerName") ? [{ name: get("powerName"), text: get("powerText") }] : [];
    const ab = ["str", "dex", "con", "int", "wis", "cha"].some(k => get(k)) ? Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map(k => [k, num(get(k))])) : undefined;
    return { role: get("role") === "npc" ? "npc" : "monster", name: get("name"), type: get("type"), speed: get("speed"), senses: get("senses"), ac: num(get("ac")), hp: num(get("hp")), attackBonus: num(get("attackBonus")), saveDc: num(get("saveDc")), abilities: ab, description: get("description"), attacks, powers };
  }
  // where to put n tokens of an encounter: a tidy block near the middle of the map
  function spread(n) { return Array.from({ length: n }, (_, i) => ({ x: Math.min(0.9, 0.35 + (i % 5) * 0.08), y: Math.min(0.9, 0.4 + Math.floor(i / 5) * 0.1) })); }
  const pure = { creatureFromForm, spread, num };
  if (typeof document === "undefined") return pure;

  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const TABS = [["campaign", "Campaign"], ["maps", "Maps"], ["creatures", "Monsters and NPCs"], ["encounter", "Encounter"], ["handouts", "Handouts"], ["events", "Events"], ["check", "Check and export"]];
  let data = null, tab = "campaign", note = "", bad = false, editing = null, report = null;
  const headers = (extra = {}) => ({ "X-Connection": connection, ...extra });
  async function api(method, path, body, raw) {
    const r = await fetch(path, { method, headers: headers(raw ? { "Content-Type": raw } : body === undefined ? {} : { "Content-Type": "application/json" }), body: raw ? body : body === undefined ? undefined : JSON.stringify(body) });
    let out = null; try { out = await r.json(); } catch {}
    if (!r.ok) throw new Error((out && out.error && out.error.message) || "That could not be done.");
    return out;
  }
  const say = (t, isBad) => { note = t; bad = !!isBad; const n = $("#creatorNote"); if (n) { n.textContent = t; n.classList.toggle("bad", bad); } };
  async function load() { data = await api("GET", "/api/creator"); }
  const input = (name, label, v = "", extra = "") => `<label>${esc(label)} <input name="${name}" value="${esc(v)}" ${extra}></label>`;

  function campaignTab() {
    const c = data.campaign, colors = c.theme ? c.theme.colors : {};
    return `<form data-form="settings"><p class="hint">What the Start list and the table show. The campaign's id (${esc(c.id)}) never changes.</p>
      ${input("title", "Title", c.title, 'maxlength="120" required')}
      <label>About it <textarea name="description" maxlength="500" rows="3">${esc(c.description)}</textarea></label>
      <label>Rules <select name="ruleset"><option value="5e-2014">Fifth edition (2014 rules)</option></select></label>
      <fieldset><legend>Colours</legend><label>Accent <input type="color" name="accent" value="${esc(colors.accent || "#c8a24a")}"></label>
      <label>Background <input type="color" name="bg" value="${esc(colors.bg || "#14121a")}"></label><label><input type="checkbox" name="plainColours"${c.theme ? "" : " checked"}> Use the standard colours</label></fieldset>
      <fieldset><legend>Features</legend>${Object.entries(c.featureLabels).map(([k, label]) => `<label><input type="checkbox" name="f:${k}"${c.features[k] ? " checked" : ""}> ${esc(label)}</label>`).join("")}</fieldset>
      <label><input type="checkbox" name="visionAtStart"${c.visionAtStart ? " checked" : ""}> Start every map with vision on</label>
      <button>Save settings</button></form>`;
  }
  function mapsTab() {
    return `<p class="hint">Upload a map picture (PNG, JPG or WebP, 20 MB at most), then set it up in the Map Builder: grid, walls, doors, lights and vision. The setup is saved with the campaign.</p>
      <p><input type="file" id="creatorMapFile" accept="image/png,image/jpeg,image/webp" aria-label="Map picture"> <input id="creatorMapName" placeholder="Map name" maxlength="80" aria-label="Map name"> <button data-act="mapUpload">Upload map</button></p>
      <ul class="creator-list">${data.maps.map(m => `<li><span>${esc(m.name)} <small>${m.setup ? "set up in the Map Builder" : "no setup yet"}${m.uploaded ? "" : ", part of the campaign"}</small></span> <button class="mini" data-act="mapBuilder" data-url="${esc(m.url)}">Open in the Map Builder</button>${m.uploaded ? ` <button class="mini danger" data-act="mapDelete" data-url="${esc(m.url)}" data-name="${esc(m.name)}">Remove</button>` : ""}</li>`).join("") || "<li class=\"hint\">No map yet.</li>"}</ul>`;
  }
  function creatureForm() {
    const c = editing || { role: "monster", attacks: [], powers: [], abilities: {} }, a = i => c.attacks[i] || {}, ab = c.abilities || {};
    const atk = i => `<div class="creator-row">${input("atk" + i + "Name", "Attack " + (i + 1), a(i - 1).name, 'maxlength="60"')}<label>Kind <select name="atk${i}Kind"><option value="melee"${a(i - 1).kind === "melee" ? " selected" : ""}>melee</option><option value="ranged"${a(i - 1).kind === "ranged" ? " selected" : ""}>ranged</option></select></label>
      ${input("atk" + i + "Damage", "Damage (1d8+3)", a(i - 1).damage, 'maxlength="40"')}${input("atk" + i + "Type", "Type", a(i - 1).damageType, 'maxlength="40"')}${input("atk" + i + "Reach", "Reach or range (ft.)", a(i - 1).reach || a(i - 1).range || "", 'inputmode="numeric"')}</div>`;
    return `<form data-form="creature"><label>Kind <select name="role"><option value="monster"${c.role === "monster" ? " selected" : ""}>Monster</option><option value="npc"${c.role === "npc" ? " selected" : ""}>NPC</option></select></label>
      ${input("name", "Name", c.name, 'maxlength="60" required')}${input("type", "Type and alignment", c.type, 'maxlength="120"')}
      <div class="creator-row">${input("ac", "Armor class", c.ac, 'inputmode="numeric" required')}${input("hp", "Hit points", c.hp, 'inputmode="numeric" required')}${input("attackBonus", "Attack bonus", c.attackBonus, 'inputmode="numeric"')}${input("saveDc", "Save DC", c.saveDc, 'inputmode="numeric"')}</div>
      <div class="creator-row">${input("speed", "Speed", c.speed, 'maxlength="120"')}${input("senses", "Senses", c.senses, 'maxlength="160"')}</div>
      <div class="creator-row">${["str", "dex", "con", "int", "wis", "cha"].map(k => input(k, k.toUpperCase(), ab[k] || "", 'inputmode="numeric" size="3"')).join("")}</div>
      ${atk(1)}${atk(2)}${atk(3)}
      <div class="creator-row">${input("powerName", "A power or trait", (c.powers[0] || {}).name, 'maxlength="60"')}${input("powerText", "What it does", (c.powers[0] || {}).text, 'maxlength="600"')}</div>
      <label>Notes for the DM <textarea name="description" maxlength="4000" rows="3"></textarea></label>
      <p class="hint">A creature with an attack gets its profile: its attack button rolls in the tabletop with these numbers, at every level.</p>
      <button>${editing ? "Save changes" : "Add creature"}</button> ${editing ? `<button type="button" class="ghost" data-act="creatureNew">New creature</button>` : ""}</form>`;
  }
  function creaturesTab() {
    return `${creatureForm()}<h4>Made so far</h4><ul class="creator-list">${data.creatures.map(c => `<li><span>${c.token ? `<img class="creator-token" src="${esc(typeof ContentKey === "object" ? ContentKey.src(c.token) : c.token)}" alt="">` : ""}${esc(c.name)} <small>${c.role === "npc" ? "NPC" : "monster"}${c.ac != null ? ", AC " + c.ac + ", " + c.hp + " HP" : ""}${c.profile ? ", " + c.attacks.length + " attack(s)" : ""}</small></span>
      <button class="mini" data-act="creatureEdit" data-role="${c.role}" data-name="${esc(c.name)}">Edit</button> <label class="mini creator-pick">Token picture <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-act="tokenFile" data-role="${c.role}" data-name="${esc(c.name)}"></label>
      <button class="mini danger" data-act="creatureDelete" data-role="${c.role}" data-name="${esc(c.name)}">Remove</button></li>`).join("") || `<li class="hint">None yet.</li>`}</ul>`;
  }
  function encounterTab() {
    if (!data.creatures.length || !data.maps.length) return `<p class="hint">An encounter puts creatures you made on a map. Add a map and at least one creature first.</p>`;
    return `<form data-form="encounter"><p class="hint">Put a group of one creature on a map. It starts hidden, and a new game of the campaign starts with it there. Move the tokens on the map afterwards if you like.</p>
      <label>Creature <select name="creature">${data.creatures.map(c => `<option value="${esc(c.role + "/" + c.name)}">${esc(c.name)}</option>`).join("")}</select></label>
      <label>Map <select name="map">${data.maps.map(m => `<option value="${esc(m.url)}">${esc(m.name)}</option>`).join("")}</select></label>
      <label>How many <input name="count" value="1" inputmode="numeric" size="3"></label><label><input type="checkbox" name="hidden" checked> Hidden until the DM shows them</label><button>Put on the map</button></form>`;
  }
  function handoutsTab() {
    return `<form data-form="handout"><p class="hint">A text handout stays with you until you show it to the players, from Reference.</p>${input("name", "Name", "", 'maxlength="60" required')}<label>Text <textarea name="text" rows="6" maxlength="20000"></textarea></label><button>Save handout</button></form>
      <h4>Picture handouts</h4><p><input id="creatorHandoutFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" aria-label="Handout picture"> <input id="creatorHandoutName" placeholder="Picture name" maxlength="60" aria-label="Picture name"> <button data-act="handoutUpload">Upload picture</button></p>
      <ul class="creator-list">${data.handouts.map(h => `<li><span>${esc(h.name)} <small>text</small></span> <button class="mini danger" data-act="handoutDelete" data-name="${esc(h.name)}">Remove</button></li>`).join("")}
      ${data.pictures.filter(p => p.kind === "handout").map(p => `<li><span>${esc(p.name)} <small>picture, ${Math.round(p.bytes / 1000)} kB</small></span> <button class="mini danger" data-act="pictureDelete" data-kind="handout" data-name="${esc(p.name)}">Remove</button></li>`).join("")}</ul>`;
  }
  function eventsTab() {
    return `<form data-form="event"><p class="hint">Events are what can happen in an area: the DM's Events panel shows them in play. Use the same area name again to add to it.</p>
      <div class="creator-row">${input("area", "Area", "", 'maxlength="120" required list="creatorAreas"')}${input("title", "Event", "", 'maxlength="120" required')}</div><datalist id="creatorAreas">${data.events.map(a => `<option value="${esc(a.title)}">`).join("")}</datalist>
      <label>When it happens <input name="trigger" maxlength="2000"></label><label>Read aloud <textarea name="readAloud" rows="2" maxlength="2000"></textarea></label><label>What to do <textarea name="play" rows="3" maxlength="6000"></textarea></label><label>Reward <input name="reward" maxlength="2000"></label>
      <div class="creator-row">${input("checkLabel", "A check (name)", "", 'maxlength="90"')}<label>Ability <select name="checkAbility">${["str", "dex", "con", "int", "wis", "cha"].map(k => `<option>${k}</option>`).join("")}</select></label>${input("checkDc", "DC (easy, medium, hard or a number)", "medium", "")}</div>
      <button>Save event</button></form>
      <ul class="creator-list">${data.events.map(a => `<li><b>${esc(a.title)}</b> <button class="mini danger" data-act="areaDelete" data-area="${esc(a.id)}">Remove area</button><ul>${a.events.map(e => `<li>${esc(e.title)} <button class="mini danger" data-act="eventDelete" data-area="${esc(a.id)}" data-id="${esc(e.id)}">Remove</button></li>`).join("")}</ul></li>`).join("")}</ul>`;
  }
  function checkTab() {
    const r = report;
    return `<p class="hint">Checks the files of this session. Uploaded maps and the tokens you placed are written into the campaign when you save it, so save, then check the saved campaign on the dashboard (Check) for the full count. Checks everything a campaign needs before it is shared or started. The campaign takes ${Math.round(data.packBytes / 1e5) / 10} MB of ${Math.round(data.limits.pack / 1e6)} MB.</p>
      <p><button data-act="validate">Check the campaign</button> <button data-act="save">Save to library</button> <button data-act="export">Export as a ZIP</button></p>
      <p class="hint">Export writes the version saved in the library, so save first. The ZIP loads into any Diabolic VTT under Create, Import.</p>
      ${r ? `<p class="${r.ok ? "" : "bad"}"><b>${r.ok ? "It passes." : "It does not pass."}</b></p><ul>${r.errors.map(e => `<li class="bad">${esc(e)}</li>`).join("")}${r.warnings.map(w => `<li>${esc(w)}</li>`).join("")}</ul>
      <p class="hint">${r.summary.maps} map(s), ${r.summary.monsters} monster(s), ${r.summary.npcs} NPC(s), ${r.summary.handouts} handout(s), ${r.summary.events} event(s) in ${r.summary.areas} area(s).</p>` : ""}`;
  }
  const RENDER = { campaign: campaignTab, maps: mapsTab, creatures: creaturesTab, encounter: encounterTab, handouts: handoutsTab, events: eventsTab, check: checkTab };
  function render() {
    const p = $("#creatorPanel");
    p.innerHTML = `<div class="creator-card"><header><b>Campaign Creator: ${esc(data ? data.campaign.title : "")}</b> <button class="mini" data-act="close" aria-label="Close the Creator">Close</button></header>
      <nav role="tablist">${TABS.map(([k, l]) => `<button role="tab" class="${k === tab ? "on" : ""}" aria-selected="${k === tab}" data-tab-to="${k}">${esc(l)}</button>`).join("")}</nav>
      <p id="creatorNote" class="${bad ? "bad" : ""}" role="status">${esc(note)}</p><section>${data ? RENDER[tab]() : "Loading..."}</section></div>`;
  }
  const refresh = async () => { await load(); render(); };
  const formValues = form => Object.fromEntries([...new FormData(form).entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]));
  async function run(fn, done) { try { await fn(); if (done) say(done); await refresh(); } catch (e) { say(e.message, true); } }

  async function submit(form) {
    const kind = form.dataset.form, v = formValues(form);
    if (kind === "settings") {
      const features = Object.fromEntries(Object.keys(data.campaign.featureLabels).map(k => [k, form.elements["f:" + k].checked]));
      const plain = form.elements.plainColours.checked;
      return run(() => api("POST", "/api/creator/settings", { title: v.title, description: v.description, ruleset: v.ruleset, features, visionAtStart: form.elements.visionAtStart.checked, theme: plain ? null : { name: v.title, colors: { accent: v.accent, bg: v.bg } } }), "Settings saved.");
    }
    if (kind === "creature") { const body = creatureFromForm(v); editing = null; return run(() => api("POST", "/api/creator/creature", body), body.name + " saved."); }
    if (kind === "handout") return run(() => api("POST", "/api/creator/handout", { name: v.name, text: v.text }), "Handout saved.");
    if (kind === "event") {
      const body = { area: v.area, title: v.title, trigger: v.trigger, readAloud: v.readAloud, play: v.play, reward: v.reward };
      if (v.checkLabel.trim()) body.check = { label: v.checkLabel, kind: "check", ability: v.checkAbility, dc: /^\d+$/.test(v.checkDc.trim()) ? Number(v.checkDc) : v.checkDc.trim().toLowerCase() };
      return run(() => api("POST", "/api/creator/event", body), "Event saved.");
    }
    if (kind === "encounter") {
      const [role, name] = v.creature.split("/"), c = data.creatures.find(x => x.role === role && x.name === name), n = Math.max(1, Math.min(20, num(v.count) || 1));
      for (const at of spread(n)) await sendTold({ type: "add", name: c.name, kind: role === "npc" ? "npc" : "monster", map: v.map, x: at.x, y: at.y, hidden: !!form.elements.hidden.checked, ...(c.hp ? { hpMax: c.hp } : {}), url: c.token || "" });
      say(n + " x " + c.name + " put on the map. Save to library to keep the encounter.");
    }
  }
  async function click(b) {
    const act = b.dataset.act, d = b.dataset;
    if (act === "close") return close();
    if (act === "mapUpload") {
      const f = $("#creatorMapFile").files[0], name = $("#creatorMapName").value.trim() || (f ? f.name.replace(/\.\w+$/, "") : "");
      if (!f) return say("Choose a map picture first.", true);
      return run(async () => { const r = await fetch("/api/map-upload", { method: "POST", headers: headers({ "Content-Type": f.type || "application/octet-stream", "X-Map-Name": name }), body: f }); if (!r.ok) throw new Error((await r.text()) || "The map could not be uploaded."); }, "Map uploaded. Open it in the Map Builder to set it up.");
    }
    if (act === "mapBuilder") { close(); if (typeof jumpTo === "function") jumpTo(d.url); const t = document.querySelector('button[data-tab="map"]'); if (t) t.click(); return; }
    if (act === "mapDelete") { if (!confirm("Remove the map " + d.name + "? Tokens on it go with it.")) return; return run(async () => { const r = await fetch("/api/map-manage", { method: "POST", headers: headers({ "Content-Type": "application/json" }), body: JSON.stringify({ type: "delete", url: d.url }) }); if (!r.ok) throw new Error((await r.text()) || "The map could not be removed."); }, "Map removed."); }
    if (act === "creatureEdit") { editing = data.creatures.find(c => c.role === d.role && c.name === d.name) || null; return render(); }
    if (act === "creatureNew") { editing = null; return render(); }
    if (act === "creatureDelete") { if (!confirm("Remove " + d.name + "?")) return; return run(() => api("POST", "/api/creator/creature/remove", { role: d.role, name: d.name }), d.name + " removed."); }
    if (act === "handoutDelete") return run(() => api("POST", "/api/creator/handout/remove", { name: d.name }), "Handout removed.");
    if (act === "pictureDelete") return run(() => api("POST", "/api/creator/picture/remove", { kind: d.kind, name: d.name }), "Picture removed.");
    if (act === "handoutUpload") {
      const f = $("#creatorHandoutFile").files[0], name = $("#creatorHandoutName").value.trim() || (f ? f.name.replace(/\.\w+$/, "") : "");
      if (!f) return say("Choose a picture first.", true);
      return run(() => api("POST", "/api/creator/picture?kind=handout&name=" + encodeURIComponent(name), f, f.type), "Picture uploaded.");
    }
    if (act === "areaDelete") return run(async () => { await api("POST", "/api/creator/event/remove", { area: d.area }); }, "Area removed.");
    if (act === "eventDelete") return run(async () => { await api("POST", "/api/creator/event/remove", { area: d.area, id: d.id }); }, "Event removed.");
    if (act === "validate") return run(async () => { report = await api("GET", "/api/creator/validate"); }, "");
    if (act === "save") { const s = $("#saveLibrary"); if (s) s.click(); return say("Saving to the library..."); }
    if (act === "export") {
      const r = await fetch("/api/library/export?ref=" + encodeURIComponent("custom/" + data.campaign.id), { headers: { ...(sessionStorage.getItem("dvtt-dm-key") ? { "x-dm-key": sessionStorage.getItem("dvtt-dm-key") } : {}) } });
      if (!r.ok) { let m = "Save to the library first, then export."; try { m = (await r.json()).error.message; } catch {} return say(m, true); }
      const url = URL.createObjectURL(await r.blob()), a = document.createElement("a"); a.href = url; a.download = data.campaign.id + ".zip"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
      return say("Exported " + data.campaign.id + ".zip (the saved version).");
    }
  }
  async function upload(inputEl) { // a token picture chosen for one creature
    const f = inputEl.files[0]; if (!f) return;
    return run(() => api("POST", "/api/creator/picture?kind=" + inputEl.dataset.role + "&name=" + encodeURIComponent(inputEl.dataset.name), f, f.type), "Picture saved for " + inputEl.dataset.name + ".");
  }
  function open() { tab = "campaign"; report = null; note = ""; $("#creatorPanel").hidden = false; render(); refresh().catch(e => say(e.message, true)); }
  function close() { $("#creatorPanel").hidden = true; }
  function wire() {
    const p = $("#creatorPanel");
    p.addEventListener("click", e => {
      const t = e.target.closest("[data-tab-to]"); if (t) { tab = t.dataset.tabTo; return render(); }
      const b = e.target.closest("button[data-act]"); if (b) click(b).catch(x => say(x.message, true));
    });
    p.addEventListener("change", e => { if (e.target.matches('input[data-act="tokenFile"]')) upload(e.target).catch(x => say(x.message, true)); });
    p.addEventListener("submit", e => { e.preventDefault(); submit(e.target).catch(x => say(x.message, true)); });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && !p.hidden) close(); });
    $("#openCreator").addEventListener("click", open);
  }
  wire();
  return { ...pure, open, close };
});
