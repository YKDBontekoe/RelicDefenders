/** Boss power icons in boss order. Each shows what the power does, over a deep color with a gold glow. */
import {
  type Backdrop,
  type Tones,
  iconTile,
  steel,
  iron,
  gold,
  bone,
  wood,
  fire,
  ice,
  spark,
  violet,
  leaf,
  at,
  flat,
  line,
  circle,
  solid,
  rod,
  lift,
  star,
} from './iconShapes';

const water: Tones = ['#d8f6ff', '#4fb4ee', '#1f63b4'];
const stone: Tones = ['#b5a3a0', '#6d5a62', '#3b2f3e'];
const flame = (tones: Tones = fire) =>
  solid('M0-40C6-22 28-12 24 14 21 34 8 40 0 40S-23 32-24 12C-24-2-12-6-12-20-4-16-2-26 0-40Z', tones, 8, 3) +
  flat('M0-6C4 4 13 10 11 22 9 32 4 34 0 34S-11 30-11 20C-11 12-4 8 0-6Z', '#fff2b8');
const shardShape = (tones: Tones) => solid('M0-26 11-6 0 26-11-6Z', tones, 5, 2);
const flake = (r: number, color = '#fff') =>
  [0, 60, 120]
    .map((turn) =>
      at(
        0,
        0,
        line(
          `M0 ${-r}V${r}M${-r * 0.24} ${-r * 0.86}L0 ${-r * 0.6} ${r * 0.24} ${-r * 0.86}M${-r * 0.24} ${r * 0.86}L0 ${r * 0.6} ${r * 0.24} ${r * 0.86}`,
          color,
          r * 0.2,
        ),
        turn,
      ),
    )
    .join('');
const link = (x: number, y: number, turn: number, tones: Tones = iron) =>
  at(
    x,
    y,
    solid(
      'M-15-9H15A9 9 0 0 1 15 9H-15A9 9 0 0 1-15-9ZM-12-3A3 3 0 0 0-12 3H12A3 3 0 0 0 12-3Z',
      tones,
      4,
      2,
    ),
    turn,
  );
const thorn = (turn: number, reach: number) =>
  at(64, 72, solid(`M-11 0Q-5 ${-reach * 0.5} 0 ${-reach} 5 ${-reach * 0.5} 11 0Z`, leaf, 6, 3), turn);
const bolt = 'M14-54-22 6H-3L-14 52 24-12H4Z';

const drawings: [string, Backdrop][] = [
  // Oathfire: a guard with a fire burning on its rim
  [
    at(64, 34, flame(), 0, 0.86) +
      at(30, 48, flame(), -24, 0.58) +
      at(98, 48, flame(), 24, 0.58) +
      at(
        64,
        78,
        lift(
          solid('M-34-30Q0-16 34-30V6Q32 32 0 46-32 32-34 6Z', gold, 8, 3) +
            solid('M-24-17Q0-7 24-17V6Q22 23 0 34-22 23-24 6Z', ['#ff9a80', '#b72c34', '#691428'], 7, 3) +
            solid(star(0, 4, 4, 18, 6), gold, 4, 2),
        ),
      ),
    ['#8f2f2a', '#2c0c1c'],
  ],
  // Thornburst: thorns leaping out of a ring of briar
  [
    [-78, 78, -50, 50, -25, 25, 0].map((a) => thorn(a, 62 - Math.abs(a) * 0.18)).join('') +
      lift(
        rod('M18 92C34 72 50 104 64 88S94 74 110 92', 13, wood) +
          rod('M14 108C34 96 46 116 66 104S98 96 114 108', 11, wood),
      ) +
      lift(solid(star(64, 82, 5, 17, 9), ['#ffc4d8', '#ef4f83', '#98204f'], 4, 2)) +
      flat(circle(64, 82, 5), '#ffe75c'),
    ['#3c7f45', '#0c2c20'],
  ],
  // Floodgate: a wave breaking off a wheel
  [
    at(
      42,
      46,
      [0, 45, 90, 135].map((a) => at(0, 0, solid('M-6-40H6V40H-6Z', wood, 4, 2), a)).join('') +
        solid(circle(0, 0, 32) + circle(0, 0, 22), wood, 6, 3) +
        solid(circle(0, 0, 9), gold, 4, 2),
    ) +
      lift(
        solid(
          'M4 122V88C22 84 34 96 50 88 62 82 58 58 78 46 98 34 122 44 124 66 114 56 100 58 98 70 96 84 116 86 124 84V122Z',
          water,
          9,
          4,
        ) + line('M14 104Q34 96 50 104T88 104 118 102', '#e8fbff', 6),
      ) +
      flat(circle(88, 24, 6) + circle(108, 32, 4) + circle(72, 30, 4), '#d8f6ff'),
    ['#2c6f94', '#0b2247'],
  ],
  // Refraction: one ray going in, three shards coming out
  [
    line('M4 64H50', '#fff', 11) +
      line('M78 54 108 26M82 64H114M78 74 108 102', '#9fe6ff', 7) +
      at(106, 26, lift(shardShape(violet)), 45, 0.86) +
      at(112, 64, lift(shardShape(ice)), 90, 0.86) +
      at(106, 102, lift(shardShape(['#ffd3ea', '#f26fb3', '#9d2f7c'])), 135, 0.86) +
      at(58, 64, lift(solid('M0-46 28 0 0 46-28 0Z', ice, 9, 4) + flat('M0-46 8 0 0 46-28 0Z', '#e2f8ff'))),
    ['#4a56b8', '#151443'],
  ],
  // Whiteout: a cloak of wind left where the boots stood
  [
    line('M10 44C40 16 104 22 108 48S66 66 66 52', '#dff5ff', 9) +
      line('M20 102C58 124 116 108 110 84S76 74 78 88', '#a5e9ff', 9) +
      line('M8 72H46M12 86H34', '#7fc7f0', 7) +
      at(62, 68, lift(flake(34))) +
      at(104, 24, flake(11, '#dff5ff')) +
      at(28, 24, flake(9, '#dff5ff')),
    ['#3f7fae', '#0f2350'],
  ],
  // Fissure: a crack with fire standing in it
  [
    at(42, 58, flame(), -8, 0.72) +
      at(86, 62, flame(), 8, 0.6) +
      at(64, 44, flame(), 0, 1) +
      lift(
        solid(
          'M2 124V82L26 74 40 86 52 78 58 92 44 104 56 126ZM126 124V80L106 74 92 84 76 78 70 92 82 102 70 126Z',
          stone,
          8,
          4,
        ),
      ) +
      line('M58 92 44 104 56 126M70 92 82 102 70 126', '#ffd873', 5),
    ['#7a3326', '#220d1e'],
  ],
  // Skydive: a winged boot riding a bolt down
  [
    at(66, 76, solid(bolt, spark, 7, 3), 0, 0.9) +
      at(
        62,
        50,
        lift(
          solid('M-16-34H12V-4Q32 0 34 16H-18Q-20 0-16-34Z', ['#d8c0a0', '#8c6a58', '#4b3340'], 7, 3) +
            solid('M-18-38H14V-27H-18Z', gold, 4, 2) +
            solid('M-10-10Q-34-10-50-32-30-28-20-28-40-36-46-50-22-40-6-24Z', bone, 5, 3),
        ),
        10,
        0.88,
      ) +
      line('M22 116H52M78 116H108', '#ffe9b0', 7),
    ['#4f5fa8', '#171440'],
  ],
  // Alignment: sun and moon on one orbit
  [
    line('M14 84C40 122 110 78 114 42', '#d9bcff', 5, 'stroke-dasharray="1 11"') +
      at(44, 78, lift(solid(star(0, 0, 10, 36, 25), fire, 7, 3) + solid(circle(0, 0, 21), spark, 7, 3))) +
      at(86, 42, lift(solid('M10-34A34 34 0 1 0 30 20 26 26 0 1 1 10-34Z', ice, 8, 3)), 0, 0.94) +
      flat(star(106, 92, 4, 12, 4) + star(26, 24, 4, 10, 3), '#fff'),
    ['#5a45a0', '#150f3a'],
  ],
  // Severed chains: three chains pulling to one broken link
  [
    link(20, 22, 45) +
      link(38, 40, 45) +
      link(108, 22, 135) +
      link(90, 40, 135) +
      link(64, 112, 90) +
      link(64, 88, 90) +
      lift(solid(star(64, 62, 8, 27, 13), ['#f4c8ff', '#c25cf0', '#6a22a0'], 7, 3)) +
      flat(star(64, 62, 8, 14, 7), '#fff'),
    ['#6b2f72', '#1d0c33'],
  ],
  // Collapse: everything falling into a rift
  [
    line('M114 40A56 56 0 1 0 118 76', '#8f6bff', 9) +
      line('M100 88A42 42 0 1 1 100 42', '#c8a4ff', 7) +
      at(64, 65, lift(solid(circle(0, 0, 25), ['#5b3a9c', '#25104f', '#0c0524'], 7, 4))) +
      line('M64 40A25 25 0 0 1 89 65', '#fff', 5) +
      at(18, 20, solid('M-9-9 10-6 7 10-10 7Z', steel, 4, 2), 20) +
      at(110, 110, solid('M-10-8 9-9 10 8-7 10Z', steel, 4, 2), 10) +
      at(106, 18, solid('M-7-7 8-5 5 8-8 6Z', gold, 3, 2), 30),
    ['#3d2f8c', '#0a0726'],
  ],
];
export const powerIcons = drawings.map(
  ([drawing, backdrop]) =>
    (size: number) =>
      iconTile(drawing, backdrop, size),
);
