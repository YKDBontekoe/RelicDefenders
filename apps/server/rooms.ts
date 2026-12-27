import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import { Room, matchMaker, type Client, type AuthContext, CloseCode } from '@colyseus/core'
import { encode } from '@msgpack/msgpack'
import { z } from 'zod'
import { daily } from '../../packages/content'
import { roomLimit, type Party, type RoomInfo, type RunChoice, type Proposal, type Visibility, type Receipt } from '../../packages/contracts'
import { delta } from '../../packages/contracts/patch'
import type { GameStore } from '../../packages/db'
import { previewLoot, toLoadout, type Inspection, type Profile, type Realm } from '../../packages/progression'
import { Mission } from '../../packages/sim'
import { configSchema, inputSchema, actionSchema, type Config, type Reward, type Snapshot } from '../../packages/sim/types'
import { metrics } from './metrics'
import { allowed } from './config'

export const rooms = new Map<string, Siege>()
export const active = new Map<string, Siege>()
const graceMs=75000
const id=z.string().min(1).max(100)
const signal=z.strictObject({
 to:id,
 description:z.object({type:z.enum(['offer','answer']),sdp:z.string().max(12000)}).optional(),
 candidate:z.object({candidate:z.string().max(1600),sdpMid:z.string().nullable().optional(),sdpMLineIndex:z.number().nullable().optional(),usernameFragment:z.string().nullable().optional()}).optional()
})
export function validateChoice(c:unknown):Config {
 const cfg=configSchema.parse({...c as object,runId:randomUUID(),seed:randomInt(0xffffffff)})
 if(cfg.mode===5){
   cfg.seed=Math.floor(Date.now()/86400000)
   const {map,modifiers}=daily(cfg.seed)
   Object.assign(cfg,{map,modifiers})
 }
 return cfg
}
type Host={owner:string,realm:Realm,visibility:Visibility,config:Config}
type Ticket={playerId:string,authId:string,realm:Realm,expires:number}
type Member={profile:Profile,client?:Client,expires:number,blocked:string[]}
type Service={store:GameStore,authenticate:(headers:Headers)=>Promise<string|undefined>}
let service:Service
export function registerGame(s:Service){
 service=s
 matchMaker.defineRoomType('siege',Siege)
}
// Authenticated Fastify calls are the only path to a Colyseus seat reservation.
// No generic matchmaker endpoints or client-provided player IDs are exposed.
export async function admit(authId:string,playerId:string,realm:Realm,args:{room?:string,visibility?:Visibility,choice?:RunChoice,invite?:string}) {
 const current=active.get(playerId)
 if(current && current.roomId!==args.room)throw Error('Return to camp before entering another party.')
 const profile=await service.store.profile(playerId,realm)
 if(!profile.deck.length)throw Error('Recruit a hero before leaving camp.')
 const ticket:Ticket={playerId,authId,realm,expires:Date.now()+14000}
 if(args.room){
  const room=rooms.get(args.room)
  if(!room || !room.members.size||room.host.realm!==realm)throw Error('Party expired or in a different realm.')
  if(!room.members.has(playerId)){
    const social=await service.store.social(playerId,realm)
    if(room.host.visibility==='friends'&&!social.friends.some(p=>p.id===room.host.owner))throw Error('This party is open to friends of the leader.')
    if(room.host.visibility==='private' && args.invite!==room.invite)throw Error('Open an invitation from the leader to join.')
    if(!room.canJoin(playerId,social.blocked.map(p=>p.id)))throw Error('This party is unavailable.')
  }
  return matchMaker.joinById(args.room,ticket)
 }
 const host:Host={owner:playerId,realm,visibility:args.visibility||'private',config:validateChoice(args.choice)}
 return matchMaker.create('siege',{...ticket,host})
}

export class Siege extends Room {
 host!:Host
 invite=randomBytes(20).toString('base64url')
 members=new Map<string,Member>()
 private sim!:Mission
 private home?:Inspection
 private last?:Snapshot
 private voice=new Set<string>()
 private full=new Set<Client>()
 private proposal?:Proposal
 private transitioning=false
 private pending=0
 private commits=Promise.resolve()
 private previousStep=0
 private phaseEnded=false
 private disposed=false
 private invalid=new Set<Client>()
 private starting=Date.now()
 private lastChat=new Map<string,number>()
 private cachedPrivate=new Map<string,string>()
 private occupied=new Set<string>()

 info():RoomInfo {
   const {owner,realm,config,visibility}=this.host
   const {mode,map,difficulty,modifiers,scaling}=config
   return {id:this.roomId,host:this.members.get(owner)?.profile.name||'Party',leader:owner,realm,visibility,choice:{mode,map,difficulty,modifiers,scaling},size:this.members.size,limit:roomLimit(mode),phase:this.last?.phase||(mode===7?'fortress':'prep'),wave:this.last?.wave||1}
 }
 canJoin(player:string,blocked:string[]){
   return !this.transitioning&&!this.phaseEnded && this.members.size<roomLimit(this.host.config.mode)
    && ![...this.members].some(([id,m])=>m.blocked.includes(player)||blocked.includes(id))
 }
 private party(){
   const data:Party={...this.info(),invite:this.invite,proposal:this.proposal,home:this.home,voice:[...this.voice]}
   this.broadcast('party',data)
 }
 private player(c:Client):string{return c.userData}
 private reject(c:Client,message:string){
   metrics.rejected++
   c.send('reject',message)
 }
 onCreate(options:{host:Host}){
   this.host=options.host
   this.maxClients=8
   this.maxMessagesPerSecond=100
   this.autoDispose=false
   this.sim=new Mission(options.host.config)
   rooms.set(this.roomId,this)
   this.onMessage('i',(c,data)=>{
      const r=inputSchema.safeParse(data)
      if(!r.success||this.transitioning||!this.sim.input(this.player(c),r.data))metrics.rejected++
   })
   this.onMessage('a',(c,data)=>{
      const r=actionSchema.safeParse(data)
      if(!r.success ||this.transitioning)return this.reject(c,'Invalid command.')
      const error=this.sim.action(this.player(c),r.data)
      if(error)return this.reject(c,error)
      this.settle()
   })
   this.onMessage('resync',c=>{this.full.add(c);this.party()})
   this.onMessage('propose',(c,options)=>{
     if(this.transitioning||this.proposal||this.pending)return this.reject(c,'A vote or reward is still pending.')
     if(this.members.size>roomLimit(options?.mode))return this.reject(c,'This activity needs a smaller party.')
     if(this.last?.phase==='combat'||(this.last?.phase==='prep'&&this.last.wave>1))return this.reject(c,'Finish this encounter or leave the party first.')
     try{
       const {mode,map,difficulty,modifiers,scaling}=validateChoice(options)
       this.proposal={by:this.player(c),choice:{mode,map,difficulty,modifiers,scaling},yes:[this.player(c)],expires:Date.now()+30000}
       this.vote(c,true)
     }catch{this.reject(c,'Invalid destination.')}
   })
   this.onMessage('vote',(c,data)=>this.vote(c,data===true))
   this.onMessage('chat',(c,text)=>{
      const id=this.player(c),m=this.members.get(id)
      if(!m||typeof text!=='string'||!text.trim()||Date.now()-(this.lastChat.get(id)||0)<600)return
      this.lastChat.set(id,Date.now())
      for(const [to,member] of this.members)if(!member.blocked.includes(id)&&!m.blocked.includes(to))
        member.client?.send('chat',{id,name:m.profile.name,text:text.trim().slice(0,230)})
   })
   this.onMessage('voice',(c,on)=>{
     const who=this.player(c)
     if(on===true)this.voice.add(who);else this.voice.delete(who)
     this.party()
   })
   this.onMessage('signal',(c,msg)=>{
     const result=signal.safeParse(msg)
     if(!result.success)return
     const {to,...data}=result.data,from=this.player(c),m=this.members.get(to)
     if(m && !m.blocked.includes(from) && this.voice.has(from)&&this.voice.has(to))m.client?.send('signal',{from,...data})
   })
   this.onMessage('*',(c)=>this.reject(c,'Unknown message.'))
   this.setFixedTimestep(({tick})=>this.runTick(tick),30)
 }
 async onAuth(c:Client,options:Ticket,ctx:AuthContext){
    if(!allowed(ctx.headers.get('origin'))||options.expires<Date.now()||this.host.realm!==options.realm)return false
    const authId=await service.authenticate(ctx.headers)
    if(!authId||authId!==options.authId)return false
    return {player:options.playerId}
 }
 async onJoin(c:Client,options:Ticket){
   const id=options.playerId,realm=this.host.realm
   if(this.occupied.has(id)||this.members.get(id)?.client||active.has(id)&&active.get(id)!==this)
     throw Error('You already have an active connection.')
   this.occupied.add(id)
   active.set(id,this)
   try{
    const [profile,social]=await Promise.all([service.store.profile(id,realm),service.store.social(id,realm)])
    const blocked=social.blocked.map(x=>x.id)
    if(!profile.deck.length||this.transitioning||!this.members.has(id)&&!this.canJoin(id,blocked))throw Error('Cannot enter this party.')
    if(this.host.config.mode===7&&id===this.host.owner)this.home=await service.store.inspect(id,realm,id)
    if(this.members.has(id))this.sim.reconnect(id)
    else this.sim.join(id,profile.name,toLoadout(profile))
    c.userData=id
    this.members.set(id,{client:c,profile,blocked,expires:Infinity})
    this.pickup(profile)
    this.cachedPrivate.delete(id)
    this.full.add(c)
    this.party()
    c.send('profile',profile)
   }finally{
     if(!this.members.has(id)&&active.get(id)===this)active.delete(id)
     this.occupied.delete(id)
   }
 }
 private pickup(p:Profile){
   this.sim.setAutoPickup(p.id,loot=>p.pickup===0||(p.pickup<8&&previewLoot(p,loot,this.host.config.difficulty).tier>=p.pickup))
 }
 // A fresh seat always repeats authentication, even on reconnect. Keep the
 // simulation slot and towers in the meantime, independent of the socket.
 onLeave(c:Client,code?:number){
   const id=this.player(c),m=this.members.get(id)
   if(!m||m.client!==c)return
   this.voice.delete(id)
   this.full.delete(c)
   this.invalid.delete(c)
   m.client=undefined
   if(code===CloseCode.CONSENTED)this.expire(id)
   else{
     m.expires=Date.now()+graceMs
     this.sim.disconnect(id)
   }
   this.party()
 }
 private expire(id:string){
    this.sim.leave(id)
    this.settle()
    this.members.delete(id)
    this.cachedPrivate.delete(id)
    if(active.get(id)===this) active.delete(id)
    this.proposal=undefined
    if(this.host.owner===id&&this.members.size){
      this.host.owner=this.members.keys().next().value!
      if(this.host.config.mode===7)void this.refreshHome()
    }
    if(!this.members.size)this.starting=0
 }
 async refreshHome(){
   const id=this.host.owner
   const home=await service.store.inspect(id,this.host.realm,id)
   if(this.host.owner===id&&this.host.config.mode===7){
     this.home=home;this.party()
   }
 }
 async refresh(p:Profile){
    const m=this.members.get(p.id)
    if(!m ||this.host.realm!==p.realm||m.profile.revision>p.revision)return
    m.profile=p
    this.pickup(p)
    if(this.host.config.mode===7&&!this.transitioning){
      this.sim.updateDeck(p.id,toLoadout(p))
      if(p.id===this.host.owner)await this.refreshHome()
    }
 }
 private vote(c:Client,yes:boolean){
    const vote=this.proposal
    if(!vote||this.transitioning)return
    if(!yes){this.proposal=undefined;this.party();return}
    const id=this.player(c)
    if(!vote.yes.includes(id))vote.yes.push(id)
    this.party()
    if([...this.members].every(([id,m])=>m.client&&vote.yes.includes(id)))void this.travel(vote.choice)
 }
 private async travel(choice:RunChoice){
   this.transitioning=true
   this.proposal=undefined
   let next:Mission|undefined
   try{
     await this.commits
     const config=validateChoice(choice)
     const profiles=await Promise.all([...this.members.keys()].map(id=>service.store.profile(id,this.host.realm)))
     const home=config.mode===7?await service.store.inspect(this.host.owner,this.host.realm,this.host.owner):undefined
     if(profiles.length>roomLimit(config.mode)||profiles.some(p=>!p.deck.length||!this.members.get(p.id)?.client))throw Error('Party changed.')
     next=new Mission(config)
     for(const p of profiles)next.join(p.id,p.name,toLoadout(p))
     this.sim.dispose()
     this.sim=next;next=undefined
     this.host.config=config
     this.home=home
     this.last=undefined
     this.phaseEnded=false
     this.cachedPrivate.clear()
     for(const p of profiles){
       const m=this.members.get(p.id)!
       m.profile=p
       this.pickup(p)
       this.full.add(m.client!)
       m.client!.send('profile',p)
     }
     this.party()
   }catch(e){next?.dispose();console.error('Travel failed',e);this.broadcast('reject','Party changed. Try a new vote.')}
   finally{this.transitioning=false}
 }
 private settle(){
    for(const reward of this.sim.drainRewards()){
      this.pending++
      this.commits=this.commits.then(()=>this.persist(reward))
    }
 }
 private async persist(reward:Reward){
   const start=performance.now()
   for(let retry=0;;retry++){
     try{
       const p=await service.store.settle(reward.playerId,this.host.realm,reward)
       metrics.written(performance.now()-start)
       const m=this.members.get(p.id)
       if(m&&p.revision>=m.profile.revision){m.profile=p;this.pickup(p);m.client?.send('profile',p)}
       const {key,result,xp,gold,crystals,essence,valor}=reward
       const receipt:Receipt={key,result,xp,gold,crystals,essence,valor,count:reward.loot.length}
       m?.client?.send('receipt',receipt)
       this.pending--
       return
     }catch(err){
       metrics.retries++
       if(retry===0){console.error('Settlement will retry',err);this.broadcast('reject','Vault connection interrupted. Retrying rewards…')}
       await new Promise(resolve=>setTimeout(resolve,Math.min(15000,500*2**retry)))
     }
   }
 }
 private runTick(tick:number){
   const now=Date.now()
   if(this.disposed)return
   for(const [id,m] of this.members)if(now>=m.expires&&!this.occupied.has(id)){this.expire(id);this.party()}
   if(!this.members.size&&!this.occupied.size&&!this.pending&&now-this.starting>20000){
     this.disposed=true
     void this.disconnect()
     return
   }
   if(!this.clients.length||!this.members.size||this.transitioning){this.previousStep=0;return}
   if(this.proposal&&this.proposal.expires<now){this.proposal=undefined;this.party()}
   if(this.previousStep&&now-this.previousStep>60)metrics.late++
   if(this.previousStep&&now-this.previousStep>300)metrics.dropped+=Math.floor((now-this.previousStep-300)*.03)
   this.previousStep=now
   const start=performance.now()
   if(!this.phaseEnded){
     this.sim.step()
     this.settle()
   }
   if(tick%2===0&&(!this.phaseEnded||this.full.size))this.patch(tick)
   metrics.measure(performance.now()-start)
 }
 private patch(tick:number){
   const current=this.sim.snapshot(),prev=this.last
   const end=current.phase==='defeat'||current.phase==='victory'
   if(end&&this.pending)return
   this.phaseEnded=end
   const complete=!prev ||tick%300===0 ||end||prev.map!==current.map
   let keyframe:Uint8Array|undefined
   const update=!complete ? encode(delta(prev!,current)):undefined
   for(const [id,m] of this.members){
     const c=m.client
     if(!c)continue
     const full=this.full.delete(c)||!update
     const bytes=full?(keyframe??=encode(current)):update!
     c.sendBytes(full?'s':'d',bytes)
     metrics.bytes+=bytes.byteLength
     const privateState=this.sim.privateState(id)
     const serialized=JSON.stringify(privateState)
     if(full||serialized!==this.cachedPrivate.get(id)){
       const data=encode(privateState)
       c.sendBytes('p',data)
       metrics.bytes+=data.byteLength
       this.cachedPrivate.set(id,serialized)
     }
   }
   metrics.patches++
   this.last=current
   if(prev?.phase!==current.phase||current.wave!==prev?.wave)this.party()
 }
 async onDispose(){
   this.disposed=true
   rooms.delete(this.roomId)
   for(const id of this.members.keys())if(active.get(id)===this)active.delete(id)
   await this.commits
   this.sim.dispose()
 }
}

