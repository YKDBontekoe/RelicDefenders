import { ElementId } from './ids';
/** Companion species in saved order. Ability cooldowns are seconds before pet bonuses. */
export const pets = [
  { name: 'Baby Dragon', ability: 'Fire breath', cooldown: 14, element: ElementId.Fire },
  { name: 'Mechanical Owl', ability: 'Mark targets', cooldown: 12, element: ElementId.Physical },
  { name: 'Spirit Fox', ability: 'Restore mana', cooldown: 24, element: ElementId.Physical },
  { name: 'Stone Golem', ability: 'Taunt', cooldown: 16, element: ElementId.Physical },
  { name: 'Phoenix', ability: 'Revive', cooldown: 70, element: ElementId.Fire },
  { name: 'Slime', ability: 'Absorb projectiles', cooldown: 18, element: ElementId.Physical },
  { name: 'Thunder Wolf', ability: 'Chain lightning', cooldown: 15, element: ElementId.Electricity },
  { name: 'Mimic', ability: 'Find materials', cooldown: 30, element: ElementId.Physical },
  { name: 'Moss Stag', ability: 'Heal allies', cooldown: 18, element: ElementId.Physical },
  { name: 'Clockwork Beetle', ability: 'Repair', cooldown: 15, element: ElementId.Physical },
  { name: 'Glass Moth', ability: 'Reveal hidden foes', cooldown: 12, element: ElementId.Physical },
  { name: 'Tide Otter', ability: 'Soak a lane', cooldown: 12, element: ElementId.Physical },
  { name: 'Ember Lynx', ability: 'Ignite gas', cooldown: 13, element: ElementId.Fire },
  { name: 'Frost Finch', ability: 'Chill', cooldown: 12, element: ElementId.Ice },
  { name: 'Rift Ray', ability: 'Pull enemies', cooldown: 17, element: ElementId.Electricity },
];
