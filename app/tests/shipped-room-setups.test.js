"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const Configuration=require("../engine/map-configuration"),Status=require("../engine/map-setup-status"),Lint=require("../engine/map-setup-lint");
const campaigns=path.resolve(__dirname,"../../campaigns");
const source=fs.readFileSync(path.join(__dirname,"../server.js"),"utf8");
// Use the server's image reader without starting a game or writing state.
const start=source.indexOf("function imageDimensions("),end=source.indexOf("function placementGrid(",start);
assert.ok(start>=0&&end>start,"server image and grid readers");
const {mapDimensions,knownGridDimensions}=new Function("fs",source.slice(start,end)+"\nreturn {mapDimensions,knownGridDimensions};")(fs);
function entries(dir){
  try{return fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name));}
  catch(e){if(e.code==="ENOENT")return [];throw e;}
}
const packs=fs.readdirSync(campaigns,{withFileTypes:true}).filter(e=>e.isDirectory()).sort((a,b)=>a.name.localeCompare(b.name));
test("shipped room setups",async t=>{
  for(const pack of packs){
    await t.test(pack.name,async p=>{
      const root=path.join(campaigns,pack.name),dir=path.join(root,"content","map-configs");
      const setups=entries(dir).filter(e=>/\.json$/i.test(e.name));
      p.diagnostic("Room setups checked: "+setups.length);
      // Match the server's catalog convention, including the exact encoded URL.
      const maps=new Map(entries(path.join(root,"Lairs","images"))
        .filter(e=>e.isFile()&&/\.(png|jpe?g|webp|gif)$/i.test(e.name)&&/ map\./i.test(e.name))
        .map(e=>["/content/"+encodeURI("Lairs/images/"+e.name),e.name]));
      for(const entry of setups){
        await p.test(entry.name,()=>{
          const file=path.join(dir,entry.name),raw=fs.readFileSync(file);
          assert.ok(raw.length<=Configuration.MAX_BYTES,"stored setup exceeds server size limit");
          const input=JSON.parse(raw.toString("utf8"));
          const configuration=Configuration.validateEnvelope(input);
          const map=configuration.map;
          assert.ok(maps.has(map),"setup must name a map in this pack: "+map);
          assert.equal(entry.name,Configuration.campaignFilename(map),"setup filename must match the server lookup");
          for(const value of [input,configuration]){
            assert.ok(Buffer.byteLength(JSON.stringify(value,null,2))<=Configuration.MAX_BYTES,"pretty-printed setup exceeds server size limit");
          }
          const loaded=Configuration.resolveConfiguration(map,()=>null,()=>raw.toString("utf8"));
          assert.deepEqual(loaded.warnings,[]);
          assert.equal(loaded.source,"campaign");
          assert.deepEqual(loaded.configuration,configuration);
          const image=maps.get(map),name=image.replace(/ map\.\w+$/i,"");
          const dimensions=mapDimensions(path.join(root,"Lairs","images",image));
          let note="";
          try{note=fs.readFileSync(path.join(root,"Lairs",name+".md"),"utf8");}
          catch(e){if(e.code!=="ENOENT")throw e;}
          const match=note.match(/^[ \t]*Size:[ \t]*(\d{1,3})[ \t]*[x×][ \t]*\d{1,3}\b/im)||note.match(/(\d{1,3})\s*[x×]\s*\d{1,3}\s+map/i);
          const grid=knownGridDimensions(dimensions)?{...dimensions,...(match?{squaresAcross:Number(match[1])}:{})}:undefined;
          const result=Status.status({map,config:configuration,grid});
          assert.equal(result.map,map);
          assert.ok(result.steps.some(s=>s.key==="ambient"&&s.done===true),"status must read the saved envelope");
          for(const step of result.steps){
            assert.ok(Number.isInteger(step.count)&&step.count>=0,step.key+": "+step.note);
            assert.notEqual(step.note,"Not set up yet",step.key);
          }
          // The current setup linter has only certain findings, no severity
          // levels; every finding is therefore a release-blocking finding.
          const findings=Lint.lint({configuration,grid});
          assert.deepEqual(findings,[],"shipped setup has findings: "+findings.map(f=>f.code+": "+f.message).join("; "));
        });
      }
    });
  }
});
