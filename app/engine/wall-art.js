"use strict";
// The painted walls of a room. Walls are traced at the inner foot of the drawn walls, so sight stops there and the wall art
// behind them (faces, windows, pillars, out to the picture's edge) would stay black for ever. This works out, from the
// vision setup alone, which parts of the picture are that art and which place in the room each part belongs to: who sees the
// foot of a wall sees the art behind it, and remembers it like floor. It changes what is drawn dark, nothing else: tokens,
// sight, exploration records and movement are worked out as before.
//
// The picture is cut into half squares. Walls, windows and doors (open or not) part it into areas. An area with a door that
// does not reach the picture's edge is a room of its own and is never art. A half square is art of a wall when a straight
// line from it to that wall crosses no other wall, window or door, and the other side of the wall is a different area: so a
// shadow inside one area (behind an open-ended wall) stays dark. What lies straight behind a door is never art.
//
// The outer walls of a room step in and out around pillars and buttresses, and each step throws a thin black wedge along the
// wall for a hero who stands beside it. So the strip of floor along an outer wall is drawn like the wall itself: a half square
// there is shown when the floor within two squares of it, with no wall between, is seen.
const Vision=require("./vision");
const Exploration=require("./exploration");

const DEPTH=10;     // the deepest painted wall, in squares
const ANCHORS=24;   // the most places of a wall's foot kept for one half square, nearest first
const DOOR_ART=.75; // how far behind a door its own painted leaf and frame reach, in squares
const SOLID=30;     // an enclosed area under this many squares, with no door, is a thing and not a room
const RIM=2;        // how wide the strip of floor along an outer wall is whose small shadows are filled, in squares
const RIM_SEEN=3;   // how many of the squares around must be seen for that: a hairline of sight between two walls fills nothing

// depth: how far the painted walls of this map reach behind the traced ones, when its setup says so (wallArt)
function build(config,grid,depth=DEPTH){
  const g=Vision.validateGrid(grid),square=g.squareSizePx??g.width/g.squaresAcross;
  const ox=g.offsetXPx??0,oy=g.offsetYPx??0;
  const sub=Math.max(g.width,g.height)/square>125?1:2,size=square/sub;
  // cells cover the whole picture, so the strips outside the first and last whole square are in them too
  const x0=ox?ox-square:0,y0=oy?oy-square:0;
  const cols=Math.ceil((g.width-x0)/size-1e-9),rows=Math.ceil((g.height-y0)/size-1e-9);
  const seg=(s,kind)=>({ax:s.a.x*g.width,ay:s.a.y*g.height,bx:s.b.x*g.width,by:s.b.y*g.height,kind});
  const barriers=[
    ...config.walls.filter(w=>w.blocksSight!==false).map(w=>seg(w,w.blocks?"oneWay":"wall")),
    ...config.windows.map(w=>seg(w,"window")),
    ...config.doors.map(d=>seg(d,"door"))
  ];
  // a gap under a square is a slip in the tracing, not a way through: it is closed for telling the areas apart
  const seals=[];
  for(const s of barriers)for(const [x,y] of [[s.ax,s.ay],[s.bx,s.by]]){
    let best=Infinity,to;
    for(const t of barriers){
      if(t===s)continue;
      const dx=t.bx-t.ax,dy=t.by-t.ay,u=Math.max(0,Math.min(1,((x-t.ax)*dx+(y-t.ay)*dy)/(dx*dx+dy*dy)));
      const qx=t.ax+u*dx,qy=t.ay+u*dy,d=Math.hypot(x-qx,y-qy);
      if(d<best){best=d;to=[qx,qy];}
    }
    if(best>.5&&best<square*.9)seals.push({ax:x,ay:y,bx:to[0],by:to[1],kind:"seal"});
  }
  barriers.push(...seals);
  const crosses=(px,py,qx,qy,s)=>{
    const d=(qx-px)*(s.by-s.ay)-(qy-py)*(s.bx-s.ax);
    if(Math.abs(d)<1e-12)return false;
    const t=((s.ax-px)*(s.by-s.ay)-(s.ay-py)*(s.bx-s.ax))/d,u=((s.ax-px)*(qy-py)-(s.ay-py)*(qx-px))/d;
    return t>1e-9&&t<1-1e-9&&u>=-1e-6&&u<=1+1e-6;
  };
  // barriers by the squares they pass near, so that a short line is only tested against its neighbours
  const BIN=square*4,bins=new Map();
  barriers.forEach((s,i)=>{
    for(let x=Math.floor((Math.min(s.ax,s.bx)-1)/BIN);x<=Math.floor((Math.max(s.ax,s.bx)+1)/BIN);x++)
      for(let y=Math.floor((Math.min(s.ay,s.by)-1)/BIN);y<=Math.floor((Math.max(s.ay,s.by)+1)/BIN);y++){
        const k=x+","+y;if(!bins.has(k))bins.set(k,[]);bins.get(k).push(i);
      }
  });
  const blocked=(px,py,qx,qy,skip)=>{
    for(let x=Math.floor(Math.min(px,qx)/BIN);x<=Math.floor(Math.max(px,qx)/BIN);x++)
      for(let y=Math.floor(Math.min(py,qy)/BIN);y<=Math.floor(Math.max(py,qy)/BIN);y++)
        for(const i of bins.get(x+","+y)||[])if(i!==skip&&crosses(px,py,qx,qy,barriers[i]))return true;
    return false;
  };
  const inPicture=(x,y)=>x>=0&&y>=0&&x<=g.width&&y<=g.height;
  // a hair off the middle: walls are often traced exactly along the middles, and a point on a wall is on neither side of it
  const cx=c=>Math.min(g.width,Math.max(0,x0+(c+.5113)*size)),cy=r=>Math.min(g.height,Math.max(0,y0+(r+.5171)*size));

  // the areas: cells joined where nothing stands between their middles
  const area=new Int32Array(cols*rows).fill(-1),areas=[];
  for(let start=0;start<cols*rows;start++){
    if(area[start]>=0)continue;
    const id=areas.length,a={edge:false,door:false,cells:0};areas.push(a);
    const todo=[start];area[start]=id;
    while(todo.length){
      const i=todo.pop(),c=i%cols,r=(i-c)/cols,px=cx(c),py=cy(r);
      a.cells++;
      if(c===0||r===0||c===cols-1||r===rows-1)a.edge=true;
      for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const nc=c+dc,nr=r+dr,n=nr*cols+nc;
        if(nc<0||nr<0||nc>=cols||nr>=rows||area[n]>=0||blocked(px,py,cx(nc),cy(nr)))continue;
        area[n]=id;todo.push(n);
      }
    }
  }
  // the area of any point: that of a cell next to it with nothing between them
  function areaAt(x,y){
    const c=Math.min(cols-1,Math.max(0,Math.floor((x-x0)/size))),r=Math.min(rows-1,Math.max(0,Math.floor((y-y0)/size)));
    for(const [dc,dr] of [[0,0],[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]){
      const nc=c+dc,nr=r+dr;
      if(nc<0||nr<0||nc>=cols||nr>=rows)continue;
      if(!blocked(x,y,cx(nc),cy(nr)))return area[nr*cols+nc];
    }
    return -1;
  }
  const delta=square*.12;
  for(const d of barriers.filter(s=>s.kind==="door")){
    const dx=d.bx-d.ax,dy=d.by-d.ay,len=Math.hypot(dx,dy);
    for(const t of [.25,.5,.75])for(const side of [-1,1]){
      const x=d.ax+dx*t-dy/len*delta*side,y=d.ay+dy*t+dx/len*delta*side;
      const id=inPicture(x,y)?areaAt(x,y):-1;
      if(id>=0)areas[id].door=true;
    }
  }
  const room=id=>areas[id].door&&!areas[id].edge;

  // Of two areas that both reach the picture's edge (a floor open to the edge, and what lies around it) only the smaller can
  // be art of the larger, never the other way round: floor is not shown because something outside it is seen.
  // Nobody stands in a small area with no door and no way off the picture (a shelf, a pillar), so nothing is art of being
  // seen there.
  const stands=id=>areas[id].edge||areas[id].door||areas[id].cells>=SOLID*sub*sub;
  const behind=(cell,from)=>cell!==from&&stands(from)&&!(areas[cell].edge&&areas[from].edge&&areas[cell].cells>=areas[from].cells);
  // the whole square by which a point of an area is remembered: exploration looks at the middle of a square, so it is the
  // square of the point, or the next one on, whose middle lies in the same area
  function squareOf(x,y,id,nx,ny){
    for(const step of [0,.5,1]){
      const col=Math.floor((x+nx*square*step-ox)/square),row=Math.floor((y+ny*square*step-oy)/square);
      const mx=ox+(col+.5113)*square,my=oy+(row+.5171)*square;
      if(inPicture(mx,my)&&areaAt(mx,my)===id&&!blocked(x,y,mx,my,-1))return {col,row};
    }
    return {col:-1,row:-1};
  }
  // places along the foot of each wall and window, about half a square apart
  const feet=[];
  barriers.forEach((s,i)=>{
    if(s.kind!=="wall"&&s.kind!=="window")return;
    const dx=s.bx-s.ax,dy=s.by-s.ay,len=Math.hypot(dx,dy),n=Math.max(1,Math.ceil(len/(square*.5)));
    for(let k=0;k<n;k++){
      const t=(k+.5)/n;
      feet.push({x:s.ax+dx*t,y:s.ay+dy*t,nx:-dy/len,ny:dx/len,wall:i,sides:[undefined,undefined]});
    }
  });
  // the place in the room a viewer must see, on one side of a foot: { point, area, square } or null
  const places=[];
  function place(foot,side){
    const k=side>0?1:0;
    if(foot.sides[k]===undefined){
      const x=foot.x+foot.nx*delta*side,y=foot.y+foot.ny*delta*side;
      const id=inPicture(x,y)?areaAt(x,y):-1;
      if(id<0)foot.sides[k]=null;
      else{
        foot.sides[k]=places.length;
        places.push({point:{x:x/g.width,y:y/g.height},area:id,...squareOf(x,y,id,foot.nx*side,foot.ny*side)});
      }
    }
    return foot.sides[k];
  }
  function behindDoor(x,y){
    return barriers.some(d=>{
      if(d.kind!=="door")return false;
      const dx=d.bx-d.ax,dy=d.by-d.ay,len=Math.hypot(dx,dy),t=((x-d.ax)*dx+(y-d.ay)*dy)/(len*len);
      if(t<=0||t>=1)return false;
      const qx=d.ax+dx*t,qy=d.ay+dy*t,far=Math.hypot(x-qx,y-qy);
      return far>square*DOOR_ART&&far<=square*DEPTH&&!blocked(x,y,qx,qy,barriers.indexOf(d));
    });
  }
  // the art cells: each with the places that show it
  const cells=[];
  const spots=[[0,0],[-.45,-.45],[.45,-.45],[-.45,.45],[.45,.45]];
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
    const mx=x0+(c+.5113)*size,my=y0+(r+.5171)*size;
    if(mx-size/2>=g.width-1e-9||my-size/2>=g.height-1e-9||mx+size/2<=1e-9||my+size/2<=1e-9)continue;
    // a cell a wall runs through is looked at in its corners too, so that no black sliver is left behind the wall
    const found=new Set();
    let inRoom=false,tried=new Set();
    for(const [sx,sy] of spots){
      const x=Math.min(g.width,Math.max(0,mx+sx*size)),y=Math.min(g.height,Math.max(0,my+sy*size));
      const id=areaAt(x,y);
      if(id<0||tried.has(id))continue;
      tried.add(id);
      if(room(id)){inRoom=true;break;}
      if(behindDoor(x,y))continue;
      const near=[];
      for(let f=0;f<feet.length;f++){const d=(feet[f].x-x)**2+(feet[f].y-y)**2;if(d<=(square*depth)**2)near.push([d,f]);}
      near.sort((a,b)=>a[0]-b[0]);
      let kept=0;
      for(const [,f] of near){
        const foot=feet[f],across=(x-foot.x)*foot.nx+(y-foot.y)*foot.ny;
        if(Math.abs(across)<size*.05)continue;
        const p=place(foot,across>0?-1:1);
        if(p===null||!behind(id,places[p].area)||blocked(x,y,foot.x,foot.y,foot.wall))continue;
        found.add(p);
        if(++kept>=ANCHORS)break;
      }
    }
    if(!inRoom&&found.size)cells.push({c,r,places:[...found],need:1});
  }
  // the strip of floor along the outer walls
  // (not in a dark room: there the strip would reach past the light that is carried)
  const taken=new Set(cells.map(v=>v.r*cols+v.c)),squares=new Map();
  const outside=id=>id>=0&&areas[id].edge&&!room(id);
  const outer=feet.flatMap(foot=>[1,-1].flatMap(side=>{
    const here=place(foot,side),there=place(foot,-side);
    if(here===null||there===null)return [];
    const a=places[here].area,b=places[there].area;
    return behind(b,a)&&outside(b)?[{foot,side,area:a}]:[];
  }));
  function squarePlace(col,row){
    const k=col+","+row;
    if(!squares.has(k)){
      const x=ox+(col+.5)*square,y=oy+(row+.5)*square,id=inPicture(x,y)?areaAt(x,y):-1;
      if(id<0)squares.set(k,null);
      else{squares.set(k,places.length);places.push({point:{x:x/g.width,y:y/g.height},area:id,col,row});}
    }
    return squares.get(k);
  }
  for(let r=0;config.ambient!=="dark"&&r<rows;r++)for(let c=0;c<cols;c++){
    if(taken.has(r*cols+c))continue;
    const x=cx(c),y=cy(r),id=area[r*cols+c];
    if(!inPicture(x,y))continue;
    const along=outer.some(o=>o.area===id&&(o.foot.x-x)**2+(o.foot.y-y)**2<=(square*RIM)**2
      &&((x-o.foot.x)*o.foot.nx+(y-o.foot.y)*o.foot.ny)*o.side>0&&!blocked(x,y,o.foot.x,o.foot.y,o.foot.wall));
    if(!along)continue;
    const near=[],col=Math.floor((x-ox)/square),row=Math.floor((y-oy)/square);
    for(let j=row-RIM;j<=row+RIM;j++)for(let i=col-RIM;i<=col+RIM;i++){
      const p=squarePlace(i,j);
      if(p===null||places[p].area!==id)continue;
      const qx=places[p].point.x*g.width,qy=places[p].point.y*g.height;
      if((qx-x)**2+(qy-y)**2<=(square*RIM)**2&&!blocked(x,y,qx,qy,-1))near.push(p);
    }
    if(near.length)cells.push({c,r,places:near,need:Math.min(RIM_SEEN,near.length)});
  }
  cells.sort((a,b)=>a.r-b.r||a.c-b.c);
  return Object.freeze({g,square,sub,size,x0,y0,cols,rows,cells,places,area,areas,room,thin:depth<1});
}

// Are as many of a cell's places seen (or remembered) as it needs?
function enough(cell,test){
  let left=cell.need;
  for(const p of cell.places)if(test(p)&&!--left)return true;
  return false;
}

// The art the viewers see now, as rectangles [x0,y0,x1,y1] in fractions of the picture that do not overlap: runs of cells in
// a row, joined downwards where the next row has the same run.
function seen(art,engine,viewers){
  const known=new Map();
  const shows=i=>{
    let v=known.get(i);
    if(v===undefined){
      v=viewers.some(viewer=>{const level=engine.classify(viewer,art.places[i].point);return level==="bright"||level==="dim";});
      known.set(i,v);
    }
    return v;
  };
  const lines=new Map();
  for(const cell of art.cells){
    if(!enough(cell,shows))continue;
    const runs=lines.get(cell.r)||[],last=runs[runs.length-1];
    if(last&&last[1]===cell.c)last[1]++;else runs.push([cell.c,cell.c+1]);
    lines.set(cell.r,runs);
  }
  const done=[],open=new Map();
  for(let r=0;r<art.rows;r++){
    const here=new Set();
    for(const [a,b] of lines.get(r)||[]){
      const k=a+":"+b;here.add(k);
      if(open.has(k))open.get(k).r1=r+1;else open.set(k,{a,b,r0:r,r1:r+1});
    }
    for(const [k,v] of open)if(!here.has(k)){done.push(v);open.delete(k);}
  }
  done.push(...open.values());
  const {g,size,x0,y0}=art,f=(n,max)=>Math.round(Math.min(1,Math.max(0,n/max))*1e4)/1e4;
  return done.map(v=>[f(x0+v.a*size,g.width),f(y0+v.r0*size,g.height),f(x0+v.b*size,g.width),f(y0+v.r1*size,g.height)]);
}

// The explored set with the art of what was explored added: a whole square at least half of which is art of places standing
// on explored squares. skip: squares that never count as explored (hidden by the DM).
function remembered(art,explored,skip){
  const {sub,square,size,x0,y0,g}=art,ox=g.offsetXPx??0,oy=g.offsetYPx??0,count=new Map(),known=new Map();
  const was=i=>{
    let v=known.get(i);
    if(v===undefined){
      const {col,row}=art.places[i];
      const n=row*explored.cols+col;
      v=col>=0&&row>=0&&col<explored.cols&&row<explored.rows&&!skip?.has(n)&&Exploration.has(explored,n);
      known.set(i,v);
    }
    return v;
  };
  for(const cell of art.cells){
    const col=Math.floor((x0+(cell.c+.5)*size-ox)/square),row=Math.floor((y0+(cell.r+.5)*size-oy)/square);
    if(col<0||row<0||col>=explored.cols||row>=explored.rows||!enough(cell,was))continue;
    const n=row*explored.cols+col;
    count.set(n,(count.get(n)||0)+1);
  }
  const add=[];
  for(const [n,c] of count)if(art.thin?c===sub*sub:c*2>=sub*sub)add.push(n); // behind a thin wall lies floor or open ground: not remembered for half a square of wall
  return add.length?Exploration.add(explored,add):explored;
}

module.exports=Object.freeze({DEPTH,build,seen,remembered});
