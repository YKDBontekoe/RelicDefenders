import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import type {} from './preview';

type Report = Parameters<Window['hudChecks']['showResults']>;

/** Exercise the real footer and vote at phone, landscape, tablet and desktop sizes. */
export async function checkResults(p: Page, data: Report[0], out: string) {
  const show = (variant: Report[1]) =>
    p.evaluate(([state, type]) => window.hudChecks.showResults(state, type), [data, variant] as const);
  const action = (name: string) => p.getByRole('button', { name, exact: true });
  const home = action('Return to Headquarters');
  await show('solo');
  assert.equal(await home.count(), 0);
  assert.ok(await action('Play again').isEnabled());
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [844, 390],
    [1024, 768],
    [1280, 720],
    [2560, 1080],
  ]) {
    await p.setViewportSize({ width, height });
    await show(width === 844 ? 'leader' : 'member');
    assert.ok(await home.isEnabled());
    assert.ok(await action('Return to camp').isEnabled());
    assert.ok(await action('World map').isEnabled());
    assert.ok(await action('Vote to replay').isEnabled());
    const visible = await home.evaluate((el) => {
      const { x, y, right, bottom } = el.getBoundingClientRect();
      return (
        x >= 0 &&
        y >= 0 &&
        right <= innerWidth + 1 &&
        bottom <= innerHeight + 1 &&
        el.scrollWidth <= el.clientWidth + 1
      );
    });
    assert.ok(visible, 'Party return button fits at ' + width + '×' + height);
    if (width === 320 || width === 1280)
      await p.screenshot({ path: out + '/report-' + width + '.png', animations: 'disabled' });
    await show('vote');
    assert.ok(await home.isDisabled());
    assert.ok(await action('Accept').isEnabled());
    assert.ok(await action('Decline').isEnabled());
    assert.match(await p.locator('.vote').innerText(), /Return to Headquarters together\?/);
  }
  console.log('Verified solo and party report actions, including the return vote, at six viewport sizes');
  await p.setViewportSize({ width: 1280, height: 720 });
  await p.evaluate((fixture) => window.hudChecks.showBrowser(fixture), data);
  const rows = p.locator('.partyBrowser .playerCard');
  assert.equal(await rows.count(), 4);
  assert.ok(await action('Full').isDisabled());
  assert.ok(await action('Closed').isDisabled());
  await p
    .locator('.partyMain')
    .screenshot({ path: out + '/party-browser-fixture.png', animations: 'disabled' });
  const search = p.getByLabel('Find a party');
  await search.fill('cedar');
  await action('Join').waitFor();
  assert.equal(await rows.count(), 1);
  assert.match(await rows.innerText(), /First Light/);
  await search.fill('');
  await p.getByLabel('Available slots').selectOption('3');
  assert.equal(await rows.count(), 1);
  assert.match(await rows.innerText(), /Lantern Court/);
}
