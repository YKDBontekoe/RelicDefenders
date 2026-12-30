import { VersionLink } from './patchNotes';
import { type LoginProps, useLogin } from './login/session';
import { QuickSettings, Start } from './login/welcome';
import { Preview } from './preview';
import { RealmWindow } from './realmWindow';
import { Crest, Rule, Button } from './common';
import { gpu, gpuMessage, go } from '../store';
import { Credentials } from './login/credentials';
import { BookOpen } from 'lucide-preact';

export function Login(props: LoginProps) {
  const session = useLogin(props);
  const { mode, supported, auth, account } = session;
  return (
    <main class={'login ' + (account ? 'account' : '')}>
      {!account && <RealmWindow />}
      <Preview />
      <QuickSettings />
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
          <Start session={session} auth={auth} />
        ) : (
          <Credentials session={session} auth={auth} />
        )}
      </section>
      <footer>
        {supported && mode === 'start' && (
          <button onClick={() => go('help')}>
            <BookOpen /> Field guide
          </button>
        )}
        <VersionLink compact />
      </footer>
    </main>
  );
}
