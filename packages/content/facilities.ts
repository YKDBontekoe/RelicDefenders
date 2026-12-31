/** Stable facility identifiers. Keep numeric values when changing display names. */
export const FacilityId = {
  GreatHall: 0,
  Blacksmith: 1,
  ArcaneLibrary: 2,
  RuneLaboratory: 3,
  TrainingGrounds: 4,
  PetSanctuary: 5,
  TrophyHall: 6,
  Armory: 7,
  PortalChamber: 8,
  Marketplace: 9,
  Vault: 10,
  DefenseWorkshop: 11,
  CursedMerchant: 12,
  Outskirts: 13,
} as const;
/** Headquarters services in the same order as residents, conversation targets and travel destinations. */
export const facilities = [
  { name: 'Great Hall', description: 'Party' },
  { name: 'Blacksmith', description: 'Crafting' },
  { name: 'Arcane Library', description: 'Builds' },
  { name: 'Rune Laboratory', description: 'Fusion' },
  { name: 'Training Grounds', description: 'Damage tests' },
  { name: 'Pet Sanctuary', description: 'Companions' },
  { name: 'Trophy Hall', description: 'Achievements' },
  { name: 'Armory', description: 'Gear displays' },
  { name: 'Portal Chamber', description: 'World map' },
  { name: 'Marketplace', description: 'Auction and shops' },
  { name: 'Vault', description: 'Shared inventory' },
  { name: 'Defense Workshop', description: 'Tower testing' },
  { name: 'Veiled Alcove', description: 'Unidentified equipment' },
  { name: 'Outskirts', description: 'Open World · Castle Defense' },
];

/** Multiple services can share a room while keeping their own catalog names. */
export function residentRoomName(id: number) {
  return facilities[id === FacilityId.Outskirts ? FacilityId.PortalChamber : id].name;
}
