import { SavedReport } from './savedReport';
import { ModeId } from '../../../packages/content/ids';
import { useCallback, useEffect, useState } from 'preact/hooks';
import {
  ArrowRight,
  ArrowUp,
  Castle,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crosshair,
  Crown,
  Egg,
  Gem,
  Hammer,
  Heart,
  Map,
  Package,
  RotateCcw,
  Shield,
  SkipForward,
  Sparkles,
  Swords,
  Trophy,
  Users,
} from 'lucide-preact';
import {
  classes,
  defenses,
  difficultyName,
  battlefield,
  maps,
  modes,
  modifiers,
  pets,
  weapons,
} from '../../../packages/content';
import { layout } from '../../../packages/content/layout';
import { fieldDrawing } from '../play/fieldDrawing';
import {
  armorSkins,
  campaignAccess,
  collectionAwards,
  masteryRequired,
  proficiency,
  regions,
  runeTypes,
  runeXP,
  styleReward,
  tiers,
  xpRequired,
  type Profile,
  type RecordEntry,
} from '../../../packages/progression';
import type { Player, Report, Snapshot } from '../../../packages/sim/types';
import {
  destination,
  display,
  go,
  inventoryItem,
  localPlayer,
  me,
  party,
  pocket,
  receipts,
  selectedHero,
  snap,
  started,
} from '../store';
import { leave, propose } from '../net';
import { settings } from '../settings';
import {
  Art,
  Bar,
  Button,
  Crest,
  GearDetails,
  Head,
  Header,
  IconButton,
  ItemArt,
  RegionArt,
  Panel,
  Purse,
  Rule,
  Shell,
  Stage,
  Tabs,
  fmt,
  timer,
  useScene,
} from './common';
import './results.css';
import { Preview } from './preview';

const resultText: Record<string, string> = {
  victory: 'Victory',
  defeat: 'Defeat',
  extract: 'Extracted',
  leave: 'Withdrew',
};
const goal = (r: RecordEntry) =>
  ([ModeId.Survival, ModeId.EndlessRift] as number[]).includes(r.mode) ? 'Wave ' + r.wave : timer(r.seconds);
const total = (r: Report) => r.damage + r.defenseDamage;
const compact = (n: number) =>
  n >= 1e6 ? (n / 1e6).toFixed(2) + 'm' : n >= 10000 ? (n / 1000).toFixed(1) + 'k' : fmt(n);
const when = (date: string) =>
  new Date(date).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
const tone = (result: string) =>
  result === 'defeat' ? 'warn' : result === 'victory' ? 'honey' : result === 'extract' ? 'aqua' : 'muted';
const newItems = (p: Profile, prior: Profile) => {
  const old = new Set(prior.items.map((i) => i.id));
  const bank = new Set(pocket.value?.banked.map((l) => l.id));
  return p.items
    .filter((i) => i.sourceDrop && (bank.has(i.sourceDrop) || !old.has(i.id)))
    .sort((a, b) => b.tier - a.tier || b.level - a.level);
};

function Chest() {
  return (
    <svg class="rdChest" viewBox="0 0 160 116" aria-hidden="true">
      <defs>
        <linearGradient id="rdBrass" x2="0" y2="1">
          <stop stop-color="#fff5a8" />
          <stop offset=".4" stop-color="#ffbf5d" />
          <stop offset="1" stop-color="#964721" />
        </linearGradient>
        <linearGradient id="rdWood" x2="0" y2="1">
          <stop stop-color="#914030" />
          <stop offset=".54" stop-color="#682d28" />
          <stop offset="1" stop-color="#31142b" />
        </linearGradient>
        <radialGradient id="rdGlow">
          <stop stop-color="#fffde7" />
          <stop offset=".55" stop-color="#ffe38b" />
          <stop offset="1" stop-color="#ff9506" stop-opacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="80" cy="104" rx="69" ry="9" fill="#060a18" opacity=".8" />
      <g stroke="#402131" stroke-width="2" stroke-linejoin="round">
        <path d="M22 53 17 26Q19 11 35 10L119 9Q135 9 141 21L143 51Z" fill="url(#rdBrass)" />
        <path d="M27 50 24 27Q25 16 36 16L121 15Q132 16 134 25L136 48Z" fill="#773026" />
        <path d="M36 50 33 30Q33 22 42 22L118 21Q126 21 126 28L128 49Z" fill="#361629" />
        <path d="M15 54 26 45 132 43 146 55 139 98 80 107 21 99Z" fill="url(#rdBrass)" />
        <path d="M22 56 33 49 129 48 140 55 80 65Z" fill="#291c35" />
        <path d="M21 63 80 71 140 63 135 94 79 101 25 94Z" fill="url(#rdWood)" />
        <path d="M28 66 31 94M132 65 129 96M18 78 79 85 143 78" fill="none" stroke="#35192b" />
        <path d="M36 61 47 62 49 102 37 100ZM113 62 124 61 122 100 110 102Z" fill="url(#rdBrass)" />
        <path d="M13 54 79 64 147 54 146 64 79 74 14 64Z" fill="url(#rdBrass)" />
        <path d="M58 67 79 62 102 67 100 84 80 101 60 84Z" fill="url(#rdBrass)" />
        <path d="M66 74 79 67 94 74 79 93Z" fill="#133d4b" />
        <path d="M71 75 79 69 89 75 79 88Z" fill="#4dffec" stroke="#ccfff2" />
      </g>
      <ellipse cx="80" cy="48" rx="75" ry="36" fill="url(#rdGlow)" class="rdGlint" />
      <path d="M28 51 9 18 51 48 52 4 76 41 110 3 104 44 151 25 129 51 80 59Z" fill="#ffe895" opacity=".48" />
      {[
        [31, 23, 4],
        [114, 36, 5],
        [85, 12, 5],
        [57, 46, 3],
        [145, 12, 3],
      ].map(([x, y, r]) => (
        <path
          key={x}
          transform={'translate(' + x + ' ' + y + ') scale(' + r + ')'}
          fill="#fff5be"
          d="M0 -1.6 .24 -.28 1 0 .24 .3 0 1.6 -.24 .3 -1 0 -.24 -.28Z"
        />
      ))}
    </svg>
  );
}

function Title({ result, className = '' }: { result: string; className?: string }) {
  return (
    <div class={'rdOutcome ' + className + ' ' + tone(result)}>
      <Rule>◆</Rule>
      <h1>{resultText[result] ?? result}</h1>
      <Rule>◆</Rule>
    </div>
  );
}

let lastPresentation = '';
function Celebration({ skip }: { skip: () => void }) {
  useEffect(() => {
    const timerId = window.setTimeout(skip, 3400);
    const handler = (event: KeyboardEvent) => {
      if (['Enter', 'Escape', 'Space', settings.peek().bindings.ready].includes(event.code)) {
        event.preventDefault();
        event.stopPropagation();
        skip();
      }
    };
    window.addEventListener('keydown', handler, true);
    return () => {
      window.clearTimeout(timerId);
      window.removeEventListener('keydown', handler, true);
    };
  }, [skip]);
  return (
    <div class="rdCelebrate events" onClick={skip}>
      <Preview />
      <Title result="victory" />
      <div class="rdCelebrateFoot">
        <div class="kicker">
          <Check /> Rewards secured
        </div>
        <Button accent="gold" onClick={skip}>
          Open chest <SkipForward />
        </Button>
      </div>
    </div>
  );
}

function Banner({ map, mode, difficulty }: { map: number; mode: number; difficulty: number }) {
  return (
    <div class="rdRegion">
      <RegionArt map={map} mode={mode} />
      <div>
        <small>
          {modes[mode].name} · {difficultyName(difficulty)}
        </small>
        <h2>{battlefield(map, mode).name}</h2>
      </div>
    </div>
  );
}
function Debrief({ s, p, prior, entry }: { s: Snapshot; p: Profile; prior: Profile; entry?: RecordEntry }) {
  const data = pocket.value?.secured;
  const xp = data?.xp ?? receipts.value.reduce((n, r) => n + r.xp, 0);
  const deck = localPlayer(s)?.deck ?? [];
  const mastery = (p.mastery - prior.mastery) * masteryRequired + p.masteryXp - prior.masteryXp;
  const newAwards = p.achievements.filter((id) => !prior.achievements.includes(id));
  const earned = p.challenges.filter(
    (c) =>
      c.progress >= c.goal &&
      !c.claimed &&
      (prior.challenges.find((old) => old.id === c.id)?.progress ?? 0) < c.goal,
  );
  const gains = (['gold', 'essence', 'crystals', 'valor'] as const).map(
    (key) =>
      [
        key,
        Math.max(
          data?.[key] ?? receipts.value.reduce((n, r) => n + r[key], 0),
          p.money[key] - prior.money[key],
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

function OtherLoot({ p, prior }: { p: Profile; prior: Profile }) {
  const runes = p.runes.filter((r) => {
    const before = prior.runes.find((old) => old.id === r.id);
    return !before || r.level > before.level || r.xp > before.xp;
  });
  const gear = p.weapons.map((value, i) => ({
    name: weapons[i].name,
    i,
    kind: 'equipment' as const,
    value,
    before: prior.weapons[i],
  }));
  const towers = p.defenses.map((value, i) => ({
    name: defenses[i].name,
    i,
    kind: 'defenses' as const,
    value,
    before: prior.defenses[i],
  }));
  const gains = [...gear, ...towers].filter((r) => r.value > r.before);
  const eggs = p.eggs.map((q, id) => ({ q: q - prior.eggs[id], id })).filter((e) => e.q > 0);
  const materials = p.materials.map((q, id) => ({ q: q - prior.materials[id], id })).filter((r) => r.q > 0);
  const cosmetics = p.cosmetics
    .filter((c) => !prior.cosmetics.includes(c))
    .flatMap((skin) => {
      const effect = styleReward(skin);
      return effect ? [armorSkins[skin], effect] : [armorSkins[skin]];
    });
  const companions = p.pets.filter((c) => c.xp > (prior.pets.find((o) => o.id === c.id)?.xp ?? 0));
  return (
    <div class="scroll stack grow">
      {!!runes.length && <Head>Runes</Head>}
      {runes.map((r) => {
        const priorRune = prior.runes.find((o) => o.id === r.id);
        return (
          <div class="row" key={r.id}>
            <Gem class="aqua" />
            <div class="grow stack tight">
              <div class="row between">
                <b>{runeTypes[r.kind].name}</b>
                <small>
                  {!priorRune && <strong class="aqua">New · </strong>}Lv. {r.level}
                  {r.level < 10 ? ' · ' + r.xp + '/' + runeXP(r.level) + ' XP' : ''}
                </small>
              </div>
              <Bar val={r.level === 10 ? 1 : r.xp} max={r.level === 10 ? 1 : runeXP(r.level)} />
            </div>
          </div>
        );
      })}
      {!!gains.length && <Head>Proficiency</Head>}
      {gains.map((g) => (
        <div key={g.kind + g.i} class="row rdHero">
          <Art sheet={g.kind} n={g.kind === 'equipment' ? weapons[g.i].icon : g.i} />
          <div class="grow">
            <b>{g.name}</b>
            <small>
              Rank {proficiency(g.value)}
              {proficiency(g.value) > proficiency(g.before) && ' ↑'}
            </small>
          </div>
          <b class="aqua">+{fmt(g.value - g.before)} XP</b>
        </div>
      ))}
      {!!(eggs.length || companions.length) && <Head>Companions</Head>}
      {companions.map((c) => (
        <div class="row rdHero" key={c.id}>
          <Art sheet="pets" n={c.kind} />
          <div class="grow">
            <b>{pets[c.kind].name}</b>
            <small>Stage {c.stage + 1}</small>
          </div>
          <b class="aqua">+{fmt(c.xp - (prior.pets.find((o) => o.id === c.id)?.xp ?? 0))} XP</b>
        </div>
      ))}
      {eggs.map((e) => (
        <div class="row" key={e.id}>
          <Egg class="honey" />
          {pets[e.id].name} egg ×{e.q}
        </div>
      ))}
      {!!materials.length && <Head>Materials</Head>}
      {materials.map((r) => (
        <div key={r.id} class="row">
          <Hammer class="honey" />
          {regions[r.id]} ×{r.q}
        </div>
      ))}
      {!!cosmetics.length && <Head>New appearances</Head>}
      {cosmetics.map((name) => (
        <div key={name} class="row honey">
          <Sparkles />
          {name}
        </div>
      ))}
      {!runes.length &&
        !gains.length &&
        !eggs.length &&
        !materials.length &&
        !cosmetics.length &&
        !companions.length && <small>No additional rewards on this run.</small>}
    </div>
  );
}
function Spoils({ p, prior, result }: { p: Profile; prior: Profile; result: string }) {
  const gear = newItems(p, prior);
  const [selected, select] = useState('');
  const [tab, setTab] = useState(0);
  const item = gear.find((g) => g.id === selected) ?? gear[0];
  const perPage = 7;
  const page = Math.max(0, Math.floor(gear.indexOf(item) / perPage));
  const pages = Math.ceil(gear.length / perPage);
  const owner = localPlayer();
  const hero = p.heroes.find((h) => h.id === owner?.deck[owner.active]?.id) ?? selectedHero(p);
  const equipped = item && p.items.find((g) => g.id === hero.gear[item.slot]);
  const amount = pocket.value?.secured?.count ?? receipts.value.reduce((n, r) => n + r.count, 0);
  return (
    <Panel class="rdLoot">
      <div class="row rdLootTitle">
        <Chest />
        <div>
          <div class="kicker">{result === 'victory' ? 'Victory chest' : 'Recovered spoils'}</div>
          <h2>
            {fmt(amount)} {amount === 1 ? 'drop' : 'drops'}
          </h2>
          {amount > 0 && (
            <small>
              <Check /> Rewards secured
            </small>
          )}
        </div>
      </div>
      <Tabs tabs={['Gear · ' + gear.length, 'Progress & materials']} value={tab} onChange={setTab} />
      {tab === 0 ? (
        <>
          {item ? (
            <div class="stack grow rdItems">
              {pages > 1 && (
                <div class="row between rdPager">
                  <IconButton
                    title="Previous gear"
                    disabled={!page}
                    onClick={() => select(gear[(page - 1) * perPage].id)}
                  >
                    <ChevronLeft />
                  </IconButton>
                  <small>
                    Page {page + 1} of {pages}
                  </small>
                  <IconButton
                    title="Next gear"
                    disabled={page + 1 === pages}
                    onClick={() => select(gear[(page + 1) * perPage].id)}
                  >
                    <ChevronRight />
                  </IconButton>
                </div>
              )}
              <div class="rdGallery">
                {gear.slice(page * perPage, (page + 1) * perPage).map((g) => (
                  <button
                    key={g.id}
                    aria-label={g.name + ' · ' + tiers[g.tier].name}
                    aria-pressed={g.id === item.id}
                    title={g.name}
                    onClick={() => select(g.id)}
                  >
                    <ItemArt gear={g} />
                  </button>
                ))}
              </div>
              <div key={item.id} class="scroll stack grow">
                <GearDetails g={item} />
                {item.location === 'overflow' && (
                  <small class="honey">Your bag was full. This item is in overflow storage.</small>
                )}
                {equipped && equipped !== item && (
                  <details class="rdCompare">
                    <summary>
                      Compare with {hero.name}’s {equipped.name}
                    </summary>
                    <GearDetails g={equipped} />
                  </details>
                )}
              </div>
            </div>
          ) : (
            <div class="grow rdEmpty">
              <Package />
              <p>
                {amount > 0
                  ? 'No new gear remains. Check materials for salvaged items.'
                  : 'No gear secured this time.'}
              </p>
            </div>
          )}
          <Button
            onClick={() => {
              if (item) inventoryItem.value = item.id;
              go('inventory');
            }}
          >
            <Package />
            View inventory
            <ChevronRight />
          </Button>
        </>
      ) : (
        <OtherLoot p={p} prior={prior} />
      )}
    </Panel>
  );
}

const metrics: [string, (r: Report) => number][] = [
  ['Total damage', total],
  ['Hero damage', (r) => r.damage],
  ['Defense damage', (r) => r.defenseDamage],
  ['Boss damage', (r) => r.bossDamage],
  ['Support', (r) => r.support],
  ['Control time', (r) => Math.round(r.control / 30)],
  ['Repairs', (r) => r.repairs],
  ['Critical hits', (r) => r.crits],
  ['Defeats', (r) => r.kills],
  ['Revives', (r) => r.revives],
  ['Times downed', (r) => r.deaths],
];
function TacticalValues({ stats, seconds }: { stats: Report; seconds: number }) {
  const values: [string, number][] = [
    ['Damage / s', Math.round(total(stats) / Math.max(1, seconds))],
    ...metrics.slice(1).map(([label, read]): [string, number] => [label, read(stats)]),
  ];
  return (
    <div class="rdValues">
      {values.map(([label, n]) => (
        <div key={label}>
          <small>{label}</small>
          <b>
            {fmt(n)}
            {label === 'Control time' ? ' s' : ''}
          </b>
        </div>
      ))}
    </div>
  );
}
function Timeline({ stats, seconds }: { stats: Report; seconds: number }) {
  const [scrub, setScrub] = useState(-1);
  const count = Math.max(1, stats.timeline.length, Math.ceil(seconds / 10));
  const step = Math.ceil(count / 100);
  const bars: Array<[number, number]> = [];
  for (let i = 0; i < count; i += step) {
    const chunk = stats.timeline.slice(i, i + step);
    bars.push(chunk.reduce<[number, number]>(([h, t], [x, y]) => [h + x, t + y], [0, 0]));
  }
  const peak = Math.max(1, ...bars.map(([hero, tower]) => hero + tower));
  const idx = Math.min(bars.length - 1, scrub);
  const interval =
    idx < 0 ? 'All combat' : timer(10 * step * idx) + ' – ' + timer(Math.min(seconds, 10 * step * (idx + 1)));
  const hero = idx < 0 ? stats.damage : bars[idx][0];
  const defense = idx < 0 ? stats.defenseDamage : bars[idx][1];
  return (
    <div class="rdTimeline stack tight">
      <div class="row between wrap">
        <h3>Damage timeline</h3>
        <small>{interval}</small>
      </div>
      <div class="row rdLegend">
        <span class="aqua">◆ Hero · {fmt(hero)}</span>
        <span class="honey">▰ Defenses · {fmt(defense)}</span>
      </div>
      <div
        class="rdChart events"
        onPointerLeave={() => setScrub(-1)}
        onPointerMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          setScrub(Math.max(0, Math.floor(((event.clientX - rect.left) * bars.length) / rect.width)));
        }}
      >
        {bars.map(([h, t], i) => (
          <div key={i} class={i === idx ? 'focused' : ''}>
            <i style={{ height: (100 * h) / peak + '%' }} />
            <b style={{ height: (100 * t) / peak + '%' }} />
          </div>
        ))}
        {peak <= 1 && <div class="rdChartEmpty">No damage dealt</div>}
        <input
          type="range"
          min="0"
          max={bars.length - 1}
          aria-label="Inspect damage timeline"
          value={Math.max(0, idx)}
          aria-valuetext={interval + ' · ' + fmt(hero) + ' hero, ' + fmt(defense) + ' defense damage'}
          onFocus={() => setScrub(Math.max(0, idx))}
          onBlur={() => setScrub(-1)}
          onInput={(e) => setScrub(+e.currentTarget.value)}
        />
      </div>
      <div class="row between">
        <small>0:00</small>
        <small>{10 * step} s intervals</small>
        <small>{timer(seconds)}</small>
      </div>
    </div>
  );
}
function PlayerList({
  s,
  selected,
  change,
}: {
  s: Snapshot;
  selected: string;
  change: (id: string) => void;
}) {
  const [metric, setMetric] = useState(0);
  const [label, read] = metrics[metric];
  const max = Math.max(1, ...s.players.map((p) => read(s.reports[p.id])));
  return (
    <Panel class="rdRoster" kicker="Party comparison">
      <select
        aria-label="Comparison metric"
        value={metric}
        onChange={(e) => setMetric(+e.currentTarget.value)}
      >
        {metrics.map(([title], i) => (
          <option key={i} value={i}>
            {title}
          </option>
        ))}
      </select>
      <div class="scroll stack tight grow">
        {s.players.map((p) => {
          const hero = p.deck[p.active],
            value = read(s.reports[p.id]);
          return (
            <button
              key={p.id}
              class="listrow rdHero"
              data-open-pane="1"
              aria-pressed={p.id === selected}
              onClick={() => change(p.id)}
            >
              <Art sheet="heroes" n={hero.classId} />
              <div class="stack tight grow">
                <div class="row between">
                  <b class="truncate">
                    {p.name}
                    {p.id === me().id ? ' · You' : ''}
                  </b>
                  <b>
                    {compact(value)}
                    {label === 'Control time' ? ' s' : ''}
                  </b>
                </div>
                <Bar val={value} max={max} color={p.id === selected ? 'gold' : ''} />
              </div>
            </button>
          );
        })}
      </div>
      <hr />
      <div class="row between">
        <h3>Party total</h3>
        <h3 class="honey">
          {fmt(s.players.reduce((n, p) => n + read(s.reports[p.id]), 0))}
          {label === 'Control time' ? ' s' : ''}
        </h3>
      </div>
    </Panel>
  );
}
function Performance({
  s,
  seconds,
  player,
  change,
}: {
  s: Snapshot;
  seconds: number;
  player: Player;
  change: (id: string) => void;
}) {
  const stats = s.reports[player.id],
    hero = player.deck[player.active];
  return (
    <>
      <PlayerList s={s} selected={player.id} change={change} />
      <Panel class="grow rdDetails">
        <div class="scroll stack grow" key={player.id}>
          <div class="row">
            <Art sheet="heroes" n={hero.classId} />
            <div class="grow">
              <small>
                {classes[hero.classId].name} · {hero.name}
              </small>
              <h2>{player.name}</h2>
            </div>
            <div class="rdSum">
              <small>Total damage</small>
              <h2 class="honey">{fmt(total(stats))}</h2>
            </div>
          </div>
          <TacticalValues stats={stats} seconds={seconds} />
          <Timeline stats={stats} seconds={seconds} />
          <small>
            Hero damage includes spells and companions. Boss damage counts toward total damage. Control time
            adds up across enemies.
          </small>
        </div>
      </Panel>
    </>
  );
}

type HeatProps = { map: number; state: number; heat: number[] };
function Field({ s, stage, pick, kind }: { s: Snapshot; stage: HeatProps; pick: string; kind?: number }) {
  const scene = layout(stage.map, s.config.seed, stage.state, s.config.mode);
  const b = scene.bounds;
  const project = (n: number) => 200 + (n * 186) / b;
  const { floor, edge } = fieldDrawing(scene);
  const transform = 'translate(200 200) scale(' + 186 / b + ')';
  const max = Math.max(1, ...stage.heat);
  const towers = stage.map === s.map ? s.towers.filter((t) => !t.temporary && t.owner === pick) : [];
  const marks = stage.heat.map((n, i) => ({ n, i })).filter((c) => c.n > 0);
  const sectors = Array.from({ length: 17 }, (_, i) => 14 + (i * 372) / 16);
  return (
    <svg
      viewBox="0 0 400 400"
      class="rdField"
      role="img"
      aria-label={
        'Kill density in ' +
        battlefield(stage.map, s.config.mode).name +
        '. ' +
        fmt(stage.heat.reduce((n, count) => n + count, 0)) +
        ' enemies defeated.'
      }
    >
      <defs>
        <radialGradient id="rdHeat">
          <stop stop-color="#fff5a3" />
          <stop offset=".46" stop-color="#ff9139" stop-opacity=".85" />
          <stop offset="1" stop-color="#fa5143" stop-opacity="0" />
        </radialGradient>
        <linearGradient id="rdSlate" x2="0" y2="1">
          <stop stop-color="#142440" />
          <stop offset="1" stop-color="#0b1326" />
        </linearGradient>
        <clipPath id="rdTerrain">
          <path d={floor} transform={transform} />
        </clipPath>
      </defs>
      <g clip-path="url(#rdTerrain)">
        <rect x="14" y="14" width="372" height="372" fill="url(#rdSlate)" />
        {sectors.map((x) => (
          <path
            key={x}
            d={'M ' + x + ' 14V386 M14 ' + x + ' H386'}
            stroke="#acbddf"
            stroke-opacity=".16"
            fill="none"
            stroke-width=".8"
          />
        ))}
        {scene.water.map((o, i) => (
          <rect
            key={i}
            x={project(o.x - o.w / 2)}
            y={project(-o.z - o.d / 2)}
            width={(o.w * 186) / b}
            height={(o.d * 186) / b}
            fill="#399db3"
            fill-opacity=".52"
          />
        ))}
        {scene.solids.map(
          (o, i) =>
            !(o.indoor && o.kind === 'roof') && (
              <rect
                key={i}
                x={project(o.x - o.w / 2)}
                y={project(-o.z - o.d / 2)}
                width={(o.w * 186) / b}
                height={(o.d * 186) / b}
                rx="1"
                fill={o.approach ? '#ebbf89' : '#627997'}
                fill-opacity={o.approach ? 0.5 : 0.29}
                stroke="#71819c"
                stroke-opacity=".4"
                stroke-width=".8"
              />
            ),
        )}
        {scene.lanes.map((lane, i) => (
          <polyline
            key={i}
            points={lane.map((p) => project(p.x) + ',' + project(-p.z)).join(' ')}
            fill="none"
            stroke="#eecaa2"
            stroke-opacity=".71"
            stroke-width="2.2"
            stroke-dasharray="4 3"
          />
        ))}
        {marks.map(({ n, i }) => {
          const power = Math.sqrt(n / max);
          return (
            <circle
              key={i}
              cx={14 + (((i % 16) + 0.5) * 372) / 16}
              cy={386 - ((Math.floor(i / 16) + 0.5) * 372) / 16}
              r={13 + power * 29}
              fill="url(#rdHeat)"
              opacity={0.32 + power * 0.65}
            >
              <title>{n} defeated</title>
            </circle>
          );
        })}
        {towers
          .filter((t) => t.kind === kind)
          .map((t) => (
            <circle
              key={t.id}
              cx={project(t.x)}
              cy={project(-t.z)}
              r={(t.range * 186) / b}
              fill="#62f3ed"
              fill-opacity=".055"
              stroke="#62f3ed"
              stroke-opacity=".36"
              stroke-width="1.6"
            />
          ))}
        {towers.map((t) => (
          <circle
            key={t.id}
            cx={project(t.x)}
            cy={project(-t.z)}
            r={t.kind === kind ? 5 : 3.4}
            fill={t.kind === kind ? '#fff5b4' : '#62f3ed'}
            stroke="#101c33"
            stroke-width="1.6"
          >
            <title>{defenses[t.kind].name + ' · ' + fmt(t.damage) + ' damage'}</title>
          </circle>
        ))}
        {scene.objectives.map((p, i) => (
          <path
            key={i}
            d="M0 -9 7 0 0 9 -7 0Z"
            fill="#ddfbff"
            stroke="#50dbf5"
            stroke-width="2.5"
            transform={'translate(' + project(p.x) + ' ' + project(-p.z) + ')'}
          />
        ))}
      </g>
      <path
        d={edge}
        transform={transform}
        fill="none"
        stroke="#d7bb79"
        stroke-width={(1.5 * b) / 186}
        stroke-linecap="round"
      />
      {scene.lanes.map(([p], i) => (
        <rect
          key={i}
          x={project(p.x) - 4}
          y={project(-p.z) - 4}
          width="8"
          height="8"
          fill="#ff896c"
          stroke="#412d43"
          stroke-width="1.8"
        />
      ))}
    </svg>
  );
}
function TowerTable({ r, kind, choose }: { r: Report; kind?: number; choose?: (n: number) => void }) {
  const rows = (r.deployments ?? []).slice().sort((a, b) => b.damage - a.damage);
  if (!rows.length) return <p>No defenses were built by this player.</p>;
  return (
    <div class="stack tight">
      {rows.map((t) => {
        const contributions = [
          t.healing && fmt(t.healing) + ' healing',
          t.repairs && fmt(t.repairs) + ' repairs',
          t.assists && fmt(t.assists) + ' damage added or prevented',
          t.control && (t.control / 30).toFixed(1) + ' s of control',
        ].filter(Boolean);
        const content = (
          <>
            <Art sheet="defenses" n={t.kind} />
            <div class="grow stack tight">
              <div class="row between wrap">
                <h3>
                  {defenses[t.kind].name} ×{t.placed}
                </h3>
                <b class="aqua">{fmt(t.damage)} dmg</b>
              </div>
              <small>
                {fmt(t.spent)} mana · {t.kills} kills · {t.spent ? fmt(t.damage / t.spent) : '—'} dmg / mana
              </small>
              {contributions.length > 0 && <small class="leaf">{contributions.join(' · ')}</small>}
            </div>
          </>
        );
        return choose ? (
          <button
            key={t.kind}
            class="listrow rdHero"
            aria-pressed={kind === t.kind}
            onClick={() => choose(t.kind)}
          >
            {content}
          </button>
        ) : (
          <div class="row rdArchivedTower rdHero" key={t.kind}>
            {content}
          </div>
        );
      })}
    </div>
  );
}
function FieldReport({ s, player, change }: { s: Snapshot; player: Player; change: (id: string) => void }) {
  const stages = [...(s.previousMaps ?? []), { map: s.map, state: s.state, heat: s.heat }];
  const [stage, setStage] = useState(stages.length - 1);
  const [kind, pick] = useState<number | undefined>();
  const current = stages[stage];
  const stats = s.reports[player.id];
  return (
    <>
      <Panel class="grow rdFieldPanel">
        <div class="row between">
          <h2>Kill density</h2>
          {stages.length > 1 ? (
            <select aria-label="Stage" value={stage} onChange={(e) => setStage(+e.currentTarget.value)}>
              {stages.map((v, i) => (
                <option key={i} value={i}>
                  {battlefield(v.map, s.config.mode).name}
                </option>
              ))}
            </select>
          ) : (
            <span class="honey">{battlefield(s.map, s.config.mode).name}</span>
          )}
        </div>
        <div class="rdFieldHolder grow">
          <Field s={s} stage={current} pick={player.id} kind={kind} />
        </div>
        <div class="row center wrap rdKey">
          <span>
            <i class="rdScale" /> Low to high
          </span>
          <span class="warn">■ Gate</span>
          <span class="aqua">◆ Heartstone</span>
          {stage === stages.length - 1 && <span class="aqua">● Defense</span>}
        </div>
      </Panel>
      <Panel class="rdTowers">
        <Head extra={<small>{fmt(stats.defenseDamage)} damage</small>}>Defense efficiency</Head>
        <select
          aria-label="Builder"
          value={player.id}
          onChange={(e) => {
            change(e.currentTarget.value);
            pick(undefined);
          }}
        >
          {s.players.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.id === me().id ? ' · You' : ''}
            </option>
          ))}
        </select>
        <small>
          Totals include sold and destroyed defenses across the run. Select a type to see remaining coverage
          in the final region.
        </small>
        <div class="scroll grow">
          <TowerTable r={stats} kind={kind} choose={(n) => pick(n === kind ? undefined : n)} />
        </div>
        {s.objectives.length > 0 && (
          <>
            <Head>Final Heartstones</Head>
            {s.objectives.map((o, i) => (
              <div key={i} class="row rdHealth">
                <Heart class={o.hp ? 'aqua' : 'warn'} />
                <div class="grow">
                  <Bar val={o.hp} max={o.maxHp} />
                </div>
                <b>
                  {fmt(o.hp)} / {fmt(o.maxHp)}
                </b>
              </div>
            ))}
          </>
        )}
      </Panel>
    </>
  );
}

export function Results() {
  const s = snap.value;
  return s?.players.length ? <RunResults key={s.config.runId} s={s} /> : <History />;
}
function nextChapter(entry: RecordEntry | undefined) {
  return entry?.mode === ModeId.Campaign && entry.result === 'victory' && maps[entry.map + 1]
    ? entry.map + 1
    : undefined;
}
function RunResults({ s }: { s: Snapshot }) {
  const p = me(),
    entry = p.records.find((r) => r.runId === s.config.runId);
  const baseline = started.value?.id === p.id ? started.value : p;
  const outcome = entry?.result ?? s.phase;
  const [celebrate, setCelebrate] = useState(
    outcome === 'victory' && !settings.value.reducedMotion && lastPresentation !== s.config.runId,
  );
  const skip = useCallback(() => setCelebrate(false), [setCelebrate]);
  const [tab, setTab] = useState(0);
  const self = localPlayer(s) ?? s.players[0];
  const [selected, change] = useState(self.id);
  const person = s.players.find((player) => player.id === selected) ?? self;
  const mainHero = p.heroes.find((h) => h.id === self.deck[self.active].id) ?? selectedHero(p);
  const group = party.value;
  const cfg = group?.choice ?? s.config;
  const seconds = entry?.seconds ?? Math.max(1, Math.ceil(s.tick / 30));
  const next = nextChapter(entry);
  useScene({
    mode: 'hero',
    hero: display(p, mainHero),
    celebrate: celebrate && !settings.value.reducedMotion,
  });
  useEffect(() => {
    lastPresentation = s.config.runId;
  }, [s.config.runId]);
  if (celebrate && !settings.value.reducedMotion) return <Celebration skip={skip} />;
  return (
    <main class={'shell rdReport ' + (tab ? 'dark' : '')}>
      <Header title="Mission report" exit={null}>
        <Tabs tabs={['Rewards', 'Performance', 'Battlefield']} value={tab} onChange={setTab} />
        <Button class="rdHistoryLink" accent="bare" title="Run history" onClick={() => go('history')}>
          <Clock />
          <span>Run history</span>
        </Button>
      </Header>
      <Stage
        class={'rdStage ' + (!tab ? 'rdSummary' : '')}
        panes={
          [
            ['Report', 'Loot'],
            ['Party', 'Statistics'],
            ['Map', 'Defenses'],
          ][tab]
        }
        gallery={!tab}
        key={tab}
      >
        {tab === 0 ? (
          <>
            <Debrief s={s} p={p} prior={baseline} entry={entry} />
            <div class="rdHeroStage">
              <Title result={outcome} />
              <div class="rdChampion">
                <h3>{mainHero.name}</h3>
                <div class="row">
                  <span>
                    <Crosshair /> {fmt(s.reports[self.id].kills)} kills
                  </span>
                  <span>
                    <Swords /> {compact(total(s.reports[self.id]))} damage
                  </span>
                </div>
              </div>
            </div>
            <Spoils p={p} prior={baseline} result={outcome} />
          </>
        ) : tab === 1 ? (
          <Performance s={s} seconds={seconds} player={person} change={change} />
        ) : (
          <FieldReport s={s} player={person} change={change} />
        )}
      </Stage>
      <footer class="rdActions row">
        <Button onClick={() => void leave()}>
          <Castle />
          Return to camp
        </Button>
        <Button onClick={() => go('world')}>
          <Map />
          World map
        </Button>
        <div class="grow" />
        {group && group.size > 1 && (
          <Button accent="bare" onClick={() => go('party')}>
            <Users />
            Party · {group.size}
          </Button>
        )}
        {next != null ? (
          <Button
            disabled={!group || !!group.proposal}
            accent="gold"
            title={maps[next].name}
            onClick={() => {
              destination.value = {
                map: next,
                mode: 0,
                modifiers: [...cfg.modifiers],
                difficulty: cfg.difficulty,
                scaling: cfg.scaling,
              };
              go('world');
            }}
          >
            <ArrowRight />
            Next chapter
          </Button>
        ) : (
          <Button
            disabled={!group || !!group.proposal || cfg.difficulty >= 10005}
            title={'Raise difficulty to ' + difficultyName(cfg.difficulty + 1)}
            onClick={() => propose({ ...cfg, difficulty: cfg.difficulty + 1 })}
          >
            <ArrowUp />
            Try {difficultyName(Math.min(10005, cfg.difficulty + 1))}
          </Button>
        )}
        <Button
          disabled={!group || !!group.proposal}
          accent={next != null ? 'bare' : 'gold'}
          onClick={() => propose(cfg)}
        >
          <RotateCcw />
          {group && group.size > 1 ? 'Vote to replay' : 'Play again'}
        </Button>
      </footer>
    </main>
  );
}
function RecordDetails({ entry }: { entry: RecordEntry }) {
  const p = me();
  const best = p.bests[[entry.map, entry.mode, entry.difficulty].join('-')];
  const [tab, setTab] = useState(0);
  return (
    <Panel class="rdRecordDetails grow">
      <div class="row between">
        <div>
          <small>
            {modes[entry.mode].name} · {difficultyName(entry.difficulty)}
          </small>
          <h2>{battlefield(entry.map, entry.mode).name}</h2>
        </div>
        <div class="rdSum">
          <h3 class={tone(entry.result)}>{resultText[entry.result] ?? entry.result}</h3>
          <small>
            Wave {entry.wave} · {timer(entry.seconds)}
          </small>
        </div>
      </div>
      <div class="row between wrap">
        <small>
          {when(entry.date)}
          {entry.scaling &&
            ' · ' + { open: 'Unrestricted', sync: 'Synchronized', mentor: 'Mentor' }[entry.scaling]}
        </small>
        {best !== undefined && (
          <small class="honey">
            <Trophy /> Personal best ·{' '}
            {([ModeId.Survival, ModeId.EndlessRift] as number[]).includes(entry.mode)
              ? 'Wave ' + best
              : timer(best)}
          </small>
        )}
      </div>
      {!!entry.modifiers?.length && (
        <small>{entry.modifiers.map((i) => modifiers[i].name).join(' · ')}</small>
      )}
      <Tabs tabs={['Performance', 'Defenses']} value={tab} onChange={setTab} />
      <div class="scroll stack grow" key={tab}>
        {tab === 0 ? (
          <>
            <Head extra={<span class="honey">{fmt(total(entry.stats))}</span>}>Total damage</Head>
            <TacticalValues stats={entry.stats} seconds={entry.seconds} />
            <Timeline stats={entry.stats} seconds={entry.seconds} />
          </>
        ) : (
          <TowerTable r={entry.stats} />
        )}
      </div>
      <Button
        accent="gold"
        onClick={() => {
          destination.value = {
            map: entry.map,
            mode: entry.mode,
            difficulty: entry.difficulty,
            modifiers: entry.modifiers ?? [],
            scaling: entry.scaling ?? 'open',
          };
          go('world');
        }}
      >
        {entry.mode === ModeId.DailyChallenge ? 'View today’s challenge' : 'View mission'}
        <ArrowRight />
      </Button>
    </Panel>
  );
}
export function History() {
  const p = me();
  const [selected, pick] = useState(p.records[0]?.runId ?? '');
  const [mode, setMode] = useState(-1);
  const [outcome, setOutcome] = useState('');
  const entries = p.records.filter(
    (r) => (mode < 0 || r.mode === mode) && (!outcome || r.result === outcome),
  );
  const chosen = entries.find((r) => r.runId === selected) ?? entries[0];
  useScene({ mode: 'hero', hero: display(p, selectedHero(p)) });
  return (
    <Shell
      title="Run history"
      class="dark rdHistory"
      panes={['Missions', 'Report']}
      initialPane={p.records.length ? 0 : 1}
    >
      <Panel class="rdArchive" kicker={p.records.length + ' / 30 saved runs'} title="Recent missions">
        <div class="grid">
          <select value={mode} aria-label="Activity" onChange={(e) => setMode(+e.currentTarget.value)}>
            <option value="-1">All activities</option>
            {modes.map(
              (m, i) =>
                i !== 7 && (
                  <option key={i} value={i}>
                    {m.name}
                  </option>
                ),
            )}
          </select>
          <select value={outcome} aria-label="Outcome" onChange={(e) => setOutcome(e.currentTarget.value)}>
            <option value="">All outcomes</option>
            {Object.entries(resultText).map(([k, name]) => (
              <option key={k} value={k}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div class="scroll stack tight grow">
          {entries.map((r) => (
            <button
              key={r.runId}
              class="listrow rdRecord"
              data-open-pane="1"
              aria-pressed={chosen?.runId === r.runId}
              onClick={() => pick(r.runId)}
            >
              <RegionArt map={r.map} mode={r.mode} />
              <div class="stack tight grow">
                <h3>{battlefield(r.map, r.mode).name}</h3>
                <small>
                  {modes[r.mode].name} · {difficultyName(r.difficulty)}
                </small>
                <div class="row between">
                  <small class={tone(r.result)}>{resultText[r.result] ?? r.result}</small>
                  <small>{goal(r)}</small>
                </div>
              </div>
            </button>
          ))}
        </div>
      </Panel>
      {chosen ? (
        <SavedReport
          key={[p.id, p.realm, chosen.runId].join('/')}
          profile={p}
          entry={chosen}
          details={RecordDetails}
        />
      ) : (
        <Panel class="rdEmpty grow">
          <Crest />
          <h2>{p.records.length ? 'No matching runs' : 'Your first expedition awaits'}</h2>
          <p>
            {p.records.length
              ? 'Change a filter to find a different mission.'
              : 'Completed runs appear here with your damage, support and defense statistics.'}
          </p>
          {p.records.length ? (
            <Button
              onClick={() => {
                setMode(-1);
                setOutcome('');
              }}
            >
              Clear filters
            </Button>
          ) : (
            <Button accent="gold" onClick={() => go('world')}>
              World map <ArrowRight />
            </Button>
          )}
        </Panel>
      )}
    </Shell>
  );
}
