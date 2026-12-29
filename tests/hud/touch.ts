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

/** Tap the actual card actions with a private pile while all other controls are live. */
export async function checkTouch(p: Page, raid: Record<'prep' | 'combat' | 'postmatch', Scene>, out: string) {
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
    if (height <= 440) {
      await p.evaluate((scene) => window.hudChecks.show('settings', scene), raid.prep);
      await p.getByRole('navigation', { name: 'Panels' }).getByRole('button', { name: 'Graphics' }).tap();
      const last = p.getByLabel('Bloom', { exact: true });
      await last.evaluate((control) => control.scrollIntoView({ block: 'center' }));
      const panel = p.locator('.graphicsPrefs');
      assert.ok(
        await panel.evaluate((n) => n.scrollHeight <= n.clientHeight + 1),
        'Only the list should scroll',
      );
      const reset = await p.getByRole('button', { name: 'Reset all' }).boundingBox();
      const bounds = await panel.boundingBox();
      assert.ok(reset && bounds && reset.y >= bounds.y && reset.y + reset.height <= bounds.y + bounds.height);
      await p.screenshot({ path: out + '/graphics-' + width + '.png', animations: 'disabled' });
    }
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
