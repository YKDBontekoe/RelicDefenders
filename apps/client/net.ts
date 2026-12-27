import {ColyseusSDK, type Room,type SeatReservation} from '@colyseus/sdk'
import {decode} from '@msgpack/msgpack'
import {batch} from '@preact/signals'
import {protocol,type Admission,type Intent,type Party,type Receipt,type RunChoice} from '../../packages/contracts'
import {applyDelta,type Patch} from '../../packages/contracts/patch'
import type {Snapshot,PrivateState,Input} from '../../packages/sim/types'
import {apply,connected,chatOpen,destination,fail,go,id,invitation,mapView,messages,page,party,pingMs,pocket,previousRoom,privacy,profile,realm,receipts,refresh,request,run,snap,started,status,toast,wheelOpen} from './store'
import {predict,receive,resetPrediction} from './play/prediction'
import {setVoiceRoom,stopVoice,syncVoice} from './play/voice'

declare const __CONTENT__:string
let room:Room|undefined, reconnecting=false, generation=0
let pingTimer=0
function publish(s:Snapshot){
 const prev=snap.peek()
 if(!prev||prev.config.runId!==s.config.runId){
    resetPrediction()
    receipts.value=[]; started.value=profile.peek()
    mapView.value=chatOpen.value=wheelOpen.value=false
    status.value=''
    go('play',true)
    window.dispatchEvent(new Event('rd-run'))
 }
 if(prev&&prev.wave!==s.wave)mapView.value=false
 if(prev?.phase==='prep'&&s.phase==='combat'){
   mapView.value=false
   window.dispatchEvent(new Event('rd-wave'))
 }
 receive(s)
 snap.value=s
 if(s.phase==='victory'||s.phase==='defeat'){
    if(page.peek()!=='results' && prev?.phase!==s.phase)go('results',true)
 }
}
async function connect(admission:Partial<Admission>,key:number){
 const ticket=await request<SeatReservation>('admit',{...admission,realm:realm.peek(),content:__CONTENT__,version:protocol})
 const sdk=new ColyseusSDK(location.origin)
 const client=await sdk.consumeSeatReservation(ticket)
 if(key!==generation){void client.leave();return}
 room=client
 client.reconnection.enabled=false
 client.onError((_,reason)=>toast(reason||'Room connection interrupted.',true))
 client.onLeave(()=>{
   if(key!==generation||room!==client)return
   room=undefined;connected.value=false;stopVoice()
   clearInterval(pingTimer)
   void restore(client.roomId,key)
 })
 resetPrediction()
 client.onMessage('party',(data:Party)=>{
   party.value=data
   syncVoice(data.voice)
   if(!destination.peek()||page.peek()!=='world')destination.value=data.choice
 })
 client.onMessage('profile',apply)
 client.onMessage('s',(data:Uint8Array)=>publish(decode(data) as Snapshot))
 client.onMessage('d',(data:Uint8Array)=>{
   const prev=snap.peek(),s=prev&&applyDelta(prev,decode(data) as Patch)
   if(!s){client.send('resync');return}
   publish(s)
 })
 client.onMessage('p',(data:Uint8Array)=>pocket.value=decode(data) as PrivateState)
 client.onMessage('receipt',(r:Receipt)=>{
   if(!receipts.peek().some(entry=>entry.key===r.key))receipts.value=[...receipts.peek(),r]
   if(r.result==='checkpoint'||r.result==='extract')toast('Rewards banked · '+r.count+' items · '+r.gold+' gold')
 })
 client.onMessage('reject',(msg:string)=>toast(msg,true))
 client.onMessage('chat',entry=>messages.value=[...messages.peek().slice(-60),entry])
 setVoiceRoom(client)
 clearInterval(pingTimer)
 pingTimer=window.setInterval(()=>client.ping(ms=>pingMs.value=Math.round(ms)),2800)
 client.send('resync')
 connected.value=true
 status.value=''
 if(invitation().room)history.replaceState(null,'','/')
}
async function restore(roomId:string,key:number){
 if(reconnecting)return
 reconnecting=true
 status.value='Rejoining the party…'
 document.exitPointerLock?.()
 try{
   for(let i=0;i<24&&generation===key;i++){
     await new Promise(resolve=>setTimeout(resolve,Math.min(3000,350+i*350)))
     if(generation!==key)return
     try{await connect({room:roomId},key);toast('Party connection restored');return}
     catch(e){if(i>2&&e instanceof Error&&/expired|different realm|Sign in/.test(e.message))break}
   }
   if(generation===key){
      await leave()
      toast('Connection lost. Banked rewards stay in your vault.',true)
   }
 }finally{reconnecting=false}
}
export async function join(roomId?:string,token?:string,choice=destination.peek()){
 if(room){
   if(roomId&&roomId!==room.roomId){toast('Leave this party before joining another.',true);return}
   room.send('propose',choice)
   go(['victory','defeat'].includes(snap.peek()?.phase||'')?'results':'play',true)
   return
 }
 const key=++generation
 await run('Opening the portal',async()=>{
   try{await connect(roomId?{room:roomId,invite:token}:{choice,visibility:privacy.peek()},key)}
   catch(e){void refresh().catch(fail);throw e}
 })
}
export function headquarters(){
 const choice:RunChoice={mode:7,map:10,difficulty:0,modifiers:[],scaling:'open'}
 return join(undefined,undefined,choice)
}
export function propose(choice:RunChoice){room?.send('propose',choice)}
export function vote(v:boolean){room?.send('vote',v)}
export function chat(text:string){if(text.trim())room?.send('chat',text.trim())}
export function send(cmd:Intent){if(connected.peek())room?.send('a',{...cmd,requestId:id()})}
export function input(cmd:Omit<Input,'seq'>){
 const s=snap.peek()
 if(s&&connected.peek())room?.send('i',predict(cmd,s))
}
export async function leave(){
 generation++
 const old=room;room=undefined
 clearInterval(pingTimer)
 stopVoice()
 batch(()=>{
  connected.value=false
  party.value=undefined
  snap.value=undefined;pocket.value=undefined;messages.value=[]
  status.value='';previousRoom.value=undefined
  mapView.value=chatOpen.value=wheelOpen.value=false
  go('camp',true)
 })
 if(old)await old.leave().catch(fail)
 await refresh().catch(fail)
}
