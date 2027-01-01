import assert from 'node:assert/strict';
import { base, browser, button, createPage, faults, height, out, shot, start, width } from './browser.driver';

const p = await createPage('gameplay');
const click = (s: string | RegExp) => button(p, s).click();
const press = (s: string) => p.keyboard.press(s);
const audio = new Set<string>();
p.on('response', (response) => {
  const url = new URL(response.url());
  // Built files carry a content hash between the name and the extension.
  const name = /^(?:\/assets)?\/audio\/(?:places\/)?([\w-]+)\.(?:[\w-]+\.)?mp3$/.exec(url.pathname)?.[1];
  if (name && response.ok()) audio.add(name);
});
declare global {
  interface Window {
    inspectMix?: () => number;
  }
}
try {
  // Observe the last stage of this game's audio graph only. No microphone,
  // device access or system audio recording is required.
  await p.addInitScript(() => {
    const make = AudioContext.prototype.createDynamicsCompressor;
    AudioContext.prototype.createDynamicsCompressor = function () {
      const node = make.call(this),
        meter = this.createAnalyser();
      meter.fftSize = 2048;
      const samples = new Float32Array(meter.fftSize);
      node.connect(meter);
      window.inspectMix = () => {
        meter.getFloatTimeDomainData(samples);
        return Math.sqrt(samples.reduce((s, n) => s + n * n, 0) / samples.length);
      };
      return node;
    };
  });
  await start(p, base, 'Hearth');
  await p.waitForFunction(() => (window.inspectMix?.() ?? 0) > 0.001);
  await click('Settings');
  await click('Audio');
  const mute = p.getByRole('checkbox', { name: 'Mute game audio' });
  await mute.check();
  await p.waitForTimeout(420);
  const quiet = await p.evaluate(() => window.inspectMix?.() ?? 1);
  assert.ok(quiet < 1e-5, 'Master mute should silence the complete local output, measured ' + quiet);
  await mute.uncheck();
  await p.waitForFunction(() => (window.inspectMix?.() ?? 0) > 0.001);
  await click('Back');
  await click('Add hero');
  await click('Vanguard');
  await p.locator('.heroform input[maxlength]').fill('Northwind');
  await click('Recruit hero');
  await p.locator('.campnav').waitFor();
  await shot(p, 'two-heroes');
  assert.equal(await p.locator('.deckPortrait').count(), 2);
  await click('Choose Hearth');
  await press('i');
  await p.locator('.gearRack').waitFor();
  await press('i');
  await p.locator('.campnav').waitFor();
  await press('k');
  await p.locator('.skillTree').waitFor();
  await p.locator('.skillNode').nth(5).click();
  await p.locator('.skillTree line.planned').first().waitFor();
  await shot(p, 'path');
  await click(/Learn ·/);
  assert.equal(await p.locator('.skillNode.active').count(), 4);
  await click('Apply skills');
  await p.locator('.modal').getByRole('button', { name: 'Apply skills', exact: true }).click();
  await p.getByText('Skills applied', { exact: true }).waitFor();
  await click('Back');
  await click('Play');
  await click('World map');
  await click('Start mission');
  await p.locator('.waveTitle').waitFor();
  await press('F2');
  await p.locator('.heroBar h3').filter({ hasText: 'Northwind' }).waitFor();
  await press('F1');
  await p.locator('.heroBar h3').filter({ hasText: 'Hearth' }).waitFor();
  await press('Tab');
  await click(/Remote build/);
  const x = width * 0.58,
    y = height * 0.55;
  await p.mouse.move(x, y, { steps: 10 });
  await p.getByText('Valid placement').waitFor();
  await p.mouse.click(x, y);
  for (const tier of [1, 2, 3, 4]) {
    await p
      .locator('.buildInfo h3')
      .filter({ hasText: tier + '/5' })
      .waitFor();
    await press('u');
    if (tier === 2 || tier === 4) {
      const dialog = p.getByRole('dialog', { name: new RegExp('^Level ' + (tier + 1) + ' · ') });
      await dialog.getByText(tier === 2 ? /^Choose a specialization ·/ : /^Choose an evolution ·/).waitFor();
      assert.equal(await dialog.locator('.upgradeChoice .upgradeStats').count(), tier === 2 ? 2 : 4);
      await shot(p, tier === 2 ? 'defense-specialization' : 'defense-evolution');
      await press('1');
    }
  }
  await p.locator('.buildInfo h3').filter({ hasText: '5/5' }).waitFor();
  await shot(p, 'evolved');
  await press('t');
  await press('b');
  await press('Tab');
  await press('Enter');
  await p.locator('.waveTitle').getByText(/left/).waitFor();
  await p.locator('.closedCaptions').waitFor();
  await p.locator('.capture').click();
  await p.waitForFunction(() => document.pointerLockElement?.id === 'world');
  await p.mouse.move(width * 0.51, height * 0.48, { steps: 4 });
  await p.keyboard.down('w');
  await press('Space');
  await p.mouse.down();
  await p.waitForTimeout(620);
  await p.mouse.up();
  await p.keyboard.up('w');
  await p.waitForFunction(() => Number(document.querySelector('.gun>b')?.textContent) < 36);
  await press('q');
  await p.locator('.tray .slot').first().locator('.cooling').waitFor();
  await shot(p, 'under-fire');
  await press('r');
  await p.waitForFunction(() => document.querySelector('.gun>b')?.textContent === '36');
  await press('Escape');
  await button(p, 'Resume').waitFor();
  await click('Return to camp');
  await click('Leave party');
  await p.locator('.campnav').waitFor();
  const loaded = [...audio].sort();
  console.log('Loaded audio', loaded, 'muted RMS', quiet);
  for (const expected of ['hearth', 'meadow', 'region0', 'region0-battle'])
    assert.ok(audio.has(expected), expected + ' should play in this journey');
  assert.deepEqual(faults, []);
  console.log(
    'Hero recruitment, skill path, swaps, two tower choices, pointer lock, attack, ability, reload, captions and audio verified.',
  );
} catch (e) {
  console.log((await p.locator('body').innerText()).slice(0, 480));
  await p.screenshot({ path: out + '/error.png' });
  throw e;
} finally {
  await browser.close();
}
