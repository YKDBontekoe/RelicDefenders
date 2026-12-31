import { useMemo, useState } from 'preact/hooks';
import { Coins, Heart, Swords, Wrench } from 'lucide-preact';
import { difficultyName, pets, twists } from '../../../../packages/content';
import { challenges, siegeRules } from '../../../../packages/content/frontier/siege';
import type { Castle } from '../../../../packages/content/frontier/estate';
import { repairReach } from '../../../../packages/content/frontier/services';
import { castleRules, specification } from '../../../../packages/content/frontier/rules';
import { emergencyQuote, prepaidRepairs, openDamage } from '../../../../packages/content/frontier/economy';
import { previewLoot, portalBonus, dropExtras, regions, runeTypes } from '../../../../packages/progression';
import { tiers } from '../../../../packages/progression/catalog';
import type { AssaultView, FrontierPocket, Player, Spoils } from '../../../../packages/sim/types';
import { me } from '../../store';
import { finishWave } from '../../play/fieldActions';
import { fieldPending, frontier } from '../../net';
import { showField } from '../../play/frontier';
import { Bar, Button, fmt, ItemArt, timer } from '../common';
import { waveCountdown } from '../../play/siegeChart';
import { ScoutingReport } from './scouting';
import { replacement } from '../../play/fieldPlans';
import { PageTurn } from './parts';

type Battle = { b: AssaultView; info: FrontierPocket; p: Player };
export function countdown(b: AssaultView) {
  return waveCountdown(b, timer);
}
function Choices({ b, info, p }: Battle) {
  if (b.combat || p.id !== b.owner) return null;
  const gold = info.spoils?.gold ?? 0;
  function secure() {
    if (finishWave(true)) showField();
  }
  function next() {
    if (finishWave(false)) showField();
  }
  return (
    <div class="row wrap siegeChoices">
      <Button accent="gold" disabled={!!fieldPending.value} onClick={secure}>
        <Coins />
        Cash out · {fmt(gold)} gold
      </Button>
      <Button accent="red" disabled={!!fieldPending.value} onClick={next}>
        <Swords />
        Continue · +{fmt(b.nextGold)} gold
      </Button>
    </div>
  );
}
function extras(pool: Spoils, difficulty: number) {
  const found = new Map<string, number>();
  function add(name: string, count: number) {
    if (count) found.set(name, (found.get(name) ?? 0) + count);
  }
  for (const core of pool.cores ?? []) add(twists[core.twist].name, 1);
  for (const item of pool.loot) {
    const roll = dropExtras(item, difficulty, !!item.roll?.signature);
    add(regions[item.map], roll.materials);
    if (roll.egg >= 0) add(pets[roll.egg].name + ' egg', 1);
    if (roll.rune >= 0) add(runeTypes[roll.rune].name + ' rune', 1);
  }
  return [...found].map(([name, n]) => fmt(n) + ' × ' + name).join(' · ');
}
export function Treasure({
  pool,
  difficulty,
  secured = false,
}: {
  pool: Spoils;
  difficulty: number;
  secured?: boolean;
}) {
  const bonus = portalBonus(me(), pool.gold);
  const items = useMemo(() => extras(pool, difficulty), [pool, difficulty]);
  const [page, turn] = useState(0);
  const current = Math.min(page, Math.max(0, Math.ceil(pool.loot.length / 20) - 1));
  return (
    <>
      <div class="row wrap between">
        <h3>{secured ? 'Your secured rewards' : 'Your unclaimed rewards'}</h3>
        <span>
          {pool.waves} eligible {pool.waves === 1 ? 'wave' : 'waves'}
        </span>
      </div>
      <div class="fieldStats">
        {[
          ['Gold', pool.gold],
          ['Essence', pool.essence],
          ['XP', pool.xp],
          ['Rift Crystals', pool.crystals],
          ['Crown Shards', pool.shards],
          ['Valor', pool.valor],
        ].map(([k, n]) => (
          <div key={k}>
            <small>{k}</small>
            <b>{fmt(Number(n))}</b>
          </div>
        ))}
      </div>
      {!!bonus && <small>Portal Chamber bonus · +{fmt(bonus)} gold</small>}
      {items && <small>{items}</small>}
      {pool.plans.length > 0 && (
        <div class="honey">Designs · {pool.plans.map((kind) => specification({ kind }).name).join(', ')}</div>
      )}
      {secured && pool.loot.length > 0 && <small>Gear rolls include items sent to auto-salvage.</small>}
      {pool.loot.length > 0 && (
        <div class="fieldCatalog">
          {pool.loot.slice(current * 20, current * 20 + 20).map((q) => {
            const g = previewLoot(me(), q, difficulty),
              tier = tiers[g.tier];
            return (
              <div class="fieldLine row" key={q.id}>
                <ItemArt gear={g} size={36} />
                <span>
                  {g.name}
                  <small style={{ color: tier.color }}> · {tier.name}</small>
                </span>
              </div>
            );
          })}
        </div>
      )}
      <PageTurn page={current} count={pool.loot.length} onPage={turn} />
    </>
  );
}
function Expenses({ info, b }: { info: FrontierPocket; b: AssaultView }) {
  const castle = info.estate.castle!;
  const profile = me();
  const lost = useMemo(() => castle.lost.map((item) => replacement(item, profile)), [castle.lost, profile]);
  const q = info.expenses;
  if (!q || !info.spoils) return null;
  const restore = lost.reduce<number>((sum, n) => sum + (n ?? 0), 0);
  const net = info.spoils.gold - q.repairs - q.replacements - q.discounted - restore;
  return (
    <>
      <h3>Cost of the siege</h3>
      <div class="fieldStats">
        <div>
          <small>Pieces lost</small>
          <b>{b.destroyed}</b>
        </div>
        <div>
          <small>Repairs after payout</small>
          <b>{fmt(q.discounted)} gold</b>
        </div>
        <div>
          <small>Replacements</small>
          <b>{fmt(restore)} gold</b>
        </div>
        <div>
          <small>Estimated net</small>
          <b>{fmt(net)} gold</b>
        </div>
      </div>
      <p>
        Includes {fmt(q.repairs + q.replacements)} gold already spent on repairs and replacements this run.
        The estimate covers all outstanding damage and available replacements.
      </p>
    </>
  );
}
function Emergency({ b, c, p }: { b: AssaultView; c: Castle; p: Player }) {
  const [limit, more] = useState(8);
  if (b.risks.includes('noRepairs')) return <p>Repairs are disabled by your challenge.</p>;
  if (p.state !== 'alive') return null;
  const prepaid = prepaidRepairs(c);
  const damaged = [c, ...c.parts].filter(
    (q) =>
      q.hp > 0 &&
      openDamage(q, prepaid.get(typeof q.id === 'number' ? q.id : 0)) > 0 &&
      !('kind' in q && q.unfinished) &&
      repairReach(c, p, 'kind' in q ? q : undefined),
  );
  return (
    <>
      <h3>Emergency repairs</h3>
      <p>
        Stay within {castleRules.repairReach} m. Repairs cost twice the usual rate. New damage needs another
        order. Moving, attacking or taking damage interrupts the work.
      </p>
      {b.channel ? (
        <Button onClick={() => frontier({ type: 'emergency', part: null })}>Stop repairing</Button>
      ) : (
        damaged.slice(0, limit).map((q) => {
          const id = typeof q.id === 'number' ? q.id : 0;
          const quote = emergencyQuote(c, q);
          return (
            <Button
              key={id}
              onClick={() => frontier({ type: 'emergency', part: id, limit: quote.cost }, () => showField())}
            >
              <Wrench />
              {'kind' in q ? specification(q).name : 'Castle core'} · {q.hp} / {q.maxHp} HP · up to{' '}
              {quote.cost} gold · {quote.duration} s
            </Button>
          );
        })
      )}
      {!damaged.length && <p>No additional damage to repair within reach.</p>}
      {damaged.length > limit && <Button onClick={() => more(limit + 8)}>Show more</Button>}
    </>
  );
}
export function BattleDetails({ b, p, info }: Battle) {
  const owner = b.owner === p.id;
  const castle = owner ? info.estate.castle : undefined;
  return (
    <>
      <div class="fieldBand">
        <div class="grow stack tight">
          <span class="kicker">
            {difficultyName(b.difficulty)} · {b.multiplier}× rewards
          </span>
          <h3>
            {b.combat
              ? 'Wave ' + b.wave + ' · ' + b.enemies + ' remaining'
              : 'Wave ' + b.wave + ' cleared · ' + countdown(b)}
          </h3>
          {castle && (
            <Bar val={castle.hp} max={castle.maxHp}>
              Core · {fmt(castle.hp)} / {fmt(castle.maxHp)} HP
            </Bar>
          )}
        </div>
        {!b.combat && <Choices b={b} info={info} p={p} />}
      </div>
      {!b.combat && (
        <strong class="fieldError">
          The next wave starts when preparation ends. If the core falls, everyone loses the entire haul.
        </strong>
      )}
      {!b.combat && castle && (
        <div class="row wrap">
          <Button onClick={() => showField('Repairs')} disabled={b.risks.includes('noRepairs')}>
            Repair and replace
          </Button>
          <Button onClick={() => showField('Construction')} disabled={b.risks.includes('noBuilding')}>
            Build
          </Button>
          <Button onClick={() => showField('Defenses')} disabled={b.risks.includes('noBuilding')}>
            Defenses
          </Button>
        </div>
      )}
      {owner && b.combat && castle && <Emergency c={castle} p={p} b={b} />}
      {castle && !b.combat && <Expenses info={info} b={b} />}
      {info.spoils && <Treasure pool={info.spoils} difficulty={b.difficulty} />}
      <ScoutingReport
        plan={b.scouting}
        wave={b.wave + Number(!b.combat)}
        risks={b.risks}
        difficulty={b.difficulty}
      />
      <h3>Defenders · {b.participants.length}</h3>
      {b.participants.map((q) => (
        <div key={q.id} class="row between">
          <b>
            {q.name} · {q.id === b.owner ? 'Owner' : 'Helper'}
            {!q.online && ' · Offline'}
          </b>
          <span class="row">
            <Heart />
            {q.lives}
          </span>
        </div>
      ))}
      {!owner && (
        <p>
          Help with damage, control or support to earn your own {siegeRules.helperRate * 100}% share on each
          wave. Only the owner can cash out.
        </p>
      )}
      {b.risks.map((k) => (
        <div key={k}>
          <b>{challenges[k].name} · </b>
          {challenges[k].description}
        </div>
      ))}
    </>
  );
}
