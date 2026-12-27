import type { Director } from './camera';
import type { Region } from './regions';
import type { Stage,Environment } from './pipeline';
import type { Layout } from '../../../packages/content/layout';
import type { Snapshot } from '../../../packages/sim/types';
import { type V, type Sculpt, Mat,T,PI,TAU,O,sin,cos,min,max,abs,hypot,sides,unit,scale,cross,sum,sub,random,point,lerp,segment,clamp,tint,blend,atan2 } from './sculpt';
import { arc,brass,cream,edge,ink,wood,steel,iron,cog,bolt,ember } from './weapons';
import { halo,band,mote,contact,lantern } from './ambient';
import { turret,parapet,pine,oak,tuft,banner,boulder,rockSpire } from './landscape';
import { castle } from './landscape';
import { ogee } from './architecture';

export function wheel(s:Sculpt,c=wood,metal=brass,detail=true){
 for(const d of sides){
  s.group(T(0,0,d*.383,0,PI*.5),()=>{
   s.hoop(O,2.739,.151,c,Mat.Wood,24,6);
   s.hoop([0,d*.112,0],2.667,.062,metal,Mat.Brass,24,5);
   if(detail)s.hoop(O,2.1,.053,c,Mat.Wood,24,5);
  });
 }
 s.rod([0,0,-.96],[0,0,.842],.289,iron,Mat.Metal,.291,12);
 s.group(T(0,0,.618,0,PI*.5),()=>cog(s,O,.686,metal,11,.176));
 for(let k=0;k<24;k++){
  const a=k*TAU/24;
  s.group(T(0,0,0,0,0,a),()=>{
   if(k%2===0)for(const d of sides){
    s.box([0,1.52,d*.332],[.206,2.518,.149],c,Mat.Wood,.029);
    if(detail)bolt(s,[0,2.621,d*.524],.099,metal);
   }
   s.box([0,2.826,0],[.158,.587,1.043],tint(c,.871+.167*cos(k)),Mat.Wood,.037);
   if(detail)s.box([0,3.019,0],[.203,.091,1.081],iron,Mat.Metal,.024);
  });
 }
}
export function cart(s:Sculpt){
 s.box([0,.561,0],[1.632,.374,2.052],iron,Mat.Metal,.084);
 for(const d of sides)for(const side of sides){
  s.rod([d*.628,.34,.621*side],[d*.875,.34,.621*side],.341,steel,Mat.Metal,.341,10);
  s.rod([d*.846,.34,.621*side],[d*.923,.34,.621*side],.127,brass,Mat.Brass,.127,8);
 }
 s.lathe([0,.616,0],[[0,.771,.913],[.834,.961,1.127]],wood,Mat.Wood,8,false,true,0xbd8753);
 for(const y of [.737,1.419])s.cylinder([0,y,0],.868+y*.164,.108,brass,Mat.Brass,8);
 for(let i=0;i<7;i++){
  const k=TAU*i/7;
  s.group(T(.518*sin(k),1.552,.528*cos(k),k,.221+i*.046),()=>s.crystal(O,.206,1.368+.283*sin(k*7.7),0xff8a66));
 }
 lantern(s,[0,1.14,1.143],0xffb459,1.435);
}
export function armillary(s:Sculpt,detail=true,c=0xa79dff){
 s.oval(O,[.937,.937,.937],c,Mat.Crystal,16,10,false,0xeee3ff);
 for(let i=0;i<4;i++){
  const k=i*.921;
  s.group(T(0,0,0,k,.483+i*.526),()=>{
   const r=1.714+i*.455;
   s.hoop(O,r,.078,brass,Mat.Brass,32,6);
   if(detail){
    s.hoop(O,r+.091,.027,c,Mat.Light,32,4);
    for(let j=0;j<20;j++){
     const a=TAU*j/20;
     s.group(T(r*sin(a),0,r*cos(a),a),()=>s.box(O,[.042,.157,.344],i%2?edge:brass,Mat.Metal));
    }
   }
   s.oval([0,0,r],[.264,.264,.264],i%2?arc:0xffae53,Mat.Crystal,8,7);
  });
 }
}
export function furnace(s:Sculpt,r:Region,detail=true){
 s.lathe(O,[[-.38,1.893],[1.433,1.762],[2.774,1.593],[3.449,1.921],[4.29,1.13],[8.49,.852],[8.815,1]],
  0x39293b,Mat.Stone,12,false,true,0x734541);
 for(const [y,r]of [[.393,1.981],[2.861,1.93],[3.436,2.071],[5.342,1.27],[7.83,1.167],[8.659,1.233]]){
  s.cylinder([0,y,0],r,.238,iron,Mat.Metal,12);
  s.cylinder([0,y+.021,0],r+.043,.059,0xd18a43,Mat.Brass,12);
 }
 for(let i=0;i<8;i++){
  const k=i*TAU/8;
  s.group(T(0,0,0,k),()=>{
   s.box([0,1.643,1.723],[.426,1.741,.223],0xff511f,Mat.Hot,.034);
   if(detail)s.rod([0,3.763,1.614],[0,7.879,.929],.083,steel,Mat.Metal,.074);
  });
 }
 s.cylinder([0,8.872,0],.904,.13,ember,Mat.Hot,12);
 s.lathe([0,8.892,0],[[0,.719],[.793,.511],[1.859,.063]],0xffbc2f,Mat.Fire,7,false,true,ember);
}
export function windmill(s:Sculpt,c=0xf5c775){
 for(let i=0;i<4;i++){
  s.group(T(0,0,0,0,0,i*PI*.5),()=>{
   s.rod(O,[0,3.385,0],.098,wood,Mat.Wood,.06,7);
   s.quad([.106,.738,0],[.096,3.317,0],[.829,3.211,.148],[.397,1.014,.146],c,Mat.Cloth);
   s.quad([.113,2.63,.133],[.141,2.869,.118],[.736,2.798,.179],[.702,2.546,.188],0x275f69,Mat.Cloth);
   s.rod([0,3.331,0],[.891,3.181,.194],.042,wood,Mat.Wood,.042,6);
  });
 }
 s.rod([0,0,-.64],[0,0,.317],.238,brass,Mat.Brass,.213,10);
 s.oval([0,0,.319],[.191,.191,.177],arc,Mat.Crystal,8,6);
}
export function chain(s:Sculpt,a:V,b:V,width:number,c=steel,links=0){
 const n=links||Math.max(4,Math.floor(hypot(...sub(a,b))/(width*2.941)));
 const delta=scale(sub(b,a),1/n);
 const len=hypot(...delta);
 const yaw=atan2(delta[0],delta[2]),pitch=-atan2(delta[1],hypot(delta[0],delta[2]));
 for(let i=0;i<n;i++){
  const q=sum(a,scale(delta,i+.5));
  s.group(T(...q,yaw,pitch,i%2?PI*.5:0,width,width,len*.747),()=>{
   s.hoop(O,1,.247,i%2?c:tint(c,1.21),Mat.Metal,9,5);
  });
 }
}
export function isle(s:Sculpt,r:Region,size:number,detail=false){
 s.group(T(0,0,0,0,0,0,size),()=>{
  s.lathe(O,[[-1.537,.043],[-.882,.421],[-.276,.945],[-.072,1.032],[0,.971]],0x30374f,Mat.Stone,11,false,true,r.stone);
  s.cylinder([0,.038,0],.954,.117,r.turf,Mat.Floor,11,.936);
  s.group(T(.27,0,.19,1.87),()=>turret(s,r,1.096,.263,detail));
  s.group(T(-.485,0,.469,1.175),()=>turret(s,r,.78,.214,detail));
  for(let i=0;i<8;i++){
   const k=i*TAU/8;
   if(i%2)s.group(T(.733*sin(k),.074,.678*cos(k)),()=>pine(s,.457+.264*sin(7*k),r.tree,false,i,true));
   s.crystal([.95*sin(k),-.31,.95*cos(k)],.057,.487,r.light,Mat.Crystal);
  }
 });
}
export function dais(s:Sculpt,r:Region){
 s.lathe(O,[[-.95,2.443],[.279,2.4],[.435,1.763],[.683,1.737],[.721,1.433],[1.992,1.145],[2.338,1.449]],
  r.stone,Mat.Stone,16,false,true,r.trim);
 s.hoop([0,.649,0],1.713,.122,r.metal,Mat.Brass,24,6);
 s.hoop([0,2.36,0],1.491,.082,r.metal,Mat.Brass,24,6);
 for(let i=0;i<5;i++){
  const k=i*TAU/5;
  s.group(T(1.479*sin(k),1.746,1.479*cos(k),k,-.314),()=>{
   s.cylinder(O,.273,2.651,r.trim,Mat.Stone,6,.192);
   s.cylinder([0,1.249,0],.298,.122,r.metal,Mat.Brass,6);
   s.crystal([0,1.644,0],.197,.879,r.light,Mat.Crystal);
  });
 }
}


/** Map-specific backdrop and animated mechanics use the simulation state bits.
 * Nothing here is an extra solid inside the build volume. */
export function machines(stage:Stage,camera:Director,e:Environment,r:Region,snap:Snapshot,overhead:boolean){
 const map=snap.map,layout=camera.layout,b=layout.bounds,t=e.time;
 const state=snap.state,side=(state&1)?1:-1;
 if(map===10)return;
 const key='mechanic/'+map+'/'+state;
 const fixed='mechanic/'+map;
 const low=e.low?0:1;
 if(map===0){
  // The western portcullis is suspended from the keep, just over the lane.
  // Show dropping teeth at the turn when diverted, fading as players approach.
  if(overhead)return;
  const gate:V=[-12.14,side>0?.671:3.568,11.924];
  const distance=hypot(camera.eye[0]-gate[0],camera.eye[2]-gate[2]);
  const alpha=clamp((distance-1.189)/2.561,.079,1);
  stage.draw(fixed+'portcullis',s=>{
   for(let j=0;j<7;j++){
    const x=(j-3)*.569;
    s.box([x,1.572,0],[.133,3.124,.197],iron,Mat.Metal,.021);
    s.rod([x,.11,0],[x,-.531,0],.172,r.metal,Mat.Metal,.013,4);
    for(const y of [.544,1.69,2.822])bolt(s,[x,y,-.132],.078,r.metal);
   }
   for(const y of [.542,1.69,2.822])s.box([0,y,0],[3.854,.137,.231],iron,Mat.Metal,.03);
  },T(...gate,2.079),0xffffff,alpha,alpha<1?'translucent':'opaque');
  if(!overhead)stage.draw(key+'keep',s=>{
   for(const x of sides){
    s.group(T(x*6.272,-.612,b+4.873),()=>turret(s,r,8.769,1.914,true));
    s.group(T(x*17.606,-.614,b+4.371),()=>turret(s,r,6.875,1.694,true));
   }
   s.group(T(0,.962,b+5.712,PI),()=>parapet(s,r,12.113,5.092,2.72));
   // The west hoist is braced against the keep. Both chains are
   // anchored to its axle and reach the raised or dropped portcullis.
   s.group(T(gate[0],6.891,gate[2],2.079),()=>{
    s.box(O,[4.829,.347,.671],wood,Mat.Wood,.041);
    for(const d of sides){
     const x=1.632*d;
     s.box([x,0,0],[.261,.463,.779],iron,Mat.Metal,.032);
     s.rod([x-.279,-.198,0],[x+.312,-.198,0],.204,r.metal,Mat.Metal,.205);
     s.rod([x,0,0],[x,-1.774,-5.13],.131,r.metal,Mat.Metal,.131);
     s.rod([x,0,.146],[x,-.448,-5.13],.159,wood,Mat.Wood,.161);
     s.rod([x,-.389,-5.13],[x,-2.588,-5.13],.171,wood,Mat.Wood,.17);
     chain(s,[x,-.227,0],[x,gate[1]-3.908,0],.066,iron);
     lantern(s,[d*2.206,-.519,0],0xffbd5f,1.173);
    }
   });
   s.group(T(-16.66,4.489,14.412,2.079),()=>{
    s.box(O,[4.176,.762,1.276],r.stone,Mat.Masonry,.086);
    s.rod([-1.612,0,0],[-1.612,-1.734,-6.483],.337,r.stone,Mat.Stone,.304);
    s.rod([1.612,0,0],[1.612,-1.734,-6.483],.337,r.stone,Mat.Stone,.304);
    s.rod([-1.612,0,0],[-2.116,1.781,-7.786],.053,iron,Mat.Metal,.051);
    s.rod([1.612,0,0],[1.412,1.781,-7.786],.053,iron,Mat.Metal,.051);
   });
  },undefined,0xffffff,1,'opaque',undefined,low);
  return;
 }
 if(map===1){
  if(!overhead)stage.draw(fixed+'temple',s=>{
   const rng=random(261);
   for(const sign of sides){
    s.group(T(sign*13,-.65,b+5),()=>oak(s,18.769,r.leaves,332));
    s.group(T(sign*8,.0,b+2.112,-.23*sign,0,0,1.94),()=>ogee(s,3.881,1.786,.98,r.stone,r.trim));
    for(let i=0;i<7;i++){
     const x=sign*(6+i*2.761);
     s.group(T(x,-1,-b-1.871,rng()*TAU,rng()*.16),()=>{
      const h=4.713+rng()*4.21;
      s.cylinder([0,h*.5,0],.981,h,r.stone,8===i?Mat.Tile:Mat.Stone,8,.694);
      s.cylinder([0,h-.215,0],1.173,.627,r.trim,Mat.Stone,8);
      boulder(s,[0,h+.104,0],1.06,r.tree,i);
      if(i%3===0)oak(s,5.423,r.leaves,i,true);
     });
    }
   }
  },undefined,0xffffff,1,'backdrop',undefined,low);
  stage.draw(key,s=>{
   const rng=random(172);
   for(let i=0;i<7;i++){
    const p:V=[-8+i*.223,.051,9.362+.163*rng()];
    const path:V[]=[];
    for(let k=0;k<11;k++){
     const u=k/10;
     path.push([p[0]-(4.72+6.142*Number(side>0))*u,
      p[1]+.077*cos(k*2.157+i)+.263*sin(PI*u)+3.916*u*u,p[2]+.187*sin(9*u+i)]);
    }
    s.line(path,.128+.071*rng(),i%2?r.tree:0x62412d,Mat.Wood,6);
    for(let j=0;j<5;j++)s.oval(path[2*j],[.299,.174,.231],i%3?r.tree:r.leaves,Mat.Leaf,7,5,false);
   }
  });
  return;
 }
 if(map===2){
  stage.draw(key,s=>{
   const active=state&1;
   const tint=active?0x4951c3:0x2091a5;
   for(const dir of sides){
    const x=dir*7;
    s.box([x,.039,0],[5.364,.002,2*b],tint,Mat.Channel);
    for(const k of sides){
     const u=x+k*2.726;
     s.box([u,.021,0],[.205,.076,b*2],wood,Mat.Wood,.012);
     s.box([u,.062,0],[.047,.024,b*2],active?0xa38bff:r.light,Mat.Light);
    }
   }
   s.box([0,.042,-2],[2*b,.002,5.364],tint,Mat.Channel);
   for(const k of sides)s.box([0,.031,-2+k*2.736],[2*b,.078,.157],wood,Mat.Wood,.018);
  });
  if(!overhead)for(const d of sides){
   const z=b+1.732;
   stage.draw(fixed+'millhouse',s=>{
    s.box([0,2.771,1.99],[6.861,6.472,4.12],r.trim,Mat.Stone,.071);
    for(let i=0;i<5;i++){
     const x=(i-2)*1.59;
     s.box([x,2.825,-.095],[.209,6.419,.194],wood,Mat.Wood,.023);
     if(i!==4){
      s.box([x+.797,4.951,-.169],[1.177,1.034,.095],r.roof,Mat.Stone,.063);
      s.box([x+.797,4.951,-.237],[.947,.819,.088],0xffb054,Mat.Light,.047);
      s.box([x+.798,4.951,-.298],[.09,1,.088],wood,Mat.Wood);
     }
    }
    for(const y of [1.029,3.984,5.825])s.box([0,y,-.178],[6.896,.168,.193],wood,Mat.Wood,.014);
    for(const dir of sides)s.group(T(dir*1.86,7.221,1.821,0,0,-dir*.599),()=>s.box(O,[4.793,.313,5.58],r.roof,Mat.Tile,.034));
    s.group(T(-2.828,-.615,3.551),()=>turret(s,r,8.185,1.138));
   },T(d*7,0,z),0xffffff,1,'backdrop',undefined,low);
   stage.draw('watermill',s=>wheel(s,wood,r.metal,!e.low),T(d*7,3.481,b+.847,0,0,t*(state?.886:.412)*d));
   const a:V=[d*3.008,3.054,5.439];
   stage.draw('watermill',s=>wheel(s,wood,r.metal,!e.low),T(...a,PI,0,t*(state?.966:.743)*d,.394));
  }
  return;
 }
 if(map===3){
  stage.draw(key,s=>{
   for(const d of sides){
    const x=d*10;
    for(let j=0;j<43;j++)s.box([x,.021,-11.825+j*.791],[2.015,.064,.196],wood,Mat.Wood,.026);
    for(const k of sides){
     s.box([x+.727*k,.067,4.236],[.108,.118,32.822],steel,Mat.Metal,.022);
     if(d===side)s.box([x+.723*k,.131,4.236],[.049,.015,32.822],0xffb764,Mat.Light);
    }
    s.box([x,.074,20.795],[2.319,.153,.351],brass,Mat.Brass,.066);
   }
  });
  if(!overhead)stage.draw(fixed+'quarry',s=>{
   for(let j=0;j<12;j++){
    const a=TAU*(j+.144)/12,q=b*1.364;
    const p:V=[sin(a)*q,-.537,cos(a)*q];
    s.group(T(...p,PI+a),()=>{
     for(const side of sides){
      s.rod([side*1.732,0,0],[0,8.86,0],.168,wood,Mat.Wood,.183,6);
      s.rod([side*2.613,6.041,0],[0,8.477,0],.136,wood,Mat.Wood,.134);
     }
     s.box([0,7.287,0],[6.142,.232,.311],wood,Mat.Wood,.047);
     for(const d of sides){
      s.rod([d*2.511,7.239,0],[d*2.511,5.982,0],.033,iron,Mat.Metal);
      lantern(s,[d*2.511,5.266,0],0xff9135,2.47);
     }
    });
    const target:V=[sin(a+TAU/12)*q,7.968,cos(a+TAU/12)*q];
    const start:V=[p[0],7.968,p[2]];
    const path:V[]=[];
    for(let k=0;k<13;k++){
     const pt=sum(lerp(start,target,k/12),[0,-2.889*sin(PI*k/12),0]);
     path.push(pt);
     if(k%2===1)lantern(s,sum(pt,[0,-.46,0]),k%4===1?0xff844a:0xffbd63,1.55);
    }
    s.line(path,.037,wood,Mat.Wood);
   }
  },undefined,0xffffff,1,'backdrop',undefined,low);
  const event=snap.effects.find(f=>f.kind==='strike'&&f.to&&abs(abs(f.x)-10)<.11&&f.to.z===-12);
  for(const d of sides){
   const fraction=event&&d===Math.sign(event.x)?clamp((snap.tick-event.start)/max(1,event.end-event.start)):0;
   stage.draw('minecart',cart,T(d*10,.126,20-32*fraction,PI));
  }
  return;
 }
 if(map===4){
  stage.draw(key,s=>{
   for(const d of sides){
    const p:V=[10*d,.008,6];
    s.group(T(...p),()=>{
     for(const z of [-1.6,1.6]){
      s.box([0,.014,z],[6.625,.063,.323],iron,Mat.Metal,.054);
      for(let j=0;j<16;j++)s.box([(j-7.5)*.406,.052,z],[.227,.023,.274],side>0?ember:arc,Mat.Light);
     }
     if(side>0)s.box([0,.018,0],[6.665,.008,2.882],0x71b9d1,Mat.Water);
    });
   }
  });
  if(!overhead)stage.draw(fixed+'pass',s=>{
   const rng=random(77);
   for(let j=0;j<36;j++){
    const k=TAU*(j+.1)/36;
    const q=(b+4.884)/max(abs(sin(k)),abs(cos(k)));
    const p:V=[q*sin(k),-1.885,q*cos(k)];
    const h=8.657+13.977*rng();
    rockSpire(s,p,4.292+rng()*3.876,h,0x6799ba,true,j);
    for(let i=0;i<4;i++){
     const t=k+.281*rng();
     s.group(T((q-2)*sin(t),.553,(q-2)*cos(t),t,(rng()-.5)*.527),()=>s.crystal(O,.792+rng()*.66,6.3+6.851*rng(),0x6bb2da,Mat.Crystal));
    }
   }
  },undefined,0xffffff,1,'backdrop');
  if(side>0)for(const d of sides){
   halo(stage,camera,[10*d,.271,6],1.917,0xff9637,.542);
   for(let i=0;i<16;i++){
    const q=(t*.492+i*.317)%1;
    mote(stage,[10*d+cos(i*3.12)*2.527,q*1.764,6+sin(i*2.139)],.058,0xc3eeff,1-q,1.741);
   }
  }
  return;
 }

 if(map===5){
  stage.draw(key,s=>{
   for(const d of sides){
    const cooled=d===side;
    const c=cooled?0x368ea8:0xff491a;
    const heat=cooled?Mat.Water:Mat.Lava;
    for(const z of [-8.79,4.889]){
     s.box([d*18.876,.018,z],[28.351,.013,.969],c,heat);
     for(const q of sides)s.box([d*18.876,.025,z+q*.501],[28.431,.079,.119],iron,Mat.Metal,.021);
     for(let i=0;i<31;i++){
      const x=d*(4.976+i*.913);
      s.box([x,.048,z],[.084,.038,1.228],iron,Mat.Metal);
     }
    }
    if(cooled)s.box([d*17.488,.013,0],[26.531,.001,19.831],0x52667d,Mat.Water);
    s.box([d*5.172,.017,2],[.668,.011,21.426],c,heat);
    s.box([d*31.37,.018,0],[.445,.019,29.469],c,heat);
   }
  });
  if(!overhead)for(const d of sides){
   for(let j=0;j<4;j++){
    const x=(j%2?7.247:22.246)*d;
    const z=(j<2?1:-1)*(b+3.517);
    stage.draw('foundry-kiln',s=>furnace(s,r,!e.low),T(x,0,z,0,0,0,(j%2?1.194:1.593)),0xffffff,1,'backdrop',undefined,low);
    halo(stage,camera,[x,j%2?10.583:14.882,z],4.943,0xff5d23,.579);
    if(!e.low)for(let k=0;k<8;k++){
     const a=(t*.194+k*.624)%1;
     const p:V=[x+sin(k*1.7+t+a)*1.549,(j%2?10.3:14.753)+a*8.227,z+cos(3*k+t)*1.448];
     mote(stage,p,.131,0xff7022,1-a,1.667);
    }
   }
   stage.draw(fixed+'pylon',s=>{
    for(const dir of sides){
     s.rod([dir*2.18,-.828,0],[dir*1.275,8.05,0],.766,iron,Mat.Metal,.457,8);
     for(let j=0;j<4;j++){
      const y=1.913*j;
      const x=dir*(2.08-.199*j);
      s.cylinder([x,y,0],1.041-.077*j,.217,brass,Mat.Brass,10);
      s.cylinder([x,y+.188,0],.842-.082*j,.136,ember,Mat.Light,10);
     }
    }
    s.box([0,8.231,0],[6.369,1.094,1.454],iron,Mat.Metal,.134);
   },T(d*(b+2.023),.21,-.982,d*PI/2));
   stage.draw('foundry-gear',s=>cog(s,O,2.54,r.metal,24,.602),T((b+1.451)*d,5.351,-.21,PI*.5,PI*.5,0));
  }
  return;
 }
 if(map===6){
  if(!overhead)for(let i=0;i<18;i++){
   const k=TAU*(i+.411)/18,q=b+17.672+11.636*sin(i*.88);
   const p:V=[sin(k)*q,3.951+5.046*sin(i+1.171)+.531*cos(t*.27+i*3),cos(k)*q];
   const scale=3.639+1.815*sin(i*3.761);
   stage.draw('isles',s=>isle(s,r,1),T(...p,k,0,0,scale),0xffffff,1,'backdrop');
   if(i%3===0)stage.draw('isle blades',s=>windmill(s),T(p[0],p[1]+scale*.817,p[2]-scale*.297,PI-.582,0,t*.918,scale*.124));
  }
  stage.draw(key,s=>{
   for(const d of sides){
    s.group(T(d*14,.03,4),()=>{
     for(const q of [4,5.216]){
      s.ring(O,q,.112,r.metal,Mat.Brass,36);
      for(let j=0;j<24;j++){
       const a=j*TAU/24;
       s.group(T(q*sin(a),0,q*cos(a),a),()=>s.box(O,[.085,.024,.313],d===side?arc:r.trim,d===side?Mat.Light:Mat.Stone));
      }
     }
    });
   }
  });
  return;
 }
 if(map===7){
  if(!overhead){
   stage.draw('grand armillary',s=>armillary(s,!e.low),T(1.482,10.063,b+8.41,t*.38,.326,0,2.166),0xffffff,1,'backdrop',undefined,low);
   stage.draw('grand armillary base',s=>dais(s,r),T(1.482,-.118,b+8.41,0,0,0,2.78),0xffffff,1,'backdrop');
   for(const d of sides){
    stage.draw('armillary',s=>armillary(s,false),T(d*18.142,8.871,-b-8.351,t*.18,.67,0,1.505),0xffffff,1,'backdrop');
   }
  }
  stage.draw(key,s=>{
   for(const [x,z,radius]of [[0,0,18.442],[-14,-10,11.337],[14,-10,11.337],[0,8,11.337]]){
    const hot=Math.sign(x)===side;
    const p:V=[x,.023,z];
    for(const q of [0,.522])s.ring(p,radius+q,.091,hot?0x8e92ff:r.metal,hot?Mat.Light:Mat.Brass,72);
    for(let i=0;i<48;i++){
     const k=TAU*i/48;
     const q=radius+.197;
     s.group(T(x+q*sin(k),.027,z+q*cos(k),k),()=>s.box(O,[.081,.015,i%6?.417:1.153],r.metal,Mat.Brass));
    }
   }
  });
  stage.draw('focus lens',s=>armillary(s,false),T(side*.731,1.537,-11.541,t*.7,.34,0,.112));
  return;
 }
 if(map===8){
  if(!overhead)for(const d of sides){
   for(let j=0;j<4;j++){
    const q=d*(b+3.87),z=(j<2?1:-1)*(j%2?27.842:8.812);
    const scale=1.127+.068*j;
    stage.draw('chain pylon',s=>{
     turret(s,r,9.467,2.836,true,false);
     for(let k=0;k<4;k++)s.cylinder([0,4.6+k,0],2.837,.437,iron,Mat.Metal,12);
     for(const sign of sides){
      s.rod([0,8.869,0],[sign*4.178,10.217,0],.269,iron,Mat.Metal,.232);
      s.crystal([sign*4.178,10.284,0],.313,1.181,r.light,Mat.Crystal);
     }
    },T(q,-.624,z,PI*.5,0,0,scale),0xffffff,1,'backdrop',undefined,low);
   }
   stage.draw('great chains/'+d,s=>{
    const nodes:V[]=[[10*d,0,.412],[10*d,9.351,.412],[d*(b+3.87),8.888,8.812],[d*(b+3.87),9.134,27.842],[d*26,6.136,b+4.255],[0,13.251,b+8.42]];
    for(let j=2;j<nodes.length;j++){
     const a=nodes[j-1],v=nodes[j],m=lerp(a,v,.5);
     m[1]-=1.981;
     chain(s,a,m,.283,iron);chain(s,m,v,.283,iron);
    }
    s.box([d*10,8.622,0],[6.551,.654,7.559],iron,Mat.Metal,.072);
    for(const x of sides)for(const z of sides){
     const u=d*10+x*2.809;
     chain(s,[u,8.349,z*3.159],[u,.25,z*3.159],.164,steel);
    }
   },undefined,0xffffff,1,'backdrop',undefined,low);
   stage.draw('winch',s=>cog(s,O,1.338,r.metal,13,.439),T(d*10,8.644,-3.726,0,PI/2,-.146*t));
  }
  return;
 }
 if(map===9){
  const closed=state===0||state===3;
  const energy=closed?arc:0xe262ff;
  if(!overhead){
   stage.draw('rift vault',s=>{
    for(let i=0;i<14;i++){
     const k=TAU*i/14,d=65+5*cos(17*k);
     const x=sin(k)*d,z=cos(k)*d;
     s.group(T(x,-3.654,z,k,.184,0,3.947),()=>dais(s,r));
     s.group(T(x,13.659,z,k,PI/2),()=>{
      s.hoop(O,5.661,.665,r.stone,Mat.Stone,24,7);
      s.hoop(O,4.976,.181,r.light,Mat.Light,24);
     });
    }
   },undefined,0xffffff,1,'backdrop',undefined,low);
   for(let i=0;i<14;i++){
    const k=TAU*i/14,d=65+5*cos(17*k);
    stage.draw('rift shards',s=>s.crystal(O,1.525,8.226,0xffffff,Mat.Crystal),T(sin(k)*d,13.963+.801*sin(t*.891+i),cos(k)*d,t*.693,.287),energy,1,'backdrop');
   }
  }
  stage.draw(key,s=>{
   for(const d of sides){
    const c=(state&(d<0?1:2))?0xab5ffa:0xff864a;
    for(const q of [1.315,1.871,2.673])s.ring([d*6,.028,0],q,.062,c,Mat.Light,36);
    s.box([d*3,.031,0],[5.789,.015,.075],c,Mat.Light);
    for(const sign of sides){
     const x=d*16,z=sign*13;
     s.ring([x,.027,z],6.324,.08,energy,Mat.Crystal,32);
     for(let i=0;i<8;i++){
      const a=i*TAU/8;
      s.group(T(x+6.315*sin(a),.035,z+6.315*cos(a),a),()=>s.box(O,[.456,.067,.623],r.metal,Mat.Brass,.031));
     }
    }
   }
  });
 }
}

