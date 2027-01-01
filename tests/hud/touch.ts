import assert from 'node:assert/strict';
import { bagSpace } from '../../packages/progression';
import type { Page } from 'playwright-core';
import type {} from './preview';

type Scene = Parameters<Window['hudChecks']['show']>[1];

function checkButtons() {
  const issues: string[] = [];
  for (const node of document.querySelectorAll<HTMLElement>(
    '.hud [data-touch],.hud .tray .slot,.hud .ready',
  )) {
    const box = node.getBoundingClientRect();
    if (!box.width || !box.height || getComputedStyle(node).visibility === 'hidden') continue;
    const name = node.dataset.touch ?? node.className;
    if (box.left < 0 || box.top < 0 || box.bottom > innerHeight + 1 || box.right > innerWidth + 1)
      issues.push(name + ' outside');
    const target = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    if (!node.contains(target)) issues.push(name + ' behind ' + target?.className);
    if (Math.min(box.width, box.height) < 31.5) issues.push(name + ' small');
  }
  const loot = document.querySelector('.pickup')!.getBoundingClientRect();
  for (const node of document.querySelectorAll<HTMLElement>(
    '.statusTop, .notices > div, .touchCombat button, .touchTravel button, .weaponHud, .touchRadar',
  )) {
    const b = node.getBoundingClientRect();
    const w = Math.min(loot.right, b.right) - Math.max(loot.left, b.left);
    const h = Math.min(loot.bottom, b.bottom) - Math.max(loot.top, b.top);
    if (w > 1 && h > 1)
      issues.push('loot overlaps ' + node.className + ' by ' + Math.round(w) + '×' + Math.round(h));
  }
  return issues;
}

/** Follow the Headquarters shortcuts with the active safe area and touch layout. */
async function checkHeadquarters(p: Page, castle: Scene) {
  const tap = (name: string) => p.getByRole('button', { name, exact: true }).tap({ timeout: 6100 });
  await p.evaluate(async (scene) => {
    await window.hudChecks.showRooms(scene);
    await window.hudChecks.show('play', scene);
  }, castle);
  await p.locator('[data-touch="pause"]:visible').tap();
  await tap('World map');
  await p.getByRole('button', { name: 'Start mission', exact: true }).waitFor();
  await tap('Back');
  await p.route('**/api/session', (r) => r.fulfill({ json: { profile: castle.owner } }), { times: 1 });
  await tap('Return to camp');
  await p.locator('.campnav').waitFor();
  assert.equal(await p.getByRole('button', { name: 'Headquarters', exact: true }).count(), 0);
  assert.equal(await p.getByRole('button', { name: 'Play', exact: true }).count(), 1);
}

/** Tap the actual card actions with a private pile while all other controls are live. */
export async function checkTouch(
  p: Page,
  raid: Record<'prep' | 'combat' | 'postmatch', Scene>,
  castle: Scene,
  out: string,
) {
  const cdp = await p.context().newCDPSession(p);
  const errors: string[] = [];
  const full = structuredClone(raid.postmatch);
  const { owner } = full;
  const room = bagSpace(owner);
  for (let i = 0; i < room; i++) owner.items.push({ ...owner.items[0], id: 'filler-' + i, location: 'bag' });
  const button = (action: string) => p.locator('[data-touch="' + action + '"]:visible').first();
  for (const [width, height, top, right, bottom] of [
    [320, 568, 0, 0, 0],
    [568, 320, 0, 0, 0],
    [390, 844, 38, 0, 22],
    [844, 390, 0, 34, 16],
    [768, 1024, 12, 0, 12],
    [1024, 768, 12, 0, 12],
  ]) {
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: right, right, top, bottom } });
    await p.setViewportSize({ width, height });
    await p.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [width, height]);
    await checkHeadquarters(p, castle);
    await p.evaluate((scene) => window.hudChecks.show('settings', scene), raid.prep);
    await checkTouchSettings(p, out, width);
    for (const phase of ['prep', 'combat', 'postmatch'] as const) {
      const label = 'touch-' + phase + '-' + width;
      await p.evaluate(
        (scene) => window.hudChecks.show('play', scene),
        phase === 'postmatch' ? full : raid[phase],
      );
      if (phase === 'postmatch') assert.match(await p.locator('.bagNotice').innerText(), /Overflow/);
      const failed = await p.evaluate(checkButtons);
      for (const id of ['inspect', 'cycleLoot', 'use'])
        if (!(await button(id).isVisible())) failed.push('hidden ' + id);
      if (failed.length) errors.push(label + ' ' + failed.join(', '));
      if (phase === 'prep' || width === 320 || failed.length)
        await p.screenshot({ path: out + '/' + label + '.png', animations: 'disabled' });
      if (failed.length || phase !== 'prep') continue;
      const title = p.locator('.pickup h3');
      const first = await title.innerText();
      await button('cycleLoot').tap();
      assert.notEqual(await title.innerText(), first);
      await button('inspect').tap();
      await p.locator('.pickup.expanded .lootStats').waitFor();
      await p.screenshot({ path: out + '/inspect-' + width + '.png', animations: 'disabled' });
      await button('inspect').tap();
      assert.equal(await p.locator('.pickup.expanded').count(), 0);
    }
  }
  console.log('Touch layouts with issues', errors.length);
  for (const problem of errors) console.log(problem);
  assert.equal(errors.length, 0);
}

async function checkTouchSettings(p: Page, out: string, width: number) {
  const nav = p.getByRole('navigation', { name: 'Settings categories' });
  const panel = p.locator('.settingsContent');
  await p.getByLabel('Render resolution').waitFor();
  for (const name of [
    'Interface',
    'Audio',
    'Keyboard & mouse',
    'Controller',
    'Camera & controls',
    'Graphics',
  ]) {
    const category = nav.getByRole('button', { name, exact: true });
    await category.tap();
    await panel.getByRole('heading', { name, exact: true }).waitFor();
    assert.equal(await category.getAttribute('aria-pressed'), 'true');
    assert.ok(
      await p.evaluate(() =>
        [...document.querySelectorAll('header,.settingsBook,.options,.settingsNav nav')].every(
          (n) => n.scrollWidth <= n.clientWidth + 1,
        ),
      ),
      name + ' fits at ' + width,
    );
  }
  const last = p.getByLabel('Bloom', { exact: true });
  await last.evaluate((control) => control.scrollIntoView({ block: 'center' }));
  assert.ok(await panel.evaluate((n) => n.scrollHeight <= n.clientHeight + 1), 'Only the list should scroll');
  const reset = await p.getByRole('button', { name: 'Reset all' }).boundingBox();
  const bounds = await panel.boundingBox();
  assert.ok(reset && bounds && reset.y >= bounds.y && reset.y + reset.height <= bounds.y + bounds.height);
  await p.screenshot({ path: out + '/graphics-' + width + '.png', animations: 'disabled' });
}
