import { DefenseId as D, ClassId } from '../packages/content';
import { BuildingSite } from '../packages/content/frontier/placement';
import { purchasePrice } from '../packages/content/frontier/economy';
import { type Design } from '../packages/content/frontier/rules';
import { field } from '../packages/content/frontier/land';
import type { FrontierSave } from '../packages/sim/types';
import { applyGrowth } from '../packages/sim/party';
import { towerStats } from '../packages/sim/defenses';
import { freshLink, weaponAt } from '../packages/sim/frontier/armory';
import { beginSiege } from '../packages/sim/frontier/stakes';
import { plan, siteFor, workUntil } from '../packages/sim/frontier/work';
import { FrontierWorld } from '../packages/sim/frontier/world';
import { ModeId } from '../packages/content/ids';
import { courtyard } from './frontier.courtyard';
import { config, basicHero } from './sim.fixture';

/** An occupied courtyard with a mixed deck and valid firing lines on every wall.
 * For local field captures and multi-wave playthroughs only. */
export function garrison(seed: number, owner: string, now: number, bridge?: 'raised' | 'lowered') {
  const deck = [
    basicHero(ClassId.Vanguard),
    basicHero(ClassId.Engineer),
    basicHero(ClassId.Arcanist),
    basicHero(ClassId.Huntress),
  ];
  const estate = courtyard(seed, owner, now - 3600000, bridge);
  const core = estate.castle!;
  const grid = new BuildingSite(seed, core, core.parts);
  function station(kind: number, x: number, z: number, y: number, yaw: number, tier: number) {
    const hero = structuredClone(deck.find((h) => h.defenses.some((t) => t.id === kind))!);
    const tool = hero.defenses.find((t) => t.id === kind)!;
    applyGrowth(hero);
    const imprint = towerStats(hero, tool, deck);
    const defense = freshLink({ kind, hero: hero.id, surface: 'ground' });
    if (tier >= 3) defense.branch = 1;
    const design: Design = { kind: 'defense', defense, x, y, z, yaw, tier };
    const issue = grid.problem(design);
    if (issue) throw Error('Battery ' + kind + ' at ' + [x, y, z].join(',') + ' · ' + issue);
    grid.insert(design);
    const part = siteFor(estate, core, design, purchasePrice(design), imprint);
    part.hp = part.maxHp = weaponAt(core, part, 0).view.maxHp;
  }
  for (const sign of [-1, 1]) {
    station(D.Ballista, sign * 16.95, -16.95, 9.6, sign * Math.PI * 0.75, 3);
    station(D.Ballista, sign * 15, 15.25, 6.4, sign * Math.PI * 0.25, 3);
    station(D.SiegeCannon, sign * 10, -15, 6.4, Math.PI, 3);
    station(D.BoltTurret, sign * 5, -15, 6.4, Math.PI, 3);
    station(D.BoltTurret, sign * 15, -6, 3.2, (sign * Math.PI) / 2, 3);
    station(D.SiegeCannon, sign * 15, 6, 3.2, (sign * Math.PI) / 2, 3);
    station(D.BoltTurret, sign * 11, 14, 3.2, 0, 3);
    station(D.Mortar, sign * 3, 14, 3.2, 0, 3);
    station(D.BoltTurret, sign * 11.8, 27, sign < 0 ? 5 : 4.4, 0, 3);
    station(D.LightningSpire, sign * 4, 0, 0, 0, 3);
  }
  workUntil(seed, estate, now - 3600000);
  workUntil(seed, estate, now);
  if (core.jobs.length) throw Error('Unfinished battery');
  estate.auto = plan(core, 0, 'Current layout');
  estate.position = { x: 0, z: 2.4 + core.z };
  return { estate, deck };
}
export function keepBattle(seed = 47213, night = false, bridge?: 'raised' | 'lowered') {
  const settings = config({ mode: ModeId.Frontier, seed });
  const me = 'cartographer';
  const world = new FrontierWorld({ seed, version: field.version }, settings.runId);
  world.now = Date.UTC(2026, 11, 30, 17, 29);
  const { estate, deck } = garrison(seed, me, world.now, bridge);
  const initial: FrontierSave = { owner: me, name: 'Hazel', estate };
  world.load(initial);
  world.join(settings.runId, me, 'Hazel', deck, []);
  const save = structuredClone(initial);
  beginSiege(
    save,
    world.explorers.get(me)!.member,
    { type: 'siege', confirm: true, difficulty: 0, risks: night ? ['night'] : [] },
    settings.runId,
    seed,
    world.tick,
    world.now,
  );
  save.estate.revision++;
  world.load(save);
  const battle = world.sieges.owners.get(me)!;
  return { me, world, settings, battle };
}
