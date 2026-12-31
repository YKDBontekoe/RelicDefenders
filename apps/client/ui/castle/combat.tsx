import { useEffect } from 'preact/hooks';
import { signal } from '@preact/signals';
import { ChevronLeft, ChevronRight, Heart, Swords, X } from 'lucide-preact';
import { difficultyName, maps } from '../../../../packages/content';
import {
  challenges,
  compass,
  siegeBearing,
  formationSeed,
  scout,
  siegeMultiplier,
  siegeRules,
  waveGold,
} from '../../../../packages/content/frontier/siege';
import type { Holding, SiegeRecord, Estate } from '../../../../packages/content/frontier/estate';
import { invested, repairBalance } from '../../../../packages/content/frontier/economy';
import type { AssaultView, FrontierPocket } from '../../../../packages/sim/types';
import { resultWave } from '../../play/siegeChart';
import { observing, viewpoints, cycleView } from '../../play/fieldSpectator';
import { toggleMap } from '../../play/controls';
import { construction, showField } from '../../play/frontier';
import {
  adjustRank,
  conditions,
  rankChoice,
  castOff,
  scouting,
  finishWave,
  reviewOrder,
} from '../../play/fieldActions';
import { fieldPending } from '../../net';
import { key, padActive, padKey, settings } from '../../settings';
import { fieldButtons } from '../../play/fieldPad';
import { fmt } from '../common';
import type { FieldProps } from '../frontier';
import { countdown } from './decision';
import './siege.css';

const dismissed = signal('');
type Action = FieldProps & { b: AssaultView; info: FrontierPocket; c: Holding };
function Outcome({ record: r }: { record: SiegeRecord }) {
  useEffect(() => {
    const timer = setTimeout(() => {
      dismissed.value = r.id;
    }, 9500);
    return () => clearTimeout(timer);
  }, [r.id]);
  if (dismissed.value === r.id) return null;
  return (
    <div class={'trailArrival siegeResult' + (r.lost ? ' loss' : '')} role="status">
      <strong>
        {r.lost ? 'Core destroyed · Wave ' + resultWave(r) : r.gold ? 'Rewards secured' : 'Siege ended'}
      </strong>
      <span>
        {r.lost
          ? 'Unclaimed rewards lost · Ruins reserved for seven days'
          : 'Wave ' +
            r.wave +
            ' · ' +
            r.multiplier +
            '× · +' +
            fmt(r.gold) +
            ' gold · ' +
            r.destroyed +
            ' structures lost'}
      </span>
    </div>
  );
}
export function AtHorn({ s, e }: { e: Estate } & Pick<FieldProps, 's'>) {
  const c = e.castle;
  if (!c) return null;
  const difficulty = rankChoice.value,
    risks = conditions.value;
  const multiplier = siegeMultiplier(difficulty, risks);
  const plan = scout(formationSeed(s.config.seed, c, e.history.started), 1, difficulty, risks, 1);
  const repairs = repairBalance(c);
  const towers = c.parts.some((q) => q.defense && !q.unfinished);
  return (
    <div class="trailPrompt atHorn" role="group" aria-label="Prepare siege">
      <div class="trailRow">
        <button aria-label="Easier siege" disabled={!difficulty} onClick={() => adjustRank(-1)}>
          <ChevronLeft />
        </button>
        <strong>{difficultyName(difficulty)}</strong>
        <button aria-label="Harder siege" disabled={difficulty >= 10005} onClick={() => adjustRank(1)}>
          <ChevronRight />
        </button>
        <button title={risks.map((k) => challenges[k].name).join(' · ')} onClick={() => showField('Siege')}>
          <kbd>{padActive.value ? padKey(2) : key('target')}</kbd>
          {risks.length ? 'Challenges · ' + risks.length : 'Challenges'}
        </button>
      </div>
      <button class="scoutLink" aria-label="Scout approaches" onClick={toggleMap}>
        {plan.count} foes from {plan.bearings.map((k) => compass[k]).join(' / ')} · Solo · {multiplier}×
        rewards · +{fmt(waveGold(1, multiplier))} gold
      </button>
      <small>
        {Math.round((100 * c.hp) / c.maxHp)}% core · {fmt(invested(c))} gold at risk
        {repairs > 0 && ' · ' + repairs + ' to repair'}
        {c.jobs.length > 0 && ' · ' + c.jobs.length + ' unfinished'}
        {!towers && ' · No defenses ready'}
      </small>
      <b class="fieldError">
        If the core falls, you lose the castle and all unclaimed rewards. Leaving won’t stop the siege.
      </b>
      <div class="trailRow">
        <button class="trailPrimary" onClick={castOff} disabled={!!fieldPending.value}>
          <kbd>{padActive.value ? padKey(0) : key('ready')}</kbd>Risk my castle
        </button>
        <button
          aria-label="Cancel siege"
          onClick={() => {
            scouting.value = false;
          }}
        >
          <X />
        </button>
      </div>
    </div>
  );
}
function Interval({ b, p, info }: Action) {
  const owner = b.owner === p.id;
  const shortcuts = !construction.value && !reviewOrder.value;
  const pad = padActive.value && fieldButtons(settings.value.pad.indexOf('ready'));
  return (
    <div class="siegeInterval">
      <small>
        {countdown(b)} · {b.scouting.count} from {b.scouting.bearings.map((k) => compass[k]).join(' / ')}
      </small>
      {owner ? (
        <div class="trailRow">
          <button
            class="trailPrimary"
            disabled={!!fieldPending.value || b.saving}
            onClick={() => finishWave(true)}
          >
            {shortcuts && <kbd>{key('ready')}</kbd>}Cash out · {fmt(info.spoils?.gold ?? 0)} gold
          </button>
          <button disabled={!!fieldPending.value || b.saving} onClick={() => finishWave(false)}>
            {shortcuts && <kbd>{pad ? padKey(pad.modifier) + ' + ' + padKey(pad.next) : key('rotate')}</kbd>}
            Risk all · +{fmt(b.nextGold)}
          </button>
        </div>
      ) : (
        <span>Only the owner can cash out</span>
      )}
    </div>
  );
}
function Status({ s, b, c, p, info }: Action) {
  const mine = b.participants.find((q) => q.id === p.id);
  const pending = info.spoils?.gold ?? 0;
  const stake = pending ? fmt(pending) + ' gold pending' : b.owner === p.id ? 'Castle at risk' : 'Defending';
  const boss = b.leader;
  const chief = boss && s.enemies.find((q) => q.id === boss.id && q.hp > 0 && !q.hidden);
  const struck = s.objectives.some((q) => q.x === c.x && q.z === c.z && q.hit > 0);
  const warnings = c.parts.filter((q) => q.hp < q.maxHp * siegeRules.warning).length;
  return (
    <>
      <button class="siegePanel" aria-label="Siege details" onClick={() => showField('Siege')}>
        <span>
          <Heart />
          {mine?.lives ?? 0}
        </span>
        <strong>
          Wave {b.wave}
          {b.combat ? '' : ' cleared'}
        </strong>
        <span>
          {b.combat ? (
            <>
              <Swords />
              {fmt(b.enemies)}
            </>
          ) : (
            Math.round((100 * c.hp) / c.maxHp) + '%'
          )}
        </span>
        <meter
          value={c.hp}
          aria-label="Core health"
          min={0}
          max={c.maxHp}
          low={c.maxHp * 0.25}
          high={c.maxHp * 0.55}
          optimum={c.maxHp}
        />
        {b.combat && (
          <small>
            {b.lastFoes
              ? 'Last ' +
                (b.lastFoes.length === 1 ? 'foe' : 'foes') +
                ' · ' +
                [...new Set(b.lastFoes.map((q) => compass[q.bearing]))].join(' / ')
              : b.scouting.bearings.map((k) => compass[k]).join(' / ')}{' '}
            · {b.multiplier}× · {stake}
          </small>
        )}
      </button>
      {boss && (
        <div class="siegeBoss">
          <b>
            {maps[boss.boss].boss}
            {chief && ' · ' + compass[siegeBearing(chief.x - c.x, chief.z - c.z)]}
          </b>
          <meter value={boss.hp} max={boss.maxHp} aria-label="Boss health" />
        </div>
      )}
      {b.combat && (
        <div class="siegeNotice">
          {struck
            ? 'Core under attack · ' + Math.ceil((100 * c.hp) / c.maxHp) + '%'
            : s.notice ||
              (warnings ? warnings + ' near collapse' : b.destroyed ? b.destroyed + ' destroyed' : '')}
        </div>
      )}
    </>
  );
}
function Watch({ s, p, b }: Action) {
  const views = viewpoints(s, p, b.id);
  const target = observing(views);
  if (!target) return null;
  return (
    <div class="trailPrompt">
      <small>{p.timer > 0 ? 'Returning in ' + Math.ceil(p.timer / 30) + ' s' : 'Spectating'}</small>
      <div class="trailRow">
        {views.length > 1 && (
          <button aria-label="Previous view" onClick={() => cycleView(views, -1)}>
            <kbd>{padActive.value ? padKey(4) : key('skill1')}</kbd>
            <ChevronLeft />
          </button>
        )}
        <strong>{target.name}</strong>
        {views.length > 1 && (
          <button aria-label="Next view" onClick={() => cycleView(views, 1)}>
            <ChevronRight />
            <kbd>{padActive.value ? padKey(5) : key('skill2')}</kbd>
          </button>
        )}
      </div>
    </div>
  );
}
export function SiegeHud({ s, p, info }: { info?: FrontierPocket } & FieldProps) {
  const b = s.frontier!.assaults.find((b) => b.id === info?.active);
  const c = b && s.frontier!.holdings.find((q) => q.owner === b.owner);
  if (!b || !info || !c) return info?.recent ? <Outcome record={info.recent} /> : null;
  const data = { s, p, b, c, info };
  return (
    <>
      <div class="skyBattle" role="region" aria-label="Siege">
        <Status {...data} />
        {!b.combat && <Interval {...data} />}
      </div>
      {p.state === 'dead' && <Watch {...data} />}
    </>
  );
}
