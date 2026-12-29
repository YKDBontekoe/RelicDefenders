import assert from 'node:assert/strict';
import { click, field, guest, scenario } from './browser.session';

interface Observation {
  hdrSamples: number[];
  brushLevels: number[];
  anisotropic: number;
}
type Evidence = Window & { gpuEvidence: Observation };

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
  await click(page, 'Start mission');
  await page.locator('.hud').waitFor();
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
  await click(page, 'Done');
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
