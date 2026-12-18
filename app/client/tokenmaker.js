// Diabolic VTT - token maker: turn any picture into a round token (drag to move it, zoom, pick a ring)
const TM_RINGS = [["Parchment", "#b89c7c"], ["Gold", "#c9a227"], ["Silver", "#b8bcc4"], ["Bronze", "#a8663a"], ["Blood", "#a3202a"], ["Forest", "#2f7d4f"], ["Sea", "#2c6fb3"], ["Violet", "#7a4bb5"], ["Night", "#1b1b22"]];
const TM_WIDTHS = [["No ring", 0], ["Thin", 0.035], ["Medium", 0.06], ["Thick", 0.09]];
// resolves with a 256x256 PNG blob, or null if the user cancels
function makeToken(file) {
  return new Promise(done => {
    const img = new Image(), src = URL.createObjectURL(file);
    img.onerror = () => { URL.revokeObjectURL(src); alertLog("That file is not a picture this browser can open."); done(null); };
    img.onload = () => {
      const S = 512, c = S / 2, st = { zoom: 1, x: 0, y: 0, ring: TM_RINGS[0][1], width: 0.06 };
      const base = S / Math.min(img.naturalWidth, img.naturalHeight); // zoom 1 = the picture just fills the circle
      const box = document.createElement("div"); box.id = "tmaker";
      box.innerHTML = `<div class="tm-card">
        <h2>Make a token</h2>
        <p class="hint">Drag the picture to move it. Zoom until the face fills the circle.</p>
        <canvas width="${S}" height="${S}"></canvas>
        <label>Zoom <input type="range" id="tmZoom" min="0.5" max="5" step="0.01" value="1"></label>
        <div class="tm-rings">${TM_RINGS.map(([n, col]) => `<button type="button" class="tm-ring" data-ring="${col}" title="${n} ring"></button>`).join("")}</div>
        <div class="tm-widths">${TM_WIDTHS.map(([n, w]) => `<button type="button" class="mini" data-width="${w}">${n}</button>`).join("")}</div>
        <div class="tm-row"><button type="button" id="tmReset" class="mini">Reset</button><span></span>
          <button type="button" id="tmCancel" class="ghost">Cancel</button><button type="button" id="tmUse">Use this token</button></div>
      </div>`;
      document.body.appendChild(box);
      for (const b of box.querySelectorAll(".tm-ring")) b.style.background = b.dataset.ring; // not a style attribute (the page's Content-Security-Policy)
      const cv = box.querySelector("canvas"), ctx = cv.getContext("2d");
      const draw = () => {
        const w = img.naturalWidth * base * st.zoom, h = img.naturalHeight * base * st.zoom, rw = S * st.width;
        const mx = Math.abs(w - S) / 2, my = Math.abs(h - S) / 2; // keep the picture over the circle
        st.x = Math.min(mx, Math.max(-mx, st.x)); st.y = Math.min(my, Math.max(-my, st.y));
        ctx.clearRect(0, 0, S, S);
        ctx.save(); ctx.beginPath(); ctx.arc(c, c, c - 1, 0, 7); ctx.clip();
        ctx.fillStyle = "#15151b"; ctx.fillRect(0, 0, S, S);
        ctx.drawImage(img, c - w / 2 + st.x, c - h / 2 + st.y, w, h); ctx.restore();
        if (rw) {
          ctx.lineWidth = rw; ctx.beginPath(); ctx.arc(c, c, c - rw / 2, 0, 7);
          ctx.strokeStyle = st.ring; ctx.stroke();
          const g = ctx.createLinearGradient(0, 0, S, S); // a little shine so the ring looks like metal
          g.addColorStop(0, "rgba(255,255,255,.45)"); g.addColorStop(0.5, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(0,0,0,.45)");
          ctx.strokeStyle = g; ctx.stroke();
          ctx.lineWidth = S * 0.008; ctx.strokeStyle = "rgba(0,0,0,.6)";
          ctx.beginPath(); ctx.arc(c, c, c - rw, 0, 7); ctx.stroke();
          ctx.beginPath(); ctx.arc(c, c, c - S * 0.004, 0, 7); ctx.stroke();
        }
        box.querySelectorAll("[data-ring]").forEach(b => b.classList.toggle("on", b.dataset.ring === st.ring && !!rw));
        box.querySelectorAll("[data-width]").forEach(b => b.classList.toggle("on", Number(b.dataset.width) === st.width));
      };
      const close = blob => { box.remove(); URL.revokeObjectURL(src); done(blob); };
      let drag = null;
      cv.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); };
      cv.onpointermove = e => { if (!drag) return; const k = S / cv.clientWidth; st.x += (e.clientX - drag.x) * k; st.y += (e.clientY - drag.y) * k; drag = { x: e.clientX, y: e.clientY }; draw(); };
      cv.onpointerup = cv.onpointercancel = () => { drag = null; };
      cv.onwheel = e => { e.preventDefault(); st.zoom = Math.min(5, Math.max(0.5, st.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08))); box.querySelector("#tmZoom").value = st.zoom; draw(); };
      box.querySelector("#tmZoom").oninput = e => { st.zoom = Number(e.target.value); draw(); };
      box.onclick = e => {
        const t = e.target;
        if (t.dataset.ring) { st.ring = t.dataset.ring; if (!st.width) st.width = 0.06; draw(); }
        if (t.dataset.width !== undefined) { st.width = Number(t.dataset.width); draw(); }
        if (t.id === "tmReset") { Object.assign(st, { zoom: 1, x: 0, y: 0 }); box.querySelector("#tmZoom").value = 1; draw(); }
        if (t.id === "tmCancel") close(null);
        if (t.id === "tmUse") { const out = document.createElement("canvas"); out.width = out.height = 256; out.getContext("2d").drawImage(cv, 0, 0, 256, 256); out.toBlob(b => close(b), "image/png"); }
      };
      draw();
    };
    img.src = src;
  });
}
// sends a finished token picture to the server; returns its URL (or null after showing the reason)
async function uploadToken(blob, name) {
  const r = await fetch("/api/upload", { method: "POST", headers: { "Content-Type": blob.type, "X-Name": String(name || "token").replace(/[^\w -]/g, "") || "token" }, body: blob });
  if (!r.ok) { alertLog(await (typeof refusalText==="function"?refusalText:x=>x.text())(r)); return null; }
  return (await r.json()).url;
}
