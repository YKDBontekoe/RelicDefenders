import assert from 'node:assert/strict';
import { controller } from './controller.fixture';
import { base, browser, button, createPage, faults, start } from './browser.driver';
import { trailhead } from './browser.trailhead';

const p = await createPage('settler');
const { tap, active, focused } = await controller(p);
const map = p.getByRole('region', { name: 'Local map' });
const preview = p.getByRole('group', { name: 'Construction preview' });
const plan = p.getByRole('group', { name: 'Prepare siege' });

async function travel() {
  console.log('Controller · calling a mount and choosing a local guide in the saddle');
  await tap(15);
  await button(p, 'Dismount').waitFor();
  assert.ok(await active());
  await tap(8);
  await map.waitFor();
  assert.ok(await focused(button(p, 'Close map')), 'focus starts in the map');
  await tap(5);
  const first = map.locator('.scroll button').first();
  assert.ok(await focused(first), 'first bumper step reaches the nearest destination');
  const label = await first.getAttribute('aria-label');
  assert.match(label ?? '', /^Guide to /);
  await tap(0);
  await map.waitFor({ state: 'hidden' });
  await tap(8);
  await map.waitFor();
  await button(p, 'Dismiss guide to ' + label!.slice('Guide to '.length)).waitFor();
  await tap(1);
  await map.waitFor({ state: 'hidden' });
  await tap(15);
  await button(p, 'Mount').waitFor();
}
async function claim() {
  console.log('Controller · cancelling a preview and then founding a castle');
  await tap(12);
  await preview.waitFor();
  assert.equal(await preview.getAttribute('data-placement'), 'valid');
  await tap(1);
  await preview.waitFor({ state: 'hidden' });
  await tap(12);
  await preview.waitFor();
  assert.match(await preview.innerText(), /400 gold/);
  await tap(0);
  await preview.waitFor({ state: 'hidden' });
  await button(p, /Prepare siege/).waitFor();
  console.log('Controller · checking both difficulty controls and backing out without starting');
  await tap(3);
  await plan.waitFor();
  const difficulty = plan.locator('.trailRow strong').first();
  const normal = await difficulty.innerText();
  await tap(5);
  assert.notEqual(await difficulty.innerText(), normal);
  await tap(4);
  assert.equal(await difficulty.innerText(), normal);
  await tap(8);
  await map.locator('.scoutFire').first().waitFor();
  assert.ok(await focused(button(p, 'Close map')));
  await tap(1);
  await plan.waitFor();
  assert.equal(await difficulty.innerText(), normal);
  await tap(1);
  await plan.waitFor({ state: 'hidden' });
  assert.equal(await button(p, 'Siege details').count(), 0);
}
async function wall() {
  console.log('Controller · placing a continuous wall, undoing the second piece and paying for one');
  await tap(12);
  await preview.filter({ hasText: 'Curtain wall' }).waitFor();
  await tap(15);
  await preview.filter({ hasText: 'Continuous' }).waitFor();
  await tap(7);
  await button(p, /Order 1 · 22 gold/).waitFor();
  await tap(7);
  await button(p, /Order 2 · 44 gold/).waitFor();
  await tap(1);
  await button(p, /Order 1 · 22 gold/).waitFor();
  await tap(0);
  await preview.waitFor({ state: 'hidden' });
  await tap(12);
  await preview.filter({ hasText: '298 gold' }).waitFor();
  await tap(1);
  await preview.waitFor({ state: 'hidden' });
  console.log('Controller · returning to keyboard for castle records');
  await p.keyboard.press('t');
  const panel = p.getByRole('complementary', { name: 'Castle management' });
  await panel.waitFor();
  assert.equal(await active(), false);
  assert.match(await panel.locator('header').innerText(), /298/);
  await p.keyboard.press('Escape');
  await panel.waitFor({ state: 'hidden' });
}
try {
  await start(p, base, 'Juniper');
  await trailhead(p);
  await travel();
  await claim();
  await wall();
  assert.deepEqual(faults, []);
  console.log('Open World controller verified.');
} finally {
  await browser.close();
}
