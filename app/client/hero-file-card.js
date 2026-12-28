// Diabolic VTT - what a hero file holds, shown before the hero is taken in (docs/hero-files.md). Shared by "Load a saved hero" at
// the table (saved-heroes.js) and the Character Builder page (characters.js). Everything written goes through the caller's esc.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./import-gaps.js"));
  else root.HeroFileCard = factory(root.ImportGaps);
})(typeof globalThis === "object" ? globalThis : this, function (ImportGaps) {
  // f: { name, cls, level, missing: [{ kind, name }], notes, and of a sheet PDF: gaps, skipped, before, asking, raw (sheet-pdf.js) }.
  // While spots are open the hero is not added yet: the person fills them in or skips them first.
  const openSpots = f => (f.gaps || []).filter(g => !g.optional).length;
  const html = (f, esc, add) => { const spots = openSpots(f), open = spots || f.asking, gaps = f.gaps || []; return `<div class="sh-file"><p><b>${esc(f.name)}</b> · ${esc(f.cls || "Hero")}${/\d/.test(f.cls || "") ? "" : ` · Level ${esc(f.level)}`}</p>${
    f.gaps ? `<p class="sh-state">${f.asking ? "Change what you like, then save" : spots ? `${spots} spot${spots === 1 ? "" : "s"} to fill in or skip` : "Ready"}</p>` : ""}${
    f.numbers && !open ? `<p>Armor Class ${esc(f.numbers.ac)} · ${esc(f.numbers.hpMax)} hit points · speed ${esc(f.numbers.speed)} ft.</p>` : ""}${
    gaps.length ? `<div data-gaps>${ImportGaps.html(gaps, f.before || {}, esc)}</div>` : ""}${
    (f.skipped || []).length ? `<p>Skipped, so this is used:</p><ul>${f.skipped.map(s => `<li>${esc(s)}</li>`).join("")}</ul>` : ""}${
    (f.notes || []).map(n => `<p class="hint">${esc(n)}</p>`).join("")}${
    f.missing.length ? `<p>${f.missing.length === 1 ? "One thing" : f.missing.length + " things"} this hero uses ${f.missing.length === 1 ? "is" : "are"} not known here:</p><ul>${f.missing.map(m => `<li>${esc(m.name)} <small>(${esc(m.kind)})</small></li>`).join("")}</ul>
      <p class="hint">You can bring the hero in without ${f.missing.length === 1 ? "it" : "them"} and choose something else in the guided builder. Your file is not changed.</p>` : ""}
    <div class="tm-row"><button type="button" class="ghost" data-in="cancel">Cancel</button>${open ? `<button type="button" class="ghost" data-in="skip">Skip all of these</button><button type="button" class="go" data-in="save">Save answers</button>`
      : `${f.raw && Object.keys(f.raw.answers).length ? `<button type="button" class="ghost" data-in="change">Change answers</button>` : ""}<button type="button" class="go" data-in="apply">${f.missing.length ? "Bring in without " + (f.missing.length === 1 ? "it" : "them") : esc(add)}</button>`}</div></div>`; };
  // what is in the boxes of the card now: { path: text }, or null when it has none
  const said = card => { const at = card.querySelector("[data-gaps]"); return at && ImportGaps.read(at); };
  // where the keyboard goes on once the card is drawn
  const focus = card => { const why = card.querySelector("[data-gaps] .bad"), at = why ? why.closest("label").querySelector("[data-gap]") : card.querySelector('[data-in="apply"]') || card.querySelector("[data-gap]"); (at || card.querySelector("[data-in]")).focus(); };
  // what to say about the entries of a file just saved that are not cleared for sharing (hero-file.js notToShare), or ""
  const askFirst = ({ refused, unknown }) => [
    refused.length ? `This file holds ${refused.join(", ")}. The maker does not allow sharing it: keep the file for yourself.` : "",
    unknown.length ? `This file ${refused.length ? "also " : ""}holds ${unknown.join(", ")}. Nothing on record says the maker allows sharing it: ask before you pass the file on.` : ""].filter(Boolean).join(" ");
  return { html, said, focus, openSpots, askFirst };
});
