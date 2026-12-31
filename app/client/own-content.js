// Diabolic VTT - the NPCs and conditions of homebrew collections on the page (docs/workshop.md). The DM's lists come with the catalog
// (homebrewPeople, homebrewConditions); what a condition on a token is comes with the state (ownConditions), and so do the DM's notes on
// somebody (peopleNotes), which no player's screen is ever sent. All of it is text somebody else wrote: it is escaped here.
//   name(key), short(key), title(key)   a condition of a token in words: its name, the label on the token, and what it does
//   chips(token)                        the buttons on the token card: the DM's put one on or take it off, a player's only say what is there
//   options(), person(key), panel(p)    the NPCs in the DM's Monsters list, and what is shown of the one picked
//   sheet(s), refresh(s)                what a sheet says of both, and the same again when only the state changed
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory; else root.OwnContent = factory({ state: () => state, catalog: () => catalog, dm: () => isDM(), esc: s => esc(s) });
})(typeof globalThis === "object" ? globalThis : this, function ({ state, catalog, dm, esc }) {
  const own = c => typeof c === "string" && c.startsWith("hb-"), listed = k => ((catalog() || {})[k] || []);
  const of = key => ((state() || {}).ownConditions || {})[key] || listed("homebrewConditions").find(c => c.key === key) || { name: String(key).split(":").pop().replace(/-/g, " "), text: "", does: [] };
  const name = c => own(c) ? of(c).name : c;
  const short = c => { const n = name(c); return n.length > 14 ? n.slice(0, 13) + "\u2026" : n; };
  const title = c => { if (!own(c)) return c; const d = of(c); return [d.name + (d.does.length ? ": " + d.does.join("; ") : ""), d.text].filter(Boolean).join(". ").slice(0, 600); };
  function chips(t) {
    const on = (t.conds || []).filter(own), all = [...new Set([...(dm() ? listed("homebrewConditions").map(c => c.key) : []), ...on])]; if (!all.length) return "";
    return `<div class="tc-conds" role="group" aria-label="Your own conditions">${all.map(k => { const is = on.includes(k); return `<button type="button" class="chip ${is ? "on" : ""}" ${dm() ? `aria-pressed="${is}" data-c="${esc(k)}"` : "disabled"} title="${esc(title(k))}">${esc(name(k))}</button>`; }).join("")}</div>`;
  }
  const from = c => c ? `<p><small>Homebrew: ${esc(c.id)} ${esc(c.version)}, by ${esc(c.author)}</small></p>` : "";
  // a group for each creator; what was made at this table is "Homebrew NPCs"
  const options = () => {
    const groups = new Map(), who = p => { const c = p.collection, by = c && c.id !== "homebrew-builder" && c.author !== "Unknown author" && c.author; return by ? by + ": NPCs" : "Homebrew NPCs"; };
    for (const p of listed("homebrewPeople")) (groups.get(who(p)) || groups.set(who(p), []).get(who(p))).push(p);
    return [...groups].map(([name, l]) => `<optgroup label="${esc(name)}">${l.map(p => `<option value="npc:${esc(p.key)}">${esc(p.name)}</option>`).join("")}</optgroup>`).join("");
  };
  const person = value => String(value).startsWith("npc:") ? listed("homebrewPeople").find(p => "npc:" + p.key === value) || null : null;
  const panel = p => `<div class="mhead"><h3>${esc(p.name)}</h3> <button id="mClose" class="mini" type="button" aria-label="Close" title="Close">\u2715</button></div><p>${esc([p.race, p.cls].filter(Boolean).join(", "))}</p>
    ${p.why ? `<p class="bad">${esc(p.why)}</p>` : `<p><button type="button" id="mPerson" data-person="${esc(p.key)}">Place on this map</button></p><p class="hint">They come with a character sheet of their own, hidden from the players until you reveal them. Your notes on them are on that sheet, for you alone.</p>`}${from(p.collection)}`;
  function told(s) {
    const st = state() || {}, conds = [...new Set((st.tokens || []).filter(t => t.sheetId === s.id).flatMap(t => t.conds || []))].filter(own), notes = dm() ? (st.peopleNotes || {})[s.id] : "";
    return (conds.length ? `<div>On the token: ${conds.map(k => { const d = of(k); return `<b>${esc(d.name)}</b>${d.does.length ? " (" + esc(d.does.join("; ")) + ")" : ""}${d.text ? " " + esc(d.text) : ""}`; }).join(" ")}</div>` : "") + (notes ? `<details class="pl-note"><summary>Notes for the DM only</summary><p>${esc(notes)}</p></details>` : "");
  }
  const sheet = s => `<div id="sheetOwn">${told(s)}</div>`;
  function refresh(s) { const el = s && document.querySelector("#sheetOwn"); if (el) { const html = told(s); if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; } } }
  return { own, name, short, title, chips, options, person, panel, sheet, refresh };
});
