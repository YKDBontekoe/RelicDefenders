import {
  type Discovery,
  type Challenge,
  type CraftOperation,
  milestones,
  uniques,
} from '../../../../packages/progression';
import {
  Sword,
  Shield,
  Gem,
  PawPrint,
  Skull,
  Crown,
  MapPinned,
  Sparkles,
  Eye,
  Trophy,
  Hammer,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-preact';
import { ItemArt, Art } from '../common';
import { runeColor } from '../runeColor';
import { MedalArt } from './medalArt';

export type Category = Discovery['category'];
export const icons = {
  Weapons: Sword,
  Armor: Shield,
  Runes: Gem,
  Pets: PawPrint,
  Bestiary: Skull,
  Bosses: Crown,
  Maps: MapPinned,
  Uniques: Sparkles,
  Cosmetics: Eye,
  Achievements: Trophy,
  Recipes: Hammer,
  Defenses: ShieldCheck,
};
export const groups = Object.keys(icons) as Category[];
export const title = (s: string) => s[0].toUpperCase() + s.slice(1);
export const unresolved = (c: Challenge) => c.category === 'hidden' && c.progress < c.goal;
export const serviceNotes: Record<CraftOperation, string> = {
  upgrade: 'Spend Gold and local materials to raise the base level. Infusion can take it past level 100.',
  reforge: 'Reroll the values of every unlocked affix. You can lock valuable rolls before reforging.',
  ascend: 'Raise rarity and add a new affix. Divine is the final tier.',
  enchant: 'Choose a new element. The first elemental rune in a socket takes priority.',
  extract: 'Dismantle an unequipped item to keep one standard effect. All runes return to your library.',
  imprint: 'Spend Essence to replace one standard effect with a compatible extracted effect.',
  unlock: 'Open another rune socket up to the item’s rarity limit.',
  masterwork: 'Enhance one affix by 20% of its original value, up to three times. This binds the item.',
  transmog: 'Apply a different appearance without changing combat bonuses.',
  salvage: 'Dismantle unequipped gear for its regional materials. Recover socketed runes.',
  infuse:
    'Sacrifice a higher-level item for the same slot. The receiving item keeps its rolls and takes the new level.',
};
/** A symbol over the painting of the region where the entry is found. */
function Scene({ map, icon: Icon }: { map: number; icon: LucideIcon }) {
  return (
    <span class="scene">
      {map >= 0 && <Art sheet="lands" n={map} />}
      <Icon />
    </span>
  );
}
export function JournalIcon({ entry: d, hidden }: { entry: Discovery; hidden: boolean }) {
  const n = d.kind,
    Icon = icons[d.category];
  return (
    <span class={'journalIcon ' + (hidden ? 'unknown' : '')}>
      {d.category === 'Weapons' ? (
        <ItemArt gear={{ slot: 0, weapon: n, tier: 2 }} />
      ) : d.category === 'Armor' ? (
        <ItemArt gear={{ slot: n, weapon: -1, tier: 2 }} />
      ) : d.category === 'Uniques' ? (
        <ItemArt gear={{ ...uniques[n], tier: 5 }} />
      ) : d.category === 'Pets' ? (
        <Art sheet="pets" n={n} />
      ) : d.category === 'Defenses' ? (
        <Art sheet="defenses" n={n} />
      ) : d.category === 'Maps' ? (
        <Art sheet="lands" n={n} />
      ) : d.category === 'Bosses' ? (
        <Art sheet="powers" n={n} />
      ) : d.category === 'Achievements' && !hidden ? (
        <MedalArt metric={milestones[n].metric} />
      ) : d.category === 'Runes' ? (
        <Icon color={runeColor(n)} />
      ) : d.category === 'Bestiary' || d.category === 'Cosmetics' ? (
        <Scene map={d.map} icon={Icon} />
      ) : (
        <Icon />
      )}
    </span>
  );
}
