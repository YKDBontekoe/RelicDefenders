import { enemies, facilities, maps } from '../../../packages/content'
import {type Point} from '../../../packages/content/layout'
import {previewLoot,tiers} from '../../../packages/progression'
import type {Snapshot} from '../../../packages/sim/types'
import {clamp,distance2} from '../../../packages/sim/move'
import {graphics,localPlayer,mapView,me,page,pocket} from '../store'
import {settings,gamepad} from '../settings'
import {building,cursor,heatmap,locked,stroke,coverage} from './controls'
import {scene} from './prediction'

const colors=['#ffd499','#fd8767','#70dafe','#cd9bff','#c6ff8c']
const teal='#69fff5',red='#ff765d',cream='#fff0cd',gold='#ffd483'
const cache=new Map<string,number>()
export function ratedDrops(s:Snapshot){
 return pocket.peek()?.drops.map(d=>{
    let rarity=cache.get(d.loot.id)
    if(rarity==null){
      rarity=previewLoot(me(),d.loot,s.config.difficulty).tier
      if(cache.size>512)cache.clear()
      cache.set(d.loot.id,rarity)
    }
    return {...d,rarity}
 })??[]
}
const labels=document.createElement('canvas')
labels.id='floating'
document.body.insertBefore(labels,document.getElementById('app'))
const ctx=labels.getContext('2d')!
function text(str:string,x:number,y:number,color=cream,size=14){
 ctx.textAlign='center';ctx.textBaseline='middle'
 ctx.font='600 '+size+'px "Barlow Condensed", sans-serif'
 ctx.lineWidth=3.5;ctx.lineJoin='round'
 ctx.strokeStyle='#050916ec';ctx.strokeText(str,x,y)
 ctx.fillStyle=color;ctx.fillText(str,x,y)
}
function bar(x:number,y:number,w:number,h:number,n:number,color:string){
 ctx.fillStyle='#101322e6';ctx.fillRect(x-w*.5-1.5,y-1.5,w+3,h+3)
 ctx.fillStyle=color;ctx.fillRect(x-w*.5,y,clamp(n,0,1)*w,h)
}
function dot(x:number,y:number,r:number,color:string,square=false){
 ctx.fillStyle=color;ctx.strokeStyle='#0c1123';ctx.lineWidth=1.5;ctx.beginPath()
 if(square)ctx.rect(x-r,y-r,r*2,r*2)
 else ctx.arc(x,y,r,0,Math.PI*2)
 ctx.stroke();ctx.fill()
}
let oldW=0,oldH=0
export function clearLabels(){if(!labels.hidden)labels.hidden=true}
export function drawLabels(s:Snapshot){
 const r=graphics.peek(),p=localPlayer(s)
 if(page.peek()!=='play'||!r||!p){clearLabels();return}
 labels.hidden=false
 const W=innerWidth,H=innerHeight,scale=Math.min(devicePixelRatio,1.5)
 if(W!==oldW||H!==oldH){
    labels.width=W*scale;labels.height=H*scale;ctx.setTransform(scale,0,0,scale,0,0)
    oldW=W;oldH=H
 }
 ctx.clearRect(0,0,W,H)
 const pref=settings.peek(),layout=scene(s),map=mapView.peek(),cfg=settings.peek()
 const hq=s.phase==='fortress',unit=clamp(H/880,.81,1.5)*pref.hud
 const point=(v:Point,h=0)=>r.project(v.x,v.y+h,v.z)
 const d=layout.bounds
 if(map){
   if(heatmap.peek()){
    const peak=Math.max(1,...s.heat)
    s.heat.forEach((value,i)=>{
      if(!value)return
      const x=(i%16-8)*d/8,z=(Math.floor(i/16)-8)*d/8
      const a=r.project(x,.1,z),b=r.project(x+d/8,.1,z+d/8)
      ctx.fillStyle='rgba(255,73,28,'+Math.min(.8,.16+value/peak*.62)+')'
      ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y)
      text(String(value),(a.x+b.x)/2,(a.y+b.y)/2,cream,12)
    })
   }
   for(const lane of layout.lanes){
      ctx.beginPath();ctx.setLineDash([6,5]);ctx.strokeStyle='#ffc488';ctx.lineWidth=2
      for(const q of lane){const a=point(q);ctx.lineTo(a.x,a.y)}
      ctx.stroke();ctx.setLineDash([])
   }
   for(const t of s.towers){
     const a=point(t),b=r.project(t.x+t.range,t.y,t.z)
     if(coverage.peek()){
       ctx.fillStyle='#5bf3e213';ctx.strokeStyle='#62ffd788';ctx.lineWidth=1
       ctx.beginPath();ctx.arc(a.x,a.y,Math.abs(b.x-a.x),0,Math.PI*2);ctx.stroke();ctx.fill()
     }
     dot(a.x,a.y,6,teal,true);text(String(t.tier),a.x,a.y,cream,12)
     if(heatmap.peek())text(Math.round(t.damage)+' dmg',a.x,a.y+14,cream,13)
   }
   for(const sig of [...s.signals,{points:stroke}]){
     if(!sig.points.length)continue
     ctx.strokeStyle=gold;ctx.lineWidth=3;ctx.beginPath()
     for(const q of sig.points){const a=r.project(q.x,.3,q.z);ctx.lineTo(a.x,a.y)}
     ctx.stroke()
   }
   if(gamepad.peek())dot(cursor.x,cursor.y,5,cream)
 }
 for(const sig of s.signals){
    const q=sig.points[0],a=r.project(q.x,1.4,q.z)
    if(a.visible){dot(a.x,a.y,8,gold);text('!',a.x,a.y,cream,14)}
 }
 for(const [index,o] of s.objectives.entries()){
    const a=point(o,map?.45:3.85)
    if(!a.visible)continue
    const dist=Math.sqrt(distance2(o,p))
    if(!map&&dist<4)continue
    const title='◆ '+(s.objectives.length>1?String.fromCharCode(index+65)+' ':'')+(map?Math.ceil(o.hp/o.maxHp*100)+'%':'Heartstone · '+Math.round(dist)+' m')
    text(title,a.x,a.y-11,teal,15*unit)
    bar(a.x,a.y,78*unit,4*unit,o.hp/o.maxHp,teal)
 }
 if(hq){
    for(const [i,q] of layout.facilities.entries()){
      const a=point(q,map?.6:3.05)
      if(!a.visible||!map&&a.depth>26)continue
      text(facilities[i].name,a.x,a.y,gold,clamp(22-a.depth*.23,12,19)*unit)
    }
 }
 for(const [i,q] of layout.switches.entries()){
    const a=point(q,map?.4:2.55)
    if(!a.visible)continue
    if(map||a.depth<16||s.phase==='prep')text('⚙ '+(maps[s.map]?.choices[(s.state>>i&1)^1]||'Switch'),a.x,a.y,gold,14*unit)
 }
 if(s.phase==='prep'||map)for(const [i,lane] of layout.lanes.entries()){
    const a=point(lane[0],map?.5:4.15)
    if(a.visible)text((lane[0].y>0?'High gate ':'Gate ')+(i+1),a.x,a.y,red,16*unit)
 }
 for(const ally of s.players){
    const a=point(ally,map?0:2.62)
    if(!a.visible)continue
    if(map)dot(a.x,a.y,7,ally.id===p.id?gold:teal)
    if(ally.id===p.id)continue
    const hero=ally.deck[ally.active]
    text((ally.connected?'':'↺ ')+ally.name,a.x,a.y-11,ally.state==='down'?red:teal,16*unit)
    bar(a.x,a.y,58,4,hero.hp/hero.maxHp,teal)
 }
 if(!map)for(const t of s.towers){
    const a=point(t,t.surface==='ceiling'?-1.5:2.1)
    if(!a.visible||a.depth>33)continue
    if(building.peek()||t.hp<t.maxHp*.92||t.disabled>0){
      text(t.disabled>0?'DISABLED':'◆ '+t.tier,a.x,a.y-10,t.disabled>0?red:teal,14*unit)
      bar(a.x,a.y,48,3,t.hp/t.maxHp,teal)
    }
 }
 for(const e of s.enemies){
    if(e.hidden)continue
    const boss=e.boss>=0,def=boss?maps[e.boss]:enemies[e.kind]
    const a=point(e,map?.5:(def?.height||1.8)+.31)
    if(!a.visible)continue
    if(map){dot(a.x,a.y,boss?8:e.elite?5:3.8,e.elite?gold:red);continue}
    const near=Math.hypot(a.x-W/2,a.y-H/2)<190
    if(!boss&&!near&&!e.elite&&e.hp>=e.maxHp&&a.depth>20&&!e.tell)continue
    const sz=clamp(1.38-a.depth*.026,.57,1.1)*unit
    const type=boss?maps[e.boss].boss:enemies[e.kind]?.name||'Target'
    const tint=e.frozen?'#86eaff':e.shield?'#b8c5ff':e.elite?'#ffc869':red
    if(e.tell>0||near||boss||e.elite||e.id===locked.peek()){
       const name=(e.tell?'! ':'')+(e.elite?'ELITE ':'')+(e.shield?'▱ ':'')+type
       text(name,a.x,a.y-11*sz,tint,Math.max(12,15*sz))
    }
    bar(a.x,a.y,(boss?110:52)*sz,4.5*sz,e.hp/e.maxHp,tint)
    if(e.id===locked.peek())text('◇',a.x,a.y+28,cream,31)
 }
 if(!map)for(const d of ratedDrops(s)){
    const a=point(d,1.05)
    if(a.visible&&a.depth<15)text(tiers[d.rarity].icon+' '+tiers[d.rarity].name,a.x,a.y,tiers[d.rarity].color,14*unit)
 }
 if(!map&&cfg.motionNumbers){
  let count=0
  for(const fx of s.effects){
    if(!fx.amount||fx.hostile||fx.owner!==p.id||count>=24)continue
    const t=(s.tick-fx.start)/(fx.end-fx.start||1)
    const a=point(fx,1.65+(pref.reducedMotion?0:t*.58))
    if(!a.visible)continue
    count++
    text((fx.crit?'✦ ':'')+Math.round(fx.amount),a.x+((fx.id*17)%47)-22,a.y-23,fx.crit?gold:colors[fx.element]||cream,(fx.crit?24:17)*unit)
  }
 }
 if(!map)drawMini(s,W,H,unit)
}
function drawMini(s:Snapshot,w:number,h:number,u:number){
 const p=localPlayer(s)!,l=scene(s),me=settings.peek()
 const wide=Math.min(w,me.safeWidth)
 const radius=clamp(Math.min(h*.104,wide*.071)*me.hud,64,165)
 const cx=w/2+(me.minimapLeft?-1:1)*(wide/2-radius-24),cy=radius+23
 ctx.save();ctx.translate(cx,cy)
 ctx.beginPath();ctx.arc(0,0,radius,0,2*Math.PI);ctx.fillStyle='#081225d9';ctx.fill();ctx.strokeStyle='#edd196d4';ctx.lineWidth=2;ctx.stroke()
 ctx.clip()
 const f=radius/(l.bounds*1.28)
 ctx.rotate(-p.yaw)
 for(const q of l.water){
    ctx.fillStyle='#3987afaa';ctx.fillRect((q.x-q.w/2)*f,(-q.z-q.d/2)*f,q.w*f,q.d*f)
 }
 for(const q of l.solids){
    ctx.fillStyle=q.approach==='crossing'?'#ffdabca3':q.approach?'#c0886480':'#b8c7d229';ctx.fillRect((q.x-q.w/2)*f,(-q.z-q.d/2)*f,q.w*f,q.d*f)
 }
 for(const path of l.lanes){
    ctx.beginPath();ctx.strokeStyle='#f59b72a6';ctx.lineWidth=2.3*u
    for(const q of path)ctx.lineTo(q.x*f,-q.z*f)
    ctx.stroke();dot(path[0].x*f,-path[0].z*f,3.8*u,red,true)
    if(path[0].y>0)text('▲',path[0].x*f,-path[0].z*f+10*u,cream,11*u)
 }
 for(const q of l.facilities)dot(q.x*f,-q.z*f,2.65*u,gold,true)
 for(const q of l.switches)dot(q.x*f,-q.z*f,3.6*u,gold,true)
 for(const t of s.towers)dot(t.x*f,-t.z*f,2*u,teal,true)
 for(const e of s.enemies)if(!e.hidden)dot(e.x*f,-e.z*f,(e.boss>=0?5:2.4)*u,e.elite?gold:red)
 for(const o of s.objectives){
    dot(o.x*f,-o.z*f,5.6*u,o.hit>0?red:teal,true)
    if(o.hit>0){ctx.strokeStyle=red;ctx.lineWidth=2;ctx.beginPath();ctx.arc(o.x*f,-o.z*f,10+Math.sin(s.tick*.5)*3,0,Math.PI*2);ctx.stroke()}
 }
 for(const a of s.players)if(a.id!==p.id)dot(a.x*f,-a.z*f,4*u,a.state==='down'?red:'#97afff')
 for(const sig of s.signals){
   const q=sig.points[0];dot(q.x*f,-q.z*f,5*u,gold)
   ctx.strokeStyle=gold;ctx.lineWidth=1.6;ctx.beginPath();for(const v of sig.points)ctx.lineTo(v.x*f,-v.z*f);ctx.stroke()
 }
 ctx.translate(p.x*f,-p.z*f);ctx.rotate(p.yaw)
 ctx.beginPath();ctx.moveTo(0,-9*u);ctx.lineTo(6*u,5*u);ctx.lineTo(0,3*u);ctx.lineTo(-6*u,5*u);ctx.closePath()
 ctx.strokeStyle='#060b1e';ctx.lineWidth=2;ctx.stroke();ctx.fillStyle='white';ctx.fill()
 ctx.restore()
 text('N',cx-Math.sin(p.yaw)*(radius-9),cy-Math.cos(p.yaw)*(radius-9),gold,12*u)
}
