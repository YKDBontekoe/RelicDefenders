import { boonChoices, boons, defenses } from '../content';
import { type Arena, type Member, combine, inPlay, refreshPrivate } from './arena';
import { reinforce } from './defenses';

/** Boons this member could still take on this run, in catalog order. */
export function eligibleBoons(a: Arena, m: Member) {
  const held = m.data.boons ?? [];
  const traps = m.build.some((h) => h.defenses.some((t) => defenses[t.id].trap));
  const journey = a.activity.rules.route === 'journey';
  return [...boons.keys()].filter(
    (id) => !held.includes(id) && (traps || !boons[id].needsTrap) && (journey || !boons[id].journey),
  );
}
function offer(a: Arena, m: Member) {
  const held = m.data.boons?.length ?? 0;
  return eligibleBoons(a, m)
    .map((id) => ({ id, order: a.streams.boon('offer', m.view.id, held, id) }))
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
/** Open or queue one more draft. Return whether any boon is left to choose. */
export function oweBoon(a: Arena, m: Member) {
  m.boonsOwed++;
  present(a, m);
  return !!m.data.boonOffer;
}

/**
 * Owe every remaining defender one private draft after a boss wave or a broken warband. An unanswered
 * offer stays open, so starting the next wave early never forfeits a choice. Return whether anyone has
 * a choice to make.
 */
export function awardBoons(a: Arena, warband = false) {
  const every = a.activity.rules.boonEvery;
  if (!warband && (!every || a.world.wave % every !== 0)) return false;
  for (const m of a.members.values()) if (inPlay(m)) oweBoon(a, m);
  return [...a.members.values()].some((m) => inPlay(m) && m.data.boonOffer);
}

/** Draw one boon at random from those the member could still take. */
export function drawBoon(a: Arena, m: Member): number | undefined {
  const pool = eligibleBoons(a, m);
  return pool[Math.floor((a.streams.boon('found', m.view.id, a.world.wave) / 2 ** 32) * pool.length)];
}
/** Give a boon for the rest of the run. Redraw an open offer that contained it. */
export function grantBoon(a: Arena, m: Member, id: number) {
  (m.data.boons ??= []).push(id);
  const { stats, name } = boons[id];
  if (stats) {
    for (const hero of m.build) hero.stats = combine(hero.stats, stats);
    reinforce(a, m, stats);
  }
  refreshPrivate(m);
  a.fx('ring', m.view, 1.6, 20, { owner: m.view.id });
  a.announce(m.view.name + ' chose ' + name, 90);
  if (m.data.boonOffer?.includes(id)) delete m.data.boonOffer;
  present(a, m);
}

/** Take one boon from the member's own offer for the rest of the run. Return a rejection or null. */
export function chooseBoon(a: Arena, m: Member, id: number): string | null {
  if (a.world.phase !== 'prep') return 'Choose a boon between waves.';
  if (!m.data.boonOffer?.includes(id)) return 'This boon is no longer on offer.';
  m.boonsOwed--;
  grantBoon(a, m, id);
  return null;
}
