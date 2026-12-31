import { type CatalogTable, CompanionId } from './ids';
import { pets } from './pets';
/** Saved on a mature companion. Partner stays beside the hero, Ranger leaves for the aimed spot. */
export const FormId = { Partner: 0, Ranger: 1 } as const;
export type FormId = (typeof FormId)[keyof typeof FormId];
/** A pet can take a form from this growth stage. */
export const formStage = 2;
/** What sets the two forms apart, in the order of FormId. */
export const formRoles = ['Stays beside you', 'Goes where you aim'] as const;
/** Display text of one form and the command it brings, if any. */
export interface PetForm {
  name: string;
  /** What the form does by itself, as shown in the Pet Sanctuary. */
  text: string;
  /** Command that replaces the species command. A partner keeps the original one. */
  command?: { ability: string; cooldown: number };
}
const ranger = (name: string, ability: string, cooldown: number, text: string): PetForm => ({
  name,
  text,
  command: { ability, cooldown },
});
/** Two forms per species. Cooldowns are seconds before pet bonuses. */
export const petForms: CatalogTable<typeof CompanionId, readonly [PetForm, PetForm]> = {
  [CompanionId.BabyDragon]: [
    { name: 'Hearthdrake', text: 'Breathes fire at whatever you hit, every few seconds.' },
    ranger('Cloudscourge', 'Bombing run', 18, 'Circles the spot and drops fire on foes below.'),
  ],
  [CompanionId.MechanicalOwl]: [
    { name: 'Deadeye', text: 'Marks a foe you hit. When a marked foe falls, the mark jumps to two more.' },
    ranger(
      'Watchtower',
      'Keep watch',
      22,
      'Perches there, exposes hidden foes and speeds up defenses nearby.',
    ),
  ],
  [CompanionId.SpiritFox]: [
    { name: 'Dreamtail', text: 'Every third ability you cast is free and comes straight back.' },
    ranger('Trickster', 'Play your double', 20, 'Poses as you. Foes chase the fox instead.'),
  ],
  [CompanionId.StoneGolem]: [
    { name: 'Guardian', text: 'Steps in front of a blow that would nearly kill you and throws foes back.' },
    ranger('Rampart', 'Block the road', 20, 'Stands in the road and holds the foes that reach it.'),
  ],
  [CompanionId.Phoenix]: [
    {
      name: 'Everflame',
      text: 'Catches you when you fall, in a burst of fire. This uses the Revive cooldown.',
    },
    ranger(
      'Sunpyre',
      'Build a burning nest',
      26,
      'Burns foes around its nest. Each foe that dies there heals your side.',
    ),
  ],
  [CompanionId.Slime]: [
    { name: 'Mirror Jelly', text: 'Swallows a shot aimed at you every few seconds and spits it back.' },
    ranger('Bog King', 'Become a bog', 22, 'Spreads into a bog that slows foes and grows as they die in it.'),
  ],
  [CompanionId.ThunderWolf]: [
    { name: 'Stormfang', text: 'Leaps at a foe when you land a critical or weak-point hit.' },
    ranger('Packrunner', 'Hunt the road', 18, 'Runs from foe to foe and strikes each with lightning.'),
  ],
  [CompanionId.Mimic]: [
    { name: 'Glutton', text: 'Eats weakened foes near you whole and burps up a little mana.' },
    ranger(
      'Treasure Trap',
      'Pose as treasure',
      20,
      'Lures foes close as a treasure chest, then bites them all.',
    ),
  ],
  [CompanionId.MossStag]: [
    { name: 'Wildheart', text: 'Leaves a healing grove where you dodge.' },
    ranger('Elderwood', 'Plant a grove', 24, 'Heals heroes and repairs defenses around it.'),
  ],
  [CompanionId.ClockworkBeetle]: [
    { name: 'Foreman', text: 'Defenses you stand beside repair themselves and fire faster.' },
    ranger(
      'Fieldwright',
      'Make the rounds',
      22,
      'Hurries between your most damaged defenses and repairs them.',
    ),
  ],
  [CompanionId.GlassMoth]: [
    { name: 'Prismwing', text: 'Splits your hits on marked foes onto two others.' },
    ranger('Mesmer', 'Daze the road', 20, 'Dazes foes, who turn around and walk back up the road.'),
  ],
  [CompanionId.TideOtter]: [
    { name: 'Bubbleguard', text: 'Traps a foe that hurts you in a bubble.' },
    ranger('Tidecaller', 'Ride the wave', 18, 'Rides a wave up the road and carries foes with it.'),
  ],
  [CompanionId.EmberLynx]: [
    { name: 'Shadowpaw', text: 'Pounces on the nearest foe when you dodge.' },
    ranger('Trapper', 'Set fire traps', 20, 'Lays five fire traps around the spot.'),
  ],
  [CompanionId.FrostFinch]: [
    { name: 'Frostfeather', text: 'Freezes the foe you are hitting every few seconds.' },
    ranger('Blizzard', 'Call a blizzard', 20, 'Holds a storm over the spot that slows and freezes foes.'),
  ],
  [CompanionId.RiftRay]: [
    { name: 'Riftknot', text: 'Drags nearby foes onto the one you hit, every few seconds.' },
    ranger(
      'Singularity',
      'Open a rift',
      22,
      'Stores part of the damage your party deals there, then releases it all.',
    ),
  ],
};
/** Catalog entry of a chosen form. Undefined before a companion has evolved. */
export function formOf(kind: number, form?: number) {
  return form === undefined ? undefined : petForms[kind]?.[form];
}
/** Name, element, command and cooldown of a companion as it is now. */
export function companionOf(kind: number, form?: number) {
  const species = pets[kind],
    look = formOf(kind, form);
  return look && species ? { ...species, name: look.name, ...look.command } : species;
}
/** Seconds, metres and damage before the hero's pet bonuses. */
export const formRules = {
  breath: { gap: 3.5, range: 13, width: 2.4, power: 70 },
  bomb: { life: 9, radius: 7, gap: 1.2, blast: 3.2, power: 62 },
  mark: { gap: 6, time: 5, jump: 10, targets: 2 },
  watch: { life: 12, radius: 14, defenses: 10 },
  dream: { casts: 3, cooldown: 0.5 },
  double: { life: 8, radius: 11, targets: 10 },
  guard: { gap: 25, health: 0.3, radius: 5, power: 60 },
  rampart: { life: 9, radius: 4, targets: 8, hold: 4, power: 9 },
  catch: { radius: 6, power: 150 },
  pyre: { life: 10, radius: 5, power: 24, heal: 45, reach: 30 },
  spit: { gap: 3, range: 24, radius: 2, power: 70 },
  bog: { life: 12, radius: 4, max: 8, grow: 0.5, power: 9 },
  leap: { gap: 2, power: 80, stun: 0.5 },
  hunt: { life: 9, radius: 13, gap: 0.75, power: 78 },
  eat: { gap: 3.5, radius: 8, health: 0.22, elite: 0.12, mana: 6 },
  chest: { life: 5, radius: 12, targets: 12, bite: 4.5, power: 230 },
  trail: { gap: 6, radius: 4.5, pulses: 5, heal: 22 },
  grove: { life: 11, radius: 9, heal: 36 },
  foreman: { radius: 7, repair: 10 },
  rounds: { life: 12, gap: 0.8, reach: 32, repair: 75 },
  split: { gap: 0.4, share: 0.5, max: 200, targets: 2, range: 9 },
  daze: { life: 10, radius: 7.5, gap: 2, targets: 6, time: 2, speed: 2.5 },
  bubble: { gap: 6, radius: 7, stun: 2, wet: 5 },
  wave: { life: 4, radius: 3.6, speed: 7, carry: 8, power: 70 },
  pounce: { gap: 2.5, range: 9, radius: 3, power: 115 },
  traps: { life: 14, count: 5, ring: 3, trigger: 1.6, radius: 3, power: 95 },
  chill: { gap: 4, freeze: 1.2, power: 40 },
  storm: { life: 8, radius: 6, gap: 0.8, power: 13 },
  knot: { gap: 4, radius: 9, pull: 0.75 },
  rift: { life: 7, radius: 6, pull: 0.25, share: 0.12, base: 80, max: 480 },
} as const;
/** Trap positions around the spot in metres. The server and the picture share them. */
export const trapAt = (index: number) => {
  const { count, ring } = formRules.traps;
  const angle = (index * 2 * Math.PI) / count;
  return { x: Math.sin(angle) * ring, z: Math.cos(angle) * ring };
};
