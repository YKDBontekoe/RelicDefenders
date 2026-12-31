import type { SeatName } from './seats';
import type { Note } from './notation';

/** What a part does in the music. Rendering brings each part to the loudness of its role. */
export type Role = 'lead' | 'second' | 'figure' | 'pluck' | 'bass' | 'bed' | 'boom' | 'kit' | 'tick';
/** Decibels of the loudest passages. The stem as a whole is leveled afterwards. */
export const loudness: Record<Role, number> = {
  lead: -23,
  second: -27,
  figure: -25,
  pluck: -28,
  bass: -27,
  bed: -30,
  boom: -23.5,
  kit: -28.5,
  tick: -36,
};
export interface Part {
  seat: SeatName;
  notes: Note[];
  /** Balance against the role, or against the seat's natural level when there is no role. */
  level?: number;
  role?: Role;
}
export interface Stem {
  /** Loop length in quarter notes. The stems of a theme share a tempo and divide into the longest. */
  beats: number;
  loudness: number;
  parts: Part[];
  once?: boolean;
}
export interface Theme {
  tempo: number;
  /** Home note as a pitch class, for tuning the drums. */
  key: number;
  stems: Record<string, Stem>;
}
export const part = (seat: SeatName, notes: Note[], level = 1): Part => ({ seat, notes, level });
export const cast = (role: Role, seat: SeatName, notes: Note[], level = 1): Part => ({
  seat,
  notes,
  level,
  role,
});
export const hit = (at: number[], force = 0.8, pitch = 60): Note[] =>
  at.map((a) => ({ at: a, pitch, length: 2, force }));
