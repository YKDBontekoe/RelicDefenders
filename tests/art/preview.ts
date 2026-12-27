import {createRenderer,type View,type DisplayHero} from '../../apps/client/render/index';
const key=new URLSearchParams(location.search).get('scene')||'camp';
const id=Number(key.match(/\d+/)?.[0]??0);
const canvas=document.querySelector('canvas')!;
const lowEffects=key.includes('low'),reducedMotion=key.includes('still');
const hero:DisplayHero={classId:id%6};
const yaw=key.includes('back')?Math.PI-.235:key.includes('side')?Math.PI*.489:undefined;
async function scene():Promise<View>{
 if(key.startsWith('arena')||key.startsWith('top')||key.startsWith('build')||key.startsWith('aim')){
  const {initPhysics,Mission}=await import('../../packages/sim');
  const {classes}=await import('../../packages/content');
  await initPhysics();
  const map=id,classId=key.includes('melee')?0:2;
  const m=new Mission({runId:'art',seed:714,map,mode:map===10?7:0,difficulty:0,modifiers:[]});
  m.join('me','Player',[{id:'p',name:'Player',classId,level:12,weapons:classes[classId].weapons.map(id=>({id})),
   defenses:[0,1,2,3].map(id=>({id})),abilities:[0,1,2,3].map(id=>({id})),ultimate:{id:24}}]);
  const snapshot=m.snapshot();
  if(key.includes('alt'))snapshot.state=1;
  let look=yaw,pitch=-.145;
  const me=snapshot.players[0];
  if(key.includes('stairs')){me.x=12;me.z=10.63;look=.021;pitch=.241}
  if(key.includes('upper')){me.x=12;me.z=19.833;me.y=4.114;look=.03;pitch=.211}
  if(key.includes('bridge')){me.x=7;me.z=-2.68;look=-.151;pitch=-.229}
  if(key.includes('water')){me.x=-.416;me.z=-1.38;look=.331;pitch=-.242}
  if(key.includes('slate')){me.x=.211;me.z=10.48;look=-.314;pitch=-.142}
  if(key.includes('ground')){me.x=.02;me.z=-7.412;look=-.014;pitch=-.621}
  if(key.includes('western')){me.x=-4.89;me.z=13.748;look=-1.539;pitch=-.162}
  if(key.includes('east')){me.x=9.417;me.z=-4.911;look=1.583;pitch=-.153}
  return {mode:'mission',snapshot,me:'me',overhead:key.startsWith('top'),aiming:key.startsWith('aim'),building:key.startsWith('build'),pitch,distance:4.7,fov:66,yaw:look};
 }
 if(key.startsWith('camp'))return {mode:'camp',heroes:[id%6,(id+1)%6,(id+2)%6,(id+3)%6].map((classId,i)=>key.includes('solo')&&i>0?null:{classId}),selected:0};
 if(key.startsWith('world'))return {mode:'world',selected:id,yaw};
 for(const kind of ['pet','boss','enemy','defense','weapon','decor','map','rune','armor'] as const){
  if(key.startsWith(kind))return {mode:'inspect',kind,id,yaw,hero};
 }
 return {mode:'hero',hero,yaw};
}
async function preview(){
 const p=await createRenderer(canvas);
 let n=0;
 const view={...await scene(),lowEffects,reducedMotion};
 function frame(){
  p.frame(view);
  if(++n===15){
   console.log('READY',JSON.stringify(p.stats()));
   const pins=view.mode==='camp'?p.campPins():view.mode==='world'?p.worldPins():null;
   if(pins)console.log('PINS',JSON.stringify(pins.map(q=>[Math.round(q.x/innerWidth*100),Math.round(q.y/innerHeight*100)])));
  }
  requestAnimationFrame(frame);
 }
 requestAnimationFrame(frame);
}
if(key.startsWith('row')||key.startsWith('close'))await import('./actors');
else await preview();

