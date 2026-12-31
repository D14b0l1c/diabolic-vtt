// Diabolic VTT - what the DM gives or shows to players (the grant action, state.grants): a Library book, a handout, a picture,
// or a thing for a hero's inventory (the party ledger). The DM chooses who: all players, a group, or chosen heroes; nothing
// is sent until then. What arrives for a player shows as one card beside the map (one press closes it; the others wait their
// turn); a player opens what is theirs again in a reader over the screen (Close or Escape; the map stays where it was).
// A candy or an Essence card opens by itself in that reader, the way a book does, one after the other.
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
    const items = state.heldShows || []; // what a hero carries and has a picture: shown from any map
    draw($("#heldShow"), JSON.stringify(items), items.map(n => `<p class="gv-give"><button type="button" class="mini" data-gv="showall" data-name="${h(n)}">Show the ${h(n)} to everyone</button></p>`).join(""));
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
  // What a player is told (a story, a spoken line, a pinned note) or given shows as one card beside the map: never over it,
  // one at a time, closed with one press; the rest wait their turn. The card steps aside while something must be answered
  // or a fight is on, and comes back after. Everything stays in the Journal or under Items, where it opens in the reader.
  const TOLD = ["story", "pin", "said"];
  let open = "";                 // what the reader shows (opened by hand)
  const done = new Set();        // cards this screen has closed
  let seen = null, forHero = ""; // what has been on this screen before, and the hero it was for
  let things = [];               // what has just arrived that is not words: { k, key, title }
  let first = "";                // the card a press asked for goes first
  function playerItems() {
    const granted = (state.granted || []).filter(g => !g.peek && g.kind === "book").map(g => ({ key: g.id, title: g.name, grant: g }));
    const carried = mine().flatMap(s => gearOf(s).map(g => ({ key: s.id + "/" + g.key + "/" + g.index, title: (g.qty > 1 ? g.qty + " x " : "") + g.name, hero: s.name, item: g })));
    return [...granted, ...carried];
  }
  const words = text => String(text).split(/\n\s*\n/).map(p => p.trim()).filter(Boolean).map(p => "<p>" + h(p).replace(/\n/g, "<br>") + "</p>").join("");
  const unreadTold = granted => (granted || []).filter(g => TOLD.includes(g.kind) && g.unread).sort((a, b) => (a.at || 0) - (b.at || 0));
  // A screen that joins (or takes another hero) with several cards unread is shown the newest only: the older ones are in
  // the Journal already and are not opened one after another.
  // An answer or a result ("said") from before is never replayed to a screen that joins: only the newest story or note.
  function onJoin(granted) { const unread = unreadTold(granted), show = unread.filter(g => g.kind !== "said").slice(-1); return { show, skip: unread.filter(g => !show.includes(g)) }; }
  // the cards waiting, in the order they are shown: words not yet read, oldest first, then what has just arrived
  function cardQueue(granted, closed, arrived, wanted) {
    const told = unreadTold(granted).filter(g => !closed.has(g.id)).map(g => ({ id: g.id, grant: g }));
    if (wanted) told.sort((a, b) => (b.id === wanted) - (a.id === wanted));
    return [...told, ...(arrived || []).map(t => ({ id: "thing:" + t.k, thing: t }))];
  }
  // one card: its words whole (they scroll inside the card), and one button that closes it
  function cardHtml(c, waiting) {
    const more = waiting > 0 ? " (" + waiting + " more)" : "";
    if (c.thing && c.thing.reveal) return (typeof CardReveal === "object" ? CardReveal.html(c.thing.reveal) : "") + "<button type=\"button\" class=\"tell-ok\" data-gv=\"card-ok\" data-id=\"" + h(c.id) + "\">OK" + more + "</button>";
    // something shown to the table (an item's card, a picture): the picture and its words at once, and one button
    const shown = c.thing && c.thing.shown, face = shown && !(shown.files || {}).text && !(shown.files || {}).cover ? ((shown.files || {}).pictures || [])[0] : "";
    if (shown && (face || shown.words)) return "<h3>" + h(c.thing.title) + "</h3>" + (face ? "<img class=\"tell-img\" src=\"" + h(typeof ContentKey === "object" ? ContentKey.src(face) : face) + "\" alt=\"" + h(c.thing.title) + "\">" : "") +
      (shown.words ? "<div class=\"tell-words\">" + words(shown.words) + "</div>" : "") + "<button type=\"button\" class=\"tell-ok\" data-gv=\"card-ok\" data-id=\"" + h(c.id) + "\">OK" + more + "</button>";
    if (c.thing) return "<h3>" + h(c.thing.title) + "</h3><p class=\"hint\">New for your hero. It stays under Items and in your Journal.</p>" +
      "<div class=\"tell-row\"><button type=\"button\" class=\"mini\" data-gv=\"open\" data-key=\"" + h(c.thing.key) + "\">Open</button> <button type=\"button\" class=\"tell-ok\" data-gv=\"card-ok\" data-id=\"" + h(c.id) + "\">Close" + more + "</button></div>";
    const g = c.grant, picture = ((g.files && g.files.pictures) || [])[0];
    return "<h3>" + h(g.name) + "</h3>" + (picture ? "<img class=\"tell-img\" src=\"" + h(typeof ContentKey === "object" ? ContentKey.src(picture) : picture) + "\" alt=\"\">" : "") +
      "<div class=\"tell-words\">" + words(g.words || "") + "</div><button type=\"button\" class=\"tell-ok\" data-gv=\"card-ok\" data-id=\"" + h(g.id) + "\">OK" + more + "</button>";
  }
  // what this player has to answer now, and the fight on the map on screen
  const waitingOn = () => (typeof Fight === "object" && typeof viewMap === "function" ? Fight.waitingOn(state, viewMap()) : []);
  const markRead = id => { if (done.has(id)) return; done.add(id); send({ type: "storyRead", connection, id }); };
  function drawCard() {
    const el = $("#tellCard"); if (!el) return;
    // one thing at a time: no card while something must be answered, nor while the reader is open over the screen (a map, a
    // book, an item being looked at); it comes when that is closed
    // (nor under any other window that is open over the screen, such as the level-up window: the card waits for it to close)
    const reading = !!($("#reader") && $("#reader").open) || !!(typeof document.querySelector === "function" && document.querySelector("dialog[open]"));
    const q = waitingOn().length || reading ? [] : cardQueue(state.granted, done, things.filter(t => !t.reveal), first), c = q[0];
    popReveal();
    const sig = c ? c.id + "|" + q.length + "|" + (c.thing && c.thing.reveal && c.thing.reveal.items ? c.thing.reveal.items.length : 0) : "";
    el.hidden = !c;
    if (document.body && document.body.classList) document.body.classList.toggle("telling", !!c); // one pop-up at a time (style.css)
    if (el.dataset.sig === sig) return;
    el.dataset.sig = sig; el.innerHTML = c ? cardHtml(c, q.length - 1) : "";
    if (c) el.scrollTop = 0;
  }
  const drawCards = () => { drawCard(); nextCard(); }; // what to do next comes last, after everything that was told or given
  const closedAt = new Map(); // card id -> when its OK was pressed on this screen
  function closeCard(id) {
    if (id.startsWith("thing:")) things = things.filter(t => "thing:" + t.k !== id); else { markRead(id); closedAt.set(id, Date.now()); }
    if (first === id) first = "";
    drawCards();
  }
  // A candy or an Essence card (card-reveal.js) opens in the reader over the screen, like a book: it stays until it is
  // closed, and the next one opens after it. It waits while something must be answered or another window is open. Hidden
  // Treats of one hero grow one card.
  let showing = null; // the card the reader shows by itself
  // under a candy: what it does in plain words, then Eat (a Trick: Use) or Store (it stays with the hero, in the Campaign box)
  const candyDoes = card => (card.restore ? "Feed it to a hero at 0 hit points to bring them back to full hit points." : card.trick ? (card.effect || "A curse") + " on every monster in every lair after you use it." : (card.effect || "A boost") + " for your hero, once you eat it.");
  const candyRow = card => (card.kind === "summary" ? "<p class=\"hint\">They are stored in your Campaign box. Eat one there when you want its power.</p>" : card.kind !== "candy" || card.held === false ? "" :
    "<p class=\"gv-does\"><b>What it does:</b> " + h(candyDoes(card)) + "</p><p class=\"gv-give\">" + (card.restore ? "" : "<button type=\"button\" class=\"go\" data-gv=\"candy-use\" data-id=\"" + h(card.ids[0]) + "\" data-hero=\"" + h(card.hero || "") + "\">" + (card.trick ? "Use" : "Eat") + "</button> ") +
    "<button type=\"button\" data-gv=\"candy-keep\">Store</button></p><p class=\"hint\">Stored candy is in your Campaign box.</p>");
  // under a bottled Essence its hero may use: what using it gives, that the bottle is consumed, then Use or Store
  // (a hero holds one Essence's power, no more: then Use is not offered and the reason is said; the party's only bottle of
  // its kind asks once more before it is used)
  const essenceRow = card => (card.kind !== "essence" || !card.use ? "" :
    "<p class=\"gv-does\"><b>If you use it:</b> " + h(card.use.gives || "Your hero takes the power of the " + card.name + ".") + "</p>" +
    "<p class=\"gv-does\"><b>It is consumed:</b> the bottle is gone for good, and it no longer counts toward the 5 different bottled Essences.</p>" +
    (card.use.no ? "<p class=\"gv-does gv-no\">" + h(card.use.no) + "</p>" : "") +
    "<p class=\"gv-give\">" + (card.use.no ? "" : "<button type=\"button\" class=\"go\" data-gv=\"essence-use\" data-id=\"" + h(card.id) + "\" data-hero=\"" + h(card.use.hero) + "\"" + (card.use.last ? " data-last=\"1\"" : "") + ">Use</button> ") +
    "<button type=\"button\" data-gv=\"candy-keep\">Store</button></p><p class=\"hint\">A stored Essence stays bottled. It is listed in your Campaign box.</p>");
  const face = card => (typeof CardReveal === "object" ? CardReveal.html(card) : "<p>" + h(card.name || "Hidden Treats") + "</p>") + candyRow(card) + essenceRow(card);
  // a candy used or given away since its card was made: the card then offers nothing to press
  const isGone = card => card.kind === "candy" && card.held !== false && ((state.campaign || {}).recentCandy || []).some(r => r.id === card.ids[0] && r.gone);
  function popReveal() {
    if (showing && isGone(showing.reveal)) { showing.reveal.held = false; $("#readerBody").innerHTML = face(showing.reveal); }
    const d = $("#reader"); if (!d || showing || d.open || waitingOn().length) return;
    if (typeof document.querySelector === "function" && document.querySelector("dialog[open]")) return;
    const i = things.findIndex(t => t.reveal); if (i < 0) return;
    showing = things.splice(i, 1)[0]; open = "";
    if (isGone(showing.reveal)) showing.reveal.held = false;
    $("#readerTitle").textContent = showing.title;
    $("#readerBody").innerHTML = face(showing.reveal);
    d.showModal();
    $("#readerBody").scrollTop = 0;
  }
  function reveal(card) {
    const same = t => t && t.reveal && t.reveal.kind === "summary" && card.kind === "summary" && t.reveal.hero === card.hero;
    const last = things[things.length - 1];
    if (same(showing)) { showing.reveal.items.push(...card.items); $("#readerBody").innerHTML = face(showing.reveal); }
    else if (same(last)) last.reveal.items.push(...card.items);
    else things.push({ k: "reveal:" + card.ids[0], reveal: card, title: card.kind === "candy" ? (card.trick ? "Trick: " : "Treat: ") + card.name : card.name || "Hidden Treats" });
    drawCards();
  }
  const close = () => { open = ""; const d = $("#reader"); if (d.open) d.close(); };
  // opened by hand (the Journal, Items, a press on the map). Words not read yet are the card's: it shows them first.
  async function read(key) {
    const told = (state.granted || []).find(g => g.id === key && TOLD.includes(g.kind));
    if (told && told.unread && !done.has(told.id) && $("#tellCard")) { first = told.id; return drawCard(); }
    // words whose card was closed a moment ago are not opened a second time over the screen (a press that both showed the
    // card and asked to open it): they are in the Journal
    if (told && Date.now() - (closedAt.get(told.id) || 0) < 5000) return;
    const x = playerItems().find(i => i.key === key) || (state.granted || []).filter(g => g.id === key).map(g => ({ key: g.id, title: g.name, grant: g }))[0]; if (!x) return;
    things = things.filter(t => t.key !== key); drawCard();
    open = key;
    const d = $("#reader"), body = $("#readerBody"), f = (x.grant && x.grant.files) || {};
    const card = (x.item && (state.itemCards || {})[String(x.item.name).toLowerCase()]) || {};
    $("#readerTitle").textContent = x.title;
    body.innerHTML = (f.cover ? `<img class="gv-cover" src="${h(typeof ContentKey === "object" ? ContentKey.src(f.cover) : f.cover)}" alt="Cover of ${h(x.title)}">` : "") +
      (x.item ? (card.art ? `<img class="gv-cover" src="${h(typeof ContentKey === "object" ? ContentKey.src(card.art) : card.art)}" alt="${h(x.item.name)}">` : "") + (typeof HomebrewPictures === "object" && !card.art ? (card.text || x.item.note ? `<p>${h(card.text || x.item.note)}</p>` : "") + HomebrewPictures.html({ item: x.item.name }, card.text || x.item.note ? "" : "Nothing is written about it.") : `<p>${h(card.text || x.item.note || (card.art ? "" : "Nothing is written about it."))}</p>`) + `<p class="hint">Carried by ${h(x.hero)}.</p>` : `<div class="note-body">${f.text ? "Loading..." : ""}</div>`) +
      (f.pictures || []).map(u => `<img class="note-img" src="${h(typeof ContentKey === "object" ? ContentKey.src(u) : u)}" alt="${h(x.title)}">`).join("") +
      (x.grant && x.grant.words ? words(x.grant.words) : "") + (x.item && card.art ? `<p class="gv-give">${showButton(x)}</p>` : "");
    if (!d.open) d.showModal();
    body.scrollTop = 0;
    if (f.text) {
      const text = await getNote(f.text), out = body.querySelector(".note-body");
      if (open === key && out) out.innerHTML = text ? md(text, { base: f.text }) : `<p class="hint">It could not be loaded.</p>`;
    }
  }
  // the name, then its own button on the same line
  const art = x => x.item && ((typeof state === "object" && state.itemCards) || {})[String(x.item.name).toLowerCase()]?.art;
  const showButton = x => (art(x) ? `<button type="button" class="mini" data-gv="showall" data-name="${h(x.item.name)}">Show to everyone</button>` : "");
  const row = x => `<p class="gv-mine"><span>${h(x.title)}</span> <button type="button" class="mini" data-gv="open" data-key="${h(x.key)}" aria-label="Open ${h(x.title)}">Open</button>${showButton(x)}</p>`;
  // the Items part of a hero's panel and sheet: what the hero carries and what was given, each to open again
  function itemsHtml(heroId) {
    if (!heroes().some(s => s.id === heroId)) return "";
    const list = playerItems().filter(x => !x.hero || x.key.startsWith(heroId + "/"));
    return `<h3>Items</h3>` + (list.map(row).join("") || `<p class="hint">Nothing yet.</p>`);
  }
  // With no DM a new next step pops up in the middle of the screen, once, until OK is pressed. (A place to pick has its own
  // pop-up with the places; a fight has its own prompts.)
  // One pop-up at a time, in a fixed order: it is the last in the line, and waits while a question must be answered, a card
  // of words or of something new is up, or a window is open over the screen.
  let nextSaid = "", nextOpen = false, nextGo = "";
  // (a press on the line above the map opens it again, whatever it says)
  function openNext() { nextSaid = ""; nextOpen = true; nextCard(true); }
  // another card opens over the map (a way out): this one closes, as if OK was pressed
  function closeNext() { nextOpen = false; const el = $("#nextCard"); if (el) el.hidden = true; }
  function nextCard(asked) {
    const el = $("#nextCard"); if (!el) return;
    const text = state.selfRun && typeof playing === "function" && playing() ? state.storyNow || "" : "";
    if (!text) { nextSaid = text; nextOpen = false; el.hidden = true; return; }
    if (text !== nextSaid || (state.storyGo || "") !== nextGo) {
      const fresh = text !== nextSaid;
      nextSaid = text; nextGo = state.storyGo || "";
      // said already by a pop-up of its own: the places to pick, or the room's first words on arriving
      const said = ((state.fightAsk || {}).explore || {}).text || "";
      if (asked !== true && fresh) nextOpen = !(/^Pick a place/.test(text) || said.includes(text));
      if (nextOpen) {
        // where the words send the group far away, one button takes everybody there
        el.innerHTML = "<h3>What to do next</h3><p>" + h(text) + "</p>" + (nextGo ? "<button type=\"button\" class=\"go next-go\">" + h(nextGo) + "</button>" : "") + "<button type=\"button\" class=\"" + (nextGo ? "" : "go ") + "next-ok\">OK</button>";
        el.querySelector(".next-ok").onclick = () => { nextOpen = false; el.hidden = true; };
        const go = el.querySelector(".next-go");
        if (go) go.onclick = () => { nextOpen = false; el.hidden = true; send({ type: "storyGo", connection }); };
      }
    }
    const card = $("#tellCard"), busy = waitingOn().length > 0 || !!(card && !card.hidden) || !!(typeof document.querySelector === "function" && document.querySelector("dialog[open]"));
    el.hidden = !nextOpen || busy;
  }
  function renderPlayer() {
    if (document.body && document.body.classList) document.body.classList.toggle("self-run", !!state.selfRun); // no DM: pop-ups mid-screen (style.css)
    const list = playerItems(), shown = state.granted || [];
    const places = ["#heroItems", "#sheetItems"].map(id => $(id)).filter(Boolean);
    const line = $("#storyNow");
    if (line) { line.textContent = state.storyNow || ""; line.hidden = !state.storyNow; }
    // the same next step above the map, with where the hero is: seen with the side panel closed, too
    const where = $("#whereNow"), next = $("#nextStep");
    if (where && next) {
      const room = (catalog.maps || []).find(m => m.url === viewMap()), name = room ? room.title || room.name : "";
      $("#whereName").textContent = name ? "You are in: " + name : ""; where.hidden = !name && !state.storyNow;
      next.textContent = state.storyNow ? "Next: " + state.storyNow : ""; next.hidden = !state.storyNow;
      next.setAttribute("aria-label", state.storyNow ? "Next: " + state.storyNow : "What to do next");
    }
    for (const el of places) { const html = itemsHtml(el.dataset.hero); if (el.dataset.sig !== html) { el.dataset.sig = html; el.innerHTML = html; } }
    if (open && ![...list.map(x => x.key), ...shown.map(g => g.id)].includes(open)) close(); // taken back while it was being read
    // what would show by itself -> how it opens and what it is called: everything given or shown, and a carried item
    // whose card has a picture
    const now = new Map();
    for (const g of shown) now.set(g.id, { key: g.id, title: g.name, told: TOLD.includes(g.kind), ...(g.peek ? { shown: g } : {}) });
    for (const x of list) if (x.item && ((state.itemCards || {})[String(x.item.name).toLowerCase()] || {}).art) now.set(x.hero + "/" + x.item.name, { key: x.key, title: x.title });
    const justShown = k => shown.some(g => g.id === k && (g.peek || g.kind === "picture") && Date.now() - g.at < 30000);
    const hero = ((typeof playing === "function" && playing()) || {}).id || "";
    if (!seen || hero !== forHero) {
      // this screen has just joined, or plays another hero now: what was there already does not open again, apart from
      // something shown a moment ago and the newest words not yet read
      forHero = hero; things = things.filter(t => t.reveal);
      for (const g of onJoin(shown.filter(g => !done.has(g.id))).skip) markRead(g.id);
      seen = new Set([...now.keys()].filter(k => !justShown(k)));
    }
    for (const [k, x] of now) if (!seen.has(k)) { seen.add(k); if (!x.told) things.push({ k, key: x.key, title: x.title, ...(x.shown ? { shown: x.shown } : {}) }); }
    things = things.filter(t => t.reveal || now.has(t.k));
    drawCards();
  }
  function render() { if (!page || !state.sheets) return; if (isDM()) renderDM(); else renderPlayer(); }
  if (page) {
    // a book or a note opened under Library or Reference draws no state update: its give button follows what is on show
    const watch = new MutationObserver(() => { if (isDM() && state.sheets) renderDM(); });
    for (const id of ["#libraryBookHead", "#refNotes"]) if ($(id)) watch.observe($(id), { childList: true });
    $("#readerClose").addEventListener("click", close);
    $("#reader").addEventListener("close", () => { if ($("#reader").open) return; open = ""; showing = null; drawCards(); });
    // any other window closing (the level-up window, a sheet): what waited behind it may show now
    document.addEventListener("close", ev => { if (ev.target && ev.target.id !== "reader" && !isDM() && state.sheets) drawCards(); }, true); // closed by Escape too; the next card opens
    $("#audienceClose").addEventListener("click", () => $("#audience").close());
    $("#audienceShow").addEventListener("click", confirmAudience);
    document.addEventListener("click", ev => {
      const b = ev.target.closest && ev.target.closest("button[data-gv]");
      if (b) {
        const act = b.dataset.gv;
        if (act === "open") return read(b.dataset.key);
        if (act === "showall") return ask({ type: "itemShow", name: b.dataset.name, ...(isDM() ? {} : { connection }) }).then(message => { if (message && typeof toast === "function") toast(message); });
        if (act === "card-ok") return closeCard(b.dataset.id);
        if (act === "candy-keep") return close();
        if (act === "essence-use" && b.dataset.last) { // the party's only bottle of its kind: asked once more
          delete b.dataset.last; b.textContent = "Yes, use it";
          const p = document.createElement("p"); p.className = "gv-does gv-no"; p.textContent = "Your party needs this Essence to summon the master. Are you sure?";
          return b.parentNode.before(p);
        }
        if (act === "essence-use") { (typeof sendTold === "function" ? sendTold : send)({ type: "essenceUse", heroId: b.dataset.hero, id: b.dataset.id }); return close(); }
        if (act === "candy-use") { (typeof sendTold === "function" ? sendTold : send)({ type: "candyUse", heroId: b.dataset.hero, id: b.dataset.id }); return close(); }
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
  return { render, choose, chosen: () => chosen, groupsOf, pictureOf, itemsHtml, read, row, onJoin, cardQueue, cardHtml, reveal, openNext, closeNext };
})();
if (typeof module === "object" && module.exports) module.exports = Given;
if (typeof renderAll === "function") renderAll = (base => function () { base(); Given.render(); })(renderAll);
