import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { fixture } from '../progress.fixture';
import { localNotes } from '../../scripts/patchNotes';
import type {} from './preview';

const build = 'd'.repeat(40);
const notes = localNotes();
const version = '0.1.0+1234';
export const patchDefines = {
  __BUILD__: JSON.stringify(build),
  __GAME_VERSION__: JSON.stringify(version),
  __PATCH_NOTES__: JSON.stringify([
    { sequence: 1234, items: notes },
    { sequence: 1231, items: ['Earlier change in a previous update.'] },
    { sequence: 1229, items: ['Already seen by returning players.'] },
  ]),
};

export async function checkPatchNotes(page: Page, out: string, mobile: boolean) {
  const { p: owner, ctx } = fixture();
  const width = mobile ? 320 : 1280;
  await page.setViewportSize({ width, height: mobile ? 568 : 720 });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const dialog = page.getByRole('dialog', { name: 'Patch notes' });
  const link = button('Patch notes · v' + version);
  const close = () => button('Close').click();
  const show = (panel: 'login' | 'camp' | 'settings' | 'rejoin') =>
    page.evaluate(([panel, player]) => window.hudChecks.showUpdate(panel, player), [panel, owner] as const);
  const shot = (name: string) =>
    page.screenshot({ path: out + '/patch-' + name + '-' + width + '.png', animations: 'disabled' });
  let calls = 0;
  const seen = new Map<string, number>();
  await page.route('**/api/patch-notes', async (route) => {
    const body = route.request().postDataJSON();
    assert.equal(route.request().method(), 'POST');
    assert.deepEqual(body, { player: owner.id, build });
    ++calls;
    const previous = seen.get(body.player) ?? 0;
    seen.set(body.player, 1234);
    await route.fulfill({ json: { seen: previous } });
  });
  await show('login');
  await shot('title');
  assert.match(await link.innerText(), /v0\.1\.0\+1234/);
  await link.click();
  await dialog.waitFor();
  assert.equal(await dialog.locator('section').count(), 3);
  assert.match((await button('Copy version').getAttribute('title'))!, /v0\.1\.0\+1234 · ddddddd/);
  await close();
  await show('rejoin');
  await page.getByRole('button', { name: /Rejoin / }).waitFor();
  assert.equal(calls, 0);
  await show('camp');
  await dialog.waitFor();
  assert.equal(calls, 1);
  assert.equal(await dialog.locator('li').count(), notes.length);
  assert.equal(await dialog.locator('section').count(), 1);
  await shot('new');
  const inside = () =>
    dialog.evaluate((box) => {
      const close = box.querySelector('[data-pad-dismiss]')!.getBoundingClientRect();
      const text = box.querySelector('.patchBody')!;
      const title = box.querySelector('h2')!.getBoundingClientRect();
      return (
        title.top >= 0 &&
        close.bottom <= innerHeight &&
        text.scrollWidth <= text.clientWidth + 1 &&
        box.scrollWidth <= box.clientWidth + 1 &&
        text.clientHeight > 40
      );
    });
  assert.ok(await inside());
  if (mobile) {
    await page.setViewportSize({ width: 568, height: 320 });
    await shot('landscape');
    assert.ok(await inside());
    await page.setViewportSize({ width: 320, height: 568 });
  }
  await close();
  await show('settings');
  await link.click();
  await dialog.waitFor();
  assert.equal(await dialog.locator('section').count(), 3);
  await close();
  await show('camp');
  assert.equal(calls, 1);
  assert.equal(await dialog.count(), 0);
  await page.reload();
  await page.waitForFunction(() => window.hudChecks);
  const response = page.waitForResponse('**/api/patch-notes');
  await show('camp');
  await response;
  assert.equal(calls, 2);
  assert.equal(await dialog.count(), 0);
  owner.id = ctx.uuid();
  seen.set(owner.id, 1230);
  await show('camp');
  await dialog.waitFor();
  assert.equal(await dialog.locator('section').count(), 2);
  assert.match(await dialog.innerText(), /Earlier change/);
  assert.doesNotMatch(await dialog.innerText(), /Already seen/);
  await close();
  console.log('Verified title, settings, first visit, rejoin, reload and account switches at', width);
}
