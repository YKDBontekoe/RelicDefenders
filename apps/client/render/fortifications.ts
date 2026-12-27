import type { Tower } from '../../../packages/sim/types'
import { defenses } from '../../../packages/content'
import type { Environment, Stage } from './pipeline'
import type { Director } from './camera'
import { type V,type M,type Sculpt,type Material, Mat,T,PI,TAU,O,sides,point,multiply,pivot,at,sin,cos,min,max,abs,hypot,tint,blend,clamp } from './sculpt'
import {contact,halo,mote} from './ambient'
import {brass,edge,cream,arc,ember,steel,iron,ink,wood,cog,bolt,elements} from './weapons'

export type TowerOptions={inspect?:boolean,scale?:number,ghost?:boolean,valid?:boolean,attack?:number}
export function drawTower(stage:Stage,tower:Tower,e:Environment,camera:Director,options:TowerOptions={}){
 stage.draw('turret',s=>s.cylinder([0,.5,0],.58,1,0x33c6de,Mat.Metal),T(...point(tower),tower.yaw,0,0,options.scale??1),options.valid===false?0xff4433:0xffffff,options.ghost?.5:1,options.ghost?'translucent':undefined)
}

const basalt=0x5c5365, ash=0x80707c, coal=0x292840, deep=0x141724, copper=0xb06a36,
 wine=0x9b2b36, scarlet=0xe34130, frost=0x6ee5ff, blue=0x347db7, acid=0xb6fc41,
 purple=0xad55ff, violet=0x6b44a4, cyan=0x50cafa, aura=0x5bf4ae, straw=0xedb34f, bone=0xefd8aa

// The base stays in placement orientation. Other joints aim, recoil, engage
// triggers and rotate independently. Joints are in bind-pose coordinates.
const Aim=1,Barrel=2,Rotary=3,Arm=4,Trigger=6,Orb=7,Drone=8,Gear=12,Cloth=13
const flat=new Set([1,4,13,14,20,22,23])
const aimable=new Set([2,5,6,8,10,12,16,19,21])
type Model={id:number,tier:number,branch:number}
const twin=(m:Model)=>m.tier>=3&&m.branch===1
const long=(m:Model)=>m.tier>=3&&m.branch===0
function radial(s:Sculpt,num:number,f:(n:number)=>void,start=0){
 for(let i=0;i<num;i++)s.group(T(0,0,0,start+i*TAU/num),()=>f(i))
}
function drum(s:Sculpt,p:V,r:number,depth:number,metal:number,ring=brass,slices=10){
 s.group(T(...p,0,PI/2),()=>{
    s.cylinder(O,r,depth,metal,Mat.Metal,slices)
    s.cylinder([0,depth*.562,0],r*.863,depth*.207,ring,Mat.Brass,slices)
    s.cylinder([0,depth*.69,0],r*.527,depth*.17,deep,Mat.Metal,slices)
    if(s.detail)s.cylinder([0,depth*.83,0],r*.294,depth*.16,edge,Mat.Brass,6)
 })
}
function gem(s:Sculpt,p:V,r:number,c:number,trim=brass){
 s.group(T(...p,0,PI/2),()=>{
  s.cylinder(O,r,r*.154,trim,Mat.Brass,4)
  s.cylinder([0,.114*r,0],r*.71,r*.154,ink,Mat.Metal,4)
  s.crystal([0,.28*r,0],r*.566,r*.533,c,Mat.Light,4)
 })
}
function ringBase(s:Sculpt,m:Model,r:number,c=basalt,accent=brass){
 const l=m.tier
 s.lathe(O,[[.025,r*.91],[.097,r],[.23,r*.914],[.294,r*.738]],tint(c,.6),Mat.Stone,8,false,true,ash)
 s.cylinder([0,.304,0],r*.729,.102,iron,Mat.Metal,8,r*.683)
 if(s.detail){
   radial(s,8,n=>{
     s.group(T(0,.122,r*.803,0,-.076),()=>{
      s.box(O,[r*.614,.213,r*.283],n%2?c:tint(c,1.14),Mat.Stone,.025)
      if(n%2===0)s.box([0,.026,r*.155],[r*.24,.167,.056],tint(accent,.84),Mat.Brass,.015)
     })
   },PI/8)
   s.cylinder([0,.345,0],r*.703,.035,accent,Mat.Brass,8)
 }
 if(l>=2){
   radial(s,4,()=>{
    s.group(T(0,.219,r*.815,0,-.55),()=>{
      s.box(O,[r*.355,.431,.123],iron,Mat.Metal,.021)
      s.box([0,.143,.021],[r*.386,.134,.161],accent,Mat.Brass,.019)
      if(s.detail)bolt(s,[0,-.086,.072],.042,steel)
    })
   },PI/4)
 }
 if(l>=4){
   s.ring([0,.311,0],r*.852,.037,arc,Mat.Light,24)
   radial(s,4,()=>{
    s.group(T(0,.272,r*.76),()=>{
      s.cylinder(O,.103,.297,tint(accent,.758),Mat.Brass,6,.086)
      s.crystal([0,.243,0],.087,.251,l>=5?edge:arc,Mat.Crystal)
    })
   })
 }
}
function squarePlate(s:Sculpt,m:Model,w:number,d:number){
 s.box([0,.103,0],[w,.197,d],iron,Mat.Metal,.045)
 s.box([0,.203,0],[w*.881,.036,d*.875],deep,Mat.Metal)
 for(const x of sides)for(const z of sides){
  s.group(T(x*w*.417,.115,z*d*.408),()=>{
    s.box(O,[w*.184,.217,d*.211],brass,Mat.Brass,.027)
    if(s.detail)s.cylinder([0,.125,0],.044,.027,steel,Mat.Metal,6)
  })
 }
 if(m.tier>=2)for(const n of sides){
  s.box([n*w*.449,.229,0],[w*.084,.077,d*.631],brass,Mat.Brass,.012)
  s.box([0,.229,n*d*.449],[w*.634,.077,d*.078],brass,Mat.Brass,.012)
 }
 if(m.tier>=4)for(const n of sides){
  s.box([n*w*.449,.274,0],[w*.041,.019,d*.518],arc,Mat.Light)
 }
}
function battlement(s:Sculpt,m:Model){
 const n=m.tier>=4?7:5
 for(let i=0;i<n;i++){
   const x=(i-(n-1)*.5)*(2.021/(n-1))
   const top=1.344+(i%2?.057:0)+(m.tier>=2?.131:0)
   const w=2.14/n
   s.box([x,top*.52,0],[w,top,.321],i%2?wood:0x684239,Mat.Wood,.041)
   s.box([x,top-.074,0],[w+.036,.204,.437],i===0||i===n-1?brass:steel,Mat.Metal,.034)
   s.rod([x,top,0],[x,top+(long(m)?.53:.282),.014],w*.37,steel,Mat.Metal,0,4)
   if(s.detail){
    for(const z of sides){
      bolt(s,[x,top-.072,z*.219],.041)
      bolt(s,[x,.285,z*.228],.044,brass)
    }
   }
 }
 for(const y of [.265,1.12]){
  s.box([0,y,0],[2.355,.188,.397],iron,Mat.Metal,.021)
  if(m.tier>=2)for(const d of sides)s.box([0,y+.024,d*.205],[2.214,.076,.042],brass,Mat.Brass)
 }
 for(const d of sides){
   s.group(T(d*.866,.352,.289,0,-.53),()=>s.box(O,[.224,.819,.289],iron,Mat.Metal,.033))
   s.box([d*.866,.098,.396],[.356,.186,.385],steel,Mat.Metal,.043)
   if(m.tier>=2)s.box([d*.842,.735,.167],[.169,1.19,.18],steel,Mat.Metal,.023)
   if(twin(m))for(const y of [.523,.897])s.rod([d*.628,y,.191],[d*.628,y+.116,.563],.106,edge,Mat.Metal,0,4)
 }
 for(const d of sides)s.group(T(0,.816,d*.244,d<0?PI:0),()=>gem(s,O,m.tier>=3?.351:.185,m.tier>=3?arc:steel))
}
function spikes(s:Sculpt,m:Model){
 squarePlate(s,m,1.34,1.06)
 const nx=twin(m)?4:3
 s.bind(Trigger,()=>{
  for(let i=0;i<nx;i++)for(let j=0;j<3;j++){
   const x=(i-(nx-1)*.5)*(.756/(nx-1)),z=(j-1)*.315
   s.cylinder([x,.234,z],.154,.075,brass,Mat.Brass,4)
   s.rod([x,.254,z],[x,.631+(long(m)?.249:0),z+.036],.132,steel,Mat.Metal,0,4)
  }
 })
}
function supportPost(s:Sculpt,m:Model,c:number){
 s.lathe(O,[[.173,.389,.286],[.386,.35,.3],[.471,.229,.197],[.907,.211,.163],[.996,.294,.206]],c,Mat.Metal,8)
 for(const y of [.47,.757])s.cylinder([0,y,0],.259,.067,brass,Mat.Brass,8)
 if(m.tier>=2)for(const d of sides){
   s.rod([d*.474,.312,.046],[d*.206,.883,0],.059,brass,Mat.Brass,.073,6)
 }
}
function flag(s:Sculpt,m:Model){
 ringBase(s,m,.624)
 s.cylinder([0,1.154,0],.068,1.752,wood,Mat.Wood,8)
 s.rod([-.598,1.751,0],[.598,1.751,0],.052,ink,Mat.Metal)
 s.crystal([0,2.025,0],.096,.312,edge,Mat.Brass)
 for(const d of sides){
  s.rod([d*.594,1.751,0],[d*.775,1.751,0],.094,brass,Mat.Brass,0,6)
  s.rod([d*.284,1.751,0],[d*.386,1.751,0],.079,brass,Mat.Brass)
 }
 s.bind(Cloth,()=>{
  for(const d of sides){
   const z=.097*d
   s.group(T(0,0,z,d<0?PI:0),()=>{
    for(const n of sides){
     s.quad([0,1.729,0],[n*.483,1.729,-.02],[n*.512,.927,.058],[0,.642,.143],wine,Mat.Banner)
     s.rod([0,.644,.144],[n*.513,.927,.059],.029,brass,Mat.Brass)
     s.rod([n*.481,1.729,-.019],[n*.514,.917,.056],.021,brass,Mat.Brass)
     for(let j=0;j<3;j++)s.tri([0,1.142-j*.059,.136],[n*(.379-j*.067),1.457-j*.123,.079],[n*.139,1.186-j*.069,.142],edge,Mat.Brass)
    }
    gem(s,[0,1.197,.141],.197,scarlet)
   })
  }
  if(m.tier>=3)for(const d of sides){
   const x=d*(twin(m)?.69:.551)
   s.tri([x,1.71,0],[d*.457,1.711,-.079],[x,.647,.272],wine,Mat.Banner)
   if(s.detail)s.rod([x,1.73,.014],[x,.648,.276],.018,edge,Mat.Brass)
  }
 })
}
