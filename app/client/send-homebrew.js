"use strict";
// The page of somebody a DM invited to send homebrew (send-homebrew.html, docs/workshop.md "Invited creators"). It knows only the key it was given
// and what was sent with it: nothing of a game. The key stays in this browser tab, is sent in a header and is never part of an address.
// controller(host) is the part without a page, for tests.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.SendHomebrew = api; if (root.document) api.mount(root.document); }
})(typeof globalThis === "object" ? globalThis : this, function () {
  const BASE = "/api/v1/workshop/inbox";
  // host: fetch, newKey(), render(), keep(key or null)
  function controller(host) {
    const c = { key: "", inbox: null, busy: "", message: "", bad: false };
    const run = async (doing, work) => {
      if (c.busy) return false; Object.assign(c, { busy: doing, message: "", bad: false }); host.render();
      try { await work(); return true; } catch (e) { c.message = e.message || String(e); c.bad = true; return false; } finally { c.busy = ""; host.render(); }
    };
    const call = async (path, options = {}) => {
      const r = await host.fetch(BASE + path, { cache: "no-store", ...options, headers: { ...(options.headers || {}), Authorization: "Bearer " + c.key } });
      if (r.ok) return r;
      let e = null; try { e = (await r.json()).error; } catch {}
      if (r.status === 401) { c.inbox = null; c.key = ""; host.keep(null); }
      throw Object.assign(Error(r.status === 404 && !c.inbox ? "This server takes no files from outside now." : (e && e.message) || "The server answered " + r.status + "."), { status: r.status });
    };
    const read = async () => { c.inbox = await (await call("")).json(); };
    c.open = key => run("Looking...", async () => { c.key = String(key || "").trim(); if (!/^dvc_[\w-]{40,120}$/.test(c.key)) { c.key = ""; throw Error("That is not a whole key. It begins with dvc_."); } await read(); host.keep(c.key); });
    c.refresh = () => run("Looking...", read);
    c.leave = () => { Object.assign(c, { key: "", inbox: null, message: "", bad: false }); host.keep(null); host.render(); };
    // One file is announced and sent with one key, so a lost answer does not send it twice.
    let last = null;
    c.send = (file, note, replaces) => run("Sending...", async () => {
      if (!file) throw Error("Choose a file first."); if (file.size > c.inbox.most) throw Error("A file may be " + Math.floor(c.inbox.most / 1048576) + " MB at most.");
      const about = JSON.stringify({ fileName: file.name, declaredBytes: file.size, note: note || "", ...(replaces ? { replaces } : {}) }), mark = about + (file.lastModified || ""); if (!last || last.mark !== mark) last = { mark, key: host.newKey() };
      const { id } = await (await call("", { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": last.key }, body: about })).json();
      await call("/" + id + "/file", { method: "PUT", body: file }); last = null; await read(); c.message = file.name + " was sent. The DM will look at it; come back here for the answer.";
    });
    c.takeBack = id => run("Taking it back...", async () => { await call("/" + id, { method: "DELETE" }); await read(); c.message = "It was taken back."; });
    return c;
  }
  const esc = v => String(v ?? "").replace(/[&<>"']/g, x => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[x]);
  const STATE = { sent: "waits for the DM", returned: "came back with an answer", accepted: "accepted", declined: "declined", withdrawn: "taken back", replaced: "replaced by a newer file" };
  const day = s => s ? s.slice(0, 10) : "";
  function HTML(c) {
    const said = `<p role="status" class="${c.bad ? "bad" : "muted"}">${esc(c.busy || c.message)}</p>`, i = c.inbox;
    if (!i) return `<form data-s="open"><label>Your key <input name="key" type="password" autocomplete="off" required placeholder="dvc_..."></label><button type="submit"${c.busy ? " disabled" : ""}>Open</button></form>${said}`;
    const back = i.submissions.filter(s => ["sent", "returned"].includes(s.state));
    return `<p>You are invited as <b>${esc(i.name)}</b>${i.source ? `, for the collection <b>${esc(i.source)}</b>` : ""}, until ${esc(day(i.expiresAt))}. <button type="button" data-s="leave">Close</button></p>${said}
      <h2>Send a file</h2><form data-s="send"><label>A homebrew file (JSON or CSV), or a ZIP of rooms <input name="file" type="file" required accept=".json,.csv,.tsv,.txt,.zip"></label>
      ${back.length ? `<label>It is <select name="replaces"><option value="">a new file</option>${back.map(s => `<option value="${esc(s.id)}">a better version of ${esc(s.fileName)}, sent ${esc(day(s.sentAt))}</option>`).join("")}</select></label>` : ""}
      <label>A word to the DM <textarea name="note" rows="3" maxlength="4000"></textarea></label><button type="submit"${c.busy ? " disabled" : ""}>Send</button></form>
      <h2>What you sent</h2>${!i.submissions.length ? `<p class="muted">Nothing yet.</p>` : `<ul>${i.submissions.map(s => `<li class="file"><b>${esc(s.fileName)}</b> <span class="muted">${esc(day(s.sentAt))} · ${esc(STATE[s.state] || s.state)}</span>
        ${s.note ? `<div class="muted">You wrote: ${esc(s.note)}</div>` : ""}${s.answers.filter(a => a.text).map(a => `<div class="answer">${esc(a.text)}</div>`).join("")}${["sent", "returned"].includes(s.state) ? `<button type="button" data-s="back" data-id="${esc(s.id)}"${c.busy ? " disabled" : ""}>Take it back</button>` : ""}</li>`).join("")}</ul>`}
      <p><button type="button" data-s="refresh"${c.busy ? " disabled" : ""}>Look for answers</button></p>`;
  }
  function mount(doc) {
    const box = doc.getElementById("send"), KEEP = "dvtt-creator-key"; if (!box) return null;
    const store = act => { try { return act(sessionStorage); } catch { return null; } };
    const c = controller({ fetch: (u, o) => fetch(u, o), newKey: () => "send-" + (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 14)),
      keep: key => store(s => key ? s.setItem(KEEP, key) : s.removeItem(KEEP)),
      render() { // what is being filled in stays while the page is drawn again
        const old = box.querySelector('form[data-s="send"]'), note = old && old.elements.note.value, file = old && old.elements.file.files; box.innerHTML = HTML(c);
        const now = box.querySelector('form[data-s="send"]'); if (now && old && (c.busy || c.bad)) { now.elements.note.value = note; if (file && file.length) now.elements.file.files = file; }
      } });
    box.addEventListener("submit", e => { e.preventDefault(); const f = e.target; if (f.dataset.s === "open") c.open(f.elements.key.value); if (f.dataset.s === "send") c.send(f.elements.file.files[0], f.elements.note.value, f.elements.replaces ? f.elements.replaces.value : ""); });
    box.addEventListener("click", e => { const k = e.target.dataset && e.target.dataset.s; if (k === "leave") c.leave(); if (k === "refresh") c.refresh(); if (k === "back") c.takeBack(e.target.dataset.id); });
    const kept = store(s => s.getItem(KEEP)); if (kept) c.open(kept); else c.leave();
    return (api.page = c);
  }
  const api = { controller, mount, HTML, page: null };
  return api;
});
