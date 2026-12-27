import { defenses } from '../content'
import type { Point } from '../content/layout'
import { type Arena, type EnemyState, type Member, alive, at, centerOf, close, toward, within } from './arena'
import { ageEnemy, hostileArea, hurtTower } from './damage'
import { bossImpact, bossTell, hazard, phases } from './encounters'
import { hurt } from './party'
import { normalize } from './weapons'
import { dist2, distance2, HZ } from './move'

function closest<T extends {view:Point}>(items:Iterable<T>,p:Point,include:(item:T)=>boolean,limit=Infinity) {
  let nearest:T|undefined,best=limit*limit
  for(const item of items) {
    if(!include(item))continue
    const d=dist2(p,item.view)
    if(d<best){nearest=item;best=d}
  }
  return nearest
}
function tell(a:Arena,e:EnemyState,dest:Point,kind:string,delay:number,radius:number,aimId:string|number='') {
  const v=e.view
  const wedge=v.kind===1||v.kind===2
  e.target=at(dest);e.purpose=kind;e.aimId=aimId
  v.yaw=toward(v,dest)
  v.tell=delay
  const help=kind==='Heal'||kind==='Haste'
  const warning=kind==='Disable'||kind==='Drain'||kind==='Heal'
  a.fx(wedge?'wedge':warning?'tether':'warn',wedge||warning?v:dest,radius,delay,{
    hostile:!help,to:wedge||warning?dest:undefined,text:kind==='Hit'?undefined:kind,
    element:v.kind===13?2:kind==='Drain'?4:kind==='Disable'?3:0
  })
}
function launch(a:Arena,e:EnemyState) {
  const origin=centerOf(e.view)
  const d=normalize(origin,at(e.target,.6))
  const speed=e.view.kind===10?11:15
  a.addShot({view:{id:a.uid(),kind:'shell',...origin,vx:d.x*speed,vy:d.y*speed,vz:d.z*speed,
    hostile:true,element:e.view.kind===7?1:e.view.kind===16?3:0},
    damage:e.attack,radius:e.view.kind===10?3.5:2,age:0,duration:Math.ceil(Math.sqrt(dist2(origin,e.target))/speed*HZ),bounces:0,remote:false})
}
function resolve(a:Arena,e:EnemyState) {
  const v=e.view
  e.cd=v.kind===1?46:v.kind===10?70:29
  switch(e.purpose) {
    case 'Hit':{
      const ally=a.members.get(String(e.aimId))
      const structure=a.structures.find(t=>t.view.id===e.aimId)
      if(ally) {
        if(alive(ally)&&within(v,ally.view,e.reach+.8)&&Math.abs(v.y-ally.view.y)<2.8)hurt(a,ally,e.attack,v)
        else if(a.mode===1&&within(v,ally.view,4.5)&&ally.view.y>=2.8)launch(a,e)
      } else if(structure) {
        if(close(v,structure.view,e.reach+1.6))hurtTower(a,structure,e.attack*1.38,e)
      } else if(e.aimId==='core') {
        hostileArea(a,e.target,1.35,e.attack,e)
      }
      break
    }
    case 'Slam':hostileArea(a,e.target,3.2,e.attack,e);break
    case 'Ambush':
      if(!a.nav.blocked(e.target.x,e.target.z)) {v.x=e.target.x;v.z=e.target.z;v.y=a.nav.height(v.x,v.z)}
      hostileArea(a,e.target,2.4,e.attack,e);break
    case 'Disable':{
      const tower=a.structures.find(t=>t.view.id===e.aimId)
      if(tower&&close(tower.view,v,7.5)) {
        tower.view.disabled=105
        hurtTower(a,tower,e.attack,e)
      }
      e.cd=75
      break
    }
    case 'Heal':{
      const target=a.foes.find(f=>f.view.id===e.aimId)
      if(target&&target.view.hp>0&&close(v,target.view,12)) {
        const f=target.view
        f.hp=Math.min(f.maxHp,f.hp+Math.min(138,Math.ceil(f.maxHp*.25)))
        a.fx('heal',centerOf(f),1,15,{hostile:true})
      }
      break
    }
    case 'Raise':
      for(const z of a.zones)if(z.kind==='corpse'&&z.hp>0&&z.effect.end>a.tick&&close(z.effect,v,14))z.due=a.tick
      break
    case 'Gate':hazard(a,e,'portal',e.target,198,95);break
    case 'Mortar':hostileArea(a,e.target,3.7,e.attack,e);break
    case 'Frost':hostileArea(a,e.target,3.6,e.attack,e,true);break
    case 'Burst':hostileArea(a,e.target,3.1,e.attack,e);v.hp=0;break
    case 'Volley':launch(a,e);break
    case 'Drain':{
      const m=a.members.get(String(e.aimId))
      if(m&&alive(m)&&close(m.view,v,6.8)) {
        hurt(a,m,e.attack,v);v.hp=Math.min(v.maxHp,v.hp+e.attack)
      }
      break
    }
    case 'Thunder':
      hostileArea(a,v,6.5,e.attack,e)
      for(const ally of a.foes)if(ally!==e&&close(ally.view,v,9))ally.aid=90
      break
    default:if(v.boss>=0)bossImpact(a,e)
  }
}
function strike(a:Arena,e:EnemyState,p:Point,id:number|string) {
  if(e.cd>0)return
  switch(e.view.kind) {
    case 1:return tell(a,e,p,'Slam',36,3.2,id)
    case 2:return tell(a,e,p,'Ambush',24,2.4,id)
    case 10:return tell(a,e,p,'Mortar',43,3.7,id)
    case 13:return tell(a,e,p,'Frost',33,3.6,id)
    case 14:return tell(a,e,e.view,'Burst',21,3.1,id)
    case 19:return tell(a,e,e.view,'Thunder',36,6.5,id)
  }
  if(e.reach>=4)return tell(a,e,p,'Volley',19,1.65,id)
  tell(a,e,p,'Hit',e.view.boss>=0?21:10,1.25,id)
}
function special(a:Arena,e:EnemyState,hero?:Member) {
  const v=e.view
  const core=a.world.objectives[a.scene.routes[v.lane]]
  const target=hero?.view??core
  if(v.boss>=0) {
    if(target)bossTell(a,e,target)
    return
  }
  e.ability=a.tick+85+Math.floor(a.roll()*55)
  switch(v.kind) {
    case 2:if(hero&&within(hero.view,v,14))tell(a,e,hero.view,'Ambush',28,2.4,hero.view.id)
      break
    case 3:{
      const t=closest(a.structures,v,s=>s.view.hp>0&&s.view.disabled===0,7)
      if(t)tell(a,e,t.view,'Disable',43,.28,t.view.id)
      break
    }
    case 4:{
      const other=closest(a.foes,v,x=>x!==e&&x.view.hp>0&&x.view.hp<x.view.maxHp,10)
      if(other)tell(a,e,other.view,'Heal',39,.22,other.view.id)
      break
    }
    case 5:if(a.zones.some(z=>z.kind==='corpse'&&close(v,z.effect,14)))tell(a,e,v,'Raise',33,4)
      break
    case 11:
      if(e.casts<2){e.casts++;tell(a,e,v,'Gate',34,2)}
      break
    case 18:if(hero&&close(hero.view,v,6.6))tell(a,e,hero.view,'Drain',36,.25,hero.view.id)
      break
  }
}
function advance(a:Arena,e:EnemyState,dest:Point) {
  const v=e.view
  const speed=e.speed*(e.slow?.54:1)*(e.aid?1.32:1)*(v.kind===12&&(a.tick-e.started)%115<44?1.82:1)
  if(e.rooted)return
  const next=a.nav.steer(e,dest)
  const d=Math.sqrt(distance2(v,next))
  if(d<.015)return
  v.yaw=toward(v,next)
  const step=Math.min(d,speed/HZ)
  const x=v.x+Math.sin(v.yaw)*step, z=v.z+Math.cos(v.yaw)*step
  if(v.flying){v.x=x;v.z=z;return}
  if(!a.nav.canWalk(v,x,z)){e.disengage=36;return}
  v.x=x;v.z=z;v.y=a.nav.height(x,z)
}
function conditions(a:Arena,e:EnemyState) {
  const v=e.view,age=a.tick-e.started
  if(e.aid>0)e.aid--
  if(v.kind===15&&a.tick%18===0) {
    for(const ally of a.foes)if(ally!==e&&close(ally.view,v,8))ally.aid=21
    a.fx('ring',v,8,13,{hostile:true})
  }
  if(v.kind===8)v.shield=v.part>0&&!e.magnetic&&!e.exposed
  if(v.kind===16)v.shield=age%99<48&&!e.magnetic&&!e.exposed
  if(v.kind===6) {
    v.hidden=e.reveal<=0&&age<165
    if(v.hidden&&age%24===0)a.fx('ring',v,1.5,12,{hostile:true,text:'Burrow'})
  }
  if(v.kind===9) {
    if(v.hidden&&age%50===0)a.fx('loot',v,.72,24,{hostile:true})
    v.hidden=e.reveal<=0&&age<125
  }
  if(a.world.map===7&&v.kind===2)v.hidden=!e.reveal&&age%180<108
  if(v.flying){
    const altitude=a.nav.height(v.x,v.z)+e.air+Math.sin(age*.11+v.id)*.22
    v.y=Math.max(altitude,v.y-.145)
  }else if(!a.training)v.y=a.nav.height(v.x,v.z)
}
function think(a:Arena,e:EnemyState) {
  const v=e.view
  if(v.boss>=0) {
    phases(a,e)
    if(a.world.bossIntro>0)return
  }
  conditions(a,e)
  if(e.stunned||e.view.hp<=0)return
  if(v.tell>0){if(--v.tell===0)resolve(a,e);return}
  const hero=closest(a.members.values(),v,m=>alive(m),a.mode===1?Infinity:28)
  if(e.ability<=a.tick) {
    special(a,e,hero)
    if(v.tell>0)return
  }
  const lane=a.scene.lanes[v.lane]
  const core=a.world.objectives[a.scene.routes[v.lane]]
  const reach=e.reach
  if(!v.flying&&!v.hidden) {
    const blocker=closest(a.structures,v,t=>t.view.hp>0&&defenses[t.view.kind].block,reach+1.3)
    if(blocker) {strike(a,e,blocker.view,blocker.view.id);return}
  }
  if(e.lure&&e.taunt>0&&('deck' in e.lure.view?e.lure.view.state==='alive':e.lure.view.hp>0)) {
    const target=e.lure.view
    if(within(v,target,reach+.8))strike(a,e,target,target.id)
    else advance(a,e,target)
    return
  }
  const pursue=!!hero&&(a.mode===1||v.kind===2||v.kind===9||v.kind===18)
  if(hero&&(pursue||close(v,hero.view,Math.min(4,reach+.45)))) {
    if(within(v,hero.view,reach+.45)||a.mode===1&&hero.view.y>2&&within(v,hero.view,5))strike(a,e,hero.view,hero.view.id)
    else advance(a,e,hero.view)
    return
  }
  if(a.mode===1)return
  if(v.kind===3||v.kind===10||v.kind===14) {
    const tower=closest(a.structures,v,t=>t.view.hp>0,reach+.9)
    if(tower) {strike(a,e,tower.view,tower.view.id);return}
  }
  if(core&&within(v,core,reach+1)) {
    v.hidden=false
    strike(a,e,core,'core')
    return
  }
  if(v.flying||v.kind===6&&v.hidden) {
    if(core)advance(a,e,core)
    return
  }
  if(!lane)return
  while(e.waypoint<lane.length-1&&within(v,lane[e.waypoint],.35))e.waypoint++
  advance(a,e,lane[e.waypoint]??lane[lane.length-1])
}
export function runEnemies(a:Arena) {
  // Any adds spawned by bosses are visited on the following simulation step.
  for(let n=a.foes.length,i=0;i<n;i++) {
    const e=a.foes[i]
    if(e.view.hp<=0)continue
    ageEnemy(a,e)
    if(e.view.hp<=0)continue
    if(!a.training)think(a,e)
    else {
      e.view.hidden=false
      if(a.tick%180===0)e.view.hp=e.view.maxHp
    }
  }
}
