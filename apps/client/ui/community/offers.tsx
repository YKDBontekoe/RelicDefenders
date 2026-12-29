import { SearchField, EmptyList, type SearchProps, type EmptyProps } from '../common/list';
import { fmt, ItemArt, GearDetails } from '../common';
import { Coins, Gem, Hammer } from 'lucide-preact';
import {
  type Person,
  canonicalSlots,
  type Tradable,
  type Order,
  describeGoods,
  runeTypes,
  formatStats,
  runeStats,
  type Profile,
  canTrade,
  socketOf,
  type Listing,
  describeOrder,
} from '../../../../packages/progression';
import { presence, updateSocial, refresh, fail } from '../../store';
import { elements } from '../../../../packages/content';

export const money = (value: number) => fmt(value) + ' Gold';
export const gold = (value: number) => (
  <span class="marketPrice">
    <Coins />
    {fmt(value)}
  </span>
);
export const timeLeft = (end: number) => {
  const minutes = Math.max(0, Math.ceil((end - Date.now()) / 60000));
  if (minutes >= 1440) return Math.floor(minutes / 1440) + 'd ' + Math.floor((minutes % 1440) / 60) + 'h';
  return minutes > 60 ? Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm' : minutes + 'm';
};
export const agentName = (p: Person) => p.name + ' · ' + p.code;
export const onlineStatus = (id: string) => presence.value.online.includes(id);
export const searchMatch = (name: string, filter: string) =>
  name.toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase());
export const localArmors = canonicalSlots.filter((n) => n > 0);
export const maxGold = 1000000000;
export const validGold = (value: number) => Number.isInteger(value) && value >= 1 && value <= maxGold;
export function numberInput(
  value: number,
  change: (v: number) => void,
  title: string,
  maximum = maxGold,
  minimum = 1,
) {
  return (
    <label class="marketField">
      <span>{title}</span>
      <input
        type="number"
        step={1}
        min={minimum}
        max={maximum}
        inputMode="numeric"
        placeholder={minimum + ''}
        value={value || ''}
        onInput={(e) => change(Number(e.currentTarget.value))}
      />
    </label>
  );
}
export function SearchBox(props: SearchProps) {
  return <SearchField class="marketSearch" {...props} />;
}
export function Empty(props: EmptyProps) {
  return <EmptyList class="marketEmpty" {...props} />;
}
export function AssetIcon({ asset, size = 44 }: { asset: Tradable | Order; size?: number }) {
  if (asset.kind === 'gear') return <ItemArt gear={asset.gear} size={size} />;
  if (asset.kind === 'armor' || asset.kind === 'weapon')
    return (
      <ItemArt
        size={size}
        gear={{
          weapon: asset.kind === 'armor' ? -1 : asset.id,
          slot: asset.kind === 'armor' ? asset.id : 0,
          tier: asset.tier ?? 0,
        }}
      />
    );
  const glyph = asset.kind === 'rune' ? <Gem /> : <Hammer />;
  return (
    <span class={'marketGlyph ' + asset.kind} style={{ width: size + 'px', height: size + 'px' }}>
      {glyph}
    </span>
  );
}
export function AssetDetail({ asset }: { asset: Tradable }) {
  if (asset.kind === 'gear') return <GearDetails g={asset.gear} />;
  if (asset.kind === 'material')
    return (
      <div class="stack">
        <div class="row">
          <AssetIcon asset={asset} />
          <h3>{describeGoods(asset)}</h3>
        </div>
        <p>Regional material for upgrades, ascension and masterwork.</p>
      </div>
    );
  const rune = asset.rune,
    kind = runeTypes[rune.kind];
  return (
    <div class="stack">
      <div class="row">
        <AssetIcon asset={asset} />
        <h3>{describeGoods(asset)}</h3>
      </div>
      <div class="aqua">{formatStats(runeStats(rune))}</div>
      {rune.spec >= 0 && <b>{kind.specs[rune.spec].name}</b>}
      <small>
        {rune.xp} XP ·{' '}
        {kind.element ? elements[kind.element].name + ' · Weapon or relic' : 'Fits any open socket'}
      </small>
    </div>
  );
}
export function tradables(p: Profile, recipient?: string): Tradable[] {
  return [
    ...p.items
      .filter((g) => g.location !== 'equipped' && g.location !== 'escrow' && canTrade(g, recipient))
      .map((gear) => ({ kind: 'gear', gear }) as const),
    ...p.runes
      .filter((r) => !r.favorite && !r.escrow && !socketOf(p, r.id))
      .map((rune) => ({ kind: 'rune', rune }) as const),
    ...p.materials.flatMap((quantity, material) =>
      quantity ? [{ kind: 'material' as const, material, quantity }] : [],
    ),
  ];
}
export function assetId(asset: Tradable) {
  return asset.kind === 'gear'
    ? asset.gear.id
    : asset.kind === 'rune'
      ? asset.rune.id
      : 'material-' + asset.material;
}
export function assetLabel(asset: Tradable) {
  return (
    describeGoods(asset) +
    (asset.kind === 'gear'
      ? ' · ' + asset.gear.id.slice(-4)
      : asset.kind === 'rune'
        ? ' · ' + asset.rune.id.slice(-4)
        : '')
  );
}
export const listingName = (l: Listing) => (l.sale ? describeGoods(l.sale) : describeOrder(l.order!));
export const refreshMarket = () => Promise.all([updateSocial(), refresh()]).catch(fail);

export type Section =
  'Personal' | 'Case' | 'Sell' | 'Swap' | 'Stock' | 'Exchange' | 'Publish' | 'Shop' | 'History';
