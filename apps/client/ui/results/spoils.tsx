import {
  type Profile,
  styleReward,
  armorSkins,
  runeTypes,
  runeXP,
  proficiency,
  regions,
  tiers,
} from '../../../../packages/progression';
import { weapons, defenses, pets } from '../../../../packages/content';
import { Head, Bar, Art, fmt, Panel, Tabs, IconButton, ItemArt, GearDetails, Button } from '../common';
import { Gem, Egg, Hammer, Sparkles, Check, ChevronLeft, ChevronRight, Package } from 'lucide-preact';
import { ClearOut } from '../economy/clear';
import { Goal } from '../economy/quote';
import { SalvageReport } from './salvage';
import { newItems } from './summary';
import { useState } from 'preact/hooks';
import { localPlayer, selectedHero, pocket, receipts, snap, inventoryItem, go } from '../../store';
import { Chest } from './celebration';

function OtherLoot({ p, prior }: { p: Profile; prior: Profile }) {
  const runes = p.runes.filter((r) => {
    const before = prior.runes.find((old) => old.id === r.id);
    return !before || r.level > before.level || r.xp > before.xp;
  });
  const gear = p.weapons.map((value, i) => ({
    name: weapons[i].name,
    i,
    kind: 'equipment' as const,
    value,
    before: prior.weapons[i],
  }));
  const towers = p.defenses.map((value, i) => ({
    name: defenses[i].name,
    i,
    kind: 'defenses' as const,
    value,
    before: prior.defenses[i],
  }));
  const gains = [...gear, ...towers].filter((r) => r.value > r.before);
  const eggs = p.eggs.map((q, id) => ({ q: q - prior.eggs[id], id })).filter((e) => e.q > 0);
  const materials = p.materials.map((q, id) => ({ q: q - prior.materials[id], id })).filter((r) => r.q > 0);
  const cosmetics = p.cosmetics
    .filter((c) => !prior.cosmetics.includes(c))
    .flatMap((skin) => {
      const effect = styleReward(skin);
      return effect ? [armorSkins[skin], effect] : [armorSkins[skin]];
    });
  const companions = p.pets.filter((c) => c.xp > (prior.pets.find((o) => o.id === c.id)?.xp ?? 0));
  return (
    <div class="scroll stack grow">
      {!!runes.length && <Head>Runes</Head>}
      {runes.map((r) => {
        const priorRune = prior.runes.find((o) => o.id === r.id);
        return (
          <div class="row" key={r.id}>
            <Gem class="aqua" />
            <div class="grow stack tight">
              <div class="row between">
                <b>{runeTypes[r.kind].name}</b>
                <small>
                  {!priorRune && <strong class="aqua">New · </strong>}Lv. {r.level}
                  {r.level < 10 ? ' · ' + r.xp + '/' + runeXP(r.level) + ' XP' : ''}
                </small>
              </div>
              <Bar val={r.level === 10 ? 1 : r.xp} max={r.level === 10 ? 1 : runeXP(r.level)} />
            </div>
          </div>
        );
      })}
      {!!gains.length && <Head>Proficiency</Head>}
      {gains.map((g) => (
        <div key={g.kind + g.i} class="row rdHero">
          <Art sheet={g.kind} n={g.kind === 'equipment' ? weapons[g.i].icon : g.i} />
          <div class="grow">
            <b>{g.name}</b>
            <small>
              Rank {proficiency(g.value)}
              {proficiency(g.value) > proficiency(g.before) && ' ↑'}
            </small>
          </div>
          <b class="aqua">+{fmt(g.value - g.before)} XP</b>
        </div>
      ))}
      {!!(eggs.length || companions.length) && <Head>Companions</Head>}
      {companions.map((c) => (
        <div class="row rdHero" key={c.id}>
          <Art sheet="pets" n={c.kind} />
          <div class="grow">
            <b>{pets[c.kind].name}</b>
            <small>Stage {c.stage + 1}</small>
          </div>
          <b class="aqua">+{fmt(c.xp - (prior.pets.find((o) => o.id === c.id)?.xp ?? 0))} XP</b>
        </div>
      ))}
      {eggs.map((e) => (
        <div class="row" key={e.id}>
          <Egg class="honey" />
          {pets[e.id].name} egg ×{e.q}
        </div>
      ))}
      {!!materials.length && <Head>Materials</Head>}
      {materials.map((r) => (
        <div key={r.id} class="row">
          <Hammer class="honey" />
          {regions[r.id]} ×{r.q}
        </div>
      ))}
      {!!cosmetics.length && <Head>New appearances</Head>}
      {cosmetics.map((name) => (
        <div key={name} class="row honey">
          <Sparkles />
          {name}
        </div>
      ))}
      {!runes.length &&
        !gains.length &&
        !eggs.length &&
        !materials.length &&
        !cosmetics.length &&
        !companions.length && <small>No additional rewards on this run.</small>}
    </div>
  );
}
export function Spoils({ p, prior, result }: { p: Profile; prior: Profile; result: string }) {
  const gear = newItems(p, prior);
  const [tab, setTab] = useState(0);
  const [clearing, clear] = useState(false);
  const recycled = p.recycled?.run === snap.value?.config.runId ? p.recycled : undefined;
  const amount = pocket.value?.secured?.count ?? receipts.value.reduce((n, r) => n + r.count, 0);
  if (clearing)
    return (
      <Panel class="rdLoot">
        <ClearOut gear={gear} close={() => clear(false)} />
      </Panel>
    );
  return (
    <Panel class="rdLoot">
      <div class="row rdLootTitle">
        <Chest />
        <div>
          <div class="kicker">{result === 'victory' ? 'Victory chest' : 'Recovered spoils'}</div>
          <h2>
            {fmt(amount)} {amount === 1 ? 'drop' : 'drops'}
          </h2>
          {amount > 0 && (
            <small>
              <Check /> Rewards secured
            </small>
          )}
        </div>
      </div>
      <Tabs
        tabs={[
          'Gear · ' + gear.length,
          'Progress & materials',
          ...(recycled ? ['Salvaged · ' + recycled.items.reduce((a, b) => a + b.count, 0)] : []),
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 0 ? (
        <GearReport gear={gear} amount={amount} clear={clear} p={p} />
      ) : tab === 2 && recycled ? (
        <SalvageReport report={recycled} />
      ) : (
        <OtherLoot p={p} prior={prior} />
      )}
    </Panel>
  );
}

function GearReport({
  gear,
  amount,
  clear,
  p,
}: {
  gear: Profile['items'];
  amount: number;
  clear: (open: boolean) => void;
  p: Profile;
}) {
  const [selected, select] = useState('');
  const item = gear.find((g) => g.id === selected) ?? gear[0];
  const perPage = 7;
  const page = Math.max(0, Math.floor(gear.indexOf(item) / perPage));
  const pages = Math.ceil(gear.length / perPage);
  const owner = localPlayer();
  const hero = p.heroes.find((h) => h.id === owner?.deck[owner.active]?.id) ?? selectedHero(p);
  const equipped = item && p.items.find((g) => g.id === hero.gear[item.slot]);
  return (
    <>
      {item ? (
        <div class="stack grow rdItems">
          {pages > 1 && (
            <div class="row between rdPager">
              <IconButton
                title="Previous gear"
                disabled={!page}
                onClick={() => select(gear[(page - 1) * perPage].id)}
              >
                <ChevronLeft />
              </IconButton>
              <small>
                Page {page + 1} of {pages}
              </small>
              <IconButton
                title="Next gear"
                disabled={page + 1 === pages}
                onClick={() => select(gear[(page + 1) * perPage].id)}
              >
                <ChevronRight />
              </IconButton>
            </div>
          )}
          <div class="rdGallery">
            {gear.slice(page * perPage, (page + 1) * perPage).map((g) => (
              <button
                key={g.id}
                aria-label={g.name + ' · ' + tiers[g.tier].name}
                aria-pressed={g.id === item.id}
                title={g.name}
                onClick={() => select(g.id)}
              >
                <ItemArt gear={g} />
              </button>
            ))}
          </div>
          <div key={item.id} class="scroll stack grow">
            {p.display?.pinned && <Goal compact />}
            <GearDetails g={item} />
            {item.location === 'overflow' && (
              <small class="honey">Your bag was full. This item is in overflow storage.</small>
            )}
            {equipped && equipped !== item && (
              <details class="rdCompare">
                <summary>
                  Compare with {hero.name}’s {equipped.name}
                </summary>
                <GearDetails g={equipped} />
              </details>
            )}
          </div>
        </div>
      ) : (
        <div class="grow rdEmpty scroll">
          {p.display?.pinned && <Goal compact />}
          <Package />
          <p>
            {amount > 0
              ? 'No new gear remains. Check materials for salvaged items.'
              : 'No gear secured this time.'}
          </p>
        </div>
      )}
      <div class="row lootTools">
        {!!gear.length && (
          <Button class="grow" onClick={() => clear(true)}>
            Clear out gear
          </Button>
        )}
        <Button
          onClick={() => {
            if (item) inventoryItem.value = item.id;
            go('inventory');
          }}
        >
          <Package />
          View inventory
          <ChevronRight />
        </Button>
      </div>
    </>
  );
}
