import type { Point } from '../../../../packages/content/layout';
import type { Site } from '../../../../packages/content/frontier/land';
import {
  circuitRules,
  circuitPost,
  circuitGates,
  type Circuit,
} from '../../../../packages/content/frontier/circuits';
import { tales } from '../../../../packages/content/frontier/tales';
import type { Director } from '../core/camera';
import type { Stage } from '../core/pipeline';
import { type Sculpt, type V, Mat, T, PI, point, cos, sin, sides } from '../core/sculpt';
import { halo, lantern, mote } from './ambient';

const gold = 0xffc75e,
  ivory = 0xfff0b4,
  brass = 0xb97831,
  oak = 0x5c3427;

function pennant(s: Sculpt, hue: number) {
  s.rod([0, -0.243, 0], [0, 2.77, 0], 0.065, oak, Mat.Wood, 0.047);
  for (const y of [0.22, 1.52, 2.63]) s.cylinder([0, y, 0], 0.091, 0.119, brass, Mat.Gilt, 9);
  s.rod([-0.162, 2.412, 0], [1.195, 2.412, 0], 0.046, brass, Mat.Gilt);
  for (let i = 0; i < 5; i++) {
    const x = 0.208 + i * 0.191;
    const wave = sin(i * 1.22) * 0.063;
    for (let j = 0; j < 3; j++)
      s.box(
        [x, 2.284 - 0.183 * j + wave, wave],
        [0.202, 0.192, 0.023],
        (i + j) % 2 ? hue : ivory,
        Mat.Banner,
      );
    if (i !== 2)
      s.tri(
        [x - 0.096, 1.84 + wave, wave],
        [x + 0.096, 1.84 + wave, wave],
        [x, 1.656 + wave, wave],
        gold,
        Mat.Banner,
      );
  }
  lantern(s, [0, 2.873, 0], gold, 0.827);
  for (const d of sides) s.crystal([d * 0.133, 0.21, 0], 0.087, 0.37, hue, Mat.Crystal);
}

/** A chequered flag marks the edge of the finish. */
export function stableFlag(stage: Stage, lens: Director, seed: number, q: Site, t: number) {
  const flag = circuitPost(seed, q);
  const pos: V = [flag.x + (flag.x > q.x ? 1 : -1) * 0.924, flag.y, flag.z];
  stage.draw(
    'roads/circuit/flag/' + q.biome,
    (s) => pennant(s, tales[q.biome].hue),
    T(...pos, flag.x > q.x ? 0 : PI),
  );
  halo(stage, lens, [pos[0], pos[1] + 2.88, pos[2]], 1.3, gold, 0.38 + sin(t * 3) * 0.06);
}

function arc(s: Sculpt, hue: number) {
  const width = circuitRules.gate;
  for (const d of sides) {
    const x = d * width;
    s.rod([x, -0.44, 0], [x, 2.53, 0], 0.078, brass, Mat.Gilt, 0.058);
    for (const y of [0.27, 2.13]) s.cylinder([x, y, 0], 0.156, 0.116, gold, Mat.Gilt, 7);
    s.crystal([x, 2.51, 0], 0.169, 0.683, ivory, Mat.Light);
    s.rod([x, 0.32, 0], [x, 1.993, 0], 0.091, hue, Mat.Rune);
    for (let j = 0; j < 4; j++) {
      const y = 2.06 - 0.266 * j;
      s.tri(
        [x, y, 0],
        [x + d * (0.718 - 0.087 * j), y + 0.104, 0],
        [x, y - 0.208, 0],
        j % 2 ? ivory : hue,
        Mat.Banner,
      );
    }
    const p = (n: number): V => [d * width * cos((n * PI) / 22), 2.5 + 1.958 * sin((n * PI) / 22), 0];
    for (let i = 0; i < 11; i++) {
      s.rod(p(i), p(i + 1), 0.052, gold, Mat.Rune);
      if (i % 3 === 0) s.crystal(p(i), 0.096, 0.221, ivory, Mat.Light);
    }
  }
  s.crystal([0, 4.479, 0], 0.224, 0.719, gold, Mat.Light);
  for (let i = -6; i <= 6; i++) {
    const x = i * 0.364;
    s.box([x, 0.064, 0], [0.316, 0.064, 0.186], i % 2 ? gold : ivory, Mat.Rune);
  }
}

// The gate and the turn can both be straight ahead. A thin pennant silhouette
// keeps the look-ahead distinct even at full exposure or with effects off.
function turnFlags(s: Sculpt, hue: number) {
  for (const d of sides) {
    const x = d * circuitRules.gate;
    s.rod([x, -0.43, 0], [x, 1.93, 0], 0.057, brass, Mat.Gilt, 0.038);
    s.crystal([x, 1.96, 0], 0.085, 0.23, ivory, Mat.Gilt);
    for (let i = 0; i < 2; i++) {
      const y = 1.75 - i * 0.326;
      s.tri(
        [x, y, 0],
        [x + d * (0.8 - 0.18 * i), y + 0.07, 0],
        [x, y - 0.298, 0],
        i ? ivory : hue,
        Mat.Banner,
      );
    }
  }
}

/** Only the current gate has an illuminated arch. Two pennants mark the following turn. */
export function ridingGates(
  stage: Stage,
  lens: Director,
  seed: number,
  run: Circuit,
  from: Point,
  t: number,
) {
  const gates = circuitGates(seed, run.village);
  const current = gates[run.gate] ?? gates.at(-1)!;
  if (run.finish != null) return current;
  for (let i = run.gate; i < Math.min(gates.length, run.gate + 2); i++) {
    const q = gates[i],
      prior = gates[i - 1] ?? gates.at(-1)!;
    const yaw = Math.atan2(q.x - prior.x, q.z - prior.z);
    const active = i === run.gate;
    stage.draw(
      (active ? 'roads/circuit/gate/' : 'roads/circuit/turn/') + run.village.biome,
      (s) => (active ? arc : turnFlags)(s, tales[run.village.biome].hue),
      T(...point(q), yaw),
    );
    if (!active) continue;
    halo(stage, lens, [q.x, q.y + 4.49, q.z], 1.84, gold, 0.69);
    for (let j = 0; j < 17; j++) {
      const v = (t * 0.47 + j * 0.739) % 1;
      const x = (j % 2 ? 1 : -1) * (2.418 + 0.256 * sin(j * 3 + t));
      mote(stage, [q.x + x * cos(yaw), q.y + 0.18 + v * 3.1, q.z - x * sin(yaw)], 0.075, ivory, sin(v * PI));
    }
  }
  const turn = Math.atan2(current.x - from.x, current.z - from.z);
  stage.draw(
    'roads/circuit/arrow',
    (s) => {
      for (const d of sides) s.rod([d * 0.269, 0, -0.139], [0, 0, 0.197], 0.055, ivory, Mat.Light, 0.071);
    },
    T(from.x + sin(turn) * 1.958, from.y + 0.346, from.z + cos(turn) * 1.958, turn),
  );
  return current;
}
