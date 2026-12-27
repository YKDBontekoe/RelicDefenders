import test from 'node:test'
import assert from 'node:assert/strict'
import {maps} from '../packages/content'
import {approachHeight,beneath,layout,point,waterAt} from '../packages/content/layout'
import {initPhysics,Mission} from '../packages/sim'
import {Arena} from '../packages/sim/arena'
import {runEnemies} from '../packages/sim/ai'
import {spawn} from '../packages/sim/spawn'
import {bodyAt,move,distance2} from '../packages/sim/move'
import {config,basicHero,commands} from './sim.fixture'
import {setState} from '../packages/sim/encounters'

await initPhysics()
test('All ten maps have multi-directional gates, elevated approaches and crossings',()=>{
 for(const [map,region] of maps.entries()){
   const scene=layout(map)
   const dirs=new Set(scene.lanes.map(([p])=>Math.abs(p.x)>Math.abs(p.z)?'side'+Math.sign(p.x):'end'+Math.sign(p.z)))
   assert.ok(dirs.size>1,region.name+' flanks')
   assert.ok(scene.lanes.some(([p])=>p.y>=3),region.name+' elevated portal')
   for(const s of scene.solids.filter(s=>s.approach==='crossing')){
     assert.ok(waterAt(scene,s.x,s.z))
     assert.ok(s.h+s.y>waterAt(scene,s.x,s.z)!.y)
   }
 }
})
test('Ground attackers reach their assigned Heartstone via stairs and bridges in every route state',()=>{
 const failures:string[]=[]
 let traversed=0
 for(const [map,region] of maps.entries())for(const seed of [0,256,1789])for(const state of map===9?[0,1,2,3]:[0,1]){
  const a=new Arena(config({map,seed}))
  try{
   setState(a,state)
   const s=a.scene
   a.world.phase='combat'
   const crossings=new Set(s.solids.filter(s=>s.approach==='crossing'))
   const visitors=s.lanes.map((lane,i)=>spawn(a,0,i))
   const reached=new Set<number>()
   for(let i=0;i<1500&&reached.size<visitors.length;i++){
    a.world.tick++
    runEnemies(a)
    for(const [j,{view:v}] of visitors.entries()){
      const target=s.objectives[s.routes[j]]
      if(distance2(v,target)<3.6**2)reached.add(j)
      assert.ok(Math.abs(v.y-approachHeight(s,v.x,v.z))<.001,region.name+' grounded')
      const water=waterAt(s,v.x,v.z)
      assert.ok(!water||v.y>water.y,region.name+' crossed without swimming')
      for(const q of crossings)if(beneath(q,v.x,v.z,-.5))crossings.delete(q)
    }
   }
   for(const [j,e] of visitors.entries())if(!reached.has(j))failures.push(region.name+' '+seed+' state '+state+' lane '+j+' stuck at '+[e.view.x,e.view.y,e.view.z].map(n=>n.toFixed(2)).join(',')+' aiming for '+e.waypoint)
   // Closing Emberfall's portcullis diverts the west column to the eastern bridge.
   if(map===0&&state===1){
     assert.deepEqual([...crossings].map(c=>c.x),[-7])
     crossings.clear()
   }
   for(const q of crossings)failures.push(region.name+' state '+state+' unused crossing at '+q.x+','+q.z)
   traversed+=visitors.length
  }finally{a.dispose()}
 }
 console.log('Ground route trials',traversed)
 assert.deepEqual(failures,[])
})
test('Stair and bridge heights agree with player motion, collision rays and build validation',()=>{
 const game=new Mission(config())
 try{
  game.join('p','Engineer',[basicHero()])
  const build=commands(game)
  const slot={type:'place' as const,slot:0,yaw:0}
  assert.match(build('p',{...slot,...point(0,1.35)})!,/dry land/)
  assert.match(build('p',{...slot,...point(7,1.35)})!,/bridge/)
  assert.equal(build('p',{...slot,...point(7,1.35,.42)}),null)
 }finally{game.dispose()}
 for(let map=0;map<maps.length;map++){
  const a=new Arena(config({map}))
  try{
   for(const stair of a.scene.solids.filter(s=>s.approach==='steps')){
    const p=bodyAt(point(stair.x,stair.z-stair.d/2-.2))
    for(let i=0;i<70&&p.z<stair.z+stair.d/2+.42;i++)move(p,{seq:i,x:0,z:1,yaw:0,pitch:0},a.scene)
    assert.ok(p.y>=stair.h-.05&&p.grounded,maps[map].name+' accessible landing')
    const hit=a.physics.trace(point(stair.x,stair.z,14),point(0,0,-1),16)
    assert.ok(hit&&Math.abs(hit.point.y-stair.h/2)<.01)
   }
  }finally{a.dispose()}
 }
})
