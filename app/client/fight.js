// Diabolic VTT - playing an encounter with one press (server.js "encounter play"; engine/encounter-play.js).
// A player's: tap a monster (or a button under My hero) and a card offers what this hero can do there, in plain words; one
// press does it. The DM's: on a monster's turn, one button plays it. Everybody: each thing that happens is shown in one
// large sentence. The server decides everything; this file only draws what it answers. Every text is put on the page as text.
const Fight = (() => {
  const node = typeof module === "object" && module && module.exports;
  const h = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const isFoe = t => !!t && !t.sheetId && (t.kind === "monster" || t.kind === "villain");
  const BIG = 4;
  // the few buttons shown large, and the rest behind "More": ready attacks, magic and powers first
  function split(choices) {
    choices = choices.filter(c => c.group !== "sneak" && c.group !== "combat"); // hiding, and the actions in combat, have a block of their own (sneakHtml, combatHtml)
    const main = choices.filter(c => c.group !== "trick" && c.group !== "extra"), sorted = [...main].sort((a, b) => !!a.off - !!b.off);
    const big = sorted.slice(0, BIG), rest = choices.filter(c => !big.includes(c)).sort((a, b) => (a.group === "extra") - (b.group === "extra"));
    return big.length ? { big, rest } : { big: rest.slice(0, BIG), rest: rest.slice(BIG) };
  }
  const button = c => `<button type="button" class="fc-do fc-${h(c.group)}" data-fight="do" data-key="${h(c.key)}"${c.area || c.people ? ` data-plan="1"` : ""}${c.off ? " disabled" : ""}><b>${h(c.label)}</b><small>${h(c.off || [c.area, c.sub].filter(Boolean).join(" · "))}</small></button>`;
  // "Sneak": how this hero goes out of sight, always in view on the hero's own card, each with one plain line
  const sneakHtml = choices => { const list = choices.filter(c => c.group === "sneak"); return list.length ? `<section class="fc-sneak"><h4>Sneak</h4><div class="fc-list">${list.map(button).join("")}</div></section>` : ""; };
  // "Actions in combat": what every hero can do with an action, by the names the rules give it. Always in view, never behind "More"
  const combatHtml = card => { const list = card.choices.filter(c => c.group === "combat"); return list.length ? `<section class="fc-combat"><h4>Actions in combat</h4>${card.kind === "self" ? `<p class="fc-note">To attack, cast a spell at a monster or help a friend: tap the monster or the friend.</p>` : ""}<div class="fc-list">${list.map(button).join("")}</div></section>` : ""; };
  // a monster out of reach: one button walks the hero up to it (the server finds the way; in a fight it costs movement)
  // (card.walk: an attack was left off the card because the monster is beyond its range)
  const tooFar = card => card.kind === "monster" && (!!card.walk || card.choices.some(c => /Move (\d+ ft )?(closer|next to it) first/.test(c.off || "")));
  function cardHtml(card, said, more, cool) { // cool: the table has "Try Something Cool" on (improvised.js)
    const { big, rest } = split(card.choices);
    return `<header><img src="${h(typeof ContentKey === "object" ? ContentKey.src(card.picture) : card.picture)}" alt=""><b>${h(card.name)}${card.hpMax ? `<small>${h(card.hp)} / ${h(card.hpMax)} HP</small><progress class="fc-hp" value="${h(card.hp)}" max="${h(card.hpMax)}"></progress>` : card.health && card.kind !== "self" ? `<small>${h(card.health)}</small>` : ""}</b><button type="button" class="mini" data-fight="close">Close</button></header>` +
      (said ? `<p class="fc-said" role="status">${h(said)}</p>` : "") + (card.note ? `<p class="fc-note">${h(card.note)}</p>` : "") + (card.range ? `<p class="fc-note fc-range">${h(card.range)}</p>` : "") +
      `<div class="fc-list">${big.map(button).join("")}</div>` +
      (rest.length ? `<button type="button" class="mini fc-more" data-fight="more" aria-expanded="${!!more}">${more ? "Fewer" : "More"}</button>${more ? `<div class="fc-list">${rest.map(button).join("")}</div>` : ""}` : "") +
      (tooFar(card) ? `<button type="button" class="mh-big go" data-fight="walk">Walk next to it</button>` : "") +
      combatHtml(card) + sneakHtml(card.choices) + (cool ? `<button type="button" class="mh-big" data-improv-open="${card.kind === "self" ? "" : h(card.targetId)}">Try Something Cool</button>` : "") + (card.canEnd ? `<button type="button" class="mh-big go" data-fight="end">End my turn</button>` : "");
  }
  // Before a spell with an area is cast (or a healing shared by several): who it catches, in words, the places the game offers,
  // and the button that does it. aim: what the server answered to fightAim. People to help are ticked, never more than "most".
  function aimHtml(aim) {
    const people = aim.people || [], full = people.filter(p => p.picked).length >= aim.most, friends = Number(aim.friends) || 0;
    return `<header><b>${h(aim.label)}${aim.text ? `<small>${h(aim.text)}${aim.range && (aim.shape || {}).from !== "self" ? `, up to ${h(aim.range)} ft away` : ""}</small>` : ""}</b><button type="button" class="mini" data-fight="back" aria-label="Back">✕</button></header>` +
      `<p class="fc-aim${friends ? " fc-warn" : ""}" role="status">${h(aim.words || "")}</p>` + (aim.off && aim.off !== aim.words ? `<p class="fc-note fc-warn">${h(aim.off)}</p>` : "") +
      (people.length ? `<div class="fc-list fc-people">${people.map(p => `<label class="fc-person"><input type="checkbox" data-fight="who" value="${h(p.id)}"${p.picked ? " checked" : ""}${!p.picked && (p.off || full) ? " disabled" : ""}><span><b>${h(p.name)}</b><small>${h(Math.max(0, p.hp))} / ${h(p.hpMax)} HP${p.off ? ` · ${h(p.off)}` : ""}</small></span></label>`).join("")}</div>` : "") +
      (aim.movable ? `<p class="fc-note">${h(aim.note || "Tap the map to aim it somewhere else.")}</p>` : "") +
      ((aim.spots || []).length > 1 ? `<div class="fc-list">${aim.spots.map((s, i) => `<button type="button" class="fc-spot" data-fight="spot" data-i="${i}"${aim.at && Math.hypot(aim.at.x - s.at.x, aim.at.y - s.at.y) < 1e-6 ? ` aria-pressed="true"` : ""}><b>${h(s.label)}</b><small>${h(s.words)}</small></button>`).join("")}</div>` : "") +
      ((aim.tune || []).length ? `<div class="fc-tune">${aim.tune.map((x, i) => `<button type="button" data-fight="tune" data-i="${i}"${x.on ? ` aria-pressed="true"` : ""}>${h(x.label)}</button>`).join("")}</div>` : "") +
      `<button type="button" class="mh-big go" data-fight="cast"${aim.off ? " disabled" : ""}>${friends ? "Do it anyway" : "Do it"}</button><button type="button" class="mh-big" data-fight="back">Back</button>`;
  }
  // the DM's one button for the turn on the tracker: null when a hero (or nobody) is up
  function monsterTurn(state, map) {
    const it = ((state && state.init) || {})[map], o = it && !it.waiting && it.order[it.turn];
    const t = o && (state.tokens || []).find(t => t.id === o.tokenId && t.map === map);
    return isFoe(t) ? { tokenId: t.id, name: t.name, done: !!(o.did && o.did.action) && !o.dash } : null;
  }
  const heroRooms = state => Object.fromEntries(((state && state.sheets) || []).filter(s => !s.role && s.room && (state.tokens || []).some(t => t.sheetId === s.id && t.map === s.room)).map(s => [s.id, s.room]));
  // the map the DM's screen should turn to, or "": a fight that has just started by itself, else the one map the heroes who
  // left the map on screen went to, when nobody stayed behind
  function whereTo(before, now, fought, init, view) {
    if (!before) return "";
    const fresh = Object.keys(init || {}).find(m => init[m].auto && !(fought || []).includes(m));
    if (fresh) return fresh;
    const left = Object.keys(before).filter(id => before[id] === view && now[id] && now[id] !== view);
    return left.length && !Object.values(now).includes(view) ? now[left[0]] : "";
  }
  // the pop-up a screen must answer: [heading, buttons as { does, id, key, label, sub }]. A player: a hit coming in first,
  // then initiative, then a creature walking away. The DM: who is still to roll, a hit being decided, and each ruling.
  const gotIt = new Set(); // notices this screen has said OK to
  const askButton = b => `<button type="button" class="fc-do${b.pick ? " fc-pick" : ""}" data-ask="${h(b.does)}" data-id="${h(b.id)}" data-key="${h(b.key)}"><b>${h(b.label)}</b>${b.sub ? `<small>${h(b.sub)}</small>` : ""}</button>`;
  function askParts(state, dm, map) {
    if (!dm) {
      const ask = state.fightAsk || {};
      if (ask.defend) return [{ text: ask.defend.text, buttons: ask.defend.options.map(o => ({ does: "defend", id: ask.defend.id, ...o })) }];
      if (ask.notice) return [{ text: ask.notice.text, buttons: ask.notice.options.map(o => ({ does: "notice", id: ask.notice.id, ...o })) }];
      if (ask.exit) return [{ text: ask.exit.text, buttons: ask.exit.options.map(o => ({ does: "exit", id: ask.exit.id, ...o })) }];
      if (ask.join) return [{ text: ask.join.text, buttons: ask.join.options.map(o => ({ does: "join", id: ask.join.id, ...o })) }];
      if (ask.roll) return [{ text: "A fight! Roll to see who goes first.", buttons: [{ does: "roll", id: ask.roll.sheetId, key: "", label: "Roll Initiative" }] }];
      if (ask.react) return [{ text: ask.react.text, buttons: [...ask.react.options.map(o => ({ does: "react", id: ask.react.id, ...o })), { does: "react", id: ask.react.id, key: "no", label: "Let it go" }] }];
      if (ask.lost) return [{ text: ask.lost.text, buttons: ask.lost.options.map(o => ({ does: "lost", id: ask.lost.id, ...o })) }];
      if (ask.rescue && !gotIt.has(ask.rescue.id)) return [{ text: ask.rescue.text, buttons: [{ does: "ok", id: ask.rescue.id, key: "", label: "OK" }] }];
      if (ask.farewell) return [{ text: ask.farewell.text, buttons: ask.farewell.options.map(o => ({ does: "farewell", id: "", ...o })) }];
      // an area with no DM: what the table noticed for this hero and what the hero may do there. soft: nothing waits for it
      if (ask.explore) return [{ text: ask.explore.text, soft: true, buttons: ask.explore.options.map(o => ({ does: "explore", id: ask.explore.id, ...o })) }];
      return [];
    }
    const out = [], it = (state.init || {})[map];
    const waiting = it ? it.order.filter(o => o.pending).map(o => o.name) : [];
    if (waiting.length) out.push({ text: "Waiting for initiative: " + waiting.join(", ") + ".", buttons: [{ does: "fill", id: map, key: "", label: "Roll for them" }] });
    if (state.pendingHit) out.push({ text: "A hero is choosing what to do about a hit.", buttons: [{ does: "take", id: state.pendingHit.id, key: "take", label: "They take the hit" }] });
    for (const a of state.dmAsks || []) out.push({ text: a.text, buttons: [{ does: "seen", id: a.id, key: "", label: a.death ? "Roll it for them" : a.answer ? a.answer : "OK" }] });
    return out;
  }
  const askHtml = parts => parts.map(p => `<section><p>${h(p.text)}</p><div class="fc-list">${p.buttons.map(askButton).join("")}</div></section>`).join("");
  // another hero's token: its card offers help, things to give and asking to join
  const isFriend = t => { if (node) return false; const mine = playing(); return !!mine && !!t.sheetId && t.sheetId !== mine.id && (state.sheets || []).some(s => s.id === t.sheetId && !s.role) && (state.tokens || []).some(x => x.sheetId === mine.id && x.map === t.map); };
  // whether this player has something to answer now, or is in a fight: a story card waits until then
  const waitingOn = (state, map) => [...askParts(state, false, map).filter(p => !p.soft).map(p => p.text), ...((state.init || {})[map] ? ["fight " + map] : [])];
  // a turn about to pass by itself (fightAsk.hurry): the words of its countdown; "" when there is nothing to say
  const hurryText = secs => (secs > 0 ? `Your turn ends in ${secs} second${secs === 1 ? "" : "s"}.` : "Your turn is ending.");
  const api = { isFoe, isFriend, split, tooFar, cardHtml, aimHtml, monsterTurn, heroRooms, whereTo, askParts, askHtml, waitingOn, hurryText };
  if (node) { module.exports = api; return api; }

  // ---------- on the page ----------
  let open = null; // { targetId, card, said, more, sig }
  const box = () => $("#fightCard");
  async function ask(action) {
    try {
      const r = await send(action);
      if (!r.ok) return { message: (await refusalText(r)).trim() || "That could not be done." };
      return r.status === 200 ? await r.json() : {};
    } catch { return { message: "Connection failed. Try again." }; }
  }
  function draw() {
    const el = box(); if (!el) return;
    el.hidden = !open || !open.card;
    const aim = !el.hidden && open.aim;
    el.classList.toggle("aiming", !!aim);
    el.innerHTML = el.hidden ? "" : aim ? aimHtml(aim) : cardHtml(open.card, open.said, open.more, (state.improv || {}).on);
    if (aim && aim.shape) AreaAim.show(aim, at => look({ at, ...shaped(aim) })); else AreaAim.clear();
  }
  const shaped = aim => (aim.how ? { how: aim.how } : {}); // a wall keeps its shape when it is put somewhere else
  const close = () => { open = null; draw(); };
  // what the chosen spell would do from here: asked before it is cast, and again for every other place or person
  async function look(more, key) {
    const mine = open; if (!mine) return;
    mine.key = key || mine.key; mine.how = more || {};
    const turn = mine.asked = (mine.asked || 0) + 1, spots = mine.aim && mine.aim.spots;
    const reply = await ask({ type: "fightAim", connection, targetId: mine.targetId, key: mine.key, ...mine.how });
    if (open !== mine || mine.asked !== turn) return;
    if (!reply.aim) { mine.aim = null; mine.said = reply.message || "You cannot do that now."; return draw(); }
    mine.aim = { ...reply.aim, spots: (reply.aim.spots || []).length || !spots ? reply.aim.spots : spots }; draw(); // (the places offered first stay on the card)
  }
  const back = () => { if (open) { open.aim = null; open.asked = (open.asked || 0) + 1; draw(); } };
  async function show(targetId) {
    const npc = $("#npcCard"); if (npc) { npc.hidden = true; npc.innerHTML = ""; }
    const mine = open = { targetId, card: null, said: "", more: false, sig: signature() };
    const reply = await ask({ type: "fightCard", connection, targetId });
    if (open !== mine) return;
    if (!reply.card) { close(); if (reply.message) toast(reply.message); return; }
    open.card = reply.card; draw();
  }
  async function press(key, how) {
    const mine = open; if (!mine) return;
    mine.aim = null; if (how) draw();
    for (const b of box().querySelectorAll("button[data-fight=do]")) b.disabled = true; // one press, one thing
    const reply = await ask({ type: "fightDo", connection, targetId: mine.targetId, key, ...how });
    if (open !== mine) return;
    mine.said = reply.message || ""; if (reply.card) mine.card = reply.card;
    mine.sig = signature(); draw();
  }
  async function walkUp() {
    const mine = open, hero = playing(), own = hero && (state.tokens || []).find(t => t.sheetId === hero.id && t.map === viewMap()), target = mine && (state.tokens || []).find(t => t.id === mine.targetId);
    if (!mine || !own || !target) return;
    const reply = await ask({ type: "move", id: own.id, x: target.x, y: target.y, walk: true, near: true });
    if (open !== mine) return;
    mine.said = reply.message || (reply.arrived === false ? "Your hero could not get all the way there." : "");
    const again = await ask({ type: "fightCard", connection, targetId: mine.targetId });
    if (open !== mine) return;
    if (again.card) mine.card = again.card;
    mine.sig = signature(); draw();
  }
  // what would change the buttons of an open card: the turn, who is on the map, anybody's health
  function signature() {
    const it = (state.init || {})[viewMap()];
    return JSON.stringify([viewMap(), it && [it.round, it.turn, it.order.length], (state.tokens || []).filter(t => t.map === viewMap()).map(t => [t.id, t.x, t.y, !!t.down, t.hp]),
      (state.sheets || []).filter(s => !s.role).map(s => [s.hp, s.play]), state.turnGuide]);
  }
  async function refresh() {
    if (!open || !open.card || isDM()) return;
    const mine = open, sig = signature(); if (sig === mine.sig) return;
    mine.sig = sig;
    const reply = await ask({ type: "fightCard", connection, targetId: mine.targetId });
    if (open !== mine) return;
    if (!reply.card) return close();
    mine.card = reply.card;
    // (while it is being aimed the shape stays, and who is in it is asked again: somebody has moved)
    if (mine.aim) look(mine.how); else draw();
  }
  // under My hero: a button for every monster in the room, one for the hero's own moves, and friends who need help
  function picker() {
    const el = $("#fightPick"); if (!el) return;
    const hero = !isDM() && playing(), own = hero && (state.tokens || []).find(t => t.sheetId === hero.id && t.map === viewMap());
    const foes = own ? state.tokens.filter(t => t.map === own.map && isFoe(t) && !t.down) : [];
    const hurt = own ? state.tokens.filter(t => t.map === own.map && t.sheetId && t.sheetId !== hero.id && (state.sheets || []).some(s => s.id === t.sheetId && !s.role && s.hp < s.hpMax)) : [];
    const fighting = foes.length > 0;
    const count = new Map(), name = t => { const n = (count.get(t.name) || 0) + 1; count.set(t.name, n); return t.name + (foes.filter(x => x.name === t.name).length > 1 ? " " + n : ""); };
    const html = !own ? "" : (fighting ? `<h3>Fight!</h3><p class="hint">Tap who you want to do something to.</p>` : "") +
      foes.map(t => `<button type="button" class="mh-big fp-foe" data-fight="open" data-id="${h(t.id)}">${h(name(t))}</button>`).join("") +
      hurt.map(t => `<button type="button" class="mh-big" data-fight="open" data-id="${h(t.id)}">Help ${h(t.name)}</button>`).join("") +
      `<button type="button" class="mh-big" data-fight="open" data-id="${h(own.id)}">My moves</button>` + ((state.improv || {}).on ? `<button type="button" class="mh-big fp-cool" data-improv-open="">Try Something Cool</button>` : "");
    el.hidden = !html;
    if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; }
  }
  // the DM: one button plays the monster whose turn it is
  function dmButton() {
    const el = $("#monsterGo"); if (!el) return;
    const up = isDM() && monsterTurn(state, viewMap());
    el.hidden = !up;
    if (up) { el.textContent = up.done ? `▶ End ${up.name}'s turn` : `▶ ${up.name}'s turn: play it`; el.dataset.map = viewMap(); }
  }
  let timer = 0;
  function banner(text) {
    const el = $("#fightBanner"); if (!el) return;
    el.textContent = text; el.hidden = false;
    clearTimeout(timer); timer = setTimeout(() => { el.hidden = true; }, 6000);
  }
  // the DM's screen goes where the heroes go: when the room on screen is left by its last heroes, and to a fight that starts
  let rooms = null, fights = null;
  function follow() {
    if (!isDM()) return;
    const now = heroRooms(state), live = Object.keys(state.init || {});
    const to = whereTo(rooms, now, fights, state.init, viewMap());
    rooms = now; fights = live;
    if (to && to !== viewMap()) jumpTo(to);
  }
  function prompts() {
    const el = $("#fightAsk"); if (!el) return;
    const parts = askParts(state, isDM(), viewMap()), html = askHtml(parts);
    // soft: nothing waits for it ("What would you like to do?"), so it steps aside while a story card is up (style.css)
    el.hidden = !html; el.className = (isDM() ? "for-dm" : "for-player") + (parts.length && parts.every(p => p.soft) ? " soft" : "");
    if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; }
    // the card in the middle asks this player for initiative: the turn bar and the banner do not say it as well (style.css)
    if (document.body && document.body.classList) document.body.classList.toggle("asking-roll", !isDM() && parts.some(p => p.buttons.some(b => b.does === "roll")));
  }
  // The countdown of a turn that is about to pass by itself, with one button for more time. The server says how long is
  // left when it starts; this screen counts down from there by its own clock.
  let hurry = null, hurryTick = 0;
  function hurryDraw() {
    let el = $("#turnHurry");
    const now = !isDM() && (state.fightAsk || {}).hurry;
    if (!now) { hurry = null; clearInterval(hurryTick); hurryTick = 0; if (el) el.hidden = true; return; }
    if (!el) {
      el = document.createElement("div"); el.id = "turnHurry"; el.setAttribute("role", "status");
      el.innerHTML = `<b></b><button type="button" class="mh-big go" data-ask="lost" data-id="" data-key="more">I need more time</button>`;
      document.body.appendChild(el);
    }
    if (!hurry || hurry.id !== now.id || hurry.left !== now.left) hurry = { id: now.id, left: now.left, until: Date.now() + now.left };
    el.querySelector("b").textContent = hurryText(Math.ceil((hurry.until - Date.now()) / 1000));
    el.hidden = false;
    if (!hurryTick) hurryTick = setInterval(hurryDraw, 1000);
  }
  async function answer(b) {
    const { ask: does, id, key } = b.dataset;
    if (does === "ok") { gotIt.add(id); prompts(); if (typeof Given === "object") Given.render(); return; } // a card that waited may open now
    b.disabled = true;
    if (does === "level" && typeof LevelUpView === "object") { LevelUpView.open(id); return; } // the level-up screen asks the rest
    if (does === "roll") await rollMyInitiative(id);
    else {
      const reply = await ask(does === "defend" || does === "take" ? { type: "fightDefend", connection, id, key } : does === "react" ? { type: "fightReact", connection, id, key }
        : does === "level" ? { type: "levelMine", connection, sheetId: id }
        : does === "exit" || does === "notice" ? { type: "exitAnswer", connection, id, key } : does === "join" ? { type: "joinAnswer", connection, id, key }
        : does === "lost" ? { type: "fightLost", connection, key } : does === "farewell" ? { type: "farewell", connection, key } : does === "explore" ? { type: "exploreDo", connection, id, key }
        : does === "fill" ? { type: "initFill", map: id } : does === "door" ? { type: "doorTry", connection, handle: id, key } : { type: "fightSeen", id });
      if (reply.message) toast(reply.message);
    }
    b.disabled = false;
  }
  // a locked door: what this hero could try on it
  function door(handle, message, tries) {
    const el = $("#doorTries"); if (!el) return;
    el.innerHTML = askHtml([{ text: message, buttons: [...tries.map(t => ({ does: "door", id: handle, ...t })), { does: "shut", id: handle, key: "", label: "Leave it" }] }]);
    el.hidden = false;
  }
  function render() {
    follow(); picker(); dmButton(); refresh(); prompts(); hurryDraw(); if (typeof Improv === "object") Improv.render();
    const auto = $("#autoFight"); if (auto && isDM()) auto.checked = state.autoFight !== false;
    const seeHp = $("#monsterHp"); if (seeHp && isDM()) seeHp.checked = state.monsterHp !== false;
    const paused = $("#pausedBanner"); if (paused) paused.hidden = !state.paused;
    const pause = $("#pauseGame"); if (pause && isDM()) pause.textContent = state.paused ? "Resume" : "Pause";
  }
  document.addEventListener("click", async e => {
    const q = e.target.closest("button[data-ask]");
    if (q) { const tries = $("#doorTries"); if (tries && tries.contains(q)) tries.hidden = true; return q.dataset.ask === "shut" ? undefined : answer(q); }
    const b = e.target.closest("button[data-fight]"); if (!b) return;
    const what = b.dataset.fight;
    if (what === "open") return show(b.dataset.id);
    if (what === "close") return close();
    if (what === "more" && open) { open.more = !open.more; return draw(); }
    if (what === "do") return b.dataset.plan ? look(null, b.dataset.key) : press(b.dataset.key);
    if (what === "back") return back();
    if (what === "spot" && open && open.aim) return look({ at: open.aim.spots[Number(b.dataset.i)].at });
    if (what === "tune" && open && open.aim) return look({ ...(open.aim.at ? { at: open.aim.at } : {}), how: open.aim.tune[Number(b.dataset.i)].how });
    if (what === "cast" && open && open.aim) return press(open.key, open.aim.people ? { picks: open.aim.people.filter(p => p.picked).map(p => p.id) } : open.aim.at && open.aim.movable ? { at: open.aim.at, ...shaped(open.aim) } : {});
    if (what === "walk") { b.disabled = true; return walkUp(); }
    if (what === "end") { const hero = playing(), it = hero && (state.init || {})[viewMap()]; close(); if (it) endMyTurn(viewMap(), hero.id); }
  });
  document.addEventListener("change", e => {
    const box = e.target.closest && e.target.closest("input[data-fight=who]"); if (!box || !open || !open.aim) return;
    look({ picks: [...document.querySelectorAll("#fightCard input[data-fight=who]:checked")].map(x => x.value) });
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && open) (open.aim ? back : close)(); });
  const go = $("#monsterGo");
  if (go) go.addEventListener("click", async () => { go.disabled = true; const reply = await ask({ type: "monsterGo", map: go.dataset.map }); go.disabled = false; if (reply.message && !reply.message.startsWith("The ")) toast(reply.message); });
  const auto = $("#autoFight");
  if (auto) auto.addEventListener("change", () => send({ type: "autoFight", on: auto.checked }));
  const seeHp = $("#monsterHp");
  if (seeHp) seeHp.addEventListener("change", () => send({ type: "monsterHp", on: seeHp.checked }));
  const pause = $("#pauseGame");
  if (pause) pause.addEventListener("click", () => send({ type: "pause", on: !state.paused }));
  const logBefore = addLog;
  addLog = function (m, old) { logBefore(m, old); if (!old && m.fight) banner(m.text); };
  const renderInitBefore = renderInit;
  renderInit = function () { renderInitBefore(); render(); };
  return { ...api, open: show, close, render, door };
})();
