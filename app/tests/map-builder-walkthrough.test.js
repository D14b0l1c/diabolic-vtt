// Bold text in the two walkthroughs names a real control or heading, not a status example.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const read=p=>fs.readFileSync(path.join(__dirname,"../..",p),"utf8");
test("first-room and real-lair walkthrough control names match the editor",()=>{
 const html=read("app/client/index.html"),js=read("app/client/map-editor.js");
 const norm=x=>x.replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
 const labels=new Set();
 for(const tag of ["button","option","summary","h1","h2","h3","h4","h5","h6","b","span","small","label"]){
  for(const m of html.matchAll(new RegExp("<"+tag+"\\b[^>]*>([\\s\\S]*?)</"+tag+">","g"))){
   labels.add(norm(m[1]));labels.add(norm(m[1].split(/<(?:select|textarea)\b/)[0]));
  }
 }
 for(const m of html.matchAll(/<div class="gridnudge"[^>]*>([^<]+)/g))labels.add(norm(m[1]));
 // The selected-door button changes its text in the panel model.
 for(const m of js.matchAll(/label:r\.item\.state==="open"\?"([^"]+)":"([^"]+)"/g)){labels.add(m[1]);labels.add(m[2]);}
 // The steps of Bring in a map are written by its own module.
 for(const m of read("app/client/map-import.js").matchAll(/<button\b[^>]*>([^<$]+)<\/button>/g))labels.add(norm(m[1]));
 for(const file of ["docs/map-builder-first-room.md","docs/map-builder-real-lairs.md"]){
  const names=[...read(file).matchAll(/\*\*([^*]+)\*\*/g)].map(m=>m[1]);
  assert.ok(names.length>20,file+" contains control names");
  assert.deepEqual([...new Set(names.filter(name=>!labels.has(name)))],[],file+" has stale control names");
 }
});
