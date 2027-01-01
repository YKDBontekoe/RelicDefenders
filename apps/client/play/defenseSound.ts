import { DefenseId } from '../../../packages/content/ids';
import type { Effect, Player, Snapshot } from '../../../packages/sim/types';
import { spatial } from './audioEffects';
import type { SoundEvent } from './weaponAudio';

/** Generated effects that stand in when a defense recording is missing. */
const substitute: Partial<Record<number, SoundEvent['sample']>> = {
  [DefenseId.SiegeCannon]: 'blast',
  [DefenseId.Mortar]: 'blast',
  [DefenseId.VolatileMine]: 'blast',
  [DefenseId.FrostAura]: 'frost',
  [DefenseId.LightningSpire]: 'lightning',
  [DefenseId.DroneNest]: 'lightning',
  [DefenseId.GravityWell]: 'lightning',
  [DefenseId.PrismBeam]: 'flame',
  [DefenseId.FlameJet]: 'flame',
  [DefenseId.IronWall]: 'shield',
  [DefenseId.BoneGuard]: 'shield',
  [DefenseId.BoltTurret]: 'bow',
  [DefenseId.Ballista]: 'bow',
  [DefenseId.CeilingVolley]: 'bow',
};
/** Most different defenses heard in one update. */
const voices = 3;
/** Ticks before the same kind of defense sounds again, so a row of turrets does not turn into noise. */
const rest = 4;

/** Blasts and rolling shells sound where they land, through the combat mix and the general effects. */
function activation(fx: Effect, kind: number) {
  return fx.kind !== 'shock' && (fx.kind !== 'explosion' || kind === DefenseId.VolatileMine);
}

/** Plays each defense's own report from where it stands. */
export class DefenseSound {
  private readonly last = new Map<number, number>();

  /** Forget the previous battle, whose ticks may be ahead of this one. */
  reset() {
    this.last.clear();
  }
  /** Reports of the effects newer than `after`, loudest first. */
  sample(listener: Player, s: Snapshot, after: number): SoundEvent[] {
    const heard = new Map<number, SoundEvent>();
    for (const fx of s.effects) {
      if (fx.tower == null || fx.power != null || fx.id <= after || s.tick - fx.start > 6) continue;
      const tower = s.towers.find((t) => t.id === fx.tower);
      if (!tower || !activation(fx, tower.kind)) continue;
      const own = tower.owner === listener.id;
      const { volume, pan } = spatial(listener, tower);
      const gain = volume * (own ? 0.52 : 0.37);
      if (volume < 0.03 || gain <= (heard.get(tower.kind)?.gain ?? 0)) continue;
      if (s.tick - (this.last.get(tower.kind) ?? -rest) < rest) continue;
      heard.set(tower.kind, {
        sample: substitute[tower.kind] ?? 'armor',
        recording: 'defense' + tower.kind,
        gain,
        pan,
        rate: 1,
        priority: own ? 1 : 0,
      });
    }
    const loudest = [...heard].sort(([, a], [, b]) => b.gain - a.gain).slice(0, voices);
    for (const [kind] of loudest) this.last.set(kind, s.tick);
    return loudest.map(([, event]) => event);
  }
}
