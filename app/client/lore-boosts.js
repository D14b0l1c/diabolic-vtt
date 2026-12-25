// Diabolic VTT - lore boosts on the screen (engine/lore-boosts.js holds the rules; the server sends state.lore.heroes, one
// Lore list for each hero this screen may see: a player's own heroes, the DM every hero's). Three places:
//   - an opened book (the reader of given.js): "Study this book", with what the game will roll;
//   - the hero's panel and sheet: the Lore list, what each earned stage gives in plain words, the next step, the ready
//     books and how often each counted power is left today;
//   - a pop-up for everything a player is told: what was earned and how to use it, a choice to make, a book to put away.
// The words of a pop-up come from the server (the answer to the action); this file only draws them.
const LoreBoosts = (() => {
  const h = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const page = typeof document === "object" && typeof $ === "function";
  const heroesOf = st => ((st && st.lore) || {}).heroes || {};
  const btn = (act, label, data, cls = "mini") => `<button type="button" class="${cls}" data-lore="${act}"${Object.entries(data || {}).map(([k, v]) => ` data-${k}="${h(v)}"`).join("")}>${h(label)}</button>`;

  // under an opened book: one row for each of this screen's heroes that has the book in hand
  // rows: [{ heroId, heroName, book }] (book: that hero's entry of the Lore list); several: the hero is named on the button
  function studyHtml(rows) {
    return rows.map(({ heroId, heroName, book: b }) => {
      const who = rows.length > 1 ? " with " + heroName : "", head = `<p class="gv-does"><b>${h(b.boost)}</b>: ${b.stage} of ${b.of} learned</p>`;
      if (!b.next) return head + `<p class="hint">${h(heroName)} has learned everything this book teaches.</p>`;
      if (!b.next.can) return head + `<p class="gv-does gv-no">${h(b.next.off)}</p>`;
      return head + `<p class="gv-give">${btn("study", b.next.label + who, { hero: heroId, book: b.book }, "go")}</p>` +
        `<p class="hint">${b.of === 1 ? "No roll is needed." : b.next.sure ? "This time it works with no roll." : b.next.roll ? "The game rolls for you: " + h(b.next.roll) + "." : "No roll is needed."}</p>`;
    }).join("");
  }
  // the Lore list of one hero. mine: this screen plays the hero (its buttons work); dm: the DM's controls
  function listHtml(view, heroId, { mine, dm } = {}) {
    if (!view || !view.books.length) return "";
    const books = view.books.map(b => {
      const ready = b.ready === undefined ? "" : b.ready ? `<span class="hint">Ready</span> ${mine ? btn("away", "Put away", { hero: heroId, book: b.book }) : ""}` : `<span class="hint">Not ready</span> ${mine ? btn("ready", "Make ready", { hero: heroId, book: b.book }) : ""}`;
      const earned = b.earned.map(e => `<li><b>${h(e.name)}.</b> ${h(e.words)}${e.became.length ? ` <i>(${h(e.became.join(", "))})</i>` : ""}</li>`).join("");
      const next = !b.next ? "" : mine && b.next.can ? `<p class="gv-give">${btn("study", b.next.label, { hero: heroId, book: b.book })} <span class="hint">${b.next.sure ? "No roll this time." : h(b.next.roll || "")}</span></p>`
        : `<p class="hint">Next: ${h(b.next.label)}. ${h(b.next.can ? "" : b.next.off)}</p>`;
      const choose = mine && b.choices ? b.choices.map(c => `<p class="gv-give">${btn("choose", c.kind === "ability" ? "Choose your +1" : "Choose your skill", { hero: heroId, book: b.book, stage: c.stage, index: c.index }, "go")}</p>`).join("") : "";
      const set = dm ? `<p class="gv-give">${b.stage > 0 ? btn("set", "Take one stage back", { hero: heroId, book: b.book, stage: b.stage - 1 }) : ""} ${b.stage < b.of ? btn("set", "Give the next stage", { hero: heroId, book: b.book, stage: b.stage + 1 }) : ""}</p>` : "";
      return `<div class="lore-book"><p class="gv-mine"><span><b>${h(b.boost)}</b> <span class="hint">${h(b.book)}, ${b.stage} of ${b.of}</span></span> <span>${ready}</span></p>` + (earned ? `<ul>${earned}</ul>` : "") + choose + next + set + `</div>`;
    }).join("");
    const counted = (view.counted || []).map(c => `<p class="hint">${h(c.label)}: ${c.off ? h(c.off) : `${c.left} of ${c.max} left today.`}</p>`).join("");
    const instead = view.instead ? `<p class="hint"><b>${h(view.instead.name)}.</b> ${h(view.instead.words)}</p>` : "";
    return `<h3>${h(view.title)}</h3><p class="hint">Ready books: ${view.ready} of ${view.slots}. A book's spells and powers work only while it is ready. Skills and ability points always stay.</p>` + books + instead + counted +
      (mine && (view.counted || []).length ? `<p class="hint">Press My moves to find these buttons. A long rest gives them back.</p>` : "");
  }
  // a pop-up of words: { title, lines }
  const popHtml = pop => (pop.lines || []).map(l => `<p class="gv-does">${h(l)}</p>`).join("") + `<p class="gv-give">${btn("ok", "OK", {}, "go")}</p>`;
  // a choice that waits: one large button for each answer
  function chooseHtml(heroId, b, c) {
    if (!c.options.length) return `<p class="gv-does">A limit was reached, so there is nothing to pick here.</p><p class="gv-give">${btn("pick", "OK", { hero: heroId, book: b.book, stage: c.stage, index: c.index, value: "" }, "go")}</p>`;
    return `<p class="gv-does">${h(c.ask)}</p><p class="gv-give">` + c.options.map(o => btn("pick", o.label, { hero: heroId, book: b.book, stage: c.stage, index: c.index, value: o.value }, "go")).join(" ") + `</p><p class="gv-give">${btn("decline", "No thanks", { hero: heroId, book: b.book, stage: c.stage, index: c.index })}</p><p class="hint">You can also close this and choose later, under Lore on your hero's sheet.</p>`;
  }
  // both places are taken: which ready book is put away for this one
  function swapHtml(view, heroId, b) {
    return `<p class="gv-does">You can keep ${view.slots} books ready at a time. Which one do you put away for ${h(b.boost)}?</p><p class="gv-give">` +
      view.books.filter(x => x.ready === true).map(x => btn("swap", x.boost, { hero: heroId, book: b.book, swap: x.book }, "go")).join(" ") + `</p><p class="gv-give">${btn("ok", "Keep them as they are")}</p>` +
      `<p class="hint">A power you already used today stays used until you sleep.</p>`;
  }
  // the first choice that waits for one of this screen's own heroes: { heroId, book, choice } or null
  function waiting(heroes, skip) {
    for (const [heroId, v] of Object.entries(heroes)) if (v.mine && !v.fight) for (const b of v.books) for (const c of b.choices || []) { const key = heroId + "|" + b.id + "|" + c.stage + "|" + c.index; if (!skip || !skip.has(key)) return { heroId, book: b, choice: c, key }; }
    return null;
  }

  if (!page) return { studyHtml, listHtml, popHtml, chooseHtml, swapHtml, waiting, heroesOf };

  // ---------- the page ----------
  let dialog = null;
  const later = new Set(); // choices this screen closed without answering: they stay on the Lore list
  function box() {
    if (dialog) return dialog;
    dialog = document.createElement("dialog"); dialog.id = "loreDialog"; dialog.className = "gv-dialog"; dialog.setAttribute("aria-labelledby", "loreTitle");
    dialog.innerHTML = `<header><b id="loreTitle"></b> <button id="loreClose" type="button">Close</button></header><div id="loreBody" class="gv-body"></div>`;
    document.body.appendChild(dialog);
    dialog.querySelector("#loreClose").addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => { if (dialog.dataset.key) later.add(dialog.dataset.key); delete dialog.dataset.key; setTimeout(render, 0); });
    return dialog;
  }
  function show(title, html, key) {
    const d = box();
    if (d.open) d.close();
    for (const other of document.querySelectorAll("dialog[open]")) if (other.id === "reader") other.close(); // the book steps aside for what it gave
    d.querySelector("#loreTitle").textContent = title; d.querySelector("#loreBody").innerHTML = html;
    if (key) d.dataset.key = key; else delete d.dataset.key;
    d.showModal();
  }
  const nameOf = id => ((state.sheets || []).find(s => s.id === id) || {}).name || "Your hero";
  const entry = (heroId, book) => { const v = heroesOf(state)[heroId]; return v ? v.books.find(b => b.book === book) : null; };
  async function ask(action) {
    try {
      const r = await send(action);
      if (!r.ok) return { message: (typeof refusalText === "function" ? (await refusalText(r)).trim() : "") || "That could not be done.", refused: true };
      return r.status === 200 ? await r.json().catch(() => ({})) : {};
    } catch { return { message: "Connection failed. Try again.", refused: true }; }
  }
  // an answer of the server: its pop-up, a moment after a roll so that the roll is seen first. Until it has been shown no
  // choice opens by itself: what was earned is read first, and the choice comes when that pop-up is closed.
  let hold = 0;
  function told(reply, title) {
    const pop = reply.pop || (reply.message ? { title, lines: [reply.message] } : null);
    if (!pop) return;
    const rolled = /^You rolled /.test((pop.lines || [])[0] || "");
    hold++;
    setTimeout(() => { hold--; show(pop.title || title, popHtml(pop)); }, rolled ? 1800 : 0);
  }
  let busy = false;
  async function click(b) {
    const act = b.dataset.lore, d = b.dataset;
    if (act === "ok") return box().close();
    if (dialog && act !== "study") delete dialog.dataset.key; // an answer was pressed: the choice is not one put off for later
    if (busy) return;
    busy = true;
    try {
      if (act === "study") { if (dialog && dialog.open) dialog.close(); told(await ask({ type: "loreStudy", connection, heroId: d.hero, book: d.book }), d.book); }
      else if (act === "away") told(await ask({ type: "loreReady", connection, heroId: d.hero, book: d.book, off: true }), d.book);
      else if (act === "ready") {
        const v = heroesOf(state)[d.hero], e = entry(d.hero, d.book);
        if (v && e && v.ready >= v.slots) show(e.boost, swapHtml(v, d.hero, e));
        else told(await ask({ type: "loreReady", connection, heroId: d.hero, book: d.book }), d.book);
      }
      else if (act === "swap") { box().close(); told(await ask({ type: "loreReady", connection, heroId: d.hero, book: d.book, swap: d.swap }), d.book); }
      else if (act === "choose") { const e = entry(d.hero, d.book), c = e && (e.choices || []).find(c => String(c.stage) === d.stage && String(c.index) === d.index); if (c) show(e.boost, chooseHtml(d.hero, e, c)); }
      else if (act === "decline") { box().close(); told(await ask({ type: "loreChoose", connection, heroId: d.hero, book: d.book, stage: Number(d.stage), index: Number(d.index), decline: true }), d.book); }
      else if (act === "pick") { box().close(); told(await ask({ type: "loreChoose", connection, heroId: d.hero, book: d.book, stage: Number(d.stage), index: Number(d.index), value: d.value }), d.book); }
      else if (act === "set") { const r = await ask({ type: "loreSet", connection, heroId: d.hero, book: d.book, stage: Number(d.stage) }); if (r.refused && typeof toast === "function") toast(r.message, "bad"); }
    } finally { busy = false; }
  }
  // a section of its own after the place it belongs to: made once, redrawn only when its words change
  function place(after, id, html) {
    let el = document.getElementById(id);
    if (!html) { if (el) el.remove(); return; }
    if (!el || el.previousElementSibling !== after) { if (el) el.remove(); el = document.createElement("section"); el.id = id; el.className = "lore-list"; after.after(el); }
    if (el.dataset.sig !== html) { el.dataset.sig = html; el.innerHTML = html; }
  }
  function drawStudy() {
    const d = $("#reader"), body = $("#readerBody"); if (!d || !body) return;
    const title = d.open ? $("#readerTitle").textContent : "";
    const rows = title ? Object.entries(heroesOf(state)).filter(([, v]) => v.mine).map(([heroId, v]) => ({ heroId, heroName: nameOf(heroId), book: v.books.find(b => b.book === title && b.held) })).filter(r => r.book) : [];
    const html = rows.length && !body.querySelector(".card-reveal, [data-gv=\"essence-use\"], [data-gv=\"candy-use\"]") ? studyHtml(rows) : "";
    let el = body.querySelector("#loreStudy");
    if (!html) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement("div"); el.id = "loreStudy"; body.prepend(el); }
    if (el.dataset.sig !== html) { el.dataset.sig = html; el.innerHTML = html; }
  }
  function render() {
    if (!state || !state.sheets) return;
    const heroes = heroesOf(state), dm = typeof isDM === "function" && isDM();
    for (const id of ["heroItems", "sheetItems"]) { const el = document.getElementById(id); if (el) place(el, "lore-" + id, listHtml(heroes[el.dataset.hero], el.dataset.hero, { mine: !!(heroes[el.dataset.hero] || {}).mine })); else place(null, "lore-" + id, ""); }
    // the DM's sheet of a hero has no Items part: the list goes at the foot of the sheet
    const sheet = $("#sheetBody");
    if (dm && sheet && sheet.dataset.sheet && sheet.lastElementChild) {
      const html = listHtml(heroes[sheet.dataset.sheet], sheet.dataset.sheet, { dm: true }), last = sheet.lastElementChild.id === "lore-sheetDm" ? sheet.lastElementChild.previousElementSibling : sheet.lastElementChild;
      if (last) place(last, "lore-sheetDm", html);
    }
    drawStudy();
    // a choice that waits opens by itself, once nothing else is open
    const next = dm ? null : waiting(heroes, later);
    if (next && !document.querySelector("dialog[open]") && !busy && !hold) show(next.book.boost, chooseHtml(next.heroId, next.book, next.choice), next.key);
  }
  document.addEventListener("click", ev => { const b = ev.target.closest && ev.target.closest("button[data-lore]"); if (b) click(b); });
  // the reader and the sheet are drawn by others: when they change, the study row and the list are put back
  const watch = new MutationObserver(() => render());
  for (const id of ["#readerBody", "#readerTitle", "#sheetBody"]) if ($(id)) watch.observe($(id), { childList: true });
  if ($("#reader")) $("#reader").addEventListener("close", () => setTimeout(render, 0));
  return { studyHtml, listHtml, popHtml, chooseHtml, swapHtml, waiting, heroesOf, render };
})();
if (typeof module === "object" && module.exports) module.exports = LoreBoosts;
if (typeof renderAll === "function" && LoreBoosts.render) renderAll = (base => function () { base(); LoreBoosts.render(); })(renderAll);
