import { useEffect } from 'preact/hooks';
import { Copy, ScrollText } from 'lucide-preact';
import {
  back,
  busy,
  connected,
  copy,
  dialog,
  invitation,
  page,
  previousRoom,
  profile,
  request,
  snap,
  status,
} from '../store';
import { listening } from '../settings';
import { Dialog } from './common/dialog';
import './patchNotes.css';

type Patch = { sequence: number; items: string[] };
declare const __BUILD__: string;
declare const __GAME_VERSION__: string;
declare const __PATCH_NOTES__: Patch[];
const build = typeof __BUILD__ === 'string' ? __BUILD__ : '';
const version = typeof __GAME_VERSION__ === 'string' ? 'v' + __GAME_VERSION__ : 'Development';
const notes = typeof __PATCH_NOTES__ === 'undefined' ? [] : __PATCH_NOTES__;
const current = notes[0]?.sequence ?? 0;

function showNotes(notesSince?: number) {
  listening.value = undefined;
  dialog.value = { notesSince };
}

// Keep the response if a player opens another screen before the request
// finishes. Returning to camp can then present it without a second claim.
let claim: { player: string; result: Promise<{ seen: number }>; shown: boolean } | undefined;
function readyForNotes() {
  return (
    !!current &&
    !!build &&
    page.value === 'camp' &&
    !connected.value &&
    !previousRoom.value &&
    !snap.value &&
    !invitation().room &&
    !busy.value &&
    !status.value &&
    !dialog.value
  );
}
export function usePatchNotes(player: string) {
  const available = readyForNotes();
  useEffect(() => {
    if (!available) return;
    if (claim?.player !== player)
      claim = { player, result: request<{ seen: number }>('patch-notes', { player, build }), shown: false };
    const pending = claim;
    if (pending.shown) return;
    let active = true;
    void pending.result
      .then(({ seen }) => {
        if (
          !active ||
          claim !== pending ||
          pending.shown ||
          profile.peek()?.id !== player ||
          !readyForNotes()
        )
          return;
        pending.shown = true;
        if (Number.isSafeInteger(seen) && seen >= 0 && seen < current) showNotes(seen);
      })
      .catch(() => {
        // A missed update must never prevent entering camp or rejoining a party.
        if (claim === pending) claim = undefined;
      });
    return () => {
      active = false;
    };
  }, [player, available]);
}

export function VersionLink({ compact = false }: { compact?: boolean }) {
  return (
    <button
      class={compact ? 'versionLink' : 'btn versionLink'}
      aria-label={'Patch notes · ' + version}
      title="Patch notes"
      onClick={() => showNotes()}
    >
      <ScrollText />
      {compact ? version : 'Patch notes · ' + version}
    </button>
  );
}

export function PatchNotes({ since }: { since?: number }) {
  // New players get the latest change only. Returning players see every
  // retained change since their previous visit in a single dialog.
  const list =
    since === undefined ? notes : since === 0 ? notes.slice(0, 1) : notes.filter((n) => n.sequence > since);
  const identity = 'Relic Defenders ' + version + (build ? ' · ' + build.slice(0, 7) : '');
  return (
    <Dialog
      title="Patch notes"
      dismiss={back}
      header={
        <div class="patchHeading">
          <ScrollText aria-hidden="true" />
          <div>
            <div class="kicker">Relic Defenders · {version}</div>
            <h2>{since === undefined ? 'Patch notes' : 'What’s new'}</h2>
          </div>
        </div>
      }
    >
      <div class="patchBody" tabIndex={0} role="region" aria-label="Game changes">
        {!list.length && <p>No patch notes for this build.</p>}
        {list.map((note) => (
          <section key={note.sequence}>
            {list.length > 1 && <h3>Build {note.sequence}</h3>}
            <ul>
              {note.items.map((text) => (
                <li>{text}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div class="row patchActions">
        <button class="btn bare" title={identity} onClick={() => void copy(identity, 'Copy version')}>
          <Copy /> Copy version
        </button>
        <button class="btn gold" data-pad-dismiss="" onClick={back}>
          Close
        </button>
      </div>
    </Dialog>
  );
}
