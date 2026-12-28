// Diabolic VTT - the boxes for what an import could not read, the same on every import screen (monsters, homebrew, heroes): fill in
// what you know, leave the rest empty. A page gives them its own Save and Skip buttons. Without a page it only makes text.
//   html(gaps, answers, esc)   the boxes. A gap is { path, label, help, box: "text" | "long" | "number" | "choice", options?, value, skip, why?, optional? }:
//                              skip says what happens when the box is left empty, why is the reason the last answer would not do, and
//                              optional marks a standard field it can do without: those are folded away at the end, and so are the fields
//                              marked found, which were read and can be put right. answers: { path: text }
//                              more names the folded fields on a form where nothing was looked for
//   read(element)              what is typed in the boxes inside element: { path: text }
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(); else root.ImportGaps = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  function boxHtml(g, answers, esc) {
    const v = Object.hasOwn(answers, g.path) ? answers[g.path] : g.value ?? "", at = `data-gap="${esc(g.path)}"`;
    const box = g.box === "long" ? `<textarea ${at} rows="3">${esc(v)}</textarea>`
      : g.box === "choice" ? `<select ${at}><option value="">Choose...</option>${(g.options || []).map(o => `<option value="${esc(o)}"${o === v ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`
      : `<input ${at} value="${esc(v)}"${g.box === "number" ? ' inputmode="numeric"' : ""} autocomplete="off">`;
    return `<label>${esc(g.label)}${g.help ? ` <small class="hint">${esc(g.help)}</small>` : ""} ${box}${g.why ? `<small class="bad" role="alert">${esc(g.why)}</small>` : ""}${g.optional || g.found || !g.skip ? "" : `<small class="hint">Leave it empty to skip: ${esc(g.skip)}.</small>`}</label>`;
  }
  function html(gaps, answers, esc, more = null) {
    const draw = list => list.map(g => boxHtml(g, answers || {}, esc)).join(""), found = gaps.filter(g => g.found), open = gaps.filter(g => !g.optional && !g.found), rest = gaps.filter(g => g.optional && !g.found);
    return `<div class="import-gaps">${draw(open)}${found.length ? `<details${found.some(g => g.why) ? " open" : ""}><summary>What was found (${found.length})</summary><p class="hint">Put right whatever was read wrong.</p>${draw(found)}</details>` : ""}${rest.length ? `<details${rest.some(g => g.why) ? " open" : ""}><summary>${more ? esc(more) : "Not found, and not needed"} (${rest.length})</summary>${more ? "" : `<p class="hint">Fill in any of these if your source has them.</p>`}${draw(rest)}</details>` : ""}</div>`;
  }
  const read = element => Object.fromEntries([...element.querySelectorAll("[data-gap]")].map(el => [el.dataset.gap, el.value]));
  return { html, read };
});
