import { type Challenge, type Profile, milestones } from '../../../../packages/progression';
import { RefreshCw, Trophy, BadgeCheck, Pin, BookOpen, ChevronRight } from 'lucide-preact';
import { unresolved, title } from './entries';
import { Medal } from './medal';
import { useState, useEffect } from 'preact/hooks';
import { refresh, fail, ask, act, working, codexTarget, go, me } from '../../store';
import { fmt, Purse, Button, Shell, Panel, Head, Tabs, Rule } from '../common';
import { useSource, NoItems } from '../buildsCommon';

const sections: Challenge['category'][] = [
  'daily',
  'weekly',
  'career',
  'weapon',
  'defense',
  'exploration',
  'cooperative',
  'hardcore',
  'experimental',
  'hidden',
];
const ready = (c: Challenge) => !c.claimed && c.progress >= c.goal;
const challengeLabel = (c: Challenge) => (unresolved(c) ? 'Hidden challenge' : c.name);
export function DailyReset() {
  const [now, tick] = useState(Date.now());
  useEffect(() => {
    const interval = setInterval(() => {
      const latest = Date.now();
      if (Math.floor(latest / 86400000) !== Math.floor(now / 86400000)) void refresh().catch(fail);
      tick(latest);
    }, 30000);
    return () => clearInterval(interval);
  }, [now]);
  const minutes = Math.ceil((86400000 - (now % 86400000)) / 60000);
  return (
    <small>
      Daily reset in {Math.floor(minutes / 60)}h {String(minutes % 60).padStart(2, '0')}m · 00:00 UTC
    </small>
  );
}
function ChallengeCard({
  c,
  p,
  selected,
  click,
}: {
  c: Challenge;
  p: Profile;
  selected: boolean;
  click: () => void;
}) {
  const hidden = unresolved(c);
  return (
    <button
      type="button"
      data-open-pane="2"
      class={'buildItem journalChallenge ' + (c.claimed ? 'claimed' : ready(c) ? 'complete' : '')}
      aria-pressed={selected}
      onClick={click}
    >
      <Medal c={c} />
      <div class="grow">
        <h3>
          {challengeLabel(c)} {p.pinned.includes(c.id) && <Pin class="honey" fill="currentColor" />}
        </h3>
        <small>{hidden ? 'Discover this challenge through play.' : c.description}</small>
      </div>
      {c.claimed ? (
        <small class="leaf">
          <BadgeCheck /> Claimed
        </small>
      ) : ready(c) ? (
        <b class="honey">Ready</b>
      ) : (
        !hidden && (
          <small>
            {fmt(c.progress)} / {fmt(c.goal)}
          </small>
        )
      )}
    </button>
  );
}
function ChallengeReward({ p, c }: { p: Profile; c: Challenge }) {
  const pinned = p.pinned.includes(c.id);
  const reroll = () =>
    ask(
      'Replace this daily?',
      'You will lose your progress on ' + c.name + ' and use today’s reroll.',
      'Reroll',
      () => void act({ type: 'challenge', id: c.id, op: 'reroll' }, 'Daily replaced'),
    );
  return (
    <>
      <Medal c={c} grand />
      <span class="kicker">{title(c.category)} challenge</span>
      <h2>{challengeLabel(c)}</h2>
      {!unresolved(c) && (
        <>
          <p>{c.description}</p>
          <strong class="engraved">
            {fmt(c.progress)} / {fmt(c.goal)}
          </strong>
        </>
      )}
      <div class="journalReward stack">
        <h3>{c.claimed ? 'Rewards collected' : 'Rewards'}</h3>
        <Purse balances={c.reward} />
      </div>
      {!c.claimed && (
        <div class="trialActions">
          <Button
            accent="gold"
            disabled={working.value || !ready(c)}
            onClick={() => void act({ type: 'challenge', id: c.id, op: 'claim' }, 'Reward claimed')}
          >
            Claim reward
          </Button>
          {!unresolved(c) && (
            <Button
              aria-pressed={pinned}
              disabled={working.value || (!pinned && p.pinned.length >= 3)}
              onClick={() => void act({ type: 'challenge', id: c.id, op: 'pin' })}
            >
              <Pin />
              {pinned ? 'Unpin challenge' : 'Pin challenge'}
            </Button>
          )}
          {c.category === 'daily' && (
            <Button disabled={working.value || p.rerolls < 1} onClick={reroll}>
              <RefreshCw />
              Reroll · {p.rerolls} left
            </Button>
          )}
        </div>
      )}
      {c.category === 'weekly' && (
        <small>New challenges arrive each Monday. Unclaimed weeklies stay available.</small>
      )}
      {c.category === 'daily' && <DailyReset />}
      {c.category !== 'weekly' && c.category !== 'daily' && (
        <Button
          accent="bare"
          onClick={() => {
            codexTarget.value = 'Achievements-' + milestones.findIndex((v) => v.id === c.id);
            go('codex');
          }}
        >
          <BookOpen />
          View in Codex
        </Button>
      )}
    </>
  );
}
function RewardPanel({
  p,
  c,
  jump,
}: {
  p: Profile;
  c?: Challenge;
  jump: (section: Challenge['category'], id: string) => void;
}) {
  return (
    <Panel class="trialPrize">
      <div class="scroll grow stack" key={c?.id}>
        {c && <ChallengeReward p={p} c={c} />}
        <Rule />
        <div class="trialPins stack">
          <Head extra={<small>{p.pinned.length} / 3</small>}>Pinned</Head>
          {p.pinned.length ? (
            p.pinned.map((id) => {
              const challenge = p.challenges.find((item) => item.id === id)!;
              return (
                <button type="button" class="buildItem" onClick={() => jump(challenge.category, id)}>
                  <Pin />
                  <div class="grow">
                    <b>{challengeLabel(challenge)}</b>
                    <small>
                      {fmt(challenge.progress)} / {fmt(challenge.goal)}
                    </small>
                  </div>
                  <ChevronRight />
                </button>
              );
            })
          ) : (
            <p>Pin challenges to follow your progress at camp.</p>
          )}
        </div>
      </div>
    </Panel>
  );
}
function Groups({
  p,
  group,
  jump,
}: {
  p: Profile;
  group: Challenge['category'] | '';
  jump: (section: Challenge['category'] | '') => void;
}) {
  const claimed = p.challenges.filter((c) => c.claimed).length;
  const pending = p.challenges.filter(ready).length;
  return (
    <Panel class="trialGroups">
      <div class="openScore">
        <strong class="engraved">
          {claimed}
          <span>/ {p.challenges.length}</span>
        </strong>
        <div>
          <b>Claimed</b>
          <small>{p.realm === 'eternal' ? 'Eternal' : p.season}</small>
        </div>
      </div>
      <div class="grow scroll">
        <button
          type="button"
          class="buildItem"
          data-open-pane="1"
          aria-pressed={!group}
          onClick={() => jump('')}
        >
          <b class="grow">All challenges</b>
          {pending > 0 && <small class="honey">{pending} ready</small>}
        </button>
        {sections.map((section) => {
          const values = p.challenges.filter((x) => x.category === section);
          const waiting = values.filter(ready).length;
          return (
            <button
              type="button"
              class="buildItem"
              data-open-pane="1"
              aria-pressed={section === group}
              onClick={() => jump(section)}
            >
              <b class="grow">{title(section)}</b>
              {waiting ? (
                <small class="honey">{waiting} ready</small>
              ) : (
                <small>
                  {values.filter((x) => x.claimed).length} / {values.length}
                </small>
              )}
            </button>
          );
        })}
      </div>
      <DailyReset />
    </Panel>
  );
}
export function Challenges() {
  const p = me(),
    entry = useSource();
  const initial = entry?.category === 'Achievements' ? milestones[entry.kind] : undefined;
  const [group, change] = useState<Challenge['category'] | ''>(initial?.category ?? ''),
    [current, pick] = useState(initial?.id ?? ''),
    [tab, filter] = useState(0);
  const pending = p.challenges.filter(ready);
  const matches = (c: Challenge) =>
    !tab ||
    (tab === 1 && ready(c)) ||
    (tab === 2 && !c.claimed && c.progress < c.goal) ||
    (tab === 3 && c.claimed);
  const options = p.challenges
    .filter((c) => (!group || group === c.category) && matches(c))
    .sort((a, b) => Number(ready(b)) - Number(ready(a)) || Number(a.claimed) - Number(b.claimed));
  const c = options.find((item) => item.id === current) ?? options[0];
  const jump = (section: Challenge['category'] | '', id = '') => {
    change(section);
    filter(0);
    pick(id);
  };
  return (
    <Shell
      title="Challenges"
      panes={['Categories', 'Challenges', 'Rewards']}
      initialPane={1}
      class="buildScreen journal openScreen trials"
      tools={
        <>
          <Button accent="bare" onClick={() => go('rankings')}>
            <Trophy />
            Daily rankings
          </Button>
          <Button accent="bare" onClick={() => go('codex')}>
            <BookOpen />
            Codex
          </Button>
        </>
      }
    >
      <div class="buildColumns trialColumns">
        <Groups p={p} group={group} jump={jump} />
        <Panel>
          <h2 class="trialTitle">{group ? title(group) : 'All challenges'}</h2>
          <Tabs
            value={tab}
            onChange={filter}
            tabs={[
              'All',
              'Ready ' + pending.filter((v) => !group || v.category === group).length,
              'In progress',
              'Claimed',
            ]}
          />
          {options.length ? (
            <div class="scroll grow stack tight" key={group + tab}>
              {options.map((item) => (
                <ChallengeCard
                  key={item.id}
                  c={item}
                  p={p}
                  selected={item === c}
                  click={() => pick(item.id)}
                />
              ))}
            </div>
          ) : (
            <NoItems title="No challenges here">
              <Button onClick={() => jump('')}>View all challenges</Button>
            </NoItems>
          )}
        </Panel>
        <RewardPanel p={p} c={c} jump={jump} />
      </div>
    </Shell>
  );
}
