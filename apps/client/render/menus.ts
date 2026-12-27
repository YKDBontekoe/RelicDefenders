import {continent,landmark} from './atlas';
import {drawEnemy} from './bestiary';
import {drawTower} from './fortifications';
import {exhibitEnemy,exhibitTower} from './exhibits';
import {defenses,enemies,maps} from '../../../packages/content';
import {campScene, turntable, rosette} from './sanctuary';
import {contact,band} from './ambient';
import type { View } from './api';
import type {Environment,Stage} from './pipeline';
import {type Director, atlas, campSlots} from './camera';
import {type V,Mat,T,PI,TAU,sin,cos,sides,tint,blend,random,scale,sub,lerp,atan2,hypot} from './sculpt';
import {actor} from './actors';
import {arc,brass,ink,steel,drawWeapon} from './weapons';
import {regions} from './regions';
type Camp=Extract<View,{mode:'camp'}>;
type World=Extract<View,{mode:'world'}>;
type Inspect=Extract<View,{mode:'hero'|'inspect'}>;
export function showCamp(stage:Stage,view:Camp,e:Environment,camera:Director){
 const t=e.time;
 campScene(stage,e,camera);
 for(const [i,p]of campSlots.entries()){
  const hero=view.heroes[i];
  stage.draw('camp-seat',s=>{
   rosette(s,.539,22,0x514b57,0xc99661,3);
  },T(p[0],.012,p[2]));
  if(i===view.selected)band(stage,[p[0],.016,p[2]],.537,0xf8af4e,.68);
  if(hero)contact(stage,[p[0],.018,p[2]],.575,.744,.363);
  if(hero)actor(stage,T(...p,PI+p[0]*.15),hero,{time:t+i*.96,detail:e.low?0:1});
 }
}
export function showWorld(stage:Stage,view:World,e:Environment,camera:Director){
 continent(stage,camera,e,view.selected);
}
export function showHero(stage:Stage,view:Inspect,e:Environment,camera:Director){
 turntable(stage,e,camera);
 const yaw=PI+(view.yaw??0)-.171;
 if(view.mode==='inspect'){
  const {kind,id}=view;
  if(kind==='map'){
   stage.draw('landmark/'+id,s=>landmark(s,id),T(0,.468,0,yaw-PI,0,0,.993),0xffffff,1,'opaque',undefined,e.low?0:1);return;
  }
  if(kind==='defense'){
   const tower=exhibitTower(id,yaw,view.tier,view.variant,view.element);
   const scale=Math.min(1.069,1.08/(defenses[id]?.radius??1));
   drawTower(stage,tower,e,camera,{inspect:true,scale});return;
  }
  if(kind==='enemy'||kind==='boss'){
   const boss=kind==='boss';
   const mob=exhibitEnemy(id,boss,yaw);
   const template=boss?maps[id]:enemies[id];
   drawEnemy(stage,mob,e,camera,{inspect:true,scale:Math.min(1.355,1.877/(template?.height??1.8))});return;
  }
  if(kind==='weapon'){
   const gun=id<7||id===14;
   const tall=id===7||id===11||id===9;
   const angle=gun?PI/2:0;
   drawWeapon(stage,T(gun?.228:0,tall?.728:1,0,yaw+angle,gun?-.25:0,gun?0:-.398,gun?1.237:tall?.983:1.168),id,view.element,view.variant);return;
  }
 }
 const hero=view.hero??{classId:0};
 const worn=view.mode==='inspect'&&view.kind==='armor'?{...hero,appearance:{...hero.appearance,armor:view.id}}:hero;
 actor(stage,T(0,0,0,yaw),worn,{time:e.time,detail:e.low?0:2,celebrate:view.mode==='hero'&&view.celebrate});
}
