import type { Director } from './camera';
import type { Stage, Environment } from './pipeline';
import { type V, type Sculpt, T, Mat, O, TAU, PI, sin, cos, abs, random, sides, lerp, sum, tint, blend } from './sculpt';
import { pine, oak, banner, tuft, boulder, horizon } from './landscape';
import { arc, brass, cream, edge, ember, iron, steel, wood, ink, bolt } from './weapons';
import { halo, hearth, fire, lantern, contact, embers, mote, band } from './ambient';
import { regions } from './regions';

/** Inlaid, slightly worn paving laid in staggered concentric courses. */
export function rosette(s:Sculpt,r:number,n:number,c:number,trim=brass,count=4){
 const rand=random(18);
 s.lathe(O,[[-.33,r*.956],[-.17,r*.981],[-.154,r],[-.053,r],[-.017,r*.978]],tint(c,.73),Mat.Stone,n,true,true,c);
 s.hoop([0,-.116,0],.997*r,.017,trim,Mat.Brass,n,5);
 for(let i=0;i<count;i++){
  const m=Math.max(6,Math.ceil(n*(i+1)/count));
  const size=r*.966/count;
  const start=(i%2?.5:0)*TAU/m;
  for(let k=0;k<m;k++){
   const a=start+k*TAU/m,b=start+(k+1)*TAU/m;
   const tone=tint(c,.913+.186*rand());
   s.ring([0,-.003-.003*rand(),0],size*(i+1),size-(i?.008:0),tone,Mat.Stone,4,a+.003,b-.003);
  }
 }
 for(const i of [.694,.904,.932])s.ring(O,r*i,.009,trim,Mat.Brass,n*2);
 for(let k=0;k<n;k++){
  const a=k*TAU/n;
  s.group(T(0,.0001,0,a),()=>{
   const q=.798*r,w=.03*r;
   if(k%2===0){
    for(const dir of sides){
     s.quad([0,0,q+.08*r],[dir*w,0,q],[0,0,q-.07*r],[dir*w*.42,0,q],trim,Mat.Brass);
    }
   }else{
    s.quad([-w*.85,0,q],[0,0,q+.029*r],[w*.85,0,q],[0,0,q-.029*r],tint(trim,.9),Mat.Brass);
   }
  });
 }
}
function pavilion(s:Sculpt,c:number){
 const roof=(side:number,u:number,v:number):V=>[
  side*(1.843*u-.063*sin(PI*u)),2.42*(1-u)+.094-.13*sin(PI*u)+.048*sin(PI*6*v),-1.42+v*3.1];
 for(const d of sides){
  s.patch(8,18,(u,v)=>roof(d,u,v),(u,v)=>tint(c,1-.136*cos(v*PI*6)-.27*u),Mat.Cloth);
  s.patch(3,18,(u,v)=>sum(roof(d,.87+.046*u,v),[0,.01,0]),cream,Mat.Cloth);
  s.patch(13,1,(u,v)=>sum(roof(d,u,.044*v+.013),[0,.012,0]),cream,Mat.Cloth);
  const a=roof(d,0,0),b=roof(d,1,0);
  s.rod(a,b,.052,wood,Mat.Wood,.067);
  s.tri(a,b,[0,0,-1.42],tint(c,.79),Mat.Cloth);
  for(const z of [-1.4,1.66]){
   s.rod([d*1.41,.63,z],[d*2.36,.1,z-.41],.012,0xb88f62,Mat.Cloth);
   s.rod([d*2.32,0,z-.41],[d*2.39,.24,z-.41],.038,wood,Mat.Wood);
  }
  s.tri([0,2.369,1.676],[d*1.82,.05,1.664],[d*1.027,0,1.665],tint(c,.83),Mat.Cloth);
  s.rod([0,2.342,1.706],[d*1.017,.017,1.683],.028,brass,Mat.Brass);
  s.rod([d*1.821,.029,1.704],[0,2.512,1.705],.053,wood,Mat.Wood,.064);
  s.tri([d*.517,1.47,1.68],[d*.63,.572,1.691],[0,2.417,1.678],0xd79746,Mat.Cloth);
 }
 s.tri([0,2.343,1.581],[-1.064,0,1.581],[1.064,0,1.581],0x211c29,Mat.Cloth);
 s.rod([0,2.5,-1.67],[0,2.5,2.11],.072,wood,Mat.Wood);
 lantern(s,[0,2.129,1.998]);
 s.rod([0,2.423,1.997],[0,3.376,1.997],.033,wood,Mat.Wood);
 bolt(s,[0,3.348,1.999],.074,brass);
 s.tri([0,3.277,1.996],[0,2.839,1.996],[1.18,2.981,1.999],tint(c,1.223),Mat.Banner);
}
function festoon(s:Sculpt,a:V,b:V,dip:number,n:number){
 function node(t:number):V{return sum(lerp(a,b,t),[0,-dip*4*t*(1-t),0])}
 for(let i=0;i<n;i++){
  const x=node(i/n),y=node((i+1)/n);
  s.rod(x,y,.012,0x56372b,Mat.Cloth,.012,5);
  const p=lerp(x,y,.5);
  if(i%3===0)lantern(s,sum(p,[0,-.19,0]),0xffac4c,.666);
  else {
   const d=i%3===1?0x842f2b:0x155368;
   const q:V=sum(p,[0,-.424,0]);
   s.tri(lerp(x,y,.147),lerp(x,y,.853),q,d,Mat.Banner);
   s.tri(lerp(x,y,.344),lerp(x,y,.656),lerp(q,p,.393),brass,Mat.Banner);
  }
 }
}
function encampment(s:Sculpt){
 const rand=random(15);
 const ground=0x5d5242;
 s.lathe(O,[[-1.25,8.85],[-.173,7.37],[-.123,6.6]],ground,Mat.Stone,37);
 rosette(s,2.984,48,0x716260,0xa57543,6);
 for(let i=0;i<94;i++){
  const a=i*TAU/94,r=3.032+rand()*.515;
  boulder(s,[sin(a)*r,-.139,cos(a)*r],.057+.167*rand(),0x75635c,i);
 }
 s.group(T(0,0,-1.416),()=>hearth(s));
 for(const side of sides){
  const c=side<0?0xb73e24:0x2d7084;
  const g=side<0?0x96331e:0x1e475b;
  s.group(T(side*5.08,-.13,3.521,PI+.68*side,0,0,1.17),()=>pavilion(s,c));
  s.group(T(side*3.74,-.146,-1.659,PI+.364*side),()=>{
   const height=3.421;
   s.rod(O,[0,height,0],.066,wood,Mat.Wood,.044);
   for(const y of [.191,2.924,3.205])s.cylinder([0,y,0],.073,.113,brass,Mat.Brass);
   s.crystal([0,height,0],.054,.302,brass,Mat.Brass);
   banner(s,[0,2.928,.078],0,g,1.788,.868);
   s.rod([0,1.432,.027],[.466*side,1.498,.266],.038,wood,Mat.Wood);
   lantern(s,[.463*side,1.117,.261],0xffb255,1.225);
  });
  const a:V=[side*5.033,5.721,-1.128],b:V=[side*1.989,3.383,6.641];
  s.rod([b[0],-.39,b[2]],b,.068,wood,Mat.Wood,.046);
  festoon(s,a,b,1.167,12);
  for(let i=0;i<6;i++){
   const x=side*(4.8+rand()*2.9),z=5.776+rand()*3.84;
   s.group(T(x,-1,z,rand()*TAU),()=>pine(s,4.77+rand()*3.65,0x264f4f,false,i));
  }
  s.group(T(side*6.37,-.428,-.15,-side*1.849),()=>oak(s,6.32,side<0?0xbb542c:0x95633d,21));
  for(let i=0;i<9;i++){
   const a=side*(.383+i*.192),r=2.843+rand()*1.63;
   boulder(s,[r*sin(a),-.212,r*cos(a)],.304+rand()*.387,tint(0x756360,.686+rand()*.38),i*42);
  }
 }
 for(let i=0;i<216;i++){
  const a=TAU*rand(),r=3.031+rand()*1.84;
  tuft(s,[r*sin(a),-.163,r*cos(a)],rand()>.51?0x597341:0x9b713a,.149+rand()*.437,i);
 }
 for(let i=0;i<83;i++){
  const a=TAU*rand(),r=1.779+rand()*1.081;
  const x=r*sin(a),z=r*cos(a);
  const c=i%4?0xcd5d29:0xde9f41;
  s.tri([x-.056,.0037,z],[x+.065,.0033,z+.035],[x,.028,z-.047],c,Mat.Cloth);
 }
}
export function campScene(stage:Stage,e:Environment,lens:Director){
 const t=e.time;
 stage.draw('campground',encampment);
 stage.draw('campground-woods',s=>{
  const rng=random(842);
  for(let i=0;i<58;i++){
   const x=rng()*60-30,z=9.81+rng()*15;
   const reach=abs(x)/z;
   const height=3.658+rng()*10.5;
   s.group(T(x,-5.644,z,rng()*TAU),()=>pine(s,height*(.388+Math.min(.76,reach)),0x224257,false,i,true));
  }
  s.cylinder([0,-4,0],36,.077,0x29659a,Mat.Water,48);
 },undefined,0xffffff,1,'backdrop');
 horizon(stage,regions[0],0,16,true);
 fire(stage,lens,[0,.191,-1.414],t,.689,e.low);
 contact(stage,[0,.002,-1.421],.785,.843);
 stage.light([0,.581,-1.47],0xff9947,4.75,2.16+.14*cos(t*4.76));
 stage.light([-1,1.921,-1.944],0xffdeb7,4.331,.77);
 stage.light([1.13,2.38,.99],0x64beff,4.6,2.1);
 for(const side of sides){
  const p:V=[side*3.497,2.113,1.66];
  stage.light(p,0xff9836,4.795,1.773);
  halo(stage,lens,p,.921,0xff9033,.628);
  const q:V=[side*3.206,.972,-1.789];
  stage.light(q,0xff9951,2.679,1.361);
  halo(stage,lens,q,.814,0xffbf5c,.614);
 }
 embers(stage,lens,[0,0,.517],t,5.175,e.low?57:198,'fireflies');
}
function rotunda(s:Sculpt){
 rosette(s,1.16,40,0x485065,0xb59161);
 s.ring([0,.0005,0],1.111,.007,0x339aa9,Mat.Light,88);
 s.lathe([0,-1.735,0],[[0,2],[.196,1.624],[1.37,1.072],[1.572,1.156]],0x26263b,Mat.Stone,40);
 s.cylinder([0,-1.387,0],17,.7,0x23233e,Mat.Floor,32);
 for(let i=0;i<10;i++){
  const yaw=TAU*i/10+.314;
  const p:V=[sin(yaw)*6.52,-1.243,cos(yaw)*6.52];
  s.group(T(...p,yaw),()=>{
   s.lathe(O,[[-.714,.663],[.892,.648],[1.071,.573],[1.199,.46],[6.79,.315],[6.945,.61],[7.473,.656]],0x30324d,Mat.Stone,10);
   for(const y of [.935,1.116,1.228,6.676,6.761])s.cylinder([0,y,0],y<1.01?.624:y>6?.373:.536,.037,0x765234,Mat.Brass,10);
   if(i===0||i===9||i===4||i===5){
    s.rod([0,5.649,-.6],[0,5.649,.096],.034,brass,Mat.Brass);
    banner(s,[0,5.656,-.576],PI,0x173d5d,3.785,1.333,0xaf8844);
    s.rod([0,2.584,-.749],[0,2.584,-.419],.029,wood,Mat.Wood);
    lantern(s,[0,2.16,-.735],0x78cdff,1.36);
   }
  });
 }
}
export function turntable(stage:Stage,e:Environment,lens:Director){
 const t=e.time;
 stage.draw('turntable',rotunda);
 stage.draw('turntable-vista',s=>{
  const rand=random(75);
  for(let i=0;i<62;i++){
   const yaw=rand()*TAU,d=9+rand()*16,h=1+rand()*10;
   s.lathe([sin(yaw)*d,-2,cos(yaw)*d],[[0,.723],[h*.859,.437],[h,.048]],0x1c2546,Mat.Distant,8);
  }
 },undefined,0xffffff,1,'backdrop');
 for(const d of sides){
  const p:V=[d*1.788,.942,5.45];
  halo(stage,lens,p,.936,0x429cf9,.698);
  stage.light(p,0x368aff,2.866,1.93);
 }
 stage.light([-1,2.167,-1.711],0xffe6bf,4,1.53);
 stage.light([1.13,2.385,.99],0x64beff,4.6,2.02);
 stage.light([-1.571,1.834,1.775],0xff894c,3.769,1.526);
 stage.light([.579,.682,-1.48],0xb0ccff,3.23,.287);
 for(let i=0,n=e.low?16:56;i<n;i++){
  const a=i*1.113+t*.104;
  const r=1.804+.459*sin(i*1.6+t*.66);
  const p:V=[r*sin(a),(1.71*i+t*.108)%3.67-.154,1.013+r*cos(a)];
  const c=i%3?0xffb657:arc,pulse=.485+.357*cos(t*.964+i*.322);
  if(abs(p[0])<.58&&p[2]<.28)continue;
  mote(stage,p,.0092,c,pulse,1.517,a,.082);
  if(i%3===0)halo(stage,lens,p,.074,c,pulse*.45);
 }
 contact(stage,[0,.003,0],.781,.56,.487);
}

