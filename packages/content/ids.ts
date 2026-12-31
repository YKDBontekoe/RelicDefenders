/** Stable hero class identifiers. Keep numeric values when changing display names. */
export const ClassId = {
  Vanguard: 0,
  Arcanist: 1,
  Engineer: 2,
  Huntress: 3,
  Reaper: 4,
  Alchemist: 5,
} as const;
/** Stable weapon identifiers. Keep numeric values when changing display names. */
export const WeaponId = {
  AssaultRifle: 0,
  Shotgun: 1,
  SniperRifle: 2,
  Minigun: 3,
  RocketLauncher: 4,
  Bow: 5,
  Crossbow: 6,
  Staff: 7,
  Wand: 8,
  Greatsword: 9,
  DualDaggers: 10,
  Scythe: 11,
  Hammer: 12,
  SwordAndShield: 13,
  GrenadeLauncher: 14,
} as const;
/** Stable defense identifiers. Keep numeric values when changing display names. */
export const DefenseId = {
  IronWall: 0,
  SpikeTrench: 1,
  SiegeCannon: 2,
  RallyStandard: 3,
  FrostAura: 4,
  LightningSpire: 5,
  PrismBeam: 6,
  GravityWell: 7,
  BoltTurret: 8,
  DroneNest: 9,
  Mortar: 10,
  RepairStation: 11,
  Ballista: 12,
  Snare: 13,
  CeilingVolley: 14,
  Decoy: 15,
  BoneGuard: 16,
  SoulLantern: 17,
  GraveGate: 18,
  SpectralBlades: 19,
  PoisonVent: 20,
  FlameJet: 21,
  AcidBath: 22,
  VolatileMine: 23,
} as const;
/** Stable ability identifiers. Keep numeric values when changing display names. */
export const AbilityId = {
  ShieldRush: 0,
  IronOath: 1,
  WarHorn: 2,
  Earthsplitter: 3,
  Hoarfrost: 4,
  ForkedSpark: 5,
  SunPrism: 6,
  Singularity: 7,
  ScatterCharge: 8,
  FieldRepair: 9,
  Overclock: 10,
  Bombardment: 11,
  SplitShot: 12,
  BriarField: 13,
  Quarry: 14,
  Vault: 15,
  BloodPrice: 16,
  ShadeStep: 17,
  GraveChill: 18,
  Harvest: 19,
  VenomFlask: 20,
  FlashFire: 21,
  StormVial: 22,
  Elixir: 23,
  Citadel: 24,
  FallingStar: 25,
  SkyBattery: 26,
  WildHunt: 27,
  NightParade: 28,
  Transmutation: 29,
} as const;
/** Stable companion identifiers. Keep numeric values when changing display names. */
export const CompanionId = {
  BabyDragon: 0,
  MechanicalOwl: 1,
  SpiritFox: 2,
  StoneGolem: 3,
  Phoenix: 4,
  Slime: 5,
  ThunderWolf: 6,
  Mimic: 7,
  MossStag: 8,
  ClockworkBeetle: 9,
  GlassMoth: 10,
  TideOtter: 11,
  EmberLynx: 12,
  FrostFinch: 13,
  RiftRay: 14,
} as const;
/** Stable enemy identifiers. Keep numeric values when changing display names. */
export const EnemyId = {
  Grunt: 0,
  Brute: 1,
  Assassin: 2,
  Saboteur: 3,
  Shaman: 4,
  Necromancer: 5,
  Burrower: 6,
  Wyvern: 7,
  Shieldbearer: 8,
  Mimic: 9,
  SiegeBeast: 10,
  RiftMage: 11,
  AshRunner: 12,
  FrostHerald: 13,
  Sapper: 14,
  BannerCarrier: 15,
  MirrorWisp: 16,
  Golem: 17,
  Leech: 18,
  StormDrummer: 19,
  TrainingDummy: 20,
} as const;
/** Stable boss identifiers. Keep numeric values when changing display names. */
export const BossId = {
  CinderMarshal: 0,
  ThornRegent: 1,
  Millbreaker: 2,
  QuartzMaw: 3,
  RimeMatron: 4,
  MoltenColossus: 5,
  TempestRoc: 6,
  PaleAstronomer: 7,
  ChainSovereign: 8,
  RiftArchitect: 9,
} as const;
/** Stable region identifiers. Keep numeric values when changing display names. */
export const RegionId = {
  EmberfallKeep: 0,
  VerdantRuins: 1,
  BrasswaterMill: 2,
  LanternQuarry: 3,
  FrostveilPass: 4,
  AshenFoundry: 5,
  GalehookIsles: 6,
  HollowObservatory: 7,
  CrownOfChains: 8,
  RiftNexus: 9,
  Headquarters: 10,
} as const;
/** Stable mode identifiers. Keep numeric values when changing display names. */
export const ModeId = {
  Campaign: 0,
  Survival: 1,
  BossHunt: 2,
  Expedition: 3,
  Raid: 4,
  DailyChallenge: 5,
  EndlessRift: 6,
  Headquarters: 7,
  IndoorSiege: 8,
  Frontier: 9,
} as const;
/** Stable modifier identifiers. Keep numeric values when changing display names. */
export const ModifierId = { Haste: 0, Drought: 1, Volatile: 2, Vanguard: 3, Hardcore: 4, Twins: 5 } as const;
/** Stable element identifiers. Keep numeric values when changing display names. */
export const ElementId = { Physical: 0, Fire: 1, Ice: 2, Electricity: 3, Poison: 4 } as const;

/**
 * Require a row for every named numeric ID. Runtime lookups use catalog-validated numbers
 * from the wire or a save, so handlers also accept an ordinary numeric index.
 */
export type CatalogTable<Ids, Row> = Record<Ids[keyof Ids] & number, Row> & Record<number, Row>;
