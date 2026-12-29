import type { Director } from './camera';
import type { Stage } from './pipeline';
import { type V, Mat, clamp, sub, dot, max, min, lerp, scale, unit, cross } from './sculpt';
const white = 0xffffff;
/** A single tapered ribbon avoids the double brightness of both sides of
 * a tube. Clip in view space first so a beam passing behind the camera
 * never projects a giant triangle across the near plane. */
export function tracer(
  stage: Stage,
  lens: Director,
  from: V,
  to: V,
  radius: number,
  c: number,
  alpha: number,
  beam = false,
) {
  const front = 0.25;
  const a = sub(from, lens.eye),
    b = sub(to, lens.eye);
  const da = dot(a, lens.forward),
    db = dot(b, lens.forward);
  if (max(da, db) <= front || !(radius > 0) || alpha < 0.005) return;
  const start = da < front ? lerp(from, to, (front - da) / (db - da)) : from;
  const end = db < front ? lerp(to, from, (front - db) / (da - db)) : to;
  const projected = sub(scale(b, da), scale(a, db));
  const across = cross(projected, lens.forward);
  if (dot(across, across) < 1e-10) return;
  const side = unit(across);
  const span = sub(end, start);
  const pixelRadius = (beam ? 7.79 : 2.37) * clamp(lens.height / 842, 1, 1.56);
  const slope = (2 * Math.tan(lens.fov / 2) * pixelRadius) / lens.height;
  const u = scale(side, min(radius, max(front, da) * slope));
  const v = scale(side, min(radius, max(front, db) * slope));
  stage.draw(
    beam ? 'energy ribbon' : 'tracer',
    (s) => {
      s.quad([-1, 0, 0], [1, 0, 0], [0, 1, 1], [0, 1, -1], white, beam ? Mat.Beam : Mat.Tracer);
    },
    [u[0], span[0], v[0], start[0], u[1], span[1], v[1], start[1], u[2], span[2], v[2], start[2]],
    c,
    alpha,
    'add',
  );
}
