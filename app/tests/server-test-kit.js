"use strict";
const {spawn}=require("node:child_process");
const fs=require("node:fs"),http=require("node:http"),path=require("node:path");
// START_MS: a server reads its campaign pack when it starts; with the whole suite copying packs beside it the disk can be slow
// for a while, so a start is given a minute (a quick one takes a few seconds). The time it took is in the error if it fails.
const REQUEST_MS=20000, START_MS=60000, STOP_MS=2000, KILLED_MS=20000, LIFE_MS=180000;
// A killed server is gone only when the system has finished its last disk access: on a busy runner that took more than STOP_MS.
// Starting a game copies its whole campaign pack into the game's folder (about 180 MB for Winter Wonderland): a couple of
// seconds on an idle disk, more than REQUEST_MS when the whole suite runs beside it. Such a request passes timeoutMs.
const START_GAME_MS=120000;
function fetchTimed(url,{timeoutMs=REQUEST_MS,...options}={}){
  return fetch(url,{...options,signal:options.signal?AbortSignal.any([options.signal,AbortSignal.timeout(timeoutMs)]):AbortSignal.timeout(timeoutMs)});
}
// A start that moves the games into the database or back (GAME_STORAGE) first copies the whole installation: 122 MB in one
// test, which a slow Windows disk did not finish within START_MS. It is given longer; every other start is not.
const START_MOVING_MS=150000;
// env: more environment for the server process (seeded-dice.js diceEnv, for one).
// lifeMs: the most a server may live (LIFE_MS unless a long scenario asks for more).
function server(t,{root,data,content,books=path.join(root,"books"),env={},lifeMs=LIFE_MS}){
  const s={streams:[],child:null,output:""};
  const startMs=env.GAME_STORAGE?START_MOVING_MS:START_MS;
  let lifetime,expired=false;
  function waitExit(child,ms){
    if(child.exitCode!==null||child.signalCode!==null||!child.pid)return Promise.resolve(true);
    return new Promise(resolve=>{
      const finish=ok=>{clearTimeout(timer);child.removeListener("exit",exited);resolve(ok);};
      const exited=()=>finish(true),timer=setTimeout(()=>finish(false),ms);
      child.once("exit",exited);
    });
  }
  s.stop=async()=>{
    clearTimeout(lifetime);
    if(s.base)forgetDM(s.base); // a later server may be given the same port: it must not be sent this server's DM connection
    for(const req of s.streams.splice(0))req.destroy();
    const child=s.child;
    if(!child)return;
    if(child.exitCode===null&&child.signalCode===null&&child.pid){
      child.kill("SIGTERM");
      if(!await waitExit(child,STOP_MS)){
        child.kill("SIGKILL");
        if(!await waitExit(child,KILLED_MS)){
          child.stdout?.destroy();child.stderr?.destroy();child.unref();
          throw Error("Test server did not exit after forced termination.");
        }
      }
    }
    child.stdout?.destroy();child.stderr?.destroy();
  };
  t.after(async()=>{
    try{await s.stop();}finally{fs.rmSync(root,{recursive:true,force:true,maxRetries:10,retryDelay:100});}
    if(expired)throw Error("Test server exceeded its lifetime of "+Math.round(lifeMs/1000)+" s.");
  });
  s.start=async()=>{
    const child=s.child=spawn(process.execPath,[path.join(__dirname,"../server.js")],{
      env:{...process.env,...env,PORT:"0",DATA_DIR:data,CONTENT_DIR:content,BOOKS_DIR:books},stdio:["ignore","pipe","pipe"]});
    s.output="";
    lifetime=setTimeout(()=>{
      expired=true;
      for(const req of s.streams.splice(0))req.destroy();
      child.kill("SIGKILL");
    },lifeMs);
    try{
      await new Promise((resolve,reject)=>{
        const began=Date.now(),timer=setTimeout(()=>reject(Error("Test server startup timed out after "+Math.round((Date.now()-began)/1000)+" s: "+s.output)),startMs);
        const append=b=>{s.output=(s.output+b).slice(-16000);};
        child.stderr.on("data",append);
        child.stdout.on("data",b=>{append(b);const m=s.output.match(/ on :(\d+) \(content /);if(m){clearTimeout(timer);s.base="http://127.0.0.1:"+m[1];resolve();}});
        child.on("error",e=>{clearTimeout(timer);reject(e);});
        child.once("exit",()=>{clearTimeout(timer);reject(Error("Test server exited: "+s.output));});
      });
    }catch(e){await s.stop();throw e;}
  };
  // Bound the first SSE message, not the lifetime of an established screen. A server that has just started reads its pack
  // before it says hello, so it is given as long as a start.
  s.connect=(url,onResponse)=>new Promise((resolve,reject)=>{
    let settled=false;
    const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);if(error){req.destroy();reject(error);}else resolve(value);};
    const req=http.get(url,res=>{
      res.on("error",e=>finish(e));
      res.on("end",()=>finish(Error("Test event stream ended before hello.")));
      res.on("close",()=>finish(Error("Test event stream closed before hello.")));
      try{onResponse(res,value=>finish(null,value),req);}catch(e){finish(e);}
    });
    const timer=setTimeout(()=>finish(Error("Test event stream handshake timed out.")),START_MS);
    req.on("error",e=>finish(e));s.streams.push(req);
  });
  s.close=req=>{s.streams=s.streams.filter(r=>r!==req);req.destroy();return Promise.resolve();};
  return s;
}
// The server takes who sent an action, and whether it is the DM, from the sender's event-stream connection (x-connection), as
// the page sends it. dmConnection opens a DM screen on the server at base, once per address and name, and gives its
// connection id; it stays open until that server stops. actionHeaders is what a test's action helper adds for a role.
const dmScreens=new Map(),dmRequests=new Map();
function forgetDM(base){for(const key of [...dmScreens.keys()])if(key.startsWith(base+"\n"))dmScreens.delete(key);}
// the DM screen these helpers opened on the server at base is closed: for a test of a table with no DM's screen at all
function closeDM(base){for(const [key,req] of [...dmRequests])if(key.startsWith(base+"\n")){dmRequests.delete(key);dmScreens.delete(key);req.destroy();}}
function dmConnection(base,name="Test DM"){
  const key=base+"\n"+name;
  if(dmScreens.has(key))return dmScreens.get(key);
  // a screen that closes forgets only itself: by then a new server on the same address may have a screen of its own here
  const drop=()=>{if(dmScreens.get(key)===screen)dmScreens.delete(key);};
  const screen=new Promise((resolve,reject)=>{
    const req=http.get(base+"/api/events?role=dm&name="+encodeURIComponent(name),res=>{
      let rest="";res.setEncoding("utf8");
      res.on("data",chunk=>{
        rest+=chunk;
        for(let i;(i=rest.indexOf("\n\n"))>=0;rest=rest.slice(i+2)){
          const line=rest.slice(0,i);if(!line.startsWith("data: "))continue;
          const m=JSON.parse(line.slice(6));if(m.type==="hello")resolve(m.you.connection);
        }
      });
      res.on("error",()=>{});
      res.on("close",()=>{drop();reject(Error("The test DM screen closed before its hello."));});
    });
    dmRequests.set(key,req);
    req.on("socket",s=>s.unref());
    req.on("error",e=>{drop();reject(e);});
  });
  dmScreens.set(key,screen);
  return screen;
}
async function actionHeaders(base,role,name="Test DM"){
  return role==="dm"?{"x-connection":await dmConnection(base,name)}:{};
}
// The sentence of an action's own refusal (400 {"error":{"code":"ACTION_REFUSED","message"}}, plain text before Phase 7); any
// other body as it is. For tests about what a refusal says; tests/api-contract.test.js checks the shape itself.
function said(text){try{const e=JSON.parse(text).error;if(e&&e.code==="ACTION_REFUSED"&&typeof e.message==="string")return e.message;}catch{}return text;}
module.exports={server,fetchTimed,dmConnection,forgetDM,closeDM,actionHeaders,START_GAME_MS,said};
