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

const G=require("../engine/map-grid");
test("grid-only save publishes calibration alone, preserves state, survives restart and deletion",async t=>{
 const f=await fixture(t);await f.connect();
 const m=await accepted(await f.upload(png,"Grid map"));
 const grid={squareSizePx:1.25,offsetXPx:.125,offsetYPx:.25};
 const config={...envelope(m.url),grid};config.vision.ambient="bright";
 const post=(type,configuration)=>f.request("/api/map-configuration",{method:"POST",headers:{...dm,"Content-Type":"application/json"},body:JSON.stringify({type,url:m.url,...(configuration?{configuration}:{})})});
 const before=await f.catalog();assert.equal(before.maps.find(x=>x.url===m.url).calibration,undefined);
 await f.action({type:"grid",url:m.url,cols:42});
 const baseline=await persisted(f,s=>s.grid[m.url]===42);
 assert.equal((await post("save",config)).status,200);
 const published=(await f.catalog()).maps.find(x=>x.url===m.url);
 assert.deepEqual(published.calibration,grid);for(const key of ["vision","walls","doors","windows","lights","doorIds","lightIds"])assert.equal(Object.hasOwn(published,key),false);
 assert.deepEqual(JSON.parse(fs.readFileSync(path.join(f.data,"state.json"),"utf8")),baseline);
 const status=await (await f.request("/api/map-configuration?map="+encodeURIComponent(m.url),{headers:dm})).json();
 assert.equal(status.enabled,false);assert.equal(status.visionSetup,false);
 assert.equal((await f.request("/api/map-configuration",{method:"POST",headers:{...dm,"Content-Type":"application/json"},body:JSON.stringify({type:"toggle",url:m.url,enabled:true})})).status,400);
 assert.equal((await f.get("/api/map-configuration?map="+encodeURIComponent(m.url))).status,403);
 const script=await f.get("/engine/map-grid.js");assert.equal(script.status,200);assert.match(await script.text(),/MapGrid/);
 await f.stop();await f.start();await f.connect();
 assert.deepEqual((await f.catalog()).maps.find(x=>x.url===m.url).calibration,grid);
 assert.equal((await post("resetGrid")).status,200);assert.equal((await f.catalog()).maps.find(x=>x.url===m.url).calibration,undefined);
 assert.equal((await post("save",config)).status,200);
 const file=path.join(f.data,"map-configs",crypto.createHash("sha256").update(m.url).digest("hex")+".json");
 assert.ok(fs.existsSync(file));assert.equal((await f.manage("delete",m.url)).status,204);
 assert.equal(fs.existsSync(file),false);assert.ok(!(await f.catalog()).maps.some(x=>x.url===m.url));
});
test("calibrated arrival and snapping use identical centres",()=>{
 const g=G.createGrid(1000,500,30,{squareSizePx:32.5,offsetXPx:12.5,offsetYPx:8.25});
 const p=g.arrivalSquareToPoint(1,1);
 assert.deepEqual(p,{x:.06125,y:.114});
 assert.deepEqual(g.snapNormalized({x:p.x*1000,y:p.y*500}),p);
});
test("all campaign arrival rows preserve the old arithmetic",()=>{
 const root=path.resolve(app,"../campaigns/halloween-haunted-mansion");
 const scenes=JSON.parse(fs.readFileSync(path.join(root,"content/room-scenes.json"))).rooms;
 const source=fs.readFileSync(path.join(app,"server.js"),"utf8");
 const vm=require("node:vm");
 const dim=vm.runInNewContext(source.slice(source.indexOf("function imageDimensions("),source.indexOf("let catCache"))+"\nmapDimensions",{Buffer,fs});
 const files=fs.readdirSync(path.join(root,"Lairs/images")).filter(f=>/ map\./i.test(f));assert.equal(files.length,21);
 for(const f of files){
   const name=f.replace(/ map\.\w+$/i,""), note=fs.readFileSync(path.join(root,"Lairs",name+".md"),"utf8");
   const match=note.match(/^[ \t]*Size:[ \t]*(\d{1,3})[ \t]*[x×][ \t]*\d{1,3}\b/im)||note.match(/(\d{1,3})\s*[x×]\s*\d{1,3}\s+map/i);
   const cols=match?Number(match[1]):30,{width,height}=dim(path.join(root,"Lairs/images",f)),rows=cols*height/width;
   const g=G.createGrid(width,height,cols),arr=scenes[name].arrival;
   const row=y=>Math.max(0,Math.min(Math.max(0,Math.floor(rows)-1),Math.floor(rows*y)));
   const a=row(arr.y[0]),b=row(arr.y[1]),step=a>b?-1:1,expected=[];
   for(let r=a;step>0?r<=b:r>=b;r+=step)for(const x of arr.x.slice(0,12))expected.push({x:(Math.floor(cols*x)+.5)/cols,y:(r+.5)/rows});
   assert.deepEqual(g.arrivalCandidates(arr),expected,name);
 }
});

test("unknown or tiny built-in map size defers calibration without rejecting save or arrivals",async t=>{
 const f=await fixture(t);await f.connect();
 const m=(await f.catalog()).maps.find(x=>x.name==="00 Start");
 const grid={squareSizePx:31.25,offsetXPx:2.5,offsetYPx:0};
 const config={...envelope(m.url),grid};
 const response=await f.request("/api/map-configuration",{method:"POST",headers:{...dm,"Content-Type":"application/json"},body:JSON.stringify({type:"save",url:m.url,configuration:config})});
 assert.equal(response.status,200,await response.clone().text());
 assert.deepEqual((await response.json()).configuration.grid,grid);
 assert.equal((await f.catalog()).maps.find(x=>x.url===m.url).calibration,undefined);
});
test("player hello and state omit private vision geometry even when configured",async t=>{
 const f=await fixture(t);await f.connect();
 const m=await accepted(await f.upload(png,"Privacy map"));
 const grid={squareSizePx:1.25,offsetXPx:.125,offsetYPx:.25};
 const a={x:.123456789,y:.234567891},b={x:.345678912,y:.456789123};
 const config={...envelope(m.url),grid,vision:{ambient:"dim",walls:[{a,b}],doors:[{a,b,state:"closed"}],windows:[],lights:[{position:a,brightFeet:5,dimFeet:10}]},doorIds:["private-door"],lightIds:["private-light"]};
 const response=await f.request("/api/map-configuration",{method:"POST",headers:{...dm,"Content-Type":"application/json"},body:JSON.stringify({type:"save",url:m.url,configuration:config})});
 assert.equal(response.status,200,await response.clone().text());
 let req;
 const messages=await new Promise((resolve,reject)=>{
   let pending="",hello,state;
   const timer=setTimeout(()=>{req?.destroy();reject(Error("player SSE timeout"));},5000);
   req=http.get(f.base()+"/api/events?role=player&name=Test%20Hero%20A",res=>{
     res.on("data",chunk=>{
       pending+=chunk;
       let i;while((i=pending.indexOf("\n\n"))>=0){
         const frame=pending.slice(0,i);pending=pending.slice(i+2);
         if(!frame.startsWith("data: "))continue;
         const msg=JSON.parse(frame.slice(6));
         if(msg.type==="hello"){hello=msg;f.action({type:"grid",url:m.url,cols:42}).catch(reject);}
         if(msg.type==="state")state=msg;
         if(hello&&state){clearTimeout(timer);req.destroy();resolve({hello,state});}
       }
     });res.on("error",e=>{clearTimeout(timer);reject(e);});
   });req.on("error",e=>{clearTimeout(timer);reject(e);});
 });
 assert.deepEqual(messages.hello.catalog.maps.find(x=>x.url===m.url).calibration,grid);
 function noPrivate(v){if(!v||typeof v!=="object")return;for(const [k,x] of Object.entries(v)){assert.ok(!["vision","visionEnabled","walls","doors","windows","lights","doorIds","lightIds"].includes(k)||k==="doors"&&v===messages.hello.catalog,"private key "+k);noPrivate(x);}}
 noPrivate(messages.hello);noPrivate(messages.state);
 const serialized=JSON.stringify(messages);for(const secret of ["private-door","private-light","0.123456789","0.456789123"])assert.ok(!serialized.includes(secret),secret);
});
