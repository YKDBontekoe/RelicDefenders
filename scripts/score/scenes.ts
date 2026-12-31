import { beat, descant, figure, harmony, later, line, move, pad, swell, within } from './notation';
import { cast, hit, part, type Theme } from './theme';

/** Any boss. The rising fifth sinks to a half step, over uneven accents of three, three and two. */
export function boss(): Theme {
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
export function outcome(): Theme {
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

/** Camp and headquarters. The same rising fifth in a major key, on plucked strings by a fire. */
export function hearth(): Theme {
  const chords = harmony(`F C Dm Bb F C Bb C Dm Am Bb F Gm Bb C C F C Dm Bb Gm C F F`);
  const tune = line(`F4 1 C5 2 Bb4 .5 A4 .5 | G4 3 E4 1 | F4 1 A4 1 D5 1.5 C5 .5 | Bb4 3 r 1 |
    A4 1 C5 1 F5 1.5 E5 .5 | E5 1.5 D5 .5 C5 2 | D5 1 C5 .5 Bb4 .5 A4 1 F4 1 | G4 4 |
    D5 1.5 E5 .5 F5 1 A4 1 | C5 2 E5 1 C5 1 | D5 1.5 C5 .5 Bb4 1 D5 1 | C5 3 A4 1 |
    Bb4 1 A4 .5 G4 .5 D5 2 | D5 1 F5 2 D5 1 | E5 2 D5 1 C5 1 | G4 4 |
    F4 1 C5 2 Bb4 .5 A4 .5 | G4 2 C5 1 E5 1 | F5 1.5 E5 .5 D5 1 A4 1 | Bb4 2 D5 2 |
    Bb4 1 D5 1 G4 1 Bb4 1 | C5 1 Bb4 .5 G4 .5 E4 2 | F4 4 | r 4`);
  const beds = pad(chords, [48, 57, 60, 65], 0.42);
  return {
    tempo: 84,
    key: 5,
    stems: {
      hearth: {
        beats: 96,
        loudness: -19,
        parts: [
          cast(
            'pluck',
            'harp',
            figure(
              chords,
              ['0.12.3.21.2.', '0.23.4.32.1.'].map((p) => p + '1.2.'),
              53,
              { force: 0.45, accent: 0.1 },
            ),
          ),
          cast(
            'pluck',
            'cellosPluck',
            chords.flatMap((c) => hit([c.at, c.at + 2.5], 0.45, 36 + ((c.bass + 12) % 12))),
            1.1,
          ),
          cast(
            'bed',
            'violas',
            beds.filter((n) => n.pitch >= 57),
          ),
          cast(
            'bed',
            'cellos',
            beds.filter((n) => n.pitch < 57),
          ),
          cast('bed', 'violins', within(pad(chords, [69, 72], 0.4), 32, 92), 0.8),
          cast(
            'lead',
            'flute',
            within(tune, 0, 32).map((n) => ({ ...n, pitch: n.pitch + 12, force: 0.5 })),
            0.85,
          ),
          cast(
            'lead',
            'fiddle',
            within(tune, 32, 64).map((n) => ({ ...n, force: 0.55 })),
          ),
          cast(
            'lead',
            'horns',
            within(tune, 64, 96).map((n) => ({ ...n, force: 0.5 })),
          ),
          cast('second', 'clarinet', within(descant(chords, tune, 62, 2, 0.45), 32, 64), 0.8),
          cast('second', 'oboe', within(descant(chords, tune, 74, 2, 0.45), 64, 90), 0.75),
          cast('tick', 'tambourine', beat(['....o.......o.o.'], 24, 4, 0.5)),
          cast('tick', 'glock', hit([28, 60, 88], 0.4, 84), 2),
        ],
      },
    },
  };
}
