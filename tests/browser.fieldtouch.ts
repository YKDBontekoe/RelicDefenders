import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { Page } from 'playwright-core';
import { button, scenario, origin } from './browser.session';
import { firstPatch } from './browser.chrome';

const output = process.env.OUTPUT ?? '.artifacts/browser';
const phone = { width: 390, height: 844 },
  compact = { width: 320, height: 568 },
  wide = { width: 844, height: 390 },
  short = { width: 568, height: 320 },
  tablet = { width: 1024, height: 768 };
const portrait = { left: 0, right: 0, top: 38, bottom: 22 },
  landscape = { left: 34, right: 34, top: 0, bottom: 16 },
  slate = { left: 0, right: 0, top: 12, bottom: 12 };
type Insets = typeof portrait;
async function targets(p: Page, insets: Insets) {
  return p.evaluate(({ top, left, right, bottom }) => {
    const issues: string[] = [];
    if (window.scrollX || window.scrollY || document.documentElement.scrollWidth > innerWidth + 1)
      issues.push('scroll');
    const legend = document.querySelector<HTMLElement>('.fieldLegend .scroll');
    if (legend && (legend.clientHeight < 43 || legend.scrollWidth > legend.clientWidth + 1))
      issues.push('local map list clipped');
    if (legend) {
      const bounds = legend.getBoundingClientRect();
      for (const row of Array.from(legend.querySelectorAll('button')).slice(0, 2)) {
        const r = row.getBoundingClientRect();
        if (r.top < bounds.top - 1 || r.bottom > bounds.bottom + 1)
          issues.push('fewer than two visible destinations');
        if (!row.getAttribute('aria-description')?.match(/^\d+ m [NSEW]{1,2}$/))
          issues.push('missing direction');
      }
    }
    for (const el of document.querySelectorAll<HTMLElement>(
      '.fieldScene button,.hud button[data-touch],.fieldAtlas button',
    )) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') continue;
      const name = el.getAttribute('aria-label') ?? el.dataset.touch ?? el.innerText;
      const x = r.left + r.width / 2,
        y = r.top + r.height / 2;
      if (legend?.contains(el)) {
        const bounds = legend.getBoundingClientRect();
        // Buttons outside the scrollport become tappable after scrolling.
        if (y < bounds.top || y >= bounds.bottom) continue;
      }
      if (
        el.closest('.fieldTools') &&
        el.closest('.fieldTools')!.scrollWidth > el.closest('.fieldTools')!.clientWidth + 1
      )
        issues.push('tools clipped');
      if (
        r.left < left - 1 ||
        r.right > innerWidth - right + 1 ||
        r.top < top - 1 ||
        r.bottom > innerHeight - bottom + 1
      )
        issues.push('unsafe ' + name);
      if (Math.min(r.width, r.height) < 31.5) issues.push('small ' + name);
      const target = document.elementFromPoint(x, y);
      if (!el.contains(target))
        issues.push(
          name +
            ' covered by ' +
            (target?.closest('button')?.getAttribute('aria-label') ?? target?.className),
        );
    }
    return issues;
  }, insets);
}
await scenario('Open world touch', async (create, step) => {
  const p = await create({ viewport: phone, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const cdp = await p.context().newCDPSession(p);
  const notes: string[] = [];
  let insets = portrait;
  async function resize(size: typeof phone, safe: Insets) {
    insets = safe;
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets });
    await p.setViewportSize(size);
    await p.waitForFunction(({ width, height }) => innerWidth === width && innerHeight === height, size);
    await p.waitForTimeout(360);
  }
  const tap = (name: string | RegExp) => button(p, name).tap();
  async function shot(name: string) {
    await p.screenshot({ path: join(output, 'field-touch-' + name + '.png'), scale: 'css' });
  }
  async function inspect(name: string) {
    await p.waitForTimeout(380);
    const issues = await targets(p, insets);
    if (issues.length) {
      console.log(name, issues);
      notes.push(...issues.map((q) => name + ' ' + q));
    }
    await shot(name);
  }
  async function sizes(key: string) {
    await inspect(key + '-phone');
    await resize(compact, portrait);
    await inspect(key + '-compact');
    await resize(short, landscape);
    await inspect(key + '-short');
    await resize(wide, landscape);
    await inspect(key + '-wide');
    await resize(tablet, slate);
    await inspect(key + '-tablet');
    await resize(phone, portrait);
  }
  await mkdir(output, { recursive: true });
  try {
    step('entering through the standard resident conversation');
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets });
    await p.goto(origin);
    await tap('Play as guest');
    await p.locator('.classes').waitFor();
    await tap('Engineer');
    await tap('Customize');
    await p.locator('.heroform input[maxlength]').fill('Orchid');
    await tap('Class');
    await tap('Enter camp');
    await p.locator('.campnav').waitFor();
    await firstPatch(p, () => tap('Close'));
    await tap('Headquarters');
    await tap('Residents & rooms');
    await p.locator('.roomsList .listrow').filter({ hasText: 'Rowan' }).tap();
    await tap('Visit Rowan');
    await p.locator('[data-touch="use"]:visible').first().tap();
    const talk = p.getByRole('dialog', { name: 'Rowan' });
    await talk.waitFor();
    assert.equal(await talk.locator('.answers button').count(), 4);
    await shot('rowan');
    await tap('Enter Open World');
    await p.locator('.fieldScene[data-touch="touch"]').waitFor();
    step('mounting, riding and finding the core preview');
    await sizes('field');
    await tap('Mount');
    await p.locator('.fieldScene[data-mount="0"]').waitFor();
    await inspect('mounted');
    step('choosing and dismissing a local route in the saddle');
    await tap('Tactical map');
    await p.getByRole('region', { name: 'Local map' }).waitFor();
    await sizes('chart');
    await tap('Guide to Buried coffer');
    await p.locator('.fieldScene[data-mount="0"]').waitFor();
    await tap('Tactical map');
    await tap('Dismiss guide to Buried coffer');
    await p.locator('.fieldScene[data-mount="0"]').waitFor();
    await tap('Dismount');
    await p.locator('.fieldScene:not([data-mount])').waitFor();
    await tap('Found castle');
    await p.locator('.fieldPlacement[data-placement="valid"]').waitFor();
    await sizes('claim');
    await tap(/Place core/);
    await button(p, /Prepare siege/).waitFor();
    await sizes('core');
    step('choosing a hero defense and placing it on the flank');
    await tap('Build');
    await tap('Next building group');
    await p.locator('.fieldPlacement').filter({ hasText: 'Bolt turret' }).waitFor();
    await sizes('defense');
    await tap('Placement tools');
    await sizes('tools');
    await tap('Placement tools');
    await tap('Add');
    await tap(/Order 1/);
    await p.locator('.fieldScene[data-pieces="1"]').waitFor();
    step('reviewing the risk, then backing away with no siege started');
    await tap(/Prepare siege/);
    await button(p, 'Cancel siege').waitFor();
    await sizes('horn');
    await tap('Scout approaches');
    await p.locator('.fieldAtlas .scoutFire').first().waitFor();
    await sizes('scout');
    await tap('Close map');
    await button(p, 'Cancel siege').waitFor();
    await tap('Cancel siege');
    await button(p, /Prepare siege/).waitFor();
    assert.equal(await p.getByRole('region', { name: 'Siege' }).count(), 0);
    assert.deepEqual(notes, []);
  } catch (error) {
    await shot('failure').catch(() => {});
    throw error;
  }
});
