import assert from 'node:assert/strict';
import { base, out, browser, faults, createPage, button, shot, start } from './browser.driver';
import { trailhead } from './browser.trailhead';

const p = await createPage('founder');
if (process.env.DEBUG_WEBGPU) p.setDefaultTimeout(180000);
const choose = (name: string | RegExp) => button(p, name).click();
const management = p.getByRole('complementary', { name: 'Castle management' });
const page = (label: string) => management.getByLabel('Castle records').selectOption({ label });
const position = p.locator('.fieldPlacement');
async function enter() {
  await start(p, base, 'Founder', 'Huntress');
  await trailhead(p);
  await p.keyboard.press('b');
  await position.waitFor();
  await shot(p, 'castle-territory', 1400);
  assert.equal(await position.getAttribute('data-placement'), 'valid');
  await choose(/Place core/);
  await position.waitFor({ state: 'detached' });
  await button(p, /Prepare siege/).waitFor();
  await shot(p, 'castle-core', 1400);
}
async function flank() {
  await p.keyboard.press('b');
  await position.filter({ hasText: 'Curtain wall' }).waitFor();
  await p.keyboard.press('r');
  await position.filter({ hasText: 'Ballista' }).filter({ hasText: 'Flank' }).waitFor();
  await choose('Placement tools');
  const rotation = button(p, 'Rotate piece');
  const angle = async () => {
    const degrees = (await rotation.innerText()).match(/(\d+)°/);
    assert.ok(degrees);
    return Number(degrees[1]);
  };
  const first = await angle();
  await choose(/Add/);
  await position.filter({ hasText: 'Order 1' }).waitFor();
  const second = await angle();
  assert.equal(second, (first + 180) % 360);
  await shot(p, 'castle-flanks', 450);
  await p.keyboard.press('j');
  await rotation.filter({ hasText: new RegExp('^' + ((second + 15) % 360) + '°') }).waitFor();
  assert.equal(await angle(), (second + 15) % 360);
  await choose('Cancel construction');
  await position.waitFor({ state: 'detached' });
  await button(p, /Prepare siege/).waitFor();
  console.log('The two ballistas faced opposite approaches. Manual rotation continued from the preview.');
}
async function wall() {
  await p.keyboard.press('b');
  await position.filter({ hasText: 'Curtain wall' }).waitFor();
  await choose('Placement tools');
  const snap = button(p, 'Change snap');
  for (const mode of ['Free', 'Edge', 'Foundation', 'Grid']) {
    await p.keyboard.press('g');
    await snap.filter({ hasText: mode }).waitFor();
  }
  await choose(/Continuous/);
  await choose(/Add/);
  await choose(/Add/);
  await shot(p, 'castle-line');
  await choose(/Order 2/);
  await position.waitFor({ state: 'detached' });
  await p.keyboard.press('t');
  await page('Builders');
  await shot(p, 'castle-builders');
  await page('Overview');
  await p.locator('.fieldLine').filter({ hasText: 'Tier 1' }).nth(1).waitFor();
  assert.match(await management.locator('header').innerText(), /276/);
  await page('Blueprints');
  await p.getByLabel('Design name').fill('North wall');
  await choose('Save layout');
  await choose('North wall');
  await shot(p, 'castle-plans');
  await page('Defenses');
  await shot(p, 'castle-defenses');
  await choose('Close castle');
  await shot(p, 'castle-finished', 1100);
}
async function revisit() {
  await p.keyboard.press('Escape');
  await choose('Return to camp');
  await p.locator('.campnav').waitFor();
  await trailhead(p);
  await p.keyboard.press('t');
  await management.waitFor();
  assert.equal(await p.locator('.fieldLine').filter({ hasText: 'Curtain wall' }).count(), 2);
  assert.match(await management.locator('header').innerText(), /276/);
  await shot(p, 'castle-return');
}
try {
  await enter();
  await flank();
  await wall();
  await revisit();
  assert.deepEqual(faults, []);
  console.log(
    'Founded a castle, paid for two adjacent walls and confirmed the saved layout and wallet after returning.',
  );
} catch (error) {
  console.error(
    await p
      .locator('.notices')
      .innerText({ timeout: 1500 })
      .catch(() => ''),
    faults,
  );
  await p.screenshot({ path: out + '/castle-error.png' }).catch(() => {});
  throw error;
} finally {
  await browser.close();
}
