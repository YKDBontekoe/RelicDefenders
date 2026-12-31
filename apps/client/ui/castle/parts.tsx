import { passageAction } from '../../../../packages/content/frontier/passages';
import { useMemo, useState } from 'preact/hooks';
import {
  ArrowUp,
  Copy,
  Move,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Target,
  ChevronDown,
  ChevronUp,
} from 'lucide-preact';
import { priorities } from '../../../../packages/content';
import { castleRules, specification } from '../../../../packages/content/frontier/rules';
import { type Castle, type Component } from '../../../../packages/content/frontier/estate';
import { nextTier, salvage } from '../../../../packages/content/frontier/economy';
import { absolute, metres } from '../../../../packages/content/frontier/placement';
import { me } from '../../store';
import { review } from '../../play/fieldActions';
import { frontier } from '../../net';
import { canOrder } from '../../play/fieldPlacement';
import { upgrades } from '../../play/defensePlacement';
import { startSite } from '../../play/frontier';
import { Button, IconButton, Bar, fmt } from '../common';
import type { FieldProps } from '../frontier';
import { newPiece } from '../../play/fieldKit';

function Upgrade({ item }: { item: Component }) {
  const [choosing, choose] = useState(false);
  if (item.tier >= castleRules.levels) return null;
  const choices =
    item.defense && [2, 4].includes(item.tier)
      ? upgrades({ kind: item.defense.kind, tier: item.tier })
      : undefined;
  const confirm = (branch?: number) =>
    review(
      'Upgrade ' + specification(item).name + '?',
      'Tier ' +
        (item.tier + 1) +
        (branch != null ? ' · ' + choices![branch] : '') +
        ' costs ' +
        nextTier(item) +
        ' gold. Missing health carries over.',
      'Upgrade',
      () => frontier({ type: 'upgrade', id: item.id, branch }, () => choose(false)),
    );
  return (
    <>
      <Button
        disabled={me().money.gold < nextTier(item)}
        onClick={() => (choices ? choose(!choosing) : confirm())}
      >
        <ArrowUp />
        Upgrade · {nextTier(item)} gold
      </Button>
      {choosing &&
        choices?.map((name, i) => (
          <Button key={i} accent="teal" onClick={() => confirm(i)}>
            {name}
          </Button>
        ))}
    </>
  );
}

function PieceActions({ item, working, siege }: { item: Component; working: boolean; siege: boolean }) {
  const { id, defense: link, kind } = item;
  const hero = link && me().heroes.find((h) => h.id === link.hero);
  const name = specification(item).name;
  function remove() {
    review(
      'Demolish ' + name + '?',
      'Recover ' + salvage(item) + ' of ' + item.cost + ' gold. Damage reduces the refund.',
      'Demolish',
      () => frontier({ type: 'demolish', id, confirm: true }),
    );
  }
  return (
    <div class="stack tight">
      <Bar val={item.hp} max={item.maxHp}>
        {fmt(item.hp)} / {fmt(item.maxHp)} HP
      </Bar>
      <small>
        East {item.x.toFixed(1)} m · North {item.z.toFixed(1)} m · Height {item.y.toFixed(1)} m · {item.cost}{' '}
        gold invested
      </small>
      {link && (
        <div class="row wrap">
          <Target />
          {hero?.name ?? 'Original builder'}
          <Button
            onClick={() =>
              frontier({ type: 'priority', id, priority: (link.priority + 1) % priorities.length })
            }
          >
            Target · {priorities[link.priority]}
          </Button>
        </div>
      )}
      <div class="row wrap">
        <Button
          disabled={!canOrder(me(), item)}
          onClick={() => startSite('order', newPiece(kind, item.variant, link))}
        >
          <Copy />
          Copy
        </Button>
        {!item.unfinished && ['gate', 'gatehouse', 'door', 'drawbridge'].includes(kind) && (
          <Button onClick={() => frontier({ type: 'gate', id })}>
            {passageAction(kind, item.open)}
            {kind !== 'drawbridge' && ' passage'}
          </Button>
        )}
        {!working && <Upgrade item={item} />}
        {!working && !siege && (
          <>
            <Button onClick={() => startSite('move', item, id)}>
              <Move />
              Move
            </Button>
            <Button accent="red" onClick={remove}>
              <Trash2 />
              Demolish · +{salvage(item)} gold
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

const pageSize = 20;
export function PageTurn({
  page,
  count,
  onPage,
}: {
  page: number;
  count: number;
  onPage: (i: number) => void;
}) {
  return count <= pageSize ? null : (
    <div class="row center">
      <IconButton title="Previous items" disabled={page <= 0} onClick={() => onPage(page - 1)}>
        <ChevronLeft />
      </IconButton>
      {page + 1} / {Math.ceil(count / pageSize)}
      <IconButton
        title="Next items"
        disabled={(page + 1) * pageSize >= count}
        onClick={() => onPage(page + 1)}
      >
        <ChevronRight />
      </IconButton>
    </div>
  );
}
export function StructureList({ s, p, castle: c }: FieldProps & { castle: Castle }) {
  const [search, filter] = useState(''),
    [page, turn] = useState(0),
    [expanded, open] = useState(-1);
  const { x, z, parts } = c;
  const px = p.x,
    pz = p.z;
  const items = useMemo(() => {
    const term = search.trim().toLowerCase();
    return parts
      .filter((q) => !term || specification(q).name.toLowerCase().includes(term))
      .sort(
        (a, b) =>
          Math.hypot(px - x - a.x, pz - z - a.z) - Math.hypot(px - x - b.x, pz - z - b.z) || a.id - b.id,
      );
  }, [parts, x, z, px, pz, search]);
  const busy = useMemo(() => new Set(c.jobs.map((j) => j.part)), [c.jobs]);
  const siege = s.frontier!.assaults.some((q) => q.owner === p.id);
  const current = Math.min(page, Math.max(0, Math.ceil(items.length / pageSize) - 1));
  return (
    <>
      <div class="row between wrap">
        <h3>Structures · {items.length}</h3>
        {!!c.parts.length && (
          <input
            aria-label="Filter structures"
            placeholder="Find a structure"
            maxLength={45}
            value={search}
            onInput={(e) => {
              turn(0);
              filter(e.currentTarget.value);
            }}
          />
        )}
      </div>
      {!c.parts.length && (
        <p>Open Construction to lay your first foundation or Defenses to place a hero’s tower.</p>
      )}
      {items.slice(current * pageSize, (current + 1) * pageSize).map((q) => (
        <div class="fieldLine" key={q.id}>
          <button
            class="row between"
            aria-expanded={expanded === q.id}
            onClick={() => open(expanded === q.id ? -1 : q.id)}
          >
            <b>
              {specification(q).name} <small> · {Math.round(metres(p, absolute(c, q)))} m</small>
            </b>
            <span class="grow" />
            <small>{busy.has(q.id) ? 'Building' : 'Tier ' + q.tier}</small>
            <span class={q.hp === q.maxHp ? 'aqua' : 'honey'}>{Math.floor((q.hp * 100) / q.maxHp)}%</span>
            {expanded === q.id ? <ChevronUp /> : <ChevronDown />}
          </button>
          {expanded === q.id && <PieceActions item={q} working={busy.has(q.id)} siege={siege} />}
        </div>
      ))}
      <PageTurn page={current} count={items.length} onPage={turn} />
    </>
  );
}
