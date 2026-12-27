import { useState } from 'preact/hooks';
import {
  ArrowRight,
  ChevronLeft,
  FingerprintPattern,
  Maximize,
  Minimize,
  ShieldCheck,
  BookOpen,
  Settings,
  User,
  Volume2,
  VolumeX,
} from 'lucide-preact';
import { signInWithPasskey, supportsPasskeys } from '../passkeys';
import { PasswordField } from './password';
import { adjust, settings } from '../settings';
import { canFullscreen, fullscreen, toggleFullscreen, touchUI } from '../play/touchViewport';
import {
  busy,
  canLinkAccount,
  go,
  gpu,
  gpuMessage,
  user,
  request,
  updateSession,
  release,
  run,
  toast,
  invitation,
} from '../store';
import { Button, Crest, IconButton, Rule } from './common';
import { Preview } from './preview';
export function Embers() {
  return (
    <div class="embers" aria-hidden>
      {Array.from({ length: 36 }, (_, i) => (
        <i
          style={{
            left: ((i * 17.4) % 103) + '%',
            animationDelay: -((i * 7) % 13) + 's',
            animationDuration: 7 + ((i * 2) % 9) + 's',
            width: 1 + (i % 3) + 'px',
          }}
        />
      ))}
    </div>
  );
}
export function Login({
  enter,
  account = false,
  close,
}: {
  enter: () => Promise<void>;
  account?: boolean;
  close?: () => void;
}) {
  const [mode, setMode] = useState<'start' | 'sign' | 'register' | 'code'>(account ? 'register' : 'start');
  const [username, setUsername] = useState(''),
    [password, setPassword] = useState(''),
    [code, setCode] = useState('');
  const [recovery, setRecovery] = useState(false);
  const supported = gpu.value === 'ready';
  const auth = release.value;
  const player = user.value;
  const pending = invitation().room;
  const disabled = !supported || !auth || !!busy.value;
  const registering = mode === 'register';
  const passkey = auth?.passkey && !player && !account && supportsPasskeys();
  const switchMode = (next: 'start' | 'register' | 'sign') => {
    setPassword('');
    setRecovery(false);
    setCode('');
    setMode(next);
  };
  const start = (guest = false) =>
    run('Gathering the party', async () => {
      if (guest) await request('auth/sign-in/anonymous', {});
      await enter();
    });
  const signInPasskey = () =>
    void run('Waiting for your passkey', async () => {
      await signInWithPasskey();
      await enter();
    });
  const submit = () =>
    run('Checking account', async () => {
      if (mode === 'code') {
        await request(recovery ? 'auth/two-factor/verify-backup-code' : 'auth/two-factor/verify-totp', {
          code: code.trim(),
          trustDevice: false,
        });
      } else {
        const data = await request<{ twoFactorRedirect?: boolean }>(
          registering ? 'auth/sign-up/username' : 'auth/sign-in/username',
          { username: username.trim(), password, ...(account && registering ? { linkGuest: true } : {}) },
        );
        setPassword('');
        if (data.twoFactorRedirect) {
          setMode('code');
          return;
        }
      }
      if (account) {
        const linked = await updateSession();
        if (!linked || linked.isAnonymous)
          throw Error('Linking did not finish. Stay signed in and try again.');
        toast('Account linked');
        close?.();
        return;
      }
      await enter();
    });
  const oauth = (provider: string) =>
    run('Opening ' + provider, async () => {
      const { url } = await request<{ url: string }>('auth/sign-in/social', {
        provider,
        callbackURL: location.href,
      });
      location.assign(url);
    });
  return (
    <main class={'login ' + (account ? 'account' : '')}>
      <Embers />
      <Preview />
      <div class="corner">
        {touchUI.value && canFullscreen.value && (
          <IconButton
            title={fullscreen.value ? 'Exit fullscreen' : 'Fullscreen'}
            onClick={() => void toggleFullscreen()}
          >
            {fullscreen.value ? <Minimize /> : <Maximize />}
          </IconButton>
        )}
        <IconButton
          title={settings.value.mute ? 'Unmute' : 'Mute'}
          onClick={() => adjust({ mute: !settings.value.mute })}
        >
          {settings.value.mute ? <VolumeX /> : <Volume2 />}
        </IconButton>
        <IconButton title="Settings" onClick={() => go('settings')}>
          <Settings />
        </IconButton>
      </div>
      <section class="sign">
        <div class={'brand ' + (mode !== 'start' ? 'short' : '')}>
          <div class="wings">
            <Crest />
          </div>
          <h1>
            <span>Relic</span>
            <span>Defenders</span>
          </h1>
          <Rule />
        </div>
        {gpu.value === 'unsupported' || gpu.value === 'lost' ? (
          <div class="callout">
            <h2>{gpu.value === 'lost' ? 'Graphics interrupted' : 'WebGPU required'}</h2>
            <p>{gpuMessage.value}</p>
            <Button accent="gold" onClick={() => location.reload()}>
              Retry
            </Button>
          </div>
        ) : !supported || !auth ? (
          <div class="check" role="status">
            {gpuMessage.value || 'Checking WebGPU…'}
            {gpuMessage.value && <Button onClick={() => location.reload()}>Retry</Button>}
          </div>
        ) : mode === 'start' ? (
          <div class="loginActions">
            {pending && <div class="kicker">Party invitation waiting</div>}
            <Button accent="gold" class="enter" disabled={disabled} onClick={() => void start(!player)}>
              {player ? <ShieldCheck /> : <User />}
              <span>
                {player ? (pending ? 'Join party' : 'Continue') : pending ? 'Join as guest' : 'Play as guest'}
              </span>
              <ArrowRight />
            </Button>
            {player ? (
              <div class="row between">
                <span>{player.isAnonymous ? 'Guest' : player.name}</span>
                <Button accent="bare" onClick={() => go('account')}>
                  Account
                </Button>
              </div>
            ) : canLinkAccount.value ? (
              <>
                <div class="loginOptions">
                  <Button class="enter secondary" onClick={() => switchMode('sign')}>
                    Sign in
                  </Button>
                  {auth.username && (
                    <Button class="enter secondary" onClick={() => switchMode('register')}>
                      Create account
                    </Button>
                  )}
                </div>
                {passkey && (
                  <Button class="passkeyLogin" accent="bare" onClick={signInPasskey}>
                    <FingerprintPattern /> Sign in with passkey
                  </Button>
                )}
              </>
            ) : (
              <p class="guestNotice">
                Guest saves are tied to this browser. Clearing site data removes access to your heroes.
              </p>
            )}
          </div>
        ) : (
          <form
            class="authForm"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <div class="authTitle">
              <IconButton
                title="Back"
                onClick={() => (account ? close?.() : switchMode(mode === 'code' ? 'sign' : 'start'))}
              >
                <ChevronLeft />
              </IconButton>
              <h2>
                {mode === 'code'
                  ? 'Authenticator'
                  : registering
                    ? account
                      ? 'Save your progress'
                      : 'Create account'
                    : 'Sign in'}
              </h2>
            </div>
            {account && <p>Keep your guest progress on a new account. Existing saves stay separate.</p>}
            {mode === 'code' ? (
              <>
                <input
                  aria-label="Authenticator code"
                  placeholder={recovery ? 'One-time recovery code' : 'Six-digit code'}
                  inputMode={recovery ? 'text' : 'numeric'}
                  autoComplete="one-time-code"
                  value={code}
                  required
                  onInput={(e) => setCode(e.currentTarget.value)}
                />
                <Button type="submit" accent="gold" disabled={disabled}>
                  Continue <ArrowRight />
                </Button>
                <Button
                  accent="bare"
                  onClick={() => {
                    setRecovery(!recovery);
                    setCode('');
                  }}
                >
                  {recovery ? 'Use authenticator' : 'Use a recovery code'}
                </Button>
              </>
            ) : (
              <>
                {auth.username && (
                  <>
                    <input
                      aria-label="Username"
                      type="text"
                      name="username"
                      placeholder="Username"
                      autoComplete="username"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellcheck={false}
                      required
                      maxLength={24}
                      pattern={registering ? '[A-Za-z][A-Za-z0-9_]{2,23}' : undefined}
                      aria-describedby={registering ? 'username-help' : undefined}
                      value={username}
                      onInput={(e) => setUsername(e.currentTarget.value)}
                    />
                    {registering && (
                      <small id="username-help">
                        Use 3–24 letters, numbers or underscores. Start with a letter.
                      </small>
                    )}
                    <PasswordField
                      key={mode}
                      label="Password"
                      value={password}
                      change={setPassword}
                      newPassword={registering}
                    />
                    {registering && <small>Use 10–128 characters.</small>}
                    <Button type="submit" accent="gold" disabled={disabled}>
                      {registering ? 'Create account' : 'Sign in'} <ArrowRight />
                    </Button>
                  </>
                )}
                {passkey && !registering && (
                  <Button onClick={signInPasskey}>
                    <FingerprintPattern /> Sign in with passkey
                  </Button>
                )}
                {auth.providers.map((provider) => (
                  <Button key={provider} onClick={() => void oauth(provider)}>
                    Continue with {provider === 'google' ? 'Google' : 'Discord'}
                  </Button>
                ))}
                {!account && auth.username && (
                  <Button accent="bare" onClick={() => switchMode(registering ? 'sign' : 'register')}>
                    {registering ? 'Sign in' : 'Create an account'}
                  </Button>
                )}
              </>
            )}
          </form>
        )}
      </section>
      <footer>
        {supported && mode === 'start' && (
          <button onClick={() => go('help')}>
            <BookOpen /> Field guide
          </button>
        )}
        <span>V0.1</span>
      </footer>
    </main>
  );
}
