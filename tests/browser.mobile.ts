import { firstPatch } from './browser.chrome';
/** Native Chrome touch events and layout emulation. This exercises the real
 * WebGPU client and server, but cannot characterize a phone's GPU or thermals. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { Locator, Page } from 'playwright-core';
import { button, origin, scenario } from './browser.session';
import { compactCamp, touchRealms } from './browser.realms';

const output = process.env.OUTPUT || '.artifacts/browser';
const upright = { width: 390, height: 844 },
  wide = { width: 844, height: 390 };
type Insets = { left: number; right: number; top: number; bottom: number };
const landscape = { left: 34, right: 34, top: 0, bottom: 16 };
const portrait = { left: 0, right: 0, top: 38, bottom: 22 };
const tablet = { left: 0, right: 0, top: 12, bottom: 12 };
const control = (p: Page, action: string) => p.locator('[data-touch="' + action + '"]:visible').first();
async function center(locator: Locator, id: number) {
  const box = await locator.boundingBox();
  assert.ok(box);
  return { id, x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

// Observe the position and heading of the hero arrow in its final minimap
// transform. No synthetic gameplay inputs, access to the store or test API.
async function arrow(p: Page) {
  return p.evaluateHandle(() => {
    const c = document.querySelector<HTMLCanvasElement>('#floating')!.getContext('2d')!;
    const translate = c.translate.bind(c),
      rotate = c.rotate.bind(c),
      text = c.fillText.bind(c);
    let x = 0,
      y = 0,
      yaw = 0;
    const pose = { x, y, yaw, frames: 0 };
    c.translate = (u, v) => {
      x = u;
      y = v;
      translate(u, v);
    };
    c.rotate = (angle) => {
      yaw = angle;
      rotate(angle);
    };
    c.fillText = (...args) => {
      if (args[0] === 'N') Object.assign(pose, { x, y, yaw, frames: pose.frames + 1 });
      text(...args);
    };
    return pose;
  });
}

async function usable(p: Page, margins: Insets) {
  await control(p, 'move').waitFor();
  const issues = await p.evaluate(({ top, left, right, bottom }) => {
    const report: string[] = [];
    const canvas = document.querySelector<HTMLCanvasElement>('#world')!;
    const width = innerWidth,
      height = innerHeight;
    if (document.documentElement.scrollWidth > width + 1 || window.scrollX || window.scrollY)
      report.push('scroll');
    if (Math.abs(canvas.clientWidth - width) > 1 || Math.abs(canvas.clientHeight - height) > 1)
      report.push('canvas');
    if (canvas.width * canvas.height > 2103000) report.push('pixel budget');
    for (const element of document.querySelectorAll<HTMLElement>(
      '.hud [data-touch],.hud .tray .slot,.hud .ready,.hud .roomLink',
    )) {
      const r = element.getBoundingClientRect();
      if (!r.width || !r.height || getComputedStyle(element).visibility === 'hidden') continue;
      const name = element.dataset.touch ?? element.getAttribute('aria-label') ?? element.className;
      if (name === 'map' && element.classList.contains('touchRadar')) {
        const diameter = Math.max(64, Math.min(128, Math.min(width, height) * 0.182));
        const label = element.querySelector('span')!.getBoundingClientRect();
        // North can point straight down. Reserve the rim and the full badge.
        if (label.top < top + 16 + diameter + 13) report.push('compass under map label');
        if (label.bottom > r.bottom + 1) report.push('map label outside button');
      }
      if (
        r.left < left - 1 ||
        r.right > width - right + 1 ||
        r.top < top - 1 ||
        r.bottom > height - bottom + 1
      )
        report.push('inset ' + name);
      const target = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!target || !element.contains(target)) report.push('covered ' + name);
      if (Math.min(r.width, r.height) < 31.5) report.push('small ' + name);
    }
    return report;
  }, margins);
  if (issues.length) console.log('Touch layout issues', issues);
  assert.deepEqual(issues, []);
}

await scenario('Mobile', async (create, step) => {
  await mkdir(output, { recursive: true });
  const p = await create({ viewport: upright, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const cdp = await p.context().newCDPSession(p);
  const rotate = async (size: typeof wide, insets: Insets) => {
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets });
    await p.setViewportSize(size);
    await p.waitForFunction(({ width, height }) => innerWidth === width && innerHeight === height, size);
    await p.waitForTimeout(330);
  };
  const touchTarget = async (target: Locator, name: string) => {
    try {
      await target.tap({ timeout: 6100 });
    } catch (error) {
      console.log('Unreachable touch target', name);
      await shot('target');
      throw error;
    }
  };
  const action = (name: string) => touchTarget(control(p, name), name);
  const tap = (name: string) => touchTarget(button(p, name), name);
  const shot = async (label: string) => {
    await p.waitForTimeout(220);
    await p.screenshot({ path: join(output, 'mobile-' + label + '.jpg'), quality: 92, scale: 'css' });
  };
  // Verify the first available controls and the next painted view. Loading
  // must not return and intercept a gesture after the controls became usable.
  async function arrival(label: string, margins: Insets) {
    await control(p, 'move').waitFor();
    await p.locator('.scrim.busy:visible').first().waitFor({ state: 'hidden' });
    await usable(p, margins);
    await shot(label);
    await usable(p, margins);
  }
  const pointers = (
    type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel',
    ...touchPoints: { x: number; y: number; id: number }[]
  ) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });

  step('opening a portrait guest game, choosing a hero and customizing the name');
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: portrait });
  await p.goto(origin);
  await button(p, 'Play as guest').waitFor();
  assert.ok(await p.locator('html[data-touch-ui]').count());
  await shot('title');
  await touchRealms(p, cdp);
  await tap('Play as guest');
  await p.locator('.classes').waitFor();
  await shot('classes');
  await tap('Engineer');
  await tap('Portrait');
  await tap('Full body');
  await tap('Customize');
  await p.locator('.heroform input[maxlength]').fill('Kestrel');
  await tap('Class');
  await tap('Enter camp');
  await p.locator('.campnav').waitFor();
  await firstPatch(p, () => tap('Close'));
  await shot('camp');
  await compactCamp(p);
  step('replaying a tier-five defense in the portrait Codex');
  await tap('Codex');
  await p.getByRole('group', { name: 'Codex category' }).getByRole('button', { name: 'Defenses · ' }).click();
  await p.getByLabel('Search names, sources or maps').fill('Bolt turret');
  await touchTarget(p.locator('.journal .buildItem').first(), 'Bolt turret');
  if (await button(p, 'Preview model').isVisible()) await tap('Preview model');
  const models = p.getByLabel('Model variant');
  assert.equal(await models.locator('option').count(), 14);
  await models.selectOption({ label: 'V · Multishot · Lightning' });
  await tap('Replay activation');
  await shot('replay');
  await tap('Back');
  await tap('Inventory');
  await p.locator('.gearRack').waitFor({ state: 'attached' });
  await tap('Back');
  step('checking the portrait controls after Headquarters finishes loading');
  await tap('Play');
  await arrival('plaza', portrait);

  step('checking notches, both orientations, quick actions and touch cancellation');
  await rotate(wide, landscape);
  await shot('headquarters');
  await usable(p, landscape);
  await action('wheel');
  await p.locator('.wheel').waitFor();
  assert.equal(await p.locator('.wheelAction').count(), 8);
  await p.locator('.wheel').getByRole('button', { name: 'Cancel' }).tap();
  const stick = await center(control(p, 'move'), 1);
  await pointers('touchStart', stick);
  await pointers('touchMove', { ...stick, y: stick.y - 42 });
  await p.locator('[data-touch="move"][data-sprint]').waitFor();
  const throne = button(p, 'Plan an indoor siege');
  await throne.waitFor();
  await rotate({ width: 1024, height: 768 }, tablet);
  await pointers('touchCancel');
  assert.equal(await p.locator('[data-held],[data-sprint]').count(), 0);
  await usable(p, tablet);
  await shot('tablet');

  step('opening Indoor siege at the throne without tapping through to Start mission');
  const flush = { top: 0, bottom: 0, left: 0, right: 0 };
  await rotate({ width: 320, height: 568 }, flush);
  await usable(p, flush);
  await touchTarget(throne, 'Plan an indoor siege');
  const throneRoom = p.getByLabel('Indoor map');
  await throneRoom.waitFor();
  assert.equal(await throneRoom.inputValue(), '0');
  await throneRoom.selectOption('2');
  await button(p, 'Start mission').waitFor();
  await tap('Choose activity');
  await tap('Campaign');
  await tap('Back');
  await throne.waitFor();
  await rotate({ width: 1024, height: 768 }, tablet);
  await action('pause');
  await tap('Return to camp');
  await p.locator('.campnav').waitFor();
  await rotate(wide, landscape);

  step('choosing a mission and placing a tower on the tactical map');
  await tap('Play');
  await button(p, 'World map').waitFor();
  await p.locator('.scrim.busy:visible').first().waitFor({ state: 'hidden' });
  await tap('World map');
  await shot('world');
  await tap('Scout map');
  const gate = p.getByLabel('Trace gate');
  await gate.selectOption('1');
  await shot('scout');
  await rotate(upright, portrait);
  await shot('scout-portrait');
  assert.equal(await gate.inputValue(), '1');
  await touchTarget(p.locator('.worldPins button').first(), 'Scout first gate');
  assert.equal(await gate.inputValue(), '0');
  await tap('Previous map');
  for (const [view, safe] of [
    [upright, portrait],
    [{ width: 320, height: 568 }, flush],
    [{ width: 568, height: 320 }, flush],
    [wide, landscape],
  ] as const) {
    await rotate(view, safe);
    await shot('nexus-' + view.width);
    const issue = await p.evaluate(({ top, left, right, bottom }) => {
      const bad: string[] = [];
      for (const node of document.querySelectorAll<HTMLElement>(
        '.worldPins button,.mapControls button,.scoutLine select,.details .level select,.details .cta',
      )) {
        const r = node.getBoundingClientRect();
        const label = node.getAttribute('aria-label') || node.innerText;
        if (
          !r.width ||
          r.top < top - 1 ||
          r.bottom > innerHeight - bottom + 1 ||
          r.left < left - 1 ||
          r.right > innerWidth - right + 1
        )
          bad.push(label + ' outside');
        if (!node.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))
          bad.push(label + ' covered');
      }
      return bad;
    }, safe);
    assert.deepEqual(issue, [], 'Scout at ' + view.width + 'px: ' + issue.join(', '));
    assert.equal(await p.locator('.worldPins button').count(), 10);
    await touchTarget(p.locator('.worldPins button').last(), 'Tenth gate');
    assert.equal(await gate.inputValue(), '9');
    await gate.selectOption('-1');
  }
  await tap('Next map');
  await tap('All regions');
  await tap('Choose activity');
  await tap('Indoor siege');
  const rooms = p.getByLabel('Indoor map');
  await rotate({ width: 320, height: 568 }, flush);
  await rooms.selectOption('3');
  await touchTarget(p.locator('.worldPins button').last(), 'Indoor fourth gate');
  assert.equal(await gate.inputValue(), '3');
  await shot('crypt-portrait');
  await rotate({ width: 568, height: 320 }, flush);
  await tap('Preview console 1');
  assert.equal(await button(p, 'Preview console 1').getAttribute('aria-pressed'), 'true');
  await shot('crypt-landscape');
  await tap('Next map');
  assert.equal(await rooms.inputValue(), '0');
  await rotate(wide, landscape);
  await tap('Choose activity');
  await tap('Campaign');
  await tap('Start mission');
  await p.locator('.ready').waitFor();
  await arrival('prepare', landscape);
  await action('map');
  await action('remote');
  const tray = p.locator('.buildTray');
  await tray.getByRole('button', { name: 'Mortar' }).tap();
  await p
    .locator('.buildInfo')
    .getByText(/3\.8–21 m/)
    .waitFor();
  await shot('mortar');
  await tray.getByRole('button', { name: 'Bolt turret' }).tap();
  await action('rotate');
  await action('snap');
  async function pointAtOpenGround(previous?: number[]) {
    for (const [x, y] of [
      [0.14, 0.1],
      [-0.17, 0.09],
      [0.13, -0.1],
      [0.2, -0.12],
      [-0.22, -0.13],
      [0.08, 0.12],
      [0.14, 0.16],
      [0.18, 0.12],
    ]) {
      const px = wide.width / 2 + x * wide.height,
        py = wide.height * (0.5 + y);
      if (previous && Math.hypot(previous[0] - px, previous[1] - py) < wide.height * 0.1) continue;
      if (!(await p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id === 'world', [px, py])))
        continue;
      await p.touchscreen.tap(px, py);
      await p.waitForTimeout(120);
      if (await p.getByText('Valid placement', { exact: true }).isVisible()) return [px, py];
    }
    assert.fail(previous ? 'No different legal relocation from touch' : 'No legal map placement from touch');
  }
  const chosen = await pointAtOpenGround();
  await shot('build');
  await action('place');
  await p.locator('.towerActions h3').filter({ hasText: '1/5' }).waitFor();
  await shot('tower');
  step('specializing a turret and checking its actual tier and range during relocation');
  const tower = p.locator('.towerActions');
  for (const [tier, choice] of [
    [2, ''],
    [3, 'Multishot'],
    [4, ''],
    [5, 'Lightning'],
  ] as const) {
    await tower.getByRole('button', { name: /Upgrade/ }).tap();
    if (choice)
      await p
        .locator('.modal')
        .getByRole('button', { name: new RegExp(choice) })
        .tap();
    await tower
      .locator('h3')
      .filter({ hasText: tier + '/5' })
      .waitFor();
  }
  await tower.getByText(/18\.3 m/).waitFor();
  await tower.getByRole('button', { name: /Move/ }).tap();
  const placement = p.locator('.buildInfo');
  await placement
    .locator('h3')
    .filter({ hasText: /Move T5 Bolt turret/ })
    .waitFor();
  assert.match(await placement.innerText(), /18\.3 m/);
  await action('rotate');
  await pointAtOpenGround(chosen);
  await shot('relocate');
  await action('place');
  await tower.locator('h3').filter({ hasText: '5/5' }).waitFor();
  await tower.getByText(/18\.3 m/).waitFor();
  await action('cancel');
  await action('back');
  await p.locator('.ready').tap();
  await p.locator('.waveTitle').getByText(/left/).waitFor();
  await shot('combat');
  await usable(p, landscape);

  step('moving, firing and turning simultaneously before cancelling the gesture');
  const pose = await arrow(p);
  const current = () => pose.evaluate((v) => ({ ...v }));
  await p.waitForTimeout(190);
  const start = await current();
  const move = await center(control(p, 'move'), 1);
  const fire = await center(control(p, 'fire'), 2);
  await pointers('touchStart', move, fire);
  await pointers('touchMove', { ...move, y: move.y - 42 }, { ...fire, x: fire.x - 34, y: fire.y - 10 });
  await p.waitForFunction(() => Number(document.querySelector('.gun>b')?.textContent) < 36);
  await p.waitForTimeout(490);
  await shot('multitouch');
  const end = await current();
  await pointers('touchCancel');
  assert.ok(end.frames > start.frames && Math.hypot(end.x - start.x, end.y - start.y) > 0.8);
  assert.ok(Math.abs(end.yaw - start.yaw) > 0.04);
  await p.waitForTimeout(320);
  assert.equal(await p.locator('[data-held],[data-sprint]').count(), 0);
  const released = await current();
  const count = await p.locator('.gun>b').textContent();
  await p.waitForTimeout(240);
  const stable = await current();
  assert.ok(Math.hypot(stable.x - released.x, stable.y - released.y) < 0.1);
  assert.equal(await p.locator('.gun>b').textContent(), count);
  await action('reload');
  await p.waitForFunction(() => document.querySelector('.gun>b')?.textContent === '36');
  step('casting with a second thumb while continuing to move');
  const ability = p.locator('.tray .slot').first();
  const slot = await center(ability, 4);
  const rest = await center(control(p, 'move'), 3);
  const forward = { ...rest, y: rest.y - 29 };
  await pointers('touchStart', rest);
  await pointers('touchMove', forward);
  await pointers('touchStart', forward, slot);
  await p.waitForTimeout(62);
  await pointers('touchEnd', slot);
  await ability.locator('.cooling').waitFor({ timeout: 2600 });
  assert.equal(await p.locator('[data-touch="move"][data-held]').count(), 1);
  await pointers('touchEnd');
  await p.locator('[data-held]').waitFor({ state: 'detached' });
  step('returning to camp and switching between mouse and touch input');
  await action('pause');
  await tap('Return to camp');
  await tap('Leave party');
  await p.locator('.campnav').waitFor();
  await rotate({ width: 1280, height: 720 }, { top: 0, left: 0, right: 0, bottom: 0 });
  await button(p, 'Settings').click();
  await p.locator('html:not([data-touch-ui])').waitFor();
  await tap('Back');
  await p.locator('html[data-touch-ui]').waitFor();
  await p.locator('.campnav').waitFor();
});
