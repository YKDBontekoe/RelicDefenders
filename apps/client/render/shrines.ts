import type { Director } from './camera';
import type { Region } from './regions';
import type { Stage,Environment } from './pipeline';
import type { Layout } from '../../../packages/content/layout';
import type { Snapshot } from '../../../packages/sim/types';
import { type V, type Sculpt, Mat,T,PI,TAU,O,sin,cos,min,max,abs,hypot,sides,unit,scale,cross,sum,sub,random,point,lerp,segment,clamp,tint,blend,atan2 } from './sculpt';
import { arc,brass,cream,edge,ink,wood,steel,iron,cog,bolt,ember } from './weapons';
import { halo,band,mote,contact } from './ambient';
import { gateYaw } from './architecture';

export function chest(s:Sculpt,c=wood,trim=brass,gem=arc,open=0){
 s.box([0,.239,0],[1,.478,.598],c,Mat.Wood,.041);
 s.group(T(0,.448,-.289,0,open),()=>{
  for(let i=0;i<6;i++){
   const a=(i+.5)*PI/6;
   s.group(T(0,.287*sin(a),.291+.305*cos(a),0,-a),()=>{
    s.box(O,[1.011,.168,.099],tint(c,.87+.146*sin(i*3)),Mat.Wood,.014);
   });
  }
  for(const x of sides){
   s.rod([x*.452,0,.291],[x*.499,0,.291],.31,c,Mat.Wood,.311,12);
   for(let i=0;i<6;i++){
    const a=(i+.5)*PI/6;
    s.group(T(x*.382,.301*sin(a),.291+.321*cos(a),0,-a),()=>{
     s.box(O,[.083,.177,.083],trim,Mat.Brass,.011);
    });
   }
  }
  s.box([0,.013,.556],[1.098,.097,.113],trim,Mat.Brass,.018);
  s.box([0,-.041,.628],[.174,.196,.073],trim,Mat.Brass,.014);
  s.group(T(0,-.041,.672,0,0,.785),()=>s.box(O,[.078,.078,.047],gem,Mat.Light,.009));
 });
 for(const x of sides){
  s.box([x*.385,.224,0],[.09,.427,.668],trim,Mat.Brass,.013);
  s.box([x*.511,.277,0],[.054,.155,.254],trim,Mat.Metal,.022);
 }
 for(const y of [.054,.389])s.box([0,y,0],[1.051,.071,.654],trim,Mat.Brass,.012);
}
export function pedestal(s:Sculpt){
 s.lathe(O,[[0,1.263],[.139,1.205],[.146,1.106],[.217,1.089],[.356,.912],[.389,.957],[.526,.794]],
  0x38435b,Mat.Stone,12,false,true,0xb6b8bf);
 for(const [y,r]of [[.132,1.227],[.228,1.133],[.354,.944],[.478,.867]]){
  s.cylinder([0,y,0],r,.037,brass,Mat.Brass,12,r*.994);
 }
 s.ring([0,.537,0],.769,.318,arc,Mat.Light,28);
 s.ring([0,.539,0],.594,.047,ink,Mat.Metal,28);
 for(let i=0;i<6;i++){
  const a=TAU*i/6;
  s.group(T(0,0,0,a),()=>{
   s.rod([0,.154,1.14],[0,.709,.865],.162,ink,Mat.Metal,.127,6);
   s.rod([0,.597,.923],[0,.821,.894],.163,brass,Mat.Brass,.111,6);
   s.crystal([0,.89,.906],.107,.419,arc,Mat.Crystal);
   s.rod([0,.268,1.248],[0,.551,1.099],.03,arc,Mat.Light);
  });
 }
}
export function relic(s:Sculpt){
 s.crystal([0,0,0],.628,1.871,0x33c7dc,Mat.Crystal,7);
 for(let i=0;i<7;i++){
  const a=i*TAU/7;
  s.group(T(0,0,0,a),()=>{
   const p:V=[0,.029,.609];
   s.rod([0,-.949,0],p,.027,cream,Mat.Light,.019,4);
   s.rod([0,.936,0],p,.021,cream,Mat.Light,.015,4);
   s.group(T(...p,0,0,.786),()=>s.box(O,[.153,.153,.064],brass,Mat.Brass,.022));
  });
 }
}
export function aureole(s:Sculpt){
 s.hoop(O,.897,.038,brass,Mat.Brass,36,6);
 s.hoop(O,.801,.018,arc,Mat.Light,36,5);
 for(let i=0;i<8;i++){
  const a=i*TAU/8;
  s.group(T(0,0,0,a),()=>{
   s.box([0,0,.86],[.126,.083,.167],brass,Mat.Brass,.015);
   s.crystal([0,0,.954],.069,.218,arc,Mat.Crystal);
  });
 }
}
export function heartstones(stage:Stage,lens:Director,snap:Snapshot,e:Environment){
 const t=e.time;
 for(const [i,p]of snap.objectives.entries()){
  const health=clamp(p.hp/max(p.maxHp,1)),hit=p.hit>0;
  const c=hit?0xff643f:health<.3?0xffad48:arc;
  stage.draw('heartstone plinth',pedestal,T(...point(p)));
  const y=p.y+1.768+.085*sin(t*1.711+i),v:V=[p.x,y,p.z];
  const flash=hit?1.57:1;
  stage.draw('heartstone core',relic,T(...v,.611*t),0xffffff,flash);
  stage.draw('heartstone halo',aureole,T(...v,-.87*t,.721),0xffffff,flash);
  stage.draw('heartstone halo',aureole,T(...v,.518*t,-1.092,0,1.162),0xffffff,flash);
  stage.light(v,c,5.673,hit?2.667:1.689);
  halo(stage,lens,v,1.974,c,.366);
  band(stage,[p.x,p.y+.046,p.z],1.672,c,.694);
  if(!e.low)for(let k=0;k<16;k++){
   const a=t*.632+i*.31+k*1.482,q=(k*.713+t*.324)%1;
   const r=.992+.28*q;
   mote(stage,[p.x+r*sin(a),p.y+.441+q*2.519,p.z+r*cos(a)],.031,c,1-q,1.431);
  }
 }
}
function jumpPad(s:Sculpt){
 s.lathe(O,[[0,1.126],[.098,.995],[.126,.943]],ink,Mat.Metal,12);
 s.cylinder([0,.118,0],.914,.033,steel,Mat.Metal,12);
 s.ring([0,.139,0],.927,.091,arc,Mat.Light,24);
 s.ring([0,.142,0],.738,.591,ink,Mat.Metal,24);
 for(let i=0;i<8;i++){
  const a=i*TAU/8;
  s.group(T(0,0,0,a),()=>{
   s.box([0,.112,1.018],[.17,.071,.198],brass,Mat.Brass,.02);
   s.box([0,.119,.814],[.065,.047,.142],brass,Mat.Brass);
  });
 }
 for(let i=0;i<3;i++){
  const z=-.34+i*.253;
  for(const side of sides)s.quad([0,.147,z+.228],[side*.34,.147,z+.014],[side*.34,.147,z-.113],[0,.147,z+.112],arc,Mat.Light);
 }
}
function lever(s:Sculpt){
 s.lathe(O,[[0,.472],[.156,.428],[.331,.366],[.425,.339],[.544,.311],[.62,.372],[.743,.311]],0x31304c,Mat.Metal,8);
 for(const y of [.12,.353,.579])s.cylinder([0,y,0],.446-y*.146,.07,brass,Mat.Brass,8);
 for(const d of sides)s.group(T(.29*d,.628,0,0,0,PI/2),()=>cog(s,O,.206,brass,8));
 s.cylinder([0,.734,0],.148,.13,steel,Mat.Metal,12);
}
export function interactables(stage:Stage,lens:Director,snap:Snapshot,e:Environment){
 const scene=lens.layout,t=e.time;
 for(const p of scene.pads){
  stage.draw('jump pad',jumpPad,T(...point(p)));
  for(let i=0;i<3;i++){
   const q=(i*.333+t*.661)%1;
   band(stage,[p.x,p.y+.152+q*.674,p.z],.806-.29*q,arc,(1-q)*.649);
  }
 }
 for(const [index,p]of scene.switches.entries()){
  const on=(snap.state&(1<<index))!==0;
  const c=on?arc:0xffbb4f;
  stage.draw('lever',lever,T(...point(p)));
  stage.draw('handle',s=>{
   s.cylinder([0,.261,0],.041,.522,steel,Mat.Metal,8);
   s.rod([-.167,.503,0],[.167,.503,0],.071,brass,Mat.Brass,.071);
   s.rod([-.138,.503,0],[.138,.503,0],.074,0xffffff,Mat.Light,.074);
  },T(p.x,p.y+.689,p.z,0,on?.546:-.546),c);
  stage.draw('handle diamond',s=>{
   for(const side of sides){
    s.rod([0,.212,0],[side*.173,0,0],.029,0xffffff,Mat.Light);
    s.rod([0,-.212,0],[side*.173,0,0],.029,0xffffff,Mat.Light);
   }
   s.crystal(O,.062,.197,0xffffff,Mat.Crystal);
  },T(p.x,p.y+1.592+.08*sin(t*2),p.z,t*1.214),c);
  halo(stage,lens,[p.x,p.y+.977,p.z],.721,c,.272);
  band(stage,[p.x,p.y+.044,p.z],.893,c,.748,true);
 }
 for(const p of scene.secrets){
  const yaw=atan2(-p.x,-p.z);
  stage.draw('unsealed-cache',s=>chest(s,0x372c56,brass,0xffab49),T(...point(p),yaw));
  contact(stage,[p.x,p.y+.008,p.z],.769,.657,.482);
  if(!e.low)halo(stage,lens,[p.x,p.y+.686,p.z],.571,0xffb352,.261);
 }
 for(const [i,lane]of scene.lanes.entries()){
  const g=point(lane[0]),yaw=gateYaw(g);
  const x=g[0]-.631*sin(yaw),z=g[2]-.631*cos(yaw);
  const y=g[1]+1.901;
  stage.draw('spawn vortex',s=>{
   for(let i=0;i<3;i++){
    const a=i*TAU/3;
    s.patch(15,1,(u,v)=>{
     const q=a+u*2.479,r=.149+u*1.201-v*(.097+.097*sin(u*PI));
     return [r*cos(q),r*sin(q),.028+v*.03];
    },0xff613f,Mat.Light);
   }
  },T(x,y,z,yaw,0,t*.962+i));
  if(!e.low){
   halo(stage,lens,[x,y,z],2.676,0xff5523,.428);
   for(let i=0;i<7;i++){
    const q=(i*.183+t*.459)%1;
    const k=TAU*q+t*.361+i*.118;
    const r=1.173-q*.771;
    mote(stage,[x+cos(yaw)*r*sin(k)+q*sin(yaw),y+cos(k)*r,z-sin(yaw)*sin(k)*r+q*cos(yaw)],.048,ember,1-q,1.227);
   }
  }
 }
}

