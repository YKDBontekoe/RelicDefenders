import type { ComponentType } from 'preact';
import type { Screen } from './store';
import { Fortress } from './ui/fortress';
import { PartyScreen, Inspect } from './ui/party';
import { Codex, Challenges } from './ui/journal';
import { Rankings } from './ui/rankings';
import { Cores } from './ui/cores';
import { Playtime } from './ui/playtime';
import { Prestige } from './ui/prestige';
import { Account } from './ui/account';
import { Settings, Help } from './ui/settings';
import { Camp, CreateHero, Roster } from './ui/camp';
import { World } from './ui/world';
import { Results, History } from './ui/results';
import { Forge, Inventory, Pets, Runes, Skills } from './ui/builds';
import { Merchant } from './ui/merchant';
import { Market } from './ui/community';
import { Hud, Pause } from './ui/hud';
export { Proposal } from './ui/hud';

/** Every screen behind the title. Import this module through `deferred.ts` so it stays out of startup. */
export const pages: Record<Exclude<Screen, 'login'>, ComponentType> = {
  fortress: Fortress,
  party: PartyScreen,
  inspect: Inspect,
  challenges: Challenges,
  rankings: Rankings,
  cores: Cores,
  playtime: Playtime,
  prestige: Prestige,
  codex: Codex,
  settings: Settings,
  help: Help,
  account: Account,
  create: CreateHero,
  camp: Camp,
  roster: Roster,
  world: World,
  play: Hud,
  pause: Pause,
  inventory: Inventory,
  forge: Forge,
  pets: Pets,
  runes: Runes,
  skills: Skills,
  market: Market,
  cursed: Merchant,
  history: History,
  results: Results,
};
