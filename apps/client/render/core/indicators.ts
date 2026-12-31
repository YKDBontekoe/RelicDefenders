import { DefenseId } from '../../../../packages/content/ids';
import type { Director } from './camera';
import type { Stage, Environment } from './pipeline';
import type { Ghost, View } from './api';
import type { Effect, Tower } from '../../../../packages/sim/types';
import { defenses, mortarDeadZone } from '../../../../packages/content';
import {
  type Point,
  type Layout,
  waterAt,
  groundAt,
  approachHeight,
} from '../../../../packages/content/layout';
import { nearby } from './footing';
import {
  type V,
  Mat,
  T,
  PI,
  TAU,
  O,
  sin,
  cos,
  min,
  max,
  hypot,
  sides,
  scale,
  sum,
  sub,
  clamp,
  atan2,
} from './sculpt';
import { arc, edge } from '../actors/weapons';
import { footing, registration } from '../defenses/defense-site';
import { band, line } from '../world/ambient';

type Mission = Extract<View, { mode: 'mission' }>;
export const white = 0xffffff;
export const warning = 0xff4b2e;

/** A target is defined in play space. Keep marker height off the paving,
 * water and step crests, without selecting a higher, unrelated skywalk. */
export function ground(scene: Layout, p: Point, margin = 0.05): V {
  if (scene.land) return [p.x, groundAt(scene, p.x, p.z, p.y + 0.49) + margin, p.z];
  const local = nearby(scene, p.x, p.z);
  const water = waterAt(local, p.x, p.z);
  const y = max(groundAt(local, p.x, p.z, p.y + 0.49), water?.y ?? 0);
  return [p.x, y + margin + (approachHeight(local, p.x, p.z) > 0 ? 0.097 : 0), p.z];
}
export function decal(stage: Stage, p: V, r: number, c: number, alpha: number) {
  stage.draw(
    'decal',
    (s) => s.ring(O, 1, 1, white, Mat.Mark, 44),
    T(...p, 0, 0, 0, r),
    c,
    alpha,
    'translucent',
  );
}
export function coverage(stage: Stage, camera: Director, q: Tower | Ghost, focus: boolean, ghost = false) {
  const spec = defenses[q.kind];
  if (!spec) return;
  const valid = 'valid' in q ? q.valid : q.disabled <= 0;
  const arcRadians = q.arc ?? (spec.arc * PI) / 180;
  const c = !valid ? warning : focus ? arc : 0x63acd3;
  const center = ground(camera.layout, q, 0.078);
  const origin: V = [q.x, q.y + 0.057, q.z];
  const radius = max(0.07, q.range);
  const angle = clamp(arcRadians, 0.043, TAU);
  const m = T(...center, q.yaw, 0, 0, radius);
  const blind = q.kind === DefenseId.Mortar ? mortarDeadZone : 0;
  const inner = Math.min(1, blind / radius);
  const key = Math.round(angle * 1000) + '/' + Math.round(inner * 1000);
  // A translucent footprint and projected arc use the exact range of the tower.
  const projected = focus && stage.field?.([q.x, q.y, q.z], radius, q.yaw, angle, c, 0.96, -1, blind);
  if (!projected) {
    stage.draw(
      'coverage-disk/' + key,
      (s) => s.ring(O, 1, 1 - inner, white, Mat.Mark, 66, -angle * 0.5, angle * 0.5),
      m,
      c,
      focus ? 0.063 : 0.014,
      'translucent',
    );
    stage.draw(
      'coverage-band/' + key,
      (s) => {
        s.ring(O, 1, 0.009, white, Mat.Mark, 66, -angle * 0.5, angle * 0.5);
        if (inner > 0) s.ring(O, inner, 0.009, white, Mat.Mark, 44);
        if (angle < TAU - 0.001) {
          for (const side of sides) {
            const a = angle * side * 0.5;
            s.quad(
              [-0.004, 0, 0.001],
              [0.004, 0, 0],
              [sin(a + 0.003), 0, cos(a + 0.003)],
              [sin(a - 0.003), 0, cos(a - 0.003)],
              white,
              Mat.Mark,
            );
          }
        }
        for (let i = 0; i < 24; i++) {
          const k = i / 24;
          s.ring(O, 0.975, 0.004, white, Mat.Mark, 4, angle * (k - 0.5), angle * (k - 0.476));
        }
      },
      m,
      c,
      focus ? 0.867 : 0.331,
      'translucent',
    );
  }
  if (!focus) return;
  const fit = footing(camera.layout, q);
  if (fit) center[1] = q.y + fit.lift + 0.05;
  band(stage, center, spec.radius, c, 0.986, true, !valid);
  registration(stage, center, q.yaw, spec.radius, c);
  const x = sin(q.yaw),
    z = cos(q.yaw);
  const end = sum(center, [x * (spec.radius + 0.755), 0.011, z * (spec.radius + 0.755)]);
  const start = sum(center, [x * (spec.radius - 0.052), 0.01, z * (spec.radius - 0.052)]);
  if (fit) {
    const uphill = q.y + (z * (spec.radius + 0.755) * fit.rise) / fit.r;
    end[1] = max(end[1], uphill + 0.183);
  }
  line(stage, start, end, 0.044, c);
  for (const d of sides)
    line(stage, sum(end, [-x * 0.25 + d * z * 0.17, 0, -z * 0.25 - d * x * 0.17]), end, 0.028, c);
  if (q.surface && q.surface !== 'ground') {
    line(stage, center, origin, 0.023, c, 0.73);
    const wall = q.surface === 'wall';
    const lock: V = wall ? [q.x + x * 0.084, q.y, q.z + z * 0.084] : [q.x, q.y - 0.022, q.z];
    registration(stage, lock, q.yaw, spec.radius, c, wall);
    if (!wall) band(stage, lock, spec.radius, c, 0.948, true, !valid);
  }
  if (!valid && ghost) {
    for (const d of sides)
      line(
        stage,
        [q.x - 0.45, center[1] + 0.027, q.z - d * 0.45],
        [q.x + 0.45, center[1] + 0.021, q.z + d * 0.45],
        0.046,
        c,
        0.754,
      );
  }
}
/** Ring and wedge warnings always survive reduced particle budgets. */
export function telegraph(stage: Stage, camera: Director, f: Effect, k: number, t: number) {
  const p = ground(camera.layout, f.to ?? f, 0.079);
  const c = f.hostile ? warning : f.kind === 'wedge' ? edge : arc;
  const r = max(f.radius, 0.29);
  const pulse = 0.725 + 0.212 * cos(t * 7.754);
  const center = f.to ?? f;
  if (!stage.field?.([center.x, center.y, center.z], r, 0, TAU, c, 0.824 + 0.166 * pulse, k)) {
    decal(stage, p, r, c, 0.06 + 0.097 * k);
    band(stage, p, r, c, pulse, true, f.hostile);
    band(stage, p, r * (1.008 - 0.953 * k), c, 0.694, true);
    band(stage, p, r * 0.853, c, 0.48);
  }
  for (let i = 0; i < (r > 2 ? 8 : 4); i++) {
    const a = (i * PI) / 2 + (i < 4 ? 0 : PI * 0.25);
    const x = sin(a) * r,
      z = cos(a) * r;
    const tip = sum(p, [x * 0.689, 0.018, z * 0.689]);
    for (const side of sides) {
      const u = sum(p, [x * 0.807 + side * z * 0.046, 0.018, z * 0.807 - side * x * 0.046]);
      line(stage, u, tip, 0.024, c, 0.76);
    }
  }
  if (!f.to || f.kind !== 'wedge') return;
  const a = ground(camera.layout, f, 0.081),
    d = sub(p, a);
  const length = hypot(d[0], d[2]),
    width =
      f.cueKind === 'crystalBeam' || f.cueKind === 'moltenFissure'
        ? 1.4
        : f.cueKind === 'oreCart'
          ? 1.573
          : min(1.48, r * 0.557);
  if (length < 0.1) return;
  const m = T(...a, atan2(d[0], d[2]), -atan2(d[1], length), 0, width, 1, hypot(...d));
  const shape = f.cueKind === 'slam' || f.cueKind === 'ambush';
  const v = shape ? 0.128 : 1;
  stage.draw(
    'attack-wedge' + shape,
    (s) => s.quad([-v, 0, 0], [v, 0, 0], [1, 0, 1], [-1, 0, 1], white, Mat.Rune),
    m,
    c,
    0.143 + 0.137 * k,
    'translucent',
  );
  const flank: V = [(d[2] / length) * width, 0, (-d[0] / length) * width];
  for (const dir of sides) {
    const u = sum(a, scale(flank, v * dir)),
      b = sum(p, scale(flank, dir));
    line(stage, u, b, 0.038, c, 0.83);
  }
}
export function markers(stage: Stage, lens: Director, view: Mission, e: Environment) {
  const t = e.time;
  for (const signal of view.snapshot.signals) {
    const positions = signal.points.map((v) => ground(lens.layout, { ...v, y: Infinity }, 0.148));
    if (!positions.length) continue;
    const alpha = clamp((signal.end - view.snapshot.tick) * 0.066);
    const p = positions[0];
    const c = signal.owner === view.me ? 0xffd065 : arc;
    for (let j = 1; j < positions.length; j++)
      line(stage, positions[j - 1], positions[j], 0.091, c, 0.829 * alpha);
    if (positions.length > 1) continue;
    band(stage, p, 0.866, c, alpha, true);
    band(stage, p, 0.116 + ((t * 1.429) % 1) * 1.71, c, alpha * 0.628, true);
    const v: V = sum(p, [0, 2.669 + 0.149 * sin(t * 4), 0]);
    line(stage, p, v, 0.034, c, alpha * 0.661);
    stage.draw(
      'location-pin',
      (s) => {
        s.group(T(0, 0.188, 0, 0, PI / 2), () => s.hoop(O, 0.334, 0.059, white, Mat.Mark, 12, 5));
        s.crystal([0, 0.193, 0], 0.158, 0.44, white, Mat.Mark);
        s.rod([0, -0.116, 0], [0, -0.587, 0], 0.189, white, Mat.Mark, 0.007, 4);
      },
      T(...v, atan2(lens.forward[0], lens.forward[2])),
      c,
      alpha,
      'translucent',
    );
  }
  if (view.building && view.snapshot.phase === 'combat') {
    const p = view.snapshot.players.find((x) => x.id === view.me);
    if (p) band(stage, ground(lens.layout, p, 0.043), 10, 0x88cbb8, 0.457, false, true);
  }
}
