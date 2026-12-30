import assert from 'node:assert/strict';
import { base, button, createPage, faults } from './browser.driver';

/** The title must survive losing the menu and connection downloads, then recover on retry. */
export async function deferredLoading() {
  const p = await createPage('startup');
  const deferred = /\/assets\/(screens|transport)-[^/]+\.js$/;
  let blocked = 0;
  await p.route(deferred, (route) => {
    blocked++;
    return route.abort();
  });
  await p.goto(base);
  const play = button(p, 'Play as guest');
  await play.waitFor();
  await button(p, 'Settings').click();
  await p.getByRole('heading', { name: 'Screen interrupted' }).waitFor();
  assert.ok(blocked >= 2, 'The menus and connection must download separately from startup.');
  await p.unroute(deferred);
  await button(p, 'Try again').click();
  await p.locator('header h2').getByText('Settings', { exact: true }).waitFor();
  await button(p, 'Back').click();
  await play.click();
  await p.locator('.heroform').waitFor();
  assert.deepEqual(faults, []);
  await p.close();
}
