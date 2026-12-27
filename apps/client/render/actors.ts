import type {DisplayHero} from './api';
import {type V,type M,at,T,O,Mat,PI,sin,cos,sides,tint,blend,color,TAU,sum,scale,lerp,mix,sub,cross,dot,unit,clamp,sqrt,max,min,abs,multiply,segment,hypot,vector,position} from './sculpt';
import type {Stage} from './pipeline';
import {heroModel,J,bodyScale} from './costumes';
import {classes,weapons} from '../../../packages/content';
import {defaultAppearance} from '../../../packages/progression/catalog';
import type {Hero} from '../../../packages/sim/types';
import {drawWeapon,muzzle,arc,brass,shield} from './weapons';
import {flute} from './tailor';

export function displayHero(hero:Hero):DisplayHero{
 return {
  classId:hero.classId,appearance:hero.appearance,
  weapon:hero.weapons[hero.weapon],skin:hero.skins[hero.weapon],element:hero.elements[hero.weapon],
  pet:hero.pet>=0?{kind:hero.pet,stage:hero.stage,rare:hero.rare,accessory:hero.accessory}:undefined,
 };
}
export interface ActionPose {
 /** Time and gait phase are independent so the feet can stop cleanly. */
 time:number; step?:number; speed?:number; sidestep?:number;
 battle?:boolean; pitch?:number; aim?:boolean; block?:boolean;
 /** Attack or reload progress, 0 to 1. */
 strike?:number; reload?:number;
 slide?:boolean; jump?:boolean; dodge?:boolean; down?:boolean;
 celebrate?:boolean;
 opacity?:number; detail?:number;
}
/** Two-bone IK with a stable bend pole. Allow tiny stretch for extreme poses. */
export function joint(a:V,b:V,pole:V,l1:number,l2:number):V{
 const d=sub(b,a),axis=unit(d);
 const dist=max(.001,sqrt(dot(d,d)));
 const offset=(dist*dist+l1*l1-l2*l2)/(2*dist);
 const bend=unit(sub(pole,scale(axis,dot(pole,axis))));
 return sum(sum(a,scale(axis,offset)),scale(bend,sqrt(max(.0021,l1*l1-offset*offset))));
}
interface Pose {
 weapon:M; offhand:V; secondary?:M;
}
function hold(id:number,t:number,pitch:number,aim:boolean,hit:number,reload:number,block:boolean,battle:boolean,pose:number,hero:number):Pose{
 const gun=id<5||id===6||id===14;
 const bow=id===5;
 const magic=id===7||id===8;
 const moving=sin(t*1.77);
 const reloadSwing=sin(reload*PI);
 const kick=sin(max(0,1-hit*1.59)*PI)*Number(hit>0);
 const attacking=hit>0?sin(PI*hit):0;
 let weapon:M,offhand:V;
 let secondary:M|undefined;
 if(gun){
  const yaw=battle?-.154:-1.187;
  const resting=[.39,-.07,.221,.51][pose]??0;
  const p=(battle?-.69*pitch:resting)+moving*.013+reloadSwing*.71-kick*.077;
  const grip:V=battle?[aim?.21:.219,.246+pitch*.088,.188-.095*kick]:[.176,.073,.261];
  const size=id===4?.746:.807;
  weapon=T(...grip,yaw,p,-.11*reloadSwing,size);
  offhand=at(weapon,[0,-.009,.401]);
  if(reload>0)offhand=lerp(offhand,at(weapon,[0,-.191,.19]),reloadSwing);
 }else if(bow){
  weapon=battle?T(.029,.258+pitch*.257,.59,-.121,-pitch*.73,.071):T(.343,.029,.226,-.538,.126,-.374,.883);
  offhand=battle?[.243,.254,.066]:[-.219,-.095,.278];
 }else if(magic){
  weapon=T(.397-.232*attacking,.102+.151*attacking+.021*moving,.268+.192*attacking,battle?-.34:.34,
   battle?.321+.46*attacking-pitch*.42:.014+moving*.051,battle?-.093:-.11,.843);
  offhand=[-.392+.21*attacking,.204+.217*attacking+.026*moving,.278+.26*attacking];
 }else{
  const side=(id===10?1.39:1.04);
  const a=hit>0?(hit-.5)*PI:0;
  const swing=sin(a)*attacking;
  const center=block?.171:.38;
  const turn=attacking*side;
  const right:V=[center-.32*swing,.092+.224*turn,.221+.265*attacking];
  const restAngle=id===11?.16:id===12?.36:.52;
  weapon=T(...right,-.13-.92*swing,restAngle+.95*turn-.35*pitch,-.47+1.75*swing,.812);
  if(id===9||id===12||id===11){
   if(battle){
    weapon=T(right[0]-.18,right[1],right[2],-.29-1.42*swing,.49+1.07*attacking-.41*pitch,-.35+1.47*swing,.856);
    offhand=at(weapon,[0,-.154,0]);
   }else{
    if(id===9)weapon=T(.282,.063,.323,-.228,-.258,PI+.148,.783);
    if(id===11)weapon=T(.386,.046,.289,.925,.143,-.279,.817);
    offhand=[-.223,.009,.125];
   }
  }else if(id===13){
   offhand=block?[-.046,.236,.53]:[-.374,.085,.276];
   secondary=T(...offhand,block?.023:-.417,block?0:-.19,.12*moving,.921);
  }else{
   offhand=[-.326+.27*swing,.029+.179*turn,.257+.22*turn];
   secondary=T(...offhand,.171+.88*swing,.413+.83*turn,.51-1.46*swing,.816);
  }
 }
 return {weapon,offhand,secondary};
}
const stance=[
 // separation, left foot lead, hip angle, shoulder angle, spine tilt, lean.
 [.192,.099,-.221,.171,-.027,-.036],
 [.111,.162,.286,-.128,.074,-.028],
 [.177,.107,.342,-.275,-.086,.053],
 [.174,.157,-.224,.379,.049,.043],
 [.199,.207,-.379,.234,-.048,.159],
 [.212,.083,.176,-.266,.034,.079],
];
export function actor(stage:Stage,root:M,hero:DisplayHero,action:ActionPose){
 const id=hero.classId;
 const a={...defaultAppearance(id),...hero.appearance};
 const {height,width,head:headScale}=bodyScale(a,id);
 const base=multiply(root,T(0,0,0,0,0,0,width,height,1));
 const t=action.time,idle=a.idle;
 const dash=!!action.dodge,fall=!!action.down,slide=!!action.slide;
 const speed=clamp((action.speed??0)/5.5),run=clamp(((action.speed??0)-5.5)/4);
 const gait=action.step??t*8;
 const stride=sin(gait)*speed;
 const still=(1-speed);
 const breath=sin(t*2.39+id*.349)*still;
 const bob=breath*.007+abs(cos(gait))*.053*speed;
 const turn=action.sidestep??0,pitch=clamp(action.pitch??0,-1.08,1.08);
 const attack=action.strike??0,reload=action.reload??0;
 const weapon=hero.weapon??classes[id]?.weapons[0]??0;
 const pose=hold(weapon,t,pitch,!!action.aim,attack,reload,!!action.block,!!action.battle,idle,id);
 const [spread,lead,hipTurn,spine,hipShift,bend]=stance[id];
 const stanceWeight=action.battle?.29*still:still;
 const lean=fall?.58:slide?-.38:dash?.47:.052*speed+.108*run-.276*pitch+bend*stanceWeight;
 const hipY=fall?.469:slide?.377:dash?.697:.918+bob-(id===4?.021:0)+.006*sin(t*1.57);
 const x=fall?0:cos(gait)*speed*.038+.017*still*sin(1.76*t)+hipShift*stanceWeight;
 const hips=T(x,hipY,0,-.097*stride+hipTurn*stanceWeight,0,hipShift*stanceWeight);
 const cheer=action.celebrate?clamp(.65+.43*sin(t*4)):0;
 const sway=weapons[weapon]?.melee&&attack>0?sin((attack-.5)*PI*2)*.34:0;
 const yaw=spine*stanceWeight+.165*stride+(action.battle?-.11:.037*breath)-sway;
 const torso=multiply(hips,T(0,.098,0,yaw,lean+(a.celebration===2?.35*cheer:0),fall?.271:-.054*stride-1.36*hipShift*stanceWeight));
 const head=multiply(torso,T(0,.642,.036,-yaw*.81-hipTurn*stanceWeight+.078*sin(t*.838+id),-.43*pitch-.021*breath-.66*lean,fall?.15:-.017*sin(t*1.84),
    headScale/width,headScale/(.5+.5*height),headScale));
 const matrices:M[]=[];
 function set(idx:number,m:M){matrices[idx]=multiply(base,m)}
 set(J.torso,torso);
 set(J.head,head);
 set(J.belt,hips);
 set(J.device,multiply(torso,id===2?T(0,.212,-.302,0,0,-t*.96):T(0,.461,0,t*1.09)));
 set(J.mantle,multiply(torso,T(0,.437,0,.074*sin(t*2.9),.05+.417*speed+.033*breath+.163*run,.021*sin(t*3.1))));
 set(J.tail,multiply(hips,T(0,0,0,.38*sin(t*2.47),.13*breath)));
 let right=position(pose.weapon),left=pose.offhand;
 if(fall){
  right=[.273,-.231,.287];left=[-.345,-.25,.285];
 }else if(cheer>0){
  if(a.celebration===0)left=lerp(left,[-.14,.694,.121],cheer);
  if(a.celebration===1||a.celebration===3)left=lerp(left,[-.428,.973,.13],cheer);
 }
 for(const side of sides){
  const l=side<0;
  const hip=at(hips,[side*.091,0,0]);
  const swing=side*stride;
  const lift=max(0,cos(gait)*side)*speed;
  const land=action.jump?(l?.177:.321):0;
  const lateral=mix(.139,spread,stanceWeight);
  const ankle:V=slide?[side*.156,.116,l?.658:.433]:fall?[side*.181,.102,l?-.411:.32]:
    [side*lateral+swing*Math.sin(turn)*.352,.091+lift*(.226+.056*run)+land,
     -side*lead*stanceWeight+Math.cos(turn)*swing*(.348+.094*run)+(action.jump?(l?.319:-.195):0)];
  const knee=joint(hip,ankle,[side*.299,0,1],.432,.421);
  set(l?J.thighL:J.thighR,segment(hip,knee));
  set(l?J.shinL:J.shinR,segment(knee,ankle));
  set(l?J.footL:J.footR,T(...ankle,side*.244+turn*speed*.67+hipTurn*stanceWeight,lift*.37));
  const shoulder=at(torso,[side*(id===0?.228:id===5?.223:.192),.356,0]);
  const hand=at(torso,l?left:right);
  const elbow=joint(shoulder,hand,[side*.77,-.69,-.418],.309,.303);
  set(l?J.left:J.right,segment(shoulder,elbow));
  set(l?J.armourL:J.armourR,multiply(torso,T(side*(id===0?.224:id===5?.221:.197),.38,0,0,0,
    -side*(.064-.46*max(0,hand[1]-shoulder[1])))));
  set(l?J.foreL:J.foreR,segment(elbow,hand,id===2||id===3?.846:1));
  if((weapon<5||weapon===6||weapon===14)&&!fall&&!cheer){
   const grip=multiply(multiply(torso,pose.weapon),T(0,0,0,0,l?-.081:.116,0,1.235));
   grip[3]=hand[0];grip[7]=hand[1];grip[11]=hand[2];
   set(l?J.handL:J.handR,grip);
  }else set(l?J.handL:J.handR,T(...hand,side*.174,-.113));
 }
 const opacity=action.opacity??1;
 const layer=opacity<1?'translucent':'opaque';
 const key='hero'+id+JSON.stringify(a);
 stage.draw(key,s=>heroModel(s,a,id),base,0xffffff,opacity,layer,matrices,action.detail);
 const main=multiply(multiply(base,torso),pose.weapon);
 if(!fall){
  drawWeapon(stage,main,weapon,hero.element??weapons[weapon]?.element??0,hero.skin??0,opacity,action.detail);
  if(pose.secondary&&cheer===0){
   const secondary=multiply(multiply(base,torso),pose.secondary);
   if(weapon===13)stage.draw('guard'+a.dye+a.trim,s=>shield(s,color(a.dye),color(a.trim),arc,.84),secondary,0xffffff,opacity,layer);
   else drawWeapon(stage,secondary,weapon,hero.element,hero.skin,opacity,action.detail);
  }
  if(id===1&&!action.battle&&!cheer){
   const p=at(matrices[J.handL],[0,.126+.016*sin(t*2),0]);
   stage.draw('orison',s=>{
    s.crystal(O,.052,.149,0x55c7ff);
    s.group(T(0,0,0,0,-.47),()=>s.hoop(O,.081,.003,0x63d6ff,Mat.Light));
   },T(...p,t*1.27));
   stage.light(p,0x4ab4ff,.52,.79);
  }
 }
 return {muzzle:at(main,muzzle(weapon)),head:position(matrices[J.head]),hand:position(matrices[J.handR])};
}

