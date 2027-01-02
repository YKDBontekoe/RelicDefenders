/** Watch the mission opening from loading to control on a computer, then skip it with a key and with a tap. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { Page } from 'playwright-core';
import { firstPatch } from './browser.chrome';
import { controller } from './controller.fixture';
import { button, click, guest, origin, scenario } from './browser.session';

const output = process.env.OUTPUT || '.artifacts/browser';
await mkdir(output, { recursive: true });
const shot = (p: Page, name: string) => p.screenshot({ path: join(output, 'opening-' + name + '.png') });

/** Note every state of the opening as it happens. Polling can miss a short one on a slow adapter. */
async function startMission(p: Page, phone = false) {
  await button(p, 'World map').waitFor();
  await p.locator('.scrim.busy:visible').first().waitFor({ state: 'hidden' });
  await click(p, 'World map');
  await button(p, 'Start mission').waitFor();
  await p.evaluate(() => {
    const seen = new Set<string>();
    new MutationObserver(() => {
      const o = document.querySelector<HTMLElement>('.opening');
      const state = o && ('loading' in o.dataset ? 'loading' : 'leaving' in o.dataset ? 'sweep' : 'title');
      if (state) seen.add(state);
      if (o && document.querySelector('.hud, .scrim.busy')) seen.add('covered');
      document.body.dataset.opening = [...seen].join(' ');
    }).observe(document.body, {
      subtree: true,
      childList: true,
      attributeFilter: ['data-loading', 'data-leaving'],
    });
  });
  if (phone) await button(p, 'Start mission').tap();
  else await click(p, 'Start mission');
  await p.locator('.opening').waitFor();
}
const states = (p: Page) => p.evaluate(() => document.body.dataset.opening);
const ready = (p: Page) => p.locator('.opening:not([data-loading]) h1').waitFor();

async function enter(p: Page, name: string, phone = false) {
  if (phone) {
    await p.goto(origin);
    await button(p, 'Play as guest').tap();
    await button(p, 'Customize').tap();
    await p.locator('.heroform input[maxlength]').fill(name);
    await button(p, 'Class').tap();
    await button(p, 'Enter camp').tap();
    await p.locator('.campnav').waitFor();
    await firstPatch(p);
  } else await guest(p, name);
  await click(p, 'Play');
}

const only = process.env.OPENING_STEP;
await scenario('Opening', async (create, step) => {
  if (!only || only === 'watch') {
    step('watching the whole opening');
    const p = await create();
    await enter(p, 'Wren');
    await startMission(p);
    await p.locator('.opening h1').getByText('Emberfall Keep').waitFor();
    await shot(p, 'loading');
    await ready(p);
    await shot(p, 'title');
    await p.locator('.waveTitle').waitFor();
    assert.equal(await states(p), 'loading title sweep');
    assert.equal(await p.locator('.opening').count(), 0);
    await shot(p, 'control');
    await p.close();
  }
  if (!only || only === 'key') {
    step('skipping with Ready without starting the wave');
    const p = await create();
    await enter(p, 'Rook');
    await startMission(p);
    await ready(p);
    await p.keyboard.press('Enter');
    await p.locator('.ready').getByText('0/1').waitFor();
    assert.equal(await states(p), 'loading title');
    await p.keyboard.press('Enter');
    await p.locator('.waveTitle').getByText(/left/).waitFor();
    await p.close();
  }
  if (!only || only === 'pad') {
    step('skipping with the Ready button of a controller');
    const p = await create();
    const pad = await controller(p);
    await enter(p, 'Lark');
    await startMission(p);
    await ready(p);
    await pad.tap(15);
    await p.locator('.ready').getByText('0/1').waitFor();
    assert.equal(await states(p), 'loading title');
    await p.close();
  }
  if (!only || only === 'tap') {
    step('skipping with a tap on a phone');
    const p = await create({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await enter(p, 'Kestrel', true);
    await startMission(p, true);
    await ready(p);
    await p.locator('.opening').getByText('Tap to skip').waitFor();
    await shot(p, 'phone');
    await p.touchscreen.tap(195, 500);
    await p.locator('.waveTitle').waitFor();
    assert.equal(await states(p), 'loading title');
    await p.locator('.ready').waitFor();
    await shot(p, 'phone-control');
  }
});
