import assert from 'node:assert/strict';
import type { PlaytimeReport } from '../../packages/progression';
import { raidHud } from './fixture';
import type { HudControls } from './controls';
import type {} from './preview';

/** Exercise the real screen against a stubbed route. The database suite covers the totals. */
export async function checkPlaytime({ page, width, mobile, button, press, shot }: HudControls) {
  page.setDefaultTimeout(9000);
  let failing = false;
  let fresh = false;
  const today = 20817;
  await page.route('**/api/playtime', async (route) => {
    if (failing) return route.fulfill({ status: 503, json: { message: 'Unavailable' } });
    const days = [0, 1200, 5400, 0, 300, 7200, 9100, 0, 0, 4000, 2500, 6100, 8000, 3660];
    const none = { missions: 0, headquarters: 0, days: days.map(() => 0) };
    const reply: PlaytimeReport = {
      today,
      mine: fresh ? none : { missions: 151_260, headquarters: 9000, days },
      everyone: {
        missions: 9_400_000,
        headquarters: 1_210_000,
        days: days.map((n) => n * 21 + 9000),
        players: 1284,
      },
    };
    return route.fulfill({ json: reply });
  });
  const pane = async (name: string) => {
    if (mobile) await press(button(name));
  };
  const visible = (text: string) => page.getByText(text, { exact: true }).filter({ visible: true }).waitFor();
  const fits = async () =>
    assert.ok(
      await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            '.playtimeScreen .panel, .playtimeScreen .panel :is(button, dd, strong), header .icon, header .btn',
          ),
        ]
          .filter((node) => node.getClientRects().length)
          .every((node) => {
            const r = node.getBoundingClientRect();
            return r.left >= 0 && r.right <= innerWidth + 1 && node.scrollWidth <= node.clientWidth + 1;
          }),
      ),
      'Playtime fits the screen',
    );
  const scene = raidHud().postmatch;
  await page.evaluate((data) => window.hudChecks.show('playtime', data), scene);
  await visible('44 h 31 min');
  await fits();
  await shot('playtime-you');
  const chart = page.getByRole('group', { name: 'Your time per day' });
  assert.equal(await chart.getByRole('button').count(), 14);
  const bar = chart.getByRole('button', { name: 'Dec 23, 2 h 31 min', exact: true });
  assert.equal(await bar.count(), 1);
  await press(bar);
  assert.match(await page.locator('.playtimeDays figcaption').first().innerText(), /Dec 23 · 2 h 31 min/);
  await pane('Everyone');
  await visible('2,947 h');
  await visible('1,284 players');
  await fits();
  await shot('playtime-everyone');
  await pane('You');
  fresh = true;
  await press(button('Refresh playtime'));
  await page
    .locator('.playtimeTotal')
    .first()
    .filter({ hasText: /^0 min$/ })
    .waitFor();
  await shot('playtime-new');
  failing = true;
  await press(button('Refresh playtime'));
  await page.getByText('Could not load playtime', { exact: true }).first().waitFor();
  failing = false;
  await press(button('Try again').first());
  await page.locator('.playtimeTotal').first().waitFor();
  await page.evaluate((data) => window.hudChecks.show('account', data), scene);
  await shot('playtime-account');
  await press(button('View playtime'));
  await page.locator('.playtimeTotal').first().waitFor();
  console.log('Verified personal and shared playtime at', width);
}
