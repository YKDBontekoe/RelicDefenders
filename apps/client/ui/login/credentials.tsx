import type { Actions } from './session';
import { IconButton, Button } from '../common';
import { ChevronLeft, ArrowRight, FingerprintPattern } from 'lucide-preact';
import { PasswordField } from '../common/password';

export function Credentials({ session, auth }: Actions) {
  const { mode, submit, account, close, switchMode, registering } = session;
  return (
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
      {mode === 'code' ? <Authenticator session={session} /> : <Providers session={session} auth={auth} />}
    </form>
  );
}
function Authenticator({ session }: Pick<Actions, 'session'>) {
  const { recovery, code, setCode, disabled, setRecovery } = session;
  return (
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
  );
}
function Providers({ session, auth }: Actions) {
  const {
    registering,
    username,
    setUsername,
    mode,
    password,
    setPassword,
    disabled,
    passkey,
    signInPasskey,
    oauth,
    account,
    switchMode,
  } = session;
  return (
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
            <small id="username-help">Use 3–24 letters, numbers or underscores. Start with a letter.</small>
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
  );
}
