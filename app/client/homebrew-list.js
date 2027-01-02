"use strict";
// Diabolic VTT - homebrew by creator: the one list and the one card for it (docs/homebrew-builder.md). The Homebrew Builder page, the Library's
// Homebrew shelf and the game's "Homebrew by creator" window all draw with this, so a thing looks the same wherever it is read.
// The kinds have one set of names, in one order: GROUPS, and NAMES for a single thing.
// Nothing here leads outside the server: a creator is named, and no address is shown or linked. What is kept is not changed; an address
// in a text is only left out of what is shown.
//   GROUPS, NAMES, groupOf(kind), called(kind)
//   sectionsOf(told, own)      the sections of a DM's list: "Your homebrew", then every creator by name. told: as GET /api/homebrew-builder/creators
//                              answers, own: as GET /api/homebrew-builder/own answers ({ things, shelves }) or null
//   gameSections(told)         the sections of what a game has, as GET /api/homebrew/by-creator answers
//   listHtml(sections, opts)   the creators, folded, each with its kinds as buttons and its entries
//   cardHtml(card, opts)       one entry as a card: its name, what it is, whose, its facts, its text, its pictures
//   shownText(text)            a text as it is shown: without the closing line that names the original post, and without addresses
//   shows(entry, find, group)  whether a search and a chosen kind leave an entry in the list
//   mount(box, cfg)            the list in a page: cfg.read() -> { sections, note }, cfg.card(entry) -> card, cfg.actions(entry, card) -> html
//   reader(win)                read and card for a screen that only reads: the DM's list, else what the open game has
//   open(doc, win)             the list in a window of its own
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(); else root.HomebrewList = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  const GROUPS = Object.freeze([["Items", ["item", "magic-item", "weapon", "armor"]], ["Spells", ["spell"]], ["Creatures", ["monster", "npc"]], ["Species", ["race"]], ["Classes", ["class"]], ["Subclasses", ["subclass"]],
    ["Feats", ["feat"]], ["Backgrounds", ["background"]], ["Other", ["ability", "mechanic", "lore", "trap", "poison", "disease", "madness", "effect", "condition"]]].map(g => Object.freeze(g)));
  const NAMES = Object.freeze({ item: "Item", "magic-item": "Magic Item", weapon: "Weapon", armor: "Armor", spell: "Spell", monster: "Monster", npc: "NPC", race: "Species", class: "Class", subclass: "Subclass", feat: "Feat", background: "Background",
    ability: "Rule or Feature", mechanic: "Campaign Rule", lore: "Story Text", trap: "Trap", poison: "Poison", disease: "Disease", madness: "Madness", effect: "Effect", condition: "Condition" });
  const MINE = "Your homebrew", TABLE = "Made at this table";
  const called = kind => NAMES[kind] || String(kind || "").replace(/-/g, " ").replace(/^./, c => c.toUpperCase());
  const groupOf = kind => (GROUPS.find(([, kinds]) => kinds.includes(kind)) || GROUPS[GROUPS.length - 1])[0];
  const esc = v => String(v ?? "").replace(/[&<>"']/g, x => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[x]);
  const own = u => /^\/homebrew-pictures\/[a-z0-9-]+\/[a-z0-9-]+\.webp$/.test(String(u));
  const count = (n, one, many) => n + " " + (n === 1 ? one : many);
  const byName = (a, b) => a.name.localeCompare(b.name);
  const shows = (e, find, group) => (!group || groupOf(e.kind) === group) && (!String(find).trim() || [e.name, e.creator, called(e.kind)].join(" ").toLowerCase().includes(String(find).trim().toLowerCase()));

  // ---------- what is listed ----------
  function sectionsOf(told, mine) {
    const t = told || {}, things = (mine && mine.things) || [], named = (mine && mine.shelves) || [], installed = (t.creators || []).map(c => c.creator);
    const thing = x => ({ at: "own " + x.kind + "/" + x.id, kind: x.kind, name: x.name, dmOnly: !!x.dmOnly, thing: x });
    const out = [];
    if (mine) out.push({ creator: MINE, mine: true, entries: things.filter(x => !x.shelf).map(x => ({ ...thing(x), creator: MINE })) });
    const makers = (t.creators || []).map(c => ({ creator: c.creator, installed: true, inGame: c.collections.some(s => s.inGame),
      entries: [...c.collections.flatMap(s => s.entries.map(e => ({ at: s.release + " " + e.key, kind: e.kind, name: e.name, dmOnly: !!e.dmOnly, creator: c.creator, release: s.release, key: e.key }))),
        ...things.filter(x => x.shelf === c.creator).map(x => ({ ...thing(x), creator: c.creator, added: true }))] }));
    const shelves = [...new Set([...named, ...things.map(x => x.shelf).filter(Boolean)])].filter(n => !installed.includes(n))
      .map(n => ({ creator: n, mine: true, named: true, entries: things.filter(x => x.shelf === n).map(x => ({ ...thing(x), creator: n })) }));
    return [...out, ...[...makers, ...shelves].sort((a, b) => a.creator.localeCompare(b.creator))];
  }
  const gameSections = told => ((told && told.creators) || []).map(c => ({ creator: c.creator || TABLE, game: true, inGame: true, table: !c.creator,
    entries: (c.entries || []).map(e => ({ at: "game " + e.key, kind: e.kind, name: e.name, dmOnly: !!e.dmOnly, creator: c.creator || TABLE, key: e.key, game: true })) }));

  // ---------- the list ----------
  const marks = e => [called(e.kind), e.added && "Added here", e.thing && e.thing.keeper && "Shared by " + e.thing.keeper, e.thing && e.thing.shared && !e.thing.keeper && "Shared with the other DMs", e.dmOnly && "Only the DM sees it"].filter(Boolean);
  // One short line under a creator's name, and the rest behind a fold.
  function useHtml(s) {
    const table = `<a href="/">Open the table</a>`;
    if (s.game) return `<p class="hbl-use">${s.table ? "Added to this game by its DM." : "In this game."}</p>`;
    if (s.mine) return `<p class="hbl-use">${s.named ? "A collection of this server, under a name you gave it." : "Made on this server."} Kept apart from every game until you add it to one.</p>`;
    return `<p class="hbl-use">${s.inGame ? "Installed, and in the open game." : "Installed, but switched off in the open game."} ${table}</p>
      <details class="hbl-how"><summary>How to use it</summary><p>${s.inGame ? "Every game has what is installed, unless its DM switches it off there. At the table its entries are in <b>Find</b> and in the lists of the hero builder under this name: give an item, or add a spell, on a hero's sheet. Creatures are in the DM's monster list."
        : `The DM of the open game chose "not in this game". That is changed in the game, in the <b>Library</b> tab, under <b>Homebrew files and collections</b>.`} What the creator made is never changed here. What you add under this name is yours, is kept on this server and is marked <b>Added here</b>.</p></details>`;
  }
  // opts.lead(entry): html in front of an entry's name (a tick box on the builder's page); opts.more(section): html under a creator's line
  function listHtml(sections, opts = {}) {
    return (sections || []).map(s => {
      const groups = GROUPS.map(([title]) => [title, s.entries.filter(e => groupOf(e.kind) === title).sort(byName)]).filter(([, some]) => some.length);
      return `<details class="hbl-maker" data-creator="${esc(s.creator)}"><summary><span class="hbl-name">${esc(s.creator)}</span> <small>${s.entries.length ? count(s.entries.length, "entry", "entries") : "Nothing yet"}${s.installed && !s.inGame ? " · not in this game" : ""}</small></summary>
        ${useHtml(s)}${opts.more ? opts.more(s) : ""}${!groups.length ? "" : `<div class="hbl-tabs" role="group" aria-label="${esc("Kinds of " + s.creator)}">${groups.map(([title, some]) => `<button type="button" class="hbl-tab" data-group="${title}" aria-pressed="false">${title} <small>${some.length}</small></button>`).join("")}</div>`}
        ${groups.map(([title, some]) => `<div class="hbl-panel" data-group="${title}" hidden><h4 class="hbl-group">${title}</h4>${some.map(e =>
          `<details class="hbl-card" data-at="${esc(e.at)}" data-kind="${esc(e.kind)}" data-name="${esc(e.name)}" data-creator="${esc(e.creator)}"><summary>${opts.lead ? opts.lead(e) : ""}<b>${esc(e.name)}</b> <small>${esc(marks(e).join(" · "))}</small></summary><div class="hbl-body"></div></details>`).join("")}</div>`).join("")}</details>`;
    }).join("");
  }

  // ---------- one card ----------
  const ord = n => n + (["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || "th");
  const ADDRESS = /[ \t]?(?:https?:\/\/|www\.)[^\s<>"')\]]+/gi;
  // The closing line "Created by ... Original post: <address>" is said once by the card itself; no address is printed.
  function shownText(text) {
    return String(text ?? "").replace(/\s*(?:(?:Created|Made|Written) by [^\n]{1,120}?[.!]?\s*)?Original post:\s*\S+\s*$/i, "").replace(/[ \t]*(?:(?:Created|Made|Written) by [^\n]{1,120}?[.!]?\s*)?Original post:\s*(?:https?:\/\/|www\.)\S+/gi, "").replace(ADDRESS, "").replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trimEnd();
  }
  // What the rules lists say of an entry beside its text: [label, words].
  function facts(e) {
    const signed = n => (n >= 0 ? "+" : "") + n, list = v => (Array.isArray(v) && v.length ? v.join(", ") : ""), cap = s => String(s).replace(/^./, c => c.toUpperCase());
    return [e.kind === "spell" && ["Level", e.level ? ord(e.level) + " level" : "Cantrip"], e.kind === "spell" && e.school && ["School", cap(e.school)], e.kind === "spell" && ["Classes", list(e.classes)], ["Casting time", e.castingTime],
      ["Range", typeof e.range === "string" ? e.range : Array.isArray(e.range) ? e.range.join("/") + " ft." : ""], ["Components", list(e.components)], ["Duration", e.duration], ["Type", typeof e.type === "string" && cap(e.type)], ["Rarity", cap(list(e.rarity) || (typeof e.rarity === "string" ? e.rarity : ""))],
      ["Attunement", e.attunement && "Required"], ["Weapon", e.weaponKind && cap(e.weaponKind)], ["Damage", e.damage && e.damage + " " + (e.damageType || "")], ["Properties", list(e.properties)], ["Armor Class", e.baseAc], ["Ability bonus", e.abilityBonus && typeof e.abilityBonus === "object" && Object.entries(e.abilityBonus).map(([k, n]) => signed(n) + " " + k.toUpperCase()).join(", ")],
      ["Speed", e.speed && e.speed + " ft."], ["Traits", list(e.traits)], ["Languages", list(e.languages)], ["Skills", list(e.skills)], ["Hit die", e.hitDie && "d" + e.hitDie], ["Weight", typeof e.weight === "number" && e.weight + " lb."], ["Prerequisite", typeof e.prerequisite === "string" && e.prerequisite]]
      .filter(f => f && (typeof f[1] === "string" || typeof f[1] === "number") && String(f[1]).trim()).map(([k, v]) => [k, String(v).trim()]);
  }
  // A stat block the app wrote (Markdown): headings, bold, italics, lists and tables. Everything else is plain text.
  function page(mdText) {
    const inline = s => esc(s).replace(/\*\*\*(.+?)\*\*\*/g, "<b><i>$1</i></b>").replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(^|[\s(])[*_]([^*_\n]+?)[*_](?=[\s).,;:!?]|$)/g, "$1<i>$2</i>");
    const out = []; let list = [], rows = [], para = [];
    const flush = () => {
      if (list.length) out.push(`<ul>${list.map(x => `<li>${inline(x)}</li>`).join("")}</ul>`);
      if (rows.length) { const body = rows.filter(r => !/^\|?[\s:|-]+\|?$/.test(r)).map(r => r.replace(/^\||\|$/g, "").split("|").map(c => c.trim())); out.push(`<table class="hbl-table">${body.map((r, i) => `<tr>${r.map(c => (i ? `<td>${inline(c)}</td>` : `<th>${inline(c)}</th>`)).join("")}</tr>`).join("")}</table>`); }
      if (para.length) out.push(`<p>${para.map(inline).join("<br>")}</p>`);
      list = []; rows = []; para = [];
    };
    for (const raw of shownText(mdText).split("\n")) {
      const l = raw.trim(), h = /^(#{1,6})\s+(.*)$/.exec(l);
      if (!l) flush(); else if (h) { flush(); out.push(`<h5 class="hbl-h${Math.min(h[1].length, 3)}">${inline(h[2])}</h5>`); }
      else if (/^(?:---+|\*\*\*+|___+)$/.test(l)) { flush(); out.push("<hr>"); }
      else if (/^[-*]\s+/.test(l)) { if (rows.length || para.length) flush(); list.push(l.replace(/^[-*]\s+/, "")); }
      else if (l.startsWith("|")) { if (list.length || para.length) flush(); rows.push(l); }
      else { if (list.length || rows.length) flush(); para.push(l.replace(/^>\s?/, "")); }
    }
    flush(); return out.join("");
  }
  function picturesHtml(set, name) {
    const all = set && typeof set.by === "string" && set.by && Array.isArray(set.pictures) ? set.pictures.filter(own) : []; if (!all.length) return "";
    return `<div class="hbl-pics">${all.map((u, i) => `<button type="button" class="hbl-pic" data-hbl-pic="${esc(u)}" data-hbl-name="${esc(name)}" data-hbl-by="${esc(set.by)}" aria-label="${esc(`${name}, picture ${i + 1} of ${all.length}: show it large`)}"><img src="${esc(typeof ContentKey === "object" ? ContentKey.src(u) : u)}" alt="" loading="lazy"></button>`).join("")}</div>`;
  }
  // card: { kind, name, creator, dmOnly, option?, page?, credit?, pictures?, added?, mine?, from? }. opts.actions: html under the card.
  function cardHtml(c, opts = {}) {
    if (!c) return `<p class="hint">Reading...</p>`;
    const o = c.option || null, said = o ? facts(o) : [], text = o ? shownText(o.text || "") : "", pics = picturesHtml(c.pictures, c.name);
    const whose = c.added ? `Added here under ${c.creator} · made on this server, not by ${c.creator}` : c.mine ? c.creator : "By " + c.creator;
    const more = c.credit && !String(c.credit).includes(c.creator) ? shownText(c.credit) : "";
    return `<article class="hbl-cardbox${pics ? " has-pics" : ""}"><header><h4>${esc(c.name)}</h4><p class="hbl-whose">${esc([called(c.kind), whose, c.from && shownText(c.from), c.dmOnly && "Only the DM sees it"].filter(Boolean).join(" · "))}</p></header>
      <div class="hbl-cols"><div class="hbl-main">${said.length ? `<dl class="hbl-facts">${said.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>` : ""}${text ? `<div class="hbl-text">${esc(text)}</div>` : ""}${!o && c.page ? `<div class="hbl-page">${page(c.page)}</div>` : ""}
      ${more ? `<p class="hint">${esc(more)}</p>` : ""}${o && Array.isArray(o.manual) && o.manual.length ? `<p class="hint">Not worked out by the app: ${esc(shownText(o.manual.join("; ")))}.</p>` : ""}</div>${pics}</div>${opts.actions ? `<footer class="hbl-actions">${opts.actions}</footer>` : ""}</article>`;
  }
  const pure = { GROUPS, NAMES, MINE, TABLE, called, groupOf, sectionsOf, gameSections, listHtml, cardHtml, shownText, facts, shows };
  if (typeof document === "undefined") return { ...pure, mount() {}, reader() {}, open() {} };

  // ---------- on a page ----------
  let view = null;
  function large(doc, b) {
    const all = [...b.parentElement.querySelectorAll("[data-hbl-pic]")].map(x => x.dataset.hblPic); let n = all.indexOf(b.dataset.hblPic);
    if (!view) { view = doc.createElement("dialog"); view.className = "hbl-view"; view.setAttribute("aria-label", "Picture"); doc.body.append(view); view.addEventListener("click", e => { const to = e.target.dataset && e.target.dataset.hblTo; if (to === "close" || e.target === view) view.close(); else if (to) view.draw(Number(to)); }); }
    view.draw = at => { n = (at + all.length) % all.length; const src = typeof ContentKey === "object" ? ContentKey.src(all[n]) : all[n]; view.innerHTML = `<h2>${esc(b.dataset.hblName)}</h2><img src="${esc(src)}" alt="${esc(b.dataset.hblName)}"><p class="hbl-whose">By ${esc(b.dataset.hblBy)}</p><p class="hbl-actions">${all.length > 1 ? `<button type="button" data-hbl-to="${n - 1}">Previous</button><span>${n + 1} of ${all.length}</span><button type="button" data-hbl-to="${n + 1}">Next</button>` : ""}<button type="button" data-hbl-to="close">Close</button></p>`; };
    view.draw(n); if (!view.open) view.showModal();
  }
  function mount(box, cfg) {
    const doc = box.ownerDocument, id = "hbl" + Math.random().toString(36).slice(2, 8);
    let sections = [], entries = new Map(), failed = ""; const cards = new Map(), state = { makers: new Set(), tabs: new Map(), card: "" };
    box.classList.add("hbl");
    box.innerHTML = `<div class="hbl-bar"><label class="hbl-find"><span>Search</span><input type="search" data-hbl="find" placeholder="A name, a kind or a creator" autocomplete="off"></label><label class="hbl-show"><span>Show</span><select data-hbl="kind"></select></label></div><p class="hint" data-hbl="none" role="status" hidden></p><div data-hbl="list"></div><div data-hbl="note"></div>`;
    const $ = n => box.querySelector(`[data-hbl="${n}"]`), find = $("find"), kind = $("kind"), list = $("list");
    const press = (maker, group) => { for (const b of maker.querySelectorAll(".hbl-tab")) b.setAttribute("aria-pressed", String(b.dataset.group === group)); };
    function sift() {
      const q = find.value, g = kind.value, searching = !!q.trim();
      for (const maker of list.querySelectorAll(".hbl-maker")) {
        let any = false; const chosen = g || state.tabs.get(maker.dataset.creator) || "";
        for (const panel of maker.querySelectorAll(".hbl-panel")) {
          let some = false; for (const x of panel.querySelectorAll(".hbl-card")) { x.hidden = !shows({ kind: x.dataset.kind, name: x.dataset.name, creator: x.dataset.creator }, q, g); some = some || !x.hidden; }
          panel.hidden = !some || (searching ? false : panel.dataset.group !== chosen); any = any || some;
        }
        for (const b of maker.querySelectorAll(".hbl-tab")) { const panel = maker.querySelector(`.hbl-panel[data-group="${b.dataset.group}"]`); b.hidden = !panel.querySelector(".hbl-card:not([hidden])"); }
        press(maker, searching ? "" : chosen);
        maker.hidden = !any && (searching || !!g) ; if (searching && any) maker.open = true; else if (!searching) maker.open = state.makers.has(maker.dataset.creator);
      }
      const none = $("none"); none.hidden = !!failed || !sections.length || !!list.querySelector(".hbl-maker:not([hidden])"); if (!none.hidden) none.textContent = "Nothing here is called that.";
    }
    function draw() {
      const all = sections.flatMap(s => s.entries), now = kind.value;
      entries = new Map(all.map(e => [e.at, e]));
      kind.innerHTML = `<option value="">Everything (${all.length})</option>` + GROUPS.map(([t]) => [t, all.filter(e => groupOf(e.kind) === t).length]).filter(([t, n]) => n || t === now).map(([t, n]) => `<option value="${t}"${t === now ? " selected" : ""}>${t} (${n})</option>`).join("");
      list.innerHTML = listHtml(sections, { lead: cfg.lead, more: cfg.more }); sift();
      const was = state.card && [...list.querySelectorAll(".hbl-card")].find(x => x.dataset.at === state.card); if (was && !was.hidden) was.open = true;
    }
    function fill(d) {
      const e = entries.get(d.dataset.at), out = d.querySelector(".hbl-body"); if (!e) return;
      const show = card => { out.innerHTML = cardHtml(card, { actions: card && cfg.actions ? cfg.actions(e, card) : "" }); };
      show(null);
      if (!cards.has(e.at)) cards.set(e.at, Promise.resolve().then(() => cfg.card(e)));
      cards.get(e.at).then(card => { if (d.isConnected) show(card); }, x => { cards.delete(e.at); out.innerHTML = `<p class="bad" role="alert">${esc(x && x.message || "This could not be read. Open it again.")}</p>`; });
    }
    find.addEventListener("input", sift); kind.addEventListener("change", sift);
    list.addEventListener("toggle", ev => {
      const d = ev.target; if (!d.classList) return;
      if (d.classList.contains("hbl-maker") && !find.value.trim()) { if (d.open) { state.makers.add(d.dataset.creator); if (!kind.value && !state.tabs.get(d.dataset.creator)) { const first = d.querySelector(".hbl-tab:not([hidden])"); if (first) { state.tabs.set(d.dataset.creator, first.dataset.group); sift(); } } } else state.makers.delete(d.dataset.creator); }
      if (!d.classList.contains("hbl-card")) return;
      if (!d.open) { if (state.card === d.dataset.at) state.card = ""; return; }
      for (const other of d.parentElement.querySelectorAll(".hbl-card[open]")) if (other !== d) other.open = false; // one card at a time in a list
      state.card = d.dataset.at; fill(d);
    }, true);
    list.addEventListener("click", ev => {
      const t = ev.target.closest(".hbl-tab, [data-hbl-pic], [data-hbl-do]"); if (!t) return;
      if (t.dataset.hblPic) return large(doc, t);
      if (t.dataset.hblDo) { const d = t.closest(".hbl-card"), e = d && entries.get(d.dataset.at); if (e && cfg.act) cfg.act(t.dataset.hblDo, e, t); return; }
      const maker = t.closest(".hbl-maker"); if (kind.value) kind.value = ""; if (find.value.trim()) find.value = "";
      state.tabs.set(maker.dataset.creator, t.dataset.group); state.makers.add(maker.dataset.creator); sift();
    });
    list.addEventListener("change", ev => { if (ev.target.dataset.hblDo) { const d = ev.target.closest(".hbl-card"), e = d && entries.get(d.dataset.at); if (e && cfg.act) cfg.act(ev.target.dataset.hblDo, e, ev.target); } });
    async function refresh(keep) {
      if (!keep) cards.clear();
      try { const got = await cfg.read(); sections = got.sections || []; failed = ""; $("note").innerHTML = got.note || ""; }
      catch (x) { sections = []; failed = x && x.message || "The list could not be read."; $("note").innerHTML = `<p class="bad" role="alert">${esc(failed)}</p>`; }
      box.querySelector(".hbl-bar").hidden = !sections.length; draw(); return sections;
    }
    return { refresh, forget: at => cards.delete(at), show(creator, at) { state.makers.add(creator); const e = entries.get(at); if (e) { state.tabs.set(creator, groupOf(e.kind)); state.card = at; } find.value = ""; kind.value = ""; draw(); const d = [...list.querySelectorAll(".hbl-card")].find(x => x.dataset.at === at) || list.querySelector(`.hbl-maker[open]`); if (d && d.scrollIntoView) d.scrollIntoView({ block: "nearest" }); }, get sections() { return sections; }, id };
  }

  // A screen that only reads. The DM is told everything installed and made here; anybody else, and a DM whose server has the builders
  // off, what the open game has (for a player: what is not the DM's alone).
  function reader(win) {
    const headers = () => { const h = {}; try { const k = win.sessionStorage.getItem("dvtt-dm-key"); if (k) h["x-dm-key"] = k; } catch {} try { if (typeof connection === "string" && connection) h["X-Connection"] = connection; } catch {} return h; };
    const get = async path => { let r; try { r = await win.fetch(path, { headers: headers(), cache: "no-store" }); } catch { throw Error("The server did not answer. Is it still running?"); } if (!r.ok) throw Object.assign(Error(r.status === 401 || r.status === 403 ? "Join the game first, or sign in, to see its homebrew." : "The homebrew could not be read."), { status: r.status }); return r.json(); };
    let dm = false; const asDm = () => { try { return typeof isDM === "function" && isDM(); } catch { return false; } };
    return {
      async read() {
        const seat = (() => { try { return typeof connection === "string" && !!connection && typeof isDM === "function" && !isDM(); } catch { return false; } })(); // a player's screen in a game does not ask for the DM's list
        try { if (seat) throw 0; const told = await get("/api/homebrew-builder/creators"), mine = await get("/api/homebrew-builder/own").catch(() => null); dm = true; return { sections: sectionsOf(told, mine) }; }
        catch (x) { dm = false; return { sections: gameSections(await get("/api/homebrew/by-creator" + (asDm() ? "?role=dm" : ""))) }; }
      },
      async card(e) {
        if (e.thing) return get("/api/homebrew-builder/own/entry?kind=" + encodeURIComponent(e.thing.kind) + "&id=" + encodeURIComponent(e.thing.id));
        if (dm) return get("/api/homebrew-builder/creators/entry?release=" + encodeURIComponent(e.release) + "&key=" + encodeURIComponent(e.key));
        const role = asDm() ? "&role=dm" : "", [option, told] = await Promise.all([get("/api/rules-catalog/entry?id=" + encodeURIComponent(e.key) + role), get("/api/homebrew-pictures?id=" + encodeURIComponent(e.key)).catch(() => null)]);
        return { key: e.key, kind: e.kind, name: e.name, creator: e.creator, mine: e.creator === TABLE, dmOnly: e.dmOnly, option, pictures: told && told.set };
      }
    };
  }
  // The list in a window of its own (in a game).
  let dialog = null;
  function open(doc, win) {
    if (!dialog) {
      dialog = doc.createElement("dialog"); dialog.className = "hbl-window"; dialog.setAttribute("aria-labelledby", "hblTitle");
      dialog.innerHTML = `<header><h2 id="hblTitle">Homebrew by creator</h2><button type="button" data-hbl-close>Close</button></header><p class="hint">What this game can use, under the name of who made it. Open an entry to read it. Nothing is changed here.</p><div></div>`;
      doc.body.append(dialog); dialog.querySelector("[data-hbl-close]").addEventListener("click", () => dialog.close());
      dialog.list = mount(dialog.lastElementChild, reader(win));
    }
    dialog.list.refresh(); if (!dialog.open) dialog.showModal();
    return dialog;
  }
  if (typeof document === "object") document.addEventListener("click", ev => { if (ev.target && ev.target.id === "homebrewOpen") open(document, window); });
  return { ...pure, mount, reader, open };
});
