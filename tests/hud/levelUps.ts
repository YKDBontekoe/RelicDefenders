import assert from 'node:assert/strict';
import { raidHud } from './fixture';
import type { HudControls } from './controls';
import type {} from './preview';

/** Deliver real level gains to a running mission and photograph the banner at two moments. */
export async function checkLevelUps({ page, mobile, shot }: HudControls) {
  page.setDefaultTimeout(9000);
  const scene = raidHud().prep;
  const { state, info } = scene;
  info.drops = [];
  info.pickupIds = [];
  info.prompt = '';
  delete info.promptKind;
  const [me, mate] = state.players;
  const hero = me.deck[me.active];
  const banner = page.locator('.levelUp');
  const gain = (from: number, to: number) => {
    const next = structuredClone(state);
    next.tick += from;
    const p = next.players[0];
    p.deck[p.active].level = to;
    p.rise = { tick: next.tick, gains: [{ hero: hero.id, from, to }] };
    return next;
  };
  await page.evaluate((data) => window.hudChecks.show('play', data), scene);
  // A teammate's gain belongs above the teammate, never in this banner.
  const other = structuredClone(state);
  other.players[1].rise = { tick: other.tick, gains: [{ hero: mate.deck[0].id, from: 1, to: 2 }] };
  await page.evaluate((s) => window.hudChecks.deliver(s), other);
  await page.waitForTimeout(150);
  assert.equal(await banner.count(), 0);

  for (const [name, from, to, points, size] of [
    ['level', 12, 13, '+1 skill point', undefined],
    ['level-ten', 29, 30, '+3 skill points', undefined],
    ...(mobile ? [['level-landscape', 13, 14, '+1 skill point', { width: 844, height: 390 }] as const] : []),
  ] as const) {
    if (size) await page.setViewportSize(size);
    await page.evaluate((s) => window.hudChecks.deliver(s), gain(from, to));
    await banner.waitFor();
    await page.waitForTimeout(1500);
    // Keep the moment running instead of letting the screenshot finish its animations.
    await page.screenshot({ path: '.artifacts/hud/' + name + (mobile ? '-phone' : '') + '.png' });
    assert.match(await banner.innerText(), new RegExp('reached level ' + to));
    assert.ok((await banner.innerText()).includes(points));
    assert.equal(await banner.getAttribute('data-grand'), to % 10 ? null : 'true');
    const fits = await banner.evaluate((node) => {
      const r = node.getBoundingClientRect();
      const text = node.querySelector('h2')!;
      const across = document.elementFromPoint(innerWidth / 2, r.top + r.height / 2);
      return {
        inside:
          r.left >= 0 && r.right <= innerWidth && r.bottom < innerHeight * (innerWidth < 900 ? 0.64 : 0.5),
        clipped: text.scrollWidth > text.clientWidth + 1,
        blocks: !!across?.closest('.levelUp'),
        covers: [...document.querySelectorAll('.hud button')].some((button) => {
          const b = button.getBoundingClientRect();
          const box = (
            innerWidth < 900 ? node : node.querySelector('.levelMedal svg')!
          ).getBoundingClientRect();
          return (
            b.width > 0 &&
            Math.min(b.right, box.right) - Math.max(b.left, box.left) > 1 &&
            Math.min(b.bottom, box.bottom) - Math.max(b.top, box.top) > 1
          );
        }),
      };
    });
    assert.deepEqual(fits, { inside: true, clipped: false, blocks: false, covers: false });
    await banner.waitFor({ state: 'detached' });
  }
  // Without motion the banner is complete from its first frame.
  await page.evaluate(() => document.documentElement.classList.add('still'));
  await page.evaluate((s) => window.hudChecks.deliver(s), gain(99, 100));
  await banner.getByText('Highest level').waitFor();
  await shot('level-still');
}
