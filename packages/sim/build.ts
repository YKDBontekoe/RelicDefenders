import { defenses, type Surface } from '../content'
import { waterAt, beneath, floorAt, layout, type Layout, type Point } from '../content/layout'
import { clamp, dist2, distance2 } from './move'
import type { Player, Snapshot, Tower } from './types'

export interface Placement extends Point {
  yaw:number
  slot:number
  surface?:Surface
  /** Existing defense ID when moving. */
  id?:number
}
export type BuildView=Pick<Snapshot,'towers'|'objectives'|'config'|'phase'|'map'|'state'>
export const combatReach=10
export const buildPrice=(kind:number,discount=0)=>Math.max(1,Math.ceil(defenses[kind].cost*clamp(1-discount/100,.35,1.8)))
export function improveCost(tower:Tower) {
  return Math.ceil(defenses[tower.kind].cost*(.42+.18*tower.tier))
}
export function repairCost(tower:Tower,player:Player) {
  return Math.ceil((1-clamp(tower.hp/tower.maxHp,0,1))*defenses[tower.kind].cost*(player.deck[player.active]?.classId===2?.28:.4)/clamp(1+(tower.repair??0)/100,.4,4))
}
export function sellValue(tower:Tower) {
  return Math.floor(tower.spent*.8)
}
export function validateOperation(view:BuildView,p:Player,t:Tower):string|null {
  if(view.phase!=='prep'&&view.phase!=='combat'&&view.phase!=='fortress')return 'This match has ended.'
  if(p.state!=='alive')return 'Recover before managing defenses.'
  if(t.owner!==p.id)return 'Only the builder can change this defense.'
  if(t.temporary)return 'Summoned defenses cannot be changed.'
  if(view.phase==='combat'&&dist2(p,t)>combatReach**2)return 'Move within 10 m of this defense.'
  return null
}
/**
 * Ground defenses can always be destroyed. Blocks substitute attack time for
 * traversal, while plates, fields and mounted weapons leave the lane passable.
 * Anchoring to moving platforms would make the footprint change without
 * validation, so reject those anchors before spending.
 */
export function validatePlacement(scene:Layout,view:BuildView,p:Player,a:Placement,costs?:number[]):string|null {
  if(view.phase!=='prep'&&view.phase!=='combat'&&view.phase!=='fortress')return 'This match has ended.'
  if(view.config.mode===1)return 'Survival is weapons only.'
  if(p.state!=='alive')return 'Recover before building.'
  if(![a.x,a.y,a.z,a.yaw].every(Number.isFinite))return 'Invalid coordinates.'
  const moving=a.id===undefined?undefined:view.towers.find(t=>t.id===a.id)
  if(a.id!==undefined&&!moving)return 'This defense no longer exists.'
  if(moving) {
    const err=validateOperation(view,p,moving)
    if(err)return err
  }
  const kind=moving?.kind??p.deck[p.active]?.defenses[a.slot]
  const def=defenses[kind]
  if(!def)return 'No defense equipped.'
  const surface=a.surface??'ground'
  if(def.surface!=='any'&&surface!==def.surface)return def.surface==='ceiling'?'Aim at the underside of a bridge or roof.':'Ground placement only.'
  if(view.phase==='combat'&&dist2(p,a)>combatReach**2)return 'Build within 10 m during combat.'
  if(Math.max(Math.abs(a.x),Math.abs(a.z))>scene.bounds-def.radius)return 'Outside the build area.'
  if(scene.lanes.some(l=>distance2(l[0],a)<(2.5+def.radius)**2))return 'Leave the gate clear.'
  if(view.objectives.some(o=>distance2(a,o)<(1.7+def.radius)**2))return 'Leave room for the Heartstone.'
  if([...scene.pads,...scene.switches,...scene.secrets,...scene.facilities,...scene.targets].some(q=>dist2(q,a)<(1.15+def.radius)**2))return 'Keep access to this landmark clear.'
  const error=validateAnchor(scene,a,surface,def.radius)
  if(error)return error
  // A span may rotate or retract and a clear spot may be covered by returning ice.
  // The footprint must be legal after the next control activation as well.
  if([1,4,6].includes(view.map)&&validateAnchor(layout(view.map,view.config.seed,view.state^1),a,surface,def.radius))return 'Choose a permanent surface.'
  if(view.towers.some(t=>t.id!==a.id&&dist2(a,t)<(def.radius+defenses[t.kind].radius)**2))return 'Defenses overlap.'
  if(!moving&&p.du<def.du)return 'Not enough Defense Units.'
  if(!moving&&p.mana<(costs?.[a.slot]??def.cost))return 'Not enough mana.'
  return null
}
/** Evaluate the actual plane and height, never trust the client's surface tag. */
function validateAnchor(scene:Layout,a:Point,surface:Surface,radius:number) {
  const epsilon=.105
  if(surface==='ground'&&a.y<=.25&&waterAt(scene,a.x,a.z,radius*.7))return 'Build on the bridge or dry land.'
  if(surface==='ground'&&waterAt(scene,a.x,a.z)&&!scene.solids.some(s=>beneath(s,a.x,a.z,-radius*.6)&&Math.abs(floorAt(s,a.z)-a.y)<=epsilon))return 'Keep the whole base on the bridge.'
  let anchored=surface==='ground'&&Math.abs(a.y)<=epsilon
  for(const s of scene.solids) {
    const y=floorAt(s,a.z)
    const within=beneath(s,a.x,a.z,0)
    const near=beneath(s,a.x,a.z,radius*.6)
    if(!near)continue
    if((s.kind==='lift'||s.kind==='ice')&&a.y<=y+epsilon)return 'Choose a permanent surface.'
    if(surface==='ground') {
      if(within && Math.abs(a.y-y)<=epsilon) anchored=true
      else if(y>a.y+epsilon&&s.y<a.y+1.9)return 'Structure overlaps the terrain.'
    }
    if(surface==='ceiling'&&within&&s.y>=2.6&&Math.abs(s.y-a.y)<=epsilon)anchored=true
    if(surface==='wall'&&a.y>=s.y+.85&&a.y<=y-.15) {
      const dx=Math.abs(a.x-s.x)-s.w/2
      const dz=Math.abs(a.z-s.z)-s.d/2
      if(Math.abs(Math.max(dx,dz))<=epsilon)anchored=true
    }
  }
  if(!anchored)return 'Aim at a stable surface.'
  return null
}
