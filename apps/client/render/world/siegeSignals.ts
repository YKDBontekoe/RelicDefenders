import { absolute, envelope } from '../../../../packages/content/frontier/placement';
import { siegeRules } from '../../../../packages/content/frontier/siege';
import type { Holding } from '../../../../packages/content/frontier/estate';
import type { Player, Snapshot } from '../../../../packages/sim/types';
import type { Stage, Environment } from '../core/pipeline';
import type { Director } from '../core/camera';
import { clamp, cos, sin, lerp, sub, PI, type V } from '../core/sculpt';
import { band, halo, line, mote } from './ambient';

function contact(c: Holding, id: number, p: Player): V | undefined {
  if (!id) return [c.x, c.y + 1.65, c.z];
  const part = c.parts.find((q) => q.id === id);
  if (!part || !part.hp || part.unfinished) return;
  if (part.kind === 'defense') {
    const q = absolute(c, part);
    const lift = part.surface === 'ceiling' ? -0.62 : part.surface === 'wall' ? 0 : 0.62;
    return [q.x, q.y + lift, q.z];
  }
  // Lead to the face in reach, even when the centre is inside a wide gatehouse.
  const q = envelope(c, part);
  return [
    clamp(p.x, q.x - q.w / 2, q.x + q.w / 2),
    clamp(p.y + 1.32, q.y, q.y + q.h),
    clamp(p.z, q.z - q.d / 2, q.z + q.d / 2),
  ];
}

function mend(stage: Stage, lens: Director, e: Environment, p: Player, to: V) {
  const jade = 0x44fbc9;
  const from: V = [p.x + 0.29 * cos(p.yaw), p.y + 1.09, p.z - 0.29 * sin(p.yaw)];
  const length = Math.hypot(...sub(to, from));
  const end = lerp(to, from, Math.min(0.32, 0.12 / Math.max(0.01, length)));
  if (length > 0.18) line(stage, from, end, 0.019, jade, 0.53);
  const t = e.still ? 0 : e.time;
  for (let i = 0; i < 10; i++) {
    const u = (i / 10 + t * 0.82) % 1;
    const glow = sin(PI * u);
    const v = lerp(from, end, u);
    v[0] += 0.09 * glow * cos(u * 17.4);
    v[1] += glow * (0.37 + 0.09 * sin(u * 17.4));
    v[2] += 0.09 * glow * sin(u * 17.4);
    mote(stage, v, 0.041, i % 2 ? jade : 0xe9ffbd, 0.83 * glow);
  }
  halo(stage, lens, end, 0.84, jade, 0.51);
  stage.light(end, jade, 2.1, 0.9);
  band(stage, [p.x, p.y + 0.044, p.z], 0.77, jade, 0.75, true, true);
}

function alarm(stage: Stage, lens: Director, e: Environment, c: Holding, hit: number) {
  const danger = c.hp < c.maxHp * siegeRules.warning;
  if (!hit && !danger) return;
  const t = e.still ? 0 : e.time;
  const intensity = danger ? 0.86 : e.still ? 0.8 : clamp(hit / 7);
  const far = clamp((Math.hypot(lens.eye[0] - c.x, lens.eye[2] - c.z) - 5) / 17);
  const amber = 0xffac2a;
  const high = c.y + 3.46 + far * 11.8;
  const peak: V = [c.x, high, c.z];
  const base: V = [c.x, c.y + 2.6, c.z];
  if (far > 0.05) line(stage, base, peak, 0.081, amber, 0.69 * far * intensity);
  halo(stage, lens, peak, 1.44 + far, amber, 0.56 * intensity);
  const r = 0.8 + 0.62 * far;
  band(stage, peak, r, amber, 0.83 * intensity, true, true);
  for (let i = 0; i < 8; i++) {
    const a = (PI * i) / 4 + t * 0.67;
    const u = (t * 0.86 + i / 8) % 1;
    const x = c.x + cos(a) * r,
      z = c.z + sin(a) * r;
    mote(stage, [x, high + 0.9 * u, z], 0.089, 0xffcf57, 0.92 * intensity * (1 - u), 2.52);
  }
}

/** Only emit signals for this defender's confirmed battle and the structures in view. */
export function siegeSignals(stage: Stage, lens: Director, e: Environment, s: Snapshot, me: string) {
  const w = s.frontier;
  const b = w?.assaults.find((q) => q.combat && q.participants.some((d) => d.id === me));
  if (!w || !b) return;
  const c = w.holdings.find((q) => q.owner === b.owner);
  if (!c || !c.hp) return;
  const objective = s.objectives.find((q) => q.x === c.x && q.z === c.z);
  alarm(stage, lens, e, c, objective?.hit ?? 0);
  if (!b.channel) return;
  const owner = s.players.find((q) => q.id === c.owner && q.state === 'alive' && q.connected);
  if (!owner) return;
  const target = contact(c, b.channel.part, owner);
  if (target) mend(stage, lens, e, owner, target);
}
