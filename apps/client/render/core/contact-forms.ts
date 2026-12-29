import { WeaponId } from '../../../../packages/content/ids';
import type { Form } from './combat-budget';
import { type Recipe, type Sculpt, type V, Mat, PI, TAU, sin, cos, sides } from './sculpt';

// The ridge and outer edge face back along the incoming shot. Joining the
// facets into one mesh keeps the whole contact readable in a single instance.
function bevel(s: Sculpt, x: number, y: number, u: number, v: number, width: number, color: number) {
  const dx = u - x,
    dy = v - y;
  const w = width / Math.hypot(dx, dy);
  const a: V = [x, y, -0.04],
    b: V = [u, v, -0.24];
  const h = x + dx * 0.42,
    k = y + dy * 0.42;
  const ridge: V = [h, k, -0.42];
  for (const sign of sides) {
    const edge: V = [h - dy * w * sign, k + dx * w * sign, -0.13];
    const lit = sign > 0 ? 0xfff9dd : color;
    s.tri(a, edge, ridge, color, Mat.Crystal, undefined, lit);
    s.tri(edge, b, ridge, lit, Mat.Mark, undefined, 0xffffff);
    s.tri(b, edge, a, color, Mat.Crystal);
  }
}

const rifle: Recipe = (s) => {
  bevel(s, -0.74, -0.63, 0.43, 0.98, 0.12, 0xff963a);
  bevel(s, -0.18, -0.67, 0.76, 0.53, 0.085, 0xffbe4c);
};
const scatter: Recipe = (s) => {
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.62,
      x = sin(a),
      y = cos(a);
    bevel(s, x * 0.12, y * 0.12 - 0.15, x * 1.21, y * (i % 2 ? 0.78 : 1) - 0.15, 0.127, 0xff8536);
  }
};
const rotary: Recipe = (s) => {
  for (let i = 0; i < 3; i++) {
    const a = (i * TAU) / 3;
    bevel(s, 0.26 * sin(a - 0.95), 0.26 * cos(a - 0.95), sin(a), cos(a), 0.21, 0xff591e);
  }
};
const fletching: Recipe = (s) => {
  for (const sign of sides) {
    bevel(s, 0, -0.44, sign * 0.91, 0.72, 0.156, 0x71d858);
    bevel(s, 0, -0.51, sign * 0.77, 0.08, 0.102, 0xffc33a);
  }
  bevel(s, 0, -0.82, 0, 0.68, 0.069, 0xffd770);
};
const bolt: Recipe = (s) => {
  bevel(s, 0, -0.96, 0, 1.14, 0.159, 0x67cbe1);
  for (const sign of sides) {
    bevel(s, 0, 0.87, sign * 0.57, -0.16, 0.145, 0xe29b49);
    bevel(s, 0, 0.18, sign * 0.42, -0.49, 0.088, 0xfcac46);
  }
};
const cleave: Recipe = (s) => {
  bevel(s, -1, -0.82, 0.94, 0.93, 0.159, 0xff7034);
  bevel(s, -0.7, 0.34, 0.47, -0.27, 0.071, 0xffc785);
};
const hammer: Recipe = (s) => {
  bevel(s, -0.93, -0.33, 0.93, -0.33, 0.177, 0xff8a30);
  for (const sign of sides) bevel(s, 0.17 * sign, -0.23, 0.69 * sign, 0.38, 0.195, 0xffbe4f);
  bevel(s, 0, -0.15, 0, 1.07, 0.23, 0xff9d36);
};
const guard: Recipe = (s) => {
  for (const sign of sides) {
    bevel(s, 0, -0.72, 0.72 * sign, -0.05, 0.14, 0xffad33);
    bevel(s, 0.72 * sign, -0.05, 0.72 * sign, 0.71, 0.095, 0xffde65);
  }
  bevel(s, 0, -0.34, 0, 0.96, 0.118, 0x6bbfff);
};

interface Mark {
  mesh: Form;
  size: number;
  spin: number;
}

export function registerContacts(
  form: (name: string, draw: Recipe, fill: number, layer: Form['layer']) => Form,
) {
  const marks: Partial<Record<number, Mark>> = {};
  function add(id: number, name: string, draw: Recipe, fill: number, size: number, spin = 0) {
    marks[id] = { mesh: form('contact-' + name, draw, fill, 'translucent'), size, spin };
  }
  add(WeaponId.AssaultRifle, 'rifle', rifle, 0.18, 0.55, -0.26);
  add(WeaponId.Shotgun, 'scatter', scatter, 0.28, 0.67);
  add(WeaponId.Minigun, 'rotary', rotary, 0.27, 0.54, PI);
  add(WeaponId.Bow, 'fletching', fletching, 0.27, 0.71);
  add(WeaponId.Crossbow, 'bolt', bolt, 0.3, 0.62);
  add(WeaponId.Greatsword, 'cleave', cleave, 0.18, 0.75, 0.49);
  add(WeaponId.Hammer, 'hammer', hammer, 0.41, 0.62);
  add(WeaponId.SwordAndShield, 'guard', guard, 0.28, 0.58);
  return marks;
}
