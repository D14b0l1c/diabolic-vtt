"use strict";
// The programs map-effects.js runs on the graphics chip (WebGL 2). In every one of them a place on the map is in picture
// pixels, the top left corner at 0, 0; `square` is the side of a grid square in those pixels, and heights are in the same unit.
// Colours between the passes are stored as sqrt(colour / 4), so bright light survives in eight bits as well.
const MapEffectsShaders = (function () {
  const HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 uv; out vec4 result;
vec3 pack(vec3 c){return sqrt(clamp(c,0.,4.)/4.);} vec3 unpack(vec3 c){return c*c*4.;}
float bright(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
`;
  // noise made by arithmetic alone: soft lumps between 0 and 1, the same at the same place every time
  const NOISE = `float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float cloud(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float sky(vec2 q,float time){vec3 at=vec3(q*.11+vec2(time*.035,time*.014),time*.008);return smoothstep(.5,.78,cloud(at)*.55+cloud(at*2.1+3.)*.3+cloud(at*4.7)*.15);}
`;
  const VERTEX = `#version 300 es
in vec2 at; out vec2 uv; uniform float upright;
void main(){uv=at*.5+.5;if(upright>.5)uv.y=1.-uv.y;gl_Position=vec4(at,0.,1.);}`;

  // Pass 1, once for a picture: what the paint says of the surface. r height (.5 is level), g roughness, b how far light goes
  // into it, a brightness. There is no height picture for a map, so dark lines are read as joints and bright faces as raised.
  const SURFACE = HEAD + `uniform sampler2D picture; uniform vec2 size; uniform float square;
vec3 around(float px){float lod=max(0.,log2(px));vec2 e=px*.5/size;
  return (textureLod(picture,uv+vec2(e.x,e.y),lod).rgb+textureLod(picture,uv+vec2(-e.x,e.y),lod).rgb+textureLod(picture,uv+vec2(e.x,-e.y),lod).rgb+textureLod(picture,uv-e,lod).rgb)*.25;}
void main(){
  vec3 c=around(max(1.,square/40.)),mid=around(square/8.),wide=around(square*.7);
  float l=bright(c),h=.5+.9*(l-bright(mid))+.55*(bright(mid)-bright(wide));
  float top=max(mid.r,max(mid.g,mid.b)),low=min(mid.r,min(mid.g,mid.b)),strong=(top-low)/max(top,.05);
  float rough=clamp(abs(l-bright(mid))*9.,0.,1.);
  float water=smoothstep(.02,.14,mid.b-mid.r)*smoothstep(.12,.3,strong)*(1.-smoothstep(.6,.8,bright(mid)));
  float frost=smoothstep(.55,.8,bright(mid))*(1.-smoothstep(.18,.4,strong));
  float leaf=smoothstep(.02,.1,mid.g-max(mid.r,mid.b));
  result=vec4(clamp(h,0.,1.),clamp(.62+.3*rough-.42*water-.2*frost,.12,1.),clamp(max(frost,max(leaf*.7,water*.5)),0.,1.),l);
}`;
  // Pass 2, once for a picture: the same with the ambient occlusion of joints and hollows in a.
  const HOLLOWS = HEAD + `uniform sampler2D surface; uniform vec2 size; uniform float square;
void main(){
  vec4 s=texture(surface,uv);float shut=0.;
  for(int ring=0;ring<2;ring++){float r=square*(ring==0?.05:.16);
    for(int i=0;i<8;i++){float a=float(i)*.7854+float(ring)*.39;shut+=max(0.,textureLod(surface,uv+vec2(cos(a),sin(a))*r/size,log2(max(1.,r*.4))).r-s.r-.015);}}
  result=vec4(s.rgb,clamp(1.-shut*.55,.25,1.));
}`;

  // What the light and the fog share: the lights, and the height of whatever stands on the map (walls and tokens).
  const LIGHTS = `const int MOST=32;
uniform sampler2D standing; uniform vec2 size,origin,extent; uniform float square; uniform int count; uniform vec3 lamps[MOST]; uniform float seed;
const vec3 FLAME=vec3(1.,.66,.34); const float LAMP=.95,TALL=.85;
float stands(vec2 p){return texture(standing,p/size).r*TALL;}
float grain(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float fall(float d){float k=clamp(1.-d*d,0.,1.);return k*k/(1.+5.*d*d);}
`;
  // Pass 3: the picture lit. Drawn again when the view, a light, a wall or a token changes.
  const LIT = HEAD + LIGHTS + NOISE + `uniform sampler2D picture,surface; uniform float gloom,raised,normals,roughs,hollows,shades,deep,detail;
// the finer grain a small picture lacks when it is seen from close by; it fades out before it would shimmer
float grit(vec2 p){float near=clamp(1.4-14.*extent.x/float(textureSize(standing,0).x)/square*.6,0.,1.);if(detail<.5||near<=0.)return 0.;vec3 q=vec3(p/square,3.);
  return (cloud(q*9.)*.5+cloud(q*21.)*.3+cloud(q*47.)*.2-.5)*near;}
float height(vec2 p){return texture(surface,p/size).r-.5+grit(p)*.13;}
// how much of a light reaches p from direction d (z up): the nearer the ray passes to something, the more of its half shadow
float reaches(vec2 p,vec3 d,float far,int steps,float wide){
  if(shades<.5)return 1.;
  float open=1.,from=stands(p),jitter=grain(gl_FragCoord.xy);if(raised>.5)from+=height(p)*.12;
  for(int i=0;i<steps;i++){
    float t=(float(i)+.35+.65*jitter)/float(steps)*far;vec2 q=p+d.xy*t*square;
    float top=stands(q);if(raised>.5)top+=height(q)*.12;
    open=min(open,.5+.5*(from+.015+d.z*t-top)*wide/(t+.08));
    if(open<=0.)return 0.;
  }
  open=clamp(open,0.,1.);return open*open*(3.-2.*open);
}
float gloss(vec3 n,vec3 v,vec3 l,float rough){
  vec3 h=normalize(v+l);float a=rough*rough,a2=a*a,nh=max(dot(n,h),0.),nl=max(dot(n,l),0.),nv=max(dot(n,v),.05),k=a*.5,d=nh*nh*(a2-1.)+1.;
  return a2/(3.1416*d*d)*(.04+.96*pow(1.-max(dot(h,v),0.),5.))*nl/((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.);
}
void main(){
  vec2 p=origin+uv*extent;
  if(p.x<0.||p.y<0.||p.x>size.x||p.y>size.y){result=vec4(0.);return;}
  vec2 lean=(p-origin-extent*.5)/(1.1*max(extent.x,extent.y));
  if(raised>.5){vec2 q=p;for(int i=0;i<4;i++)q=p-lean*height(q)*square*.3;p=clamp(q,vec2(0.),size);}
  vec4 s=texture(surface,p/size);
  vec3 paint=pow(texture(picture,p/size).rgb,vec3(2.2))*(1.+grit(p)*.3),n=vec3(0.,0.,1.),v=normalize(vec3(-lean,1.));
  if(normals>.5){float e=max(1.,square*.025);
    n=normalize(vec3((height(p-vec2(e,0.))-height(p+vec2(e,0.)))*square*.3/(2.*e),(height(p-vec2(0.,e))-height(p+vec2(0.,e)))*square*.3/(2.*e),1.));}
  float rough=roughs>.5?s.g:1.,into=deep>.5?s.b:0.,wrap=into*.55,shut=1.;
  if(hollows>.5){float near=textureLod(standing,p/size,log2(max(1.,square*.5*float(textureSize(standing,0).x)/size.x))).r-stands(p)/TALL;shut=s.a*(1.-.45*clamp(near*1.6,0.,1.));}
  // the room's own light, from the upper left: a level place without shadow keeps exactly the colour it was painted
  const vec3 KEY=vec3(-.5,-.6,.624);
  float key=max(dot(n,KEY)+wrap,0.)/(KEY.z+wrap)*mix(.12,1.,reaches(p,KEY,1.1,12,7.)),shine=roughs>.5?gloss(n,v,KEY,rough)*1.4:0.;
  vec3 light=vec3(gloom)*(.4*shut+.6*key),glint=vec3(shine*gloom*shut);
  for(int i=0;i<count;i++){
    vec2 to=lamps[i].xy-p;float d=length(to)/lamps[i].z;if(d>=1.)continue;
    vec3 l=vec3(to/square,LAMP-stands(p));float far=length(l);l/=far;
    float power=fall(d)*2.6*reaches(p,l,far,10,9.);
    light+=FLAME*power*max(dot(n,l)*.75+.25+wrap,0.)/(1.+wrap)*mix(1.,shut,.6);
    if(roughs>.5)glint+=FLAME*gloss(n,v,l,rough)*power*2.;
    if(into>0.)light+=FLAME*vec3(1.,.55,.4)*power*into*.35*smoothstep(-.1,.2,s.r-.5); // thin and raised parts glow through
  }
  if(into>0.){vec3 under=pow(textureLod(picture,p/size,log2(max(1.,square*.18))).rgb,vec3(2.2));paint=mix(paint,under,into*.3);}
  result=vec4(pack(paint*light+glint),1.);
}`;
  // Pass 4: only what is brighter than paper, for the bloom.
  const GLOW = HEAD + `uniform sampler2D lit;
void main(){vec4 s=texture(lit,uv);vec3 c=unpack(s.rgb);float l=bright(c);result=vec4(pack(c*smoothstep(.55,1.3,l)),1.);}`;

  // Pass 5, a few times a second while the fog drifts: light gathered on the way down through a thin layer over the floor.
  // rgb the light it adds, a how much of the picture still shows through.
  const FOG = HEAD + LIGHTS + NOISE + `uniform float time,gloom,shades,mist,clouds;
void main(){
  vec2 p=origin+uv*extent;if(p.x<0.||p.y<0.||p.x>size.x||p.y>size.y){result=vec4(0.,0.,0.,1.);return;}
  vec2 q=p/square;float through=1.,jitter=grain(gl_FragCoord.xy);vec3 sum=vec3(0.);
  // clouds far over an open-air map: their shadow on the ground, then the thin white of the cloud itself, further along
  if(clouds>.5){through*=1.-.3*sky(q+vec2(2.2,2.6),time);float c=sky(q,time)*.3;sum+=vec3(.75,.78,.84)*gloom*c;through*=1.-c;}
  if(mist>.5)for(int i=0;i<7;i++){
    float z=1.-(float(i)+jitter)/7.;if(z<stands(p))break;
    vec3 at=vec3(q*.42+vec2(time*.05,time*.021),z*1.3+time*.03);
    float thick=smoothstep(.38,.85,cloud(at)*.6+cloud(at*2.3+7.)*.28+cloud(at*4.9)*.12)*exp(-z*1.9)*.1;if(thick<.002)continue;
    vec3 gather=vec3(.42,.46,.54)*gloom*.22;
    for(int k=0;k<count;k++){
      vec2 to=lamps[k].xy-p;float d=length(to)/lamps[k].z;if(d>=1.)continue;float open=1.;
      if(shades>.5)for(int j=1;j<5;j++){float t=float(j)/5.;open*=smoothstep(-.12,.08,mix(z,LAMP,t)-stands(p+to*t));}
      gather+=FLAME*fall(d)*1.4*open;
    }
    sum+=through*thick*gather;through*=1.-thick;
  }
  result=vec4(pack(sum),through);
}`;
  // Pass 6, to the screen: the blurs of depth and of motion in one loop, the glow, the fog, and back to the screen's colours.
  const SCREEN = HEAD + NOISE + `uniform sampler2D lit,glow,fog,grass,surface; uniform vec2 origin,extent,focus,slide,size; uniform float square,depth,bloom,air,film,mirror,blades,time,gloom;
// the film curve in common use for ACES, its exposure set so that the middle tones stay where they were painted
vec3 aces(vec3 c){c*=.72;return clamp(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14),0.,1.);}
vec4 seen(vec2 at){vec4 s=texture(lit,at);vec3 c=unpack(s.rgb);if(blades>.5){vec4 g=texture(grass,at);c=c*(1.-g.a)+g.rgb*g.rgb*4.*g.a;}return vec4(c,s.a);}
vec3 soft(vec3 c){vec3 over=max(c-.75,0.);return min(c,.75)+over/(1.+over*2.6);}
void main(){
  vec4 here=texture(lit,uv);if(here.a<.5){result=vec4(0.);return;}
  vec2 p=origin+uv*extent;float r=depth*smoothstep(7.,20.,length(p-focus)/square)*.04*square;
  vec2 at=uv;float water=0.;
  if(mirror>.5){water=1.-smoothstep(.24,.36,textureLod(surface,p/size,2.).g);
    if(water>0.){vec2 q=p/square;float t=time*.5;vec2 wave=vec2(cloud(vec3(q*2.6,t))-.5,cloud(vec3(q*2.6+9.,t))-.5);at+=wave*water*square*.09/extent;
      water*=.32+.5*smoothstep(.62,.8,cloud(vec3(q*vec2(3.,5.)+wave*3.,t*.8)));}}
  vec3 c=seen(at).rgb;
  if(water>0.){vec2 q=p/square;c=mix(c,mix(vec3(.10,.17,.27),vec3(.62,.66,.72),sky(q*2.6,time*1.5))*gloom,water*.5);
    vec3 far=vec3(0.);for(int i=0;i<6;i++){vec4 s=texture(lit,at-vec2(0.,(float(i)+1.)*square*.16/extent.y));if(s.a>.5)far+=max(unpack(s.rgb)-.5,0.);}c+=far/6.*water;} // the bright things on the shore, drawn out toward the eye
  if(r>.3*extent.x/float(textureSize(lit,0).x)||dot(slide,slide)>1e-8){
    vec4 sum=vec4(c,1.);
    for(int i=0;i<18;i++){float k=(float(i)+.5)/18.,a=float(i)*2.39996;vec4 s=seen(at+vec2(cos(a),sin(a))*sqrt(k)*r/extent+slide*(fract(k*7.)-.5));if(s.a>.5)sum+=vec4(s.rgb,1.);}
    c=sum.rgb/sum.a;
  }
  if(bloom>.5){vec3 g=vec3(0.);
    for(int i=0;i<4;i++){float l=float(i)+.5;vec2 e=exp2(l)*.75/vec2(textureSize(glow,0));
      g+=(unpack(textureLod(glow,uv+e,l).rgb)+unpack(textureLod(glow,uv-e,l).rgb)+unpack(textureLod(glow,uv+vec2(e.x,-e.y),l).rgb)+unpack(textureLod(glow,uv+vec2(-e.x,e.y),l).rgb))*.25;}
    c+=g*.13;}
  if(air>.5){vec2 e=.75/vec2(textureSize(fog,0));vec4 a=texture(fog,uv+e),b=texture(fog,uv-e),d=texture(fog,uv+vec2(e.x,-e.y)),f=texture(fog,uv+vec2(-e.x,e.y));
    c=c*(a.a+b.a+d.a+f.a)*.25+(unpack(a.rgb)+unpack(b.rgb)+unpack(d.rgb)+unpack(f.rgb))*.25;}
  result=vec4(pow(film>.5?aces(c):soft(c),vec3(1./2.2)),1.);
}`;
  // Grass: one blade drawn many times over (instancing), on what the paint says is green. Seen from above, so each blade leans
  // out from its root and sways; it takes the colour of the ground under it. Alpha says where a blade is.
  const BLADE = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D surface,picture,lit; uniform vec2 size,origin,extent; uniform float square,time,across; out vec3 tint;
float r(float n){return fract(sin(n)*43758.5453);}
void main(){
  float id=float(gl_InstanceID),step=square/6.;vec2 first=floor(origin/step),cell=vec2(mod(id,across),floor(id/across))+first;
  float k=dot(mod(cell,997.),vec2(12.9898,78.233));vec2 root=(cell+vec2(r(k),r(k+1.)))*step,uvs=root/size;
  vec3 c=textureLod(picture,uvs,2.).rgb;float green=smoothstep(.03,.09,c.g-max(c.r,c.b)*1.02);
  float turn=r(k+2.)*6.283,reach=square*(.13+.14*r(k+3.))*green;vec2 dir=vec2(cos(turn),sin(turn));
  dir+=vec2(sin(time*1.3+root.x/square*.8+root.y/square*.5),cos(time*.9+root.y/square*.7))*.22;
  int v=gl_VertexID;vec2 side=vec2(-dir.y,dir.x)*square*.014,p=root+(v==2?dir*reach:v==0?side:-side);
  bool out_=green<.15||any(lessThan(root,vec2(0.)))||any(greaterThan(root,size));
  vec2 at=(p-origin)/extent;gl_Position=out_?vec4(2.,2.,0.,1.):vec4(at*2.-1.,0.,1.);
  tint=textureLod(lit,clamp((root-origin)/extent,0.,1.),0.).rgb*(v==2?1.22:.8)*(.9+.2*r(k+4.));
}`;
  const BLADE_COLOUR = `#version 300 es
precision highp float; in vec3 tint; out vec4 result; void main(){result=vec4(min(tint,1.),1.);}`;
  return Object.freeze({ BLADE, BLADE_COLOUR, VERTEX, SURFACE, HOLLOWS, LIT, GLOW, FOG, SCREEN });
})();
