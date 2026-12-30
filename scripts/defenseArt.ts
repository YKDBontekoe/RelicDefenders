/** Defense icons in catalog order, four per hero. Each stands on a strip of ground in the hero's color. */
import {
  type Tones,
  at,
  bone,
  both,
  box,
  circle,
  cog,
  cork,
  fire,
  flat,
  gold,
  heroBackdrops,
  ice,
  iconTile,
  iron,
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
const stone: Tones = ['#d5dae2', '#939dac', '#566072'];
const slate: Tones = ['#a7a4c4', '#6a6790', '#3d3a5c'];
const straw: Tones = ['#fff0a8', '#e8bd55', '#a87428'];
const ooze: Tones = ['#eaffa0', '#a2e23c', '#4b9a2c'];

const plinth = (tones: Tones = stone) => lift(solid('M30 96H98L108 108V120H20V108Z', tones, 6, 3));
const bolt = (x: number, y: number, turn = 0, scale = 1) =>
  at(x, y, lift(solid('M4-22-14 4H-2L-6 22 14-6H3L10-22Z', spark, 4, 2)), turn, scale);
const sword = (blade: Tones) =>
  solid('M0-54 9-42V14H-9V-42Z', blade, 5, 2) +
  solid('M-19 14H19V23H-19Z', gold, 3, 2) +
  solid('M-5 23H5V38H-5Z', wood, 3, 1.5) +
  solid(circle(0, 42, 6), gold, 3, 2);

const defenses: string[] = [
  // Vanguard: Iron wall, Spike trench, Siege cannon, Rally standard
  lift([10, 46, 82].map((x) => solid(`M${x} 34 ${x + 18} 10 ${x + 36} 34V116H${x}Z`, iron, 7, 3)).join('')) +
    lift(solid('M4 46H124V60H4ZM4 88H124V102H4Z', gold, 5, 2)) +
    flat([28, 64, 100].flatMap((x) => [circle(x, 53, 3.5), circle(x, 95, 3.5)]).join(''), ink),
  lift([40, 64, 88].map((x) => solid(`M${x} 22 ${x + 12} 84H${x - 12}Z`, iron, 5, 2)).join('')) +
    lift(solid('M18 78H110L124 112V120H4V112Z', wood, 7, 3)) +
    lift([26, 64, 102].map((x) => solid(`M${x} 38 ${x + 16} 108H${x - 16}Z`, steel, 7, 3)).join('')),
  at(
    62,
    58,
    lift(
      solid('M-44-20C-58-12-58 12-44 20L48 15V-15Z', iron, 9, 4) +
        solid('M44-20H60V20H44ZM-14-20H0V20H-14Z', gold, 5, 3) +
        solid(circle(-57, 0, 7), gold, 4, 2),
    ),
    -26,
  ) +
    lift(solid('M12 84H96L108 108H16Z', red, 6, 3)) +
    lift(solid(circle(56, 92, 28), wood, 7, 3) + solid(circle(56, 92, 28) + circle(56, 92, 20), gold, 4, 2)) +
    line('M56 74V110M38 92H74', gold[1], 6) +
    lift(solid(circle(56, 92, 8), gold, 4, 2)),
  lift(
    solid('M58 10H70V120H58Z', wood, 4, 2) +
      solid('M64 0 74 12 64 22 54 12Z', gold, 4, 2) +
      solid('M14 20H114V30H14Z', gold, 4, 2),
  ) +
    lift(
      solid('M22 28H106V100L64 80 22 100Z', red, 9, 4) +
        solid('M64 36 86 56V70L64 50 42 70V56Z', bone, 4, 2) +
        flat('M22 86 64 66 106 86V94L64 74 22 94Z', gold[1]),
    ),
  // Arcanist: Frost aura, Lightning spire, Prism beam, Gravity well
  lift(both('M4 114 8 76 20 62 32 78 34 114Z', ice, 6, 3)) +
    lift(
      solid('M38 118 36 34 64 6 92 34 90 118Z', ['#d9ecff', '#6f9fd0', '#3b6299'], 9, 4) +
        [0, 60, 120]
          .map((turn) => at(64, 62, line('M0-24V24M-7-20 0-13 7-20M-7 20 0 13 7 20', '#ffffff', 5), turn))
          .join(''),
    ),
  plinth(slate) +
    lift(solid('M50 52H78L88 100H40Z', slate, 8, 4) + solid('M44 46H84V58H44Z', gold, 5, 2)) +
    lift(
      solid('M64 2 82 22 74 48H54L46 22Z', violet, 7, 3) +
        flat('M64 2 70 24 64 48 54 48 46 22Z', '#ecd6ff', 'opacity=".55"'),
    ) +
    bolt(24, 46, 18, 1.15) +
    bolt(104, 46, -8, 1.15),
  flat('M66 34 128 10V30L70 44Z', '#ff6a4a') +
    flat('M66 42 128 30V48L70 50Z', '#ffe267') +
    flat('M66 50 128 48V66L70 56Z', '#6fe8ff') +
    plinth(slate) +
    lift(solid('M52 76H72L80 100H44Z', gold, 6, 3)) +
    lift(
      flat('M58 8 92 46 58 84 24 46Z', ice[1]) +
        flat('M58 8 66 46 58 84 24 46Z', ice[0]) +
        flat('M66 46 92 46 58 84Z', ice[2]) +
        flat('M24 46 66 46 58 84Z', '#c5ecff'),
    ) +
    lift(solid('M16 40H30V52H16ZM30 78 58 88 86 78 82 92H34Z', gold, 4, 2)),
  plinth(slate) +
    lift(both('M36 104C10 88 2 58 14 30L28 36C22 58 30 78 50 92Z', gold, 6, 3)) +
    lift(
      [0, 90, 180, 270]
        .map((turn) =>
          at(64, 52, solid('M-20-10C-22-36 2-48 28-40 10-36 8-24 20-12L0 0Z', violet, 5, 2.5), turn),
        )
        .join('') +
        flat(circle(64, 52, 23), '#ffdf9a') +
        flat(circle(64, 52, 19), '#08040f'),
    ),
  // Engineer: Bolt turret, Drone nest, Mortar, Repair station
  lift(solid('M52 74H76L100 120H82L64 96 46 120H28Z', iron, 6, 3)) +
    lift(
      solid('M66 34H112V46H66Z', steel, 5, 2) +
        solid('M66 50H112V62H66Z', steel, 5, 2) +
        solid('M106 30H122V66H106Z', gold, 5, 2) +
        solid('M12 26H66L74 36V62L66 74H20L12 64Z', ['#ffd08a', '#e08a30', '#92481c'], 9, 4) +
        flat(circle(40, 50, 13), ink) +
        flat(circle(40, 50, 9), '#8df2ff'),
    ) +
    lift(solid('M22 12H52V26H22Z', iron, 5, 2)),
  lift(
    solid('M10 118C10 82 32 60 64 60S118 82 118 118Z', iron, 10, 4) +
      solid('M54 60H74L78 118H50ZM10 106H118V120H10Z', gold, 5, 2),
  ) +
    lift(
      flat('M44 120V104Q44 84 64 84T84 104V120Z', ink) +
        flat('M51 120V106Q51 92 64 92T77 106V120Z', '#6fe8ff'),
    ) +
    lift(
      solid(
        'M62 22C46 4 24 2 12 10 22 26 44 32 62 30ZM66 22C82 4 104 2 116 10 106 26 84 32 66 30Z',
        ['#ffffff', '#c9f4ff', '#6fb9dc'],
        4,
        2,
      ) +
        solid('M64 12C76 12 82 22 80 32 78 44 72 50 64 54 56 50 50 44 48 32 46 22 52 12 64 12Z', gold, 6, 3) +
        flat(circle(64, 29, 9), ink) +
        flat(circle(64, 29, 6), '#6fe8ff'),
    ),
  lift(solid('M8 104H120V120H8Z', wood, 5, 3)) +
    lift(solid('M80 60 92 56 108 106H94Z', iron, 4, 2)) +
    at(
      54,
      78,
      lift(
        solid('M-24-34H24V24C24 36-24 36-24 24Z', iron, 10, 4) +
          solid('M-29-42H29V-26H-29ZM-26 2H26V14H-26Z', gold, 5, 3) +
          flat('M-22-42H22V-38H-22Z', ink),
      ),
      20,
    ) +
    at(
      92,
      24,
      lift(
        solid('M-11 20V-4Q-9-20 0-26 9-20 11-4V20Z', ['#ffb08a', '#e2502f', '#8f2417'], 5, 3) +
          solid('M-11 8H11V16H-11Z', gold, 3, 1.5),
      ),
      28,
    ),
  lift(rod('M98 60V26', 7, iron) + solid(circle(98, 20, 11), leaf, 5, 3)) +
    lift(solid('M10 42 20 32H80L90 42V120H10Z', steel, 9, 4) + solid('M10 104H90V120H10Z', gold, 5, 2)) +
    lift(solid('M41 46H59V61H74V79H59V94H41V79H26V61H41Z', leaf, 6, 3)) +
    lift(solid(cog(96, 88, 8, 29, 21), gold, 6, 3) + flat(circle(96, 88, 9), ink)),
  // Huntress: Ballista, Snare, Ceiling volley, Decoy
  lift(solid('M56 74H72L96 120H80L64 92 48 120H32Z', wood, 6, 3)) +
    line('M12 62 64 88 116 62', '#f4ead2', 3.5) +
    lift(
      solid(
        'M64 26C94 26 116 40 122 66L108 64C100 50 86 44 64 44S28 50 20 64L6 66C12 40 34 26 64 26Z',
        ['#e8ae6c', '#b06b35', '#6b3b20'],
        7,
        3,
      ),
    ) +
    lift(
      solid('M57 22H71V98H57Z', wood, 4, 2) +
        solid('M64 0 82 26 64 20 46 26Z', steel, 5, 2) +
        solid('M52 34H76V46H52Z', gold, 4, 2),
    ),
  lift(solid('M8 82C8 44 32 22 64 22S120 44 120 82H106C104 56 88 38 64 38S24 56 22 82Z', iron, 6, 3)) +
    flat(
      'M22 80 36 70 26 58ZM32 54 48 56 42 42ZM54 40 64 58 74 40ZM96 54 80 56 86 42ZM106 80 92 70 102 58Z',
      '#fff',
    ) +
    lift(solid('M8 82H120C120 106 96 120 64 120S8 106 8 82Z', steel, 8, 4)) +
    lift(flat('M18 84 27 64 36 84ZM40 84 49 62 58 84ZM70 84 79 62 88 84ZM92 84 101 64 110 84Z', '#ffffff')) +
    lift(
      solid(circle(64, 98, 15), gold, 5, 2) +
        flat(circle(64, 101, 5) + circle(56, 94, 2.8) + circle(64, 90, 2.8) + circle(72, 94, 2.8), wood[2]),
    ),
  lift(
    [28, 100, 64]
      .map((x) => {
        const y = x === 64 ? 120 : 102;
        return (
          solid(box(x - 3, 20, 6, y - 34), wood, 3, 1) +
          solid(`M${x} 38 ${x - 12} 30V46L${x} 58 ${x + 12} 46V30Z`, red, 4, 2) +
          solid(`M${x} ${y} ${x - 14} ${y - 30} ${x} ${y - 23} ${x + 14} ${y - 30}Z`, steel, 5, 2)
        );
      })
      .join(''),
  ) + lift(solid('M4 4H124V26H4Z', wood, 6, 3) + solid('M12 4H28V26H12ZM100 4H116V26H100Z', gold, 4, 2)),
  lift(solid('M56 90H72V122H56Z', wood, 4, 2)) +
    lift(
      solid(
        'M4 88 22 82 48 84H80L106 82 124 88 118 100 124 108 100 104 82 112H46L28 104 4 108 10 100Z',
        straw,
        6,
        3,
      ),
    ) +
    lift(
      solid(
        'M64 32C86 32 96 46 94 62 92 80 80 90 64 90S36 80 34 62C32 46 42 32 64 32Z',
        ['#fbe0b0', '#dba868', '#97663a'],
        8,
        3,
      ),
    ) +
    line('M44 54 54 64M54 54 44 64M74 54 84 64M84 54 74 64', ink, 4.5) +
    line('M48 76Q64 84 80 76M54 74V82M64 76V84M74 74V82', ink, 3.5) +
    lift(
      solid('M6 44C28 36 36 34 42 10L62 4 84 12C90 34 100 36 122 44 104 54 24 54 6 44Z', straw, 7, 3) +
        solid('M39 26C54 32 74 32 88 26L91 36C76 42 52 42 36 36Z', red, 4, 2),
    ) +
    lift(solid('M42 86 64 92 86 86 80 98 64 104 48 98Z', red, 4, 2)),
  // Reaper: Bone guard, Soul lantern, Grave gate, Spectral blades
  at(26, 68, lift(sword(steel)), -8, 1.05) +
    lift(
      solid(
        'M66 22C88 22 98 36 96 54 96 64 90 68 88 74V86H46V74C42 68 38 64 38 54 36 36 46 22 66 22Z',
        bone,
        8,
        3,
      ) +
        flat('M46 54Q54 48 62 56 62 66 54 68 46 66 46 54ZM88 54Q80 48 72 56 72 66 80 68 88 66 88 54Z', ink) +
        flat(circle(55, 60, 3.5) + circle(79, 60, 3.5), '#c79bff') +
        line('M58 78V86M67 78V86M76 78V86', ink, 3.5),
    ) +
    lift(
      solid('M34 44C32 20 46 8 66 8S100 20 98 44L88 38H46Z', iron, 7, 3) +
        solid('M60 4H72V42H60Z', gold, 4, 2),
    ) +
    lift(
      solid(circle(84, 92, 31), violet, 8, 4) +
        solid(circle(84, 92, 31) + circle(84, 92, 24), gold, 4, 2) +
        solid(star(84, 92, 4, 16, 6), bone, 4, 2),
    ),
  lift(
    rod('M64 18V8', 6, gold) +
      `<circle cx="64" cy="10" r="8" fill="none" stroke="${gold[1]}" stroke-width="5"/>`,
  ) +
    lift(
      solid('M28 42H100L92 106H36Z', ['#7b4cc0', '#4a2485', '#2b1257'], 6, 3) +
        flat('M64 46C72 58 88 68 84 86 82 98 74 104 64 104S46 98 44 86C42 72 58 64 64 46Z', '#b983ff') +
        flat('M65 62C70 72 78 78 76 88 74 97 70 100 64 100S53 96 52 88C52 78 62 74 65 62Z', '#f4e6ff') +
        flat(circle(58, 86, 3.5) + circle(70, 86, 3.5), '#3a1a6b'),
    ) +
    lift(solid('M46 20H82L108 44H20ZM30 104H98L106 120H22Z', gold, 6, 3)) +
    line('M34 46 40 102M94 46 88 102', gold[1], 6),
  lift(
    solid(
      'M10 120V54C10 24 32 8 64 8S118 24 118 54V120H94V58C94 42 82 32 64 32S34 42 34 58V120Z',
      slate,
      8,
      4,
    ),
  ) +
    flat('M34 120V58C34 42 46 32 64 32S94 42 94 58V120Z', '#7a3fd0') +
    flat('M44 120V74Q48 54 64 54T84 74V120Z', '#cfa2ff') +
    lift(line('M46 46V120M64 36V120M82 46V120M36 78H92', iron[1], 6)) +
    lift(
      solid('M64 2C76 2 82 10 80 20 79 25 75 26 74 32H54C53 26 49 25 48 20 46 10 52 2 64 2Z', bone, 4, 2) +
        flat(circle(58, 18, 4) + circle(70, 18, 4), ink),
    ),
  at(32, 60, lift(sword(['#f3e6ff', '#b993f7', '#7449c9'])), 200) +
    at(96, 60, lift(sword(['#f3e6ff', '#b993f7', '#7449c9'])), 160) +
    at(64, 68, lift(sword(['#ffffff', '#c4f0ff', '#62b4ec'])), 180, 1.15),
  // Alchemist: Poison vent, Flame jet, Acid bath, Volatile mine
  lift(
    solid(
      'M36 84C16 86 6 66 20 54 10 36 30 20 46 28 52 6 84 4 88 24 108 18 122 38 110 52 122 66 110 86 90 82 80 92 48 94 36 84Z',
      ooze,
      10,
      5,
    ),
  ) +
    flat(
      'M42 52Q52 44 60 54 60 66 52 68 42 66 42 52ZM86 52Q76 44 68 54 68 66 76 68 86 66 86 52ZM64 66 70 76H58Z',
      '#1f3b1c',
    ) +
    lift(solid('M20 84H108L122 120H6Z', iron, 6, 3)) +
    flat('M32 92H42L36 112H24ZM52 92H61L59 112H47ZM67 92H76L81 112H69ZM86 92H96L104 112H92Z', '#c8f55a'),
  lift(
    solid(
      'M66 40C82 22 96 28 126 8 118 24 124 30 128 38 118 42 126 54 124 70 104 68 84 74 66 60Z',
      fire,
      7,
      3,
    ) + flat('M68 44C84 36 96 36 112 28 106 40 112 46 110 56 96 56 82 62 68 56Z', '#ffe27a'),
  ) +
    plinth() +
    lift(solid('M38 62H60V100H38Z', iron, 6, 3)) +
    lift(solid('M14 32H56V70H14Z', red, 8, 4) + solid('M54 36 76 30V72L54 66ZM10 28H22V74H10Z', gold, 5, 2)) +
    lift(rod('M24 74C22 92 34 92 40 88', 6, gold)),
  lift(solid('M8 64H120L112 106 98 120H30L16 106Z', stone, 9, 4)) +
    flat('M26 80H50V86H26ZM60 96H88V102H60ZM84 78H104V84H84Z', stone[2]) +
    lift(solid('M64 42C98 42 124 52 124 64S98 86 64 86 4 76 4 64 30 42 64 42Z', stone, 5, 3)) +
    solid('M64 50C90 50 112 56 112 64S90 78 64 78 16 72 16 64 38 50 64 50Z', ooze, 5, 3) +
    lift(solid('M78 68C94 68 98 74 97 84V98C97 106 86 106 86 98 86 92 80 94 79 86Z', ooze, 4, 2)) +
    lift(solid(circle(50, 46, 14), ooze, 5, 3) + flat(circle(45, 41, 3.5), '#fff')) +
    lift(solid(circle(78, 26, 9), ooze, 4, 2)) +
    lift(solid(circle(56, 14, 6), ooze, 3, 1.5)),
  lift(
    [-90, -45, 0, 45, 90].map((turn) => at(64, 78, solid('M-11-40 0-68 11-40Z', gold, 5, 2), turn)).join(''),
  ) +
    lift(
      solid('M18 94C18 58 36 34 64 34S110 58 110 94Z', iron, 11, 4) +
        solid('M12 88H116L122 120H6Z', red, 7, 4),
    ) +
    lift(
      solid(circle(64, 66, 20), ['#ffd0b0', '#ff4b34', '#a5172a'], 7, 4) + flat(circle(57, 59, 4.5), '#fff'),
    ) +
    flat('M24 98H40L34 112H18ZM56 98H72V112H56ZM88 98H104L110 112H94Z', cork[1]),
];

export const defenseIcons = defenses.map((drawing, n) => (size: number) => {
  const backdrop = heroBackdrops[Math.floor(n / 4)];
  const ground = flat('M0 100H128V128H0Z', backdrop[1]);
  return iconTile(drawing, backdrop, size, ground);
});
