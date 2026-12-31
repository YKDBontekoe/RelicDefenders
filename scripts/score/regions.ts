import { beat, descant, figure, harmony, later, line, move, pad, swell, within } from './notation';
import type { SeatName } from './seats';
import { cast, hit, type Role, type Theme } from './theme';

type Figure = [seat: SeatName, low: number, patterns: string[], level?: number];
type Drum = [role: Role, seat: SeatName, patterns: string[], level?: number];
interface Region {
  tempo: number;
  key: number;
  /** Quarter notes in a bar. Three makes the lilting regions. */
  beats?: number;
  chords: string;
  tune: string;
  calm: {
    /** Three soloists. Two share the first pass, the third answers in the second. */
    solos: [SeatName, SeatName, SeatName];
    /** Octaves for each soloist in semitones. */
    shift?: [number, number, number];
    bed: SeatName[];
    figures: Figure[];
    bass: SeatName;
    sparkle?: [SeatName, number];
    drums?: Drum[];
  };
  battle: { figures: Figure[]; bass: SeatName; drums: Drum[]; bed?: [SeatName, number[]] };
  peak: {
    leads: [SeatName, number, number?][];
    second: SeatName;
    bed: [SeatName, number[]][];
    figures: Figure[];
    drums: Drum[];
  };
}

/** Three layers on one harmony. The melody waits in the calm layer and returns in full at the peak. */
function region(index: number, r: Region): Theme {
  const beats = r.beats ?? 4;
  const chords = harmony(r.chords, beats);
  const tune = line(r.tune, beats);
  const bars = chords.at(-1)!.at / beats + 1;
  const half = Math.ceil(bars / 2) * beats,
    length = bars * beats;
  if (tune.at(-1)!.at >= length || tune.at(-1)!.at < length - beats)
    throw Error('Melody and harmony differ in length');
  const roots = (floor: number, force: number, sustain = 1) =>
    chords.map((c) => ({
      at: c.at,
      pitch: floor + ((c.bass - (floor % 12) + 12) % 12),
      length: c.length * sustain,
      force,
    }));
  const twice = <T extends { at: number }>(notes: T[]) => [
    ...notes,
    ...notes.map((n) => ({ ...n, at: n.at + length })),
  ];
  const { solos, shift = [0, 0, 0] } = r.calm;
  const soft = (from: number, to: number, by: number, force: number) =>
    move(within(tune, from, to), by).map((n) => ({ ...n, force }));
  const beds = pad(chords, [50, 57, 62, 66], 0.42);
  const drums = (list: Drum[]) =>
    list.map(([role, seat, patterns, level]) =>
      cast(role, seat, swell(beat(patterns, bars, beats, 0.8), [0.85, 1, 0.9, 1.08], length), level),
    );
  const figures = (list: Figure[], role: Role, force: number) =>
    list.map(([seat, low, patterns, level]) =>
      cast(
        role,
        seat,
        swell(figure(chords, patterns, low, { beats, force }), [0.85, 1, 0.9, 1.1], length),
        level,
      ),
    );
  const name = 'region' + index;
  const answer = descant(chords, tune, 74 + (shift[2] > 0 ? 3 : 0), beats / 2, 0.5);
  return {
    tempo: r.tempo,
    key: r.key,
    stems: {
      [name]: {
        beats: length * 2,
        loudness: -21,
        parts: [
          ...r.calm.bed.map((seat, i) =>
            cast(
              'bed',
              seat,
              twice(
                beds.filter(
                  (_, j) => j % 4 >= (i * 4) / r.calm.bed.length && j % 4 < ((i + 1) * 4) / r.calm.bed.length,
                ),
              ),
            ),
          ),
          ...figures(r.calm.figures, 'pluck', 0.42).map((p) => ({ ...p, notes: twice(p.notes) })),
          cast('bass', r.calm.bass, twice(roots(33, 0.42)), 0.7),
          cast('lead', solos[0], soft(0, half, shift[0], 0.5), 0.9),
          cast('lead', solos[1], soft(half, length, shift[1], 0.52), 0.9),
          // The second pass breathes: a long answer first, then the melody again with a companion.
          cast('second', solos[2], later(move(within(answer, 0, half), shift[2]), length)),
          cast('lead', solos[0], later(soft(half, length, shift[0], 0.55), length), 0.9),
          cast('second', solos[1], later(move(within(answer, half, length), -12), length), 0.8),
          ...(r.calm.sparkle
            ? [
                cast(
                  'tick',
                  r.calm.sparkle[0],
                  twice(
                    chords
                      .filter((_, i) => i % 4 === 3)
                      .flatMap((c) =>
                        hit(
                          [c.at + beats / 2],
                          0.4,
                          r.calm.sparkle![1] + ((c.tones.at(-1)! - r.calm.sparkle![1] + 144) % 12),
                        ),
                      ),
                  ),
                  1.8,
                ),
              ]
            : []),
          ...drums(r.calm.drums ?? []).map((p) => ({ ...p, notes: twice(p.notes) })),
        ],
      },
      [name + '-battle']: {
        beats: length,
        loudness: -19,
        parts: [
          ...figures(r.battle.figures, 'figure', 0.52),
          cast('bass', r.battle.bass, roots(33, 0.6, 0.95)),
          ...(r.battle.bed ? [cast('bed', r.battle.bed[0], pad(chords, r.battle.bed[1], 0.5))] : []),
          ...drums(r.battle.drums),
        ],
      },
      [name + '-peak']: {
        beats: length,
        loudness: -18,
        parts: [
          ...r.peak.leads.map(([seat, by, level], i) =>
            cast(
              i ? 'second' : 'lead',
              seat,
              move(tune, by).map((n) => ({ ...n, force: 0.76 })),
              level,
            ),
          ),
          cast('second', r.peak.second, descant(chords, tune, 77, beats / 2, 0.68)),
          ...r.peak.bed.map(([seat, voices]) => cast('bed', seat, pad(chords, voices, 0.6), 1.2)),
          ...figures(r.peak.figures, 'second', 0.5),
          cast(
            'kit',
            'timpani',
            chords.flatMap((c) => hit([c.at, c.at + beats * 0.625], 0.72, 36 + c.bass)),
            0.9,
          ),
          cast('kit', 'crash', hit([0, half], 0.85)),
          cast('tick', 'rise', hit([half, length], 0.6), 1.6),
          ...drums(r.peak.drums),
        ],
      },
    },
  };
}

const verdant: Region = {
  // Windswept ruins. Flute and harp in a rocking six.
  tempo: 108,
  key: 4,
  beats: 3,
  chords: 'Em D Em G Am C D D Em D Em G A C D Em C G Am Em C D Bsus4 B7',
  tune: `B4 1 E5 .5 D5 1 B4 .5 | A4 1 B4 .5 F#4 1.5 | G4 1 A4 .5 B4 1 D5 .5 | B4 3 |
    C5 1 B4 .5 A4 1 E4 .5 | G4 1 A4 .5 E4 1.5 | F#4 1 G4 .5 A4 1 B4 .5 | A4 3 |
    B4 1 E5 .5 D5 1 B4 .5 | A4 1 D5 .5 F#5 1.5 | G5 1 F#5 .5 E5 1 B4 .5 | D5 3 |
    C#5 1 D5 .5 E5 1 C#5 .5 | E5 1 D5 .5 C5 1 G4 .5 | A4 1 B4 .5 D5 1 F#5 .5 | E5 3 |
    G5 1.5 E5 1.5 | D5 1 E5 .5 B4 1.5 | C5 1 B4 .5 A4 1 C5 .5 | B4 3 |
    G4 1 A4 .5 C5 1 E5 .5 | D5 1 C5 .5 A4 1 F#4 .5 | E4 1.5 F#4 1.5 | F#4 1 A4 .5 B4 1.5`,
  calm: {
    solos: ['flute', 'fiddle', 'oboe'],
    shift: [12, 0, 0],
    bed: ['cellos', 'violas'],
    figures: [['harp', 52, ['012321', '013432']]],
    bass: 'basses',
    sparkle: ['glock', 79],
  },
  battle: {
    figures: [
      ['cellosShort', 40, ['001002', '001021']],
      ['violasShort', 52, ['.21.21', '.12.32'], 0.8],
      ['bassesShort', 28, ['b..b..', 'b..b.b'], 0.9],
    ],
    bass: 'basses',
    drums: [
      ['boom', 'taiko', ['X..x..', 'X..x.x']],
      ['kit', 'hands', ['.oxoxo', '.oxxox']],
      ['kit', 'sticks', ['......', '....ox'], 0.7],
      ['tick', 'shaker', ['xoxxox']],
    ],
  },
  peak: {
    leads: [
      ['horns', 0],
      ['flute', 12, 0.9],
    ],
    second: 'violins',
    bed: [
      ['trombones', [47, 52, 55]],
      ['shimmer', [67, 71]],
    ],
    figures: [['violinsShort', 64, ['012121', '021232'], 0.9]],
    drums: [
      ['kit', 'toms', ['......', '...xxx', '......', 'x.xXxX']],
      ['kit', 'bassDrum', ['X.....']],
    ],
  },
};
const brasswater: Region = {
  // A water mill that never stops. Plucked gears, dry wood and a nimble clarinet.
  tempo: 116,
  key: 7,
  chords: 'Gm Gm Cm Gm Eb Bb Cm D Gm Gm Cm F Bb Eb Cm D',
  tune: `G4 .5 Bb4 .5 D5 .5 Bb4 .5 G4 1 D4 1 | G4 .5 A4 .5 Bb4 .5 C5 .5 D5 2 | Eb5 .5 D5 .5 C5 .5 Eb5 .5 G5 1 C5 1 | D5 1.5 C5 .5 Bb4 1 G4 1 |
    G4 .5 Bb4 .5 Eb5 .5 Bb4 .5 G5 1 Eb5 1 | F5 1.5 D5 .5 Bb4 2 | C5 .5 D5 .5 Eb5 .5 C5 .5 G4 1 Eb5 1 | D5 1 F#5 1 A4 2 |
    D5 .5 Bb4 .5 G4 .5 Bb4 .5 D5 1 G5 1 | F5 .5 Eb5 .5 D5 .5 C5 .5 Bb4 2 | C5 .5 Eb5 .5 G5 .5 Eb5 .5 C5 1 G4 1 | A4 .5 C5 .5 F5 .5 C5 .5 A5 1 F5 1 |
    D5 1.5 F5 .5 Bb5 1 F5 1 | G5 1.5 F5 .5 Eb5 1 Bb4 1 | C5 .5 D5 .5 Eb5 .5 F5 .5 G5 1 Eb5 1 | F#5 1 D5 1 A4 1 D5 1`,
  calm: {
    solos: ['clarinet', 'oboe', 'bassoon'],
    shift: [0, 0, -12],
    bed: ['violas'],
    figures: [
      ['cellosPluck', 43, ['0.1.2.1.', '0.2.1.2.']],
      ['violasPluck', 55, ['.1.2.1.3', '.2.1.3.2'], 0.8],
      ['marimba', 55, ['0...2.1.0...2.3.'], 0.7],
    ],
    bass: 'bassesPluck',
    sparkle: ['triangle', 60],
    drums: [['tick', 'sticks', ['x...o...x...o.o.'], 1]],
  },
  battle: {
    figures: [
      ['cellosShort', 43, ['0.120.120.120.21', '0.120.120.210.12']],
      ['violasShort', 55, ['..2...2...2...3.'], 0.8],
      ['bassoonShort', 43, ['0...2...0...2.1.'], 0.7],
      ['bassesShort', 31, ['b.......b.....b.'], 0.9],
    ],
    bass: 'basses',
    drums: [
      ['boom', 'taiko', ['X.....x...x.....', 'X.....x...x...xx']],
      ['kit', 'sticks', ['x.oox.oox.oox.ox']],
      ['kit', 'snare', ['....x.......x..o', '....x..o..o.x.oo'], 0.9],
      ['tick', 'anvil', ['............x...'], 1.4],
      ['tick', 'triangle', ['x...x...x...x...'], 0.8],
    ],
  },
  peak: {
    leads: [
      ['trumpets', 0],
      ['clarinet', 0, 0.9],
      ['xylo', 12, 0.5],
    ],
    second: 'violins',
    bed: [
      ['trombones', [46, 50, 55]],
      ['shimmer', [67, 74]],
    ],
    figures: [
      ['violinsShort', 67, ['0.121.120.121.21'], 0.9],
      ['hornsShort', 55, ['0..0..0.0..0..0.'], 0.9],
    ],
    drums: [
      ['kit', 'toms', ['................', '..........x.xxXx']],
      ['kit', 'bassDrum', ['X.......x.......']],
    ],
  },
};
const lantern: Region = {
  // Glass bells in a deep cave, with a half step that never settles.
  tempo: 92,
  key: 11,
  chords: 'Bm G Em F# Bm A G F#sus4,F# Em G D A Em Bm C F#',
  tune: `F#4 3 B4 1 | B4 2 A4 1 G4 1 | G4 1.5 F#4 .5 E4 1 B4 1 | A#4 3 C#5 1 |
    D5 2 C#5 1 B4 1 | C#5 2 A4 1 E4 1 | B4 1.5 A4 .5 G4 1 D5 1 | C#5 2 A#4 2 |
    E5 2 D5 1 B4 1 | D5 2 B4 1 G4 1 | A4 1.5 B4 .5 D5 1 F#5 1 | E5 3 C#5 1 |
    G5 1.5 F#5 .5 E5 1 B4 1 | D5 2 F#5 2 | E5 2 G5 1 E5 1 | C#5 2 A#4 2`,
  calm: {
    solos: ['clarinet', 'violas', 'hornMuted'],
    shift: [0, 0, -12],
    bed: ['cellos', 'shiver'],
    figures: [
      ['glock', 71, ['0..2..1...3.....', '....1..2..0.....'], 0.55],
      ['harp', 47, ['0.2.1.3.2.4.3.1.']],
    ],
    bass: 'basses',
    drums: [['tick', 'timpani', ['x...............', '................'], 1.2]],
  },
  battle: {
    figures: [
      ['cellosShort', 47, ['0..10..10..10.20']],
      ['marimba', 47, ['0..2..1..2..3.1.'], 0.9],
      ['bassesShort', 35, ['b.....b...b.....'], 0.9],
    ],
    bass: 'basses',
    bed: ['shiver', [54, 59]],
    drums: [
      ['boom', 'taiko', ['X.....x...x.....', 'X.....x...x..x.x']],
      ['kit', 'hands', ['..o.x..o..o.x.oo']],
      ['kit', 'sticks', ['........x.......', '........x.....oo'], 0.8],
      ['tick', 'shaker', ['..x...x...x...x.']],
    ],
  },
  peak: {
    leads: [
      ['horns', 0],
      ['violins', 12, 1],
    ],
    second: 'violas',
    bed: [
      ['trombones', [47, 50, 54]],
      ['shimmer', [66, 71]],
    ],
    figures: [
      ['violinsShort', 66, ['0121.1210121.232'], 0.85],
      ['glock', 71, ['0.2.1.3.2.1.3.2.'], 0.5],
    ],
    drums: [
      ['kit', 'toms', ['................', '............xxXx']],
      ['kit', 'bassDrum', ['X.......x.......']],
    ],
  },
};
const frostveil: Region = {
  // Snow over a high pass. Thin air first, then the full string section.
  tempo: 90,
  key: 5,
  chords: 'Fm Db Ab Eb Fm Db Bbm C Db Eb Fm Ab Bbm Db Csus4 C',
  tune: `C5 3 Ab4 1 | F4 1 Ab4 1 Db5 2 | C5 2 Eb5 1 C5 1 | Bb4 3 G4 1 |
    Ab4 1 C5 1 F5 2 | F5 1.5 Eb5 .5 Db5 1 Ab4 1 | Db5 2 Bb4 1 F4 1 | E4 2 G4 2 |
    Ab4 1 Db5 1 F5 2 | G5 2 Eb5 1 Bb4 1 | Ab5 2 G5 1 F5 1 | Eb5 3 C5 1 |
    Db5 1 F5 1 Bb5 2 | Ab5 2 F5 1 Db5 1 | F5 2 C5 2 | E5 2 G4 2`,
  calm: {
    solos: ['oboe', 'fiddle', 'flute'],
    shift: [0, 0, 12],
    bed: ['violas', 'shimmer'],
    figures: [
      ['harp', 53, ['0.1.2.3.4.3.2.1.', '0.2.3.4.5.4.3.2.']],
      ['cellosPluck', 41, ['0.....2.....1...'], 0.9],
    ],
    bass: 'basses',
    sparkle: ['glock', 77],
  },
  battle: {
    figures: [
      ['violasShort', 53, ['0.120.120.120.12', '0.120.120.210.32']],
      ['cellosShort', 41, ['0...0..00...0.2.']],
      ['bassesShort', 29, ['b.......b..b....'], 0.9],
    ],
    bass: 'basses',
    drums: [
      ['boom', 'taiko', ['X.......x..x....', 'X.......x..x..xx']],
      ['kit', 'snare', ['x.ox..oxx.ox.xoo', 'x.ox..oxx.oxxxxx'], 0.8],
      ['kit', 'hands', ['....x.......x.o.']],
      ['tick', 'triangle', ['..x...x...x...x.'], 0.8],
    ],
  },
  peak: {
    leads: [
      ['violins', 0, 1.1],
      ['horns', -12, 1.3],
      ['trumpets', 0, 0.8],
    ],
    second: 'flute',
    bed: [
      ['trombones', [44, 48, 53]],
      ['shimmer', [68, 72]],
    ],
    figures: [['violasShort', 65, ['01210121012101210'.slice(0, 16)], 0.9]],
    drums: [
      ['kit', 'toms', ['................', '................', '................', '........x.x.xxXx']],
      ['kit', 'bassDrum', ['X...............']],
    ],
  },
};
const foundry: Region = {
  // Hammers and molten iron. The melody stays low, in horns and trombones.
  tempo: 112,
  key: 0,
  chords: 'Cm Cm Ab G Cm Eb Fm G Ab Bb Cm Cm Fm Db G G',
  tune: `C4 1.5 Eb4 .5 G4 2 | G4 .5 Ab4 .5 G4 .5 F4 .5 Eb4 2 | Ab4 1.5 G4 .5 Eb4 1 C4 1 | B3 2 D4 2 |
    C4 1.5 Eb4 .5 G4 1 C5 1 | Bb4 1.5 Ab4 .5 G4 2 | Ab4 1 C5 1 F4 1 Ab4 1 | G4 3 D4 1 |
    C5 1.5 Bb4 .5 Ab4 1 Eb4 1 | D5 1.5 C5 .5 Bb4 1 F4 1 | Eb5 2 D5 1 C5 1 | G4 4 |
    Ab4 1 C5 1 F5 2 | F5 1.5 Eb5 .5 Db5 1 Ab4 1 | D5 2 B4 2 | G4 2 F4 1 D4 1`,
  calm: {
    solos: ['horns', 'bassoon', 'clarinet'],
    shift: [0, -12, -12],
    bed: ['cellos', 'violas'],
    figures: [
      ['violasShort', 48, ['0.1.2.1.0.1.2.1.', '0.1.2.1.0.2.3.2.'], 0.6],
      ['cellosPluck', 36, ['0.....0.2.......'], 1],
    ],
    bass: 'basses',
    drums: [
      ['tick', 'anvil', ['................', '........x.......'], 1.6],
      ['tick', 'taiko', ['x...............'], 2],
    ],
  },
  battle: {
    figures: [
      ['violasShort', 48, ['0120120120120121']],
      ['cellosShort', 36, ['0.00..0.0.00..02']],
      ['bassesShort', 28, ['b.....b.b.....b.']],
      ['trombonesShort', 48, ['0.....0.........'], 0.7],
    ],
    bass: 'basses',
    drums: [
      ['boom', 'taiko', ['X..x..x.X..x..x.', 'X..x..x.X.xx.xxx']],
      ['kit', 'anvil', ['....X.......X...', '....X.......X.x.'], 0.8],
      ['kit', 'toms', ['x.o.x.o.x.o.x.oo']],
      ['tick', 'shaker', ['xoxoxoxoxoxoxoxo']],
    ],
  },
  peak: {
    leads: [
      ['trombones', 0, 1.1],
      ['horns', 0, 1.3],
      ['trumpets', 12, 0.7],
    ],
    second: 'violins',
    bed: [
      ['growl', [43, 48]],
      ['shimmer', [67, 72]],
    ],
    figures: [['violinsShort', 60, ['0121012101210123'], 0.9]],
    drums: [
      ['kit', 'snare', ['....x.oo....x.oo', '....x.oox.xxXxXx']],
      ['kit', 'bassDrum', ['X.......X.......']],
    ],
  },
};
const galehook: Region = {
  // Ships in the clouds. A fiddle jig that the brass picks up.
  tempo: 126,
  key: 2,
  beats: 3,
  chords: 'D D G A D C G A Bm G D A D C G A G A Bm G D C A A',
  tune: `A4 .5 D5 .5 F#5 .5 E5 .5 D5 .5 A4 .5 | F#5 1 E5 .5 D5 1.5 | B4 .5 D5 .5 G5 .5 F#5 .5 E5 .5 D5 .5 | E5 1.5 C#5 1 A4 .5 |
    D5 .5 F#5 .5 A5 .5 F#5 .5 D5 .5 A4 .5 | G5 1 E5 .5 C5 1.5 | B4 .5 D5 .5 G5 .5 D5 .5 B4 .5 G4 .5 | A4 1.5 C#5 1 E5 .5 |
    F#5 1 D5 .5 B4 1 D5 .5 | G5 1 F#5 .5 D5 1 B4 .5 | A4 .5 D5 .5 F#5 .5 A5 1.5 | G5 .5 F#5 .5 E5 .5 C#5 1.5 |
    D5 .5 F#5 .5 A5 .5 F#5 .5 D5 .5 A4 .5 | E5 1 G5 .5 C6 1.5 | B5 1 G5 .5 D5 1 B4 .5 | C#5 1 E5 .5 A5 1.5 |
    B5 1.5 G5 1.5 | A5 1 G5 .5 E5 1.5 | F#5 1 G5 .5 F#5 1 D5 .5 | D5 1.5 B4 1.5 |
    A4 .5 D5 .5 F#5 .5 D5 .5 F#5 .5 A5 .5 | G5 1 E5 .5 C5 1 E5 .5 | C#5 .5 E5 .5 G5 .5 E5 .5 C#5 .5 A4 .5 | A4 1.5 B4 .5 C#5 .5 E5 .5`,
  calm: {
    solos: ['fiddle', 'flute', 'oboe'],
    shift: [0, 0, 0],
    bed: ['violas', 'cellos'],
    figures: [
      ['violinsPluck', 62, ['.12.12', '.21.32'], 0.8],
      ['harp', 50, ['0.2.1.', '0.2.3.']],
    ],
    bass: 'bassesPluck',
    drums: [
      ['tick', 'tambourine', ['x.ox.o'], 1],
      ['tick', 'hands', ['x..o..'], 1.8],
    ],
  },
  battle: {
    figures: [
      ['cellosShort', 50, ['012012', '012321']],
      ['violasShort', 57, ['.11.22'], 0.7],
      ['bassesShort', 33, ['b..b..', 'b..b.b']],
    ],
    bass: 'basses',
    drums: [
      ['boom', 'taiko', ['X..x..', 'X..x.x', 'X..x..', 'X.xx.x']],
      ['kit', 'snare', ['xooxoo', 'xooxxx'], 0.9],
      ['kit', 'hands', ['.x..x.']],
      ['tick', 'tambourine', ['x.xx.x'], 1.2],
    ],
  },
  peak: {
    leads: [
      ['trumpets', 0],
      ['fiddle', 0, 1],
      ['piccolo', 12, 0.6],
    ],
    second: 'horns',
    bed: [
      ['trombones', [50, 54, 57]],
      ['violins', [69, 74]],
    ],
    figures: [['violinsShort', 62, ['010212'], 0.8]],
    drums: [
      ['kit', 'toms', ['......', '......', '......', 'x.xxXx']],
      ['kit', 'bassDrum', ['X..x..']],
    ],
  },
};
const observatory: Region = {
  // Clockwork stars. Bells and plucked strings circle above a slow horn call.
  tempo: 108,
  key: 9,
  chords: 'Am Fmaj7 Dm7 E Am Em F Dm C G Bb F Dm Bb Esus4 E',
  tune: `E5 2 C5 1 A4 1 | A4 1.5 C5 .5 E5 2 | F5 2 D5 1 A4 1 | G#4 3 B4 1 |
    C5 1 E5 1 A5 2 | G5 2 E5 1 B4 1 | C5 1.5 A4 .5 F4 1 C5 1 | D5 3 F5 1 |
    E5 2 G5 2 | D5 1.5 E5 .5 D5 1 B4 1 | D5 2 F5 2 | C5 3 A4 1 |
    D5 1 F5 1 A5 2 | Bb5 2 F5 1 D5 1 | E5 2 A4 2 | G#4 2 B4 2`,
  calm: {
    solos: ['hornMuted', 'flute', 'clarinet'],
    shift: [0, 0, 0],
    bed: ['shiver', 'violins'],
    figures: [
      ['glock', 76, ['0.1.2.3.1.2.3.4.', '4.3.2.1.3.2.1.0.'], 0.6],
      ['harp', 57, ['..2...1...3...2.'], 0.9],
      ['violasPluck', 57, ['0..1..2..1..2.1.'], 0.7],
    ],
    bass: 'basses',
  },
  battle: {
    figures: [
      ['violasShort', 57, ['0.10.20.10.20.12']],
      ['cellosShort', 45, ['0..0..0..0..0.0.']],
      ['bassesShort', 33, ['b..b..b..b..b.b.'], 0.8],
      ['marimba', 57, ['3.2.1.0.3.2.1.2.'], 0.7],
    ],
    bass: 'basses',
    drums: [
      ['boom', 'taiko', ['X..x..x..x..x...', 'X..x..x..x..x.xx']],
      ['kit', 'sticks', ['..o..o.x..o..oxo']],
      ['kit', 'snare', ['............x...', '............x.oo'], 0.8],
      ['tick', 'triangle', ['x..x..x..x..x.x.'], 0.9],
    ],
  },
  peak: {
    leads: [
      ['horns', 0],
      ['violins', 0, 1.1],
    ],
    second: 'trumpets',
    bed: [
      ['trombones', [45, 52, 57]],
      ['shimmer', [69, 72]],
    ],
    figures: [
      ['violinsShort', 69, ['0121.2321.2101.2'], 0.8],
      ['glock', 76, ['0.2.1.3.2.4.3.1.'], 0.5],
    ],
    drums: [
      ['kit', 'toms', ['................', '..........x.xxXx']],
      ['kit', 'bassDrum', ['X.....x.........']],
    ],
  },
};
const crown: Region = {
  // The dark castle. Pipe organ and tolling bells over a marching bass.
  tempo: 96,
  key: 4,
  chords: 'Em C Am B Em G C B Am Em F B C Am Bsus4 B',
  tune: `E4 1 B4 2 A4 .5 G4 .5 | G4 1.5 E4 .5 C5 2 | A4 1 C5 1 E5 1 C5 1 | D#5 3 B4 1 |
    E5 2 D5 1 B4 1 | D5 2 B4 1 G4 1 | C5 1.5 B4 .5 G4 1 E4 1 | F#4 4 |
    A4 1 B4 1 C5 2 | B4 1 E5 1 G5 2 | F5 1.5 E5 .5 C5 1 A4 1 | B4 2 D#5 1 F#5 1 |
    E5 2 G5 2 | E5 1.5 D5 .5 C5 1 A4 1 | B4 2 E5 2 | D#5 2 F#4 2`,
  calm: {
    solos: ['organ', 'bassoon', 'horns'],
    shift: [0, -12, -12],
    bed: ['cellos', 'violas'],
    figures: [
      ['cellosPluck', 40, ['0...2...1...2...'], 1],
      ['harp', 52, ['0.1.2.1.3.1.2.1.'], 0.7],
    ],
    bass: 'pedals',
    sparkle: ['chimes', 72],
  },
  battle: {
    figures: [
      ['cellosShort', 40, ['0.001.002.001.00', '0.001.002.003.21']],
      ['violasShort', 52, ['2.1.2.1.3.1.2.1.'], 0.8],
      ['bassesShort', 28, ['b...b...b...b.b.']],
    ],
    bass: 'pedals',
    drums: [
      ['boom', 'taiko', ['X...x...X...x...', 'X...x...X...x.xx']],
      ['kit', 'snare', ['x..ox...x..ox.oo', 'x..ox...x.oxxxxx'], 0.9],
      ['kit', 'bassDrum', ['X...............']],
      ['tick', 'anvil', ['............x...'], 1.2],
    ],
  },
  peak: {
    leads: [
      ['trumpets', 0],
      ['organ', 0, 1.2],
      ['horns', -12, 1.1],
    ],
    second: 'violins',
    bed: [
      ['trombones', [47, 52, 55]],
      ['organ', [64, 67, 71]],
    ],
    figures: [['violinsShort', 64, ['0.121.120.121.21'], 0.9]],
    drums: [
      ['kit', 'toms', ['................', '........x.x.xxXx']],
      ['tick', 'chimes', ['x...............', '................'], 1.4],
    ],
  },
};
const rift: Region = {
  // The last stand. The Emberfall call again, faster and higher, with everyone playing.
  tempo: 128,
  key: 6,
  chords: 'F#m D A E F#m D Bm C# D E F#m A Bm D C#sus4 C#',
  tune: `F#4 1 C#5 2 B4 .5 A4 .5 | A4 1.5 B4 .5 F#4 2 | A4 1 E5 2 D5 .5 C#5 .5 | B4 3 G#4 1 |
    F#4 1 C#5 2 E5 .5 C#5 .5 | D5 1.5 C#5 .5 A4 2 | B4 1 D5 1 F#5 1.5 E5 .5 | F5 3 C#5 1 |
    F#5 1.5 E5 .5 D5 1 A4 1 | G#5 1.5 F#5 .5 E5 1 B4 1 | A5 2 G#5 1 F#5 1 | E5 3 C#5 1 |
    D5 1.5 C#5 .5 B4 1 D5 1 | F#5 1.5 E5 .5 D5 1 A4 1 | C#5 2 F#5 2 | F5 2 C#5 2`,
  calm: {
    solos: ['horns', 'fiddle', 'violins'],
    shift: [0, 0, 0],
    bed: ['growl', 'shiver'],
    figures: [
      ['harp', 54, ['0.1.2.1.3.1.2.1.']],
      ['violasShort', 54, ['0...0..00...0.0.'], 0.6],
    ],
    bass: 'basses',
    sparkle: ['glock', 78],
    drums: [['tick', 'timpani', ['x.......o.......'], 1.8]],
  },
  battle: {
    figures: [
      ['cellosShort', 42, ['0010001000100012', '0010001000200121']],
      ['violasShort', 54, ['2.112.112.112.11'], 0.8],
      ['bassesShort', 30, ['b..b..b.b..b..b.']],
    ],
    bass: 'basses',
    bed: ['growl', [42, 49]],
    drums: [
      ['boom', 'taiko', ['X..x..x.X..x..x.', 'X..x..x.X..xx.xx']],
      ['kit', 'snare', ['..o.X..o..o.X.oo', '..o.X..o..oxXxxx']],
      ['kit', 'sticks', ['o.xo.oxoo.xo.oxo'], 0.8],
      ['tick', 'shaker', ['xoxoxoxoxoxoxoxo']],
    ],
  },
  peak: {
    leads: [
      ['trumpets', 0],
      ['horns', -12, 1.4],
      ['violins', 12, 1],
    ],
    second: 'flute',
    bed: [
      ['trombones', [45, 49, 54]],
      ['shimmer', [69, 73]],
      ['organ', [57, 61, 66]],
    ],
    figures: [['violinsShort', 66, ['0121012101210121'], 0.9]],
    drums: [
      ['kit', 'toms', ['................', '..........xxXxXx']],
      ['kit', 'bassDrum', ['X.......X.......']],
    ],
  },
};
export const regions = [
  verdant,
  brasswater,
  lantern,
  frostveil,
  foundry,
  galehook,
  observatory,
  crown,
  rift,
].map((r, i) => () => region(i + 1, r));
