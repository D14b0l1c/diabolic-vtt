// Diabolic VTT - the pictures a creator made for their homebrew (engine/homebrew-pictures.js on the server), always with whose they are and the
// original post. Under an entry in Find and in Browse by creator, on the DM's monster card and under a carried item. A press opens one large; the DM can show it to the players
// from there. html(query) answers what belongs to an entry, or a place that is filled when the server has answered. query: { id }, a key of the rules
// lists or of the DM's monster list, { item }, the name of a thing a hero carries, or { post, name }, a text that names its original post. later(query) is the same
// inside a <details>, asked for when that is opened.
const HomebrewPictures = (() => {
  const h = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const web = u => (/^https:\/\/[^\s<>"]+$/.test(String(u)) ? String(u) : ""), own = u => /^\/homebrew-pictures\/[a-z0-9-]+\/[a-z0-9-]+\.webp$/.test(String(u));
  const link = (u, text) => (web(u) ? `<a href="${h(u)}" target="_blank" rel="noopener noreferrer">${h(text)}</a>` : h(text));
  const credit = s => `<span class="hbp-by">By ${link(s.page, s.by)}${web(s.post) ? " · " + link(s.post, "Original post") : ""}</span>`;
  const usable = s => (s && typeof s.by === "string" && s.by && Array.isArray(s.pictures) ? { ...s, pictures: s.pictures.filter(own) } : null);
  // told: { set, text } as the server answers it. otherwise: words for when nothing is written about the thing; without it only the pictures are shown
  function toldHtml(told, otherwise) {
    return (otherwise ? String((told && told.text) || otherwise).split(/\n{2,}/).filter(Boolean).map(p => `<p>${h(p)}</p>`).join("") : "") + setHtml(told && told.set);
  }
  function setHtml(set) {
    const s = usable(set); if (!s || !s.pictures.length) return "";
    return `<div class="hbp-row">${s.pictures.map((u, i) => `<button type="button" class="hbp-pic" data-hbp-open="${h(u)}" aria-label="${h(`${s.name}, picture ${i + 1} of ${s.pictures.length}`)}"><img src="${h(typeof ContentKey === "object" ? ContentKey.src(u) : u)}" alt="" loading="lazy"></button>`).join("")}</div>${credit(s)}`;
  }
  const known = new Map(), sets = new Map(); // query -> { set, text } (undefined while it is asked); a picture's address -> its set
  const keyOf = query => new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v ?? "")])).toString();
  function html(query, otherwise = "") {
    const key = keyOf(query), asked = known.has(key); if (!asked) ask(key);
    const text = asked && known.get(key) === undefined || !asked ? "" : toldHtml(known.get(key), otherwise);
    return known.get(key) === undefined || text ? `<div class="hbp" data-hbp="${h(key)}" data-hbp-else="${h(otherwise)}">${text}</div>` : "";
  }
  const later = query => `<div data-hbp-later="${h(keyOf(query))}"></div>`;
  async function ask(key) {
    known.set(key, undefined); let told = null;
    try {
      const r = await fetch("/api/homebrew-pictures?" + key, { cache: "no-store", headers: typeof connection === "string" && connection ? { "X-Connection": connection } : {} }); if (!r.ok) throw Error();
      const said = await r.json(); told = { set: usable(said.set), text: typeof said.text === "string" ? said.text : "" }; known.set(key, told);
      if (told.set) for (const u of told.set.pictures) sets.set(u, told.set);
    } catch { known.delete(key); } // asked again when it is next needed
    if (typeof document === "object") for (const el of document.querySelectorAll("[data-hbp]")) if (el.dataset.hbp === key) el.innerHTML = toldHtml(told, el.dataset.hbpElse);
  }
  // one picture large, with the others of its entry beside it
  function viewHtml(s, n, dm) {
    const u = s.pictures[n], many = s.pictures.length > 1;
    return `<h2>${h(s.name)}</h2><img class="hbp-large" src="${h(typeof ContentKey === "object" ? ContentKey.src(u) : u)}" alt="${h(s.name)}"><p>${credit(s)}</p><p class="hbp-do">${many ? `<button type="button" data-hbp-to="${(n + s.pictures.length - 1) % s.pictures.length}">Previous</button> <span>${n + 1} of ${s.pictures.length}</span> <button type="button" data-hbp-to="${(n + 1) % s.pictures.length}">Next</button> ` : ""}` +
      (dm ? `<button type="button" data-gv="choose" data-kind="picture" data-ref="${h(u)}" data-show="1">Show to players...</button> ` : "") + `<button type="button" data-hbp-close>Close</button></p>`;
  }
  if (typeof document === "object") {
    let box = null, open = null;
    const draw = at => { box.innerHTML = viewHtml(open, at, typeof isDM === "function" && isDM() && typeof Given === "object"); };
    document.addEventListener("toggle", ev => {
      if (ev.target.open && ev.target.querySelectorAll) for (const el of ev.target.querySelectorAll("[data-hbp-later]")) el.outerHTML = html(Object.fromEntries(new URLSearchParams(el.dataset.hbpLater)));
    }, true);
    document.addEventListener("click", ev => {
      const b = ev.target.closest && ev.target.closest("[data-hbp-open], [data-hbp-to], [data-hbp-close]"); if (!b) return;
      if (b.dataset.hbpClose !== undefined) return box.close();
      if (b.dataset.hbpTo !== undefined) return draw(Number(b.dataset.hbpTo));
      const u = b.dataset.hbpOpen; open = sets.get(u); if (!open) return;
      if (!box) { box = document.createElement("dialog"); box.className = "hbp-view"; box.setAttribute("aria-label", "Picture"); document.body.append(box); }
      draw(open.pictures.indexOf(u)); box.showModal();
    });
  }
  return { html, later, setHtml, toldHtml, viewHtml };
})();
if (typeof module === "object" && module.exports) module.exports = HomebrewPictures;
