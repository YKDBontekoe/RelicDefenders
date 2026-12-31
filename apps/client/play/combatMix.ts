import { WeaponId, ElementId } from '../../../packages/content/ids';
import { impactOf } from '../../../packages/content/impact';
import type { Effect, Player } from '../../../packages/sim/types';
import { spatial, spellCast, weaponCue } from './audioEffects';
import { elements } from './contactTimbres';
import type { Shot, Trigger } from './trigger';
import type { SoundEvent } from './weaponAudio';
import { alternate, primary } from './weaponTimbres';

type Location = ReturnType<typeof spatial>;

export function triggerMix(event: Trigger, element: number): SoundEvent[] {
  if (event.kind === 'shot') return shotMix(event, element);
  if (event.kind === 'draw')
    return [
      {
        sample: event.weapon === WeaponId.Bow ? 'tension' : 'charge',
        gain: 0.73,
        pan: 0.08,
        priority: 3,
        rate: 1,
        windup: true,
      },
    ];
  return [
    {
      sample: alternate[event.weapon],
      gain: 0.77,
      pan: event.kind === 'guard' ? -0.13 : 0.11,
      rate: 1,
      priority: 3,
    },
  ];
}

export function shotMix(shot: Shot, element: number, at?: Location): SoundEvent[] {
  const { alt, charge, interval, weapon } = shot;
  const sample = (alt ? alternate : primary)[weapon];
  if (!sample || (at && at.volume < 0.064)) return [];
  const pan = at?.pan ?? 0.055;
  const priority = at ? 0 : 3;
  const weight = at ? at.volume * 0.49 : 1;
  const sound: SoundEvent[] = [];
  if (sample === 'burstRound') {
    const rounds = 2 + Math.min(4, Math.floor(charge / 4));
    const gap = Math.min(0.037, interval / 30 / rounds);
    for (let i = 0; i < rounds; i++) {
      sound.push({ sample, pan, priority, rate: 1, gain: weight * (i === 0 ? 0.76 : 0.52), delay: i * gap });
    }
    return sound;
  }
  const family = weaponCue(weapon);
  let gain = 0.81,
    rate = 1;
  if (family === 'heavy') gain = 0.66;
  if (sample === 'minigun' || sample === 'overdrive') gain = 0.64;
  if (sample === 'bow') {
    gain = 0.66 + (0.29 * charge) / 23;
    rate = 1.11 - (0.18 * charge) / 23;
  }
  if (sample === 'channel') gain = 0.7;
  if (family === 'blade') gain = 0.94;
  // Tame overlapping tails for haste and sustained fire.
  if (interval < 3) gain *= interval === 1 ? 0.72 : 0.86;
  sound.push({ sample, pan, priority, rate, gain: weight * gain });
  const texture = elements[element];
  if (texture && !at && family === 'magic' && sample !== 'channel') {
    sound.push({ sample: texture, pan: -0.07, gain: 0.36, rate: 1.04, priority: 1, delay: 0.022 });
  }
  return sound;
}

type Impact = NonNullable<ReturnType<typeof impactOf>>;
interface Contact extends Location {
  fx: Effect;
  hit: Impact;
  direct: boolean;
  score: number;
}

function accent({ fx, hit }: Contact) {
  if (hit.broken) return 'fracture';
  if (hit.interrupt) return 'interrupt';
  if (hit.guard) return;
  if (fx.crit) return 'critical';
  if (hit.weak) return 'vital';
}

function strike(out: SoundEvent[], contact: Contact) {
  const { fx, hit, direct, volume, pan } = contact;
  const weight =
    hit.boss >= 0 || hit.weapon === WeaponId.Hammer || hit.weapon === WeaponId.Greatsword ? 0.84 : 1;
  const gain = direct ? 0.59 + 0.3 * volume : 0.42 * volume;
  const position = direct ? pan * 0.61 : pan;
  out.push({ sample: hit.surface, pan: position, gain, rate: weight, priority: direct ? 2 : 0 });
  if (!direct) return;
  const emphasis = accent(contact);
  if (emphasis)
    out.push({ sample: emphasis, pan: position * 0.31, gain: 0.73, rate: 1, priority: 2, delay: 0.009 });
  const energy = elements[fx.element];
  if (energy && !emphasis)
    out.push({ sample: energy, pan, gain: gain * 0.43, rate: 1.12, priority: 1, delay: 0.011 });
}

/** One foreground and one spatial contact, one death, one cast and one blast per
 * snapshot. A shotgun hitting eight times and the spark + death pair of a
 * single target never layer identical sounds on the same sample. */
function destructionSound(fx: Effect, gain: number, pan: number): SoundEvent {
  if (fx.rubble) {
    const sample = { stone: 'collapse', timber: 'wood', metal: 'fracture' } as const;
    return { sample: sample[fx.rubble], gain, pan, rate: fx.rubble === 'timber' ? 0.71 : 0.88, priority: 2 };
  }
  const sample = (fx.element > ElementId.Fire && elements[fx.element]) || 'blast';
  return { sample, gain, pan, rate: fx.radius < 3 ? 1.19 : 0.97, priority: 1 };
}
/** Every ability has its own recording. Companions and lightning bolts share the elemental ones. */
function castSound(listener: Player, fx: Effect): SoundEvent {
  const { volume, pan } = spatial(listener, fx);
  const local = fx.kind === 'summon' && fx.owner === listener.id;
  const ability = fx.kind === 'bolt' ? undefined : (fx.ability ?? fx.ultimate);
  const recording = ability == null ? undefined : 'ability' + ability;
  return {
    sample: fx.kind === 'bolt' ? 'lightning' : (elements[fx.element] ?? 'orb'),
    recording,
    gain: local ? 0.76 : 0.43 * volume,
    pan,
    rate: recording ? 1 : local ? 0.89 : 1.04,
    priority: local ? 2 : 0,
  };
}
export function contactMix(
  listener: Player,
  effects: readonly Effect[],
  after: number,
  tick: number,
): SoundEvent[] {
  let personal: Contact | undefined, world: Contact | undefined, death: Contact | undefined;
  let blast: SoundEvent | undefined;
  let cast: SoundEvent | undefined;
  for (const fx of effects) {
    if (fx.id <= after || tick - fx.start > 6 || fx.start > tick) continue;
    if (spellCast(fx)) {
      const sound = castSound(listener, fx);
      if (sound.gain > 0.035 && sound.gain > (cast?.gain ?? 0)) cast = sound;
      continue;
    }
    if (fx.kind === 'explosion') {
      const { volume, pan } = spatial(listener, fx);
      const gain = Math.max(fx.owner === listener.id ? 0.24 : 0, volume * 0.68);
      if (gain > 0.035 && gain > (blast?.gain ?? 0)) {
        blast = destructionSound(fx, gain, pan);
      }
      continue;
    }
    if (fx.hostile || fx.victim == null || !(fx.kind === 'death' || (fx.kind === 'spark' && fx.amount)))
      continue;
    const hit = impactOf(fx);
    if (!hit) continue;
    const direct = fx.owner === listener.id && (hit.source === 'weapon' || hit.source === 'spell');
    const { volume, pan } = spatial(listener, fx);
    if (!direct && volume < 0.056 && !(hit.boss >= 0 && hit.lethal)) continue;
    if (fx.kind === 'death') {
      const score = (hit.boss >= 0 ? 4 : 0) + (direct ? 2 : 0) + volume;
      if (!death || score > death.score) death = { fx, hit, direct, volume, pan, score };
    } else {
      const score =
        volume +
        (hit.lethal ? 12 : 0) +
        (hit.broken ? 8 : hit.interrupt ? 6 : fx.crit ? 4 : hit.weak ? 2 : hit.guard ? 1 : 0);
      if (direct && (!personal || score > personal.score)) personal = { fx, hit, direct, volume, pan, score };
      if (!direct && (!world || score > world.score)) world = { fx, hit, direct, volume, pan, score };
    }
  }
  const out: SoundEvent[] = [];
  if (personal) strike(out, personal);
  if (death) {
    const boss = death.hit.boss >= 0;
    const gain = boss ? 0.69 : death.direct ? 0.54 + death.volume * 0.18 : 0.5 * death.volume;
    out.push({
      sample: boss ? 'collapse' : 'fallen',
      pan: death.pan * 0.76,
      gain,
      priority: boss || death.direct ? 2 : 0,
      rate: 1,
      delay: 0.051,
    });
  }
  // An instantaneous spell can generate its cast, several chain arcs,
  // impact energy and an explosion on the same tick. Keep the loudest
  // version of a given texture so identical layers cannot add up.
  for (const event of [cast, blast]) {
    if (!event) continue;
    const index = out.findIndex(
      (sound) => sound.sample === event.sample && sound.recording === event.recording,
    );
    if (index < 0) out.push(event);
    else if (out[index].gain < event.gain) out[index] = event;
  }
  if (world && world.fx.victim !== personal?.fx.victim) strike(out, world);
  return out;
}
