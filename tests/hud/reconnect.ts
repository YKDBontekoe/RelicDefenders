import assert from 'node:assert/strict';
import type { HudControls } from './controls';
import type {} from './preview';
import { raidHud } from './fixture';

export async function checkReconnect({ page, width, shot }: HudControls) {
  const data = raidHud().prep;
  data.state.players[1].connected = false;
  await page.evaluate(async (scene) => {
    window.hudChecks.reserve(scene, scene.state.players[1].id);
    await window.hudChecks.show('play', scene);
  }, data);
  const ally = page.locator('.ally').first();
  const status = await ally.textContent();
  assert.match(status!, /Away · \d+s/);
  await page.waitForFunction((previous) => document.querySelector('.ally')?.textContent !== previous, status);
  await shot('party-reconnect');
  console.log('Verified the party reconnect timer at', width);
}
