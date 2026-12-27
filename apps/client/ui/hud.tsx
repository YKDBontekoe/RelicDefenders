import { useState } from 'preact/hooks'
import {ArrowRight,Castle,Check,ChevronRight,Clock,Coins,Diamond,Flame,Gem,Hand,Heart,Mail,Map as MapIcon,Menu,MessageCircle,Mic,MousePointer2,Pencil,Radar,Shield,Skull,SquareStack,Swords,Target,Users,Wrench,X} from 'lucide-preact'
import {abilities,classes,defenses,enemies,maps,modes,modifiers,pets,priorities,weapons,difficultyName} from '../../../packages/content'
import {decorations,previewLoot,tiers} from '../../../packages/progression'
import type { Snapshot, Player, Tower } from '../../../packages/sim/types'
import {improveCost,repairCost,sellValue} from '../../../packages/sim/build'
import {ask,back,captured,chatOpen,go,localPlayer,mapView,me,messages,page,party,pocket,snap,wheelOpen,toast} from '../store'
import {key,settings} from '../settings'
import {branch,building,buildSlot,cancel,capture,cast,castKeys,choices,coverage,decor,drawing,facility,heatmap,heroKeys,moveTower,operation,pickWheel,ready,reason,selectTower,setBuild,slot,slotKeys,snapGrid,toggleMap,training,trainingStart,upgradeId,upgrades,wheelChoice} from '../play/controls'
import {speaking,voiceActive} from '../play/voice'
import {chat,headquarters,leave,send,vote} from '../net'
import {Art,Bar,Button,Head,IconButton,ItemArt,Panel,Purse,Rule,Shell,fmt,timer} from './common'
import './hud.css'
function AbilityTray({player:p}:{player:Player}){
 const h=p.deck[p.active],b=building.value
 return <div class={'tray '+(b?'buildTray':'')}>
   {b?h.defenses.map((id,i)=>{
    const def=defenses[id]
    return <button aria-pressed={i===buildSlot.value} title={def.name+' · '+def.description} class="slot" onClick={()=>slot(i)}>
     <Art sheet="defenses" n={id}/><kbd>{key(slotKeys[i])}</kbd>
     <small>{pocket.value?.costs[i]??def.cost} ◆ {def.du} DU</small>
    </button>
   }):[...h.abilities,h.ultimate,h.pet].map((id,i)=>{
    const item=i===5?pets[id]:abilities[id]
    if(!item)return null
    const price='cost' in item?item.cost:0
    const remaining=h.cooldowns[i]
    const loaded=(i===4?h.charge:h.resource)>=price&&!remaining
    return <button class={'slot '+(i===4?'ultimate ':'')+(loaded?'':'blocked')} onClick={()=>cast(i)} title={item.name+' · '+('description' in item?item.description:item.ability)+' · '+item.cooldown+'s'}>
     <Art sheet={i===5?'pets':'abilities'} n={id}/>
     {remaining>0&&<b>{Math.ceil(remaining/30)}</b>}
     {i===4&&<span>{Math.floor(h.charge)}%</span>}
     <kbd>{key(castKeys[i])}</kbd>
    </button>
   })}
 </div>
}
function TowerActions({t,p}:{t:Tower,p:Player}){
 return <div class="buildInfo glass">
  <div class="row"><Art sheet="defenses" n={t.kind}/><div class="grow">
  <h3>{defenses[t.kind].name} · {t.tier}/5</h3>
  <small>{fmt(t.damage)} damage · {t.kills} kills · {t.range.toFixed(1)} m</small>
  <Bar val={t.hp} max={t.maxHp}/></div></div>
  {t.owner===p.id&&!t.temporary&&<div class="row wrap tight">
    {t.tier<5&&<Button onClick={()=>operation('upgrade')}><kbd>{key('upgrade')}</kbd>Upgrade {improveCost(t)}</Button>}
    <Button onClick={()=>operation('target')}><kbd>{key('target')}</kbd>{priorities[t.priority]}</Button>
    <Button onClick={()=>operation('reload')}><kbd>{key('reload')}</kbd>Repair {repairCost(t,p)}</Button>
    <Button onClick={()=>operation('relocate')}><kbd>{key('relocate')}</kbd>Move</Button>
    <Button onClick={()=>operation('sell')}><kbd>{key('sell')}</kbd>Sell {sellValue(t)}</Button>
  </div>}
  {reason.value&&<b class="warn">{reason.value}</b>}
 </div>
}
function BuildCard({s,p}:{s:Snapshot,p:Player}){
 const t=s.towers.find(x=>x.id===selectTower.value)
 if(t)return <TowerActions p={p} t={t}/>
 const m=s.towers.find(x=>x.id===moveTower.value)
 const def=defenses[m?.kind??p.deck[p.active].defenses[buildSlot.value]]
 const d=decor.value
 return <div class="buildInfo glass">
  <div class="row between"><h3>{d?decorations[d.kind]:(m?'Move ':'')+def.name}</h3>{!d&&<span class="aqua">{def.range} m · {def.arc}°</span>}</div>
  {!d&&<p>{def.description}</p>}
  <div class="row tight"><kbd>{key('fire')}</kbd> Place <kbd>Wheel</kbd> Rotate <kbd>{key('snap')}</kbd> Snap {snapGrid.value?'on':'off'}</div>
  <span class={reason.value?'warn':'aqua'}>{reason.value||'Valid placement'}</span>
 </div>
}
function Tactical({s,p}:{s:Snapshot,p:Player}){
 const data=pocket.value,zone=maps[s.map],b=building.value
 const [layer,setLayer]=useState(0)
 const [amount,setAmount]=useState(5)
 const [recipient,setRecipient]=useState('')
 const allies=s.players.filter(m=>m.id!==p.id&&m.connected)
 return <><Panel class="mapPanel mapLeft" title="Tactical map" kicker={zone?.name||'Headquarters'}>
   <div class="scroll stack">
    <Button onClick={toggleMap}><kbd>{key('map')}</kbd>Return to hero</Button>
    {s.phase!=='combat'&&(s.activity??s.config.mode)!==1&&<Button aria-pressed={b} onClick={()=>setBuild(!b)}><kbd>{key('build')}</kbd>Remote build</Button>}
    <div class="grid">
    <Button aria-pressed={coverage.value} onClick={()=>coverage.value=!coverage.value}><Radar/>Range</Button>
    <Button aria-pressed={heatmap.value} onClick={()=>heatmap.value=!heatmap.value}><Flame/>Kills</Button>
    </div>
    <Button aria-pressed={drawing.value} onClick={()=>drawing.value=!drawing.value}><Pencil/>{drawing.value?'Stop drawing':'Draw route'}</Button>
    <p>{drawing.value?'Drag to draw. Allies see the line for five seconds.':'Middle-click to ping. Select a defense to manage it.'}</p>
    {zone&&<><h3>Route control</h3><p>{zone.mechanic}</p>
    <h3>Wave {s.wave}</h3>
    {s.forecast.map((count,i)=>count>0?<div class="row between" title={enemies[i].counter}><span>{enemies[i].name}</span><b>{count}</b></div>:null)}
    {s.bossCount?<span class="warn">{zone.boss} ×{s.bossCount}</span>:null}</>}
    {!!s.towers.length&&<><Head>Defenses</Head><div class="row between"><small>Elevation</small><select value={layer} onChange={e=>setLayer(+e.currentTarget.value)}><option value={0}>All</option><option value={1}>Ground</option><option value={2}>Raised</option></select></div>
    {s.towers.filter(t=>layer===0||(layer===2)===(t.y>.1)).map(t=><div class="row tight"><Art sheet="defenses" n={t.kind} size={29}/><div class="grow"><b>{defenses[t.kind].name} · {t.tier}</b><small>{fmt(t.damage)} damage · {t.kills} kills</small></div></div>)}</>}
   </div>
 </Panel>
 <Panel class="mapPanel mapRight" title="Party">
  <div class="scroll stack">
    {s.players.map(m=><div class="row"><Art sheet="heroes" n={m.deck[m.active].classId}/><div class="grow"><b>{m.name}{m.id===p.id?' · You':''}</b><small>{m.connected?m.mana+' mana · '+m.du+' DU':'Reconnecting'}</small></div></div>)}
    {allies.length>0&&<>
      <select aria-label="Transfer to" value={recipient} onChange={e=>setRecipient(e.currentTarget.value)}>{allies.map(p=><option value={p.id}>{p.name}</option>)}</select>
      <div class="row"><input class="grow" type="number" value={amount} min={1} max={Math.max(p.du,1)} onChange={e=>setAmount(+e.currentTarget.value)}/><Button onClick={()=>send({type:'offerDU',amount,to:recipient||allies[0].id})}>Offer DU</Button></div>
    </>}
    {data?.bonuses.map(b=><small class="aqua">{b}</small>)}
    {data?.offers.map(o=><div class="stack"><b>{s.players.find(m=>m.id===o.from)?.name} offers {o.amount} DU</b><div class="grid">{[true,false].map(accept=><Button onClick={()=>send({type:'acceptDU',from:o.from,accept})}>{accept?'Accept':'Decline'}</Button>)}</div></div>)}
    {zone&&<><Head>Run rewards</Head><Purse balances={{gold:data?.pending?.gold,essence:data?.pending?.essence}}/>
    <small>{data?.banked.length??0} banked · {data?.protectedId?1:0} protected · {Math.max(0,(data?.risk.length??0)-(data?.protectedId?1:0))} at risk</small></>}
    {data?.risk.map(l=>{
      const g=previewLoot(me(),l,s.config.difficulty)
      return <button class="listrow" onClick={()=>send({type:'protect',id:l.id})} aria-pressed={data.protectedId===l.id}><ItemArt gear={g} size={30}/><span>{g.name}<small>{data.protectedId===l.id?'Protected':'Protect'}</small></span></button>
    })}
    {modes[s.activity??s.config.mode].risk&&s.phase==='prep'&&s.wave>1&&<Button accent="teal" onClick={()=>ask('Extract now?','Bank this run’s rewards and leave the fight. Allies can continue.','Extract',()=>send({type:'extract'}))}>Extract</Button>}
  </div>
 </Panel></>
}
function Training({s,p}:{s:Snapshot,p:Player}){
 const [kind,pick]=useState(20)
 const stats=s.reports[p.id],start=trainingStart.value
 const amount=stats?stats.damage+stats.defenseDamage-start.damage:0
 return <Panel class="training" title="Training grounds">
  <div class="row between"><b>{fmt(amount)} damage</b><b>{fmt(amount*30/Math.max(30,s.tick-start.time))} DPS</b></div>
  <select value={kind} onChange={e=>pick(+e.currentTarget.value)}><option value={20}>Practice dummies</option>{enemies.map((e,i)=><option value={i}>{e.name}</option>)}</select>
  <Button onClick={()=>{send({type:'train',kind});trainingStart.value={time:s.tick,damage:(stats?.damage??0)+(stats?.defenseDamage??0)}}}>Reset targets</Button>
  <Button onClick={()=>training.value=false}>Close panel</Button>
 </Panel>
}
export function Proposal(){
 const v=party.value?.proposal
 if(!v)return null
 return <div class="vote glass"><p>Travel together to {maps[v.choice.map]?.name??'headquarters'}?</p>
  <b>{modes[v.choice.mode].name} · {difficultyName(v.choice.difficulty)} · {v.yes.length}/{party.value?.size}</b>
  <div class="row center"><Button onClick={()=>vote(false)}>Decline</Button><Button disabled={v.yes.includes(me().id)} accent="teal" onClick={()=>vote(true)}>Accept</Button></div></div>
}
export function Hud(){
 const s=snap.value,p=localPlayer(s)
 if(!s||!p)return null
 const h=p.deck[p.active],cls=classes[h.classId]
 const zone=maps[s.map],hq=s.phase==='fortress',prep=s.phase==='prep'
 const weaponsOnly=(s.activity??s.config.mode)===1
 const b=building.value,map=mapView.value,gun=weapons[h.weapons[h.weapon]]
 const opts=settings.value,bosses=s.enemies.filter(e=>e.boss>=0)
 const target=s.towers.find(t=>t.id===upgradeId.value)
 const info=pocket.value
 const miniLeft=opts.minimapLeft&&!map
 const alive=p.state==='alive'
 return <div class={'hud '+(map?'tactical ':'')+(b?'placement ':'')+(miniLeft?'flip':'')} style={{maxWidth:opts.safeWidth+'px'}}>
   {!map&&<div class="quick">
    <IconButton title="Menu" onClick={()=>go('pause')}><Menu/></IconButton><IconButton title="Party" onClick={()=>go('party')}><Users/></IconButton>
    <IconButton title="Tactical map" onClick={toggleMap}><MapIcon/></IconButton>
    {hq&&<IconButton title="Headquarters" onClick={()=>go('fortress')}><Castle/></IconButton>}
    {voiceActive.value&&<Mic class="aqua"/>}
   </div>}
   {map&&<Tactical s={s} p={p}/>}
   <div class="wave glass">
     {hq?<div class="row center"><Castle/>{party.value?.home?.name} · Headquarters</div>:
     <><div class="row between"><b>{prep?'Preparation':'Wave'} {s.wave}{s.waves?'/'+s.waves:''}</b><span>{zone?.name}</span><b class={prep?'aqua':'warn'}>{prep?s.remaining<0?'∞':timer(s.remaining/30):<><Skull/> {s.toSpawn+s.enemies.length}</>}</b></div>
     <div class="row tight">{s.objectives.map((o,i)=><div class="grow"><Bar val={o.hp} max={o.maxHp} color={o.hit>0?'hp':''}><Diamond/>{s.objectives.length>1?String.fromCharCode(65+i):'Heartstone'} {fmt(o.hp)}</Bar></div>)}</div></>}
     {(s.modifier??-1)>=0&&<small>Wave modifier · {modifiers[s.modifier!].name}</small>}
   </div>
   {!map&&bosses.length>0&&<div class="bossMeters">{bosses.map(e=><div class="glass">
    <div class="row between"><b>{maps[e.boss].boss}</b><span>{Math.ceil(100*e.hp/e.maxHp)}%</span></div>
    <Bar val={e.hp} max={e.maxHp} color="hp"/>
    {e.part>0&&<Bar val={e.part} max={e.maxPart} color="gold"/>}
    <small>{maps[e.boss].counter}</small></div>)}</div>}
   {s.bossIntro>0&&<Button class="skip" onClick={ready}>Skip entrance <kbd>{key('ready')}</kbd></Button>}
   {prep&&<div class="readyGroup"><Button class="ready" accent={p.ready?'teal':'gold'} onClick={ready}>
     {p.ready?<Check/>:<Swords/>}{p.ready?'Ready':s.players.length===1?'Start wave':'Ready up'}{s.players.length>1?' · '+s.players.filter(m=>m.ready).length+'/'+s.players.filter(m=>m.connected&&m.state!=='extracted').length:''} <kbd>{key('ready')}</kbd>
    </Button>
    {!!s.routeOptions?.length&&<div class="glass stack tight">
    <div class="kicker">Vote on the next region</div>
    {s.routeOptions.map((id,i)=><Button aria-pressed={info?.route===!!i} onClick={()=>send({type:'route',risk:!!i})}>{i?'Risky':'Safe'} · {maps[id].name} · {s.routeVotes?.[i]}</Button>)}
    </div>}
    </div>}
   {!map&&<div class="statusLeft">
   {s.players.filter(m=>m.id!==p.id).map(m=><div class="ally glass"><Art sheet="heroes" n={m.deck[m.active].classId} size={30}/><div class="grow"><b class="truncate">{speaking.value.includes(m.id)&&<Mic/>} {m.name}</b>
   <Bar val={m.deck[m.active].hp} max={m.deck[m.active].maxHp} color={m.state==='alive'?'':'hp'}/></div><small>{!m.connected?'Away':m.state!=='alive'?m.state:m.ready?'✓':''}</small></div>)}
   {prep&&!b&&opts.hints&&<div class="context glass"><div class="kicker">Incoming</div><small>{s.forecast.map((n,i)=>n?enemies[i].name+' ×'+n:'').filter(Boolean).join(' · ')}</small><hr/><p>{zone?.mechanic}</p></div>}
   {hq&&<Button onClick={()=>go('fortress')}>Fortress services<ChevronRight/></Button>}
   {p.buffs.map(v=><small class="glass">{v}</small>)}
   {info?.offers.length?<Button onClick={toggleMap}>View DU offer</Button>:null}
   </div>}
   {hq&&training.value&&<Training s={s} p={p}/>}
   {s.notice&&!map&&<div class="notice glass">{s.notice}</div>}
   {!map&&(!alive?<div class="downed glass"><h2>{p.state==='down'?'Downed':p.state==='dead'?'Spectating':'Extracted'}</h2>
   <p>{p.state==='down'?'Get a kill or have an ally revive you.':p.state==='dead'?p.timer<0?'No respawn until next wave.':'Returning in '+timer(p.timer/30):'Your rewards are safe.'}</p>
   {p.state==='down'&&<><b>{timer(p.timer/30)}</b><Bar val={p.revive} max={120}/></>}
   {p.state==='extracted'&&<Button accent="gold" onClick={()=>leave()}>Return to camp</Button>}</div>:
   <div class={'cross '+(b||decor.value?reason.value?'bad':'good':'')}><i/><i/><i/><i/><b/></div>)}
   {!map&&info?.prompt&&<div class="interact glass"><kbd>{key('use')}</kbd> {info.prompt}</div>}
   {b||decor.value?<BuildCard s={s} p={p}/>:null}
   <div class="heroHud">
    <div class="deckMini row tight">{p.deck.map((hero,i)=><button onClick={()=>send({type:'switch',slot:i})} aria-pressed={p.active===i}><Art sheet="heroes" n={hero.classId}/><kbd>{key(heroKeys[i])}</kbd></button>)}{p.swap>0&&<small>{timer(p.swap/30)}</small>}</div>
    <div class="heroBar glass"><div class="row between"><h3>{h.name} <small>Lv. {h.level}</small></h3><span>{'◆'.repeat(p.dodges)}{'◇'.repeat(2-p.dodges)}</span></div>
    <Bar val={h.hp} max={h.maxHp} color="hp"><Heart/> {fmt(h.hp)} / {h.maxHp}</Bar>
    <Bar val={h.resource}>{cls.resource} · {Math.floor(h.resource)}</Bar>
    </div>
   </div>
   <div class="abilitiesWrap">
    <div class="keytip row center">
     {map?<><kbd>{key('map')}</kbd>Return to hero</>:!captured.value&&alive?<button class="capture" onClick={capture}><MousePointer2/>Click to aim</button>:opts.hints?<>{!weaponsOnly&&<><kbd>{key('build')}</kbd>{b?'Cancel':'Build'}</>}<kbd>{key('map')}</kbd>Map<kbd>{key('wheel')}</kbd>Menu</>:null}
    </div>
    {weaponsOnly?<div class="glass survivalHint">Survival · Weapons only</div>:<AbilityTray player={p}/>}
   </div>
   <div class="weaponHud">
    {(s.activity??s.config.mode)!==1&&<Button class="supply" onClick={()=>setBuild(!b)}><kbd>{key('build')}</kbd> {b?'Cancel':'Build'}<span class="aqua"><Gem/> {p.mana}</span><span class="honey"><Shield/> {p.du} DU</span></Button>}
    <button class="gun glass" title={gun.alternate} onClick={()=>slot(h.weapon?0:1)}><Art sheet="equipment" n={h.weapons[h.weapon]}/><div class="grow"><h3>{gun.name}</h3><small>{gun.alternate} · {key('alt')}</small></div><b>{h.reload?timer(h.reload/30):gun.ammo?h.ammo[h.weapon]:'∞'}</b></button>
   </div>
   {chatOpen.value?<form class="chatbox glass" onSubmit={e=>{e.preventDefault();chat((e.currentTarget.elements.namedItem('text') as HTMLInputElement).value);chatOpen.value=false}}>
    {messages.value.slice(-7).map(m=><p><b class="aqua">{m.name}</b> {m.text}</p>)}
    <input name="text" maxLength={230} placeholder="Party chat" ref={el=>{if(el)el.focus()}}/><Button type="submit">Send</Button></form>:null}
   {target&&<div class="scrim"><Panel class="modal" title={'Level '+(target.tier+1)+' · '+defenses[target.kind].name}><p>Choose an evolution. Spend {improveCost(target)} mana.</p>
     {upgrades(target).map((name,i)=><Button onClick={()=>branch(i)}><kbd>{key(slotKeys[i])}</kbd>{name}</Button>)}
     <Button onClick={cancel}>Cancel</Button>
   </Panel></div>}
   {wheelOpen.value&&<div class="scrim"><div class="wheel">{choices.map((name,i)=><button class="btn" aria-pressed={i===wheelChoice.value} onClick={()=>pickWheel(i)} style={{left:(50+Math.sin(i*Math.PI/4)*44)+'%',top:(50-Math.cos(i*Math.PI/4)*44)+'%'}}>{name}</button>)}<IconButton title="Cancel" onClick={cancel}><X/></IconButton></div></div>}
 </div>
}
export function Pause(){
 const s=snap.value
 return <main class="scrim pause">
  <Panel class="pausePanel" title={maps[s?.map??-1]?.name??'Headquarters'} kicker="Online · simulation continues">
   <div class="scroll stack">
    <Button accent="gold" class="cta" onClick={()=>{back();void capture()}}>Resume</Button>
    <Button onClick={()=>go('party')}><Users/>Party & friends</Button>
    {s?.phase==='fortress'&&<Button onClick={()=>go('fortress')}>Fortress services</Button>}
    <div class="grid"><Button onClick={()=>go('inventory')}>Inventory</Button><Button onClick={()=>go('skills')}>Skills</Button>
    <Button onClick={()=>go('help')}>Field guide</Button><Button onClick={()=>go('settings')}>Settings</Button></div>
    {s?.phase==='prep'&&s.wave===1&&<Button onClick={()=>go('world')}>Change mission</Button>}
    <Button onClick={()=>{
       if(s?.phase==='fortress')void leave()
       else ask('Leave the mission?','Keep committed loot. Any unprotected rewards at risk will be lost. You cannot rejoin after leaving.','Leave party',()=>void leave())
    }}>Return to camp</Button>
   </div>
  </Panel>
 </main>
}
