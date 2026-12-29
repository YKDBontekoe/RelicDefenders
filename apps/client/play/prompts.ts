import { npcs } from '../../../packages/content';
import type { PrivateState } from '../../../packages/sim/types';

export type Prompt = Pick<PrivateState, 'promptKind' | 'promptResident' | 'prompt'>;

/** Suppress the throne action while placing a defense or furnishing. */
export function offeredPrompt(info: Prompt | undefined, placing: boolean) {
  if (!info?.promptKind || (placing && info.promptKind === 'siege')) return;
  return info;
}

export function promptResident({ promptKind, promptResident }: Prompt) {
  if (promptKind === 'talk' && promptResident != null) return npcs[promptResident];
}

/** Compact controls omit the resident's second line. */
export function compactPrompt(info: Prompt) {
  const resident = promptResident(info);
  return resident ? 'Talk to ' + resident.name : info.prompt;
}
