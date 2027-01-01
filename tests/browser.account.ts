import { firstPatch, reloadSignedIn } from './browser.chrome';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { base32 } from '@better-auth/utils/base32';
import { createOTP } from '@better-auth/utils/otp';
import type { Page } from 'playwright-core';
import type { Profile } from '../packages/progression/types';
import { checkRevokedPasskey, registerPasskey, removePasskey } from './browser.passkey';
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

async function save(p: Page) {
  const response = await p.request.post(origin + '/api/session', { data: { realm: 'eternal' } });
  assert.ok(response.ok());
  const { profile } = (await response.json()) as { profile: Profile };
  const { id, name, heroes, deck, items, money, pets } = profile;
  assert.ok(heroes.length && items.length);
  return { id, name, heroes, deck, items, money, pets };
}

async function credentials(p: Page, username: string, password: string, touch = false) {
  for (const [label, value] of Object.entries({ Username: username, Password: password })) {
    const input = field(p, label);
    if (touch) {
      // Keep focus on the password while tapping Submit. Moving it in advance
      // would miss a resize that can move that button during a tap.
      await input.tap();
      await p.keyboard.type(value);
    } else await input.fill(value);
  }
  assert.equal(await p.locator('input[type=email]').count(), 0);
}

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
  const username = 'Dawn_' + randomBytes(7).toString('hex');
  const password = randomBytes(28).toString('base64url');
  step('creating a guest and updating the public name');
  await guest(p, 'Dawn');
  await account(p);
  await text(p, 'Guest save');
  assert.equal(await button(p, 'Add passkey').count(), 0);
  await rename(p, 'Stonewarden');
  const original = await code(p);
  const progress = await save(p);
  assert.equal(progress.name, 'Stonewarden');
  const guestCookie = await cookie(p);
  assert.ok(guestCookie?.httpOnly);
  step('linking a username and password without changing the hero, gear or public name');
  await click(p, 'Link guest account');
  await credentials(p, username, password);
  await click(p, 'Create account');
  await text(p, 'Linked account');
  await text(p, 'Stonewarden');
  assert.ok((await code(p)) === original);
  assert.deepEqual(await save(p), progress);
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
  assert.ok(decodeURIComponent(uri.pathname).endsWith(':' + username));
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

  step('registering and renaming a discoverable passkey');
  const usePasskey = await registerPasskey(p, username);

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
  // The software preset starts with reduced effects enabled. Always exercise a change.
  const reduced = field(p, 'Reduced effects');
  const expectedReduced = !(await reduced.isChecked());
  await reduced.setChecked(expectedReduced);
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
  await camp(p);
  step('returning directly to the signed-in seasonal camp with saved preferences');
  await reloadSignedIn(p, 'camp');
  await p.getByTitle('Moonrise', { exact: true }).first().waitFor({ state: 'attached' });
  await click(p, 'Settings');
  assert.equal(await reduced.isChecked(), expectedReduced);
  await click(p, 'Audio');
  assert.equal(await field(p, 'Mute game audio').isChecked(), true);
  assert.equal(await field(p, 'Master').inputValue(), '0');
  await click(p, 'Interface');
  assert.equal(await field(p, 'Minimap on left').isChecked(), true);
  await click(p, 'Keyboard & mouse');
  await field(p, 'Find action').fill(' j ');
  await text(button(p, /Interact \/ revive/), 'J');
  assert.equal(await button(p, /Rotate/).count(), 0, 'Search follows the reassigned key');
  await field(p, 'Find action').fill('');
  await click(p, 'Reset bindings');
  await text(button(p, /Interact \/ revive/), 'F');
  await camp(p);
  await account(p);
  await signOut(p);
  await p.close();

  step('signing in with a verified passkey in a fresh profile and checking the guest inventory');
  const device = await create();
  await usePasskey(device);
  await device.getByTitle('Dawn', { exact: true }).first().waitFor({ state: 'attached' });
  await account(device);
  assert.ok((await code(device)) === original);
  assert.deepEqual(await save(device), progress);
  await button(device, 'Remove authenticator').waitFor();
  step('removing the passkey and checking sign-in is refused on the same device');
  await removePasskey(device);
  await signOut(device);
  await checkRevokedPasskey(device);
  await device.close();

  step('signing in with a differently cased username and a one-time recovery code');
  const fresh = await create();
  await fresh.goto(origin);
  await click(fresh, 'Sign in');
  await credentials(fresh, username.toUpperCase(), password);
  await click(fresh, 'Sign in');
  await click(fresh, 'Use a recovery code');
  assert.equal(await fresh.locator('.campnav').count(), 0);
  await field(fresh, 'Authenticator code').fill(backup);
  await click(fresh, 'Continue');
  await fresh.locator('.campnav').waitFor();
  await fresh.getByTitle('Dawn', { exact: true }).first().waitFor({ state: 'attached' });
  assert.equal(await fresh.getByTitle('Moonrise', { exact: true }).count(), 0);
  await account(fresh);
  assert.deepEqual(await save(fresh), progress);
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
  await credentials(fresh, username, password);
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
  step('changing the password and keeping the same player identity');
  const replacement = randomBytes(28).toString('base64url');
  await click(fresh, 'Change password');
  await field(fresh, 'Current password').fill(password);
  await field(fresh, 'New password').fill(replacement);
  await field(fresh, 'Confirm password').fill(replacement);
  await click(fresh, 'Save password');
  await fresh.locator('.modal').waitFor({ state: 'hidden' });
  await signOut(fresh);
  await fresh.close();

  step('using the new password on a phone without passkey support');
  const phone = await create({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  await phone.addInitScript(() => {
    Reflect.deleteProperty(window, 'PublicKeyCredential');
  });
  await phone.goto(origin);
  await button(phone, 'Sign in').waitFor();
  assert.equal(await button(phone, 'Sign in with passkey').count(), 0);
  await button(phone, 'Sign in').tap();
  await credentials(phone, username, replacement, true);
  await button(phone, 'Sign in').tap();
  await phone.locator('.campnav').waitFor();
  await account(phone);
  await text(phone, 'Passkeys are unavailable in this browser.');
  assert.equal(await button(phone, 'Add passkey').count(), 0);
  assert.deepEqual(await save(phone), progress);
  await signOut(phone);

  step('creating an account directly with a separate public profile name');
  const other = 'Hero_' + randomBytes(6).toString('hex');
  await button(phone, 'Create account').tap();
  await credentials(phone, other, randomBytes(28).toString('base64url'), true);
  await button(phone, 'Create account').tap();
  await click(phone, 'Customize');
  await phone.locator('.heroform input[maxlength]').fill('Skylark');
  await click(phone, 'Class');
  await click(phone, 'Enter camp');
  await phone.locator('.campnav').waitFor();
  await firstPatch(phone);
  const separate = await save(phone);
  assert.ok(separate.id !== progress.id && !separate.name.toLowerCase().includes(other.toLowerCase()));
  await phone.close();

  step('checking the guest-only presentation on servers without a sign-in method');
  const visitor = await create();
  await visitor.emulateMedia({ reducedMotion: 'reduce' });
  await visitor.route('**/api/release', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), username: false, passkey: false, providers: [] },
    });
  });
  await visitor.goto(origin);
  await visitor.getByText(/Guest saves are tied/).waitFor();
  assert.equal(await button(visitor, 'Sign in').count(), 0);
  assert.equal(await button(visitor, 'Create account').count(), 0);
  assert.equal(await button(visitor, 'Sign in with passkey').count(), 0);
  assert.equal(await visitor.evaluate(() => document.getAnimations().length), 0);
  await click(visitor, 'Field guide');
  await click(visitor, 'Return');
  await click(visitor, 'Play as guest');
  await hero(visitor, 'Daystar');
  await firstPatch(visitor);
  assert.equal(await visitor.evaluate(() => document.getAnimations().length), 0);
  assert.equal(await button(visitor, 'Link guest account').count(), 0);
  await account(visitor);
  await visitor.getByText(/This server accepts guests only/).waitFor();
  assert.equal(await button(visitor, 'Link guest account').count(), 0);
  await click(visitor, 'Sign out');
  await visitor
    .locator('.modal')
    .getByText(/permanently end access/)
    .waitFor();
  await click(visitor.locator('.modal'), 'Cancel');
  await reloadSignedIn(visitor, 'camp');
  await visitor.getByTitle('Daystar', { exact: true }).first().waitFor({ state: 'attached' });

  step('returning as a guest after registration becomes available and trying an occupied username');
  const prior = await save(visitor);
  await visitor.unroute('**/api/release');
  await visitor.reload();
  await account(visitor);
  await click(visitor, 'Link guest account');
  const chosen = randomBytes(28).toString('base64url');
  await credentials(visitor, username.toLowerCase(), chosen);
  const [duplicate] = await Promise.all([
    visitor.waitForResponse(origin + '/api/auth/sign-up/username'),
    click(visitor, 'Create account'),
  ]);
  assert.ok(duplicate.status() >= 400 && duplicate.status() < 500);
  const stillGuest = await visitor.request.get(origin + '/api/auth/get-session');
  assert.ok(stillGuest.ok() && (await stillGuest.json()).user.isAnonymous);
  assert.deepEqual(await save(visitor), prior);
  step('retrying with an available username and preserving the original guest save');
  await credentials(visitor, 'Vale_' + randomBytes(6).toString('hex'), chosen);
  await click(visitor, 'Create account');
  await text(visitor, 'Linked account');
  assert.deepEqual(await save(visitor), prior);
});
