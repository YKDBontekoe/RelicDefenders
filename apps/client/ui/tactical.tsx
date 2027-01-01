import { UpgradeStats, upgradeEffect } from './hud/upgrade';
import { askToSeal, CoreCharge } from './hud/core';
import { HeldBoons } from './hud/boons';
import { HeldBurdens } from './hud/roadside';
import { Reconnecting } from './reconnecting';
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Flame, Gem, Pencil, Radar, Shield } from 'lucide-preact';
import {
  abilities,
  defenses,
  enemyById,
  battlefield,
  maps,
  modes,
  companionOf,
  priorities,
  twists,
  powers,
  FacilityId,
  residentRoomName,
  npcs,
} from '../../../packages/content';
import { decorations, previewLoot } from '../../../packages/progression';
import type { Snapshot, Player, Tower, UpgradePreview } from '../../../packages/sim/types';
import { improveCost, repairCost, sellValue } from '../../../packages/sim/build';
import { ask, me, pocket } from '../store';
import { key, padActive, padKey, placementButtons } from '../settings';
import {
  building,
  buildSlot,
  cast,
  castKeys,
  coverage,
  decor,
  drawing,
  heatmap,
  moveTower,
  operation,
  reason,
  repairAll,
  repairQuote,
  selectTower,
  setBuild,
  slot,
  slotKeys,
  snapGrid,
  tacticalGap,
  toggleMap,
} from '../play/controls';
import { send } from '../net';
import { FloorLoot } from './pickup';
import { approachResident, openDirectory, residentDirectory } from '../play/visits';
import { Art, Bar, Button, Head, ItemArt, Panel, Purse, fmt } from './common';
import { placementProfile, reachText, upgrades } from '../play/defensePlacement';
import { touchUI } from '../play/touchViewport';
import { TouchMap } from './touch';

export function Supplies({ s, p }: { s: Snapshot; p: Player }) {
  return (
    <button
      class="supply"
      data-touch={touchUI.value && !building.value ? 'build' : undefined}
      onClick={() => setBuild(!building.value)}
    >
      <span>
        <kbd>{key('build')}</kbd> {building.value ? 'Cancel' : 'Build'}
      </span>
      <span class="aqua" title="Build mana">
        <Gem /> {p.mana}
      </span>
      <span class="honey" title={s.players.length > 1 ? 'Shared Defense Units' : 'Defense Units'}>
        <Shield /> {s.du} DU
      </span>
    </button>
  );
}

export function AbilityTray({ player: p }: { player: Player }) {
  const h = p.deck[p.active],
    b = building.value;
  return (
    <div class={'tray ' + (b ? 'buildTray' : '')}>
      {b
        ? h.defenses.map((id, i) => {
            const def = defenses[id];
            return (
              <button
                aria-pressed={i === buildSlot.value}
                aria-label={def.name}
                title={def.name + ' · ' + def.description}
                class="slot"
                onClick={() => slot(i)}
              >
                <Art sheet="defenses" n={id} />
                <kbd>{padActive.value ? padKey(placementButtons[i]) : key(slotKeys[i])}</kbd>
                <small>
                  <span class="aqua">{pocket.value?.costs[i] ?? def.cost}</span>
                  <span class="honey">{def.du} DU</span>
                </small>
              </button>
            );
          })
        : [...h.abilities, h.ultimate, h.pet].map((id, i) => {
            const item = i === 5 ? companionOf(id, h.form) : abilities[id];
            if (!item) return null;
            const price = 'cost' in item ? item.cost : 0;
            const remaining = h.cooldowns[i];
            const loaded = (i === 4 ? h.charge : h.resource) >= price && !remaining;
            return (
              <button
                class={
                  'slot ' + (i === 4 ? 'ultimate ' : i === 5 ? 'familiar ' : '') + (loaded ? '' : 'blocked')
                }
                aria-label={item.name}
                onClick={() => cast(i)}
                title={
                  item.name +
                  ' · ' +
                  ('description' in item ? item.description : item.ability) +
                  ' · ' +
                  item.cooldown +
                  's'
                }
              >
                <Art sheet={i === 5 ? 'pets' : 'abilities'} n={id} />
                {remaining > 0 && (
                  <span
                    class="cooling"
                    style={{ height: Math.min(100, (remaining / (item.cooldown * 30)) * 100) + '%' }}
                  />
                )}
                {remaining > 0 && <b>{Math.ceil(remaining / 30)}</b>}
                {i === 4 && <span class="chargeValue">{Math.floor(h.charge)}%</span>}
                <kbd>{key(castKeys[i])}</kbd>
              </button>
            );
          })}
    </div>
  );
}

function NextTier({ t, quote, blocked }: { t: Tower; quote?: UpgradePreview; blocked: boolean }) {
  if (!quote || quote.tier !== t.tier) return null;
  return (
    <div class="nextTier">
      <small class="honey">
        Tier {t.tier + 1} ·{' '}
        {t.tier === 2
          ? 'Choose a specialization'
          : t.tier === 4
            ? 'Choose an evolution'
            : 'Full repair included'}
      </small>
      {t.tier === 1 || t.tier === 3 ? (
        <UpgradeStats tower={t} quote={quote} />
      ) : (
        blocked && (
          <details key={t.id + '-' + t.tier}>
            <summary>Compare paths</summary>
            {upgrades(t).map((name, i) => (
              <div class="pathPreview">
                <b>{name}</b> · {upgradeEffect(t, i)}
                <UpgradeStats tower={t} quote={quote} branch={i} />
              </div>
            ))}
          </details>
        )
      )}
    </div>
  );
}

/** Slot, watch or seal the core of this defense. */
function CoreActions({ t, p, s, blocked }: { t: Tower; p: Player; s: Snapshot; blocked: boolean }) {
  const held = pocket.value?.core;
  if (t.core !== undefined)
    return (
      <>
        <CoreCharge t={t} difficulty={s.config.difficulty} />
        {t.owner === p.id && (
          <Button
            accent="gold"
            disabled={s.phase !== 'prep'}
            title={s.phase !== 'prep' ? 'Seal it between waves' : undefined}
            onClick={() => askToSeal(t)}
          >
            Seal core
          </Button>
        )}
      </>
    );
  if (t.owner !== p.id || t.temporary || !held || held.at || held.kind !== t.kind) return null;
  return (
    <Button accent="gold" disabled={blocked} onClick={() => send({ type: 'slotCore', id: t.id })}>
      Slot your core
    </Button>
  );
}
function TowerActions({ t, p, s }: { t: Tower; p: Player; s: Snapshot }) {
  const owner = s.players.find((player) => player.id === t.owner)?.name ?? t.ownerName;
  const upgrade = improveCost(t),
    repair = repairCost(t, p);
  const paid = s.phase !== 'fortress';
  const blocked = !!reason.value;
  const low = (price: number) => paid && p.mana < price;
  return (
    <div class="buildInfo glass towerActions">
      <div class="row">
        <Art sheet="defenses" n={t.kind} />
        <div class="grow">
          <h3>
            {defenses[t.kind].name} · {t.tier}/5
          </h3>
          <div class="honey">Built by {owner ?? 'departed ally'}</div>
          {t.twist !== undefined && (
            <div class="towerTwist" title={twists[t.twist].description}>
              {twists[t.twist].name}
            </div>
          )}
          {t.power !== undefined && (
            <div class="towerTwist" title={powers[t.power].description}>
              {powers[t.power].name}
            </div>
          )}
          <small>
            {fmt(t.damage)} damage · {t.kills} kills · {reachText(t)}
          </small>
          <Bar val={t.hp} max={t.maxHp} />
        </div>
      </div>
      <CoreActions t={t} p={p} s={s} blocked={blocked} />
      <NextTier t={t} quote={s.upgrades?.[t.id]} blocked={blocked || low(upgrade)} />
      {!t.temporary && (
        <div class="row wrap tight">
          {t.tier < 5 && (
            <Button
              disabled={blocked || low(upgrade)}
              title={low(upgrade) ? 'Not enough mana' : undefined}
              onClick={() => operation('upgrade')}
            >
              <kbd>{key('upgrade')}</kbd>Upgrade {paid && upgrade}
            </Button>
          )}
          <Button disabled={blocked} onClick={() => operation('target')}>
            <kbd>{key('target')}</kbd>
            {priorities[t.priority]}
          </Button>
          <Button
            disabled={blocked || !repair || low(repair)}
            title={!repair ? 'Already at full health' : low(repair) ? 'Not enough mana' : undefined}
            onClick={() => operation('reload')}
          >
            <kbd>{key('reload')}</kbd>
            {!repair ? 'Full HP' : paid ? 'Repair ' + repair : 'Repair'}
          </Button>
          <Button disabled={blocked} onClick={() => operation('relocate')}>
            <kbd>{key('relocate')}</kbd>Move
          </Button>
          {t.owner === p.id && (
            <Button disabled={blocked} onClick={() => operation('sell')}>
              <kbd>{key('sell')}</kbd>Sell {paid && sellValue(t)}
            </Button>
          )}
        </div>
      )}
      {reason.value && <b class="warn">{reason.value}</b>}
    </div>
  );
}
function RepairAll({ s, p }: { s: Snapshot; p: Player }) {
  const { damaged, count, cost } = repairQuote(s, p);
  if (!damaged) return null;
  const name = s.phase === 'combat' ? 'Repair nearby' : 'Repair all';
  return (
    <Button
      disabled={!count}
      title={count ? undefined : 'Not enough mana'}
      aria-label={name + ' · ' + damaged + ' damaged · ' + cost + ' mana'}
      onClick={() => repairAll(s, p)}
    >
      {building.value && <kbd>{key('reload')}</kbd>}
      {name} ({count < damaged ? count + '/' + damaged : damaged}){cost > 0 && ' ' + cost}
    </Button>
  );
}
export function BuildCard({ s, p }: { s: Snapshot; p: Player }) {
  const t = s.towers.find((x) => x.id === selectTower.value);
  if (t) return <TowerActions s={s} p={p} t={t} />;
  const m = s.towers.find((x) => x.id === moveTower.value);
  const kind = m?.kind ?? p.deck[p.active].defenses[buildSlot.value];
  const def = defenses[kind];
  const d = decor.value;
  return (
    <div class="buildInfo glass">
      <div class="row between">
        <h3>{d ? decorations[d.kind] : (m ? 'Move T' + m.tier + ' ' : '') + def.name}</h3>
        {!d && (
          <span class="aqua">
            {reachText(placementProfile(kind, pocket.value?.placement?.[buildSlot.value], m))}
          </span>
        )}
      </div>
      {!d && <p>{def.description}</p>}
      <div class="row tight wrap">
        <kbd>{padActive.value ? padKey(7) : key('fire')}</kbd> Place{' '}
        <kbd>{padActive.value ? padKey(6) : 'Wheel'}</kbd> Rotate{' '}
        {!padActive.value && (
          <>
            <kbd>{key('snap')}</kbd> Snap {snapGrid.value ? 'on' : 'off'}
          </>
        )}
      </div>
      <span class={reason.value ? 'warn' : 'aqua'}>{reason.value || 'Valid placement'}</span>
      {!d && !m && <RepairAll s={s} p={p} />}
    </div>
  );
}

function MapTools({ s, p, browsing }: { s: Snapshot; p: Player; browsing: boolean }) {
  const b = building.value,
    hq = s.phase === 'fortress';
  return (
    <>
      {!touchUI.value && (
        <Button onClick={toggleMap}>
          <kbd>{padActive.value ? padKey(8) : key('map')}</kbd>Return to hero
        </Button>
      )}
      {hq && (
        <>
          <Button onClick={() => openDirectory()}>Residents & rooms</Button>
          {browsing && <p>Select a portrait on the map to visit a resident.</p>}
        </>
      )}
      {!touchUI.value && (hq || s.phase === 'prep') && (s.activity ?? s.config.mode) !== 1 && (
        <Button aria-pressed={b} onClick={() => setBuild(!b)}>
          <kbd>{padActive.value ? padKey(2) : key('build')}</kbd>Remote build
        </Button>
      )}
      {!b && (hq || s.phase === 'prep') && <RepairAll s={s} p={p} />}
      <div class="grid">
        <Button aria-pressed={coverage.value} onClick={() => (coverage.value = !coverage.value)}>
          <Radar />
          Range
        </Button>
        <Button aria-pressed={heatmap.value} onClick={() => (heatmap.value = !heatmap.value)}>
          <Flame />
          Kills
        </Button>
      </div>
      {!touchUI.value && (
        <Button aria-pressed={drawing.value} onClick={() => (drawing.value = !drawing.value)}>
          <Pencil />
          {drawing.value ? 'Stop drawing' : 'Draw route'}
        </Button>
      )}
      <p>
        {drawing.value
          ? padActive.value
            ? `Hold ${padKey(7)} and draw with the right stick. Allies see the line for five seconds.`
            : 'Drag to draw. Allies see the line for five seconds.'
          : s.phase === 'postmatch'
            ? 'Check Party & loot for remaining equipment.'
            : touchUI.value
              ? 'Tap to ping. In Build, tap a spot to preview or a defense to manage it.'
              : `Use ${padActive.value ? padKey(7) : key('ping')} to ping. Select a defense to manage it.`}
      </p>
    </>
  );
}
function MapIntel({ s }: { s: Snapshot }) {
  const [layer, setLayer] = useState(0);
  const zone = battlefield(s.map, s.config.mode);
  return (
    <>
      {zone && s.phase !== 'postmatch' && (
        <>
          <h3>Route control</h3>
          <p>{zone.mechanic}</p>
          <h3>Wave {s.wave}</h3>
          {s.forecast.map((count, i) =>
            count > 0 ? (
              <div class="row between" title={enemyById[i].counter}>
                <span>{enemyById[i].name}</span>
                <b>{count}</b>
              </div>
            ) : null,
          )}
          {s.bossCount ? (
            <span class="warn">
              {s.waveBoss != null ? maps[s.waveBoss].boss : zone.boss} ×{s.bossCount}
            </span>
          ) : null}
        </>
      )}
      {!!s.towers.length && (
        <>
          <Head>Defenses</Head>
          <div class="row between">
            <small>Elevation</small>
            <select value={layer} onChange={(e) => setLayer(+e.currentTarget.value)}>
              <option value={0}>All</option>
              <option value={1}>Ground</option>
              <option value={2}>Raised</option>
            </select>
          </div>
          {s.towers
            .filter((t) => layer === 0 || (layer === 2) === t.y > 0.1)
            .map((t) => (
              <div class="row tight">
                <Art sheet="defenses" n={t.kind} size={29} />
                <div class="grow">
                  <b>
                    {defenses[t.kind].name} · {t.tier}
                  </b>
                  <small>
                    Built by {s.players.find((m) => m.id === t.owner)?.name ?? t.ownerName ?? 'departed ally'}
                  </small>
                  <small>
                    {fmt(t.damage)} damage · {t.kills} kills
                  </small>
                </div>
              </div>
            ))}
        </>
      )}
    </>
  );
}
function MapRewards({ s, p }: { s: Snapshot; p: Player }) {
  const zone = battlefield(s.map, s.config.mode),
    data = pocket.value;
  return (
    <>
      {zone && (
        <>
          <Head>Run rewards</Head>
          <Purse balances={{ gold: data?.pending?.gold, essence: data?.pending?.essence }} />
          <small>
            {data?.secured?.count ?? data?.banked.length ?? 0} banked · {data?.protectedId ? 1 : 0} protected
            · {Math.max(0, (data?.risk.length ?? 0) - (data?.protectedId ? 1 : 0))} at risk
          </small>
        </>
      )}
      {zone && data && data.drops.length > 0 && (
        <FloorLoot p={p} info={data} difficulty={s.config.difficulty} />
      )}
      {data?.risk.map((l) => {
        const g = previewLoot(me(), l, s.config.difficulty);
        return (
          <button
            class="listrow"
            onClick={() => send({ type: 'protect', id: l.id })}
            aria-pressed={data.protectedId === l.id}
          >
            <ItemArt gear={g} size={30} />
            <span>
              {g.name}
              <small>{data.protectedId === l.id ? 'Protected' : 'Protect'}</small>
            </span>
          </button>
        );
      })}
      {modes[s.activity ?? s.config.mode].risk && s.phase === 'prep' && s.wave > 1 && (
        <Button
          accent="teal"
          onClick={() =>
            ask(
              'Extract now?',
              'Bank this run’s rewards and leave the fight. Allies can continue.',
              'Extract',
              () => send({ type: 'extract' }),
            )
          }
        >
          Extract
        </Button>
      )}
    </>
  );
}
function MapParty({ s, p }: { s: Snapshot; p: Player }) {
  const data = pocket.value;
  return (
    <div class="scroll stack">
      {(s.activity ?? s.config.mode) !== 1 && (
        <div class="row between honey">
          <b>{s.players.length > 1 ? 'Shared DU' : 'Defense Units'}</b>
          <b>{s.du} remaining</b>
        </div>
      )}
      {s.players.map((m) => (
        <div class="row">
          <Art sheet="heroes" n={m.deck[m.active].classId} />
          <div class="grow">
            <b>
              {m.name}
              {m.id === p.id ? ' · You' : ''}
            </b>
            <small>
              {!m.connected ? (
                <Reconnecting id={m.id} />
              ) : m.state === 'extracted' ? (
                'Extracted'
              ) : (
                <>
                  {s.phase !== 'postmatch' && m.mana + ' mana'}
                  {s.phase === 'prep' && ' · '}
                  {(s.phase === 'prep' || s.phase === 'postmatch') && (m.ready ? 'Ready' : 'Waiting')}
                </>
              )}
            </small>
          </div>
        </div>
      ))}
      {data?.bonuses.map((b) => (
        <small class="aqua">{b}</small>
      ))}
      <HeldBoons />
      <HeldBurdens />
      <MapRewards s={s} p={p} />
    </div>
  );
}

export function Tactical({ s, p, children }: { s: Snapshot; p: Player; children: ComponentChildren }) {
  const zone = battlefield(s.map, s.config.mode),
    b = building.value,
    hq = s.phase === 'fortress';
  const touch = touchUI.value;
  const dock = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const right = dock.current;
    if (touch || !right) return;
    // Read the CSS layout only when the HUD or its docks change size.
    // The safe width can be much smaller than the monitor.
    const measure = () => {
      tacticalGap.value = Math.max(0, 2 * right.getBoundingClientRect().left - innerWidth);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(right);
    observer.observe(right.parentElement!);
    measure();
    return () => {
      observer.disconnect();
      tacticalGap.value = 0;
    };
  }, [touch]);
  const browsing = hq && !b && !decor.value && !drawing.value;
  return (
    <>
      {touch && <TouchMap s={s} />}
      {browsing && (
        <div class="residentPins">
          {npcs.map((person, i) => (
            <button
              class="residentPin"
              data-chamber={
                i === FacilityId.Outskirts ? 'left' : i === FacilityId.PortalChamber ? 'right' : undefined
              }
              aria-label={'Visit ' + person.name}
              title={person.name + ' · ' + person.role}
              onClick={() => approachResident(i)}
            >
              <Art sheet="residents" n={i} />
              <span>
                {i === FacilityId.Outskirts || i === FacilityId.PortalChamber
                  ? person.name
                  : residentRoomName(i)}
              </span>
            </button>
          ))}
        </div>
      )}
      <Panel class="mapPanel mapLeft" title="Tactical map" kicker={zone?.name || 'Headquarters'}>
        {!hq && children}
        <div class="scroll stack">
          <MapTools s={s} p={p} browsing={browsing} />
          <MapIntel s={s} />
        </div>
      </Panel>
      <div ref={dock} class="mapDock">
        <Panel class="mapPanel mapRight" title={browsing ? 'Residents' : 'Party'}>
          {browsing ? (
            <div class="scroll stack quickVisits">
              {residentDirectory.map((i) => (
                <button class="row" onClick={() => approachResident(i)}>
                  <Art sheet="residents" n={i} />
                  <div class="grow">
                    <b>{npcs[i].name}</b>
                    <small>{residentRoomName(i)}</small>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <MapParty s={s} p={p} />
          )}
        </Panel>
        {(b || decor.value) && <BuildCard s={s} p={p} />}
        {b && (
          <div class="mapTools glass">
            <Supplies s={s} p={p} />
            <AbilityTray player={p} />
          </div>
        )}
      </div>
    </>
  );
}
