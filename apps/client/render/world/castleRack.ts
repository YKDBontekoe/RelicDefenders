import { WeaponId } from '../../../../packages/content/ids';
import { type M, type Sculpt, type V, Mat, multiply, PI, sides, T } from '../core/sculpt';

// Each existing weapon is modelled around the dominant hand. The mounting
// pin ends at that grip, with room either side of the panel for the limbs.
const grip: V = [0, 1.18, 0.212];
const scale: Partial<Record<number, number>> = {
  [WeaponId.SniperRifle]: 0.75,
  [WeaponId.Staff]: 0.7,
  [WeaponId.Greatsword]: 0.7,
  [WeaponId.Scythe]: 0.54,
  [WeaponId.Bow]: 0.85,
};

/** Present barrels upright and long hafts in profile, in the stand's frame. */
export function rackPose(root: M, weapon: number) {
  const gun = weapon < WeaponId.Bow || weapon === WeaponId.GrenadeLauncher;
  const upright = gun || weapon === WeaponId.Crossbow;
  const profile = gun || weapon === WeaponId.Bow || weapon === WeaponId.Hammer || weapon === WeaponId.Scythe;
  return multiply(root, T(...grip, profile ? PI / 2 : 0, upright ? -PI / 2 : 0, 0, scale[weapon] ?? 0.91));
}

export function equipmentStand(s: Sculpt, dye: number) {
  const timber = 0x87512c,
    brass = 0xecc775;
  const [, y] = grip;
  s.box([0, 0.1, 0], [1.75, 0.2, 1.07], timber, Mat.DeckX, 0.05);
  s.box([0, 0.22, 0], [1.59, 0.084, 0.92], brass, Mat.Brass, 0.018);
  for (const x of sides) {
    s.box([x * 0.66, 1.21, -0.19], [0.11, 2, 0.17], timber, Mat.Wood, 0.028);
    s.crystal([x * 0.66, 2.25, -0.19], 0.105, 0.292, brass, Mat.Brass);
    s.rod([x * 0.66, y - 0.21, -0.19], [x * 0.062, y, -0.164], 0.039, brass, Mat.Brass);
  }
  s.box([0, y, -0.265], [1.27, 1.78, 0.054], dye, Mat.Cloth);
  s.rod([0, y, -0.249], [0, y, -0.137], 0.145, timber, Mat.Wood, 0.145, 8);
  s.rod([0, y, -0.146], [0, y, -0.116], 0.108, brass, Mat.Brass, 0.108, 8);
  s.rod([0, y, -0.124], grip, 0.042, brass, Mat.Brass, 0.027, 8);
}
