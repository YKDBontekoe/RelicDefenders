import { type Design, specification } from '../../../../packages/content/frontier/rules';
import { bridgePose } from './castleBridge';
import { absolute, envelope, footprint } from '../../../../packages/content/frontier/placement';
import type { Point } from '../../../../packages/content/layout';
import type { Environment, Stage } from '../core/pipeline';
import type { Director } from '../core/camera';
import { at, T, type V, point, sides } from '../core/sculpt';
import { drawTower } from '../defenses/fortifications';
import { exhibitTower } from './exhibits';
import { line, band } from './ambient';

/** Keep the actual mount, bearing, tier and branches in a staged row or a whole-castle preview. */
export function stagedDefense(
  stage: Stage,
  lens: Director,
  e: Environment,
  core: Point,
  p: Design,
  tint: number,
) {
  const link = p.defense;
  if (!link) return;
  const at = absolute(core, p);
  const variant = Math.max(0, link.branch) + 2 * Math.max(0, link.evolution);
  const tower = exhibitTower(link.kind, p.yaw, p.tier, variant);
  Object.assign(tower, at, { surface: link.surface });
  drawTower(stage, tower, e, lens, { ghost: true, ghostTint: tint });
  const box = envelope(core, p);
  band(stage, [box.x, box.y + 0.071, box.z], box.w * 0.56, tint);
}

/** Mark the reserved space with short corners. The arrow shows the front or climbs up a slope. */
export function placementMarks(stage: Stage, core: Point, p: Design, color: number) {
  const box = footprint(core, p);
  const a = box.w / 2,
    b = box.d / 2;
  const corners: V[] = [
    [-a, 0.045, -b],
    [a, 0.045, -b],
    [a, 0.045, b],
    [-a, 0.045, b],
  ];
  const root = T(...point(box));
  const rise = Math.min(0.52, box.h + 0.05);
  corners.forEach((v, i) => {
    const here = at(root, v);
    line(stage, here, at(root, corners[(i + 1) % 4]), 0.036, color);
    line(stage, here, at(root, [v[0], rise, v[2]]), 0.022, color, 0.91);
  });
  const hill = p.kind === 'ramp' || p.kind === 'stairs';
  if (
    !hill &&
    !p.defense &&
    ['floor', 'foundation', 'platform', 'pillar', 'light', 'urn', 'rug'].includes(p.kind)
  )
    return;
  const dim = specification(p);
  const facing = T(...point(box), p.yaw);
  const far = dim.d / 2;
  if (p.kind === 'drawbridge') {
    // The bright axle stays at the near end. Trace the free corners through their real arc.
    const pin = (side: number): V => at(facing, [(side * dim.w) / 2, dim.h + 0.06, -far + dim.h / 2]);
    line(stage, pin(-1), pin(1), 0.065, color);
    for (const side of sides) {
      const tip: V = [(side * dim.w) / 2, dim.h / 2, far];
      for (let i = 0; i < 9; i++) {
        const from = at(bridgePose(facing, i / 9), tip);
        const to = at(bridgePose(facing, (i + 0.69) / 9), tip);
        line(stage, from, to, 0.023, color, 0.68);
      }
    }
  }
  const route = (z: number): V => at(facing, [0, hill ? 0.192 + dim.h * (z / dim.d + 0.5) : 0.115, z]);
  const end = hill ? far - 0.18 : far + 0.816;
  const start = hill ? 0.13 - far : far + 0.045;
  const tip = route(end);
  line(stage, route(start), tip, 0.044, color);
  const wing = route(end - 0.382);
  for (const d of sides) {
    const lateral = at(facing, [d * 0.28, 0, 0]);
    line(stage, [wing[0] + lateral[0] - box.x, wing[1], wing[2] + lateral[2] - box.z], tip, 0.048, color);
  }
}
