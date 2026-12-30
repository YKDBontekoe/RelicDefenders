import type { View } from './api';
import { clamp, cos, sin, min, type V } from './sculpt';

type Mission = Extract<View, { mode: 'mission' }>;
type Player = Mission['snapshot']['players'][number];

const impacts = new Set(['explosion', 'shock', 'freeze']);

/** Roll only the plane perpendicular to the aim ray. Sample absolute event age
 * so simultaneous explosions, duplicate packets and late joins cannot stack
 * or replay the initial kick. The maximum deflection is under 0.3 degrees. */
export class ImpactRoll {
  private tick = -1;
  private age = 0;
  private run = '';
  private map = -1;
  sample(view: Mission, player: Player, right: V, dt: number) {
    const s = view.snapshot;
    if (s.config.runId !== this.run || s.map !== this.map) {
      this.run = s.config.runId;
      this.map = s.map;
      this.tick = -1;
    }
    if (s.tick < this.tick) return 0;
    this.age = this.tick === s.tick ? this.age + 30 * dt : 0;
    this.tick = s.tick;
    const gain = clamp(view.cameraShake ?? 1);
    if (!gain || steady(view, player)) return 0;
    let peak = 0;
    for (const f of s.effects) {
      if (!impacts.has(f.kind)) continue;
      const age = s.tick - f.start + this.age;
      if (age < 0 || age >= 9 || s.tick >= f.end || f.tower != null || f.radius < 1.6) continue;
      const x = f.x - player.x,
        y = f.y - player.y,
        z = f.z - player.z;
      const d = Math.sqrt(x * x + y * y + z * z);
      const near = clamp(1 - d / min(24, 8 + f.radius * 1.7));
      const force = (f.ultimate == null ? clamp(f.radius / 8, 0.22, 0.81) : 1) * near;
      const ally = !f.hostile && f.owner !== view.me;
      const side = x * right[0] + z * right[2];
      const direction = side < -0.05 || (Math.abs(side) <= 0.05 && f.id & 1) ? -1 : 1;
      const impulse =
        force *
        direction *
        (ally ? 0.4 * clamp(view.friendlyEffects ?? 1) : 1) *
        (1 - age / 9) ** 2 *
        cos(age * 0.91);
      if (Math.abs(impulse) > Math.abs(peak)) peak = impulse;
    }
    return peak * gain * (view.aiming ? 0.0012 : 0.005);
  }
  bank(angle: number, right: V, up: V) {
    const c = cos(angle),
      s = sin(angle);
    for (let i = 0; i < 3; i++) {
      const r = right[i];
      right[i] = c * r + s * up[i];
      up[i] = c * up[i] - s * r;
    }
  }
}

/** Views and moments where nothing but the player's own input may move the camera. */
export function steady(view: Mission, player: Player) {
  return !!(
    view.reducedMotion ||
    view.fixed ||
    view.steady ||
    view.building ||
    view.overhead ||
    view.snapshot.bossIntro ||
    view.talkingTo != null ||
    view.encounter ||
    player.state !== 'alive'
  );
}
