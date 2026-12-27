import type { Stage } from './pipeline';
import type { Region } from './regions';
import { type V,type Sculpt,Mat,T,PI,TAU,O,abs,sin,cos,min,max,hypot,sides,unit,scale,cross,sum,sub,random,point,lerp,segment,clamp,tint,blend } from './sculpt';
import {arc,brass,cream,edge,ink,wood,steel,iron,cog,bolt} from './weapons';
import {lantern} from './ambient';

export function pine(s:Sculpt,h:number,c:number,snow=false,seed=1,lod=false){
 const r=random(seed);
 s.cylinder([0,h*.36,0],h*.041,h*.72,0x48322b,Mat.Wood,7,h*.015);
 for(let i=0;i<5;i++){
  const y=.126+i*.136,w=.281-i*.038;
  const rings:V[][]=[];
  const n=lod?10:21;
  for(let k=0;k<3;k++){
   const ring:V[]=[];
   for(let j=0;j<n;j++){
    const a=TAU*j/n+.62*i;
    const spread=[w,w*.643,.011][k]*(j%2?.854:1.027)*(.89+.167*r());
    ring.push([h*spread*sin(a),h*(y+[.01,.126,.343][k]+(j%2?.053:.001)*Number(k===0)+r()*.026),h*spread*cos(a)]);
   }
   rings.push(ring);
  }
  s.loft(rings,tint(c,.745+i*.072),Mat.Leaf,false,false,snow?0xe1ecf8:tint(c,1.36));
 }
}
export function oak(s:Sculpt,h:number,c:number,seed=1,lod=false){
 const r=random(seed);
 const mid:V=[h*.049,h*.37,h*.016];
 s.rod([0,-.7,0],mid,h*.079,0x553229,Mat.Wood,h*.051,8);
 for(let i=0;i<(lod?6:11);i++){
  const k=TAU*i/7+.352;
  const q=(i<7?.29:.146)*h;
  const top:V=[sin(k)*q,h*(.631+r()*.156+(i<7?0:.1)),cos(k)*q];
  const joint=sum(lerp(mid,top,.41),[.033*h*cos(i),0,0]);
  s.rod(mid,joint,h*.041,0x50302c,Mat.Wood,h*.021,6);
  s.rod(joint,top,h*.024,0x603e2d,Mat.Wood,h*.013,6);
  const a=tint(c,.87+.339*r());
  const size=h*(.172+.107*r());
  s.oval(top,[size,size*.736,size*.89],tint(a,.683),Mat.Leaf,8,5,false,tint(a,1.28));
  if(!lod)for(let j=0;j<4;j++){
   const r1=.26+r()*.347;
   const l:V=sum(top,[sin(k+j)*size,.5*size*cos(k+j),cos(k+j)*size]);
   s.oval(l,[r1*size,r1*size*.8,r1*size],tint(a,.821),Mat.Leaf,6,4,false,tint(a,1.273));
  }
 }
 if(!lod)for(let j=0;j<7;j++){
  const k=j*TAU/7;
  s.rod([0,.17*h,0],[.191*h*sin(k),-.03,.191*h*cos(k)],.035*h,0x553229,Mat.Wood,.011*h,6);
 }
}
export function tuft(s:Sculpt,p:V,c:number,size:number,seed:number){
 const r=random(seed);
 for(let i=0;i<11;i++){
  const a=TAU*r(),b=TAU*r();
  const x=p[0]+size*.53*sin(a),y=p[1],z=p[2]+size*.53*cos(a);
  const h=size*(.52+.71*r()),w=.168*size;
  const tip:V=[x+sin(b)*h*.41,y+h,z+cos(b)*h*.41];
  const base=tint(c,.53+.3*r());
  const light=tint(c,1.11+.352*r());
  const leaf:V=[x+w*cos(b),y,z+w*sin(b)];
  const other:V=[x-w*cos(b),y,z-w*sin(b)];
  s.quad(leaf,other,tip,tip,base,Mat.Grass,[0,1,0],light);
 }
}
export function boulder(s:Sculpt,p:V,r:number,c:number,seed=1){
 const rng=random(seed);
 const n=6;
 const rings:V[][]=[];
 for(let i=0;i<3;i++){
  const row:V[]=[];
  for(let j=0;j<n;j++){
   const a=j*TAU/n;
   const k=r*(.769+.4*rng())*[.876,1,.579][i];
   row.push([p[0]+sin(a)*k,p[1]+r*([-.31,.218,.648][i]+.16*rng()),p[2]+cos(a)*k]);
  }
  rings.push(row);
 }
 s.loft(rings,tint(c,.81),Mat.Stone,false,true,tint(c,1.14));
}
export function rockSpire(s:Sculpt,p:V,w:number,h:number,c:number,snow=false,seed=1){
 const rand=random(seed);
 const n=8;
 const rings:V[][]=[];
 const offset=(rand()-.5)*w;
 for(let j=0;j<5;j++){
  const frac=[0,.385,.706,.929,1][j];
  const row:V[]=[];
  for(let i=0;i<n;i++){
   const k=TAU*i/n;
   const d=w*(.78+rand()*.45)*[1.16,.736,.5,.186,.06][j];
   row.push([p[0]+offset*frac+sin(k)*d,p[1]+h*(frac+(rand()-.5)*(j===4?.032:.13)),p[2]+cos(k)*d]);
  }
  rings.push(row);
 }
 const white=0xceeeff;
 s.loft(rings.slice(0,4),tint(c,.52),Mat.Distant,false,true,snow?blend(c,white,.47):c);
 s.loft(rings.slice(3),snow?blend(c,white,.64):c,Mat.Distant,false,true,snow?white:tint(c,1.158));
}
export function banner(s:Sculpt,p:V,yaw:number,c:number,h=2.2,w=1.006,mark=brass,crest=true){
 s.group(T(...p,yaw),()=>{
  s.rod([-w*.61,.032,0],[w*.61,.032,0],.039,0x704334,Mat.Wood);
  for(const side of sides)bolt(s,[side*w*.632,.032,0],.069,mark);
  const cloth=(u:number,v:number):V=>{
   const k=u*2-1;
   return [w*k*.5+.047*v,-h*v*(1-.18*abs(k)),.046*sin(TAU*2.35*u+v*.78)+.035*v];
  };
  s.patch(16,6,cloth,(u,v)=>tint(c,1-.16*cos(14*u)-v*.091),Mat.Banner);
  for(const k of [.023,.941]){
   s.patch(1,6,(u,v)=>sum(cloth(k+u*.026,v),[0,0,.009]),mark,Mat.Banner);
  }
  if(crest){
   for(const side of sides){
    const from:V=[0,-h*.182,.107],mid:V=[side*w*.229,-h*.39,.101],to:V=[0,-h*.654,.103];
    s.rod(from,mid,w*.021,mark,Mat.Brass,w*.042,4);
    s.rod(mid,to,w*.042,mark,Mat.Brass,w*.013,4);
   }
   s.crystal([0,-.41*h,.095],w*.071,h*.222,mark,Mat.Brass);
  }
 });
}
export function parapet(s:Sculpt,r:Region,w:number,h:number,d:number,detail=true){
 s.box([0,h*.5,0],[w,h,d],tint(r.stone,.86),Mat.Masonry,.12);
 for(const y of [.23,h-.14])s.box([0,y,0],[w+.042,.254,d+.177],r.trim,Mat.Stone,.049);
 const n=Math.max(2,Math.round(w/1.49));
 const q=w/n;
 for(let i=0;i<n;i++){
  const x=q*(i+.5)-w*.5;
  s.box([x,h+.296,0],[q*.58,.731,d*.87],r.stone,Mat.Stone,.071);
  if(detail)s.box([x,h+.573,0],[q*.623,.264,d*.91],r.trim,Mat.Stone,.06);
  if(i%3===0&&detail){
   s.box([x,h*.5,d*.45],[.457,h-.143,.429],r.stone,Mat.Stone,.048);
   s.box([x,.631,d*.45],[.644,1.267,.653],r.trim,Mat.Stone,.084);
   s.box([x,h-.499,d*.451],[.536,.392,.496],r.trim,Mat.Stone,.056);
  }
 }

}
export function turret(s:Sculpt,r:Region,h:number,w:number,detail=true,flag=true){
 const core:V=[0,0,0];
 s.lathe(core,[[-.58,w*1.168],[.156*h,w],[.678*h,w*.875],[.704*h,w*1.046],[.908*h,w*1.046],[.988*h,w*.93]],
  tint(r.stone,.761),Mat.Stone,12,false,true,tint(r.trim,1.08));
 for(const y of [.13,.679,.716,.967,1]){
  const q=y>.7?1.107:1;
  s.cylinder([0,y*h,0],q*w,w*.095,r.trim,Mat.Stone,12,q*w*1.016);
 }
 for(let i=0;i<8;i++){
  const yaw=TAU*i/8;
  s.group(T(0,0,0,yaw),()=>{
   s.box([0,h*.833,w*1.032],[w*.267,h*.14,w*.078],ink,Mat.Stone,.046);
   s.box([0,h*.831,w*1.076],[w*.158,h*.107,w*.026],r.light,Mat.Light);
   if(detail){
    s.box([0,h*.83,w*1.097],[w*.041,h*.147,w*.074],r.trim,Mat.Stone);
    s.box([0,h*.85,w*1.099],[w*.29,h*.024,w*.051],r.trim,Mat.Stone);
    s.box([0,h*.46,w*.931],[w*.143,h*.113,w*.066],0x293147,Mat.Stone);
    s.box([0,h*.467,w*.97],[w*.072,h*.076,w*.02],r.light,Mat.Light);
   }
  });
 }
 // Pagoda-like stepped roofs with a concave silhouette.
 const rh=w*2.173;
 for(let k=0;k<4;k++){
  const a=[1.392,.945,.597,.331][k],b=[.849,.531,.278,.047][k];
  const y=h+rh*k*.214;
  s.lathe([0,y,0],[[-.082*w,w*a],[0,w*a*1.012],[rh*.082,w*(a*.69+b*.31)],[rh*.243,w*b]],
   tint(r.roof,.622),Mat.Tile,12,false,true,tint(r.roof,1.307));
  if(detail)s.cylinder([0,y-.029*w,0],w*a*1.014,.042*w,k%2?brass:r.trim,Mat.Metal,12);
 }
 const peak=h+rh*.91;
 s.rod([0,peak-.082,0],[0,peak+w*.88,0],.044*w,r.metal,Mat.Brass,.031*w);
 bolt(s,[0,peak,.0],w*.11,r.metal);
 if(flag){
  for(let i=0;i<2;i++)s.tri([0,peak+w*(.807-.246*i),0],[0,peak+w*(.527-.236*i),0],[w*(i?.86:1.205),peak+w*(.469-.151*i),0],r.cloth,Mat.Banner);
 }
}
export function castle(s:Sculpt,r:Region,seed=1,crystal=true){
 const rng=random(seed);
 s.lathe(O,[[-7.3,.12],[-4.5,2.52],[-2.13,5.25],[-.4,6.53],[.107,6.11]],0x30374f,Mat.Distant,11,false,true,r.stone);
 s.cylinder([0,.141,0],6.049,.628,r.trim,Mat.Stone,12);
 for(let k=0;k<8;k++){
  const a=k*TAU/8;
  s.group(T(4.683*sin(a),0,4.683*cos(a),a),()=>{
   turret(s,r,2.51+rng()*2.047,.745+rng()*.279,false,rng()>.4);
  });
  const a2=a+PI/8;
  s.group(T(4.379*sin(a2),0,4.379*cos(a2),a2),()=>parapet(s,r,3.728,2.292,.531,false));
 }
 s.box([0,3.107,0],[5.49,6.201,4.352],r.stone,Mat.Stone,.137);
 for(const x of sides)for(const z of sides)s.group(T(x*2.131,0,z*1.78),()=>turret(s,r,5.621+rng()*2.371,.971,false));
 s.group(T(0,1.725,0),()=>turret(s,r,7.597,1.52,false));
 if(crystal){
  s.crystal([0,13.933,0],.692,2.816,arc);
  s.group(T(0,13.938,0,0,.511),()=>s.hoop(O,1.251,.039,0x58eeec,Mat.Light,20,5));
 }
}
export function horizon(stage:Stage,r:Region,map:number,b:number,camp=false){
 const prefix=(camp?'camp':'mission')+'vista/'+map+'/'+r.roof;
 stage.draw(prefix,s=>{
  const rng=random(991+map);
  for(let i=0;i<38;i++){
   const a=TAU*(i+rng()*.32)/38;
   const d=b*2.137+14+rng()*37;
   const h=d*(.155+.277*rng());
   const w=d*(.087+.102*rng());
   const p:V=[sin(a)*d,-.113*d-8,cos(a)*d];
   rockSpire(s,p,w,h+6,blend(r.roof,0x374268,.42),map===4||map===6||i%4===0,i);
  }
  for(let i=0;i<22;i++){
   const a=TAU*i/22;
   const d=b*1.67+7+rng()*11;
   rockSpire(s,[sin(a)*d,-10,cos(a)*d],7+rng()*8,8+14*rng(),blend(r.tree,r.roof,.56),map===4,77+i);
  }
 },undefined,0xffffff,1,'backdrop');
 if(camp||![3,5,7,9].includes(map)){
  const d=camp?51:b+32;
  const x=camp?-2:map===0?0:-.352*d;
  stage.draw(prefix+'castle',s=>castle(s,r,map),T(x,camp?-1:3.74,d,.455,0,0,camp?.821:1),0xffffff,1,'backdrop');
 }
}

