"use strict";
// What the server answers while it moves its games (at-start.js): that it is well and at work, so that nothing restarts it, and to a
// browser that it should wait. The page asks again by itself and opens the table when it is ready. No game is touched here.
const http = require("node:http");

const escape = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const page = (title, words) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#17130f;color:#eee3cf;font:18px/1.5 Georgia,serif}main{max-width:34em;padding:24px;text-align:center}h1{color:#d9b45b;font-size:1.6em}</style></head>
<body><main><h1>One moment, please</h1><p>${escape(words)}</p><p id="step" role="status"></p><p>This page opens by itself when the table is ready. Do not switch the server off.</p></main>
<noscript><meta http-equiv="refresh" content="10"></noscript>
<script>setInterval(async()=>{try{const h=await (await fetch("/api/health",{cache:"no-store"})).json();if(!h.preparing)location.reload();else document.getElementById("step").textContent=h.preparing.text;}catch{}},2000);</script></body></html>`;

// now(): { step, text }. Answers { close(done) } when it listens; a port that is taken is an error, as it is for the server.
function open(port, { title, words, now }) {
  const began = Date.now();
  const server = http.createServer((req, res) => {
    const p = String(req.url).split("?")[0], json = (status, v) => { res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", "API-Version": "1", Connection: "close", ...(status === 503 && { "Retry-After": "5" }) }); res.end(JSON.stringify(v)); };
    req.resume();
    if (/^\/api\/(v1\/)?health$/.test(p)) return json(200, { ok: true, ready: false, uptimeS: Math.round(process.uptime()), preparing: { ...now(), sinceS: Math.round((Date.now() - began) / 1000) } });
    if (/^\/api\/(v1\/)?events$/.test(p)) return res.destroy(); // a screen from before comes back by itself only when it is cut off
    if (p.startsWith("/api/") || req.method !== "GET") return json(503, { error: { code: "PREPARING", message: words + " Try again in a moment." } });
    res.writeHead(503, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "5", Connection: "close" });
    res.end(page(title, words));
  }).on("clientError", (e, socket) => { try { socket.destroy(); } catch {} });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, () => { server.removeListener("error", reject); server.on("error", () => {}); resolve({ port: server.address().port, close: done => { server.close(() => done()); server.closeAllConnections(); } }); });
  });
}

module.exports = { open };
