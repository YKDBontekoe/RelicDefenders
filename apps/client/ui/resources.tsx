import { useState } from 'preact/hooks';
import { ArrowRightLeft, ChevronRight, Hammer, Map, ShoppingBag } from 'lucide-preact';
import { currencyNames, regions, economy, type Money } from '../../../packages/progression';
import { maps } from '../../../packages/content';
import { go, me } from '../store';
import { visitService } from '../play/visits';
import { Button, Head, fmt, Art } from './common';
import { currencies, CurrencyMark } from './insignia';
import { openRegion, openStall } from './economy/links';

const sources: Record<keyof Money, [string, string]> = {
  gold: [
    'Finish waves, complete challenges or sell gear to Mira.',
    'Buy equipment, improve gear and restore rooms.',
  ],
  essence: [
    'Defeat enemies, open caches or salvage unwanted gear.',
    'Reforge bonuses, infuse gear and craft runes.',
  ],
  crystals: ['Defeat bosses or salvage Legendary or better gear.', 'Ascend equipment or masterwork a bonus.'],
  valor: [
    'Win battles, mentor heroes and complete challenges.',
    'Unlock account-wide styles at the Marketplace.',
  ],
  shards: [
    'Clear a boss fight on Chaos or higher. Shards stay in this realm and cannot be traded.',
    'Spend ' + economy.forge.divineShards + ' to buy or ascend a Divine item. Natural finds need none.',
  ],
};
function CurrencyLinks({ coin }: { coin: keyof Money }) {
  const [gain, use] = sources[coin];
  return (
    <>
      <p>{gain}</p>
      <p>{use}</p>
      <div class="row wrap">
        {coin === 'valor' ? (
          <Button onClick={() => go('challenges')}>Challenges</Button>
        ) : (
          <Button
            onClick={() =>
              openRegion(
                undefined,
                coin === 'shards' ? economy.boss.shards.findIndex((n) => n > 0) : undefined,
              )
            }
          >
            <Map />
            World map
          </Button>
        )}
        {coin === 'shards' ? (
          <Button onClick={() => openStall({ section: 'Case' })}>Display case</Button>
        ) : coin === 'gold' || coin === 'valor' ? (
          <Button onClick={() => visitService('market')}>
            <ShoppingBag />
            Mira
          </Button>
        ) : (
          <Button onClick={() => visitService('forge')}>
            <Hammer />
            Brann
          </Button>
        )}
      </div>
    </>
  );
}
function MaterialLinks({ region }: { region: number }) {
  return (
    <>
      <p>
        Find {regions[region]} in {maps[region].name}, salvage gear from this region or swap materials at
        Mira’s stall.
      </p>
      <p>Brann uses it to upgrade, ascend and masterwork equipment from {maps[region].name}.</p>
      <div class="row wrap">
        <Button onClick={() => openRegion(region)}>
          <Map />
          View region
        </Button>
        <Button onClick={() => openStall({ section: 'Swap', material: region })}>
          <ArrowRightLeft />
          Swap
        </Button>
        <Button onClick={() => visitService('forge')}>
          <Hammer />
          Forge
        </Button>
      </div>
    </>
  );
}
export function Resources({ highlight }: { highlight?: string }) {
  const p = me();
  const [opened, choose] = useState(highlight ?? currencyNames.gold);
  function resource(name: string, quantity: number, coin?: keyof Money, region = 0) {
    const active = opened === name;
    return (
      <div key={name} class="resourceLine">
        <button
          type="button"
          aria-expanded={active}
          class="row"
          onClick={() => choose(active ? '' : name)}
          ref={(node) => {
            if (node && active && name === highlight && !node.dataset.seen) {
              node.dataset.seen = 'yes';
              node.scrollIntoView({ block: 'nearest' });
            }
          }}
        >
          {coin ? <CurrencyMark coin={coin} /> : <Art sheet="lands" n={region} size={36} />}
          <span class="grow">
            <b>{name}</b>
            {!coin && <small>{maps[region].name}</small>}
          </span>
          <b class="honey">{fmt(quantity)}</b>
          <ChevronRight />
        </button>
        {active && (
          <div class="stack tight">
            {coin ? <CurrencyLinks coin={coin} /> : <MaterialLinks region={region} />}
          </div>
        )}
      </div>
    );
  }
  return (
    <div class="scroll grow stack tight resources">
      <Head>Wallet</Head>
      {currencies.map((coin) => resource(currencyNames[coin], p.money[coin] ?? 0, coin))}
      <Head>Regional materials</Head>
      {regions.map((name, i) => resource(name, p.materials[i], undefined, i))}
    </div>
  );
}
