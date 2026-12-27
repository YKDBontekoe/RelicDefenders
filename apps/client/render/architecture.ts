import {causeway,stairway} from './crossings';
import type { Director } from './camera';
import type { Region } from './regions';
import type { Stage } from './pipeline';
import type { Layout, Solid } from '../../../packages/content/layout';
import { type V, type Sculpt, Mat,T,PI,TAU,O,sin,cos,min,max,abs,hypot,sides,unit,scale,cross,sum,sub,random,point,lerp,segment,clamp,tint,blend,atan2 } from './sculpt';
import { arc,brass,cream,edge,ink,wood,steel,iron,cog,bolt,ember } from './weapons';
import { lantern } from './ambient';
import { turret,parapet,pine,oak,tuft,banner,boulder,rockSpire } from './landscape';

export function gateYaw([x,,z]:V){
 return abs(x)>abs(z)?-Math.sign(x)*PI*.5:z<0?0:PI;
}
export function ogee(s:Sculpt,h:number,r:number,d:number,c:number,trim:number){
 const sill=h-r;
 const depth=d*.5;
 const at=(k:number,radius:number,z:number):V=>[sin(k)*radius,sill+cos(k)*radius,z];
 for(const dir of sides){
  s.box([dir*(r+.18),sill*.5,0],[.41,sill,d],c,Mat.Stone,.048);
  s.box([dir*(r+.18),sill-.027,0],[.575,.225,d+.187],trim,Mat.Stone,.054);
 }
 const n=19;
 for(let i=0;i<n;i++){
  const a=(i/n-.5)*PI,b=((i+1)/n-.5)*PI-.006;
  const key=i===(n-1)/2;
  const hi=r+(key?.497:.376),lo=r-(key?.238:0);
  const c0=tint(key?trim:c,i%2?.94:1.021),q=depth+(key?.073:0);
  for(const z of [-q,q]){
   s.quad(at(a,lo,z),at(a,hi,z),at(b,hi,z),at(b,lo,z),c0,Mat.Stone);
  }
  for(const rad of [lo,hi]){
   s.quad(at(a,rad,q),at(b,rad,q),at(b,rad,-q),at(a,rad,-q),tint(c0,rad===lo?.784:1.173),Mat.Stone);
  }
  if(key){
   for(const k of [a,b])s.quad(at(k,lo,q),at(k,hi,q),at(k,hi,-q),at(k,lo,-q),c0,Mat.Stone);
  }
 }
}
function bridge(s:Sculpt,r:Region,w:number,d:number,h:number,map:number){
 const long=max(w,d),wide=min(w,d);
 const timber=map===1||map===2||map===3||map===6||map===8;
 const wet=map===2;
 const c=timber?map===1?0x66442f:map===2?0x745143:0x89523a:r.stone;
 const accent=timber?tint(c,1.18):r.trim;
 s.group(T(0,0,0,w>=d?0:PI/2),()=>{
  s.box([0,h*.414,0],[long,h*.79,wide-.131],tint(c,.73),timber?Mat.Wood:Mat.Stone,.069);
  const n=Math.ceil(long/(timber?.422:.83)),spacing=long/n;
  for(let i=0;i<n;i++){
   const x=(i+.5)*spacing-long*.5;
   s.box([x,h-.108,0],[spacing-.015,.216,wide],tint(c,1+.145*sin(i*7)),timber?Mat.Wood:Mat.Stone,.024);
  }
  const span=Math.ceil(long/3.5);
  for(const dir of sides){
   const z=dir*(wide*.5-.096);
   s.box([0,h-.151,z],[long,.284,.221],accent,timber?Mat.Wood:Mat.Stone,.043);
   s.box([0,.126,z],[long,.172,.158],r.metal,Mat.Metal,.024);
   for(let j=0;j<span;j++){
    const x=(j+.5)*long/span-long*.5;
    s.box([x,h*.5,z],[.361,h+.041,.316],timber?iron:r.roof,Mat.Metal,.042);
    s.box([x,h*.5,z+dir*.16],[.24,.311,.081],r.metal,Mat.Brass,.031);
    s.group(T(x,h*.5,z+dir*.224,0,0,.785),()=>s.box(O,[.128,.128,.097],wet?arc:r.light,Mat.Crystal,.012));
    if((j+1)%3===1&&dir<0)banner(s,[x,.096,z+dir*.21],PI,r.cloth,.83,.562,r.metal,false);
   }
   if([1,4,6,8,9].includes(map)){
    // Crystals suspended beneath unsupported ends and rigging above.
    for(const d of sides){
     const x=d*(long*.5-.582);
     s.box([x,h-.165,z],[.526,.481,.467],r.roof,Mat.Metal,.074);
     s.cylinder([x,-.064,z],.314,.217,r.metal,Mat.Brass,8,.337);
     s.crystal([x,-.356,z],.229,.971,r.light);
     s.hoop([x,-.305,z],.31,.035,r.metal,Mat.Brass,12);
     s.rod([x,h,z],[x,h+.692,z],.068,wood,Mat.Wood,.051);
     bolt(s,[x,h+.692,z],.081,r.metal);
    }
    const ropes:V[]=[];
    for(let j=0;j<=20;j++){
     const v=j/20;
     ropes.push([(v-.5)*(long-1.164),h+.656-.456*sin(PI*v),z]);
    }
    s.line(ropes,.036,r.metal,Mat.Wood,5);
   }
   if(map===1){
    const path:V[]=[];
    for(let i=0;i<=37;i++){
     const x=(i/37-.5)*long;
     path.push([x,h*.5+sin(i*.779)*.211,z+dir*.162*cos(i*.779)]);
    }
    s.line(path,.118,0x683629,Mat.Wood,7);
    for(let i=0;i<38;i+=3)s.oval(path[i],[.288,.216,.224],r.tree,Mat.Leaf,7,4,false);
   }
  }
 });
}
function rising(s:Sculpt,r:Region,w:number,h:number,d:number,map:number){
 const a=d*.5,k=w*.5,stretch=hypot(d,h);
 const woodDeck=map===2||map===6||map===3;
 const trim=woodDeck?wood:r.trim;
 for(const x of [-k,k]){
  s.tri([x,0,-a],[x,h,a],[x,0,a],tint(r.stone,.859),Mat.Stone);
  s.rod([x,.111,-a+.2],[x,.111,a],.121,r.trim,Mat.Stone,.122,5);
  s.rod([x,.083,-a],[x,h,a],.095,trim,Mat.Stone,.137,6);
  for(const j of [.244,.51,.784]){
   const y=j*h,z=(j-.5)*d;
   s.box([x,y*.462,z],[.122,y*.851,.212],trim,Mat.Stone,.042);
  }
 }
 s.quad([-k,0,a],[k,0,a],[k,h,a],[-k,h,a],r.stone,Mat.Stone);
 s.group(T(0,h*.5,0,0,-atan2(h,d)),()=>{
  s.box([0,-.116,0],[w,.184,stretch],r.stone,Mat.Stone);
  const n=Math.ceil(stretch/(woodDeck?.452:.58)),q=stretch/n;
  for(let i=0;i<n;i++){
   const z=(i+.5)*q-stretch*.5;
   s.box([0,-.054,z],[w-.056,.108,q-.014],tint(woodDeck?wood:r.road,.922+.076*cos(i*2.7)),woodDeck?Mat.Wood:Mat.Stone,.018);
  }
  for(const x of [-k+.172,k-.172])s.box([x,-.021,0],[.234,.091,stretch],trim,woodDeck?Mat.Wood:Mat.Stone,.026);
  for(let i=0;i<3;i++){
   const z=-stretch*.392+.289*i;
   for(const x of sides)s.rod([x*.335,.018,z],[0,.018,z+.159],.038,r.metal,Mat.Brass,.048,4);
  }
 });
}
function masonry(s:Sculpt,r:Region,w:number,d:number,h:number,kind:Solid['kind'],map:number){
 const rng=random(Math.floor(161*w+41*d));
 const keep=kind==='wall',roof=kind==='roof',lift=kind==='lift';
 const body=roof?r.roof:lift?iron:tint(r.stone,.829);
 const trim=lift?r.metal:r.trim;
 s.box([0,h*.5,0],[w,h-.042,d],body,lift?Mat.Metal:Mat.Masonry,.092);
 s.box([0,h-.107,0],[w+.076,.214,d+.085],roof?r.roof:lift?steel:r.road,roof?Mat.Tile:Mat.Ground,.033);
 s.box([0,h-.237,0],[w+.148,.106,d+.148],trim,Mat.Stone,.029);
 if(roof){
  for(const side of sides){
   s.box([side*(w*.5-.25),.069,0],[.254,.138,d+.098],r.roof,Mat.Wood,.028);
   s.box([0,.079,side*(d*.5-.235)],[w+.119,.156,.223],r.roof,Mat.Wood,.036);
  }
  return;
 }
 if(lift){
  s.cylinder([0,h-.049,0],min(w,d)*.336,.138,iron,Mat.Metal,12);
  s.ring([0,h+.022,0],min(w,d)*.329,.082,r.metal,Mat.Brass,24);
  s.ring([0,h+.023,0],min(w,d)*.282,.044,ember,Mat.Light,28);
  s.group(T(0,h+.021,0),()=>cog(s,O,.978,r.metal,13,.1));
 }
 s.box([0,.153,0],[w+.17,.306,d+.17],trim,Mat.Stone,.075);
 if(h<.9)return;
 for(const dir of sides)for(const dz of sides){
  const x=dir*(w*.5-.176),z=dz*(d*.5-.175);
  if(lift){
   s.cylinder([x,h/2,z],.314,h,iron,Mat.Metal);
   for(let i=0;i<6;i++)s.cylinder([x,(i+.558)*h/6,z],.381,.172,i%2?steel:brass,Mat.Brass,10);
   continue;
  }
  s.box([x,h*.49,z],[.573,h*.924,.586],r.stone,Mat.Stone,.046);
  for(const y of [.271,h-.501])s.box([x,y,z],[.673,.232,.687],r.trim,Mat.Stone,.051);
  s.box([x,h-.423,z],[.631,.044,.648],r.metal,Mat.Brass,.008);
 }
 for(let i=0;i<4;i++){
  const span=i%2?d:w;
  s.group(T(0,0,0,i*PI*.5),()=>{
   s.group(T(0,0,(i%2?w:d)*.5),()=>{
    if(lift){
     for(const side of sides)s.rod([0,.38,.032],[side*span*.39,h-.29,.028],.171,r.metal,Mat.Metal,.173,6);
     return;
    }
    const width=Math.floor(span/3.77);
    for(let j=0;j<width;j++){
     const x=((j+.5)/width-.5)*(span-.536);
     if(keep){
      if(j%2===0&&span>3.1&&map!==10){
       banner(s,[x,h-.482,.174],0,r.cloth,min(2.396,h*.721),1.121,r.metal);
      }else{
       s.box([x,h*.57,.031],[.372,.93,.108],ink,Mat.Stone,.044);
       s.box([x,h*.57,.092],[.107,.861,.023],r.light,Mat.Light);
      }
     }else{
      const k=min(1.37,(span/width)*.334);
      s.group(T(x,.172,0),()=>{
       ogee(s,h*.689,k,.16,r.stone,r.trim);
       s.box([0,h*.321,.046],[.564,h*.551,.093],tint(body,.677),Mat.Stone,.049);
       s.box([0,h*.332,.094],[.129,h*.291,.029],r.roof,Mat.Stone,.011);
      });
     }
    }
   });
  });
 }
}
function ice(s:Sculpt,w:number,h:number,d:number){
 s.box([0,h*.465,0],[w,h*.917,d],0x5086b4,Mat.Crystal,.137);
 const rand=random(1);
 for(let i=0;i<21;i++){
  const x=(i/21-.482)*w,z=(i%2?1:-1)*d*.467;
  const k=h*(.81+.197*rand());
  s.lathe([x,0,z],[[0,.331],[k*.284,.517],[k*.864,.298],[k,.032,.055,(rand()-.5)*.381]],0x5577ad,Mat.Crystal,5,false,true,0xb7eaff);
 }
}
export function structures(s:Sculpt,scene:Layout,r:Region,map:number,overhead=false){
 for(const obj of scene.solids){
  const {kind,x,y,z,w,h,d}=obj;
  if(overhead&&(kind==='roof'||kind==='bridge'&&!obj.approach))continue;
  s.group(T(x,y,z),()=>{
   if(obj.approach==='steps')stairway(s,r,obj);
   else if(obj.approach==='crossing')causeway(s,r,obj,map);
   else if(kind==='ramp')rising(s,r,w,h,d,map);
   else if(kind==='bridge')bridge(s,r,w,d,h,map);
   else if(kind==='ice')ice(s,w,h,d);
   else masonry(s,r,w,d,h,kind,map);
  });
 }
}
export function keepGate(s:Sculpt,r:Region,corrupt=true,mobile=false){
 const h=4.435;
 const metal=r.metal;
 const trim=corrupt?0xd46444:metal;
 const c=corrupt?ember:arc;
 ogee(s,h,2.035,1.285,r.trim,metal);
 for(const d of sides){
  s.box([d*2.624,1.999,0],[.582,4.298,1.436],r.stone,Mat.Stone,.058);
  s.box([d*2.571,.354,.044],[.781,.738,1.596],r.trim,Mat.Stone,.061);
  s.box([d*2.561,3.682,.044],[.869,.327,1.624],r.trim,Mat.Stone,.064);
  s.box([d*2.581,3.49,.044],[.812,.121,1.528],metal,Mat.Brass,.032);
  s.lathe([d*2.568,3.804,0],[[0,.513],[.314,.462],[1.421,.043]],r.roof,Mat.Tile,4,false,true,r.trim,.785);
  s.crystal([d*2.568,5.234,0],.131,.478,c,Mat.Crystal);
  lantern(s,[d*2.468,2.781,.899],c,1.784);
  s.rod([d*2.468,3.228,.736],[d*2.468,3.228,.923],.062,iron,Mat.Metal);
  s.box([d*1.958,1.176,.415],[.109,2.446,.248],trim,Mat.Brass,.038);
  if(corrupt)s.crystal([d*1.854,1.371,.568],.096,.794,c,Mat.Light);
 }
 s.group(T(0,4.593,.711,0,0,.785),()=>{
  s.box(O,[.72,.72,.356],iron,Mat.Metal,.092);
  s.box([0,0,.182],[.568,.568,.091],metal,Mat.Brass,.086);
  s.box([0,0,.242],[.412,.412,.078],ink,Mat.Metal,.047);
  s.box([0,0,.297],[.269,.269,.077],c,Mat.Light,.034);
 });
 if(mobile)return;
 const at=(a:number):V=>[1.992*sin(a),2.402+1.967*cos(a),.023];
 for(let i=0;i<19;i++){
  const a=(i/19-.5)*PI,b=((i+1)/19-.5)*PI;
  s.tri([0,2.402,0],at(a),at(b),0x241e35,Mat.Stone);
  s.rod(at(a),at(b),.051,c,Mat.Light,.053,5);
 }
 s.box([0,1.2,-.091],[4.121,2.406,.156],0x2a2132,Mat.Stone);
 s.group(T(0,1.91,.094,0,PI/2),()=>{
  s.ring(O,1.48,.028,c,Mat.Light,32);
  s.ring(O,1.63,.085,trim,Mat.Brass,32);
  for(let i=0;i<8;i++){
   const k=i*TAU/8;
   s.group(T(1.475*sin(k),.061,1.475*cos(k),k),()=>s.crystal(O,.095,.518,c,Mat.Light,4));
  }
 });
}


/** A clear line between playable terrain and backdrop. Sightlines to each
 * spawn socket are cut out before the four wall courses are built. */
export function boundary(stage:Stage,r:Region,scene:Layout,map:number,low=false,overhead=false){
 const extent=scene.bounds;
 const key='border/'+map+'/'+r.roof;
 const gates=scene.lanes.map(route=>point(route[0]));
 stage.draw(key,s=>{
  const rng=random(33+map);
  for(let i=0;i<4;i++){
   const yaw=PI*i/2;
   s.group(T(0,0,0,yaw),()=>s.group(T(0,-.074,-extent-.91),()=>{
    const gatesHere=gates.map(([x,y,z])=>[x*cos(yaw)-z*sin(yaw),x*sin(yaw)+z*cos(yaw)])
     .filter(([,z])=>abs(z+extent)<.014).map(([x])=>x).sort((a,b)=>a-b);
    const open=map===3||map===6||map===9;
    const short=map===1||map===5||map===7;
    const h=open?.726:short?1.833:map===10?3.94:2.665;
    let x=-extent;
    for(const next of [...gatesHere,extent+2.874]){
     const end=next-2.874;
     if(end>x+.211){
      const size=end-x;
      const n=Math.max(1,Math.ceil(size/12.3));
      for(let j=0;j<n;j++){
       const mid=x+size*(j+.5)/n,w=size/n;
       if(map===1){
        s.group(T(mid,-.253,0),()=>parapet(s,r,w,h*.77+.5*rng(),1.017,false));
        for(let k=0;k<6;k++)boulder(s,[mid+(rng()-.5)*w,.425,.17],.736+.699*rng(),r.stone,k);
       }else{
        s.group(T(mid,0,0),()=>parapet(s,r,w,h,1.076,!low&&!open));
        if(!open&&j%2===0&&w>4.1&&map!==10){
         banner(s,[mid,h+.102,.794],0,r.cloth,h*.738,1.25,metalTone(r));
         s.rod([mid,h-.248,.371],[mid,h+.143,.879],.043,iron,Mat.Metal);
        }
       }
       if(j>0&&(map===0||map===4||map===10)){
        const tx=x+size*j/n;
        s.group(T(tx,0,-1.944),()=>turret(s,r,h+2.93+2*rng(),1.486,true));
       }
       if(!open&&w>4.35){
        for(const side of sides){
         const q=mid+side*(w*.5-.946);
         lantern(s,[q,h*.69,.761],r.light,1.156);
         s.rod([q,h*.692+.334,.447],[q,h*.692+.334,.781],.036,iron,Mat.Metal);
        }
       }
      }
     }
     x=next+2.874;
    }
    if(!open&&map!==3){
     s.group(T(-extent-.625,0,-.457),()=>turret(s,r,5.63+2.27*rng(),1.661,true));
    }else{
     s.group(T(-extent-.633,.016,-.81),()=>{
      s.lathe(O,[[0,1.613],[.513,1.592],[h+1,.858],[h+1.273,1.042]],r.stone,Mat.Stone,8);
      s.crystal([0,h+2.642,0],.551,2.638,r.light);
     });
    }
   }));
  }
 },undefined,0xffffff,1,'opaque',undefined,low?0:1);
 for(const a of gates){
  const yaw=gateYaw(a);
  if(a[1]>.01)stage.draw('gate-plinth'+r.roof,s=>{
   s.box([0,.495,0],[5.947,.991,2.067],r.stone,Mat.Masonry,.043);
   s.box([0,.978,0],[6.083,.044,2.184],r.trim,Mat.Stone,.01);
  },T(a[0]-.991*sin(yaw),0,a[2]-.991*cos(yaw),yaw,0,0,1,a[1],1));
  stage.draw('gate/'+r.roof,s=>keepGate(s,r),T(a[0]-.674*sin(yaw),a[1]-.052,a[2]-.674*cos(yaw),yaw));
 }
 if(map===6||overhead)return;
 stage.draw(key+'/outer',s=>{
  const rng=random(118+map);
  for(let side=0;side<4;side++){
   s.group(T(0,0,0,side*PI*.5),()=>{
    const n=low?14:27;
    for(let i=0;i<n;i++){
     const x=extent*((i+rng())/n*2.15-1.08);
     const z=-extent-3.882-rng()*8.776;
     const h=3.63+rng()*7.68;
     const fern=blend(r.tree,r.leaves,.621*rng());
     s.group(T(x,-1.68,z,TAU*rng()),()=>{
      if(map===0||map===1||map===2||map===4||map===10){
       if(map===4||i%4===0)pine(s,h,r.tree,map===4,i,true);
       else oak(s,h,i%3?fern:r.leaves,i,true);
      }else if(map===3||map===5||map===8||map===9){
       const color=blend(r.stone,r.roof,.56);
       rockSpire(s,O,1.976+rng()*2,h+2,color,false,i);
       if(map===3||map===9){
        s.group(T(0,h,0,0,rng()*1.14-.57),()=>s.crystal(O,.855,h,r.light,Mat.Crystal,5));
       }
      }else if(map===7){
       if(i%3===0)turret(s,r,h,1.372,false,false);
      }
     });
    }
   });
  }
 },undefined,0xffffff,1,'backdrop',undefined,low?0:1);
}
function metalTone(r:Region){return blend(r.metal,edge,.319)}

