// Diabolic VTT - what the DM gives or shows to players (the grant action, state.grants): a Library book, a handout, a picture,
// or a thing for a hero's inventory (the party ledger). The DM chooses who: all players, a group, or chosen heroes; nothing
// is sent until then. A player opens what is theirs in a reader over the screen (Close or Escape; the map stays where it was)
// and can reopen it any time; a picture just shown opens by itself.
const Given = (() => {
  const h = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const page = typeof document === "object" && typeof $ === "function";
  // the groups a DM can pick: the party's groups (state.teams: hero id -> number) and the groups sent into lairs (state.sent)
  function groupsOf(heroes, teams, sent) {
    const ids = new Set(heroes.map(s => s.id)), byTeam = new Map();
    for (const s of heroes) { const n = teams && teams[s.id]; if (n) byTeam.set(n, [...(byTeam.get(n) || []), s.id]); }
    return [...[...byTeam].sort((a, b) => a[0] - b[0]).map(([n, list]) => ({ label: "Group " + n, ids: list })),
      ...(sent || []).map(x => ({ label: "In " + (x.lair || "a lair"), ids: (x.heroes || []).filter(id => ids.has(id)) })).filter(x => x.ids.length)];
  }
  // the campaign picture an image on the DM's screen shows, as an address without the DM's key, or ""
  function pictureOf(src) {
    const s = String(src || "").replace(/^[a-z]+:\/\/[^/]+/i, "").replace(/[?#].*$/, "");
    return /^\/content\/.+\.(png|jpe?g|webp|gif)$/i.test(s) ? s : "";
  }
  const heroes = () => (state.sheets || []).filter(s => !s.role);
  const nameOf = id => (id === "*" ? "All players" : (heroes().find(s => s.id === id) || {}).name || "a hero");
  const mine = () => heroes().filter(s => mySheet(s));
  const gearOf = s => (typeof PartyLedger === "object" ? PartyLedger.gear(s) : []);
  const one = (kind, ref, label, show) => `<button type="button" class="mini" data-gv="choose" data-kind="${h(kind)}" data-ref="${h(ref)}"${show ? ' data-show="1"' : ""}>${h(label)}</button>`;
  // beside every "Give": "Show", which only opens it on the chosen screens
  const button = (kind, ref, label) => `<p class="gv-give">${one(kind, ref, "Show...", true)} ${one(kind, ref, label)}</p>`;
  async function ask(action) {
    try {
      const r = await send(action);
      if (!r.ok) return (typeof refusalText === "function" ? (await refusalText(r)).trim() : "") || "That could not be done.";
      const reply = r.status === 200 ? await r.json().catch(() => ({})) : {};
      return (reply && reply.message) || "";
    } catch { return "Connection failed. Try again."; }
  }

  // ---------- the DM's ----------
  let chosen = null; // what the open picker would give or show: { kind, ref }
  function choose(kind, ref, title, show) {
    chosen = { kind, ref, show: !!show };
    const groups = groupsOf(heroes(), state.teams, state.sent), everyone = kind !== "item" || !!show || heroes().length > 0;
    $("#audienceTitle").textContent = title;
    $("#audienceBody").innerHTML = (kind === "picture" ? `<img class="gv-cover" src="${h(typeof ContentKey === "object" ? ContentKey.src(ref) : ref)}" alt="">` : "") +
      `<label><input type="radio" name="gvTo" value="all" ${everyone ? "checked" : "disabled"}> All players</label>` +
      `<label><input type="radio" name="gvTo" value="group" ${groups.length ? "" : "disabled"}> A group <select id="gvGroup">${groups.map((g, i) => `<option value="${i}">${h(g.label + ": " + g.ids.map(nameOf).join(", "))}</option>`).join("")}</select></label>` +
      `<label><input type="radio" name="gvTo" value="some" ${heroes().length ? "" : "disabled"}> Chosen heroes</label><div class="gv-heroes">${heroes().map(s => `<label><input type="checkbox" value="${h(s.id)}"> ${h(s.name)}</label>`).join("")}</div>` +
      `<p id="audienceStatus" role="status" class="hint"></p>`;
    $("#audiencePlace").hidden = false;
    $("#audience").showModal();
  }
  async function confirmAudience() {
    const d = $("#audience"), say = t => { $("#audienceStatus").textContent = t; };
    const mode = (d.querySelector('input[name="gvTo"]:checked') || {}).value;
    const groups = groupsOf(heroes(), state.teams, state.sent);
    const to = mode === "all" ? "all" : mode === "group" ? (groups[Number($("#gvGroup").value)] || {}).ids : [...d.querySelectorAll(".gv-heroes input:checked")].map(i => i.value);
    if (!to || !to.length) return say("Choose who gets it.");
    const message = await ask({ type: "grant", kind: chosen.kind, ref: chosen.ref, to, ...(chosen.show ? { show: true } : {}) });
    if (message) say(message); else d.close();
  }
  const sigs = {};
  const draw = (el, sig, html) => { if (!el) return; el.hidden = !html; if (sigs[el.id] !== sig) { sigs[el.id] = sig; el.innerHTML = html; } };
  function renderDM() {
    const book = typeof LibraryPanel === "object" && LibraryPanel.chosen ? LibraryPanel.chosen() : "";
    draw($("#giveBook"), book, book ? button("book", book, "Give this book to players...") : "");
    const url = typeof refUrl === "string" ? refUrl : "", note = url && (catalog.notes || []).find(n => n.url === url && n.showable);
    draw($("#giveNote"), note ? url : "", note ? button("handout", url, "Give this handout to chosen players...") : "");
    const holders = name => heroes().flatMap(s => gearOf(s).filter(g => g.name === name).map(g => ({ s, g })));
    const list = (typeof RoomMaterials === "object" && RoomMaterials.items()) || [];
    draw($("#roomItems"), JSON.stringify([list, heroes().map(s => [s.id, s.name]), list.map(n => holders(n).map(x => [x.s.id, x.g.index, x.g.qty]))]), list.length ? `<h3>Items of this map</h3>` + list.map(n =>
      `<div class="gv-item"><b>${h(n)}</b>${button("item", n, "Give...")}` +
      holders(n).map(x => `<p class="hint">Held by ${h(x.s.name)} <button type="button" class="mini" data-gv="back" data-hero="${h(x.s.id)}" data-index="${x.g.index}" data-key="${h(x.g.key)}">Take back to the party</button></p>`).join("") + `</div>`).join("") : "");
    const held = (state.grants || []).filter(g => !g.peek);
    draw($("#givenList"), JSON.stringify([held, heroes().map(s => s.name)]), held.length ? `<details><summary>Given and shown to players (${held.length})</summary>` + held.map(g =>
      `<p>${h(g.name)}: <b>${h(nameOf(g.sheetId))}</b> <button type="button" class="mini" data-gv="take" data-id="${h(g.id)}">Take back</button></p>`).join("") + `</details>` : "");
  }

  // ---------- a player's ----------
  let open = "", seen = null;
  let unreadOpen = ""; // the story card that was not yet read when it opened here
  const done = new Set(); // what this screen has closed
  let autoKey = "", asked = []; // what opened the card by itself; the questions and fight there were at the last look
  function playerItems() {
    const granted = (state.granted || []).filter(g => !g.peek && g.kind === "book").map(g => ({ key: g.id, title: g.name, grant: g }));
    const carried = mine().flatMap(s => gearOf(s).map(g => ({ key: s.id + "/" + g.key + "/" + g.index, title: (g.qty > 1 ? g.qty + " x " : "") + g.name, hero: s.name, item: g })));
    return [...granted, ...carried];
  }
  // a story or a pinned note that was closed has been read: the next step of the story may follow
  const readDone = () => { const g = !isDM() && (state.granted || []).find(g => g.id === open && (g.kind === "story" || g.kind === "pin" || g.kind === "said")); if (g && !done.has(g.id)) { done.add(g.id); send({ type: "storyRead", connection, id: g.id }); } };
  const close = () => { readDone(); open = autoKey = ""; const d = $("#reader"); if (d.open) d.close(); };
  // what this player has to answer now, and the fight on the map on screen
  const waitingOn = () => (typeof Fight === "object" && typeof viewMap === "function" ? Fight.waitingOn(state, viewMap()) : []);
  // told in short pieces, a picture above each, and one big button: Next, then Done
  function pages(g, body) {
    const parts = String(g.words).match(/[^.!?\n]+(?:[.!?]+["”’)]*|\n|$)\s*/g) || [String(g.words)], pieces = [];
    for (let i = 0; i < parts.length; i += 2) pieces.push(parts.slice(i, i + 2).join("").trim());
    const pictures = (g.files && g.files.pictures) || [];
    let n = 0;
    const show = () => {
      const u = pictures[Math.min(n, pictures.length - 1)], last = n >= pieces.length - 1;
      body.innerHTML = (u ? `<img class="note-img" src="${h(typeof ContentKey === "object" ? ContentKey.src(u) : u)}" alt="${h(g.name)}">` : "") +
        `<p class="story-words">${h(pieces[n])}</p><button type="button" class="story-next">${last ? "Done" : "Next"}</button>`;
      body.querySelector(".story-next").onclick = () => { if (last) close(); else { n++; show(); } };
    };
    show();
  }
  async function read(key) {
    const x = playerItems().find(i => i.key === key) || (state.granted || []).filter(g => g.id === key).map(g => ({ key: g.id, title: g.name, grant: g }))[0]; if (!x) return;
    const unread = (state.granted || []).some(g => g.id === key && g.unread);
    if (unread && !isDM() && waitingOn().length) return; // it opens by itself once that is answered
    open = key;
    unreadOpen = unread ? key : "";
    const d = $("#reader"), body = $("#readerBody"), f = (x.grant && x.grant.files) || {};
    const card = (x.item && (state.itemCards || {})[String(x.item.name).toLowerCase()]) || {};
    $("#readerTitle").textContent = x.title;
    body.innerHTML = (f.cover ? `<img class="gv-cover" src="${h(typeof ContentKey === "object" ? ContentKey.src(f.cover) : f.cover)}" alt="Cover of ${h(x.title)}">` : "") +
      (x.item ? (card.art ? `<img class="gv-cover" src="${h(typeof ContentKey === "object" ? ContentKey.src(card.art) : card.art)}" alt="${h(x.item.name)}">` : "") + `<p>${h(card.text || x.item.note || (card.art ? "" : "Nothing is written about it."))}</p><p class="hint">Carried by ${h(x.hero)}.</p>` : `<div class="note-body">${f.text ? "Loading..." : ""}</div>`) +
      (f.pictures || []).map(u => `<img class="note-img" src="${h(typeof ContentKey === "object" ? ContentKey.src(u) : u)}" alt="${h(x.title)}">`).join("") +
      (x.grant && x.grant.words ? `<p>${h(x.grant.words)}</p>` : "");
    if (x.grant && x.grant.words && ["story", "pin", "said"].includes(x.grant.kind)) pages(x.grant, body);
    if (!d.open) d.showModal();
    body.scrollTop = 0;
    if (f.text) {
      const text = await getNote(f.text), out = body.querySelector(".note-body");
      if (open === key && out) out.innerHTML = text ? md(text, { base: f.text }) : `<p class="hint">It could not be loaded.</p>`;
    }
  }
  // the name, then its own button on the same line
  const row = x => `<p class="gv-mine"><span>${h(x.title)}</span> <button type="button" class="mini" data-gv="open" data-key="${h(x.key)}" aria-label="Open ${h(x.title)}">Open</button></p>`;
  // the Items part of a hero's panel and sheet: what the hero carries and what was given, each to open again
  function itemsHtml(heroId) {
    if (!heroes().some(s => s.id === heroId)) return "";
    const list = playerItems().filter(x => !x.hero || x.key.startsWith(heroId + "/"));
    return `<h3>Items</h3>` + (list.map(row).join("") || `<p class="hint">Nothing yet.</p>`);
  }
  // What is to be done with the card on this screen, and whether one may open: "read" when it was closed on another of this
  // player's screens, "wait" when something must be answered first (the card stays unread and opens again after).
  function cardNow(shown, openId, unreadId, busy) {
    if (openId && openId === unreadId) {
      const g = shown.find(x => x.id === openId);
      if (g && !g.unread) return "read";
      if (busy) return "wait";
    }
    return "";
  }
  // a question or a fight that was not there a moment ago: whatever card is up makes way for it
  const newAsk = (before, now) => now.some(x => !before.includes(x));
  // closes without telling the server that it was read
  const putAway = () => { open = unreadOpen = autoKey = ""; const d = $("#reader"); if (d.open) d.close(); };
  function renderPlayer() {
    const list = playerItems(), shown = state.granted || [];
    const places = ["#heroItems", "#sheetItems"].map(id => $(id)).filter(Boolean);
    const line = $("#storyNow");
    if (line) { line.textContent = state.storyNow || ""; line.hidden = !state.storyNow; }
    for (const el of places) { const html = itemsHtml(el.dataset.hero); if (el.dataset.sig !== html) { el.dataset.sig = html; el.innerHTML = html; } }
    if (open && ![...list.map(x => x.key), ...shown.map(g => g.id)].includes(open)) close(); // taken back while it was being read
    const asks = waitingOn(), busy = asks.length > 0, arrived = newAsk(asked, asks);
    asked = asks;
    const what = cardNow(shown, open, unreadOpen, busy);
    if (what === "read") { done.add(open); putAway(); }
    else if (what === "wait" || (arrived && $("#reader").open)) {
      if (autoKey && seen) seen.delete(autoKey); // a card that opened by itself comes back afterwards
      putAway();
    }
    // What is given or shown opens by itself: a book, a map or a picture when it arrives (an item when it has a card with a
    // picture). What was there when this screen joined does not, apart from something shown a moment ago.
    const now = new Map(); // what would open -> the entry
    for (const g of state.granted || []) now.set(g.id, g.id);
    for (const x of list) if (x.item && ((state.itemCards || {})[String(x.item.name).toLowerCase()] || {}).art) now.set(x.hero + "/" + x.item.name, x.key);
    // A story not yet read opens however late the screen joined; several are read one after another.
    const unread = (state.granted || []).filter(g => g.unread && !done.has(g.id));
    const justShown = k => (state.granted || []).some(g => g.id === k && (g.peek || g.kind === "picture") && Date.now() - g.at < 30000);
    if (busy) { seen = seen || new Set([...now.keys()].filter(k => !justShown(k))); return; } // nothing opens over a question or a fight
    let fresh = [...now].filter(([k]) => seen ? !seen.has(k) : justShown(k));
    if (unread.length && !$("#reader").open) fresh = [[unread[0].id, unread[0].id]];
    seen = new Set(now.keys());
    if (fresh.length) { autoKey = fresh[fresh.length - 1][0]; read(fresh[fresh.length - 1][1]); }
  }
  function render() { if (!page || !state.sheets) return; if (isDM()) renderDM(); else renderPlayer(); }
  if (page) {
    // a book or a note opened under Library or Reference draws no state update: its give button follows what is on show
    const watch = new MutationObserver(() => { if (isDM() && state.sheets) renderDM(); });
    for (const id of ["#libraryBookHead", "#refNotes"]) if ($(id)) watch.observe($(id), { childList: true });
    $("#readerClose").addEventListener("click", close);
    // closed by Escape. The event comes late: when the next card is already up, it is about the one before and says nothing.
    $("#reader").addEventListener("close", () => { if ($("#reader").open) return; readDone(); open = unreadOpen = autoKey = ""; });
    $("#audienceClose").addEventListener("click", () => $("#audience").close());
    $("#audienceShow").addEventListener("click", confirmAudience);
    document.addEventListener("click", ev => {
      const b = ev.target.closest && ev.target.closest("button[data-gv]");
      if (b) {
        const act = b.dataset.gv;
        if (act === "open") return read(b.dataset.key);
        if (act === "choose") return choose(b.dataset.kind, b.dataset.ref, b.dataset.show ? "Show to" : b.dataset.kind === "item" ? "Give " + b.dataset.ref + " to" : "Give to", !!b.dataset.show);
        if (act === "take") return ask({ type: "grantTake", id: b.dataset.id });
        if (act === "back") return ask({ type: "partyPut", sheetId: b.dataset.hero, index: Number(b.dataset.index), key: b.dataset.key });
        return;
      }
      // a campaign picture the DM clicks, outside buttons and the map, asks who is to see it
      const img = ev.target.closest && ev.target.closest("img");
      if (!img || !isDM() || img.closest("button, a, label, #board, #palette, #initBar, #tokCard, #audience, #reader, #mapError")) return;
      const url = pictureOf(img.getAttribute("src"));
      if (url) choose("picture", url, "Show this picture to", true);
    });
  }
  return { render, choose, chosen: () => chosen, groupsOf, pictureOf, itemsHtml, read, cardNow, newAsk, row };
})();
if (typeof module === "object" && module.exports) module.exports = Given;
if (typeof renderAll === "function") renderAll = (base => function () { base(); Given.render(); })(renderAll);
