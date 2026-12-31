import { BossId, EnemyId as Foe } from '../ids';
import { landSeed, biomes, type Site } from './land';

/** Distance and timing rules for non-destructive enemies. All durations use seconds. */
export const excursions = {
  wake: 87,
  sleep: 111,
  leash: 39,
  aggro: 16,
  peace: 7,
  reset: 210,
  cache: 180,
  respawn: 5,
  fortMargin: 17,
  sanctuary: 32,
  crossroads: 36,
} as const;

interface Encounter {
  pack: number[];
  boss?: number;
  elite?: boolean;
  name: string;
  gold: number;
  materials: number;
  essence?: number;
  crystals?: number;
}

/** Choose a regional guard without consuming another area's spawning stream. */
export function patrol(seed: number, q: Site): Encounter | undefined {
  const special = [Foe.Shieldbearer, Foe.Assassin, Foe.FrostHerald, Foe.AshRunner, Foe.Brute, Foe.Leech][
    q.biome
  ];
  const k = landSeed(seed, Math.floor(q.x), Math.floor(q.z));
  switch (q.kind) {
    case 'caravan':
      return q.signal === 'distress'
        ? {
            pack: [Foe.AshRunner, Foe.Grunt, special, Foe.Grunt, Foe.Sapper],
            elite: true,
            name: 'Trader’s strongbox',
            gold: 18,
            materials: 2,
            essence: 4,
          }
        : undefined;
    case 'camp':
      return {
        pack: [Foe.Grunt, Foe.Grunt, Foe.Grunt, special],
        name: 'Raider supplies',
        gold: 12,
        materials: 1,
      };
    case 'fort':
      return {
        pack: [special, Foe.Shieldbearer, Foe.Grunt, Foe.Shaman, Foe.Grunt],
        elite: true,
        name: 'Garrison lockbox',
        gold: 24,
        materials: 2,
        essence: 3,
      };
    case 'rift':
      return {
        pack: [Foe.RiftMage, Foe.MirrorWisp, special, Foe.AshRunner],
        elite: true,
        name: 'Stormglass cache',
        gold: 26,
        materials: 2,
        crystals: 1,
      };
    case 'hollow':
      return k % 3 === 0
        ? { pack: [Foe.Mimic], elite: true, name: 'Glade relic', gold: 19, materials: 2, essence: 4 }
        : undefined;
    case 'boss':
      return {
        pack: [Foe.Grunt],
        boss: !q.trail && k % 4 === 0 ? BossId.RiftArchitect : biomes[q.biome].region,
        name: 'Guardian hoard',
        gold: 68,
        materials: 3,
        crystals: 2,
        essence: 9,
      };
    case 'ruins':
      return !q.trail && k % 2 === 0
        ? { pack: [special, Foe.Grunt], name: 'Scout satchel', gold: 7, materials: 1 }
        : undefined;
  }
}
