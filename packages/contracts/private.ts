import type { Drop, Loot, PrivateState } from '../sim/types';

type Context = Pick<Loot, 'party' | 'roll'>;
type Entry = Omit<Loot, keyof Context> & { context: number };
type Packed = Omit<PrivateState, 'drops' | 'banked' | 'risk'> & {
  contexts: Context[];
  drops: (Omit<Drop, 'loot'> & { loot: Entry })[];
  banked: Entry[];
  risk: Entry[];
};
/** Protocol 9 personal keyframe. Ordinary deltas still refer to the fully expanded state. */
export type PrivateFrame = PrivateState | Packed;

/** Share identical eligibility lists and frozen roll choices within this recipient's
 * frame only. A party or loadout change midway through the run starts a new entry. */
export function packPrivate(state: PrivateState): PrivateFrame {
  const { drops, banked, risk } = state;
  if (drops.length + banked.length + risk.length < 2) return state;
  const contexts: Context[] = [];
  const table = new Map<string, number>();
  function pack({ party, roll, ...loot }: Loot): Entry {
    const key = JSON.stringify([party, roll]);
    let context = table.get(key);
    if (context === undefined) {
      context = contexts.length;
      table.set(key, context);
      contexts.push(roll ? { party, roll } : { party });
    }
    return { ...loot, context };
  }
  return {
    ...state,
    contexts,
    drops: drops.map((d) => ({ ...d, loot: pack(d.loot) })),
    risk: risk.map(pack),
    banked: banked.map(pack),
  };
}

/** Restore an independent client baseline before presenting previews or applying edits.
 * A missing reference invalidates the keyframe and triggers normal resynchronization. */
export function unpackPrivate(frame: PrivateFrame): PrivateState {
  if (!('contexts' in frame)) return frame;
  const { contexts, drops, banked, risk, ...state } = frame;
  function unpack({ context, ...loot }: Entry): Loot {
    const row = contexts[context];
    if (!row) throw Error('Missing private roll context');
    return { ...loot, ...row };
  }
  return {
    ...state,
    drops: drops.map((d) => ({ ...d, loot: unpack(d.loot) })),
    risk: risk.map(unpack),
    banked: banked.map(unpack),
  };
}
