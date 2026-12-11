"use strict";
// Isolate the production map routes and catalog with real temporary files and
// deterministic filesystem faults. Authentication and unrelated game actions
// remain covered by the full-server HTTP integration tests.
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),os=require("node:os"),vm=require("node:vm"),crypto=require("node:crypto");
const {EventEmitter}=require("node:events"),MapGrid=require("../engine/map-grid");
const source=fs.readFileSync(path.join(__dirname,"../server.js"),"utf8");
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGOsMDrBwMDAxMDAwMDAAAARMgF27jm9cAAAAABJRU5ErkJggg==","base64");
const jpeg=Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAMABgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDlqKKK9k8kKKKKAP/Z","base64");
const copy=x=>JSON.parse(JSON.stringify(x));
function block(a,b){const i=source.indexOf(a),j=source.indexOf(b,i);assert.ok(i>=0&&j>i,a);return source.slice(i,j);}
function fail(){throw Object.assign(Error("Injected filesystem failure"),{code:"EIO"});}
function fixture(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"vtt-map-fault-")),DATA=path.join(root,"data"),CONTENT=path.join(root,"content"),MAP_UPLOADS=path.join(DATA,"map-uploads"),UPLOADS=path.join(DATA,"uploads"),MAP_NAMES=path.join(DATA,"map-names.json"),stateFile=path.join(DATA,"state.json");
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 for(const dir of [MAP_UPLOADS,UPLOADS,path.join(DATA,"map-configs"),path.join(CONTENT,"Lairs/images")])fs.mkdirSync(dir,{recursive:true});
 for(const name of ["00 Start","01 Vampire Lair"])fs.writeFileSync(path.join(CONTENT,"Lairs/images",name+" map.png"),png);
 const faults=[],errors=[],states=[],catalogs=[];
 const io=new Proxy(fs,{get(target,key){const fn=target[key];if(typeof fn!=="function")return fn;return (...args)=>{const i=faults.findIndex(f=>f.key===key&&f.match(...args));if(i>=0){const f=faults.splice(i,1)[0];return f.run(...args);}return fn.apply(target,args);};}});
 const enc=rel=>"/content/"+encodeURI(rel),IMG=/\.(png|jpe?g|webp|gif)$/i;
 const state={map:enc("Lairs/images/00 Start map.png"),tokens:[],sheets:[],grid:{},init:{},progress:{},visionEnabled:{},encounterRolls:[],monsterCombatRolls:[]};
 const ctx=vm.createContext({Buffer,fs:io,path,crypto,MapGrid,DATA,GAME_DIR:DATA,CONTENT,MAP_UPLOADS,UPLOADS,MAP_NAMES,IMG,enc,state,mapNames:{},TITLE:"Test",SRD:path.join(root,"srd"),BOOKS:path.join(root,"books"),MAP_COUNT_LIMIT:100,MAP_BYTES_LIMIT:500e6,
  console:{error:(...args)=>errors.push(args)},listMd:()=>[],profileOf:()=>null,read:()=>"",resolvedMapConfig:()=>({configuration:null}),
  listImages:dir=>{try{return fs.readdirSync(path.join(CONTENT,dir)).filter(f=>IMG.test(f)).map(file=>({file,url:enc(dir+"/"+file)}));}catch{return[];}},
  mapDM:()=>true,mb:n=>String(Math.round(n/1e5)/10),safeJoin:(base,rel)=>{const f=path.resolve(base,rel);return f.startsWith(base+path.sep)?f:null;},
  mapConfigFile:url=>path.join(DATA,"map-configs",crypto.createHash("sha256").update(url).digest("hex")+".json"),
  save:()=>io.writeFileSync(stateFile,JSON.stringify(ctx.state)),
  moveHero:(sh,url)=>{sh.room=url;for(const token of ctx.state.tokens)if(token.sheetId===sh.id)token.map=url;},
  dropTokens:tokens=>{ctx.state.tokens=ctx.state.tokens.filter(t=>!tokens.includes(t));},
  broadcastState:()=>states.push(copy(ctx.state)),broadcastCatalog:()=>catalogs.push(copy(ctx.catalog()))});
 vm.runInContext(block("function imageDimensions(","// ---------- state ----------")+block("function mapName(","http.createServer(")+"\nfunction runMapRoute(req,res,p){\n"+block('  if (p === "/api/map-manage"','  if (p === "/api/upload"')+"\n}",ctx);
 const start=ctx.catalog().maps.find(m=>m.name==="00 Start").url;
 function request(route,body,name){
  const req=new EventEmitter();req.method="POST";req.headers={"x-map-name":name};
  const res={status:0,headersSent:false,ended:false,body:"",writeHead(status){this.status=status;this.headersSent=true;},end(body=""){this.body=String(body);this.ended=true;},destroy(){this.ended=true;}};
  ctx.runMapRoute(req,res,route);req.emit("data",Buffer.isBuffer(body)?body:Buffer.from(JSON.stringify(body)));req.emit("end");assert.ok(res.ended);return res;
 }
 const upload=(bytes=png,name="Test map")=>request("/api/map-upload",bytes,name),manage=(type,url,name)=>request("/api/map-manage",{type,url,name});
 function accepted(r){assert.equal(r.status,200,r.body);return JSON.parse(r.body);}
 const custom=()=>Array.from(ctx.catalog().maps.filter(m=>m.custom)),full=m=>path.join(MAP_UPLOADS,decodeURIComponent(m.url.slice(13)));
 return {root,DATA,MAP_UPLOADS,stateFile,ctx,start,states,catalogs,errors,upload,manage,accepted,custom,full,inject:(key,match,run=fail)=>faults.push({key,match,run}),refresh:()=>vm.runInContext("catCache=null;mapDimensionCache.clear();",ctx)};
}
function exif(value,little=true){
 const b=Buffer.alloc(36);b[0]=255;b[1]=225;b.writeUInt16BE(34,2);b.write("Exif\0\0",4,"ascii");b.write(little?"II":"MM",10,"ascii");
 const u16=(n,i)=>little?b.writeUInt16LE(n,i):b.writeUInt16BE(n,i),u32=(n,i)=>little?b.writeUInt32LE(n,i):b.writeUInt32BE(n,i);
 u16(42,12);u32(8,14);u16(1,18);u16(0x0112,20);u16(3,22);u32(1,24);u16(value,28);return b;
}
const tagged=(value,little)=>Buffer.concat([jpeg.subarray(0,2),exif(value,little),jpeg.subarray(2)]);
test("uploaded and renamed maps cannot shadow a cleaned campaign room name",t=>{
 const f=fixture(t);
 for(const name of ["01 Vampire Lair","../<01 Vampire Lair>","01 VAMPIRE LAIR"])assert.equal(f.upload(png,name).status,409);
 assert.equal(f.custom().length,0);assert.deepEqual(fs.readdirSync(f.MAP_UPLOADS),[]);
 const m=f.accepted(f.upload(png,"Test map"));assert.equal(f.manage("rename",m.url,"01 Vampire Lair").status,409);assert.equal(f.custom()[0].name,"Test map");
 assert.equal(f.manage("rename",m.url,"New map").status,204);assert.equal(f.custom()[0].url,m.url);assert.equal(f.custom()[0].name,"New map");
 const legacy="0123456789abcdef01234567-01 Vampire Lair.png";fs.writeFileSync(path.join(f.MAP_UPLOADS,legacy),png);f.refresh();
 const all=f.ctx.catalog().maps;assert.equal(all.filter(x=>x.name==="01 Vampire Lair").length,1);
 const old=all.find(x=>x.url==="/map-uploads/"+encodeURIComponent(legacy));assert.equal(old.name,"01 Vampire Lair - uploaded");
});
test("JPEG EXIF 5–8 use displayed dimensions for the uploaded grid and subsequent disk reads",t=>{
 const f=fixture(t);
 for(const endian of [true,false])for(let v=1;v<=8;v++){
  const data=tagged(v,endian),dims=f.ctx.imageDimensions(data),expected=v>=5?[12,24]:[24,12];
  assert.deepEqual([dims.width,dims.height],expected);
  if(v>=5){const m=f.accepted(f.upload(data,"Orientation "+v));assert.deepEqual([m.width,m.height],expected);assert.deepEqual(fs.readFileSync(f.full(m)),data);f.refresh();const saved=f.custom().find(x=>x.url===m.url);assert.deepEqual([saved.width,saved.height],expected);const g=MapGrid.createGrid(saved.width,saved.height,30,{squareSizePx:6,offsetXPx:0,offsetYPx:0});assert.equal(g.lastCol,1);assert.equal(g.lastRow,3);}
 }
 const malformed=exif(6);malformed.writeUInt32LE(0xffffffff,14);const dims=f.ctx.imageDimensions(Buffer.concat([jpeg.subarray(0,2),malformed,jpeg.subarray(2)]));assert.deepEqual([dims.width,dims.height],[24,12]);
 const sos=jpeg.indexOf(Buffer.from([255,218])),padding=Buffer.alloc(65537);padding[0]=255;padding[1]=226;padding.writeUInt16BE(65535,2);
 const late=Buffer.concat([jpeg.subarray(0,sos),padding,exif(6),jpeg.subarray(sos)]),m=f.accepted(f.upload(late,"Late EXIF"));f.refresh();const saved=f.custom().find(x=>x.url===m.url);assert.deepEqual([saved.width,saved.height],[12,24]);
});
test("quota, partial write and atomic publication failures do not publish an upload",t=>{
 const f=fixture(t);
 f.inject("readdirSync",(p,o)=>p===f.MAP_UPLOADS&&o?.withFileTypes);assert.equal(f.upload().status,500);assert.equal(f.custom().length,0);
 const m=f.accepted(f.upload());const before=fs.readdirSync(f.MAP_UPLOADS),count=f.catalogs.length;
 f.inject("statSync",p=>p===f.full(m));assert.equal(f.upload().status,500);
 f.inject("writeFileSync",p=>path.basename(p)==="image.tmp",(p,b)=>{fs.writeFileSync(p,b.subarray(0,12));fail();});assert.equal(f.upload().status,500);
 f.inject("renameSync",p=>path.basename(p)==="image.tmp");assert.equal(f.upload().status,500);
 assert.deepEqual(fs.readdirSync(f.MAP_UPLOADS),before);assert.equal(f.custom().length,1);assert.equal(f.catalogs.length,count);
 assert.ok(!fs.readdirSync(f.DATA).some(n=>n.startsWith(".map-upload-")));assert.deepEqual(fs.readFileSync(f.full(m)),png);
 const next=f.accepted(f.upload(png,"Another map"));assert.ok(f.custom().some(x=>x.url===next.url));
});
test("committed upload remains a success if catalog broadcasting fails",t=>{
 const f=fixture(t);f.inject("readdirSync",(p,o)=>p===f.MAP_UPLOADS&&!o);
 const m=f.accepted(f.upload());assert.deepEqual(fs.readFileSync(f.full(m)),png);assert.ok(f.custom().some(x=>x.url===m.url));assert.ok(f.errors.some(e=>e[0]==="Map catalog broadcast failed"));
});
test("failed state save preserves original map and failed retirement broadcasts saved relocation",t=>{
 const f=fixture(t),m=f.accepted(f.upload());f.ctx.state.map=m.url;f.ctx.state.grid[m.url]=20;f.ctx.save(true);
 const before=copy(f.ctx.state),oldCatalog=f.ctx.catalog(),n=f.states.length,c=f.catalogs.length;
 f.inject("writeFileSync",p=>p===f.stateFile);assert.equal(f.manage("delete",m.url).status,400);assert.deepEqual(copy(f.ctx.state),before);assert.deepEqual(JSON.parse(fs.readFileSync(f.stateFile)),before);assert.ok(fs.existsSync(f.full(m)));assert.equal(f.states.length,n);assert.equal(f.catalogs.length,c);
 f.inject("renameSync",p=>p===f.full(m));assert.equal(f.manage("delete",m.url).status,500);
 assert.equal(JSON.parse(fs.readFileSync(f.stateFile)).map,f.start);assert.equal(f.ctx.state.map,f.start);assert.equal(f.states.at(-1).map,f.start);assert.ok(f.catalogs.at(-1).maps.some(x=>x.url===m.url));assert.notEqual(f.ctx.catalog(),oldCatalog);assert.deepEqual(fs.readFileSync(f.full(m)),png);
 assert.equal(f.manage("delete",m.url).status,204);assert.ok(!fs.existsSync(f.full(m)));assert.equal(f.custom().length,0);assert.ok(!fs.readdirSync(f.DATA).some(n=>n.startsWith(".map-delete-")));
});
test("cleanup failure after retirement leaves no public image or catalog entry",t=>{
 const f=fixture(t),m=f.accepted(f.upload());f.ctx.state.map=m.url;
 f.inject("rmSync",p=>path.basename(p).startsWith(".map-delete-"));assert.equal(f.manage("delete",m.url).status,204);
 assert.equal(JSON.parse(fs.readFileSync(f.stateFile)).map,f.start);assert.ok(!fs.existsSync(f.full(m)));assert.equal(f.custom().length,0);assert.ok(!f.catalogs.at(-1).maps.some(x=>x.url===m.url));
 const retired=fs.readdirSync(f.DATA).find(n=>n.startsWith(".map-delete-"));assert.ok(retired);assert.deepEqual(fs.readFileSync(path.join(f.DATA,retired,"image")),png);assert.ok(f.errors.some(e=>e[0]==="Private map staging cleanup failed"));
});
