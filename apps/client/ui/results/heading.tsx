import {
  ChevronsUp,
  ChevronRight,
  Clock,
  Crown,
  Flag,
  Gem,
  ShieldCheck,
  Swords,
  Trophy,
  Users,
} from 'lucide-preact';
import { battlefield, difficultyName, maps, modes, modifiers } from '../../../../packages/content';
import { ModeId } from '../../../../packages/content/ids';
import {
  campaignAccess,
  currencyNames,
  regions,
  xpRequired,
  type Hero,
} from '../../../../packages/progression';
import type { Snapshot } from '../../../../packages/sim/types';
import { Bar, RegionArt, fmt, timer } from '../common';
import { CurrencyMark } from '../insignia';
import { ReportRank } from '../rankings/standing';
import { goal, resultText, tone } from './summary';
import type { RunRewards } from './rewards';

type HeadingProps = { s: Snapshot; result: string; seconds?: number; wave: number; banner?: boolean };

export function MissionHeading({ s, result, seconds, banner, wave }: HeadingProps) {
  const { mode, difficulty } = s.config;
  const map = s.map;
  const activity = s.activity ?? mode;
  const regionsVisited = (s.previousMaps?.length ?? 0) + 1;
  return (
    <div class={'rdHeading' + (banner ? ' rdBanner' : '')}>
      {banner && <RegionArt map={map} mode={activity} />}
      <div>
        <div class="rdKicker">
          <strong class={'rdOutcome ' + tone(result)}>{resultText[result] ?? result}</strong>
          <span>/</span> {modes[mode].name} {mode === ModeId.Campaign ? String(map + 1).padStart(2, '0') : ''}
        </div>
        <h1>{regionsVisited > 1 ? regionsVisited + ' regions' : battlefield(map, activity).name}</h1>
      </div>
      <div class="rdFacts">
        <span>
          <Swords />
          {difficultyName(difficulty)}
        </span>
        <span>
          <Flag />
          {s.waves ? wave + ' / ' + s.waves + ' waves' : 'Wave ' + wave}
        </span>
        {seconds != null && (
          <span>
            <Clock />
            {timer(seconds)}
          </span>
        )}
        {!banner && (
          <span>
            <Users />
            {s.players.length} {s.players.length === 1 ? 'player' : 'players'}
          </span>
        )}
        {!banner && s.config.modifiers.map((id) => <span key={id}>{modifiers[id].name}</span>)}
      </div>
    </div>
  );
}

function defeatedBosses(rewards: RunRewards, s: Snapshot) {
  const bosses = new Set(rewards.bosses);
  // The regional boss is part of every finite finale, even when its loot stays on the ground.
  if (rewards.entry?.result === 'victory' && s.wave === s.waves && s.bossCount) bosses.add(s.map);
  return [...bosses];
}

export function Milestones({ rewards, s }: { rewards: RunRewards; s: Snapshot }) {
  const { entry, prior, lost } = rewards;
  const bosses = defeatedBosses(rewards, s);
  const previous = entry && prior?.bests[[entry.map, entry.mode, entry.difficulty].join('-')];
  const best =
    entry &&
    prior &&
    (([ModeId.Survival, ModeId.EndlessRift] as number[]).includes(entry.mode)
      ? entry.wave > (previous ?? 0)
      : entry.result === 'victory' && entry.seconds < (previous ?? Infinity));
  const first =
    entry?.mode === ModeId.Campaign &&
    entry.result === 'victory' &&
    prior &&
    !campaignAccess(prior).cleared.includes(entry.map);
  if (!first && !best && !lost && !bosses.length && entry) return null;
  return (
    <div class="rdMilestones scroll">
      {!entry && <span>Awaiting saved results…</span>}
      {first && (
        <span class="chapterReward">
          <ShieldCheck />
          <strong>{maps[entry.map].name} cleared</strong>
          {maps[entry.map + 1] ? maps[entry.map + 1].name + ' unlocked' : 'Final chapter complete'}
        </span>
      )}
      {bosses.map((id) => (
        <span key={id}>
          <Crown />
          {maps[id].boss} defeated
        </span>
      ))}
      {best && (
        <span>
          <Trophy />
          Personal best <strong>{goal(entry)}</strong>
        </span>
      )}
      <ReportRank entry={entry} />
      {!!lost && (
        <span class="warn">
          {fmt(lost)} unprotected {lost === 1 ? 'drop' : 'drops'} lost
        </span>
      )}
    </div>
  );
}

function Coins({ rewards, brief = false }: { rewards: RunRewards; brief?: boolean }) {
  return (
    <>
      {rewards.money.slice(0, brief ? 2 : undefined).map(({ key, amount }) => (
        <span key={key} class={key}>
          <CurrencyMark coin={key} />+{fmt(amount)}{' '}
          {amount === 1 ? currencyNames[key].replace(/s$/, '') : currencyNames[key]}
        </span>
      ))}
    </>
  );
}

export function RewardLink({ hero, rewards, open }: { hero: Hero; rewards: RunRewards; open: () => void }) {
  return (
    <button class="rdRewardLink" onClick={open} title="View your XP and loot">
      <span>
        <ChevronsUp />
        Lv. {hero.level}
      </span>
      <span class="rdLevel">
        +{fmt(rewards.xp)} XP
        <Bar val={hero.level === 100 ? 1 : hero.xp} max={hero.level === 100 ? 1 : xpRequired(hero.level)} />
      </span>
      <Coins rewards={rewards} brief />
      <ChevronRight />
    </button>
  );
}

export function Banked({ rewards }: { rewards: RunRewards }) {
  return (
    <div class="rdBanked scroll">
      <h3>
        <Crown />
        {rewards.entry ? 'Banked' : 'Saving…'}
      </h3>
      <Coins rewards={rewards} />
      {rewards.partialGold && <span>Some Portal bonuses unavailable</span>}
      {rewards.materials.map(({ id, amount }) => (
        <span key={id}>
          <Gem />+{fmt(amount)} {regions[id]}
          {rewards.partialDrops && ' (partial)'}
        </span>
      ))}
      {!!rewards.lost && (
        <span class="warn">
          {fmt(rewards.lost)} unprotected {rewards.lost === 1 ? 'drop' : 'drops'} lost
        </span>
      )}
      {rewards.entry && !rewards.money.length && !rewards.materials.length && (
        <span>{fmt(rewards.count)} drops</span>
      )}
    </div>
  );
}
