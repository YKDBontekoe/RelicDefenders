import { classes, defenses, modes, weapons } from '../content'
import { abilities } from '../content'
import { at, type Arena, type Member, type Structure, blankReport, earnings, movementStats, active, bonus, buildOf, combine, inPlay, alive, playerCount, close, refreshPrivate, still } from './arena'
import { bodyAt, clamp, HZ } from './move'
import type { Point } from '../content/layout'
import type { Hero, HeroBuild, Player, Stat } from './types'

export const duBudget=(a:Arena)=>a.mode===1?0:a.training?480:42+7*a.world.map+(a.mode===4?54:0)
export function initialMana(a:Arena,build:HeroBuild) {
  if(a.training)return 9999
  if(a.mode===1)return 0
  return Math.round((390+28*a.world.map+Math.min(a.world.wave-1,8)*28)*(a.has(1)?.7:1)*bonus(build.stats??{},'mana'))
}
/** Current investment is respected. Redistribute unused DU on roster changes only. */
export function allocate(a:Arena) {
  const members=[...a.members.values()].filter(inPlay)
  if(!members.length)return
  const spent=new Map<Member,number>()
  let free=duBudget(a)
  for(const t of a.structures)if(!t.view.temporary&&t.view.hp>0) {
    const du=defenses[t.view.kind].du
    spent.set(t.owner,(spent.get(t.owner)??0)+du)
    free-=du
  }
  for(const m of a.members.values()){m.view.du=0;m.data.offers=[]}
  while(free-->0) {
    let pick=members[0],lowest=Infinity
    for(const m of members) {
      const current=(spent.get(m)??0)+m.view.du
      if(current<lowest){lowest=current;pick=m}
    }
    pick.view.du++
  }
}
function normalize(a:Arena,incoming:HeroBuild[]) {
  if(!incoming.length||incoming.length>4)throw Error('Select between one and four heroes.')
  const builds=structuredClone(incoming)
  for(const h of builds) {
    if(!classes[h.classId]||h.weapons.length!==2||h.defenses.length!==4||h.abilities.length!==4||
      h.weapons.some(w=>!weapons[w.id])||h.defenses.some(t=>!defenses[t.id])||
      h.abilities.some(t=>!abilities[t.id])||h.ultimate.id<24||!abilities[h.ultimate.id])throw Error('Invalid loadout.')
    // Mentors scale down. Synchronized parties also scale up under-level heroes.
    // Normalize percentages, never lose mechanics (pierce, homing, etc).
    let level=h.level
    if(a.config.scaling==='mentor')level=Math.min(level,a.syncLevel)
    if(a.config.scaling==='sync')level=a.syncLevel
    const scale=clamp((level+20)/(h.level+20),.22,2)
    if(scale!==1)for(const stats of [h.stats,...[...h.weapons,...h.defenses,...h.abilities,h.ultimate].map(t=>t.stats)]) {
      if(!stats)continue
      for(const key of Object.keys(stats) as Stat[]) {
        if(['multishot','ricochet','pierce','homing','split','critBlast','echoes','chainOnCrit','summonOnCrit'].includes(key))continue
        stats[key]=Math.round(stats[key]!*scale*100)/100
      }
    }
    const growth=clamp(level-1,0,99)
    h.stats=combine(h.stats,{health:growth*.7,damage:growth*.55,towerDamage:growth*.55,abilityDamage:growth*.6,towerHealth:growth*.4,petDamage:growth*.55},
      h.classId===3?{weakpoint:20}:h.classId===5?{splash:15}:{})
  }
  return builds
}
function publicHero(h:HeroBuild):Hero {
  const maxHp=Math.round(classes[h.classId].hp*bonus(h.stats??{},'health'))
  const capacity=h.weapons.map(t=>Math.round(weapons[t.id].ammo*bonus(combine(h.stats,t.stats),'magazine')))
  return {id:h.id,name:h.name,classId:h.classId,level:h.level,appearance:h.appearance,
    weapons:h.weapons.map(w=>w.id),skins:h.weapons.map(w=>w.skin??0),elements:h.weapons.map(w=>w.element??weapons[w.id].element),
    defenses:h.defenses.map(t=>t.id),abilities:h.abilities.map(t=>t.id),ultimate:h.ultimate.id,pet:h.pet?.id??-1,
    stage:h.pet?.stage??0,rare:!!h.pet?.rare,accessory:h.pet?.accessory??0,hp:maxHp,maxHp,resource:70,charge:0,
    cooldowns:[0,0,0,0,0,0],weapon:0,ammo:[...capacity],capacity,reload:0,fire:0,draw:0,block:false}
}
function synergies(deck:HeroBuild[]) {
  const ids=new Set(deck.map(h=>h.classId))
  const result:string[]=[]
  if(ids.has(1)&&ids.has(2))result.push('Arcanist + Engineer · Elemental defenses fire 15% faster')
  if(ids.has(4)&&ids.has(2))result.push('Reaper + Engineer · Kills repair damaged defenses')
  if(ids.has(0)&&ids.has(3))result.push('Vanguard + Huntress · +8% maximum health')
  if(ids.has(5)&&ids.has(1))result.push('Alchemist + Arcanist · +12% elemental power')
  if(ids.has(0)&&ids.has(3))for(const h of deck)h.stats=combine(h.stats,{health:8})
  if(ids.has(5)&&ids.has(1))for(const h of deck)h.stats=combine(h.stats,{elemental:12})
  return result
}
export function spawnPlayer(a:Arena,index:number):Point {
  const offset=[0,-1.7,1.7,-3.4,3.4,-5.1,5.1,0]
  return {...a.scene.spawn,x:a.scene.spawn.x+(offset[index]??0),z:a.scene.spawn.z-(index===7?1.8:0)}
}
export function addPlayer(a:Arena,id:string,name:string,incoming:HeroBuild[]) {
  if(a.members.has(id)||a.departed.has(id))throw Error('This player already entered the run.')
  if(a.members.size>=modes[a.mode].max)throw Error('Party full.')
  if(a.world.phase==='defeat'||a.world.phase==='victory')throw Error('Encounter already complete.')
  const deck=normalize(a,incoming)
  const bonuses=synergies(deck)
  const p:Player={...bodyAt(spawnPlayer(a,a.members.size)),id,name,connected:true,ack:0,deck:deck.map(publicHero),active:0,
    mana:initialMana(a,deck[0]),du:0,ready:false,swap:0,state:'alive',timer:0,revive:0,buffs:[]}
  const report=blankReport()
  const member:Member={
    view:p,build:deck,queue:[],frame:still(p),lastInput:-9,seq:0,auto:()=>true,requests:new Map(),earn:earnings(),
    data:{secured:{xp:0,gold:0,essence:0,crystals:0,valor:0,count:0,lost:0},drops:[],risk:[],banked:[],protectedId:'',offers:[],bonuses,prompt:'',report,stats:{},mobility:[],costs:[]},
    invuln:a.inBattle?90:0,recovery:true,deaths:0,hit:0,slow:0,boost:0,power:0,guard:0,ward:0,
    combo:0,comboEnd:0,slam:false,nextPet:0,summon:0,lastPing:-99,secrets:new Set(),pendingCaches:0,charged:[0,0,0],budgetTick:-1,earned:false,
  }
  a.members.set(id,member)
  a.world.players.push(p)
  a.world.reports[id]=report
  refreshPrivate(member)
  allocate(a)
  return member
}
export function updateDeck(a:Arena,m:Member,incoming:HeroBuild[]) {
  if(!a.training)return
  const previous=active(m)
  const deck=normalize(a,incoming)
  m.build=deck
  m.data.bonuses=synergies(deck)
  m.view.deck=deck.map(publicHero)
  m.view.active=Math.max(0,deck.findIndex(h=>h.id===previous.id))
  active(m).weapon=previous.weapon
  refreshPrivate(m)
}
export function reconnect(m:Member,connected:boolean) {
  const p=m.view
  p.connected=connected
  p.ack=0
  m.queue=[]
  m.frame=still(p)
  m.seq=0
  m.lastInput=-9
  if(!connected)p.ready=false
}
export function changeHero(a:Arena,m:Member,slot:number) {
  const p=m.view
  if(!alive(m))return 'Recover before switching heroes.'
  if(!p.deck[slot])return 'That deck slot is empty.'
  if(slot===p.active)return null
  if(a.inBattle&&p.swap>0)return 'Hero switch is recharging.'
  const hero=active(m)
  hero.block=false
  hero.draw=0
  p.active=slot
  p.swap=a.inBattle?30*HZ:0
  m.combo=0
  m.comboEnd=0
  m.slam=false
  refreshPrivate(m)
  a.fx('summon',p,1.2,18,{owner:p.id})
  return null
}
export function grantResource(m:Member,value:number) {
  const h=active(m)
  h.resource=clamp(h.resource+value*bonus(buildOf(m).stats??{},'resource'),0,100)
}
/** Cap sustained ultimate generation separately by source in each second. */
export function charge(a:Arena,m:Member,source:number,value:number) {
  if(!inPlay(m))return
  const sec=Math.floor(a.tick/HZ)
  if(sec!==m.budgetTick){m.charged=[0,0,0];m.budgetTick=sec}
  const gain=Math.min(value,[5.8,4,4.5][source]-m.charged[source])
  if(gain<=0)return
  m.charged[source]+=gain
  const h=active(m)
  const rate=bonus(combine(buildOf(m).stats,buildOf(m).ultimate.stats),'ultimate')
  h.charge=Math.min(100,h.charge+gain*rate)
}
export function heal(a:Arena,source:Member,target:Member,power:number) {
  if(!alive(target)||power<=0)return 0
  const h=active(target)
  const amount=Math.max(0,Math.min(h.maxHp-h.hp,Math.ceil(power)))
  if(!amount)return 0
  h.hp+=amount
  source.data.report.support+=amount
  charge(a,source,2,amount/24)
  a.fx('heal',at(target.view,1.6),.6,15,{owner:source.view.id,amount})
  return amount
}
export function mend(a:Arena,source:Member,t:Structure,power:number) {
  const v=t.view
  if(v.hp<=0)return 0
  const amount=Math.max(0,Math.min(v.maxHp-v.hp,Math.ceil(power)))
  if(!amount)return 0
  v.hp+=amount
  source.data.report.repairs+=amount
  charge(a,source,2,amount/60)
  a.fx('heal',at(v,1),.7,15,{owner:source.view.id,amount})
  return amount
}

export function revive(a:Arena,m:Member,source?:Member,full=false) {
  const v=m.view
  if(!inPlay(m))return
  if(source&&m!==source&&v.state!=='alive') {
    source.data.report.revives++
    source.data.report.support+=100
    charge(a,source,2,5)
  }
  v.state='alive';v.revive=0;v.timer=0
  const h=active(m)
  h.hp=full?h.maxHp:Math.ceil(.55*h.maxHp)
  m.invuln=75
  a.fx('revive',v,2,24,{owner:m.view.id})
}
export function hurt(a:Arena,m:Member,damage:number,origin:Point) {
  const p=m.view
  if(!alive(m)||m.invuln>0||p.dodgeTicks>0||a.training||!a.inBattle)return
  const h=active(m)
  const stats=buildOf(m).stats??{}
  if(m.guard>0)damage*=.4
  if(h.block&&((origin.x-p.x)*Math.sin(p.yaw)+(origin.z-p.z)*Math.cos(p.yaw)>0))damage*=h.draw<=10?0:.18
  if(h.classId===0) {
    grantResource(m,damage*.3)
    if(h.hp<=h.maxHp*.3)damage*=.6
  }
  damage*=1-clamp((stats.armor??0)/100,-1,.78)
  if(a.structures.some(t=>t.view.kind===3&&t.view.hp>0&&t.view.disabled<=0&&close(t.view,p,t.view.range)))damage*=.85
  damage=Math.round(damage)
  if(!damage)return
  h.hp=Math.max(0,h.hp-damage)
  m.hit=90
  a.fx('spark',at(p,1.1),.54,10,{hostile:true,owner:p.id,amount:damage})
  if(h.hp===0) {
    p.state='down';p.timer=20*HZ;p.revive=0
    h.block=false;h.draw=0
    p.dodgeTicks=0;p.slideTicks=0
    m.data.report.deaths++
    m.deaths++
    a.announce(p.name+' is down. Hold interact nearby to revive.')
  }
}
export function processRecovery(a:Arena,m:Member) {
  const p=m.view
  if(p.state==='down') {
    p.timer--
    const helper=[...a.members.values()].find(c=>c!==m&&alive(c)&&c.view.connected&&c.frame.interact&&close(c.view,p,3))
    if(helper) {
      if(++p.revive>=4*HZ)revive(a,m,helper)
    } else p.revive=0
    if(p.timer<=16*HZ&&m.recovery&&playerCount(a)===1&&!a.has(4)) {
      m.recovery=false
      revive(a,m)
    }
    if(p.timer<=0&&p.state==='down') {
      p.state='dead'
      p.timer=a.has(4)||a.mode===1?-1:(15+5*Math.max(0,m.deaths-1))*HZ
    }
  } else if(p.state==='dead'&&p.timer>0&&--p.timer===0) {
    Object.assign(p,bodyAt(a.scene.spawn))
    revive(a,m,undefined,true)
  }
}
export function resetHeroes(a:Arena,m:Member) {
  if(!alive(m))revive(a,m,undefined,true)
  for(const h of m.view.deck) {
    h.hp=h.maxHp
    h.ammo=[...h.capacity];h.reload=0;h.fire=0;h.draw=0;h.block=false
    h.resource=Math.max(h.resource,70)
  }
  m.view.swap=0
  m.recovery=true
  m.deaths=0
  m.slow=0
  m.guard=m.boost=m.power=m.ward=0
  m.hit=0
}
export function clockMember(a:Arena,m:Member) {
  const p=m.view
  if(p.swap>0)p.swap--
  if(m.invuln>0)m.invuln--
  if(m.hit>0)m.hit--
  if(m.boost>0)m.boost--
  if(m.power>0)m.power--
  if(m.guard>0)m.guard--
  if(m.ward>0)m.ward--
  if(m.slow>0)m.slow--
  m.data.stats=movementStats(m)
  const buffs=[]
  if(m.invuln>0)buffs.push('Protected')
  if(m.slow>0)buffs.push('Chilled')
  if(m.boost>0)buffs.push('Overclock')
  if(m.guard>0)buffs.push('Fortified')
  if(m.ward>0)buffs.push('Absorb')
  if(m.power>0)buffs.push('Inspire')
  p.buffs=buffs
  for(const [i,h] of p.deck.entries()) {
    if(h.fire>0)h.fire--
    if(h.reload>0&&--h.reload===0)h.ammo[h.weapon]=h.capacity[h.weapon]
    for(let n=0;n<h.cooldowns.length;n++)if(h.cooldowns[n]>0)h.cooldowns[n]--
    if(a.tick%HZ!==0)continue
    const stats=m.build[i].stats??{}
    const regen=(h.classId===1?7:h.classId===4?1:3)*bonus(stats,'resource')
    h.resource=Math.min(100,h.resource+regen)
    if(i===p.active&&!alive(m))continue
    const recovery=i!==p.active?2:a.inBattle?(m.hit?0:1):8
    h.hp=Math.min(h.maxHp,h.hp+Math.max(0,Math.round((recovery+(stats.regen??0)*.16)*h.maxHp/100)))
    if(a.training) {h.charge=100;h.resource=100}
  }
}

