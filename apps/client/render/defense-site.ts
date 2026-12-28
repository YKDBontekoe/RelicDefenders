import { beneath, floorAt, gradient, type Layout, type Point } from '../../../packages/content/layout';
import { defenses } from '../../../packages/content';
import { Mat, O, PI, T, TAU, sin, cos, sides, type Sculpt, type V } from './sculpt';
import type { Stage } from './pipeline';
import { brass, ink, iron, steel } from './weapons';
type Site = Point & { kind: number; surface?: string; tier?: number };

/** A construction point is on the collision plane. The feet sit above the
 * uphill edge of their footprint. The foundation is independent of aim. */
export function footing(layout: Layout, t: Site) {
  if (t.surface && t.surface !== 'ground') return;
  const ramp = layout.solids.find(
    (s) => s.kind === 'ramp' && beneath(s, t.x, t.z) && Math.abs(floorAt(s, t.x, t.z) - t.y) < 0.105,
  );
  if (!ramp) return;
  const r = defenses[t.kind].radius * (t.kind === 0 ? 0.955 : 0.889) * (1 + 0.025 * ((t.tier ?? 1) - 1));
  const slope = gradient(ramp);
  const rise = r * Math.abs(slope);
  const yaw = (ramp.grade?.axis === 'x' ? PI / 2 : 0) + (slope < 0 ? PI : 0);
  return { r, rise, lift: rise + 0.122, yaw };
}
type Footing = NonNullable<ReturnType<typeof footing>>;

/** One shared wedge scales to the pitch of every ramp. The extra depth
 * at the bottom sinks into the lowest tread instead of leaving light leaks. */
function wedge(s: Sculpt) {
  const ring = (r: number, h: number, incline = false): V[] =>
    Array.from({ length: 12 }, (_, i) => {
      const a = (TAU * (i + 0.5)) / 12;
      const z = r * cos(a);
      return [sin(a) * r, h + (incline ? z : 0), z];
    });
  s.loft([ring(1, -0.44, true), ring(0.953, 0.91), ring(0.903, 1)], ink, Mat.Stone, false, true, steel);
  if (!s.detail) return;
  for (let i = 0; i < 5; i++) {
    const a = PI + ((i - 2) * PI) / 6;
    const y = 0.018 + 0.53 * cos(a);
    s.group(T(0.944 * sin(a), y, 0.944 * cos(a), a), () => {
      s.box(O, [0.128, 1.678 - 1.046 * cos(a), 0.068], iron, Mat.Metal, 0.021);
      s.box([0, 0.631 - 0.414 * cos(a), 0.041], [0.081, 0.124, 0.022], brass, Mat.Brass);
    });
  }
}
function cap(s: Sculpt) {
  s.cylinder(O, 1, 0.143, iron, Mat.Metal, 12, 0.964);
  s.cylinder([0, 0.029, 0], 0.992, 0.031, brass, Mat.Brass, 12);
  s.cylinder([0, 0.076, 0], 0.932, 0.027, ink, Mat.Metal, 12);
}

export function mountBase(stage: Stage, p: V, fit: Footing, tint: number, opacity: number, detail: number) {
  const { r, rise, lift } = fit;
  const layer = opacity < 1 ? 'translucent' : 'opaque';
  stage.draw(
    'tower/ramp',
    wedge,
    T(...p, fit.yaw, 0, 0, r, rise, r),
    tint,
    opacity,
    layer,
    undefined,
    detail,
  );
  stage.draw(
    'tower/cap',
    cap,
    T(p[0], p[1] + lift - 0.083, p[2], 0, 0, 0, r, 1, r),
    tint,
    opacity,
    layer,
    undefined,
    detail,
  );
}

function brackets(s: Sculpt) {
  for (let i = 0; i < 4; i++)
    s.group(T(0, 0, 0, ((i + 0.5) * PI) / 2), () => {
      s.ring(O, 1.17, 0.071, 0xffffff, Mat.Mark, 8, -0.292, 0.292);
      for (const d of sides)
        s.ring(O, 1.208, 0.167, 0xffffff, Mat.Mark, 2, d * 0.277 - 0.028, d * 0.277 + 0.028);
      s.ring(O, 1.079, 0.02, 0xffffff, Mat.Mark, 6, -0.223, 0.223);
    });
}
export function registration(stage: Stage, p: V, yaw: number, r: number, color: number, wall = false) {
  stage.draw('survey/locks', brackets, T(...p, yaw, wall ? PI * 0.5 : 0, 0, r), color, 0.967, 'translucent');
}
