import assert from 'node:assert/strict';
import { ModeId } from '../../packages/content/ids';
import type { DailyRankings } from '../../packages/progression';
import { raidHud } from './fixture';
import { victoryFixture } from './resultFixture';
import type { HudControls } from './controls';
import type {} from './preview';

const names = ['Wren', 'Ash of the Long Northern Road', 'Mira', 'Oak', 'Finn', 'Rose', 'Sky'];
function rows(count: number, you: number) {
  return Array.from({ length: count }, (_, i) => ({
    rank: i + 1,
    name: names[i % names.length],
    seconds: 240 + i * 7,
    you: i === you,
  }));
}
/** Exercise the real screen against a stubbed route. The database suite covers the ranking rules. */
export async function checkRankings({ page, width, mobile, button, press, shot }: HudControls) {
  page.setDefaultTimeout(9000);
  const requests: URLSearchParams[] = [];
  let failing = false;
  let empty = false;
  let listed = false;
  await page.route('**/api/daily?*', async (route) => {
    const query = new URL(route.request().url()).searchParams;
    requests.push(query);
    if (failing) return route.fulfill({ status: 503, json: { message: 'Unavailable' } });
    const friends = rows(3, 2);
    const mine = { rank: 64, name: 'Mira', seconds: 901, you: true };
    const none = { total: 0, places: [] };
    const reply: DailyRankings = {
      day: Number(query.get('day') ?? Math.floor(Date.now() / 86400000)),
      difficulty: Number(query.get('difficulty') ?? 7),
      party: Number(query.get('party') ?? 2),
      listed,
      played: [{ difficulty: 7, party: 2 }],
      friends: empty ? none : { total: 3, places: friends, mine: friends[2] },
      everyone: empty ? none : { total: 64, places: rows(50, -1), mine: listed ? mine : undefined },
    };
    return route.fulfill({ json: reply });
  });
  const scene = raidHud().postmatch;
  const list = page.locator('.rankingList').first();
  const pane = async (name: string) => {
    if (mobile) await press(button(name));
  };
  const fits = async () =>
    assert.ok(
      await page.evaluate(() =>
        [...document.querySelectorAll('.rankingPlace time, .rankingScreen .panel')]
          .filter((node) => node.getClientRects().length)
          .every((node) => {
            const r = node.getBoundingClientRect();
            return r.left >= 0 && r.right <= innerWidth + 1;
          }),
      ),
      'Ranking rows fit the screen',
    );
  await page.evaluate((data) => window.hudChecks.show('rankings', data), scene);
  await list.waitFor();
  assert.equal(requests.at(-1)!.has('party'), false);
  await page.getByText('Rift 2 · 2 players', { exact: true }).waitFor();
  assert.equal(await list.locator('li').count(), 3);
  assert.match(await list.locator('.you').innerText(), /Mira[\s\S]*You/);
  await fits();
  await shot('rankings-friends');
  await press(button('Everyone'));
  await page.getByText('Link an account to appear here.').waitFor();
  await fits();
  await shot('rankings-guest');
  listed = true;
  await press(button('Refresh rankings'));
  const own = page.getByRole('list', { name: 'Your place' });
  await own.waitFor();
  assert.match(await own.innerText(), /64/);
  assert.equal(await page.getByText('Link an account to appear here.').count(), 0);
  await fits();
  await shot('rankings-everyone');
  await pane('Board');
  await page.getByLabel('Party size').selectOption('3');
  await page.getByLabel('Difficulty').selectOption('1');
  await press(button('Yesterday'));
  await page.waitForTimeout(100);
  const last = requests.at(-1)!;
  assert.deepEqual([last.get('party'), last.get('difficulty')], ['3', '1']);
  assert.equal(Number(last.get('day')), Math.floor(Date.now() / 86400000) - 1);
  assert.equal(await button('View today’s challenge').count(), 0);
  await shot('rankings-board');
  empty = true;
  await press(button('Today'));
  await pane('Times');
  await page.getByText('No times yet', { exact: true }).waitFor();
  failing = true;
  await press(button('Refresh rankings'));
  await page.getByText('Could not load rankings', { exact: true }).waitFor();
  failing = empty = false;
  await press(button('Try again'));
  await list.waitFor();

  // The briefing uses the selected board. The report asks for its own run.
  await page.evaluate(([data, mode]) => window.hudChecks.showDaily(data, mode), [
    scene,
    ModeId.DailyChallenge,
  ] as const);
  await page.getByText(/Your best 4:14 · 3rd of 3 among friends/).waitFor({ state: 'attached' });
  if (!mobile) await shot('rankings-briefing');
  const report = victoryFixture();
  report.state.config.mode = report.owner.records[0].mode = ModeId.DailyChallenge;
  await page.evaluate((data) => window.hudChecks.showResults(data, 'solo'), report);
  const result = page.locator('.dailyResult');
  await result.waitFor();
  assert.equal(requests.at(-1)!.get('run'), report.state.config.runId);
  assert.match(await result.innerText(), /Daily best\s+4:14\s+3rd of 3 among friends · 64th of 64 overall/);
  await shot('rankings-report');
  await page.evaluate((data) => window.hudChecks.show('play', data), {
    ...scene,
    ...orinScene(scene),
  });
  await page.getByRole('dialog', { name: 'Orin Bell' }).waitFor();
  assert.equal(await page.locator('.conversation .serviceChoice').count(), 2);
  await shot('rankings-orin');
  const farewell = button('Farewell');
  await farewell.scrollIntoViewIfNeeded();
  const bounds = (await farewell.boundingBox())!;
  assert.ok(bounds.y + bounds.height <= page.viewportSize()!.height + 1, 'Farewell stays reachable');
  await press(button('Daily rankings'));
  await list.waitFor();
  console.log('Verified rankings, guest note, briefing, report and Orin at', width);
}
function orinScene(scene: ReturnType<typeof raidHud>['postmatch']) {
  return {
    state: { ...scene.state, phase: 'fortress' as const },
    info: { ...scene.info, drops: [], prompt: '', promptKind: undefined, talkingTo: 6 },
  };
}
