import {
  Mat,
  O,
  T,
  TAU,
  PI,
  sin,
  cos,
  sides,
  type M,
  type Recipe,
  type Sculpt,
  type V,
} from '../core/sculpt';
import { arc, brass, cream, ink } from '../actors/weapons';

/** All distances are metres. The pivot of each piece is the centre of the
 * suspended stone. This source doubles as the fallback for the exported GLB. */
function relic(s: Sculpt) {
  s.crystal(O, 0.628, 1.871, 0x33c7dc, Mat.Crystal, 7);
  for (let i = 0; i < 7; i++) {
    const a = (i * TAU) / 7;
    s.group(T(0, 0, 0, a), () => {
      const p: V = [0, 0.029, 0.609];
      s.rod([0, -0.949, 0], p, 0.027, cream, Mat.Light, 0.019, 4);
      s.rod([0, 0.936, 0], p, 0.021, cream, Mat.Light, 0.015, 4);
      s.group(T(...p, 0, 0, PI / 4), () => {
        s.box(O, [0.153, 0.153, 0.064], brass, Mat.Brass, 0.022);
        s.box([0, 0, 0.033], [0.109, 0.109, 0.04], ink, Mat.Metal, 0.011);
        s.box([0, 0, 0.058], [0.071, 0.071, 0.02], arc, Mat.Light, 0.008);
      });
    });
  }
  for (const d of sides) s.crystal([0, d * 0.905, 0], 0.081, 0.254, brass, Mat.Brass, 7);
}
function aureole(s: Sculpt) {
  s.hoop(O, 0.897, 0.038, brass, Mat.Brass, 36, 6);
  s.hoop(O, 0.801, 0.018, arc, Mat.Light, 36, 5);
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    s.group(T(0, 0, 0, a), () => {
      s.box([0, 0, 0.86], [0.126, 0.083, 0.167], brass, Mat.Brass, 0.015);
      s.crystal([0, 0, 0.954], 0.069, 0.218, arc, Mat.Crystal);
      for (const d of sides) s.box([0, 0.046 * d, 0.856], [0.069, 0.019, 0.082], ink, Mat.Metal, 0.005);
    });
  }
}
function orbit(s: Sculpt) {
  s.hoop(O, 0.913, 0.018, brass, Mat.Brass, 47, 5);
  for (let i = 0; i < 11; i++) {
    const a = (TAU * i) / 11;
    s.ring(O, 0.934, 0.051, arc, Mat.Light, 5, a, a + 0.312);
    s.group(T(0, 0, 0, a - 0.061), () => {
      s.crystal([0, 0, 0.952], 0.048, 0.178, brass, Mat.Brass);
      s.crystal([0, 0, 1.013], 0.023, 0.069, arc, Mat.Light);
    });
  }
}
function veil(s: Sculpt) {
  for (let i = 0; i < 7; i++) {
    s.patch(
      12,
      2,
      (u, v) => {
        const a = (TAU * (i + 0.359 * u + 0.009 * v)) / 7;
        const h = mixHeight(u);
        const r = 0.673 - 0.158 * h * h;
        return [sin(a) * r, h + 0.051 * v, cos(a) * r];
      },
      arc,
      Mat.Mark,
    );
  }
  function mixHeight(u: number) {
    return (u - 0.5) * 0.993;
  }
}
export const relicDuration = 36;
export const relicParts: {
  name: string;
  build: Recipe;
  turns: number;
  pitch: number;
  scale: number;
  opacity: number;
}[] = [
  { name: 'Lens', build: relic, turns: 3, pitch: 0, scale: 1, opacity: 1 },
  { name: 'Inner', build: aureole, turns: -5, pitch: 0.721, scale: 1, opacity: 1 },
  { name: 'Outer', build: orbit, turns: 4, pitch: -1.092, scale: 1.162, opacity: 1 },
  { name: 'Wakes', build: veil, turns: -2, pitch: 0, scale: 1, opacity: 0.304 },
];
export function lift(t: number) {
  return 0.085 * sin((t * TAU * 10) / relicDuration);
}
export function rotation(index: number, t: number): [number, number, number, number] {
  const p = relicParts[index];
  const yaw = (PI * p.turns * t) / relicDuration,
    x = p.pitch * 0.5;
  return [cos(yaw) * sin(x), sin(yaw) * cos(x), -sin(yaw) * sin(x), cos(yaw) * cos(x)];
}
export function generatedPose(index: number, t: number): M {
  const p = relicParts[index];
  return T(0, lift(t), 0, (TAU * p.turns * t) / relicDuration, p.pitch, 0, p.scale);
}
export interface FileRecord {
  file: string;
  bytes: number;
  sha256: string;
}
export interface ModelCatalog {
  version: 1;
  heartstone: FileRecord;
  surface: FileRecord;
  colors: FileRecord;
  tiles: number;
  swatches: number;
  clip: { name: string; duration: number; framesPerSecond: number };
  geometry: { parts: number; triangles: number; vertices: number };
}
