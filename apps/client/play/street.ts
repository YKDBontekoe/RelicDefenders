import { signal } from '@preact/signals';
import type { Snapshot } from '../../../packages/sim/types';
import { localPlayer, party, pocket } from '../store';
import { settings } from '../settings';
import { nearestVisitor, traffic, type Encounter, visitors } from '../render/world/square';

const greetings = signal<Encounter>();
export function streetScene(s: Snapshot) {
  const visit = greetings.value;
  return visit?.run === s.config.runId && s.phase === 'fortress' ? visit : undefined;
}
export function passerby(s: Snapshot) {
  if (s.phase !== 'fortress' || pocket.value?.promptKind || pocket.value?.talkingTo != null) return;
  const player = localPlayer(s);
  if (!player) return;
  const scene = streetScene(s);
  if (scene && scene.until > s.tick / 30) return { visitor: visitors[scene.id], speaking: true };
  const list = traffic(
    settings.value.reducedMotion ? 0 : s.tick / 30,
    party.value?.home?.home.decor,
    s.players,
    scene,
  );
  const here = nearestVisitor(list, player, 2.52);
  if (here) return { visitor: visitors[here.id], speaking: false };
}
export function greetPasserby(s: Snapshot) {
  const found = passerby(s);
  if (!found || found.speaking) return;
  const recent = streetScene(s);
  const delays = recent ? recent.delays.slice() : visitors.map(() => 0);
  const id = visitors.indexOf(found.visitor);
  const start = s.tick / 30,
    until = start + 3.6;
  delays[id] += until - start;
  greetings.value = { run: s.config.runId, id, start, until, delays };
}
