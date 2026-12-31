import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build, preview } from 'vite';

// Host the real progression panels. Two independent browser contexts
// talk directly to GameStore via their own test identity. Authentication and the
// public gateway are verified separately by the networking tests.
const entry = '/community-fixture.tsx';
const clientRoot = resolve('apps/client');
const virtualFile = resolve(clientRoot, '.' + entry);
const html = resolve(clientRoot, 'community-fixture.html');
const source = `
import '/style.css'
import {render} from 'preact'
import {useEffect} from 'preact/hooks'
import {Market, Friends} from '/ui/community'
import {Inventory,Forge,Pets,Runes,Skills} from '/ui/builds'
import {Codex,Challenges} from '/ui/journal'
import {Merchant} from '/ui/merchant'
import {World} from '/ui/world'
import {CreateHero,Roster} from '/ui/camp'
import {Overlay,Panel,Shell} from '/ui/common'
import {refresh,updateSocial,page,pocket} from '/store'
import {pollSocial} from '/polling'
import '/ui/hud.css'
import '/ui/mobile-menus.css'
import '/ui/touch.css'
import {setupViewport} from '/play/touchViewport'
async function main(){
  setupViewport(()=>{})
  await refresh()
  page.value=location.hash.slice(1)||'market'
  globalThis.meetResident=async facility=>{pocket.value=await globalThis.talk(facility)}
  if(page.value==='market')await globalThis.meetResident(9)
  if(page.value==='cursed')await globalThis.meetResident(12)
  function App(){
    useEffect(()=>{
      // Keep short intervals for both parties waiting on each other's input.
      // Solo screens use the game's ordinary refresh and in-flight request guard.
      const timer=setInterval(()=>page.peek()==='party'?updateSocial():pollSocial(),600)
      return ()=>clearInterval(timer)
    },[])
    const View=({cursed:Merchant,inventory:Inventory,forge:Forge,pets:Pets,runes:Runes,skills:Skills,challenges:Challenges,codex:Codex,world:World,roster:Roster,create:CreateHero})[page.value]??Market
    return <>
      {page.value==='party'?<Shell title="Party & friends" class="dark">
        <div style={{width:'49vw',display:'flex'}}><Panel class="grow"><Friends/></Panel></div>
      </Shell>:<View/>}
      <Overlay/>
    </>
  }
  render(<App/>,document.getElementById('app'))
}
main()
`;

// Playwright request routing disables the browser HTTP cache. Bundling once
// keeps even simultaneous reloads independent of Vite's per-module dev server.
export async function serveCommunity(resources: AsyncDisposableStack) {
  await mkdir('.artifacts/community', { recursive: true });
  const outDir = await mkdtemp(resolve('.artifacts/community/site-'));
  resources.defer(() => rm(outDir, { recursive: true, force: true }));
  await build({
    root: clientRoot,
    configFile: false,
    logLevel: 'warn',
    build: {
      target: 'es2023',
      outDir,
      emptyOutDir: false,
      reportCompressedSize: false,
      rolldownOptions: { input: html },
    },
    plugins: [
      {
        name: 'community-component-tests',
        resolveId(id) {
          if (id === html) return html;
          if (id === entry) return virtualFile;
        },
        load(id) {
          if (id === html)
            return `<!doctype html><meta charset="utf-8"><canvas id="world"></canvas><div id="app"></div><script type="module" src="${entry}"></script>`;
          if (id === virtualFile) return source;
        },
      },
    ],
  });
  const server = await preview({
    root: clientRoot,
    configFile: false,
    build: { outDir },
    preview: { host: '127.0.0.1', port: 5394, strictPort: true },
  });
  resources.defer(() => server.close());
  return 'http://127.0.0.1:5394/community-fixture.html';
}
