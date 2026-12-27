import type {Enemy} from '../../../packages/sim/types'
import {enemies,maps} from '../../../packages/content'
import {groundAt} from '../../../packages/content/layout'
import type {Environment,Stage} from './pipeline'
import type {Director} from './camera'
import {type V,type M,type Sculpt,type Material, Mat,T,PI,TAU,O,sides,point,multiply,pivot,at,sin,cos,min,max,abs,hypot,tint,blend,clamp} from './sculpt'
import {contact,halo,mote} from './ambient'
import {brass,cream,edge,steel,iron,ink,wood,cog,elements} from './weapons'

export type EnemyOptions={inspect?:boolean,scale?:number,step?:number}
const flare=0xff4c1d, sun=0xffbe53, bone=0xefd7a7,coal=0x251d31,deep=0x141528,red=0xbc3735,
 ox=0x713238,violet=0x683f9a,lilac=0xd698ff,teal=0x257a84,jade=0x8bee72,frost=0x93e9ff,
 ice=0x3474a1,bark=0x70402f,rust=0xa95a37,sage=0x6e9a64,skin=0x79945d,stone=0x57495d
const cinder=0,thorn=1,mill=2,quartz=3,rime=4,molten=5,roc=6,astronomer=7,sovereign=8,architect=9

// Models use two units from foot to crown. The final rig scales to the simulation
// hit volume. Every joint is stored in this shared bind space for instanced skinning.
const Torso=1,Head=2,Arm=3,Leg=5,Shin=7,Wing=9,Orbit=11,Wheel=12,Jaw=13,Hind=14,Guard=16,Tail=17,Palm=18
function both(s:Sculpt,first:number,f:(d:number,i:number)=>void){
 for(const [i,d] of sides.entries())s.bind(first+i,()=>f(d,i))
}
function arcTube(s:Sculpt,path:V[],r:number,c:number,mat:Material=Mat.Metal,n=6){
 for(let i=1;i<path.length;i++){
  const t=(i-1)/(path.length-1)
  s.rod(path[i-1],path[i],r*(1-t),tint(c,.73+t*.45),mat,r*(1-i/(path.length-1)),n)
 }
}
function tooth(s:Sculpt,base:V,tip:V,width:number,c=bone){
 s.rod(base,tip,width,c,Mat.Stone,0,5)
}
function crest(s:Sculpt,p:V,r:number,c:number,metal=brass){
 s.group(T(...p,0,PI/2),()=>{
  s.cylinder(O,r,r*.18,metal,Mat.Brass,4)
  s.cylinder([0,.09*r,0],r*.72,r*.2,deep,Mat.Metal,4)
  s.crystal([0,.26*r,0],r*.52,r*.46,c,Mat.Light,4)
 })
}
function eye(s:Sculpt,p:V,w:number,c:number,d:number,cat=false){
 s.group(T(...p,d*.2,0,d*.28),()=>{
  if(s.detail)s.oval([0,0,-.013],[w*1.3,w*.83,w*.4],deep,Mat.Paint,7,4)
  s.oval(O,[w,w*.49,w*.33],c,Mat.Light,7,4)
  if(s.detail&&cat)s.oval([0,0,w*.32],[w*.16,w*.46,.009],coal,Mat.Paint,5,4)
 })
}
function plate(s:Sculpt,p:V,r:number,h:number,c:number,trim=brass){
 const z=r*.94
 s.lathe(p,[[-.56*h,r,z],[.1*h,r*1.12,z*1.12],[.45*h,r*.67,z*.67]],c,Mat.Metal,8,false,true,tint(c,1.3))
 if(s.detail)s.cylinder([p[0],p[1]-h*.47,p[2]],r*1.045,h*.17,trim,Mat.Brass,8)
}
function knuckle(s:Sculpt,p:V,r:number,c:number,claw=false){
 s.oval(p,[r,.98*r,1.12*r],c,Mat.Metal,7,4,false)
 if(!s.detail)return
 for(let i=-1;i<=1;i++){
  const q:V=[p[0]+i*r*.57,p[1]-.14*r,p[2]+r*.78]
  s.oval(q,[.33*r,.52*r,.42*r],tint(c,1.24),Mat.Metal,5,4,false)
  if(claw)tooth(s,[q[0],q[1]-.21*r,q[2]+r*.16],[q[0],q[1]-.96*r,q[2]+r*.67],.27*r)
 }
}
function boots(s:Sculpt,c:number,greaves=false,wide=false){
 both(s,Leg,(d,i)=>{
  const x=d*(wide?.251:.187)
  s.rod([x*.78,.79,0],[x,.38,.04],wide?.181:.123,tint(c,.63),Mat.Cloth,wide?.135:.112,6)
  s.bind(Shin+i,()=>{
   s.rod([x,.42,.04],[x,.115,0],wide?.15:.102,c,Mat.Metal,wide?.111:.092,7)
   s.oval([x,.105,.087],[wide?.171:.127,.122,wide?.242:.175],tint(c,.78),Mat.Metal,7,4,false)
   if(s.detail){
    s.lathe([x,.016,.072],[[0,.133,.18],[.055,.141,.184]],coal,Mat.Metal,7)
    s.cylinder([x,.298,.027],wide?.168:.117,.043,greaves?brass:rust,Mat.Brass,7)
    if(greaves)crest(s,[x,.4,.163],wide?.098:.079,sun)
   }
  })
 })
}
function cuirass(s:Sculpt,c:number,trim:number,wide=false,robe=false,glow=flare){
 const k=wide?1.26:1
 s.bind(Torso,()=>{
  s.lathe(O,[[.632,.294,.209],[.87,.233,.185],[1.16,.33*k,.247],[1.317,.392*k,.23],[1.408,.214,.168]],
     tint(c,.63),Mat.Metal,9,false,true,tint(c,1.33))
  s.lathe(O,[[.762,.269,.209],[.882,.269,.202]],coal,Mat.Metal,9)
  if(s.detail) {
    for(const y of [.775,.869])s.lathe(O,[[y,.279,.214],[y+.021,.281,.217]],trim,Mat.Brass,9)
    s.box([0,.821,.222],[.151,.097,.038],trim,Mat.Brass,.01)
    s.lathe(O,[[1.31,.36*k,.254],[1.343,.355*k,.237],[1.39,.222,.223]],trim,Mat.Brass,9)
    for(const d of sides){
     s.rod([d*.332*k,1.304,.106],[0,1.096,.269],.034,trim,Mat.Brass,.026)
     s.rod([d*.22,.76,.177],[d*.30,.52,.196],.026,trim,Mat.Brass,.014)
     s.quad([d*.058,.777,.219],[d*.241,.77,.156],[d*.298,.528,.208],[d*.087,.46,.294],tint(c,.9),Mat.Cloth)
    }
  }
  crest(s,[0,1.11,.261],wide?.15:.112,glow,trim)
 })
 if(robe){
  s.lathe(O,[[.088,.43,.325],[.25,.4,.285],[.59,.281,.197],[.74,.284,.227]],tint(c,.5),Mat.Cloth,10,false,false,c)
  if(s.detail){
    s.lathe(O,[[.097,.432,.327],[.13,.442,.321]],trim,Mat.Brass,10)
    for(const d of sides){
     s.quad([d*.09,.736,.21],[d*.272,.72,.166],[d*.374,.08,.28],[d*.12,.02,.36],c,Mat.Cloth)
     s.rod([d*.092,.69,.216],[d*.122,.067,.37],.016,trim,Mat.Brass)
    }
  }
 }else boots(s,c,trim!==wood,wide)
}

function cape(s:Sculpt,c:number,boss=false){
 if(!s.detail&&!boss)return
 s.bind(Torso,()=>{
  const strips=s.detail?7:3
  const p=(j:number,t:number):V=>{
   const f=j/strips-.5
   return [f*(.67+.55*t),1.366-t*(boss?1.19:.91)+(t===1&&j%2?.089:0),-.201-.285*t*t-.074*sin(f*24)*t]
  }
  for(let i=0;i<strips;i++)for(let row=0;row<3;row++){
    const a=row/3,b=(row+1)/3
    s.quad(p(i,a),p(i+1,a),p(i+1,b),p(i,b),tint(c,.78+i%2*.28),Mat.Banner)
  }
  if(s.detail&&boss)for(const i of [0,strips])s.line([p(i,0),p(i,.46),p(i,1)],.014,brass,Mat.Brass)
 })
}

function hood(s:Sculpt,c:number,glow:number,skull=false){
 s.bind(Head,()=>{
  s.lathe(O,[[1.344,.324,.236,0,-.057],[1.614,.285,.28,0,-.026],[1.8,.229,.221,0,-.076],[1.94,.054,.072,0,-.225]],tint(c,.7),Mat.Cloth,9,false,true,tint(c,1.22))
  s.oval([0,1.568,.126],[.216,.223,.171],deep,Mat.Paint,9,6)
  if(skull){
    s.oval([0,1.616,.159],[.194,.164,.16],bone,Mat.Stone,8,6,false)
    s.box([0,1.483,.219],[.213,.129,.15],bone,Mat.Stone,.02)
    if(s.detail){
     s.tri([-.033,1.535,.309],[0,1.58,.315],[.033,1.535,.309],deep)
     for(let i=-2;i<=2;i++)s.box([.034*i,1.434,.288],[.023,.074,.022],bone,Mat.Stone)
    }
  }
  for(const d of sides){
   eye(s,[d*.087,1.625,skull?.304:.273],.069,glow,d)
   if(s.detail)s.line([[d*.275,1.41,.183],[d*.23,1.69,.179],[d*.126,1.793,.152],[0,1.809,.166]],.016,brass,Mat.Brass)
  }
 })
}
function goblin(s:Sculpt,c:number,helm:number,kind:number){
 s.bind(Head,()=>{
  s.oval([0,1.577,.077],[.307,.315,.243],tint(c,.72),Mat.Skin,10,7,true,tint(c,1.22))
  s.oval([0,1.432,.242],[.209,.115,.157],tint(c,1.08),Mat.Skin,8,5)
  for(const d of sides){
   s.rod([d*.181,1.6,.083],[d*.562,1.807,-.048],.131,c,Mat.Skin,0,5)
   if(s.detail){
    s.tri([d*.231,1.552,.179],[d*.508,1.776,-.008],[d*.264,1.695,.16],0xb87668,Mat.Skin)
    s.rod([d*.213,1.448,.258],[d*.117,1.433,.378],.012,coal,Mat.Paint,.009)
    tooth(s,[d*.142,1.416,.342],[d*.173,1.562,.361],.039)
   }
   if(kind===3){
    s.rod([d*.122,1.633,.203],[d*.119,1.633,.334],.128,brass,Mat.Brass,.113,8)
    s.rod([d*.119,1.633,.32],[d*.119,1.633,.354],.084,flare,Mat.Light,.069,8)
   }else eye(s,[d*.12,1.605,.288],.083,kind===14?sun:flare,d,true)
   if(kind===0||kind===1)arcTube(s,[[d*.264,1.763,.03],[d*.405,1.81,.05],[d*.466,2.01,.102]],.081,bone,Mat.Stone)
  }
  if(s.detail){
    s.rod([0,1.578,.242],[0,1.521,.399],.064,tint(c,.8),Mat.Skin,.084,6)
    s.rod([-.125,1.434,.381],[.125,1.434,.381],.011,coal)
  }
  s.lathe(O,[[1.687,.34,.286,0,.048],[1.766,.327,.278,0,.036],[1.894,.239,.185,0,.026],[1.947,.07,.07]],helm,Mat.Metal,9)
  if(s.detail){
   s.lathe(O,[[1.678,.345,.289,0,.048],[1.72,.354,.301,0,.043]],brass,Mat.Brass,10)
   crest(s,[0,1.767,.315],.063,flare)
  }
 })
}
type Motion={
 time:number,x:number,z:number,step:number,stride:number,
 winding:boolean,wind:number,release:number,hit:number
}
const tracked=new WeakMap<Director,Map<number,Motion>>()
function track(camera:Director,m:Enemy,e:Environment,options:EnemyOptions){
 const idle=options.inspect||m.kind===20
 let cache=tracked.get(camera)
 if(!cache){cache=new Map();tracked.set(camera,cache)}
 let s=cache.get(m.id)
 if(!s||s.time>e.time||e.time-s.time>.55||idle){
   s={time:e.time,x:m.x,z:m.z,step:options.step??m.id*1.41,stride:0,winding:false,wind:0,release:-20,hit:0}
   if(!idle){
    if(cache.size>520)for(const [id,motion] of cache)if(e.time-motion.time>.6)cache.delete(id)
    cache.set(m.id,s)
   }
 }
 const dt=max(0,e.time-s.time)
 const distance=min(dt*7,hypot(m.x-s.x,m.z-s.z))
 const motion=m.tell||m.frozen||idle?0:clamp(distance/(max(.003,dt)*1.36))
 s.time=e.time;s.x=m.x;s.z=m.z
 s.stride+=clamp(dt*13)*(motion-s.stride)
 if(options.step!==undefined&&!idle)s.stride=1
 if(!m.frozen){
    s.step=options.step??s.step+distance*(m.boss>=0?2.16:3.85)
 }
 if(m.tell>0&&!idle){
    s.wind=s.winding?min(1,s.wind+dt*2.7):.36
    s.winding=true
 }else{
    if(s.winding&&!m.frozen)s.release=e.time
    s.winding=false
    s.wind=max(0,s.wind-dt*9)
 }
 s.hit=m.hit>0?clamp(m.hit/5):max(0,s.hit-dt*8)
 return s
}
function animate(m:Enemy,e:Environment,camera:Director,options:EnemyOptions,r:number,h:number,detail:number){
 const kind=m.kind,boss=m.boss
 const s=track(camera,m,e,options)
 const t=(m.frozen?0:e.time)+m.id*.422
 const still=options.inspect||m.frozen
 const flyer=kind===7||boss===roc
 const beast=kind===10||kind===12||boss===quartz
 const floating=kind===16||kind===18||boss===architect||boss===astronomer
 const wind=still?0:s.wind
 const strike=still?0:sin(PI*clamp((e.time-s.release)/.32))
 const swing=sin(s.step)*s.stride
 const bob=still?0:m.flying||floating?.093*sin(t*3.1):.051*abs(swing)
 const hide=m.hidden&&kind===9
 const root=T(m.x,m.y+h*bob,m.z,m.yaw,0,0,r,h,r)
 const joints:(M|undefined)[]=[]
 const pose=(joint:number,parent:M,p:V,yaw=0,pitch=0,roll=0)=>{
   const m=multiply(parent,pivot(p,yaw,pitch,roll))
   joints[joint]=m
   return m
 }
 if(hide)return {root,joints}
 const stagger=s.hit*(boss>=0?.072:.168)
 const breathe=still?0:.027*sin(t*3.24)
 const lean=beast?wind*.16-strike*.17:
   kind===1||kind===17||boss===molten?-wind*.19+strike*.362:wind*.091+strike*.157
 const body=pose(Torso,root,[0,.64,0],.094*swing,lean-stagger+breathe,swing*.031)
 const head=pose(Head,body,kind===9?[0,1.04,-.42]:[0,1.37,beast?.633:0],-swing*.064,
   kind===9?-.361*wind+.291*strike+breathe*3:-.114*wind+.142*strike-stagger*.72-breathe,0)
 if(kind===9)pose(Jaw,body,[0,.997,.385],sin(t*3.9)*.088,.078*wind)
 if(beast||flyer)pose(Jaw,head,[0,beast?1.029:1.291,.896],0,breathe+.47*wind)
 if(flyer||beast)pose(Tail,body,[0,.995,-.51],.197*sin(t*3.21),.132*sin(t*2.02))
 for(let i=0;i<2;i++){
   const d=sides[i]
   if(!floating){
    const shift=d*swing
    const front=pose(Leg+i,root,[0,beast?.962:.733,beast?.362:0],0,shift*.502+wind*.091,0)
    if(beast)pose(Hind+i,root,[0,.91,-.584],0,-shift*.437,0)
    if(detail&&!beast)pose(Shin+i,front,[0,.393,.068],0,abs(shift)*.301)
   }
   if(flyer){
    const flap=still?.087:m.flying?.45*sin(t*(boss===roc?3.48:7.54)):-.48
    pose(Wing+i,body,[d*.275,1.242,0],d*wind*.366,wind*.142,d*(flap+.417*wind-.323*strike))
   }
   if(!beast&&!flyer&&kind!==9&&kind!==16&&kind!==20){
    let lift=.131*wind-.34*strike,spread=0
    if(kind===1||kind===17||boss===molten||boss===mill){
     lift=-2.21*wind-.83*strike;spread=d*.394*wind
    }else if(kind===19){
     lift=.69*wind-.65*strike+.374*d*sin(t*6.28)
    }else if(kind===18||boss===thorn){
     lift=.54*wind-1.42*strike+.201*sin(t*4.43+d);spread=d*.256*wind
    }else if([4,5,11,13].includes(kind)||[rime,architect,astronomer].includes(boss)){
     lift=-.47-.999*wind+.51*strike;spread=d*(.419+.824*wind)
    }else if(boss===sovereign){
     lift=-1.172*wind+.527*strike;spread=d*(.321+.683*wind)
    }else if(i===1){
     lift=.864*wind-1.254*strike;spread=d*.511*wind
    }
    const arm=pose(Arm+i,body,[d*.371,1.236,0],d*.049,lift-d*swing*.317+breathe,spread)
    pose(Palm+i,arm,[d*.451,.791,.234],0,-.157*wind)
   }
 }
 if(m.maxPart>0&&m.part<=0)joints[Guard]=multiply(root,T(0,.63,0,0,0,0,.0001))
 else if(boss===cinder||kind===8){
   // Lower the shield enough to keep the visor readable until the charge.
   const offset=multiply(body,T(-.177+.147*wind,-.123+.28*wind,.024+.126*strike))
   pose(Guard,offset,[-.27,1,.362],-.18+.126*wind,.133*strike)
 }
 else joints[Guard]=body
 if(kind===10)pose(Orbit,body,[0,1.39,-.16],0,-wind*.362+strike*.269)
 else if(kind===11||kind===16||boss===astronomer||boss===architect)pose(Orbit,body,[0,1,0],t*.741+wind*.628)
 if(kind===16||boss===mill||boss===rime||boss===astronomer||boss===architect){
   const y=boss===architect||boss===mill?1.18:kind===16?1:1.332
   const speed=boss===mill?1.199:boss===rime?.171:.381
   pose(Wheel,body,[0,y,0],0,0,t*speed+wind*(boss===mill?TAU:PI*.5))
 }
 return {root,joints}
}

/** Assemble the same rig for the field, boss entrance and codex turntable. */
export function drawEnemy(stage:Stage,mob:Enemy,e:Environment,camera:Director,options:EnemyOptions={}){
 const b=mob.boss,k=mob.kind
 const template=b>=0?maps[b]:enemies[k]
 const scale=options.scale??1
 const h=(template?.height??1.8)*.5*scale
 const r=(template?.radius??.52)*(k===7?1.36:b===roc?1.39:1.62)*scale
 const p=point(mob)
 const distance=hypot(camera.eye[0]-p[0],camera.eye[1]-p[1]-h,camera.eye[2]-p[2])
 const detail=Number(!!options.inspect||distance<(b>=0?42:e.low?7.5:15))
 const hidden=!!mob.hidden&&!options.inspect
 const t=e.time+mob.id*.437
 if(!options.inspect){
   // Contact patches remain beneath flyers and follow elevated routes.
   const ground=groundAt(camera.layout,mob.x,mob.z,mob.y+.12)
   const level=mob.flying?ground:mob.y
   const foot:V=[mob.x,level+.038,mob.z]
   contact(stage,foot,r*.73,mob.flying?.29:.62,r*.569)
   if(hidden&&k===6){
    for(let i=0;i<2;i++){
      const v=(t*1.23+i*.5)%1
      stage.draw('tunnel',s=>s.ring(O,1,.099,0xffd69a,Mat.Mark,17),
       T(foot[0],foot[1]+.034,foot[2],0,0,0,r*(.39+v*.78)),0xffaa61,.59*(1-v),'translucent')
    }
    return
   }
 }
 const {root,joints}=animate(mob,e,camera,options,r,h,detail)
 const key='foe/'+(b>=0?'boss'+b:k===9&&hidden?'cache':k)
 const fx=!options.inspect
 const lit=fx&&mob.hit>0
 const faded=hidden&&k!==9
 const tintColor=mob.frozen?0x79cbff:lit?0xffab7e:mob.elite?0xffd7a1:0xffffff
 const model=(s:Sculpt)=>enemyBody(s,k,b,hidden)
 stage.draw(key,model,root,tintColor,faded?.15+.055*sin(t*13):1,faded?'translucent':'opaque',joints,detail)
 if(!fx||hidden)return
 if(lit&&detail&&!e.low)stage.draw(key,model,root,0xffc7a6,.49*clamp(mob.hit/5),'add',joints,detail)
 if(mob.elite){
   const color=elements[mob.element]??sun
   stage.draw('elite-crown',s=>{
     for(let i=0;i<5;i++)s.group(T(0,0,0,TAU*i/5),()=>s.crystal([0,0,.212],.052,.228,0xffffff,Mat.Light,4))
    },multiply(root,T(0,2.073+.032*sin(t*4),0,t)),color)
 }
 if(mob.shield&&k!==8&&b!==cinder){
   stage.draw('foe-barrier',s=>s.oval([0,1,0],[.857,1.157,.882],0xffffff,Mat.Crystal,12,8,false),
    root,k===16?lilac:sun,.187+.052*sin(t*6),'translucent')
 }
 if(mob.frozen){
   stage.draw('foe-ice',s=>{
     for(let j=0;j<5;j++)s.group(T(0,0,0,TAU*j/5,.274),()=>s.crystal([0,.398,.401],.147,.937+(j%3)*.214,frost))
    },root,0xffffff,.82,'translucent')
 }
 if(mob.tell>0){
   const heat=1-clamp(mob.tell/(b>=0?59:27))
   const center=at(joints[Torso]??root,[0,1.187,.28])
   halo(stage,camera,center,h*(.58+.527*heat),flare,.241+.158*heat)
   if((detail||b>=0)&&!e.low)for(let i=0;i<3;i++){
    const a=TAU*i/3+t*4
    mote(stage,at(root,[sin(a)*.658,1+.315*sin(t+2*i),cos(a)*.673]),.072*r,sun,.846,1.9,-a,.096)
   }
 }
 if(b>=0&&mob.phase===3&&!e.low){
   const core=at(root,[0,1.19,.376])
   halo(stage,camera,core,.672*h,flare,.296+.083*sin(t*5))
   for(let j=0;j<5;j++){
    const a=TAU*j/5+t*.91
    mote(stage,at(root,[sin(a)*.732,((t+j*.474)%2.1),cos(a)*.732]),r*.034,sun,.69,2)
   }
 }
}
function helm(s:Sculpt,c:number,trim:number,glow:number,style:'crest'|'crown'|'visor'|'horns'){
 s.bind(Head,()=>{
  s.lathe(O,[[1.355,.147,.13,0,.053],[1.566,.232,.204,0,.059],[1.763,.203,.193,0,.024],[1.856,.074,.086]],c,Mat.Metal,9)
  s.lathe(O,[[1.592,.251,.218,0,.061],[1.73,.255,.221],[1.825,.192,.172],[1.879,.075,.062]],tint(c,1.31),Mat.Metal,10)
  for(const d of sides){
    s.rod([0,1.565,.294],[d*.161,1.61,.223],.041,glow,Mat.Light,.028,5)
    if(s.detail){
     s.rod([0,1.6,.295],[d*.195,1.65,.204],.033,trim,Mat.Brass,.042)
     s.rod([d*.191,1.585,.195],[d*.133,1.387,.223],.053,tint(c,.87),Mat.Metal,.024)
     for(let i=1;i<4;i++)s.rod([d*i*.034,1.51,.262-i*.009],[d*i*.031,1.422,.229-i*.006],.011,deep,Mat.Paint)
    }
    if(style==='horns')arcTube(s,[[d*.177,1.692,.009],[d*.367,1.773,.073],[d*.45,1.983,.091],[d*.369,2.14,.161]],.115,trim,Mat.Brass)
    if(style==='visor')s.crystal([d*.249,1.73,.02],.104,.44,glow,Mat.Crystal)
  }
  if(s.detail)s.rod([0,1.72,.21],[0,1.439,.254],.055,trim,Mat.Brass,.022,5)
  if(style==='crest'){
   s.lathe(O,[[1.782,.046,.16],[1.93,.074,.305,0,-.055],[2.012,.045,.243,0,-.083]],red,Mat.Cloth,8)
   s.rod([0,1.939,-.251],[0,1.617,-.461],.114,red,Mat.Cloth,0)
  }
  if(style==='crown'){
   s.cylinder([0,1.76,0],.273,.129,trim,Mat.Brass,8,.32)
   for(let i=0;i<8;i++){
    const a=TAU*i/8
    s.rod([sin(a)*.247,1.76,cos(a)*.247],[sin(a)*.374,2.025-(i%2)*.116,cos(a)*.374],.083,trim,Mat.Brass,0,4)
   }
  }
  crest(s,[0,1.728,.235],.074,glow,trim)
 })
}
function arms(s:Sculpt,c:number,trim:number,large=false,robe=false,claw=false){
 both(s,Arm,(d,i)=>{
  const hand:V=[d*(large?.581:.452),.783,.254]
  const shoulder:V=[d*(large?.482:.361),1.275,0]
  const elbow:V=[d*(large?.6:.448),.988,-.028]
  const r=large?.193:.126
  s.rod(shoulder,elbow,r,c,robe?Mat.Cloth:Mat.Metal,r*.73)
  s.rod(elbow,hand,r*.8,c,robe?Mat.Cloth:Mat.Metal,r*(robe?1.54:1))
  plate(s,shoulder,r*1.52,r*1.54,c,trim)
  s.bind(Palm+i,()=>knuckle(s,hand,r*.93,tint(c,.86),claw))
  if(s.detail){
   s.rod([hand[0],.827,.177],[hand[0],.807,.213],r*(robe?1.52:1.04),trim,Mat.Brass,r*(robe?1.6:1.08))
   crest(s,[shoulder[0],1.265,r*1.61],r*.54,flare,trim)
   if(large)for(const k of [-1,0,1]){
    tooth(s,[d*(.509+k*.105),1.351,.014],[d*(.632+k*.21),1.583-k*.054,-.074],.078,trim)
   }
  }
 })
}
function cleaver(s:Sculpt,p:V,glow:number,slim=false){
 s.group(T(...p,-.31,-.27,-.23),()=>{
   s.rod([0,-.18,0],[0,.173,0],.041,wood,Mat.Wood)
   s.rod([-.162,.146,0],[.162,.146,0],.038,brass,Mat.Brass)
   if(slim)s.lathe(O,[[.146,.053,.025],[.33,.102,.038],[.57,.063,.029,.074],[.728,0,0,.053]],steel,Mat.Metal,4,false,true,edge,PI/4)
   else s.lathe(O,[[.14,.071,.038],[.368,.142,.054,.03],[.72,.18,.04,.055],[.79,.019,.016,-.097]],steel,Mat.Metal,4,false,true,cream,PI/4)
   if(s.detail) {
    s.rod([0,.17,.047],[.039,.57,.047],.022,glow,Mat.Light,.003,4)
    crest(s,[0,.15,.035],.073,glow)
   }
 })
}
function ward(s:Sculpt,p:V,r:number,metal:number,glow:number,spiked=false){
 s.group(T(...p,0,0,0,r),()=>{
  s.loft([-.094,.022].map(z=>[[0,-1,z],[.65,-.43,z-.086],[.71,.65,z-.098],[0,.88,z],[-.71,.65,z-.098],[-.65,-.43,z-.086]]),brass,Mat.Brass)
  for(const d of sides){
   s.quad([0,-.857,.08],[d*.578,-.399,-.018],[d*.627,.56,-.029],[0,.754,.08],metal,Mat.Metal)
   if(s.detail){
    s.rod([0,-.48,.113],[d*.478,.152,.025],.038,brass,Mat.Brass)
    s.rod([0,-.27,.113],[d*.519,.364,.028],.032,brass,Mat.Brass)
    if(spiked)for(const x of [.29,.602])tooth(s,[d*x,.602,-.024],[d*x*1.24,1.08-x*.26,.094],.143,edge)
   }
  }
  crest(s,[0,.088,.083],.394,glow)
  if(s.detail)s.rod([0,-.45,.133],[0,-.793,.134],.049,glow,Mat.Light,0)
 })
}
function staff(s:Sculpt,p:V,c:number,style:'fern'|'moon'|'sickle'|'glass'){
 s.group(T(...p,0,-.082,-.16),()=>{
  s.rod([0,-.67,0],[0,.852,0],.048,wood,Mat.Wood,.038)
  s.cylinder([0,.663,0],.069,.171,brass,Mat.Brass,7)
  if(style==='sickle'){
   s.lathe(O,[[.659,.057,.032],[.796,.154,.038,-.052],[.947,.168,.044,.069],[.999,.088,.03,.264]],steel,Mat.Metal,6)
   s.rod([.241,.959,0],[.408,.73,0],.088,cream,Mat.Metal,0,5)
   s.rod([0,.832,.066],[.225,.94,.06],.025,c,Mat.Light,.014)
  }else if(style==='fern'){
   for(const d of sides){
    arcTube(s,[[0,.61,0],[d*.202,.879,0],[d*.142,1.111,0]],.073,wood,Mat.Wood)
    s.rod([d*.153,.852,0],[d*.316,.945,-.034],.083,sage,Mat.Leaf,0,4)
   }
  }else if(style==='glass'){
   for(const d of sides)s.crystal([d*.123,.858,0],.061,.406,c,Mat.Crystal)
  }else {
   s.group(T(0,.945,0,0,PI/2),()=>s.hoop(O,.197,.028,brass,Mat.Brass,14,4))
  }
  s.crystal([0,.922,0],.094,.31,c,Mat.Light)
 })
}
function brokenGear(s:Sculpt,p:V){
 s.group(T(...p,0,PI/2),()=>{
  s.ring(O,.167,.046,brass,Mat.Brass,12,.491,TAU-.645)
  for(let i=1;i<8;i++)s.group(T(0,0,0,i*TAU/8),()=>s.box([0,0,.171],[.074,.039,.08],brass,Mat.Brass))
  s.rod([-.12,.012,-.11],[.108,.033,.116],.029,flare,Mat.Light)
 })
}
function drummer(s:Sculpt){
 s.bind(Torso,()=>{
  s.group(T(0,.781,.321,0,.46),()=>{
   s.cylinder(O,.325,.396,0x563750,Mat.Wood,12,.354)
   for(const d of sides)s.cylinder([0,d*.198,0],.369,.064,brass,Mat.Brass,12)
   s.cylinder([0,.227,0],.324,.02,cream,Mat.Cloth,14)
   s.ring([0,.242,0],.216,.026,lilac,Mat.Light)
   if(s.detail)for(let i=0;i<12;i++){
     const a=i*TAU/12,b=a+TAU/12
     s.rod([.37*sin(a),.171,.37*cos(a)],[.347*sin(b),-.174,.347*cos(b)],.016,edge,Mat.Brass)
   }
  })
 })
 both(s,Arm,d=>{
   s.rod([d*.56,.721,.184],[d*.188,1.224,.563],.026,wood,Mat.Wood)
   s.oval([d*.188,1.224,.563],[.056,.067,.054],lilac,Mat.Light,6,4)
 })
}
function infantry(s:Sculpt,id:number){
 const big=id===1
 const robe=[4,5,11].includes(id)
 const body=[rust,ox,0x382f63,0x435768,0x39765d,0x493264,0,0,iron,0,0,0x494378,0,ice,0x85482b,red,0,0,0,0x513275][id]
 const trim=id===13?frost:robe?0xd4b68b:brass
 const glow=id===4?jade:id===13?frost:[5,11,19].includes(id)?lilac:flare
 cuirass(s,body,trim,big,robe,glow)
 arms(s,body,trim,big,robe,id===1||id===5)
 if([0,1,3,14,19].includes(id))goblin(s,id===1?0xc47850:skin,body,id)
 else if(robe||id===2)hood(s,body,glow,id===5)
 else helm(s,body,trim,glow,id===13?'visor':'crest')
 switch(id){
  case 0:
   s.bind(Arm+1,()=>cleaver(s,[.457,.8,.268],flare))
   s.bind(Arm,()=>ward(s,[-.441,.807,.432],.32,iron,flare))
   break
  case 1:
   both(s,Arm,d=>{
    const p:V=[d*.611,.79,.288]
    plate(s,p,.229,.41,iron)
    for(const n of [-1,1])tooth(s,[p[0]+n*.115,.762,.427],[p[0]+n*.162,.7,.603],.077)
   })
   break
  case 2:
   cape(s,0x5c2146)
   both(s,Arm,d=>s.group(T(d*.454,.791,.312,d*.7,0,-d*.289),()=>cleaver(s,O,flare,true)))
   s.bind(Head,()=>{for(const d of sides)tooth(s,[d*.193,1.736,.039],[d*.331,1.955,-.208],.084,red)})
   break
  case 3:
   s.bind(Torso,()=>{
    s.box([0,1.209,-.296],[.586,.542,.263],wood,Mat.Wood,.039)
    for(const d of sides)s.cylinder([d*.186,1.39,-.317],.13,.492,red,Mat.Metal,7)
    if(s.detail){brokenGear(s,[0,1.143,.321]);s.group(T(0,1.23,-.431,PI),()=>brokenGear(s,O))}
   })
   s.bind(Arm+1,()=>s.group(T(.476,.785,.297,0,-.32,-.21),()=>{
    s.rod([0,-.18,0],[0,.461,0],.052,steel,Mat.Metal)
    for(const d of sides)arcTube(s,[[0,.411,0],[d*.137,.55,0],[d*.094,.742,0]],.109,steel)
   }))
   break
  case 4:case 5:case 11:
   s.bind(Arm+1,()=>staff(s,[.48,.807,.291],glow,id===4?'fern':id===5?'sickle':'moon'))
   if(id!==5)s.bind(Arm,()=>s.crystal([-.471,.958,.392],.109,.21,glow,Mat.Light))
   if(id===4)s.bind(Head,()=>{
    for(const d of sides){
     arcTube(s,[[d*.187,1.778,0],[d*.364,1.919,-.016],[d*.429,2.037,.084]],.074,wood,Mat.Wood)
     tooth(s,[d*.309,1.861,0],[d*.269,2.011,.089],.051)
    }
   })
   if(id===11)s.bind(Orbit,()=>{
    for(let i=0;i<3;i++)s.group(T(0,0,0,TAU*i/3),()=>s.crystal([0,1.04,.641],.063,.318,lilac,Mat.Crystal))
   })
   break
  case 8:
   cape(s,red)
   s.bind(Guard,()=>ward(s,[-.19,.927,.521],.784,0x415270,flare))
   s.bind(Arm+1,()=>cleaver(s,[.484,.794,.285],sun))
   break
  case 13:
   cape(s,0x32669b)
   s.bind(Arm+1,()=>staff(s,[.477,.778,.283],frost,'glass'))
   both(s,Arm,d=>{for(let i=0;i<3;i++)s.crystal([d*(.322+i*.084),1.434-.033*i,0],.076,.414-i*.042,frost)})
   break
  case 14:
   s.bind(Torso,()=>{
    s.oval([0,1.12,-.358],[.508,.509,.489],coal,Mat.Metal,10,7,false)
    s.cylinder([0,1.559,-.35],.143,.19,brass,Mat.Brass,8)
    s.line([[0,1.61,-.358],[.163,1.834,-.307],[.376,1.967,-.226]],.036,wood,Mat.Wood)
    s.crystal([.38,1.969,-.218],.089,.179,flare,Mat.Light)
    s.group(T(0,1.159,-.846,PI),()=>crest(s,O,.2,flare))
   })
   break
  case 15:
   s.bind(Torso,()=>{
    s.rod([-.21,.56,-.271],[-.29,2.479,-.281],.034,brass,Mat.Brass)
    s.rod([-.39,2.332,-.279],[.546,2.332,-.279],.041,brass,Mat.Brass)
    s.quad([-.236,2.326,-.27],[.51,2.326,-.27],[.414,1.745,-.497],[-.214,1.798,-.429],red,Mat.Banner)
    s.tri([-.214,1.798,-.429],[.414,1.745,-.497],[.143,1.55,-.49],red,Mat.Banner)
    crest(s,[.109,2.087,-.301],.173,sun)
    s.group(T(.124,2.096,-.396,PI),()=>crest(s,O,.162,sun))
    s.crystal([-.29,2.482,-.281],.064,.23,sun)
   })
   break
  case 19:drummer(s);break
 }
}
function burrower(s:Sculpt){
 s.lathe(O,[[.048,.578,.731,0,-.116],[.383,.588,.591],[1.022,.343,.383,0,-.096],[1.353,.355,.37]],coal,Mat.Skin,10,false,true,ox)
 for(let n=0;n<4;n++){
  const y=.161+n*.249,x=.56-n*.055
  s.lathe([0,y,0],[[0,x,x+.14],[.112,x+.069,x+.16],[.197,x-.022,x+.12]],n%2?rust:0x874432,Mat.Metal,9)
 }
 s.bind(Head,()=>{
  s.oval([0,1.43,.178],[.415,.394,.475],tint(rust,.59),Mat.Metal,9,5,false,rust)
  s.cylinder([0,1.599,.192],.438,.223,iron,Mat.Metal,9,.334)
  s.rod([0,1.67,.147],[0,2.035,.312],.181,brass,Mat.Brass,0,6)
  for(const d of sides){
    eye(s,[d*.188,1.474,.581],.119,sun,d)
    arcTube(s,[[d*.327,1.251,.361],[d*.413,1.235,.741],[d*.161,1.61,.879]],.144,bone,Mat.Stone)
    if(s.detail)for(let i=0;i<3;i++)tooth(s,[d*.24,1.4-i*.106,.48],[d*.282,1.441-i*.108,.67],.057)
  }
 })
 both(s,Arm,d=>{
   s.rod([d*.301,1.1,0],[d*.668,.796,.132],.131,rust,Mat.Metal,.199)
   arcTube(s,[[d*.668,.796,.132],[d*.76,.77,.44],[d*.564,.366,.764]],.173,iron)
 })
}
function mimic(s:Sculpt,hidden:boolean){
 const base=hidden?.024:.357
 const wood=0x9b4432
 s.bind(Torso,()=>{
  s.box([0,base+.344,0],[1.284,.681,.935],wood,Mat.Wood,.071)
  for(const y of [base+.049,base+.655])s.box([0,y,0],[1.31,.11,.963],brass,Mat.Brass,.031)
  for(const d of sides)s.box([d*.485,base+.34,0],[.128,.655,.96],brass,Mat.Brass,.023)
  if(hidden)s.box([0,base+.573,.488],[.33,.293,.074],brass,Mat.Brass,.021)
  crest(s,[0,base+(hidden?.572:.301),.54],.182,hidden?0x5ff6ed:flare)
  if(!hidden)s.box([0,base+.708,0],[1.14,.058,.758],deep,Mat.Paint)
 })
 if(!hidden){
  for(const d of sides){
    s.bind(Leg+Number(d>0),()=>{
     s.rod([d*.38,.44,0],[d*.424,.14,.121],.164,iron,Mat.Metal,.122,6)
     s.box([d*.429,.132,.14],[.32,.219,.404],coal,Mat.Metal,.046)
    })
    for(let i=1;i<=3;i++){
     const x=d*(i-.35)*.183
     tooth(s,[x,base+.677,.417],[x*.944,base+(i===3?.996:.857),.471],.091)
    }
  }
  s.bind(Jaw,()=>{
   s.oval([0,.951,.603],[.147,.084,.392],0xc22e59,Mat.Skin,8,4)
   s.oval([0,.842,.926],[.142,.177,.142],0xe04c68,Mat.Skin,8,5)
  })
 }
 s.bind(Head,()=>{
   s.group(T(0,base+.675,-.421,0,hidden?0:-.612),()=>{
    s.lathe([0,0,.423],[[0,.682,.498],[.198,.667,.469],[.368,.618,.381],[.469,.568,.146]],wood,Mat.Wood,8)
    s.box([0,.035,.426],[1.326,.115,.981],brass,Mat.Brass,.021)
    for(const d of sides){
     s.line([[d*.481,.051,-.041],[d*.481,.3,.035],[d*.481,.438,.23],[d*.481,.456,.555],[d*.481,.335,.768],[d*.481,.055,.902]],.062,brass,Mat.Brass,5)
     if(!hidden){
      eye(s,[d*.21,.19,.852],.148,flare,d,true)
      for(let i=0;i<3;i++)tooth(s,[d*(i+.54)*.164,.036,.819],[d*(i+.51)*.154,-.254+i*.037,.816],.092)
     }
    }
   })
 })
}
function wisp(s:Sculpt){
 s.bind(Torso,()=>{
  s.oval([0,1,0],[.426,.478,.421],0x413660,Mat.Crystal,11,7,false,0xbeb9fb)
  s.crystal([0,1,0],.46,1.74,0x775bb1,Mat.Crystal,5)
  eye(s,[0,1,.438],.259,0xff4278,0,true)
 })
 s.bind(Orbit,()=>{
  for(let i=0;i<6;i++)s.group(T(0,1,0,TAU*i/6),()=>{
   s.crystal([0,0,.618],.096,i%2?.674:.453,i%2?frost:lilac,Mat.Crystal,4)
   if(s.detail)s.crystal([0,0,.707],.042,.289,cream,Mat.Light)
  })
 })
 s.bind(Wheel,()=>{
   s.group(T(0,1,0,0,.263),()=>{
    s.hoop(O,.784,.033,brass,Mat.Brass,18,4)
    if(s.detail)s.hoop(O,.869,.014,lilac,Mat.Light,16,3)
   })
 })
}
function leech(s:Sculpt){
 s.bind(Torso,()=>{
   s.lathe(O,[[.263,.113,.148,0,-.203],[.765,.281,.238],[1.32,.427,.392],[1.697,.384,.32,0,-.078],[1.849,.061,.071,0,-.269]],0x461e4b,Mat.Skin,9,true,true,0xe06c80)
   s.group(T(0,1.21,.36,0,PI/2),()=>{
    s.cylinder(O,.265,.124,deep,Mat.Paint,12)
    s.hoop([0,.042,0],.268,.065,red,Mat.Skin,12,4)
    for(let n=0;n<9;n++){
     const a=TAU*n/9
     tooth(s,[sin(a)*.215,.056,cos(a)*.215],[sin(a)*.124,.197,cos(a)*.124],.059)
    }
   })
   for(const d of sides)eye(s,[d*.143,1.551,.302],.104,0xff3f46,d)
 })
 both(s,Arm,d=>{
   arcTube(s,[[d*.276,1.253,.024],[d*.517,1.068,.269],[d*.634,.572,.352],[d*.451,.319,.659],[d*.291,.638,.728]],.106,0xc93262,Mat.Skin)
   arcTube(s,[[d*.113,.823,0],[d*.203,.329,-.17],[d*.391,.098,-.422],[d*.553,.253,-.478]],.076,0x953664,Mat.Skin)
 })
}
function beast(s:Sculpt,variant:'runner'|'siege'|'maw'){
 const small=variant==='runner',rock=variant==='maw'
 const c=small?0x6a2c39:rock?0x59467d:0x723e31
 const glow=rock?0xff82dd:flare
 const x=small?.258:.405
 for(const hind of [false,true])both(s,hind?Hind:Leg,(d)=>{
  const z=hind?-.422:.387
  s.rod([x*d,.988,z],[x*d*1.173,.467,z+(hind?-.14:.11)],small?.138:.207,c,Mat.Fur,small?.071:.152)
  s.rod([x*d*1.173,.467,z+(hind?-.14:.11)],[x*d,.113,z+.105],small?.098:.144,tint(c,.73),Mat.Fur,small?.083:.126)
  s.oval([x*d,.123,z+.173],[small?.124:.184,.14,.227],rock?stone:iron,Mat.Stone,7,5,false)
  if(s.detail){
   for(const n of [-1,0,1])tooth(s,[x*d+n*.088,.13,z+.273],[x*d+n*.079,.023,z+.45],.065,rock?lilac:bone)
   s.cylinder([x*d,.267,z+.092],small?.127:.184,.093,brass,Mat.Brass,7)
  }
 })
 s.bind(Torso,()=>{
   s.oval([0,.943,-.076],[small?.31:.569,small?.31:.463,.823],tint(c,.73),Mat.Fur,11,7,false,c)
   s.oval([0,1.05,.346],[small?.384:.566,.437,.472],c,Mat.Fur,9,6,false,tint(c,1.29))
   if(rock){
    for(let i=0;i<9;i++){
     const a=i*TAU/9
     s.group(T(sin(a)*.463,1.251,cos(a)*.522-.105,a,.629),()=>{
      s.crystal([0,.271,0],.157,.9+(i%3)*.153,i%2?lilac:frost,Mat.Crystal,5)
      if(s.detail)s.crystal([0,.141,.151],.103,.54,glow,Mat.Crystal,5)
     })
    }
    s.crystal([0,1.426,-.126],.312,1.07,lilac)
   }
   if(small)for(let i=0;i<5;i++){
    s.rod([0,1.318-i*.034,.462-i*.184],[0,1.656-i*.049,.163-i*.204],.128,i%2?sun:flare,Mat.Fire,0,5)
   }
 })
 if(variant==='siege')s.bind(Orbit,()=>{
  s.box([0,1.294,-.198],[1.124,.232,.781],wood,Mat.Wood,.051)
  for(const d of sides){
    s.group(T(d*.251,1.428,-.35,0,1.014),()=>{
     s.cylinder([0,.344,0],.21,.916,iron,Mat.Metal,9,.178)
     s.cylinder([0,.769,0],.231,.149,brass,Mat.Brass,9)
     s.cylinder([0,.845,0],.166,.021,deep,Mat.Metal,9)
     s.cylinder([0,.86,0],.107,.018,flare,Mat.Light,9)
    })
    if(s.detail)s.group(T(d*.592,1.357,-.243,0,0,PI/2),()=>cog(s,O,.21,brass,7,.051))
  }
 })
 s.bind(Head,()=>{
   const p:V=[0,1.19,.778]
   s.oval(p,[small?.281:.483,.362,.398],c,Mat.Fur,9,6,false,tint(c,1.19))
   for(const d of sides){
    const x=small?.203:.314
    eye(s,[d*x,1.293,1.061],small?.077:.132,glow,d)
    if(small)tooth(s,[d*.18,1.371,.769],[d*.336,1.893,.444],.172,red)
    else if(rock){
     for(let i=0;i<4;i++){
      s.rod([d*(.243+i*.053),1.344-i*.087,.795],[d*(.575+i*.061),1.694-i*.138,.563],.108,i%2?frost:lilac,Mat.Crystal,0,4)
     }
    }else{
      arcTube(s,[[d*.228,1.004,1.033],[d*.44,1.063,1.214],[d*.533,1.406,1.109]],.131,bone,Mat.Stone)
      plate(s,[d*.388,1.112,.414],.201,.24,iron)
    }
   }
   if(rock){
     s.oval([0,1.098,1.071],[.371,.172,.315],stone,Mat.Stone,10,5,false)
     s.crystal([0,1.407,1.021],.104,.403,glow,Mat.Light)
     for(let n=-3;n<=3;n++)tooth(s,[n*.088,1.074,1.32-n*n*.019],[n*.081,.863+abs(n)*.019,1.357-n*n*.021],.049)
     s.oval([0,.94,1.041],[.3,.24,.198],deep,Mat.Paint)
     s.oval([0,.909,1.24],[.146,.146,.1],glow,Mat.Light)
   }else{
     s.oval([0,1.103,1.154],[small?.168:.251,small?.133:.185,.244],tint(c,1.25),Mat.Skin,8,5,false)
     s.oval([0,1.142,1.342],[.157,.091,.086],coal,Mat.Skin,8,4)
     if(!small)s.rod([0,1.281,1.133],[0,1.559,1.43],.106,bone,Mat.Stone,0,6)
   }
 })
 s.bind(Jaw,()=>{
  s.oval([0,.907,1.113],[rock?.347:.211,.123,.271],c,Mat.Stone,8,5,false)
  for(const d of sides)tooth(s,[d*(rock?.249:.137),.897,1.266],[d*(rock?.274:.145),1.072,1.291],.056)
 })
 s.bind(Tail,()=>{
  arcTube(s,[[0,1.06,-.605],[0,.792,-.99],[.234,.59,-1.23],[.477,.778,-1.311],[.654,1.214,-1.385]],small?.137:.214,c,Mat.Fur)
  if(small||rock)s.crystal([.618,1.152,-1.367],.123,.443,glow,small?Mat.Fire:Mat.Crystal)
 })
}
function flier(s:Sculpt,bird:boolean){
 const hide=bird?0x3c6b97:0x9a3e4a
 const accent=bird?frost:sun
 const lower=bird?cream:0xe98e56
 s.bind(Torso,()=>{
  s.oval([0,1.043,0],[.396,.427,.681],hide,Mat.Fur,10,7,true,tint(hide,1.22))
  s.oval([0,.956,.259],[.364,.44,.535],lower,Mat.Fur,9,6)
  if(s.detail)for(let i=0;i<4;i++)s.rod([0,1.382,.098-i*.188],[0,1.584-i*.023,-.102-i*.206],.109,accent,Mat.Crystal,0)
  if(bird){
    for(let i=0;i<9;i++){
     const a=i/9*TAU
     s.rod([sin(a)*.255,1.339,.397+cos(a)*.322],[sin(a)*.43,1.092,.361+cos(a)*.481],.133,cream,Mat.Fur,0,6)
    }
    crest(s,[0,1.016,.826],.145,accent)
  }
 })
 s.bind(Tail,()=>{
  if(bird){
   for(let i=-3;i<=3;i++){
    s.group(T(0,.962,-.36,i*.177,.28),()=>{
     s.lathe([0,0,-.738],[[-.057,.13,.553],[.028,.137,.624],[.111,.086,.519]],i%2?hide:0x5888bb,Mat.Fur,7)
     tooth(s,[0,0,-1.178],[0,0,-1.535],.119,cream)
    })
   }
  }else{
    arcTube(s,[[0,.99,-.594],[0,.823,-1.028],[.181,.943,-1.486],[.298,1.246,-1.602],[.198,1.551,-1.667]],.137,hide,Mat.Skin)
    s.crystal([.194,1.559,-1.666],.069,.274,sun)
  }
 })
 s.bind(Head,()=>{
  s.rod([0,1.118,.421],[0,1.38,.781],.284,hide,Mat.Fur,.223)
  s.oval([0,1.403,.772],[.279,.27,.325],bird?cream:hide,Mat.Fur,9,6)
  for(const d of sides){
    eye(s,[d*.179,1.471,.986],.099,bird?0x58b8ff:sun,d,true)
    s.rod([d*.069,1.477,1.038],[d*.259,1.58,.891],.034,bird?brass:rust,Mat.Metal,.067)
    if(bird){
      for(let j=0;j<4;j++)s.rod([d*.181,1.551-j*.045,.704],[d*(.344+j*.029),1.983-j*.13,.47-j*.01],.082,j%2?frost:edge,Mat.Fur,0,5)
    }else{
      arcTube(s,[[d*.122,1.553,.75],[d*.269,1.721,.51],[d*.324,1.924,.681]],.09,bone,Mat.Stone)
    }
  }
  if(bird){
    s.lathe([0,1.324,.992],[[-.16,.015,.029,0,.319],[-.056,.087,.134,0,.214],[.009,.143,.173,0,.113],[.114,.105,.106,0,.042]],rust,Mat.Brass,7,false,true,edge)
    crest(s,[0,1.573,.991],.11,frost)
  }else{
    s.oval([0,1.347,1.091],[.183,.107,.253],red,Mat.Skin,8,4,false)
    for(const d of sides){
     tooth(s,[d*.106,1.327,1.218],[d*.125,1.183,1.214],.038)
     s.oval([d*.079,1.428,1.244],[.035,.021,.027],coal,Mat.Paint,5,4)
    }
  }
 })
 s.bind(Jaw,()=>s.oval([0,1.229,1.066],[.167,.076,.231],bird?brass:ox,Mat.Skin,8,4,false))
 both(s,Leg,d=>{
   s.rod([d*.216,.816,.046],[d*.282,.447,-.228],.119,hide,Mat.Fur,.089)
   s.rod([d*.282,.447,-.228],[d*.331,.168,-.017],.081,brass,Mat.Brass,.052)
   for(let k=-1;k<=1;k++) {
     const u=d*.314+k*.086
     tooth(s,[u,.166,-.019],[u+k*.044,.04,.192],.062,bone)
   }
 })
 both(s,Wing,d=>{
  const inner:V=[d*.253,1.212,-.043],bend:V=[d*.841,1.462,.061],outer:V=[d*1.306,1.512,-.141]
  s.rod(inner,bend,.139,hide,Mat.Fur,.109)
  s.rod(bend,outer,.114,hide,Mat.Fur,.054)
  if(bird){
   const count=s.detail?12:7
   for(let i=0;i<count;i++){
    const t=i/(count-1),ax=.323+.923*t,ay=1.242+.215*t
    const base:V=[ax*d,ay,.027-.144*t]
    const tip:V=[(.573+1.228*t)*d,.985+.571*t,-.707-.321*sin(PI*t)]
    const n:V=[.156*d,-.02,-.08]
    s.loft([base,tip].map((p,j)=>[
     [p[0]-n[0]*(1-j*.4),p[1],p[2]+n[2]],
     [p[0],p[1]+.05,p[2]],
     [p[0]+n[0]*(1-j*.4),p[1],p[2]-n[2]],
     [p[0],p[1]-.062,p[2]]
    ]),i%2?0x3877a5:0x4193bf,Mat.Fur,false,true,i%3?cream:frost)
    if(s.detail)s.rod(base,[d*(ax+.239),ay+.033,-.453],.117,i%2?brass:edge,Mat.Brass,0,6)
   }
   s.rod(bend,[d*1.43,1.715,.057],.103,cream,Mat.Fur,0)
  }else{
    const tips:V[]=[[d*.301,1.01,-.478],[d*.673,.993,-.823],[d*1.192,1.101,-.91],[d*1.728,1.331,-.714],[d*1.938,1.647,-.226]]
    for(let i=1;i<tips.length;i++){
      s.tri(bend,tips[i-1],tips[i],i%2?0xbd5548:0xe07942,Mat.Cloth)
      s.rod(bend,tips[i],.047,ox,Mat.Skin,.009,5)
    }
    s.tri(bend,tips[0],inner,red,Mat.Cloth)
    tooth(s,bend,[d*.93,1.647,.122],.052)
  }
 })
}
function stoneBody(s:Sculpt,lava=false){
 const shell=lava?0x3d3442:0x5c536b
 const core=lava?0xff7c16:0x48ceec
 s.bind(Torso,()=>{
  s.lathe(O,[[.662,.326,.208],[.986,.343,.285],[1.312,.48,.291],[1.473,.278,.208]],core,Mat.Hot,8)
  for(const d of sides){
   s.group(T(d*.235,1.275,.033,0,.08,d*.174),()=>s.box(O,[.441,.406,.543],shell,Mat.Stone,.096))
   s.box([d*.205,.777,.054],[.361,.237,.455],shell,Mat.Stone,.061)
   if(s.detail){
     for(let j=0;j<3;j++)s.group(T(d*(.211+j*.023),.926+j*.075,.203,0,-.23,-d*.273),()=>{
       s.box(O,[.24,.061,.163],tint(shell,1.115),Mat.Stone,.011)
     })
   }
   s.rod([d*.348,1.204,.263],[d*.156,1.381,.341],.029,core,Mat.Light,.008)
  }
  s.crystal([0,1.144,.317],.148,.357,core,Mat.Light,6)
  if(lava){
   s.group(T(0,1.166,.344,0,PI/2),()=>{
    s.hoop(O,.229,.048,brass,Mat.Brass,14,5)
    s.cylinder(O,.208,.089,core,Mat.Hot,12)
   })
   for(const d of sides){
    s.group(T(d*.316,1.436,-.139,0,0,-d*.27),()=>{
      s.cylinder(O,.182,.479,iron,Mat.Metal,8,.198)
      s.cylinder([0,.228,0],.217,.097,brass,Mat.Brass,8)
      s.cylinder([0,.274,0],.171,.028,sun,Mat.Light,8)
      if(s.detail)for(let n=-1;n<=1;n++)s.rod([n*.083,.303,0],[-n*.072,.548-n*.073,-.09],.076,n?flare:sun,Mat.Fire,0)
    })
   }
  }
 })
 s.bind(Guard,()=>{
  if(lava){
   for(let n=-2;n<=2;n++){
     const y=.183-.017*abs(n)
     s.rod([n*.068,1.166-y,.423],[n*.068,1.166+y,.423],.023,iron,Mat.Metal)
   }
  }else{
   crest(s,[0,1.132,.415],.173,core,brass)
  }
 })
 both(s,Arm,d=>{
   for(let j=0;j<3;j++){
    const bx=d*(.534+j*.063),by=1.353-.292*j,bz=j*.103
    s.box([bx,by,bz],[.366+.079*abs(j-1),.264,.447],shell,Mat.Stone,.056)
    if(j<2)s.oval([bx,by-.139,bz+.064],[.127,.111,.15],core,Mat.Light,6,4)
   }
   knuckle(s,[d*.659,.612,.321],.218,shell)
   if(lava){
    for(const y of [.678,.851])s.cylinder([d*.657,y,.214],.271,.063,brass,Mat.Brass,8)
    s.rod([d*.532,1.389,0],[d*.82,1.649,-.086],.129,iron,Mat.Metal,0,6)
   }else{
    for(let i=0;i<3;i++)s.crystal([d*(.445+i*.113),1.516,.014],.086,.383-i*.057,core)
   }
 })
 both(s,Leg,(d,i)=>{
   s.box([d*.207,.527,.04],[.278,.26,.29],shell,Mat.Stone,.057)
   s.oval([d*.207,.399,.083],[.129,.088,.152],core,Mat.Light,6,4)
   s.bind(Shin+i,()=>s.box([d*.236,.177,.084],[.344,.321,.442],shell,Mat.Stone,.051))
 })
 s.bind(Head,()=>{
  s.box([0,1.598,.111],[.414,.358,.38],shell,Mat.Stone,.056)
  for(const d of sides){
    eye(s,[d*.086,1.646,.311],.082,core,d)
    s.rod([d*.154,1.708,.074],[d*.307,2.008,.102],.086,lava?brass:shell,Mat.Metal,.014)
  }
  if(lava){
   s.rod([-.098,1.537,.309],[.098,1.537,.309],.028,sun,Mat.Light)
   for(let j=-1;j<=1;j++)s.box([j*.067,1.508,.331],[.027,.124,.026],iron,Mat.Metal)
   s.box([0,1.761,.261],[.481,.075,.16],brass,Mat.Brass,.019)
  }
 })
}
function dummy(s:Sculpt){
 s.cylinder([0,.065,0],.431,.128,iron,Mat.Metal)
 s.cylinder([0,.75,0],.114,1.48,wood,Mat.Wood)
 s.bind(Torso,()=>{
  s.rod([-.594,1.258,0],[.594,1.258,0],.08,wood,Mat.Wood)
  for(const k of sides)s.oval([k*.53,1.262,0],[.16,.194,.151],0xa26639,Mat.Cloth)
  s.group(T(0,.973,.13,0,PI/2),()=>{
    s.cylinder(O,.44,.102,wood,Mat.Wood,18)
    for(let i=0;i<5;i++)s.cylinder([0,.06+i*.016,0],.412-i*.084,.024,i%2?cream:red,Mat.Cloth,22)
  })
 })
 s.bind(Head,()=>{
  s.oval([0,1.674,0],[.257,.276,.231],0xc88d54,Mat.Cloth)
  s.cylinder([0,1.859,0],.351,.061,wood,Mat.Wood,12)
  s.cylinder([0,1.935,0],.207,.13,0x985e3b,Mat.Wood,10,.136)
  for(const d of sides)for(const k of sides)s.rod([d*.094-.037,1.691+k*.042,.221],[d*.094+.037,1.691-k*.042,.221],.015,coal)
  s.line([[-.109,1.612,.211],[0,1.543,.212],[.109,1.612,.211]],.016,red)
 })
}
function prisoner(s:Sculpt,p:V,yaw:number,side:number){
 s.group(T(...p,yaw),()=>{
   s.cylinder(O,.205,.211,iron,Mat.Metal,9)
   for(const d of sides)s.cylinder([0,d*.089,0],.218,.044,brass,Mat.Brass,9)
   const count=s.detail?7:4
   for(let j=0;j<count;j++){
    const t=j/count
    s.group(T(side*(.141+.151*sin(t*PI)),-.465*t,.143+.257*t,t*1.1+j*PI/2,-.41,.419*side*cos(t*PI)),()=>{
     s.hoop(O,.073,.018,j%2?steel:brass,Mat.Metal,8,4)
    })
   }
   s.oval([side*.161,-.447,.393],[.18,.18,.18],coal,Mat.Metal,8,6,false)
   s.crystal([side*.161,-.447,.534],.064,.152,flare,Mat.Light)
   for(let j=0;j<5;j++){
     const a=TAU*j/5
     tooth(s,[side*.161+sin(a)*.114,-.447+cos(a)*.114,.397],[side*.161+sin(a)*.275,-.447+cos(a)*.275,.415],.077,steel)
   }
 })
}
function warlord(s:Sculpt,chain:boolean){
 const armor=chain?0x403451:0x493544
 const trim=chain?0xe0b278:0xcc733e
 const glow=chain?0xea80ff:flare
 cape(s,chain?0x723567:0x991e24,true)
 cuirass(s,armor,trim,true,false,glow)
 arms(s,armor,trim,true,false,true)
 helm(s,armor,trim,glow,chain?'crown':'horns')
 s.bind(Head,()=>{
   if(!chain){
    s.lathe(O,[[1.83,.069,.156],[1.967,.084,.269,0,-.042],[2.114,.041,.197,0,-.157]],0xf34a22,Mat.Fire,7,false,true,0xffd854)
   }
   for(const d of sides){
    s.rod([d*.206,1.51,.123],[d*.231,1.362,.208],.047,trim,Mat.Brass,.031)
   }
 })
 if(chain){
  both(s,Arm,d=>prisoner(s,[d*.584,.821,.231],d*.108,d))
  s.bind(Guard,()=>{
   s.group(T(0,1.105,.298,0,PI/2),()=>s.hoop(O,.166,.035,brass,Mat.Brass,12,4))
   s.box([0,1.048,.348],[.291,.239,.133],iron,Mat.Metal,.029)
   crest(s,[0,1.047,.424],.105,glow)
  })
  s.bind(Torso,()=>{
   for(const d of sides)for(let k=0;k<6;k++){
     s.group(T((.135+k*.084)*d,1.028+k*.058,.259-k*.026,0,PI/2+(k%2)*1.31,-.749*d),()=>{
      s.hoop(O,.069,.015,steel,Mat.Metal,8,4)
     })
   }
  })
 }else{
  s.bind(Guard,()=>ward(s,[-.241,.946,.545],.817,0x552331,sun,true))
  s.bind(Arm+1,()=>s.group(T(.574,.75,.272,.17,-.417,-.283),()=>{
   s.rod([0,-.31,0],[0,.225,0],.052,ink,Mat.Metal)
   s.rod([-.235,.17,0],[.237,.17,0],.057,brass,Mat.Brass)
   s.lathe(O,[[.169,.126,.078],[.283,.166,.089],[.472,.104,.074],[1.058,.159,.059],[1.303,0,0]],steel,Mat.Metal,4,false,true,cream)
   s.crystal([0,.631,.078],.037,.901,flare,Mat.Light)
   crest(s,[0,.184,.076],.095,sun)
  }))
 }
}
function treeKing(s:Sculpt){
 s.lathe(O,[[.12,.391,.287],[.333,.286,.274],[.758,.224,.233],[1.109,.412,.311],[1.318,.432,.292],[1.411,.132,.148]],0x513728,Mat.Wood,11,false,true,0xb36a40)
 const n=s.detail?11:6
 for(let i=0;i<n;i++){
  const a=i*TAU/n
  s.group(T(0,0,0,a),()=>{
   arcTube(s,[[.12,1.34,.192],[0,1.126,.285],[-.11,.546,.213],[0,.22,.355],[-.078,.037,.687]],.09+i%2*.039,i%2?wood:bark,Mat.Wood)
  })
 }
 s.bind(Torso,()=>{
  for(let i=0;i<9;i++){
   const a=TAU*i/9
   s.group(T(sin(a)*.372,1.334,cos(a)*.252,a,.9),()=>{
    s.lathe(O,[[0,.127,.067],[.183,.163,.058],[.423,.014,.028]],0x346543,Mat.Leaf,5,false,true,0xb5c757)
   })
  }
 })
 s.bind(Guard,()=>{
  s.group(T(0,1.038,.311,0,PI/2),()=>s.hoop(O,.178,.035,brass,Mat.Brass,12,4))
  s.crystal([0,1.031,.361],.109,.312,jade,Mat.Light)
 })
 s.bind(Head,()=>{
  s.lathe(O,[[1.337,.057,.127,0,.219],[1.595,.197,.173,0,.116],[1.732,.191,.188,0,.086],[1.817,.043,.115]],bone,Mat.Stone,7)
  for(const d of sides){
   eye(s,[d*.087,1.584,.254],.065,jade,d)
   arcTube(s,[[d*.133,1.706,-.014],[d*.321,1.812,.061],[d*.569,1.828,.027],[d*.724,2.095,-.083]],.091,bark,Mat.Wood)
   arcTube(s,[[d*.312,1.784,.039],[d*.341,1.961,.015],[d*.24,2.141,.106]],.065,wood,Mat.Wood)
   tooth(s,[d*.542,1.822,.028],[d*.46,2.057,.09],.056,edge)
   if(s.detail)for(let k=0;k<6;k++){
    const a=PI*k/6
    s.rod([d*.569,1.853,.035],[d*(.603+.192*cos(a)),1.854+.124*sin(a),.12*sin(a*3)],.046,k%2?0xa9d349:0xd77932,Mat.Leaf,0,5)
   }
   tooth(s,[d*.071,1.474,.167],[d*.174,1.326,.29],.049)
  }
  crest(s,[0,1.713,.278],.064,jade)
 })
 both(s,Arm,d=>{
   arcTube(s,[[d*.351,1.256,.024],[d*.672,1.013,-.056],[d*.681,.563,.183],[d*.429,.312,.484]],.153,bark,Mat.Wood,8)
   for(let n=-1;n<=1;n++){
    arcTube(s,[[d*.681,.634,.182],[d*(.661+n*.071),.47,.471],[d*(.56+n*.113),.567,.672]],.063,wood,Mat.Wood)
   }
   for(let j=0;j<3;j++)s.rod([d*(.492+j*.052),1.166-j*.081,.042],[d*(.72+j*.091),1.462-j*.149,-.111],.098,j%2?jade:0x7dae46,Mat.Leaf,0,6)
 })
}
function waterWheel(s:Sculpt){
 s.bind(Wheel,()=>{
  s.group(T(0,1.18,-.226,0,PI/2),()=>{
    for(const z of [-.093,.093]){
     s.hoop([0,z,0],.664,.057,wood,Mat.Wood,20,5)
     s.hoop([0,z,0],.714,.024,brass,Mat.Brass,20,4)
    }
    for(let i=0;i<12;i++){
     s.group(T(0,0,0,i*TAU/12),()=>{
       s.box([0,0,.719],[.127,.268,.181],rust,Mat.Wood,.021)
       s.box([0,0,.81],[.14,.287,.024],brass,Mat.Brass)
       if(i%2===0)s.rod([0,0,.126],[0,0,.675],.054,wood,Mat.Wood)
     })
    }
    cog(s,O,.324,brass,10,.239)
  })
 })
 boots(s,iron,true,true)
 s.bind(Torso,()=>{
  s.lathe(O,[[.636,.278,.219],[.757,.394,.326],[1.21,.438,.364],[1.391,.334,.306]],rust,Mat.Brass,12,false,true,brass)
  for(const y of [.743,1.298])s.cylinder([0,y,0],.426,.087,iron,Mat.Metal,11)
  for(const d of sides){
   s.cylinder([d*.385,1.19,-.067],.132,.634,0x50c5d3,Mat.Crystal,8)
   for(const y of [1.476,.906])s.cylinder([d*.385,y,-.067],.157,.081,brass,Mat.Brass,8)
  }
 })
 s.bind(Guard,()=>s.group(T(0,1.019,.357,0,PI/2),()=>{
  cog(s,O,.249,brass,9,.071)
  s.cylinder([0,.052,0],.083,.028,frost,Mat.Light,9)
 }))
 s.bind(Head,()=>{
  s.cylinder([0,1.539,.115],.243,.334,iron,Mat.Metal,10,.197)
  s.cylinder([0,1.682,.098],.268,.079,brass,Mat.Brass,10)
  for(const d of sides)eye(s,[d*.093,1.565,.331],.077,flare,d)
  s.rod([-.081,1.461,.347],[.081,1.461,.347],.028,brass,Mat.Brass)
 })
 both(s,Arm,d=>{
  s.rod([d*.363,1.315,0],[d*.669,1.12,-.06],.183,iron,Mat.Metal,.108)
  s.rod([d*.669,1.12,-.06],[d*.615,.762,.31],.134,brass,Mat.Brass,.197)
  plate(s,[d*.477,1.311,.038],.217,.264,rust)
  s.group(T(d*.657,.716,.367,0,PI/2),()=>{
   cog(s,O,.317,steel,10,.289)
   s.cylinder([0,.177,0],.143,.106,rust,Mat.Brass,8)
   s.cylinder([0,.24,0],.087,.049,flare,Mat.Light,8)
  })
 })
}
function oracle(s:Sculpt,moon:boolean){
 const mantle=moon?0x42376d:0x32689f
 const trim=moon?brass:0xadd7f7
 const glow=moon?lilac:frost
 cuirass(s,mantle,trim,false,true,glow)
 cape(s,tint(mantle,.76),true)
 arms(s,mantle,trim,false,true,true)
 s.bind(Torso,()=>{
  for(const d of sides){
    for(let i=0;i<4;i++){
     s.group(T(d*(.277+i*.093),1.346-i*.077,-.02,0,-.146,-d*(.378+i*.144)),()=>{
      s.crystal(O,.111,.514-i*.036,i%2?trim:glow,Mat.Crystal,5)
     })
     s.group(T(d*(.173+i*.058),.401,-.069+i*.021,0,-.076,d*(.168+.03*i)),()=>{
       s.lathe(O,[[-.356,0,0],[.048,.077,.124],[.364,.053,.054]],tint(mantle,1.3),Mat.Cloth,6,false,true,trim)
     })
    }
    s.rod([d*.133,1.197,.232],[d*.328,1.518,-.16],.056,trim,Mat.Brass,.038)
  }
 })
 s.bind(Head,()=>{
  if(moon){
   s.oval([0,1.593,.067],[.183,.232,.183],deep,Mat.Crystal,12,8)
   eye(s,[0,1.629,.249],.106,cream,0,true)
   for(let i=0;i<3;i++)s.group(T(0,1.59,0,0,-.05+i*.395),()=>{
    s.hoop(O,.227,.018,brass,Mat.Brass,16,5)
   })
   s.crystal([0,1.863,.066],.063,.231,lilac,Mat.Light)
  }else{
   s.oval([0,1.586,.084],[.168,.214,.181],0x8bcadc,Mat.Skin,11,7)
   for(const d of sides){
    eye(s,[d*.077,1.602,.246],.05,frost,d)
    s.rod([.159*d,1.681,.013],[.319*d,1.11,-.195],.136,0x97e6ff,Mat.Fur,.044)
    s.rod([.147*d,1.688,.19],[.179*d,1.446,.174],.037,trim,Mat.Brass,.019)
   }
   for(let n=-2;n<=2;n++)s.group(T(n*.077,1.778,.098,0,0,-n*.243),()=>{
    s.crystal(O,.068,.343-abs(n)*.055,n%2?trim:frost)
   })
   s.rod([-.041,1.509,.236],[.041,1.509,.236],.011,0x485788)
   crest(s,[0,1.708,.231],.06,cream,trim)
  }
 })
 s.bind(Guard,()=>{
  s.group(T(0,1.332,-.19,0,PI/2),()=>{
    s.hoop(O,.63,.03,trim,Mat.Brass,28,5)
    if(s.detail)s.hoop(O,.574,.012,glow,Mat.Light,28,4)
  })
 })
 s.bind(Wheel,()=>{
  for(let i=0;i<12;i++){
   const a=TAU*i/12
   s.group(T(sin(a)*.675,1.332+cos(a)*.675,-.175,0,0,-a),()=>{
    if(moon){
      s.oval(O,[.045,.045,.045],i%3?cream:lilac,Mat.Light,6,4)
      if(i%3===0)crest(s,[0,.111,0],.086,lilac)
    }else s.crystal(O,.056,i%2?.198:.317,frost)
   })
  }
 })
 s.bind(Orbit,()=>{
  if(moon){
    for(let i=0;i<3;i++)s.group(T(0,.878,0,i*TAU/3,.192+i*.293),()=>{
      s.hoop(O,.614+i*.052,.016,brass,Mat.Brass,26,4)
      s.oval([.622+i*.049,0,0],[.061,.061,.061],i%2?frost:lilac,Mat.Crystal,8,5)
    })
  }
 })
 s.bind(Arm+1,()=>staff(s,[.473,.809,.211],glow,moon?'moon':'glass'))
 s.bind(Arm,()=>s.crystal([-.49,.939,.412],.124,.347,glow,Mat.Light))
}
function portalMaster(s:Sculpt){
 s.bind(Torso,()=>{
  s.lathe(O,[[.146,.074,.095],[.598,.257,.197],[.901,.246,.226],[1.194,.367,.247],[1.43,.123,.164]],coal,Mat.Crystal,7,false,true,0x814bab)
  for(const d of sides){
    for(let i=0;i<4;i++){
      s.group(T(d*(.231+i*.039),.689-.081*i,-.041,0,-.164,d*.243),()=>{
       s.lathe(O,[[-.362,0,0],[.016,.087,.146],[.409,.049,.097]],i%2?iron:violet,Mat.Metal,4,false,true,brass)
      })
    }
    s.rod([d*.113,.935,.229],[d*.421,1.41,0],.043,brass,Mat.Brass,.083)
    s.crystal([d*.369,1.359,.013],.168,.49,0x7142b9)
  }
 })
 s.bind(Head,()=>{
   s.oval([0,1.574,.042],[.184,.244,.234],deep,Mat.Crystal,10,7)
   s.crystal([0,1.613,.253],.067,.226,0xf788ff,Mat.Light,4)
   for(const d of sides){
    s.group(T(d*.159,1.63,.143,0,-.131,-d*.325),()=>{
     s.lathe(O,[[-.213,0,0],[.079,.104,.123],[.436,.018,.02]],0x6841a4,Mat.Metal,5,false,true,edge)
     s.crystal([0,.081,.099],.03,.315,lilac,Mat.Light,4)
    })
   }
 })
 s.bind(Guard,()=>crest(s,[0,1.098,.298],.213,0xff58a4))
 both(s,Arm,d=>{
   plate(s,[d*.559,1.271,.017],.163,.251,violet)
   s.rod([d*.563,1.172,.026],[d*.638,.902,.186],.048,lilac,Mat.Light,.069)
   s.oval([d*.641,.824,.188],[.128,.168,.135],iron,Mat.Metal,8,6,false)
   s.cylinder([d*.641,.923,.188],.146,.071,brass,Mat.Brass,8)
   for(let j=0;j<4;j++)arcTube(s,[[d*(.537+j*.063),.743,.194],[d*(.537+j*.073),.589,.332],[d*(.538+j*.068),.681,.443]],.047,brass)
   s.crystal([d*.641,.793,.456],.094,.263,d<0?frost:lilac,Mat.Light)
 })
 s.bind(Orbit,()=>{
  for(let i=0;i<4;i++){
   const a=TAU*i/4
   s.group(T(.698*sin(a),.871,.652*cos(a),a,-.134),()=>{
    s.crystal(O,.099,.399,i%2?frost:0xff68da,Mat.Crystal,4)
   })
  }
 })
 s.bind(Wheel,()=>{
  s.group(T(0,1.18,-.286,0,PI/2),()=>{
    s.hoop(O,.794,.044,0x9951ec,Mat.Light,24,5)
    s.hoop(O,.693,.019,brass,Mat.Brass,24,4)
    for(let i=0;i<10;i++){
     s.group(T(0,0,0,TAU*i/10),()=>{
      s.box([0,0,.808],[.293,.167,.199],iron,Mat.Metal,.038)
      s.box([0,0,.902],[.252,.184,.04],brass,Mat.Brass,.018)
      s.crystal([0,.087,.801],.089,.125,i%2?frost:lilac,Mat.Light,4)
     })
    }
  })
 })
}
function enemyBody(s:Sculpt,id:number,boss:number,hidden:boolean){
 switch(boss){
  case cinder:return warlord(s,false)
  case thorn:return treeKing(s)
  case mill:return waterWheel(s)
  case quartz:return beast(s,'maw')
  case rime:return oracle(s,false)
  case molten:return stoneBody(s,true)
  case roc:return flier(s,true)
  case astronomer:return oracle(s,true)
  case sovereign:return warlord(s,true)
  case architect:return portalMaster(s)
 }
 switch(id){
  case 6:return burrower(s)
  case 7:return flier(s,false)
  case 9:return mimic(s,hidden)
  case 10:return beast(s,'siege')
  case 12:return beast(s,'runner')
  case 16:return wisp(s)
  case 17:return stoneBody(s)
  case 18:return leech(s)
  case 20:return dummy(s)
  default:return infantry(s,id)
 }
}
