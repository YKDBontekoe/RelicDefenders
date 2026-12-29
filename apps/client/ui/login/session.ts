import { useState } from 'preact/hooks';
import { gpu, release, user, invitation, busy, run, request, updateSession, toast } from '../../store';
import { supportsPasskeys, signInWithPasskey } from '../../passkeys';

export type LoginProps = { enter: () => Promise<void>; account?: boolean; close?: () => void };
export function useLogin({ enter, account = false, close }: LoginProps) {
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
  return {
    account,
    close,
    mode,
    username,
    setUsername,
    password,
    setPassword,
    code,
    setCode,
    recovery,
    setRecovery,
    supported,
    auth,
    player,
    pending,
    disabled,
    registering,
    passkey,
    switchMode,
    start,
    signInPasskey,
    submit,
    oauth,
  };
}
export type Actions = { session: ReturnType<typeof useLogin>; auth: NonNullable<typeof release.value> };
