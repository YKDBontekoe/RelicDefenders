import { touchUI, canFullscreen, fullscreen, toggleFullscreen } from '../../play/touchViewport';
import { IconButton, Button } from '../common';
import {
  Minimize,
  Maximize,
  VolumeX,
  Volume2,
  Settings,
  ShieldCheck,
  User,
  ArrowRight,
  FingerprintPattern,
} from 'lucide-preact';
import { settings, adjust } from '../../settings';
import { go, canLinkAccount } from '../../store';
import type { Actions } from './session';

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
export function QuickSettings() {
  return (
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
  );
}
export function Start({ session, auth }: Actions) {
  const { pending, disabled, start, player, switchMode, passkey, signInPasskey } = session;
  return (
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
  );
}
