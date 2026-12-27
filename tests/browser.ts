import {chromium, type Page} from 'playwright-core'
import {mkdir, writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const base=process.env.GAME_URL||'http://localhost:4210'
const out=process.env.OUTPUT||'.artifacts/browser'
await mkdir(out,{recursive:true})
const [width,height]=(process.env.SIZE||'1280x720').split('x').map(Number)
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows',...(process.env.DEBUG_WEBGPU?['--enable-unsafe-webgpu']:[])]})
const faults:string[]=[]
async function createPage(label:string){
 const p=await browser.newPage({viewport:{width,height}})
 p.setDefaultTimeout(11000)
 p.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log(label,m.type(),m.text().slice(0,320))})
 p.on('pageerror',err=>{faults.push(err.message);console.error(label,err.stack||err.message)})
 p.on('response',async r=>{if(r.status()>=400)console.error(r.url().split('?')[0],r.status(),(await r.text().catch(()=>'')).slice(0,150))})
 return p
}
async function shot(p:Page,name:string,wait=320){
 await p.waitForTimeout(wait)
 await p.screenshot({path:out+'/'+name+'.png'})
 console.log('Captured',name,await p.locator('.notices').innerText({timeout:1000}).catch(()=>''))
}
const button=(p:Page,name:string|RegExp)=>p.getByRole('button',{name,exact:typeof name==='string'}).first()
async function start(p:Page,url:string,name:string){
 const t=Date.now()
 await p.goto(url)
 await button(p,/Play as guest|Join as guest/).waitFor()
 if(name==='Lumen')await shot(p,'title')
 await button(p,/Play as guest|Join as guest/).click()
 await p.getByPlaceholder('Engineer').or(p.locator('.heroform input[maxlength]')).first().waitFor()
 console.log('Creation visible in',Date.now()-t,'ms')
 await p.locator('.heroform input[maxlength]').fill(name)
 if(name==='Lumen')await shot(p,'create',950)
 await button(p,'Enter camp').click()
 if(!url.includes('party=')){
  await p.locator('.campnav').waitFor()
  await shot(p,'camp',560)
 }
}
async function unsupported(){
 const p=await createPage('fallback')
 await p.addInitScript(()=>Object.defineProperty(navigator,'gpu',{value:undefined}))
 await p.goto(base)
 await p.getByText('WebGPU required').waitFor()
 assert.equal(await button(p,'Play as guest').count(),0)
 await shot(p,'unavailable')
 await p.close()
}
let p:Page|undefined
try{
 if(!process.env.QUICK)await unsupported()
 p=await createPage('host')
 await start(p,base,'Lumen')
 await button(p,'Play').click()
 await button(p,'Start mission').waitFor()
 await shot(p,'world',550)
 await button(p,'Start mission').click()
 await p.locator('.hud').waitFor()
 await shot(p,'prep',1200)
 await p.keyboard.press('Tab')
 await button(p,/Remote build/).click()
 await p.mouse.move(width*.58,height*.55,{steps:10})
 await shot(p,'build')
 console.log((await p.locator('.buildInfo').innerText()))
 await p.mouse.click(width*.58,height*.55)
 await shot(p,'placed',550)
 await p.keyboard.press('Tab')
 await p.keyboard.press('Enter')
 await shot(p,'combat',1800)
 await p.keyboard.press('Escape')
 await shot(p,'menu')
 assert.deepEqual(faults,[])
} catch(e){
 if(p&&!p.isClosed()){
   console.log((await p.locator('body').innerText()).slice(0,1500))
   await p.screenshot({path:out+'/error.png'})
 }
 throw e
} finally {await browser.close()}
