import { AbilityId, ElementId } from '../../../../packages/content/ids';
import { abilities } from '../../../../packages/content/abilities';
import type { Effect } from '../../../../packages/sim/types';
import type { Director } from './camera';
import { halo as glow, line, mote } from '../world/ambient';
import { white } from './indicators';
import { type Emitter, plume, stream } from './magic';
import { type Anchor, haze as smoke } from '../actors/arms';
import { elements } from '../actors/weapons';
import {
  type V,
  type Sculpt,
  T,
  O,
  PI,
  TAU,
  Mat,
  clamp,
  cos,
  dot,
  lerp,
  max,
  min,
  point,
  random,
  segment,
  sides,
  sin,
  sub,
  sum,
} from './sculpt';

const gold = 0xffbc43,
  ice = 0x6eeaff,
  fire = 0xff6524,
  plasma = 0x52bbff,
  leaf = 0x65ff99,
  soul = 0x41ffe1,
  violet = 0xc070ff;
const colors = [gold, fire, plasma, leaf, violet, 0xceff55];
const radial = (p: V, angle: number, r: number, y: number): V => [
  p[0] + sin(angle) * r,
  p[1] + y,
  p[2] + cos(angle) * r,
];
const up = (p: V, y: number): V => [p[0], p[1] + y, p[2]];
const out = (k: number) => 1 - (1 - k) ** 3;
const depth = (lens: Director, p: V) => dot(sub(p, lens.eye), lens.forward);

// Walking through a blast should never expand a billboard over the whole view.
function nearFade(draw: typeof smoke): typeof smoke {
  return (stage, lens, p, size, c, opacity) => {
    const d = depth(lens, p);
    if (d > 0.8) draw(stage, lens, p, min(size, d * 0.66), c, opacity * clamp((d - 0.8) / 1.65));
  };
}
const halo = nearFade(glow);
const haze = nearFade(smoke);

interface Phase extends Emitter {
  sparse?: boolean;
  f: Effect;
  p: V;
  k: number;
  caster?: Anchor;
  yaw?: number;
}

// Stationary footprint for reduced motion and the tactical map.
function dial(s: Sculpt) {
  // Keep the center open for threats and the reticle.
  for (let i = 0; i < 12; i++) {
    const a = (TAU * i) / 12;
    s.ring(O, 0.93, 0.027, white, Mat.Mark, 6, a + 0.05, a + 0.4);
    s.group(T(0, 0, 0, a), () => {
      const r = i % 3 ? 0.83 : 0.67;
      s.tri([-0.046, 0, 0.98], [0.046, 0, 0.98], [0, 0, r], white, Mat.Mark);
      s.quad([0, 0, 1.08], [0.028, 0, 1.02], [0, 0, 0.96], [-0.028, 0, 1.02], white, Mat.Mark);
    });
  }
}
function release(phase: Phase, c: number) {
  const { stage, lens, p, k, f, detail } = phase;
  const power = sin(PI * k) ** 0.6;
  const rng = random(f.id);
  const reach = 0.6 + sin(k * PI) * 0.6;
  if (depth(lens, p) < 1) return;
  if (detail) stage.light(up(p, 0.8), c, 4.7, 2.3 * power);
  if (f.ultimate === AbilityId.Citadel) wings(phase);
  const core = up(p, 0.12);
  haze(stage, lens, core, reach * 1.9, 0x211638, 0.64 * power);
  halo(stage, lens, core, reach * 1.67, c, 0.47 * power);
  // Tiny flecks lift from the ground in the wake of a pair of swirls.
  const flecks = phase.sparse ? 5 : detail ? 44 : 13;
  for (let i = 0; i < flecks; i++) {
    const a = 2.4 * i;
    const t = clamp(k * 1.43 - rng() * 0.43);
    const v = radial(p, a + 2.17 * t, reach * (0.52 + 0.78 * rng()), 0.1 + t * (0.57 + 2.44 * rng()));
    const size = 0.017 + 0.044 * rng(),
      stretch = 1.2 + 1.18 * rng();
    if (depth(lens, v) > 1.5 && t > 0 && t < 1) {
      mote(stage, v, size, i % 4 ? c : white, sin(PI * t), stretch, a, -0.54);
      if (detail && i % 4 === 0) halo(stage, lens, v, 0.17, c, sin(PI * t) * 0.72);
    }
  }
  for (const sign of sides) {
    stream(
      phase,
      (u) => {
        const a = k * 4.9 + u * 2.83 + (sign === 1 ? PI : 0);
        return radial(p, a, reach * (1.12 - 0.43 * u), 0.1 + 0.2 * u + u * u * (0.25 + 1.44 * k));
      },
      0.29 * reach,
      c,
      0.78 * power,
    );
    if (phase.sparse) break;
  }
}

function burst({ stage, lens, p, f, k, detail }: Phase, c: number, accent: number, size: number) {
  const rng = random(f.id);
  const fade = 1 - k;
  const core = up(p, 0.55);
  const d = depth(lens, core);
  if (d > 0.8) {
    halo(stage, lens, core, min(d * 0.35, size * (0.58 + k)), c, 0.85 * fade ** 2);
    if (detail) stage.light(core, c, size * 1.6, 3 * fade ** 2);
  }
  haze(stage, lens, core, size * (0.37 + k), 0x24183b, 0.67 * fade);
  for (let i = 0; i < (detail ? 34 : 8); i++) {
    const a = i * 2.4;
    const r = size * (0.35 + 1.05 * rng());
    const h = size * (0.31 + rng());
    const t = clamp(k * (0.87 + 0.55 * rng()));
    const at = (u: number) => radial(p, a, r * u, 0.1 + h * u * (1.6 - 1.42 * u));
    const v = at(t);
    const tint = i % 3 ? c : accent;
    if (depth(lens, v) < 1.2 || t >= 1) continue;
    if (i % 3 === 0) mote(stage, v, 0.04 + 0.052 * fade, tint, fade, 2.4, a, t * 5);
    else if (t > 0) line(stage, at(max(0, t - 0.11)), v, 0.034 * fade, tint, fade);
  }
}

// The wing motif on the Vanguard's shield unfolds from the shoulders.
// Stagger the pinions so the tips follow the leading edge, then fold back.
function wings(phase: Phase) {
  const { stage, lens, p, k, detail, caster } = phase;
  const root = caster ? up(caster.head, -0.36) : up(p, 1.1);
  const yaw = phase.yaw ?? 0;
  const power = clamp(5 * k) * clamp((1 - k) * 3);
  const n = detail ? 8 : 5;
  for (const sign of sides) {
    const place = (x: number, y: number, z: number): V => [
      root[0] + x * sign * cos(yaw) + sin(yaw) * z,
      root[1] + y,
      root[2] - x * sign * sin(yaw) + cos(yaw) * z,
    ];
    const open = sin(PI * k) ** 0.51;
    for (let i = 0; i < n; i++) {
      const rank = i / (n - 1);
      const t = clamp(k * 1.52 - rank * 0.18);
      const spread = out(clamp(t * 2.85)) * (1 - 0.67 * clamp((t - 0.75) * 4));
      const lift = 0.48 + 0.51 * sin(k * PI * 1.64 + 0.44 * rank);
      const path = (u: number) => {
        const x = 0.14 + u * spread * (2.96 - 0.99 * rank);
        const y = 0.26 * open + u * (1.37 + lift - 2.37 * rank) + 0.51 * sin(PI * u * 1.64) * open;
        return place(x, y, 0.23 + 0.88 * u * u + 0.27 * rank + 0.35 * sin(t * 4) * u);
      };
      stream(phase, path, 0.55 - 0.09 * rank, i % 2 ? 0xff7310 : 0xffb327, power * 0.76);
      if (detail) {
        const q = path(0.9);
        halo(stage, lens, q, 0.56, 0xff9923, 0.43 * power);
        for (let j = 0; j < 4; j++) {
          const v = path(0.63 + 0.108 * j);
          const tip = up(v, 0.41 * sin(j * 5 + i) + 0.54 * (k - 0.5));
          mote(stage, tip, 0.037, i % 2 ? gold : white, power, 1.87, yaw, k * 7);
        }
      }
    }
    const arch = (u: number) =>
      place(0.19 + 2.6 * u * open, 0.23 + open * (0.52 * sin(PI * u * 1.76) + 1.93 * u), 0.32 + u * u * 1.21);
    stream(phase, arch, 0.42, 0xffdf70, power * 0.9, true);
    for (let i = 0; i < 5; i++) {
      const p = place((0.71 + 0.27 * i) * open, 0.36 + 0.17 * i, 0.87);
      plume(phase, p, 1.24, 0xff740a, power * 0.56, sign * (0.7 + 0.13 * i), 0.67);
    }
    const joint = place(0.76 * open, 0.63 * open, 0.41);
    plume(phase, joint, 0.82, 0xff6914, power * 0.67, k * sign);
    halo(stage, lens, joint, 0.72, gold, 0.78 * power);
  }
}
function citadel(phase: Phase) {
  const { stage, lens, p, k, detail } = phase;
  burst(phase, gold, white, 4.7);
  const n = detail ? 9 : 5;
  const r = 0.82 + out(k) * 4.7;
  const power = sin(PI * k) ** 0.56;
  for (let i = 0; i < n; i++) {
    const a = (TAU * i) / n;
    const q = radial(p, a, r, 0.13);
    if (depth(lens, q) < 1.76) continue;
    haze(stage, lens, q, 1.24 + k * 0.65, 0xa55737, 0.69 * power);
    plume(phase, q, 1.14, 0xff7817, 0.71 * power, a - 0.73 * k);
    if (i % 2 === 0)
      stream(
        phase,
        (u) => radial(p, a + u * 0.44 - k, r + 0.67 * u, 0.15 + 1.32 * u * u + 0.18 * sin(5 * u)),
        0.37,
        0xff9a0b,
        power * 0.91,
      );
  }
}

function frost(phase: Phase, r: number, power: number, turn: number) {
  const { stage, lens, p, detail, k } = phase;
  const radius = min(r, 10);
  if (power < 0.02) return;
  for (let i = 0; i < (detail ? 19 : 8); i++) {
    const a = i * 2.4;
    const h = power * (0.83 + 0.74 * cos(i * 4.1));
    const v = radial(p, a, radius * (0.28 + 0.21 * sin(i * 1.8)), h * 0.34);
    if (depth(lens, v) < 1.5 || h <= 0) continue;
    stage.draw(
      'ice lance',
      (s) => s.crystal(O, 0.19, 1, 0x68bfff, Mat.Crystal, 5),
      T(...v, a, 0.37 + turn, 0, 0.74 * power, h, 0.74 * power),
      white,
      0.74 * power,
      'translucent',
    );
    if (i % 2 === 0) plume(phase, v, 1.64, 0x166bf0, 0.66 * power, a);
    if (detail) mote(stage, up(v, 0.38 * h), 0.051, white, power, 2, a, 0.43 + turn);
  }
  for (const sign of sides) {
    stream(
      phase,
      (u) => {
        const a = sign * 1.52 + k * 2.7 + u * 2.6;
        return radial(p, a, radius * (0.31 + 0.09 * u), 0.14 + u * u * 1.1 + 0.22 * sin(8 * u + k * 3));
      },
      0.54,
      ice,
      power * 0.71,
    );
  }
}

function meteor(phase: Phase) {
  const { stage, lens, p, k, f, detail } = phase;
  frost(phase, f.radius, clamp(0.17 + 4 * k), 0);
  const h = 9.6 * (1 - k ** 1.25);
  const rock = sum(p, [-h * 0.58, h + 0.68, h * 0.29]);
  if (depth(lens, rock) < 1.7) return;
  stage.draw(
    'falling star',
    (s) => {
      s.oval(O, [1.01, 0.98, 1.04], white, Mat.Cinder, 13, 9, false);
      for (let i = 0; i < 21; i++) {
        const a = i * 2.4;
        s.group(T(0, 0, 0, a, 1.1 * sin(i * 1.83)), () =>
          s.oval([0, 0, 0.93], [0.36, 0.31, 0.19], white, Mat.Cinder, 5, 4, false),
        );
      }
    },
    T(...rock, k * 5, k * 3),
  );
  halo(stage, lens, rock, 3.47, 0xff4b0d, 0.72);
  if (detail) stage.light(rock, fire, 9, 4.7);
  const wake = (t: number) => sum(rock, [-3.76 * t, 6.52 * t, 1.87 * t]);
  // Roll the hottest filaments tightly around the rock. Turbulent smoke
  // opens up into a much wider tail as it travels away from the core.
  for (let i = 0; i < (detail ? 12 : 5); i++) {
    const t = (i * 0.618 + k * 1.43) % 1;
    const a = 4.7 * i + k * 1.6;
    const v = radial(wake(t), a, 0.67 + 0.61 * t, 0);
    haze(stage, lens, v, 1.75 + 1.86 * t, 0x451935, 0.86 * (1 - t * t));
    plume(phase, v, 1.6 + t, i % 3 ? 0xff3d06 : 0xff9a0d, 0.86 * (1 - t), a);
  }
  for (let i = 0; i < (detail ? 6 : 3); i++) {
    stream(
      phase,
      (u) => {
        const t = 1 - u;
        const a = (TAU * i) / 6 + sin(t * 4 + k * 6) + t * 5;
        return radial(wake(t), a, 0.86 + 0.58 * t, 0.24 * sin(a));
      },
      i % 2 ? 0.54 : 1.04,
      i % 2 ? 0xffbd30 : 0xff330a,
      0.89,
      i % 2 === 1,
    );
  }
  for (let i = 0; i < (detail ? 36 : 10); i++) {
    const t = (i * 0.618 + k * 2) % 1;
    const a = i * 4.93 + k * 4;
    const v = radial(wake(t), a, 1.13 + t * 1.49, 0);
    mote(stage, v, 0.058 + 0.038 * (1 - t), i % 4 ? fire : gold, sin(PI * t), 2.8, -1.11, 0.54);
  }
}

function eruption(phase: Phase) {
  const { stage, lens, p, k, detail } = phase;
  const n = detail ? 13 : 6;
  const fade = 1 - k;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4;
    const q = radial(
      p,
      a,
      0.51 + 4.41 * out(k) * (0.75 + 0.23 * cos(i * 7)),
      0.44 + sin(PI * k) * (1.77 + 1.24 * sin(i * 7)),
    );
    if (depth(lens, q) < 1.9) continue;
    haze(stage, lens, q, 1.86 + k * 1.91, 0x422339, fade * 0.88);
    plume(phase, q, 1.54 + 1.31 * k, i % 3 ? 0xff4514 : 0xffac20, clamp(fade * 1.39 - 0.35), a + k, 1.47);
    if (i < 6)
      stream(
        phase,
        (u) => {
          const t = clamp(k * 1.53) * u;
          return radial(
            p,
            a + t * 0.82,
            0.42 + t * (4.44 + 0.91 * sin(i * 6)),
            0.14 + sin(t * 2.66) * (1.62 + 1.27 * cos(7 * i)),
          );
        },
        0.71 * fade,
        i % 2 ? 0xff920c : 0xff390c,
        0.97 * fade,
      );
    if (detail) {
      const t = clamp(k * 1.38);
      const v = radial(p, a, 5.7 * t, 0.15 + (1.51 + 0.91 * sin(i * 7)) * sin(t * PI));
      if (t < 1 && depth(lens, v) > 1.6)
        stage.draw(
          'cinder',
          (s) => s.crystal(O, 0.83, 1.45, white, Mat.Cinder),
          T(...v, a, t * 9, t * 5.2, 0.22 * fade),
        );
    }
  }
}

function column(phase: Phase, c: number) {
  const { stage, lens, f, k, detail } = phase;
  if (!f.to) return;
  const foot = point(f.to),
    top = point(f);
  const d = depth(lens, foot);
  if (d < 0.6) return;
  if (f.ultimate === AbilityId.FallingStar) {
    for (const sign of sides)
      stream(
        phase,
        (u) => radial(foot, sign * 1.57 + u * 4 + 2 * k, (1.2 + u) * k, 0.34 + u * 6.92),
        1.58,
        fire,
        (1 - k) ** 2,
      );
    return;
  }
  const fade = 1 - k;
  const hot = up(foot, 0.44);
  halo(stage, lens, hot, 2.4, c, fade * 0.9);
  plume(phase, hot, 1.77, 0x1841fb, fade * 0.94, f.id, 1.36);
  // A full pulse goes straight to the confirmed point. Secondary arcs
  // break apart around it, leaving the origin and destination fixed.
  stream(phase, (u) => lerp(foot, top, u), 0.34 + 0.57 * fade, 0x214aff, fade);
  for (let i = 0; i < (detail ? 3 : 1); i++) {
    const seed = f.id * 2.7 + i * 2.1;
    stream(
      phase,
      (u) => {
        const v = lerp(foot, top, u);
        const deviation = sin(PI * u) * (0.58 + 0.29 * sin(u * 39 + seed + 8 * k));
        return radial(v, seed + u * 5 - 3 * k, deviation, 0);
      },
      0.16 + 0.08 * fade,
      i ? 0x4afaff : 0xafffff,
      fade,
      true,
    );
  }
}
function battery(phase: Phase) {
  const { stage, lens, p, k, detail } = phase;
  const power = clamp(9 * k) * clamp(7 * (1 - k));
  const eye = up(p, 5.91);
  if (depth(lens, eye) < 1.5) return;
  // A rotating thunderhead builds above the target before the first
  // strike. The core stays fixed through all twelve discharges.
  for (let i = 0; i < (detail ? 12 : 5); i++) {
    const a = 2.4 * i + k * 3.1;
    const q = radial(eye, a, (1.14 + 0.7 * sin(i * 7.4)) * power, 0.42 * sin(i * 4.2 + k * 3));
    plume(phase, q, 4.23, 0x171447, power * 0.94, a + 1.12, 0.79);
    plume(phase, q, 1.94, i % 3 ? 0x263adc : 0x5d24cc, power * 0.73, a, 0.72);
  }
  for (let i = 0; i < (detail ? 4 : 2); i++) {
    stream(
      phase,
      (u) => {
        const a = (i * PI) / 2 + u * 3.9 + k * 7.8;
        return radial(eye, a, (0.24 + u * 3.83) * power, u * 0.92 + 0.28 * sin(5 * u + i + 0.8 * k));
      },
      1.14,
      i % 2 ? 0x00acff : 0x303aff,
      0.94 * power,
    );
  }
  halo(stage, lens, eye, 2.76, plasma, power);
  halo(stage, lens, eye, 0.88, white, power * 1.52);
  if (detail) stage.light(eye, 0x477aff, 8.6, 4.2 * power);
}

function arrow(s: Sculpt) {
  s.rod([0, 0.13, 0], [0, 1, 0], 0.022, 0xffd982, Mat.Brass, 0.014, 5);
  for (const a of [0, PI / 2])
    s.group(T(0, 0, 0, a), () => {
      s.tri([-0.095, 0.22, 0], O, [0.095, 0.22, 0], 0xe8ff91, Mat.Light);
      for (const sign of sides)
        s.tri([0, 0.76, 0], [sign * 0.1, 1.05, 0], [0, 0.97, 0], 0x41c880, Mat.Crystal);
    });
}
function leafShard(s: Sculpt) {
  for (const sign of sides)
    s.quad(
      [0, -1, 0],
      [0.44 * sign, -0.33, 0],
      [0.34 * sign, 0.52, 0.11],
      [0, 1, 0.41],
      sign > 0 ? 0x9ee855 : 0x34ad77,
      Mat.Crystal,
      undefined,
      0xffd859,
    );
}
function hunt(phase: Phase) {
  const { stage, lens, f, k, detail } = phase;
  if (!f.to) return;
  const target = point(f.to);
  const fade = 1 - k;
  for (let i = 0; i < (detail ? 3 : 1); i++) {
    const t = clamp((k - i * 0.14) * 2.24);
    if (t === 0) continue;
    const a = i * 2.4 + f.id;
    const start = radial(point(f), a, 2.4, i * 0.49);
    const path = (v: number) => radial(lerp(start, target, v), a + v * 3.47, 1.72 * sin(PI * v), 0);
    const head = path(t),
      tail = path(t - 0.13);
    if (depth(lens, tail) < 1.1) continue;
    stage.draw('hunt broadhead', arrow, segment(head, tail), white, 0.94 * clamp(fade * 2), 'translucent');
    if (t < 1 || i === 0)
      stream(
        phase,
        (u) => path(t - (1 - u) * 0.74),
        i ? 0.23 : 0.47,
        i === 1 ? 0xffbe22 : 0x00f39c,
        fade * (t < 1 ? 0.89 : 0.39),
      );
    if (detail) halo(stage, lens, head, 0.74, i ? leaf : 0xffe54c, 0.84 * fade);
  }
  if (k < 0.29) return;
  const hit = sin((PI * (k - 0.29)) / 0.71);
  plume(phase, up(target, 0.37), 1.56, 0x049d64, hit * 0.82, f.id);
  if (detail)
    for (let j = 0; j < 7; j++) {
      const angle = f.id + j * 2.4;
      const pos = radial(target, angle + k * 2, (0.28 + 0.11 * j) * hit, 0.19 + hit * (0.53 + 0.25 * j));
      stage.draw('hunt leaf', leafShard, T(...pos, angle, angle + 9 * k, angle + 3 * k, hit * 0.123));
    }
}

function parade(phase: Phase) {
  const { stage, lens, p, k, detail, f } = phase;
  const power = sin(PI * k) ** 0.62;
  // Wisps trace the same inward spiral as the drain. Stagger the
  // convergence and split off thinner currents along the crests.
  const n = detail ? 6 : 3;
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n;
    const t = clamp((k - (i % 3) * 0.061) * 1.13);
    const path = (v: number, offset = 0) => {
      const u = clamp(v);
      const r = 0.46 + min(9.7, f.radius * 0.62) * (1 - u) ** 1.39;
      const lift = sin(PI * u);
      const h = 0.19 + 1.44 * u + lift * (1.59 + 0.69 * sin(7.5 * u + a * 2) + offset);
      return radial(p, a + 3.26 * u + 0.19 * offset, r + offset * 0.38 * lift, h);
    };
    const q = path(t);
    const glow = sin(PI * t) ** 0.65 * clamp((depth(lens, q) - 1.4) / 1.84);
    if (glow < 0.018) continue;
    const color = i % 2 ? 0x9b42ff : 0x5041ff;
    const tail = (v: number, offset = 0) => path(t - (1 - v) * 0.49, offset);
    stream(phase, (u) => tail(u), 1.13, color, 0.9 * glow);
    stream(phase, (u) => tail(u, 0.36 * sin(u * 6 + i)), 0.33, i % 2 ? soul : 0xec8bff, glow, true);
    plume(phase, q, 0.81, color, 0.97 * glow, a + t * 3);
    halo(stage, lens, q, 0.92, soul, 0.91 * glow);
    halo(stage, lens, q, 0.34, white, 1.3 * glow);
    if (detail) {
      stream(phase, (u) => tail(u, 0.51 * cos(u * 5 + i)), 0.14, 0x91ceff, 0.83 * glow, true);
      for (let j = 0; j < 13; j++) {
        const s = (j * 0.618 + k * 1.21) % 1;
        const v = tail(s, 0.58 * sin(j * 4.2 + i));
        if (depth(lens, v) > 1.85)
          mote(stage, v, 0.022 + 0.044 * s, j % 2 ? soul : 0xefadff, glow * sin(PI * s), 1.67, a, t * 4);
      }
    }
  }
  for (let i = 0; i < (detail ? 11 : 6); i++) {
    const a = i * 2.4 + k * 3.2;
    const v = radial(p, a, (1 - k) * 5.7 + 0.61, 0.44 + 0.53 * sin(a * 2));
    if (depth(lens, v) > 1.7) plume(phase, v, 1.74, 0x4814a6, power * 0.71, a);
  }
  if (detail) stage.light(up(p, 1.6), 0x6d31ff, 6.6, power * 4.3);
}

// Each element unwinds from the same centre. The server may rotate the
// order according to the equipped element, so sample the actual strike.
function transmute(phase: Phase) {
  const { stage, lens, p, k, f, detail } = phase;
  const c = elements[f.element];
  const fade = 1 - k;
  const r = min(f.radius, 7);
  const power = sin(PI * k) ** 0.61 * clamp((1 - k) * 1.78);
  burst(phase, c, white, r * 0.41);
  for (const sign of sides) {
    const path = (u: number) => {
      const h = power * (1.12 + 3.46 * u);
      const a = sign * 1.57 + u * 5.2 + k * 3.1 + f.element;
      return radial(p, a, r * (0.15 + 0.33 * (1 - u)) * out(k), h);
    };
    stream(phase, path, 0.79, c, power * 0.85);
    if (detail) plume(phase, path(0.38), 1.87, c, power * 0.67, k * sign);
  }
  if (f.element === ElementId.Ice) {
    frost(phase, r, power, k);
    return;
  }
  const n = detail ? 7 : 4;
  for (let i = 0; i < n; i++) {
    const a = (TAU * i) / n + k * 1.32;
    const v = radial(p, a, r * (0.2 + 0.49 * out(k)), 0.13);
    if (depth(lens, v) < 1.35) continue;
    if (f.element === ElementId.Electricity) {
      // Lightning branches out from the top of the vortex, ending inside
      // the blast. Keep both forks in sync as the shock front expands.
      const peak = up(p, 3.8 * fade + 0.38);
      if (depth(lens, peak) < 1.35) continue;
      stream(
        phase,
        (u) => {
          const q = lerp(peak, v, u);
          return radial(
            q,
            i * 3 + u * 47 + 12 * k,
            0.41 * sin(PI * u),
            0.32 * sin(u * 37 + 9 * k) * sin(u * PI),
          );
        },
        0.25,
        0x9e43ff,
        power,
      );
      if (detail) plume(phase, v, 1.56, 0x6220f2, power * 0.86, a);
    } else if (f.element === ElementId.Poison) {
      const bubble = up(v, k * (2.33 + 0.94 * sin(i * 2.1)));
      const size = 0.13 + 0.082 * sin(i * 3.4);
      plume(phase, bubble, 1.78, 0x31c92c, power * 0.84, a);
      stage.draw(
        'venom drop',
        (s) => s.oval(O, [1, 1.25, 1], 0x18af48, Mat.Crystal, 10, 7, true, 0xc0ff2e),
        T(...bubble, a, k * 3, a, size * power),
        white,
        0.67 * power,
        'translucent',
      );
      halo(stage, lens, bubble, 0.82, c, 0.53 * power);
      if (detail)
        for (let j = 0; j < 4; j++) {
          const w = radial(bubble, j * 2.4, 0.51 * power, 0.83 * sin(j * 6.8 + i));
          mote(stage, w, 0.076, c, power, 1.26, a, k);
        }
    } else {
      const q = up(v, power * (0.78 + 0.48 * sin(6.7 * i)));
      plume(phase, q, 1.47, i % 3 ? 0xff3411 : 0xff9a0a, power * 0.94, a * 0.19, 1.66);
      if (i % 2 === 0)
        stream(phase, (u) => radial(q, a + 3 * u, 0.82 * u, 3.37 * u - 0.51), 0.83, fire, power * 0.96);
      halo(stage, lens, q, 1.25, fire, 0.41 * power);
    }
  }
}

/** All stages sample immutable event time. Late snapshots join mid-animation,
 * and no client timer can produce a delayed strike after a wave ends. */
export function ultimateEffect(phase: Phase, still: boolean) {
  const { f, k } = phase;
  if (f.ultimate == null) return;
  const c =
    f.ultimate === AbilityId.Transmutation && f.kind !== 'summon'
      ? elements[f.element]
      : colors[abilities[f.ultimate].classId];
  if (still) return reducedUltimate(phase, c);
  if (f.kind === 'summon') return release(phase, c);
  if (f.kind === 'beam') return column(phase, c);
  switch (f.ultimate) {
    case AbilityId.Citadel:
      return citadel(phase);
    case AbilityId.FallingStar:
      if (f.kind === 'mark') return meteor(phase);
      burst(phase, fire, gold, 6);
      eruption(phase);
      frost(phase, f.radius, 1 - k, k * 3);
      return;
    case AbilityId.SkyBattery:
      if (f.kind === 'mark') return battery(phase);
      return burst(phase, plasma, 0xd78bff, 3);
    case AbilityId.WildHunt:
      return hunt(phase);
    case AbilityId.NightParade:
      return parade(phase);
    case AbilityId.Transmutation:
      return transmute(phase);
  }
}

function reducedUltimate({ stage, p, f, k }: Phase, c: number) {
  const center = f.to ? up(point(f.to), 0.09) : p;
  const size = f.kind === 'shot' ? 0.86 : f.kind === 'beam' ? 1.33 : f.radius;
  // The actual range is drawn by the terrain-aware boundary pass.
  if (f.kind !== 'shot')
    stage.draw(
      'ultimate dial',
      dial,
      T(...center, 0, 0, 0, min(2, size)),
      c,
      0.18 * clamp(4 * (1 - k)),
      'add',
    );
  return;
}
