import { useState } from 'preact/hooks';
import {
  ArrowRight,
  ChevronLeft,
  Maximize,
  Minimize,
  ShieldCheck,
  BookOpen,
  Settings,
  User,
  Volume2,
  VolumeX,
} from 'lucide-preact';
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
  const [mode, setMode] = useState<'start' | 'sign' | 'register' | 'code' | 'reset' | 'request' | 'verify'>(
    new URLSearchParams(location.search).has('token') ? 'reset' : account ? 'register' : 'start',
  );
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [code, setCode] = useState('');
  const [recovery, setRecovery] = useState(false);
  const supported = gpu.value === 'ready';
  const auth = release.value;
  const player = user.value;
  const pending = invitation().room;
  const disabled = !supported || !auth || !!busy.value;
  const start = (guest = false) =>
    run('Gathering the party', async () => {
      if (guest) await request('auth/sign-in/anonymous', {});
      await enter();
    });
  const submit = () =>
    run('Checking account', async () => {
      const callbackURL = location.origin + location.pathname + location.search;
      const data = await request<{ twoFactorRedirect?: boolean; user?: SessionUser; token?: string }>(
        'auth/' +
          {
            sign: 'sign-in/email',
            register: 'sign-up/email',
            code: recovery ? 'two-factor/verify-backup-code' : 'two-factor/verify-totp',
            reset: 'reset-password',
            request: 'request-password-reset',
            start: 'sign-in/anonymous',
            verify: 'send-verification-email',
          }[mode],
        mode === 'code'
          ? { code: code.trim(), trustDevice: false }
          : mode === 'reset'
            ? { newPassword: password, token: new URLSearchParams(location.search).get('token') }
            : mode === 'request'
              ? { email, redirectTo: location.origin }
              : mode === 'verify'
                ? { email, callbackURL }
                : {
                    email,
                    password,
                    callbackURL,
                    ...(mode === 'register'
                      ? {
                          name:
                            email
                              .split('@')[0]
                              .replace(/[^a-zA-Z0-9]/g, '')
                              .slice(0, 20) || 'Defender',
                        }
                      : {}),
                  },
      );
      if (data.twoFactorRedirect) {
        setMode('code');
        return;
      }
      if (mode === 'request' || mode === 'verify' || (mode === 'register' && !data.token && auth?.mail)) {
        toast('Check your email to continue in this browser.');
        setMode('sign');
        return;
      }
      if (mode === 'reset') {
        history.replaceState(null, '', '/');
        toast('Password updated. Sign in to continue.');
        setMode('sign');
        return;
      }
      await updateSession();
      if (account) {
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
              <Button class="enter secondary" onClick={() => setMode('sign')}>
                Sign in
              </Button>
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
            <div class="row between">
              <IconButton title="Back" onClick={() => (account ? close?.() : setMode('start'))}>
                <ChevronLeft />
              </IconButton>
              <h2>
                {
                  {
                    sign: 'Sign in',
                    register: account ? 'Save your progress' : 'Create account',
                    code: 'Authenticator',
                    reset: 'New password',
                    request: 'Reset password',
                    verify: 'Verify email',
                  }[mode]
                }
              </h2>
              <span />
            </div>
            {account && (
              <p>Link your guest save to a new account. Existing accounts keep their own progress.</p>
            )}
            {auth.email && (
              <>
                {mode !== 'code' && mode !== 'reset' && (
                  <input
                    aria-label="Email"
                    type="email"
                    placeholder="Email address"
                    autoComplete="email"
                    required
                    value={email}
                    onInput={(e) => setEmail(e.currentTarget.value)}
                  />
                )}
                {mode === 'code' ? (
                  <input
                    aria-label="Authenticator code"
                    placeholder={recovery ? 'One-time recovery code' : 'Six-digit code'}
                    inputMode={recovery ? 'text' : 'numeric'}
                    autoComplete="one-time-code"
                    value={code}
                    required
                    onInput={(e) => setCode(e.currentTarget.value)}
                  />
                ) : (
                  !['verify', 'request'].includes(mode) && (
                    <input
                      aria-label="Password"
                      required
                      minLength={10}
                      type="password"
                      autoComplete={mode === 'sign' ? 'current-password' : 'new-password'}
                      placeholder="Password · 10+ characters"
                      value={password}
                      onInput={(e) => setPassword(e.currentTarget.value)}
                    />
                  )
                )}
                <Button type="submit" accent="gold" disabled={disabled}>
                  {mode === 'register' ? 'Create account' : mode === 'sign' ? 'Sign in' : 'Continue'}
                  <ArrowRight />
                </Button>
              </>
            )}
            {mode === 'code' && (
              <Button
                accent="bare"
                onClick={() => {
                  setRecovery(!recovery);
                  setCode('');
                }}
              >
                {recovery ? 'Use authenticator' : 'Use a recovery code'}
              </Button>
            )}
            {mode !== 'code' &&
              auth.providers.map((provider) => (
                <Button onClick={() => void oauth(provider)}>
                  Continue with {provider === 'google' ? 'Google' : 'Discord'}
                </Button>
              ))}
            {!auth.email && !auth.providers.length && <p>This server only supports guests.</p>}
            {!account && auth.email && (
              <div class="row between">
                <Button accent="bare" onClick={() => setMode(mode === 'sign' ? 'register' : 'sign')}>
                  {mode === 'sign' ? 'Create an account' : 'Sign in'}
                </Button>
                {mode === 'sign' && auth.mail && (
                  <Button accent="bare" onClick={() => setMode('request')}>
                    Forgot password?
                  </Button>
                )}
              </div>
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
type SessionUser = NonNullable<typeof user.value>;
