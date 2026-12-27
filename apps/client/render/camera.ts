import type { View, Projection, AimHit } from './api';
import type { CameraFrame } from './pipeline';
import { type Point, type Solid, type Layout, layout } from '../../../packages/content/layout';
import { enemies, maps, weapons } from '../../../packages/content';
import { type V, unit, dot, sub, sum, scale, mix, clamp, cross, lerp, point, sin, cos, atan2, PI, abs,max,min,hypot,UP } from './sculpt';

const toPoint=([x,y,z]:V):Point=>({x,y,z});
const direction=(yaw:number,pitch:number):V=>[sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch)];
type Hit={time:number;surface:AimHit['surface']};
const EPS=1e-6;
/** Clip a ray against the same six half-spaces used to draw each solid.
 * For a ramp the upper face slopes in +Z. Positive pad sweeps the camera. */
export function castSolid(o:V,d:V,s:Solid,pad=0):Hit|null {
 let near=-Infinity,far=Infinity;
 let face:AimHit['surface']='wall';
 const x=o[0]-s.x,y=o[1]-s.y,z=o[2]-s.z;
 const slope=s.kind==='ramp'?s.h/s.d:0;
 const top=s.h-(slope?s.h/2:0)+slope*z;
 const plane=(a:number,b:number,surface:AimHit['surface'])=>{
  if(abs(b)<EPS)return a>=0;
  const t=a/b;
  if(b<0){if(t>near){near=t;face=surface}}
  else far=min(far,t);
  return far>=near;
 };
 if(!plane(s.w*.5-x+pad,d[0],'wall')||!plane(s.w*.5+x+pad,-d[0],'wall')||
    !plane(s.d*.5-z+pad,d[2],'wall')||!plane(s.d*.5+z+pad,-d[2],'wall')||
    !plane(y+pad,-d[1],'ceiling')||!plane(top-y+pad,d[1]-d[2]*slope,'ground'))return null;
 return near>=0?{time:near,surface:face}:null;
}
function castLevel(o:V,d:V,scene:Layout,pad=0):Hit|null {
 let hit:Hit|null=null;
 if(d[1]<-EPS){
  const t=(pad-o[1])/d[1];
  if(t>0&&max(abs(o[0]+t*d[0]),abs(o[2]+t*d[2]))<=scene.bounds+pad)hit={time:t,surface:'ground'};
 }
 for(const s of scene.solids) {
  const other=castSolid(o,d,s,pad);
  if(other&&(!hit||other.time<hit.time))hit=other;
 }
 return hit;
}
function boundary(o:V,d:V,extent:number) {
 const tx=abs(d[0])<EPS?Infinity:(extent*Math.sign(d[0])-o[0])/d[0];
 const tz=abs(d[2])<EPS?Infinity:(extent*Math.sign(d[2])-o[2])/d[2];
 return min(tx,tz);
}
export const campSlots:V[]=[[-.69,0,.25],[.69,0,.25],[-1.95,0,-.17],[1.95,0,-.17]];
export const atlas:V[]=[
 [-1.12,.8,-5.7],[-4.8,1,-3.66],[3.14,.9,-4.28],
 [-5.62,1.3,1.01],[1.16,1.45,-.58],[5.65,1.4,-.54],
 [-3.88,1.25,4.35],[-.2,1.3,5.98],[4.3,1.16,4.12],[-2.15,1.31,.84],
];

export class Director implements CameraFrame {
 width=1;
 height=1;
 eye:V=[0,0,-5];
 forward:V=[0,0,1];
 up:V=[0,1,0];
 right:V=[1,0,0];
 fov=1;
 shadowOrigin:V=[0,0,0];
 shadowExtent=20;
 layout=layout(0);
 layoutKey='';
 localOpacity=1;
 private mode='';
 private view?:View;
 private recoil=0;
 private follow=3.35;
 private lens=0;
 private offset=.86;
 private rise=.22;
 private pivot:V=[0,1.4,0];
 private cameraDistance=4;
 private pitchAdjust=0;
 private previousShot=false;
 private direction(yaw:number,pitch:number){
  this.forward=direction(yaw,pitch);
  this.right=[cos(yaw),0,-sin(yaw)];
  this.up=cross(this.forward,this.right);
 }
 private orbit(focus:V,yaw:number,pitch:number,distance:number,fov:number,center:number){
  this.direction(yaw,pitch);
  this.fov=fov;
  const w=(.5-center)*2*Math.tan(fov*.5)*distance*this.width/this.height;
  this.eye=sum(sum(focus,scale(this.forward,-distance)),scale(this.right,w));
 }
 update(view:View,w:number,h:number,dt:number){
  this.view=view;
  this.width=max(w,1);this.height=max(h,1);
  const aspect=this.width/this.height;
  const {mode}=view;
  const key=mode==='mission'?[mode,view.snapshot.config.runId,view.snapshot.map,view.overhead?'map':'hero',view.me].join('/'):mode;
  const instant=key!==this.mode;
  this.mode=key;
  this.localOpacity=1;
  this.shadowOrigin=[0,0,0];
  const yaw=view.yaw??0;
  const center=clamp(view.center??(mode==='world'?.415:.5),.05,.95);
  if(view.mode==='world'){
   const fov=.61;
   const distance=24*max(1.0,2.1/aspect)+3;
   this.orbit([0,.52,0],yaw,clamp(-1.0+(view.pitch??0),-1.34,-.67),distance,fov,center);
   this.shadowExtent=11;
  }else if(view.mode==='camp'){
   this.orbit([0,.94,-.05],.032*sin(yaw),-.105,max(7.25,12.6/aspect),.69,center);
   this.shadowExtent=9;
  }else if(view.mode==='inspect'||view.mode==='hero'){
   const isCharacter=view.mode==='hero'||view.kind==='hero'||view.kind==='armor';
   const fov=.63;
   this.orbit([0,isCharacter?1.07:1.04,0],0,clamp((view.pitch??0)+(isCharacter?-.076:-.208),-1.2,.56),
    (isCharacter?4.7:5.25)*max(1,1.52/aspect),fov,center);
   this.shadowExtent=6;
  }else{
   const snap=view.snapshot;
   const layoutKey=[snap.map,snap.config.seed,snap.state].join('/');
   if(this.layoutKey!==layoutKey){this.layoutKey=layoutKey;this.layout=layout(snap.map,snap.config.seed,snap.state)}
   const player=snap.players.find(p=>p.id===view.me)??snap.players[0];
   const hero=player?.deck[player.active];
   const at=player?point(player):point(this.layout.spawn);
   const pYaw=view.yaw??player?.yaw??0;
   const pPitch=view.pitch??player?.pitch??-.15;
   const b=this.layout.bounds;
   if(view.overhead||!player){
    this.orbit([0,0,0],0,-PI*.5+.0001,b*3.1*max(1,1.08/aspect),.81,.5);
    this.shadowExtent=b*1.35;
    return;
   }
   const boss=snap.enemies.find(e=>e.boss>=0);
   const melee=!!weapons[hero?.weapons[hero.weapon]]?.melee;
   const build=!!view.building,aim=!!view.aiming&&!melee&&!build;
   const motion=!view.fixed&&!view.reducedMotion;
   const base=clamp(view.distance??3.08,1.8,9.5);
   const dist=view.fixed?base:build?base+1.12:aim?base*.63:melee?base+.85:base+(boss?.hp? .42:0);
   const rise=view.fixed?.2:build?.79:aim?.13:melee?.43:.22;
   const shoulder=(view.shoulder??1)*(view.fixed?.88:build?.56:aim?.62:melee?.12:.87);
   const fov=clamp(view.fov??64,60,120)*PI/180;
   const run=hypot(player.vx,player.vz)>7.1;
   const lens=fov*(!motion?1:aim?.81:run?1.045:1);
   const speed=clamp(view.smoothing??.36);
   const k=instant||!speed||view.reducedMotion?1:1-Math.exp(-dt*(32-24*speed));
   this.follow=mix(this.follow,dist,k);
   this.rise=mix(this.rise,rise,k);
   this.offset=mix(this.offset,shoulder,k);
   this.pitchAdjust=mix(this.pitchAdjust,build&&!view.fixed?-.24:0,k);
   this.lens=mix(this.lens,lens,k);
   this.fov=this.lens;
   if(view.firing&&!this.previousShot&&motion&&!view.steady)this.recoil=aim?.007:.011;
   this.previousShot=!!view.firing;
   this.recoil*=Math.exp(-dt*12);
   this.direction(pYaw,clamp(pPitch+this.pitchAdjust+this.recoil,-1.54,1.54));
   const target:V=[at[0],at[1]+(player.slideTicks>0||player.state==='down'?.86:1.42),at[2]];
   // Height damping handles tiny stair corrections. Horizontal input remains immediate.
   const ky=instant||!motion||abs(target[1]-this.pivot[1])>1.3?1:1-Math.exp(-dt*(55-30*speed));
   this.pivot=[target[0],mix(this.pivot[1],target[1],ky),target[2]];
   const offset=sum(scale(this.right,this.offset),scale(this.up,this.rise));
   const boom=sub(offset,scale(this.forward,this.follow));
   const dir=unit(boom),distance=hypot(...boom);
   const collision=castLevel(this.pivot,dir,this.layout,.2);
   const limit=max(.135,min(distance,(collision?.time??Infinity)-.05,boundary(this.pivot,dir,b+.15)));
   this.cameraDistance=min(limit,mix(this.cameraDistance,limit,k));
   this.eye=sum(this.pivot,scale(dir,this.cameraDistance));
   this.localOpacity=clamp((this.cameraDistance-.42)/.88);
   this.shadowExtent=view.lowEffects?18:23;
   this.shadowOrigin=sum(this.pivot,scale(direction(pYaw,0),min(10,this.shadowExtent*.47)));
   if(snap.bossIntro>0&&boss&&!view.fixed&&!view.reducedMotion){
    const focus:V=[boss.x,boss.y+(maps[boss.boss]?.height??3.6)*.52,boss.z];
    const action=clamp(snap.bossIntro*.09);
    const side=direction(boss.yaw+.42,.03);
    const start=sum(focus,scale(side,7.8+min(2,snap.bossIntro*.038)));
    this.eye=lerp(this.eye,start,action);
    const look=unit(lerp(this.forward,unit(sub(focus,start)),action));
    this.direction(atan2(look[0],look[2]),Math.asin(look[1]));
    this.shadowOrigin=focus;
   }
  }
 }
 project(x:number,y:number,z:number):Projection{
  const p:V=[x-this.eye[0],y-this.eye[1],z-this.eye[2]];
  const depth=dot(this.forward,p);
  const mult=.5*this.height/(Math.tan(this.fov*.5)*max(EPS,depth));
  const ax=this.width*.5+dot(p,this.right)*mult,ay=this.height*.5-dot(p,this.up)*mult;
  return {x:ax,y:ay,depth,visible:depth>.045&&ax>=0&&ax<=this.width&&ay>=0&&ay<=this.height};
 }
 private facing(x=this.width*.5,y=this.height*.5):V{
  const d=2*Math.tan(this.fov*.5)/this.height;
  return unit(sum(sum(this.forward,scale(this.right,(x-this.width*.5)*d)),scale(this.up,(this.height*.5-y)*d)));
 }
 ray(x?:number,y?:number){return {origin:toPoint(this.eye),direction:toPoint(this.facing(x,y))}}
 aim(x?:number,y?:number):AimHit|null {
  const d=this.facing(x,y);
  const hit=castLevel(this.eye,d,this.layout);
  return hit?{...toPoint(sum(this.eye,scale(d,hit.time))),surface:hit.surface}:null;
 }
 fireAim(){
  const view=this.view;
  const fallback={yaw:view?.yaw??0,pitch:view?.pitch??0};
  if(view?.mode!=='mission'||view.overhead||view.building)return fallback;
  const me=view.snapshot.players.find(p=>p.id===view.me);
  if(!me)return fallback;
  const origin:V=[me.x,me.y+1.35,me.z],ray=this.forward;
  let t=castLevel(this.eye,ray,this.layout)?.time??80;
  for(const enemy of view.snapshot.enemies){
   if(enemy.hidden)continue;
   const shape=enemy.boss>=0?maps[enemy.boss]:enemies[enemy.kind];
   const h=shape?.height??1.8,r=shape?.radius??.5;
   // Select depth along the actual crosshair ray, preserving headshots.
   const target:V=[enemy.x,enemy.y+h*.5,enemy.z];
   const d=dot(sub(target,this.eye),ray);
   if(d<.1||d>t)continue;
   const p=sum(this.eye,scale(ray,d));
   if(hypot(p[0]-enemy.x,p[2]-enemy.z)<r&&p[1]>=enemy.y&&p[1]<=enemy.y+h)t=d;
  }
  const v=sub(sum(this.eye,scale(ray,max(t,dot(sub(origin,this.eye),ray)+.8))),origin);
  return {yaw:atan2(v[0],v[2]),pitch:clamp(atan2(v[1],hypot(v[0],v[2])),-1.56,1.56)};
 }
}

