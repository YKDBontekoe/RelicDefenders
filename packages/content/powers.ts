import { BossId, type CatalogTable } from './ids';

/** Shared by the simulation and the descriptions below. Times are in seconds, distances in metres. */
export const powerRules = {
  /** Damage is a multiple of one ordinary swing per ember. */
  oath: { embers: 5, gap: 0.25, reach: 9, arc: 0.7, damage: 0.8 },
  briar: { rest: 8, radius: 6, root: 1.5, damage: 95 },
  flood: { falls: 12, near: 18, reach: 11, rest: 6, push: 7, wet: 5, damage: 45 },
  /** Shards hit for a share of the shot that broke. */
  shards: { split: 3, most: 9, reach: 12, damage: 0.3, delay: 0.1 },
  whiteout: { rest: 6, radius: 4.5, lasts: 4, pulse: 0.6, damage: 14 },
  fissure: { reach: 12, width: 1.7, damage: 1.1, stun: 0.3 },
  /** A drop past `from` metres adds up to `bonus` times the damage at `full` metres. */
  dive: { rest: 5, radius: 5, damage: 120, stun: 0.6, least: 1.5, from: 4, full: 12, bonus: 1 },
  stars: { rest: 3, reach: 28, radius: 4.5, fall: 0.7, sun: 100, moon: 40, freeze: 1.5 },
  /** Damage is a share of the fallen foe's health, capped in ordinary scythe hits. */
  chains: { rest: 1, foes: 5, reach: 9, share: 0.35, most: 4 },
  rift: { rest: 15, trigger: 18, crowd: 4, radius: 7, pull: 1, blast: 3.5, damage: 110 },
} as const;

interface Power {
  name: string;
  /** What it does, in the player's words. */
  description: string;
  /** Where it works: with the weapon in hand, at the defense holding the relic, or always. */
  source: 'weapon' | 'defense' | 'worn';
  /** Most charges it can hold, for a power that stores them. */
  stacks?: number;
}
const r = powerRules;
/** What each boss's signature equipment does in battle. IDs are boss IDs. */
export const powers: CatalogTable<typeof BossId, Power> = {
  [BossId.CinderMarshal]: {
    name: 'Oathfire',
    description: `Blows you block become embers, up to ${r.oath.embers}. Two for a perfect block. Your next swing throws them ahead as a wave of fire.`,
    source: 'weapon',
    stacks: r.oath.embers,
  },
  [BossId.ThornRegent]: {
    name: 'Thornburst',
    description: `When an enemy hurts you, thorns erupt and root everyone within ${r.briar.radius} m. Ready every ${r.briar.rest} seconds.`,
    source: 'worn',
  },
  [BossId.Millbreaker]: {
    name: 'Floodgate',
    description: `After ${r.flood.falls} enemies fall within ${r.flood.near} m of this defense, a flood soaks the rest and washes them back up the road.`,
    source: 'defense',
  },
  [BossId.QuartzMaw]: {
    name: 'Refraction',
    description: `Weak point hits split into ${r.shards.split} shards that seek other enemies. A shard that kills splits again.`,
    source: 'weapon',
  },
  [BossId.RimeMatron]: {
    name: 'Whiteout',
    description: `Dodging leaves a blizzard behind for ${r.whiteout.lasts} seconds. Enemies inside slow down, then freeze. Ready every ${r.whiteout.rest} seconds.`,
    source: 'worn',
  },
  [BossId.MoltenColossus]: {
    name: 'Fissure',
    description: `Every third swing splits the ground and sends fire ${r.fissure.reach} m ahead.`,
    source: 'weapon',
  },
  [BossId.TempestRoc]: {
    name: 'Skydive',
    description: `Land after a double jump to call down lightning that stuns. A longer fall hits harder. Ready every ${r.dive.rest} seconds.`,
    source: 'worn',
  },
  [BossId.PaleAstronomer]: {
    name: 'Alignment',
    description:
      'Each ability you cast also calls a star where you aim. A moon that freezes, then a sun that shatters the frozen.',
    source: 'worn',
  },
  [BossId.ChainSovereign]: {
    name: 'Severed chains',
    description: `Each kill throws chains that drag up to ${r.chains.foes} nearby enemies in and cut them for part of the victim's health.`,
    source: 'weapon',
  },
  [BossId.RiftArchitect]: {
    name: 'Collapse',
    description: `When ${r.rift.crowd} enemies bunch up within ${r.rift.trigger} m of this defense, a rift drags them together and bursts. Ready every ${r.rift.rest} seconds.`,
    source: 'defense',
  },
};
