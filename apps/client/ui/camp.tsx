import { useState } from 'preact/hooks'
import {signal} from '@preact/signals'
import {ArrowRight,ArrowUp,BookOpen,Castle,Check,ChevronRight,Clock,Flame,Gamepad2,Gem,Hammer,Heart,Map,Network,Package,PawPrint,Plus,RotateCcw,ScrollText,Shield,ShoppingBag,Star,Swords,Trophy,Users,UserRoundCog} from 'lucide-preact'
import {classes,defenses,featured,maps,modes,pets,weapons} from '../../../packages/content'
import {armorSkins,bodyTypes,capes,celebrations,defaultAppearance,hairStyles,markings,masteryRequired,poses,species,starterPets,voices,xpRequired,type Appearance} from '../../../packages/progression'
import {act,ask,back,destination,display,go,invitation,me,orbit,previousRoom,profile,realm,selected,selectedHero,toast,user,working,type Screen} from '../store'
import {join,headquarters} from '../net'
import {Art,Bar,Button,Header,Head,IconButton,Panel,Rule,Shell,Step,Tabs,Tool,useScene} from './common'
import './camp.css'

export const editId=signal('')
const palette=['#173e62','#24b4b1','#468667','#7da13a','#5d4035','#942d31','#da7040','#edbf62','#fff2c7','#c3cbdf','#874cbb','#1a1930']
const skinColors=['#f9d1ab','#edb183','#d79971','#bd805b','#874f34','#623925','#482a24','#86a7a5']
const glow=['Off','Ember','Ice','Storm','Grove','Gold']
export function startHero(id=''){editId.value=id;go('create')}
export function Pins({count,kind,click,names,select=-1}:{count:number,kind:'world'|'camp',click:(n:number)=>void,names:string[],select?:number}){
 return <div class={kind+'Pins'}>{Array.from({length:count},(_,i)=>
  <button class={'pin '+(!names[i]?'empty':'')} title={names[i]||'Add to deck'} aria-pressed={i===select} data-pin={kind} data-index={i} onClick={()=>click(i)}>
    {kind==='world'?<><span>{i+1}</span>{i===select&&<b>{names[i]}</b>}</>:names[i]?<><span>{i+1}</span><b>{names[i]}</b></>:<Plus/>}
  </button>
 )}</div>
}
export function CreateHero(){
 const p=me(),original=p.heroes.find(h=>h.id===editId.value)
 const [c,setClass]=useState(original?.classId??2)
 const [name,setName]=useState(original?.name??'')
 const [a,setAppearance]=useState<Appearance>(()=>original?{...original.appearance}:defaultAppearance(c))
 const [step,setStep]=useState(0)
 const hero=classes[c]
 const patch=(update:Partial<Appearance>)=>setAppearance({...a,...update})
 const option=(label:string,k:keyof Appearance,options:string[])=> <Step label={label} options={options} value={a[k] as number} change={i=>patch({[k]:i})}/>
 const color=(label:string,k:keyof Appearance,paletteList=palette)=><div class="stack tight">
  <div class="row between"><b>{label}</b><input type="color" aria-label={label} value={a[k]} onInput={e=>patch({[k]:e.currentTarget.value})}/></div>
  <div class="swatches">{paletteList.map(col=><button type="button" title={col} aria-pressed={col===a[k]} onClick={()=>patch({[k]:col})} style={{background:col}}/>)}</div>
 </div>
 useScene({mode:'hero',hero:{classId:c,appearance:a,weapon:hero.weapons[0],pet:!p.heroes.length?{kind:starterPets[c]}:undefined},celebrate:step===2})
 async function confirm(){
   const value=name.trim()||hero.name
   const after=await act(original?{type:'appearance',hero:original.id,name:value,appearance:a}:{type:'create',classId:c,name:value,appearance:a})
   if(!after)return
   selected.value=original?.id??after.heroes.at(-1)!.id
   if(original){back();return}
   go('camp',true)
   const {room,invite}=invitation()
   if(room)await join(room,invite)
 }
 return <main class="shell">
  <Header title={original?'Customize hero':p.heroes.length?'Recruit a hero':'Choose your hero'} exit={p.heroes.length?back:null}/>
  <div class="stage">
   <Panel class="rail" kicker={original?'Current class':'Starting class'} title={hero.name}>
    <div class="scroll stack">
     {!original&&<div class="classes grid cols3">{classes.map((h,i)=><button type="button" aria-pressed={i===c} onClick={()=>{setClass(i);setAppearance(defaultAppearance(i))}}>
      <Art sheet="heroes" n={i} title={h.name}/><span>{h.name}</span></button>)}</div>}
     <div class="row between"><span><Heart size={16} class="warn"/> {hero.hp} health</span><b style={{color:hero.color}}>{hero.resource}</b></div>
     <p>{hero.passive}</p>
     <Head>Starting weapons</Head>
     {hero.weapons.map(i=><div class="row"><Art sheet="equipment" n={i}/><div><b>{weapons[i].name}</b><small>{weapons[i].primary} · {weapons[i].alternate}</small></div></div>)}
     <Head>Defenses</Head>
     <div class="row">{[0,1,2,3].map(i=><Art sheet="defenses" n={c*4+i} title={defenses[c*4+i].name}/>)}</div>
     {!p.heroes.length&&<Tool kind="pets" n={starterPets[c]}/>}
     <small>Any class can use any weapon. Learn other classes’ tools in Skills.</small>
    </div>
   </Panel>
   <div class="centerTrack"><small>Drag to rotate</small></div>
   <Panel class="wide heroform" kicker={original?'Wardrobe':'Identity'} title={original?.name||'Make it yours'}>
    <label class="stack tight">Hero name<input value={name} onKeyDown={e=>{if(e.key==='Enter')void confirm()}} onInput={e=>setName(e.currentTarget.value)} maxLength={24} placeholder={hero.name}/></label>
    <Tabs tabs={['Appearance','Armor','Style']} value={step} onChange={setStep}/>
    <div class="scroll stack grow">
    {step===0?<>{option('Species','species',species)}{option('Build','body',bodyTypes)}{option('Face','face',Array.from({length:16},(_,i)=>'No. '+(i+1)))}{option('Hair','hair',hairStyles)}{option('Mark','mark',markings)}{color('Skin','skin',skinColors)}{color('Hair color','hairColor')}{color('Eyes','eyes')}</>:step===1?<><label class="stack tight">Armor style<select value={a.armor} onChange={e=>patch({armor:+e.currentTarget.value})}>{armorSkins.map((n,i)=><option value={i} disabled={!p.cosmetics.includes(i)}>{n}{!p.cosmetics.includes(i)?' · Locked':''}</option>)}</select></label>{option('Cape','cape',capes)}{color('Armor dye','dye')}{color('Trim','trim')}</>:<>{option('Voice','voice',voices)}{option('Idle pose','idle',poses)}{option('Victory','celebration',celebrations)}{option('Aura','aura',glow)}{option('Trail','trail',glow)}</>}
    <Button accent="bare" onClick={()=>{setAppearance(defaultAppearance(c));orbit.yaw=0}}><RotateCcw/>Reset look</Button>
    </div>
    <Button class="cta" accent="gold" disabled={working.value} onClick={confirm}>{original?'Save appearance':p.heroes.length?'Recruit hero':'Enter camp'} <ArrowRight/></Button>
   </Panel>
  </div>
 </main>
}
const links:[Screen,string,typeof Castle][]=[
 ['roster','Heroes',Shield],['inventory','Inventory',Package],['skills','Skills',Network],['pets','Companions',PawPrint],['forge','Blacksmith',Hammer],['runes','Runes',Gem],['market','Marketplace',ShoppingBag],['codex','Codex',BookOpen],['challenges','Challenges',Trophy]
]
export function Camp(){
 const p=me(),hero=selectedHero(p),deck=p.deck.map(id=>p.heroes.find(h=>h.id===id)!)
 const event=featured()
 const other=previousRoom.value
 const q=invitation()
 const challenges=p.pinned.length?p.challenges.filter(c=>p.pinned.includes(c.id)):p.challenges.filter(c=>c.category==='daily').slice(0,2)
 useScene({mode:'camp',heroes:Array.from({length:4},(_,i)=>deck[i]?display(p,deck[i]):null),selected:p.deck.indexOf(hero.id)})
 return <main class="shell camp">
  <Header exit={null} title="Relic Defenders" account><Button accent="bare" onClick={()=>go('account')}>{realm.value==='eternal'?'Eternal':p.season}<ChevronRight/></Button></Header>
  <div class="stage campStage">
   <div class="stack campl">
   <Button accent="gold" class="cta" onClick={()=>go('world')}><Swords/>Play<ArrowRight/></Button>
   <Button class="cta" onClick={()=>void headquarters()}><Castle/> Headquarters</Button>
   <nav class="stack scroll campnav">{links.map(([k,label,Icon])=><button onClick={()=>go(k)}><Icon/>{label}<ChevronRight/></button>)}</nav>
   <Button accent="bare" class="identity" onClick={()=>go('account')}><UserRoundCog/>{user.value?.isAnonymous?'Link guest account':'Account'}<ChevronRight/></Button>
   </div>
   <div class="stack campr">
    {other&&<Button accent="teal" onClick={()=>void join(other.id)}>Rejoin {other.host} · {modes[other.choice.mode].name}</Button>}
    {!other&&q.room&&<Button accent="teal" onClick={()=>void join(q.room,q.invite)}>Accept party invitation</Button>}
    <Button class="cta" onClick={()=>go('party')}><Users/>Party & friends</Button>
    <div class="scroll stack">
     <button class="eventTile" onClick={()=>{destination.value={...destination.peek(),mode:0,map:event};go('world')}}><Art sheet="lands" n={event}/><div><span class="kicker"><Flame/>Featured · +15% loot</span><h3>{maps[event].name}</h3></div></button>
     <Panel><Head extra={<IconButton title="View challenges" onClick={()=>go('challenges')}><ChevronRight/></IconButton>}>{p.pinned.length?'Pinned':'Daily challenges'}</Head>{challenges.map(c=><button class="challenge" onClick={()=>go('challenges')}>
       <div class="row between full"><b>{c.name}</b><small>{c.claimed?'Claimed':c.progress+'/'+c.goal}</small></div><Bar val={c.progress} max={c.goal}/><small>{c.description}</small>
     </button>)}</Panel>
     <Button onClick={()=>go('history')}><Clock/>Run history</Button>
     <Button onClick={()=>go('help')}><Gamepad2/>Field guide</Button>
    </div>
   </div>
   <Pins kind="camp" count={4} names={deck.map(h=>h.name)} click={i=>{if(deck[i]){selected.value=deck[i].id;go('roster')}else if(p.heroes.length>deck.length)go('roster');else startHero()}}/>
   <div class="deckStrip"><div class="kicker">Hero deck</div><div class="row">{Array.from({length:4},(_,i)=>deck[i]?<button title={deck[i].name} onClick={()=>{selected.value=deck[i].id;go('roster')}}><Art sheet="heroes" n={deck[i].classId}/><b>{deck[i].level}</b></button>:<button title={'Add hero '+(i+1)} onClick={()=>p.heroes.length>deck.length?go('roster'):startHero()}><Plus/></button>)}</div></div>
  </div>
 </main>
}
export function Roster(){
 const p=me(),h=selectedHero(p),idx=p.deck.indexOf(h.id),available=p.deck.length<4
 useScene({mode:'hero',hero:display(p,h)})
 function deck(ids:string[]){void act({type:'deck',deck:ids},'Deck updated')}
 return <Shell title="Hero roster">
  <Panel class="rail" kicker={p.heroes.length+' / 24 heroes'} title="Your company">
   <div class="scroll stack grow">{p.heroes.map(hero=><button class="listrow" aria-pressed={hero.id===h.id} onClick={()=>selected.value=hero.id}>
    <Art sheet="heroes" n={hero.classId}/><div class="grow truncate"><h3>{hero.name}</h3><small>{classes[hero.classId].name} · Lv. {hero.level}</small></div>{p.deck.includes(hero.id)&&<kbd>{p.deck.indexOf(hero.id)+1}</kbd>}</button>)}
   </div>
   <Button accent="gold" disabled={p.heroes.length>=24} onClick={()=>startHero()}><Plus/>Recruit a hero</Button>
  </Panel>
  <div class="centerTrack"><small>Drag to rotate</small></div>
  <Panel class="wide" title={h.name} kicker={classes[h.classId].name+' · Level '+h.level}>
   <small>{h.xp} / {xpRequired(h.level)} XP · Prestige {h.prestige}</small><Bar val={h.xp} max={xpRequired(h.level)}/>
   <div class="scroll stack">
    <Rule>Deck · {p.deck.length} / 4</Rule>
    {p.deck.map((id,i)=>{
     const entry=p.heroes.find(v=>v.id===id)!
     return <div class="row"><kbd>{i+1}</kbd><Art sheet="heroes" n={entry.classId}/><b class="truncate grow">{entry.name}</b>
      {i===idx?<IconButton title="Remove from deck" disabled={p.deck.length===1} onClick={()=>deck(p.deck.filter(j=>j!==h.id))}>−</IconButton>:<Button onClick={()=>{
       const next=[...p.deck];next[i]=h.id;if(idx>=0)next[idx]=entry.id;deck(next)
      }}>{idx>=0?'Swap':'Replace'}</Button>}
     </div>
    })}
    {idx<0&&available&&<Button onClick={()=>deck([...p.deck,h.id])}>Add to deck</Button>}
    <p>The first hero leads each run. Switch freely during setup, then every 30 seconds. All four gain XP together.</p>
    <h3>Account mastery {p.mastery}</h3><Bar val={p.masteryXp} max={masteryRequired} color="gold"/>
    <p>Max-level experience builds mastery. Permanent combat bonuses have a cap.</p>
   </div>
   <div class="grid"><Button onClick={()=>go('inventory')}>Inventory</Button><Button onClick={()=>go('skills')}>Skills</Button></div>
   <Button accent="teal" onClick={()=>startHero(h.id)}>Customize</Button>
  </Panel>
 </Shell>
}
