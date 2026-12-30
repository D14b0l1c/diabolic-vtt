// Diabolic VTT - 2014 5E character sheets
const ABILS = [["str", "Strength"], ["dex", "Dexterity"], ["con", "Constitution"], ["int", "Intelligence"], ["wis", "Wisdom"], ["cha", "Charisma"]];
const SKILLS = [["Acrobatics", "dex"], ["Animal Handling", "wis"], ["Arcana", "int"], ["Athletics", "str"], ["Deception", "cha"],
  ["History", "int"], ["Insight", "wis"], ["Intimidation", "cha"], ["Investigation", "int"], ["Medicine", "wis"], ["Nature", "int"],
  ["Perception", "wis"], ["Performance", "cha"], ["Persuasion", "cha"], ["Religion", "int"], ["Sleight of Hand", "dex"],
  ["Stealth", "dex"], ["Survival", "wis"]];
const mod = s => Math.floor((s - 10) / 2);
const prof = s => 2 + Math.floor((s.level - 1) / 4);
const sg = n => (n >= 0 ? "+" : "") + n;
const newId = () => "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const canEdit = s => true; // honor system: everyone can open and edit every sheet
let cur = null, saveTimer = null, adv = "";
// What this screen changed on the open sheet, as patch paths (client/sheet-sync.js): dirty is waiting to be sent, inflight has
// been sent and not answered yet. Only these fields are sent, and only these keep this screen's value when an update arrives.
const dirty = new Set(), inflight = new Map();

// ---------- sidebar list ----------
// The DM's Room select sends one hero to another room. The server may refuse in words: an error answer (shown by sendTold), or
// an answer that says why nothing happened, such as a lair's exit seal ("You must defeat the monsters before you can leave").
// Either way the DM is told, as a pop-up and in their own log, and the select goes back to the room the hero is really in.
async function sendHeroToRoom(id, url, select) {
  let r = null, told = "";
  if (typeof mayMeet === "function" && !mayMeet(url, [id])) { const now = (state.sheets || []).find(x => x.id === id); select.value = (now && now.room) || state.map; return; }
  try { r = await sendTold({ type: "room", id, url }); } catch { told = "The hero could not be moved. Check the connection and try again."; }
  if (r && r.ok && r.status === 200) {
    try { const result = await r.json(); if (result && typeof result.message === "string") told = result.message; } catch {}
  }
  if (told) { if (typeof toast === "function") toast(told, "bad"); alertLog(told); }
  if (!r || !r.ok || told) { const now = (state.sheets || []).find(x => x.id === id); select.value = (now && now.room) || state.map; }
}
function renderSheets() {
  const list = $("#charList"), sheets = state.sheets || [], party = SheetRoles.heroes(sheets), groups = SheetRoles.groups(sheets);
  list.innerHTML = sheets.length ? "" : `<span class="hint">No characters yet. Click + New.</span>`;
  // The DM's list comes in groups: the heroes (each with its companions under it), then the NPCs, then the monsters built by hand.
  // Only a hero has a room of its own; an NPC or monster is put on whichever map the DM is viewing.
  const head = role => { const h = document.createElement("h4"); h.className = "char-group"; h.textContent = SheetRoles.LABELS[role]; list.appendChild(h); };
  const row = (s, of) => {
    const hero = SheetRoles.isHero(s), away = hero && typeof awayHeroes !== "undefined" && awayHeroes.includes(s.id); // away: its player left or was kicked
    const d = document.createElement("div"); d.className = "char" + (of ? " comp" : "") + (away ? " away" : "");
    d.dataset.kind = SheetRoles.role(s); // the DM's Players / NPCs / Monsters buttons (character-filter.js); a companion is an NPC
    const pct = Math.max(0, Math.min(100, 100 * s.hp / s.hpMax));
    d.innerHTML = `<b></b> <small></small><div class="bar"><i></i></div>
      <div class="roomrow">${hero ? `Room <select>${catalog.maps.map(m => `<option value="${esc(m.url)}">${esc(m.title || m.name)}</option>`).join("")}</select>
      <button class="mini go" title="Show me the room this hero is in">Go to room</button>${away ? `<button class="mini place" title="Put this hero back on the map, beside the others">Bring back</button>` : `<button class="mini place" title="Put this hero's token in the middle of their room">Place token</button><button class="mini kick" title="The hero steps out of the game. Its sheet is kept, and it comes back when its player joins again. Works after the player has left, too.">Kick player</button>`}`
      : `<span class="role-note"></span><button class="mini place" title="Put this character's token on the map you are viewing${SheetRoles.tokenFor(s).hidden ? " (hidden from the players)" : ""}">Place token here</button>`}<button class="mini danger del">Delete</button></div>`;
    d.querySelector("b").textContent = s.name + (away ? " (away)" : "");
    d.querySelector(".bar i").style.width = pct + "%";
    d.querySelector("small").textContent = `${s.cls || "?"}${s.classes ? "" : " " + s.level} · HP ${s.hp}/${s.hpMax} · AC ${s.ac} · Passive Perception ${10 + (storedBonus(s, "skill", "Perception") ?? mod((s.abil || {}).wis ?? 10) + ((s.skills || {}).Perception || 0) * prof(s))}`;
    if (hero) {
      const rs = d.querySelector("select"); rs.value = s.room || state.map;
      rs.onclick = e => e.stopPropagation();
      rs.onchange = e => sendHeroToRoom(s.id, e.target.value, rs);
      d.querySelector(".go").onclick = e => { e.stopPropagation(); jumpTo(s.room || state.map); };
      d.querySelector(".place").onclick = e => { e.stopPropagation(); send({ type: "place", id: s.id }); dmView = s.room; renderMap(true); };
      const kick = d.querySelector(".kick");
      if (kick) kick.onclick = e => { e.stopPropagation(); if (confirm(`Kick ${s.name}'s player? ${s.name} steps out of the game. The hero is kept, and comes back when its player joins again.`)) send({ type: "kick", name: "", hero: s.id }); };
    } else {
      d.querySelector(".role-note").textContent = of ? `Companion of ${of.name}` : SheetRoles.role(s) === "monster" ? "Monster: placed hidden" : "NPC";
      d.querySelector(".place").onclick = e => { e.stopPropagation(); placeBuilt(s); };
    }
    d.querySelector(".del").onclick = e => { e.stopPropagation(); if (confirm(`Delete ${s.name}? Their sheet and token are removed and can't be restored.`)) send({ type: "sheetDelete", id: s.id }); };
    d.onclick = () => openSheet(s.id);
    list.appendChild(d);
  };
  if (groups.heroes.length) head("hero");
  for (const h of groups.heroes) { row(h.sheet); for (const c of h.companions) row(c, h.sheet); }
  if (groups.npcs.length) head("npc");
  for (const s of groups.npcs) row(s);
  if (groups.monsters.length) head("monster");
  for (const s of groups.monsters) row(s);
  if (typeof CharacterFilter === "object" && CharacterFilter) CharacterFilter.refresh();
  // players: character dropdown (same idea as the DM's monster dropdown). Heroes only: NPCs and monsters are not offered to play.
  const pick = $("#charPick");
  pick.innerHTML = `<option value="">${party.length ? "Pick a character to open its sheet..." : "No characters yet. Click + New."}</option>` +
    party.map(s => `<option value="${esc(s.id)}">${esc(s.name)} (${esc(s.cls || "?")}${s.classes ? "" : " " + s.level}) HP ${s.hp}/${s.hpMax}</option>`).join("");
  pick.value = cur ? cur.id : "";
  const pa = $("#playAs"), p = playing();
  pa.innerHTML = `<option value="">Who are you playing?</option>` + party.map(s => `<option value="${esc(s.id)}">${esc(s.name)}${s.classes ? " (" + esc(s.cls) + ")" : ""}</option>`).join("");
  pa.value = p ? p.id : "";
  // DM: campaign scaling numbers
  if (party.length) {
    const L = SheetRoles.partyLevel(sheets), H = Math.ceil(L / 2), T = L <= 4 ? 1 : L <= 10 ? 2 : 3;
    $("#partyInfo").textContent = `Party level L = ${L} · H = ${H} · Tier T${T}`;
  } else $("#partyInfo").textContent = "No heroes yet";
  if ($("#milestoneAuto")) $("#milestoneAuto").checked = !!(state.milestones && state.milestones.auto);
  // keep an open sheet in step with others' edits: drawn again when nobody is working in it, otherwise brought up to date
  // field by field, leaving the field with the cursor in it (and what is still on its way to the server) alone
  if (cur) {
    const srv = sheets.find(s => s.id === cur.id);
    if (!srv || srv.limited) return closeSheet();
    if (!dirty.size && !inflight.size && !$("#sheet").contains(document.activeElement)) showSheet(srv); else refreshOpen(srv);
  }
}
// The data-k of the field the cursor is in, when that is a field of the open sheet's form.
function focusedField() {
  const a = document.activeElement;
  return a && a.dataset && a.dataset.k && $("#sheetBody").contains(a) ? a : null;
}
// An update for the sheet that is open while somebody is working in it. Their own unsent or unconfirmed changes and the field
// they are typing in keep what this screen has; everything else takes the server's value, on the sheet and in the form.
function refreshOpen(srv) {
  if (!cur || !srv || srv.id !== cur.id) return;
  if (typeof OwnContent === "object") OwnContent.refresh(srv); // its token's own conditions
  const a = focusedField(), before = SheetSync.structKey(cur);
  cur = SheetSync.mergeOpen(cur, srv, [...dirty, ...inflight.keys(), ...(a ? [SheetSync.pathOf(a.dataset.k, cur)] : [])]);
  if (!formIsCur()) return;
  if (SheetSync.structKey(cur) !== before) return redrawKeepingFocus(); // rows or read-only parts changed: draw the form again
  const body = $("#sheetBody"), fields = [...body.querySelectorAll("[data-k]")];
  const values = new Map(SheetSync.fieldValues(whole(cur), fields.map(e => e.dataset.k), a ? [a.dataset.k] : []).map(f => [f.k, f.value]));
  for (const el of fields) {
    if (el === a || !values.has(el.dataset.k)) continue;
    const v = values.get(el.dataset.k);
    if (el.type === "checkbox") el.checked = !!v; else if (el.value !== String(v ?? "")) el.value = v ?? "";
  }
  body.querySelectorAll("[data-skill]").forEach(el => { el.textContent = ["○", "●", "◆"][cur.skills[el.dataset.skill] || 0]; });
  if ((cur.build || cur.casting) && typeof Builder !== "undefined") Builder.refreshCounters(cur);
  computed();
}
// Draw the form again without losing the place: the field with the cursor keeps its text, its cursor and the focus, and the
// amount typed next to Damage and Heal stays.
function redrawKeepingFocus() {
  const body = $("#sheetBody"), a = document.activeElement, inForm = a && body.contains(a);
  const sel = inForm && a.dataset && a.dataset.k ? `[data-k="${a.dataset.k}"]` : inForm && a.id ? "#" + a.id : "";
  const text = sel && a.type !== "checkbox" ? a.value : null, amount = ($("#hpAmt") || {}).value;
  let range = null; try { range = sel ? [a.selectionStart, a.selectionEnd] : null; } catch {}
  drawSheet();
  if (amount && $("#hpAmt")) $("#hpAmt").value = amount;
  const again = sel && body.querySelector(sel);
  if (!again || again.disabled) return;
  if (text !== null) again.value = text;
  again.focus();
  try { if (range && range[0] != null) again.setSelectionRange(range[0], range[1]); } catch {}
}
// after a pause in the work on the open sheet: show whatever the server has by now
function syncOpen() {
  const srv = cur && (state.sheets || []).find(s => s.id === cur.id);
  if (srv) refreshOpen(srv);
}
$("#newChar").onclick = () => {
  const s = { id: newId(), name: me.role === "dm" ? "New character" : me.name, level: 1, hp: 10, hpMax: 10, ac: 10, speed: 30,
    abil: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, saves: {}, skills: {}, attacks: [], death: { s: 0, f: 0 } };
  (state.sheets = state.sheets || []).push({ ...s, owner: me.name });
  sendTold({ type: "sheet", sheet: s }).then(r => { // refused (the game is full): the sheet was never made, so it leaves this screen's list too
    if (r.ok) { if (!isDM()) switchHero(s.id); return; } // a sheet a player makes is the hero of that screen
    state.sheets = (state.sheets || []).filter(x => x.id !== s.id);
    if (cur && cur.id === s.id) { dirty.clear(); closeSheet(); }
    if (typeof renderSheets === "function") renderSheets();
  });
  openSheet(s.id);
};
$("#milestoneAuto").onchange = e => sendTold({ type: "campaign", milestoneAuto: e.target.checked });
// the DM's two rests for the whole party: at once, or as a question on each player's screen
$("#restAll").onclick = () => { if (confirm("Give every hero a long rest now? Full health, and spells and powers come back.")) sendTold({ type: "sheetRest", id: "party", party: "rest" }).then(saidBack); };
$("#restOffer").onclick = () => sendTold({ type: "sheetRest", id: "party", party: "offer" }).then(saidBack);
$("#levelUp").onclick = () => { if (confirm("Give every hero one more level? This cannot be undone with one click.")) sendTold({ type: "levelUp" }); };
// The DM puts an NPC or monster sheet on the map being viewed with the ordinary token "add", linked to the sheet so the health
// bar works as it does for a hero. One token per sheet: an earlier one is taken off first. An NPC is placed visible (a companion
// next to its hero when that hero is on this map); a monster is placed hidden, as the monster panel places campaign monsters.
async function placeBuilt(s) {
  if (!isDM() || SheetRoles.isHero(s)) return;
  const old = state.tokens.find(t => t.sheetId === s.id), tok = SheetRoles.tokenFor(s);
  const hero = SheetRoles.companionHero(s, state.sheets), ht = hero && state.tokens.find(t => t.sheetId === hero.id && t.map === viewMap());
  if (old) await send({ type: "remove", id: old.id });
  sendTold({ type: "add", map: viewMap(), url: s.token || "", name: s.name, kind: tok.kind, sheetId: s.id, hidden: tok.hidden,
    x: ht ? Math.min(ht.x + 1 / cols(), 1) : 0.5, y: ht ? ht.y : 0.5 });
}
// DM only, on the sheet: who it is for. Changing it never touches the campaign's own monsters.
function assignControls(s) {
  const r = SheetRoles.role(s), sheets = state.sheets || [];
  const names = [...new Set([...(s.owner ? [s.owner] : []), ...SheetRoles.players(users, sheets)])];
  return `<label>Assigned as <select id="shRole">${[["hero", "A player's hero"], ["npc", "NPC (run by the DM)"], ["monster", "Monster (run by the DM)"]].map(([v, n]) => `<option value="${v}" ${v === r ? "selected" : ""}>${n}</option>`).join("")}</select></label>` +
    (r === "hero" ? `<label>Player <select id="shOwner">${names.map(n => `<option value="${esc(n)}" ${n === s.owner ? "selected" : ""}>${esc(n)}</option>`).join("")}<option value="&lt;other&gt;">Another player...</option></select></label>` : "") +
    (r === "npc" ? `<label>Companion of <select id="shComp"><option value="">Nobody (a plain NPC)</option>${SheetRoles.heroes(sheets).map(h => `<option value="${esc(h.id)}" ${h.id === s.companionOf ? "selected" : ""}>${esc(h.name)}</option>`).join("")}</select></label>` : "");
}
// for everyone: a companion's sheet links to its hero, and a hero's sheet to its companions
function companionLinks(s) {
  const sheets = state.sheets || [], hero = SheetRoles.companionHero(s, sheets), comps = SheetRoles.companions(s, sheets);
  const open = x => `<button type="button" class="mini" data-open="${esc(x.id)}">${esc(x.name)}</button>`;
  return hero ? `<div>Companion of ${open(hero)}</div>` : comps.length ? `<div>${comps.length > 1 ? "Companions" : "Companion"}: ${comps.map(open).join(" ")}</div>` : "";
}

// ---------- the sheet ----------
// A sheet from an older save may lack a part every sheet now has (the death saves, for one): fill those in before using it.
function whole(s) {
  const part = v => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
  s.abil = part(s.abil); s.saves = part(s.saves); s.skills = part(s.skills);
  for (const [k] of ABILS) if (!Number.isFinite(s.abil[k])) s.abil[k] = 10;
  if (!Array.isArray(s.attacks)) s.attacks = [];
  const d = part(s.death); s.death = { s: Number(d.s) || 0, f: Number(d.f) || 0 };
  return s;
}
// Put one sheet in the overlay. The form on screen always belongs to the open sheet: the old form is emptied before the new one
// is drawn, and if the sheet cannot be drawn the overlay closes instead of showing the sheet that was open before.
function showSheet(s) {
  const body = $("#sheetBody");
  if (!cur || cur.id !== s.id) inflight.clear(); // what is still on its way belongs to the sheet that was open
  cur = structuredClone(s); body.innerHTML = ""; delete body.dataset.sheet;
  try { drawSheet(); $("#sheet").hidden = false; return true; }
  catch (e) {
    console.error(e);
    clearTimeout(saveTimer); saveTimer = null; dirty.clear(); cur = null; body.innerHTML = ""; delete body.dataset.sheet;
    $("#sheet").hidden = true; $("#charPick").value = "";
    toast("That sheet could not be opened.", "bad");
    return false;
  }
}
// the form on screen is the open sheet's own: anything typed or clicked in any other form is ignored, never saved
const formIsCur = () => !!cur && $("#sheetBody").dataset.sheet === cur.id;
function openSheet(id) {
  const s = (state.sheets || []).find(x => x.id === id); if (!s || s.limited) return; // limited: the DM's NPC or monster, sent to players only as far as its token shows
  flush(); // edits still waiting to be saved belong to the sheet that was open: send them before changing sheets
  if (!showSheet(s) || isDM()) return;
  // a player's sheet is in the side panel (app.js sideSheet): bring the panel to it
  if (typeof showTab === "function") showTab("party");
  if (typeof drawer === "function" && typeof phone === "function" && phone()) drawer(true);
  if (typeof renderTokCard === "function") renderTokCard();
}
// A player's sheet sits in the side panel, one column wide. "Full page" lays the same sheet over the whole screen, where the
// three columns of the page fit; closing the sheet goes back to the panel.
function sheetWide(on) {
  if (typeof document.body !== "object" || !document.body || !document.body.classList) return;
  document.body.classList.toggle("sheet-wide", !!on);
  // the pop-up of a roll lives on the map, under the full-page sheet: while the sheet covers the page it is shown over it
  const pop = typeof document.getElementById === "function" ? document.getElementById("toast") : null;
  if (!pop || !pop.parentNode || typeof document.body.appendChild !== "function") return;
  if (on && pop.parentNode !== document.body) { sheetWide.home = { parent: pop.parentNode, next: pop.nextSibling }; document.body.appendChild(pop); }
  else if (!on && sheetWide.home && pop.parentNode === document.body) { sheetWide.home.parent.insertBefore(pop, sheetWide.home.next); sheetWide.home = null; }
}
function closeSheet() { flush(); cur = null; $("#sheet").hidden = true; sheetWide(false); $("#charPick").value = ""; if (typeof renderTokCard === "function" && !isDM()) renderTokCard(); }
$("#charPick").onchange = e => { if (e.target.value) openSheet(e.target.value); };
$("#playAs").onchange = e => switchHero(e.target.value); // the same switch as the hero chooser: everything is redrawn for that hero

// The open sheet, in the standard sheet layout (client/standard-sheet.js draws it; the guided builder shows the same drawing
// on its last step). This screen adds what belongs to a game: the roll setting and token buttons, the DM's "assigned as",
// companions, the hero's found items, and the page last looked at.
let castPage = ""; // the hand-filled sheet whose Spells page was asked for with "This hero casts spells"
function sheetPages(s) {
  const extra = castPage === s.id || (typeof Builder !== "undefined" && Builder.canCast && Builder.canCast(s));
  return StandardSheet.pages(s, extra);
}
function drawSheet() {
  const s = whole(cur), edit = canEdit(s), pages = sheetPages(s), sec = sheetSection(s, pages), player = !isDM();
  const wide = player && typeof document.body === "object" && document.body && document.body.classList.contains("sheet-wide");
  const printable = ($("#printableSheet") || {}).href; // the paper sheet this layout follows: a plain link, written in index.html
  const tools = `<div class="sh-tools">
      <button id="delSheet" class="danger edit sh-del" title="Remove this character from the game for good">Delete</button>
      <select id="adv" aria-label="How the next roll is made"><option value="">Normal</option><option value="adv">Advantage</option><option value="dis">Disadvantage</option></select>
      <label class="btn edit" title="Pick a picture and turn it into a round token">Make token<input type="file" id="sheetToken" accept="image/*" hidden></label>
      ${SheetRoles.isHero(s) || isDM() ? `<button id="placeTok">Place token</button>` : ""}
      ${player ? `<button type="button" id="sheetWide" aria-pressed="${wide}" title="Show the whole page, three columns wide">${wide ? "Back to the side panel" : "Full page"}</button>` : ""}
      ${printable ? `<a class="btn" id="sheetPrint" href="${esc(printable)}" target="_blank" rel="noopener noreferrer" title="A printable, fillable copy of the standard sheet, from its publisher. Opens in a new tab.">Printable sheet</a>` : ""}
      <button id="closeSheet" type="button" aria-label="Close the sheet" title="Close">✕</button>
    </div>`;
  $("#sheetBody").innerHTML = StandardSheet.html(s, { esc, page: sec, pageList: pages, prof: prof(s), bonus: k => bonus(k, s), slots: {
    tools, assign: isDM() ? assignControls(s) : "", links: companionLinks(s) + (typeof OwnContent === "object" ? OwnContent.sheet(s) : ""), player: s.owner || "",
    items: player && typeof Given === "object" && Given.itemsHtml && SheetRoles.isHero(s) ? `<section id="sheetItems" data-hero="${esc(s.id)}">${Given.itemsHtml(s.id)}</section>` : "",
    picture: typeof heroPic === "function" ? heroPic(s, "ss-pic") : "",
    attack: (a, i, f) => (a.save || (typeof HeroCues !== "undefined" && HeroCues.attackInfo(a).sure) ? saveRow(a, i, f, s) : null),
  } });
  $("#sheetBody").dataset.sheet = s.id;
  if (sec) SheetSections.show($("#sheetBody"), sec);
  $("#adv").value = adv;
  if (!edit) $("#sheetBody").querySelectorAll("input, select:not(#adv), textarea, .edit, .edit-row button").forEach(e => { e.disabled = true; e.classList.add("ro"); });
  if (edit && typeof Builder !== "undefined") Builder.decorateSheet(s); // the guided builder's button; on a built sheet also its counters
  if (edit && typeof LevelUpView === "object") LevelUpView.decorateSheet(s); // a hero's "Add from the rulebooks", and "Level up!" when it is due
  computed();
}

// The section of the sheet that shows (client/sheet-sections.js): the one last chosen for this sheet. null: no sections.
const sheetSection = (s, pages) => { const sec = typeof SheetSections === "object" ? SheetSections.pick(typeof localStorage === "object" ? localStorage : null, s.id) : null;
  return sec && pages && !pages.some(p => p[0] === sec) ? pages[0][0] : sec; };

// An attack row with a saving throw (a cantrip like Sacred Flame on a sheet made with the guided builder): there is no attack
// roll, so the row says who rolls what and has the damage button alone.
function saveRow(a, i, f, s) {
  const info = HeroCues.attackInfo(a, s && !s.build ? s.level : undefined);
  return `<div class="atk save">${f(`attacks.${i}.name`, a.name, "text", 'placeholder="Sacred Flame"')}
    <span class="atk-save" title="${info.sure ? "No attack roll: it always hits" : "No attack roll: the target rolls this saving throw"}">${info.sure ? "always hits" : info.save ? "target rolls a " + esc(HeroCues.saveText(info.save)) : ""}</span>
    ${f(`attacks.${i}.dmg`, a.dmg, "text", 'placeholder="1d8 radiant"')}
    <button class="r" data-roll="dmg:${i}"${info.leveled ? ` title="At this hero's level it rolls ${esc(info.expr)}"` : ""}>Dmg${info.leveled ? " " + esc(info.expr) : ""}</button><button class="mini edit" data-del="${i}">✕</button></div>`;
}
// The derived bonus the server stored with a sheet made with the guided builder (client/hero-cues.js); null on any other sheet.
const storedBonus = (s, kind, arg) => (s.build && typeof HeroCues !== "undefined" ? HeroCues.derivedBonus(s, kind, arg) : null);
// value of anything rollable
function bonus(key, s = cur) {
  const p = prof(s), [kind, arg] = key.split(":");
  // a built sheet: the derived bonus. Worked out in the page once the builder's lists are loaded, so a number typed a moment
  // ago already counts; until then the one stored with the sheet.
  const built = (s.build && typeof Builder !== "undefined" ? Builder.bonus(s, kind, arg) : null) ?? storedBonus(s, kind, arg);
  if (built != null) return built;
  if (kind === "abil") return mod(s.abil[arg]);
  if (kind === "save") return mod(s.abil[arg]) + (s.saves[arg] ? p : 0);
  if (kind === "skill") { const a = SKILLS.find(x => x[0] === arg)[1]; return mod(s.abil[a]) + (s.skills[arg] || 0) * p; }
  if (kind === "init") return typeof HeroCues !== "undefined" ? HeroCues.initMod(s) : mod(s.abil.dex); // feats and class features of a hand-filled sheet count
  if (kind === "spell") return s.spellAbil ? p + mod(s.abil[s.spellAbil]) : 0;
  if (kind === "atk") return s.attacks[arg].hit;
  return 0;
}
// The roll one of the sheet's buttons posts for sheet s: { type: "roll", expr, adv, label }. { error, bad }: there is no roll,
// and why. null: nothing to roll (an attack row without damage dice). The sheet and the quick actions on a hero's token card
// (token-quick-actions.js) both post what this returns, so a roll reads the same in the chat from either place.
// The target of an attack: the token selected on the map, when it is not one of this sheet's own. The server applies its
// conditions (restrained, prone, invisible...) to the attack roll.
function attackTarget(s) {
  const id = typeof sel === "undefined" ? null : sel, t = id && (state.tokens || []).find(k => k.id === id);
  return t && t.sheetId !== s.id ? t.id : null;
}
// The row a roll button would heal with ("dmg:2" or "atk:2" of a row that heals), or null: such a row is never rolled as dice
// alone, it asks who to heal (client/heal-ask.js).
function healKey(s, key) {
  const [kind, arg] = String(key).split(":");
  return (kind === "dmg" || kind === "atk") && typeof HealAsk === "object" && s && HealAsk.heals((s.attacks || [])[arg]) ? Number(arg) : null;
}
function sheetRoll(s, key, advantage = "") {
  const [kind, arg] = key.split(":");
  const info = kind === "dmg" || kind === "atk" ? HeroCues.attackInfo(s.attacks[arg], s.build ? undefined : s.level) : null; // the row's dice, and its saving throw if it has one
  const names = { abil: n => ABILS.find(a => a[0] === n)[1] + " check", save: n => ABILS.find(a => a[0] === n)[1] + " save",
    skill: n => n, init: () => "Initiative", spell: () => "Spell attack", atk: i => (s.attacks[i].name || "Attack") + " to hit",
    dmg: i => (s.attacks[i].name || "Attack").replace(/\s*\(heals?\b[^)]*\)\s*$/i, "") + (StandardSheet.rowKind(s.attacks[i]) === "heal" ? " healing" : " damage") + (info.save ? ` (${info.type ? info.type + "; " : ""}${HeroCues.saveText(info.save)})` : ""), death: () => "Death save" };
  if (kind === "spell" && !s.spellAbil) return { error: "No spell attack: no spellcasting ability is chosen on this sheet." };
  if (kind === "atk" && info.sure) return { error: "No attack roll: it always hits. Roll the damage." };
  if (kind === "atk" && StandardSheet.rowKind(s.attacks[arg])) return { error: StandardSheet.rowKind(s.attacks[arg]) === "heal" ? "No attack roll: it heals. Press Heal." : "No attack roll: these dice are added to a hit." };
  if (kind === "atk" && info.save) return { error: `No attack roll: the target rolls a ${HeroCues.saveText(info.save)}.` };
  let expr = "1d20" + sg(bonus(key, s)), a = advantage;
  if (kind === "dmg") { expr = info.expr; a = ""; }
  if (kind === "death") { // only at 0 health
    if (!HeroCues.canDeathSave(s)) return { error: "Death saves are only rolled at 0 HP.", bad: true };
    const wait = typeof isDM === "function" && !isDM() && typeof deathRolled === "object" ? HeroCues.noDeathSave(state, s, deathRolled) : ""; // a player: once a turn
    if (wait) return { error: wait, bad: true };
    expr = "1d20";
  }
  if (!expr) return null;
  const target = kind === "atk" || kind === "spell" ? attackTarget(s) : null;
  return { type: "roll", expr, adv: a, label: `${s.name}: ${names[kind](arg)}`, ...(target ? { targetId: target } : {}) };
}
function computed() {
  const s = cur; if (!s) return;
  document.querySelectorAll("#sheetBody [data-roll]").forEach(b => {
    const k = b.dataset.roll; if (StandardSheet.ownLabel(b)) return;
    b.textContent = sg(bonus(k));
  });
  const set = (k, v) => { const e = document.querySelector(`#sheetBody [data-c="${k}"]`); if (e) e.textContent = v; };
  set("prof", sg(prof(s)));
  set("pp", 10 + bonus("skill:Perception"));
  set("dc", s.spellAbil ? 8 + bonus("spell") : "—");
  set("name", s.name || ""); set("xp", Number.isFinite(s.xp) ? s.xp : "");
  // the death save bubbles: as many filled as the sheet counts
  document.querySelectorAll("#sheetBody [data-death-set]").forEach(b => {
    const [kind, n] = b.dataset.deathSet.split(":"), on = Number(n) <= (Number((s.death || {})[kind]) || 0);
    b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
  });
  const bar = document.querySelector('#sheetBody [data-c="hpbar"]');
  if (bar) bar.style.width = Math.max(0, Math.min(100, 100 * s.hp / s.hpMax)) + "%";
}

// ---------- editing ----------
function editHeroClasses(s) {
  if (!canEdit(s)) return;
  const names = Object.keys(KITS);
  // An old sheet has only hand-typed class text: read it, and if it cannot be read leave the class unchosen.
  const rows = ClassText.editorRows(s, names);
  const unread = !ClassText.ready(rows, names) && String(s.cls || "").trim();
  const box = document.createElement("div"); box.id = "wiz";
  box.innerHTML = `<div class="tm-card"><h2>Edit classes</h2><p class="hint">Choose classes and their levels. Combined levels cannot exceed 20. Other sheet values remain editable.</p>${unread ? `<p class="hint">The class text "${esc(unread)}" could not be read as classes and levels. Choose each class yourself; nothing changes until you save, and the old text is kept on the sheet as a class note.</p>` : ""}<div id="classRows"></div><button type="button" id="classAdd">Add another class</button><p class="hint" id="classError" role="alert"></p><div class="tm-row"><button type="button" id="classCancel">Cancel</button><button type="button" id="classSave" class="go">Save classes</button></div></div>`;
  document.body.appendChild(box);
  const list = box.querySelector("#classRows"), error = box.querySelector("#classError");
  function draw() {
    list.innerHTML = rows.map((c, i) => `<div class="class-row sheet-class-row"><label>Class <select data-class-row="${i}">${c.classId ? "" : `<option value="" selected>Choose a class...</option>`}${names.filter(n => n.toLowerCase() === c.classId || !rows.some(x => x.classId === n.toLowerCase())).map(n => `<option value="${n.toLowerCase()}" ${n.toLowerCase() === c.classId ? "selected" : ""}>${n}</option>`).join("")}</select></label><label>Level <input type="number" min="1" max="20" data-class-level="${i}" aria-label="Class level" value="${c.level}"></label>${rows.length > 1 ? `<button type="button" data-class-remove="${i}">Remove</button>` : ""}</div>`).join("");
    box.querySelector("#classAdd").disabled = rows.length >= names.length;
    box.querySelector("#classSave").disabled = !ClassText.ready(rows, names);
  }
  list.oninput = e => { if (e.target.dataset.classLevel !== undefined) rows[Number(e.target.dataset.classLevel)].level = Number(e.target.value); };
  list.onchange = e => { if (e.target.dataset.classRow !== undefined) { rows[Number(e.target.dataset.classRow)].classId = e.target.value; draw(); } };
  box.onclick = async e => {
    const t = e.target;
    if (t.id === "classCancel") return box.remove();
    if (t.id === "classAdd") { const next = names.find(n => !rows.some(c => c.classId === n.toLowerCase())); if (next) rows.push({ classId: next.toLowerCase(), level: 1 }); draw(); }
    if (t.dataset.classRemove !== undefined && rows.length > 1) { rows.splice(Number(t.dataset.classRemove), 1); draw(); }
    if (t.id !== "classSave") return;
    if (!ClassText.ready(rows, names)) { error.textContent = "Choose a class for every row first."; return; }
    const total = rows.reduce((n, c) => n + c.level, 0);
    if (rows.some(c => !Number.isInteger(c.level) || c.level < 1) || total > 20) { error.textContent = "Use whole class levels of at least 1, with a combined maximum of 20."; return; }
    if (!cur || cur.id !== s.id || !canEdit(cur)) return box.remove();
    const keep = ClassText.keepText(cur, rows, names);
    if (!keep) { error.textContent = "There is no room left to keep the old class text. Shorten Features & traits or Notes, then try again."; return; }
    t.disabled = true;
    try {
      await flush(); // what was typed on the sheet goes first; then only the class list is sent, and the server works out what follows from the level
      const response = await send({ type: "sheetClasses", id: s.id, classes: rows, ...(keep.field ? { text: { field: keep.field, value: keep.value } } : {}) });
      if (!response.ok) { error.textContent = await (typeof refusalText==="function"?refusalText:x=>x.text())(response); t.disabled = false; return; }
      box.remove();
      const latest = state.sheets.find(x => x.id === s.id);
      if (cur && cur.id === s.id && latest) showSheet(latest);
    } catch { error.textContent = "Could not save classes. Try again."; t.disabled = false; }
  };
  draw();
}

function setPath(obj, path, v) { const ks = path.split("."); let o = obj; while (ks.length > 1) { const k = ks.shift(); o = o[k] = o[k] ?? {}; } o[ks[0]] = v; }
// Something on the open sheet was changed here: paths says what (patch paths, client/sheet-sync.js). It is sent a moment later.
function changed(...paths) { for (const p of paths) dirty.add(p); computed(); clearTimeout(saveTimer); saveTimer = setTimeout(flush, 400); }
// Send what was changed, and nothing else: the server puts these fields into the sheet as it is now, so hit points the DM
// took away a moment ago are not brought back by somebody typing a note.
function flush() {
  clearTimeout(saveTimer); saveTimer = null;
  if (!cur || !dirty.size) { dirty.clear(); return Promise.resolve(); }
  const id = cur.id, paths = [...dirty], patch = SheetSync.buildPatch(cur, paths);
  dirty.clear();
  for (const p of paths) inflight.set(p, (inflight.get(p) || 0) + 1);
  const done = () => { for (const p of paths) { const n = (inflight.get(p) || 0) - 1; if (n > 0) inflight.set(p, n); else inflight.delete(p); } if (cur && cur.id === id) syncOpen(); };
  return Promise.resolve(send({ type: "sheetPatch", id, patch })).then(async r => {
    done();
    if (r && r.ok === false) toast("That change was not saved: " + (await (typeof refusalText==="function"?refusalText:x=>x.text())(r)), "bad");
  }, () => { done(); toast("That change was not saved. Check the connection.", "bad"); });
}
// The answer to a sheet request. A whole-sheet save made from an older copy is answered { stale: true }: the play state on the
// server was kept, and the open sheet is shown as it now is.
async function sheetReply(r) {
  if (!r || r.status !== 200) return r;
  let told = null; try { told = await r.clone().json(); } catch {}
  if (told && told.stale) { toast("This hero changed on another screen while you were working. The newest hit points and conditions are kept.", "bad"); syncOpen(); }
  return r;
}
$("#sheetBody").addEventListener("input", e => {
  const k = e.target.dataset.k; if (!k || !formIsCur()) return;
  if (typeof Builder !== "undefined" && Builder.sheetInput(cur, k, e.target)) return; // a built sheet: typed numbers become overrides
  const v = e.target.type === "checkbox" ? e.target.checked : e.target.type === "number" ? Number(e.target.value) : e.target.value;
  setPath(cur, k, v); changed(SheetSync.pathOf(k, cur));
});
// leaving a field: it may now take what the server has, like every other field
$("#sheetBody").addEventListener("focusout", () => setTimeout(() => { if (cur && formIsCur() && !focusedField()) syncOpen(); }, 0));
$("#sheetBody").addEventListener("change", e => { if (e.target.id === "adv") adv = e.target.value; });
// the DM changes who the sheet is for: a player's hero, an NPC (perhaps a hero's companion) or a monster
$("#sheetBody").addEventListener("change", e => {
  const t = e.target; if (!formIsCur() || !isDM() || !["shRole", "shOwner", "shComp"].includes(t.id)) return;
  let owner = "";
  if (t.id === "shRole") { // an NPC or monster is run by the DM; a hero keeps its owner until the DM picks the player
    if (t.value === "hero") delete cur.role; else { cur.role = t.value; owner = me.name; }
    if (t.value !== "npc") delete cur.companionOf;
  }
  if (t.id === "shComp") { if (t.value) cur.companionOf = t.value; else delete cur.companionOf; }
  if (t.id === "shOwner") {
    owner = t.value === "<other>" ? (prompt("The player's name, exactly as they type it when they join:") || "").trim().slice(0, 30) : t.value;
    if (!owner) return drawSheet();
  }
  if (owner) cur.owner = owner;
  flush(); // then the assignment alone: who the sheet is for is the DM's to set, and nothing else on the sheet is sent with it
  send({ type: "sheetPatch", id: cur.id, patch: SheetSync.buildPatch(cur, ["role", "companionOf"]), ...(owner ? { owner } : {}) }); drawSheet();
});
$("#sheetBody").addEventListener("click", async e => {
  const t = e.target, s = cur; if (!s) return;
  if (t.id === "closeSheet") return closeSheet();
  if (!formIsCur()) return;
  if (t.dataset.open) { flush(); return openSheet(t.dataset.open); }
  // a section button: only what is shown changes; the form is not drawn again, so nothing typed is lost
  if (t.dataset.secPick && typeof SheetSections === "object") return SheetSections.show($("#sheetBody"), SheetSections.remember(localStorage, s.id, t.dataset.secPick));
  if (t.id === "sheetWide") { sheetWide(!document.body.classList.contains("sheet-wide")); return redrawKeepingFocus(); }
  // the switch beside a skill (an item's or a trait's advantage): two dice, this once, because the player says it applies
  if (t.dataset.roll && t.dataset.edge === "adv") { const r = sheetRoll(s, t.dataset.roll, "adv"); return r && !r.error ? send(r) : undefined; }
  if (t.dataset.roll) {
    const heal = healKey(s, t.dataset.roll);
    if (heal !== null) { flush(); return HealAsk.open(s, { row: heal }); } // a row that heals: who to heal is asked, then the server does it
    const r = sheetRoll(s, t.dataset.roll, adv);
    if (r && r.error) return r.bad ? toast(r.error, "bad") : toast(r.error);
    return r ? send(r) : undefined;
  }
  if (!canEdit(s)) return;
  if (typeof Builder !== "undefined" && Builder.sheetClick(t, s)) return;
  if (t.id === "editClasses") return editHeroClasses(s);
  if (t.dataset.skill && s.build) return toast("Skills on this sheet come from the guided builder." + (typeof Capabilities !== "object" || Capabilities.on("characters") ? " Tap Guided builder to change them." : ""));
  if (t.dataset.skill) { const n = t.dataset.skill; s.skills[n] = ((s.skills[n] || 0) + 1) % 3; t.textContent = ["○", "●", "◆"][s.skills[n]]; return changed("skills." + n); }
  // a death save bubble: tap the third to count three, tap the last filled one to take it back
  if (t.dataset.deathSet) { const [kind, n] = t.dataset.deathSet.split(":"), now = Number(s.death[kind]) || 0;
    s.death[kind] = now === Number(n) ? now - 1 : Number(n); return changed("death." + kind); }
  // a hand-filled hero that casts spells: its Spells page, where the spellcasting ability is chosen
  if (t.id === "addCasting") { castPage = s.id; if (typeof SheetSections === "object") SheetSections.remember(localStorage, s.id, "spells"); return drawSheet(); }
  if (t.id === "addAtk") { s.attacks.push({ name: "", hit: 0, dmg: "" }); changed("attacks"); return drawSheet(); }
  if (t.dataset.del) { s.attacks.splice(Number(t.dataset.del), 1); changed("attacks"); return drawSheet(); }
  if (t.id === "hurt" || t.id === "heal") {
    // Sent as an amount: the server takes it from the hit points the sheet has at that moment, so this tap and somebody
    // else's both count. The numbers here are only shown until the server's own arrive.
    const n = Math.min(999, Math.round(Math.abs(Number($("#hpAmt").value) || 0))), mode = t.id === "heal" ? "heal" : "damage"; if (!n) return;
    flush();
    SheetSync.hpChange(s, mode, n);
    $("#hpAmt").value = ""; drawSheet();
    return send({ type: "sheetHp", id: s.id, mode, amount: n });
  }
  if (t.id === "placeTok") {
    return SheetRoles.isHero(s) ? send({ type: "place", id: s.id }) : placeBuilt(s);
  }
  if (t.id === "delSheet" && confirm(`Are you sure you want to delete ${s.name}?\n\nThe sheet and its token are removed for everybody. This can't be undone.`)) { send({ type: "sheetDelete", id: s.id }); closeSheet(); }
});
$("#sheetBody").addEventListener("change", async e => {
  if (e.target.id !== "sheetToken" || !formIsCur()) return;
  const file = e.target.files[0], id = cur.id; e.target.value = ""; if (!file) return;
  const blob = await makeToken(file); if (!blob) return;
  const url = await uploadToken(blob, cur && cur.id === id ? cur.name : "token"); if (!url || !cur || cur.id !== id) return; // cur is re-cloned on every state update: compare ids
  cur.token = url; changed("token"); flush();
  alertLog("Token made and saved to this sheet. Click Place token to put it on the map.");
});
$("#sheet").addEventListener("pointerdown", e => { if (e.target.id === "sheet") closeSheet(); });

// "Character" at the top of a player's screen: the sheet of the hero this screen plays, full page, in one press. Pressed again
// it closes. It is there as soon as the screen has a hero.
if ($("#sheetBtn")) {
  $("#sheetBtn").onclick = () => {
    const hero = typeof playing === "function" ? playing() : null; if (!hero) return;
    if (cur && cur.id === hero.id && document.body.classList.contains("sheet-wide")) return closeSheet();
    sheetWide(true); openSheet(hero.id);
  };
  if (typeof renderAll === "function") renderAll = (base => function () { base(); $("#sheetBtn").hidden = isDM() || !(typeof playing === "function" && playing()); })(renderAll);
}
