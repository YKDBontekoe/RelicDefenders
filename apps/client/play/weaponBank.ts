import { contactTimbres } from './contactTimbres';
import { Transient } from './transient';
import { weaponTimbres } from './weaponTimbres';

const recipes = { ...weaponTimbres, ...contactTimbres };
export type SampleName = keyof typeof recipes;
export const samples = Object.keys(recipes) as SampleName[];
export interface Wave {
  name: SampleName;
  variant: number;
  data: Float32Array<ArrayBuffer>;
}
export const variations = 2;
export function renderSample(name: SampleName, variant: number): Wave {
  const seed = name.split('').reduce((n, c) => Math.imul(n, 33) ^ c.charCodeAt(0), 68209 + variant);
  const s = new Transient(seed);
  recipes[name](s);
  return { name, variant, data: s.finish() };
}
