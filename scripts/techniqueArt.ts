/** Mastery move icons in weapon order. Each shows what the move does, over a color for the weapon's family. */
import {
  type Backdrop,
  type Tones,
  iconTile,
  steel,
  iron,
  gold,
  bone,
  wood,
  red,
  fire,
  ice,
  spark,
  violet,
  leaf,
  at,
  flat,
  line,
  circle,
  box,
  solid,
  rod,
  lift,
  star,
} from './iconShapes';

const guns: Backdrop = ['#a8672a', '#3a1a10'];
const bows: Backdrop = ['#3c7f45', '#0c2c20'];
const magic: Backdrop = ['#4a56b8', '#151443'];
const blades: Backdrop = ['#9c3444', '#3a0e22'];

/** A round with its nose up, centered on 0, 0. */
const round = (tones: Tones = gold) =>
  solid('M-13 34V-8Q-13-34 0-46 13-34 13-8V34Z', tones, 7, 3) + solid('M-13 14H13V36H-13Z', iron, 5, 2);
const arrowHead = (tones: Tones) => solid('M0-30 20 8 0-2-20 8Z', tones, 6, 3);
const blast = (x: number, y: number, r: number) =>
  solid(star(x, y, 10, r, r * 0.62, 8), fire, 7, 3) + flat(star(x, y, 9, r * 0.55, r * 0.34), '#fff2b8');
const foe = (x: number, y: number, scale = 1, tones: Tones = violet) =>
  at(
    x,
    y,
    lift(
      solid('M-20 26Q-24-22 0-26 24-22 20 26L10 18 0 26-10 18Z', tones, 6, 3) +
        flat('M-12-6-3-1-4 5-12 2ZM12-6 3-1 4 5 12 2Z', '#1c0f2c'),
    ),
    0,
    scale,
  );
const barrels =
  solid('M-17-46H-2V24H-17Z', iron, 5, 2) +
  solid('M2-46H17V24H2Z', iron, 5, 2) +
  solid('M-20-6H20V6H-20Z', gold, 4, 2) +
  solid('M-17 24H17L22 54H-10Z', wood, 7, 3);
const hammer =
  solid(box(-6, -12, 12, 66), wood, 4, 2) +
  solid('M-38-40-30-48H30L38-40V-14L30-6H-30L-38-14Z', steel, 9, 4) +
  solid('M-12-50H12V-4H-12Z', gold, 6, 3);
const dagger = (tones: Tones = steel) =>
  solid('M0-54Q13-30 10 8H-10Q-13-30 0-54Z', tones, 6, 3) +
  solid('M-19 6H19V15H-19Z', gold, 4, 2) +
  solid(box(-5, 15, 10, 24), wood, 3, 2) +
  solid(circle(0, 43, 7), gold, 4, 2);
const skull =
  solid('M-26-6C-26-30-14-38 0-38S26-30 26-6C26 8 18 12 16 16V28H-16V16C-18 12-26 8-26-6Z', bone, 7, 3) +
  flat(circle(-11, -6, 7) + circle(11, -6, 7) + 'M0 3 5 12H-5Z', '#2c1535') +
  flat('M-7 19V28M7 19V28', '#2c1535', 'stroke="#2c1535" stroke-width="3"');

const drawings: [string, Backdrop][] = [
  // Tracer round: a bullet curving into a bracketed target
  [
    line('M16 112C16 62 44 48 74 48', '#ffd98a', 9) +
      line('M30 114C30 80 48 66 70 64', '#ff8a24', 6) +
      at(80, 46, lift(at(0, 0, round(), 82, 0.72))) +
      line('M66 12H112V58M112 12', '#ff5a3c', 9) +
      line('M112 84V104H92', '#ff5a3c', 9),
    guns,
  ],
  // Blast jump: both barrels down, the hero's boot going up
  [
    blast(64, 96, 34) +
      at(64, 52, lift(at(0, 0, barrels, 180, 0.92))) +
      line('M18 62V20M8 32 18 18 28 32M110 62V20M100 32 110 18 120 32', '#ffe9b0', 8),
    guns,
  ],
  // Wallbreaker: a round straight through brick
  [
    solid('M40 4H88V46L76 56 88 66 78 76 88 84V124H40V86L52 76 40 66 50 56 40 46Z', red, 8, 3) +
      line('M40 26H88M64 4V26M52 26V44M76 26V44M40 104H88M64 104V124M52 88V104M76 88V104', '#7a1626', 4) +
      line('M4 65H60', '#bfeaff', 9) +
      line('M10 52H38M10 78H38', '#7fc7f0', 5) +
      at(88, 65, lift(at(0, 0, round(steel), 90, 0.86))),
    guns,
  ],
  // Lead curtain: an arc of rounds turning a shell away
  [
    [-64, -32, 0, 32, 64].map((a) => at(64, 122, at(0, -74, lift(round()), 0, 0.62), a)).join('') +
      at(64, 24, blast(0, 0, 24)) +
      line('M18 122A46 46 0 0 1 110 122', '#ffd98a', 8),
    guns,
  ],
  // Guided rocket: a rocket following a drawn curve
  [
    line('M12 108C34 122 58 112 54 90S34 60 58 54', '#ffe9b0', 7, 'stroke-dasharray="2 14"') +
      at(
        80,
        44,
        lift(
          solid('M-15 24-30 44-13 36M15 24 30 44 13 36', red, 5, 2) +
            solid('M-15 34V-10Q-13-34 0-46 13-34 15-10V34Z', steel, 8, 3) +
            solid('M-14-14Q-12-34 0-46 12-34 14-14Z', red, 6, 3) +
            solid(circle(0, 4, 7), ice, 4, 2) +
            solid('M-10 34H10L0 62Z', fire, 5, 2),
        ),
        42,
      ),
    guns,
  ],
  // Skewer: one arrow, three foes
  [
    foe(30, 88, 0.86) +
      foe(60, 62, 0.86) +
      foe(88, 36, 0.86) +
      lift(line('M6 120 104 22', wood[1], 9) + line('M6 118 102 20', wood[0], 3)) +
      at(108, 18, lift(arrowHead(steel)), 45, 0.86),
    bows,
  ],
  // Harpoon: a barbed head on a rope
  [
    line('M10 118C34 126 40 96 28 84S26 56 48 66', '#e0b878', 9) +
      line('M10 118C34 126 40 96 28 84S26 56 48 66', '#8a5a30', 3, 'stroke-dasharray="3 9"') +
      at(
        78,
        46,
        lift(
          solid(box(-5, -8, 10, 60), iron, 4, 2) +
            solid('M0-52 30 0 12-6 8 6H-8L-12-6-30 0Z', steel, 8, 3) +
            solid(circle(0, 48, 11) + circle(0, 48, 4), gold, 4, 2),
        ),
        45,
      ),
    bows,
  ],
  // Mirror focus: a crystal repeating its twin
  [
    at(
      42,
      62,
      solid('M0-44 22-10 0 46-22-10Z', violet, 8, 3) + flat('M0-44 22-10 0-2Z', '#d9bcff'),
      0,
      0.92,
    ) +
      at(
        88,
        62,
        lift(solid('M0-50 26-12 0 52-26-12Z', ice, 9, 4) + flat('M0-50 6-10 0 52-26-12Z', '#e2f8ff')),
        0,
      ) +
      line('M65 8V22M65 40V54M65 72V86M65 104V120', '#fff', 5),
    magic,
  ],
  // Arc leash: lightning tied around a foe
  [
    foe(84, 44, 1.35) +
      line('M8 118 34 96 26 86 56 70', '#fff6a8', 13) +
      line('M8 118 34 96 26 86 56 70', '#ffb52e', 5) +
      lift(line('M52 60Q84 82 116 56', '#ffe75c', 10) + line('M54 40Q84 60 114 36', '#ffe75c', 8)),
    magic,
  ],
  // Falling cleave: a broad blade coming straight down
  [
    solid(
      'M2 110 34 94 50 104 58 128H2ZM126 110 94 94 78 104 70 128H126Z',
      ['#d8a07c', '#8d5a4a', '#4f2c30'],
      5,
      3,
    ) +
      blast(64, 104, 20) +
      at(
        64,
        60,
        lift(
          solid('M-15-20H15L17 34 0 54-17 34Z', steel, 8, 4) +
            flat('M-2-18H3V44L0 50Z', '#73869f') +
            solid('M-32-28H32V-17H-32Z', gold, 5, 2) +
            solid(box(-6, -52, 12, 25), wood, 4, 2),
        ),
      ) +
      line('M22 14V52M106 14V52M10 30V56M118 30V56', '#ffd0c0', 6),
    blades,
  ],
  // Knife step: a figure of the thrower beside the stuck knife
  [
    line('M10 34Q46 4 78 40', '#e9c8ff', 6, 'stroke-dasharray="1 13"') +
      at(26, 78, solid('M-16 38Q-20 2 0-6 20 2 16 38Z' + circle(0, -20, 13), violet, 7, 3), 0, 0.82) +
      at(86, 66, lift(at(0, 0, dagger(), 205, 1.1))) +
      line('M58 112H120', '#ffd0c0', 8),
    blades,
  ],
  // Reap: a crescent hooking in from the side
  [
    line('M118 92Q84 122 44 108M116 72Q92 92 62 88', '#d7a8ff', 7) +
      lift(
        rod('M24 122 72 18', 11, wood) +
          solid('M62 10C102 2 124 32 118 70 106 46 88 36 58 36Z', violet, 8, 4) +
          solid('M54 10 78 14 72 40 48 34Z', gold, 5, 2),
      ) +
      at(92, 88, foe(0, 0, 0.62, bone)),
    blades,
  ],
  // Hammer throw: a spinning hammer on its way back
  [
    line('M18 92A52 52 0 0 1 60 14', '#ffe0a8', 9) +
      line('M110 36A52 52 0 0 1 68 116', '#ffe0a8', 9) +
      line('M46 10 64 13 54 28M82 120 65 116 76 102', '#ffe0a8', 8) +
      at(64, 64, lift(at(0, 6, hammer, 38, 0.86))),
    blades,
  ],
  // Shield throw: a shield bouncing between marks
  [
    line('M8 24 48 104 72 46', '#bfe0ff', 8, 'stroke-dasharray="1 14"') +
      solid(star(46, 106, 8, 18, 9), spark, 4, 2) +
      at(
        82,
        50,
        lift(
          solid(circle(0, 0, 38), gold, 8, 3) +
            solid(circle(0, 0, 28), ['#8fb8ff', '#3b6fd6', '#1f3f94'], 8, 3) +
            solid(star(0, 0, 4, 24, 8), bone, 4, 2) +
            solid(circle(0, 0, 8), gold, 4, 2),
        ),
        18,
      ),
    ['#3850a4', '#111643'],
  ],
  // Gas canister: a leaking can
  [
    solid(
      'M8 118C-2 100 12 86 24 90 22 74 42 66 54 78 62 62 86 66 88 82 106 74 124 90 116 106 124 118 112 126 104 126H18Z',
      leaf,
      8,
      4,
    ) +
      at(
        66,
        52,
        lift(
          solid('M-22-28H22V34Q0 42-22 34Z', iron, 8, 3) +
            solid('M-22-10H22V12H-22Z', leaf, 6, 2) +
            solid('M-13-42H13V-28H-13Z', gold, 5, 2) +
            line('M-6-46Q14-60 24-42', '#c3d0de', 6),
        ),
        18,
      ) +
      at(63, 53, at(0, 0, skull, 18, 0.33)) +
      flat(circle(22, 58, 6) + circle(106, 60, 8) + circle(98, 34, 5), '#c9f56a'),
    ['#2b7049', '#0a2822'],
  ],
];
export const techniqueIcons = drawings.map(
  ([drawing, backdrop]) =>
    (size: number) =>
      iconTile(drawing, backdrop, size),
);
