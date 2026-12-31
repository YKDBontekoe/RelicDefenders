/** A resident’s optional dialogue exchange. Reading a reply grants no service access. */
export interface Topic {
  question: string;
  reply: string;
}
/**
 * A resident’s presentation, two conversation choices and service label. The facility index
 * determines which interaction the server permits.
 */
export interface Npc {
  name: string;
  role: string;
  classId: number;
  color: string;
  greeting: string;
  greetings?: readonly string[];
  action: string;
  topics: [Topic, Topic];
}

/** Short opening lines sampled once on entering Vesper’s conversation. */
const merchantLines = [
  'Fortune favours the foolish.',
  'Every blessing comes at a price.',
  'Even I don’t know what lies within.',
  'Feeling lucky, adventurer?',
  'No refunds. No exceptions.',
  'The last owner didn’t need it anymore.',
  'Power is rarely free.',
  'Some treasures are better left buried.',
];

/** Keep these in facility order. The server selects a steward by proximity.
 * The client may present either conversation topic without a round trip. */
export const npcs: Npc[] = [
  {
    name: 'Captain Aveline',
    role: 'Captain',
    classId: 0,
    color: '#294986',
    greeting: 'You’re early. Good. We have time to put a crew together.',
    action: 'Form a party',
    topics: [
      {
        question: 'Why the silver braids?',
        reply: 'One for each gate I’ve held. The short one? Emberfall. A wyvern took the rest.',
      },
      {
        question: 'How do we split the work?',
        reply: 'Give each gate a name in chat.',
      },
    ],
  },
  {
    name: 'Brann Copperhand',
    role: 'Blacksmith',
    classId: 5,
    color: '#9a4728',
    greeting: 'Mind the sparks. Lay your gear on the bench and tell me what you want to keep.',
    action: 'Work the forge',
    topics: [
      {
        question: 'Copperhand?',
        reply: 'Aye. I caught a falling ladle at the foundry. Fine save. Fool thing to do with my good hand.',
      },
      {
        question: 'I like this roll. Can I keep it?',
        reply:
          'Bring a higher-level piece for the same slot. Infusion keeps your rolls and takes its level. Check the donor twice. That one goes in the fire.',
      },
    ],
  },
  {
    name: 'Ilyra Vale',
    role: 'Librarian',
    classId: 1,
    color: '#673481',
    greeting: 'Ah. A visitor with a pulse. My books have been arguing about your next skill.',
    action: 'Study skills',
    topics: [
      {
        question: 'Does the book ever land?',
        reply:
          'Only when it finds a mistake. I once lost a whole afternoon to a misplaced comma in a levitation spell.',
      },
      {
        question: 'Can a mage build turrets?',
        reply:
          'Certainly. Learn the turret’s Blueprint in its defense tree, then equip it in a defense slot. Leave room in your build for the upgrades you want.',
      },
    ],
  },
  {
    name: 'Nox',
    role: 'Runesmith',
    classId: 1,
    color: '#564094',
    greeting: 'Three sparks in orbit. One empty socket. Let us try a combination.',
    action: 'Work with runes',
    topics: [
      {
        question: 'Where did you learn to speak?',
        reply:
          'In a cracked rune. It held the last word of every spell ever cast through it. My first sentence was quite loud.',
      },
      {
        question: 'Can two heroes combine elements?',
        reply:
          'Strike a shield with ice. Before the chill fades, have an ally hit it with electricity. The magnetic reaction drops its guard. Watch for the opening.',
      },
    ],
  },
  {
    name: 'Kael',
    role: 'Swordmaster',
    classId: 0,
    color: '#9c3538',
    greeting: 'Feet apart. Chin up. Pick your opponent.',
    action: 'Train against a foe',
    topics: [
      {
        question: 'Who scratched that sword?',
        reply: 'Me. First lesson with a steel blade. Turns out a tiger’s grip is rather sharp.',
      },
      {
        question: 'When should I parry?',
        reply:
          'Face the attacker with sword and shield. Start your block just before the blow lands. A clean parry can stop a brute in mid-swing.',
      },
    ],
  },
  {
    name: 'Pippa Moss',
    role: 'Beast keeper',
    classId: 3,
    color: '#267956',
    greeting: 'Soft voices, please. This egg just sneezed.',
    action: 'Visit companions',
    topics: [
      {
        question: 'What’s in the egg?',
        reply:
          'Something that snores and likes cinnamon. I’ve narrowed it down to a dragon or a very ambitious owl.',
      },
      {
        question: 'Which pet helps a wounded team?',
        reply:
          'A Moss Stag heals the group. For a rescue, keep a Phoenix ready. Its command works even when you’re down.',
      },
    ],
  },
  {
    name: 'Orin Bell',
    role: 'Archivist',
    classId: 5,
    color: '#813331',
    greeting: 'Come closer. The small names on these trophies matter as much as the big ones.',
    action: 'View challenges',
    topics: [
      {
        question: 'Whose cup is that?',
        reply:
          'The cook’s. During the first siege he rang it with a spoon to warn us of a breach. I still have the spoon.',
      },
      {
        question: 'How do I earn a boss trophy?',
        reply:
          'Defeat the boss. Then find its trophy among the fortress decorations. My advice? Leave enough space for the horns.',
      },
    ],
  },
  {
    name: 'Sera Flint',
    role: 'Armorer',
    classId: 0,
    color: '#436380',
    greeting: 'Turn around. That shoulder strap is one hit away from a very bad afternoon.',
    action: 'Inspect equipment',
    topics: [
      {
        question: 'Where did you get that scar?',
        reply:
          'A buckle under tension. I’ve stared down a charging Marshal, and it’s still the buckles I watch.',
      },
      {
        question: 'Which relic powers my defense?',
        reply:
          'Match the slot numbers. The first defense relic powers the first equipped defense. Check them again whenever you rearrange your loadout.',
      },
    ],
  },
  {
    name: 'Vaelor',
    role: 'Portal keeper',
    classId: 1,
    color: '#2188a5',
    greeting: 'The far side is clear for a moment. Where shall I send you?',
    action: 'Choose a destination',
    topics: [
      {
        question: 'What does the astrolabe measure?',
        reply: 'The distance between doors. Last night the Rift moved three of them while I was making tea.',
      },
      {
        question: 'How do I hunt a particular boss?',
        reply:
          'Choose a boss hunt on the world map. Check the region’s loot before you travel. The local boss arrives on the third wave.',
      },
    ],
  },
  {
    name: 'Mira Goldleaf',
    role: 'Merchant',
    classId: 2,
    color: '#ad3562',
    greeting: 'First look is free. So is the second, if you’re comparing prices.',
    action: 'Browse the market',
    topics: [
      {
        question: 'Why keep tossing that coin?',
        reply:
          'It’s the first gold I ever earned. My mother said to keep it moving. I suspect she meant invest it.',
      },
      {
        question: 'Can I sell anything I find?',
        reply:
          'Check the binding. Mythic and Ascendant pieces bind when worn. Divine and unique boss finds stay between eligible party members in direct trades.',
      },
    ],
  },
  {
    name: 'Ledger',
    role: 'Vault keeper',
    classId: 0,
    color: '#236659',
    greeting: 'Welcome back. Your belongings are accounted for. Your pockets appear to need assistance.',
    action: 'Open the vault',
    topics: [
      {
        question: 'Why so many keys?',
        reply: 'Eleven open vaults. The twelfth winds my heart. I keep it on a separate ring.',
      },
      {
        question: 'Can another hero use my stash?',
        reply:
          'Heroes in this realm share the vault. Mark prized equipment as a favorite before sorting the rest for salvage.',
      },
    ],
  },
  {
    name: 'Tamsin Bolt',
    role: 'Machinist',
    classId: 2,
    color: '#367a86',
    greeting: 'Grab those goggles. I’ve just tightened the last spring. Probably.',
    action: 'Test defenses',
    topics: [
      {
        question: 'Why did the last spring break?',
        reply:
          'It worked beautifully. Launched the whole ballista clear over the rampart. Next time I’ll bolt the feet down.',
      },
      {
        question: 'How should I aim a ballista?',
        reply:
          'Look down the length of a lane. Pick Piercing at tier three and one bolt can catch a whole line. A crowded corner calls for Multishot.',
      },
    ],
  },
  {
    name: 'Vesper',
    role: 'Cursed Merchant',
    classId: 4,
    color: '#65337e',
    greeting: merchantLines[0],
    greetings: merchantLines,
    action: 'Inspect the seals',
    topics: [
      {
        question: 'How do the seals work?',
        reply:
          'Choose a seal and pay in gold. Break it, and the item is yours. I’ll buy it back for a fraction of the price.',
      },
      {
        question: 'Can I lift a curse?',
        reply: 'Take the item off. A curse binds only while worn. Two copies of the same curse count once.',
      },
    ],
  },
  {
    name: 'Rowan',
    role: 'Outskirts guide',
    classId: 1,
    color: '#236e62',
    greeting: 'I can show you the road to Greenvale. Where it ends is up to you.',
    action: 'Enter Open World',
    topics: [
      {
        question: 'Where can I build?',
        reply:
          'Look for level ground with room to grow. Place your castle core there, and the land is yours.',
      },
      {
        question: 'What happens in a siege?',
        reply:
          'Only you can call a siege. If the core falls, you lose your castle and every prize you haven’t claimed.',
      },
    ],
  },
];
