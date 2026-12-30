// Diabolic VTT - using what is on the map (engine/map-things.js).
// A player's: a marker for each book, paper or item the hero can see; next to it, a press opens it to read and to take.
// A press, right click or long press on an NPC opens a card with what this hero can try; the DM is told and decides.
// The DM's: markers for everything that lies on a map (hide, show, give, put back, remove), and "Put on map".
// Lights have their own markers (app.js renderPlayerLights). Every text is put on the page as text.
const Interact = (() => {
  const page = typeof document === "object" && typeof $ === "function";
  const h = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const GLYPH = { book: "📖", handout: "📜", picture: "📜", item: "◆" };
  const isNpc = t => {
    const sh = t && t.sheetId && (state.sheets || []).find(s => s.id === t.sheetId);
    return !!t && (sh ? sh.role === "npc" && !SheetRoles.companionHero(sh, state.sheets) : t.kind === "npc");
  };
  async function ask(action) {
    try {
      const r = await send(action);
      if (!r.ok) return { message: (typeof refusalText === "function" ? (await refusalText(r)).trim() : "") || "That could not be done." };
      return r.status === 200 ? await r.json() : {};
    } catch { return { message: "Connection failed. Try again." }; }
  }
  const tell = m => { if (m) toast(m); };

  // ---------- a thing: read it, take it ----------
  async function look(marker, map) {
    const at = { connection, map, handle: marker.handle, tokenId: marker.tokenId };
    const reply = await ask({ type: "thingLook", ...at }), x = reply.thing;
    if (!x) return tell(reply.message);
    const d = $("#reader"), body = $("#readerBody");
    $("#readerTitle").textContent = x.name;
    body.innerHTML = `<p><button type="button" class="gv-take">Take it</button></p>` +
      x.pictures.map(u => `<img class="note-img" src="${h(ContentKey.src(u))}" alt="${h(x.name)}">`).join("") +
      `<div class="note-body">${x.text ? md(x.text) : x.pictures.length ? "" : "<p>Nothing is written about it.</p>"}</div>`;
    body.querySelector(".gv-take").onclick = async () => { d.close(); tell((await ask({ type: "thingTake", ...at })).message); }; // closed first: what was taken may open by itself
    if (!d.open) d.showModal();
    body.scrollTop = 0;
  }

  // ---------- an NPC ----------
  // a few choices first: the story, talking, one way to look them over; the rest behind "More"
  const LOOK = ["skill:Insight", "skill:Perception", "skill:Investigation"];
  function fewFirst(options) {
    const look = LOOK.map(k => options.find(o => o.key === k)).find(Boolean);
    // "ready" (the choice that moves the story on, "I'm ready to go") is never left behind "More"
    const ready = options.filter(o => o.ready);
    const first = [...options.filter(o => o.key.startsWith("story:") && !o.ready).slice(0, 2), ...ready, options.find(o => o.key === "talk"), look].filter(Boolean);
    for (const o of options) if (first.length < 2 && !first.includes(o)) first.push(o);
    return { first, more: options.filter(o => !first.includes(o)) };
  }
  // With no DM the card is a pop-up in the middle of the screen with at most six choices at a time: what the story offers
  // first, the choice that moves the story on always among them, the rest behind "More choices". Talk by itself is left out
  // where there are questions to ask (nobody is there to answer it).
  function sixes(options) {
    const stories = options.filter(o => o.key.startsWith("story:") && !o.ready), ready = options.filter(o => o.ready);
    const rest = options.filter(o => !o.key.startsWith("story:") && !o.ready && !(o.key === "talk" && stories.length));
    const room = Math.max(0, 6 - ready.length), order = [...stories.slice(0, room), ...ready, ...stories.slice(room), ...rest], pages = [];
    for (let i = 0; i < order.length; i += 6) pages.push(order.slice(i, i + 6));
    return pages;
  }
  let talking = "", npcPage = 0, npcSaid = "";
  const closeNpc = () => { talking = ""; const c = $("#npcCard"); c.hidden = true; c.innerHTML = ""; };
  // how far the jobs of something to work are: "2 of 3 done", and "All done!" when nothing is left
  const progressText = p => (!p || !p.of ? "" : p.done >= p.of ? (p.of > 1 ? "All " + p.of + " done! Well done." : "Done! Well done.") : p.of > 1 ? p.done + " of " + p.of + " done" : "");
  async function npc(t, said) {
    if (talking !== t.id) npcPage = 0;
    talking = t.id; npcSaid = said || "";
    let reply = await ask({ type: "npcCard", connection, npcId: t.id });
    if (reply.npc && !reply.npc.near) reply = await walkTo(t) || reply;
    const n = reply.npc;
    if (talking !== t.id) return;
    if (!n) { closeNpc(); return tell(reply.message); }
    const card = $("#npcCard"), few = fewFirst(n.options || []);
    const choiceHtml = o => `<button type="button"${o.next ? ` class="npc-next"` : o.ready ? ` class="npc-ready"` : ""} data-npc="do" data-key="${h(o.key)}">${h(o.label)}</button>`;
    // a friend of the story (a quest-giver, someone the campaign protects): Attack is kept behind "More", under everything else
    const attackHtml = n.attack ? `<button type="button" class="npc-attack" data-npc="attack">Attack</button>` : "", aside = n.attack && n.friendly && n.near;
    if (typeof Fight === "object") Fight.close();
    card.innerHTML = `<header><img src="${h(ContentKey.src(n.picture))}" alt=""><b>${h(n.name)}</b><button type="button" class="mini" data-npc="close">Close</button></header>` +
      (said ? `<p class="npc-said" role="status">${h(said)}</p>` : n.about ? `<p>${h(n.about)}</p>` : "") +
      (progressText(n.progress) ? `<p class="npc-progress" role="status">${h(progressText(n.progress))}</p>` : "") +
      (n.near ? `<div class="npc-do">${few.first.map(choiceHtml).join("")}</div>`
        : `<p class="hint">Move your hero next to them.</p>`) +
      (aside ? "" : attackHtml) +
      (n.near && (few.more.length || aside) ? `<button type="button" class="mini" data-npc="more" aria-expanded="false">More</button><div class="npc-do npc-rest" hidden>${few.more.map(choiceHtml).join("")}${aside ? attackHtml : ""}</div>` : "");
    if (state.selfRun && !isDM() && n.near) {
      const pages = sixes(n.options || []), page = pages[npcPage % Math.max(1, pages.length)] || [];
      card.innerHTML = `<header><img src="${h(ContentKey.src(n.picture))}" alt=""><b>${h(n.name)}</b></header>` +
        (said ? `<p class="npc-said" role="status">${h(said)}</p>` : n.about ? `<p>${h(n.about)}</p>` : "") +
        (progressText(n.progress) ? `<p class="npc-progress" role="status">${h(progressText(n.progress))}</p>` : "") +
        `<div class="npc-do">${page.map(choiceHtml).join("")}</div>` +
        (pages.length > 1 ? `<button type="button" class="npc-page" data-npc="page">More choices (${(npcPage % pages.length) + 1} of ${pages.length})</button>` : "") +
        (n.attack && !n.friendly ? attackHtml : "") +
        `<button type="button" class="npc-done" data-npc="close">${n.object ? "Done here" : "Done talking"}</button>`;
    }
    card.dataset.name = n.name;
    card.hidden = false;
  }
  // the player's own hero steps up beside them: the server finds the way round walls (move { walk, near }), and what it
  // refuses (a wall with no way round, no movement left in a fight) is left as it is
  const ownHero = map => {
    const p = typeof playing === "function" && playing(), own = (state.sheets || []).filter(s => !s.role && s.owner === me.name).map(s => s.id);
    return (p && (state.tokens || []).find(k => k.sheetId === p.id && k.map === map)) || (state.tokens || []).find(k => own.includes(k.sheetId) && k.map === map) || null;
  };
  async function walkTo(t) {
    const hero = ownHero(t.map);
    if (!hero) return null;
    const half = (t.size || 1) > 1 && $("#map") && $("#map").naturalHeight ? (t.size - 1) / 2 : 0, dx = half ? cell() / W() : 0, dy = half ? cell() / (W() * $("#map").naturalHeight / $("#map").naturalWidth) : 0;
    await ask({ type: "move", id: hero.id, x: t.x + half * dx, y: t.y + half * dy, walk: true, near: true });
    const reply = await ask({ type: "npcCard", connection, npcId: t.id });
    return reply.npc && reply.npc.near ? reply : null;
  }
  // two presses, never one: the first only asks
  async function attack(button) {
    const card = $("#npcCard");
    if (!button.dataset.sure) { button.dataset.sure = "1"; button.textContent = `Attack ${card.dataset.name}? Something bad may happen. Press again.`; return; }
    const reply = await ask({ type: "npcDo", connection, npcId: talking, key: "attack", confirm: true });
    closeNpc(); tell(reply.message);
  }
  async function act(key) {
    const say = ($("#npcSay") || {}).value || "", npcId = talking;
    const reply = await ask({ type: "npcDo", connection, npcId, key, say });
    // something to work keeps its card open: what happened is said in it, with how far the work is and the next job
    // with no DM a talk stays open too: one press for each question, and the ones asked are gone from the list
    const again = (reply.stay || (state.selfRun && !isDM() && key !== "story:no-more")) && (state.tokens || []).find(k => k.id === npcId && k.map === viewMap());
    if (again) { await npc(again, reply.said || reply.message || ""); if (reply.open) setTimeout(() => Given.read(reply.open), 400); return; }
    closeNpc(); tell(reply.message);
    // a story opens by itself when it is new; asked again, it is opened here
    if (reply.open) setTimeout(() => Given.read(reply.open), 400);
  }
  // a pinned note a player opens: read over the screen, and kept in the Journal
  async function pin(id) {
    const reply = await ask({ type: "pinRead", connection, id });
    if (reply.open) setTimeout(() => Given.read(reply.open), 400); else tell(reply.message);
  }
  // ---------- the DM: what heroes asked an NPC, to answer in one send ----------
  // the NPC takes questions: what a new DM does now, lines to read or send, and the button that moves on
  const askingHtml = a => `<section data-id="${h(a.id)}"><h4>${h(a.npc)} takes questions</h4><ul>${a.guide.map(g => `<li>${h(g)}</li>`).join("")}</ul>` +
    a.answers.map(x => `<details><summary>${h(x.q)}</summary>${x.hint ? `<p>${h(x.hint)}</p>` : ""}${x.say ? `<p>“${h(x.say)}” <button type="button" class="mini" data-story="say" data-q="${h(x.q)}" data-say="${h(x.say)}">Send</button></p>` : ""}</details>`).join("") +
    `<textarea rows="2" maxlength="600" aria-label="Your own answer to the players"></textarea><button type="button" class="mini" data-story="own">Send my answer</button> <button type="button" data-story="done">Questions are done</button></section>`;
  let asksSig = "";
  function renderAsks() {
    let box = $("#npcAsks");
    const list = state.npcAsks || [], asking = (state.story || {}).asking, costs = state.penalties || [];
    if (!box) {
      if (!(list.length || asking || costs.length) || !document.body.appendChild) return;
      box = document.createElement("div"); box.id = "npcAsks"; /* (no <aside>: that is the menu, hidden while it is closed) */ document.body.appendChild(box);
      box.addEventListener("click", async e => {
        const u = e.target.closest("button[data-undo]");
        if (u) return void tell((await ask({ type: "penaltyUndo", id: u.dataset.undo })).message);
        const w = e.target.closest("button[data-apply]");
        if (w) return void tell((await ask({ type: "penaltyApply", id: w.dataset.cost, what: w.dataset.apply })).message);
        const q = e.target.closest("button[data-story]");
        if (q) {
          const at = q.closest("section"), done = q.dataset.story === "done";
          const text = done ? "" : q.dataset.story === "say" ? q.dataset.say : at.querySelector("textarea").value.trim();
          if (!done && !text) return toast("Write the answer first.");
          tell((await ask({ type: "storyAnswer", id: at.dataset.id, done, ...(text ? { text } : {}), ...(q.dataset.q ? { q: q.dataset.q } : {}) })).message);
          return;
        }
        const b = e.target.closest("button[data-ask]"); if (!b) return;
        const at = b.closest("[data-id]"), send = b.dataset.ask === "send", text = send ? at.querySelector("textarea").value : "";
        if (send && !text.trim()) return toast("Write the answer first.");
        tell((await ask({ type: "npcReply", id: at.dataset.id, text })).message);
      });
    }
    box.hidden = !(list.length || asking || costs.length);
    const sig = JSON.stringify([list.map(x => x.id), asking && asking.id, costs.map(x => x.id)]);
    if (sig === asksSig) return; // what the DM is typing stays
    const typed = new Map([...box.querySelectorAll("[data-id]")].map(el => [el.dataset.id, el.querySelector("textarea").value]));
    asksSig = sig;
    box.innerHTML = costs.map(c => c.pending ? `<p data-id-cost="${h(c.id)}">${h(c.hero)} attacks ${h(c.npc)}. What happens? ${[["half", "Lose half HP"], ["evil", "Toward evil"], ["hostile", "Turns hostile"], ["none", "Nothing"]].map(([w, l]) => `<button type="button" class="mini" data-apply="${w}" data-cost="${h(c.id)}">${l}</button>`).join(" ")}</p>` : `<p>${h(c.hero)} attacked ${h(c.npc)}: lost ${h(c.lost)} HP, now ${h(c.after)}. <button type="button" class="mini" data-undo="${h(c.id)}">Undo</button></p>`).join("") + (asking ? askingHtml(asking) : "") + list.map(x => `<div data-id="${h(x.id)}"><p><b>${h(x.hero)}</b> to ${h(x.npc)}: ${h(x.label)}${x.words ? ` "${h(x.words)}"` : ""}</p><textarea rows="2" maxlength="500" aria-label="What ${h(x.npc)} answers"></textarea><button type="button" class="mini" data-ask="send">Send</button> <button type="button" class="mini" data-ask="drop">Dismiss</button></div>`).join("");
    for (const el of box.querySelectorAll("[data-id]")) el.querySelector("textarea").value = typed.get(el.dataset.id) || "";
  }

  // ---------- the DM's markers and "Put on map" ----------
  let placing = null; // { kind, ref }: the DM's next press on the map puts it there
  function setPlacing(next) {
    placing = next;
    $("#stage").classList.toggle("pinning", !!next);
    if (next) toast("Click the map where it goes. Esc cancels.");
  }
  function dmMenu(e, t) {
    const m = $("#menu"); m.innerHTML = ""; m.hidden = false; menuAt = Date.now();
    Object.assign(m.style, { left: Math.min(e.clientX, innerWidth - 200) + "px", top: Math.min(e.clientY, innerHeight - 260) + "px" });
    const holder = t.holder && (state.sheets || []).find(s => s.id === t.holder);
    const title = document.createElement("b"); title.textContent = t.name + (holder ? " (" + holder.name + " has it)" : t.hidden ? " (hidden)" : ""); m.appendChild(title);
    const item = (label, op, more) => { const b = document.createElement("button"); b.textContent = label; b.onclick = async () => { m.hidden = true; tell((await ask({ type: "thingUpdate", id: t.id, op, ...more })).message); }; m.appendChild(b); };
    if (holder) item("Take back", "back");
    else {
      item(t.hidden ? "Show to players" : "Hide from players", t.hidden ? "show" : "hide");
      for (const s of (state.sheets || []).filter(s => !s.role)) item("Give to " + s.name, "give", { sheetId: s.id });
    }
    item("Remove from map", "remove");
  }

  // ---------- the markers ----------
  // A creature that stands on a thing or a way out would be covered by its marker, and a press would never reach the creature: the marker
  // then stands beside it, on a side where nobody else is. null: nobody covers this point. px, py: where the marker belongs.
  const sizeOf = t => typeof currentMapGrid === "function" ? currentMapGrid().tokenSize(t.size) : cell() * (t.size || 1);
  function aside(px, py) {
    const on = (state.tokens || []).filter(t => t.map === viewMap() && (!t.hidden || isDM()) && !(t.hp <= 0)).map(t => ({ foe: t.kind !== "player" && t.kind !== "object", x: t.x * W(), y: t.y * Hh(), half: sizeOf(t) / 2 }));
    const covers = (t, x, y) => Math.abs(t.x - x) < t.half && Math.abs(t.y - y) < t.half, under = on.find(t => t.foe && covers(t, px, py)); if (!under) return null;
    // the marker's real size: on a player's screen it keeps a size to tap when the map is shown small (style.css, --unzoom)
    const grown = Math.max(1, 1 / ((typeof view === "object" && view && view.z) || 1)), wide = isDM() ? 13 : 14 * grown, step = under.half + 15 * grown, spot = ([a, b]) => [under.x + a * step, under.y + b * step];
    const ways = [[1, 0], [-1, 0], [0, -1], [0, 1]].filter(w => { const [x, y] = spot(w); return x > wide && y > wide && x < W() - wide && y < Hh() - wide; });
    const free = (w, part) => { const [x, y] = spot(w); return !on.some(t => t !== under && Math.abs(t.x - x) < wide + t.half * part && Math.abs(t.y - y) < wide + t.half * part); };
    const [a, b] = ways.find(w => free(w, 1)) || ways.find(w => free(w, 0)) || ways[0] || [1, 0]; // nobody touched; else nobody's middle covered
    const put = (mid, way) => `calc(${mid + way * under.half}px + ${way * 15}px * max(1, var(--unzoom, 1)))`; // clear of the creature at any zoom
    return { left: put(under.x, a), top: put(under.y, b) };
  }
  function marker(box, x, y, glyph, label, cls) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "thing-marker " + cls; b.textContent = glyph; b.title = label; b.setAttribute("aria-label", label);
    const at = aside(x * W(), y * Hh()); Object.assign(b.style, at || { left: x * W() + "px", top: y * Hh() + "px" }); if (at) b.classList.add("aside");
    b.onpointerdown = e => pressMarker(e, b);
    box.appendChild(b);
    return b;
  }
  function render(box) {
    if (talking && !(state.tokens || []).some(t => t.id === talking && t.map === viewMap())) closeNpc();
    // a fight is starting for this hero: one thing at a time, so any card still open closes for "Roll Initiative"
    if (!isDM() && state.selfRun && (state.fightAsk || {}).roll) { if (talking) closeNpc(); if (leaving) closeExit(); }
    // the story's last question is asked: the talk card that led to it closes, so its old words do not stay under the question
    if (!isDM() && state.selfRun && (state.fightAsk || {}).farewell && talking) closeNpc();
    if (isDM()) {
      renderAsks();
      for (const t of state.things || []) {
        if (t.map !== viewMap()) continue;
        const b = marker(box, t.x, t.y, GLYPH[t.kind] || "◆", t.name, t.holder ? "taken" : t.hidden ? "unshown" : "");
        b.onclick = e => { e.stopPropagation(); dmMenu(e, t); };
      }
      return;
    }
    const data = state.playerThings;
    if (data && data.map === viewMap()) for (const x of data.markers) {
      const b = marker(box, x.x, x.y, GLYPH[x.kind] || "◆", x.name || "Something to look at", (x.tokenId ? "" : "far") + (x.name ? " named" : ""));
      if (x.name) nameTag(b, x.name);
      b.onclick = e => { e.stopPropagation(); if (x.tokenId) look(x, data.map); else goLook(x, data.map); };
    }
    // the ways out of this map: each a named travel point, pressed for where it leads and "Go here"
    const out = state.playerExits;
    if (out && out.map === viewMap()) for (const x of out.exits) {
      const b = marker(box, x.x, x.y, "➜", x.name + ": the way to " + x.to, "exit" + (x.shut ? " shut" : ""));
      nameTag(b, x.name);
      b.onclick = e => { e.stopPropagation(); exitCard(x); };
    }
    else closeExit();
  }
  // the name under a marker, read from anywhere on the map
  function nameTag(b, text) { const s = document.createElement("span"); s.className = "thing-name"; s.textContent = text; b.appendChild(s); }
  // a thing the hero is not next to: the hero walks up to it, then it opens
  async function goLook(x, map) {
    const hero = ownHero(map);
    if (!hero) return toast("Put your hero on the map first.");
    toast("Walking to " + (x.name || "it") + "...");
    const went = await ask({ type: "move", id: hero.id, x: x.x, y: x.y, walk: true, near: true });
    const now = await ask({ type: "playerDoorMarkers", connection });
    const near = ((now.playerThings || {}).markers || []).find(k => k.handle === x.handle && k.tokenId);
    if (near && viewMap() === map) return look(near, map);
    tell(went.message || "Your hero cannot get there yet. Walk closer first.");
  }
  // ---------- a way out: where it leads, and one button that walks the hero there ----------
  let leaving = null;
  const exitText = x => `${x.name}. This is the way to ${x.to}.` + (x.travel && x.travel.minutes ? " It takes " + lasting(x.travel.minutes) + "." : "") + (x.travel && x.travel.about ? " " + x.travel.about : "") + (x.travel && x.travel.together ? " Everybody who stands here goes together, once all have said yes." + (x.travel.ready.length ? " Ready: " + x.travel.ready.join(", ") + "." : "") : "") + (x.shut ? " " + x.shut : "");
  // a ship's helm: where it lies, and where it can go
  const helmButtons = x => x.travel.stops.map(s => `<button type="button" class="fc-do go" data-exit="sail" data-stop="${h(s.id)}"><b>Sail to ${h(s.name)}</b>${s.minutes ? `<small>${lasting(s.minutes)}</small>` : ""}</button>`).join("");
  const lasting = n => [[1440, "day"], [60, "hour"], [1, "minute"]].map(([size, word]) => { const k = Math.floor(n / size); n -= k * size; return k ? k + " " + word + (k > 1 ? "s" : "") : ""; }).filter(Boolean).join(" and ");
  function closeExit() { leaving = null; const el = $("#exitCard"); if (el) { el.hidden = true; el.innerHTML = ""; } }
  // one card at a time: a way out's card takes the place of "What to do next"
  const onlyCard = () => { if (typeof Given === "object" && Given.closeNext) Given.closeNext(); };
  function exitCard(x) {
    const el = $("#exitCard"); if (!el) return;
    leaving = x;
    el.innerHTML = `<p>${h(x.travel && x.travel.stops ? "The helm. The ship lies at " + x.travel.lies + ". Everybody aboard goes along." : exitText(x))}</p><div class="fc-list">` + (x.travel && x.travel.stops ? helmButtons(x) : x.shut ? (x.door && state.selfRun ? `<button type="button" class="fc-do go" data-exit="door"><b>Open the door</b></button>` : "") : `<button type="button" class="fc-do go" data-exit="go"><b>${x.travel && x.travel.said ? "Go without waiting" : "Go here"}</b><small>${x.travel ? "To" : "Walk to"} ${h(x.to)}</small></button>`) +
      `<button type="button" class="fc-do" data-exit="${x.travel && x.travel.said ? "unsay" : "stay"}"><b>${x.shut ? "OK" : "Stay here"}</b></button></div>`;
    onlyCard();
    el.hidden = false;
  }
  async function exitGo() {
    const x = leaving, map = viewMap(), hero = ownHero(map);
    closeExit();
    if (!x) return;
    if (!hero) return toast("Put your hero on the map first.");
    if (x.travel) return travel(x, map, hero);
    toast("Walking to " + x.name + "...");
    const reply = await ask({ type: "move", id: hero.id, x: x.x, y: x.y, walk: true });
    if (reply.went && !isDM() && (playing() || {}).id !== reply.went && typeof switchHero === "function") switchHero(reply.went);
    if (reply.left) return leftCard(x, reply.left, reply.message, map);
    tell(reply.message);
  }
  // a way of the region map (docs/region-maps.md): the hero walks up to it, and then takes it. The same request is sent again when the
  // answer was lost, so nobody goes twice
  let asked = null;
  async function travel(x, map, hero, key, stop) {
    if (!x.travel.here) {
      toast("Walking over...");
      const walked = await ask({ type: "move", id: hero.id, x: x.x, y: x.y, walk: true, near: true });
      if (walked.message && viewMap() !== map) return tell(walked.message);
    }
    const what = x.travel.id + (key || "") + (stop ? "/" + stop : ""); if (!asked || asked.what !== what) asked = { what, id: crypto.getRandomValues(new Uint32Array(4)).join("-") };
    const reply = await ask({ type: "atlasTravel", connection, heroId: hero.sheetId, id: x.travel.id, requestId: asked.id, ...(key ? { key } : {}), ...(stop ? { stop } : {}) });
    if (reply.went || reply.sailed || (reply.message && !/^Connection failed/.test(reply.message))) asked = null;
    tell(reply.message);
  }
  // something was left lying on the map: take it (the hero walks to it and it opens), or leave without it
  function leftCard(x, left, message, map) {
    const el = $("#exitCard"); if (!el) return tell(message);
    leaving = x;
    el.innerHTML = `<p>${h(message)}</p><div class="fc-list"><button type="button" class="fc-do go" data-exit="take"><b>Take the ${h(left.name)}</b></button><button type="button" class="fc-do" data-exit="go"><b>Leave without it</b></button></div>`;
    el.querySelector('[data-exit="take"]').onclick = e => { e.stopPropagation(); closeExit(); goLook(left, map); };
    onlyCard();
    el.hidden = false;
  }

  if (page && $("#exitCard")) $("#exitCard").addEventListener("click", e => {
    const b = e.target.closest("button[data-exit]"); if (!b) return;
    if (b.dataset.exit === "go" && leaving && leaving.travel && leaving.travel.said) { const x = leaving, map = viewMap(), hero = ownHero(map); closeExit(); if (hero) travel(x, map, hero, "now"); }
    else if (b.dataset.exit === "unsay") { const x = leaving, map = viewMap(), hero = ownHero(map); closeExit(); if (x && hero) travel(x, map, hero, "stay"); }
    else if (b.dataset.exit === "sail") { const x = leaving, map = viewMap(), hero = ownHero(map), stop = b.dataset.stop; closeExit(); if (!hero) toast("Put your hero on the map first."); else if (x) travel(x, map, hero, "", stop); }
    else if (b.dataset.exit === "go") exitGo();
    // the door is opened (the hero walks to it first), and then the hero goes through
    else if (b.dataset.exit === "door" && leaving && typeof openDoorAt === "function") { const x = leaving; closeExit(); openDoorAt(x.door).then(open => { if (open) { leaving = x; exitGo(); } }); }
    else closeExit();
  });
  if (page && $("#npcCard")) {
    $("#npcCard").addEventListener("click", e => {
      const b = e.target.closest("button[data-npc]"); if (!b) return;
      if (b.dataset.npc === "close") closeNpc(); else if (b.dataset.npc === "attack") attack(b);
      else if (b.dataset.npc === "page") { npcPage++; const t = (state.tokens || []).find(k => k.id === talking); if (t) npc(t, npcSaid); }
      else if (b.dataset.npc === "more") { const rest = $("#npcCard .npc-rest"); rest.hidden = !rest.hidden; b.textContent = rest.hidden ? "More" : "Fewer"; b.setAttribute("aria-expanded", String(!rest.hidden)); }
      else act(b.dataset.key);
    });
    // the big "what next" line looks like a button, so it is one: it goes to whoever it names on this map
    const next = $("#storyNow");
    if (next) next.addEventListener("click", () => {
      const t = (state.tokens || []).find(k => k.map === viewMap() && isNpc(k) && k.name && next.textContent.includes(k.name));
      if (t) return npc(t);
      // or to the thing it names, the places to pick, or the one way out that is open
      const text = next.textContent, map = viewMap();
      if (/^Pick a place/.test(text)) return void ask({ type: "exitAnswer", connection, id: "places:" + map, key: "open" });
      // the road is clear: the press itself goes on to the place (its way out may lie off the screen)
      const on = (state.fightAsk || {}).exit;
      if (/^The road is clear/.test(text) && on && String(on.id).startsWith("onward:")) return void ask({ type: "exitAnswer", connection, id: on.id, key: "go" }).then(reply => tell(reply.message));
      const things = state.playerThings && state.playerThings.map === map ? state.playerThings.markers || [] : [];
      const thing = things.find(m => m.name && !m.taken && text.includes(m.name));
      if (thing) return goLook(thing, map);
      const foe = (state.tokens || []).find(k => k.map === map && !isNpc(k) && k.kind !== "player" && k.name && text.includes(k.name)), hero = ownHero(map);
      if (foe && hero) return void ask({ type: "move", id: hero.id, x: foe.x, y: foe.y, walk: true, near: true });
      const ways = state.playerExits && state.playerExits.map === map ? (state.playerExits.exits || []).filter(e => !e.shut) : [];
      if (ways.length === 1) return exitCard(ways[0]);
      if (state.selfRun && typeof Given === "object" && Given.openNext) return Given.openNext(); // only words: the card of what to do next opens again
      toast(text);
    });
    if (next && $("#nextStep")) $("#nextStep").addEventListener("click", () => next.click());
    $("#audiencePlace").addEventListener("click", () => { const c = Given.chosen(); $("#audience").close(); if (c) setPlacing(c); });
    $("#stage").addEventListener("pointerdown", e => {
      if (!placing || (e.pointerType === "mouse" && e.button !== 0)) return;
      if (e.target.closest("#initBar,#tokCard,#roomJump,#drawerBtn")) return;
      e.preventDefault(); e.stopImmediatePropagation();
      const r = $("#map").getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return toast("Click on the map picture.");
      const what = placing; setPlacing(null);
      ask({ type: "thingAdd", map: viewMap(), x, y, ...what }).then(reply => tell(reply.message));
    }, true);
    document.addEventListener("keydown", e => {
      if (e.key !== "Escape") return;
      if (placing) { e.preventDefault(); e.stopImmediatePropagation(); setPlacing(null); }
      else if (talking) closeNpc();
      else if (leaving) closeExit();
    }, true);
  }
  return { isNpc, npc, render, pin, fewFirst, sixes, exitCard: x => exitCard(x), ownHero, progressText, exitText, leftCard: (at, reply) => leftCard({ x: at.x, y: at.y, name: "there" }, reply.left, reply.message, viewMap()) };
})();
if (typeof module === "object" && module.exports) module.exports = Interact;
