/** Damage element IDs are shared by weapons, gear, abilities and defenses. Index zero is physical. */
export const elements = [
  { name: 'Physical', color: '#f9e6ba' },
  { name: 'Fire', color: '#ff8545' },
  { name: 'Ice', color: '#77dfff' },
  { name: 'Electricity', color: '#b599ff' },
  { name: 'Poison', color: '#9dde63' },
];
/**
 * Unordered element pairs that trigger a combined effect. The simulation dispatches by the matching
 * row index.
 */
export const reactions = [
  { name: 'Gas', elements: [1, 4], description: 'Ignite the lingering cloud with fire.' },
  { name: 'Corrosion', elements: [3, 4], description: 'Strip armor for six seconds.' },
  { name: 'Blast', elements: [1, 2], description: 'Damage enemies around the target.' },
  { name: 'Magnetic', elements: [2, 3], description: 'Disrupt shields and stagger.' },
  { name: 'Plasma', elements: [1, 3], description: 'Chain explosions to nearby targets.' },
  { name: 'Viral', elements: [2, 4], description: 'Increase damage received for six seconds.' },
];
