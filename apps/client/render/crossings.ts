import type { Stage, Environment } from './pipeline';
import type { Region } from './regions';
import type { Solid,Layout,Water } from '../../../packages/content/layout';
import { approachHeight,beneath,waterAt } from '../../../packages/content/layout';
import type { Snapshot } from '../../../packages/sim/types';
import type { Director } from './camera';
import { type V,type Sculpt,Mat,T,PI,TAU,O,UP,sin,cos,min,max,abs,hypot,sides,unit,scale,cross,sum,sub,random,point,lerp,segment,clamp,tint,blend,atan2 } from './sculpt';
import { arc,brass,cream,edge,ink,wood,steel,iron,cog,bolt,ember } from './weapons';
import { lantern,halo,band,mote } from './ambient';
import { tuft,boulder,banner } from './landscape';

function bollard(s:Sculpt,r:Region,p:V,tall=false){
 const h=tall?.672:.299;
 s.group(T(...p),()=>{
  s.lathe(O,[[-.141,.186],[.035,.188],[.08,.14],[h,.105],[h+.032,.163],[h+.083,.159]],r.stone,Mat.Stone,8,false,true,r.trim);
  s.cylinder([0,h+.029,0],.172,.044,r.metal,Mat.Brass,8);
  s.lathe([0,h+.112,0],[[-.04,.132],[.113,.008]],r.roof,Mat.Tile,8);
  if(tall)s.crystal([0,h+.231,0],.053,.188,r.light,Mat.Crystal);
 });
}
/** A ramp collider, surfaced as a flight of short treads. The contact height
 * agrees at every tread centre and at the upper and lower landings. */
export function stairway(s:Sculpt,r:Region,q:Solid){
 const {w,d,h}=q;
 const count=Math.ceil(h/.184);
 const half=w*.5,run=d/count,rise=h/count;
 const rng=random(Math.round(100*h));
 const stone=blend(r.road,r.trim,.245);
 // Sidewalls consume the whole triangular volume; no open undersides.
 for(const side of sides){
  const x=side*half;
  s.tri([x,0,-d*.5],[x,0,d*.5],[x,h,d*.5],tint(r.stone,.829),Mat.Masonry);
 }
 s.quad([-half,0,d*.5],[-half,h,d*.5],[half,h,d*.5],[half,0,d*.5],r.stone,Mat.Masonry);
 for(let i=0;i<count;i++){
  const z=(i+.5)*run-d*.5;
  const y=i===count-1?h:(i+.5)*rise;
  const depth=rise*1.76;
  const perRow=i%2?5:6;
  const pitch=(w-.46)/perRow;
  for(let j=0;j<perRow;j++){
   const x=(j+.5-perRow*.5)*pitch;
   s.box([x,y-depth*.5,z],[pitch-.004,depth,run+.003],tint(stone,.918+.121*rng()),Mat.Stone,.014);
  }
  s.box([0,y-.031,z-run*.5],[w-.457,.055,.038],i%5===0?r.metal:r.trim,i%5===0?Mat.Brass:Mat.Stone,.01);
  for(const x of sides){
   s.box([x*(half-.408),y+.004,z],[.092,.009,run-.004],r.metal,Mat.Brass);
  }
 }
 for(const side of sides){
  const x=side*(half-.111);
  const a:V=[x,.071,-d*.5],b:V=[x,h+.071,d*.5];
  s.group(T(x,h*.5+.021,0,0,-atan2(h,d)),()=>{
   s.box(O,[.306,.238,hypot(d,h)+.041],r.trim,Mat.Stone,.037);
   s.box([0,.123,0],[.131,.013,hypot(d,h)+.041],r.metal,Mat.Brass);
  });
  for(let k=0;k<4;k++){
   const p=lerp(a,b,(k+.091)/3.18);
   bollard(s,r,p,k===0||k===3);
   if(k===0||k===3)continue;
   const y=p[1]*.476;
   s.box([x,y,p[2]],[.482,y*2,.437],r.stone,Mat.Stone,.043);
   s.box([x,.189,p[2]],[.607,.381,.568],r.trim,Mat.Stone,.043);
  }
 }
}
export function causeway(s:Sculpt,r:Region,q:Solid,map:number){
 const timber=map===1||map===2||map===3||map===6;
 const raised=q.y>0;
 const acrossX=!raised&&q.w>q.d;
 const w=acrossX?q.d:q.w,d=acrossX?q.w:q.d,h=q.h;
 const base=timber?0x564137:r.stone;
 const cap=timber?0x965934:blend(r.trim,r.road,.43);
 const finish=timber?Mat.Wood:Mat.Stone;
 const rand=random((w*128+d*301)|0);
 s.group(T(0,0,0,acrossX?PI*.5:0),()=>{
  s.box([0,h*.36,0],[w-.021,h*.673,d],tint(base,.878),timber?Mat.Wood:Mat.Masonry,.072);
  const n=Math.ceil(d/(timber?.427:.673)),distance=d/n;
  for(let j=0;j<n;j++){
   const z=(j+.5)*distance-d*.5;
   if(timber)s.box([0,h-.091,z],[w-.017,.182,distance-.009],tint(cap,.86+rand()*.235),Mat.Wood,.018);
   else{
    const segments=j%2?4:5;
    const width=(w-.059)/segments;
    for(let i=0;i<segments;i++){
     const x=width*(i+.5-segments*.5);
     s.box([x,h-.116,z],[width-.008,.232,distance-.008],tint(cap,.853+.211*rand()),Mat.Stone,.027);
    }
   }
   for(const side of sides)for(const lateral of sides){
    const x=side*(w*.5-.416);
    if(lateral===1)s.box([x,h+.004,z],[.084,.014,distance-.022],r.metal,Mat.Brass);
    else if(timber)bolt(s,[x+side*.173,h,z],.018,iron);
   }
  }
  for(const side of sides){
   const x=side*(w*.5-.103);
   s.box([x,h-.061,0],[.244,.231,d],timber?wood:r.trim,finish,.025);
   s.box([x+side*.114,h-.148,0],[.071,.058,d],r.metal,Mat.Metal,.009);
   for(const dir of sides){
    const z=dir*(d*.5-.287);
    const y=raised?h-.277:-.163;
    if(!raised){
     // Stone abutments line up with the shores. Blocks stay low enough
     // to see and aim across both sides of the canal.
     s.box([x,y+.336,z],[.566,.684,.813],r.stone,Mat.Masonry,.052);
     s.box([x,.471,z],[.604,.117,.834],r.trim,Mat.Stone,.027);
    }
    bollard(s,r,[x,raised?h:.526,z],raised);
    s.box([0,h-.068,dir*(d*.5-.131)],[w-.287,.144,.251],r.trim,Mat.Stone,.033);
    s.box([0,h+.007,dir*(d*.5-.131)],[w-.461,.017,.041],r.metal,Mat.Brass);
   }
   for(let j=1;j<=3;j++){
    const z=(j/4-.5)*d;
    if(j===2||raised)bollard(s,r,[x,h,z]);
    if(raised){
     s.box([x,h*.5,z],[.359,h+.052,.419],r.stone,Mat.Stone,.047);
     s.box([x+side*.189,h*.5,z],[.098,.298,.301],r.metal,Mat.Brass,.028);
     s.box([x+side*.239,h*.5,z],[.028,.168,.184],r.light,Mat.Light,.028);
    }
   }
   if(raised){
    // Curved fascia spans between the visible bridge supports. Players
    // and enemies can still see through the lower passage.
    for(let j=0;j<14;j++){
     const a=PI*j/14,b=PI*(j+1)/14;
     const stone=(k:number,t:number):V=>[x+side*.102,-.338+.403*sin(k)-t,d*.5*cos(k)];
     s.quad(stone(a,0),stone(a,.168),stone(b,.168),stone(b,0),tint(r.trim,j%2?.938:1),Mat.Stone);
    }
   }
  }
 });
}
function shore(s:Sculpt,r:Region,water:Water,scene:Layout,idx:number){
 const rng=random(0xd03e+idx);
 const {x,z,w,d,y}=water;
 const color=blend(r.roof,0x208fa1,.77);
 const spans=Math.ceil(w/.351),rows=Math.ceil(d/.352);
 s.patch(spans,rows,(u,v)=>[x+w*(u-.5),y,z+d*(v-.5)],(u,v)=>{
  const depth=min(w*min(u,1-u),d*min(v,1-v));
  return blend(0x61cebb,color,clamp(depth/.876));
 },Mat.Channel);
 for(let i=0;i<4;i++){
  const k=PI*i*.5;
  const length=i%2?d:w;
  const width=i%2?w:d;
  const n=Math.ceil(length/.935),pitch=length/n;
  for(let j=0;j<n;j++){
   const along=(j+.5)*pitch-length*.5;
   const px=x-.5*width*sin(k)+along*cos(k),pz=z-.5*width*cos(k)-along*sin(k);
   if(scene.solids.some(q=>q.approach&&beneath(q,px,pz,.49)))continue;
   const y0=y+.014+.024*rng();
   s.group(T(px,0,pz,k),()=>{
    s.box([0,.5*y0,-.071],[pitch-.012,y0,.298],tint(r.stone,.932+.122*rng()),Mat.Stone,.048);
    s.box([0,.409*y0,.082],[pitch-.071,.145,.039],tint(r.roof,.861),Mat.Stone,.011);
    if((i+j)%3===0)tuft(s,[.116,-.049,-.224],r.tree,.257+rng()*.271,j);
    if((i+j)%4===0)boulder(s,[.121,.065,.136],.255+rng()*.204,blend(r.stone,r.roof),i+j);
    if(s.detail&&rng()>.52){
     for(let q=0;q<4;q++){
      const u=(rng()-.5)*pitch,v=.088+rng()*.146;
      const tip:V=[u+.08,y+.344+.241*rng(),v];
      s.rod([u,.116,v],tip,.021,0x7d913f,Mat.Grass,.009,5);
      s.rod(tip,sum(tip,[.023,.139,0]),.031,0xa47837,Mat.Cloth,.024,6);
     }
    }
   });
  }
 }
}
export function canals(stage:Stage,lens:Director,r:Region,snap:Snapshot,e:Environment,overhead:boolean){
 const scene=lens.layout;
 if(!scene.water.length)return;
 stage.draw('canals/'+snap.map,s=>scene.water.forEach((v,i)=>shore(s,r,v,scene,i)),undefined,0xffffff,1,'opaque',undefined,e.low?0:1);
 if(overhead)return;
 let index=0;
 for(const p of [...snap.players,...snap.enemies]){
  if(index>(e.low?6:20))break;
  if(p.y>.26||!waterAt(scene,p.x,p.z))continue;
  const phase=(index++*.237+e.time*1.283)%1;
  band(stage,[p.x,.264,p.z],.333+.566*phase,0x88cede,(1-phase)*.372);
 }
}

