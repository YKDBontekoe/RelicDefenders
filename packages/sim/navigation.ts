import { approachHeight, waterAt, beneath, type Layout, type Point } from '../content/layout'
import { clamp, distance2 } from './move'
import type { EnemyState } from './arena'

/**
 * Main lanes are authored, so an unobstructed walker needs no search. A small
 * shared flow field recovers pursuit units, displaced mobs and diverted lanes.
 * Destructible blockers are attack targets, never impenetrable navigation holes.
 */
export class Navigation {
  private size:number
  private open:Uint8Array
  private heights:Float32Array
  private fields=new Map<number,Int16Array>()
  constructor(readonly scene:Layout) {
    this.size=scene.bounds*2+1
    this.open=new Uint8Array(this.size**2)
    this.heights=new Float32Array(this.open.length)
    for(let i=0;i<this.open.length;i++) {
      const p=this.pos(i)
      this.heights[i]=this.height(p.x,p.z)
      this.open[i]=this.blocked(p.x,p.z)?0:1
    }
  }
  height(x:number,z:number){return approachHeight(this.scene,x,z)}
  blocked(x:number,z:number) {
    if(waterAt(this.scene,x,z,.25)&&this.height(x,z)<.23)return true
    return this.scene.solids.some(s=>!s.approach&&s.y<1.6&&s.h>.5&&beneath(s,x,z,.38))
  }
  canWalk(from:Point,x:number,z:number){
    if(this.blocked(x,z))return false
    const vertical=Math.abs(this.height(x,z)-this.height(from.x,from.z))
    // A one-metre look-ahead must not shortcut the side of a staircase.
    return vertical<=Math.max(.45,Math.hypot(x-from.x,z-from.z)*.74+.03)
  }
  displace(p:Point,x:number,z:number){
    const steps=Math.max(1,Math.ceil(Math.hypot(x-p.x,z-p.z)*4))
    const dx=(x-p.x)/steps,dz=(z-p.z)/steps
    for(let i=0;i<steps;i++){
      if(!this.canWalk(p,p.x+dx,p.z+dz))break
      p.x+=dx;p.z+=dz;p.y=this.height(p.x,p.z)
    }
  }
  private index(p:Point) {
    const b=this.scene.bounds
    return clamp(Math.round(p.x)+b,0,b*2)+clamp(Math.round(p.z)+b,0,b*2)*this.size
  }
  private pos(i:number):Point {
    return {x:i%this.size-this.scene.bounds,z:Math.floor(i/this.size)-this.scene.bounds,y:this.heights[i]}
  }
  private field(goal:number) {
    const cached=this.fields.get(goal)
    if(cached)return cached
    const dist=new Int16Array(this.open.length).fill(32767)
    const queue=new Int16Array(this.open.length)
    let begin=0,end=1
    queue[0]=goal
    dist[goal]=0
    const n=this.size
    while(begin<end) {
      const i=queue[begin++]
      const x=i%n
      for(const j of [i+n,i-n,x>0?i-1:-1,x<n-1?i+1:-1]) {
        if(j<0||j>=this.open.length||dist[j]!==32767)continue
        // Flood out from embedded goals (a hero on a roof) to the nearest perimeter.
        if(this.open[i]&&(!this.open[j]||Math.abs(this.heights[j]-this.heights[i])>.78))continue
        dist[j]=dist[i]+1
        queue[end++]=j
      }
    }
    if(this.fields.size>=24)this.fields.delete(this.fields.keys().next().value!)
    this.fields.set(goal,dist)
    return dist
  }
  steer(e:EnemyState,dest:Point) {
    const v=e.view
    if(v.flying)return dest
    if(!e.disengage) {
      const t=1/Math.max(1,Math.sqrt(distance2(v,dest)))
      if(this.canWalk(v,v.x+(dest.x-v.x)*t,v.z+(dest.z-v.z)*t))return dest
    }
    e.disengage=e.disengage>0?e.disengage-1:36
    const current=this.index(v),goal=this.index(dest)
    const field=this.field(goal)
    const n=this.size
    let best=current,score=field[current]
    for(const d of [n,-n,1,-1,n+1,n-1,-n+1,-n-1]) {
      const j=current+d
      if(!this.open[j]||field[j]>=score||Math.abs(this.heights[current]-this.heights[j])>.78)continue
      const next=this.pos(j)
      if(distance2(v,next)>6.5||!this.canWalk(v,next.x,next.z))continue
      if(Math.abs(d)!==n&&Math.abs(d)!==1&&this.blocked((v.x+next.x)/2,(v.z+next.z)/2))continue
      best=j;score=field[j]
    }
    return best===current?dest:this.pos(best)
  }
}
export function recoverLane(scene:Layout,e:EnemyState) {
  const lane=scene.lanes[e.view.lane]
  if(!lane)return
  let best=Infinity,index=1
  for(let j=1;j<lane.length;j++) {
    const a=lane[j-1],b=lane[j]
    const dx=b.x-a.x,dz=b.z-a.z
    const u=clamp(((e.view.x-a.x)*dx+(e.view.z-a.z)*dz)/(dx*dx+dz*dz||1),0,1)
    const d=distance2(e.view,{x:a.x+dx*u,z:a.z+dz*u})
    if(d<=best){best=d;index=j}
  }
  e.waypoint=index
  e.disengage=0
}
