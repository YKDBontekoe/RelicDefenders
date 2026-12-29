import { ElementId } from './ids';
/** Damage element IDs are shared by weapons, gear, abilities and defenses. Index zero is physical. */
export const elements = [
  { name: 'Physical', color: '#f9e6ba' },
  { name: 'Fire', color: '#ff8545' },
  { name: 'Ice', color: '#77dfff' },
  { name: 'Electricity', color: '#b599ff' },
  { name: 'Poison', color: '#9dde63' },
];
/**
 * Unordered element pairs that trigger a combined effect. The stable kind selects its handler.
 */
export const reactions = [
  {
    kind: 'gas' as const,
    name: 'Gas',
    elements: [ElementId.Fire, ElementId.Poison] as number[],
    description: 'Ignite the lingering cloud with fire.',
  },
  {
    kind: 'corrosion' as const,
    name: 'Corrosion',
    elements: [ElementId.Electricity, ElementId.Poison] as number[],
    description: 'Strip armor for six seconds.',
  },
  {
    kind: 'blast' as const,
    name: 'Blast',
    elements: [ElementId.Fire, ElementId.Ice] as number[],
    description: 'Damage enemies around the target.',
  },
  {
    kind: 'magnetic' as const,
    name: 'Magnetic',
    elements: [ElementId.Ice, ElementId.Electricity] as number[],
    description: 'Disrupt shields and stagger.',
  },
  {
    kind: 'plasma' as const,
    name: 'Plasma',
    elements: [ElementId.Fire, ElementId.Electricity] as number[],
    description: 'Chain explosions to nearby targets.',
  },
  {
    kind: 'viral' as const,
    name: 'Viral',
    elements: [ElementId.Ice, ElementId.Poison] as number[],
    description: 'Increase damage received for six seconds.',
  },
];
