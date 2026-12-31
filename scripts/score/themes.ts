import type { SeatName } from './seats';
import { beat, figure, harmony, later, line, move, pad, swell, within, type Note } from './notation';

export interface Part {
  seat: SeatName;
  notes: Note[];
  /** Balance against the seat's normal level. */
  level?: number;
}
export interface Theme {
  tempo: number;
  /** Home note as a pitch class, for tuning the drums. */
  key: number;
  /** Loop length in quarter notes. The stems of a theme share a tempo and divide into the longest. */
  stems: Record<string, { beats: number; loudness: number; parts: Part[]; once?: boolean }>;
}
const part = (seat: SeatName, notes: Note[], level = 1): Part => ({ seat, notes, level });
const hit = (at: number[], force = 0.8, pitch = 60): Note[] =>
  at.map((a) => ({ at: a, pitch, length: 2, force }));
const twice = (notes: Note[], beats: number) => [...notes, ...later(notes, beats)];

/** Emberfall Keep. Noble horns over a march. Its rising fifth returns in the boss and victory music. */
function emberfall(): Theme {
  const chords = harmony('Dm Bb F C Dm Bb Gm A Bb C Dm F Gm Bb Asus4 A');
  const tune = line(`D4 1 A4 2 G4 .5 F4 .5 | F4 1.5 G4 .5 D4 2 | F4 1 C5 2 Bb4 .5 A4 .5 | G4 3 E4 1 |
    D4 1 A4 2 C5 .5 A4 .5 | Bb4 1.5 A4 .5 F4 2 | G4 1 Bb4 1 D5 1.5 C5 .5 | C#5 3 A4 1 |
    D5 1.5 C5 .5 Bb4 1 D5 1 | C5 1.5 Bb4 .5 G4 1 C5 1 | A4 1.5 D5 .5 F5 2 | E5 1 C5 1 A4 2 |
    Bb4 1.5 A4 .5 G4 1 Bb4 1 | D5 1.5 C5 .5 Bb4 1 F4 1 | A4 1 D5 1 E5 2 | C#5 3 A4 1`);
  const answer =
    line(`r 4 | r 2 D5 1 F5 1 | A5 2 G5 1 F5 1 | E5 2 G5 2 | F5 3 E5 1 | D5 2 C5 2 | Bb4 2 D5 2 | E5 4 |
    F5 2 D5 2 | E5 2 C5 2 | F5 2 A5 2 | G5 2 E5 2 | D5 2 G5 2 | F5 2 D5 2 | E5 2 G5 2 | E5 4`);
  const beds = pad(chords, [50, 57, 62, 65]);
  const low = chords.map((c) => ({ at: c.at, pitch: 36 + c.bass, length: 4, force: 0.45 }));
  const calm = 128;
  return {
    tempo: 98,
    key: 2,
    stems: {
      region0: {
        beats: calm,
        loudness: -21,
        parts: [
          part(
            'violas',
            twice(within(beds, 0, 64), 64).filter((n) => n.pitch > 59),
            0.8,
          ),
          part(
            'cellos',
            twice(
              beds.filter((n) => n.pitch <= 59),
              64,
            ),
            0.8,
          ),
          part('basses', twice(low, 64), 0.6),
          part('violins', later(pad(chords, [69, 74], 0.35), 64), 0.7),
          part(
            'harp',
            twice(
              figure(chords, ['0.1.2.3.4.3.2.1.', '0.2.1.3.2.4.3.2.'], 50, { force: 0.42, accent: 0.1 }),
              64,
            ),
            0.6,
          ),
          part(
            'horns',
            move(within(tune, 0, 32), 0).map((n) => ({ ...n, force: 0.46 })),
            1.7,
          ),
          part(
            'oboe',
            within(tune, 32, 64).map((n) => ({ ...n, force: 0.52 })),
            1.8,
          ),
          part(
            'flute',
            later(move(within(tune, 0, 32), 12), 64).map((n) => ({ ...n, force: 0.52 })),
            1.8,
          ),
          part(
            'cellos',
            later(within(tune, 32, 64), 64).map((n) => ({ ...n, pitch: n.pitch - 12, force: 0.62 })),
            1.4,
          ),
          part(
            'clarinet',
            later(within(answer, 32, 64), 64).map((n) => ({ ...n, pitch: n.pitch - 12, force: 0.46 })),
            1.2,
          ),
          part('glock', twice(hit([28, 60], 0.4, 81), 64), 1.8),
          part('timpani', twice(hit([0, 32], 0.3, 38), 64), 0.7),
        ],
      },
      'region0-battle': {
        beats: 64,
        loudness: -19,
        parts: [
          part(
            'cellosShort',
            swell(
              figure(chords, ['0.0010.00.0010.2', '0.0010.00.2010.2'], 38, { force: 0.52 }),
              [0.85, 1, 0.9, 1.1],
              64,
            ),
            1.15,
          ),
          part(
            'violasShort',
            swell(
              figure(chords, ['2.1.2.12.1.2.121', '2.1.3.12.1.3.121'], 50, { force: 0.46 }),
              [0.8, 1, 0.9, 1.15],
              64,
            ),
            1.35,
          ),
          part('bassesShort', figure(chords, ['b...b...b...b.b.'], 33, { force: 0.6 })),
          part('basses', low, 0.8),
          part('taiko', beat(['X.....x.X.....xx', 'X.....x.X...x.xx'], 16, 4, 0.85), 0.55),
          part('bassDrum', beat(['X.......x.......'], 16, 4, 0.75), 0.8),
          part('hands', beat(['..o.x.o...o.x.oo', '..o.x.o...o.xoxo'], 16)),
          part(
            'snare',
            swell(
              beat(
                ['....x..o....x.oo', '....x..o....xoxo', '....x..o....x.oo', 'o.oox.oox.xxXxXx'],
                16,
                4,
                0.7,
              ),
              [0.7, 0.9, 0.8, 1.05],
              64,
            ),
            1.35,
          ),
          part('shaker', beat(['x.o.x.o.x.o.x.o.'], 16, 4, 0.6), 3),
        ],
      },
      'region0-peak': {
        beats: 64,
        loudness: -18,
        parts: [
          part(
            'trumpets',
            tune.map((n) => ({ ...n, force: 0.76 })),
            1.75,
          ),
          part(
            'horns',
            move(tune, -12).map((n) => ({ ...n, force: 0.8 })),
            1.25,
          ),
          part('violins', swell(answer, [1, 1, 1.05, 1.15], 64), 1.4),
          part('shimmer', pad(chords, [74, 81], 0.5), 1),
          part('trombones', pad(chords, [46, 50, 53], 0.62), 0.85),
          part(
            'tuba',
            chords.map((c) => ({ at: c.at, pitch: 26 + ((c.bass - 2 + 12) % 12), length: 3.8, force: 0.6 })),
            1.4,
          ),
          part('violinsShort', figure(chords, ['2.121.212.121.21'], 62, { force: 0.5 }), 1.1),
          part(
            'timpani',
            chords.flatMap((c) => hit([c.at, c.at + 2.5, c.at + 3], 0.75, 38 + ((c.bass - 2 + 12) % 12))),
            0.6,
          ),
          part('crash', hit([0, 32], 0.85)),
          part('rise', hit([32, 64], 0.6)),
          part(
            'toms',
            beat(['................', '............x.xx', '................', '........x.xxXxXx'], 16),
            0.7,
          ),
        ],
      },
    },
  };
}

/** Any boss. The rising fifth sinks to a half step, over uneven accents of three, three and two. */
function boss(): Theme {
  const chords = harmony(`Dm Dm Eb Dm Dm Bb Eb A Gm Gm Eb Cm Dm Bb Eb A
    Dm Dm Eb Dm Gm Bb A A`);
  const tune = line(`D4 1.5 A4 2.5 | Bb4 1.5 A4 1.5 F4 1 | G4 1.5 Bb4 1.5 G4 1 | F4 1.5 D4 2.5 |
    D4 1.5 A4 2.5 | D5 1.5 Bb4 1.5 F4 1 | G4 1.5 Bb4 1.5 Eb5 1 | C#5 4 |
    D5 1.5 Bb4 1.5 G4 1 | Bb4 1.5 A4 1.5 G4 1 | G4 1.5 Bb4 1.5 Eb5 1 | D5 1.5 C5 1.5 G4 1 |
    A4 1.5 D5 1.5 F5 1 | F5 1.5 D5 1.5 Bb4 1 | Eb5 1.5 D5 1.5 Bb4 1 | C#5 1.5 A4 1.5 E4 1 |
    D4 1.5 A4 2.5 | Bb4 1.5 A4 1.5 F4 1 | G4 1.5 Bb4 1.5 Eb5 1 | D5 4 |
    Bb4 1.5 D5 1.5 G5 1 | F5 1.5 D5 1.5 Bb4 1 | A4 1.5 C#5 1.5 E5 1 | G5 2 E5 1 C#5 1`);
  const n = 24;
  const low = (floor: number) => chords.map((c) => floor + ((c.bass - (floor % 12) + 12) % 12));
  const stabs = (floor: number, force: number) =>
    low(floor).flatMap((p, i) =>
      [0, 1.5, 3].map((a) => ({ at: i * 4 + a, pitch: p, length: 0.5, force: a ? force * 0.85 : force })),
    );
  return {
    tempo: 138,
    key: 2,
    stems: {
      boss: {
        beats: 96,
        loudness: -17,
        parts: [
          part('cellosShort', figure(chords, ['0.0100.0100.10.2'], 38, { force: 0.62 })),
          part('violasShort', figure(chords, ['0.0100.0100.10.2'], 50, { force: 0.5 }), 0.8),
          part('bassesShort', figure(chords, ['b..b..b.b..b..b.'], 33, { force: 0.7 })),
          part('growl', pad(chords, [38, 45], 0.6), 1.3),
          part(
            'pedals',
            low(33).map((p, i) => ({ at: i * 4, pitch: p, length: 3.95, force: 0.6 })),
            1.6,
          ),
          part('organ', swell(pad(chords, [57, 62, 65], 0.5), [0.7, 0.9, 1, 1.1], 96), 1.3),
          part('trombonesShort', stabs(38, 0.7), 0.9),
          part('tubaShort', stabs(26, 0.75), 0.9),
          part(
            'horns',
            move(tune, -12).map((x) => ({ ...x, force: 0.72 })),
            1.45,
          ),
          part('taiko', beat(['X..x..X.X..x..x.', 'X..x..X.X.xx..xx'], n, 4, 0.9), 0.5),
          part('bassDrum', beat(['X.....x.........'], n, 4, 0.85), 0.9),
          part('sticks', beat(['..o..ox...o.x.oo'], n), 1.3),
          part(
            'anvil',
            beat(['............x...', '................', '....x...........', '................'], n, 4, 0.8),
            2,
          ),
          part('gong', hit([0, 64], 0.7)),
        ],
      },
      'boss-fury': {
        beats: 96,
        loudness: -17.5,
        parts: [
          part(
            'trumpets',
            tune.map((x) => ({ ...x, force: 0.8 })),
            2,
          ),
          part('violinsShort', figure(chords, ['0121012101210123'], 62, { force: 0.56, accent: 0.15 }), 1.25),
          part('violins', move(pad(chords, [77, 81], 0.6), 0), 1.2),
          part('shimmer', pad(chords, [69, 74], 0.6), 1.2),
          part('trombones', pad(chords, [46, 50, 53], 0.7), 0.8),
          part('organ', pad(chords, [69, 74, 77], 0.6), 1.2),
          part('snare', beat(['X.oox.ooX.oox.oo', 'X.oox.ooX.oxXxXx'], n, 4, 0.72), 1.15),
          part('toms', beat(['..xx....x.xx....', '..xx....x.xxXxXx'], n, 4, 0.8), 0.6),
          part(
            'timpani',
            low(38).flatMap((p, i) => hit([i * 4, i * 4 + 1.5, i * 4 + 3], 0.8, p)),
            0.65,
          ),
          part('crash', hit([0, 32, 64], 0.9)),
          part('rise', hit([32, 64, 96], 0.6), 0.9),
          part('chimes', hit([0, 32, 64], 0.6, 74), 1.2),
        ],
      },
    },
  };
}

/** Played once when a mission ends, before the camp theme returns. */
function outcome(): Theme {
  const win = harmony('Bb C D D');
  const loss = harmony('Gm Dm/F Eb Dm');
  const fanfare = line('D4 .5 F4 .5 Bb4 1 D5 1 F5 1 | E5 1.5 G5 .5 E5 1 G5 1 | A5 4 | - 2 r 2');
  const fall = line('D5 2 Bb4 2 | A4 3 F4 1 | G4 2 Eb4 2 | D4 4');
  return {
    tempo: 104,
    key: 2,
    stems: {
      victory: {
        beats: 22,
        loudness: -17,
        once: true,
        parts: [
          part(
            'trumpets',
            fanfare.map((n) => ({ ...n, force: 0.78 })),
            2,
          ),
          part(
            'horns',
            move(fanfare, -12).map((n) => ({ ...n, force: 0.8 })),
            1.2,
          ),
          part('trombones', pad(win, [46, 50, 54], 0.7)),
          part('tuba', pad(win, [31], 0.7)),
          part('violins', pad(win, [74, 81], 0.65), 1.4),
          part('violinsShort', within(figure(win, ['0121012101210121'], 62, { force: 0.55 }), 0, 8)),
          part('cellos', pad(win, [45, 50], 0.65)),
          part('basses', pad(win, [33], 0.65)),
          part(
            'harp',
            figure(harmony('D'), ['0123456789......'], 50, { force: 0.6 }).map((n) => ({
              ...n,
              at: 8 + n.at * 0.5,
            })),
            0.5,
          ),
          part('timpani', [
            ...hit([0, 2, 3], 0.7, 46),
            ...hit([4, 6, 7], 0.75, 48),
            ...hit([8], 0.9, 38),
            ...hit([12], 0.6, 38),
          ]),
          part('snare', [...beat(['x.xxx.xxx.xxXxXx'], 2, 4, 0.7), ...hit([8], 0.8)]),
          part('taiko', hit([0, 4, 8, 12], 0.9), 0.6),
          part('crash', hit([8], 0.95)),
          part('rise', hit([8], 0.6)),
          part('glock', later(line('D6 .5 F#6 .5 A6 1 D7 2'), 8), 0.8),
        ],
      },
      defeat: {
        beats: 22,
        loudness: -21,
        once: true,
        parts: [
          part(
            'cellos',
            move(fall, -12).map((n) => ({ ...n, force: 0.6 })),
            1.2,
          ),
          part(
            'hornMuted',
            move(fall, -12).map((n) => ({ ...n, force: 0.5 })),
            0.8,
          ),
          part('violas', pad(loss, [55, 58], 0.45)),
          part('violins', pad(loss, [65, 70], 0.4), 0.8),
          part('basses', pad(loss, [36], 0.5)),
          part('timpani', hit([0, 8, 12], 0.4, 38)),
          part('gong', hit([0], 0.4), 0.7),
          part('chimes', hit([12], 0.4, 74), 0.7),
        ],
      },
    },
  };
}
export const themes = { emberfall, boss, outcome };
