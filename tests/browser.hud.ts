import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { chromium, type Page } from 'playwright-core';
import { defaultHud } from '../apps/client/play/hudLayout';
import { checkPatchNotes, patchDefines } from './hud/patchNotes';
import { checkInventory } from './hud/inventory';
import { checkCodex } from './hud/codex';
import { checkReconnect } from './hud/reconnect';
import { checkDefenseUpgrades } from './hud/defenseUpgrades';
import { checkRoomUpgrades } from './hud/roomUpgrades';
import { checkRankings } from './hud/rankings';
import { checkCores } from './hud/cores';
import { checkCompanions } from './hud/companions';
import { checkPlaytime } from './hud/playtime';
import { checkPrestige } from './hud/prestige';
import { checkBoons } from './hud/boons';
import { checkJourney } from './hud/journey';
import { checkAbilities } from './hud/abilities';
import { checkTechniques } from './hud/techniques';
import { checkLevelUps } from './hud/levelUps';
import { checkPickup, recordClaims } from './hud/pickup';
import { checkLoot } from './hud/loot';
import { checkPowers } from './hud/powers';
import { checkPickers } from './hud/pickers';
import { hudControls, type HudControls } from './hud/controls';
import { checkEquipment } from './hud/equipment';
import { chromeOptions, configureDebugGraphics } from './browser.chrome';
import { merchantHud, raidHud } from './hud/fixture';
import { checkTouch } from './hud/touch';
import { captureLabels } from './hud/labels';
import { fullFloor } from './hud/floor';
import { economyScreens } from './hud/economy';
import { checkResults } from './hud/results';
import type {} from './hud/preview';

const resolutions = [
  [1280, 720],
  [1920, 1080],
  [2560, 1440],
  [3840, 2160],
  [2560, 1080],
  [3440, 1440],
  [3840, 1080],
  [5120, 1440],
];
const presets = [
  defaultHud,
  { ...defaultHud, hud: 1.5, safeX: 10, safeY: 10, minimapLeft: true },
  { ...defaultHud, hud: 0.7, safeX: 10, hudAspect: 'Native' as const },
  { ...defaultHud, hud: 1.5, safeY: 10, hudAspect: '21:9' as const },
];
const raid = raidHud(),
  castle = merchantHud();
const out = '.artifacts/hud';
await mkdir(out, { recursive: true });
const shot = (p: Page, name: string) =>
  p.screenshot({ path: out + '/' + name + '.png', animations: 'disabled' });
type Fixture = typeof raid.prep;
const show = (p: Page, fixture: Fixture, panel: 'play' | 'build' | 'settings' | 'cursed' = 'play') =>
  p.evaluate(([panel, data]) => window.hudChecks.show(panel, data), [panel, fixture] as const);

async function controllerReset(p: Page) {
  await p.getByRole('button', { name: 'Controller', exact: true }).click();
  const layout = p.getByLabel('Button layout');
  await layout.selectOption('PlayStation');
  const vibration = p.getByLabel('Vibration', { exact: true });
  await vibration.fill('63');
  const button = p.getByLabel('Cross', { exact: true });
  await button.selectOption('dodge');
  await p.getByRole('button', { name: 'Reset bindings' }).click();
  assert.equal(await layout.inputValue(), 'PlayStation');
  assert.equal(await vibration.inputValue(), '63');
  assert.equal(await button.inputValue(), 'jump');
}
async function localSaveStatus(p: Page) {
  await p.evaluate(() => {
    const save = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key !== 'rd.settings.2') return save.call(this, key, value);
      Storage.prototype.setItem = save;
      throw new DOMException('Storage full', 'QuotaExceededError');
    };
  });
  const captions = p.getByLabel('Captions', { exact: true });
  await captions.click();
  await p.getByText('Storage unavailable.', { exact: false }).waitFor();
  await captions.click();
  await p.getByText('Saved automatically on this device.').waitFor();
}

async function preferenceChecks(p: Page) {
  await show(p, raid.prep, 'settings');
  const categories = p.getByRole('navigation', { name: 'Settings categories' });
  assert.equal(await categories.getByRole('button').count(), 6);
  assert.equal(await p.getByRole('button', { name: 'Back' }).count(), 1);
  assert.equal(await p.getByRole('button', { name: /^(Done|Account|Field guide|Balances)$/ }).count(), 0);
  await shot(p, 'settings-graphics');
  const captions = p.getByLabel('Captions', { exact: true });
  const audio = categories.getByRole('button', { name: 'Audio' });
  await audio.click();
  const enabled = await captions.isChecked();
  await captions.setChecked(!enabled);
  const menu = p.getByRole('button', { name: 'Interface', exact: true });
  await menu.click();
  assert.equal(await captions.count(), 0, 'Caption preferences belong to Audio only');
  const range = (name: string, value: string) => p.getByLabel(name, { exact: true }).fill(value);
  await range('HUD scale', '1.4');
  await p.getByLabel('HUD aspect ratio').selectOption({ label: 'Native' });
  await range('Horizontal safe zone', '9');
  await range('Vertical safe zone', '7');
  await p.getByLabel('Minimap on left').check();
  await shot(p, 'settings');
  await p.reload();
  await p.waitForFunction(() => window.hudChecks);
  const check = async (expected: typeof defaultHud) => {
    const settings = await p.evaluate(() => window.hudChecks.preferences());
    for (const key of Object.keys(defaultHud) as (keyof typeof defaultHud)[])
      assert.equal(settings[key], expected[key], key);
  };
  await check({ hud: 1.4, hudAspect: 'Native', safeX: 9, safeY: 7, minimapLeft: true });
  await show(p, raid.prep, 'settings');
  await audio.click();
  assert.equal(await captions.isChecked(), !enabled);
  await captions.setChecked(enabled);
  await localSaveStatus(p);
  await categories.getByRole('button', { name: 'Keyboard & mouse' }).click();
  const find = p.getByRole('searchbox', { name: 'Find action' });
  await find.fill('  inTERact ');
  assert.equal(await p.locator('.bindingList button').count(), 1);
  await find.fill('no matching action');
  await p.getByText('No matching actions.', { exact: false }).waitFor();
  await controllerReset(p);
  await menu.click();
  await p.getByRole('button', { name: 'Reset HUD' }).click();
  await check(defaultHud);
  const reset = p.getByRole('button', { name: 'Reset all' });
  const confirmation = p.getByRole('dialog', { name: 'Reset settings?' });
  await range('HUD scale', '1.3');
  await reset.click();
  await confirmation.getByText('Cancel', { exact: true }).click();
  await check({ ...defaultHud, hud: 1.3 });
  await reset.click();
  await confirmation.getByRole('button', { name: 'Reset all' }).click();
  await check(defaultHud);
  await show(p, raid.prep);
  const heading = p.locator('.pickup h3');
  const first = await heading.innerText();
  const next = p.getByRole('button', { name: 'Next drop' });
  await next.click();
  assert.notEqual(await heading.innerText(), first);
  await next.click();
  await next.click();
  assert.equal(await heading.innerText(), first);
  assert.equal(await p.locator('.ally').count(), 7);
  const full = () => p.evaluate(() => !!document.fullscreenElement);
  await p.evaluate(() => document.documentElement.requestFullscreen());
  assert.equal(await full(), true);
  await p.evaluate(() => document.exitFullscreen());
  assert.equal(await full(), false);
}

function inspectHud() {
  const { x, y, width, height, mini } = window.hudChecks.hudBox();
  const failures: string[] = [];
  const root = document.querySelector('.hud')!.getBoundingClientRect();
  if (
    Math.abs(root.left - x) > 0.1 ||
    Math.abs(root.top - y) > 0.1 ||
    Math.abs(root.width - width) > 0.1 ||
    Math.abs(root.height - height) > 0.1
  )
    failures.push('frame');
  const dot = document.querySelector('.cross b')?.getBoundingClientRect();
  if (
    dot &&
    (Math.abs(dot.left + dot.width / 2 - innerWidth / 2) > 1 ||
      Math.abs(dot.top + dot.height / 2 - innerHeight / 2) > 1)
  )
    failures.push('reticle off center');
  const elements = [
    '.quick',
    '.statusLeft',
    '.statusTop',
    '.heroHud',
    '.abilitiesWrap',
    '.weaponHud',
    '.pickup',
    '.buildInfo',
    '.interact',
    '.notices>div',
    '.notice',
    // The reticle wrapper has zero size. Its lower arm is closest to the build prompt.
    '.cross i:nth-child(3)',
  ];
  const rects: [string, Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>][] = [['minimap', mini]];
  for (const name of elements) {
    const node = document.querySelector<HTMLElement>(name);
    if (!node) continue;
    const r = node.getBoundingClientRect();
    if (!r.height || !r.width) continue;
    if (r.left < x - 1 || r.top < y - 1 || r.right > innerWidth - x + 1 || r.bottom > innerHeight - y + 1)
      failures.push(name + ' outside');
    if (name === '.statusLeft' && node.scrollHeight > node.clientHeight + 3)
      failures.push(name + ' vertical scroll ' + (node.scrollHeight - node.clientHeight));
    if (node.scrollWidth > node.clientWidth + 3)
      failures.push(name + ' overflow ' + (node.scrollWidth - node.clientWidth));
    for (const [prior, b] of rects) {
      const w = Math.min(r.right, b.right) - Math.max(r.left, b.left);
      const h = Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top);
      if (w > 1 && h > 1)
        failures.push(prior + ' overlaps ' + name + ' by ' + Math.round(w) + '×' + Math.round(h));
    }
    rects.push([name, r]);
  }
  return { failures, rects };
}

async function matrix(p: Page) {
  const summary = [];
  const errors: string[] = [];
  for (const [width, height] of resolutions) {
    console.log('Checking', width, height);
    await p.setViewportSize({ width, height });
    for (const [index, preset] of presets.entries()) {
      await p.evaluate((prefs) => window.hudChecks.adjust(prefs), preset);
      for (const scene of ['prep', 'combat', 'build', 'postmatch'] as const) {
        const name = [scene, width, height, index].join('-');
        if (scene === 'build') await show(p, raid.prep, 'build');
        else await show(p, raid[scene]);
        const metrics = await p.evaluate(inspectHud);
        summary.push({ name, ...metrics });
        if (metrics.failures.length) errors.push(name + ' ' + metrics.failures.join(', '));
        if ((width === 1280 && index < 2) || (errors.length <= 4 && metrics.failures.length))
          await shot(p, name);
      }
    }
  }
  await writeFile(out + '/layout.json', JSON.stringify(summary, null, 2));
  console.log(summary.length + ' HUD layouts, ' + errors.length + ' with collisions');
  assert.deepEqual(errors, []);
}

async function briefing(p: Page, render: boolean) {
  const difficulty = p.getByLabel('Difficulty', { exact: true });
  const showWave = async (group: boolean, n: number, troops: string, hp: string) => {
    await p.evaluate(([fixture, group]) => window.hudChecks.showBriefing(fixture, group), [
      raid.prep,
      group,
    ] as const);
    await difficulty.selectOption(String(n));
    const label = 'Wave 1 · ' + troops + ' troops';
    const opening = p.getByText(label, { exact: true });
    await opening.waitFor();
    await p.getByText('Heartstone · ' + hp + ' HP', { exact: true }).waitFor();
    const clipped = await p.locator('.waveOutlook small').evaluateAll((nodes) =>
      nodes
        .filter((node) => {
          const r = node.getBoundingClientRect();
          const panel = node.closest('.details')!.getBoundingClientRect();
          return (
            r.top < Math.max(panel.top, 0) ||
            r.left < Math.max(panel.left, 0) ||
            r.bottom > Math.min(panel.bottom, innerHeight) ||
            r.right > Math.min(panel.right, innerWidth)
          );
        })
        .map((node) => node.textContent),
    );
    assert.deepEqual(clipped, [], 'Both forecast values should fit without scrolling');
    const tabs = p.locator('.worldPage .details .tabs');
    assert.ok(
      await tabs.evaluate((bar) => {
        const bounds = bar.getBoundingClientRect();
        return Array.from(bar.querySelectorAll('button')).every((button) => {
          const r = button.getBoundingClientRect();
          return r.top >= bounds.top - 1 && r.bottom <= bounds.bottom + 1;
        });
      }),
      'The tabs must retain their full height',
    );
  };
  for (const [width, height] of render
    ? [[1600, 1000]]
    : [
        [1280, 720],
        [1600, 1000],
        [3440, 1440],
        [320, 568],
        [390, 844],
        [568, 320],
        [844, 390],
      ]) {
    await p.setViewportSize({ width, height });
    await showWave(false, 0, '147', '1,200');
    await showWave(false, 6, '368', '540');
    await showWave(false, 5, '319', '600');
    if (render) await p.evaluate(() => window.hudChecks.paint(0.65, false));
    await shot(p, 'briefing-' + (render ? 'gpu-' : '') + width);
    await showWave(true, 5, '1,430', '1,450');
    if (render) await p.evaluate(() => window.hudChecks.paint(0.65, false));
    await shot(p, 'briefing-raid-' + (render ? 'gpu-' : '') + width);
    console.log('Verified troop and Heartstone forecasts at', width, height);
  }
}

async function equipment(p: Page, mobile: boolean) {
  if (!process.argv.includes('--gpu')) throw Error('Use --floor with --gpu');
  if (mobile) await p.setViewportSize({ width: 390, height: 844 });
  const device = mobile ? 'phone' : 'desktop';
  const frames = Number(process.env.FLOOR_FRAMES ?? 60);
  assert.ok(Number.isInteger(frames) && frames > 0);
  const measurements = [];
  for (const count of [0, 300, 420]) {
    const scene = fullFloor(count);
    await show(p, scene);
    const row = await p.evaluate((n) => window.hudChecks.measureFloor(n, 0.5), frames);
    assert.ok(row.fps > 0 && row.submitted === frames);
    assert.equal(row.groups, count ? 72 : 0);
    measurements.push({ count, ...row });
    console.log(device, count, JSON.stringify(row));
    await shot(p, 'floor-' + device + '-' + count);
    await writeFile(out + '/floor-' + device + '.json', JSON.stringify(measurements, null, 2));
  }
}

async function webgpu(p: Page) {
  const frames: unknown[] = [];
  const take = async (name: string) => {
    const stats = await p.evaluate(() => window.hudChecks.paint(0.65, false));
    frames.push({ name, stats });
    await shot(p, name);
    console.log('Captured', name);
  };
  for (const [width, height] of [
    [1280, 720],
    [2560, 1080],
    [3840, 1080],
  ]) {
    await p.setViewportSize({ width, height });
    await p.evaluate((prefs) => window.hudChecks.adjust(prefs), {
      ...defaultHud,
      hudAspect: width === 2560 ? ('21:9' as const) : ('16:9' as const),
    });
    await show(p, width === 3840 ? raid.postmatch : width === 2560 ? raid.combat : raid.prep);
    await take('raid-' + width);
  }
  await p.setViewportSize({ width: 1440, height: 900 });
  await show(p, castle.approach);
  await take('alcove');
  await show(p, castle.conversation);
  await take('conversation');
  await show(p, castle.conversation, 'cursed');
  await p.getByRole('button', { name: 'Weapon', exact: true }).click();
  await take('sealed');
  await show(p, castle.conversation);
  await show(p, castle.revealed, 'cursed');
  await p.locator('.sealResult h3').waitFor();
  await take('forbidden');
  await writeFile(out + '/frames.json', JSON.stringify(frames, null, 2));
}

const server = await createServer({
  root: resolve('tests/hud'),
  configFile: false,
  define: process.argv.includes('--patches') ? patchDefines : undefined,
  publicDir: resolve('apps/client/public'),
  esbuild: { jsx: 'automatic', jsxImportSource: 'preact' },
  cacheDir: resolve('node_modules/.vite-hud'),
  optimizeDeps: {
    include: [
      'preact',
      'preact/hooks',
      'preact/jsx-runtime',
      'preact/jsx-dev-runtime',
      '@preact/signals',
      '@simplewebauthn/browser',
      'lucide-preact',
      '@colyseus/sdk',
      '@msgpack/msgpack',
      '@babylonjs/lite',
      '@gltf-transform/core',
      'meshoptimizer/decoder',
      'meshoptimizer/simplifier',
      'ktx-parse',
      'zod',
    ],
  },
  server: {
    hmr: false,
    watch: null,
    host: '127.0.0.1',
    port: 5395,
    strictPort: true,
    fs: { allow: [resolve('.')] },
  },
});
try {
  await server.listen();
  const options = chromeOptions();
  // Software compositing leaves the 3D canvas out of screenshots.
  if (process.argv.includes('--labels'))
    options.args = options.args?.filter((arg) => arg !== '--disable-gpu-compositing');
  const browser = await chromium.launch(options);
  try {
    const mobile = process.argv.includes('--touch');
    const p = await browser.newPage({
      hasTouch: mobile,
      isMobile: mobile,
      viewport: { width: 1280, height: 720 },
    });
    await configureDebugGraphics(p, true);
    const faults: string[] = [];
    p.on('pageerror', (err) => {
      console.error(err.message);
      faults.push(err.message);
    });
    p.on('console', (message) => {
      if (message.type() === 'error') console.error(message.text().slice(0, 320));
    });
    if (process.argv.includes('--gpu'))
      await p.addInitScript(() => {
        if (typeof GPUQueue === 'undefined') return;
        const submit = GPUQueue.prototype.submit;
        GPUQueue.prototype.submit = function (...args) {
          window.lastQueue = this;
          return submit.apply(this, args);
        };
      });
    if (process.argv.includes('--pickup')) await recordClaims(p);
    await p.goto('http://127.0.0.1:5395/');
    await p.waitForFunction(() => window.hudChecks);
    const checks = Object.entries({
      '--inventory': checkInventory,
      '--codex': checkCodex,
      '--reconnect': checkReconnect,
      '--upgrades': checkDefenseUpgrades,
      '--rooms': checkRoomUpgrades,
      '--rankings': checkRankings,
      '--cores': checkCores,
      '--companions': checkCompanions,
      '--playtime': checkPlaytime,
      '--prestige': checkPrestige,
      '--boons': checkBoons,
      '--journey': checkJourney,
      '--abilities': checkAbilities,
      '--moves': checkTechniques,
      '--levels': checkLevelUps,
      '--powers': checkPowers,
      '--pickup': checkPickup,
      '--pickers': checkPickers,
      '--loot': (controls: HudControls) => checkLoot(controls, out),
    }).filter(([flag]) => process.argv.includes(flag));
    if (checks.length) {
      const controls = await hudControls(p, out, mobile);
      for (const [, check] of checks) await check(controls);
    } else if (process.argv.includes('--patches')) await checkPatchNotes(p, out, mobile);
    else if (process.argv.includes('--labels')) {
      await p.evaluate(() => window.hudChecks.missingPortraits());
      await p.waitForLoadState('networkidle');
      assert.deepEqual(await p.evaluate(() => window.hudChecks.missingPortraits()), []);
      await captureLabels(p, out, mobile);
    } else if (process.argv.includes('--floor')) await equipment(p, mobile);
    else if (process.argv.includes('--economy')) await economyScreens(p, out, process.argv.includes('--gpu'));
    else if (process.argv.includes('--equipment'))
      await checkEquipment(p, raid.prep, out, mobile, process.argv.includes('--gpu'));
    else if (process.argv.includes('--briefing')) await briefing(p, process.argv.includes('--gpu'));
    else if (process.argv.includes('--results'))
      await checkResults(p, raid.postmatch, out, process.argv.includes('--gpu'));
    else if (process.argv.includes('--gpu')) await webgpu(p);
    else if (mobile) await checkTouch(p, raid, castle.approach, out);
    else {
      await preferenceChecks(p);
      await matrix(p);
      await checkResults(p, raid.postmatch, out);
    }
    assert.deepEqual(faults, []);
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
