import { WeaponId } from '../../../../packages/content/ids';
import { SlotId } from '../../../../packages/progression/catalog';
import { type Sculpt, Mat, O, PI, T, sides } from '../core/sculpt';
import { arc, brass, edge, ink, iron, shield, steel, weaponModel } from './weapons';

const hide = 0x643a39,
  silk = 0x9a3052;

function helm(s: Sculpt) {
  s.lathe(
    O,
    [
      [-0.13, 0.21, 0.205],
      [0.055, 0.25, 0.23],
      [0.175, 0.19, 0.177],
      [0.227, 0.092, 0.102],
    ],
    steel,
    Mat.Metal,
    12,
  );
  s.lathe(
    O,
    [
      [-0.112, 0.225, 0.21],
      [-0.046, 0.248, 0.232],
    ],
    ink,
    Mat.Metal,
    12,
  );
  s.lathe(
    O,
    [
      [0.005, 0.254, 0.239],
      [0.035, 0.25, 0.237],
    ],
    brass,
    Mat.Brass,
    12,
  );
  s.box([0, -0.076, 0.233], [0.038, 0.212, 0.04], brass, Mat.Brass, 0.01);
  s.oval([0, 0.239, -0.02], [0.038, 0.099, 0.206], silk, Mat.Cloth, 8, 4);
  for (const d of sides) {
    s.rod([d * 0.179, 0.01, 0.111], [d * 0.167, -0.238, 0.111], 0.099, iron, Mat.Metal, 0.067, 6);
    s.rod([d * 0.214, 0.016, 0], [d * 0.318, 0.21, -0.064], 0.073, brass, Mat.Brass, 0.008, 6);
    s.box([d * 0.079, -0.04, 0.214], [0.077, 0.018, 0.021], arc, Mat.Light);
  }
}

function chestplate(s: Sculpt) {
  s.lathe(
    O,
    [
      [-0.256, 0.259, 0.161],
      [-0.152, 0.202, 0.139],
      [0.111, 0.298, 0.205],
      [0.223, 0.238, 0.166],
      [0.231, 0.117, 0.127],
    ],
    iron,
    Mat.Metal,
    10,
  );
  s.cylinder([0, 0.228, 0], 0.13, 0.061, brass, Mat.Brass, 10, 0.149);
  for (const d of sides) {
    s.oval([0.287 * d, 0.166, 0], [0.132, 0.109, 0.189], steel, Mat.Metal, 8, 4);
    s.rod([d * 0.235, 0.18, 0.103], [0, -0.089, 0.196], 0.033, brass, Mat.Brass, 0.016);
    for (let i = 0; i < 3; i++)
      s.rod(
        [0.199 * d, -0.05 - 0.073 * i, 0.063],
        [0, -0.118 - 0.073 * i, 0.157],
        0.043,
        steel,
        Mat.Metal,
        0.026,
      );
  }
  s.crystal([0, 0.06, 0.212], 0.058, 0.159, arc, Mat.Crystal);
}

function pair(s: Sculpt, slot: number) {
  if (slot === SlotId.Legs) s.cylinder([0, 0.226, 0], 0.214, 0.14, hide, Mat.Leather, 10, 0.2);
  for (const d of sides)
    s.group(T(d * 0.141, 0, 0, d * 0.28, 0, d * 0.083), () => {
      if (slot === SlotId.Gloves) {
        s.box([0, 0.016, 0], [0.191, 0.213, 0.137], iron, Mat.Metal, 0.035);
        s.box([0, 0.15, 0], [0.22, 0.075, 0.169], brass, Mat.Brass, 0.025);
        for (let i = 0; i < 4; i++)
          s.box(
            [0.046 * i - 0.069, -0.143, 0.012],
            [0.041, 0.146 - (i === 3 ? 0.036 : 0), 0.087],
            steel,
            Mat.Metal,
            0.008,
          );
        s.rod([-0.08 * d, 0.032, 0], [-0.141 * d, -0.107, 0.046], 0.045, steel, Mat.Metal, 0.03);
        s.crystal([0, 0.03, 0.072], 0.042, 0.105, arc, Mat.Crystal);
        return;
      }
      const legs = slot === SlotId.Legs;
      s.cylinder(O, 0.091, 0.453, legs ? iron : hide, legs ? Mat.Cloth : Mat.Leather, 9, 0.129);
      s.cylinder([0, 0.202, 0], 0.131, 0.056, brass, Mat.Brass, 9, 0.144);
      s.cylinder([0, -0.153, 0], 0.108, 0.039, brass, Mat.Brass);
      if (legs) s.oval([0, -0.022, 0.113], [0.095, 0.137, 0.057], steel, Mat.Metal, 7, 4);
      else {
        s.box([0, -0.228, 0.069], [0.217, 0.129, 0.345], ink, Mat.Leather, 0.043);
        s.box([0, -0.21, 0.183], [0.221, 0.121, 0.149], steel, Mat.Metal, 0.039);
      }
    });
}

function jewel(s: Sculpt, slot: number) {
  if (slot === SlotId.Belt) {
    s.cylinder(O, 0.25, 0.136, hide, Mat.Leather, 14);
    for (const d of sides) s.hoop([0, d * 0.06, 0], 0.25, 0.012, brass, Mat.Brass, 14, 4);
    s.box([0, 0, 0.252], [0.165, 0.175, 0.057], brass, Mat.Brass, 0.021);
    s.crystal([0, 0, 0.292], 0.047, 0.138, arc, Mat.Crystal);
  } else if (slot === SlotId.Cape) {
    s.lathe(
      O,
      [
        [-0.312, 0.269, 0.079, 0, -0.094],
        [0.157, 0.195, 0.058],
        [0.234, 0.137, 0.073],
      ],
      silk,
      Mat.Cloth,
    );
    for (const d of sides)
      s.rod([0.119 * d, 0.231, 0.044], [0.21 * d, -0.301, -0.051], 0.011, brass, Mat.Brass);
    s.crystal([0, 0.179, 0.077], 0.048, 0.116, edge, Mat.Crystal);
  } else if (slot >= SlotId.RelicI) {
    s.group(T(0, 0, 0, 0, PI / 2), () => s.hoop(O, 0.211, 0.024, brass, Mat.Brass, 8, 4));
    s.hoop(O, 0.189, 0.016, steel, Mat.Metal, 10, 4);
    s.crystal(O, 0.113, 0.51, arc, Mat.Crystal);
    for (const d of sides) s.crystal([0.211 * d, 0, 0], 0.043, 0.133, edge, Mat.Crystal);
  } else {
    const chain = slot === SlotId.Necklace;
    s.group(T(0, chain ? 0.091 : 0, 0, 0, 1.197, 0, 1, 1, chain ? 1.29 : 1), () =>
      s.hoop(O, 0.159, chain ? 0.015 : 0.039, brass, Mat.Brass, 16, 5),
    );
    s.cylinder([0, chain ? -0.121 : 0.152, 0.078], 0.091, 0.052, edge, Mat.Brass, 7);
    s.crystal([0, chain ? -0.183 : 0.192, 0.078], 0.08, chain ? 0.22 : 0.14, arc, Mat.Crystal);
  }
}

function weapon(s: Sculpt, id: number) {
  const horizontal = id < WeaponId.Bow || id === WeaponId.Crossbow || id === WeaponId.GrenadeLauncher;
  if (horizontal) {
    s.group(T(-0.143, -0.126, 0, 1.28, -0.48, 0, 0.64), () => weaponModel(s, id));
    return;
  }
  const short = id === WeaponId.Wand || id === WeaponId.DualDaggers;
  const scale = short ? 0.73 : 0.45;
  const paired = id === WeaponId.DualDaggers || id === WeaponId.SwordAndShield;
  const offset = short ? -0.141 : -0.166;
  // The held bow lies in the YZ plane. Face its limbs and string toward
  // the viewer even when reduced motion disables the display turn.
  if (id === WeaponId.Bow) {
    s.group(T(0.055, 0, 0, 1.36, -0.36, 0, scale), () => weaponModel(s, id));
    return;
  }
  s.group(T(paired ? 0.11 : -0.081, offset, 0, 0, 0.09, -0.42, scale), () => weaponModel(s, id));
  if (id === WeaponId.SwordAndShield) s.group(T(-0.105, 0, 0.147), () => shield(s, iron, brass, arc, 0.61));
  if (id === WeaponId.DualDaggers)
    s.group(T(-0.11, offset, 0.02, 0, 0.09, 0.42, scale), () => weaponModel(s, id));
}

/** A centered, single-piece display mesh. Held weapons retain their actual
 * silhouettes, including their companion shield or second dagger. */
export function equipment(s: Sculpt, slot: number, id = -1) {
  if (slot <= SlotId.OffHand && id >= 0) weapon(s, id);
  else if (slot === SlotId.Helm) helm(s);
  else if (slot === SlotId.Chest) chestplate(s);
  else if (slot >= SlotId.Legs && slot <= SlotId.Boots) pair(s, slot);
  else jewel(s, slot);
}
