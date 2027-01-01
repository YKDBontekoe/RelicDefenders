import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { click, field, guest, scenario } from './browser.session';

interface Observation {
  hdrSamples: number[];
  brushLevels: number[];
  anisotropic: number;
}
type Evidence = Window & { gpuEvidence: Observation };

async function effectSettings(page: Page) {
  const level = field(page, 'Effect quality');
  const low = field(page, 'Reduced effects');
  const presented = async (quality: string) =>
    page.waitForFunction((value) => {
      const raw = document.querySelector<HTMLElement>('#metrics')?.dataset.sample;
      return raw && JSON.parse(raw).combat?.quality === value;
    }, quality);
  assert.equal(await level.inputValue(), 'auto');
  for (const name of ['low', 'medium', 'high']) {
    await level.selectOption(name);
    await presented(name);
  }
  await low.check();
  assert.ok(await level.isDisabled());
  await presented('low');
  await low.uncheck();
  assert.equal(await level.inputValue(), 'high');
  await presented('high');
  await level.selectOption('auto');
  const selectors = ['Friendly effects', 'Particle density', 'Camera shake', 'Screen flash', 'Bloom'];
  for (const [i, name] of selectors.entries()) {
    const control = field(page, name);
    assert.equal(await control.inputValue(), '100');
    await control.fill(String(i * 11));
  }
  const saved = await page.evaluate(() => {
    const { friendlyEffects, particleDensity, cameraShake, screenFlash, bloom } = JSON.parse(
      localStorage.getItem('rd.settings.2')!,
    );
    return [friendlyEffects, particleDensity, cameraShake, screenFlash, bloom];
  });
  assert.deepEqual(saved, [0, 11, 22, 33, 44]);
  for (const name of selectors) await field(page, name).fill('100');
  const still = field(page, 'Reduced motion');
  const shake = field(page, 'Camera shake');
  await still.check();
  assert.ok(await page.locator('html.still').count());
  assert.ok(await shake.isDisabled());
  await still.uncheck();
  assert.ok(await shake.isEnabled());
}

await scenario('WebGPU edges', async (create, step) => {
  // The attachment checks need the original native resolution and 4x MSAA.
  const page = await create({}, true);
  step('checking real WebGPU attachments and material sampling');
  await page.addInitScript(() => {
    const evidence: Observation = { hdrSamples: [], brushLevels: [], anisotropic: 0 };
    (window as unknown as Evidence).gpuEvidence = evidence;
    const texture = GPUDevice.prototype.createTexture;
    const sampler = GPUDevice.prototype.createSampler;
    GPUDevice.prototype.createTexture = function (d) {
      const t = texture.call(this, d);
      if (t.format === 'rgba16float' && t.width >= 960 && t.height >= 540) {
        evidence.hdrSamples.push(t.sampleCount);
      }
      if (t.format === 'rgba8unorm' && t.width === 256 && t.height === 256) {
        evidence.brushLevels.push(t.mipLevelCount);
      }
      return t;
    };
    GPUDevice.prototype.createSampler = function (d) {
      if (d?.mipmapFilter === 'linear' && d.minFilter === 'linear' && d.magFilter === 'linear')
        evidence.anisotropic = Math.max(evidence.anisotropic, d.maxAnisotropy ?? 1);
      return sampler.call(this, d);
    };
  });
  const observed = () => page.evaluate(() => (window as unknown as Evidence).gpuEvidence);
  await guest(page, 'Argent');
  await click(page, 'Play');
  await click(page, 'World map');
  await click(page, 'Start mission');
  await page.locator('.waveTitle').waitFor();
  const start = await observed();
  assert.ok(start.hdrSamples.includes(4));
  assert.ok(start.brushLevels.includes(9));
  assert.equal(start.anisotropic, 4);
  step('switching sample counts during the same preparation, preserving room and render scale');
  await page.keyboard.press('Escape');
  await click(page, 'Settings');
  await field(page, 'Show performance').check();
  const mode = field(page, '4× anti-aliasing');
  const waitForTarget = (count: number) =>
    page.waitForFunction((samples) => {
      const raw = document.querySelector<HTMLElement>('#metrics')?.dataset.sample;
      if (!raw) return false;
      const stats = JSON.parse(raw);
      return (
        stats.samples === samples &&
        stats.mipLevels === 9 &&
        stats.phase === 'prep' &&
        stats.players === 1 &&
        !!stats.combat &&
        stats.draws > 0
      );
    }, count);
  await waitForTarget(4);
  for (const samples of [1, 4]) {
    const before = (await observed()).hdrSamples.length;
    await mode.setChecked(samples === 4);
    await waitForTarget(samples);
    const fresh = (await observed()).hdrSamples.slice(before);
    assert.ok(fresh.includes(1));
    assert.equal(fresh.includes(4), samples === 4);
  }
  step('checking independent effects controls and switching quality in the same room');
  await effectSettings(page);
  await click(page, 'Back');
  await click(page, 'Resume');
  await page.locator('.hud').waitFor();
  await page.keyboard.press('Tab');
  await page
    .getByText(/Remote build/)
    .first()
    .waitFor();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await page.locator('.waveTitle').getByText(/left/).waitFor();
});
