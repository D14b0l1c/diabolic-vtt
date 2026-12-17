// Diabolic VTT - the Guide. A player's, read only, under My hero: the notes the campaign keeps for its players, as the server
// lists them in the player's catalog (catalog.notes: the notes under "Player Guide" and the campaign.json "extraNotes" open to
// players), each opened in a reader here. A handout the DM has shown is under Handouts and not listed twice, but a link to it
// opens here like any other.
// The reader is the DM's Reference reader (notes.js refNoteHtml), told what this screen may have:
//   a [[#Heading]] link opens that section and scrolls to it; a [[Note]] or [[Note#Heading]] link opens that note (at that
//   heading) when the catalog has it; a link to anything else is plain words, with no address in the page;
//   a picture is drawn only where it is under "Player Guide" or one the DM has shown (state.handouts).
// Nothing is asked of the server that a player's screen is refused, and a campaign with no player notes has no Guide.
// list, pictures, may, readerOptions, listHtml and noteHtml are pure (tests/player-guide.test.js).
const PlayerGuide = (() => {
  const h = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const GUIDE_DIR = "player guide/", MAIN = /^player(?:'?s)? guide$/i;
  // the campaign path an address names, in lower case ("/content/Player%20Guide/A.md" gives "player guide/a.md"), or ""
  function relOf(url) {
    const s = String(url ?? "").replace(/[?#].*$/, "");
    if (!s.startsWith("/content/")) return "";
    try { const rel = s.slice(9).split("/").map(decodeURIComponent).join("/").toLowerCase(); return /(^|\/)\.\.?(\/|$)|\\/.test(rel) ? "" : rel; } catch { return ""; }
  }
  const noteList = cat => ((cat && cat.notes) || []).filter(n => n && typeof n.name === "string" && typeof n.url === "string" && /\.md$/.test(relOf(n.url)));
  const shown = handouts => (Array.isArray(handouts) ? handouts : []).filter(e => e && typeof e.url === "string");
  // The notes the Guide lists: [{ name, url }]. The main guide first (the note named "Player Guide" or "Player's Guide"), then
  // the other notes of the "Player Guide" folder by name, then the campaign's other player notes in the catalog's order.
  function list(cat, handouts) {
    const out = new Set(shown(handouts).map(e => relOf(e.url))), seen = new Set(), guide = [], rest = [];
    for (const n of noteList(cat)) {
      const rel = relOf(n.url);
      if (out.has(rel) || seen.has(rel)) continue;
      seen.add(rel);
      (rel.startsWith(GUIDE_DIR) ? guide : rest).push({ name: n.name, url: n.url });
    }
    guide.sort((a, b) => (MAIN.test(b.name) - MAIN.test(a.name)) || a.name.localeCompare(b.name));
    return [...guide, ...rest];
  }
  // the pictures the DM has shown, by file name, for a note's ![[Picture.png]]: [{ name, url }]
  function pictures(handouts) {
    const out = [], seen = new Set();
    const add = u => { const rel = relOf(u), name = rel.split("/").pop(); if (rel && /\.(png|jpe?g|webp|gif)$/.test(name) && !seen.has(name)) { seen.add(name); out.push({ name, url: u.replace(/[?#].*$/, "") }); } };
    for (const e of shown(handouts)) { if (e.kind === "picture") add(e.url); for (const u of Array.isArray(e.pictures) ? e.pictures : []) if (typeof u === "string") add(u); }
    return out;
  }
  // whether this screen may ask for a campaign file: one under "Player Guide", a note of its catalog, or something the DM has shown
  function may(url, cat, handouts) {
    const rel = relOf(url);
    if (!rel) return false;
    return rel.startsWith(GUIDE_DIR) || noteList(cat).some(n => relOf(n.url) === rel) || shown(handouts).some(e => relOf(e.url) === rel) || pictures(handouts).some(p => relOf(p.url) === rel);
  }
  // what the reader tells the note renderer (notes.js inline)
  const readerOptions = (cat, handouts) => ({ notes: noteList(cat), pictures: pictures(handouts), may: url => may(url, cat, handouts) });
  const listHtml = (notes, openUrl) => notes.map(n => `<button type="button" class="mini" data-guide="${h(n.url)}" aria-pressed="${n.url === openUrl}">${h(n.name)}</button>`).join("");
  const noteHtml = (text, url, cat, handouts) => refNoteHtml(text, url, readerOptions(cat, handouts));

  // ---------- the page ----------
  let folded = true, listSig = "", openUrl = "", built = false;
  const cat = () => (typeof catalog === "object" && catalog) || {};
  const handouts = () => (typeof state === "object" && state && state.handouts) || [];
  const part = q => $("#playerGuide").querySelector(q);
  function render() {
    if (typeof document !== "object" || typeof $ !== "function") return;
    const box = $("#playerGuide"); if (!box) return;
    const notes = isDM() ? [] : list(cat(), handouts());
    // an open note the players no longer have (a handout taken back) is closed
    if (openUrl && (isDM() || !may(openUrl, cat(), handouts()))) openUrl = "";
    if (!notes.length && !openUrl) { box.hidden = true; if (built) { built = false; listSig = ""; box.innerHTML = ""; } return; }
    box.hidden = false;
    if (!built) {
      built = true; listSig = "";
      box.innerHTML = `<details class="pj pg"${folded ? "" : " open"}><summary></summary><p class="hint">The campaign's notes for players. Choose one to read it here.</p>` +
        `<div class="pg-list" role="group" aria-label="Guide notes"></div>` +
        `<div class="pg-reader" hidden><h4 class="pg-title" tabindex="-1"></h4><div class="pg-body"></div><button type="button" class="mini" data-guide-close>Close this note</button></div></details>`;
    }
    const sig = JSON.stringify([notes, openUrl]);
    if (sig !== listSig) {
      listSig = sig;
      const focused = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.guide : "";
      part("summary").textContent = `Guide (${notes.length})`;
      part(".pg-list").innerHTML = listHtml(notes, openUrl);
      if (focused) { const again = [...part(".pg-list").querySelectorAll("button")].find(b => b.dataset.guide === focused); if (again) again.focus(); }
    }
    if (!openUrl) { part(".pg-reader").hidden = true; part(".pg-body").innerHTML = ""; }
  }
  // open a note of the catalog in the reader; jump: the heading to show (a headingKey), otherwise its start
  async function open(url, jump) {
    const note = noteList(cat()).find(n => n.url === url);
    if (!note || isDM()) return false;
    openUrl = url; folded = false; render();
    const reader = part(".pg-reader"), body = part(".pg-body"), title = part(".pg-title");
    part("details").open = true; reader.hidden = false;
    title.textContent = note.name; body.innerHTML = `<p class="hint">Loading...</p>`;
    const text = await getNote(url);
    if (openUrl !== url || !built) return false;
    body.innerHTML = text ? noteHtml(text, url, cat(), handouts()) : `<p class="hint">This note could not be loaded.</p>`;
    const first = body.querySelector("details.stage"); if (first) first.open = true; // a contents list is there to be read
    title.focus({ preventScroll: true });
    if (!jump || !jumpToHeading({ dataset: { jump } }, body)) reader.scrollIntoView({ block: "start" });
    return true;
  }
  function close() {
    const was = openUrl; openUrl = ""; render();
    const back = [...part(".pg-list").querySelectorAll("button")].find(b => b.dataset.guide === was) || part("summary");
    if (back) back.focus();
  }
  if (typeof document === "object" && typeof $ === "function" && $("#playerGuide")) {
    $("#playerGuide").addEventListener("click", ev => {
      const at = q => ev.target.closest && ev.target.closest(q);
      const pick = at("button[data-guide]"); if (pick) return void open(pick.dataset.guide);
      if (at("button[data-guide-close]")) return close();
      const j = at("button.hjump[data-jump]"); if (j) { ev.preventDefault(); return void jumpToHeading(j, part(".pg-body")); }
      // a link to another note: opened here when the catalog still has it, otherwise nothing is asked for
      const a = at("a.wl[data-note]"); if (a) { ev.preventDefault(); open(a.dataset.note, a.dataset.jump); }
    });
    $("#playerGuide").addEventListener("toggle", ev => { if (ev.target && ev.target.classList && ev.target.classList.contains("pg")) folded = !ev.target.open; }, true);
  }
  return { render, open, relOf, list, pictures, may, readerOptions, listHtml, noteHtml };
})();
if (typeof module === "object" && module.exports) module.exports = PlayerGuide;
// drawn with everything else a state update redraws (app.js renderAll)
if (typeof renderAll === "function") renderAll = (base => function () { base(); PlayerGuide.render(); })(renderAll);
