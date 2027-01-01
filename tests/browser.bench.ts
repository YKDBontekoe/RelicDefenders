import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import type { Page } from 'playwright-core';
import { abilities, modes, weapons } from '../packages/content';
import { layout } from '../packages/content/layout';
import { validatePlacement } from '../packages/sim/build';
import { geometryOf } from '../packages/sim/arena';
import { dist2, clamp } from '../packages/sim/move';
import { button, click, field, guest, origin, scenario, text } from './browser.session';
import { browserProfile, unlockCampaign } from './campaign.fixture';
import { Bot, waitFor } from './network';

// Keep this test independent of the Vite dev server and of any real account.
// The integration runner starts a loopback-only production build against a
// one-use database. No private invite, profile or packet contents are logged.
const save = '.artifacts/quality/bench.jsonl';
const duration = Number(process.env.BENCH_SECONDS || 6);
const widths = process.env.BENCH_WIDTH
  ? [Number(process.env.BENCH_WIDTH)]
  : process.env.BENCH_LOW === '1'
    ? [1280, 2560]
    : [1920, 3840];
const sizes = process.env.BENCH_PLAYERS ? [Number(process.env.BENCH_PLAYERS)] : [1, 4, 8];
// Optional matched run for software WebGPU. The default benchmark still
// checks full native resolution on the original two monitor sizes.
const low = process.env.BENCH_LOW === '1';
const height = low ? 720 : 1080;
const scale = low ? 0.5 : 1;
assert.ok(duration >= 2 && duration <= 30);
assert.ok(widths.every((width) => (low ? [1280, 2560] : [1920, 3840]).includes(width)));
assert.ok(sizes.every((count) => [1, 4, 8].includes(count)));

interface Sample {
  phase: string;
  width: number;
  height: number;
  scale: number;
  tick: number;
  players: number;
  towers: number;
  enemies: number;
  projectiles: number;
  damage: number;
  towerDamage: number;
  ammo: number;
  ping: number;
  correctionPeak: number;
  draws: number;
  gpuMs: number;
}
type Phase = 'camp' | 'fortress' | 'prep' | 'combat';
const rounded = (x: number) => Math.round(x * 100) / 100;
function summarize(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return [0.5, 0.95, 0.99].map((q) => rounded(sorted[Math.max(0, Math.ceil(q * sorted.length) - 1)] ?? 0));
}
async function counters() {
  const r = await fetch(origin + '/metrics');
  assert.ok(r.ok);
  return Object.fromEntries(
    (await r.text())
      .trim()
      .split('\n')
      .map((line) => {
        const [key, v] = line.split(' ');
        return [key.slice('relic_'.length), Number(v)];
      }),
  ) as Record<string, number>;
}

async function diagnostics(p: Page) {
  let telemetry = 0,
    down = 0,
    up = 0,
    nodes = 0,
    rate = 0,
    contextId = '';
  p.on('response', (response) => {
    if (response.status() === 204 && new URL(response.url()).pathname === '/api/telemetry') telemetry++;
  });
  p.on('websocket', (socket) => {
    socket.on('framereceived', ({ payload }) => {
      down += Buffer.byteLength(payload);
    });
    socket.on('framesent', ({ payload }) => {
      up += Buffer.byteLength(payload);
    });
  });
  const cdp = await p.context().newCDPSession(p);
  cdp.on('WebAudio.contextCreated', ({ context }) => {
    if (context.contextType === 'realtime') {
      contextId = context.contextId;
      rate = context.sampleRate;
    }
  });
  cdp.on('WebAudio.contextWillBeDestroyed', (e) => {
    if (e.contextId === contextId) contextId = '';
  });
  cdp.on('WebAudio.audioNodeCreated', () => nodes++);
  await cdp.send('WebAudio.enable');
  return async () => {
    const audio = contextId
      ? await cdp.send('WebAudio.getRealtimeData', { contextId }).catch(() => undefined)
      : undefined;
    const heap = await cdp.send('Runtime.getHeapUsage');
    return {
      telemetry,
      down,
      up,
      nodes,
      rate,
      time: audio?.realtimeData.currentTime ?? 0,
      heap: heap.usedSize,
    };
  };
}
type Diagnostics = Awaited<ReturnType<typeof diagnostics>>;

async function measure(p: Page, phase: Phase, seats: number, capture: Diagnostics) {
  await p.waitForFunction(
    ({ phase, seats }) => {
      const raw = document.getElementById('metrics')?.dataset.sample;
      if (!raw) return false;
      const sample = JSON.parse(raw) as Sample;
      return sample.phase === phase && sample.players === (phase === 'camp' ? 0 : seats) && sample.draws > 0;
    },
    { phase, seats },
  );
  await delay(500);
  const seconds = phase === 'combat' ? duration + 8 : duration;
  const before = await counters(),
    start = await capture(),
    timestamp = performance.now();
  const result = await p.evaluate(async (ms) => {
    const metrics = document.getElementById('metrics')!;
    const canvas = document.querySelector<HTMLCanvasElement>('#world')!;
    const samples: Sample[] = [];
    const frames: number[] = [];
    let hud = true;
    const data = {
      read() {
        const sample = JSON.parse(metrics.dataset.sample!) as Sample;
        if (sample.width !== canvas.width || sample.height !== canvas.height)
          throw Error('Pixel size changed.');
        samples.push(sample);
        if (!document.querySelector('.hud,.campnav')) hud = false;
      },
    };
    const observer = new MutationObserver(data.read);
    observer.observe(metrics, { attributes: true, attributeFilter: ['data-sample'] });
    data.read();
    await new Promise<void>((resolve) => {
      let first = 0,
        prior = 0;
      const sampler = {
        record(now: number) {
          if (!first) first = now;
          if (prior) frames.push(now - prior);
          prior = now;
          if (now - first >= ms) resolve();
          else requestAnimationFrame(sampler.record);
        },
      };
      requestAnimationFrame(sampler.record);
    });
    observer.disconnect();
    return {
      frames,
      samples,
      hud,
      viewport: [innerWidth, innerHeight],
      pixels: [canvas.width, canvas.height],
    };
  }, seconds * 1000);
  const end = await capture(),
    after = await counters();
  const elapsed = (performance.now() - timestamp) / 1000;
  const delta = (key: string) => after[key] - before[key];
  const rate = (key: string) => rounded(delta(key) / elapsed);
  const list = result.samples;
  assert.ok(result.hud && list.every((s) => s.phase === phase && s.scale === scale));
  assert.ok(result.frames.length >= 5);
  assert.ok(end.rate > 0 && end.time > start.time);
  if (phase !== 'camp') {
    assert.equal(after.players, seats);
    assert.equal(after.rooms, 1);
    assert.ok(list.every((s) => s.players === seats));
    assert.deepEqual(
      result.pixels,
      result.viewport.map((n) => n * scale),
    );
  }
  const max = (f: (s: Sample) => number) => Math.max(...list.map(f));
  const ms = result.frames.reduce((n, t) => n + t, 0);
  const row = {
    viewport: result.viewport.join('x'),
    pixels: result.pixels.join('x'),
    phase,
    seats,
    seconds: rounded(ms / 1000),
    frames: result.frames.length,
    fps: rounded((1000 * result.frames.length) / ms),
    frameMs: summarize(result.frames),
    draws: summarize(list.map((s) => s.draws)),
    gpuMs: summarize(list.map((s) => s.gpuMs).filter(Boolean)),
    towers: max((s) => s.towers),
    enemies: max((s) => s.enemies),
    projectiles: max((s) => s.projectiles),
    ammo: [Math.min(...list.map((s) => s.ammo)), max((s) => s.ammo)],
    damage: rounded(max((s) => s.damage)),
    towerDamage: rounded(max((s) => s.towerDamage)),
    tickHz: rate('steps'),
    patchHz: rate('patches'),
    serverRollingMs: [after.tick_p50_ms, after.tick_p95_ms, after.tick_p99_ms],
    clientReports: end.telemetry - start.telemetry,
    downKiBs: rounded((end.down - start.down) / 1024 / elapsed),
    upKiBs: rounded((end.up - start.up) / 1024 / elapsed),
    pingMs: summarize(list.map((s) => s.ping)),
    peakCorrectionM: rounded(max((s) => s.correctionPeak)),
    roomKiBs: rounded(rate('bytes') / 1024),
    jsHeapMiB: rounded(end.heap / 1048576),
    serverRssMiB: rounded(after.rss / 1048576),
    resyncs: delta('resync_requests'),
    late: delta('late'),
    dropped: delta('dropped'),
    rejected: delta('rejected'),
    audioRate: end.rate,
    audioSeconds: rounded(end.time - start.time),
    nodes: end.nodes - start.nodes,
  };
  await appendFile(save, JSON.stringify(row) + '\n');
  console.log(
    row.viewport,
    phase,
    seats,
    'seats',
    row.fps,
    'fps',
    row.frameMs.join('/'),
    'ms',
    row.draws[0],
    'draws',
  );
  if (phase === 'prep') assert.equal(row.towers, seats);
  if (phase === 'combat')
    assert.ok(row.towers > 0 && row.enemies > 0 && row.ammo[0] < row.ammo[1] && row.nodes > 0);
}

// These seats submit the same intent messages as any normal game client.
function play(bot: Bot) {
  const s = bot.s,
    me = bot.me;
  if (!s || !me || me.state !== 'alive') return;
  if (s.phase !== 'combat') {
    bot.input({ yaw: s.tick / 200 });
    return;
  }
  const target = s.enemies
    .filter((e) => !e.hidden && e.hp > 0)
    .sort((a, b) => dist2(me, a) - dist2(me, b))[0];
  if (!target) {
    bot.input({ reload: true });
    return;
  }
  const h = me.deck[me.active],
    weapon = weapons[h.weapons[h.weapon]],
    dx = target.x - me.x,
    dz = target.z - me.z,
    dy = target.y + geometryOf(target).height * 0.65 - me.y - 1.35;
  bot.input({
    z: weapon.melee && Math.hypot(dx, dz) > 2.4 ? 1 : 0,
    yaw: Math.atan2(dx, dz),
    pitch: clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1.55, 1.55),
    fire: true,
  });
  if (s.tick % 16 < 2 && h.resource >= abilities[h.abilities[0]].cost && !h.cooldowns[0])
    bot.action({ type: 'cast', slot: 0 });
}
async function sdkDefense(bot: Bot, index: number) {
  const s = bot.s!,
    me = bot.me!;
  const core = s.objectives[index % s.objectives.length];
  const scene = layout(s.map, s.config.seed, s.state, s.config.mode);
  for (let i = 0; i < 24; i++) {
    const yaw = ((i + index * 3) * Math.PI) / 8,
      r = i < 16 ? 4 : 6;
    const spot = { slot: 0, x: core.x + Math.sin(yaw) * r, y: 0, z: core.z + 7 + Math.cos(yaw) * r, yaw };
    if (validatePlacement(scene, s, me, spot, bot.own?.costs)) continue;
    bot.action({ type: 'place', ...spot });
    await waitFor(() => bot.s!.towers.some((t) => t.owner === me.id), 'SDK placement');
    return;
  }
  throw Error('No valid SDK placement.');
}
async function browserDefense(p: Page, width: number) {
  await p.keyboard.press('Tab');
  await click(p, /Remote build/);
  for (const [x, z] of [
    [0.14, 0.05],
    [-0.14, 0.05],
    [0.085, 0.08],
    [0.1, -0.12],
    [-0.13, -0.1],
    [0.16, -0.04],
  ]) {
    const px = width / 2 + height * x,
      py = height * (0.5 + z);
    await p.mouse.move(px, py, { steps: 5 });
    const valid = await p
      .locator('.buildInfo')
      .getByText('Valid placement')
      .waitFor({ timeout: low ? 5000 : 600 })
      .then(
        () => true,
        () => false,
      );
    if (!valid) continue;
    await p.mouse.click(px, py);
    await p.locator('.buildInfo h3').filter({ hasText: '1/5' }).waitFor();
    await p.keyboard.press('u');
    await p.locator('.buildInfo h3').filter({ hasText: '2/5' }).waitFor();
    return;
  }
  throw Error('No valid mouse placement.');
}

async function openRoom(p: Page, bots: Bot[]) {
  if (!bots.length) await click(p, 'Play');
  else {
    const leader = bots[0];
    if (bots.length === 7)
      await unlockCampaign([await browserProfile(p, origin), ...bots.map((b) => b.profile)], [0, 3, 7]);
    await leader.join({ choice: { map: 10, mode: 7, difficulty: 0, modifiers: [] } });
    const room = leader.room!.roomId,
      invite = leader.party!.invite;
    await Promise.all(bots.slice(1).map((b) => b.join({ room, invite })));
    const link = new URL(origin);
    link.search = new URLSearchParams({ party: room, invite, realm: 'eternal' }).toString();
    await p.goto(link.href);
    await click(p, 'Accept party invitation');
  }
  await button(p, 'Residents & rooms').waitFor();
}

async function travel(p: Page, bots: Bot[]) {
  await click(p, 'Party');
  await click(p, 'Choose mission');
  const mode = bots.length === 7 ? 4 : 0;
  await click(p, modes[mode].name);
  assert.equal(await field(p, 'Difficulty').inputValue(), '0');
  await click(p, bots.length ? 'Propose mission' : 'Start mission');
  if (bots.length) {
    await waitFor(() => bots.every((bot) => bot.party?.proposal?.choice.mode === mode), 'party proposal');
    for (const bot of bots) bot.room!.send('vote', true);
    await waitFor(() => bots.every((bot) => bot.s?.phase === 'prep'), 'party travel');
  }
  await text(p.locator('.waveTitle'), 'Preparation');
}
async function fight(p: Page, bots: Bot[], width: number, capture: Diagnostics) {
  await p.keyboard.press('b');
  await p.keyboard.press('Tab');
  await p.locator('.weaponHud').waitFor();
  for (const bot of bots) bot.action({ type: 'ready', wave: 1, choice: true });
  await p.keyboard.press('Enter');
  await p.locator('.waveTitle').getByText(/left/).waitFor();
  await p.keyboard.press('1');
  await p.mouse.click(width / 2, height / 2);
  await delay(150);
  await p.mouse.down();
  const keys = ['w', 'd', 's', 'a'];
  let next = 0;
  const move = async () => {
    const n = next++;
    await p.keyboard.up(keys[(n + 3) % 4]);
    await p.keyboard.down(keys[n % 4]);
    await p.keyboard.press('l');
    if (n % 2 === 0) await p.keyboard.press(['q', 'e', 'c', 'v'][(n / 2) % 4]);
  };
  await move();
  const walking = setInterval(() => void move().catch(() => undefined), 1300);
  try {
    await measure(p, 'combat', bots.length + 1, capture);
  } finally {
    clearInterval(walking);
    await p.mouse.up();
    for (const key of keys) await p.keyboard.up(key);
  }
}

await scenario('WebGPU workload', async (create, step) => {
  const p = await create(),
    capture = await diagnostics(p);
  await mkdir('.artifacts/quality', { recursive: true });
  step('launching the production game with the performance overlay');
  await p.setViewportSize({ width: widths[0], height });
  await guest(p, 'Pioneer');
  const loadMs = await p.evaluate(() => performance.getEntriesByType('navigation')[0].duration);
  await click(p, 'Settings');
  await field(p, 'Show performance').check();
  const graphics = await p.getByText('WebGPU', { exact: true }).locator('..').locator('small').innerText();
  const release = (await (await fetch(origin + '/api/release')).json()) as {
    content: string;
    protocol: number;
  };
  const metadata = {
    graphics,
    scale,
    chrome: p.context().browser()?.version(),
    node: process.version,
    loadMs: rounded(loadMs),
    platform: process.platform,
    content: release.content,
    protocol: release.protocol,
  };
  await writeFile(save, JSON.stringify(metadata) + '\n');
  console.log(metadata);
  await click(p, 'Back');
  for (const width of widths) {
    await p.setViewportSize({ width, height });
    await delay(1200);
    step(width + ' camp');
    await measure(p, 'camp', 1, capture);
    for (const count of sizes) {
      step(width + ' private seats ' + count);
      const classes = [0, 1, 3, 4, 5, 0, 2];
      const bots = await Promise.all(classes.slice(0, count - 1).map((id, i) => new Bot().create(i, id)));
      let simulation: NodeJS.Timeout | undefined;
      try {
        await openRoom(p, bots);
        simulation = setInterval(() => bots.forEach(play), 66);
        await measure(p, 'fortress', count, capture);
        step(width + ' build controls ' + count);
        await travel(p, bots);
        await browserDefense(p, width);
        for (const [i, bot] of bots.entries()) {
          await waitFor(() => bot.s!.towers.length === i + 1, 'prior defenses');
          await sdkDefense(bot, i);
        }
        await measure(p, 'prep', count, capture);
        step(width + ' combat ' + count);
        await fight(p, bots, width, capture);
        step(width + ' clean departure ' + count);
        await p.keyboard.press('Escape');
        if (!(await button(p, 'Resume').isVisible())) await click(p, 'Menu');
        await click(p, 'Return to camp');
        await click(p, 'Leave party');
        await p.locator('.campnav').waitFor();
      } finally {
        clearInterval(simulation);
        await Promise.all(bots.flatMap((bot) => (bot.room ? [bot.room.leave()] : [])));
      }
      for (let tries = 0; tries < 50 && (await counters()).rooms; tries++) await delay(100);
      assert.equal((await counters()).rooms, 0);
    }
  }
});
