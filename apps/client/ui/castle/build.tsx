import { useState, useMemo } from 'preact/hooks';
import { tales } from '../../../../packages/content/frontier/tales';
import {
  Wrench,
  Trash2,
  Castle,
  BrickWall,
  Coins,
  Clock,
  Expand,
  Shovel,
  Hammer,
  Shield,
  ArrowUp,
  ArrowDown,
  Undo2,
  RotateCw,
  Grid2X2,
  X,
  Plus,
  LockKeyhole,
  ChevronLeft,
  ChevronRight,
  Settings2,
} from 'lucide-preact';
import { classes, defenses } from '../../../../packages/content';
import { terrainSeed, biomeAt, biomes } from '../../../../packages/content/frontier/land';
import {
  castleRules,
  parts,
  cores,
  specification,
  type Design,
  type DefenseLink,
} from '../../../../packages/content/frontier/rules';
import { type Estate } from '../../../../packages/content/frontier/estate';
import { unlocked } from '../../../../packages/progression/skills';
import { fieldPending } from '../../net';
import { me, pocket } from '../../store';
import { key, padActive, padKey } from '../../settings';
import {
  maintainSite,
  construction,
  sitePreview,
  startSite,
  resetField,
  cycleAlign,
  addSite,
  raiseSite,
  undoSite,
  confirmSite,
  turnSite,
  amendSite,
  changePiece,
  continuous,
} from '../../play/frontier';
import { newPiece } from '../../play/fieldKit';
import { towerQuote } from '../../play/fieldPlacement';
import { reachText } from '../../play/defensePlacement';
import type { FieldProps } from '../frontier';
import { builderSchedule } from '../../play/builderSchedule';
import { Art } from '../common';

const filter = ['Structure', 'Fortification', 'Interior', 'Facility', 'Production', 'Prize'] as const;
type CatalogGroup = (typeof filter)[number];
const badges = [BrickWall, Shield, Castle, Hammer, Shovel, Expand];
const swatches = ['Blue', 'Jade', 'Crimson', 'Violet'];
export function Rates({ seed, x, z }: { seed: number; x: number; z: number }) {
  const biome = biomes[biomeAt(seed, x, z)];
  return (
    <span class="aqua">
      {biome.name} · {parts[biome.boosts].name} +{Math.round(100 * biome.bonus)}%
    </span>
  );
}
export function Catalog({ estate }: { estate: Estate }) {
  const [group, select] = useState<CatalogGroup>('Structure');
  const [variant, color] = useState(0);
  const Icon = badges[filter.indexOf(group)];
  return (
    <>
      <div class="fieldFilters">
        {filter.map((name) => (
          <button key={name} onClick={() => select(name)} aria-pressed={name === group}>
            {name}
          </button>
        ))}
      </div>
      <div class="fieldColors row">
        <span class="kicker">Heraldry</span>
        {swatches.map((name, index) => (
          <button
            key={name}
            aria-label={name}
            title={name}
            aria-pressed={index === variant}
            onClick={() => color(index)}
          >
            <i />
          </button>
        ))}
      </div>
      <div class="fieldCatalog">
        {(Object.keys(parts) as (keyof typeof parts)[])
          .filter((k) => parts[k].group === group)
          .map((kind) => {
            const item = parts[kind];
            const locked =
              item.level > estate.knowledge
                ? 'Core level ' + item.level
                : group === 'Prize' && !estate.rewards.includes(kind)
                  ? kind === 'cartography'
                    ? 'Find all six seals'
                    : kind === 'moth'
                      ? 'Secret glade'
                      : (tales.find((q) => q.relic === kind)?.home ?? 'Siege prize')
                  : '';
            return (
              <button
                key={kind}
                aria-label={item.name}
                class="fieldEntry"
                disabled={!!locked || !estate.castle}
                onClick={() => startSite('order', newPiece(kind, variant))}
              >
                <span class="fieldMedal">{locked ? <LockKeyhole /> : <Icon />}</span>
                <span class="grow">
                  <b>{item.name}</b>
                  <small>
                    {locked || item.w + ' × ' + item.d + ' × ' + item.h + ' m · ' + item.hp + ' HP'}
                  </small>
                </span>
                <span class="fieldPrice">
                  {item.cost} <Coins />
                  <small>
                    <Clock />
                    {item.seconds}s
                  </small>
                </span>
              </button>
            );
          })}
      </div>
    </>
  );
}
export function Armory() {
  const profile = me();
  const [chosen, setHero] = useState(profile.heroes[0].id);
  const h = profile.heroes.find((q) => q.id === chosen) ?? profile.heroes[0];
  const quotes = useMemo(
    () =>
      defenses.flatMap((d, kind) => {
        if (!unlocked(h, 'defense', kind)) return [];
        const link: DefenseLink = {
          kind,
          hero: h.id,
          surface: d.surface === 'any' ? 'ground' : d.surface,
          branch: -1,
          evolution: -1,
          priority: 0,
        };
        const q = towerQuote(profile, link);
        return [{ d, link, q }];
      }),
    [h, profile],
  );
  return (
    <>
      <div class="fieldFilters">
        {profile.heroes.map((hero) => (
          <button key={hero.id} aria-pressed={hero === h} onClick={() => setHero(hero.id)}>
            <Art sheet="heroes" n={hero.classId} />
            {hero.name}
          </button>
        ))}
      </div>
      <p>
        {classes[h.classId].name} · Lv. {h.level} · Each defense keeps this hero’s stats when you place it.
      </p>
      <div class="fieldCatalog">
        {quotes.map(({ d, link, q }) => (
          <button
            key={link.kind}
            aria-label={d.name}
            class="fieldEntry"
            onClick={() => startSite('order', newPiece('defense', 0, link))}
          >
            <Art sheet="defenses" n={link.kind} />
            <span class="grow">
              <b>{d.name}</b>
              <small>
                {reachText(q.tower)} · {d.surface}
              </small>
              <small>{d.description}</small>
            </span>
            <span class="fieldPrice">
              {q.unit} <Coins />
              <small>
                <Clock />
                {castleRules.defenseSeconds}s
              </small>
            </span>
          </button>
        ))}
      </div>
    </>
  );
}

function editMount(item: Design) {
  const link = item.defense!;
  const surface = link.surface === 'ground' ? 'wall' : link.surface === 'wall' ? 'ceiling' : 'ground';
  amendSite({ selected: { ...item, defense: { ...link, surface } } });
}
function SiteTools() {
  const edit = construction.value!;
  const p = edit.selected!;
  const heading = sitePreview.value?.item?.yaw ?? edit.aim.yaw;
  const any = p.defense && defenses[p.defense.kind].surface === 'any' && !edit.moving;
  return (
    <div class="fieldTools">
      <div class="fieldToolRow">
        <button onClick={() => turnSite(1)} aria-label="Rotate piece">
          <RotateCw />
          {Math.round(((heading * 180) / Math.PI + 360) % 360)}°{' '}
          <kbd>{padActive.value ? padKey(6) : key('rotate')}</kbd>
        </button>
        <button onClick={cycleAlign} aria-label="Change snap">
          <Grid2X2 />
          {edit.aim.align} <kbd>{padActive.value ? padKey(2) : key('snap')}</kbd>
        </button>
        <button
          onClick={() => amendSite({ aim: { ...edit.aim, surface: !edit.aim.surface } })}
          aria-pressed={edit.aim.surface}
        >
          Surface
        </button>
        {any && (
          <button onClick={() => editMount(p)} title="Change mount">
            <span>Mount · </span>
            {p.defense?.surface}
          </button>
        )}
        {!edit.moving && (
          <button aria-label="Continuous" title="Continuous" aria-pressed={edit.line} onClick={continuous}>
            <span>Continuous</span>
            <em>Line</em> <kbd>{padActive.value ? padKey(15) : key('target')}</kbd>
          </button>
        )}
      </div>
      <div class="fieldToolRow">
        <div class="row">
          <button onClick={() => raiseSite(-0.2)} aria-label="Lower">
            <ArrowDown />
          </button>
          <button title="Reset height" onClick={() => raiseSite(-edit.aim.height)}>
            {edit.aim.height.toFixed(1)} m
          </button>
          <button onClick={() => raiseSite(0.2)} aria-label="Raise">
            <ArrowUp />
          </button>
        </div>
        {edit.task === 'order' && !edit.staged.length && (
          <>
            <button onClick={() => maintainSite('repair')} aria-label="Repair" title="Repair">
              <Wrench />
              <span>Repair</span> <kbd>{padActive.value ? padKey(3) : key('upgrade')}</kbd>
            </button>
            <button onClick={() => maintainSite('demolish')} aria-label="Demolish" title="Demolish">
              <Trash2 />
              <span>Demolish</span> <kbd>{padActive.value ? padKey(3) : key('sell')}</kbd>
            </button>
          </>
        )}
        {!edit.moving && (
          <button onClick={undoSite} aria-label="Undo" title="Undo" disabled={!edit.staged.length}>
            <Undo2 />
            <span>Undo</span>
          </button>
        )}
      </div>
    </div>
  );
}
function Picker({ item }: { item: Design }) {
  const edit = construction.value!;
  const group = item.defense
    ? me().heroes.find((q) => q.id === item.defense!.hero)?.name
    : specification(item).group;
  return (
    <div class="trailRow">
      <button
        onClick={() => changePiece(1, true)}
        aria-label="Next building group"
        disabled={!!edit.staged.length}
      >
        <kbd>{padActive.value ? padKey(14) : key('reload')}</kbd>
        {group}
      </button>
      <button disabled={!!edit.staged.length} onClick={() => changePiece(-1)} aria-label="Previous piece">
        <ChevronLeft />
      </button>
      <strong>{specification(item).name}</strong>
      <button disabled={!!edit.staged.length} onClick={() => changePiece(1)} aria-label="Next piece">
        <ChevronRight />
      </button>
    </div>
  );
}
function Upkeep() {
  const preview = sitePreview.value!;
  const q = preview.selection!;
  const fixing = q.tool === 'repair';
  const verb = fixing ? 'Repair' : 'Demolish';
  return (
    <div class="fieldPlacement trailPrompt" role="group" aria-label={verb + ' mode'}>
      <div class="trailRow">
        <button onClick={() => maintainSite()}>
          <Hammer />
          Build
        </button>
        <button
          onClick={() => maintainSite(fixing ? 'demolish' : 'repair')}
          aria-label="Switch maintenance tool"
        >
          {fixing ? <Wrench /> : <Trash2 />}
          <strong>{verb}</strong>
          <ChevronRight />
        </button>
        <button aria-label="Stop maintenance" onClick={resetField}>
          <X />
        </button>
      </div>
      {q.name && (
        <small>
          {q.name} · {q.hp} / {q.maxHp} HP · {me().money.gold} gold
        </small>
      )}
      {preview.issue ? (
        <b class="fieldError">{preview.issue}</b>
      ) : (
        <div class="trailRow">
          <button class="trailPrimary" disabled={!!fieldPending.value} onClick={confirmSite}>
            <kbd>{padActive.value ? padKey(0) : key('use')}</kbd>
            {fixing
              ? 'Restore ' + (q.maxHp! - q.hp!) + ' HP · ' + q.duration + 's · ' + preview.cost + ' gold'
              : 'Dismantle for ' + preview.cost + ' gold'}
          </button>
        </div>
      )}
    </div>
  );
}
function orderLabel(land: boolean, claim: boolean, ruins: boolean, moving: boolean, count: number) {
  if (land) return claim ? (ruins ? 'Reclaim ruins' : 'Place core') : 'Relocate castle';
  return moving ? 'Move here' : count ? 'Order ' + count : 'Build';
}
function PlacementActions({
  expanded,
  expand,
  label,
  total,
  count,
  valid,
  canConfirm,
  showAdd,
}: {
  expanded: boolean;
  expand: (value: boolean) => void;
  label: string;
  total: number;
  count: number;
  valid: boolean;
  canConfirm: boolean;
  showAdd: boolean;
}) {
  return (
    <div class="trailRow">
      <button aria-label="Placement tools" onClick={() => expand(!expanded)} aria-expanded={expanded}>
        <Settings2 />
      </button>
      {showAdd && (
        <button disabled={!valid || count >= castleRules.queueBatch} onClick={addSite}>
          <kbd>{padActive.value ? padKey(7) : key('use')}</kbd>
          <Plus />
          Add
        </button>
      )}
      <button class="trailPrimary" disabled={!canConfirm} onClick={confirmSite}>
        <kbd>{padActive.value ? padKey(0) : key('ready')}</kbd>
        {label}
        {total > 0 && ' · ' + total + ' gold'}
      </button>
      <button aria-label="Cancel construction" onClick={resetField}>
        <X />
      </button>
    </div>
  );
}
function BuilderWait({
  estate,
  now,
  item,
  staged,
  moving,
}: {
  estate: Estate;
  now: number;
  item: Design;
  staged: Design[];
  moving: boolean;
}) {
  const { builders, castle } = estate;
  const queue = castle?.jobs;
  const jobs = queue?.length ?? 0;
  const plan = useMemo(() => builderSchedule(queue ?? [], builders), [queue, builders]);
  const seconds = moving
    ? 0
    : plan.duration(
        now,
        (staged.length ? staged : [item]).map((p) => specification(p).seconds * p.tier),
      );
  return (
    <>
      {seconds > 0 && seconds + 's · '}
      {Math.max(0, builders - jobs)}/{builders} builders free
      {jobs > builders && ' · ' + (jobs - builders) + ' waiting'}
    </>
  );
}
export function SiteHud({ s }: FieldProps) {
  const [expanded, expand] = useState(false);
  const preview = sitePreview.value,
    edit = construction.value;
  const info = pocket.value?.frontier;
  if (!preview || !edit || !info) return null;
  if (preview.selection) return <Upkeep />;
  const { core, item, valid, issue, staged } = preview;
  const count = staged.length;
  const land = !item;
  const level = cores[preview.level - 1];
  const total = land ? preview.cost : Math.max(count, 1) * edit.unit;
  const label = orderLabel(land, edit.task === 'claim', !!info.estate.ruins, !!edit.moving, count);
  const canConfirm = (valid || (!land && count > 0)) && !fieldPending.value;
  return (
    <div
      class="fieldPlacement trailPrompt"
      role="group"
      aria-label="Construction preview"
      data-placement={valid ? 'valid' : 'invalid'}
    >
      {!valid && !count && <b class="fieldError">{issue}</b>}
      {item && !edit.moving ? (
        <Picker item={item} />
      ) : (
        <strong>{item ? specification(item).name : 'Castle core'}</strong>
      )}
      <small>
        {land ? (
          <>
            {level.radius} m radius · <Rates seed={terrainSeed(s.frontier!.land)} x={core.x} z={core.z} />
          </>
        ) : (
          <>
            {preview.flank ? 'Flank' : edit.line ? 'Continuous' : edit.aim.align} ·{' '}
            <BuilderWait
              estate={info.estate}
              now={s.frontier!.now}
              item={item}
              staged={staged}
              moving={!!edit.moving}
            />
          </>
        )}
        {' · '}
        {me().money.gold} gold
      </small>
      {expanded &&
        (item ? (
          <SiteTools />
        ) : (
          <small>
            {level.height} m height · {castleRules.reserve} m reserve · Only you can start a siege
          </small>
        ))}
      <PlacementActions
        {...{ expanded, expand, label, total, count, valid, canConfirm }}
        showAdd={!land && !edit.moving}
      />
    </div>
  );
}
