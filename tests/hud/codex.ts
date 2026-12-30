import assert from 'node:assert/strict';
import type { HudControls } from './controls';
import type {} from './preview';
import { raidHud } from './fixture';

export async function checkCodex({ page, width, shot, press }: HudControls) {
  const data = raidHud().prep;
  const { owner } = data;
  const prior = structuredClone(owner);
  prior.collection = [];
  owner.collection = ['Weapons-1', 'Weapons-2'];
  const journal = () => page.evaluate((scene) => window.hudChecks.show('codex', scene), { ...data, prior });
  await journal();
  const badge = page.locator('.newDiscovery');
  assert.equal(await badge.count(), 2);
  await press(badge.first());
  await page.evaluate((scene) => window.hudChecks.show('inventory', scene), data);
  await journal();
  assert.equal(await badge.count(), 1);
  await shot('codex-discoveries');
  console.log('Verified Codex discovery badges at', width);
}
