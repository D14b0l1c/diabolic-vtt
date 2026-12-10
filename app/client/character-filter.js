// Diabolic VTT - the DM's Characters tab shows one kind at a time: Players (hero sheets, with Online, the party level and the
// way to the Groups), NPCs (NPC sheets, companions included) or Monsters (the campaign's monster list, then monsters built by
// hand). style.css hides what is not of the chosen kind by its data-kind; nothing is moved or drawn again, so every row and
// list keeps its own handlers. The choice is remembered on this screen; Players is the default. Players never see any of it.
(function (root) {
  const KEY = "dvtt-charfilter", KINDS = ["hero", "npc", "monster"];
  const EMPTY = { hero: "No heroes yet.", npc: "No NPCs yet. Build a character to add one.", monster: "" };
  const valid = v => (KINDS.includes(v) ? v : "hero");
  const tab = () => document.querySelector('.tab[data-tab="party"]');
  function stored() { try { return valid(localStorage.getItem(KEY)); } catch (e) { return "hero"; } }
  function current() { const t = tab(); return valid(t && t.dataset.filter); }
  // a short line when the chosen kind has no sheet in the list (with no sheets at all the list says so itself)
  function empty() {
    const list = document.getElementById("charList"), note = document.getElementById("charFilterEmpty"), kind = current();
    if (!list || !note) return;
    const rows = [...list.querySelectorAll(".char")], any = !rows.length || rows.some(r => r.dataset.kind === kind);
    note.textContent = any ? "" : EMPTY[kind];
    note.hidden = any || !EMPTY[kind];
  }
  function set(kind) {
    kind = valid(kind);
    const t = tab(); if (t) t.dataset.filter = kind;
    for (const b of document.querySelectorAll("#charFilter button")) {
      const on = b.dataset.filter === kind;
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
    }
    try { localStorage.setItem(KEY, kind); } catch (e) {}
    empty();
    return kind;
  }
  for (const b of document.querySelectorAll("#charFilter button")) b.addEventListener("click", () => set(b.dataset.filter));
  set(stored());
  root.CharacterFilter = { KEY, KINDS, stored, current, set, refresh: empty };
})(this);
