import type { RecordEntry, Profile } from '../../../../packages/progression';
import { ModeId } from '../../../../packages/content/ids';
import { timer, fmt } from '../common';
import type { Report } from '../../../../packages/sim/types';
import { pocket } from '../../store';

export const resultText: Record<string, string> = {
  victory: 'Victory',
  defeat: 'Defeat',
  extract: 'Extracted',
  leave: 'Withdrew',
};
export const goal = (r: RecordEntry) =>
  ([ModeId.Survival, ModeId.EndlessRift] as number[]).includes(r.mode) ? 'Wave ' + r.wave : timer(r.seconds);
export const total = (r: Report) => r.damage + r.defenseDamage;
export const compact = (n: number) =>
  n >= 1e6 ? (n / 1e6).toFixed(2) + 'm' : n >= 10000 ? (n / 1000).toFixed(1) + 'k' : fmt(n);
export const when = (date: string) =>
  new Date(date).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
export const tone = (result: string) =>
  result === 'defeat' ? 'warn' : result === 'victory' ? 'honey' : result === 'extract' ? 'aqua' : 'muted';
export const newItems = (p: Profile, prior: Profile) => {
  const old = new Set(prior.items.map((i) => i.id));
  const bank = new Set(pocket.value?.banked.map((l) => l.id));
  return p.items
    .filter((i) => i.sourceDrop && (bank.has(i.sourceDrop) || !old.has(i.id)))
    .sort((a, b) => b.tier - a.tier || b.level - a.level);
};
