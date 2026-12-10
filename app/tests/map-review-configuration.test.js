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

test("campaign configurations are private even for a connected DM",async t=>{
 const f=await fixture(t);await f.connect();
 const url=(await f.catalog()).maps.find(m=>m.name==="00 Start").url;
 const dir=path.join(path.dirname(f.data),"content","content","map-configs");fs.mkdirSync(dir,{recursive:true});
 const name=M.campaignFilename(url);fs.writeFileSync(path.join(dir,name),JSON.stringify(envelope(url)));
 for(const headers of [{},dm,{"X-Role":"player","X-Name":"Test Hero A"}])
   for(const route of ["/content/content/map-configs/"+name,"/content/content%2fmap-configs/"+name,"/content/Content/Map-Configs/"+name])
     assert.equal((await f.request(route,{headers})).status,403);
 const r=await f.request("/api/map-configuration?map="+encodeURIComponent(url),{headers:dm});assert.equal(r.status,200);assert.equal((await r.json()).source,"campaign");
});
test("large accepted configuration remains readable after restart",async t=>{
 const f=await fixture(t);await f.connect();
 const url=(await f.catalog()).maps.find(m=>m.name==="00 Start").url,cfg=envelope(url);
 cfg.vision.doors=Array.from({length:500},(_,i)=>({a:{x:(i+.123456789123)/1000,y:.12345678912345678},b:{x:(i+.987654321987)/1000,y:.9876543219876543},state:"closed"}));
 cfg.doorIds=Array.from({length:500},(_,i)=>"door-"+String(i).padStart(55,"0"));
 const body=JSON.stringify({type:"save",url,configuration:cfg});const compactBytes=Buffer.byteLength(body),prettyBytes=Buffer.byteLength(JSON.stringify(cfg,null,2));
 assert.ok(compactBytes<=M.MAX_BYTES-4096,`compact body: ${compactBytes}`);
 assert.ok(prettyBytes>=M.MAX_BYTES+4096,`pretty file: ${prettyBytes}`);
 const r=await f.request("/api/map-configuration",{method:"POST",headers:{...dm,"Content-Type":"application/json"},body});assert.equal(r.status,200,await r.clone().text());assert.deepEqual((await r.json()).configuration,cfg);
 await f.stop();await f.start();await f.connect();
 const read=await f.request("/api/map-configuration?map="+encodeURIComponent(url),{headers:dm});assert.deepEqual((await read.json()).configuration,cfg);
});
test("resetGrid removes empty override and never shadows campaign defaults",async t=>{
 const f=await fixture(t);await f.connect();
 const url=(await f.catalog()).maps.find(m=>m.name==="00 Start").url,cfg=envelope(url);
 const post=a=>f.request("/api/map-configuration",{method:"POST",headers:{...dm,"Content-Type":"application/json"},body:JSON.stringify({url,...a})});
 cfg.vision.ambient="bright";cfg.grid={squareSizePx:31.25,offsetXPx:2.5,offsetYPx:0};
 assert.equal((await post({type:"save",configuration:cfg})).status,200);
 let r=await post({type:"resetGrid"});assert.equal(r.status,200);assert.equal((await r.json()).configuration,null);
 const dir=path.join(path.dirname(f.data),"content","content","map-configs");fs.mkdirSync(dir,{recursive:true});
 fs.writeFileSync(path.join(dir,M.campaignFilename(url)),JSON.stringify({...cfg,vision:{...cfg.vision,ambient:"dark"}}));
 r=await post({type:"resetGrid"});assert.equal(r.status,200);assert.equal((await r.json()).source,"campaign");
 assert.equal(fs.readdirSync(path.join(f.data,"map-configs")).length,0);
 assert.equal((await post({type:"save",configuration:cfg})).status,200);
 r=await post({type:"resetGrid"});assert.equal(r.status,200);const status=await r.json();assert.equal(status.source,"override");assert.equal(status.visionSetup,false);
});

test("resetGrid removes stale enabled preference when the empty override is removed",async t=>{
 const f=await fixture(t);await f.connect();
 const url=(await f.catalog()).maps.find(m=>m.name==="00 Start").url,cfg=envelope(url);
 cfg.grid={squareSizePx:31.25,offsetXPx:2.5,offsetYPx:0};
 const post=a=>f.request("/api/map-configuration",{method:"POST",headers:{...dm,"Content-Type":"application/json"},body:JSON.stringify({url,...a})});
 assert.equal((await post({type:"save",configuration:cfg})).status,200);
 assert.equal((await post({type:"toggle",enabled:true})).status,200);
 cfg.vision.ambient="bright";
 assert.equal((await post({type:"save",configuration:cfg})).status,200);
 assert.equal((await post({type:"resetGrid"})).status,200);
 await persisted(f,s=>!Object.hasOwn(s.visionEnabled,url));
});
