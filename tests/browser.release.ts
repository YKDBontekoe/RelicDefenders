/** Opt-in smoke test for the published game. Creates one ordinary guest. */
import assert from 'node:assert/strict';
import { base, browser, button, createPage, faults, shot, start } from './browser.driver';

try {
  assert.equal(
    base,
    'https://relicdefenders.ykdbonte.dev',
    'Supply the release origin explicitly via GAME_URL.',
  );
  const p = await createPage('public');
  p.setDefaultTimeout(25000);
  // A standalone smoke run can target a numbered release without the
  // publishing workflow's environment. Close its first-visit prompt.
  if (!Number(process.env.RELIC_PATCH))
    await p.addLocatorHandler(p.getByRole('dialog', { name: 'Patch notes' }), async (panel) => {
      await panel.getByRole('button', { name: 'Close', exact: true }).click();
    });
  const routes = new Set<string>();
  const errors = new Set<string>();
  let received = 0,
    sent = 0,
    sameOrigin = true;
  p.on('response', (r) => {
    const route = new URL(r.url()).pathname;
    if (r.status() >= 400) errors.add(route);
    else routes.add(route);
  });
  p.on('websocket', (socket) => {
    const address = new URL(socket.url());
    sameOrigin &&= address.protocol === 'wss:' && address.host === new URL(base).host;
    socket.on('framereceived', () => received++);
    socket.on('framesent', () => sent++);
  });
  const click = (label: string | RegExp) => button(p, label).click();
  await start(p, base, 'FieldTest');
  await click('Headquarters');
  await p.locator('.hud').waitFor();
  await button(p, 'Residents & rooms').waitFor();
  await p.keyboard.down('w');
  await p.waitForTimeout(650);
  await p.keyboard.up('w');
  await shot(p, 'public-square', 600);
  assert.ok(sent > 3 && received > 5, 'Missing real-time game frames.');
  await click('Menu');
  await click('Return to camp');
  await p.locator('.campnav').waitFor();
  await p.reload();
  await click(/^Continue/);
  await p.locator('.campnav').waitFor();
  await click('Play');
  await click('Start mission');
  await p.locator('.hud').waitFor();
  await p.keyboard.press('Enter');
  await p.locator('.waveTitle').getByText(/left/).waitFor();
  await p.locator('.capture').click();
  await p.waitForFunction(() => document.pointerLockElement?.id === 'world');
  await p.mouse.down();
  await p.waitForTimeout(840);
  await p.mouse.up();
  await p.waitForFunction(() => Number(document.querySelector('.gun>b')?.textContent) < 36);
  await shot(p, 'public-combat');
  await p.keyboard.press('Escape');
  await button(p, 'Resume').waitFor();
  await click('Return to camp');
  await click('Leave party');
  await p.locator('.campnav').waitFor();
  assert.ok(sameOrigin);
  assert.ok(routes.has('/api/admit'));
  assert.ok([...routes].some((path) => /^\/assets\/audio\/hearth\.[\w-]+\.mp3$/.test(path)));
  assert.deepEqual([...errors], []);
  assert.deepEqual(faults, []);
  console.log('Guest, WebGPU, WSS, HQ, session persistence, campaign fire and return verified.', {
    sent,
    received,
  });
} finally {
  await browser.close();
}
