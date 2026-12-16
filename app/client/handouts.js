// Diabolic VTT - handouts: what the DM shows the players by hand (the showContent action, state.shownContent).
// The DM's: under an open Reference note, "Show to players" when the campaign lists the note as a handout (campaign.json
//   "extraNotes" with reveal "dm": catalog.notes[].showable), and one button for each picture in the note that the campaign
//   keeps for the DM (content/dm-only-pictures.json: catalog.keptPictures). The same button takes it back.
// A player's: "Handouts" under My hero, the shown notes to read and the shown pictures to look at (state.handouts).
// Nothing is drawn for a campaign without either.
const Handouts = (() => {
  const h = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // the campaign path an address names, in lower case ("/content/Artwork/A%20b.png?ck=..." gives "artwork/a b.png"), or ""
  function relOf(url) {
    const s = String(url ?? "").replace(/^[a-z]+:\/\/[^/]+/i, "").replace(/[?#].*$/, "");
    if (!s.startsWith("/content/")) return "";
    try { return s.slice(9).split("/").map(decodeURIComponent).join("/").toLowerCase(); } catch { return ""; }
  }
  // list: catalog.keptPictures, lower-case paths; one ending in "/" keeps the whole folder
  const kept = (rel, list) => !!rel && Array.isArray(list) && list.some(e => typeof e === "string" && (e.endsWith("/") ? rel.startsWith(e) : rel === e));
  // What the DM can show from the open note: [{ url, label, shown }], the note itself first. pictures: the addresses of the
  // pictures drawn in it. shown: state.shownContent.
  function choices(noteUrl, pictures, cat, shown) {
    const have = new Set((shown || []).map(e => relOf(e && e.url))), out = [], seen = new Set();
    const note = ((cat && cat.notes) || []).find(n => n.url === noteUrl && n.showable);
    if (note) out.push({ url: note.url, label: "this note", shown: have.has(relOf(note.url)) });
    for (const src of pictures || []) {
      const rel = relOf(src);
      if (!kept(rel, cat && cat.keptPictures) || seen.has(rel)) continue;
      seen.add(rel);
      const path = "/content/" + String(src).replace(/^[a-z]+:\/\/[^/]+/i, "").replace(/[?#].*$/, "").slice(9);
      out.push({ url: path, label: decodeURIComponent(path.split("/").pop()).replace(/\.[^.]*$/, ""), shown: have.has(rel) });
    }
    return out;
  }
  function barHtml(list) {
    if (!list.length) return "";
    return `<p class="ho-bar"><span class="hint">For the players:</span> ` + list.map(c =>
      `<button type="button" class="mini" data-show="${h(c.url)}" data-shown="${c.shown ? 1 : 0}" title="${c.shown ? "The players have it under Handouts. Take it back." : "The players get it under Handouts and may open it from then on."}">${c.shown ? "Hide " : "Show "}${h(c.label)}</button>`).join(" ") +
      ` <span id="refShowStatus" role="status" class="hint"></span></p>`;
  }
  function playerHtml(list, open) {
    const items = (list || []).filter(e => e && typeof e.url === "string" && e.url.startsWith("/content/"));
    if (!items.length) return "";
    return `<details class="pj ho-list"${open ? " open" : ""}><summary>Handouts (${items.length})</summary>` + items.map(e => e.kind === "picture"
      ? `<details class="lib-read ho-pic"><summary>${h(e.name)}</summary><img class="note-img" src="${h(typeof ContentKey === "object" ? ContentKey.src(e.url) : e.url)}" alt="${h(e.name)}" loading="lazy"></details>`
      : `<details class="lib-read ho-note" data-text="${h(e.url)}"><summary>${h(e.name)}</summary><div class="note-body"></div>` +
        (Array.isArray(e.pictures) ? e.pictures : []).filter(u => typeof u === "string" && u.startsWith("/content/")).map(u => `<img class="note-img" src="${h(typeof ContentKey === "object" ? ContentKey.src(u) : u)}" alt="" loading="lazy">`).join("") + `</details>`).join("") + `</details>`;
  }

  // ---------- the page ----------
  let barSig = "", listSig = "", listOpen = false;
  function render() {
    if (typeof document !== "object" || typeof $ !== "function") return;
    const bar = $("#refShow"), box = $("#playerHandouts");
    if (bar) {
      const notes = $("#refNotes"), url = typeof refUrl === "string" ? refUrl : "";
      const list = isDM() && url && notes ? choices(url, [...notes.querySelectorAll("img.note-img")].map(i => i.getAttribute("src")), catalog, state.shownContent) : [];
      const sig = JSON.stringify(list);
      if (sig !== barSig) { barSig = sig; bar.innerHTML = barHtml(list); }
    }
    if (box) {
      const html = isDM() ? "" : playerHtml(state.handouts, listOpen), sig = JSON.stringify(state.handouts || []);
      box.hidden = !html;
      if (!html) { listSig = ""; box.innerHTML = ""; } else if (sig !== listSig) { listSig = sig; box.innerHTML = html; }
    }
  }
  async function show(button) {
    const say = t => { const s = $("#refShowStatus"); if (s) s.textContent = t; };
    try {
      const r = await send({ type: "showContent", url: button.dataset.show, shown: button.dataset.shown !== "1" });
      if (!r.ok) { say((typeof refusalText === "function" ? (await refusalText(r)).trim() : "") || "That could not be done."); return; }
      const reply = r.status === 200 ? await r.json().catch(() => ({})) : {};
      if (reply && reply.message) say(reply.message);
    } catch { say("Connection failed. Try again."); }
  }
  if (typeof document === "object" && typeof $ === "function" && $("#refShow")) {
    $("#refShow").addEventListener("click", ev => { const b = ev.target.closest && ev.target.closest("button[data-show]"); if (b) show(b); });
    if ($("#playerHandouts")) $("#playerHandouts").addEventListener("toggle", ev => {
      const d = ev.target; if (!d || !d.classList) return;
      if (d.classList.contains("ho-list")) { listOpen = d.open; return; }
      if (!d.classList.contains("ho-note") || !d.open || d.dataset.done) return;
      d.dataset.done = "1"; const url = d.dataset.text, out = d.querySelector(".note-body");
      out.textContent = "Loading...";
      getNote(url).then(text => { out.innerHTML = text ? md(text, { base: url }) : `<p class="hint">The handout could not be loaded.</p>`; });
    }, true);
  }
  return { render, relOf, kept, choices, barHtml, playerHtml };
})();
if (typeof module === "object" && module.exports) module.exports = Handouts;
// drawn with everything else a state update redraws (app.js renderAll), and when the DM opens another Reference note
if (typeof renderAll === "function") renderAll = (base => function () { base(); Handouts.render(); })(renderAll);
