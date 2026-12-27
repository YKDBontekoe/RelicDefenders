import type { Appearance } from '../../../packages/progression/types';
import {type V,type Sculpt,type Profile,T,O,Mat,PI,sin,cos,sides,tint,blend,color,TAU,sum,scale,lerp,clamp,sqrt,max,min,abs,mix,random} from './sculpt';
import {brass,edge,cream,ink,iron,steel,bolt,cog,arc} from './weapons';
import {type Cut,shape,flute,strand,curve,piping} from './tailor';

const gauss=(x:number)=>Math.exp(-x*x);
interface Features {
 tone:number; lips:number; iris:number; hair:number; gold:number; dye:number;
 slim:boolean; wide:boolean; beard:boolean; elf:boolean; dwarf:boolean; beast:boolean; masked:boolean;
 jaw:number; bridge:number; eye:number; brow:number; expression:number; age:number;
}
function features(a:Appearance,id:number):Features {
 const f=a.face,slim=a.body===1,wide=a.body===2,beard=f===9||f===14;
 const tone=color(a.skin);
 return {
  slim,wide,beard,elf:a.species===1,dwarf:a.species===2,beast:a.species===3,masked:id===4,
  tone,lips:blend(tone,0xac383b,slim?.56:.33),iris:color(a.eyes),hair:color(a.hairColor),gold:color(a.trim),dye:color(a.dye),
  jaw:(f%4)*.038+(wide?.13:slim?-.066:0),bridge:1+.105*((f+2)%3)+(wide?.18:0),
  eye:.032+.001*(f%3),brow:(Math.floor(f/4)*.003)+(wide?.004:0),
  expression:((f+3)%5)*.09+(slim?.16:0),age:Math.floor(f/4),
 };
}
/** A single smooth facial surface, including eye sockets, nasolabial and cheek planes. */
function portrait(s:Sculpt,a:Appearance,F:Features){
 const {tone,slim,beard,jaw,dwarf,bridge,beast,age,expression}=F;
 const chin=1+jaw,round=dwarf?1.09:1;
 const profile:Cut[]=[
  [-.116,.01,.009,.061],[-.113,.024*chin,.026,.047],[-.107,.038*chin,.037,.036],
  [-.094,.045*chin,.053,.019],[-.084,.049*chin,.064,.012],[-.068,.057*chin,.073,.006],
  [-.055,.065*chin,.078,.001],[-.034,.077*round,.082,0],[-.019,.084*round,.086,-.002],
  [.003,.084*round,.084,-.004],[.021,.085*round,.092,-.005],[.042,.084*round,.091,-.006],
  [.073,.081*round,.088,-.007],[.095,.071*round,.074,-.008],[.119,.046*round,.05,-.012],[.128,.004,.004,-.013],
 ];
 const profileAt=(y:number)=>{
  let n=1;
  for(;n<profile.length-1;n++)if(y<=profile[n][0])break;
  const p=profile[n-1],q=profile[n],u=clamp((y-p[0])/(q[0]-p[0]));
  return [mix(p[1],q[1],u),mix(p[2],q[2],u),mix(p[3]!,q[3]!,u)];
 };
 function faceZ(x:number,y:number){
  const [radius,d,z]=profileAt(y);
  const sx=abs(x),nx=sx/radius;
  const front=sqrt(max(0,1-nx*nx));
  const orbit=gauss((sx-F.eye)/.023)*gauss((y-.002)/.016);
  const malar=gauss((sx-.048)/.029)*gauss((y+.022)/.02);
  const bunny=gauss(x/.026)*gauss((y+.057)/.034);
  const brow=gauss((sx-.035)/.032)*gauss((y-.018)/.011);
  const nose=gauss(x/.012)*gauss((y+.008)/.042);
  return z+d*front+front*(bunny*.009+malar*.008-orbit*.005+brow*.006+nose*.008+nx*nx*.023);
 }
 const half=F.masked||s.detail===0;
 s.patch(half?28:s.detail===2?80:48,half?18:s.detail===2?40:26,(u,v)=>{
  const angle=u*TAU,y=mix(-.116,.128,v),[w,d,z]=profileAt(y);
  const x=sin(angle)*w;
  return [x,y,cos(angle)>=0?faceZ(x,y):z+cos(angle)*d];
 },(u,v,[x,y,z])=>{
  const front=smooth(z);
  const eye=gauss((abs(x)-F.eye)/.032)*gauss((y-.001)/.019);
  const cheek=gauss((abs(x)-.046)/.023)*gauss((y+.026)/.021);
  const stubble=beard?clamp((-y-.05)*16):0;
  let c=blend(tone,0xbb3e36,(slim?.31:.21)*cheek*front);
  c=blend(c,F.hair,stubble*.52);
  return tint(c,(.81+.22*front)*(1-.32*eye*front)*(z>0&&y<-.084?.95:1));
 },Mat.Skin,true);
 function smooth(z:number){return clamp(.5+z*6);}
 const freckles=random(a.face*13+3);
 for(const side of sides){
  // Ear helix and the recessed plane below.
  const path:V[]=[[side*.072,-.037,.006],[side*.091,-.039,.006],[side*.104,-.011,-.01],
    [side*(F.elf?.159:.102),F.elf?.055:.018,F.elf?-.058:-.018],[side*.087,.018,-.003],[side*.077,.004,.011]];
  if(!beast){
   const h:V=[side*.083,-.012,.003];
   for(let i=1;i<path.length;i++){
    s.tri(h,path[i-1],path[i],tint(tone,.76),Mat.Skin);
   }
   flute(s,path,t=>.006+.002*sin(PI*t),tint(tone,1.04),Mat.Skin,.86,[0,0,1],7,3);
   s.oval([side*.084,-.032,.006],[.011,.016,.01],tone,Mat.Skin);
   if(slim||F.elf||dwarf){
    s.group(T(side*.091,-.048,.006,0,PI/2),()=>s.hoop(O,.013,.0026,F.gold,Mat.Brass,10,5));
    if(F.elf)s.crystal([side*.091,-.074,.006],.006,.032,F.iris);
   }
  }
  // Eye surface follows the brow instead of protruding from the head.
  const e=F.eye;
  const eyeWidth=slim?.020:.018;
  const upper=(t:number)=>.001+.004*(t-.5)+(.009-expression*.002)*sin(t*PI)**.76;
  const lower=(t:number)=>.001+.004*(t-.5)-(.0055+expression*.002)*sin(t*PI)**.9;
  const eyeAt=(t:number,v:number,pad=0):V=>{
   const x=side*(e+(t*2-1)*eyeWidth);
   const y=mix(lower(t),upper(t),v);
   return [x,y,faceZ(x,y)+.0015+.0033*sin(t*PI)*sin(v*PI)+pad];
  };
  s.patch(16,6,(t,v)=>eyeAt(t,v),(t,v)=>tint(0xffe7d2,.73+.27*sin(v*PI)),Mat.Skin);
  const iris=F.masked?F.iris:blend(F.iris,0x151022,.25);
  const center=eyeAt(.47,.55,.0006);
  s.group(T(...center,side*.26,-.04,.071*side),()=>{
   s.oval(O,[.0077,.007,.0022],0x221829,Mat.Fur,12,6);
   s.oval([0,0,.00115],[.0069,.0063,.00163],iris,F.masked?Mat.Hot:Mat.Skin,14,7,true,tint(iris,.37));
   s.oval([0,.001,.00261],[.0036,.0048,.00081],0x191320,Mat.Fur,9,5);
   s.oval([.002,.0028,.0032],[.00169,.00161,.00051],0xfff9f0,Mat.Light,6,4);
  });
  const lash=blend(0x291822,F.hair,.24);
  piping(s,9,t=>eyeAt(t,1,.001),slim?.00168:.00136,lash,Mat.Fur);
  piping(s,9,t=>eyeAt(t,0,.00063),.00083,tint(tone,.62),Mat.Skin);
  if(slim){
   const tip=eyeAt(1,1,.00072);
   s.tri(tip,sum(tip,[side*.008,.005,-.001]),eyeAt(.73,.97,.001),lash,Mat.Fur);
  }
  const eyebrow=(t:number):V=>{
   const x=side*(.011+.049*t);
   const y=.017+(.008+F.brow)*(t-.48)+sin(t*PI)*(.003+.007*expression);
   return [x,y,faceZ(x,y)+.0027];
  };
  const hair=F.dwarf?F.hair:blend(F.hair,0x241624,F.elf?.42:.2);
  flute(s,[eyebrow(0),eyebrow(.4),eyebrow(.73),eyebrow(1)],t=>(slim?.00321:.00425)*(.4+.87*sin(.38+t*2.7)),hair,Mat.Fur,.57,[0,0,1],8,4);
  if(a.mark&&(a.mark!==2||side===1)){
   const mark=a.mark===1?tint(tone,.36):a.mark===2?0x9c302a:a.mark===3?F.gold:F.iris;
   const etched=a.mark===4?Mat.Light:Mat.Skin;
   for(let j=0;j<(a.mark===2?1:2);j++){
    const pts:V[]=[];
    for(let i=0;i<6;i++){
     const x=side*(.035+.0065*i),y=-.015-.009*j-.004*i;
     pts.push([x,y,faceZ(x,y)+.001]);
    }
    flute(s,pts,t=>.0003+.0026*sin(PI*t),mark,etched,.45);
   }
  }
  if(s.detail&&slim)for(let i=0;i<12;i++){
   const x=side*(.007+.046*freckles()),y=-.025+.016*freckles();
   s.oval([x,y,faceZ(x,y)+.0001],[.00092,.00083,.00057],tint(tone,.64),Mat.Skin,5,3);
  }
 }
 if(!beast){
  const w=dwarf?1.7:slim?.89:1;
  const noseTone=blend(tone,0xd35946,dwarf?.32:.12);
  shape(s,[[-.05,.006*w,.004,.085],[-.046,.012*w,.009,.09],[-.039,.013*w,.011*bridge,.094],
   [-.032,.012*w,.013*bridge,.093],[-.021,.009*w,.01,.088],[-.002,.008,.008,.082],[.021,.016,.006,.078]],(u,v)=>tint(noseTone,.76+.29*clamp(v*4)),Mat.Skin,16);
  for(const side of sides){
   s.oval([side*.012*w,-.042,.091],[.0073*w,.0057*w,.008],noseTone,Mat.Skin,9,5);
   s.oval([side*.009*w,-.0463,.097],[.004*w,.0014,.0032],tint(tone,.44),Mat.Fur,8,4);
  }
 }else{
  s.oval([0,-.055,.086],[.057,.042,.06],blend(tone,cream,.46),Mat.Fur,16,8);
  s.oval([0,-.033,.135],[.024,.012,.014],0x322330,Mat.Metal,11,6);
  for(const side of sides){
   s.group(T(side*.061,.088,-.019,0,-.21,-.37*side),()=>{
    s.lathe(O,[[-.014,.06,.044],[.04,.044,.023],[.128,.002,.001]],tone,Mat.Fur,10,true,true,F.hair);
    s.tri([-.038,.007,.041],[.035,.007,.041],[0,.107,.017],blend(tone,0xf48372,.5),Mat.Skin);
    for(let i=0;i<3;i++)strand(s,[[.02*i,-.028,.002],[.02*i+.005,.022,-.005],[.02*i+.012,.081-i*.015,0]],.014,F.hair);
   });
  }
 }
 if(!F.masked&&!beast){
  const width=slim?.03:.033;
  const line=(t:number,pad=0):V=>{
   const x=(t-.5)*width*2;
   const y=-.067+expression*.009*(1-sin(t*PI))+expression*.005*(t-.5);
   return [x,y,faceZ(x,y)+.0012+pad];
  };
  const top=(t:number)=>sin(PI*t)*(.0043+.0021*(1.-gauss((t-.5)/.115)));
  const bottom=(t:number)=>sin(PI*t)*.0058;
  s.patch(20,6,(t,v)=>{
   const p=line(t);
   return [p[0],p[1]+mix(-bottom(t),top(t),v),p[2]+sin(t*PI)*sin(v*PI)*.002];
  },(t,v)=>tint(F.lips,1.13-v*.37),Mat.Skin);
  piping(s,16,t=>line(t,.002),.0014,blend(F.lips,0x24162a,.6),Mat.Fur);
 }
}
function beard(s:Sculpt,F:Features){
 const c=F.hair;
 const long=F.dwarf||F.beard&&F.age===2;
 for(const side of sides){
  for(let i=0;i<6;i++){
   const k=i/5;
   const x=(.015+.061*k)*side;
   const endX=x*(long?.77:.86);
   const ys=-.083+.045*k;
   const dz=.076-.059*k*k;
   strand(s,[[x,ys,dz],[x,-.107+.021*k,dz+.015],[endX,-.121+(long?-.101:.003)*cos(k*PI/2),dz+.006]],long?.021:.011,tint(c,.86+.13*k));
  }
  strand(s,[[side*.002,-.053,.091],[side*.018,-.054,.091],[side*.033,-.059,.082],[side*(long?.087:.047),long?-.041:-.069,long?.063:.063]],
   long?.016:.0057,c,[0,0,1],.71);
  if(long){
   for(let j=0;j<3;j++){
    const path:V[]=[];
    for(let i=0;i<9;i++){
     const k=i/8,a=j*TAU/3+i*1.52;
     path.push([side*(.061-.031*k)+.009*sin(a),-.09-.204*k,.09+.041*k+.009*cos(a)]);
    }
    flute(s,path,u=>.013-.006*u,tint(c,1-.084*j),Mat.Fur,1,[0,0,1],8,2,.084);
   }
   for(const k of [.31,.76,.82])s.cylinder([side*(.061-.031*k),-.09-.204*k,.09+.041*k],.023,.014,F.gold,Mat.Brass,12);
   strand(s,[[side*.028,-.26,.117],[side*.03,-.294,.126],[side*.044,-.333,.137]],.021,c);
  }
 }
 for(let i=-1;i<=1;i++)strand(s,[[i*.021,-.077,.081],[i*.017,-.103,.079],[i*.013,long?-.252:-.132,.083]],
 long?.032:.019,c);
}
function hairstyle(s:Sculpt,a:Appearance,F:Features,id:number){
 const style=a.hair,c=F.hair;
 const hood=id===3||id===4;
 const long=style===3||style===5||style===6;
 const spiked=style===2||style===0;
 const tints=random(736+style);
 const lock=()=>tint(c,.76+tints()*.38);
 // Hairline follows the ears and temples. Multiple overlapping sections
 // leave a real silhouette in profile and cast shadows over the face.
 s.patch(28,11,(u,v)=>{
  const phi=u*TAU,front=max(0,cos(phi));
  const alpha=mix(-.258+front*.777,1.562,v);
  const r=cos(alpha)*(1+.075*sin(phi*6+v*2));
  return [.103*sin(phi)*r,.018+.129*sin(alpha),-.014+.116*cos(phi)*r];
 },(u,v)=>tint(c,.59+.38*v+.084*cos(u*TAU*8)),Mat.Fur,true);
 for(const side of sides){
  const q=[side,0,0] as V;
  const m=hood?.84:1;
  const z=F.elf?.012:-.018;
  for(let i=0;i<(hood?2:6);i++){
   const k=i/5,theta=side*(.63+k*.84);
   const anchor:V=[.062*sin(theta),.119,.06*cos(theta)];
   const path:V[]=[anchor,
    [side*(.081+.016*k)*m,.073,.072-.066*k],
    [side*(.087+.021*k)*m,.011,.036-.086*k],
    [side*(.08+.029*k)*m,-.038-.022*k,z-.072*k]];
   const swept=spiked&&style===0;
   if(long||hood||style===7&&i===0){
    path[2]=[side*(.079+.029*k)*m,.012,.065-.079*k];
    path[3]=[side*(.098+.018*k)*m,-.062,.056-.075*k];
    path.push([side*(.084+.044*k),-.135-.043*k,.087-.088*k],[side*(.108+.062*k),-.178-.12*k,.072-.043*k]);
    if(style===3||style===5)path.push([side*(.105+.078*k),-.248-k*.128,.136-.058*k]);
   }else if(swept||style===2){
    path[1][1]+=.029;
    path[2]=[side*(.094+.019*k),.042-.029*k,-.045];
    path[3]=[side*(.124+.013*k),.067-.068*k,-.105];
   }
   strand(s,path,(hood?.012:long?.018:.023),lock(),[0,0,1],.57);
  }
  if(F.slim&&!hood){
   strand(s,[[side*.021,.134,.021],[side*.057,.094,.084],[side*.068,.037,.079],[side*.082,-.016,.071],[side*.071,-.059,.058]],
    .009,tint(c,1.24));
  }
 }
 if(!hood){
  const n=s.detail===0?8:16;
  for(let i=0;i<n;i++){
   const k=i/(n-1),theta=PI*(k-.5);
   const x=.104*sin(theta),z=-.124*cos(theta)-.013;
   const path:V[]=[[x*.46,.113,z*.46],[x,.076,z],[x*1.03,-.012,z-.008],[x*(spiked?1.26:1.04),-.074-.021*cos(i),z-.028]];
   if(long){
    path[1][2]-=.017;
    path.push([x*1.098+.017*sin(i),-.166,z-.058],[x*1.27+.024*cos(i),-.272,z-.083],
     [x*1.19+.023*sin(i*3),-.389+.052*cos(i*2),z-.124]);
   }else if(style===7||style===4||style===1){
    path[2]=[x,.017,z-.012];path[3]=[x*.38,.065,-.127];
   }
   strand(s,path,long?.034:.029,lock(),[sin(theta),0,-cos(theta)],.53);
  }
  const topCount=s.detail?10:5;
  for(let i=0;i<topCount;i++){
   const u=i/(topCount-1);
   const x=(u-.5)*.138;
   const peak=spiked?(style===2?.18:.167):.149;
   const path:V[]=[[x,.058+.013*sin(u*PI),.076-.024*abs(x/.069)],
     [x+.011,.109,.081-.009*abs(x/.069)],[x+.026,peak+.011*cos(PI*u),.023],
     [x+.024,peak-.019,-.051],[x+.016,.101,-.129]];
   if(style===0)path[4][1]+=.053*u;
   if(style===3||style===5)path[0][1]+=.018;
   strand(s,path,.023,lock(),[0,1,0],.58);
  }
  if([0,1,3,5,6].includes(style)){
   const a=style===0?.025:0;
   strand(s,[[.018,.134,.058],[.008,.111,.088],[-.023,.081,.099],[-.05,.044+a,.081],[-.047,.015+a,.074]],
    .017,tint(c,1.14));
  }
  if(style===7||style===4||style===1){
   for(const side of (style===4?sides:[0])){
    const x=side*.095,y=style===1?.051:.112,z=side?-.051:-.094;
    s.oval([x,y,z],[.089,.084,.085],c,Mat.Fur,14,9);
    for(let i=0;i<9;i++){
     const phi=i*TAU/9;
     const path:V[]=[];
     for(let j=0;j<=5;j++){
      const a=j*PI/5;
      path.push([x+.081*cos(phi)*sin(a),y+.081*sin(phi)*sin(a),z+.087*cos(a)]);
     }
     if(style===1)path.push([x-.026,-.074,-.221],[x+.035,-.237,-.177]);
     strand(s,path,.032,lock(),[0,1,0],.61);
    }
    s.group(T(x,y-.025,z+.044,0,PI/2),()=>s.hoop(O,.072,.009,F.gold,Mat.Brass,14,5));
   }
  }
 }
}

function cowl(s:Sculpt,F:Features){
 const {dye,gold,masked}=F;
 const c=masked?blend(dye,ink,.45):dye;
 const hood=(u:number,v:number):V=>{
  const a=u*TAU;
  const above=max(0,cos(a)),below=max(0,-cos(a));
  const scallop=.009*cos(a*7+v*1.1)+.004*sin(a*16);
  const gathered=sin(v*PI);
  const x=(.133+.072*below+.041*gathered+scallop)*sin(a);
  const y=cos(a)*(.161+.032*below+.037*gathered+scallop)-.021-.042*above**12*(1-v);
  const z=.108+.065*above**4-.017*below-v*(.279-.063*below)+.017*sin(a*5+v*3);
  return [x,y,z];
 };
 s.patch(48,13,(u,v)=>hood(u,v),(u,v)=>tint(c,.86+.18*cos(u*TAU*7+v*2)+.18*(1-v)),Mat.Cloth,true);
 s.patch(40,8,(u,v)=>{
  const p=hood(u,1);
  return lerp(p,[.036,-.072,-.247],v*.999);
 },tint(c,.71),Mat.Cloth,true);
 const hem=masked?blend(gold,steel,.47):gold;
 for(const v of [.005,.042])piping(s,54,t=>hood(t,v),v<.04?.0047:.0025,hem);
 // A substantial turned-under lip casts shade on the temples.
 s.patch(48,3,(u,v)=>sum(scale(hood(u,0),1-.072*v),[0,0,-.013*v]),tint(c,.44),Mat.Cloth,true);
 for(const side of sides){
  const k=side===1?0:1;
  for(let i=0;i<5;i++){
   const shift=.052+.041*i;
   const a=hood(k+side*shift,.063),b=hood(k+side*(shift+.028),.081);
   strand(s,[a,sum(lerp(a,b,.5),[side*.004,.007,.012]),b],.006,hem,[0,0,1],.2,Mat.Brass);
  }
  if(masked){
   s.rod([.115*side,.066,.148],[.155*side,.106,.028],.008,hem,Mat.Brass,.002);
  }
 }
 if(masked){
  const metal=blend(gold,iron,.46);
  const mask=(u:number,v:number):V=>{
   const a=(u-.5)*2.65;
   return [sin(a)*(.095+.009*v),-.143+v*(.138-.022*Math.cos(2.42*a)),.012+(.078+.03*v)*cos(a)];
  };
  s.patch(28,6,mask,(u,v)=>tint(iron,.56+.42*v),Mat.Metal);
  piping(s,32,t=>mask(t,1),.005,metal);
  for(let i=-3;i<=3;i++){
   const k=i/9;
   flute(s,[mask(.5+k,1),mask(.5+k*.91,.72),mask(.5+k*.78,.14)],v=>.0094*(1-v*.92),metal,Mat.Metal,.34);
  }
  s.group(T(0,-.056,.121,0,PI/2),()=>{
   s.hoop(O,.024,.004,gold,Mat.Brass);
   s.cylinder(O,.021,.005,tint(dye,.61),Mat.Metal,12);
   s.cylinder([.007,0,0],.014,.007,F.iris,Mat.Light,9);
  });
 }
}
function goggles(s:Sculpt,F:Features,engineer:boolean){
 const y=engineer?.093:.003;
 const r=engineer?.042:.036;
 const glass=engineer?0xe99736:0x9bd435;
 s.group(T(0,y,-.013,0,engineer?-.173:0),()=>{
  s.lathe(O,[[-.016,.113,.135],[.016,.113,.135]],0x4b2a25,Mat.Wood,20,true,false);
  s.rod([-.039,0,.142],[.039,0,.142],.005,F.gold,Mat.Brass,.005,7);
  for(const side of sides){
   s.group(T(.048*side,0,.121,side*.33,engineer?-.36:0),()=>{
    s.rod([0,0,-.022],[0,0,.022],r,ink,Mat.Metal,r,14,true);
    for(const z of [-.009,.017])s.group(T(0,0,z,0,PI/2),()=>{
     s.hoop(O,r,.0053,F.gold,Mat.Brass,18,6);
    });
    s.oval([0,0,.02],[r*.89,r*.89,.012],tint(glass,1.15),Mat.Crystal,15,7,true,tint(glass,.24));
    s.oval([-.012,.016,.029],[.009,.0039,.0019],cream,Mat.Light,7,5);
    for(const x of [-1,1])s.box([x*r,0,.005],[.009,.013,.024],F.gold,Mat.Brass,.002);
   });
   s.group(T(.114*side,0,0,side*1.45),()=>{
    s.box(O,[.045,.036,.012],F.gold,Mat.Brass,.004);
    s.box([0,0,.005],[.034,.022,.009],0x592f23,Mat.Cloth,.002);
    bolt(s,[0,0,.011],.005,F.gold);
   });
  }
 });
}
function construct(s:Sculpt,F:Features){
 const metal=blend(F.dye,iron,.61),gold=F.gold;
 shape(s,[[-.122,.048,.057,.032],[-.078,.071,.074,.019],[.015,.101,.114],[.084,.091,.092],[.126,.04,.031],[.13,.002,.001]],metal,Mat.Metal,12);
 for(const side of sides){
  s.group(T(.088*side,.016,-.016,0,0,PI/2),()=>{
   cog(s,O,.061,gold);
   s.cylinder(O,.025,.031,F.iris,Mat.Light,6);
  });
  s.group(T(side*.05,.004,.094,side*.455,0,side*.226),()=>{
   s.box(O,[.081,.036,.013],ink,Mat.Metal,.005);
   s.box([0,.003,.008],[.064,.009,.005],F.iris,Mat.Hot,.002);
   s.box([0,.022,.003],[.091,.011,.021],gold,Mat.Brass,.003);
  });
  s.rod([side*.077,-.027,.073],[side*.044,-.102,.085],.018,gold,Mat.Brass,.009);
  for(let j=0;j<3;j++)s.rod([side*(.009+.009*j),-.054,.096],[side*(.008+.008*j),-.092,.094],.003,ink,Mat.Metal);
 }
 s.rod([0,-.033,.114],[0,.078,.093],.013,gold,Mat.Brass,.018);
 s.crystal([0,.059,.114],.019,.051,F.iris);
}
export function head(s:Sculpt,a:Appearance,id:number){
 const F=features(a,id);
 if(a.species===4)construct(s,F);
 else{
  portrait(s,a,F);
  hairstyle(s,a,F,id);
  if((F.dwarf||F.beard)&&!F.masked)beard(s,F);
 }
 if(id===3||id===4)cowl(s,F);
 if(id===2||id===5)goggles(s,F,id===2);
 if(id===1||a.armor===11||a.armor===15){
  const jewel=a.armor===11?arc:F.iris;
  for(const side of sides){
   const start:V=[0,.039,.096],mid:V=[.064*side,.058,.094];
   const corner:V=[.105*side,.057,.026];
   flute(s,[start,mid,corner,[side*.084,.092,-.088]],.0048,F.gold,Mat.Brass);
   flute(s,[mid,[.082*side,.051,.07],corner,[side*.139,.112,-.027]],v=>.008-.007*v,F.gold,Mat.Brass,.7);
   strand(s,[mid,[.057*side,.068,.093],[.061*side,.079,.084]],.006,F.gold,[0,0,1],.41,Mat.Brass);
  }
  s.group(T(0,.049,.104,0,0,PI/4),()=>{
   s.box(O,[.038,.038,.011],F.gold,Mat.Brass,.003);
   s.box([0,0,.007],[.027,.027,.009],jewel,Mat.Crystal,.003);
  });
 }
}

