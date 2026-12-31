/** Tempo, quarter notes in a bar and bars of every theme in scripts/score. The audio test compares them. */
const clocks = {
  hearth: [84, 4, 24],
  boss: [138, 4, 24],
  victory: [104, 4, 5.5],
  defeat: [104, 4, 5.5],
  region0: [98, 4, 16],
  region1: [108, 3, 24],
  region2: [116, 4, 16],
  region3: [92, 4, 16],
  region4: [90, 4, 16],
  region5: [112, 4, 16],
  region6: [126, 3, 24],
  region7: [108, 4, 16],
  region8: [96, 4, 16],
  region9: [128, 4, 16],
} as const;
export type Piece =
  | 'hearth'
  | 'boss'
  | 'boss-fury'
  | 'victory'
  | 'defeat'
  | `region${number}`
  | `region${number}-battle`
  | `region${number}-peak`;
const clock = (piece: Piece) => clocks[piece.split('-')[0] as keyof typeof clocks];
/** Seconds in one bar. */
export function bar(piece: Piece) {
  const [tempo, beats] = clock(piece);
  return (60 / tempo) * beats;
}
/** Seconds in one loop. The calm layer of a region plays its harmony twice. */
export function seconds(piece: Piece) {
  const passes = piece.startsWith('region') && !piece.includes('-') ? 2 : 1;
  return bar(piece) * clock(piece)[2] * passes;
}
