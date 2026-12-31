import { terrainSeed } from '../../../../packages/content/frontier/land';
import { Compass, Coins, Hammer, Crown, Wrench, X } from 'lucide-preact';
import { type Estate, type Castle as Keep } from '../../../../packages/content/frontier/estate';
import { castleRules, cores } from '../../../../packages/content/frontier/rules';
import { invested } from '../../../../packages/content/frontier/economy';
import { metres } from '../../../../packages/content/frontier/placement';
import { resultWave } from '../../play/siegeChart';
import { fieldTabs, fieldTab, showField, startSite, type FieldTab } from '../../play/frontier';
import { me, pocket } from '../../store';
import { reviewOrder, approve } from '../../play/fieldActions';
import { fieldPending } from '../../net';
import { Button, IconButton, Bar, fmt } from '../common';
import type { FieldProps } from '../frontier';
import { Catalog, Armory, Rates } from './build';
import { SiegeSetup } from './scouting';
import { BattleDetails, Treasure } from './decision';
import { Travel } from './travel';
import { Plans } from './blueprints';
import { CoreLevels, Builders, Production } from './operations';
import { Repairs } from './repairs';
import { StructureList } from './parts';
import './management.css';

type Info = FieldProps & { e: Estate };
function FirstClaim({ p, s, e }: Info) {
  const base = cores[0];
  return (
    <>
      <div class="fieldBand founding">
        <div class="grow stack">
          <span class="kicker">{e.ruins ? 'Reclaim your land' : 'Your first stronghold'}</span>
          <h2>{e.ruins ? 'Return to the ruins' : 'Found a castle'}</h2>
          <p>
            {e.ruins
              ? 'Your designs survived. This land is reserved until ' +
                new Date(e.ruins.ruinsUntil!).toLocaleDateString() +
                '.'
              : 'Choose open ground, then place your core. You can own one castle. Only you can spend gold here or start a siege.'}
          </p>
          <Rates seed={terrainSeed(s.frontier!.land)} x={p.x} z={p.z} />
          <div>
            <Button accent="gold" onClick={() => startSite('claim')}>
              <Compass />
              Survey land
            </Button>
          </div>
        </div>
      </div>
      <div class="fieldStats">
        {[
          ['Core price', base.cost + ' gold'],
          ['Build radius', base.radius + ' m'],
          ['Height', base.height + ' m'],
          ['Expansion', castleRules.reserve + ' m'],
        ].map(([label, value]) => (
          <div key={label}>
            <small>{label}</small>
            <b>{value}</b>
          </div>
        ))}
      </div>
      <p>
        Your builders keep working when you leave. During a siege, losing the core destroys the whole castle
        and all unclaimed rewards.
      </p>
    </>
  );
}
function Overview({ s, p, c }: Info & { c: Keep }) {
  const limit = cores[c.level - 1];
  const distance = Math.round(metres(p, c));
  return (
    <>
      <div class="fieldBand">
        <div class="grow stack tight">
          <span class="kicker">
            Level {c.level} · {distance} m away
          </span>
          <h3>Castle core</h3>
          <Bar val={c.hp} max={c.maxHp}>
            {fmt(c.hp)} / {fmt(c.maxHp)} HP
          </Bar>
          <Rates seed={terrainSeed(s.frontier!.land)} x={c.x} z={c.z} />
        </div>
        <Button onClick={() => showField('Construction')} accent="gold">
          <Hammer />
          Build
        </Button>
      </div>
      <div class="fieldStats">
        <div>
          <small>Investment</small>
          <b>{fmt(invested(c))} gold</b>
        </div>
        <div>
          <small>Territory</small>
          <b>{limit.radius} m</b>
        </div>
        <div>
          <small>Height</small>
          <b>{limit.height} m</b>
        </div>
        <div>
          <small>Defenses</small>
          <b>{c.parts.filter((q) => q.defense && !q.unfinished).length}</b>
        </div>
      </div>
      <div class="row wrap">
        <Button onClick={() => showField('Builders')}>
          <Hammer />
          {c.jobs.length} orders
        </Button>
        <Button onClick={() => showField('Repairs')}>
          <Wrench />
          {c.parts.filter((q) => q.hp < q.maxHp).length + Number(c.hp < c.maxHp)} damaged
        </Button>
        <Button onClick={() => showField('Upgrades')}>
          <Crown />
          Upgrade core
        </Button>
      </div>
      <StructureList s={s} p={p} castle={c} />
    </>
  );
}
function History({ e }: { e: Estate }) {
  const h = e.history;
  const recent = pocket.value?.frontier?.recent;
  const stats = [
    ['Highest wave cleared', h.best],
    ['Sieges', h.started],
    ['Cash-outs', h.secured],
    ['Defeats', h.defeats],
    ['Gold earned', h.earnings],
    ['Repairs', h.repairs],
    ['Rebuilding', h.rebuilt],
    ['Foes slain', h.kills],
    ['Bosses slain', h.bosses],
    ['Best multiplier', h.multiplier + '×'],
    ['Best net gold', h.profit],
  ];
  return (
    <>
      {recent && (
        <>
          <div class="row wrap between">
            <h3>
              {recent.lost ? 'Castle lost' : 'Last cash-out'} · Wave {resultWave(recent)}
            </h3>
            <span>
              {recent.multiplier}× · {recent.teammates.join(', ') || 'Solo'}
            </span>
          </div>
          {recent.received ? (
            <Treasure pool={recent.received} difficulty={recent.rank} secured />
          ) : (
            <small>{recent.lost ? 'Unclaimed rewards lost.' : 'No eligible waves this time.'}</small>
          )}
          <small>
            {recent.defeated} enemies · {recent.bosses} bosses · {recent.destroyed} structures destroyed
          </small>
        </>
      )}
      <h3>Your castle</h3>
      <div class="fieldStats">
        {stats.map(([name, value]) => (
          <div key={name}>
            <small>{name}</small>
            <b>{typeof value === 'number' ? fmt(value) : value}</b>
          </div>
        ))}
      </div>
      <h3>Recent sieges</h3>
      {!h.records.length && <p>No sieges yet. Start one at your castle core when your defenses are ready.</p>}
      {h.records.map((r) => (
        <div key={r.id} class="fieldLine">
          <div class="row between wrap">
            <b class={r.lost ? 'fieldError' : 'aqua'}>
              {r.lost ? 'Defeated' : 'Secured'} · Wave {resultWave(r)}
            </b>{' '}
            {new Date(r.date).toLocaleDateString()}
            <span class="honey">{fmt(r.gold)} gold</span>
          </div>
          <small>
            {r.defeated} enemies · {r.bosses} bosses · {r.multiplier}× · {r.teammates.join(', ') || 'Solo'}
          </small>
          <small>
            {fmt(r.repairs)} repairs · {fmt(r.rebuilt)} rebuilding · {fmt(r.gold - r.repairs - r.rebuilt)} net
            gold
          </small>
          {!!r.destroyedValue && (
            <small>
              Lost investment · {fmt(r.destroyedValue)} gold{r.lost ? ' including the core' : ''}
            </small>
          )}
        </div>
      ))}
    </>
  );
}
function Panel({ tab, ...props }: Info & { tab: FieldTab }) {
  const { e, s } = props,
    c = e.castle,
    now = s.frontier!.now;
  if (tab === 'Travel') return <Travel {...props} />;
  if (tab === 'History') return <History e={e} />;
  if (tab === 'Blueprints') return <Plans e={e} />;
  if (tab === 'Siege') {
    const info = pocket.value?.frontier;
    const b = s.frontier!.assaults.find((q) => q.id === info?.active);
    if (info && b) return <BattleDetails info={info} b={b} p={props.p} />;
    if (c) return <SiegeSetup {...props} />;
  }
  if (!c) return <FirstClaim {...props} />;
  switch (tab) {
    case 'Overview':
      return <Overview {...props} c={c} />;
    case 'Construction':
      return <Catalog estate={e} />;
    case 'Defenses':
      return <Armory />;
    case 'Builders':
      return <Builders e={e} now={now} />;
    case 'Production':
      return <Production c={c} seed={terrainSeed(s.frontier!.land)} now={now} />;
    case 'Repairs':
      return <Repairs c={c} now={now} builders={e.builders} />;
    case 'Upgrades':
      return <CoreLevels e={e} />;
    case 'Siege':
      return null;
  }
}
export function Management({ s, p }: FieldProps) {
  const e = pocket.value?.frontier?.estate;
  if (!e) return null;
  const tab = fieldTab.value ?? 'Overview';
  const activeRun = pocket.value?.frontier?.active;
  const available = (name: FieldTab) =>
    (name === 'Siege' && !!activeRun) ||
    !!e.castle ||
    ['Overview', 'Travel', 'Blueprints', 'History'].includes(name);
  const active = available(tab) ? tab : 'Overview';
  return (
    <div class="fieldMenu" role="complementary" aria-label="Castle management">
      <div class="fieldBook">
        <header>
          <select
            aria-label="Castle records"
            class="grow"
            value={active}
            onChange={(event) => showField(event.currentTarget.value as FieldTab)}
          >
            {fieldTabs.filter(available).map((q) => (
              <option key={q}>{q}</option>
            ))}
          </select>
          {!!fieldPending.value && <small>Saving…</small>}

          <strong class="row honey">
            <Coins />
            {fmt(me().money.gold)}
          </strong>
          <IconButton title="Close castle" onClick={() => showField()}>
            <X />
          </IconButton>
        </header>
        <section key={active} class="scroll">
          <div class="stack">
            <Panel tab={active} e={e} s={s} p={p} />
          </div>
        </section>
        {reviewOrder.value && <Review />}
      </div>
    </div>
  );
}
export function Review() {
  const q = reviewOrder.value;
  if (!q) return null;
  return (
    <div class="orderReview trailPrompt" role="alert">
      <strong>{q.title}</strong>
      <small>{q.description}</small>
      <div class="trailRow">
        <button
          onClick={() => {
            reviewOrder.value = undefined;
          }}
        >
          Cancel
        </button>
        <button disabled={!!fieldPending.value || !!q.preview?.issue} class="trailPrimary" onClick={approve}>
          {q.label}
        </button>
      </div>
    </div>
  );
}
