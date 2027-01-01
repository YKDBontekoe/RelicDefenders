import { Dialog } from './common/dialog';
import { batch } from '@preact/signals';
import { useState } from 'preact/hooks';
import { Clock, Copy, Globe2, Hourglass, LogOut, ShieldCheck, Trophy, Link2, KeyRound } from 'lucide-preact';
import { startChoice } from '../../../packages/contracts';
import { rememberRealm } from '../preferences';
import type { Realm } from '../../../packages/progression';
import {
  act,
  ask,
  back,
  canLinkAccount,
  copy,
  destination,
  editId,
  go,
  inspected,
  previousRoom,
  profile,
  realm,
  refresh,
  release,
  request,
  run,
  selected,
  snap,
  social,
  toast,
  updateSession,
  updateSocial,
  user,
  working,
  fail,
} from '../store';
import { Button, Crest, Head, Panel, Rule, Shell } from './common';
import { Login } from './login';
import { Passkeys, PasskeyEditor, PasswordEditor, type PasskeyEdit } from './accountAccess';
import './accountAccess.css';

type Factor = { totpURI: string; backupCodes: string[] };
function FactorSetup({ close }: { close: () => void }) {
  const enabled = user.value?.twoFactorEnabled;
  const [secret, setSecret] = useState(''),
    [code, setCode] = useState(''),
    [setup, setSetup] = useState<Factor>(),
    [qr, setQr] = useState('');
  function submit() {
    void run('Updating authentication', async () => {
      if (!enabled && !setup) {
        const info = await request<Factor>('auth/two-factor/enable', { password: secret });
        setSecret('');
        setQr(await (await import('qrcode')).toDataURL(info.totpURI, { width: 384, margin: 2 }));
        setSetup(info);
        return;
      }
      if (enabled) await request('auth/two-factor/disable', { password: secret });
      else await request('auth/two-factor/verify-totp', { code });
      await updateSession();
      toast(enabled ? 'Authenticator removed' : 'Authenticator enabled');
      close();
    });
  }
  return (
    <Dialog title={enabled ? 'Remove authenticator' : 'Protect your account'}>
      <form
        class="stack"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {setup ? (
          <>
            <p>
              Scan the QR code in your authenticator app. Store these single-use recovery codes somewhere safe
              before continuing.
            </p>
            <img class="authQr" src={qr} alt="Authenticator QR code" />
            <code class="safetyCodes">
              {setup.backupCodes.map((v) => (
                <span>{v}</span>
              ))}
            </code>
            <Button onClick={() => void copy(setup.backupCodes.join('\n'))}>
              <Copy />
              Copy recovery codes
            </Button>
            <input
              aria-label="Authenticator code"
              placeholder="Six-digit code"
              inputMode="numeric"
              required
              autoComplete="one-time-code"
              onInput={(e) => setCode(e.currentTarget.value)}
              value={code}
            />
          </>
        ) : (
          <>
            <p>
              Confirm your password to{' '}
              {enabled
                ? 'turn off two-step verification.'
                : 'set up two-step verification with an authenticator app.'}
            </p>
            <input
              type="password"
              placeholder="Current password"
              required
              autoComplete="current-password"
              onInput={(e) => setSecret(e.currentTarget.value)}
              value={secret}
            />
          </>
        )}
        <div class="row end">
          <Button data-pad-dismiss="" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" accent="gold">
            {enabled ? 'Disable' : setup ? 'Verify' : 'Continue'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
async function changeRealm(next: Realm) {
  const prior = realm.peek();
  if (prior === next || snap.peek() || previousRoom.peek() || working.peek()) return;
  await run('Opening realm', async () => {
    realm.value = next;
    try {
      const p = await refresh();
      rememberRealm(next);
      batch(() => {
        social.value = null;
        inspected.value = null;
        selected.value = p.deck[0] || '';
        editId.value = '';
        destination.value = startChoice();
        go(p.heroes.length ? 'camp' : 'create', true);
      });
      void updateSocial().catch(fail);
    } catch (e) {
      realm.value = prior;
      throw e;
    }
  });
}
function signOut() {
  ask(
    'Sign out of this account?',
    user.peek()?.isAnonymous
      ? canLinkAccount.peek()
        ? 'This guest save is tied to this browser. You will lose access when you sign out. Link it to an account first to keep it.'
        : 'Signing out will permanently end access to this guest save. This server has no other sign-in method.'
      : 'Your characters and equipment will be here when you return.',
    'Sign out',
    () =>
      void run('Signing out', async () => {
        await request('auth/sign-out', {});
        location.replace(location.origin + '/');
      }),
  );
}
function ProfileLinks({ code }: { code: string }) {
  return (
    <>
      <div class="row between">
        <span>Friend code</span>
        <Button onClick={() => void copy(code)}>
          <Copy />
          {code}
        </Button>
      </div>
      <div class="row between">
        <span>Playtime</span>
        <Button onClick={() => go('playtime')}>
          <Hourglass />
          View playtime
        </Button>
      </div>
    </>
  );
}
export function Account() {
  const u = user.value,
    p = profile.value;
  const [name, rename] = useState(p?.name || ''),
    [link, showLink] = useState(false),
    [totp, showTotp] = useState(false),
    [password, changePassword] = useState(false),
    [passkey, editPasskey] = useState<PasskeyEdit>(),
    [keyRevision, loadKeys] = useState(0);
  const username = u?.displayUsername || u?.username;
  if (!u) return <Login enter={async () => back()} />;
  if (link)
    return (
      <Login
        account
        enter={async () => {}}
        close={() => {
          showLink(false);
          if (profile.peek()) void refresh().catch(fail);
        }}
      />
    );
  return (
    <Shell title="Account" class="dark systemScreen" panes={['Account', 'Realms']}>
      <Panel class="grow">
        <div class="scroll stack grow">
          <div class="accountMain">
            <Crest />
            <div class="stack tight grow">
              <div class="kicker">{u.isAnonymous ? 'Guest save' : 'Linked account'}</div>
              <h2>{p?.name || u.name}</h2>
              <p>
                {u.isAnonymous
                  ? 'Access tied to this browser session'
                  : username
                    ? 'Sign-in username · ' + username
                    : 'Linked sign-in provider'}
              </p>
              {p?.achievements.includes('collection-25') && (
                <span class="honey">
                  <Trophy /> Wayfinder
                </span>
              )}
            </div>
          </div>
          {p && (
            <>
              <Head>Public profile</Head>
              <form
                class="row"
                onSubmit={(e) => {
                  e.preventDefault();
                  void act({ type: 'name', name: name.trim() }, 'Display name saved');
                }}
              >
                <input
                  aria-label="Display name"
                  class="grow"
                  maxLength={24}
                  value={name}
                  onInput={(e) => rename(e.currentTarget.value)}
                  required
                />
                <Button type="submit" disabled={p.name === name.trim() || working.value}>
                  Save name
                </Button>
              </form>
              <ProfileLinks code={p.code} />
              <Rule />
            </>
          )}
          <Head>Account security</Head>
          {u.isAnonymous ? (
            canLinkAccount.value ? (
              <>
                <p>
                  Link your profile before clearing browser data or switching devices. Your heroes, gear and
                  friend code stay with you.
                </p>
                <Button accent="gold" disabled={!!snap.value} onClick={() => showLink(true)}>
                  <Link2 />
                  Link guest account
                </Button>
              </>
            ) : (
              <p>
                This server accepts guests only. Keep using this browser profile. Signing out, clearing site
                data or closing a private window can end access to your heroes and gear.
              </p>
            )
          ) : (
            <>
              {release.value?.passkey && <Passkeys key={keyRevision} edit={editPasskey} />}
              {release.value?.username && username && (
                <div class="accountActions">
                  <Button disabled={!!snap.value} onClick={() => changePassword(true)}>
                    <KeyRound />
                    Change password
                  </Button>
                  <Button disabled={!!snap.value} onClick={() => showTotp(true)}>
                    <ShieldCheck />
                    {u.twoFactorEnabled ? 'Remove authenticator' : 'Set up authenticator'}
                  </Button>
                </div>
              )}
            </>
          )}
          {snap.value && <p>Leave your party to change this account.</p>}
        </div>
        <Button onClick={signOut} disabled={!!snap.value}>
          <LogOut />
          Sign out
        </Button>
      </Panel>
      <Panel class="grow" kicker="Progression" title="Realms">
        <div class="scroll stack grow">
          <p>
            Heroes, resources and trading stay separate. Both realms share your collection and cosmetic
            unlocks.
          </p>
          {(['eternal', 'seasonal'] as Realm[]).map((r) => {
            const active = r === realm.value,
              seasonal = r === 'seasonal';
            return (
              <button
                class="listrow realmChoice"
                disabled={!p || active || !!snap.value || !!previousRoom.value || working.value}
                aria-pressed={active}
                onClick={() => void changeRealm(r)}
              >
                {seasonal ? <Clock /> : <Globe2 />}
                <div>
                  <h3>
                    {seasonal ? 'Seasonal' : 'Eternal'} {active ? ' · Current' : ''}
                  </h3>
                  <p>
                    {seasonal
                      ? 'Start fresh each season. At season end your heroes and owned items move to Eternal. Excess gear goes into storage.'
                      : 'A permanent home for your heroes and gear. Progress continues across seasons.'}
                  </p>
                </div>
              </button>
            );
          })}
          {previousRoom.value && <small>Rejoin and leave your current party before changing realms.</small>}
          {p ? (
            <>
              <Rule />
              <Head>{p.realm === 'eternal' ? 'Eternal' : p.season}</Head>
              <div class="row between">
                <span>Heroes</span>
                <b>{p.heroes.length} / 24</b>
              </div>
              <div class="row between">
                <span>Account mastery</span>
                <b>{p.mastery}</b>
              </div>
              <div class="row between">
                <span>Achievements</span>
                <b>{p.achievements.length}</b>
              </div>
              <div class="row between">
                <span>Companions</span>
                <b>{p.pets.length}</b>
              </div>
            </>
          ) : (
            <p>Continue into the game to change realms and update your profile.</p>
          )}
        </div>
        <Button onClick={back}>Return</Button>
      </Panel>
      {passkey && (
        <PasskeyEditor
          item={passkey}
          close={(updated) => {
            editPasskey(undefined);
            if (updated) loadKeys((n) => n + 1);
          }}
        />
      )}
      {password && <PasswordEditor close={() => changePassword(false)} />}
      {totp && <FactorSetup close={() => showTotp(false)} />}
    </Shell>
  );
}
