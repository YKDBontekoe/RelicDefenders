import type { Snapshot } from '../sim/types'

// Patches travel over reliable, ordered binary frames. New and removed entities use
// their server IDs. Nested static fields (in particular equipment) rarely change.
type Bucket='players'|'towers'|'enemies'|'projectiles'|'effects'
const groups: Bucket[]=['players','towers','enemies','projectiles','effects']
type Entity={id:number|string}
type Edit=[Entity['id'][], Partial<Entity>[]]
export interface Patch {from:number; fields:Partial<Snapshot>; edits:Partial<Record<Bucket,Edit>>}
function changed<T extends object>(before:T,after:T,skip?:string[]):Partial<T> {
 const result:Partial<T>={}
 for(const key of Object.keys(after) as (keyof T)[]){
   if(skip?.includes(String(key)))continue
   const a=before[key],b=after[key]
   if(a!==b && (typeof b!=='object' || JSON.stringify(a)!==JSON.stringify(b)))result[key]=b
 }
 return result
}
export function delta(before:Snapshot,after:Snapshot):Patch {
 const edits:Patch['edits']={}
 for(const key of groups){
   const old=new Map((before[key] as Entity[]).map(e=>[e.id,e]))
   const updates:Partial<Entity>[]=[]
   for(const e of after[key] as Entity[]){
     const prior=old.get(e.id)
     if(!prior)updates.push(e)
     else{
       const fields=changed(prior,e)
       if(Object.keys(fields).length)updates.push({id:e.id,...fields})
       old.delete(e.id)
     }
   }
   if(updates.length||old.size)edits[key]=[[...old.keys()],updates]
 }
 return {from:before.tick,fields:changed(before,after,groups),edits}
}
export function applyDelta(before:Snapshot,patch:Patch):Snapshot|null {
 if(patch.from!==before.tick)return null
 const s={...before,...patch.fields}
 for(const key of groups){
   const edit=patch.edits[key]
   if(!edit)continue
   const [removed,updates]=edit
   const current=new Map((s[key] as Entity[]).map(e=>[e.id,e]))
   for(const id of removed)current.delete(id)
   for(const edit of updates) current.set(edit.id!, {...current.get(edit.id!),...edit} as Entity)
   ;(s[key] as Entity[])=[...current.values()]
 }
 return s
}
