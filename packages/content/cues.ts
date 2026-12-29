/** Ordinary enemy windups. The key selects the impact, even on a boss's basic attack. */
export const strikeNames = {
  hit: 'Hit',
  breach: 'Breach',
  slam: 'Slam',
  ambush: 'Ambush',
  disable: 'Disable',
  heal: 'Heal',
  raise: 'Raise',
  gate: 'Gate',
  mortar: 'Mortar',
  frost: 'Frost',
  burst: 'Burst',
  volley: 'Volley',
  drain: 'Drain',
  thunder: 'Thunder',
};

/** Windup labels for special boss attacks. Keep each key stable when editing the text. */
export const bossCueNames = {
  shieldCharge: 'Shield charge',
  thornBurst: 'Thorn burst',
  wheelSpin: 'Wheel spin',
  crystalBeam: 'Crystal beam',
  whiteout: 'Whiteout',
  moltenFissure: 'Molten fissure',
  skyDive: 'Sky dive',
  alignment: 'Alignment',
  chainPull: 'Chain pull',
  riftCollapse: 'Rift collapse',
};

/** Vulnerability messages. A counter returns its key only when the interruption succeeded. */
export const exposureNames = {
  guardBroken: 'Guard broken',
  vulnerable: 'Vulnerable',
  wheelJammed: 'Wheel jammed',
  beamReflected: 'Beam reflected',
  shellCooled: 'Shell cooled',
  harpooned: 'Harpooned',
  alignmentBroken: 'Alignment broken',
  portalsSynchronized: 'Portals synchronized',
};

/** Destructible objects use a stable interaction cue in addition to the visual shape. */
export const hazardCues = {
  roots: { kind: 'anchor', cueKind: 'burnRoots', text: 'Burn roots' },
  portal: { kind: 'portal', cueKind: 'portal', text: 'Close gate' },
  tether: { kind: 'tether', cueKind: 'breakTether', text: 'Break tether' },
  anchor: { kind: 'anchor', cueKind: 'breakAnchor', text: 'Break anchor' },
} as const;

/** Player status labels. Prediction reads the corresponding keys from Player.buffKinds. */
export const buffNames = {
  protected: 'Protected',
  chilled: 'Chilled',
  overclock: 'Overclock',
  fortified: 'Fortified',
  absorb: 'Absorb',
  inspire: 'Inspire',
};
