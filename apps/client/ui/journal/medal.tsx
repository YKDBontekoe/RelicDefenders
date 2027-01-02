import { LockKeyhole } from 'lucide-preact';
import type { Challenge } from '../../../../packages/progression';
import { MedalArt } from './medalArt';
import { unresolved } from './entries';

/** A challenge's symbol inside a ring that fills with its progress. */
export function Medal({ c, grand = false }: { c: Challenge; grand?: boolean }) {
  const share = c.claimed ? 1 : Math.min(1, c.progress / c.goal);
  return (
    <span
      class={'medal ' + (share >= 1 ? 'full' : 'waiting') + (grand ? ' grand' : '')}
      role="progressbar"
      aria-label="Progress"
      aria-valuenow={Math.round(share * 100)}
    >
      {unresolved(c) ? (
        <span class="medalSeal">
          <LockKeyhole />
        </span>
      ) : (
        <MedalArt metric={c.metric} />
      )}
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="47" />
        {share > 0 && !unresolved(c) && (
          <circle cx="50" cy="50" r="47" pathLength="1" stroke-dasharray={share + ' 2'} />
        )}
      </svg>
    </span>
  );
}
