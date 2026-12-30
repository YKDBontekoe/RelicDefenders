import type { Player } from '../../../../packages/sim/types';
import type { CombatBudget } from './combat-budget';
import { ease } from './combat-motion';
import { contactAt, displace, scuff } from './surface-response';
import { atan2, clamp, hypot, PI, sides } from './sculpt';
import { trail, type Mission } from './spell-kit';

interface Mark {
  id: number;
  start: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}
interface Trace {
  marks: Mark[];
  next: number;
  x: number;
  z: number;
  sliding: boolean;
}
const traces = new WeakMap<CombatBudget, Map<string, Trace>>();
/** Metres between two kicks of dust, and the ticks each one lasts. */
const spacing = 1.15;
const life = 13;
const slots = 6;

function kickUp(pass: CombatBudget, p: Player, trace: Trace) {
  const sliding = p.slideTicks > 0 && p.grounded;
  const gap = hypot(p.x - trace.x, p.z - trace.z);
  if (sliding && (!trace.sliding || gap >= spacing)) {
    const id = trace.next++;
    const mark = { id, start: pass.tick, x: p.x, y: p.y, z: p.z, yaw: atan2(p.vx, p.vz) + PI };
    trace.marks[id % slots] = mark;
    trace.x = p.x;
    trace.z = p.z;
  }
  trace.sliding = sliding;
  for (const m of trace.marks) {
    const k = (pass.tick - m.start) / life;
    if (k < 0 || k >= 1) continue;
    const hit = contactAt(pass, m.x, m.y, m.z);
    displace(pass, hit, m.id * 7 + 3, k, 0.72, m.yaw);
    scuff(pass, hit, m.id * 7 + 3, k, 1.1, m.yaw);
  }
}

/** Two faint streaks beside a hero who moves faster than a sprint. */
function streaks(pass: CombatBudget, p: Player) {
  const pace = hypot(p.vx, p.vz);
  const a = pass.strength * 0.42 * ease(clamp((pace - 10.2) / 3.4));
  if (pass.quiet || a < 0.02) return;
  const dx = p.vx / pace,
    dz = p.vz / pace;
  const low = p.slideTicks > 0 ? 0.42 : 0.94;
  for (const d of sides) {
    const x = p.x + dz * d * 0.43 - dx * 0.24,
      z = p.z - dx * d * 0.43 - dz * 0.24;
    const y = p.y + low;
    const reach = 0.066 * pace;
    trail(
      pass,
      pass.point(x - dx * reach, y, z - dz * reach),
      pass.point(x, y, z),
      0.019,
      0xf6ead2,
      a * (d < 0 ? 0.8 : 1),
    );
  }
}

/** Trailing dust and streaks for heroes on foot. These only read the drawn motion, so they need no
 * network event and start on the same frame as the player's own slide. */
export function wake(pass: CombatBudget, view: Mission, local: boolean) {
  if (pass.reset) traces.delete(pass);
  if (pass.stale) return;
  let pool = traces.get(pass);
  if (!pool) traces.set(pass, (pool = new Map<string, Trace>()));
  for (const p of view.snapshot.players) {
    if ((p.id === view.me) !== local) continue;
    if (!p.connected || p.state !== 'alive') {
      pool.delete(p.id);
      continue;
    }
    let trace = pool.get(p.id);
    if (!trace) pool.set(p.id, (trace = { marks: [], next: 0, x: p.x, z: p.z, sliding: false }));
    pass.traversal(local, trace.next);
    kickUp(pass, p, trace);
    // A dodge or movement skill already draws its own trail.
    if (!p.traversal && !p.dodgeTicks) streaks(pass, p);
  }
}
