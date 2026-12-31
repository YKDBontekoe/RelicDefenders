import type { bossCueNames, buffNames, exposureNames, hazardCues, strikeNames } from '../content/cues';
import type { reactions } from '../content/elements';
import type { PrivateState } from './views';

/** The active windup controls the impact and valid counters, independently of display labels. */
export type PurposeKind = keyof typeof strikeNames | keyof typeof bossCueNames;

/** Refine an effect’s visual kind with the event it represents. Generic visual effects omit this. */
export type CueKind =
  | PurposeKind
  | keyof typeof exposureNames
  | (typeof hazardCues)[keyof typeof hazardCues]['cueKind']
  | (typeof reactions)[number]['kind']
  | 'ability'
  | 'companion'
  | 'burrow'
  | 'oreCart'
  | 'unstableRoute'
  | 'volatile'
  | 'zonePulse'
  | 'flank'
  | 'corpse'
  | 'interrupted'
  | 'ignited'
  | 'shatter';

/** Public status identifier. The server owns duration and expiry. */
export type BuffKind = keyof typeof buffNames;

/** Identifies the action the server offers this seat. An absent key means no prompt. */
export type PromptKind = 'revive' | 'loot' | 'lift' | 'control' | 'secret' | 'siege' | 'talk' | 'core';

/** Reset both the offer and its optional resident when refreshing input or reconnecting. */
export function clearPrompt(data: PrivateState) {
  data.prompt = '';
  delete data.promptKind;
  delete data.promptResident;
  delete data.pickupIds;
}
