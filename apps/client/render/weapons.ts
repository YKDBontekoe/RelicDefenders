import {type V,type M,type Sculpt,Mat,T,PI,TAU,O,sin,cos,sides,tint,blend,at,multiply,lerp,sub,sum,scale} from './sculpt';
import type { Stage } from './pipeline';

export const arc=0x5ff6ed,ember=0xff592e,brass=0xe6b057,edge=0xffdf96,steel=0x7d8ca2,iron=0x38435c,ink=0x1e2338,wood=0x915237,cream=0xffedb6;
export const elements=[arc,0xff7434,0x6ecaff,0xab72ff,0xa0f956];
const skins=[iron,0xffe6bc,0xc27247,0x358562,0x291e40,0x32688e];

export function cog(s:Sculpt,p:V,r:number,c=brass,teeth=9,depth=r*.15){
 s.group(T(...p),()=>{
  s.cylinder(O,r*.82,depth,c,Mat.Brass,teeth*2);
  s.cylinder(O,r*.59,depth*1.14,ink,Mat.Metal,teeth);
  s.cylinder(O,r*.41,depth*1.22,c,Mat.Brass,teeth);
  for(let i=0;i<teeth;i++)s.group(T(0,0,0,i*TAU/teeth),()=>{
   s.box([0,0,r*.86],[r*2.7/teeth,depth,r*.3],c,Mat.Brass);
  });
 });
}
export function bolt(s:Sculpt,p:V,r:number,c=brass){
 s.oval(p,[r,r,r],c,Mat.Brass,6,4);
}
export function flask(s:Sculpt,p:V,size:number,c:number,glass=0xabecee){
 s.group(T(...p,0,0,0,size),()=>{
  s.lathe(O,[[-.55,.25],[-.46,.44],[-.23,.54],[.1,.48],[.28,.25],[.52,.23]],
   tint(glass,.5),Mat.Crystal,12,true,true,glass);
  s.lathe(O,[[-.52,.28],[-.44,.45],[-.23,.55],[.064,.5]],tint(c,.6),Mat.Light,12,true,true,c);
  s.cylinder([0,.52,0],.28,.115,brass,Mat.Brass,12);
  s.cylinder([0,.66,0],.19,.18,wood,Mat.Wood,8,.22);
  s.cylinder([0,-.55,0],.32,.08,brass,Mat.Brass,12);
  s.oval([.32,-.05,-.392],[.045,.085,.033],cream,Mat.Light,6,4);
 });
}
export function shield(s:Sculpt,metal:number,trim:number,gem:number,size=1,round=false){
 s.group(T(0,0,0,0,0,0,size),()=>{
  if(round){
   s.group(T(0,0,0,0,PI/2),()=>{
    s.lathe(O,[[-.07,.27],[-.065,.36],[0,.39],[.07,.32],[.125,.17]],metal,Mat.Metal,12);
    s.hoop([0,.022,0],.35,.032,trim);
    s.hoop([0,.122,0],.17,.019,trim);
   });
  }else{
   // Convex kite shield with raised rim.
   for(let j=0;j<2;j++){
    const q=j? .85:1;
    const ring=(z:number,k:number):V[]=>[
      [0,-.48*q*k,z+.07],[-.295*q*k,-.24*q*k,z],[-.33*q*k,.31*q*k,z],[-.26*q*k,.39*q*k,z],[0,.415*q*k,z+.07],
      [.26*q*k,.39*q*k,z],[.33*q*k,.31*q*k,z],[.295*q*k,-.24*q*k,z],
    ];
    const front=ring(.067+j*.018,1),back=ring(-.021+j*.08,.95);
    for(let i=0;i<front.length;i++){
     const n=(i+1)%front.length;
     s.tri([0,.04,.16+j*.016],front[n],front[i],j?metal:trim,j?Mat.Metal:Mat.Brass);
     s.quad(front[i],front[n],back[n],back[i],j?metal:trim,Mat.Brass);
     if(!j)s.tri([0,0,-.08],back[i],back[n],wood,Mat.Wood);
    }
   }
   for(const side of sides){
    s.rod([0,-.26,.152],[side*.204,.18,.134],.022,trim,Mat.Brass,.033);
    s.rod([0,.26,.152],[side*.204,-.1,.134],.022,trim,Mat.Brass,.033);
    for(const y of [-.18,.06,.29])bolt(s,[side*.27,y,.103],.021,edge);
   }
  }
  s.group(T(0,.022,.17,0,0,PI*.25),()=>{
   s.box(O,[.2,.2,.05],trim,Mat.Brass,.023);
   s.box([0,0,.03],[.138,.138,.047],gem,Mat.Crystal,.02);
  });
 });
}
function gun(s:Sculpt,id:number,metal:number,gem:number,trim:number){
 const rockets=id===4,grenade=id===14,rifle=id===0,snipe=id===2,shotgun=id===1,mini=id===3;
 const l=rockets?.89:grenade?.66:snipe?1.17:.86;
 const radius=rockets?.155:grenade?.112:mini?.136:shotgun?.071:.057;
 const height=rockets?.2:.132;
 // Engine core and polished stock.
 s.group(T(0,.02,-.018,0,.21),()=>s.box(O,[.082,.27,.112],wood,Mat.Wood,.016));
 s.box([0,.088,-.21],[.118,.148,.34],metal,Mat.Metal,.032);
 s.box([0,.067,-.38],[.13,.207,.04],trim,Mat.Brass,.016);
 s.box([0,.136,.083],[.173,.202,.392],metal,Mat.Metal,.026);
 s.box([0,.235,.075],[.144,.046,.38],trim,Mat.Brass,.016);
 if(!rockets&&!mini&&!grenade){
  s.group(T(0,-.036,.19,0,-.15),()=>{
   s.box(O,[.097,.24,.14],iron,Mat.Metal,.015);
   s.box([0,-.09,0],[.103,.035,.15],trim,Mat.Brass,.005);
  });
 }
 for(const side of sides){
  s.group(T(side*.091,.136,.079,0,0,PI*.5),()=>{
   s.cylinder(O,.071,.016,trim,Mat.Brass,8);
   s.cylinder(O,.048,.024,gem,Mat.Light,8);
  });
  for(let i=0;i<4;i++)s.box([side*.088,.155,.172+i*.024],[.009,.076,.013],trim,Mat.Brass);
 }
 const tube=(x:number,y:number,a:number,b:number,r:number,c:number,n=12)=>{
  s.rod([x,y,a],[x,y,b],r,c,Mat.Metal,r,n,true);
 };
 if(rockets||grenade){
  tube(0,height,-.3,l,radius,metal);
  for(const z of [-.3,-.15,.22,.46,l-.12,l])tube(0,height,z-.024,z+.024,radius*1.115,trim);
  tube(0,height,l+.024,l+.031,radius*.92,ink);
  tube(0,height,l+.03,l+.033,radius*.57,gem);
  if(grenade){
   s.rod([-.164,.128,.26],[.164,.128,.26],.159,iron,Mat.Metal,.159,10);
   for(const x of sides)s.group(T(.16*x,.128,.26,0,0,PI*.5),()=>cog(s,O,.142,trim,7));
  }else{
   for(let i=0;i<3;i++)s.group(T(0,height,0,0,0,i*TAU/3),()=>{
    s.box([0,.168,.03],[.052,.065,.37],trim,Mat.Brass,.012);
    s.box([0,.201,.03],[.023,.014,.28],gem,Mat.Light);
   });
  }
 }else if(mini){
  tube(0,height,.1,.33,.16,metal);
  for(let i=0;i<6;i++)tube(.089*sin(i*TAU/6),height+.089*cos(i*TAU/6),.2,l,.035,steel,8);
  for(const z of [.32,.45,.74])tube(0,height,z-.026,z+.026,.135,trim);
  s.rod([-.17,-.015,.198],[.17,-.015,.198],.152,metal,Mat.Metal,.152,12);
  s.rod([-.18,-.015,.198],[.18,-.015,.198],.106,trim,Mat.Brass,.106,10);
 }else{
  const barrels=shotgun?sides:[0];
  for(const side of barrels){
   const x=side*.067;
   tube(x,height,.21,l,radius,steel);
   tube(x,height,.28,.52,radius*1.22,metal);
   for(const z of [.3,.36,.48,l-.14])tube(x,height,z-.017,z+.017,radius*1.31,trim);
   tube(x,height,l-.08,l,radius*1.32,metal);
   tube(x,height,l,l+.025,radius*1.39,trim);
   tube(x,height,l+.025,l+.027,radius,ink);
   for(const sx of sides)s.box([x+sx*radius*1.24,height,.419],[.01,.021,.086],gem,Mat.Light);
  }
  if(snipe){
   s.box([0,.258,.085],[.06,.095,.15],metal,Mat.Metal,.01);
   tube(0,.323,-.155,.347,.051,metal);
   for(const z of [-.12,.24,.33])tube(0,.323,z-.03,z+.03,.075,trim);
   tube(0,.323,-.162,-.15,.046,gem);
  }else{
   s.box([0,.27,.124],[.043,.056,.076],iron,Mat.Metal,.012);
   s.box([0,.268,.086],[.022,.03,.004],gem,Mat.Light);
  }
 }
 s.box([0,.03,.37],[.086,.1,.197],wood,Mat.Wood,.013);
 s.group(T(0,-.013,.401,0,-.073),()=>{
  s.cylinder(O,.043,.202,wood,Mat.Wood,10,.046);
  for(const y of [-.097,-.059,.024])s.cylinder([0,y,0],.05,.012,trim,Mat.Brass,10);
 });
 s.rod([0,-.072,.022],[0,-.072,.108],.009,trim,Mat.Brass);
 s.rod([0,-.072,.108],[0,.071,.129],.011,trim,Mat.Brass);
}
function bow(s:Sculpt,metal:number,trim:number,gem:number,crossbow=false){
 const l=crossbow?.49:.84;
 for(const side of sides){
  const chain:V[]=[[0,0,0],[0,l*side*.24,.046],[0,l*side*.47,.021],[0,l*side*.78,-.108],[0,l*side,-.26],[0,l*side*.97,-.318]];
  for(let i=1;i<chain.length;i++){
   const k=i===1||i===chain.length-1;
   s.rod(chain[i-1],chain[i],k?.042:.036,k?trim:metal,Mat.Brass,k?.032:.03,7);
   if(i>1){
    const shift:V=[0,0,.034];
    s.rod(sum(chain[i-1],shift),sum(chain[i],shift),.009,gem,Mat.Light,.008,5);
   }
   bolt(s,chain[i],.039,trim);
  }
  s.rod(chain.at(-1)!,[0,0,-.49],.004,cream,Mat.Light,.004,4);
  s.crystal([0,side*l*.28,.076],.037,.152,gem);
 }
 s.rod([0,0,-.52],[0,0,.52],.011,cream,Mat.Wood);
 s.rod([0,0,.45],[0,0,.61],.043,gem,Mat.Crystal,.002,5);
}
function blade(s:Sculpt,metal:number,trim:number,gem:number,h:number,w:number){
 s.cylinder([0,-.052,0],w*.25,.41,wood,Mat.Wood,9);
 for(let i=0;i<5;i++)s.cylinder([0,.084-i*.067,0],w*.28,.018,trim,Mat.Brass,8);
 s.oval([0,-.242,0],[w*.47,.072,w*.47],trim,Mat.Brass,8,4);
 s.box([0,.169,0],[w*3,.095,.12],metal,Mat.Metal,.025);
 for(const side of sides){
  s.rod([w*.56*side,.152,0],[w*1.9*side,.302,0],.068,trim,Mat.Brass,.014);
  s.rod([w*side,.162,0],[w*1.45*side,.09,0],.041,trim,Mat.Brass,.002);
 }
 const profiles: [number,number][]=[[.18,.66],[h*.26,.98],[h*.34,.84],[h*.76,1.04],[h,0.008]];
 s.lathe(O,profiles.map(([y,k])=>[y,k*w,k*w*.295]),0xb2c6e0,Mat.Metal,4,false,true,0xeaf0ff);
 for(const side of sides){
  s.tri([0,.185,w*.31*side],[w*.66,h*.32,w*.093*side],[0,h*.904,w*.088*side],metal,Mat.Metal);
  s.tri([0,.185,w*.31*side],[-w*.66,h*.32,w*.093*side],[0,h*.904,w*.088*side],metal,Mat.Metal);
  s.rod([0,.192,w*.32*side],[0,h*.83,w*.207*side],w*.061,gem,Mat.Light,.002,5);
  s.group(T(0,.191,.062*side,0,0,PI/4),()=>{
   s.box(O,[.117,.117,.032],trim,Mat.Brass,.012);
   s.box(O,[.078,.078,.042],gem,Mat.Crystal,.012);
  });
 }
}
function staff(s:Sculpt,id:number,metal:number,trim:number,gem:number){
 const wand=id===8,scythe=id===11,hammer=id===12;
 const h=wand?.44:scythe?1.12:hammer?.84:.99;
 const low=wand?-.114:hammer?-.31:-.86;
 s.rod([0,low,0],[0,h,0],wand?.027:.039,metal,Mat.Metal,wand?.034:.044,10);
 for(const y of [low,h*.59,h*.71,h*.86,h]){
  s.cylinder([0,y,0],wand?.043:.063,wand?.032:.054,trim,Mat.Brass,8);
 }
 s.crystal([0,low-.056,0],.055,.186,gem);
 if(hammer){
  s.box([0,h,0],[.37,.364,.55],metal,Mat.Metal,.065);
  for(const q of sides){
   s.box([0,h,q*.26],[.392,.38,.091],trim,Mat.Brass,.038);
   s.box([0,h,q*.323],[.36,.32,.052],steel,Mat.Metal,.024);
   s.group(T(q*.181,h,0,0,0,PI*.5),()=>{
    cog(s,O,.151,trim,7);
    s.cylinder(O,.044,.086,gem,Mat.Light,6);
   });
  }
 }else if(scythe){
  const near:V[]=[[0,h-.073,0],[0,h,.28],[0,h-.016,.53],[0,h-.132,.78],[0,h-.46,1.02]];
  const far:V[]=[[0,h+.153,-.36],[0,h+.193,.31],[0,h+.124,.64],[0,h-.018,.87],near[4]];
  for(let i=1;i<near.length;i++){
   s.quad(near[i-1],near[i],far[i],far[i-1],0xcfddf1,Mat.Metal);
   s.rod(far[i-1],far[i],.058,metal,Mat.Metal,.013);
   s.rod(near[i-1],near[i],.018,gem,Mat.Light,.007);
  }
  s.group(T(0,h+.037,0,0,0,PI*.5),()=>cog(s,O,.132,trim));
 }else{
  s.group(T(0,h,0,0,0,0,wand?.55:1),()=>{
   for(const side of sides){
    s.rod([0,-.153,0],[side*.184,.072,0],.064,trim,Mat.Brass,.042);
    s.rod([side*.184,.072,0],[side*.123,.273,0],.043,trim,Mat.Brass,.005);
    s.crystal([side*.25,.114,0],.042,.124,gem);
   }
   s.crystal([0,.131,0],.108,.344,gem);
   s.group(T(0,.131,0,.12,.87),()=>s.hoop(O,.21,.012,gem,Mat.Light));
  });
 }
}
/** Local origin is the dominant hand. The projectile path is +Z. */
export function weaponModel(s:Sculpt,id:number,element=0,skin=0){
 const metal=skins[skin]??iron,gem=elements[element]??arc;
 const trim=skin===2?0xa4ecde:skin===4?0xb9a0ff:brass;
 if(id<5||id===14)gun(s,id,metal,gem,trim);
 else if(id===5)bow(s,metal,trim,gem);
 else if(id===6){
  s.group(T(0,.132,.368,0,0,PI/2),()=>bow(s,metal,trim,gem,true));
  s.box([0,.083,.176],[.103,.13,.915],wood,Mat.Wood,.027);
  s.box([0,.162,.22],[.147,.052,.538],metal,Mat.Metal,.014);
  s.box([0,.06,-.21],[.131,.18,.085],trim,Mat.Brass,.017);
  s.box(O,[.071,.184,.076],metal,Mat.Metal,.012);
 }else if([7,8,11,12].includes(id))staff(s,id,metal,trim,gem);
 else if(id===9)blade(s,metal,trim,gem,1.395,.154);
 else if(id===10)blade(s,metal,trim,gem,.63,.079);
 else blade(s,metal,trim,gem,1.07,.11);
}
export function muzzle(id:number):V {
 if(id===7||id===8)return [0,id===7?1.11:.52,.05];
 if(id===5)return [0,0,.62];
 return [0,id===4||id===14?.21:.136,id===2?1.18:id===14?.716:.905];
}
export function drawWeapon(stage:Stage,root:M,id:number,element=0,skin=0,opacity=1,detail=1){
 const key='weapon/'+[id,element,skin].join('/');
 stage.draw(key,s=>weaponModel(s,id,element,skin),root,0xffffff,opacity,opacity<1?'translucent':'opaque',undefined,detail);
}

