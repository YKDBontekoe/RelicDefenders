import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { base32 } from '@better-auth/utils/base32';
import { createOTP } from '@better-auth/utils/otp';
import type { Page } from 'playwright-core';
import {
  account,
  button,
  camp,
  click,
  field,
  guest,
  hero,
  origin,
  rename,
  scenario,
  text,
} from './browser.session';

const code = (p: Page) =>
  p.getByText('Friend code', { exact: true }).locator('..').getByRole('button').innerText();
const cookie = (p: Page) =>
  p
    .context()
    .cookies(origin)
    .then((cookies) => cookies.find((c) => c.name.endsWith('session_token')));

async function signOut(p: Page) {
  await click(p, 'Sign out');
  await click(p.locator('.modal'), 'Sign out');
  await button(p, 'Play as guest').waitFor();
  assert.ok(!(await cookie(p)));
  const session = await p.request.get(origin + '/api/auth/get-session');
  assert.ok(session.ok() && (await session.json()) === null);
}

await scenario('Accounts', async (create, step) => {
  const p = await create();
  const email = 'defender' + randomBytes(8).toString('hex') + '@example.test';
  const password = randomBytes(28).toString('base64url');
  const credentials = async (target: Page) => {
    await field(target, 'Email').fill(email);
    await field(target, 'Password').fill(password);
  };
  step('creating a guest and updating the public name');
  await guest(p, 'Dawn');
  await account(p);
  await text(p, 'Guest save');
  await rename(p, 'Stonewarden');
  const original = await code(p);
  const guestCookie = await cookie(p);
  assert.ok(guestCookie?.httpOnly);
  step('linking the guest to a temporary account');
  await click(p, 'Link guest account');
  await credentials(p);
  await click(p, 'Create account');
  await text(p, 'Linked account');
  await text(p, 'Stonewarden');
  assert.ok((await code(p)) === original);
  const linkedCookie = await cookie(p);
  assert.ok(linkedCookie?.httpOnly && linkedCookie.value !== guestCookie.value);
  assert.ok(['Lax', 'Strict'].includes(linkedCookie.sameSite));

  step('enrolling an authenticator and verifying the QR setup');
  await click(p, 'Set up authenticator');
  await p.getByPlaceholder('Current password').fill(password);
  const [setup] = await Promise.all([
    p.waitForResponse(origin + '/api/auth/two-factor/enable'),
    click(p.locator('.modal'), 'Continue'),
  ]);
  const info = (await setup.json()) as { totpURI: string; backupCodes: string[] };
  const uri = new URL(info.totpURI);
  assert.equal(uri.protocol, 'otpauth:');
  const otp = createOTP(base32.decode(uri.searchParams.get('secret')!));
  const image = p.getByAltText('Authenticator QR code');
  await image.waitFor();
  await image.evaluate((img: HTMLImageElement) => img.decode());
  const recovery = p.locator('.safetyCodes span');
  assert.equal(await recovery.count(), info.backupCodes.length);
  const backup = await recovery.first().innerText();
  assert.ok(backup && info.backupCodes.includes(backup));
  await field(p, 'Authenticator code').fill(await otp.totp());
  await click(p, 'Verify');
  await button(p, 'Remove authenticator').waitFor();
  assert.equal(await recovery.count(), 0);

  step('creating separate seasonal progress');
  await p.locator('.realmChoice').filter({ hasText: 'Seasonal' }).click();
  await hero(p, 'Moonrise');
  assert.equal(await p.getByTitle('Dawn', { exact: true }).count(), 0);
  await account(p);
  await text(p, 'Seasonal · Current');
  assert.ok((await code(p)) === original);
  await camp(p);

  step('changing graphics, audio, interface and keyboard settings');
  await click(p, 'Settings');
  await field(p, 'Reduced effects').check();
  await click(p, 'Audio');
  await field(p, 'Mute game audio').check();
  await field(p, 'Master').press('Home');
  await click(p, 'Interface');
  await field(p, 'Minimap on left').check();
  await click(p, 'Keyboard & mouse');
  await click(p, /Interact \/ revive/);
  await p.keyboard.press('j');
  await text(button(p, /Interact \/ revive/), 'J');
  await text(button(p, /Rotate/), 'F');
  await click(p, 'Done');
  await p.reload();
  await click(p, 'Continue');
  await p.getByTitle('Moonrise', { exact: true }).first().waitFor({ state: 'attached' });
  await click(p, 'Settings');
  assert.equal(await field(p, 'Reduced effects').isChecked(), true);
  await click(p, 'Audio');
  assert.equal(await field(p, 'Mute game audio').isChecked(), true);
  assert.equal(await field(p, 'Master').inputValue(), '0');
  await click(p, 'Interface');
  assert.equal(await field(p, 'Minimap on left').isChecked(), true);
  await click(p, 'Keyboard & mouse');
  await text(button(p, /Interact \/ revive/), 'J');
  await click(p, 'Reset bindings');
  await text(button(p, /Interact \/ revive/), 'F');
  await click(p, 'Done');
  await account(p);
  await signOut(p);

  step('signing in from a clean profile with a one-time recovery code');
  const fresh = await create();
  await fresh.goto(origin);
  await click(fresh, 'Sign in');
  await credentials(fresh);
  await click(fresh, 'Sign in');
  await click(fresh, 'Use a recovery code');
  assert.equal(await fresh.locator('.campnav').count(), 0);
  await field(fresh, 'Authenticator code').fill(backup);
  await click(fresh, 'Continue');
  await fresh.locator('.campnav').waitFor();
  await fresh.getByTitle('Dawn', { exact: true }).first().waitFor({ state: 'attached' });
  assert.equal(await fresh.getByTitle('Moonrise', { exact: true }).count(), 0);
  await account(fresh);
  await text(fresh, 'Eternal · Current');
  assert.ok((await code(fresh)) === original);
  await text(fresh, 'Stonewarden');
  await fresh.locator('.realmChoice').filter({ hasText: 'Seasonal' }).click();
  await fresh.getByTitle('Moonrise', { exact: true }).first().waitFor({ state: 'attached' });
  await account(fresh);
  await fresh.getByRole('heading', { name: 'Eternal', exact: true }).click();
  await fresh.getByTitle('Dawn', { exact: true }).first().waitFor({ state: 'attached' });
  await account(fresh);
  await signOut(fresh);

  step('requiring the authenticator again after a recovery login');
  await click(fresh, 'Sign in');
  await credentials(fresh);
  await click(fresh, 'Sign in');
  await field(fresh, 'Authenticator code').waitFor();
  const pending = await fresh.request.get(origin + '/api/auth/get-session');
  assert.ok(pending.ok() && (await pending.json()) === null);
  assert.equal(await fresh.locator('.campnav').count(), 0);
  await field(fresh, 'Authenticator code').fill(await otp.totp());
  await click(fresh, 'Continue');
  await fresh.getByTitle('Dawn', { exact: true }).first().waitFor({ state: 'attached' });
  await account(fresh);
  assert.ok((await code(fresh)) === original);
  await text(fresh, 'Stonewarden');
  step('removing the authenticator and ending the session');
  await click(fresh, 'Remove authenticator');
  await fresh.getByPlaceholder('Current password').fill(password);
  await click(fresh, 'Disable');
  await button(fresh, 'Set up authenticator').waitFor();
  await signOut(fresh);

  step('checking the production guest-only presentation');
  const visitor = await create();
  await visitor.emulateMedia({ reducedMotion: 'reduce' });
  await visitor.route('**/api/release', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), email: false, mail: false, providers: [] },
    });
  });
  await visitor.goto(origin);
  await visitor.getByText(/Guest saves are tied/).waitFor();
  assert.equal(await button(visitor, 'Sign in').count(), 0);
  assert.equal(await visitor.evaluate(() => document.getAnimations().length), 0);
  await click(visitor, 'Field guide');
  await click(visitor, 'Return');
  await click(visitor, 'Play as guest');
  await hero(visitor, 'Daystar');
  assert.equal(await visitor.evaluate(() => document.getAnimations().length), 0);
  assert.equal(await button(visitor, 'Link guest account').count(), 0);
  await click(visitor, 'Guest save');
  await visitor.getByText(/This server accepts guests only/).waitFor();
  assert.equal(await button(visitor, 'Link guest account').count(), 0);
  await click(visitor, 'Sign out');
  await visitor
    .locator('.modal')
    .getByText(/permanently end access/)
    .waitFor();
  await click(visitor.locator('.modal'), 'Cancel');
  await visitor.reload();
  await click(visitor, /^Continue/);
  await visitor.getByTitle('Daystar', { exact: true }).first().waitFor({ state: 'attached' });
});
