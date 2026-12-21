// Diabolic VTT - the Library (campaign.json "library", server.js checkedLibrary). Only a campaign whose campaign.json has the
// key has it; without it nothing here is drawn on any screen.
//   DM    the Scene panel's Library: a gallery of book covers. The players roll; the DM types the result and the book with that
//         discovery number is highlighted as a suggestion, or chooses any cover. Choosing opens the book here, for the DM only:
//         its cover, discovery number and rarity, the rolls its notes name (each line as written, with its heading; a table with
//         a DC column gives one per row; nothing when the notes name none), and the manuscript (the lore), the DM reference, the
//         reward and the rule notes. A roll's Use button fills the Dice & Checks label; the DM picks the dice and presses Roll.
//         The buttons show the book to the players (cover and title), show it as located (found but not reachable yet), share
//         its manuscript text, or hide it again. The server decides; a player can do none of it (403 DM_REQUIRED).
//   player  "Found books" under My hero: each book shown, its cover and title, "Located" while it cannot be reached, and its
//         manuscript to read once the DM shares it (state.libraryShelf). Nothing before the first book is shown.
// rollEntries, cleanText, rollLabel, suggest and shelfHtml are pure (tested with notes.js in tests/library-picker.test.js).
const LibraryPanel = (() => {
  const h = v => String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  // note text as plain words: [[Note|Label]] -> Label, [[Note]] -> Note, bold and italic marks and code ticks dropped
  const cleanText = s => String(s ?? "").replace(/!\[\[[^\]]*\]\]/g, "").replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2").replace(/\[\[([^\]]+)\]\]/g, (_, t) => t.split("#").pop())
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\*\*|__|`/g, "").replace(/(^|\W)[*_](\S[^*_]*?)[*_](?=\W|$)/g, "$1$2").replace(/\s+/g, " ").trim();
  const cells = row => row.trim().replace(/^\||\|\s*$/g, "").replace(/\\\|/g, "\u0001").split("|").map(c => cleanText(c.replace(/\u0001/g, "|")));
  // the words for the Dice & Checks label: the clause that names the DC (or the start of the line), at most 80 characters
  function rollLabel(text, dc) {
    let t = cleanText(text);
    if (dc) { const clause = t.split(/(?<=[.;:])\s+/).find(c => new RegExp("\\bDC\\s*" + dc + "\\b").test(c)); if (clause) t = clause.replace(/[.;:]$/, ""); }
    return t.length > 80 ? t.slice(0, 79).trimEnd() + "…" : t;
  }
  // The rolls a note names: [{ heading, text, dc, label }]. A line that names a check, a save, a DC or dice (notes.js DICE_LINE,
  // as the room dice guide) as written; a table whose header has a "DC" column gives one per row, "<first cell> DC <n>". dc is
  // the number written after "DC" (or in the DC column), never worked out.
  function rollEntries(text) {
    const out = [], lines = stripFront(text).split("\n");
    let heading = "";
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (/^#{1,4}\s/.test(l)) { heading = cleanText(l.replace(/^#+\s*/, "")); continue; }
      if (/^\s*\|/.test(l)) {
        const rows = []; while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(lines[i++]); i--;
        const head = cells(rows[0]), dcCol = head.findIndex(c => /^dc$/i.test(c));
        for (const r of rows.slice(1)) {
          if (/^\s*\|[\s|:-]+\|\s*$/.test(r)) continue;
          const c = cells(r);
          if (dcCol >= 0 && /^\d{1,2}$/.test(c[dcCol] || "")) {
            const dc = Number(c[dcCol]), rest = c.filter((_, k) => k !== dcCol).filter(Boolean);
            out.push({ heading, text: `${c[0]} DC ${dc}${rest.length > 1 ? " · " + rest.slice(1).join(" · ") : ""}`, dc, label: rollLabel(`${c[0]} DC ${dc}`, dc) });
          } else if (DICE_LINE.test(r)) {
            const text = c.filter(Boolean).join(" · "), m = text.match(/\bDC\s*(\d{1,2})\b/), dc = m ? Number(m[1]) : null;
            const cell = dc ? c.find(x => new RegExp("\\bDC\\s*" + dc + "\\b").test(x)) : c[0];
            out.push({ heading, text, dc, label: rollLabel(cell || text, dc) });
          }
        }
        continue;
      }
      if (DICE_LINE.test(l)) {
        const text = cleanText(l.replace(/^\s*(?:[-*+]|\d+\.)\s+/, "").replace(/^>\s?/, "")), m = text.match(/\bDC\s*(\d{1,2})\b/), dc = m ? Number(m[1]) : null;
        if (text) out.push({ heading, text, dc, label: rollLabel(text, dc) });
      }
    }
    return out;
  }
  // the book whose discovery number is the roll, or null
  const suggest = (books, roll) => { const n = Number(roll); return Number.isInteger(n) ? (books || []).find(b => b.discovery === n) || null : null; };
  // "Roll 17 · Common", or the source where a book has no discovery number: "A gift · Common"
  const meta = b => [b.discovery ? "Roll " + b.discovery : b.source || "", b.rarity || ""].filter(Boolean).join(" · ");
  // Where a book is shelved: the rooms of the campaign's materials that list it, the ones with the fewest books first (a
  // directory that lists every book is not where any of them stands). [{ name, warded }]
  function shelvesOf(rooms, id) {
    const listing = Object.entries(rooms || {}).filter(([, r]) => (r.books || []).includes(id)), least = Math.min(...listing.map(([, r]) => r.books.length));
    return listing.filter(([, r]) => r.books.length === least).map(([name, r]) => ({ name, warded: !!r.warded }));
  }
  // where the DM is told a book is: the campaign's own words for it, else the room that shelves it
  const placeOf = (materials, id) => !materials ? "" : (materials.places || {})[id] || shelvesOf(materials.rooms, id).map(s => s.name).join(", ");
  // What the DM is told of a rolled book in a library room, and what can be done with it here: { text, ops: [[op, label]] }.
  // A search in any library room finds any book: it is recovered in the room that shelves it, and only located from another
  // room or behind a ward.
  function rollResult(book, shelves, room, entry) {
    if (!shelves.length) return { text: "", ops: [] };
    const here = shelves.some(s => s.name === room), warded = shelves.some(s => s.warded);
    const where = "Shelved in " + shelves.map(s => s.name).join(", ") + (here ? " (this room)" : "") + (warded ? ", behind a ward" : "") + ".";
    if (entry && !entry.located) return { text: where + " Already found: a second find follows the duplicate rule.", ops: [] };
    const locate = entry ? [] : [["locate", "Mark as Located"]];
    if (!here) return { text: where + (entry ? " Already marked as Located: recover it in that room." : ""), ops: locate };
    return { text: where + (warded ? " Recover it only once the ward is open." : ""), ops: [["show", "Recover"], ...(warded ? locate : [])] };
  }
  // the player's shelf: { title, books: [{ title, cover, located, text? }] }
  function shelfHtml(shelf) {
    const books = (shelf && shelf.books) || [];
    return `<details class="pj lib-shelf"${shelfOpen ? " open" : ""}><summary>${h((shelf && shelf.title) || "Library")}: found books (${books.length})</summary>` +
      books.map(b => `<div class="lib-shelf-book"><img class="lib-shelf-cover" src="${h(typeof ContentKey === "object" ? ContentKey.src(b.cover) : b.cover)}" alt="" loading="lazy">` +
        `<div><b>${h(b.title)}</b>${b.located ? `<p class="hint">Located: it cannot be reached yet.</p>` : ""}` +
        (b.text ? `<details class="lib-read" data-text="${h(b.text)}"><summary>Read the manuscript</summary><div class="note-body"></div></details>` : "") + `</div></div>`).join("") + `</details>`;
  }

  // ---------- the page ----------
  let chosen = "", suggested = "", shelfOpen = false, gallerySig = "", headSig = "", shelfSig = "", bodyFor = "";
  const lib = () => (typeof catalog === "object" && catalog && catalog.library) || null;
  const foundList = () => ((typeof state === "object" && state && state.library) || {}).found || [];
  function render() {
    if (typeof document !== "object" || typeof $ !== "function") return;
    const box = $("#libraryBox"), shelf = $("#playerLibrary");
    const L = isDM() ? here(lib()) : null;
    if (box) box.hidden = !L;
    if (shelf) { const s = !isDM() && state.libraryShelf; shelf.hidden = !s; if (!s) { shelfSig = ""; shelf.innerHTML = ""; } else drawShelf(shelf, s); }
    if (!L || !box) return;
    $("#libraryTitle").textContent = L.title && L.title !== "Library" ? L.title : "";
    if (chosen && !lib().books.some(b => b.id === chosen)) { chosen = ""; bodyFor = ""; $("#libraryBookBody").innerHTML = ""; }
    const found = foundList(), sig = JSON.stringify([L.books.map(b => b.id + b.cover), found, chosen, suggested]);
    if (sig !== gallerySig) { gallerySig = sig; drawGallery(L, found); }
    drawHead(lib(), found);
    drawRoll(found);
  }
  // the rolled book's place, with what can be done about it in this room
  function drawRoll(found) {
    const box = $("#libraryRollResult"), R = typeof RoomMaterials === "object" ? RoomMaterials : null;
    const book = suggested && R && R.mapped() ? lib().books.find(b => b.id === suggested) : null;
    const map = book && (catalog.maps || []).find(m => m.url === viewMap());
    const out = book ? rollResult(book, shelvesOf(catalog.roomMaterials.rooms, book.id), map && map.name, found.find(e => e.id === book.id)) : null;
    const html = !out || !out.text ? "" : `<p><b>${h(book.title)}</b>. ${h(out.text)}</p>` + out.ops.map(([op, label]) => `<button type="button" class="mini" data-roll-op="${op}" data-book="${h(book.id)}">${h(label)}</button> `).join("") +
      `<button type="button" class="mini" data-roll-open="${h(book.id)}">Open this book</button>`;
    box.hidden = !html;
    if (box.innerHTML !== html) box.innerHTML = html;
  }
  // The Library of the map on screen (room-materials.js): the books that belong there, those already shown to the players and
  // the one a roll just found. null (no section) where no book belongs, none has been found and the room rolls for none.
  let openMap = null;
  function here(L) {
    const R = typeof RoomMaterials === "object" ? RoomMaterials : null;
    if (!L || !R) return L;
    const vm = viewMap(), moved = vm !== openMap; openMap = vm;
    if (moved) {
      suggested = ""; $("#libraryStatus").textContent = ""; $("#libraryRoll").value = "";
      if (chosen && !R.of("books", chosen)) { chosen = ""; bodyFor = ""; headSig = ""; $("#libraryBookHead").innerHTML = ""; $("#libraryBookBody").innerHTML = ""; }
    }
    if (!R.active()) return L;
    const books = L.books.filter(b => R.of("books", b.id));
    return books.length || chosen || R.has("books") ? { ...L, books } : null;
  }
  function statusOf(found, id) { const e = found.find(x => x.id === id); return !e ? "" : e.located ? "Located" : e.text ? "Shown, text shared" : "Shown"; }
  function shelfLine(id, tag) {
    const place = placeOf(typeof catalog === "object" && catalog && catalog.roomMaterials, id);
    return place ? `<${tag} class="lib-place">Shelf: ${h(place)}</${tag}>` : "";
  }
  function drawGallery(L, found) {
    const focused = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.book : "";
    $("#libraryCovers").innerHTML = L.books.map(b => {
      const st = statusOf(found, b.id);
      return `<button type="button" class="lib-cover${b.id === suggested ? " suggested" : ""}" data-book="${h(b.id)}" aria-pressed="${b.id === chosen}">` +
        `<img src="${h(typeof ContentKey === "object" ? ContentKey.src(b.cover) : b.cover)}" alt="" loading="lazy"><span class="lib-cap"><b>${h(b.title)}</b><small>${h(meta(b))}${st ? " · " + h(st) + (st === "Located" ? ": recover it here" : "") : ""}</small>${shelfLine(b.id, "small")}</span></button>`;
    }).join("");
    if (focused) { const again = [...$("#libraryCovers").querySelectorAll("button")].find(x => x.dataset.book === focused); if (again) again.focus(); }
  }
  function drawHead(L, found) {
    const b = L.books.find(x => x.id === chosen), head = $("#libraryBookHead");
    const sig = JSON.stringify([chosen, found.find(x => x.id === chosen) || null]);
    if (sig === headSig) return; headSig = sig;
    if (!b) { head.innerHTML = ""; return; }
    const e = found.find(x => x.id === b.id);
    head.innerHTML = `<div class="lib-book-head"><img class="lib-book-cover" src="${h(typeof ContentKey === "object" ? ContentKey.src(b.cover) : b.cover)}" alt="Cover of ${h(b.title)}">` +
      `<div><h4>${h(b.title)}</h4><p class="hint">${h(meta(b)) || "No discovery number"}</p>${shelfLine(b.id, "p")}` +
      `<p><b>Players:</b> ${e ? (e.located ? "located, not yet reachable" : e.text ? "cover, title and text shown" : "cover and title shown") : "not shown"}</p>` +
      `<div class="lib-actions">` +
      `<button type="button" class="mini" data-op="show"${e && !e.located ? " disabled" : ""}>Show to players</button>` +
      `<button type="button" class="mini" data-op="locate"${e && e.located ? " disabled" : ""} title="Found, but it cannot be reached yet: the players see its cover and title, marked Located">Show as located</button>` +
      (b.manuscript ? `<button type="button" class="mini" data-op="${e && e.text ? "unshare" : "share"}"${!e || e.located ? " disabled" : ""}>${e && e.text ? "Stop sharing the text" : "Share the manuscript text"}</button>` : "") +
      `<button type="button" class="mini" data-op="hide"${e ? "" : " disabled"}>Hide again</button></div>` +
      `<p id="libraryBookStatus" role="status" class="hint">${e ? "Already on the players' shelf: a second find follows the campaign's duplicate rule." : ""}</p></div></div>`;
  }
  // the chosen book's notes, fetched once per choice: the rolls they name first, then each note in its own fold
  async function drawBody(b) {
    const body = $("#libraryBookBody"), L = lib(); bodyFor = b.id;
    const parts = [["manuscript", "Lore: the manuscript", b.manuscript], ["reference", "DM reference", b.reference], ["reward", "Reward", b.reward],
      ...[...(b.rules || []), ...((L && L.rules) || [])].filter((u, i, all) => all.indexOf(u) === i).map(u => ["rules", "Rules: " + decodeURIComponent(u.split("/").pop()).replace(/\.md$/i, ""), u])].filter(p => p[2]);
    body.innerHTML = `<p class="hint">Loading the book's notes...</p>`;
    const texts = await Promise.all(parts.map(p => getNote(p[2])));
    if (bodyFor !== b.id) return;
    const rolls = parts.map((p, i) => ({ part: p, list: texts[i] ? rollEntries(texts[i]) : [] })).filter(x => x.list.length);
    let html = "";
    if (rolls.length) html += `<details class="lib-rolls" open><summary><b>Rolls</b></summary><p class="hint">As the notes write them. Use fills the Dice &amp; Checks label; choose the dice and modifier there.</p>` +
      rolls.map(r => `<h5>${h(r.part[1])}</h5><ul>` + r.list.map(x => `<li>${x.heading ? `<small>${h(x.heading)}</small> ` : ""}${h(x.text)} <button type="button" class="mini" data-roll="${h(x.label)}" title="Fill the Dice &amp; Checks label">Use</button></li>`).join("") + `</ul>`).join("") + `</details>`;
    html += parts.map((p, i) => `<details class="lib-note"${p[0] === "manuscript" ? " open" : ""}><summary><b>${h(p[1])}</b></summary>${texts[i] ? refNoteHtml(texts[i], p[2]) : `<p class="hint">This note could not be loaded.</p>`}</details>`).join("");
    body.innerHTML = html || `<p class="hint">This book lists no notes.</p>`;
  }
  function choose(id) {
    const L = lib(), b = L && L.books.find(x => x.id === id); if (!b) return;
    chosen = id; headSig = ""; render(); drawBody(b);
  }
  async function act(op) {
    const b = lib() && lib().books.find(x => x.id === chosen); if (!b) return;
    const say = t => { const s = $("#libraryBookStatus"); if (s) s.textContent = t; };
    try {
      const r = await send({ type: "libraryBook", book: b.id, op });
      if (!r.ok) { say((await refusalText(r)).trim() || "That could not be done."); return; }
      const reply = r.status === 200 ? await r.json().catch(() => ({})) : {};
      if (reply && reply.message) say(reply.message);
    } catch { say("Connection failed. Try again."); }
  }
  function findRoll() {
    const L = lib(); if (!L) return;
    const v = $("#libraryRoll").value.trim(), b = suggest(L.books, v), status = $("#libraryStatus");
    suggested = b ? b.id : ""; gallerySig = ""; render();
    if (!v) { status.textContent = "Type the players' roll first."; return; }
    status.textContent = b ? `Roll ${v}: ${b.title} (suggested; any cover can be chosen).` : `No book has discovery number ${v}. Choose a cover.`;
    if (b) { const btn = [...$("#libraryCovers").querySelectorAll("button")].find(x => x.dataset.book === b.id); if (btn) { btn.focus(); btn.scrollIntoView({ block: "nearest" }); } }
  }
  function drawShelf(box, s) {
    const sig = JSON.stringify(s); if (sig === shelfSig) return; shelfSig = sig;
    box.innerHTML = shelfHtml(s);
  }
  if (typeof document === "object" && typeof $ === "function" && $("#libraryBox")) {
    $("#libraryCovers").addEventListener("click", ev => { const b = ev.target.closest("button[data-book]"); if (b) choose(b.dataset.book); });
    $("#libraryFind").addEventListener("click", findRoll);
    $("#libraryRollResult").addEventListener("click", async ev => {
      const open = ev.target.closest("button[data-roll-open]"), b = ev.target.closest("button[data-roll-op]");
      if (open) return choose(open.dataset.rollOpen);
      if (b) { const r = await send({ type: "libraryBook", book: b.dataset.book, op: b.dataset.rollOp }); if (!r.ok) $("#libraryStatus").textContent = (await refusalText(r)).trim() || "That could not be done."; }
    });
    $("#libraryRoll").addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); findRoll(); } });
    $("#libraryBookHead").addEventListener("click", ev => { const b = ev.target.closest("button[data-op]"); if (b && !b.disabled) act(b.dataset.op); });
    $("#libraryBookBody").addEventListener("click", ev => {
      const j = ev.target.closest && ev.target.closest("button.hjump[data-jump]"); if (j) { ev.preventDefault(); jumpToHeading(j, $("#libraryBookBody")); return; }
      const r = ev.target.closest && ev.target.closest("button[data-roll]"); if (!r) return;
      const guide = $("#dmDiceGuide"), fold = guide && guide.querySelector("details");
      $("#dmDiceLabel").value = r.dataset.roll; if (fold) fold.open = true;
      $("#dmDiceStatus").textContent = "Filled from the Library: choose the dice and modifier, then Roll dice.";
      $("#dmDiceExpr").focus(); if (guide) guide.scrollIntoView({ block: "start" });
    });
    $("#playerLibrary").addEventListener("toggle", ev => {
      const d = ev.target; if (!d || !d.classList) return;
      if (d.classList.contains("lib-shelf")) { shelfOpen = d.open; return; }
      if (!d.classList.contains("lib-read") || !d.open || d.dataset.done) return;
      d.dataset.done = "1"; const url = d.dataset.text, out = d.querySelector(".note-body");
      out.textContent = "Loading...";
      getNote(url).then(text => { out.innerHTML = text ? md(text, { base: url }) : `<p class="hint">The text could not be loaded.</p>`; });
    }, true);
  }
  return { chosen: () => chosen, placeOf, shelvesOf, rollResult, render, rollEntries, rollLabel, cleanText, suggest, shelfHtml, meta };
})();
if (typeof module === "object" && module.exports) module.exports = LibraryPanel;
// drawn with everything else a state update redraws (app.js renderAll)
if (typeof renderAll === "function") renderAll = (base => function () { base(); LibraryPanel.render(); })(renderAll);
