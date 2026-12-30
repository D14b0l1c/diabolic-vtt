"use strict";
// Diabolic VTT - candy and Essence cards. When a Trick-or-Treat is rolled or an Essence is awarded, its card shows: on the
// DM's screen over the page, six seconds or until clicked; on a player's in the reader window over the screen until closed (given.js), an Essence for
// everybody and a candy for the player whose hero rolled it (the others read it in the chat). One at a time, never again
// after a reload (each is shown once per screen, and only within a minute of the roll). The hidden opening reward (many Treats for one hero, one after the
// other) is one summary card that grows. The same cards open from the thumbnails in the player's Campaign box and the DM's
// tracker.
//   pictures  Handouts/images/Candy/<candy name>.webp and Handouts/images/Essences/<Essence type>.webp in the campaign; a
//             missing picture leaves the card as text. The server gives a player an Essence picture only once it is awarded.
//   what      candy: the name, Trick or Treat, the hero, the dice and what it does. A rolled candy is held (held: true on
//             the roll's card): a Trick does nothing until it is crushed, a Treat until it is eaten. Essence: the name, Essence Discovered
//             (the first of its type) or Additional Essence Acquired, bottled or absorbed and by whom, the unique bottled
//             count; never its powers (a player's own absorbed hero's buff is in its Campaign box).
// events(), pending() and html() are pure (tested); the page part below them queues and shows the cards.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CardReveal = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  const WINDOW = 60000, SHOW = 6000;
  const e = v => String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const LABEL = { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma", speed: "ft speed", ac: "AC", attack: "to attack rolls", crit: "critical range" };
  const STATUS = { bottled: "Bottled", absorbed: "Absorbed", destroyed: "Smashed", faded: "Faded" };
  const candyPicture = name => "/content/Handouts/images/Candy/" + encodeURIComponent(name) + ".webp";
  const essencePicture = type => "/content/Handouts/images/Essences/" + encodeURIComponent(type) + ".webp"; // the server decides who may have it
  // "+1 Strength" / "-2 AC"
  const effect = r => r && r.stat && r.delta ? `${r.delta > 0 ? "+" : ""}${r.delta} ${LABEL[r.stat] || r.stat}` : "";

  // What happened lately, from the campaign the screen was sent: the DM's whole ledger or a player's view of it.
  // st: the state (sheets, for the DM's hero names). Answers candy and Essence events in the order they happened.
  function events(c, st, { dm } = {}) {
    c = c || {};
    const sheets = (st && st.sheets) || [], names = c.names || {};
    const name = id => names[id] || (sheets.find(s => s.id === id) || {}).name || "a hero";
    const candy = (dm ? c.candyLog : c.recentCandy) || [], ess = (dm ? c.essenceLedger : c.found) || [];
    const count = dm ? (c.essences || []).length : Number(c.essenceCount) || 0;
    // no longer with the hero who rolled it: a player's view says so, the DM's ledger has the entry itself
    const gone = r => !!r.gone || (!!r.state && (r.state !== "held" || r.holder !== r.heroId));
    const out = candy.map(r => ({ kind: "candy", id: r.id, at: Number(r.at) || 0, hero: r.heroId, heroName: name(r.heroId), name: r.name, trick: r.kind === "trick",
      discovery: r.source === "discovery", held: !gone(r), restore: !!r.restore, dice: [r.d4 ? "d4 " + r.d4 : "", "d20 " + r.d20, r.d6 ? "d6 " + r.d6 : ""].filter(Boolean).join(" · "), effect: effect(r) }));
    ess.forEach((x, i) => out.push({ kind: "essence", id: x.id, at: Number(x.at) || 0, name: x.type, status: x.status, holderName: x.holder ? name(x.holder) : "",
      first: !ess.slice(0, i).some(y => y.type === x.type), count, dm: !!dm, ...(x.use ? { use: x.use } : {}) }));
    return out.sort((a, b) => a.at - b.at);
  }

  // The cards still to show on this screen: events from the last minute it has not shown (seen(id) is true once shown).
  // Hidden opening Treats for the same hero, one after the other, become one summary card.
  function pending(list, now, seen) {
    const cards = [];
    for (const ev of list) {
      if (!ev.id || !ev.at || Math.abs(now - ev.at) > WINDOW || seen(ev.id)) continue;
      const last = cards[cards.length - 1];
      if (ev.kind === "candy" && ev.discovery) {
        if (last && last.kind === "summary" && last.hero === ev.hero) { last.ids.push(ev.id); last.items.push(ev.name); continue; }
        cards.push({ kind: "summary", hero: ev.hero, heroName: ev.heroName, ids: [ev.id], items: [ev.name] });
      } else cards.push({ ...ev, ids: [ev.id] });
    }
    return cards;
  }
  // the cards a screen playing that hero shows: every Essence, and the candy of its own hero (no hero: the table sees all)
  const forHero = (list, heroId) => (heroId ? list.filter(ev => ev.kind !== "candy" || ev.hero === heroId) : list);
  // { name: how many }, in the order first met
  function counts(items) { const n = {}; for (const x of items) n[x] = (n[x] || 0) + 1; return n; }

  // A picture that may be missing: the card keeps its text when it is (data-pic is dropped by the page on error).
  const picture = (src, alt, cls) => `<img class="${cls}" src="${e((typeof ContentKey === "object" ? ContentKey.src(src) : src))}" alt="${e(alt)}" data-pic>`;
  // An absorbed Essence's power as the table plays it (the server's essencePowerView), in two plain lines: what is applied by
  // itself, and the button with where it is found and how it stands now.
  const WHERE = { self: "on My moves", moves: "on My moves or on a monster's or friend's card", friend: "on a dying friend's card", foe: "on a monster's card", card: "in your Campaign box" };
  const STATE = { ready: "Ready.", armed: "Ready: it waits for its moment.", used: "Used: it comes back after a long rest.", choose: "Not chosen yet.", chosen: "Chosen." };
  function powerWords(p) {
    const b = p && p.button, auto = p && Array.isArray(p.auto) ? p.auto.join(" ") : "";
    return { auto, button: b ? `${b.label} (${WHERE[b.where] || "on My moves"}): ${b.hint}. ${b.state === "chosen" && b.spell ? "Chosen: " + b.spell + "." : STATE[b.state] || ""}`.trim() : "" };
  }
  function html(card) {
    if (card.kind === "summary") {
      const n = counts(card.items), total = card.items.length;
      return `<div class="card-face treat summary"><p class="card-head">Hidden Treats</p><p class="card-title">${e(card.heroName)} found ${total} ${total === 1 ? "Treat" : "Treats"}</p>
        <ul class="card-grid">${Object.entries(n).map(([k, v]) => `<li>${picture(candyPicture(k), k, "card-thumb")}<span>${e(k)}</span><b>×${v}</b></li>`).join("")}</ul></div>`;
    }
    if (card.kind === "candy") return `<div class="card-face ${card.trick ? "trick" : "treat"}"><p class="card-head">${card.trick ? "Trick" : "Treat"}</p>
      ${picture(candyPicture(card.name), card.name, "card-pic")}<p class="card-title">${e(card.name)}</p>
      <p class="card-line">Rolled by ${e(card.heroName)}${card.dice ? " · " + e(card.dice) : ""}</p>
      <p class="card-line">${card.trick ? (card.effect ? e(card.effect) + " on every monster of later encounters" : "On every monster of later encounters") : e(card.effect || "")}</p>
      ${card.held ? `<p class="card-line">${card.trick ? "Held: use it to curse the monsters of every later lair." : card.restore ? "Held: feed it to a hero at 0 hit points." : "Held: eat it, or give it to a hero within 5 ft."}</p>` : card.held === false ? `<p class="card-line">Already used or given away.</p>` : ""}</div>`;
    const status = STATUS[card.status] || card.status;
    const who = card.holderName ? (card.status === "bottled" ? "Carried by " : card.status === "absorbed" ? "Absorbed by " : "") + card.holderName : "";
    return `<div class="card-face essence ${e(card.status)}"><p class="card-head">${card.reveal === false ? "Essence" : card.first ? "Essence Discovered" : "Additional Essence Acquired"}</p>
      ${picture(essencePicture(card.name), card.name, "card-pic")}<p class="card-title">${e(card.name)}</p>
      <p class="card-line">${e(status)}${who && card.status !== "destroyed" && card.status !== "faded" ? " · " + e(who) : ""}</p>
      ${Number.isFinite(card.count) && card.reveal !== false ? `<p class="card-line">${e(card.count)} / 5 distinct bottled Essences</p>` : ""}
      ${card.visual ? `<p class="card-line">${e(card.visual)}</p>` : ""}${card.buff ? `<p class="card-line"><b>${card.dm ? "Buff" : "Your power"}:</b> ${e(card.buff)}</p>` : ""}${power(card.power)}</div>`;
  }

  function power(p) {
    const w = powerWords(p);
    return (w.auto ? `<p class="card-line"><b>Applied by itself:</b> ${e(w.auto)}</p>` : "") + (w.button ? `<p class="card-line"><b>Your button:</b> ${e(w.button)}</p>` : "");
  }

  // ----- the page: one overlay at a time -----
  const queue = [];
  let open = null;
  function show(doc, card) {
    if (open && open.card.kind === "summary" && card.kind === "summary" && open.card.hero === card.hero) {
      open.card.items.push(...card.items); open.face.innerHTML = html(open.card); clearTimeout(open.timer); open.timer = setTimeout(open.close, SHOW); return;
    }
    if (open) { const q = queue[queue.length - 1]; if (q && q.kind === "summary" && card.kind === "summary" && q.hero === card.hero) q.items.push(...card.items); else queue.push(card); return; }
    const o = doc.createElement("div");
    o.className = "card-overlay"; o.setAttribute("role", "dialog"); o.setAttribute("aria-label", card.kind === "essence" ? card.name : card.kind === "summary" ? "Hidden Treats" : card.name);
    o.innerHTML = `<div class="card-box">${html(card)}</div><p class="toll-skip">Click to continue</p>`;
    const face = o.querySelector(".card-box");
    const close = () => { clearTimeout(open && open.timer); if (o.parentNode) o.parentNode.removeChild(o); open = null; const next = queue.shift(); if (next) show(doc, next); };
    o.addEventListener("click", close);
    doc.body.appendChild(o);
    open = { card, face, close, timer: setTimeout(close, SHOW) };
  }
  // after every update: the new events of the last minute, each once on this screen
  function check(doc, store, c, st, opts, now) {
    if (!doc || !doc.body || !c) return 0;
    const seen = id => { try { return !!(store && store.getItem("dvtt-card-" + id)); } catch { return false; } };
    const cards = pending(forHero(events(c, st, opts), opts && opts.hero), now, seen);
    for (const card of cards) { for (const id of card.ids) try { store && store.setItem("dvtt-card-" + id, "1"); } catch {} if (opts && opts.sink) opts.sink(card); else show(doc, card); }
    return cards.length;
  }

  return Object.freeze({ events, pending, forHero, html, show, check, effect, candyPicture, essencePicture, STATUS, powerWords });
});
// In the page (after app.js): checked with every update on every screen. A card picture that is missing is dropped, so the
// card or thumbnail shows its text.
if (typeof document === "object") document.addEventListener("error", ev => { const t = ev.target; if (t && t.hasAttribute && t.hasAttribute("data-pic")) { const li = t.closest(".pc-thumb, .card-grid li, .led-card"); if (li) li.classList.add("no-pic"); t.remove(); } }, true);
if (typeof window === "object" && typeof renderAll === "function")
  renderAll = (base => function () { base(); const player = !isDM() && typeof Given === "object" && Given.reveal;
    if (player && !(playing() || {}).id) return; // a screen that has not picked its hero yet waits: the cards are its hero's
    CardReveal.check(document, localStorage, state.campaign, state, { dm: isDM(), ...(player ? { hero: (playing() || {}).id, sink: Given.reveal } : {}) }, Date.now()); })(renderAll);
