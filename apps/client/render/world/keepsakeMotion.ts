import type { Director } from '../core/camera';
import type { Stage, Environment } from '../core/pipeline';
import { type M, type V, T, at, multiply, pivot, sin, cos, TAU, PI } from '../core/sculpt';
import type { Module } from './castleWalls';
import { halo, mote, band } from './ambient';

/** Keep hinges in local space so a miniature and a rotated full-size prize share the same motion. */
export function keepsakePose(kind: Module, root: M, time: number): M[] | undefined {
  switch (kind) {
    case 'bell': {
      const wind = 0.6 + 0.4 * cos(0.74 * time);
      const shell = multiply(root, pivot([0, 2.285, 0], 0, 0.22 * wind * sin(time * 3.1)));
      const tongue = multiply(shell, pivot([0, 1.625, 0], 0, -0.42 * wind * sin(time * 3.1 - 0.64)));
      return [root, shell, tongue];
    }
    case 'tree':
      return [
        root,
        multiply(root, pivot([0.13, 1.665, 0.059], 0, 0.026 * sin(time * 1.35), 0.041 * sin(time * 1.63))),
      ];
    case 'hart':
      return [
        root,
        multiply(root, pivot([0, 1.324, 0.471], 0.27 * sin(1.134 * time), 0.036 + 0.094 * sin(time * 1.6))),
      ];
    case 'phoenix': {
      const sweep = 0.23 + 0.49 * sin(time * 2.83);
      return [
        root,
        multiply(root, pivot([-0.12, 1.77, 0], sweep)),
        multiply(root, pivot([0.12, 1.77, 0], -sweep)),
      ];
    }
    case 'spire':
      return [root, multiply(root, T(0, 0.146 * sin(time * 1.27), 0, time * 0.638))];
    case 'vane':
      return [root, multiply(root, T(0, 0, 0, sin(time * 0.57) * 1.12 + 0.17 * sin(time * 2.15)))];
    case 'lotus':
      return [root, multiply(root, T(0, 0.057 * sin(time * 1.71), 0, time * 0.74))];
  }
}

function fountain(stage: Stage, root: M, t: number, size: number) {
  // Water leaves the raised cup and accelerates down towards the basin.
  for (let i = 1; i < 12; i += 2) {
    const phi = (TAU * i) / 12;
    const jet = (u: number): V => {
      const r = 0.422 + u * 0.889;
      return at(root, [sin(phi) * r, 1.293 + u * 0.56 - 1.355 * u * u, cos(phi) * r]);
    };
    for (let j = 0; j < 7; j++) {
      const u = (t * 1.76 + j / 7 + i * 0.04) % 1;
      mote(stage, jet(u), size * (0.039 - 0.013 * u), j % 2 ? 0xa9f4ff : 0x50caff, 0.86, 1 + 0.54 * u);
    }
    const age = (t * 1.75 + i / 5) % 1;
    band(stage, jet(1), size * (0.05 + age * 0.148), 0xcdeaff, 0.66 * (1 - age), true);
  }
}

/** Local, decorative light. No save mutation or events are inferred from animation. */
export function keepsakeGlow(stage: Stage, lens: Director, e: Environment, k: Module, root: M, size = 1) {
  const t = e.still ? 0 : e.time;
  if (k === 'spire') {
    const center = at(root, [0, 3.985, 0]);
    stage.light(center, 0x68bfef, 6.1, 1.64);
    halo(stage, lens, center, 2.29, 0x84e3fd, 0.362);
    for (let i = 0; i < 14; i++) {
      const a = i * 2.39 + t * 0.5;
      const u = (i * 0.238 + t * 0.141) % 1;
      mote(
        stage,
        at(root, [1.187 * sin(a), 1.558 + u * 4.953, 1.187 * cos(a)]),
        0.044,
        0xb0f9ff,
        0.744 * sin(PI * u),
        1.32,
      );
    }
  }
  if (k === 'lotus') {
    fountain(stage, root, t, size);
    halo(stage, lens, at(root, [0, 1.76, 0]), size * 0.8, 0x52ceff, 0.61);
  }
  if (k === 'tree' || k === 'hart' || k === 'phoenix') {
    const c = k === 'tree' ? 0xf9e282 : k === 'hart' ? 0x6eedff : 0xff9f2d;
    const r = k === 'tree' ? 0.94 : 0.68;
    for (let i = 0; i < 8; i++) {
      const a = i * 2.48 + t * 0.71;
      const u = (i * 0.37 + t * 0.39) % 1;
      const h = k === 'tree' ? 1.66 + 1.38 * u : k === 'hart' ? 0.41 + 2.55 * u : 1.55 + 1.21 * u;
      mote(stage, at(root, [sin(a) * r, h, cos(a) * r]), size * 0.043, c, 0.84 * sin(u * PI), 1.64);
    }
  }
}
