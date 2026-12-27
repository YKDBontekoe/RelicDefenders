import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Flame, Gem, Pencil, Radar, Shield } from 'lucide-preact';
import { abilities, defenses, enemies, maps, modes, pets, priorities, npcs } from '../../../packages/content';
import { decorations, previewLoot, rooms } from '../../../packages/progression';
import type { Snapshot, Player, Tower } from '../../../packages/sim/types';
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
  selectTower,
  setBuild,
  slot,
  slotKeys,
  snapGrid,
  toggleMap,
} from '../play/controls';
import { send } from '../net';
import { FloorLoot } from './pickup';
import { approachResident, openDirectory } from '../play/visits';
import { Art, Bar, Button, Head, ItemArt, Panel, Purse, fmt } from './common';
import { placementProfile, reachText } from '../play/defensePlacement';
import { touchUI } from '../play/touchViewport';
import { TouchMap } from './touch';

export function Supplies({ p }: { p: Player }) {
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
      <span class="honey" title="Defense units">
        <Shield /> {p.du} DU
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
            const item = i === 5 ? pets[id] : abilities[id];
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

function TowerActions({ t, p }: { t: Tower; p: Player }) {
  return (
    <div class="buildInfo glass towerActions">
      <div class="row">
        <Art sheet="defenses" n={t.kind} />
        <div class="grow">
          <h3>
            {defenses[t.kind].name} · {t.tier}/5
          </h3>
          <small>
            {fmt(t.damage)} damage · {t.kills} kills · {reachText(t)}
          </small>
          <Bar val={t.hp} max={t.maxHp} />
        </div>
      </div>
      {t.owner === p.id && !t.temporary && (
        <div class="row wrap tight">
          {t.tier < 5 && (
            <Button onClick={() => operation('upgrade')}>
              <kbd>{key('upgrade')}</kbd>Upgrade {improveCost(t)}
            </Button>
          )}
          <Button onClick={() => operation('target')}>
            <kbd>{key('target')}</kbd>
            {priorities[t.priority]}
          </Button>
          <Button onClick={() => operation('reload')}>
            <kbd>{key('reload')}</kbd>Repair {repairCost(t, p)}
          </Button>
          <Button onClick={() => operation('relocate')}>
            <kbd>{key('relocate')}</kbd>Move
          </Button>
          <Button onClick={() => operation('sell')}>
            <kbd>{key('sell')}</kbd>Sell {sellValue(t)}
          </Button>
        </div>
      )}
      {reason.value && <b class="warn">{reason.value}</b>}
    </div>
  );
}
export function BuildCard({ s, p }: { s: Snapshot; p: Player }) {
  const t = s.towers.find((x) => x.id === selectTower.value);
  if (t) return <TowerActions p={p} t={t} />;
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
    </div>
  );
}

function ShareUnits({ p, allies }: { p: Player; allies: Player[] }) {
  const [amount, setAmount] = useState('5');
  const [recipient, setRecipient] = useState('');
  const other = allies.find((a) => a.id === recipient) ?? allies[0];
  const limit = Math.min(500, p.du);
  const qty = Math.min(Number(amount), limit);
  const valid = qty > 0 && Number.isInteger(qty);
  if (!other || limit < 1) return null;
  return (
    <div class="shareUnits">
      <label for="give-units">Share defense units</label>
      <select
        id="give-units"
        aria-label="Transfer to"
        value={other.id}
        onChange={(e) => setRecipient(e.currentTarget.value)}
      >
        {allies.map((ally) => (
          <option value={ally.id} key={ally.id}>
            {ally.name}
          </option>
        ))}
      </select>
      <input
        type="number"
        aria-label="Defense units to offer"
        min={1}
        max={limit}
        value={amount === '' ? '' : qty}
        onInput={(e) => setAmount(e.currentTarget.value)}
      />
      <Button
        disabled={!valid}
        title={'Offer ' + qty + ' DU to ' + other.name}
        onClick={() => valid && send({ type: 'offerDU', amount: qty, to: other.id })}
      >
        Offer DU
      </Button>
    </div>
  );
}

export function Tactical({ s, p, children }: { s: Snapshot; p: Player; children: ComponentChildren }) {
  const data = pocket.value,
    zone = maps[s.map],
    b = building.value,
    hq = s.phase === 'fortress';
  const browsing = hq && !b && !decor.value && !drawing.value;
  const [layer, setLayer] = useState(0);
  const allies = s.players.filter((m) => m.id !== p.id && m.connected && m.state !== 'extracted');
  return (
    <>
      {touchUI.value && <TouchMap s={s} />}
      {browsing && (
        <div class="residentPins">
          {npcs.map((person, i) => (
            <button
              class="residentPin"
              aria-label={'Visit ' + person.name}
              title={person.name + ' · ' + person.role}
              onClick={() => approachResident(i)}
            >
              <Art sheet="residents" n={i} />
              <span>{rooms[i]}</span>
            </button>
          ))}
        </div>
      )}
      <Panel class="mapPanel mapLeft" title="Tactical map" kicker={zone?.name || 'Headquarters'}>
        {!hq && children}
        <div class="scroll stack">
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
          {!touchUI.value && s.phase !== 'combat' && (s.activity ?? s.config.mode) !== 1 && (
            <Button aria-pressed={b} onClick={() => setBuild(!b)}>
              <kbd>{padActive.value ? padKey(2) : key('build')}</kbd>Remote build
            </Button>
          )}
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
              : touchUI.value
                ? 'Tap to ping. In Build, tap a spot to preview or a defense to manage it.'
                : `Use ${padActive.value ? padKey(7) : key('ping')} to ping. Select a defense to manage it.`}
          </p>
          {zone && (
            <>
              <h3>Route control</h3>
              <p>{zone.mechanic}</p>
              <h3>Wave {s.wave}</h3>
              {s.forecast.map((count, i) =>
                count > 0 ? (
                  <div class="row between" title={enemies[i].counter}>
                    <span>{enemies[i].name}</span>
                    <b>{count}</b>
                  </div>
                ) : null,
              )}
              {s.bossCount ? (
                <span class="warn">
                  {zone.boss} ×{s.bossCount}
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
                        {fmt(t.damage)} damage · {t.kills} kills
                      </small>
                    </div>
                  </div>
                ))}
            </>
          )}
        </div>
      </Panel>
      <div class="mapDock">
        <Panel class="mapPanel mapRight" title={browsing ? 'Residents' : 'Party'}>
          {browsing ? (
            <div class="scroll stack quickVisits">
              {npcs.map((person, i) => (
                <button class="row" onClick={() => approachResident(i)}>
                  <Art sheet="residents" n={i} />
                  <div class="grow">
                    <b>{person.name}</b>
                    <small>{rooms[i]}</small>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <>
              <div class="scroll stack">
                {s.players.map((m) => (
                  <div class="row">
                    <Art sheet="heroes" n={m.deck[m.active].classId} />
                    <div class="grow">
                      <b>
                        {m.name}
                        {m.id === p.id ? ' · You' : ''}
                      </b>
                      <small>{m.connected ? m.mana + ' mana · ' + m.du + ' DU' : 'Reconnecting'}</small>
                    </div>
                  </div>
                ))}
                {(s.activity ?? s.config.mode) !== 1 && <ShareUnits p={p} allies={allies} />}
                {data?.bonuses.map((b) => (
                  <small class="aqua">{b}</small>
                ))}
                {data?.offers.map((o) => (
                  <div class="stack">
                    <b>
                      {s.players.find((m) => m.id === o.from)?.name} offers {o.amount} DU
                    </b>
                    <div class="grid">
                      {[true, false].map((accept) => (
                        <Button onClick={() => send({ type: 'acceptDU', from: o.from, accept })}>
                          {accept ? 'Accept' : 'Decline'}
                        </Button>
                      ))}
                    </div>
                  </div>
                ))}
                {zone && (
                  <>
                    <Head>Run rewards</Head>
                    <Purse balances={{ gold: data?.pending?.gold, essence: data?.pending?.essence }} />
                    <small>
                      {data?.secured?.count ?? data?.banked.length ?? 0} banked · {data?.protectedId ? 1 : 0}{' '}
                      protected · {Math.max(0, (data?.risk.length ?? 0) - (data?.protectedId ? 1 : 0))} at
                      risk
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
              </div>
            </>
          )}
        </Panel>
        {(b || decor.value) && <BuildCard s={s} p={p} />}
        {b && (
          <div class="mapTools glass">
            <Supplies p={p} />
            <AbilityTray player={p} />
          </div>
        )}
      </div>
    </>
  );
}
