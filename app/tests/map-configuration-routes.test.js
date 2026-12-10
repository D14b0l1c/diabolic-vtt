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
  return { data, start, stop, connect, upload, manage, action, catalog, get: url => fetch(base+url), request: (url,options) => fetch(base+url,options), base: () => base };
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

const M=require("../engine/map-configuration");
const crypto=require("node:crypto");
const envelope=url=>({version:1,map:url,vision:{ambient:"dark",walls:[],doors:[],windows:[],lights:[]},doorIds:[],lightIds:[]});
const strip=s=>{const x=structuredClone(s);delete x.visionEnabled;return x;};
test("map configuration HTTP: connected DM only, no config off, save off, toggle changes only additive state, restart and clear",async t=>{
 const f=await fixture(t); const url=(await f.catalog()).maps.find(m=>m.name==="00 Start").url;
 const endpoint="/api/map-configuration";
 // fixture get cannot set headers, so extend fixture's HTTP access below.
 assert.equal((await f.get(endpoint+"?map="+encodeURIComponent(url))).status,403);
 await f.connect();
 const get=()=>f.request(endpoint+"?map="+encodeURIComponent(url),{headers:dm});
 const post=(a,headers=dm)=>f.request(endpoint,{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify({url,...a})});
 const read=async()=>{const r=await get();assert.equal(r.status,200);return r.json();};
 assert.equal((await read()).enabled,false);
 assert.equal((await post({type:"toggle",enabled:true})).status,400);
 assert.equal((await post({type:"save",configuration:envelope(url)},{"X-Role":"player","X-Name":"Test DM"})).status,403);
 await f.action({type:"grid",url,cols:42});
 const before=await persisted(f,s=>s.grid[url]===42);
 assert.equal((await post({type:"save",configuration:envelope(url)})).status,200);
 assert.equal((await read()).enabled,false);
 assert.equal((await post({type:"toggle",enabled:true})).status,200);
 const after=await persisted(f,s=>s.visionEnabled?.[url]===true);
 assert.deepEqual(strip(after),strip(before));
 await f.stop();await f.start();await f.connect();
 assert.equal((await read()).enabled,true);
 assert.equal((await post({type:"clear"})).status,200);
 assert.equal((await read()).enabled,false);
 assert.equal((await read()).configuration,null);
});
test("campaign default, override precedence, rename identity and delete cleanup",async t=>{
 const f=await fixture(t);await f.connect();
 const url=(await f.catalog()).maps.find(m=>m.name==="00 Start").url;
 const dir=path.join(path.dirname(f.data),"content","content","map-configs");fs.mkdirSync(dir,{recursive:true});
 const defaultFile=path.join(dir,M.campaignFilename(url));fs.writeFileSync(defaultFile,JSON.stringify(envelope(url)));
 const endpoint="/api/map-configuration";
 const read=async url=>(await f.request(endpoint+"?map="+encodeURIComponent(url),{headers:dm})).json();
 const post=(url,a)=>f.request(endpoint,{method:"POST",headers:{...dm,"Content-Type":"application/json"},body:JSON.stringify({url,...a})});
 assert.equal((await read(url)).source,"campaign");assert.equal((await read(url)).enabled,false);
 const override=envelope(url);override.vision.ambient="bright";
 assert.equal((await post(url,{type:"save",configuration:override})).status,200);
 assert.equal((await read(url)).source,"override");
 assert.equal((await post(url,{type:"clear"})).status,200);
 assert.equal((await read(url)).source,"campaign");
 assert.equal(JSON.parse(fs.readFileSync(defaultFile)).vision.ambient,"dark");
 const m=await accepted(await f.upload(png,"Custom"));
 assert.equal((await post(m.url,{type:"save",configuration:envelope(m.url)})).status,200);
 assert.equal((await post(m.url,{type:"toggle",enabled:true})).status,200);
 assert.equal((await f.manage("rename",m.url,"New name")).status,204);
 assert.equal((await read(m.url)).enabled,true);
 const stored=path.join(f.data,"map-configs",crypto.createHash("sha256").update(m.url).digest("hex")+".json");
 assert.ok(fs.existsSync(stored));
 assert.equal((await f.manage("delete",m.url)).status,204);
 assert.equal(fs.existsSync(stored),false);
 await persisted(f,s=>!s.visionEnabled?.[m.url]);
 assert.equal((await f.manage("delete",url)).status,404);
 assert.ok(fs.existsSync(defaultFile));
});

async function configurationFixture(f) {
  const url=(await f.catalog()).maps.find(m=>m.name==="00 Start").url;
  const post=a=>f.request("/api/map-configuration",{method:"POST",headers:{...dm,"Content-Type":"application/json"},body:JSON.stringify({url,...a})});
  const file=path.join(f.data,"map-configs",crypto.createHash("sha256").update(url).digest("hex")+".json");
  return {url,post,file};
}
test("campaign reset with either hero policy retains vision preference and override",async t=>{
 const f=await fixture(t);await f.connect();const {url,post,file}=await configurationFixture(f);
 const cfg={...envelope(url),grid:{squareSizePx:31.25,offsetXPx:2.5,offsetYPx:0}};
 assert.equal((await post({type:"save",configuration:cfg})).status,200);
 assert.equal((await post({type:"toggle",enabled:true})).status,200);
 const original=fs.readFileSync(file,"utf8");
 for(const heroes of ["keep","delete"]) {
   assert.equal((await f.action({type:"campaign",round:2})).status,204);
   await persisted(f,s=>s.campaign.round===2);
   assert.equal((await f.action({type:"campaignReset",heroes})).status,204);
   const state=await persisted(f,s=>s.campaign.round===0);
   assert.equal(state.visionEnabled[url],true);
   assert.equal(fs.readFileSync(file,"utf8"),original);
 }
});
test("old save without visionEnabled round trips with only empty additive field",async t=>{
 const f=await fixture(t);const url=(await f.catalog()).maps[0].url;
 assert.equal((await f.action({type:"grid",url,cols:42})).status,204);
 const baseline=await persisted(f,s=>s.grid[url]===42);
 delete baseline.visionEnabled;
 await f.stop();fs.writeFileSync(path.join(f.data,"state.json"),JSON.stringify(baseline));
 await f.start();
 // Reapply the existing grid value to trigger normal persistence without changing gameplay.
 assert.equal((await f.action({type:"grid",url,cols:42})).status,204);
 const saved=await persisted(f,s=>Object.hasOwn(s,"visionEnabled"));
 assert.deepEqual(saved,{...baseline,visionEnabled:{}});
});
async function playerPayload(f) {
 return new Promise((resolve,reject)=>{
   let req;const timer=setTimeout(()=>{req?.destroy();reject(Error("Player hello timeout"));},5000);
   req=http.get(f.base()+"/api/events?role=player&name=Test%20Player",res=>{
     let buffer="";
     res.on("data",chunk=>{
       buffer+=chunk;
       for(const line of buffer.split("\n")) {
         if(!line.startsWith("data: ")) continue;
         try {
           const raw=line.slice(6),msg=JSON.parse(raw);
           if(msg.type!=="hello") continue;
           // Compare the exact serialized state suffix, not normalized objects.
           const marker='"state":', at=raw.indexOf(marker);
           assert.ok(at>=0);
           // The state may not be the last hello property; extract its raw JSON span.
           const tail=raw.slice(at+marker.length);
           const serialized=JSON.stringify(msg.state);
           assert.ok(tail.startsWith(serialized));
           clearTimeout(timer);resolve(serialized);req.destroy();return;
         } catch(e) { if(e instanceof SyntaxError) continue; clearTimeout(timer);reject(e);req.destroy();return; }
       }
     });
     res.on("error",()=>{});
   });
   req.on("error",e=>{clearTimeout(timer);reject(e);});
 });
}
test("player state payload is byte-identical before configuration, after save and with preference on",async t=>{
 const f=await fixture(t);await f.connect();const {url,post}=await configurationFixture(f);
 const before=await playerPayload(f);
 assert.equal((await post({type:"save",configuration:envelope(url)})).status,200);
 assert.equal(await playerPayload(f),before);
 assert.equal((await post({type:"toggle",enabled:true})).status,200);
 assert.equal(await playerPayload(f),before);
});
