import { reactions, defenses } from '../content'
import type { Point } from '../content/layout'
import { type Arena, type Attack, type EnemyState, type Member, type Structure, type Zone, active, at, defenseReport, bonus, buildOf, centerOf, close, combine, deltaAngle, geometryOf, inPlay, toward, within } from './arena'
import { charge, grantResource, heal, hurt, mend, revive } from './party'
import { creditKill } from './rewards'
import { clamp, dist2, HZ } from './move'
import type { Tool } from './types'

export function originAttack(m:Member,source:Attack['source'],tool:Tool,element:number,origin:Point):Attack {
  return {owner:m,source,hero:m.view.active,weapon:tool.id,origin:at(origin),stats:combine(buildOf(m).stats,tool.stats),
    element:tool.element??element,budget:{left:54}}
}
export function breakTower(a:Arena,t:Structure) {
  const v=t.view
  if(v.hp<=0)return
  v.hp=0
  if(!v.temporary) {
    const recipient=inPlay(t.owner)&&a.members.has(v.owner)?t.owner:[...a.members.values()].find(inPlay)
    if(recipient)recipient.view.du+=defenses[v.kind].du
  }
  a.fx('death',v,1.3,18,{owner:v.owner})
  if(v.kind===15) {
    const attack:Attack={owner:t.owner,source:'defense',tower:t,hero:0,weapon:-1,origin:at(v),stats:t.stats,element:v.element,budget:{left:32}}
    area(a,attack,v,5,defenses[15].damage*(1+.45*v.tier)*bonus(t.stats,'towerDamage'))
  }
}
export function hurtTower(a:Arena,t:Structure,damage:number,attacker?:EnemyState) {
  const v=t.view
  if(v.hp<=0||v.temporary||a.training)return
  if(v.kind===0&&attacker&&v.disabled<=0) {
    const attack:Attack={owner:t.owner,source:'defense',tower:t,hero:0,weapon:-1,origin:at(v),stats:t.stats,element:v.element,budget:{left:12}}
    hit(a,attack,attacker,damage*.4*bonus(t.stats,'towerDamage'))
  }
  if(v.hp<=damage)breakTower(a,t)
  else v.hp-=Math.ceil(damage)
}
export function hostileArea(a:Arena,p:Point,radius:number,damage:number,source?:EnemyState,freeze=false) {
  a.fx(freeze?'freeze':'explosion',p,radius,15,{hostile:true,element:freeze?2:1})
  for(const m of a.members.values())if(close(p,m.view,radius+.45)) {
    hurt(a,m,damage,source?.view??p)
    if(freeze&&m.view.dodgeTicks<=0)m.slow=Math.max(70,m.slow)
  }
  for(const t of a.structures)if(close(p,t.view,radius+.65))hurtTower(a,t,damage*1.35,source)
  for(const o of a.world.objectives)if(close(p,o,radius+1.25)) {
    o.hp=Math.max(0,o.hp-Math.ceil(damage*.72));o.hit=13
    a.fx('spark',at(o,1.8),1.2,15,{hostile:true,amount:Math.ceil(damage*.72)})
  }
}
export function control(a:Arena,attack:Attack,e:EnemyState,ticks:number) {
  if(ticks<=0)return
  if(e.view.boss>=0)ticks=Math.ceil(ticks*.22)
  else if(e.view.elite)ticks=Math.ceil(ticks*.66)
  e.stunned=Math.max(e.stunned,ticks)
  if(e.view.boss<0&&e.view.tell>0){
    e.view.tell=0
    e.cd=Math.max(e.cd,22)
  }
  attack.owner.data.report.control+=ticks
  charge(a,attack.owner,2,ticks/100)
}
export function expose(a:Arena,e:EnemyState,ticks:number,text='Guard broken') {
  e.exposed=Math.max(ticks,e.exposed)
  e.view.shield=false
  e.view.part=0
  e.view.tell=0
  e.cd=Math.max(e.cd,24)
  e.stunned=Math.max(e.stunned,23)
  a.fx('shock',centerOf(e.view),2.5,20,{text,element:3})
}
export function damageZone(a:Arena,attack:Attack,z:Zone,power:number) {
  if(z.effect.end<=a.tick||z.hp<=0||z.kind==='gas'||z.kind==='rupture')return
  const fire=z.kind==='roots'&&attack.element===1
  z.hp-=power*(fire?4:1)
  a.fx('spark',z.effect,.75,12,{owner:attack.owner.view.id,amount:Math.ceil(power),element:attack.element})
  if(z.hp>0)return
  z.effect.end=a.tick
  const owner=z.owner
  if(owner&&owner.view.hp>0&&['anchor','roots','tether'].includes(z.kind)) {
    const siblings=a.zones.some(q=>q.owner===owner&&q.kind===z.kind&&q.effect.end>a.tick&&q.hp>0)
    if(!siblings)expose(a,owner,240,'Vulnerable')
  }
  attack.owner.data.report.support+=25
  charge(a,attack.owner,2,2)
  a.fx('explosion',z.effect,1.8,13,{element:3,text:'Interrupted'})
}
function knock(a:Arena,e:EnemyState,p:Point,amount:number) {
  if(e.view.boss>=0||!amount||e.view.kind===20)return
  const v=e.view
  const theta=toward(p,v)
  const x=v.x+amount*Math.sin(theta),z=v.z+amount*Math.cos(theta)
  const dest={x,y:v.y+.65,z}
  if(Math.abs(x)<a.scene.bounds-.5&&Math.abs(z)<a.scene.bounds-.5&&a.physics.clear(at(v,.65),dest)) {
    if(v.flying){v.x=x;v.z=z}
    else a.nav.displace(v,x,z)
  }
}
function kill(a:Arena,attack:Attack,e:EnemyState) {
  const m=attack.owner, v=e.view
  if(a.training&&v.kind===20) {v.hp=v.maxHp;return}
  a.fx('death',at(v,.65),v.boss>=0?3.5:1.2,21,{element:attack.element,owner:m.view.id})
  if(v.boss>=0) {
    a.world.bossIntro=0
    for(const z of a.zones)if(z.owner===e)z.effect.end=a.tick
  }
  if(a.has(2)&&v.kind!==20||v.kind===14) {
    const p=at(v)
    a.fx('warn',p,3.8,26,{hostile:true})
    a.after(26,()=>hostileArea(a,p,3.8,35))
  }
  if(v.kind!==20&&!e.bonusSpawn&&v.boss<0&&a.foes.some(n=>n.view.kind===5&&n.view.hp>0&&within(n.view,v,12))) {
    const fx=a.fx('mark',v,1.2,95,{hostile:true,text:'Corpse'})
    a.zones.push({kind:'corpse',effect:fx,hp:24,due:a.tick+90,lane:v.lane})
  }
  creditKill(a,e,attack)
  if(!inPlay(m))return
  if(m.view.state==='down')revive(a,m,m)
  if(active(m).classId===4) {grantResource(m,9);heal(a,m,m,7)}
  if(m.build.some(h=>h.classId===4)&&m.build.some(h=>h.classId===2)) {
    const wounded=a.structures.filter(t=>t.owner===m&&t.view.hp>0&&t.view.hp<t.view.maxHp)
    if(wounded.length)mend(a,m,wounded[Math.floor(a.roll()*wounded.length)],8)
  }
}
function record(a:Arena,attack:Attack,e:EnemyState,amount:number,crit:boolean) {
  const m=attack.owner,report=m.data.report
  const index=Math.min(3599,Math.floor(a.battleTime/(10*HZ)))
  while(report.timeline.length<=index)report.timeline.push([0,0])
  if(attack.tower) {
    report.defenseDamage+=amount
    report.timeline[index][1]+=amount
    attack.tower.view.damage+=amount
    if(!attack.tower.view.temporary)defenseReport(attack.tower).damage+=amount
    const id=attack.tower.view.kind
    m.earn.defenses[id]=(m.earn.defenses[id]??0)+amount/20
  } else {
    report.damage+=amount
    report.timeline[index][0]+=amount
    if(attack.source==='weapon')m.earn.weapons[attack.weapon]=(m.earn.weapons[attack.weapon]??0)+amount/20
  }
  if(e.view.boss>=0)report.bossDamage+=amount
  if(crit)report.crits++
  if(!inPlay(m))return
  const hero=active(m)
  if(attack.source!=='environment')charge(a,m,attack.tower?1:0,amount/(attack.tower?51:36))
  if(attack.tower&&hero.classId===2)grantResource(m,amount*.014)
  if(hero.classId===0)grantResource(m,amount*.033)
  if(attack.source==='weapon') {
    if(hero.classId===2)grantResource(m,1.2)
    if(hero.classId===3&&crit)grantResource(m,7)
  }
  if(hero.classId===3&&attack.tower&&[1,13,14,23].includes(attack.tower.view.kind))grantResource(m,2)
  if(attack.element&&hero.classId===5)grantResource(m,1)
  const steal=(attack.stats.lifesteal??0)+(attack.drain??0)
  if(steal>0)heal(a,m,m,Math.min(20,amount*steal*.01))
}

function status(a:Arena,attack:Attack,e:EnemyState,depth:number,amount:number) {
  const k=attack.element
  const ticks=bonus(attack.stats,'duration')
  e.lastHit=attack
  if(attack.root&&!e.view.flying)e.rooted=Math.max(e.rooted,Math.ceil(attack.root*ticks*(e.view.boss>=0?.16:1)))
  if(attack.mark)e.marked=Math.max(e.marked,Math.ceil(attack.mark*ticks))
  if(attack.strip)e.corrosion=Math.max(e.corrosion,Math.ceil(attack.strip*ticks))
  if(attack.slow)e.slow=Math.max(e.slow,Math.ceil(attack.slow*ticks))
  if(attack.stun)control(a,attack,e,Math.ceil(attack.stun*ticks))
  if(attack.freeze||k===2) {
    e.chill++
    e.slow=Math.max(e.slow,Math.round(65*ticks))
    if(e.chill>=3||attack.freeze) {
      control(a,attack,e,Math.round((attack.freeze??36)*ticks))
      e.view.frozen=true;e.chill=0
    }
  }
  if(k===1)e.burn=Math.ceil(90*ticks)
  if(k===4)e.poison=Math.ceil(130*ticks)
  if(attack.knockback)knock(a,e,attack.origin,attack.knockback*bonus(attack.stats,'knockback'))
  if(!k||depth>0)return
  if(k===1)ignite(a,attack,e.view)
  if(k===3&&e.wet>0) {
    e.wet=0
    chain(a,attack,e,amount*.55,3,7,depth+1)
  }
  const old=e.until>a.tick?e.element:0
  e.element=k;e.until=a.tick+Math.ceil(115*ticks)
  if(!old||old===k)return
  const index=reactions.findIndex(r=>r.elements.includes(old)&&r.elements.includes(k))
  if(index<0)return
  e.element=0;e.until=0
  const label=reactions[index].name
  a.fx('shock',centerOf(e.view),2.25,18,{element:k,text:label,owner:attack.owner.view.id})
  if(active(attack.owner).classId===5)grantResource(attack.owner,10)
  switch(index) {
    case 0:{
      const fx=a.fx('gas',e.view,3.8,130,{element:4})
      a.zones.push({kind:'gas',effect:fx,hp:1,due:a.tick+130,lane:e.view.lane,attack})
      break
    }
    case 1:e.corrosion=Math.ceil(180*ticks);break
    case 2:area(a,attack,e.view,4.2,amount*.63+24,1);break
    case 3:e.magnetic=180;expose(a,e,180);break
    case 4:chain(a,attack,e,amount*.64+14,4,8,1,true);break
    case 5:e.viral=Math.ceil(180*ticks);break
  }
}
export function ignite(a:Arena,attack:Attack,p:Point) {
  for(const zone of a.zones)if(zone.kind==='gas'&&zone.effect.end>a.tick&&within(zone.effect,p,zone.effect.radius)) {
    zone.effect.end=a.tick
    a.fx('explosion',zone.effect,5.6,18,{element:1,text:'Ignited'})
    area(a,attack,zone.effect,5.6,168,1)
  }
}
function turret(a:Arena,attack:Attack,p:Point) {
  const m=attack.owner
  if(m.summon>a.tick||!inPlay(m))return
  m.summon=a.tick+135
  a.addTower({owner:m,boost:0,due:a.tick+5,stats:attack.stats,expires:a.tick+120,
    view:{id:a.uid(),owner:m.view.id,hero:active(m).id,kind:8,...at(p),yaw:0,aim:0,surface:'ground',hp:100,maxHp:100,
      tier:1,branch:-1,evolution:-1,priority:3,range:12,damage:0,kills:0,disabled:0,element:3,spent:0,temporary:true}})
}
export function hit(a:Arena,attack:Attack,e:EnemyState,power:number,depth=0,weak=false) {
  const v=e.view
  if(v.hp<=0||depth>2||power<=0||attack.budget.left<=0||v.boss>=0&&a.world.bossIntro>0)return 0
  attack.budget.left--
  const m=attack.owner,stats=attack.stats
  let amount=power
  const crit=depth===0&&a.roll()<clamp(.05+(stats.crit??0)*.01,0,.98)
  if(crit)amount*=1.6*bonus(stats,'critDamage')
  if(weak)amount*=1.45*bonus(stats,'weakpoint')
  if(v.elite)amount*=bonus(stats,'eliteDamage')
  if(v.boss>=0)amount*=bonus(stats,'bossDamage')
  if(attack.element&&v.element===attack.element)amount*=.55
  if(e.marked>0)amount*=1.28
  if(e.viral>0)amount*=1.34
  if(e.exposed>0)amount*=1.34
  if(v.frozen&&attack.heavy) {
    amount*=1.7;v.frozen=false
    a.fx('explosion',v,2.1,14,{element:2,text:'Shatter'})
  }
  const frontal=Math.abs(deltaAngle(v.yaw,toward(v,attack.origin)))<1.38
  if(v.shield&&e.magnetic<=0&&e.exposed<=0) {
    if(v.kind===16)amount*=.08
    else if(v.kind===8||v.boss===0)amount*=frontal?.17:1.3
    else amount*=.36
  }
  if(v.part>0) {
    const effect=attack.element===1&&v.boss===1?2.2:1
    v.part=Math.max(0,v.part-Math.max(1,Math.round(amount*effect*(weak?1.7:1))))
    if(!v.part)expose(a,e,180)
  }
  if(v.kind===17||v.kind===1||v.kind===10||v.boss===5) {
    if(e.corrosion<=0&&!weak)amount*=v.kind===17?.6:.79
    else amount*=1.12
  }
  if(v.boss===5&&v.phase===2&&e.exposed<=0)amount*=.09
  if(v.boss===6&&v.flying&&!attack.tower&&attack.heavy)amount*=.65
  if(v.kind===6&&v.hidden&&attack.source==='weapon')amount*=.1
  if(depth===0) {
    amount*=bonus(stats,'elemental',.3,5)
    const threshold=clamp((attack.execute??0)+(stats.execute??0),0,35)
    if(v.boss<0&&v.kind!==20&&v.hp<=v.maxHp*threshold/100)amount=v.hp
  }
  amount=clamp(Math.round(amount),1,v.hp)
  // Honor every major phase transition even when a critical hit would skip one.
  if(v.boss>=0&&v.phase<3) {
    const floor=Math.floor(v.maxHp*(.75-.25*v.phase))
    amount=Math.max(0,Math.min(amount,v.hp-floor))
  }
  if(!amount)return 0
  v.hp-=amount
  v.hit=5
  record(a,attack,e,amount,crit)
  if(weak&&active(m).classId===3)grantResource(m,6)
  if(v.tell>0&&(v.kind===1||v.kind===3||v.kind===4||v.kind===19||v.kind===5)&&
    (weak||amount>=v.maxHp*.18||attack.heavy))control(a,attack,e,20)
  if(depth===0||crit)a.fx('spark',centerOf(v),.6,10,{owner:m.view.id,element:attack.element,amount,crit})
  if(v.hp<=0)kill(a,attack,e)
  else status(a,attack,e,depth,amount)
  if(depth===0&&attack.budget.left>0) {
    if(stats.ricochet)chain(a,attack,e,amount*.54,Math.min(5,stats.ricochet),8,1)
    if(stats.split)chain(a,attack,e,amount*.38,Math.min(5,stats.split*2),4,1)
    if(stats.echoes&&v.hp>0)hit(a,{...attack,element:attack.element%4+1},e,amount*.17*Math.min(3,stats.echoes),1)
    if(crit&&stats.critBlast) {
      a.fx('explosion',v,3.5,12,{element:1})
      area(a,attack,v,3.5,amount*.28*Math.min(3,stats.critBlast),1)
    }
    if(crit&&stats.chainOnCrit)chain(a,{...attack,element:3},e,amount*.6,3,8,1)
    if(crit&&stats.summonOnCrit&&!attack.tower)turret(a,attack,v)
  }
  return amount
}
export function area(a:Arena,attack:Attack,p:Point,radius:number,power:number,depth=0) {
  const r=radius*bonus(attack.stats,'splash',.4,2.2)
  if(attack.element===1&&depth===0)ignite(a,attack,p)
  for(const e of a.foes) {
    if(!attack.budget.left)break
    if(e.view.hp>0&&close(e.view,p,r+geometryOf(e.view).radius))hit(a,attack,e,power,depth)
  }
  if(!depth)for(const z of a.zones)if(close(p,z.effect,r+1))damageZone(a,attack,z,power)
}
export function chain(a:Arena,attack:Attack,start:EnemyState,power:number,count:number,range:number,depth=1,burst=false) {
  let prev=start
  const used=new Set([prev])
  while(count-->0&&attack.budget.left>0) {
    let pick:EnemyState|undefined,best=range*range
    for(const e of a.foes)if(!used.has(e)&&e.view.hp>0) {
      const d=dist2(e.view,prev.view)
      if(d<best){best=d;pick=e}
    }
    if(!pick)break
    used.add(pick)
    a.fx('bolt',centerOf(prev.view),.12,8,{to:centerOf(pick.view),element:attack.element,owner:attack.owner.view.id})
    hit(a,attack,pick,power,depth)
    if(burst) {
      a.fx('explosion',pick.view,2.6,10,{element:3})
      area(a,attack,pick.view,2.6,power*.3,depth+1)
    }
    prev=pick
    power*=.86
  }
}

/** Timers and recurring damage run exactly once per enemy per step. */
export function ageEnemy(a:Arena,e:EnemyState) {
  const v=e.view
  if(v.hit>0)v.hit--
  if(e.cd>0)e.cd--
  if(e.stunned>0)e.stunned--
  if(e.rooted>0)e.rooted--
  if(e.slow>0)e.slow--
  if(e.wet>0)e.wet--
  if(e.marked>0)e.marked--
  if(e.corrosion>0)e.corrosion--
  if(e.viral>0)e.viral--
  if(e.exposed>0)e.exposed--
  if(e.reveal>0)e.reveal--
  if(e.magnetic>0)e.magnetic--
  if(e.taunt>0)e.taunt--
  if(e.pulls>0)e.pulls--
  if(!e.stunned)v.frozen=false
  if(e.until<a.tick)e.chill=0
  if(e.burn>0)e.burn--
  if(e.poison>0)e.poison--
  if(e.lastHit&&a.tick%20===0&&(e.burn||e.poison)) {
    const dot={...e.lastHit,element:0,budget:{left:1},knockback:0,root:0,freeze:0,slow:0,mark:0,strip:0,stun:0}
    hit(a,dot,e,(e.burn?8:0)+(e.poison?6:0),2)
  }
}
