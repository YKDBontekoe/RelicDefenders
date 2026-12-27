import { useEffect, useState } from 'preact/hooks';
import { FingerprintPattern, Pencil, Plus, Trash2 } from 'lucide-preact';
import { registerPasskey, supportsPasskeys } from '../passkeys';
import { ask, request, run, snap, toast, updateSession } from '../store';
import { Button, IconButton, Panel } from './common';
import { PasswordField } from './password';

type Passkey = { id: string; name?: string | null; createdAt?: string | null };
export type PasskeyEdit = 'new' | Passkey;

export function Passkeys({ edit }: { edit: (key: PasskeyEdit) => void }) {
  const supported = supportsPasskeys();
  const [keys, setKeys] = useState<Passkey[] | null>();
  const [reload, retry] = useState(0);
  useEffect(() => {
    let current = true;
    setKeys(undefined);
    void request<Passkey[]>('auth/passkey/list-user-passkeys').then(
      (items) => current && setKeys(items),
      () => current && setKeys(null),
    );
    return () => {
      current = false;
    };
  }, [reload]);
  const remove = (key: Passkey) =>
    ask(
      'Remove passkey?',
      'You won’t be able to sign in with ' +
        (key.name || 'this passkey') +
        ' again. Make sure you know your password or have another passkey.',
      'Remove passkey',
      () =>
        void run('Removing passkey', async () => {
          await request('auth/passkey/delete-passkey', { id: key.id });
          setKeys((list) => list?.filter((item) => item.id !== key.id));
          toast('Passkey removed');
        }),
    );
  return (
    <section class="accountPasskeys" aria-label="Passkeys">
      <div class="row between wrap">
        <h3>
          <FingerprintPattern /> Passkeys
        </h3>
        {supported && (
          <Button onClick={() => edit('new')} disabled={!!snap.value}>
            <Plus /> Add passkey
          </Button>
        )}
      </div>
      {supported ? (
        <p>
          Sign in with a fingerprint, face scan, screen lock or security key. Keep your password as a backup.
        </p>
      ) : (
        <p>Passkeys are unavailable in this browser.</p>
      )}
      {keys === undefined && <small role="status">Loading passkeys…</small>}
      {keys === null && (
        <div class="row between">
          <small>Couldn’t load your passkeys.</small>
          <Button onClick={() => retry((n) => n + 1)}>Retry</Button>
        </div>
      )}
      {keys?.map((key) => (
        <div class="passkeyRow row" key={key.id}>
          <div class="grow">
            <b>{key.name || 'Passkey'}</b>
            {key.createdAt && <small>Added {new Date(key.createdAt).toLocaleDateString()}</small>}
          </div>
          <IconButton title="Rename passkey" disabled={!!snap.value} onClick={() => edit(key)}>
            <Pencil />
          </IconButton>
          <IconButton title="Remove passkey" disabled={!!snap.value} onClick={() => remove(key)}>
            <Trash2 />
          </IconButton>
        </div>
      ))}
    </section>
  );
}

export function PasskeyEditor({ item, close }: { item: PasskeyEdit; close: (updated: boolean) => void }) {
  const creating = item === 'new';
  const [name, rename] = useState(creating ? 'My passkey' : item.name || '');
  const save = () =>
    void run(creating ? 'Waiting for your device' : 'Renaming passkey', async () => {
      const label = name.trim();
      if (!label) throw Error('Enter a name for your passkey.');
      if (creating) await registerPasskey(label);
      else await request('auth/passkey/update-passkey', { id: item.id, name: label });
      toast(creating ? 'Passkey added' : 'Passkey renamed');
      close(true);
    });
  return (
    <div class="scrim">
      <Panel class="modal" title={creating ? 'Add passkey' : 'Rename passkey'}>
        <form
          class="stack"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <p>Choose a name you’ll recognize, such as “Home laptop”.</p>
          <input
            aria-label="Passkey name"
            placeholder="Passkey name"
            type="text"
            maxLength={40}
            autoComplete="off"
            required
            value={name}
            onInput={(e) => rename(e.currentTarget.value)}
          />
          {creating && <small>Your device will ask you to confirm.</small>}
          <div class="row end wrap">
            <Button onClick={() => close(false)}>Cancel</Button>
            <Button
              accent="gold"
              type="submit"
              disabled={!name.trim() || (!creating && item.name === name.trim())}
            >
              {creating ? 'Create passkey' : 'Save name'}
            </Button>
          </div>
        </form>
      </Panel>
    </div>
  );
}

export function PasswordEditor({ close }: { close: () => void }) {
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const save = () =>
    void run('Changing password', async () => {
      if (password !== confirm) throw Error('Your new passwords don’t match.');
      if (password === current) throw Error('Choose a different password.');
      await request('auth/change-password', {
        currentPassword: current,
        newPassword: password,
        revokeOtherSessions: true,
      });
      close();
      toast('Password updated');
      await updateSession();
    });
  return (
    <div class="scrim">
      <Panel class="modal" title="Change password">
        <form
          class="stack"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <p>Use 10–128 characters. Other devices will be signed out.</p>
          <PasswordField label="Current password" value={current} change={setCurrent} />
          <PasswordField label="New password" value={password} change={setPassword} newPassword />
          <PasswordField label="Confirm password" value={confirm} change={setConfirm} newPassword />
          <div class="row end wrap">
            <Button onClick={close}>Cancel</Button>
            <Button accent="gold" type="submit">
              Save password
            </Button>
          </div>
        </form>
      </Panel>
    </div>
  );
}
