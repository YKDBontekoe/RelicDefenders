/** Pet icons in catalog order. Most are portraits so the face stays readable in the hotbar. */
import {
  type Backdrop,
  type Tones,
  both,
  box,
  circle,
  cog,
  fire,
  flat,
  flip,
  gold,
  ice,
  iconTile,
  leaf,
  lift,
  line,
  red,
  rod,
  solid,
  spark,
  star,
  steel,
  violet,
  wood,
} from './iconShapes';

const ink = '#1a1020';
const stone: Tones = ['#dfe3e8', '#9aa3ae', '#5c6673'];
const slime: Tones = ['#dcff9a', '#7fdc3c', '#2f9440'];
const aqua: Tones = ['#e6fffb', '#6fe3df', '#2a9fb5'];
const storm: Tones = ['#e9effa', '#8d9fc0', '#4d5d85'];
const pale: Tones = ['#ffffff', '#eaf1fa', '#b3c2d9'];
const fawn: Tones = ['#f0bd84', '#c08147', '#7c4a2b'];
const otter: Tones = ['#c99a74', '#8f5f44', '#553529'];
const cream: Tones = ['#ffffff', '#ffe8c4', '#dcb283'];
const orange: Tones = ['#ffc070', '#f58027', '#b8451a'];
const azure: Tones = ['#c9f2ff', '#55bdf2', '#2873c4'];

/** Round dark eyes with a colored iris and one catchlight, mirrored across the face. */
const eyes = (x: number, y: number, r: number, iris: string) =>
  [x, 128 - x]
    .map(
      (at) =>
        flat(circle(at, y, r), ink) +
        flat(circle(at, y + r * 0.18, r * 0.68), iris) +
        flat(circle(at, y + r * 0.1, r * 0.4), ink) +
        flat(circle(at - r * 0.32, y - r * 0.36, r * 0.32), '#fff'),
    )
    .join('');
const smile = (y: number, w = 10) =>
  line(`M${64 - w} ${y}Q${64 - w / 2} ${y + 7} 64 ${y}Q${64 + w / 2} ${y + 7} ${64 + w} ${y}`, ink, 3.5);

const pets: readonly (readonly [Backdrop, string])[] = [
  // Baby Dragon
  [
    ['#1f6f86', '#0a2740'],
    lift(both('M32 60 2 40 11 60 2 74 18 80 34 88Z', fire)) +
      lift(both('M46 40C28 36 18 22 22 4 34 14 52 18 60 32Z', gold)) +
      lift(
        solid(
          'M64 26C92 26 106 44 104 66 104 78 98 82 94 90 92 110 78 120 64 120 50 120 36 110 34 90 30 82 24 78 24 66 22 44 36 26 64 26Z',
          red,
          9,
          4,
        ) +
          solid(
            'M64 80C84 78 92 90 90 100 88 114 76 118 64 118 52 118 40 114 38 100 36 90 44 78 64 80Z',
            ['#ffe0b8', '#ffa46c', '#d9623e'],
            5,
            3,
          ) +
          flat(circle(54, 91, 3.5) + circle(74, 91, 3.5), ink) +
          line('M46 102Q64 112 82 102', ink, 4) +
          flat('M50 104 54 112 58 107ZM78 104 74 112 70 107Z', '#fff') +
          eyes(44, 64, 11, '#ffc23a'),
      ) +
      lift(solid('M64 14 74 32 64 48 54 32Z', gold, 5, 2)),
  ],
  // Mechanical Owl
  [
    ['#35589c', '#111b45'],
    lift(both('M44 36 14 6C10 30 16 48 28 56Z', ['#e9b878', '#a8672f', '#64381d'])) +
      lift(
        solid(
          'M64 22C96 22 112 44 112 72 112 102 92 120 64 120 36 120 16 102 16 72 16 44 32 22 64 22Z',
          ['#f2c787', '#b8763a', '#6d3f20'],
          10,
          4,
        ),
      ) +
      solid('M46 104 64 112 82 104 76 120H52Z', gold, 4, 2) +
      [40, 88]
        .map((x) =>
          lift(
            solid(circle(x, 62, 25), gold, 6, 3) +
              flat(circle(x, 62, 17), ink) +
              solid(circle(x, 62, 15), ['#c8f6ff', '#4cc3ee', '#2277b8'], 5, 2) +
              flat(circle(x, 63, 6.5), ink) +
              flat(circle(x - 5, 56, 4), '#fff'),
          ),
        )
        .join('') +
      lift(solid('M64 66 76 80 64 100 52 80Z', gold, 5, 2)) +
      lift(solid(cog(64, 30, 8, 14, 10), steel, 4, 2) + flat(circle(64, 30, 4), ink)),
  ],
  // Spirit Fox
  [
    ['#503a94', '#1a1145'],
    lift(
      both('M26 66 14 6C34 14 50 26 58 40Z', aqua) +
        flat('M29 48 24 22C34 28 42 34 46 40Z' + flip('M29 48 24 22C34 28 42 34 46 40Z'), '#1c6f8c'),
    ) +
      lift(
        solid(
          'M64 34C84 34 98 42 104 58L120 76 100 88C92 104 76 114 64 122 52 114 36 104 28 88L8 76 24 58C30 42 44 34 64 34Z',
          aqua,
          9,
          4,
        ) +
          flat(
            'M8 76 30 74C46 78 56 92 64 122 52 114 36 104 28 88Z' +
              flip('M8 76 30 74C46 78 56 92 64 122 52 114 36 104 28 88Z'),
            '#ffffff',
          ) +
          flat('M64 38 72 52 64 66 56 52Z', '#ffffff') +
          flat('M56 108H72L64 120Z', ink) +
          eyes(43, 74, 10, '#7df0ff'),
      ),
  ],
  // Stone Golem
  [
    ['#9a6a34', '#3a2114'],
    lift(both('M2 70 20 58 30 70 30 104 10 108 2 94Z', stone)) +
      lift(
        solid('M30 30 58 18 96 24 108 48 106 92 88 118H40L22 92 20 52Z', stone, 10, 4) +
          flat('M58 18 96 24 84 44 62 40Z', '#c2c9d1') +
          flat('M96 24 108 48 106 70 92 60 84 44Z', '#7f8995') +
          line('M44 26 50 38 44 46M98 78 90 86 94 98', '#4a5360', 4) +
          lift(
            solid(
              'M18 52 54 58 64 66 74 58 110 52V64L76 72H52L18 64Z',
              ['#c8cfd8', '#7f8995', '#4f5a69'],
              5,
              2,
            ),
          ) +
          flat(box(32, 70, 22, 18) + box(74, 70, 22, 18), ink) +
          flat(box(36, 74, 14, 11) + box(78, 74, 14, 11), '#6ff2ff') +
          flat('M44 98H84V108H76V104H68V108H60V104H52V108H44Z', ink),
      ) +
      lift(
        solid(
          'M66 22C70 8 86 6 94 14 108 14 116 26 112 38 106 44 104 54 98 54 94 48 92 40 86 42 80 42 80 32 74 32 68 32 64 28 66 22Z',
          leaf,
          6,
          3,
        ),
      ) +
      lift(solid('M16 100C22 92 34 94 38 102 44 108 40 118 32 118H20C12 116 10 106 16 100Z', leaf, 5, 2)),
  ],
  // Phoenix
  [
    ['#5a3590', '#1c0f3e'],
    lift(
      both(
        'M54 80C38 88 12 80 2 58L16 60C6 50 2 34 4 20L18 34C16 24 20 14 24 8 32 30 48 44 60 54Z',
        fire,
        7,
        3,
      ),
    ) +
      lift(
        solid('M50 90 36 124 53 112 64 127 75 112 92 124 78 90Z', ['#ffe48a', '#ffb02e', '#e0661c'], 6, 3),
      ) +
      lift(
        solid(
          'M64 50C78 58 86 72 82 88 78 102 70 106 64 110 58 106 50 102 46 88 42 72 50 58 64 50Z',
          red,
          8,
          3,
        ) + flat('M64 72C74 78 74 90 64 100 54 90 54 78 64 72Z', '#ffc648'),
      ) +
      lift(solid('M46 32 34 10 52 18 64 0 76 18 94 10 82 32 64 38Z', spark, 5, 2)) +
      lift(solid(circle(64, 44, 23), red, 7, 3) + eyes(53, 43, 7.5, '#ffc23a')) +
      lift(solid('M53 50Q64 44 75 50L64 68Z', gold, 5, 2)),
  ],
  // Slime
  [
    ['#7d3a72', '#2a1030'],
    lift(
      solid(
        'M66 14C80 14 78 28 88 38 104 48 116 68 118 92 122 108 112 118 96 114 86 122 74 120 64 116 52 122 42 120 34 114 18 120 6 110 10 94 12 68 26 50 42 40 52 32 52 14 66 14Z',
        slime,
        10,
        5,
      ) +
        flat('M30 66C34 56 42 50 50 46 48 54 42 62 36 72Z', '#f6ffe0') +
        eyes(44, 78, 11, '#2f9440') +
        flat('M52 92H76Q74 106 64 106T52 92Z', ink) +
        flat('M57 100Q64 95 71 100 68 105 64 105T57 100Z', '#ff7d8c'),
    ) +
      lift(solid(circle(104, 30, 9), slime, 4, 2)) +
      lift(solid(circle(22, 38, 6), slime, 3, 2)),
  ],
  // Thunder Wolf
  [
    ['#7a4a9c', '#26123f'],
    lift(
      both('M26 60 20 4C38 12 50 24 56 38Z', storm) +
        flat('M31 44 29 20C38 26 44 32 47 38Z' + flip('M31 44 29 20C38 26 44 32 47 38Z'), '#39466b'),
    ) +
      lift(
        solid(
          'M64 28C84 28 98 38 102 54L118 70 108 78 114 92 98 94C94 108 80 122 64 122 48 122 34 108 30 94L14 92 20 78 10 70 26 54C30 38 44 28 64 28Z',
          storm,
          9,
          4,
        ) +
          solid(
            'M64 68C74 70 80 84 82 98 80 112 72 120 64 120 56 120 48 112 46 98 48 84 54 70 64 68Z',
            pale,
            5,
            2,
          ) +
          flat('M54 88H74L68 98H60Z', ink) +
          line('M64 98V104M54 108Q64 114 74 108', ink, 3.5) +
          flat('M34 64 56 72 50 80 38 76ZM94 64 72 72 78 80 90 76Z', ink) +
          flat('M40 69 52 73 48 77 42 75ZM88 69 76 73 80 77 86 75Z', '#7fe9ff'),
      ) +
      lift(solid('M70 6 48 40H62L56 64 82 30H67L78 6Z', spark, 4, 2)),
  ],
  // Mimic
  [
    ['#1d797d', '#082a37'],
    lift(
      solid('M12 78H116V112L108 120H20L12 112Z', wood, 9, 4) +
        solid('M12 78H116V88H12ZM24 78H38V120H24ZM90 78H104V120H90Z', gold, 4, 2),
    ) +
      flat('M16 54H112V82H16Z', '#3a0d1c') +
      lift(
        solid(
          'M50 66C62 58 78 60 82 72 88 86 84 104 74 106 62 106 62 90 58 80Z',
          ['#ffa3b0', '#ee5570', '#a92c4c'],
          6,
          3,
        ),
      ) +
      flat('M16 82 23 66 30 82ZM32 82 38 68 44 82ZM86 82 92 68 98 82ZM100 82 106 66 112 82Z', '#fff') +
      lift(
        solid('M10 58C10 24 28 8 64 8S118 24 118 58Z', wood, 9, 4) +
          solid(
            'M22 58C22 30 28 16 36 12L48 10C38 22 36 36 36 58ZM106 58C106 30 100 16 92 12L80 10C90 22 92 36 92 58ZM10 48H118V60H10Z',
            gold,
            4,
            2,
          ),
      ) +
      flat('M18 60H32L25 74ZM36 60H50L43 74ZM54 60H74L64 72ZM78 60H92L85 74ZM96 60H110L103 74Z', '#fff') +
      flat('M42 28 60 36 54 44 44 40ZM86 28 68 36 74 44 84 40Z', ink) +
      flat('M46 32 56 37 52 41 47 38ZM82 32 72 37 76 41 81 38Z', '#ffe75c'),
  ],
  // Moss Stag
  [
    ['#96505c', '#37162a'],
    lift(
      [
        'M50 40C42 30 28 30 22 6M34 26C24 26 14 24 8 16M44 32C46 22 46 16 44 6',
        flip('M50 40C42 30 28 30 22 6M34 26C24 26 14 24 8 16M44 32C46 22 46 16 44 6'),
      ]
        .map((d) => rod(d, 8, ['#cbe58a', '#7da04a', '#48662f']))
        .join(''),
    ) +
      lift(both('M38 60C26 46 12 46 4 50 8 68 24 76 38 72Z', fawn)) +
      lift(
        solid(
          'M64 34C82 34 92 44 92 60 92 76 84 84 82 98 80 114 74 120 64 120 54 120 48 114 46 98 44 84 36 76 36 60 36 44 46 34 64 34Z',
          fawn,
          8,
          4,
        ) +
          solid(
            'M64 86C76 86 80 96 78 106 76 116 72 119 64 119 56 119 52 116 50 106 48 96 52 86 64 86Z',
            cream,
            4,
            2,
          ) +
          flat('M55 92Q64 88 73 92 72 101 64 103 56 101 55 92Z', ink) +
          eyes(47, 66, 9, '#8fd64a') +
          flat(circle(64, 50, 3) + circle(56, 45, 2.5) + circle(72, 45, 2.5), cream[1]),
      ) +
      lift(both('M64 40C52 42 40 38 36 28 48 24 60 28 64 40Z', leaf, 4, 2)) +
      lift(solid(star(64, 34, 5, 10, 6), cream, 3, 1.5) + flat(circle(64, 34, 3), gold[1])),
  ],
  // Clockwork Beetle
  [
    ['#8c3b45', '#330f22'],
    lift(
      line('M34 52 12 40 8 24M30 74 6 74M34 94 14 106 12 120', gold[1], 7) +
        line(flip('M34 52 L12 40 L8 24M30 74 L6 74M34 94 L14 106 L12 120'), gold[2], 7),
    ) +
      lift(rod('M56 20C50 10 42 6 34 8', 5, gold) + rod('M72 20C78 10 86 6 94 8', 5, gold)) +
      lift(solid('M64 12C80 12 88 24 86 38H42C40 24 48 12 64 12Z', gold, 6, 3) + eyes(52, 27, 6, '#6ff2ff')) +
      lift(
        solid(
          'M64 34C92 34 104 54 104 78 104 104 84 122 64 122 44 122 24 104 24 78 24 54 36 34 64 34Z',
          ['#b4fff0', '#25b5a6', '#0f6672'],
          11,
          4,
        ) +
          solid('M30 50C46 58 82 58 98 50L92 42C80 34 48 34 36 42Z', gold, 5, 3) +
          line('M64 56V120', ink, 4),
      ) +
      lift(
        solid(cog(64, 82, 8, 21, 15), gold, 5, 2) +
          flat(circle(64, 82, 9), ink) +
          flat(circle(64, 82, 6), '#6ff2ff'),
      ),
  ],
  // Glass Moth
  [
    ['#276a80', '#0b2438'],
    lift(
      both(
        'M60 70C44 66 26 78 22 96 22 112 34 120 44 114 56 106 62 90 62 76Z',
        ['#ffffff', '#8fe6f7', '#3b9fcf'],
        6,
        3,
      ),
    ) +
      lift(both('M60 62C54 34 34 12 6 12 2 34 6 60 22 74 38 82 54 78 62 72Z', violet, 7, 3)) +
      flat(
        'M50 58C44 42 32 28 18 24 18 40 24 54 34 62Z' + flip('M50 58C44 42 32 28 18 24 18 40 24 54 34 62Z'),
        '#f6e8ff',
      ) +
      flat(circle(30, 44, 6) + circle(98, 44, 6), violet[2]) +
      flat(circle(38, 98, 6) + circle(90, 98, 6), '#ffffff') +
      lift(rod('M60 36C56 22 50 14 42 12', 4, gold) + rod('M68 36C72 22 78 14 86 12', 4, gold)) +
      lift(solid('M64 50C74 54 74 80 64 108 54 80 54 54 64 50Z', gold, 4, 2)) +
      lift(
        solid(circle(64, 44, 14), pale, 4, 2) +
          flat(circle(58, 45, 4) + circle(70, 45, 4), ink) +
          flat(circle(57, 43.5, 1.5) + circle(69, 43.5, 1.5), '#fff'),
      ),
  ],
  // Tide Otter
  [
    ['#2c86b8', '#0c2c56'],
    lift(both('M34 40C22 44 12 36 14 26 18 16 34 16 42 26Z', otter, 5, 3)) +
      lift(
        solid(
          'M64 16C94 16 110 38 110 64 112 94 92 118 64 118 36 118 16 94 18 64 18 38 34 16 64 16Z',
          otter,
          10,
          4,
        ) +
          solid(
            'M64 66C72 58 92 60 96 78 98 98 82 114 64 114 46 114 30 98 32 78 36 60 56 58 64 66Z',
            cream,
            6,
            3,
          ) +
          flat('M52 66Q64 58 76 66 74 78 64 80 54 78 52 66Z', ink) +
          flat('M56 66Q62 63 66 65L60 69Z', '#ffffff') +
          line('M64 80V88', ink, 3.5) +
          smile(88, 12) +
          eyes(42, 52, 9, '#5a3a2c'),
      ) +
      line('M36 84 6 78M36 92 8 98M92 84 122 78M92 92 120 98', '#fff', 3) +
      lift(
        solid(
          'M0 104C10 92 22 92 30 102 38 112 46 112 54 102 62 92 72 92 80 102 88 112 96 112 104 102 112 92 120 94 128 102V128H0Z',
          azure,
          5,
          4,
        ),
      ),
  ],
  // Ember Lynx
  [
    ['#24695a', '#08262c'],
    lift(
      both('M28 60 18 2C36 14 50 24 58 36Z', orange) +
        flat('M33 44 28 22C38 28 44 34 48 40Z' + flip('M33 44 28 22C38 28 44 34 48 40Z'), '#5d2014') +
        flat('M18 2 32 12 22 24Z' + flip('M18 2 32 12 22 24Z'), '#3b1514'),
    ) +
      lift(
        solid(
          'M64 28C86 28 100 40 104 58L122 84 106 86 112 104 92 102C86 114 76 120 64 120 52 120 42 114 36 102L16 104 22 86 6 84 24 58C28 40 42 28 64 28Z',
          orange,
          9,
          4,
        ) +
          flat('M6 84 26 74 38 98 16 104 22 86ZM122 84 102 74 90 98 112 104 106 86Z', cream[1]) +
          solid(
            'M64 82C72 76 86 82 86 94 86 108 76 117 64 117 52 117 42 108 42 94 42 82 56 76 64 82Z',
            cream,
            5,
            2,
          ) +
          flat('M56 80H72L64 90Z', ink) +
          smile(97, 10) +
          line('M40 42 46 52M88 42 82 52', '#7c2b14', 5) +
          eyes(43, 68, 10, '#ffd43a'),
      ) +
      lift(solid('M64 24C74 36 78 42 74 52 72 58 56 58 54 52 50 44 58 40 64 24Z', spark, 4, 2)),
  ],
  // Frost Finch
  [
    ['#4a4da6', '#161546'],
    lift(solid('M44 84 6 104 14 88 2 82 34 60Z', ['#ffffff', '#8fdcff', '#3f8fd4'], 6, 3)) +
      lift(line('M62 108V122M56 122H70M80 108V122M74 122H88', gold[1], 5)) +
      lift(solid('M106 48 126 58 104 68Z', gold, 5, 3)) +
      lift(
        solid(
          'M76 18C98 18 112 34 110 58 110 92 92 112 66 112 42 112 26 96 28 74 30 60 42 54 46 42 50 26 60 18 76 18Z',
          azure,
          10,
          4,
        ) +
          solid('M106 72C102 98 86 110 68 110 58 110 52 106 48 100 70 100 84 88 90 68Z', pale, 5, 2) +
          flat(circle(88, 46, 9), ink) +
          flat(circle(85, 43, 3.5), '#fff'),
      ) +
      lift(
        solid(
          'M34 62C52 52 78 60 78 80 70 98 46 98 28 104 38 94 32 82 34 62Z',
          ['#ffffff', '#a5e9ff', '#4aa3e0'],
          7,
          3,
        ),
      ) +
      lift(solid('M62 26 48 4 66 10 74 0 84 22Z', ice, 5, 2)),
  ],
  // Rift Ray
  [
    ['#1f7f80', '#08303a'],
    lift(rod('M64 86C66 104 82 106 78 124', 7, violet)) +
      lift(
        solid(
          'M50 26C46 16 48 8 54 6 58 12 60 18 64 20 68 18 70 12 74 6 80 8 82 16 78 26 96 32 114 50 126 76 104 70 88 80 78 96 70 102 58 102 50 96 40 80 24 70 2 76 14 50 32 32 50 26Z',
          ['#dcc2ff', '#8b56e0', '#4c2a9c'],
          9,
          4,
        ) +
          flat('M64 34C70 50 70 74 64 92 58 74 58 50 64 34Z', '#c9a4ff') +
          flat(
            circle(30, 58, 4.5) +
              circle(42, 50, 3.5) +
              circle(98, 58, 4.5) +
              circle(86, 50, 3.5) +
              circle(42, 66, 3) +
              circle(86, 66, 3),
            '#7df0ff',
          ) +
          flat(circle(50, 34, 6) + circle(78, 34, 6), ink) +
          flat(circle(48.5, 32, 2.5) + circle(76.5, 32, 2.5), '#fff'),
      ),
  ],
];

export const petIcons = pets.map(
  ([backdrop, drawing]) =>
    (size: number) =>
      iconTile(drawing, backdrop, size),
);
