import { finds, marks } from '../../../../packages/content/frontier/finds';
import { mountAvailable, circuitWins } from '../../../../packages/content/frontier/circuits';
import { HZ } from '../../../../packages/sim/move';
import { ChessKnight, Compass, MapPin, MoveRight, X } from 'lucide-preact';
import type { Estate } from '../../../../packages/content/frontier/estate';
import { terrainSeed, field, biomes, type Cell } from '../../../../packages/content/frontier/land';
import { tales } from '../../../../packages/content/frontier/tales';
import { trailGoal } from '../../../../packages/content/frontier/trails';
import { mounts } from '../../../../packages/content/frontier/roads';
import { castleRules } from '../../../../packages/content/frontier/rules';
import { invested } from '../../../../packages/content/frontier/economy';
import { metres } from '../../../../packages/content/frontier/placement';
import { seekingLand } from '../../play/wayfinding';
import { fieldMap, showField, startSite, findLand } from '../../play/frontier';
import { chosenMount, review } from '../../play/fieldActions';
import { me, pocket } from '../../store';
import { fieldPending, frontier } from '../../net';
import { Button, IconButton, fmt } from '../common';
import type { FieldProps } from '../frontier';

function SealProgress({ e }: { e: Estate }) {
  const bits = e.seals;
  if (!bits) return null;
  const missing = finds.filter((_, k) => !(bits & (1 << k))).map((q) => q.name);
  return (
    <p>
      <b>
        {marks(bits)}/{finds.length} seals
      </b>
      <br />
      {e.rewards.includes('cartography')
        ? 'Cartographer’s table unlocked'
        : 'Look for ' + missing.join(' · ')}
    </p>
  );
}
export function Travel({ s, p, e }: FieldProps & { e: Estate }) {
  const c = e.castle,
    location = c ?? e.ruins;
  const cost = c ? Math.ceil(invested(c) * castleRules.relocation) : 0;
  const hours = Math.max(0, Math.ceil((e.relocated + castleRules.moveCooldown - s.frontier!.now) / 3600000));
  const info = pocket.value?.frontier;
  const locked = !!info?.active || !!info?.combat || !!fieldPending.value || p.state !== 'alive';
  const station = (to: string, name: string, q: Cell, remove = false) => (
    <div key={to} class="row between">
      <Button
        class="grow"
        disabled={locked}
        onClick={() => frontier({ type: 'travel', to }, () => showField())}
      >
        <MapPin />
        {name} · {Math.round(metres(p, q))} m
      </Button>
      {remove && (
        <IconButton
          title={'Forget ' + name}
          disabled={locked || p.riding != null}
          onClick={() =>
            review('Forget ' + name + '?', 'Visit this place on foot to unlock it again.', 'Forget', () =>
              frontier({ type: 'forget', site: to, confirm: true }),
            )
          }
        >
          <X />
        </IconButton>
      )}
    </div>
  );
  const nearby = [...e.waypoints].sort((a, b) => metres(p, a) - metres(p, b));
  return (
    <>
      <h3>Fast travel</h3>
      {locked && <p>Leave combat and finish your siege before traveling.</p>}
      {!location && (
        <Button disabled={locked} onClick={findLand}>
          <Compass />
          {seekingLand(p.id) ? 'Dismiss land guide' : 'Find open land'}
        </Button>
      )}
      {location && station('home', c ? 'Your castle' : 'Your ruins', location)}
      {station('outskirts', 'Greenvale crossroads', field.spawn)}
      {nearby.map((q) => station(q.id, q.name + ' · ' + biomes[q.biome].name, q, true))}
      {!nearby.length && <p>Visit a waystone or settlement on foot to add it here. Travel is free.</p>}
      <Button
        onClick={() => {
          showField();
          fieldMap();
        }}
      >
        <Compass />
        Local map
      </Button>
      <SealProgress e={e} />
      {e.errands?.map((task) => (
        <p key={task.village.id}>
          <b>{tales[task.village.biome].title}</b>
          <br />
          {trailGoal(terrainSeed(s.frontier!.land), task).text}
        </p>
      ))}
      <h3>Mounts</h3>
      {mounts.map(({ name }, mount) => (
        <Button
          key={name}
          disabled={locked || !mountAvailable(e, mount) || (p.riding != null && mount !== p.riding)}
          accent={chosenMount.value === mount ? 'teal' : ''}
          onClick={() =>
            frontier({ type: 'ride', mount: p.riding == null ? mount : null }, () => {
              chosenMount.value = mount;
              showField();
            })
          }
        >
          <ChessKnight />
          {p.riding === mount ? 'Dismount' : name}
          {!mountAvailable(e, mount) && ' · ' + circuitWins(e) + ' / ' + biomes.length + ' trials'}
        </Button>
      ))}
      <p>
        Find the flag by each village stable. Ride through the gold gates, then record your time at the flag.
      </p>
      {e.rides?.map(
        (q, i) =>
          q && (
            <small key={i}>
              {tales[i].home} · {(q.ticks / HZ).toFixed(2)} s · {mounts[q.mount].name}
            </small>
          ),
      )}
      {c && (
        <>
          <h3>Relocate your castle</h3>
          <p>
            Travel to a new site first. Preview your entire castle there before releasing the old land.
            Builders, production, upgrades and damage move with you.
          </p>
          <Button
            disabled={locked || p.riding != null || hours > 0 || me().money.gold < cost}
            onClick={() => startSite('relocate')}
          >
            <MoveRight />
            {hours ? 'Available in ' + hours + ' h' : 'Survey new site · ' + fmt(cost) + ' gold'}
          </Button>
        </>
      )}
    </>
  );
}
