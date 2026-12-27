import {approachHeight,beneath,waterAt} from '../../../packages/content/layout';
import {paving} from './paving';
import type { Director } from './camera';
import type { Region } from './regions';
import type { Stage,Environment } from './pipeline';
import type { Layout, Point } from '../../../packages/content/layout';
import { type V, type Sculpt, Mat,T,PI,TAU,O,sin,cos,min,max,abs,hypot,sides,unit,scale,cross,sum,sub,random,point,lerp,segment,clamp,tint,blend,atan2 } from './sculpt';
import { arc,brass,cream,edge,ink,wood,steel,iron,cog,bolt,ember } from './weapons';
import { halo,band,mote,contact } from './ambient';
import { turret,parapet,pine,oak,tuft,banner,boulder,rockSpire } from './landscape';
import { rosette } from './sanctuary';

export function courtyard(s:Sculpt,r:Region,layout:Layout,map:number){
 const b=layout.bounds;
 const organic=map===1||map===6||map===10||map===0||map===2;
 const c=organic?blend(r.ground,r.turf,.83):r.ground;
 s.box([0,-.495,0],[b*2,.99,b*2],c,map===4?Mat.Snow:organic?Mat.Floor:Mat.Ground,.147);
 const rng=random(827+map);
 // Broad patches of hand-painted ground colour. The floor stays flat for
 // ground-targeting, including in the rotating and changing lane variants.
 s.patch(53,53,(u,v)=>[b*(u*2-1),.001,b*(v*2-1)],(u,v)=>{
  const k=.48+.184*cos(u*18+v*39)+.177*sin(u*37+v*21)+.073*cos(v*67+u*30)+.075*rng();
  return blend(tint(c,.704),tint(c,1.176),k);
 },map===4?Mat.Snow:organic?Mat.Floor:Mat.Ground);
 const inside=paving(s,layout,r,map);
 if(map===10){
  for(const rad of [9.71,11.44,14.18,16.79]){
   s.ring([0,.031,0],rad,.123,r.trim,Mat.Stone,88);
   s.ring([0,.032,0],rad-.197,.069,r.metal,Mat.Brass,88);
  }
  s.group(T(0,.046,0),()=>rosette(s,7.573,72,blend(r.stone,r.trim),r.metal,8));
  s.ring([0,.03,0],8.06,8.06,r.stone,Mat.Ground,56);
 }else{
  for(const p of layout.objectives){
   s.ring([p.x,.028,p.z],4.24,4.24,r.trim,Mat.Ground,28);
   s.group(T(p.x,.034,p.z),()=>rosette(s,3.546,40,r.road,r.metal,4));
  }
 }
 for(const p of layout.switches){
  s.ring([p.x,.029,p.z],1.028,1.028,r.road,Mat.Stone,18);
  s.ring([p.x,.03,p.z],.939,.081,r.metal,Mat.Brass,24);
 }
 // Shrubs grow at the base of walls, clear of gates, usable floor and lamps.
 if(map!==5&&map!==9&&map!==8){
  for(let i=0;i<4;i++){
   const k=i*PI/2;
   s.group(T(0,0,0,k),()=>{
    for(let j=0;j<2*b;j++){
     const x=j-b+rng(),z=-b+.254+rng()*.517;
     const nearGate=layout.lanes.some(([p])=>hypot(p.x-(x*cos(k)+z*sin(k)),p.z-(z*cos(k)-x*sin(k)))<2.8);
     if(nearGate)continue;
     const color=blend(r.tree,r.turf,rng());
     if(j%3===0)boulder(s,[x,-.154,z],.291+.157*rng(),r.stone,i*9+j);
     tuft(s,[x,-.051,z],color,.271+.448*rng(),i*10+j);
     if(s.detail)for(let v=0;v<2;v++)tuft(s,[x+rng(),-.051,z+rng()*.824],color,.22+rng()*.241,i*3+j+v);
    }
   });
  }
 }
 for(const obj of layout.solids){
  if(obj.approach||obj.y||obj.kind==='ice'||obj.kind==='ramp')continue;
  const {w,x,d,z}=obj;
  const count=Math.floor(w+d);
  for(let i=0;i<count;i++){
   const dx=i%2?w*.51:(rng()-.5)*w;
   const dz=i%2?(rng()-.5)*d:d*.51;
   const pos:V=[x+dx*(rng()>.5?1:-1),-.031,z+dz*(rng()>.5?1:-1)];
   if(inside(pos[0],pos[2]))continue;
   if(i%3)boulder(s,pos,.074+.107*rng(),r.stone,i+24);
   if(organic||map===4)tuft(s,pos,r.tree,.228+.25*rng(),i+151);
  }
 }
 if(!organic)return;
 for(let i=0;i<(s.detail?348:139);i++){
  const x=b*(rng()*2-1),z=b*(rng()*2-1);
  if(inside(x,z)||waterAt(layout,x,z,.13)||approachHeight(layout,x,z)>0)continue;
  const c=tint(i%17?blend(r.leaves,r.turf,.619):0xffc15b,rng()*.67+.611);
  const size=.134+rng()*.172;
  s.tri([x-size,.005,z],[x+.014,.008,z+size*.22],[x,.026,z-size*.22],c,Mat.Cloth);
  if(i%3===0)tuft(s,[x,-.052,z],c,.126+.075*rng(),i*32);
 }
}
export function routeMarkers(stage:Stage,lens:Director,layout:Layout,e:Environment,build:boolean,overhead:boolean){
 const t=e.time;
 const c=build?0xffab5a:0xffc373;
 for(let i=0;i<layout.lanes.length;i++){
  const path=layout.lanes[i];
  let d=0;
  const lengths=path.slice(1).map((b,j)=>hypot(b.x-path[j].x,b.z-path[j].z));
  const len=lengths.reduce((a,b)=>a+b,0);
  const gap=overhead?3.16:build?2.473:4.381;
  for(let j=0;j<lengths.length;j++){
   const a=path[j],b=path[j+1],segment=lengths[j];
   const vx=(b.x-a.x)/segment,vz=(b.z-a.z)/segment,yaw=atan2(vx,vz);
   const shift=(t*1.711+i*.452)%gap;
   for(let off=shift+Math.ceil((d-shift)/gap)*gap;off<d+segment;off+=gap){
    if(off>len-2.147||off<.625)continue;
    const x=a.x+vx*(off-d),z=a.z+vz*(off-d);
    const dist=hypot(x-lens.eye[0],z-lens.eye[2]);
    if(dist<2&&!overhead)continue;
    const ramp=layout.solids.find(s=>s.approach==='steps'&&beneath(s,x,z));
    const scale=overhead?1.856:build?1.226:.921;
    const h=max(approachHeight(layout,x,z),waterAt(layout,x,z)?.y??0);
    const slope=ramp?-atan2(ramp.h*vz,ramp.d):0;
    const pulse=.651+.266*cos(t*2.174+.251*off);
    stage.draw('lane-arrow',s=>{
     for(const side of sides)s.quad([0,0,.203],[side*.31,0,-.038],[side*.31,0,-.197],[0,0,.036],0xffffff,Mat.Mark);
    },T(x,h+(ramp?.139:.055),z,yaw,slope,0,scale),c,pulse*(build||overhead?.947:.571),'translucent');
   }
   d+=segment;
  }
 }
}

