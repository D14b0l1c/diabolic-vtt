// Real HTTP integration tests against an isolated server and persistent data directory.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const http = require("node:http");
const { actionHeaders } = require("./server-test-kit.js"); // actions carry the sender's connection, as the page sends them
const app = path.resolve(__dirname, "..");
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGOsMDrBwMDAxMDAwMDAAAARMgF27jm9cAAAAABJRU5ErkJggg==", "base64");
const jpeg = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDl6KKK+4PUP//Z", "base64");
const webp = Buffer.from("UklGRjgAAABXRUJQVlA4ICwAAACQAQCdASoCAAIAAUAmJaACdLoAA5gA/vBsr/9g7/84D/5wH9MH9H5lyc5wAA==", "base64");
const dm = { "X-Role": "dm", "X-Name": "Test DM" };
async function fixture(t, env = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-map-test-"));
  const data = path.join(root, "data"), content = path.join(root, "content");
  const images = path.join(content, "Lairs", "images");
  fs.mkdirSync(images, { recursive: true });
  // A lexically earlier map proves deletion prefers 00 Start rather than the first catalog entry.
  for (const name of ["00 Before", "00 Start"]) fs.writeFileSync(path.join(images, name + " map.png"), png);
  let child, events, base;
  async function stop() {
    if (events) { events.destroy(); events = null; }
    if (child && child.exitCode === null && child.signalCode === null) {
      const done = once(child, "exit"); child.kill(); await done;
    }
  }
  t.after(async () => { await stop(); fs.rmSync(root, { recursive: true, force: true }); });
  async function start() {
    child = spawn(process.execPath, [path.join(app, "server.js")], {
      env: { ...process.env, PORT: "0", DATA_DIR: data, CONTENT_DIR: content, BOOKS_DIR: path.join(root,"books"), MAP_COUNT_LIMIT: "100", MAP_BYTES_LIMIT: "500000000", ...env },
      stdio: ["ignore", "pipe", "pipe"]
    });
    let output = "";
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error("Server startup timeout: " + output)), 10000);
      child.stderr.on("data", b => { output += b; });
      child.stdout.on("data", b => {
        output += b; const m = output.match(/ on :(\d+) \(content /);
        if (m) { clearTimeout(timer); base = "http://127.0.0.1:" + m[1]; resolve(); }
      });
      child.once("error", e => { clearTimeout(timer); reject(e); });
      child.once("exit", () => { clearTimeout(timer); reject(Error("Server exited: " + output)); });
    });
  }
  async function connect() {
    await new Promise((resolve, reject) => {
      events = http.get(base + "/api/events?role=dm&name=Test%20DM", res => {
        let text = "";
        res.on("data", b => { text += b; if (text.includes('"type":"hello"')) resolve(); });
        res.on("error", reject);
      });
      events.on("error", reject);
    });
  }
  const upload = (body, name = "Test map", headers = dm) => fetch(base + "/api/map-upload", { method:"POST", headers: { ...headers, "X-Map-Name": name }, body });
  const manage = (type, url, name, headers = dm) => fetch(base + "/api/map-manage", { method:"POST", headers: { ...headers, "Content-Type":"application/json" }, body:JSON.stringify({type,url,name}) });
  const action = async a => fetch(base + "/api/action", {method:"POST",headers:{"Content-Type":"application/json",...await actionHeaders(base,"dm")},body:JSON.stringify({...a,who:"Test DM",role:"dm"})});
  const catalog = async () => (await fetch(base + "/api/catalog")).json();
  await start();
  return { data, start, stop, connect, upload, manage, action, catalog, get: url => fetch(base+url) };
}
async function accepted(r) { assert.equal(r.status,200,await r.clone().text()); return r.json(); }
async function persisted(f, predicate) {
  const file = path.join(f.data,"state.json");
  for (let i=0;i<100;i++) {
    try { const state = JSON.parse(fs.readFileSync(file,"utf8")); if(predicate(state)) return state; } catch {}
    await new Promise(r=>setTimeout(r,30));
  }
  assert.fail("Expected state was not persisted");
}
test("HTTP upload: accepted image formats, cleaned names, catalog and nosniff", async t => {
  const f=await fixture(t);
  assert.equal((await f.upload(png)).status,403);
  await f.connect();
  assert.equal((await f.upload(png,"Player",{"X-Role":"player","X-Name":"Test DM"})).status,403);
  assert.equal((await f.upload(png,"Stranger",{"X-Role":"dm","X-Name":"Other"})).status,403);
  for(const [body,ext] of [[png,"png"],[jpeg,"jpg"],[webp,"webp"]]) {
    const m=await accepted(await f.upload(body,"../<Hall>"));
    assert.equal(m.name,"Hall"); assert.ok(m.url.endsWith("."+ext));
    assert.deepEqual([m.width,m.height],[2,2]);
    const image=await f.get(m.url);
    assert.equal(image.status,200); assert.equal(image.headers.get("x-content-type-options"),"nosniff");
    assert.deepEqual(Buffer.from(await image.arrayBuffer()),body);
  }
  assert.equal((await f.catalog()).maps.filter(m=>m.custom).length,3);
});
test("HTTP upload rejects unsupported, truncated, oversized and over-dimension images", async t => {
  const f=await fixture(t); await f.connect();
  const huge=Buffer.from(png); huge.writeUInt32BE(16001,16);
  const pixels=Buffer.from(png); pixels.writeUInt32BE(9000,16); pixels.writeUInt32BE(9000,20);
  for (const b of [Buffer.from("<svg/>"),Buffer.from("<html/>"),Buffer.from("GIF89a"),png.subarray(0,24),jpeg.subarray(0,-2),webp.subarray(0,-2),huge,pixels]) assert.equal((await f.upload(b)).status,400);
  assert.equal((await f.upload(Buffer.alloc(20000001))).status,413);
  // each refusal names its own cause
  const why=async b=>(await (await f.upload(b)).json()).error.message;
  assert.equal(await why(Buffer.from("GIF89a")),"This file type is not accepted: the map must be a PNG, JPEG or WebP image.");
  assert.equal(await why(jpeg.subarray(0,-2)),"This JPG file is damaged or incomplete and cannot be used as a map.");
  assert.equal(await why(huge),"The image is 16001 × 2 px: a map may be at most 16000 px on its longest side.");
  assert.equal(await why(pixels),"The image is 9000 × 9000 px (81 megapixels): a map may be at most 64 megapixels.");
  assert.equal(await why(Buffer.alloc(20000001)),"The file is larger than 20 MB: a map may be at most 20 MB.");
  assert.equal((await f.catalog()).maps.filter(m=>m.custom).length,0);
});
test("HTTP upload enforces count quota", async t => {
  const f=await fixture(t,{MAP_COUNT_LIMIT:"1"}); await f.connect();
  await accepted(await f.upload(png));
  const r=await f.upload(png); assert.equal(r.status,507); assert.deepEqual((await r.json()).error,{code:"MAP_COUNT_LIMIT",message:"Map storage is full: 1 uploaded map at most. Delete unused maps first."});
});
test("HTTP upload enforces byte quota", async t => {
  const f=await fixture(t,{MAP_BYTES_LIMIT:String(png.length*2-1)}); await f.connect();
  await accepted(await f.upload(png));
  const full=await f.upload(png); assert.equal(full.status,507);
  assert.equal((await full.clone().json()).error.code,"MAP_BYTES_LIMIT");
  assert.match((await full.json()).error.message,/^Map storage is full: uploaded maps may take [\d.]+ MB in all\. Delete unused maps first\.$/);
});
test("HTTP: the storage limit is given in MB, a missing favicon is an empty answer, a guest gets a name", async t => {
  const f=await fixture(t,{MAP_BYTES_LIMIT:"500000000",MAP_COUNT_LIMIT:"2"}); await f.connect();
  await accepted(await f.upload(png)); await accepted(await f.upload(png));
  assert.equal((await (await f.upload(png)).json()).error.message,"Map storage is full: 2 uploaded maps at most. Delete unused maps first.");
  const icon=await f.get("/favicon.ico"); assert.equal(icon.status,204);
  const guest=await f.get("/api/guest-name"); assert.equal(guest.status,200); assert.equal(await guest.text(),"Adventurer");
});
test("HTTP rename and grid survive restart; delete moves heroes and companions to 00 Start, removes the room's other tokens and protects campaign maps", async t => {
  const f=await fixture(t); await f.connect();
  const m=await accepted(await f.upload(png,"Original"));
  const start=(await f.catalog()).maps.find(x=>x.name==="00 Start");
  const other=(await f.catalog()).maps.find(x=>x.name==="00 Before");
  assert.ok(start && other);
  assert.equal((await f.manage("rename",m.url,"../<Renamed>")).status,204);
  assert.equal((await f.action({type:"grid",url:m.url,cols:42})).status,204);
  await persisted(f,s=>s.grid[m.url]===42);
  await f.stop(); await f.start(); await f.connect();
  const renamed=(await f.catalog()).maps.find(x=>x.url===m.url);
  assert.equal(renamed.name,"Renamed"); assert.ok(renamed.url.includes("Original"));
  await persisted(f,s=>s.grid[m.url]===42);
  const act=async a=>assert.equal((await f.action(a)).status,204);
  await act({type:"sheet",owner:"Player",sheet:{id:"hero-001",name:"Hero",level:1,hp:10,hpMax:10}});
  await act({type:"sheet",sheet:{id:"pet-0001",name:"Wolf",role:"npc",companionOf:"hero-001",level:1,hp:10,hpMax:10}});
  await act({type:"add",map:start.url,sheetId:"pet-0001",kind:"npc",name:"Wolf",x:.5,y:.5});
  await act({type:"map",url:m.url});
  await act({type:"add",map:m.url,kind:"monster",name:"Monster",x:.5,y:.5});
  await act({type:"add",map:m.url,kind:"monster",name:"Lurker",x:.4,y:.4,hidden:true});
  await act({type:"add",map:m.url,kind:"player",name:"Marker",x:.3,y:.3});
  await act({type:"add",map:start.url,kind:"monster",name:"Hall guard",x:.2,y:.2});
  await act({type:"initRoll",map:m.url});
  const before=await persisted(f,s=>s.map===m.url && s.tokens.length===6);
  // Use an explicit persisted tracker in case the action name differs; restart against that exact state.
  await f.stop();
  before.init[m.url]={round:1,turn:0,order:[]};
  before.init[other.url]={round:1,turn:0,order:[]};
  fs.writeFileSync(path.join(f.data,"state.json"),JSON.stringify(before));
  await f.start(); await f.connect();
  assert.equal((await f.manage("delete",start.url)).status,404);
  assert.equal((await f.manage("delete",m.url,undefined,{"X-Role":"player","X-Name":"Test DM"})).status,403);
  assert.equal((await f.manage("delete",m.url)).status,204);
  assert.equal(fs.existsSync(path.join(f.data,"map-uploads",decodeURIComponent(m.url.slice(13)))),false);
  const after=await persisted(f,s=>s.map===start.url);
  assert.equal(after.sheets.length,2); assert.ok(after.sheets.every(s=>s.room===start.url));
  // the hero and its companion moved; the monster of the deleted room is gone, not brought along
  assert.deepEqual(after.tokens.map(x=>x.name).sort(),["Hall guard","Hero","Wolf"]); assert.ok(after.tokens.every(x=>x.map===start.url));
  assert.equal(after.init[m.url],undefined); assert.ok(after.init[other.url]);
  assert.equal(after.grid[m.url],undefined);
  assert.ok((await f.catalog()).maps.some(x=>x.url===start.url));
  assert.ok(!(await f.catalog()).maps.some(x=>x.url===m.url));
});
