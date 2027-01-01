import assert from 'node:assert/strict';
import type { Playtime, PlaytimeReport } from '../../packages/progression';
import { raidHud } from './fixture';
import type { HudControls } from './controls';
import type {} from './preview';

/** Exercise the real screen against a stubbed route. The database suite covers the totals. */
export async function checkPlaytime({ page, width, mobile, button, press, shot }: HudControls) {
  page.setDefaultTimeout(9000);
  let failing = false;
  let fresh = false;
  const today = 20817;
  const days = Array.from({ length: 84 }, (_, i) =>
    i % 5 === 3 || i % 7 === 1 ? 0 : 900 + ((i * 977) % 8200),
  );
  const mine: Playtime = {
    seconds: 160_260,
    days,
    first: 20700,
    activeDays: 61,
    streak: 6,
    longest: { day: 20790, seconds: 19_100 },
    places: [
      { mode: 0, map: 7, seconds: 61_000 },
      { mode: 2, map: 5, seconds: 30_200 },
      { mode: 6, map: 9, seconds: 26_000 },
      { mode: 8, map: 1, seconds: 21_060 },
      { mode: 7, map: 10, seconds: 14_000 },
      { mode: 4, map: 6, seconds: 8000 },
    ],
    classes: [22_000, 9000, 78_000, 31_000, 0, 6400],
  };
  await page.route('**/api/playtime', async (route) => {
    if (failing) return route.fulfill({ status: 503, json: { message: 'Unavailable' } });
    const none = {
      seconds: 0,
      days: days.map(() => 0),
      activeDays: 0,
      streak: 0,
      places: [],
      classes: [0, 0, 0, 0, 0, 0],
    };
    const reply: PlaytimeReport = {
      today,
      mine: fresh ? none : mine,
      everyone: {
        ...mine,
        seconds: 10_610_000,
        days: days.map((n, i) => n * 21 + 9000 + i * 900),
        places: mine.places.map((place, i) => ({
          ...place,
          map: place.mode === 0 ? 0 : place.map,
          seconds: place.seconds * (66 - i),
        })),
        classes: [1_900_000, 2_200_000, 1_400_000, 2_600_000, 1_300_000, 900_000],
        players: 1284,
        activeThisWeek: 312,
      },
    };
    return route.fulfill({ json: reply });
  });
  const heading = (text: string) => page.getByRole('heading', { name: text, exact: true }).waitFor();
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
  const show = (panel: 'playtime' | 'account') =>
    page.evaluate(([name, data]) => window.hudChecks.show(name, data), [panel, scene] as const);
  const body = page.locator('.chronicleBody');
  const text = async (pattern: RegExp) => assert.match(await body.innerText(), pattern);
  const scrolled = async (name: string) => {
    await body.evaluate((node) => (node.scrollTop = node.clientHeight * 0.9));
    await shot(name + '-lower');
    await body.evaluate((node) => (node.scrollTop = 0));
  };
  await show('playtime');
  await heading('44 h 31 min');
  await text(/Castellan\s+55 h 29 min to Champion/);
  await text(/Hollow Observatory[\s\S]*Briar Cloister[\s\S]*Headquarters/);
  await fits();
  await shot('playtime-you');
  await scrolled('playtime-you');
  assert.equal(await page.locator('.chronicleCalendar i').count(), 84);
  assert.equal(
    await page
      .locator('.chronicleHeroes .favorite')
      .innerText()
      .then((t) => /Engineer/.test(t)),
    true,
  );
  await press(page.locator('[data-day="20816"]'));
  assert.match(await page.locator('.chronicleDay').innerText(), /Dec 29/);
  await press(button('Everyone'));
  await heading('2,947 h');
  await text(/7 beacons lit\s+2,052 h to the 5,000 h beacon/);
  await text(/Your share\s+1.5%/);
  await fits();
  await shot('playtime-everyone');
  await scrolled('playtime-everyone');
  await show('account');
  await page.evaluate((owner) => window.hudChecks.showUpdate('camp', owner), scene.owner);
  await shot('playtime-camp');
  assert.equal(await button('Playtime').count(), 0);
  if (!mobile) {
    const balances = button('Balances');
    const money = page.locator('.campChrome .money');
    assert.ok(!(await money.isVisible()));
    await press(balances);
    await page.keyboard.press('Tab');
    assert.ok(await money.locator(':focus').count());
    await page.keyboard.press('Escape');
    assert.ok(!(await money.isVisible()));
    assert.equal(await balances.getAttribute('aria-expanded'), 'false');
    const tasks = page.locator('.campTasks .taskList');
    assert.ok(!(await tasks.isVisible()));
    await button('Challenges').hover();
    await tasks.waitFor({ state: 'visible' });
    assert.equal(await tasks.locator('.challenge').count(), 3, 'All three daily challenges are visible');
  }
  await press(button('Account'));
  await press(button('View playtime'));
  await heading('44 h 31 min');
  // A new player and a failed request, from a fresh visit each time.
  fresh = true;
  await show('account');
  await shot('playtime-account');
  await press(button('View playtime'));
  await heading('0 min');
  await button('Choose a mission').waitFor();
  await fits();
  await shot('playtime-new');
  failing = true;
  await show('account');
  await press(button('View playtime'));
  await page.getByText('Could not load playtime', { exact: true }).waitFor();
  failing = false;
  await press(button('Try again'));
  await heading('0 min');
  console.log('Verified personal and shared playtime at', width);
}
