import { SlotId } from '../../../packages/progression/catalog';
import { useEffect, useState } from 'preact/hooks';
import {
  ArrowRight,
  Award,
  BadgeCheck,
  BookOpen,
  Bookmark,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Compass,
  Crown,
  DoorClosed,
  Crosshair,
  Eye,
  Gem,
  Hammer,
  LockKeyhole,
  MapPinned,
  PawPrint,
  Pin,
  Play,
  RefreshCw,
  Shield,
  ShieldCheck,
  Skull,
  Sparkles,
  Sword,
  Swords,
  Trophy,
} from 'lucide-preact';
import {
  classes,
  defenses,
  elements,
  enemies,
  featured,
  indoorMaps,
  indoorSiege,
  maps,
  pets,
  weapons,
} from '../../../packages/content';
import {
  codex,
  collectionAwards,
  collectionPercent,
  effects,
  formatStats,
  milestones,
  proficiency,
  recipes,
  regions,
  runeTypes,
  slotNames,
  uniqueChance,
  uniques,
  type Challenge,
  type CraftOperation,
  type Discovery,
  type Profile,
} from '../../../packages/progression';
import type { View } from '../render/core/api';
import { defenseModels, reachText } from '../play/defensePlacement';
import { settings } from '../settings';
import {
  act,
  ask,
  codexTarget,
  display,
  fail,
  go,
  inventoryItem,
  me,
  openMap,
  orbit,
  refresh,
  selectedHero,
  working,
} from '../store';
import {
  Art,
  Bar,
  Button,
  Head,
  IconButton,
  ItemArt,
  Panel,
  Purse,
  Rule,
  Shell,
  Tabs,
  fmt,
  useScene,
} from './common';
import { NoItems, SearchFilter, useSource, visitSource } from './buildsCommon';
import './builds.css';
import './journal.css';

type Category = Discovery['category'];
const icons = {
  Weapons: Sword,
  Armor: Shield,
  Runes: Gem,
  Pets: PawPrint,
  Bestiary: Skull,
  Bosses: Crown,
  Maps: MapPinned,
  Uniques: Sparkles,
  Cosmetics: Eye,
  Achievements: Trophy,
  Recipes: Hammer,
  Defenses: ShieldCheck,
};
const groups = Object.keys(icons) as Category[];
const title = (s: string) => s[0].toUpperCase() + s.slice(1);
const isKnown = (p: Profile, d: Discovery) => (p.collection ?? p.discovered).includes(d.id);
const secret = (p: Profile, d: Discovery) =>
  d.category === 'Achievements' && milestones[d.kind].category === 'hidden' && !isKnown(p, d);
const unresolved = (c: Challenge) => c.category === 'hidden' && c.progress < c.goal;
const serviceNotes: Record<CraftOperation, string> = {
  upgrade: 'Spend Gold and local materials to raise the base level. Infusion can take it past level 100.',
  reforge: 'Reroll the values of every unlocked affix. You can lock valuable rolls before reforging.',
  ascend: 'Raise rarity and add a new affix. Divine is the final tier.',
  enchant: 'Choose a new element. The first elemental rune in a socket takes priority.',
  extract: 'Dismantle an unequipped item to keep one standard effect. All runes return to your library.',
  imprint: 'Spend Essence to replace one standard effect with a compatible extracted effect.',
  unlock: 'Open another rune socket up to the item’s rarity limit.',
  masterwork: 'Enhance one affix by 20% of its original value, up to three times. This binds the item.',
  transmog: 'Apply a different appearance without changing combat bonuses.',
  salvage: 'Dismantle unequipped gear for its regional materials. Recover socketed runes.',
  infuse:
    'Sacrifice a higher-level item for the same slot. The receiving item keeps its rolls and takes the new level.',
};
function JournalIcon({ entry: d, hidden }: { entry: Discovery; hidden: boolean }) {
  const n = d.kind,
    Icon = icons[d.category];
  return (
    <span class={'journalIcon ' + (hidden ? 'unknown' : '')}>
      {d.category === 'Weapons' ? (
        <ItemArt gear={{ slot: 0, weapon: n, tier: 2 }} />
      ) : d.category === 'Armor' ? (
        <ItemArt gear={{ slot: n, weapon: -1, tier: 2 }} />
      ) : d.category === 'Uniques' ? (
        <ItemArt gear={{ ...uniques[n], tier: 5 }} />
      ) : d.category === 'Pets' ? (
        <Art sheet="pets" n={n} />
      ) : d.category === 'Defenses' ? (
        <Art sheet="defenses" n={n} />
      ) : d.category === 'Maps' ? (
        <Art sheet="lands" n={n} />
      ) : (
        <Icon />
      )}
      {hidden && <CircleHelp />}
    </span>
  );
}
function model(p: Profile, entry: Discovery, step: number, replay: number): View {
  const { kind: id, category } = entry;
  const hero = display(p, selectedHero(p));
  const base = { mode: 'inspect', center: 0.497 } as const;
  switch (category) {
    case 'Weapons':
      return { ...base, kind: 'weapon', id };
    case 'Armor':
      return { ...base, kind: 'armor', id: hero.appearance?.armor ?? 0, hero };
    case 'Runes':
      return { ...base, kind: 'rune', id: runeTypes[id].element, variant: id };
    case 'Pets':
      return { ...base, kind: 'pet', id, stage: step % 3, rare: step >= 3 };
    case 'Bestiary':
      return { ...base, kind: 'enemy', id };
    case 'Bosses':
      return { ...base, kind: 'boss', id };
    case 'Maps':
      return { ...base, kind: 'map', id };
    case 'Defenses': {
      const { tier, variant } = defenseModels[id][step];
      return { ...base, kind: 'defense', id, tier, variant, replay };
    }
    case 'Cosmetics':
      return { ...base, kind: 'armor', id, hero };
    case 'Achievements':
      return { ...base, kind: 'decor', id: 8 };
    case 'Recipes':
      return { ...base, kind: 'weapon', id: 12 };
    case 'Uniques': {
      const data = uniques[id];
      if (data.weapon >= 0)
        return { ...base, kind: 'weapon', id: data.weapon, element: data.element, variant: 5 };
      if (data.slot === SlotId.RelicI) return { ...base, kind: 'rune', id: data.element };
      return { ...base, kind: 'armor', id: id + 1, hero };
    }
  }
}
function EntryInfo({ entry: d, p }: { entry: Discovery; p: Profile }) {
  const n = d.kind;
  const field = (label: string, value: string | number) => (
    <div class="row between">
      <span class="muted">{label}</span>
      <b>{value}</b>
    </div>
  );
  const element = (i: number) => (
    <div class="row between">
      <span class="muted">Element</span>
      <b style={{ color: elements[i].color }}>{elements[i].name}</b>
    </div>
  );
  switch (d.category) {
    case 'Weapons': {
      const w = weapons[n];
      return (
        <>
          {field('Primary', w.primary)}
          {field('Alternate', w.alternate)}
          {field('Base hit', w.damage)}
          {field('Reach', w.range + ' m')}
          {element(w.element)}
          {w.ammo > 0 && field('Magazine', w.ammo)}
          {field('Proficiency', proficiency(p.weapons[n]) + ' / 50')}
        </>
      );
    }
    case 'Armor':
      return (
        <>
          <p>
            {n === 12
              ? 'A relic boosts the defense in its matching slot. Elemental runes and enchantments can change its attacks.'
              : n === 8
                ? 'Wear two rings at once. Their effects and set bonuses add together.'
                : 'Applies its bonuses to the whole build. Wear two, four or six pieces of one set to activate its bonuses.'}
          </p>
          {field('Pieces owned', p.items.filter((g) => g.slot === n).length)}
        </>
      );
    case 'Runes': {
      const r = runeTypes[n];
      return (
        <>
          <p>{r.description}</p>
          {r.element ? element(r.element) : <small>Fits any gear with an open socket.</small>}
          {field('Runes owned', p.runes.filter((x) => x.kind === n).length)}
          <h3>At level 10</h3>
          {r.specs.map((s) => (
            <div>
              <b>{s.name}</b>
              <small>{formatStats(s.stats)}</small>
            </div>
          ))}
        </>
      );
    }
    case 'Pets':
      return (
        <>
          {field('Ability', pets[n].ability)}
          {field('Cooldown', pets[n].cooldown + 's')}
          {element(pets[n].element)}
          {field('Hatched', p.pets.filter((x) => x.kind === n).length)}
          {field('Eggs', p.eggs[n])}
          <p>Grows at 700 and 3,600 XP. An egg has an 8% chance of a rare color.</p>
        </>
      );
    case 'Bestiary': {
      const enemy = enemies[n];
      return (
        <>
          <p>{enemy.counter}</p>
          {field('Base health', enemy.hp)}
          {field('Base hit', enemy.damage)}
          {field('Reach', enemy.reach + ' m')}
          {field('Speed', enemy.speed + ' m/s')}
          <Head>Habitats</Head>
          {maps.map((m, i) =>
            m.roster.includes(n) ? (
              <Button onClick={() => openMap(i)}>
                {m.name}
                <ArrowRight />
              </Button>
            ) : null,
          )}
        </>
      );
    }
    case 'Bosses':
    case 'Maps': {
      const region = maps[n];
      return (
        <>
          {d.category === 'Maps' && (
            <>
              <p>{region.mechanic}</p>
              {field('Weather', region.weather)}
              {field('Gates', region.gates)}
              {field('Objectives', region.objectives)}
              <small>{region.roster.map((i) => enemies[i].name).join(' · ')}</small>
              <h3>{region.boss}</h3>
            </>
          )}
          <p>{region.counter}</p>
          {indoorMaps[n] && field('Indoor siege', indoorMaps[n].name)}
          {field('Local material', regions[n])}
          {field('Boss unique', uniques[n].name)}
        </>
      );
    }
    case 'Uniques': {
      const u = uniques[n],
        special = effects[u.signature];
      return (
        <>
          {field('Type', u.weapon >= 0 ? weapons[u.weapon].name : slotNames[u.slot])}
          {element(u.element)}
          <h3 class="honey">{special.name}</h3>
          <p>{special.description}</p>
          <small>
            Only members of the original party can receive this in a trade. A bound item stays with its owner.
          </small>
          {field('Boss hunt chance', uniqueChance(p, n, 20 + (featured() === n ? 15 : 0)) + '%')}
          <Bar val={p.pity[n]} max={14} color="gold" />
          <small>{p.pity[n]} misses · Guaranteed by drop 15. Additional modifiers raise the chance.</small>
        </>
      );
    }
    case 'Cosmetics':
      return (
        <p>
          Change your armor in the hero editor or apply this style at the Blacksmith. Unlocks carry over
          between realms.
        </p>
      );
    case 'Achievements': {
      const record = p.challenges.find((x) => x.id === milestones[n].id)!;
      return secret(p, d) ? (
        <p>Discover this hidden achievement through play.</p>
      ) : (
        <>
          <p>{record.description}</p>
          <Bar val={record.progress} max={record.goal} />
          {field('This realm', fmt(record.progress) + ' / ' + fmt(record.goal))}
          <Purse balances={record.reward} />
        </>
      );
    }
    case 'Recipes':
      return <p>{serviceNotes[recipes[n].op]}</p>;
    case 'Defenses': {
      const tower = defenses[n];
      return (
        <>
          <p>{tower.description}</p>
          {field('Class', classes[tower.classId].name)}
          {field('Build cost', tower.cost + ' mana · ' + tower.du + ' DU')}
          {field('Surface', title(tower.surface))}
          {field('Base coverage', reachText({ kind: n, range: tower.range }))}
          {element(tower.element)}
          {field('Proficiency', proficiency(p.defenses[n]) + ' / 50')}
        </>
      );
    }
  }
}
function EntryActions({ entry: d, p }: { entry: Discovery; p: Profile }) {
  const n = d.kind;
  const gear = p.items.find((g) =>
    d.category === 'Armor'
      ? g.slot === n
      : d.category === 'Weapons'
        ? g.weapon === n
        : d.category === 'Uniques'
          ? g.unique === n
          : false,
  );
  const target = d.category === 'Weapons' ? 0 : d.category === 'Armor' ? n : -1;
  const boss = ['Uniques', 'Bosses', 'Cosmetics'].includes(d.category);
  const direct = ['Weapons', 'Armor', 'Cosmetics'].includes(d.category);
  const zone = maps[d.map];
  return (
    <div class="stack tight">
      {target >= 0 && (
        <Button
          aria-pressed={p.target === target}
          disabled={working.value}
          onClick={() =>
            void act({ type: 'options', target: p.target === target ? -1 : target }, 'Loot target updated')
          }
        >
          <Crosshair />
          {p.target === target ? 'Clear loot target' : 'Target ' + slotNames[target] + ' drops'}
        </Button>
      )}
      {!!gear && (
        <Button
          onClick={() => {
            inventoryItem.value = gear.id;
            go('inventory');
          }}
        >
          View owned gear
        </Button>
      )}
      {direct && (d.category !== 'Cosmetics' || d.map === -1) && (
        <Button onClick={() => visitSource('market', d)}>
          Find in Marketplace
          <ArrowRight />
        </Button>
      )}
      {d.category === 'Runes' && (
        <Button onClick={() => visitSource('runes', d)}>
          Craft at Rune Laboratory
          <ArrowRight />
        </Button>
      )}
      {d.category === 'Pets' && (
        <Button onClick={() => visitSource('pets', d)}>
          Find egg at Pet Sanctuary
          <ArrowRight />
        </Button>
      )}
      {d.category === 'Achievements' && (
        <Button onClick={() => visitSource('challenges', d)}>
          Open challenge
          <ArrowRight />
        </Button>
      )}
      {d.category === 'Defenses' && (
        <Button onClick={() => visitSource('skills', d)}>
          View defense skills
          <ArrowRight />
        </Button>
      )}
      {d.category === 'Recipes' && (
        <Button onClick={() => visitSource('forge', d)}>
          Open Blacksmith
          <ArrowRight />
        </Button>
      )}
      {zone && d.category !== 'Defenses' && d.category !== 'Bestiary' && (
        <Button accent="gold" onClick={() => openMap(d.map, boss ? 2 : 0)}>
          <MapPinned />
          {zone.name}
          <ChevronRight />
        </Button>
      )}
      {(d.category === 'Maps' || d.category === 'Bosses') && indoorMaps[d.map] && (
        <Button onClick={() => openMap(d.map, indoorSiege)}>
          <DoorClosed />
          {indoorMaps[d.map].name}
          <ChevronRight />
        </Button>
      )}
    </div>
  );
}
function CollectionAwards({ p }: { p: Profile }) {
  const score = collectionPercent(p);
  return (
    <>
      <Head extra={<small>{score}% complete</small>}>Milestones</Head>
      <div class="grid journalAwards">
        {collectionAwards.map((v) => (
          <div class={score >= v.percent ? 'earned' : ''}>
            <small>
              {score >= v.percent ? <Check /> : <LockKeyhole />} {v.percent}% · {v.description}
            </small>
            <b>{v.name}</b>
          </div>
        ))}
      </div>
    </>
  );
}
function CodexPreview({
  entry: d,
  p,
  select,
  amount,
}: {
  entry: Discovery;
  p: Profile;
  select: (step: number) => void;
  amount: number;
}) {
  const known = isKnown(p, d),
    hidden = secret(p, d);
  const [reveal, show] = useState(false),
    [step, change] = useState(0),
    [replay, restart] = useState(0);
  const motion = d.category === 'Defenses' && !settings.value.reducedMotion;
  const options =
    d.category === 'Pets'
      ? ['Hatchling', 'Young', 'Mature', 'Rare hatchling', 'Rare young', 'Rare mature']
      : d.category === 'Defenses'
        ? defenseModels[d.kind].map((v) => v.name)
        : [];
  const tracked = p.tracked.includes(d.id);
  const Icon = icons[d.category];
  useScene(model(p, d, step, replay));
  return (
    <>
      <div
        class={
          'centerTrack journalPreview ' +
          (d.category === 'Defenses' ? 'defensePreview ' : '') +
          (!reveal && !known ? 'silhouette' : '')
        }
      >
        {!reveal && !known && (
          <Button
            onClick={() => {
              show(true);
              if (motion) restart((r) => r + 1);
            }}
          >
            <Eye />
            Preview model
          </Button>
        )}
        {options.length > 0 && (reveal || known) && (
          <select
            aria-label="Model variant"
            value={step}
            onChange={(e) => {
              change(+e.currentTarget.value);
              if (motion) restart((r) => r + 1);
            }}
          >
            {options.map((name, i) => (
              <option value={i}>{name}</option>
            ))}
          </select>
        )}
        <div class="row">
          <IconButton title="Previous entry" disabled={amount < 2} onClick={() => select(-1)}>
            <ChevronLeft />
          </IconButton>
          {motion && (known || reveal) ? (
            <button
              type="button"
              class="replayDefense"
              aria-label="Replay activation"
              title="Replay activation · Drag the model to rotate"
              onClick={() => restart((r) => r + 1)}
            >
              <Play aria-hidden="true" size={16} /> <span>Replay</span>
            </button>
          ) : (
            <span>Drag to rotate</span>
          )}
          <IconButton title="Next entry" disabled={amount < 2} onClick={() => select(1)}>
            <ChevronRight />
          </IconButton>
        </div>
      </div>
      <Panel class="buildSide">
        <Head
          extra={
            <IconButton
              title={tracked ? 'Stop tracking' : 'Track entry'}
              aria-pressed={tracked}
              disabled={working.value || (!tracked && p.tracked.length >= 12)}
              onClick={() =>
                void act({ type: 'track', id: d.id }, tracked ? 'Removed from tracking' : 'Entry tracked')
              }
            >
              <Bookmark fill={tracked ? 'currentColor' : 'none'} />
            </IconButton>
          }
        >
          <span class="kicker">
            <Icon /> {d.category}
          </span>
        </Head>
        <h2>{hidden ? 'Hidden achievement' : d.name}</h2>
        <b class={known ? 'leaf' : 'muted'}>
          {known ? (
            <>
              <BadgeCheck /> Discovered
            </>
          ) : (
            <>
              <LockKeyhole /> Undiscovered
            </>
          )}
        </b>
        <div class="scroll grow stack" key={d.id}>
          <EntryInfo entry={d} p={p} />
          {!hidden && d.category !== 'Achievements' && (
            <>
              <Rule />
              <Head>Source</Head>
              <p>{d.source}</p>
              {d.category === 'Weapons' && (
                <small>
                  Targeting increases the chance of a weapon. The weapon type is rolled separately.
                </small>
              )}
              {d.category === 'Armor' && (
                <small>Target this slot for 55% of regular rolls. Other rolls may still match.</small>
              )}
            </>
          )}
        </div>
        <EntryActions entry={d} p={p} />
      </Panel>
    </>
  );
}
export function Codex() {
  const p = me();
  const [term, search] = useState(''),
    [category, choose] = useState<Category | ''>(''),
    [tab, show] = useState(0);
  const q = term.trim().toLowerCase();
  const options = codex.filter(
    (d) =>
      (!category || d.category === category) &&
      (!tab ||
        (tab === 1 && !isKnown(p, d)) ||
        (tab === 2 && p.tracked.includes(d.id)) ||
        (tab === 3 && isKnown(p, d))) &&
      (secret(p, d)
        ? 'Hidden achievement'
        : [
            d.name,
            d.category,
            d.source,
            maps[d.map]?.name ?? '',
            d.category === 'Maps' || d.category === 'Bosses' ? (indoorMaps[d.map]?.name ?? '') : '',
            regions[d.map] ?? '',
            d.category === 'Uniques' ? effects[uniques[d.kind].signature].description : '',
          ].join(' ')
      )
        .toLowerCase()
        .includes(q),
  );
  const d = options.find((v) => v.id === codexTarget.value) ?? options[0];
  const score = collectionPercent(p);
  const pick = (entry: Discovery) => {
    codexTarget.value = entry.id;
    orbit.yaw = orbit.pitch = 0;
  };
  const move = (step: number) => pick(options[(options.indexOf(d) + options.length + step) % options.length]);
  return (
    <Shell
      title="Codex"
      panes={d ? ['Collection', 'Details'] : ['Collection']}
      gallery={!!d}
      class={'buildScreen journal ' + (!d ? 'dark' : '')}
      tools={
        <Button accent="bare" onClick={() => go('challenges')}>
          <Trophy />
          Challenges
        </Button>
      }
    >
      <Panel class="buildRail">
        <Head
          extra={
            <small>
              {(p.collection ?? p.discovered).length} / {codex.length}
            </small>
          }
        >
          Account collection
        </Head>
        <Bar val={score} color="gold" />
        <SearchFilter value={term} change={search} label="Search names, sources or maps" />
        <select
          aria-label="Codex category"
          value={category}
          onChange={(e) => choose(e.currentTarget.value as Category | '')}
        >
          <option value="">All categories · {score}%</option>
          {groups.map((key) => (
            <option value={key}>
              {key} · {collectionPercent(p, key)}%
            </option>
          ))}
        </select>
        <Tabs value={tab} onChange={show} tabs={['All', 'Missing', 'Tracked ' + p.tracked.length, 'Known']} />
        {options.length ? (
          <div class="scroll grow stack tight" key={term + category + tab}>
            {options.map((entry) => (
              <button
                type="button"
                class="buildItem"
                key={entry.id}
                aria-pressed={entry === d}
                data-open-pane="1"
                onClick={() => pick(entry)}
              >
                <JournalIcon entry={entry} hidden={!isKnown(p, entry)} />
                <div class="grow">
                  <b>{secret(p, entry) ? 'Hidden achievement' : entry.name}</b>
                  <small>{entry.category}</small>
                </div>
                {p.tracked.includes(entry.id) ? (
                  <Bookmark class="honey" fill="currentColor" />
                ) : isKnown(p, entry) ? (
                  <Check class="leaf" />
                ) : (
                  <ChevronRight />
                )}
              </button>
            ))}
          </div>
        ) : (
          <NoItems title="No matching entries">
            <Button
              onClick={() => {
                search('');
                choose('');
                show(0);
              }}
            >
              Clear filters
            </Button>
          </NoItems>
        )}
        <CollectionAwards p={p} />
      </Panel>
      {d ? (
        <CodexPreview key={d.id} entry={d} p={p} select={move} amount={options.length} />
      ) : (
        <div class="grow" />
      )}
    </Shell>
  );
}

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
const emblems = {
  daily: CalendarDays,
  weekly: RefreshCw,
  career: Trophy,
  weapon: Sword,
  defense: Shield,
  exploration: Compass,
  cooperative: Swords,
  hardcore: Skull,
  experimental: Sparkles,
  hidden: LockKeyhole,
};
const ready = (c: Challenge) => !c.claimed && c.progress >= c.goal;
const challengeLabel = (c: Challenge) => (unresolved(c) ? 'Hidden challenge' : c.name);
function DailyReset() {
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
  const Icon = emblems[c.category],
    hidden = unresolved(c);
  return (
    <button
      type="button"
      data-open-pane="2"
      class={'buildItem journalChallenge ' + (ready(c) ? 'complete' : '')}
      aria-pressed={selected}
      onClick={click}
    >
      <span class="journalIcon">{c.claimed ? <BadgeCheck class="leaf" /> : <Icon />}</span>
      <div class="grow stack tight">
        <div class="row between">
          <h3>
            {challengeLabel(c)} {p.pinned.includes(c.id) && <Pin class="honey" fill="currentColor" />}
          </h3>
          {c.claimed ? (
            <small class="leaf">Claimed</small>
          ) : ready(c) ? (
            <small class="honey">Ready</small>
          ) : (
            !hidden && (
              <small>
                {fmt(c.progress)} / {fmt(c.goal)}
              </small>
            )
          )}
        </div>
        <small>{hidden ? 'Discover this challenge through play.' : c.description}</small>
        {!hidden && !c.claimed && <Bar val={c.progress} max={c.goal} color={ready(c) ? 'gold' : ''} />}
      </div>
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
      <span class="kicker">{title(c.category)} challenge</span>
      <h2>{challengeLabel(c)}</h2>
      {!unresolved(c) && (
        <>
          <p>{c.description}</p>
          <Bar val={c.progress} max={c.goal} color={ready(c) ? 'gold' : ''} />
          <small>
            {fmt(c.progress)} / {fmt(c.goal)}
          </small>
        </>
      )}
      <div class="journalReward stack">
        <h3>
          <Award /> {c.claimed ? 'Rewards collected' : 'Rewards'}
        </h3>
        <Purse balances={c.reward} />
      </div>
      {!c.claimed && (
        <>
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
        </>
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
      class="dark buildScreen journal"
      tools={
        <Button accent="bare" onClick={() => go('codex')}>
          <BookOpen />
          Codex
        </Button>
      }
    >
      <div class="buildColumns journalColumns">
        <Panel>
          <Head extra={<small>{p.realm === 'eternal' ? 'Eternal' : p.season}</small>}>Challenge log</Head>
          <div class="grow scroll stack tight">
            <button
              type="button"
              class="buildItem"
              data-open-pane="1"
              aria-pressed={!group}
              onClick={() => jump('')}
            >
              <Award />
              <b class="grow">All challenges</b>
              <span>
                {p.challenges.filter((x) => x.claimed).length} / {p.challenges.length}
              </span>
            </button>
            {sections.map((section) => {
              const values = p.challenges.filter((x) => x.category === section);
              const Icon = emblems[section];
              return (
                <button
                  type="button"
                  class="buildItem"
                  data-open-pane="1"
                  aria-pressed={section === group}
                  onClick={() => jump(section)}
                >
                  <Icon />
                  <b class="grow">{title(section)}</b>
                  {values.some(ready) && <Sparkles class="honey" />}
                  <small>
                    {values.filter((x) => x.claimed).length} / {values.length}
                  </small>
                </button>
              );
            })}
          </div>
          <DailyReset />
        </Panel>
        <Panel>
          <Head extra={<small>{options.length} shown</small>}>{group ? title(group) : 'All challenges'}</Head>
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
            <div class="scroll grow stack" key={group + tab}>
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
        <Panel>
          <div class="scroll grow stack" key={c?.id}>
            {c && <ChallengeReward p={p} c={c} />}
            <Rule />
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
        </Panel>
      </div>
    </Shell>
  );
}
