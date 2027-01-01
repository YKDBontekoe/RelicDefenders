import { useLayoutEffect, useMemo, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { ArrowUp, ChevronRight, Crown, Gem, SkipForward, Sparkles, Trophy } from 'lucide-preact';
import type { Snapshot } from '../../../../packages/sim/types';
import {
  type Hero,
  type Profile,
  armorSkins,
  collectionAwards,
  runeTypes,
  skillPoints,
  styleReward,
} from '../../../../packages/progression';
import {
  classes,
  companionOf,
  defenses,
  elements,
  stepText,
  techniques,
  weapons,
} from '../../../../packages/content';
import { settings } from '../../settings';
import { go, me } from '../../store';
import { Art, Bar, Button, fmt } from '../common';
import { PrestigeMark } from '../insignia';
import { levels, masteryProgress, newSteps, progressGains, type Progress } from './progress';
import './progress.css';

function useReveal(animate: boolean) {
  const [fraction, update] = useState(animate ? 0 : 1);
  const playing = animate && fraction < 1;
  useLayoutEffect(() => {
    if (!playing) return;
    const start = performance.now();
    let frame = requestAnimationFrame(tick);
    function tick(now: number) {
      const t = Math.max(0, Math.min(1, (now - start) / 1800));
      update(t);
      if (t < 1) frame = requestAnimationFrame(tick);
    }
    return () => cancelAnimationFrame(frame);
  }, [playing]);
  return { fraction: playing ? fraction : 1, skip: () => update(1) };
}

const stages = ['Hatchling', 'Young', 'Mature'];
const gauge = ({ xp, goal }: ReturnType<Progress['at']>) =>
  goal ? fmt(xp) + ' / ' + fmt(goal) + ' XP' : 'Max';

interface HeroProps {
  p: Profile;
  prior?: Profile;
  hero: Hero;
  fraction: number;
}

function HeroProgress({ p, prior, hero, fraction }: HeroProps) {
  const before = prior?.heroes.find((h) => h.id === hero.id);
  const track = useMemo(() => levels(before ?? hero, hero), [before, hero]);
  const state = track.at(fraction);
  const points = prior && before ? skillPoints(p, hero) - skillPoints(prior, before) : 0;
  return (
    <div class="row rdXpHero">
      <Art sheet="heroes" n={hero.classId} />
      <div class="grow stack tight">
        <div class="row">
          <strong class="grow truncate" title={hero.name}>
            <PrestigeMark rank={hero.prestige} /> {hero.name} · {classes[hero.classId].name}
          </strong>
          <span>
            Lv. {track.from}
            {state.level > track.from && ' → ' + state.level}
          </span>
          {track.earned > 0 && <b class="aqua">+{fmt(track.earned)} XP</b>}
        </div>
        <div class="row">
          <div class="grow">
            <Bar val={state.goal ? state.xp : 1} max={state.goal ?? 1} />
          </div>
          <small class="rdXpGauge">{gauge(state)}</small>
        </div>
        {points > 0 && (
          <small class="row tight honey">
            <ArrowUp />
            {points} skill {points === 1 ? 'point' : 'points'} earned
          </small>
        )}
      </div>
    </div>
  );
}

interface RowProps {
  progress: Progress;
  name: string;
  fraction: number;
  children: ComponentChildren;
  kind?: 'rune' | 'pet' | 'mastery';
}

function Track({ progress, name, fraction, children, kind }: RowProps) {
  const state = progress.at(fraction);
  const rank = (level: number) => (kind === 'pet' ? stages[level] : level);
  const label =
    (kind === 'rune' ? 'Lv. ' : '') +
    rank(progress.from) +
    (state.level > progress.from ? ' → ' + rank(state.level) : '');
  const value = gauge(state);
  return (
    <div class="rdXpTrack">
      <div class="row">
        {children}
        <span>{name}</span>
      </div>
      <span>{label}</span>
      <div title={value} role="img" aria-label={value}>
        <Bar val={state.goal ? state.xp : 1} max={state.goal ?? 1} color={kind === 'mastery' ? 'gold' : ''} />
      </div>
      <b class="aqua">{progress.earned > 0 && '+' + fmt(progress.earned) + ' XP'}</b>
    </div>
  );
}

function Unlocks({ p, prior }: { p: Profile; prior: Profile }) {
  const awards = p.achievements.filter((id) => !prior.achievements.includes(id));
  const active = me().challenges;
  const earned = p.challenges.filter(
    (c) =>
      c.progress >= c.goal &&
      active.some((a) => a.id === c.id && !a.claimed && a.progress >= a.goal) &&
      (prior.challenges.find((old) => old.id === c.id)?.progress ?? 0) < c.goal,
  );
  const cosmetics = p.cosmetics
    .filter((c) => !prior.cosmetics.includes(c))
    .flatMap((skin) => {
      const effect = styleReward(skin);
      return effect ? [armorSkins[skin], effect] : [armorSkins[skin]];
    });
  const moves = newSteps(prior, p);
  if (!awards.length && !earned.length && !cosmetics.length && !moves.length) return null;
  return (
    <div class="stack">
      {moves.length > 0 && <h3>New mastery steps</h3>}
      {moves.map(({ weapon, rank, name }) => (
        <div class="row" key={weapon + '-' + rank}>
          <Art sheet="techniques" n={weapon} size={44} />
          <div>
            <b class="honey">
              {techniques[weapon].name} · {name}
            </b>
            <small>{stepText(weapon, rank)}</small>
          </div>
        </div>
      ))}
      {awards.length > 0 && <h3>Achievements</h3>}
      {awards.map((id) => (
        <div class="row honey" key={id}>
          <Trophy />
          {p.challenges.find((c) => c.id === id)?.name ??
            collectionAwards.find((c) => 'collection-' + c.percent === id)?.name ??
            id}
        </div>
      ))}
      {earned.length > 0 && (
        <Button onClick={() => go('challenges')}>
          <Crown />
          {earned.length} challenge {earned.length === 1 ? 'reward' : 'rewards'} ready <ChevronRight />
        </Button>
      )}
      {cosmetics.length > 0 && <h3>New appearances</h3>}
      {cosmetics.map((name) => (
        <div class="row honey" key={name}>
          <Sparkles />
          {name}
        </div>
      ))}
    </div>
  );
}

interface ProgressProps {
  s: Snapshot;
  p: Profile;
  prior?: Profile;
  xp: number;
  animate: boolean;
}

export function Progression({ s, p, prior, xp, animate }: ProgressProps) {
  const deck = s.players.find((player) => player.id === p.id)?.deck ?? [];
  const gains = useMemo(() => prior && progressGains(prior, p), [p, prior]);
  const mastery = masteryProgress(prior ?? p, p);
  const hasProgress = !!gains && (xp > 0 || gains.tools.length > 0 || gains.moves.length > 0);
  const { fraction, skip } = useReveal(hasProgress && animate && !settings.value.reducedMotion);
  return (
    <section class="rdXp">
      <div class="row between rdXpHeader">
        <h2>Experience earned</h2>
        {fraction < 1 && (
          <button onClick={skip} aria-label="Skip XP animation">
            <SkipForward /> Skip
          </button>
        )}
        {(!prior || mastery.earned > 0) && <b class="aqua">+{fmt(xp)} XP</b>}
      </div>
      {deck.map(({ id }) => {
        const hero = p.heroes.find((h) => h.id === id);
        return hero && <HeroProgress key={id} p={p} prior={prior} hero={hero} fraction={fraction} />;
      })}
      {(mastery.earned > 0 || p.mastery > 0 || deck.some((h) => h.level === 100)) && (
        <Track kind="mastery" name="Mastery" progress={mastery} fraction={fraction}>
          <Crown class="honey" />
        </Track>
      )}
      {!prior && <small>Starting progress unavailable. Current levels shown.</small>}
      {!!gains?.moves.length && (
        <>
          <h3>Weapon mastery</h3>
          {gains.moves.map(({ weapon, progress }) => (
            <Track key={weapon} progress={progress} name={techniques[weapon].name} fraction={fraction}>
              <Art sheet="techniques" n={weapon} />
            </Track>
          ))}
        </>
      )}
      {!!gains?.tools.length && (
        <>
          <h3>Weapon &amp; defense proficiency</h3>
          <div class="rdXpTrack rdXpLabels">
            <span>Type</span>
            <span>Rank</span>
            <span>Next rank</span>
            <span>XP earned</span>
          </div>
          {gains.tools.map(({ id, sheet, progress }) => {
            const weapon = sheet === 'equipment' ? weapons[id] : undefined;
            return (
              <Track
                key={sheet + id}
                progress={progress}
                name={weapon?.name ?? defenses[id].name}
                fraction={fraction}
              >
                <Art sheet={sheet} n={weapon?.icon ?? id} />
              </Track>
            );
          })}
        </>
      )}
      {gains && (gains.companions.length > 0 || gains.runes.length > 0) && (
        <>
          <h3>Companions &amp; runes</h3>
          {gains.companions.map(({ id, kind, progress }) => (
            <Track
              key={id}
              kind="pet"
              name={companionOf(kind, p.pets.find((v) => v.id === id)?.form).name}
              progress={progress}
              fraction={fraction}
            >
              <Art sheet="pets" n={kind} />
            </Track>
          ))}
          {gains.runes.map(({ id, kind, progress }) => (
            <Track key={id} kind="rune" name={runeTypes[kind].name} progress={progress} fraction={fraction}>
              <Gem color={elements[runeTypes[kind].element].color} />
            </Track>
          ))}
        </>
      )}
      {prior && <Unlocks p={p} prior={prior} />}
    </section>
  );
}
