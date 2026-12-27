import {machines} from './machinery';
import {canals} from './crossings';
import {drawEnemy} from './bestiary';
import {drawTower} from './fortifications';
import {exhibitEnemy,exhibitTower} from './exhibits';
import {structures,boundary} from './architecture';
import {courtyard,routeMarkers} from './roads';
import {heartstones,interactables} from './shrines';
import {contact,embers} from './ambient';
import {horizon} from './landscape';
import {groundAt} from '../../../packages/content/layout';
import type { View } from './api';
import type { Environment, Stage } from './pipeline';
import type { Director } from './camera';
import type { Region } from './regions';
import {T,Mat,PI,point,hypot,atan2,clamp} from './sculpt';
import {displayHero,actor} from './actors';
import {arc,ember} from './weapons';
import {enemies,maps} from '../../../packages/content';
type Mission=Extract<View,{mode:'mission'}>;
export class MissionScene {
 draw(stage:Stage,view:Mission,e:Environment,camera:Director,r:Region){
  const snap=view.snapshot;
  const t=e.time;
  const scene=camera.layout,b=scene.bounds;
  const overhead=!!view.overhead;
  const key=camera.layoutKey+'/'+r.roof;
  stage.draw('court/'+key,s=>courtyard(s,r,scene,snap.map),undefined,0xffffff,1,'opaque',undefined,e.low?0:1);
  stage.draw('walls/'+key+'/'+overhead,s=>structures(s,scene,r,snap.map,overhead),undefined,0xffffff,1,'opaque',undefined,e.low?0:1);
  if(!overhead)horizon(stage,r,snap.map,b);
  boundary(stage,r,scene,snap.map,e.low,overhead);
  if(overhead)for(const obj of scene.solids)if(obj.kind==='bridge'&&!obj.approach){
   const {w,d,x,y,z,h}=obj;
   const long=Math.max(w,d),wide=Math.min(w,d);
   const frame=T(x,y+h+.006,z,w>d?0:PI/2);
   stage.draw('tactical-deck/'+long+'/'+wide,s=>{
    const n=Math.ceil(long/.83),span=long/n,k=wide*.5;
    for(let i=0;i<n;i++){
     const a=i*span-long*.5,b=a+.92*span;
     s.quad([a,0,-k],[b,0,-k],[b,0,k],[a,0,k],i%2===0?0xa67746:0x9c6a37,Mat.Mark);
    }
   },frame,0xffffff,.213,'translucent');
   stage.draw('tactical-edges/'+long+'/'+wide,s=>{
    const n=Math.ceil(long/.964),span=long/n;
    for(const dir of [-1,1])for(let i=0;i<n;i++){
      const a=i*span-long*.5,b=a+.631*span,z=dir*wide*.5;
      s.quad([a,.01,z-.046],[b,.01,z-.046],[b,.01,z+.046],[a,.01,z+.046],0xffda8c,Mat.Mark);
    }
   },frame,0xffffff,.821,'translucent');
  }
  canals(stage,camera,r,snap,e,overhead);
  machines(stage,camera,e,r,snap,overhead);
  heartstones(stage,camera,snap,e);
  interactables(stage,camera,snap,e);
  if(snap.phase==='prep'||view.building||overhead)routeMarkers(stage,camera,scene,e,!!view.building,overhead);
  if(!overhead)embers(stage,camera,camera.eye,t,14,e.low?124:437,r.weather);
  for(const p of snap.players){
   const hero=p.deck[p.active];if(!hero||p.state==='extracted'||p.state==='dead')continue;
   const self=p.id===view.me;
   const opacity=self?camera.localOpacity:1;
   if(opacity<.12)continue;
   contact(stage,[p.x,groundAt(scene,p.x,p.z,p.y+.13)+.043,p.z],.625,.678,.443);
   actor(stage,T(...point(p),self?(view.yaw??p.yaw):p.yaw),displayHero(hero),{
    time:t,battle:true,pitch:self?view.pitch:p.pitch,speed:hypot(p.vx,p.vz),jump:!p.grounded,
    aim:self&&view.aiming,block:hero.block,slide:p.slideTicks>0,dodge:p.dodgeTicks>0,down:p.state==='down',
    opacity,detail:self&&!e.low?1:0,
   });
  }
  for(const mob of snap.enemies){
   drawEnemy(stage,mob,e,camera);
  }
  for(const tower of snap.towers)drawTower(stage,tower,e,camera);
  if(view.ghost){
   const g=view.ghost;
   const tower=exhibitTower(g.kind,g.yaw);
   tower.x=g.x;tower.y=g.y;tower.z=g.z;
   if(g.surface==='ceiling'||g.surface==='wall')tower.surface=g.surface;
   drawTower(stage,tower,e,camera,{ghost:true,valid:g.valid});
  }
 }
}
