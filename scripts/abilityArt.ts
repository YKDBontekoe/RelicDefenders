/**
 * Ability icon drawings on a 128-unit square. Every icon is one bold object lit from the upper left:
 * three flat tones per material and a dark outline, over the color of the hero who starts with it.
 * Keep new drawings to a silhouette that still reads at 32 pixels.
 */
type Tones = readonly [light: string, base: string, shade: string];

const steel: Tones = ['#ffffff', '#c3d0de', '#73869f'];
const iron: Tones = ['#a9b8ca', '#5f7087', '#34425a'];
const gold: Tones = ['#fff0b0', '#f3b843', '#a9651d'];
const bone: Tones = ['#ffffff', '#efe3c8', '#ac9579'];
const wood: Tones = ['#d99a5c', '#9a5a30', '#5b3020'];
const red: Tones = ['#ff9a80', '#e2392f', '#8f1626'];
const fire: Tones = ['#ffd873', '#ff8a24', '#d3401a'];
const ice: Tones = ['#ffffff', '#a5e9ff', '#48a5e0'];
const spark: Tones = ['#ffffff', '#ffe75c', '#eda01d'];
const violet: Tones = ['#ecd6ff', '#b07bf5', '#6b3cba'];
const leaf: Tones = ['#e4ff9e', '#94d63e', '#43882a'];
const glass: Tones = ['#ffffff', '#bfe6e6', '#6ba5ad'];
const cork: Tones = ['#ffdba3', '#cf915a', '#855030'];

let serial = 0;
const at = (x: number, y: number, body: string, turn = 0, scale = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale})">${body}</g>`;
const flat = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const line = (d: string, color: string, width: number, more = '') =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const circle = (x: number, y: number, r: number) =>
  `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
const box = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}Z`;

/** A closed shape with a lit upper-left edge and a shaded lower-right edge. */
function solid(d: string, [light, base, shade]: Tones, deep = 6, lit = 2.5, inside = '') {
  const id = 's' + serial++;
  return (
    `<clipPath id="${id}"><path d="${d}" clip-rule="evenodd"/></clipPath>` +
    `<clipPath id="${id}b"><path d="${d}" clip-rule="evenodd" transform="translate(${-deep} ${-deep})"/></clipPath>` +
    `<g clip-path="url(#${id})"><path d="${d}" fill="${shade}" fill-rule="evenodd"/>` +
    `<g clip-path="url(#${id}b)"><path d="${d}" fill="${light}" fill-rule="evenodd"/>` +
    `<path d="${d}" fill="${base}" fill-rule="evenodd" transform="translate(${lit} ${lit})"/></g>${inside}</g>`
  );
}
/** A bent rod, for vines, fuses and antlers. */
const rod = (d: string, width: number, [light, base, shade]: Tones) =>
  line(d, shade, width) +
  line(d, base, width * 0.7, `transform="translate(${-width * 0.12} ${-width * 0.12})"`) +
  line(d, light, width * 0.18, `transform="translate(${-width * 0.26} ${-width * 0.26})"`);
/** Separate one object from another that it overlaps. */
const lift = (body: string) => `<g filter="url(#ink)">${body}</g>`;

function star(x: number, y: number, points: number, outer: number, inner: number, turn = 0) {
  return (
    'M' +
    Array.from({ length: points * 2 }, (_, i) => {
      const a = ((i / points) * 180 + turn - 90) * (Math.PI / 180);
      const r = i % 2 ? inner : outer;
      return `${(x + r * Math.cos(a)).toFixed(1)} ${(y + r * Math.sin(a)).toFixed(1)}`;
    }).join('L') +
    'Z'
  );
}
function cog(x: number, y: number, teeth: number, outer: number, inner: number) {
  const points = [];
  for (let i = 0; i < teeth; i++)
    for (const [step, r] of [
      [-0.31, inner],
      [-0.2, outer],
      [0.2, outer],
      [0.31, inner],
    ]) {
      const a = ((i + step) / teeth) * Math.PI * 2 - Math.PI / 2;
      points.push(`${(x + r * Math.cos(a)).toFixed(1)} ${(y + r * Math.sin(a)).toFixed(1)}`);
    }
  return 'M' + points.join('L') + 'Z';
}

/** An arrow pointing up from its nock at 0, 0. */
const arrow = (length: number, head: Tones, feather: Tones) =>
  solid(box(-3, -length + 14, 6, length - 14), wood, 3, 1) +
  solid('M0-24 11-14V4L0-5-11 4V-14Z', feather, 4, 2) +
  solid(`M0 ${-length - 8} 14 ${-length + 20} 0 ${-length + 13}-14 ${-length + 20}Z`, head, 5, 2);
/** A falling shell with its nose down, centered on 0, 0. */
const shell =
  solid('M-15-36-7-28H7L15-36V-14H-15Z', gold, 5, 2) +
  solid('M-14-17Q0-25 14-17 21 10 0 34-21 10-14-17Z', iron, 9, 3) +
  flat('M-16-6Q0-13 16-6L17 2Q0-5-17 2Z', '#ff8a24');
const crystal = (h: number, w: number) =>
  flat(`M0 ${-h} ${w} ${-h * 0.62}V0H${-w}V${-h * 0.62}Z`, ice[1]) +
  flat(`M0 ${-h} ${w} ${-h * 0.62}V0H${w * 0.25}V${-h * 0.5}Z`, ice[2]) +
  flat(`M0 ${-h} ${w * 0.25} ${-h * 0.5}V0H${-w * 0.35}V${-h * 0.55}Z`, ice[1]) +
  flat(`M0 ${-h}-${w * 0.35} ${-h * 0.55}V0H${-w}V${-h * 0.62}Z`, ice[0]);
const ghost = (x: number, y: number, scale: number, tones: Tones) =>
  at(
    x,
    y,
    lift(
      solid('M-25 38V-6C-25-30-14-42 0-42S25-30 25-6V38L16 29 8 40 0 30-8 40-16 29Z', tones, 7, 3) +
        flat('M-14-14Q-8-20-3-10-5 0-10-1-15-3-14-14ZM14-14Q8-20 3-10 5 0 10-1 15-3 14-14Z', '#24123f') +
        flat('M-5 8Q0 3 5 8V15Q0 21-5 15Z', '#24123f'),
    ),
    0,
    scale,
  );
const hood = (tones: Tones) =>
  solid('M2-46C26-38 34-12 33 12L42 44H-42L-33 12C-34-14-22-34 2-46Z', tones, 8, 3) +
  flat('M0-27C16-18 21-4 19 10L0 27-19 10C-21-4-16-18 0-27Z', '#160a2b');
const bolt = 'M10-52-30 8H-4L-14 52 30-14H5L22-52Z';

/** One strand of a climbing briar with thorns along its outer bends. */
function vine(side: number) {
  const x = (y: number) => 64 + side * 27 * Math.sin((y - 10) / 17.2);
  const path = Array.from({ length: 37 }, (_, i) => x(10 + i * 3).toFixed(1) + ' ' + (10 + i * 3)).join('L');
  const thorns = [22, 38, 54, 76, 92, 108].map((y) => {
    const out = Math.sign(x(y) - 64);
    return at(
      x(y) + out * 4,
      y,
      solid('M-7 0 0-21 7 0Z', bone, 4, 2),
      out * (y % 54 === 38 ? 90 : y % 54 < 38 ? 55 : 125),
    );
  });
  const leaves = at(64, 64, solid('M0-8C-14-20-12-34 0-48 12-34 14-20 0-8Z', leaf, 6, 3), side * 90);
  return thorns.join('') + leaves + rod('M' + path, 14, ['#d3f07c', '#6fb336', '#2f6b2a']);
}

const drawings: string[] = [
  // Vanguard: Shield rush, Iron oath, War horn, Earthsplitter, Citadel
  line('M10 42H42M4 64H40M14 86H46', '#ffd9a0', 8) +
    at(
      76,
      64,
      lift(
        solid('M0-50Q20-38 39-38V-4Q36 32 0 52-36 32-39-4V-38Q-20-38 0-50Z', gold, 7, 3) +
          solid('M0-37Q14-29 28-28V-4Q26 22 0 38-26 22-28-4V-28Q-14-29 0-37Z', red, 7, 3) +
          solid('M0-22 20-2V14L0-6-20 14V-2Z', bone, 4, 2) +
          solid('M0 4 13 17 0 30-13 17Z', bone, 4, 2),
      ),
      10,
    ),
  solid('M64 6Q82 14 80 42H48Q46 14 64 6Z', red, 8, 3) +
    lift(
      solid('M64 22C92 22 104 42 104 66L98 106 76 120H52L30 106 24 66C24 42 36 22 64 22Z', steel, 11, 4) +
        flat('M30 60 58 68V80L34 74ZM98 60 70 68V80L94 74Z', '#1c1625') +
        solid('M58 22H70L72 66 70 118H58L56 66Z', gold, 5, 2) +
        flat(
          circle(43, 92, 3.5) + circle(43, 103, 3.5) + circle(85, 92, 3.5) + circle(85, 103, 3.5),
          '#1c1625',
        ),
    ),
  lift(
    solid(
      'M14 40C8 84 38 114 74 100 92 93 100 80 108 68L74 32C68 52 58 66 44 64 34 62 30 52 28 38Z',
      bone,
      11,
      4,
    ) +
      solid('M41 111 50 63 62 60 60 105Z', red, 6, 2) +
      solid('M9 30 32 28 33 44 11 46Z', gold, 5, 2) +
      at(
        91,
        50,
        solid('M-9-29C5-31 12 24 0 30-12 30-22-26-9-29Z', gold, 5, 3) +
          flat('M-7-21C2-20 7 18 0 21-7 20-14-20-7-21Z', '#3c1420'),
        -43,
      ),
  ) + line('M92 12 90 24M112 14 103 24M118 36 107 38', '#ffd9a0', 7),
  solid(
    'M2 92 30 84 52 96 58 128H2ZM126 92 98 84 78 96 72 128H126Z',
    ['#d8a07c', '#8d5a4a', '#4f2c30'],
    5,
    4,
  ) +
    flat('M44 84 58 92 64 86 70 92 84 84 74 104 78 112 66 130 52 112 56 104Z', '#ff9a2e') +
    flat('M56 92 64 90 72 92 67 104 70 111 65 122 59 111 62 104Z', '#fff2b8') +
    at(
      64,
      48,
      lift(
        solid(box(-6, -48, 12, 42), wood, 4, 2) +
          solid('M-42-10-34-18H34L42-10V20L34 30H-34L-42 20Z', steel, 9, 4) +
          solid('M-14-22H14V34H-14Z', gold, 6, 3) +
          solid('M0-7 10 6 0 19-10 6Z', red, 4, 2),
      ),
      -14,
    ),
  lift(
    solid(
      'M12 52V38H20V44H27V38H35V44H42V38H48V116H12ZM80 52V38H86V44H93V38H101V44H108V38H116V116H80Z',
      steel,
      8,
      3,
    ) +
      lift(solid('M36 40V22H45V30H54V22H74V30H83V22H92V40L86 48V116H42V48Z', steel, 10, 4)) +
      solid('M62 24V2L90 10 66 19V24Z', red, 4, 2) +
      flat('M50 116V92Q50 76 64 76T78 92V116Z', '#4a1c20') +
      flat('M56 116V93Q56 83 64 83T72 93V116Z', '#ffcf58') +
      flat('M61 54H67V68H61ZM26 62H32V76H26ZM96 62H102V76H96Z', '#2a2136'),
  ),
  // Arcanist: Hoarfrost, Forked spark, Sun prism, Singularity, Falling star
  lift(
    [0, 60, 120, 180, 240, 300]
      .map((turn) =>
        at(
          64,
          64,
          line('M0-30-15-43M0-30 15-43', turn < 120 || turn > 240 ? ice[1] : ice[2], 8) +
            solid('M0-58 8-46 6-8 0 0-6-8-8-46Z', ice, 5, 2),
          turn,
        ),
      )
      .join('') + solid(star(64, 64, 6, 19, 14, 30), ice, 7, 3),
  ),
  lift(
    solid(
      'M74 4 36 58 56 60 14 122 60 82 58 112 50 110 66 126 78 106 71 110 78 76 104 104 96 107 118 114 116 91 111 97 84 58 72 54 98 6Z',
      spark,
      6,
      3,
    ),
  ),
  flat('M2 52 50 60V72L2 72Z', '#fff7cf') +
    flat('M72 58 126 34V104L78 74Z', fire[2]) +
    flat('M72 60 126 48V92L78 72Z', fire[1]) +
    flat('M72 62 126 61V78L78 70Z', '#fff0a8') +
    lift(
      flat('M62 16 102 102H22Z', ice[2]) +
        flat('M62 16 70 80 22 102Z', ice[0]) +
        flat('M22 102 70 80 102 102Z', '#6fc4f0') +
        flat('M62 16 70 80 102 102Z', ice[1]) +
        flat('M44 68 57 38 60 66 40 84Z', '#d5f5ff'),
    ),
  lift(
    [0, 72, 144, 216, 288]
      .map((turn) =>
        at(64, 64, solid('M-24-12C-26-44 2-62 34-52 12-46 10-32 26-16L0 0Z', violet, 6, 3), turn),
      )
      .join('') +
      flat(circle(64, 64, 29), '#ffdf9a') +
      flat(circle(64, 64, 24), '#08040f'),
  ),
  lift(
    solid(
      'M124 2C100 6 76 18 60 36L78 14C52 22 28 44 18 72L46 112C78 108 104 82 112 52L96 66C112 48 122 26 124 2Z',
      fire,
      7,
      3,
    ) +
      flat('M108 18C80 26 56 44 40 68L62 90C82 76 100 48 108 18Z', '#ffe27a') +
      lift(
        flat('M22 66 44 56 64 68 70 92 54 114 28 114 10 94Z', '#6d4138') +
          flat('M22 66 44 56 40 76 24 86 10 94Z', '#d99a78') +
          flat('M44 56 64 68 58 84 40 76Z', '#a96952') +
          flat('M40 76 58 84 48 102 24 86Z', '#8a5143') +
          flat('M70 92 58 84 48 102 54 114Z', '#4a2a2b'),
      ),
  ),
  // Engineer: Scatter charge, Field repair, Overclock, Bombardment, Sky battery
  rod('M66 34C64 16 84 10 94 22', 6, bone) +
    lift(
      at(38, 74, solid('M-13-36H13V38H-13Z', red, 7, 3), -10) +
        at(92, 74, solid('M-13-36H13V38H-13Z', red, 7, 3), 10) +
        lift(solid('M50 32H80V118H50Z', red, 8, 4)) +
        lift(solid('M20 66Q65 56 110 66V84Q65 74 20 84Z', gold, 5, 3)),
    ) +
    lift(flat(star(100, 26, 8, 24, 10), '#ff9a2e') + flat(star(100, 26, 8, 15, 6), '#fffbe0')),
  at(
    56,
    64,
    lift(
      solid(
        'M-9-14-22-28V-46L-12-58V-38L0-30 12-38V-58L22-46V-28L9-14V34Q18 40 14 52 0 62-14 52-18 40-9 34Z',
        steel,
        7,
        3,
      ) + flat(circle(0, 46, 6), '#33241c'),
    ),
    38,
  ) + lift(solid('M78 66H98V80H112V100H98V114H78V100H64V80H78Z', leaf, 6, 3)),
  lift(
    solid(cog(64, 64, 8, 58, 45), gold, 9, 4) +
      flat(circle(64, 64, 32), '#40210f') +
      at(64, 64, lift(solid(bolt, ['#ffffff', '#8df2ff', '#2f9fdc'], 6, 3)), 8, 0.82),
  ),
  line('M20 2 28 14M52 4 60 16M92 2 100 14', '#ffd37a', 7) +
    at(34, 46, lift(shell), -28, 0.72) +
    at(98, 50, lift(shell), -28, 0.72) +
    at(68, 84, lift(shell), -28, 1.02),
  flat('M54 30H74L92 112H36Z', '#4bb9ec') +
    flat('M58 30H70L78 112H50Z', '#d9fbff') +
    line('M14 104A50 16 0 0 0 114 104', gold[1], 7) +
    line('M34 100A30 9 0 0 0 94 100', '#ffffff', 5) +
    lift(
      solid('M4 10H40V34H4ZM88 10H124V34H88Z', ['#d3f4ff', '#4f9fd8', '#275a9c'], 5, 3) +
        flat('M20 10H24V34H20ZM104 10H108V34H104Z', '#17304f') +
        solid('M42 8 52 2H76L86 8V32L74 42H54L42 32Z', gold, 6, 3) +
        flat(circle(64, 23, 11), '#17304f') +
        flat(circle(64, 23, 7), '#a8f6ff'),
    ),
  // Huntress: Split shot, Briar field, Quarry, Vault, Wild hunt
  [-34, 34, 0]
    .map((turn) => at(64, 118, lift(arrow(turn ? 96 : 102, steel, turn ? leaf : gold)), turn))
    .join(''),
  vine(1) + lift(vine(-1)),
  lift(
    solid('M6 64Q34 30 64 30T122 64Q94 98 64 98T6 64Z', bone, 7, 3) +
      solid(circle(64, 64, 29), leaf, 8, 4) +
      flat('M64 38Q78 64 64 90 50 64 64 38Z', '#10251a') +
      flat(circle(53, 52, 6), '#ffffff'),
  ) +
    lift(
      solid(
        'M4 4H36V14H14V36H4ZM124 4V36H114V14H92V4ZM4 124V92H14V114H36V124ZM124 124H92V114H114V92H124Z',
        gold,
        3,
        2,
      ),
    ),
  at(26, 104, lift(crystal(30, 9)), 28) +
    at(58, 116, lift(crystal(34, 10)), 12) +
    at(92, 122, lift(crystal(28, 9)), -4) +
    at(
      64,
      52,
      lift(
        solid('M-20-44H20V-6C28 6 48 6 54 22V34H-24Z', wood, 9, 4) +
          solid('M-26 28H56V40H8L4 36-6 44H-26Z', iron, 5, 2) +
          solid('M-24-48H24V-34H-24Z', gold, 5, 3) +
          lift(
            solid(
              'M8 10C-14 18-46 6-60-30-46-20-36-18-28-20-38-26-44-34-46-44-26-28-6-26 6-14 14-6 16 4 8 10Z',
              steel,
              7,
              3,
            ),
          ),
      ),
      -14,
    ),
  lift(
    solid(
      'M54 58C34 58 14 40 12 6 18 18 22 26 28 32L30 8C36 18 36 30 38 40L48 24C48 36 52 46 58 50Z',
      bone,
      5,
      2,
    ) +
      solid(
        'M74 58C94 58 114 40 116 6 110 18 106 26 100 32L98 8C92 18 92 30 90 40L80 24C80 36 76 46 70 50Z',
        bone,
        5,
        2,
      ) +
      solid('M46 60 20 54Q24 74 44 74ZM82 60 108 54Q104 74 84 74Z', wood, 5, 3) +
      lift(
        solid(
          'M64 44 84 54 86 76 76 106 70 122H58L52 106 42 76 44 54Z',
          wood,
          9,
          4,
          flat('M64 44 72 56 68 104H60L56 56Z', cork[0]),
        ),
      ) +
      flat('M46 74 58 80 50 86ZM82 74 70 80 78 86Z', '#d8ff70') +
      flat('M56 110H72L68 119H60Z', '#24170f'),
  ),
  // Reaper: Blood price, Shade step, Grave chill, Harvest, Night parade
  at(
    82,
    48,
    lift(
      solid('M0 52C-12 30-13 8-10-6H10C13 8 12 30 0 52Z', steel, 6, 3) +
        solid('M-26-14 0-8 26-14V-2L0 4-26-2Z', gold, 4, 2) +
        solid(box(-6, -36, 12, 26), wood, 4, 2) +
        solid(circle(0, -42, 9), gold, 5, 2),
    ),
    38,
  ) +
    lift(
      solid(
        'M38 54C52 78 62 86 62 100A24 24 0 0 1 14 100C14 86 26 78 38 54Z',
        red,
        8,
        4,
        flat('M25 92Q24 106 34 112 20 110 20 98Z', '#ffd0c0'),
      ),
    ),
  at(94, 60, hood(['#6b4b93', '#55367f', '#3a2360']), 0, 0.72) +
    at(74, 63, lift(hood(['#a27bcb', '#6f479f', '#452a70'])), 0, 0.88) +
    at(
      48,
      68,
      lift(hood(['#efdcff', '#a673dd', '#6338a0']) + flat('M-14-4-3 4-12 8ZM14-4 3 4 12 8Z', '#fff2a8')),
      0,
      1.05,
    ),
  lift(
    solid(
      'M64 8C96 8 114 30 112 58 111 72 104 78 98 82V96L86 120 80 100 72 124 64 102 56 124 48 100 42 120 30 96V82C24 78 17 72 16 58 14 30 32 8 64 8Z',
      ice,
      11,
      4,
    ) +
      flat(
        'M30 56Q42 46 56 58 56 76 44 78 30 76 30 56ZM98 56Q86 46 72 58 72 76 84 78 98 76 98 56Z',
        '#142244',
      ) +
      flat('M64 72 72 88 64 85 56 88Z', '#142244') +
      flat(circle(45, 65, 4.5) + circle(83, 65, 4.5), '#6cf0ff'),
  ),
  lift(
    rod('M36 122C50 98 58 86 66 68S84 36 98 20', 11, wood) +
      solid('M46 78 64 86 59 97 41 89Z', gold, 4, 2) +
      solid('M112 24C84-6 26 0 6 74 32 40 64 34 98 46Z', steel, 9, 4) +
      solid('M92 12 116 22 102 52 82 42Z', gold, 5, 3),
  ),
  flat('M64 2A34 34 0 1 0 98 40 30 30 0 0 1 64 2Z', '#ffe9a3') +
    ghost(28, 78, 0.78, ['#d9c4f5', '#a583d6', '#6c4aa8']) +
    ghost(100, 78, 0.78, ['#d9c4f5', '#a583d6', '#6c4aa8']) +
    ghost(64, 80, 1.05, ['#ffffff', '#e3d6fa', '#a98bd6']),
  // Alchemist: Venom flask, Flash fire, Storm vial, Elixir, Transmutation
  lift(
    solid(
      'M50 24H78V50C98 58 108 72 108 86 108 108 90 120 64 120S20 108 20 86C20 72 30 58 50 50Z',
      glass,
      8,
      4,
    ) +
      solid('M29 78Q46 70 64 78T99 78C104 100 88 112 64 112S24 100 29 78Z', leaf, 8, 3) +
      flat(circle(50, 94, 6) + circle(72, 100, 8) + circle(80, 86, 4), '#e4ff9e') +
      solid('M44 24H84V36H44Z', gold, 5, 2) +
      solid('M52 6H76V24H52Z', cork, 5, 3) +
      line('M36 74Q40 64 50 60', '#ffffff', 5),
  ),
  lift(
    solid(
      'M70 4C76 30 104 42 108 76 110 104 90 122 64 122S18 104 20 78C22 60 34 54 36 34 46 40 50 48 50 56 62 44 70 28 70 4Z',
      ['#ffb14a', '#f4511e', '#b3201c'],
      8,
      4,
    ) +
      flat(
        'M70 46C74 62 92 70 92 90 92 108 80 118 64 118S36 108 36 92C36 80 44 76 46 66 54 70 56 74 57 80 66 70 70 60 70 46Z',
        '#ffa726',
      ) +
      flat('M66 78C68 88 78 92 78 102 78 112 72 117 64 117S50 111 50 102C50 94 62 92 66 78Z', '#fff3b0'),
  ),
  lift(
    solid('M48 22H80V52L112 106Q114 120 102 120H26Q14 120 16 106L48 52Z', glass, 8, 4) +
      solid('M46 68H82L103 104Q105 112 98 112H30Q23 112 25 104Z', ['#7ea7ff', '#3553b8', '#1f2f7c'], 7, 3) +
      solid('M42 20H86V32H42Z', gold, 5, 2) +
      solid('M52 4H76V20H52Z', cork, 5, 3),
  ) + at(64, 82, lift(solid(bolt, spark, 6, 3)), 6, 0.62),
  lift(
    solid(
      'M52 22H76V40C104 32 120 48 116 70 112 92 86 106 64 122 42 106 16 92 12 70 8 48 24 32 52 40Z',
      glass,
      7,
      4,
    ) +
      solid('M21 66Q42 58 64 66T107 66C106 84 84 96 64 111 44 96 22 84 21 66Z', red, 8, 3) +
      solid('M45 22H83V34H45Z', gold, 5, 2) +
      solid('M53 4H75V22H53Z', cork, 5, 3) +
      line('M24 58Q28 48 40 48', '#ffffff', 5),
  ),
  lift(
    `<circle cx="64" cy="64" r="44" fill="none" stroke="${gold[2]}" stroke-width="10"/>` +
      `<circle cx="63" cy="63" r="44" fill="none" stroke="${gold[1]}" stroke-width="6"/>` +
      solid('M64 32 92 80H36ZM64 47 49 72H79Z', bone, 4, 2),
  ) +
    lift(solid(circle(64, 19, 17), fire, 7, 3)) +
    lift(solid(circle(109, 64, 17), ice, 7, 3)) +
    lift(solid(circle(64, 109, 17), leaf, 7, 3)) +
    lift(solid(circle(19, 64, 17), violet, 7, 3)),
];

/** Lit and shaded backdrop for each hero's row, matched to their portrait. */
const backdrops = [
  ['#97303b', '#3b0f20'],
  ['#3850a4', '#111643'],
  ['#9c5f28', '#381b0f'],
  ['#2b7049', '#0a2822'],
  ['#6b3a86', '#210e36'],
  ['#1d797d', '#082a37'],
];
export const abilityIcons = drawings.length;

/** One finished square, numbered like the `icon` field in the ability catalog. */
export function abilityTile(n: number, size: number) {
  const [lit, dark] = backdrops[Math.floor(n / 5)];
  // The fifth icon in every row is the Ultimate, which stands in front of a sunburst.
  const rays =
    n % 5 === 4
      ? Array.from({ length: 12 }, (_, i) => at(64, 64, flat('M0 0 13-100H-13Z', lit), i * 30 + 15)).join('')
      : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 128 128"><defs>` +
    `<radialGradient id="back" cx=".42" cy=".36" r=".78"><stop stop-color="${lit}"/><stop offset="1" stop-color="${dark}"/></radialGradient>` +
    // Blur then harden the silhouette. This keeps outer corners round and the outline even.
    `<filter id="ink" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">` +
    `<feGaussianBlur in="SourceAlpha" stdDeviation="1.7"/>` +
    `<feComponentTransfer result="edge"><feFuncA type="linear" slope="14" intercept="-.9"/></feComponentTransfer>` +
    `<feFlood flood-color="#140c1c"/><feComposite in2="edge" operator="in" result="line"/>` +
    `<feMerge><feMergeNode in="line"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>` +
    `<rect width="128" height="128" fill="url(#back)"/>` +
    `<g opacity=".7">${rays}</g>` +
    `<g transform="translate(64 64) scale(.9) translate(-64 -64)" filter="url(#ink)">${drawings[n]}</g></svg>`
  );
}
