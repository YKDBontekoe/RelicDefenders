/** @jsxImportSource preact */
import '../../apps/client/style.css';
import { render } from 'preact';
import { batch } from '@preact/signals';
import { Login } from '../../apps/client/ui/login';
import { Camp } from '../../apps/client/ui/camp';
import { Hud, Pause, Proposal } from '../../apps/client/ui/hud';
import { World } from '../../apps/client/ui/world';
import { Codex } from '../../apps/client/ui/journal';
import { Rankings } from '../../apps/client/ui/rankings';
import { Cores } from '../../apps/client/ui/cores';
import { Pets } from '../../apps/client/ui/buildsCompanions';
import { Playtime } from '../../apps/client/ui/playtime';
import { Prestige } from '../../apps/client/ui/prestige';
import { herald } from '../../apps/client/play/herald';
import type { Ascent } from '../../apps/client/play/ascents';
import { Account } from '../../apps/client/ui/account';
import { initializeCollection } from '../../apps/client/preferences';
import { Inventory } from '../../apps/client/ui/builds';
import { Fortress } from '../../apps/client/ui/fortress';
import { Forge } from '../../apps/client/ui/builds/forge';
import { History, Results } from '../../apps/client/ui/results';
import { PartyBrowser } from '../../apps/client/ui/party/browser';
import '../../apps/client/ui/party.css';
import { ModeId, RegionId } from '../../packages/content/ids';
import { facilities } from '../../packages/content/facilities';
import { drawEmblem } from '../../apps/client/play/emblems';
import { Settings } from '../../apps/client/ui/settings';
import { Merchant } from '../../apps/client/ui/merchant';
import { Overlay } from '../../apps/client/ui/common';
import { setupLevelUps } from '../../apps/client/play/levelUps';
import { setupSignatures } from '../../apps/client/play/signatures';
import { previewBounds, setPins } from '../../apps/client/ui/preview';
import { adjust, hudBounds, padActive, settings } from '../../apps/client/settings';
import {
  canvas,
  connected,
  destination,
  graphics,
  mapView,
  me,
  notices,
  page,
  party,
  pocket,
  presence,
  profile,
  previousRoom,
  gpu,
  release,
  snap,
  statusMs,
  started,
  finished,
  user,
  view,
} from '../../apps/client/store';
import { navigatePad } from '../../apps/client/play/pad';
import { setupPicker } from '../../apps/client/play/picker';
import { setupTips } from '../../apps/client/play/tips';
import { setupViewport } from '../../apps/client/play/touchViewport';
import { press, transitionMenu } from '../../apps/client/play/dispatch';
import { setupControls } from '../../apps/client/play/controls';
import { building, camera, holds, pressed, selectTower } from '../../apps/client/play/inputState';
import { aimLoot } from '../../apps/client/play/lootAim';
import { chosenLoot } from '../../apps/client/play/lootMap';
import { clearLabels, drawLabels, ratedDrops } from '../../apps/client/play/labels';
import { miniLayout } from '../../apps/client/play/labelSpace';
import type { View } from '../../apps/client/render/core/api';
import { inspection, type Profile } from '../../packages/progression';
import type { Snapshot, PrivateState } from '../../packages/sim/types';
import '../../apps/client/ui/mobile-menus.css';
import '../../apps/client/ui/touch.css';

setupViewport(() => {});
setupPicker();
setupTips();
setupLevelUps();
setupSignatures();
function App() {
  if (page.value === 'login' || page.value === 'camp')
    return (
      <>
        {page.value === 'login' ? <Login enter={async () => {}} /> : <Camp />}
        <Overlay />
      </>
    );
  if (page.value === 'codex') return <Codex />;
  if (page.value === 'rankings') return <Rankings />;
  if (page.value === 'playtime') return <Playtime />;
  if (page.value === 'cores') return <Cores />;
  if (page.value === 'prestige')
    return (
      <>
        <Prestige />
        <Overlay />
      </>
    );
  if (page.value === 'pets') return <Pets />;
  if (page.value === 'account') return <Account />;
  if (page.value === 'pause') return <Pause />;
  if (page.value === 'world') return <World />;
  if (page.value === 'inventory')
    return (
      <>
        <Inventory />
        <Overlay />
      </>
    );
  if (page.value === 'fortress')
    return (
      <>
        <Fortress />
        <Overlay />
      </>
    );
  if (page.value === 'forge') return <Forge />;
  if (page.value === 'history') return <History />;
  if (page.value === 'results')
    return (
      <>
        <Results />
        <Proposal />
      </>
    );
  if (page.value === 'party')
    return (
      <main class="shell dark partyScreen">
        <div class="stage">
          <section class="partyMain panel">
            <PartyBrowser />
          </section>
        </div>
      </main>
    );
  const Screen = page.value === 'settings' ? Settings : page.value === 'cursed' ? Merchant : Hud;
  return (
    <>
      <Screen />
      <Overlay />
    </>
  );
}

function hudBox() {
  const { hud, minimapLeft } = settings.peek();
  const bounds = hudBounds.peek();
  const unit = Math.max(0.81, Math.min(1.5, innerHeight / 880)) * hud;
  const { cx, cy, radius } = miniLayout(
    innerWidth,
    innerHeight,
    unit,
    hud,
    minimapLeft,
    bounds.width,
    bounds.y,
  );
  const r = radius + 10 * unit;
  return { ...bounds, mini: { left: cx - r, right: cx + r, top: cy - r, bottom: cy + r } };
}
type Panel =
  | 'camp'
  | 'codex'
  | 'rankings'
  | 'playtime'
  | 'prestige'
  | 'cores'
  | 'pets'
  | 'account'
  | 'play'
  | 'build'
  | 'settings'
  | 'cursed'
  | 'results'
  | 'party'
  | 'world'
  | 'inventory'
  | 'forge'
  | 'fortress';
type Fixture = { state: Snapshot; info: PrivateState; owner: Profile; prior?: Profile };
const nextPaint = () => new Promise((resolve) => requestAnimationFrame(resolve));
async function show(panel: Panel, { state, info, owner, prior }: Fixture) {
  batch(() => {
    if (panel === 'codex') initializeCollection(prior ?? owner);
    profile.value = owner;
    started.value = prior ?? null;
    finished.value = panel === 'results' ? owner : null;
    snap.value = state;
    pocket.value = info;
    chosenLoot.value = undefined;
    if (panel === 'account') user.value = { id: 'local', name: owner.name, isAnonymous: true };
    page.value = panel === 'build' ? 'play' : panel;
    building.value = panel === 'build';
    notices.value =
      page.peek() === 'play' && state.phase !== 'fortress'
        ? [{ id: 1, text: 'Stoneguard reached level 2', bad: false, action: false }]
        : [];
  });
  render(<App />, document.querySelector('#app')!);
  await nextPaint();
  await document.fonts.ready;
  await nextPaint();
}

function groupFor({ state, owner }: Fixture, lead: Snapshot['players'][number]) {
  return {
    id: 'group',
    name: 'Sky Watch',
    leader: lead.id,
    host: lead.name,
    size: state.players.length,
    limit: 8,
    realm: owner.realm,
    choice: state.config,
    wave: state.wave,
    phase: state.phase,
    visibility: 'friends' as const,
    voice: [],
    invite: '',
  };
}

async function showBriefing(fixture: Fixture, raid: boolean) {
  const { state, owner } = fixture;
  if (raid) owner.bests = { '0-0-0': 650, '1-0-0': 700, '2-0-0': 725 };
  batch(() => {
    connected.value = raid;
    party.value = raid ? groupFor(fixture, state.players[0]) : undefined;
    destination.value = {
      mode: raid ? ModeId.Raid : ModeId.Campaign,
      map: RegionId.EmberfallKeep,
      difficulty: 0,
      modifiers: [],
    };
  });
  await show('world', fixture);
}

async function showDaily(fixture: Fixture, mode: number) {
  batch(() => {
    connected.value = false;
    party.value = undefined;
    destination.value = { mode, map: RegionId.EmberfallKeep, difficulty: 0, modifiers: [] };
  });
  fixture.owner.bests = Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((map) => [map + '-0-0', 600]));
  await show('world', fixture);
}

async function showResults(
  fixture: Fixture,
  variant: 'solo' | 'leader' | 'member' | 'vote',
  reducedMotion = true,
) {
  const { state } = fixture;
  const solo = variant === 'solo';
  state.phase = variant === 'leader' ? 'defeat' : 'victory';
  state.remaining = 0;
  if (solo) state.players = state.players.slice(0, 1);
  const lead = state.players[solo || variant === 'leader' ? 0 : 1];
  const group = groupFor(fixture, lead);
  batch(() => {
    adjust({ reducedMotion });
    connected.value = true;
    party.value =
      variant === 'vote'
        ? {
            ...group,
            proposal: {
              by: lead.id,
              yes: [lead.id],
              expires: Date.now() + 30000,
              choice: { mode: ModeId.Headquarters, map: RegionId.Headquarters, difficulty: 0, modifiers: [] },
            },
          }
        : group;
  });
  await show('results', fixture);
}

/** Render only synthetic room summaries. No account contacts, chat or invitations. */
async function showBrowser(fixture: Fixture) {
  const room = {
    realm: fixture.owner.realm,
    choice: { mode: ModeId.Campaign, map: 0, difficulty: 0, modifiers: [] },
    visibility: 'public' as const,
    phase: 'prep' as const,
    wave: 1,
    size: 2,
    limit: 4,
    joinable: true,
  };
  batch(() => {
    party.value = undefined;
    statusMs.value = 36;
    presence.value = {
      online: [],
      rooms: [
        { ...room, id: 'keep', name: 'First Light', host: 'Cedar', leader: 'one' },
        {
          ...room,
          id: 'court',
          name: 'Lantern Court',
          host: 'Willow',
          leader: 'two',
          size: 3,
          limit: 8,
          phase: 'fortress',
          visibility: 'friends',
          choice: { ...room.choice, mode: ModeId.Headquarters, map: RegionId.Headquarters },
        },
        {
          ...room,
          id: 'full',
          name: 'The West Gate',
          host: 'Ash',
          leader: 'three',
          size: 4,
          phase: 'combat',
          wave: 2,
          joinable: false,
        },
        {
          ...room,
          id: 'closed',
          name: 'Red Oak',
          host: 'Wren',
          leader: 'four',
          wave: 5,
          phase: 'postmatch',
          joinable: false,
        },
      ],
    };
  });
  await show('party', fixture);
}

function frameInput(scale: number, lowEffects: boolean, reducedMotion: boolean) {
  const state = snap.peek()!;
  const drops = ratedDrops(state);
  const mission = page.peek() === 'play';
  const base: View = mission
    ? {
        mode: 'mission',
        snapshot: state,
        drops,
        me: me().id,
        talkingTo: pocket.peek()?.talkingTo,
        home: me().home,
        yaw: state.players[0].yaw,
        pitch: -0.238,
        distance: 5.2,
        fov: 66,
        smoothing: 0,
        overhead: mapView.peek(),
      }
    : view.peek()!;
  return {
    state,
    mission,
    drops,
    frame: { ...base, scale, lowEffects, reducedMotion, preview: previewBounds.peek() },
  };
}

// Keep the real renderer and HUD active. Warm up before timing and include
// outstanding GPU work at the end so buffering cannot inflate the result.
async function measureFloor(count: number, scale: number) {
  await paint(scale, true);
  const renderer = graphics.peek()!;
  const times: number[] = [];
  let submitted = 0;
  let groups = 0;
  let prior = performance.now();
  const start = prior;
  while (submitted < count) {
    await nextPaint();
    const { state, drops, frame } = frameInput(scale, true, false);
    groups = drops.length;
    if (!renderer.frame(frame)) continue;
    submitted++;
    drawLabels(state, drops);
    const now = performance.now();
    times.push(now - prior);
    prior = now;
  }
  await window.lastQueue?.onSubmittedWorkDone();
  const elapsed = performance.now() - start;
  times.sort((a, b) => a - b);
  const stats = renderer.stats();
  return {
    submitted,
    groups,
    elapsed,
    fps: (1000 * submitted) / elapsed,
    median: times[Math.floor(count * 0.5)],
    p95: times[Math.floor(count * 0.95)],
    stats,
  };
}

async function paint(scale: number, lowEffects: boolean, multisample = false) {
  const renderer = (graphics.value ??= await (
    await import('../../apps/client/render/core/index')
  ).createRenderer(canvas, console.error, multisample));
  const { state, mission, frame } = frameInput(scale, lowEffects, true);
  let submitted = false;
  for (let tries = 0; !submitted && tries < 120; tries++) {
    await nextPaint();
    submitted = renderer.frame(frame);
  }
  if (!submitted) throw Error('No WebGPU submission');
  await window.lastQueue?.onSubmittedWorkDone();
  if (frame.mode === 'world' && frame.scout?.report) setPins(renderer, 'world', frame.preview);
  if (mission) {
    aimLoot();
    drawLabels(state, ratedDrops(state));
  } else clearLabels();
  await nextPaint();
  await nextPaint();
  return renderer.stats();
}

const checks = {
  /** One controller press in a menu, as the game loop would deliver it. */
  pad(button: number) {
    padActive.value = true;
    const held = Array.from({ length: 16 }, (_, i) => i === button);
    const idle = { axes: [0, 0, 0, 0], held: held.map(() => false), released: [], fresh: false };
    navigatePad(
      { ...idle, held, pressed: [button] },
      () => {
        throw Error('The list let a controller press through');
      },
      16,
    );
    navigatePad({ ...idle, pressed: [] }, () => {}, 16);
  },
  /** The inner square of each circular portrait should be filled, including portraits outside the atlas. */
  missingPortraits() {
    const c = new OffscreenCanvas(48, 48).getContext('2d')!;
    c.translate(24, 24);
    return facilities.flatMap(({ name }, id) => {
      c.clearRect(-24, -24, 48, 48);
      drawEmblem(c, { kind: 'resident', id }, 24, '#ffe1a0', () => {});
      const { data } = c.getImageData(9, 9, 30, 30);
      return data.some((value, i) => i % 4 === 3 && !value) ? [name] : [];
    });
  },
  herald: (news: Ascent) => (herald.value = news),
  /** Tap the mastery move and report whether the press would reach the next input frame. */
  tapMove: () => {
    press('technique');
    holds.delete('technique');
    return pressed.delete('technique');
  },
  /** Route a mapped key as the keyboard and controller do, without installing global listeners. */
  menuKey: transitionMenu,
  async showRooms(fixture: Fixture, host = fixture.owner) {
    party.value = {
      ...groupFor(fixture, fixture.state.players[0]),
      leader: host.id,
      home: inspection(host),
    };
    await show('fortress', fixture);
  },
  async showUpdate(panel: 'login' | 'camp' | 'settings' | 'rejoin', owner: Profile) {
    batch(() => {
      page.value = panel === 'rejoin' ? 'camp' : panel;
      previousRoom.value =
        panel === 'rejoin'
          ? {
              id: 'return',
              name: 'Return',
              leader: 'a',
              host: 'Ash',
              realm: owner.realm,
              choice: { mode: ModeId.Campaign, map: 0, modifiers: [], difficulty: 0 },
              size: 1,
              limit: 4,
              phase: 'prep',
              wave: 1,
              visibility: 'friends',
              joinable: true,
            }
          : undefined;
      profile.value = panel === 'login' ? null : owner;
      gpu.value = 'ready';
      release.value = { providers: [], username: true, passkey: false, ice: '' };
      connected.value = false;
      snap.value = undefined;
    });
    render(<App />, document.querySelector('#app')!);
    await nextPaint();
    await document.fonts.ready;
    await nextPaint();
  },
  inspectTower(id: number) {
    selectTower.value = id;
  },
  reserve(fixture: Fixture, id: string) {
    party.value = {
      ...groupFor(fixture, fixture.state.players[0]),
      receivedAt: performance.now(),
      reconnecting: [{ id, remainingMs: 75000 }],
    };
  },
  show,
  /** Put the labels over the real scene, without passing notices. */
  async showLabels(fixture: Fixture, map: boolean) {
    mapView.value = map;
    await show('play', fixture);
    notices.value = [];
  },
  /** Install the game's input listeners and place each drop at a known screen point, so a
   * pointer check needs no GPU. Returns the points in drop order. */
  layOutLoot() {
    setupControls();
    const drops = pocket.peek()!.drops;
    const spots = drops.map((_, i) => ({
      x: innerWidth * 0.5 + ((i % 3) - 1) * 70,
      y: innerHeight * 0.38 + Math.floor(i / 3) * 60,
    }));
    const project = (x: number, _y: number, z: number) => {
      const spot = spots[drops.findIndex((d) => d.x === x && d.z === z)];
      return { ...spot, depth: 4, pixelsPerMeter: 100, visible: true };
    };
    graphics.value = { project } as unknown as typeof graphics.value;
    return spots;
  },
  aimLoot,
  turn(yaw: number) {
    camera.yaw += yaw;
  },
  showBriefing,
  showDaily,
  showResults,
  showBrowser,
  adjust,
  hudBox,
  paint,
  measureFloor,
  preferences: () => settings.peek(),
  /** Deliver the next frame of a running mission. */
  deliverPocket(info: PrivateState) {
    pocket.value = info;
  },
  deliver(state: Snapshot) {
    notices.value = [];
    snap.value = state;
  },
};
declare global {
  interface Window {
    hudChecks: typeof checks;
    lastQueue?: GPUQueue;
  }
}
window.hudChecks = checks;
