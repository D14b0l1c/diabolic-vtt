// Diabolic VTT - what a hero file holds, shown before the hero is taken in (docs/hero-files.md). Shared by "Load a saved hero" at
// the table (saved-heroes.js) and the Character Builder page (characters.js). Everything written goes through the caller's esc.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.HeroFileCard = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  // f: { name, cls, level, missing: [{ kind, name }], notes }
  const html = (f, esc, add) => `<div class="sh-file"><p><b>${esc(f.name)}</b> · ${esc(f.cls || "Hero")}${/\d/.test(f.cls || "") ? "" : ` · Level ${esc(f.level)}`}</p>${
    (f.notes || []).map(n => `<p class="hint">${esc(n)}</p>`).join("")}${
    f.missing.length ? `<p>${f.missing.length === 1 ? "One thing" : f.missing.length + " things"} this hero uses ${f.missing.length === 1 ? "is" : "are"} not known here:</p><ul>${f.missing.map(m => `<li>${esc(m.name)} <small>(${esc(m.kind)})</small></li>`).join("")}</ul>
      <p class="hint">You can bring the hero in without ${f.missing.length === 1 ? "it" : "them"} and choose something else in the guided builder. Your file is not changed.</p>` : ""}
    <div class="tm-row"><button type="button" class="ghost" data-in="cancel">Cancel</button><button type="button" class="go" data-in="apply">${f.missing.length ? "Bring in without " + (f.missing.length === 1 ? "it" : "them") : esc(add)}</button></div></div>`;
  // what to say about the entries of a file just saved that are not cleared for sharing (hero-file.js notToShare), or ""
  const askFirst = ({ refused, unknown }) => [
    refused.length ? `This file holds ${refused.join(", ")}. The maker does not allow sharing it: keep the file for yourself.` : "",
    unknown.length ? `This file ${refused.length ? "also " : ""}holds ${unknown.join(", ")}. Nothing on record says the maker allows sharing it: ask before you pass the file on.` : ""].filter(Boolean).join(" ");
  return { html, askFirst };
});
