// Diabolic VTT - rules lookup. Data: System Reference Document 5.1 (CC BY 4.0), served from /srd/. See LICENSE-SRD.md.
// Find, at the top of the menu in every tab. Players can search spells, conditions, equipment and magic items, their own
// sheets and their own journal; the DM can also search monsters, every sheet, the maps, the tokens on the map on screen and
// the campaign's guides. What each finds: lookup-index.js.
let srdData = null, srdLoading = null;
const SRD_FILES = [["spells", "Spell"], ["conditions", "Condition"], ["weapons", "Weapon"], ["armor", "Armor"], ["gear", "Gear"], ["tools", "Tool"], ["packs", "Equipment pack"], ["mounts-vehicles", "Mount or vehicle"], ["magic-items", "Magic item"], ["feats", "Feat"], ["monsters", "Monster"]];
function srdLoad() {
  return srdLoading || (srdLoading = Promise.all(SRD_FILES.map(([f, kind]) => fetch(`/srd/${f}.json`).then(r => r.json()).then(a => a.map(e => ({ ...e, _k: kind }))).catch(() => [])))
    .then(all => { srdData = all.flat(); }));
}
// What this game has beside the free rules: homebrew, what people added at the table and, for the DM, the campaign's own. Asked for again
// when the server says that a list has changed (app.js, "rulesCatalog").
let ownRules = null, ownAsked = null;
function ownChanged() { const seen = ownRules || ownAsked; ownRules = ownAsked = null; if (seen && $("#lookupQ").value.trim().length > 1) srdSearch(); }
function ownLoad() {
  if (ownAsked) return ownAsked;
  const asked = ownAsked = fetch("/api/rules-catalog?own=1" + (isDM() ? "&role=dm" : ""), { cache: "no-store", headers: typeof connection === "string" && connection ? { "X-Connection": connection } : {} })
    .then(r => r.json()).then(a => (Array.isArray(a.options) ? a.options : [])).catch(() => []).then(list => { if (ownAsked === asked) { ownRules = list; srdSearch(); } });
  return asked;
}
const OWN_KIND = { race: "Race", class: "Class", background: "Background", feat: "Feat", spell: "Spell", weapon: "Weapon", armor: "Armor", item: "Item", "magic-item": "Magic item", ability: "Rule", condition: "Condition" };
const OWN_FROM = { homebrew: "homebrew", custom: "your table", campaign: "this campaign" };
function ownCard(e) {
  const signed = n => (n >= 0 ? "+" : "") + n, list = (t, v) => Array.isArray(v) && v.length ? t + v.join(", ") : "", price = e.cost && typeof e.cost === "object" ? coin(e.cost) : "";
  const facts = [e.kind === "spell" && (e.level ? ord(e.level) + "-level " + (e.school || "spell") : (e.school || "") + " cantrip"), e.kind === "spell" && list("", e.classes), e.castingTime && "Casting time: " + e.castingTime,
    e.kind === "spell" && typeof e.range === "string" && "Range: " + e.range, list("Components: ", e.components), e.duration && "Duration: " + e.duration, list("", e.rarity), e.attunement && "needs attunement", e.category, e.weaponKind, e.damage && e.damage + " " + (e.damageType || ""),
    Array.isArray(e.range) && "range " + e.range.join("/") + " ft.", list("", e.properties), e.baseAc && "AC " + e.baseAc, e.abilityBonus && Object.entries(e.abilityBonus).map(([k, n]) => signed(n) + " " + k.toUpperCase()).join(", "), e.speed && "speed " + e.speed + " ft.", list("traits: ", e.traits), list("speaks ", e.languages), list("", e.skills), e.hitDie && "d" + e.hitDie + " hit die", e.acBonus && signed(e.acBonus) + " AC", price, typeof e.weight === "number" && e.weight + " lb."]
    .filter(x => typeof x === "string" && x.trim());
  const levels = Array.isArray(e.featuresByLevel) ? `<p>${e.featuresByLevel.map(f => esc("Level " + f.level + ": " + f.name)).join("<br>")}</p>` : "";
  return (facts.length ? `<p>${esc(facts.join(" · "))}</p>` : "") + String(e.text || "").split(/\n{2,}/).filter(Boolean).map(p => `<p>${esc(p)}</p>`).join("") + levels +
    (Array.isArray(e.manual) && e.manual.length ? `<p class="hint">Not worked out by the app: ${esc(e.manual.join("; "))}.</p>` : "") + (e.dmOnly ? `<p class="hint">Only the DM sees this.</p>` : "");
}
const ord = n => n + (["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || "th");
const coin = c => c ? `${c.amount} ${c.unit}` : "—";
const pars = a => (a || []).map(p => `<p>${esc(p)}</p>`).join("");
function srdCard(e) {
  const pg = e.page ? `<p class="hint">Free rules PDF, page ${e.page}.</p>` : "";
  if (e._k === "Spell") return `<p><i>${e.level ? ord(e.level) + "-level " + esc(e.school) : esc(e.school) + " cantrip"}${e.ritual ? " (ritual)" : ""}</i> · ${e.classes.map(esc).join(", ")}</p>
    <p><b>Casting time:</b> ${esc(e.castingTime)}<br><b>Range:</b> ${esc(e.range)}<br><b>Components:</b> ${e.components.join(", ")}${e.material ? " (" + esc(e.material) + ")" : ""}<br><b>Duration:</b> ${esc(e.duration)}</p>
    ${pars(e.description)}${e.higherLevels ? `<p><b>At higher levels.</b> ${esc(e.higherLevels)}</p>` : ""}${pg}`;
  if (e._k === "Condition") return pars(e.description) + (e.effects ? `<ul>${e.effects.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : "") + (e.levels ? `<ol>${e.levels.map(x => `<li>${esc(x)}</li>`).join("")}</ol>` : "");
  if (e._k === "Weapon") return `<p>${esc(e.category)} ${esc(e.kind)} weapon · ${e.damage ? esc(e.damage + " " + e.damageType) : "special"} · ${coin(e.cost)} · ${e.weight ?? "—"} lb.</p><p>${e.properties.length ? "Properties: " + e.properties.map(esc).join(", ") : "No special properties"}${e.range ? ` · range ${e.range.join("/")}` : ""}${e.versatile ? ` · two-handed ${esc(e.versatile)}` : ""}</p>`;
  if (e._k === "Armor") return `<p>${esc(e.category)} · AC ${esc(e.ac)} · ${coin(e.cost)} · ${e.weight ?? "—"} lb.</p><p>${e.strength ? "Needs Strength " + e.strength + ". " : ""}${e.stealthDisadvantage ? "Disadvantage on Stealth." : ""}</p>`;
  if (e._k === "Gear" || e._k === "Tool") return `<p>${e.group ? esc(e.group) + " · " : ""}${coin(e.cost)} · ${e.weight ?? "—"}${typeof e.weight === "number" ? " lb." : ""}</p>`;
  if (e._k === "Equipment pack") return `<p>${coin(e.cost)}</p><ul>${e.contents.map(c => `<li>${c.quantity} × ${esc((srdData.find(x => x.id === c.id && x._k === (c.kind === "tool" ? "Tool" : "Gear")) || { name: c.id }).name)}</li>`).join("")}</ul>${pg}`;
  if (e._k === "Mount or vehicle") return `<p>${esc(e.group)} · ${e.cost ? coin(e.cost) : "armor cost ×" + e.costMultiplier}${e.speed ? ` · speed ${e.speed.amount} ${esc(e.speed.unit)}` : ""}${e.capacity ? ` · carries ${e.capacity} lb.` : ""}${typeof e.weight === "number" ? ` · ${e.weight} lb.` : e.weightMultiplier ? ` · armor weight ×${e.weightMultiplier}` : ""}</p>`;
  if (e._k === "Magic item") return `<p><i>${esc(e.type)}</i></p>${pars(e.description)}${pg}`;
  if (e._k === "Feat") return `<p><i>Prerequisite: ${esc(e.prerequisite)}</i></p>${pars(e.description)}<ul>${e.benefits.map(x => `<li>${esc(x)}</li>`).join("")}</ul>`;
  const own = typeof Scaling !== "undefined" && (catalog.monsters || []).find(x => Scaling.key(x.name) === Scaling.key(e.name));
  const warn = typeof isDM === "function" && !isDM() ? "" : own ? `<p class="lk-own"><b>This campaign has its own ${esc(own.name)}.</b> Use the campaign version from Characters → Monsters; this free-rules stat block is only for comparison.</p>` : `<p class="hint">Free-rules creature, not part of this campaign's monster list. What you place belongs to this game only.</p>
    <p>How many: <select data-srd-count aria-label="How many ${esc(e.name)}">${Array.from({ length: 12 }, (_, i) => `<option>${i + 1}</option>`).join("")}</select> <button type="button" data-srd-place="${esc(e.id)}">Place on this map (hidden)</button></p>`;
  const m = e, mod = v => { const x = Math.floor((v - 10) / 2); return (x >= 0 ? "+" : "") + x; }, row = (k, v) => v ? `<b>${k}</b> ${esc(v)}<br>` : "",
    list = (t, a) => a ? `<h4>${t}</h4>${a.map(x => `<p><b>${esc(x.name)}.</b> ${esc(x.text)}</p>`).join("")}` : "";
  return warn + `<p><i>${esc(m.size)} ${esc(m.type)}${m.tags ? " (" + esc(m.tags) + ")" : ""}, ${esc(m.alignment)}</i></p>
    <p><b>AC</b> ${m.ac}${m.acNote ? " (" + esc(m.acNote) + ")" : ""} · <b>HP</b> ${m.hp}${m.hitDice ? " (" + esc(m.hitDice) + ")" : ""} · <b>Speed</b> ${esc(m.speed)}</p>
    <p>${Object.entries(m.abilities).map(([k, v]) => `<b>${k.toUpperCase()}</b> ${v} (${mod(v)})`).join(" · ")}</p>
    <p>${row("Saves", m.saves)}${row("Skills", m.skills)}${row("Vulnerable", m.vulnerabilities)}${row("Resists", m.resistances)}${row("Immune", m.immunities)}${row("Condition immunities", m.conditionImmunities)}${row("Senses", m.senses)}${row("Languages", m.languages)}<b>Challenge</b> ${esc(m.cr)} (${m.xp} XP)</p>
    ${list("Traits", m.traits)}${list("Actions", m.actions)}${list("Reactions", m.reactions)}${m.legendaryIntro ? `<h4>Legendary actions</h4><p>${esc(m.legendaryIntro)}</p>` : ""}${list(m.legendaryIntro ? "" : "Legendary actions", m.legendaryActions).replace("<h4></h4>", "")}${pg}`;
}
// Sheets, maps, tokens on this map, guides and journal entries that match (client/lookup-index.js): a button for each, above
// the free rules. A player's journal is what the server sent: the pins of the room on screen (state.pins) and of the rooms
// visited before (state.journal), and the clues revealed (state.campaign.revealedClues), as the Journal shows them.
function journalPins() {
  const here = Object.entries(state.pins || {}).flatMap(([map, list]) => (Array.isArray(list) ? list : []).map(p => ({ map, title: p.title })));
  return [...here, ...((state.journal || {}).pins || [])].filter(p => p && typeof p.map === "string");
}
function localHits(q) {
  if (typeof LookupIndex !== "object") return [];
  const dm = isDM();
  return LookupIndex.matches(q, { dm, me: me.name, sheets: state.sheets, maps: dm ? catalog.maps : [], tokens: state.tokens, viewMap: viewMap(),
    notes: dm ? catalog.notes : [], pins: dm ? [] : journalPins(), clues: dm ? [] : ((state.campaign || {}).revealedClues || []) });
}
const localHtml = hits => hits.length ? `<div class="lk-local">${hits.map(h => `<button type="button" class="lk-go" data-lk-kind="${h.kind}" data-lk-id="${esc(h.id)}"><b>${esc(h.name)}</b> <small>${esc(h.detail)}</small></button>`).join("")}</div>` : "";
function srdSearch() {
  const q = $("#lookupQ").value.trim().toLowerCase(), out = $("#lookupOut");
  if (q.length < 2) { out.innerHTML = ""; return; }
  if (!ownRules) ownLoad();
  const own = (ownRules || []).filter(e => e.name.toLowerCase().includes(q)).sort((a, b) => b.name.toLowerCase().startsWith(q) - a.name.toLowerCase().startsWith(q)).slice(0, 10);
  const local = localHtml(localHits(q)) + own.map(e => `<details class="lk" ${own.length === 1 ? "open" : ""}><summary><b>${esc(e.name)}</b> <small>${esc(OWN_KIND[e.kind] || "Rule")}, ${esc(e.by ? "by " + e.by : OWN_FROM[e.source] || "homebrew")}</small></summary><div class="note-body">${ownCard(e)}${typeof HomebrewPictures === "object" ? HomebrewPictures.later({ id: e.id }) : ""}</div></details>`).join("");
  if (!srdData) { out.innerHTML = local + `<p class="hint">Loading the rules...</p>`; return srdLoad().then(srdSearch); }
  const pool = srdData.filter(e => isDM() || e._k !== "Monster");
  const hits = pool.filter(e => e.name.toLowerCase().startsWith(q)).concat(pool.filter(e => !e.name.toLowerCase().startsWith(q) && e.name.toLowerCase().includes(q))).slice(0, 15);
  out.innerHTML = local + (hits.length ? hits.map((e, i) => `<details class="lk" ${hits.length === 1 && !local ? "open" : ""}><summary><b>${esc(e.name)}</b> <small>${e._k === "Monster" ? "Free-rules monster" : e._k}</small></summary><div class="note-body">${srdCard(e)}</div></details>`).join("")
    : local ? "" : `<p class="hint">Nothing with that name in the free rules or in this game.</p>`);
}
// a sheet opens; a map becomes the one the DM views; a token on this map is selected, as a click on it would
$("#lookupOut").addEventListener("click", e => {
  const b = e.target.closest("[data-lk-kind]");
  if (!b) { // a free-rules monster comes on the map that is on screen, hidden and with its numbers: the server knows them
    const p = e.target.closest("[data-srd-place]"); if (!p || !isDM()) return;
    return sendTold({ type: "encounter", brew: "srd-5-1:monster:" + p.dataset.srdPlace, count: Number(p.parentElement.querySelector("[data-srd-count]").value), map: viewMap() });
  }
  const { lkKind: kind, lkId: id } = b.dataset;
  if (!localHits($("#lookupQ").value).some(h => h.kind === kind && h.id === id)) return; // only what this screen may find
  if (kind === "sheet") return openSheet(id);
  if (kind === "map") return jumpTo(id);
  if (kind === "token") { sel = id; renderTokens(); if (phone()) drawer(false); }
  if (kind === "guide") { // the guide opens under Reference in the Scene panel
    const pick = $("#refPick"); if (pick) pick.value = [...pick.options].some(o => o.value === id) ? id : "";
    return openRefNote(id).then(() => { if ($("#scene").hidden) sceneOpen(true); if (typeof DmModes === "object") DmModes.reveal($("#refNotes")); $("#refNotes").scrollIntoView({ block: "start" }); });
  }
  if (kind === "pin" || kind === "clue") { // the Journal under My hero, unfolded
    showTab("party");
    const fold = document.querySelector("#playerJournal details");
    if (fold) { fold.open = true; fold.scrollIntoView({ block: "start" }); }
  }
});
$("#lookupQ").addEventListener("input", srdSearch);
$("#lookupQ").addEventListener("focus", () => { srdLoad(); $("#lookupQ").placeholder = isDM() ? "Spell, monster, character, map, token or guide..." : "Spell, item, your hero or your journal..."; }, { once: true });
