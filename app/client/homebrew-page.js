"use strict";
// Diabolic VTT - the Homebrew Builder page (homebrew.html, docs/homebrew-builder.md): the list of what is kept in the builders' library, one form
// for every kind, and the ways in and out. The library is the server's (/api/builder, shared with the other builders); the boxes of a form are
// those of engine/homebrew-fields.js. The parts without a page are for tests:
//   boxes(raw, findings, typed, wrong)   the form's boxes: what a kind needs first, the rest folded
//   filled(raw, findings, answers)       { raw, wrong }: the thing with the answers in it. A field it cannot do without must be there
// Above "Your homebrew" the page lists what the Workshop has installed, by who made it ("Installed homebrew, by creator"): the creator's link, the
// entries by kind, a search, and each entry's own words and pictures as they are kept. Nothing is changed there. The server: GET
// /api/homebrew-builder/creators and .../creators/entry. Its parts without a page, under `creators`:
//   listHtml(told)   the creators, each with its link, what a DM does with it, and its entries by kind
//   noteHtml(told)   what is said about collections that are beside the server and not installed
//   cardHtml(card)   one entry: what it is, its text as it is kept, its pictures with whose they are
//   shows(entry, find, group)   whether a search and a chosen kind leave an entry in the list
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("../engine/homebrew-fields.js")); else { root.HomebrewPage = factory(root.HomebrewFields); root.HomebrewPage.start(root.document); }
})(typeof globalThis === "object" ? globalThis : this, function (Fields) {
  const KINDS = [["spell", "Spells"], ["magic-item", "Magic items"], ["item", "Items"], ["weapon", "Weapons"], ["armor", "Armor"], ["feat", "Feats"], ["background", "Backgrounds"], ["race", "Races"], ["class", "Classes"], ["subclass", "Paths of classes"], ["ability", "Rules and features"], ["poison", "Poisons"], ["disease", "Diseases"], ["trap", "Traps"], ["madness", "Madness"], ["mechanic", "Campaign rules"], ["lore", "Story texts"], ["effect", "Effects"], ["condition", "Conditions"], ["npc", "NPCs"], ["monster", "Monsters"]];
  const MADE = KINDS.filter(([k]) => k !== "monster");
  const needs = raw => new Set(["/name", ...Fields.of(raw.kind).filter(d => d.ask === "must").map(d => "/data/" + d.key)]);

  function boxes(raw, findings = [], typed = {}, wrong = {}) {
    const must = needs(raw), data = raw.data || {};
    return Fields.gaps(raw, findings).map(({ found, optional, skip, why, ...g }) => {
      const first = must.has(g.path) || Object.hasOwn(typed, g.path) || g.value !== "" || (Fields.of(raw.kind).find(d => "/data/" + d.key === g.path) || {}).ask !== "more", no = wrong[g.path] || why;
      return { ...g, label: g.label + (must.has(g.path) ? " (needed)" : ""), ...(no ? { why: no } : first ? {} : { optional: true }), ...(!must.has(g.path) && first && !data[g.path.slice(6)] && skip && skip !== "it is left empty" ? { skip } : {}) };
    });
  }
  function filled(raw, findings, answers) {
    const empty = Object.fromEntries([...needs(raw)].filter(p => Object.hasOwn(answers, p) && !String(answers[p]).trim()).map(p => [p, p === "/name" ? "It needs a name." : "The game cannot use it without this."]));
    const done = Fields.fill({ ...raw }, findings, Object.fromEntries(Object.entries(answers).filter(([p]) => !empty[p]))), { left, ...out } = done.raw;
    return { raw: out, wrong: { ...done.wrong, ...empty } };
  }
  const esc = v => String(v ?? "").replace(/[&<>"']/g, x => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[x]);

  // ---------- the installed homebrew, by creator ----------
  const GROUPS = [["Items", ["item", "magic-item", "weapon", "armor"]], ["Spells", ["spell"]], ["Creatures", ["monster", "npc"]], ["Species", ["race"]], ["Classes", ["class"]], ["Subclasses", ["subclass"]], ["Feats", ["feat"]], ["Backgrounds", ["background"]], ["Other", null]];
  const groupOf = kind => (GROUPS.find(([, kinds]) => !kinds || kinds.includes(kind)) || [])[0];
  const web = u => (typeof u === "string" && /^https:\/\/[^\s<>"]+$/.test(u) ? u : ""), own = u => /^\/homebrew-pictures\/[a-z0-9-]+\/[a-z0-9-]+\.webp$/.test(String(u));
  const link = (u, text = u) => (web(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>` : "");
  const count = (n, one, many) => n + " " + (n === 1 ? one : many), called = kind => Fields.called(kind);
  const entriesOf = maker => maker.collections.flatMap(s => s.entries.map(e => ({ ...e, release: s.release })));
  const shows = (e, find, group) => (!group || groupOf(e.kind) === group) && (!String(find).trim() || [e.name, e.creator].join(" ").toLowerCase().includes(String(find).trim().toLowerCase()));

  // What a DM does with an installed collection today: it is in every game already, so there is nothing to press here.
  const use = maker => maker.collections.some(s => s.inGame)
    ? `It is in the game that is open now; every game has what is installed unless its DM switches it off there. At the table its entries are in <b>Find</b> and in the lists of the hero builder under this name: give an item, or add a spell, on a hero's sheet. Creatures are in the DM's monster list. <a href="/">Open the table</a>`
    : `It is installed, but not in the game that is open now: its DM chose "not in this game". That is changed in the game, on the Characters tab, under <b>Homebrew</b>. <a href="/">Open the table</a>`;

  function listHtml(told) {
    return (told.creators || []).map(maker => {
      const entries = entriesOf(maker).map(e => ({ ...e, creator: maker.creator })), versions = [...new Set(maker.collections.map(s => s.version))];
      return `<section class="hbc-maker"><h3>${esc(maker.creator)} <small>${count(entries.length, "entry", "entries")} · version ${esc(versions.join(", "))}</small></h3>
        ${maker.links.some(web) ? `<p class="hbc-links">${maker.links.map(u => link(u)).filter(Boolean).join(" · ")}</p>` : ""}<p class="hint">${use(maker)}</p>
        ${GROUPS.map(([title]) => {
          const some = entries.filter(e => groupOf(e.kind) === title).sort((a, b) => a.name.localeCompare(b.name));
          return !some.length ? "" : `<details class="hbc-kind" data-group="${esc(title)}"><summary>${title} <small>${some.length}</small></summary>${some.map(e =>
            `<details class="hbc-card" data-release="${esc(e.release)}" data-key="${esc(e.key)}" data-kind="${esc(e.kind)}" data-name="${esc(e.name)}" data-creator="${esc(e.creator)}"><summary><b>${esc(e.name)}</b> <small>${esc(called(e.kind))}${e.dmOnly ? " · only the DM sees it" : ""}</small></summary><div class="hbc-body"></div></details>`).join("")}</details>`;
        }).join("")}</section>`;
    }).join("");
  }
  // Collections that came with the server and are in no database yet: who they are by, and how they get here.
  function noteHtml(told) {
    const beside = (told.beside || []).filter(c => c && c.creator); if (!beside.length) return "";
    const who = `<ul>${beside.map(c => `<li><b>${esc(c.creator)}</b>${web(c.link) ? " · " + link(c.link) : ""} · ${count(Number(c.entries) || 0, "entry", "entries")}</li>`).join("")}</ul>`;
    const how = `in a game, as the DM, open the Characters tab, then <b>Homebrew</b>, choose the creator's <code>collection.json</code> from the <code>homebrew</code> folder and press <b>Install</b>. It is then in every game, and listed here.`;
    return told.store ? `<p class="hint">Not installed yet. To install one, ${how}</p>${who}`
      : `<p class="hint">Homebrew by these creators comes with Diabolic VTT, but this server installs no collections. Start it with <code>WORKSHOP=1</code> and <code>WORKSHOP_STORE=1</code> (with Docker: <code>DVTT_WORKSHOP=1</code> and <code>DVTT_WORKSHOP_STORE=1</code> in <code>.env</code>). Then, ${how}</p>${who}`;
  }
  const ord = n => n + (["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || "th");
  // What the rules lists say of an entry beside its text (as Find shows it in a game).
  function facts(e) {
    const signed = n => (n >= 0 ? "+" : "") + n, list = (t, v) => (Array.isArray(v) && v.length ? t + v.join(", ") : "");
    return [e.kind === "spell" && (e.level ? ord(e.level) + "-level " + (e.school || "spell") : (e.school || "") + " cantrip"), e.kind === "spell" && list("", e.classes), e.castingTime && "Casting time: " + e.castingTime,
      e.kind === "spell" && typeof e.range === "string" && "Range: " + e.range, list("Components: ", e.components), e.duration && "Duration: " + e.duration, typeof e.type === "string" && e.type, list("", e.rarity), e.attunement && "needs attunement", e.weaponKind, e.damage && e.damage + " " + (e.damageType || ""),
      Array.isArray(e.range) && "range " + e.range.join("/") + " ft.", list("", e.properties), e.baseAc && "AC " + e.baseAc, e.abilityBonus && typeof e.abilityBonus === "object" && Object.entries(e.abilityBonus).map(([k, n]) => signed(n) + " " + k.toUpperCase()).join(", "), e.speed && "speed " + e.speed + " ft.", list("traits: ", e.traits), list("speaks ", e.languages), list("", e.skills), e.hitDie && "d" + e.hitDie + " hit die", typeof e.weight === "number" && e.weight + " lb."]
      .filter(x => typeof x === "string" && x.trim());
  }
  function picturesHtml(set, name) {
    const all = set && typeof set.by === "string" && set.by && Array.isArray(set.pictures) ? set.pictures.filter(own) : []; if (!all.length) return "";
    return `<div class="hbp-row">${all.map((u, i) => `<a class="hbc-pic" href="${esc(u)}" target="_blank" rel="noopener" aria-label="${esc(`${name}, picture ${i + 1} of ${all.length}`)}"><img src="${esc(typeof ContentKey === "object" ? ContentKey.src(u) : u)}" alt="" loading="lazy"></a>`).join("")}</div><span class="hbp-by">By ${link(set.page, set.by) || esc(set.by)}${web(set.post) ? " · " + link(set.post, "Original post") : ""}</span>`;
  }
  // The words are the creator's: they are shown as they are kept, line for line.
  function cardHtml(c) {
    if (!c) return `<p class="hint">Reading...</p>`;
    const o = c.option || null, text = String(o ? o.text || "" : c.page || ""), said = o ? facts(o) : [];
    return `<p class="hint">${esc(called(c.kind))} by ${esc(c.creator)}</p>${said.length ? `<p>${esc(said.join(" · "))}</p>` : ""}${text ? `<div class="hbc-text">${esc(text)}</div>` : ""}` +
      (c.credit && !text.includes(c.credit) ? `<p class="hint">${esc(c.credit)}</p>` : "") + (o && Array.isArray(o.manual) && o.manual.length ? `<p class="hint">Not worked out by the app: ${esc(o.manual.join("; "))}.</p>` : "") + picturesHtml(c.pictures, c.name);
  }
  const pure = { boxes, filled, KINDS, creators: { GROUPS, groupOf, listHtml, noteHtml, cardHtml, shows } };
  if (typeof document === "undefined") return { ...pure, start() {} };

  // ---------- the page ----------
  const $ = q => document.querySelector(q);
  const one = kind => Fields.called(kind).toLowerCase(), option = (v, t, now) => `<option value="${esc(v)}"${v === now ? " selected" : ""}>${esc(t)}</option>`, keyOf = t => t.kind + "/" + t.id;
  let things = [], sharing = false, ticked = new Set(), open = null, saving = null; // open: { raw, rev, origin, findings, typed, wrong, was }; saving: what goes in a file
  const say = text => { $("#hbMsg").textContent = text || ""; if (text) $("#hbMsg").scrollIntoView({ block: "nearest" }); };
  let toastTimer = 0; const toast = text => { const t = $("#toast"); t.textContent = text; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 5000); };
  async function call(method, path, body) {
    let r; try { r = await fetch(path, { method, cache: "no-store", headers: { ...AddTo.headers(), ...(body ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); } catch { throw Error("The server did not answer. Is it still running?"); }
    const out = await r.json().catch(() => null), e = out && out.error;
    if (!r.ok) throw Object.assign(Error(r.status === 403 && e && e.code === "DM_REQUIRED" ? "This is for the DM. Type the DM passphrase, or sign in as the DM first." : e && e.code === "BUILDERS_OFF" ? "The builders are switched off on this server. Start it with BUILDERS=1 to use them." : e ? e.message : "The server answered " + r.status + "."), { status: r.status, code: e && e.code, findings: e && e.findings });
    return out;
  }
  const post = (path, body = {}) => call("POST", path, body), at = t => "/api/builder/" + t.kind + "/" + t.id;
  const download = (name, text) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "application/json" })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
  const about = t => [Fields.called(t.kind), t.keeper ? "from " + t.keeper + ", who shares it" : t.shared && "shared with the other DMs", t.dmOnly && "only the DM sees it", t.origin && !(t.keeper && t.origin.author === t.keeper) && (t.origin.source === "srd-5-1" ? "from the free rules" : t.origin.source === "shared on this server" ? "a copy of " + t.origin.author + "'s" : "from " + (t.origin.author ? t.origin.source + ", by " + t.origin.author : t.origin.source))].filter(Boolean).join(" · ");

  function row(t) {
    const n = esc(t.name), b = (what, text, cls = "ghost") => `<button type="button" class="${cls}" data-do="${what}" aria-label="${text}: ${n}">${text}</button>`;
    return `<li class="ch-row" data-thing="${esc(keyOf(t))}"><input type="checkbox" data-tick aria-label="Tick ${n}"${ticked.has(keyOf(t)) ? " checked" : ""}><div class="ch-who"><b>${n}</b><small>${esc(about(t))}</small></div>
      <div class="ch-do">${t.keeper ? "" : b("open", "Open", "go") + b("rename", "Rename")}${b("copy", t.keeper ? "Copy to mine" : "Copy")}${b("file", "Save as file")}${b("add", "Add to a campaign or game")}${t.keeper ? "" : (sharing ? t.shared ? b("unshare", "Stop sharing") : b("share", "Share with other DMs") : "") + b("remove", "Delete", "danger")}</div></li>`;
  }
  const shown = () => { const q = $("#hbSearch").value.trim().toLowerCase(), k = $("#hbKind").value; return things.filter(t => (!k || t.kind === k) && (!q || t.name.toLowerCase().includes(q))); };
  const chosen = () => things.filter(t => ticked.has(keyOf(t))), mine = () => chosen().filter(t => !t.keeper);
  function draw() {
    const list = shown(), now = $("#hbKind").value, n = chosen().length;
    $("#hbKind").innerHTML = option("", `Everything (${things.length})`, now) + KINDS.map(([k, t]) => [k, t, things.filter(x => x.kind === k).length]).filter(([k, , c]) => c || k === now).map(([k, t, c]) => option(k, `${t} (${c})`, now)).join("");
    $("#hbList").innerHTML = list.map(row).join(""); $("#hbFind").hidden = !things.length;
    $("#hbNone").hidden = list.length > 0; $("#hbNone").textContent = things.length ? "Nothing here is called that." : "Nothing yet. Make something new above, or bring in a file.";
    drawTicked(n, list);
  }
  function drawTicked(n = chosen().length, list = shown()) {
    $("#hbTicked").innerHTML = !things.length ? "" : `<button type="button" class="ghost" data-all="${list.length && list.every(t => ticked.has(keyOf(t))) ? "none" : "all"}">${list.length && list.every(t => ticked.has(keyOf(t))) ? "Tick none" : "Tick all"}</button>${n ? `<button type="button" class="ghost" data-all="file">Save ${n} as one file</button><button type="button" class="ghost" data-all="add">Add ${n} to a campaign or game</button>${!mine().length ? "" : (!sharing ? "" : mine().some(t => !t.shared) ? `<button type="button" class="ghost" data-all="share">Share ${mine().length} with other DMs</button>` : `<button type="button" class="ghost" data-all="unshare">Stop sharing ${mine().length}</button>`) + `<button type="button" class="danger" data-all="remove">Delete ${mine().length}</button>`}` : ""}`;
  }
  async function refresh() {
    const kinds = KINDS.map(([k]) => k).join(","); const got = await call("GET", "/api/builder?kinds=" + kinds); $("#hbKey").hidden = true; sharing = got.sharing === true; things = got.things.sort((a, b) => a.name.localeCompare(b.name));
    const there = new Set(things.map(keyOf)); ticked = new Set([...ticked].filter(k => there.has(k))); $("#hbAll").hidden = !!open; draw();
    readCreators(); // what the Workshop has installed, by creator
  }

  // Lets the other DMs of this server use things, or no longer. What they cannot do without goes along only after a yes.
  async function share(list, shared) {
    const send = yes => post("/api/builder/sharing", { things: list.map(({ kind, id }) => ({ kind, id })), shared, ...(shared ? { withNeeded: yes } : { anyway: yes }) }); let done;
    try { done = await send(false); } catch (e) { if (e.code !== "NEEDS_SHARED" && e.code !== "STILL_NEEDED") throw e; if (!window.confirm(e.message + (shared ? " Share that too?" : " Stop sharing anyway?"))) return; done = await send(true); }
    await refresh(); const what = done.things.length === 1 ? done.things[0].name : done.things.length + " things";
    toast(shared ? "The other DMs of this server can use " + what + " now. Only you can change " + (done.things.length === 1 ? "it." : "them.") : what + (done.things.length === 1 ? " is" : " are") + " private again. Copies that were made stay.");
  }

  // ---------- the form ----------
  function showForm() {
    const o = open, box = $("#hbForm"); $("#hbAll").hidden = !!o; box.hidden = !o; if (!o) { box.innerHTML = ""; return; }
    const stuck = Fields.stuck(o.raw, o.findings || []);
    box.innerHTML = `<h2>${esc(o.rev ? o.raw.name : "A new " + one(o.raw.kind))}</h2><p class="hint">${esc(Fields.called(o.raw.kind))}${o.origin ? ". " + esc(o.origin.source === "srd-5-1" ? "A copy from the free rules. The original stays as it is." : o.origin.source === "shared on this server" ? "A copy of " + o.origin.author + "'s." : "From " + o.origin.source + ".") : ""}</p>
      <form>${stuck.length ? `<ul class="bad">${stuck.map(m => `<li>${esc(m)}</li>`).join("")}</ul>` : ""}${ImportGaps.html(boxes(o.raw, o.findings, o.typed, o.wrong), o.typed, esc, "More fields")}
      <label><input type="checkbox" name="secret"${o.secret ? " checked" : ""}> Only the DM may see it</label>
      <p class="ch-top hb-save"><button type="submit" class="go">Save</button><button type="button" class="ghost" data-form="close">Close</button></p></form>`;
    const bad = box.querySelector('[role="alert"]'), first = bad ? bad.parentElement.querySelector("[data-gap]") : box.querySelector("[data-gap]"); if (first) first.focus();
    if (!o.was) o.was = typed();
  }
  const typed = () => { const f = $("#hbForm form"); return f ? JSON.stringify([ImportGaps.read(f), f.elements.secret.checked]) : ""; };
  const dirty = () => !!open && typed() !== open.was;
  const edit = t => { say(""); open = { raw: { kind: t.kind, id: t.id || "new", name: t.name, data: t.data }, rev: t.rev || 0, origin: t.origin, secret: !!t.dmOnly, findings: [], typed: {}, wrong: {}, was: "" }; showForm(); if (!t.rev && t.name) open.was = "new"; window.scrollTo(0, 0); };
  function close() { if (dirty() && !window.confirm("Close without saving what you changed?")) return false; open = null; showForm(); say(""); draw(); return true; }
  async function save() {
    const o = open, form = $("#hbForm form"), answers = ImportGaps.read(form); o.secret = form.elements.secret.checked;
    const { raw, wrong } = filled(o.raw, o.findings, answers); o.wrong = wrong; o.typed = answers; say("");
    if (Object.keys(wrong).length) { o.was = "not saved"; showForm(); return say("Not saved yet. Look at the lines in red."); }
    const send = { name: raw.name, dmOnly: o.secret, data: raw.data }; let kept;
    try { kept = o.rev ? await call("PUT", at(o.raw), { ...send, rev: o.rev }) : await post("/api/builder/" + raw.kind, { ...send, ...(o.origin ? { origin: o.origin } : {}) }); }
    catch (e) {
      if (e.code === "CHANGED_MEANWHILE" && window.confirm("This was changed on another screen since you opened it. Save yours as a new one beside it?")) kept = await post("/api/builder/" + raw.kind, { ...send, name: raw.name.slice(0, 74) + " copy", ...(o.origin ? { origin: o.origin } : {}) });
      else { o.was = "not saved"; if (e.findings) { o.raw = raw; o.typed = {}; o.findings = e.findings; showForm(); } throw e; }
    }
    open = null; showForm(); await refresh(); toast(kept.name + " is saved.");
  }

  // ---------- out ----------
  function fileForm(list) {
    saving = list; const box = $("#hbFile"); box.hidden = !list; if (!list) { box.innerHTML = ""; return; }
    const own = list.some(t => !t.origin);
    box.innerHTML = `<form class="ws-file"><h3>Save ${list.length === 1 ? esc(list[0].name) : list.length + " things"} as a file</h3><p class="hint">Anybody with Diabolic VTT can bring the file in. Things these need go along. What only the DM sees is in it too.</p>
      <label>Name of the file<input name="title" maxlength="60" required value="${esc(list.length === 1 ? list[0].name : "My homebrew")}"></label><label>Who made it<input name="author" maxlength="80" placeholder="not needed"></label>
      ${own ? `<label><input type="checkbox" name="share"> Others may pass on what I made</label>` : ""}<p class="ch-top"><button type="submit" class="go">Save as file</button><button type="button" class="ghost" data-file="close">Cancel</button></p></form>`;
    box.querySelector("input").focus(); box.scrollIntoView({ block: "nearest" });
  }
  async function saveFile(form) {
    const v = new FormData(form), { name, pack, added, ask } = await post("/api/homebrew-builder/file", { things: saving.map(({ kind, id }) => ({ kind, id })), title: v.get("title"), author: v.get("author"), share: v.get("share") === "on" });
    download(name, JSON.stringify(pack, null, 2)); fileForm(null); toast(`Saved as ${name}.${added.length ? " Also in it: " + added.join(", ") + "." : ""}`);
    say(ask.length ? `Not all of this is yours: nothing says that the work of ${ask.join(", ")} may be passed on. Ask first before you give the file away.` : "");
  }
  async function addTo(list) {
    const operation = Object.fromEntries(list.map(t => [keyOf(t), "hb-" + crypto.getRandomValues(new Uint32Array(4)).join("-")])), done = new Set();
    const got = await AddTo.open({ name: list.length === 1 ? list[0].name : list.length + " things", kinds: ["game", "campaign"], note: "It is a copy. What you change here later does not change it there.",
      onPick: async place => {
        let wait = false; const target = place.kind === "game" ? { game: place.id } : { campaign: place.ref };
        for (const t of list) {
          if (done.has(place.kind + place.id + keyOf(t))) continue;
          const send = replace => post(at(t) + "/add", { operationId: operation[keyOf(t)] + "-" + (place.id || place.ref).slice(-20), ...target, ...(replace ? { replace: true } : {}) });
          let r; try { r = await send(false); } catch (e) { if (e.code !== "NAME_TAKEN") throw list.length > 1 ? Error(`"${t.name}" was not added${done.size ? ", the ones before it were" : ""}. ${e.message}`) : e; if (!window.confirm(e.message)) continue; r = await send(true); }
          done.add(place.kind + place.id + keyOf(t)); wait = wait || r.status === "waiting";
        }
        const n = done.size; return !n ? "Nothing was added." : `${list.length === 1 ? list[0].name : n + " of " + list.length + " things"} ${wait ? "will be in " + place.name + " when it is opened next." : n === 1 && list.length === 1 ? "is in " + place.name + " now." : "are in " + place.name + " now."}`;
      } });
    if (got && got.said) toast(got.said);
  }
  async function remove(list) {
    if (!window.confirm(`Delete ${list.length === 1 ? list[0].name : list.length + " things"} from your homebrew? What was added to a game or a campaign stays there.`)) return;
    try { for (const t of list) await call("DELETE", at(t) + "?rev=" + t.rev); } finally { await refresh(); } toast("Deleted.");
  }
  const DO = {
    open: async t => t.kind === "monster" ? void (location.href = "monsters.html#" + t.id) : edit(await call("GET", at(t))), copy: async t => { const c = await post(at(t) + "/copy"); await refresh(); toast(c.name + " is here."); },
    rename: async t => { const name = window.prompt("The new name", t.name); if (name === null || name.trim() === t.name) return; if (!name.trim()) throw Error("It needs a name."); await call("PUT", at(t), { name: name.trim().slice(0, 80), rev: t.rev }); await refresh(); },
    file: t => fileForm([t]), add: t => addTo([t]), remove: t => remove([t]), share: t => share([t], true), unshare: t => share([t], false)
  };

  async function originals() {
    const f = $("#hbNew"), kind = f.elements.kind.value, list = (await call("GET", "/api/homebrew-builder/originals/" + kind)).things; if (f.elements.kind.value !== kind) return;
    f.elements.from.innerHTML = option("", "an empty form", "") + (list.length ? `<optgroup label="A copy from the free rules">${list.map(o => option(o.id, o.name, "")).join("")}</optgroup>` : "");
  }
  // ---------- the installed homebrew, by creator: on the page ----------
  let box = null, told = null, asking = false; const cards = new Map(), get = path => call("GET", path);
  function sift() {
    const find = box.querySelector("#hbcSearch").value, group = box.querySelector("#hbcKind").value;
    for (const x of box.querySelectorAll(".hbc-card")) x.hidden = !shows({ kind: x.dataset.kind, name: x.dataset.name, creator: x.dataset.creator }, find, group);
    for (const x of box.querySelectorAll(".hbc-kind")) { x.hidden = !x.querySelector(".hbc-card:not([hidden])"); if (find.trim() && !x.hidden) x.open = true; }
    for (const x of box.querySelectorAll(".hbc-maker")) x.hidden = !x.querySelector(".hbc-card:not([hidden])");
    box.querySelector("#hbcNone").hidden = !told.creators.length || !!box.querySelector(".hbc-maker:not([hidden])");
  }
  function drawCreators() {
    const all = told.creators.flatMap(entriesOf), note = noteHtml(told); box.hidden = !all.length && !note; if (box.hidden) return;
    box.innerHTML = `<h2>Installed homebrew, by creator</h2>` + (!told.creators.length ? "" : `<p class="hint">What is installed on this server, under the name of who made it. Open an entry to read it. Nothing is changed here.</p>
      <div class="ch-top"><input id="hbcSearch" type="search" placeholder="Search by name or creator" aria-label="Search the installed homebrew by name or creator" autocomplete="off">
      <select id="hbcKind" aria-label="Show"><option value="">Everything (${all.length})</option>${GROUPS.map(([t]) => [t, all.filter(e => groupOf(e.kind) === t).length]).filter(([, n]) => n).map(([t, n]) => `<option value="${esc(t)}">${t} (${n})</option>`).join("")}</select></div>
      <p id="hbcNone" class="hint" hidden>Nothing here is called that.</p>${listHtml(told)}`) + note;
    if (told.creators.length) { box.querySelector("#hbcSearch").oninput = sift; box.querySelector("#hbcKind").onchange = sift; }
  }
  // Asked once the DM is known, and again only while nothing has been told yet.
  async function readCreators() {
    if (!box || told || asking) return; asking = true;
    try { const got = await get("/api/homebrew-builder/creators"); told = { store: got.store === true, creators: Array.isArray(got.creators) ? got.creators : [], beside: Array.isArray(got.beside) ? got.beside : [] }; drawCreators(); } catch { /* the page's own list says what is wrong */ } finally { asking = false; }
  }
  function startCreators(doc) {
    const all = doc.getElementById("hbAll"), find = all && doc.getElementById("hbFind"); if (!all || !find || doc.getElementById("hbCreators")) return;
    box = doc.createElement("section"); box.id = "hbCreators"; box.hidden = true;
    const title = find.previousElementSibling; all.insertBefore(box, title && title.tagName === "H2" ? title : find);
    box.addEventListener("toggle", e => {
      const d = e.target; if (!d.classList || !d.classList.contains("hbc-card") || !d.open) return;
      const out = d.querySelector(".hbc-body"), at = d.dataset.release + " " + d.dataset.key; if (out.innerHTML && !out.dataset.failed) return;
      delete out.dataset.failed; out.innerHTML = cardHtml(null);
      if (!cards.has(at)) cards.set(at, get("/api/homebrew-builder/creators/entry?release=" + encodeURIComponent(d.dataset.release) + "&key=" + encodeURIComponent(d.dataset.key)));
      cards.get(at).then(card => { out.innerHTML = cardHtml(card); }, x => { cards.delete(at); out.innerHTML = `<p class="bad">${esc(x.message)}</p>`; out.dataset.failed = "1"; }); // (asked again when it is opened again)
    }, true);
  }
  const guard = act => (...a) => { Promise.resolve().then(() => act(...a)).catch(e => { if (!e.status) console.error(e); say(e.message); }); };
  function start(doc) {
    if (!doc || !doc.getElementById("homebrew")) return;
    const make = $("#hbNew"); make.elements.kind.innerHTML = MADE.map(([k]) => option(k, one(k), "")).join("");
    make.elements.kind.onchange = guard(originals);
    let busy = false; const once = act => guard(async (...a) => { if (busy) return; busy = true; try { await act(...a); } finally { busy = false; } });
    const making = once(async () => { const kind = make.elements.kind.value, from = make.elements.from.value; edit(from ? { ...await call("GET", "/api/homebrew-builder/originals/" + kind + "/" + from), id: "" } : { kind, name: "", data: {} }); });
    make.onsubmit = e => { e.preventDefault(); making(); };
    const saveNow = once(save), fileNow = once(saveFile), rowNow = once((what, t) => { say(""); return DO[what](t); }), allNow = once(what => ({ file: () => fileForm(chosen()), add: () => addTo(chosen()), remove: () => remove(mine()), share: () => share(mine(), true), unshare: () => share(mine(), false) })[what]());
    $("#hbForm").addEventListener("submit", e => { e.preventDefault(); saveNow(); });
    $("#hbForm").addEventListener("click", e => { if (e.target.dataset.form === "close") close(); });
    $("#hbFile").addEventListener("submit", e => { e.preventDefault(); fileNow(e.target); });
    $("#hbFile").addEventListener("click", e => { if (e.target.dataset.file) fileForm(null); });
    $("#hbSearch").oninput = draw; $("#hbKind").onchange = draw;
    $("#hbList").addEventListener("change", e => { if (!("tick" in e.target.dataset)) return; const k = e.target.closest("[data-thing]").dataset.thing; if (e.target.checked) ticked.add(k); else ticked.delete(k); drawTicked(); });
    $("#hbList").addEventListener("click", e => { const b = e.target.closest("[data-do]"), t = b && things.find(x => keyOf(x) === b.closest("[data-thing]").dataset.thing); if (t) rowNow(b.dataset.do, t); });
    $("#hbTicked").addEventListener("click", e => { const what = e.target.dataset.all; if (!what) return; if (what === "all" || what === "none") { for (const t of shown()) if (what === "all") ticked.add(keyOf(t)); else ticked.delete(keyOf(t)); draw(); } else allNow(what); });
    window.addEventListener("beforeunload", e => { if (dirty()) e.preventDefault(); });
    document.addEventListener("visibilitychange", () => { if (!document.hidden && !open) guard(refresh)(); }); // another tab may have changed the library
    const HB = "/api/homebrew-builder/";
    WorkshopPanel.mount(doc, { title: "Bring in a file", library: {
      check: async pack => (await post(HB + "check", { entries: pack.entries, source: pack.source })).things, open: file => post(HB + "open", { file }), table: (text, answers) => post(HB + "table", { text, ...answers }),
      bring: async (entries, head) => { const r = await post(HB + "bring", { entries, head }); await refresh(); return r; }
    } });
    startCreators(doc);
    const begin = guard(async () => { try { await refresh(); } catch (e) { $("#hbKey").hidden = e.code !== "DM_REQUIRED"; throw e; } say(""); await originals(); });
    $("#hbKey").addEventListener("submit", e => { e.preventDefault(); try { sessionStorage.setItem("dvtt-dm-key", $("#hbKey input").value); } catch {} begin(); });
    begin();
  }
  return { ...pure, start };
});
