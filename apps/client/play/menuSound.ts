import type { Action, CraftOperation, SocialAction } from '../../../packages/progression';

/** What a menu can sound like. Each has a recording in scripts/menuRecipes.ts. */
export type MenuCue =
  | 'open'
  | 'back'
  | 'select'
  | 'equip'
  | 'stow'
  | 'slot'
  | 'mark'
  | 'confirm'
  | 'coins'
  | 'claim'
  | 'forge'
  | 'upgrade'
  | 'break'
  | 'deny';
/** A change that the server accepted, from the player's own profile or from a dealing with others. */
export type Settled = { path: 'act'; action: Action } | { path: 'social'; action: SocialAction };

const crafts: Record<CraftOperation, MenuCue> = {
  upgrade: 'forge',
  reforge: 'forge',
  unlock: 'forge',
  transmog: 'forge',
  enchant: 'upgrade',
  imprint: 'upgrade',
  infuse: 'upgrade',
  masterwork: 'upgrade',
  ascend: 'upgrade',
  extract: 'break',
  salvage: 'break',
};
/** Every action needs an entry. Undefined means that its screen already plays a moment of its own. */
const own: Record<Exclude<Action['type'], 'craft'>, MenuCue | undefined> = {
  unseal: undefined,
  prestige: undefined,
  equip: 'equip',
  tool: 'equip',
  pet: 'equip',
  petGear: 'equip',
  store: 'stow',
  remove: 'stow',
  socket: 'slot',
  fitCore: 'slot',
  favorite: 'mark',
  lock: 'mark',
  pin: 'mark',
  track: 'mark',
  map: 'mark',
  petSkill: 'mark',
  loadout: 'confirm',
  name: 'confirm',
  create: 'confirm',
  appearance: 'confirm',
  deck: 'confirm',
  options: 'confirm',
  lootRules: 'confirm',
  shop: 'confirm',
  home: 'confirm',
  decorate: 'confirm',
  vend: 'coins',
  sell: 'coins',
  buy: 'coins',
  purchase: 'coins',
  restock: 'coins',
  display: 'coins',
  exchange: 'coins',
  challenge: 'claim',
  rune: 'forge',
  rerollCore: 'forge',
  room: 'forge',
  skills: 'upgrade',
  attribute: 'upgrade',
  fuse: 'upgrade',
  specialize: 'upgrade',
  hatch: 'upgrade',
  petForm: 'upgrade',
  openCore: 'upgrade',
  salvage: 'break',
  breakCores: 'break',
};
const shared: Record<SocialAction['type'], MenuCue> = {
  request: 'confirm',
  accept: 'confirm',
  trade: 'confirm',
  confirm: 'confirm',
  offer: 'mark',
  message: 'mark',
  unblock: 'mark',
  block: 'stow',
  remove: 'stow',
  cancel: 'stow',
  withdraw: 'stow',
  list: 'coins',
  order: 'coins',
  bid: 'coins',
  purchase: 'coins',
};
/** The sound of a change, played once the server has accepted it. */
export function settledCue({ path, action }: Settled): MenuCue | undefined {
  if (path === 'social') return shared[action.type];
  switch (action.type) {
    case 'craft':
      return crafts[action.op];
    case 'equip':
      return action.item === null ? 'stow' : 'equip';
    case 'pet':
      return action.pet === null ? 'stow' : 'equip';
    case 'socket':
      return action.rune === null ? 'stow' : 'slot';
    case 'fitCore':
      return action.id === null ? 'stow' : 'slot';
    case 'loadout':
      return { save: 'confirm', apply: 'equip', delete: 'stow' }[action.op] as MenuCue;
    case 'challenge':
      return action.op === 'claim' ? 'claim' : 'mark';
    default:
      return own[action.type];
  }
}

const choices = '[aria-pressed],[aria-expanded],[aria-selected],[role="tab"],[role="option"]';
/** The sound of pressing a control that does not move to another screen. `data-sound` wins. */
export function pressCue(control: {
  matches(selector: string): boolean;
  getAttribute(name: string): string | null;
}): MenuCue | 'click' {
  const named = control.getAttribute('data-sound');
  if (named === 'back' || named === 'select') return named;
  if (control.matches('[data-pad-dismiss]')) return 'back';
  if (/^(back|close|cancel)\b/i.test(control.getAttribute('aria-label') ?? '')) return 'back';
  return control.matches(choices) ? 'select' : 'click';
}
