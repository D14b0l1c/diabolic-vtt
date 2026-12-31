// Diabolic VTT - the Campaign Creator panel (docs/campaign-creator.md), for the DM of a Create session, and of a game being played.
// One panel that goes step by step (campaign-flow.js: STEPS), each step with one or more of these parts: Campaign (title, colours, features), Maps (upload, Map Builder, remove), Monsters and NPCs (a form
// that also makes the profile the attack buttons roll from, and a token picture), Encounter (put a creature on a map), Handouts,
// Events, Goals (by chapter), Rules (house rules and the campaign's own options), and Check and export. Everything is written on the server (routes /api/creator/...), which checks who asks, what is
// sent and how large it is; this page only asks. No inline style or handler (the page's security policy allows none).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("../engine/rulesets.js"), require("./campaign-flow.js"));
  else root.CreatorPanel = factory(root.Rulesets, root.CampaignFlow); // /engine/rulesets.js and campaign-flow.js, loaded before this file
})(typeof globalThis === "object" ? globalThis : this, function (Rulesets, CampaignFlow) {
  // a number field's value as the server wants it: a whole number, or undefined when empty
  const num = v => (v === "" || v == null || !Number.isFinite(Number(v)) ? undefined : Number(v));
  // The creature the form describes, as POST /api/creator/creature takes it. Pure, so the tests can run it.
  function creatureFromForm(f, was) {
    const get = k => (f[k] == null ? "" : String(f[k]).trim());
    const attacks = [1, 2, 3].map(i => ({ name: get("atk" + i + "Name"), kind: get("atk" + i + "Kind") === "ranged" ? "ranged" : "melee", damage: get("atk" + i + "Damage"), damageType: get("atk" + i + "Type"), ...(get("atk" + i + "Reach") ? { [get("atk" + i + "Kind") === "ranged" ? "range" : "reach"]: num(get("atk" + i + "Reach")) } : {}) })); // an empty row stays, so the server names an attack by its row
    const powers = get("powerName") || get("powerText") ? [{ name: get("powerName"), text: get("powerText") }] : [];
    // a creature being changed keeps what the form has no field for: an attack's own bonus, and attacks and powers beyond the form's rows
    if (was) { attacks.forEach((a, i) => { const b = (was.attacks || [])[i]; if (b && b.bonus != null && b.name === a.name) a.bonus = b.bonus; }); attacks.push(...(was.attacks || []).slice(3)); powers.push(...(was.powers || []).slice(1)); }
    const ab = ["str", "dex", "con", "int", "wis", "cha"].some(k => get(k)) ? Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map(k => [k, num(get(k))])) : undefined;
    return { role: get("role") === "npc" ? "npc" : "monster", name: get("name"), type: get("type"), speed: get("speed"), senses: get("senses"), ac: num(get("ac")), hp: num(get("hp")), attackBonus: num(get("attackBonus")), saveDc: num(get("saveDc")), abilities: ab, description: get("description"), attacks, powers };
  }
  const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"];
  // What one form of the Goals or Rules tab holds, as its route takes it.
  const goalFromForm = (f, id) => ({ ...(id ? { id } : {}), chapter: f.chapter, title: f.title, required: f.required === "on", opens: f.opens, tell: f.tell, play: f.play, reward: f.reward, opensWhen: f.opensWhen || "", doneWhen: f.doneWhen || "" });
  function ruleFromForm(f, form, key) {
    const out = { ...(key ? { key } : { kind: form.kind }), name: f.name, text: f.text, dmOnly: f.dmOnly === "on" };
    for (const x of form.fields) out[x.key] = x.type === "flag" ? f["r:" + x.key] === "on" : x.type === "number" ? (String(f["r:" + x.key] ?? "").trim())
      : x.type === "abilities" ? Object.fromEntries(ABILITIES.map(a => [a, String(f["r:" + x.key + "." + a] ?? "").trim()])) : f["r:" + x.key] || "";
    return out;
  }
  // how many squares wide a creature is, by the size its type begins with (as the monster list puts it down)
  const squares = type => ({ large: 2, huge: 3, gargantuan: 4 })[(/^\s*(large|huge|gargantuan)\b/i.exec(String(type || "")) || ["", ""])[1].toLowerCase()] || 1;
  // where to put n tokens of an encounter: a tidy block near the middle of the map
  function spread(n) { return Array.from({ length: n }, (_, i) => ({ x: Math.min(0.9, 0.35 + (i % 5) * 0.08), y: Math.min(0.9, 0.4 + Math.floor(i / 5) * 0.1) })); }
  // The boxes of the Map materials tab: each kind the campaign has something of, ticked where this map lists it, and locked
  // where every map does. A name the file holds that is not among the choices (a folder of notes, a book's id) is offered too,
  // so saving keeps it. POST /api/creator/materials takes the ticked ones.
  const MATERIALS = [["creatures", "Monsters, NPCs and tokens"], ["events", "Events and goals"], ["books", "Library books"], ["items", "Items the DM can give"], ["essences", "Essences"], ["tools", "Controls"], ["notes", "Reference notes and story"]];
  function materialsBoxes(info, map) {
    const file = info.file || { everywhere: {}, rooms: {} }, own = file.rooms[map] || {};
    return MATERIALS.map(([kind, label]) => {
      const every = file.everywhere[kind] || [], mine = own[kind] || [], choices = info.choices[kind] || [];
      const extra = [...new Set([...every, ...mine])].filter(v => !choices.some(c => c.value === v)).map(v => ({ value: v, label: v }));
      return { kind, label, items: [...choices, ...extra].map(c => ({ ...c, everywhere: every.includes(c.value), on: every.includes(c.value) || mine.includes(c.value) })) };
    }).filter(g => g.items.length);
  }
  const pure = { creatureFromForm, goalFromForm, ruleFromForm, materialsBoxes, spread, num };
  if (typeof document === "undefined") return pure;

  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const TABS = [["campaign", "Campaign"], ["maps", "Maps"], ["materials", "Map materials"], ["creatures", "Monsters and NPCs"], ["encounter", "Encounter"], ["handouts", "Handouts"], ["events", "Events"], ["goals", "Goals"], ["rules", "Rules"], ["check", "Check and export"]];
  let materials = null, matMap = "", data = null, tab = "campaign", note = "", bad = false, editing = null, goal = null, house = null, rule = null, ruleKind = "", report = null;
  let unsaved = "", leaving = "", started = null; // the button of a form with something typed in it; the part asked for once already; the game just started
  let build = null, bring = null, srd = null; // the monster builder and the monster import, when one is open (monster-builder.js), and the SRD's monsters
  const headers = (extra = {}) => ({ "X-Connection": connection, ...extra });
  async function api(method, path, body, raw) {
    const r = await fetch(path, { method, headers: headers(raw ? { "Content-Type": raw } : body === undefined ? {} : { "Content-Type": "application/json" }), body: raw ? body : body === undefined ? undefined : JSON.stringify(body) });
    let out = null; try { out = await r.json(); } catch {}
    if (!r.ok) throw new Error((out && out.error && out.error.message) || "That could not be done.");
    return out;
  }
  const say = (t, isBad) => { note = t; bad = !!isBad; const n = $("#creatorNote"); if (n) { n.textContent = t; n.classList.toggle("bad", bad); } };
  // the panel can be opened in the moment before the server has greeted this screen: wait for the connection the routes ask for
  // On the Creator's own page (campaign.html, campaign-host.js: CampaignHost) the campaign is that of a Create session that is not the open
  // game (docs/campaign-creator.md, Beside a game): no screen of a game is behind it, and what needs the map on the screen is done at the table.
  const away = () => typeof CampaignHost === "object";
  async function load() {
    if (away()) { data = await api("GET", "/api/creator"); materials = { maps: [], choices: {}, file: null }; return; }
    for (let i = 0; i < 100 && !connection; i++) await new Promise(r => setTimeout(r, 100)); data = await api("GET", "/api/creator"); materials = await api("GET", "/api/creator/materials");
  }
  // a part that needs the map: what it is for, the maps there are, and the way to the table
  const atTable = (what, list = "") => `<p>${esc(what)}</p>${list}<p class="hint">This part needs the map on the screen, so it is done at the table. Opening this campaign there closes the game that is open now. You are asked first, and that game is saved.</p><p><button type="button" data-act="toTable">Open it at the table</button></p>`;
  const input = (name, label, v = "", extra = "") => `<label>${esc(label)} <input name="${name}" value="${esc(v)}" ${extra}></label>`;

  function campaignTab() {
    const c = data.campaign, colors = c.theme ? c.theme.colors : {};
    return `<form data-form="settings"><p class="hint">What the Start list and the table show. The campaign's id (${esc(c.id)}) never changes.</p>
      ${input("title", "Title", c.title, 'maxlength="120" required')}
      <label>About it <textarea name="description" maxlength="500" rows="3">${esc(c.description)}</textarea></label>
      <label>Rules <select name="ruleset">${Rulesets.list().map(r => `<option value="${esc(r.id)}"${r.id === c.ruleset ? " selected" : ""}>${esc(r.label)}</option>`).join("")}</select></label>
      <fieldset><legend>Colours</legend><label>Accent <input type="color" name="accent" value="${esc(colors.accent || "#c8a24a")}"></label>
      <label>Background <input type="color" name="bg" value="${esc(colors.bg || "#14121a")}"></label><label><input type="checkbox" name="plainColours"${c.theme ? "" : " checked"}> Use the standard colours</label></fieldset>
      <fieldset><legend>Features</legend>${Object.entries(c.featureLabels).map(([k, label]) => `<label><input type="checkbox" name="f:${k}"${c.features[k] ? " checked" : ""}> ${esc(label)}</label>`).join("")}</fieldset>
      <label><input type="checkbox" name="visionAtStart"${c.visionAtStart ? " checked" : ""}> Start every map with vision on</label>
      <button>Save settings</button></form>`;
  }
  function mapsTab() {
    if (away()) return `<p class="hint">Maps are where the heroes play. Add one you made on the <a href="/maps.html" target="_blank" rel="noopener">Map Builder's own page</a>: it comes with its grid, walls, doors and lights. Or upload a picture (PNG, JPG or WebP, 20 MB at most) and set it up later.</p>
      ${has("mapBuilder") ? libraryHtml("maps") : ""}
      <p><input type="file" id="creatorMapFile" accept="image/png,image/jpeg,image/webp" aria-label="Map picture"> <input id="creatorMapName" placeholder="Map name" maxlength="80" aria-label="Map name"> <button data-act="mapUpload">Upload map</button></p>
      <ul class="creator-list">${data.maps.map(m => `<li><span>${esc(m.name)} <small>${m.setup ? "set up" : "no setup yet"}</small></span>${m.uploaded ? "" : ` <button class="mini danger" data-act="mapDelete" data-url="${esc(m.url)}" data-name="${esc(m.name)}">Remove</button>`}</li>`).join("") || "<li class=\"hint\">No map yet. A game needs at least one.</li>"}</ul>
      <p class="hint">Grid, walls and lights of a map that is here already are changed at the table. <button type="button" class="ghost" data-act="toTable">Open it at the table</button></p>`;
    return `<p class="hint">Upload a map picture (PNG, JPG or WebP, 20 MB at most), then set it up in the Map Builder: grid, walls, doors, lights and vision. The setup is saved with the campaign.</p>
      <details class="creator-help"><summary>Heights, stairs and flying</summary><p class="hint">A map picture is flat. For a ledge, a pit, stairs, a balcony or a bridge, open the map in the Map Builder and draw a terrain area with a height: Raised or sunken ground for solid higher or lower ground, Stairs or ramp for ground creatures walk up, an Underside for a balcony or bridge with room beneath it, and a Wall height for crates or a parapet that a creature up high looks over. Walking up stairs is ordinary movement; climbing a sheer edge costs one extra foot per foot; a drop of 10 ft or more asks you about fall damage. Flying heights are set on a token card in play. Players see only the ground under their own tokens. A flat map needs none of it.</p></details>
      ${has("mapBuilder") ? `<p class="hint">No picture? Draw or make a map on the <a href="/maps.html" target="_blank" rel="noopener">Map Builder's own page</a>, then add it here.</p>${libraryHtml("maps")}` : ""}
      <p><input type="file" id="creatorMapFile" accept="image/png,image/jpeg,image/webp" aria-label="Map picture"> <input id="creatorMapName" placeholder="Map name" maxlength="80" aria-label="Map name"> <button data-act="mapUpload">Upload map</button></p>
      <ul class="creator-list">${data.maps.map(m => `<li><span>${esc(m.name)} <small>${m.setup ? "set up in the Map Builder" : "no setup yet"}${m.uploaded ? "" : ", part of the campaign"}</small></span> <button class="mini" data-act="mapMaterials" data-name="${esc(m.name)}">Materials</button> <button class="mini" data-act="mapBuilder" data-url="${esc(m.url)}">Open in the Map Builder</button>${m.uploaded ? ` <button class="mini danger" data-act="mapDelete" data-url="${esc(m.url)}" data-name="${esc(m.name)}">Remove</button>` : ""}</li>`).join("") || "<li class=\"hint\">No map yet.</li>"}</ul>`;
  }
  function materialsTab() {
    if (away()) return atTable("What belongs to each map: which monsters, events, books and items the DM's screen shows there.");
    if (!materials.maps.length) return `<p class="hint">Add a map first.</p>`;
    if (!materials.maps.includes(matMap)) matMap = materials.maps[0];
    const listed = !!(materials.file && materials.file.rooms[matMap]);
    return `<form data-form="materials"><p class="hint">What belongs to each map. While the DM views a map that has a list, the DM's screen shows only that map's materials; the players' screens are not changed.</p>
      <label>Map <select name="map" data-act="matMap">${materials.maps.map(m => `<option${m === matMap ? " selected" : ""}>${esc(m)}</option>`).join("")}</select></label>
      <p class="hint">${listed ? "This map has a list." : "This map has no list, so it shows everything. Tick what belongs to it and save."}</p>
      ${materialsBoxes(materials, matMap).map(g => `<fieldset class="creator-materials"><legend>${esc(g.label)}</legend>${g.items.map(i => `<label><input type="checkbox" name="${g.kind}" value="${esc(i.value)}"${i.on ? " checked" : ""}${i.everywhere ? " disabled" : ""}> ${esc(i.label)}${i.everywhere ? " <small>on every map</small>" : ""}</label>`).join("")}</fieldset>`).join("")}
      <label>Add an item by name <input name="newItem" maxlength="80"></label>
      <button>Save this map's materials</button>${listed ? ` <button type="button" class="ghost" data-act="matClear">Show everything on this map</button>` : ""}</form>`;
  }
  function creatureForm() {
    const c = editing || { role: "monster", attacks: [], powers: [], abilities: {} }, a = i => c.attacks[i] || {}, ab = c.abilities || {};
    const atk = i => `<div class="creator-row">${input("atk" + i + "Name", "Attack " + i, a(i - 1).name, 'maxlength="60"')}<label>Kind <select name="atk${i}Kind"><option value="melee"${a(i - 1).kind === "melee" ? " selected" : ""}>melee</option><option value="ranged"${a(i - 1).kind === "ranged" ? " selected" : ""}>ranged</option></select></label>
      ${input("atk" + i + "Damage", a(i - 1).name && !a(i - 1).damage ? "Damage (scales with level; empty keeps it)" : "Damage (1d8+3)", a(i - 1).damage, 'maxlength="40"')}${input("atk" + i + "Type", "Type", a(i - 1).damageType, 'maxlength="40"')}${input("atk" + i + "Reach", "Reach or range (ft.)", a(i - 1).reach || a(i - 1).range || "", 'inputmode="numeric"')}</div>`;
    return `<form data-form="creature"><label>Kind <select name="role"><option value="monster"${c.role === "monster" ? " selected" : ""}>Monster</option><option value="npc"${c.role === "npc" ? " selected" : ""}>NPC</option></select></label>
      ${input("name", "Name", c.name, 'maxlength="60" required')}${input("type", "Type and alignment", c.type, 'maxlength="120"')}
      ${c.scales ? `<p class="hint">${esc(c.name)}'s numbers change with the party's level: they are kept as its profile gives them, and are changed in its profile file.</p>` : `<div class="creator-row">${input("ac", "Armor class", c.ac, 'inputmode="numeric"' + (editing && c.ac == null ? "" : " required"))}${input("hp", "Hit points", c.hp, 'inputmode="numeric"' + (editing && c.hp == null ? "" : " required"))}${input("attackBonus", "Attack bonus", c.attackBonus, 'inputmode="numeric"')}${input("saveDc", "Save DC", c.saveDc, 'inputmode="numeric"')}</div>`}
      <div class="creator-row">${input("speed", "Speed", c.speed, 'maxlength="120" placeholder="30 ft., fly 40 ft. (hover), climb 20 ft." title="A fly speed lets it fly at that speed (hover: it stays up when knocked prone). A climb speed lets it climb a sheer edge without the extra cost; without one it still climbs, at one extra foot per foot."')}${input("senses", "Senses", c.senses, 'maxlength="160"')}</div>
      <div class="creator-row">${["str", "dex", "con", "int", "wis", "cha"].map(k => input(k, k.toUpperCase(), ab[k] || "", 'inputmode="numeric" size="3"')).join("")}</div>
      ${atk(1)}${atk(2)}${atk(3)}
      <div class="creator-row">${input("powerName", "A power or trait", (c.powers[0] || {}).name, 'maxlength="60"')}${input("powerText", "What it does", (c.powers[0] || {}).text, 'maxlength="600"')}</div>
      <label>Notes for the DM <textarea name="description" maxlength="${Math.max(20000, String(c.description || "").length)}" rows="3">${esc(c.description)}</textarea></label>
      <p class="hint">A creature with an attack gets its profile: its attack button rolls in the tabletop with these numbers, at every level.</p>
      <button>${editing ? "Save changes" : "Add creature"}</button> ${editing ? `<button type="button" class="ghost" data-act="creatureNew">New creature</button>` : ""}</form>`;
  }
  function creaturesTab() {
    if (build) return MonsterBuilder.builderHtml(build, srd);
    if (bring) return MonsterBuilder.importHtml(bring, data.creatures);
    const whole = data.creatures.filter(c => c.statBlock || c.profile).length;
    return `${libraryHtml("creatures")}<p><button data-act="mbNew">Build a full monster</button> <button data-act="monsterBring">Import monsters</button>${whole ? ` <button class="ghost" data-act="monsterExport">Export ${whole === 1 ? "the monster" : "the " + whole + " monsters"}</button>` : ""}</p>
      <h4>${editing ? "Change " + esc(editing.name) : "Quick creature"}</h4>${creatureForm()}<h4>Made so far</h4><ul class="creator-list">${data.creatures.map(c => `<li><span>${c.token ? `<img class="creator-token" src="${esc(typeof ContentKey === "object" ? ContentKey.src(c.token) : c.token)}" alt="">` : ""}${esc(c.name)} <small>${c.role === "npc" ? "NPC" : "monster"}${c.ac != null ? ", AC " + c.ac + ", " + c.hp + " HP" : ""}${c.profile ? ", " + c.attacks.length + " attack(s)" : ""}</small></span>
      <button class="mini" data-act="creatureEdit" data-role="${c.role}" data-name="${esc(c.name)}">Edit</button> <label class="mini creator-pick">Token picture <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-act="tokenFile" data-role="${c.role}" data-name="${esc(c.name)}"></label>
      <button class="mini danger" data-act="creatureDelete" data-role="${c.role}" data-name="${esc(c.name)}">Remove</button></li>`).join("") || `<li class="hint">None yet.</li>`}</ul>`;
  }
  function encounterTab() {
    if (away()) return placeTab();
    const scaling = `<h4>Monster scaling</h4><p class="hint">How strong monsters are and how many come, ${playing() ? "in this game" : "as every new game of this campaign starts with it"}. An encounter can also be rolled when the heroes get to a map: open the map, then Map encounter.</p><p><button type="button" data-scaling="settings">Monster scaling</button> <button type="button" data-scaling="encounter">Map encounter</button></p>`;
    if (!data.creatures.length || !data.maps.length) return `<p class="hint">An encounter puts creatures you made on a map. Add a map and at least one creature first.</p>${scaling}`;
    return `<form data-form="encounter"><p class="hint">Put a group of one creature on a map. It starts hidden${playing() ? "" : ", and a new game of the campaign starts with it there"}. Move the tokens on the map afterwards if you like.</p>
      <label>Creature <select name="creature">${data.creatures.map(c => `<option value="${esc(c.role + "/" + c.name)}">${esc(c.name)}</option>`).join("")}</select></label>
      <label>Map <select name="map">${data.maps.map(m => `<option value="${esc(m.url)}">${esc(m.name)}</option>`).join("")}</select></label>
      <label>How many <input name="count" value="1" inputmode="numeric" size="3"></label><label><input type="checkbox" name="hidden" checked> Hidden until the DM shows them</label><button>Put on the map</button></form>${scaling}`;
  }
  // Beside a game: what stands on the maps when a game starts, written into the campaign itself and dragged on a board of this page
  // (campaign-board.js). A session that has been at the table keeps its tokens in its saved game, and places at the table.
  let boardMap = "";
  function placeTab() {
    const told = "Put the monsters and people on a map, so that they wait there when a game starts.";
    if (!data.start) return atTable(told + (data.placed ? " " + data.placed + (data.placed === 1 ? " stands" : " stand") + " on the maps now." : ""));
    if (!data.creatures.length || !data.maps.length) return `<p class="hint">${told} Add a map and at least one creature first.</p>`;
    if (!data.maps.some(m => m.url === boardMap)) boardMap = (data.maps.find(m => data.start.some(t => t.map === m.url)) || data.maps[0]).url;
    const here = data.start.filter(t => t.map === boardMap), elsewhere = data.start.length - here.length;
    return `<form data-form="place"><p class="hint">Put a group on the map, then drag each token where it belongs, or move it with the arrow keys.</p>
      <label>Map <select name="map" data-change="boardMap">${data.maps.map(m => `<option value="${esc(m.url)}"${m.url === boardMap ? " selected" : ""}>${esc(m.name)}</option>`).join("")}</select></label>
      <label>Creature <select name="creature">${data.creatures.map(c => `<option value="${esc(c.role + "/" + c.name)}">${esc(c.name)}</option>`).join("")}</select></label>
      <label>How many <input name="count" value="1" inputmode="numeric" size="3"></label><label><input type="checkbox" name="hidden" checked> Hidden until the DM shows them</label><button>Put on the map</button></form>
      <div id="creatorBoard"></div>
      <ul class="creator-list">${here.map(t => `<li><span>${esc(t.name)} <small>${t.hidden ? "hidden at the start" : "in view at the start"}</small></span> <button class="mini danger" data-act="placedRemove" data-index="${t.index}" data-name="${esc(t.name)}">Remove</button></li>`).join("") || "<li class=\"hint\">Nothing stands on this map yet.</li>"}</ul>
      ${elsewhere ? `<p class="hint">${elsewhere} more ${elsewhere === 1 ? "stands" : "stand"} on other maps.</p>` : ""}`;
  }
  function board() {
    const box = $("#creatorBoard"), map = data && data.start && data.maps.find(m => m.url === boardMap);
    if (!box || !map || typeof CampaignBoard !== "object") return;
    CampaignBoard.draw(box, { map, tokens: data.start.filter(t => t.map === boardMap), src: u => ContentKey.src(u),
      moved: (t, x, y) => run(() => api("POST", "/api/creator/placed", { move: { index: t.index, name: t.name, x, y } })) });
  }
  function handoutsTab() {
    return `<form data-form="handout"><p class="hint">A text handout stays with you until you show it to the players, from Reference.</p>${input("name", "Name", "", 'maxlength="60" required')}<label>Text <textarea name="text" rows="6" maxlength="20000"></textarea></label><button>Save handout</button></form>
      <h4>Picture handouts</h4><p><input id="creatorHandoutFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" aria-label="Handout picture"> <input id="creatorHandoutName" placeholder="Picture name" maxlength="60" aria-label="Picture name"> <button data-act="handoutUpload">Upload picture</button></p>
      <ul class="creator-list">${data.handouts.filter(h => !h.houseRule).map(h => `<li><span>${esc(h.name)} <small>text</small></span> <button class="mini danger" data-act="handoutDelete" data-name="${esc(h.name)}">Remove</button></li>`).join("")}
      ${data.pictures.filter(p => p.kind === "handout").map(p => `<li><span>${esc(p.name)} <small>picture, ${Math.round(p.bytes / 1000)} kB</small></span> <button class="mini danger" data-act="pictureDelete" data-kind="handout" data-name="${esc(p.name)}">Remove</button></li>`).join("")}</ul>`;
  }
  function eventsTab() {
    return `<form data-form="event"><p class="hint">Events are what can happen in an area: the DM's Events panel shows them in play. Use the same area name again to add to it.</p>
      <div class="creator-row">${input("area", "Area", "", 'maxlength="120" required list="creatorAreas"')}${input("title", "Event", "", 'maxlength="90" required')}</div><datalist id="creatorAreas">${data.events.map(a => `<option value="${esc(a.title)}">`).join("")}</datalist>
      <label>When it happens <input name="trigger" maxlength="2000"></label><label>Read aloud <textarea name="readAloud" rows="2" maxlength="2000"></textarea></label><label>What to do <textarea name="play" rows="3" maxlength="6000"></textarea></label><label>Won when (a fight that need not end with every monster down) <input name="victory" maxlength="2000"></label><label>Reward <input name="reward" maxlength="2000"></label>
      <div class="creator-row">${input("checkLabel", "A check (name)", "", 'maxlength="90"')}<label>Ability <select name="checkAbility">${["str", "dex", "con", "int", "wis", "cha"].map(k => `<option>${k}</option>`).join("")}</select></label>${input("checkDc", "DC (easy, medium, hard or a number)", "medium", "")}</div>
      <button>Save event</button></form>
      <ul class="creator-list">${data.events.map(a => `<li><b>${esc(a.title)}</b> <button class="mini danger" data-act="areaDelete" data-area="${esc(a.id)}">Remove area</button><ul>${a.events.map(e => `<li>${esc(e.title)}${e.goal ? " <small>goal</small>" : ""} <button class="mini danger" data-act="eventDelete" data-area="${esc(a.id)}" data-id="${esc(e.id)}">Remove</button></li>`).join("")}</ul></li>`).join("")}</ul>`;
  }
  function goalsTab() {
    const g = goal || {}, chapters = [...new Set(data.goals.map(x => x.chapter))];
    return `<form data-form="goal"><p class="hint">What the heroes are to do, chapter by chapter. In play each chapter is an area of your Events panel: mark a goal resolved when it is reached, and the list counts what is left. The players see nothing of a goal until you send them its words from there.</p>
      <div class="creator-row">${input("chapter", "Chapter", g.chapter || chapters.at(-1) || "Main story", 'maxlength="60" required list="creatorChapters"')}${input("title", "Goal", g.title, 'maxlength="90" required')}</div><datalist id="creatorChapters">${chapters.map(c => `<option value="${esc(c)}">`).join("")}</datalist>
      <label><input type="checkbox" name="required"${!goal || g.required ? " checked" : ""}> The story needs it (not a side goal)</label>
      ${input("opens", "When it opens (for example: after another goal)", g.opens, 'maxlength="2000"')}
      <label>What the players are told <textarea name="tell" rows="2" maxlength="2000">${esc(g.tell)}</textarea></label>
      <label>How it is reached (for the DM) <textarea name="play" rows="3" maxlength="6000">${esc(g.play)}</textarea></label>
      ${input("reward", "Reward", g.reward, 'maxlength="2000"')}
      <p class="hint">By itself (optional): one condition a line, all of them must hold. <code>map: Cottage</code> (the party has been there), <code>goal: </code>another goal's title (it is resolved), <code>event: </code>an event's title (it is resolved), <code>defeated: Goblin Scout</code> or <code>defeated: Goblin Scout on Cottage</code>, <code>item: Silver Key</code> (the party or a hero has it). A goal is done by itself only once the players have been told of it. Each happens once in a game; you can always undo it in the Events panel.</p>
      <div class="creator-row"><label>Opens by itself when <textarea name="opensWhen" rows="3" maxlength="2000">${esc(g.opensWhen || "")}</textarea></label><label>Is done by itself when <textarea name="doneWhen" rows="3" maxlength="2000">${esc(g.doneWhen || "")}</textarea></label></div>
      <button>${goal ? "Save changes" : "Add goal"}</button> ${goal ? `<button type="button" class="ghost" data-act="goalNew">New goal</button>` : ""}</form>
      ${chapters.map(c => `<h4>${esc(c)}</h4><ul class="creator-list">${data.goals.filter(x => x.chapter === c).map(x => `<li><span>${esc(x.title)} <small>${x.required ? "required" : "side goal"}${x.opens ? ", opens: " + esc(x.opens.slice(0, 80)) : ""}${x.opensWhen ? ", opens by itself" : ""}${x.doneWhen ? ", done by itself" : ""}</small></span>
      <button class="mini" data-act="goalEdit" data-id="${esc(x.id)}">Edit</button> <button class="mini danger" data-act="goalDelete" data-area="${esc(x.area)}" data-id="${esc(x.id)}">Remove</button></li>`).join("")}</ul>`).join("") || `<p class="hint">No goal yet.</p>`}`;
  }
  function ruleField(f, r) {
    if (f.type === "list") return input("r:" + f.key, f.label + (f.most > 1 ? " (commas between)" : ""), Array.isArray(r[f.key]) ? r[f.key].join(", ") : "", 'maxlength="600"');
    if (f.type === "abilities") { const b = r[f.key] || {}; return `<fieldset class="creator-abilities"><legend>${esc(f.label)}</legend>${ABILITIES.map(a => input("r:" + f.key + "." + a, a.toUpperCase(), b[a] ?? "", 'inputmode="numeric" size="3"')).join("")}</fieldset>`; }
    if (f.type === "levels") return `<label>${esc(f.label)} <textarea name="r:${f.key}" rows="4" maxlength="5000">${esc((r[f.key] || []).map(x => x.level + ": " + x.name).join("\n"))}</textarea></label>`;
    const v = Array.isArray(r[f.key]) ? r[f.key][0] : r[f.key];
    if (f.type === "flag") return `<label><input type="checkbox" name="r:${f.key}"${v ? " checked" : ""}> ${esc(f.label)}</label>`;
    if (f.type === "pick") return `<label>${esc(f.label)} <select name="r:${f.key}"><option value="">-</option>${f.options.map(o => `<option${o === v ? " selected" : ""}>${esc(o)}</option>`).join("")}</select></label>`;
    return input("r:" + f.key, f.label, v ?? "", f.type === "number" ? 'inputmode="numeric"' : 'maxlength="200"');
  }
  function rulesTab() {
    const h = house || {}, r = rule || {}, form = data.ruleForm.find(x => x.kind === (rule ? rule.kind : ruleKind)) || data.ruleForm[0], list = data.rules.entries, kindName = k => (data.ruleForm.find(x => x.kind === k) || { label: k }).label;
    return `${libraryHtml("rules")}<h4>House rules</h4><form data-form="house"><p class="hint">A rule of your table, in words. It stays with you until you show it to the players, from Reference. The tabletop does not apply it for you.</p>
      ${input("name", "Name", h.name, 'maxlength="60" required' + (house ? " readonly" : ""))}<label>The rule <textarea name="text" rows="4" maxlength="20000">${esc(h.text)}</textarea></label>
      <button>${house ? "Save changes" : "Add house rule"}</button> ${house ? `<button type="button" class="ghost" data-act="houseNew">New house rule</button>` : ""}</form>
      <ul class="creator-list">${data.handouts.filter(x => x.houseRule).map(x => `<li><span>${esc(x.name)}</span> <button class="mini" data-act="houseEdit" data-name="${esc(x.name)}">Edit</button> <button class="mini danger" data-act="handoutDelete" data-name="${esc(x.name)}">Remove</button></li>`).join("") || `<li class="hint">None yet.</li>`}</ul>
      <h4>Races, subclasses, backgrounds, items, weapons, spells and feats of this campaign</h4>${data.rules.problem ? `<p class="bad">${esc(data.rules.problem)}</p>` : ""}
      <form data-form="rule"><p class="hint">What heroes can be built and equipped with in this campaign, beside the free rules. The numbers count on a hero's sheet; a race, subclass or background is offered in the hero builder. Whole classes, effects, conditions and NPCs made in the Homebrew Builder are in the list below; change them there and add them again.</p>
      <div class="creator-row"><label>Kind <select name="kind" data-act="ruleKind"${rule ? " disabled" : ""}>${data.ruleForm.map(x => `<option value="${x.kind}"${x === form ? " selected" : ""}>${esc(x.label)}</option>`).join("")}</select></label>${input("name", "Name", r.name, 'maxlength="80" required')}</div>
      <label>What it does <textarea name="text" rows="3" maxlength="6000">${esc(r.text)}</textarea></label>
      <div class="creator-row">${form.fields.map(f => ruleField(f, r)).join("")}</div>
      <label><input type="checkbox" name="dmOnly"${!rule || r.dmOnly ? " checked" : ""}> Only the DM sees it in the lists</label>
      <button>${rule ? "Save changes" : "Add to the campaign"}</button> ${rule ? `<button type="button" class="ghost" data-act="ruleNew">New option</button>` : ""}</form>
      <ul class="creator-list">${list.map(x => `<li><span>${esc(x.name)} <small>${esc((x.label === "NPC" ? x.label : (x.label || kindName(x.kind)).toLowerCase()))}${x.dmOnly ? ", DM only" : ""}</small></span> ${x.editable ? `<button class="mini" data-act="ruleEdit" data-key="${esc(x.key)}">Edit</button>` : ""} <button class="mini danger" data-act="ruleDelete" data-key="${esc(x.key)}" data-name="${esc(x.name)}">Remove</button></li>`).join("") || `<li class="hint">None yet.</li>`}</ul>`;
  }
  function checkTab() {
    const r = report, ready = data.maps.length > 0, here = playing();
    return `${here ? "" : ready ? `<p>${esc(data.campaign.title)} can be played. This saves it to your library, closes this session and starts a new game of it.</p><p><button data-act="play">Save and start a game</button></p>`
      : `<p>A game needs at least one map, and this campaign has none yet.</p><p><button type="button" data-tab-to="maps">Add a map</button></p>`}
      ${here ? `<p><button data-act="validate" class="ghost">Check this game's campaign</button></p><h4>Put it into your library</h4><p class="hint">Changes you make while playing are in this game only. Here you can choose which of them your campaign in the library gets too. The heroes, the tokens on the maps and everything else that happens in play stay in this game.</p>
      ${sending ? CampaignFlow.sendHtml(sending) : `<p><button type="button" data-act="sendLook">See what is different</button></p>`}` : `<h4>Or keep it for later</h4><p class="hint">Checks the files of this session. Uploaded maps and the tokens you placed are written into the campaign when you save it, so save, then check the saved campaign on the dashboard (Check) for the full count. Checks everything a campaign needs before it is shared or started. The campaign takes ${Math.round(data.packBytes / 1e5) / 10} MB of ${Math.round(data.limits.pack / 1e6)} MB.</p>
      <p><button data-act="validate" class="ghost">Check the campaign</button> <button data-act="save" class="ghost">Save to library</button> <button data-act="export" class="ghost">Export as a ZIP</button></p>
      <p class="hint">Export writes the version saved in the library, so save first. The ZIP loads into any Diabolic VTT under Create or import.</p>`}
      ${r ? `<p class="${r.ok ? "" : "bad"}"><b>${r.ok ? "It passes." : "It does not pass."}</b></p><ul>${r.errors.map(e => `<li class="bad">${esc(e)}</li>`).join("")}${r.warnings.map(w => `<li>${esc(w)}</li>`).join("")}</ul>
      <p class="hint">${r.summary.maps} map(s), ${r.summary.monsters} monster(s), ${r.summary.npcs} NPC(s), ${r.summary.handouts} handout(s), ${r.summary.houseRules} house rule(s), ${r.summary.rules} rules option(s), ${r.summary.events} event(s) in ${r.summary.areas} area(s), ${r.summary.goals} of them goals.</p>` : ""}`;
  }
  // the new game, in place of the panel: the players' code and the DM's key, as the dashboard shows them for any new game
  function startedHtml() {
    const { game, dmKey, oneCode, session } = started;
    return `<h2>${esc(game.name)} is running</h2>${session ? `<p>Players join with their own sign-in codes.</p>` : `<p>${oneCode ? "The game's code, for the players and the DM" : "Players' join code"}: <b class="code">${esc(game.joinCode)}</b></p>`}
      ${dmKey && !oneCode ? `<p>Your DM key for this game: <code>${esc(dmKey)}</code><br><span class="hint">This browser keeps it. Write it down too: it is shown only now, and it is what lets you resume this game as its DM from another device.</span></p>` : ""}
      <p><button data-act="enter">Open the game</button></p>`;
  }
  async function playNow() {
    const c = data.campaign, ref = "custom/" + c.id, title = c.title;
    say("Saving " + title + "...");
    if (away() && !await CampaignHost.mayStart(title)) return say("");
    const kept = await Dashboard.saveToLibrary(game); if (!kept.ok) return say(kept.text, true);
    const r = await fetch("/api/library/validate?ref=" + encodeURIComponent(ref), { headers: Dashboard.headers() }); // the saved campaign, with its maps and placed tokens
    const checked = r.ok ? await r.json() : null;
    if (checked && !checked.ok) { report = checked; render(); return say("It is saved, but it cannot be played yet. What is wrong is listed below.", true); }
    say("Starting the game...");
    let out; try { out = await Dashboard.playSaved(ref, title, () => { if (window.es) window.es.close(); }); } catch { out = { message: "The game could not be started. The campaign is saved." }; }
    if (out.message) { connection = ""; connect(); return say(out.message + " The campaign is saved in your library.", true); }
    started = out; render(); $("#creatorPanel [data-act=enter]").focus();
  }
  // What was made on the builders' own pages (docs/builder-library.md), to add here. Only on a server that has them.
  const LIBRARY = { creatures: ["monster"], rules: ["race", "subclass", "background", "item", "magic-item", "weapon", "armor", "spell", "feat"] };
  let shelf = null, sending = null; // { tab, things }; what GET /api/creator/library said
  const has = what => !!(typeof Dashboard === "object" && (Dashboard.running() || {})[what]);
  function libraryHtml(of) {
    if (of !== "maps" && !has("builders")) return "";
    const list = shelf && shelf.tab === of ? shelf.things : null;
    return `<p><button type="button" class="ghost" data-act="shelf" data-of="${of}">Add from your library</button></p>${!list ? "" : list.length ? `<ul class="creator-list">${list.map((t, i) => `<li><span>${esc(t.name)}${of === "rules" ? ` <small>${esc(t.kind.replace(/-/g, " "))}</small>` : of === "maps" ? ` <small>${t.rooms.length ? t.rooms.length + (t.rooms.length === 1 ? " room" : " rooms") : "no room yet"}</small>` : ""}</span> <button type="button" class="mini" data-act="shelfAdd" data-index="${i}"${of === "maps" && !t.rooms.length ? " disabled" : ""}>Add</button></li>`).join("")}</ul>`
      : `<p class="hint">Your library has none yet. Make some in the ${{ creatures: "Monster", rules: "Homebrew", maps: "Map" }[of]} Builder${of === "maps" ? "" : ", from the first screen"}.</p>`}`;
  }
  async function shelfCall(method, path, body) {
    const r = await fetch(path, { method, headers: { ...Dashboard.headers([game && game.id]), "X-Connection": connection }, body: body && JSON.stringify(body) });
    let out = null; try { out = await r.json(); } catch {}
    if (!r.ok) throw Object.assign(new Error((out && out.error && out.error.message) || "That could not be done."), { code: out && out.error && out.error.code });
    return out;
  }
  // The maps of the Map Builder's own page (docs/map-library.md). The server keeps no pictures of drawn rooms, so this page draws them, as that one does.
  const newId = () => crypto.randomUUID ? crypto.randomUUID() : "c" + Date.now().toString(36) + Math.random().toString(36).slice(2), screen = newId().replace(/[^A-Za-z0-9]/g, "").padEnd(8, "0").slice(0, 40);
  const mapHost = { own: true, base: "/api/v1/builder/map", headers: () => ({ ...Dashboard.headers([game && game.id]), "X-Connection": connection, "x-screen": screen }), add: null, closed: null };
  async function mapCall(method, path, body) {
    const r = await fetch(mapHost.base + path, { method, cache: "no-store", headers: { ...mapHost.headers(), "Content-Type": "application/json" }, body: body && JSON.stringify(body) }), out = await r.json().catch(() => null);
    if (!r.ok) throw Object.assign(new Error((out && out.error && out.error.message) || "That could not be done."), { code: out && out.error && out.error.code });
    return out;
  }
  const base64 = blob => new Promise((done, failed) => { const r = new FileReader(); r.onload = () => done(r.result.slice(r.result.indexOf(",") + 1)); r.onerror = () => failed(new Error("This browser could not read the picture it drew.")); r.readAsDataURL(blob); });
  async function addMap(t) {
    say("Drawing " + t.name + "..."); await MapBuilderLoad.load();
    const pictures = {}; for (const [room, blob] of await MapBuilder.pictures(t.id, mapHost)) pictures[room] = await base64(blob);
    t.operation = t.operation || newId().slice(0, 56); // asked again after a lost answer, it is the same request
    const out = away() ? await api("POST", "/api/creator/map", { project: t.id, operationId: t.operation, pictures }) : await mapCall("POST", "/" + t.id + "/add", { game: game.id, operationId: t.operation, pictures }); delete t.operation;
    note = t.name + " added: " + out.maps.join(", ") + "."; bad = false;
  }
  // DM_REQUIRED: this server keeps its library behind the DM passphrase, which the DM of one game need not have typed yet
  const asDM = fn => Dashboard.withPassphrase(async () => { try { return { out: await fn() }; } catch (e) { return { code: e.code, error: e }; } }).then(r => { if (r.error) throw r.error; return r.out; });
  const playing = () => typeof game === "object" && !!game && game.mode !== "authoring"; // a game being played: its own copy is changed
  const RENDER = { campaign: campaignTab, maps: mapsTab, materials: materialsTab, creatures: creaturesTab, encounter: encounterTab, handouts: handoutsTab, events: eventsTab, goals: goalsTab, rules: rulesTab, check: checkTab };
  const facts = () => CampaignFlow.done(data, data && data.away ? data.placed || 0 : typeof state === "object" && state && Array.isArray(state.tokens) ? state.tokens.filter(t => t && (t.kind === "monster" || t.kind === "npc")).length : 0);
  function render() {
    const p = $("#creatorPanel"), have = facts();
    unsaved = leaving = "";
    if (started) return void (p.innerHTML = `<div class="creator-card">${startedHtml()}</div>`);
    p.innerHTML = `<div class="creator-card"><header><b>${playing() ? "This game" : "Campaign Creator"}: ${esc(data ? data.campaign.title : "")}</b> <button class="mini" data-act="close" aria-label="Close the Creator">Close</button></header>
      ${playing() ? `<p class="hint">What you add or change here is in this game at once. The campaign in your library and its other games stay as they are, until you put a change there yourself in the last step.</p>` : ""}
      ${CampaignFlow.stepsHtml(tab, have, Object.fromEntries(TABS), playing())}
      <p id="creatorNote" class="${bad ? "bad" : ""}" role="status">${esc(note)}</p><section>${data ? RENDER[tab]() : bad ? `<button data-act="retry">Try again</button>` : "Loading..."}</section>${data && !build && !bring ? CampaignFlow.nextHtml(tab, have) : ""}</div>`;
    if (build && typeof MonsterBuilder.scalingTab === "function") MonsterBuilder.scalingTab(p, { get: () => build, set: b => { build = b; }, values: formValues, keep: keepForm, draw: render });    if (data && away() && tab === "encounter" && !build && !bring) board();
  }
  const refresh = async () => { await load(); render(); };
  const formValues = form => Object.fromEntries([...new FormData(form).entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]));
  // what a file or a pasted text holds, for the Check step of the monster import, unless it was closed meanwhile
  async function found(reading) { const was = bring; try { const { text, ...result } = await reading; if (!was || bring !== was) return; bring = { ...bring, text, result }; note = ""; render(); } catch (x) { say(x.message, true); } }
  async function run(fn, done, after) { try { await fn(); if (after) after(); if (done) say(done); await refresh(); } catch (e) { say(e.message, true); } } // after: only when it worked, so a refused form keeps what is being changed

  function saveFile(blob, name) { const url = URL.createObjectURL(blob), a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000); }
  // what the builder's form holds, kept before the panel is drawn again
  // the import list as the person left it: ticks, and answers typed but not saved yet
  function keepImport(form) {
    bring.replace = form.elements.replace.checked;
    for (const i of form.querySelectorAll('input[name="pick"]')) bring.result.monsters[Number(i.value)].off = !i.disabled && !i.checked;
    for (const el of form.querySelectorAll("[data-gaps]")) bring.result.monsters[Number(el.dataset.gaps)].typed = ImportGaps.read(el);
  }
  function fillGaps(form, index, skip) {
    keepImport(form); const list = bring.result.monsters, m = list[index] = MonsterBuilder.answered(list, index, skip ? {} : list[index].typed || {});
    render(); say(m.data ? m.name + " is ready." : m.name + ": " + MonsterBuilder.openGaps(m).filter(g => !g.optional).length + " more to fill in or skip.");
    const next = $(m.data ? "#creatorPanel [data-gaps][open] [data-gap]" : `#creatorPanel [data-gaps="${index}"] [data-gap]`); if (next) next.focus();
  }
  // what was skipped goes under the DM's own notes, after what a creature of that name says there now
  function withNote(m) {
    const said = MonsterBuilder.skippedNote(m), old = data.creatures.find(c => c.name.toLowerCase() === m.data.name.toLowerCase());
    return said ? { description: [old && old.description, said].filter(Boolean).join("\n\n") } : {};
  }
  function keepForm(form) { const v = formValues(form), { out, rows } = MonsterBuilder.readForm(v); build = { ...build, data: out, rows, role: v.role, description: v.description }; }
  let previewSoon = 0;
  function preview(form) { clearTimeout(previewSoon); previewSoon = setTimeout(() => { const at = $("#monsterPreview"); if (at && build && form.isConnected) at.innerHTML = MonsterBuilder.previewHtml(MonsterBuilder.dataFromForm(formValues(form), build.source, build.base)); }, 250); }
  async function submit(form) {
    const kind = form.dataset.form, v = formValues(form);
    if (kind === "settings") {
      const features = Object.fromEntries(Object.keys(data.campaign.featureLabels).map(k => [k, form.elements["f:" + k].checked]));
      const plain = form.elements.plainColours.checked;
      return run(() => api("POST", "/api/creator/settings", { title: v.title, description: v.description, ruleset: v.ruleset, features, visionAtStart: form.elements.visionAtStart.checked, theme: plain ? null : { name: data.campaign.theme && data.campaign.theme.name || v.title, colors: { accent: v.accent, bg: v.bg } } }), "Settings saved."); // a theme keeps its name and its other colours
    }
    if (kind === "materials") {
      const lists = Object.fromEntries(materialsBoxes(materials, matMap).map(g => [g.kind, [...form.querySelectorAll(`input[name="${g.kind}"]:checked:not(:disabled)`)].map(i => i.value)]));
      if (v.newItem && v.newItem.trim()) lists.items = [...(lists.items || []), v.newItem.trim()];
      return run(() => api("POST", "/api/creator/materials", { map: matMap, lists }), "Materials of " + matMap + " saved.");
    }
    if (kind === "creature") { const body = creatureFromForm(v, editing); return run(() => api("POST", "/api/creator/creature", body), body.name + " saved.", () => { editing = null; }); }
    if (kind === "statblock") {
      const r = MonsterBuilder.dataFromForm(v, build.source, build.base); keepForm(form);
      if (!r.data) return say(r.findings.find(f => f.severity === "error").message, true);
      const d = MonsterBuilder.creditFor(r.data, build.base), same = build.editing.toLowerCase() === d.name.toLowerCase();
      return run(() => api("POST", "/api/creator/monsters", { monsters: [{ role: v.role, data: d, description: v.description }], ...(same ? { replace: true } : {}) }), d.name + " saved.", () => { build = null; });
    }
    if (kind === "monsterRead") return found(MonsterFiles.readText(v.text));
    if (kind === "monsterImport") {
      const at = document.activeElement, spot = at && at.form === form && at.dataset.gap && at.closest("[data-gaps]"); if (spot) return fillGaps(form, Number(spot.dataset.gaps), false); // Enter in a box saves that monster's answers
      keepImport(form); const all = bring.result.monsters, picked = all.filter(m => m.data && !m.off), left = all.filter(m => !m.data && MonsterBuilder.openGaps(m).length);
      if (!picked.length) return say("Tick at least one monster.", true);
      return run(() => api("POST", "/api/creator/monsters", { monsters: picked.map(m => ({ role: "monster", data: m.data, ...withNote(m) })), replace: bring.replace }), (picked.length === 1 ? picked[0].name + " added." : picked.length + " monsters added.") + (left.length ? " " + left.length + " still " + (left.length === 1 ? "has" : "have") + " spots to fill in or skip." : ""),
        () => { bring = left.length ? { ...bring, text: "", result: { monsters: left, skipped: [], findings: [] } } : null; });
    }
    if (kind === "goal") return run(() => api("POST", "/api/creator/goal", goalFromForm(v, goal && goal.id)), "Goal saved.", () => { goal = null; });
    if (kind === "house") return run(() => api("POST", "/api/creator/handout", { name: v.name, text: v.text, houseRule: true }), "House rule saved.", () => { house = null; });
    if (kind === "rule") { const f = data.ruleForm.find(x => x.kind === (rule ? rule.kind : v.kind)); return run(() => api("POST", "/api/creator/rule", ruleFromForm(v, f, rule && rule.key)), v.name + " saved.", () => { rule = null; }); }
    if (kind === "handout") return run(() => api("POST", "/api/creator/handout", { name: v.name, text: v.text }), "Handout saved.");
    if (kind === "event") {
      const body = { area: v.area, title: v.title, trigger: v.trigger, readAloud: v.readAloud, play: v.play, victory: v.victory, reward: v.reward };
      if (v.checkLabel.trim()) body.check = { label: v.checkLabel, kind: "check", ability: v.checkAbility, dc: /^\d+$/.test(v.checkDc.trim()) ? Number(v.checkDc) : v.checkDc.trim().toLowerCase() };
      return run(() => api("POST", "/api/creator/event", body), "Event saved.");
    }
    if (kind === "place") {
      const [role, name] = v.creature.split("/"), n = Math.max(1, Math.min(20, num(v.count) || 1));
      return run(() => api("POST", "/api/creator/placed", { add: { role, name, map: v.map, count: n, hidden: !!form.elements.hidden.checked } }), n + " x " + name + " put on the map. Drag them where they belong.");
    }
    if (kind === "encounter") {
      const [role, name] = v.creature.split("/"), c = data.creatures.find(x => x.role === role && x.name === name), n = Math.max(1, Math.min(20, num(v.count) || 1));
      for (const at of spread(n)) await sendTold({ type: "add", name: c.name, kind: role === "npc" ? "npc" : "monster", map: v.map, x: at.x, y: at.y, hidden: !!form.elements.hidden.checked, ...(c.hp ? { hpMax: c.hp } : {}), ...(squares(c.type) > 1 ? { size: squares(c.type) } : {}), url: c.token || "" });
      say(n + " x " + c.name + " put on the map." + (playing() ? "" : " Save to library to keep the encounter.")); render();
    }
  }
  async function click(b) {
    const act = b.dataset.act, d = b.dataset;
    if (act === "close") return close();
    if (act === "play") { b.disabled = true; try { await playNow(); } finally { b.disabled = false; } return; }
    if (act === "enter") { location.href = (away() ? "/" : location.pathname) + (started.session ? "" : "?join=dm"); return; }
    if (act === "toTable") { b.disabled = true; try { const said = await CampaignHost.toTable(tab); if (said) say(said, true); } finally { b.disabled = false; } return; }
    if (act === "shelf" && d.of === "maps") { shelf = { tab: "maps", things: (await asDM(() => mapCall("GET", ""))).things }; return render(); }
    if (act === "shelfAdd" && shelf.tab === "maps") { b.disabled = true; try { await addMap(shelf.things[Number(d.index)]); } finally { b.disabled = false; } return refresh(); }
    if (act === "sendLook") { const at = $("#creatorPanel").scrollTop; sending = await asDM(() => shelfCall("GET", "/api/creator/library")); render(); $("#creatorPanel").scrollTop = at; const first = $("#creatorSend input"); if (first) first.focus({ preventScroll: true }); return; }
    if (act === "sendSame" || act === "sendNew") {
      const keys = [...document.querySelectorAll("#creatorSend input:checked")].map(i => sending.items[Number(i.value)].key); if (!keys.length) return say("Tick at least one thing.", true);
      const made = act === "sendNew"; b.disabled = true; say("Putting " + (keys.length === 1 ? "it" : "them") + " into the library...");
      let out; try { out = await asDM(() => shelfCall("POST", "/api/creator/library", { to: made ? "new" : "same", ...(made ? { title: $("#creatorSendTitle").value.trim() } : {}), keys, seen: sending.seen })); }
      catch (e) { if (e.code === "CHANGED") { sending = null; render(); } throw e; } finally { b.disabled = false; }
      sending = null; render();
      return say((out.sent.length === 1 ? out.sent[0] + " is" : out.sent.length + " things are") + " in " + out.campaign.title + (made ? ", a new campaign in your library." : " in your library.") + (out.left ? " A Create session of it has its own version of " + (out.left === 1 ? "one of them" : out.left + " of them") + ", which comes back when that session is saved." : ""));
    }
    if (act === "shelf") { shelf = { tab: d.of, things: (await shelfCall("GET", "/api/builder?kinds=" + LIBRARY[d.of].join(","))).things }; return render(); }
    if (act === "shelfAdd") { const t = shelf.things[Number(d.index)]; return run(() => shelfCall("POST", "/api/builder/" + t.kind + "/" + t.id + "/add", { game: game.id, operationId: newId() }), t.name + " added." + (playing() && t.kind === "monster" ? " Find it under Characters, Monsters." : "")); }
    if (act === "retry") { note = ""; bad = false; render(); return start(); }
    if (act === "mapMaterials") { tab = "materials"; matMap = d.name; return render(); }
    if (act === "matClear") return run(() => api("POST", "/api/creator/materials", { map: matMap, lists: null }), matMap + " shows everything.");
    if (act === "mapUpload") {
      const f = $("#creatorMapFile").files[0], name = $("#creatorMapName").value.trim() || (f ? f.name.replace(/\.\w+$/, "") : "");
      if (!f) return say("Choose a map picture first.", true);
      if (away()) return run(() => api("POST", "/api/creator/map/picture?name=" + encodeURIComponent(name), f, f.type || "application/octet-stream"), "Map added. Its grid and walls are set up at the table.");
      return run(async () => { const r = await fetch("/api/map-upload", { method: "POST", headers: headers({ "Content-Type": f.type || "application/octet-stream", "X-Map-Name": name }), body: f }); if (!r.ok) throw new Error((await (typeof refusalText==="function"?refusalText:x=>x.text())(r)) || "The map could not be uploaded."); }, "Map uploaded. Open it in the Map Builder to set it up.");
    }
    if (act === "mapBuilder") { close(); if (typeof DmModes === "object") { if (playing()) DmModes.change(true); else DmModes.set("build", "click"); } // asked for here, the building tools show in a game being played until the DM goes back to playing
      if (typeof jumpTo === "function") jumpTo(d.url); const t = document.querySelector('button[data-tab="map"]'); if (t) t.click(); return; }
    if (act === "placedRemove") return run(() => api("POST", "/api/creator/placed", { remove: { index: Number(d.index), name: d.name } }), d.name + " taken off the map.");
    if (act === "mapDelete" && away()) { if (!confirm("Remove the map " + d.name + " from this campaign?")) return; return run(() => api("POST", "/api/creator/map/remove", { url: d.url }), "Map removed."); }
    if (act === "mapDelete") { if (!confirm("Remove the map " + d.name + "? Tokens on it go with it.")) return; return run(async () => { const r = await fetch("/api/map-manage", { method: "POST", headers: headers({ "Content-Type": "application/json" }), body: JSON.stringify({ type: "delete", url: d.url }) }); if (!r.ok) throw new Error((await (typeof refusalText==="function"?refusalText:x=>x.text())(r)) || "The map could not be removed."); }, "Map removed."); }
    if (act === "creatureEdit") {
      const c = data.creatures.find(c => c.role === d.role && c.name === d.name) || null;
      if (c && c.statBlock) { editing = null; build = MonsterBuilder.openWith(c.statBlock, { role: c.role, description: c.description, editing: c.name }); } else editing = c;
      return render();
    }
    if (act === "mbNew") { build = MonsterBuilder.openWith(MonsterBuilder.blank()); note = ""; render(); if (!srd) { srd = await (await fetch("/srd/monsters.json")).json(); if (build) { const f = $('#creatorPanel form[data-form="statblock"]'); if (f) keepForm(f); render(); } } return; }
    if (act === "monsterBring") { bring = { text: "", result: null, replace: false }; note = ""; return render(); }
    if (act === "monsterSheet") return MonsterFiles.sheet().then(t => { saveFile(new Blob([t], { type: "text/plain" }), "monster-sheet.txt"); say("The sheet is saved as monster-sheet.txt. Fill it in, save it as text or a PDF, and choose it here."); }).catch(x => say(x.message, true));
    if (act === "mbClose") { build = bring = null; note = ""; return render(); }
    if (act === "monsterFill" || act === "monsterSkip") return fillGaps(b.form, Number(d.index), act === "monsterSkip");
    if (act === "monsterOpen") { const m = bring.result.monsters[Number(d.index)]; build = MonsterBuilder.openWith(m.data, withNote(m)); bring = null; return render(); }
    if (act === "mbSrd") {
      const want = $("#mbSrd").value.trim().toLowerCase(), m = want && (srd || []).find(x => x.name.toLowerCase() === want); if (!m) return say("Choose a monster from the list.", true);
      build = MonsterBuilder.openWith({ ...MonsterStatblock.check(m).data, source: { ...MonsterBuilder.SRD } }, { role: build.role }); say(m.name + " filled in. Change what you like, then add it."); return render();
    }
    if (act === "mbAdd" || act === "mbRemove") {
      keepForm(b.form); const rows = build.rows[d.section];
      if (act === "mbRemove") rows.splice(Number(d.index), 1); else rows.push(d.section === "actions" ? MonsterBuilder.blank().actions[0] : { name: "", text: "" });
      render(); const added = act === "mbAdd" && $(`#creatorPanel [name="${d.section}:${rows.length - 1}:name"]`); if (added) added.focus(); return;
    }
    if (act === "monsterExport") {
      // a full monster as its stat block; any other with a profile (quick, or growing with the party's level) as that profile, read from the campaign
      const source = u => fetch(typeof ContentKey === "object" ? ContentKey.src(u) : u), profileOf = async c => { try { const r = await source("/content/content/monster-profiles/" + encodeURIComponent(c.name) + ".json"); return r.ok ? MonsterStatblock.check(MonsterStatblock.leveled(await r.json())).data : null; } catch (e) { return null; } };
      const list = (await Promise.all(data.creatures.map(c => c.statBlock || (c.profile ? profileOf(c) : null)))).filter(Boolean), left = data.creatures.length - list.length;
      if (!list.length) return say("No creature here has statistics to export.", true);
      saveFile(new Blob([JSON.stringify(MonsterStatblock.pack(list, { id: data.campaign.id }), null, 2) + "\n"], { type: "application/json" }), data.campaign.id + "-monsters.json");
      return say("Exported " + list.length + " monster(s)." + (left ? " " + left + " creature(s) have no attacks or powers, or a profile that could not be read, and are not in the file." : "") + " Pictures and your notes stay in the campaign.");
    }
    if (act === "creatureNew") { editing = null; return render(); }
    if (act === "creatureDelete") { if (!confirm("Remove " + d.name + "?")) return; return run(() => api("POST", "/api/creator/creature/remove", { role: d.role, name: d.name }), d.name + " removed."); }
    if (act === "goalEdit") { goal = data.goals.find(g => g.id === d.id) || null; return render(); }
    if (act === "goalNew") { goal = null; return render(); }
    if (act === "goalDelete") return run(() => api("POST", "/api/creator/event/remove", { area: d.area, id: d.id }), "Goal removed.", () => { goal = null; });
    if (act === "houseEdit") { house = data.handouts.find(h => h.houseRule && h.name === d.name) || null; return render(); }
    if (act === "houseNew") { house = null; return render(); }
    if (act === "ruleEdit") { rule = data.rules.entries.find(r => r.key === d.key) || null; return render(); }
    if (act === "ruleNew") { rule = null; return render(); }
    if (act === "ruleDelete") { if (!confirm("Remove " + d.name + "?")) return; return run(() => api("POST", "/api/creator/rule/remove", { key: d.key }), d.name + " removed.", () => { rule = null; }); }
    if (act === "handoutDelete") return run(() => api("POST", "/api/creator/handout/remove", { name: d.name }), "Removed.", () => { house = null; });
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
      saveFile(await r.blob(), data.campaign.id + ".zip");
      return say("Exported " + data.campaign.id + ".zip (the saved version).");
    }
  }
  async function upload(inputEl) { // a token picture chosen for one creature
    const f = inputEl.files[0]; if (!f) return;
    return run(() => api("POST", "/api/creator/picture?kind=" + inputEl.dataset.role + "&name=" + encodeURIComponent(inputEl.dataset.name), f, f.type), "Picture saved for " + inputEl.dataset.name + ".");
  }
  const start = () => refresh().catch(e => { say(e.message, true); if (!data) render(); });
  // the Creator opens where it was left, so that the way goes on after the Map Builder
  function open(to, map) { if (typeof to === "string" && RENDER[to]) tab = to; shelf = sending = null; matMap = map || matMap; report = editing = goal = house = rule = build = bring = null; note = ""; bad = false; $("#creatorPanel").hidden = false; render(); return start(); }
  function close() { if (!started) { $("#creatorPanel").hidden = true; if (away()) CampaignHost.closed(); } } // the game this page was in is not open any more
  // This screen has joined a game. The dashboard leaves word when it opens a Create session (dashboard.js: entered).
  function arrived(g) {
    const part = sessionStorage.getItem("dvtt-creator"); sessionStorage.removeItem("dvtt-creator");
    if (!part || !g || g.mode !== "authoring" || !isDM()) return;
    if (part !== "next") return open(part);
    tab = "campaign"; open().then(() => { if (data && tab === "campaign" && !unsaved) go(CampaignFlow.nextStep(facts())); });
  }
  // Another step or part. What is typed in a form and not saved would be lost, so that is said once.
  function go(to) {
    if (unsaved && leaving !== to) { leaving = to; return say("You typed something that is not kept yet. Press \u201c" + unsaved + "\u201d to keep it, or choose the step again to leave it.", true); }
    tab = to; sending = null; note = ""; bad = false; render(); $("#creatorPanel").scrollTop = 0;
  }
  function wire() {
    const p = $("#creatorPanel");
    p.addEventListener("click", e => {
      const t = e.target.closest("[data-tab-to]"); if (t) return go(t.dataset.tabTo);
      const b = e.target.closest("button[data-act]"); if (b) click(b).catch(x => say(x.message, true));
    });
    p.addEventListener("change", e => { if (e.target.matches('select[data-change="boardMap"]')) { boardMap = e.target.value; return render(); }
      if (e.target.matches('input[data-act="tokenFile"]')) upload(e.target).catch(x => say(x.message, true));
      else if (e.target.matches('input[data-act="monsterFile"]')) { const f = e.target.files[0]; if (f) { say("Reading " + f.name + "..."); found(MonsterFiles.read(f, { progress: t => say(t) })); } }
      else if (e.target.matches('select[data-act="mbKind"]')) { const at = e.target.name; keepForm(e.target.form); render(); const again = $(`#creatorPanel [name="${at}"]`); if (again) again.focus(); }
      else if (e.target.matches('select[data-act="matMap"]')) { matMap = e.target.value; render(); }
      else if (e.target.matches('select[data-act="ruleKind"]')) { // the fields of another kind; what is typed already stays
      const v = formValues(e.target.form); ruleKind = e.target.value; render(); const f = document.querySelector('#creatorPanel form[data-form="rule"]'); f.elements.name.value = v.name; f.elements.text.value = v.text; f.elements.dmOnly.checked = v.dmOnly === "on"; } });
    p.addEventListener("input", e => { const f = e.target.form;
      if (f && f.dataset.form && !["matMap", "ruleKind"].includes(e.target.dataset.act)) { const b = f.querySelector("button:not([type=button])"); unsaved = b ? b.textContent.trim() : "Save"; leaving = ""; } if (f && f.dataset.form === "statblock") preview(f); });
    p.addEventListener("submit", e => { e.preventDefault(); submit(e.target).catch(x => say(x.message, true)); });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && !p.hidden) close(); });
    $("#openCreator").addEventListener("click", () => open());
    $("#mapMaterials").addEventListener("click", () => { const m = (catalog.maps || []).find(x => x.url === viewMap()); open("materials", m && m.name); });
    document.addEventListener("library-saved", e => { if (!p.hidden) say(e.detail.text, !e.detail.ok); }); // Save to library (app.js) is done, or was refused
  }
  wire();
  return { ...pure, open, close, arrived };
});
