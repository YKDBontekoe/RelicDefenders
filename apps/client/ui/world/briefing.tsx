import { type WorldSetup, patch } from './setup';
import { Head, timer } from '../common';
import { BriefingRank } from '../rankings/standing';
import { TriangleAlert, ShieldCheck, Crown, Swords, Heart } from 'lucide-preact';
import { wavePlan } from '../../../../packages/content/assault';
import { ModeId } from '../../../../packages/content/ids';
import {
  maps,
  indoorMaps,
  enemyById,
  difficulties,
  heartstoneHp,
  modifiers,
} from '../../../../packages/content';
import { uniques } from '../../../../packages/progression';

export function WaveOutlook({ model }: { model: WorldSetup }) {
  const { actual, map, d, activity, limit } = model;
  const health = heartstoneHp(actual, map, d.difficulty);
  const seats = Math.max(activity.min, Math.min(activity.max, limit));
  const opening = wavePlan(actual, map, 1, d.difficulty, seats);
  return (
    <div class="waveOutlook" aria-live="polite" aria-atomic="true">
      <small title={'Opening wave for ' + seats + (seats === 1 ? ' player' : ' players')}>
        <Swords /> Wave 1 · {opening.count.toLocaleString('en-US')} troops
      </small>
      {health > 0 && (
        <small title="Starting health per Heartstone">
          <Heart /> Heartstone · {health.toLocaleString('en-US')} HP
        </small>
      )}
    </div>
  );
}

export function MissionBrief({ model }: { model: WorldSetup }) {
  const {
    activity,
    dailyRun,
    locked,
    d,
    cleared,
    map,
    indoor,
    actual,
    zone,
    terrain,
    state,
    switches,
    setSwitches,
    best,
    limit,
  } = model;
  return (
    <>
      <Head
        extra={
          <small class={'missionRisk ' + (activity.risk ? 'warn' : 'aqua')}>
            {activity.risk ? (
              <>
                <TriangleAlert /> Loot at risk
              </>
            ) : (
              <>
                <ShieldCheck /> Keep pickups
              </>
            )}
          </small>
        }
      >
        {dailyRun ? 'Today · ' : ''}
        {activity.name}
      </Head>
      {locked ? (
        <p class="campaignRule">{locked}</p>
      ) : d.mode === ModeId.Campaign ? (
        <p>
          {cleared
            ? 'Campaign complete here. Replay for loot and a faster time.'
            : 'Win to open ' +
              (maps[map + 1] ? maps[map + 1].name + ' and ' : '') +
              'this region in other modes.'}
        </p>
      ) : (
        <p>{indoor ? indoorMaps[map].briefing : activity.description}</p>
      )}
      {dailyRun && !locked && (
        <BriefingRank difficulty={d.difficulty} party={Math.min(4, Math.max(1, limit))} />
      )}
      <div class="missionMechanic">
        <strong>{actual === ModeId.Campaign || indoor ? zone.waves + ' waves' : 'Region tactic'}</strong>
        <p>{zone.mechanic}</p>
        {terrain && (
          <div class="scoutLevers">
            <small>{terrain.switches.length === 1 ? 'Preview switch' : 'Preview switches'}</small>
            {terrain.switches.map((_, i) => (
              <button
                type="button"
                key={i}
                aria-label={'Preview console ' + (i + 1)}
                aria-pressed={Boolean(state & (1 << i))}
                onClick={() => setSwitches(switches ^ (1 << i))}
              >
                {terrain.switches.length > 1 ? (i === 0 ? 'W · ' : 'E · ') : ''}
                {zone.choices[(state >> i) & 1]}
              </button>
            ))}
          </div>
        )}
      </div>
      <hr />
      <Head
        extra={
          <small class="honey" title="Signature item">
            {uniques[map].name}
          </small>
        }
      >
        <Crown /> {zone.boss}
      </Head>
      <p>{zone.counter}</p>
      <small class="rosterPreview">
        {zone.roster.map((i) => (
          <span title={enemyById[i].counter}>{enemyById[i].name}</span>
        ))}
      </small>
      <div class="difficultyText">
        <small>{difficulties[Math.min(difficulties.length - 1, d.difficulty)].description}</small>
        {best !== undefined && (
          <small>
            Best{' '}
            {([ModeId.Survival, ModeId.EndlessRift] as number[]).includes(d.mode)
              ? 'wave ' + best
              : timer(best)}
          </small>
        )}
      </div>
    </>
  );
}
export function Modifiers({ model }: { model: WorldSetup }) {
  const { dailyRun, d } = model;
  return (
    <>
      {modifiers.map((m, i) => (
        <button
          class="listrow"
          disabled={dailyRun}
          aria-pressed={d.modifiers.includes(i)}
          onClick={() =>
            patch({
              modifiers: d.modifiers.includes(i) ? d.modifiers.filter((id) => id !== i) : [...d.modifiers, i],
            })
          }
        >
          <div class="grow">
            <h3>{m.name}</h3>
            <small>{m.description}</small>
          </div>
          <b>{d.modifiers.includes(i) ? '◆' : '◇'}</b>
        </button>
      ))}
      <p>Each modifier adds 10% loot weight.</p>
    </>
  );
}
