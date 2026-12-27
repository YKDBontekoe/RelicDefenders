import type { Director } from './camera';
import { atlas } from './camera';
import type { Stage,Environment } from './pipeline';
import { regions } from './regions';
import { type V, type Sculpt, Mat,T,PI,TAU,O,sin,cos,min,max,abs,hypot,sides,unit,scale,cross,sum,sub,random,point,lerp,segment,clamp,tint,blend,atan2 } from './sculpt';
import { arc,brass,cream,edge,ink,wood,steel,iron,cog,bolt,ember } from './weapons';
import { halo,band,mote,contact,lantern } from './ambient';
import { turret,parapet,pine,oak,tuft,banner,boulder,rockSpire,castle } from './landscape';
import { isle,furnace,armillary,chain,dais,wheel } from './machinery';
import { ogee } from './architecture';
const sizes=[2.476,2.284,2.857,2.445,2.613,2.288,1.869,2.177,2.579,2.388];
const hues=[0x679448,0x30784e,0x739c58,0xb67869,0xb0d0e7,0x673340,0x469791,0x695895,0x705160,0x8e539f];
const links=[[0,1],[0,2],[1,3],[2,4],[2,5],[3,6],[4,7],[5,8],[6,7],[7,8],[4,9],[3,9],[1,9],[6,9],[0,9]];
const sea=0x173558;

function field(x:number,z:number){
 let first=-100,second=-100,index=0,neighbor=1;
 const u=x+.217*sin(1.63*z+x)+.125*sin(z*5.31),v=z+.198*sin(x*2.813+z*.91);
 for(let i=0;i<atlas.length;i++){
  const p=atlas[i];
  const radial=hypot(u-p[0],v-p[2])/sizes[i];
  const fall=1-Math.pow(radial,1.612);
  if(fall>first){
   neighbor=index;index=i;second=first;first=fall;
  }else if(fall>second){
   neighbor=i;second=fall;
  }
 }
 const h=atlas[index][1];
 const edge=clamp(.5+(first-second)*2);
 const rough=.159*sin(u*3.1+v*1.527)*cos(3.21*v+u*.927)+.067*sin(9*u+v*2.23)+.039*sin(14*v+11*u);
 const land=min(h,h*(.144+.89*first+.154*(1-edge)))+rough;
 const r=regions[index];
 const base=blend(hues[neighbor],hues[index],edge);
 const sand=blend(0xedcf8c,r.stone,.314);
 const hills=blend(tint(base,.622),tint(base,1.263),clamp(.47+land*.328+rough));
 const coast=land<.065?blend(0x288e97,0x97e2b9,clamp((land+.184)*4.11)):sand;
 const color=blend(coast,hills,clamp((land-.127)*3.177));
 return {y:land,c:tint(color,1+.072*sin(x*27+z*13)+.061*sin(21*z+x*11)),index};
}
function relief(s:Sculpt){
 const resolve=(q:number)=>19*q-9.5;
 const n=s.detail?158:105;
 const fieldAt=(x:number,z:number)=>field(resolve(x),resolve(z));
 s.patch(n,n,(u,v)=>[resolve(u),max(-1.22,fieldAt(u,v).y),resolve(v)],(u,v)=>fieldAt(u,v).c,Mat.Floor);
 const rng=random(995);
 for(let i=0;i<(s.detail?1638:739);i++){
  const x=rng()*17-8.5,z=rng()*17-8.5;
  const {y,c,index}=field(x,z);
  if(y<-.329)continue;
  const p=atlas[index],r=regions[index];
  if(hypot(p[0]-x,p[2]-z)<1.17)continue;
  if(y<.075){
   boulder(s,[x,y-.046,z],.086+rng()*.187,blend(r.stone,r.trim),i);
  }else if(y>.25&&rng()>.44){
   if([3,5,8,9].includes(index)){
    const c1=rng()>.792?r.light:r.stone;
    if(rng()<.57)s.group(T(x,y-.027,z,rng()*TAU,rng()*.673),()=>s.crystal(O,.043+rng()*.062,.222+.463*rng(),c1,c1===r.light?Mat.Crystal:Mat.Stone));
    else boulder(s,[x,y,z],.083+rng()*.14,c,i);
   }else{
    const h=.173+rng()*.271;
    const silk=blend(r.tree,r.leaves,.157+rng()*.631);
    s.cylinder([x,y+.171*h,z],h*.052,h*.364,wood,Mat.Wood,5);
    if(index===4||index===6||rng()>.67){
     s.lathe([x,y,z],[[.045*h,.351*h],[.511*h,.218*h],[.478*h,.291*h],[h,.008]],tint(silk,.63),Mat.Leaf,6,false,true,index===4?0xdcffff:tint(silk,1.3));
    }else s.oval([x,y+.535*h,z],[.386*h,.462*h,.345*h],tint(silk,.695),Mat.Leaf,6,4,false,tint(silk,1.173));
   }
  }
 }
 const ridges:[[number,number],[number,number],number][]=[
  [[-5.49,-4.547],[-4.312,-5.192],.514],[[1.54,-2.146],[3.268,.767],.942],
  [[-2.67,4.611],[-1.284,5.641],.488],[[-6.479,-.392],[-7.024,2.232],.641],
  [[3.143,4.551],[5.314,5.157],.578],[[4.879,-.786],[6.615,.736],.614],
 ];
 for(const [[a,b],[c,d],size]of ridges){
  for(let i=0;i<16;i++){
   const k=i/15,x=a+(c-a)*k+.355*(rng()-.5),z=b+(d-b)*k+.336*(rng()-.5);
   const {y,index}=field(x,z);
   if(y<0)continue;
   const palette=regions[index];
   const q=size*(.431+.671*rng());
   rockSpire(s,[x,y-.257,z],q*.681,q*1.983,blend(palette.roof,palette.stone,.61),index===4,i+219);
  }
 }
 // Raised roads and bridge ropes trace the connected lands.
 for(const [a,b]of links){
  const u=atlas[a],v=atlas[b],m=lerp(u,v,.5);
  const mid=max(.62,field(m[0],m[2]).y+.137);
  function node(k:number):V{
   const p=lerp(u,v,k);
   const y=max(field(p[0],p[2]).y+.049,mid-.225-.312*abs(k-.5));
   p[1]=y;
   return p;
  }
  for(let j=2;j<23;j++){
   const p=node(j/24),q=node((j+1)/24);
   const water=field(p[0],p[2]).y<=.13;
   if(water)s.rod(p,q,.069,wood,Mat.Wood,.067,5);
   else s.rod(p,q,.034,0xecc087,Mat.Cloth,.033,5);
   if(j%2===0)bolt(s,p,.04,edge);
  }
 }
}
export function landmark(s:Sculpt,id:number){
 const r=regions[id];
 const rng=random(id*17);
 s.lathe(O,[[-.659,.922],[-.148,1.032],[-.071,.969],[0,.953]],blend(r.stone,r.turf),Mat.Stone,11,false,true,hues[id]);
 for(let j=0;j<7;j++){
  const a=TAU*(j+.63)/7,d=.972+.264*rng();
  boulder(s,[sin(a)*d,-.277,cos(a)*d],.15+rng()*.282,blend(r.turf,r.stone),j);
 }
 if(id===0){
  s.group(T(0,.034,.176,.517,0,0,.129),()=>castle(s,r,12,false));
 }else if(id===1){
  for(const d of sides)s.group(T(d*.51,0,.116,PI-.478*d,0,0,.215),()=>ogee(s,3.126,1.252,1.039,r.stone,r.trim));
  s.group(T(.014,.092,.592),()=>oak(s,1.453,0x8cb343,92));
  s.group(T(-.798,-.043,.623),()=>oak(s,1.15,r.leaves,23,true));
 }else if(id===2){
  s.group(T(.42,0,.217,PI+.643,0,0,.263),()=>turret(s,r,3.106,.868,false));
  s.box([-.214,.322,.41],[.766,.684,.633],r.trim,Mat.Stone,.014);
  s.lathe([-.214,.681,.41],[[0,.691,.594],[.355,.344,.051]],r.roof,Mat.Tile,4,false,true,r.roof,.785);
  s.group(T(-.317,.473,-.103,PI+.062,0,0,.171),()=>wheel(s,wood,brass,false));
 }else if(id===3){
  for(let i=0;i<11;i++){
   const k=TAU*i/11;
   s.group(T(.529*sin(k),.423,.55*cos(k),k,.286+rng()*.78),()=>{
    s.crystal(O,.142+.131*rng(),.958+.779*rng(),i%2?0xffbe6a:0xdf7962,Mat.Crystal,5);
   });
  }
  s.group(T(-.628,.769,.476,0,0,0,1.225),()=>lantern(s,O));
 }else if(id===4){
  for(let i=0;i<7;i++){
   const a=TAU*i/7;
   rockSpire(s,[.63*sin(a),-.09,.613*cos(a)],.354+rng()*.254,.868+rng()*.944,r.stone,true,i);
  }
  s.group(T(.08,.38,.237,0,0,0,.132),()=>turret(s,r,7.287,1.682,false));
 }else if(id===5){
  s.lathe(O,[[-.012,1.081],[.415,.767],[.775,.564],[.901,.609]],0x37283d,Mat.Stone,10);
  s.cylinder([0,.916,0],.581,.057,0xff6821,Mat.Lava);
  for(const i of [-1,0,1])s.group(T(i*.46,.518,.338-.563*abs(i),0,0,0,i===0?.139:.103),()=>furnace(s,r,false));
  for(let j=0;j<5;j++){
   const k=TAU*j/5;
   s.rod([.446*sin(k),.921,.446*cos(k)],[1.179*sin(k),.091,1.179*cos(k)],.073,ember,Mat.Light,.028,5);
  }
 }else if(id===6){
  s.group(T(.06,.388,.031),()=>isle(s,r,.885));
  s.group(T(-.98,.872,-.277),()=>isle(s,r,.399));
  s.group(T(.85,1.226,.694),()=>isle(s,r,.459));
 }else if(id===7){
  s.group(T(0,0,0,0,0,0,.297),()=>dais(s,r));
  s.group(T(0,1.256,0,0,0,0,.209),()=>armillary(s,false));
 }else if(id===8){
  for(const d of sides)s.group(T(d*.638,0,.283,0,0,0,.168),()=>turret(s,r,5.596,1.343,false));
  chain(s,[-.611,.852,.172],[0,.262,-.489],.068,steel);
  chain(s,[.611,.852,.172],[0,.262,-.489],.068,steel);
  s.crystal([0,.974,.251],.246,1.36,r.light);
 }else{
  s.group(T(0,.198,0,0,0,0,.196),()=>dais(s,r));
  s.group(T(0,1.058,0,.331,PI*.395),()=>{
   s.hoop(O,.637,.067,r.metal,Mat.Metal,20);
   s.hoop(O,.511,.054,0xbe62ff,Mat.Light,26);
  });
  s.crystal([0,1.044,0],.245,1.271,0xea9bfa);
 }
}
function chart(s:Sculpt){
 const c=0x47696c;
 for(const d of [8.982,9.161,9.844,10.041,12.41,12.47,15.123]){
  s.ring([0,.009,0],d,.019,c,Mat.Flat,192);
 }
 for(let j=0;j<128;j++){
  const k=j*TAU/128;
  s.group(T(0,.016,0,k),()=>{
   const large=j%16===0;
   const q=large?.816:j%4===0?.387:.145;
   const color=j%4===0?0xc1a772:0x8a928b;
   for(const d of sides){
    s.tri([0,0,9.111+q],[d*(large?.162:.021),0,9.156],[0,0,large?8.418:9.081],d<0?color:tint(color,.621),Mat.Flat);
   }
   if(large)s.rod([0,.008,10],[0,.008,17.245],.015,c,Mat.Flat,.015,4);
  });
 }
}
function ship(s:Sculpt){
 s.lathe(O,[[-.172,.081,.271],[.046,.139,.387],[.114,.137,.42]],wood,Mat.Wood,10,false,true,0xab7747);
 s.rod([0,.061,0],[0,.784,0],.022,wood,Mat.Wood,.013,6);
 s.rod([-.272,.711,0],[.263,.711,0],.014,wood,Mat.Wood);
 s.patch(7,6,(u,v)=>[(u-.5)*(.53+.165*v),.682-.391*v,.041+.11*sin(v*PI)],0xffdda2,Mat.Cloth);
 s.tri([0,.776,0],[0,.685,0],[.236,.743,0],ember,Mat.Banner);
}
export function continent(stage:Stage,camera:Director,e:Environment,selected:number){
 stage.draw('atlas ocean',s=>s.cylinder([0,-.268,0],74,.534,sea,Mat.Sea,64));
 stage.draw('chart',chart,undefined,0xffffff,1,'backdrop');
 stage.draw('mainland',relief,undefined,0xffffff,1,'opaque',undefined,e.low?0:1);
 for(const [id,p]of atlas.entries()){
  stage.draw('landmark/'+id,s=>landmark(s,id),T(...p),0xffffff,1,'opaque',undefined,e.low?0:1);
  if(id===selected){
   const t=e.time;
   const q:V=[p[0],p[1]+.15,p[2]];
   stage.draw('atlas target',s=>{
    s.ring(O,1.182,.058,0xffce61,Mat.Light,50);
    s.ring(O,1.302,.023,0xffd46b,Mat.Light,56);
    for(let i=0;i<10;i++){
     const a=i*TAU/10;
     s.group(T(sin(a)*1.309,0,cos(a)*1.309,a),()=>s.crystal(O,.067,.281,edge,Mat.Light));
    }
   },T(...q,t*.477));
   stage.light([p[0],p[1]+1.511,p[2]-.804],0xffb335,3.041,1.135);
   halo(stage,camera,[p[0],p[1]+.689,p[2]],2.176,0xffad43,.257);
   for(let j=0;j<14;j++){
    const a=TAU*j/14+t*.324;
    const k=(j*.863+t*.381)%1;
    mote(stage,[q[0]+sin(a),q[1]+1.831*k,q[2]+cos(a)],.079,edge,.742*(1-k));
   }
  }
 }
 for(let i=0;i<4;i++){
  const a=i*PI/2-.843+e.time*.036;
  const r=8.631+.129*cos(a*8);
  stage.draw('atlas clipper',ship,T(r*sin(a),.046+.018*sin(a*7),r*cos(a),a+PI/2,.081*sin(e.time*2),.093*cos(i+e.time)));
 }
}

