import assert from 'node:assert/strict';
import { reloadSignedIn } from './browser.chrome';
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
  await button(p, 'Enter camp').waitFor();
  // A guest with no heroes should return to creation, including after a
  // transient failure in the early session lookup during server startup.
  await p.route('**/api/auth/get-session', (route) => route.abort(), { times: 1 });
  await p.evaluate(() => history.replaceState(null, '', '?party=pending'));
  let admissions = 0;
  p.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/admit') admissions++;
  });
  await reloadSignedIn(p, 'create');
  await button(p, 'Account').click();
  await p.getByText('Guest save', { exact: true }).waitFor();
  await button(p, 'Back').click();
  await button(p, 'Join party').waitFor();
  assert.equal(await button(p, 'Enter camp').count(), 0);
  assert.equal(admissions, 0, 'Invitations need explicit confirmation');

  // The account lookup can succeed just before the profile request loses its session.
  await p.route(
    '**/api/session',
    async (route) => {
      await p.context().clearCookies();
      await route.fulfill({ status: 401, json: { code: 'SIGN_IN', message: 'Sign in to continue.' } });
    },
    { times: 1 },
  );
  const [expired] = await Promise.all([p.waitForResponse('**/api/session'), p.goto(base)]);
  assert.equal(expired.status(), 401);
  await play.waitFor();
  assert.equal(await button(p, 'Continue').count(), 0);
  assert.equal(await p.locator('.heroform,.campnav').count(), 0);
  assert.deepEqual(faults, []);
  await p.close();
}
