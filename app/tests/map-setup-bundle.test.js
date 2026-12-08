"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const B=require("../engine/map-setup-bundle"),M=require("../engine/map-configuration");
const url=n=>"/map-uploads/"+n+".png";
const p=(x,y)=>({x,y});
const entry=(map=url("a"),extra={})=>({map,configuration:{version:1,map,vision:{ambient:"dark",walls:[],doors:[{a:p(.3,.3),b:p(.3,.4),state:"closed",locked:true,secret:true}],windows:[],lights:[]},doorIds:["door-1"],lightIds:[],grid:{squareSizePx:31.25,offsetXPx:2.5,offsetYPx:.125},...extra}});
const raw=entries=>JSON.stringify({format:B.FORMAT,version:1,entries});
const refused=text=>{const r=B.unpack(text);assert.deepEqual(r.entries,[]);assert.equal(r.problems.length,1);return r;};
test("round trip preserves full envelope including locked secret door and calibration",()=>{
 const a=entry(),b=entry(url("b")),text=B.pack([b,a]),result=B.unpack(text);
 assert.deepEqual(result,{entries:[a,b],problems:[]});
 for(const e of result.entries)assert.deepEqual(M.validateEnvelope(e.configuration,e.map),e.configuration);
 assert.equal(B.pack(result.entries),text);
 assert.deepEqual(B.unpack(B.pack([])),{entries:[],problems:[]});
});
test("packing is byte identical independent of entry and object field order",()=>{
 const a=entry(url("A")),b=entry(url("z")),c=entry(url("a"));
 const reversed={configuration:Object.fromEntries(Object.entries(a.configuration).reverse()),map:a.map};
 assert.equal(B.pack([c,b,a]),B.pack([b,reversed,c]));
 assert.deepEqual(B.unpack(B.pack([c,b,a])).entries.map(e=>e.map),[a.map,c.map,b.map]);
});
test("unknown format version malformed JSON and non-bundle inputs refused whole",()=>{
 for(const text of [null,undefined,{},123,"","{","null","[]","{}",
   JSON.stringify({format:"other",version:1,entries:[entry()]}),
   JSON.stringify({format:B.FORMAT,version:2,entries:[entry()]}),
   JSON.stringify({format:B.FORMAT,version:"1",entries:[]}),
   JSON.stringify({format:B.FORMAT,version:1,entries:{}}),
   JSON.stringify({format:B.FORMAT,version:1,entries:[],extra:1})])refused(text);
});
test("bad entries are named and omitted without losing good entries",()=>{
 const a=entry(),bad=entry(url("bad"),{doorIds:[]}),mismatch=entry(url("wrong"),{map:url("different")});
 const b=entry(url("b"));
 const r=B.unpack(raw([a,bad,null,mismatch,b]));
 assert.deepEqual(r.entries,[a,b]);assert.equal(r.problems.length,3);
 assert.ok(r.problems[0].includes(url("bad")));assert.ok(r.problems[1].includes("Entry 3"));
 assert.ok(r.problems[2].includes(url("wrong")));
});
test("duplicate URLs keep the first occurrence and report every later one",()=>{
 const a=entry(),b=entry(url("b")),changed=entry(a.map,{grid:{squareSizePx:25,offsetXPx:0,offsetYPx:0}});
 const r=B.unpack(raw([a,b,changed,a]));
 assert.deepEqual(r.entries,[a,b]);assert.equal(r.problems.length,2);
 assert.ok(r.problems.every(x=>x.includes(a.map)));
 const invalid=entry(a.map,{doorIds:[]}),second=B.unpack(raw([invalid,a]));
 assert.deepEqual(second.entries,[]);assert.equal(second.problems.length,2);
 assert.throws(()=>B.pack([a,a]),/Duplicate/);
});
test("extra fields are refused at bundle entry and envelope levels",()=>{
 const a=entry(),bad=[{...a,extra:1},entry(url("b"),{extra:1}),
   entry(url("c"),{vision:{...a.configuration.vision,extra:true}})];
 for(const e of bad){assert.throws(()=>B.pack([e]));const r=B.unpack(raw([e]));assert.equal(r.problems.length,1);assert.deepEqual(r.entries,[]);}
 refused(JSON.stringify({format:B.FORMAT,version:1,entries:[a],extra:true}));
});
test("prototype keys are rejected as map URLs and extra object fields",()=>{
 const a=entry();
 for(const name of ["__proto__","constructor","prototype"]){
   assert.throws(()=>B.pack([entry(name)]));
   const r=B.unpack(raw([entry(name),a]));assert.deepEqual(r.entries,[a]);assert.equal(r.problems.length,1);
 }
 const hostile=raw([a]).replace('"configuration":','"__proto__":{"polluted":true},"configuration":');
 assert.deepEqual(B.unpack(hostile).entries,[]);assert.equal({}.polluted,undefined);
 const envelope=raw([a]).replace('"vision":','"constructor":{},"vision":');
 assert.deepEqual(B.unpack(envelope).entries,[]);
});
test("200 entries accepted and 201 refused whole",()=>{
 const list=Array.from({length:200},(_,i)=>entry(url(i)));
 assert.equal(B.unpack(B.pack(list)).entries.length,200);
 const tooMany=[...list,entry(url("extra"))];
 assert.throws(()=>B.pack(tooMany),/200/);refused(raw(tooMany));
});
test("5 MB UTF-8 limit applies before parsing and includes multibyte text",()=>{
 const empty=raw([]),size=B.MAX_BYTES;
 const exact=empty+" ".repeat(size-empty.length);
 assert.deepEqual(B.unpack(exact),{entries:[],problems:[]});
 assert.ok(refused(exact+" ").problems[0].includes("5 MB"));
 assert.ok(refused("é".repeat(size/2+1)).problems[0].includes("5 MB"));
 assert.ok(refused("😀".repeat(size/4+1)).problems[0].includes("5 MB"));
});
test("pack refuses output over 5 MB instead of producing an unreadable file",()=>{
 // Many valid long walls/coordinates, distinct URLs. Windows do not add
 // sight complexity, and the validator allows 500 segments per room.
 const windows=Array.from({length:500},(_,i)=>({a:p(i/503,.123456789012345),b:p((i+1)/503,.987654321098765)}));
 const list=Array.from({length:200},(_,i)=>entry(url(i),{vision:{ambient:"bright",walls:[],doors:[],windows,lights:[]},doorIds:[]}));
 assert.throws(()=>B.pack(list),/5 MB/);
});
test("plan partitions by exact known URL and does not mutate frozen input",()=>{
 const a=entry(),b=entry(url("b")),c=entry(url("c"));
 const freeze=o=>{if(o&&typeof o==="object"){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
 const list=freeze([c,a,b]),known=freeze([a.map,c.map,"/map-uploads/B.png"]),before=JSON.stringify({list,known});
 const result=B.plan(list,known);
 assert.deepEqual(result,{applicable:[c,a],missing:[b]});
 assert.deepEqual(B.plan(list,new Set(known)),result);
 result.applicable[0].configuration.grid.offsetXPx=0;
 B.pack(list);assert.equal(JSON.stringify({list,known}),before);
 assert.deepEqual(B.plan([],[]),{applicable:[],missing:[]});
});
test("pack and plan reject malformed caller inputs",()=>{
 for(const list of [null,{},[null],new Array(1),[entry(url("a"),{version:2})]]){
   assert.throws(()=>B.pack(list));assert.throws(()=>B.plan(list,[]));
 }
 assert.throws(()=>B.plan([entry()],null));
});
