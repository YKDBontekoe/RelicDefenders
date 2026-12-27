import {makePipeline,DAY} from '../../apps/client/render/pipeline';
import {actor} from '../../apps/client/render/actors';
import {Mat,O,UP,cross,sub,unit,T,PI} from '../../apps/client/render/sculpt';
import {head} from '../../apps/client/render/faces';
import {defaultAppearance} from '../../packages/progression/catalog';
import { Director } from '../../apps/client/render/camera';
const canvas=document.querySelector('canvas')!;
const p=await makePipeline(canvas);
const start=performance.now();
let last=start;
let n=0;
const key=new URLSearchParams(location.search).get('scene')||'hero2';
const id=Number(key.match(/\d+/)?.[0]??2);
const row=key.startsWith('row');
const reverse=key.includes('back');
const close=key.includes('close');
const fwd=unit([0,close?-.066:-.085,1]);
function frame(time:number){
 const t=(time-start)*.001,dt=(time-last)*.001;
 p.reset({camera:{eye:[0,close?1.569:1.291,row?-5.7:close?-1.838:-3.86],forward:fwd,right:[1,0,0],up:cross(fwd,[1,0,0]),fov:row?.69:.64,width:innerWidth,height:innerHeight,shadowOrigin:O,shadowExtent:row?5:3.1},
  time:t,dt,low:false,mood:{...DAY,sun:[-.47,.53,-.42],ambient:[.42,.43,.57],key:[.97,.761,.53],horizon:[.154,.181,.254],zenith:[.038,.052,.09],clouds:0},resolution:1.5});
 p.light([-1,1.71,-1.7],0xffe6bf,4,.47);
 p.light([1.13,2.38,.99],0x64beff,4.6,2.1);
 p.draw('field',s=>s.cylinder([0,-.116,0],row?4.7:1.22,.22,0x35384a,Mat.Stone,48));
 for(let k=0;k<(row?6:1);k++){
  const n=row?k:id%6;
  actor(p,T(row?(k-2.5)*1.12:0,0,0,reverse?.228:PI-.162),{classId:n},{time:t,battle:reverse,detail:row?1:2});
 }
 p.submit();
 if(++n===15)console.log('READY',JSON.stringify(p.stats()));
 last=time;
 requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
