import type { Point } from '../../content/layout';
import type { Estate } from '../../content/frontier/estate';
import { parts } from '../../content/frontier/rules';
import { tales, trailRules, runes } from '../../content/frontier/tales';
import { errand, rite, trailGoal, wardenAt } from '../../content/frontier/trails';
import { roadRules } from '../../content/frontier/roads';
import { biomes, villageTrail, type Site } from '../../content/frontier/land';
import { supplies } from '../../content/frontier/services';
import { requireRule } from '../../content/rule';
import type { EstateAccount } from '../../progression/types';

/** Expired visits are removed under the account lock before admitting another paid cache. */
export function stampVisit(e: Estate, site: string, now: number) {
  for (const [key, until] of Object.entries(e.searched)) if (until <= now) delete e.searched[key];
  requireRule(!e.searched[site], 'You have already searched here.');
  requireRule(Object.keys(e.searched).length < supplies.visits, 'Return when the next caches appear.');
  e.searched[site] = now + roadRules.searchDelay;
}

function close(a: Point, b: Point, r: number) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) <= r;
}

/** Start the local trail or turn in two verified discoveries, once per design and account. */
export function speak(seed: number, e: Estate, p: EstateAccount, actor: Point, q: Site, now: number) {
  requireRule(
    q.kind === 'settlement' && close(actor, wardenAt(seed, q), trailRules.warden),
    'Come closer to the warden.',
  );
  const t = tales[q.biome];
  requireRule(!e.rewards.includes(t.relic), 'You already know this design.');
  let task = errand(e, q);
  if (task?.hunt && task.shrine) {
    e.rewards.push(t.relic);
    e.errands = e.errands!.filter((r) => r !== task);
    p.credit({ gold: t.gold, essence: trailRules.tribute });
    return (
      t.finish +
      ' · ' +
      parts[t.relic].name +
      ' unlocked · +' +
      t.gold +
      ' gold · +' +
      trailRules.tribute +
      ' Essence'
    );
  }
  const { shrine, hunt } = villageTrail(seed, q);
  if (!task) {
    task = { village: q, shrine: false, hunt: false };
    (e.errands ??= []).push(task);
  }
  task.village = q;
  task.shrine ||= e.searched[shrine.id] > now;
  task.hunt ||= e.searched['hunt/' + hunt.id] > now;
  return t.title + ' · ' + trailGoal(seed, task).text;
}

/** Crediting the cache and the corresponding deed is a single profile change. */
export function reportDeed(seed: number, e: Estate, q: Site, step: 'shrine' | 'hunt') {
  const task = errand(e, q);
  if (!task || task[step] || q.kind !== (step === 'hunt' ? tales[q.biome].danger : 'ruins')) return '';
  task[step] = true;
  return ' · ' + trailGoal(seed, task).text;
}

/** Verify every stone against the exact floor and private sequence, including the final award. */
export function attune(
  seed: number,
  e: Estate,
  p: EstateAccount,
  actor: Point,
  q: Site,
  stone: number,
  now: number,
) {
  requireRule(q.kind === 'ruins', 'Find an ancient shrine.');
  requireRule(!(e.searched[q.id] > now), 'The runes are already lit.');
  const lit = e.lights?.site === q.id ? e.lights.lit : 0;
  const order = rite(seed, q);
  const rune = order[lit];
  requireRule(rune?.stone === stone, 'Follow the golden light.');
  requireRule(close(actor, rune, trailRules.stone), 'Come closer to the glowing rune.');
  if (lit + 1 < runes.length) {
    e.lights = { site: q.id, lit: lit + 1 };
    return rune.name + ' lit · Follow the light to ' + order[lit + 1].name;
  }
  stampVisit(e, q.id, now);
  delete e.lights;
  const region = biomes[q.biome].region;
  p.credit({ gold: 8, essence: trailRules.essence, region, quantity: 1 });
  return (
    'Shrine awakened · +8 gold · +' +
    trailRules.essence +
    ' Essence · +1 ' +
    p.material(region) +
    ' material' +
    reportDeed(seed, e, q, 'shrine')
  );
}
