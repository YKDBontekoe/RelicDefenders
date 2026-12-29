import {
  type Discovery,
  type Profile,
  slotNames,
  collectionPercent,
  collectionAwards,
} from '../../../../packages/progression';
import { maps, indoorMaps, indoorSiege } from '../../../../packages/content';
import { Button, Head } from '../common';
import { working, act, inventoryItem, go, openMap } from '../../store';
import {
  Crosshair,
  ArrowRight,
  MapPinned,
  ChevronRight,
  DoorClosed,
  Check,
  LockKeyhole,
} from 'lucide-preact';
import { visitSource } from '../buildsCommon';

export function EntryActions({ entry: d, p }: { entry: Discovery; p: Profile }) {
  const n = d.kind;
  const gear = p.items.find((g) =>
    d.category === 'Armor'
      ? g.slot === n
      : d.category === 'Weapons'
        ? g.weapon === n
        : d.category === 'Uniques'
          ? g.unique === n
          : false,
  );
  const target = d.category === 'Weapons' ? 0 : d.category === 'Armor' ? n : -1;
  const boss = ['Uniques', 'Bosses', 'Cosmetics'].includes(d.category);
  const direct = ['Weapons', 'Armor', 'Cosmetics'].includes(d.category);
  const zone = maps[d.map];
  return (
    <div class="stack tight">
      {target >= 0 && (
        <Button
          aria-pressed={p.target === target}
          disabled={working.value}
          onClick={() =>
            void act({ type: 'options', target: p.target === target ? -1 : target }, 'Loot target updated')
          }
        >
          <Crosshair />
          {p.target === target ? 'Clear loot target' : 'Target ' + slotNames[target] + ' drops'}
        </Button>
      )}
      {!!gear && (
        <Button
          onClick={() => {
            inventoryItem.value = gear.id;
            go('inventory');
          }}
        >
          View owned gear
        </Button>
      )}
      {direct && (d.category !== 'Cosmetics' || d.map === -1) && (
        <Button onClick={() => visitSource('market', d)}>
          Find in Marketplace
          <ArrowRight />
        </Button>
      )}
      {d.category === 'Runes' && (
        <Button onClick={() => visitSource('runes', d)}>
          Craft at Rune Laboratory
          <ArrowRight />
        </Button>
      )}
      {d.category === 'Pets' && (
        <Button onClick={() => visitSource('pets', d)}>
          Find egg at Pet Sanctuary
          <ArrowRight />
        </Button>
      )}
      {d.category === 'Achievements' && (
        <Button onClick={() => visitSource('challenges', d)}>
          Open challenge
          <ArrowRight />
        </Button>
      )}
      {d.category === 'Defenses' && (
        <Button onClick={() => visitSource('skills', d)}>
          View defense skills
          <ArrowRight />
        </Button>
      )}
      {d.category === 'Recipes' && (
        <Button onClick={() => visitSource('forge', d)}>
          Open Blacksmith
          <ArrowRight />
        </Button>
      )}
      {zone && d.category !== 'Defenses' && d.category !== 'Bestiary' && (
        <Button accent="gold" onClick={() => openMap(d.map, boss ? 2 : 0)}>
          <MapPinned />
          {zone.name}
          <ChevronRight />
        </Button>
      )}
      {(d.category === 'Maps' || d.category === 'Bosses') && indoorMaps[d.map] && (
        <Button onClick={() => openMap(d.map, indoorSiege)}>
          <DoorClosed />
          {indoorMaps[d.map].name}
          <ChevronRight />
        </Button>
      )}
    </div>
  );
}
export function CollectionAwards({ p }: { p: Profile }) {
  const score = collectionPercent(p);
  return (
    <>
      <Head extra={<small>{score}% complete</small>}>Milestones</Head>
      <div class="grid journalAwards">
        {collectionAwards.map((v) => (
          <div class={score >= v.percent ? 'earned' : ''}>
            <small>
              {score >= v.percent ? <Check /> : <LockKeyhole />} {v.percent}% · {v.description}
            </small>
            <b>{v.name}</b>
          </div>
        ))}
      </div>
    </>
  );
}
