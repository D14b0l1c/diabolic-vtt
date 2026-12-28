// Diabolic VTT - one short notice for the DM about where the server keeps its games: that it could not move them into its database, or
// that it found files of another server beside it (storage/switch/notices.js). Only a DM's screen is sent one, in the hello. OK puts it
// away on this browser until there is another one; nothing waits for it.
const StorageNotice = (() => {
  const KEY = "dvtt-storage-notice";
  let id = "";
  const seen = () => { try { return localStorage.getItem(KEY) || ""; } catch { return ""; } };
  function show(notice) {
    const box = $("#storageNotice"), on = !!notice && typeof notice.text === "string" && notice.id !== seen();
    if (!box) return;
    $("#storageNoticeOk").onclick = putAway;
    id = on ? notice.id : "";
    $("#storageNoticeText").textContent = on ? notice.text : "";
    box.hidden = !on;
  }
  function putAway() { if (id) try { localStorage.setItem(KEY, id); } catch {} show(null); }
  return { show, putAway };
})();
