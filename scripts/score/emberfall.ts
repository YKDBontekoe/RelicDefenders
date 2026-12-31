import { beat, figure, harmony, later, line, move, pad, swell, within, type Note } from './notation';
import { hit, part, type Theme } from './theme';

const twice = (notes: Note[], beats: number) => [...notes, ...later(notes, beats)];

/** Emberfall Keep. Noble horns over a march. Its rising fifth returns in the boss and victory music. */
export function emberfall(): Theme {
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
