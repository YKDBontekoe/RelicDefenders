import { boonChoices, boons, defenses } from '../content';
import { type Arena, type Member, combine, inPlay, refreshPrivate } from './arena';
import { reinforce } from './defenses';

function offer(a: Arena, m: Member) {
  const held = m.data.boons ?? [];
  const traps = m.build.some((h) => h.defenses.some((t) => defenses[t.id].trap));
  const draw = (id: number) => a.streams.boon('offer', m.view.id, held.length, id);
  return boons
    .map((boon, id) => ({ boon, id, order: draw(id) }))
    .filter(({ boon, id }) => !held.includes(id) && (traps || !boon.needsTrap))
    .sort((x, y) => x.order - y.order || x.id - y.id)
    .slice(0, boonChoices)
    .map(({ id }) => id);
}

function present(a: Arena, m: Member) {
  if (m.data.boonOffer || !m.boonsOwed) return;
  const choices = offer(a, m);
  if (choices.length) m.data.boonOffer = choices;
  else m.boonsOwed = 0;
}

/**
 * Owe every remaining defender one private draft after a boss wave. An unanswered offer stays open,
 * so starting the next wave early never forfeits a choice. Return whether anyone has a choice to make.
 */
export function awardBoons(a: Arena) {
  const every = a.activity.rules.boonEvery;
  if (!every || a.world.wave % every !== 0) return false;
  for (const m of a.members.values())
    if (inPlay(m)) {
      m.boonsOwed++;
      present(a, m);
    }
  return [...a.members.values()].some((m) => inPlay(m) && m.data.boonOffer);
}

/** Take one boon from the member's own offer for the rest of the run. Return a rejection or null. */
export function chooseBoon(a: Arena, m: Member, id: number): string | null {
  if (a.world.phase !== 'prep') return 'Choose a boon between waves.';
  if (!m.data.boonOffer?.includes(id)) return 'This boon is no longer on offer.';
  delete m.data.boonOffer;
  m.boonsOwed--;
  (m.data.boons ??= []).push(id);
  const { stats, name } = boons[id];
  if (stats) {
    for (const hero of m.build) hero.stats = combine(hero.stats, stats);
    reinforce(a, m, stats);
  }
  refreshPrivate(m);
  a.fx('ring', m.view, 1.6, 20, { owner: m.view.id });
  a.announce(m.view.name + ' chose ' + name, 90);
  present(a, m);
  return null;
}
