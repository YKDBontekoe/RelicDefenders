import { z } from 'zod';
import type { Profile } from '../progression/types';

/** A pure, synchronous migration from one save format to its successor.
 * Keep identity, realm and revision intact. Return the upgraded profile.
 */
export type Upgrade = (profile: Profile) => Profile;

/** Append upgrades in order. Entry zero converts format 1 to 2. Never remove an applied step. */
export const upgrades: readonly Upgrade[] = Object.freeze([]);

const identifiers = z.array(z.uuid());
const envelope = z.object({
  format: z.int().positive().optional(),
  season: z.string(),
  order: z.object({
    heroes: identifiers,
    items: identifiers,
    runes: identifiers,
    pets: identifiers,
  }),
  discovered: z.array(z.string()),
  records: z.array(z.object({ runId: z.uuid() })),
  awaitingEntry: z.literal(true).optional(),
});

/** Check the durable envelope before interpreting the save. Legacy saves are format 1.
 * Throw a server error on malformed or newer data so rollback cannot overwrite progress.
 */
export function saveFormat(state: unknown, steps = upgrades) {
  const result = envelope.safeParse(state);
  if (!result.success) throw Error('Malformed save envelope.');
  const format = result.data.format ?? 1;
  if (format > steps.length + 1) throw Error('Save format is newer than this server.');
  return format;
}

/** Apply each missing step once to a copy. The caller rewrites every owned instance
 * and advances the stored format inside the same transaction.
 */
export function upgradeProfile(profile: Profile, format: number, steps = upgrades) {
  let next = structuredClone(profile);
  for (const step of steps.slice(format - 1)) {
    next = step(next);
    if (
      next.id !== profile.id ||
      next.realm !== profile.realm ||
      next.season !== profile.season ||
      next.revision !== profile.revision
    )
      throw Error('Save upgrade changed ownership or revision.');
  }
  return next;
}
