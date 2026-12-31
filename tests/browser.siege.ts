import assert from 'node:assert/strict';
import { base, out, browser, faults, createPage, button, shot, start } from './browser.driver';
import { trailhead } from './browser.trailhead';
import { controller } from './controller.fixture';

let ally: Awaited<ReturnType<typeof import('./frontier.ally').joinAlly>> | undefined;
const p = await createPage('defender');
const reconstruct = process.env.REBUILD_AFTER_LOSS === '1';
const loss = reconstruct || process.env.UNGUARDED === '1';
const pad = loss ? undefined : await controller(p);
let proposals = 0;
p.on('websocket', (socket) =>
  socket.on('framesent', ({ payload }) => {
    if (Buffer.isBuffer(payload) && payload.includes('propose')) proposals++;
  }),
);
const timeout = process.env.DEBUG_WEBGPU ? 180000 : 30000;
p.setDefaultTimeout(timeout);
const position = p.locator('.fieldPlacement');
const press = (key: string) => p.keyboard.press(key);
const clearView = async () =>
  assert.equal((await p.getByRole('dialog').count()) + (await p.getByRole('complementary').count()), 0);
async function enter() {
  await start(p, base, 'Defender');
  await trailhead(p, process.env.WEBGPU_CAPTURE === '1');
  assert.equal(proposals, 1, 'One choice at Rowan must send one travel proposal');
  await shot(p, 'fields', 1800);
  await press('b');
  await position.filter({ hasText: 'Place core' }).waitFor();
  await shot(p, 'beside-core', 700);
  await press('Enter');
  await position.waitFor({ state: 'detached' });
  await button(p, /Prepare siege/).waitFor();
  await shot(p, 'core-interaction', 1400);
  await clearView();
}
async function place() {
  await press('b');
  await position.waitFor();
  await press('r');
  await position.filter({ hasText: 'Bolt turret' }).waitFor();
  await shot(p, 'siege-placement', 800);
  await press('f');
  await position.filter({ hasText: 'Order 1' }).waitFor();
  await press('f');
  await position.filter({ hasText: 'Order 2 · 70 gold' }).waitFor();
  await press('Enter');
  await position.waitFor({ state: 'detached' });
  await p.locator('.fieldScene[data-pieces="2"]').waitFor();
  await shot(p, 'siege-engineers', 600);
  await p.locator('.fieldScene[data-pieces="2"][data-jobs="0"]').waitFor();
  await shot(p, 'siege-ready', 1200);
}
async function fight(weapons: number) {
  await press('f');
  await p.locator('.atHorn').waitFor();
  await clearView();
  await shot(p, 'siege-warning');
  await press('Tab');
  const chart = p.getByRole('region', { name: 'Local map' });
  await chart.getByText('Scout · Wave 1').waitFor();
  assert.ok((await chart.locator('.scoutFire').count()) > 0);
  const guns = await chart.locator('.scoutDiagram .scoutWeapons').getAttribute('d');
  assert.equal(guns?.match(/M/g)?.length ?? 0, weapons);
  if (weapons) assert.ok(guns?.startsWith('M'));
  await shot(p, 'siege-approaches');
  await press('Tab');
  await p.locator('.atHorn').waitFor();
  await clearView();
  await press('Enter');
  await ally?.reinforce();
  await p.locator('.siegePanel').filter({ hasText: 'Castle at risk' }).waitFor();
  await shot(p, 'siege-contact', 5000);
}
async function secure() {
  await p.locator('.siegeInterval,.siegeResult').waitFor({ timeout: 180000 });
  await shot(p, 'siege-choice');
  await clearView();
  assert.equal(await p.locator('.siegeInterval').count(), 1);
  await ally?.verifyPool();
  const interval = p.locator('.siegeInterval');
  const shortcuts = interval.locator('kbd');
  assert.equal(await shortcuts.count(), 2);
  await press('b');
  await position.waitFor();
  assert.equal(await shortcuts.count(), 0, 'Placement owns the order and rotate keys during the break.');
  assert.ok(await interval.getByRole('button', { name: /Cash out/ }).isEnabled());
  assert.ok(await interval.getByRole('button', { name: /Risk all/ }).isEnabled());
  await press('Escape');
  await position.waitFor({ state: 'detached' });
  assert.equal(await shortcuts.count(), 2);
  assert.ok(pad);
  const action = p.locator('.trailPrompt .trailPrimary');
  const label = () =>
    action.evaluate((el) => el.textContent.slice(el.querySelector('kbd')!.textContent.length));
  const first = await label();
  await pad.tap(14);
  assert.ok(await pad.active());
  assert.notEqual(await label(), first, 'Left cycles the action at the core during the break.');
  assert.match(await shortcuts.last().innerText(), /LT \+ ←/);
  await press('Enter');
  await p.locator('.siegeResult').filter({ hasText: 'Rewards secured' }).waitFor();
  assert.equal(await pad.active(), false, 'Keyboard resumed for the cash-out.');
  await ally?.verifyCashout();
  await shot(p, 'siege-secured', 950);
  await press('t');
  const management = p.getByRole('complementary', { name: 'Castle management' });
  await management.locator('header').filter({ hasText: '277' }).waitFor();
  await management.getByLabel('Castle records').selectOption({ label: 'History' });
  await management.getByText('Secured · Wave 1').waitFor();
  await management.getByText('Your secured rewards').waitFor();
  await management.getByText('1 eligible wave', { exact: true }).waitFor();
  await shot(p, 'siege-history');
}
async function buildWalls() {
  await press('b');
  await position.filter({ hasText: 'Curtain wall' }).waitFor();
  await press('t');
  await position.filter({ hasText: 'Continuous' }).waitFor();
  await press('f');
  await position.filter({ hasText: 'Order 1' }).waitFor();
  await press('f');
  await position.filter({ hasText: 'Order 2 · 44 gold' }).waitFor();
  await press('Enter');
  await position.waitFor({ state: 'detached' });
  await p.locator('.fieldScene[data-pieces="2"][data-jobs="0"]').waitFor();
  await button(p, /Prepare siege/).waitFor();
  await shot(p, 'original-walls');
}
async function recoverWalls() {
  const opening = button(p, /Preview lost castle/);
  const review = p.locator('.orderReview');
  const confirm = button(p, /Rebuild · 44 gold/);
  await opening.waitFor();
  await press('f');
  await review.filter({ hasText: 'Before the siege · 2 pieces' }).waitFor();
  await confirm.waitFor();
  assert.ok(await confirm.isEnabled());
  await clearView();
  await shot(p, 'lost-layout', 850);
  await press('Escape');
  await review.waitFor({ state: 'detached' });
  await opening.waitFor();
  await p.locator('.fieldScene[data-pieces="0"][data-jobs="0"]').waitFor();
  await press('f');
  await confirm.waitFor();
  await press('Enter');
  await review.waitFor({ state: 'detached' });
  await p.locator('.fieldScene[data-pieces="2"]').waitFor();
  await shot(p, 'reconstruction', 600);
  await p.locator('.fieldScene[data-pieces="2"][data-jobs="0"]').waitFor();
  await button(p, /Prepare siege/).waitFor();
  await clearView();
  await shot(p, 'restored-walls', 850);
  await press('t');
  const management = p.getByRole('complementary', { name: 'Castle management' });
  await management.locator('header').filter({ hasText: '152' }).waitFor();
  await management.getByLabel('Castle records').selectOption({ label: 'History' });
  const stat = management.locator('.fieldStats > div').filter({ hasText: 'Rebuilding' }).locator('b');
  assert.equal(await stat.innerText(), '124');
  console.log(
    'The lost layout survived. Cancel kept an empty site and one confirmation rebuilt both walls for 44 gold.',
  );
}
async function defeat() {
  await p.locator('.siegeResult').filter({ hasText: 'Core destroyed · Wave 1' }).waitFor();
  await button(p, /Reclaim ruins · 80 gold/).waitFor();
  await shot(p, 'siege-lost', 700);
  await press('f');
  await position.filter({ hasText: 'Reclaim ruins' }).waitFor();
  await press('Escape');
  await position.waitFor({ state: 'detached' });
  await button(p, /Reclaim ruins · 80 gold/).waitFor();
  await press('b');
  await position.filter({ hasText: 'Reclaim ruins' }).waitFor();
  assert.equal(await position.getAttribute('data-placement'), 'valid');
  await press('Enter');
  await position.waitFor({ state: 'detached' });
  await button(p, reconstruct ? /Preview lost castle/ : /Prepare siege/).waitFor();
  await shot(p, 'siege-restored', 1200);
  await press('t');
  const management = p.getByRole('complementary', { name: 'Castle management' });
  await management
    .locator('header')
    .filter({ hasText: reconstruct ? '196' : '240' })
    .waitFor();
  await management.getByLabel('Castle records').selectOption({ label: 'History' });
  await management
    .getByText('Lost investment · ' + (reconstruct ? 124 : 80) + ' gold including the core', { exact: true })
    .waitFor();
  await shot(p, 'siege-loss-history');
  assert.equal(await management.locator('.fieldLine .fieldError').first().innerText(), 'Defeated · Wave 1');
  const stat = (label: string) =>
    management.locator('.fieldStats > div').filter({ hasText: label }).locator('b').innerText();
  assert.equal(await stat('Defeats'), '1');
  assert.equal(await stat('Gold earned'), '0');
  assert.equal(await stat('Rebuilding'), '80');
  assert.equal(await stat('Cash-outs'), '0');
  assert.equal(await stat('Highest wave cleared'), '0');
  if (reconstruct) {
    await management.getByLabel('Castle records').selectOption({ label: 'Blueprints' });
    const snapshot = management.getByRole('button', { name: 'Before the siege', exact: true });
    await snapshot.first().waitFor();
    assert.equal(await snapshot.count(), 1);
    await button(p, 'Close castle').click();
    await recoverWalls();
  }
}
try {
  await enter();
  if (reconstruct) await buildWalls();
  if (!loss) await place();
  if (!loss && process.env.REINFORCEMENTS === '1') {
    ally = await (await import('./frontier.ally')).joinAlly();
    await p.locator('.fieldScene[data-nearby="1"]').waitFor();
  }
  await fight(loss ? 0 : 2);
  if (loss) await defeat();
  else await secure();
  assert.deepEqual(faults, []);
  console.log(
    loss
      ? 'Reclaimed ruins at full price after losing the core.'
      : 'Defended the castle with two bolt turrets and secured wave one entirely in the world.',
  );
} catch (error) {
  console.log('Travel proposals sent', proposals);
  console.error(
    await p
      .locator('.notices')
      .innerText({ timeout: 1500 })
      .catch(() => ''),
    faults,
  );
  await p.screenshot({ path: out + '/siege-error.png' }).catch(() => {});
  throw error;
} finally {
  await ally?.stop();
  await browser.close();
}
