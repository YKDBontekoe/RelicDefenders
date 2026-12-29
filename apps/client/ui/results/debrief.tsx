import type { Snapshot } from '../../../../packages/sim/types';
import {
  type Profile,
  type RecordEntry,
  masteryRequired,
  campaignAccess,
  xpRequired,
  collectionAwards,
} from '../../../../packages/progression';
import { pocket, receipts, localPlayer, go } from '../../store';
import { ModeId } from '../../../../packages/content/ids';
import { Panel, timer, Head, fmt, Art, Bar, Purse, Button } from '../common';
import { Banner } from './celebration';
import { Shield, Clock, Users, Check, Trophy, Crown, ChevronRight } from 'lucide-preact';
import { maps, classes } from '../../../../packages/content';
import { goal } from './summary';

function DeckProgress({ p, prior, s, xp }: { p: Profile; prior: Profile; s: Snapshot; xp: number }) {
  const deck = localPlayer(s)?.deck ?? [];
  const mastery = (p.mastery - prior.mastery) * masteryRequired + p.masteryXp - prior.masteryXp;
  return (
    <>
      <Head extra={<b class="aqua">+{fmt(xp)} XP</b>}>Hero deck</Head>
      {deck.map((hero) => {
        const h = p.heroes.find((h) => h.id === hero.id);
        if (!h) return null;
        const diff = h.level - hero.level;
        return (
          <div class="row rdHero" key={h.id}>
            <Art sheet="heroes" n={h.classId} title={classes[h.classId].name} />
            <div class="stack tight grow">
              <div class="row between">
                <b class="truncate">{h.name}</b>
                <small>
                  Lv. {h.level}
                  {diff > 0 && <b class="leaf"> ↑{diff}</b>}
                </small>
              </div>
              <Bar val={h.level >= 100 ? 1 : h.xp} max={h.level >= 100 ? 1 : xpRequired(h.level)} />
            </div>
          </div>
        );
      })}
      {(mastery > 0 || p.mastery > 0 || deck.some((h) => h.level === 100)) && (
        <>
          <div class="row between">
            <b>Mastery {p.mastery}</b>
            <small class="honey">+{fmt(mastery)} XP</small>
          </div>
          <Bar color="gold" val={p.masteryXp} max={masteryRequired} />
        </>
      )}
    </>
  );
}
export function Debrief({
  s,
  p,
  prior,
  entry,
}: {
  s: Snapshot;
  p: Profile;
  prior: Profile;
  entry?: RecordEntry;
}) {
  const data = pocket.value?.secured;
  const xp = data?.xp ?? receipts.value.reduce((n, r) => n + r.xp, 0);
  const newAwards = p.achievements.filter((id) => !prior.achievements.includes(id));
  const earned = p.challenges.filter(
    (c) =>
      c.progress >= c.goal &&
      !c.claimed &&
      (prior.challenges.find((old) => old.id === c.id)?.progress ?? 0) < c.goal,
  );
  const gains = (['gold', 'essence', 'crystals', 'valor', 'shards'] as const).map(
    (key) =>
      [
        key,
        Math.max(
          data?.[key] ?? receipts.value.reduce((n, r) => n + (r[key] ?? 0), 0),
          (p.money[key] ?? 0) - (prior.money[key] ?? 0),
        ),
      ] as const,
  );
  const previous = prior.bests[[s.config.map, s.config.mode, s.config.difficulty].join('-')];
  const endless = ([ModeId.Survival, ModeId.EndlessRift] as number[]).includes(s.config.mode);
  const best =
    entry &&
    (endless
      ? entry.wave > (previous ?? 0)
      : entry.result === 'victory' && entry.seconds < (previous ?? Infinity));
  return (
    <Panel class="rdLeft">
      <Banner map={s.config.map} mode={s.config.mode} difficulty={s.config.difficulty} />
      <div class="row between rdFacts">
        <span>
          <Shield /> Wave {s.wave}
          {s.waves ? ' / ' + s.waves : ''}
        </span>
        <span>
          <Clock /> {timer(entry?.seconds ?? s.tick / 30)}
        </span>
        <span>
          <Users /> {s.players.length}
        </span>
      </div>
      <div class="scroll stack grow">
        {entry?.result === 'victory' &&
          entry.mode === ModeId.Campaign &&
          !campaignAccess(prior).cleared.includes(entry.map) && (
            <div class="rdBest chapterReward">
              <Check />
              <span>
                <strong>{maps[entry.map].name} cleared</strong>
                <small>
                  Available in other modes.{' '}
                  {maps[entry.map + 1]
                    ? maps[entry.map + 1].name + ' is open in Campaign.'
                    : 'Final chapter complete.'}
                </small>
              </span>
            </div>
          )}
        {best && (
          <div class="rdBest">
            <Trophy /> Personal best <strong>{goal(entry)}</strong>
          </div>
        )}
        <DeckProgress p={p} prior={prior} s={s} xp={xp} />
        <hr />
        <div class="row between">
          <h3>Banked</h3>
          <Purse balances={Object.fromEntries(gains)} />
        </div>
        {!!data?.lost && (
          <small class="warn">
            {data.lost} unprotected {data.lost === 1 ? 'drop' : 'drops'} lost
          </small>
        )}
        {newAwards.length > 0 && (
          <>
            <Head>Achievements</Head>
            {newAwards.map((id) => (
              <div class="row honey" key={id}>
                <Trophy />
                {p.challenges.find((c) => c.id === id)?.name ??
                  collectionAwards.find((c) => 'collection-' + c.percent === id)?.name ??
                  id}
              </div>
            ))}
          </>
        )}
        {earned.length > 0 && (
          <Button onClick={() => go('challenges')}>
            <Crown />
            {earned.length} challenge {earned.length === 1 ? 'reward' : 'rewards'} ready <ChevronRight />
          </Button>
        )}
      </div>
    </Panel>
  );
}
