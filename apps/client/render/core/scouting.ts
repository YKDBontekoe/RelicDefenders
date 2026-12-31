import { cores } from '../../../../packages/content/frontier/rules';
import type { Territory } from '../../../../packages/content/frontier/estate';

/** The battle map and the fire in the field share a bearing and a distance from the same core. */
export function signalFire(c: Pick<Territory, 'x' | 'z' | 'level'>, bearing: number) {
  const phi = (Math.PI * bearing) / 4;
  const r = cores[c.level - 1].radius + 9;
  return { x: c.x + Math.sin(phi) * r, z: c.z + Math.cos(phi) * r, phi };
}
