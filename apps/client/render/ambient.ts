import type { Stage } from './pipeline';
import { type V,type M,type Sculpt,T,Mat,PI,TAU,O,UP,sin,cos,min,max,hypot,unit,scale,cross,sum,sub,random,point,lerp,segment,clamp,tint,blend } from './sculpt';
import type { Director } from './camera';
import {brass,cream,arc,ember,wood,iron} from './weapons';
const white=0xffffff;
export function contact(stage:Stage,p:V,r:number,alpha=.64,depth=r){
 stage.draw('contact',s=>s.ring(O,1,1,0x0f1022,Mat.Shadow,15),T(...p,0,0,0,r,1,depth),white,alpha,'translucent');
}
/** Camera-facing circular light scatter with a quadratic falloff. */
export function halo(stage:Stage,lens:Director,p:V,size:number,c:number,alpha=.38){
 const r=scale(lens.right,size),d=scale(lens.up,size),n=lens.forward;
 const m:M=[r[0],n[0],d[0],p[0],r[1],n[1],d[1],p[1],r[2],n[2],d[2],p[2]];
 stage.draw('halo',s=>s.ring(O,1,1,white,Mat.Halo,16),m,c,alpha,'add');
}
export function line(stage:Stage,a:V,b:V,width:number,c:number,alpha=.94){
 stage.draw('line',s=>s.lathe(O,[[0,1],[1,.7]],white,Mat.Mark,5,false,false),segment(a,b,width),c,alpha,'add');
}
export function band(stage:Stage,p:V,r:number,c:number,alpha=.89,thick=false,stripe=false){
 stage.draw('band'+Number(thick)+Number(stripe),s=>{
  s.ring(O,1,thick?.05:.009,white,stripe?Mat.Rune:Mat.Mark,68);
 },T(...p,0,0,0,r),c,alpha,'translucent');
}
export function mote(stage:Stage,p:V,size:number,c:number,alpha=1,stretch=1,yaw=0,pitch=0){
 stage.draw('star',s=>s.crystal(O,.61,2,white,Mat.Mark,4),T(...p,yaw,pitch,0,size,size*stretch,size),c,alpha,'add');
}
export function fire(stage:Stage,lens:Director,p:V,t:number,size=1,low=false){
 const x=p[0],y=p[1],z=p[2];
 for(let i=0;i<7;i++){
  const q=(i+1)*1.718,r=i===0?0:.18*size;
  const h=(i===0?1.06:.68)+.17*sin(q+t*4.52)+.114*cos(q*2.7+t*2.14);
  const a=T(x+sin(q)*r,y,z+cos(q)*r,q+t*.56,.175*cos(t*5+q),.09*sin(5*t+q),size*.229,size*h,size*.229);
  stage.draw('fire',s=>s.lathe(O,[[0,.46],[.173,.76],[.392,.62,.56,.14],[.686,.34,.34,-.16],[1,.016,.016,.273]],
   0xffce42,Mat.Fire,7,false,false,0xff3d1c),a);
 }
 const heat=.88+.094*sin(t*4.98)+.066*cos(t*8.34);
 halo(stage,lens,[x,y+.36*size,z-.07],1.28*size,0xff751f,.62*heat);
 halo(stage,lens,[x,y+.21*size,z-.147],.89*size,0xffca4e,.49*heat);
 for(let i=0;i<(low?7:29);i++){
  const progress=(.73205*i+t*(.193+.013*(i%13)))%1;
  const r=size*(.142+progress*.54);
  mote(stage,[x+sin(i*4.33+progress*3.58)*r,y+(.28+progress*1.86)*size,z+cos(i*3.7+t)*r],
   .0135*size,i%3===0?0xffdd94:0xff7b2c,1-progress,1.58,i,.47);
 }
}
export function embers(stage:Stage,lens:Director,p:V,t:number,range:number,count:number,weather:string){
 if(!weather)return;
 const snow=weather==='snow',rain=weather==='rain'||weather==='storm',wind=weather==='wind';
 const warm=weather==='embers'||weather==='cinders'||weather==='fireflies',petal=weather==='petals';
 const c=snow?0xdbedff:rain?0x9ec9ec:wind?0xf9fff9:petal?0xffb2bd:warm?0xff9a26:weather==='rift'?0xe47afc:0x9ce2ff;
 const period=range*2;
 const mod=(a:number,b:number)=>a-b*Math.floor(a/b);
 for(let i=0;i<count;i++){
  const h=mod((i*3.72+(rain?-14:snow?-1.27:warm?.778:-.52)*t),14)-1.5;
  const x=p[0]+mod(117.49*i-p[0]+sin(1.34*t+i)*.37+t*(wind?4.8:rain?1.1:.43),period)-range;
  const z=p[2]+mod(i*43.23-p[2]+sin(t*.72+i)*.69,period)-range;
  const y=h+(rain?0:.094*sin(t+i*4.7));
  const shine=.64+.29*cos(t*3.1+i*3.34);
  const size=rain?.015:snow?.029:petal?.042:.017;
  if((x-lens.eye[0])*lens.forward[0]+(z-lens.eye[2])*lens.forward[2]<.76)continue;
  if(rain)line(stage,[x,y,z],[x+.074,y-.64,z],.0058,c,.21);
  else if(wind)line(stage,[x,y,z],[x-.93,y+.082,z],.009,c,.173);
  else{
   mote(stage,[x,y,z],size,c,.78*shine,petal?1.57:1,i*1.4+t,petal?1.15:0);
   if(warm&&i%4===0)halo(stage,lens,[x,y,z],.113,c,.57*shine);
  }
 }
}
export function hearth(s:Sculpt){
 const rand=random(149);
 s.cylinder([0,.01,0],.523,.052,0x261b22,Mat.Stone,16);
 for(let i=0;i<13;i++){
  const k=TAU*i/13;
  s.group(T(.491*sin(k),.074,.491*cos(k),k),()=>{
   s.oval(O,[.128,.074+rand()*.041,.11],tint(0x696068,.84+rand()*.37),Mat.Stone,7,5,false);
  });
 }
 for(let i=0;i<8;i++){
  const k=TAU*i/8;
  const a:V=[.329*sin(k),.068,.329*cos(k)],b:V=[-.101*cos(k),.386+rand()*.091,.137*sin(k)];
  s.rod(a,b,.064,0x4d3021,Mat.Wood,.067,7);
  for(let j=0;j<3;j++){
   const u=lerp(a,b,.18+.18*j);
   s.rod(u,lerp(a,b,.21+.18*j),.069,0xff631e,Mat.Light,.069,7);
  }
 }
}
export function lantern(s:Sculpt,p:V,c=0xffb749,size=1){
 s.group(T(...p,0,0,0,size),()=>{
  s.lathe(O,[[-.209,.033],[-.145,.109],[-.119,.094],[.128,.126],[.179,.158],[.263,.043],[.292,.017]],iron,Mat.Metal,6);
  s.lathe(O,[[-.109,.099],[.113,.134]],tint(c,.73),Mat.Hot,6,false,true,c);
  for(let i=0;i<6;i++){
   const a=i*TAU/6;
   s.rod([sin(a)*.098,-.112,cos(a)*.098],[sin(a)*.137,.138,cos(a)*.137],.009,brass,Mat.Brass,.01,5);
  }
  for(const y of [-.126,.149])s.cylinder([0,y,0],y<0?.117:.158,.021,brass,Mat.Brass,6);
  s.group(T(0,.307,0,0,PI/2),()=>s.hoop(O,.038,.007,brass,Mat.Brass,8,4));
 });
}

