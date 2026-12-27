import {chromium} from 'playwright-core';
import {createServer} from 'vite';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
const base='.artifacts/art';
await mkdir(base,{recursive:true});
const server=await createServer({configFile:false,root:resolve('tests/art'),publicDir:resolve('apps/client/public'),
 cacheDir:resolve('node_modules/.vite-art'),server:{host:'127.0.0.1',port:5308,strictPort:true,fs:{allow:[resolve('.')]}}});
await server.listen();
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-webgpu','--enable-features=Vulkan,WebGPU','--disable-background-timer-throttling']});
try {
 const [w,h]=String(process.env.ART_SIZE||'1280x720').split('x').map(Number);
 const p=await browser.newPage({viewport:{width:w,height:h}});
 const errors:string[]=[];
 p.on('console',m=>{if(m.type()!=='debug'){console.log(m.type()+':',m.text().slice(0,2000));if(m.type()==='error')errors.push(m.text())}});
 p.on('pageerror',err=>{errors.push(err.message);console.error(err.stack||err.message)});
 for(const name of process.argv.slice(2).length?process.argv.slice(2):['preview']){
  const ready=p.waitForEvent('console',{predicate:m=>m.text().startsWith('READY'),timeout:22000}).catch(()=>undefined);
  await p.goto('http://127.0.0.1:5308/?scene='+encodeURIComponent(name));
  const result=await ready;
  await p.screenshot({path:base+'/'+name+'.png'});
  if(!result)throw new Error('No rendered output in '+name);
 }
 if(errors.length)throw new Error(errors.length+' page errors');
}finally{
 await browser.close();await server.close();
}
