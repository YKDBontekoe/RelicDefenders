import type {Renderer, View} from './api';
import {Director, atlas, campSlots} from './camera';
import {makePipeline, DAY, type Environment} from './pipeline';
import {CAMP, NIGHT, regionStyle} from './regions';
import {showCamp,showWorld,showHero} from './menus';
import {MissionScene} from './mission';
import {clamp,max,min} from './sculpt';
export type * from './api';

/** One WebGPU surface shared by the lobby, inspection turntable and live arena. */
export async function createRenderer(canvas:HTMLCanvasElement,onLost?:(reason:string)=>void):Promise<Renderer>{
 const stage=await makePipeline(canvas,onLost);
 const camera=new Director();
 const game=new MissionScene();
 let last=performance.now(),time=0,dead=false;
 const frame=(view:View)=>{
  if(dead)return;
  const now=performance.now(),dt=clamp((now-last)*.001,.0001,.075);
  last=now;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  if(!view.reducedMotion)time+=dt;
  camera.update(view,w,h,dt);
  const low=!!view.lowEffects;
  const menu=view.mode!=='mission';
  const scale=view.scale??(menu&&!low?min(1.58,max(1,Math.sqrt(2350000/(w*h)))):1);
  const res=max(.5,min(2,scale));
  const style=view.mode==='mission'?regionStyle(view.snapshot.map,view.home):undefined;
  const mood=view.mode==='mission'&&view.overhead?{...DAY,density:0,horizon:[.018,.027,.059] as [number,number,number],zenith:[.018,.027,.059] as [number,number,number],clouds:0,stars:0}:
    style?.mood??(view.mode==='camp'?CAMP:view.mode==='world'?{...DAY,density:0}:NIGHT);
  const focus=menu&&view.mode!=='world'?Math.hypot(camera.eye[0],camera.eye[2]):0;
  const env:Environment={camera,time,dt,low,mood,resolution:res,focus};
  stage.reset(env);
  if(view.mode==='mission')game.draw(stage,view,env,camera,style!);
  else if(view.mode==='camp')showCamp(stage,view,env,camera);
  else if(view.mode==='world')showWorld(stage,view,env,camera);
  else showHero(stage,view,env,camera);
  stage.submit();
 };
 return {
  frame,
  project:(x,y,z)=>camera.project(x,y,z),
  worldPins:()=>atlas.map(([x,y,z])=>camera.project(x,y+.31,z)),
  campPins:()=>campSlots.map(([x,y,z])=>camera.project(x,y+2.19,z)),
  ray:(x,y)=>camera.ray(x,y),aim:(x,y)=>camera.aim(x,y),fireAim:()=>camera.fireAim(),
  stats:stage.stats,
  dispose(){if(dead)return;dead=true;stage.dispose()},
 };
}

