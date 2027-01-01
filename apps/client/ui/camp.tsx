import { usePatchNotes } from './patchNotes';
import { useState } from 'preact/hooks';
import {
  ArrowRight,
  ChevronLeft,
  ScanFace,
  PersonStanding,
  BookOpen,
  ChevronRight,
  Clock,
  Crown,
  Heart,
  Plus,
  RotateCcw,
  Settings,
  Users,
  Compass,
  LockKeyhole,
  Check,
  BookMarked,
  ShieldHalf,
  Sparkles,
} from 'lucide-preact';
import {
  nativeTools,
  abilities,
  classes,
  defenses,
  featured,
  maps,
  modes,
  weapons,
} from '../../../packages/content';
import { ModeId } from '../../../packages/content/ids';
import {
  armorSkins,
  attributeChoices,
  availableAppearance,
  bodyTypes,
  celebrations,
  defaultAppearance,
  hairStyles,
  markings,
  masteryRequired,
  pointRules,
  poses,
  species,
  starterPets,
  styleEffects,
  styleUnlocked,
  voices,
  xpRequired,
  type Appearance,
  type Hero,
  type Profile,
} from '../../../packages/progression';
import {
  editId,
  act,
  ask,
  back,
  canLinkAccount,
  display,
  go,
  invitation,
  me,
  orbit,
  previousRoom,
  realm,
  selected,
  selectedHero,
  user,
  working,
} from '../store';
import { join, headquarters } from '../net';
import { key } from '../settings';
import { voicePreview } from '../play/sound';
import {
  Art,
  Bar,
  Button,
  Crest,
  Header,
  IconButton,
  Panel,
  HeaderPurse,
  Stage,
  Rule,
  Shell,
  Step,
  Tabs,
  Tool,
  useScene,
} from './common';
import { Insignia, PrestigeMark, type Hall } from './insignia';
import './camp.css';
import { RealmWindow } from './realmWindow';
import { Preview, previewBounds } from './preview';

const palette = [
  '#173e62',
  '#24b4b1',
  '#468667',
  '#7da13a',
  '#5d4035',
  '#942d31',
  '#da7040',
  '#edbf62',
  '#fff2c7',
  '#c3cbdf',
  '#874cbb',
  '#1a1930',
];
const skinColors = ['#f9d1ab', '#edb183', '#d79971', '#bd805b', '#874f34', '#623925', '#482a24', '#86a7a5'];
function startHero(id = '') {
  editId.value = id;
  go('create');
}
export function Pins({
  count,
  kind,
  click,
  names,
  status,
  select = -1,
}: {
  count: number;
  kind: 'world' | 'camp';
  click: (n: number) => void;
  names: string[];
  status?: ('cleared' | 'open' | 'locked')[];
  select?: number;
}) {
  return (
    <div class={kind + 'Pins'}>
      {Array.from({ length: count }, (_, i) => (
        <button
          class={'pin ' + (!names[i] ? 'empty' : '')}
          aria-label={names[i] || 'Add to deck'}
          title={(names[i] || 'Add to deck') + (status?.[i] ? ' · ' + status[i] : '')}
          data-chapter={status?.[i]}
          aria-pressed={i === select}
          data-pin={kind}
          data-index={i}
          onClick={() => click(i)}
        >
          {names[i] ? (
            <>
              <span>
                {status?.[i] === 'locked' ? <LockKeyhole /> : status?.[i] === 'cleared' ? <Check /> : i + 1}
              </span>
              <b>{names[i]}</b>
            </>
          ) : (
            <Plus />
          )}
        </button>
      ))}
    </div>
  );
}
// Keep a draft for each class while the player compares starting heroes.
// The only way to discard a draft here is the explicit confirmation below.
function useLook(original: Hero | undefined) {
  const [c, setClass] = useState(original?.classId ?? 2);
  const [drafts, setDrafts] = useState(() =>
    classes.map((_, i) =>
      original?.classId === i ? availableAppearance(me(), original.appearance) : defaultAppearance(i),
    ),
  );
  const setAppearance = (appearance: Appearance) =>
    setDrafts((existing) => existing.map((draft, i) => (i === c ? appearance : draft)));
  const reset = () =>
    ask(
      'Reset appearance?',
      'Restore the default ' +
        classes[c].name +
        ' appearance, armor and style? Your hero’s name and equipment will stay the same.',
      'Reset appearance',
      () => {
        setAppearance(defaultAppearance(c));
        orbit.yaw = orbit.pitch = 0;
      },
    );
  return { c, setClass, a: drafts[c], setAppearance, reset };
}
export function CreateHero() {
  const p = me(),
    original = p.heroes.find((h) => h.id === editId.value);
  const { c, setClass, a, setAppearance, reset } = useLook(original);
  const [name, setName] = useState(original?.name ?? '');
  const [step, setStep] = useState(0);
  const [closeup, focusFace] = useState(false);
  const hero = classes[c];
  const patch = (update: Partial<Appearance>) => setAppearance({ ...a, ...update });
  const option = (label: string, k: keyof Appearance, options: string[]) => (
    <Step
      label={label}
      options={options}
      value={a[k] as number}
      change={(i) => {
        patch({ [k]: i });
        if (k === 'voice') voicePreview(i);
      }}
    />
  );
  const effect = (label: string, kind: 'aura' | 'trail') => {
    const choices = styleEffects
      .map((style, id) => ({ id, name: style.name, skin: style[kind], locked: !styleUnlocked(p, kind, id) }))
      .sort((a, b) => a.skin - b.skin);
    const next = choices.find((choice) => choice.locked);
    return (
      <div class="stack tight">
        <label class="row between">
          {label}
          <select value={a[kind]} onChange={(e) => patch({ [kind]: +e.currentTarget.value })}>
            {choices.map(({ id, name, skin, locked }) => (
              <option key={id} value={id} disabled={locked}>
                {name}
                {locked && ' · Defeat ' + armorSkins[skin]}
              </option>
            ))}
          </select>
        </label>
        {next && (
          <small class="row tight">
            <LockKeyhole class="honey" size={14} />
            Defeat {armorSkins[next.skin]} for the {next.name} {kind}.
          </small>
        )}
      </div>
    );
  };
  const color = (label: string, k: keyof Appearance, paletteList = palette) => (
    <div class="dyeRow">
      <div class="row between">
        <b>{label}</b>
        <input
          type="color"
          aria-label={label}
          value={a[k]}
          onInput={(e) => patch({ [k]: e.currentTarget.value })}
        />
      </div>
      <div class="swatches">
        {paletteList.map((col) => (
          <button
            type="button"
            aria-label={label + ' ' + col}
            title={col}
            aria-pressed={col === a[k]}
            onClick={() => patch({ [k]: col })}
            style={{ background: col }}
          />
        ))}
      </div>
    </div>
  );
  useScene({
    mode: 'hero',
    closeup,
    hero: {
      classId: c,
      appearance: a,
      weapon: hero.weapons[0],
      pet: !p.heroes.length ? { kind: starterPets[c] } : undefined,
    },
    celebrate: step === 2,
  });
  const invite = p.heroes.length ? undefined : invitation();
  const submit = (
    <Button class="cta" accent="gold" disabled={working.value} onClick={() => void confirm()}>
      {original
        ? 'Save appearance'
        : p.heroes.length
          ? 'Recruit hero'
          : invite?.room
            ? 'Join party'
            : 'Enter camp'}{' '}
      <ArrowRight />
    </Button>
  );
  async function confirm() {
    const value = name.trim() || hero.name;
    const after = await act(
      original
        ? { type: 'appearance', hero: original.id, name: value, appearance: a }
        : { type: 'create', classId: c, name: value, appearance: a },
    );
    if (!after) return;
    selected.value = original?.id ?? after.heroes.at(-1)!.id;
    if (original) {
      back();
      return;
    }
    go('camp', true);
    if (invite?.room) await join(invite.room, invite.invite);
  }
  return (
    <main class="shell creation">
      <Header
        title={original ? 'Customize hero' : p.heroes.length ? 'Recruit a hero' : 'Choose your hero'}
        exit={p.heroes.length ? back : null}
      >
        {!p.heroes.length && (
          <IconButton title="Account" onClick={() => go('account')}>
            <ShieldHalf />
          </IconButton>
        )}
      </Header>
      <Stage gallery panes={['Class', 'Customize']} initialPane={original ? 1 : 0}>
        <Panel class="rail originClass" kicker={original ? 'Current class' : 'Starting class'}>
          <div class="scroll stack">
            {!original && (
              <div class="classes" role="group" aria-label="Hero class">
                {classes.map((h, i) => (
                  <button
                    type="button"
                    aria-label={h.name}
                    title={h.name}
                    aria-pressed={i === c}
                    onClick={() => setClass(i)}
                  >
                    <Art sheet="heroes" n={i} />
                    <span>{h.name}</span>
                  </button>
                ))}
              </div>
            )}
            <h2 class="className" key={c}>
              {hero.name}
            </h2>
            <div class="row classVitals">
              <span>
                <Heart size={16} class="warn" /> {hero.hp} health
              </span>
              <span style={{ color: hero.color }}>◆ {hero.resource}</span>
            </div>
            <p>{hero.passive}</p>
            <div class="kicker classLabel">Starting weapons</div>
            {hero.weapons.map((i) => (
              <div class="row classGun">
                <Art sheet="equipment" n={weapons[i].icon} />
                <div>
                  <b>{weapons[i].name}</b>
                  <small>
                    {weapons[i].primary} · {weapons[i].alternate}
                  </small>
                </div>
              </div>
            ))}
            <div class="kicker classLabel">Defenses</div>
            <div class="row startingDefenses">
              {nativeTools('defense', c).map((id) => (
                <Art sheet="defenses" n={id} title={defenses[id].name} />
              ))}
            </div>
            {!p.heroes.length && (
              <>
                <div class="kicker classLabel">Companion</div>
                <Tool kind="pets" n={starterPets[c]} />
              </>
            )}
            <small>Any class can use any weapon. Learn other classes’ tools in Skills.</small>
          </div>
          <div class="quickEnter">{submit}</div>
        </Panel>
        <div class="centerTrack">
          <div class="modelTools">
            <IconButton title="Rotate left" onClick={() => (orbit.yaw -= Math.PI / 4)}>
              <ChevronLeft />
            </IconButton>
            <span>Drag to rotate</span>
            <IconButton title="Rotate right" onClick={() => (orbit.yaw += Math.PI / 4)}>
              <ChevronRight />
            </IconButton>
            <button
              class="portraitToggle"
              aria-pressed={closeup}
              onClick={() => {
                orbit.yaw = orbit.pitch = 0;
                focusFace(!closeup);
              }}
            >
              {closeup ? (
                <>
                  <PersonStanding />
                  Full body
                </>
              ) : (
                <>
                  <ScanFace />
                  Portrait
                </>
              )}
            </button>
          </div>
        </div>
        <Panel class="wide heroform">
          <label class="stack">
            <span class="kicker">Hero name</span>
            <input
              value={name}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void confirm();
              }}
              onInput={(e) => setName(e.currentTarget.value)}
              maxLength={24}
              placeholder={hero.name}
            />
          </label>
          <Tabs tabs={['Appearance', 'Armor', 'Style']} value={step} onChange={setStep} />
          <div class="scroll stack grow styling" key={step}>
            {step === 0 ? (
              <>
                {option('Species', 'species', species)}
                {option('Build', 'body', bodyTypes)}
                {option(
                  'Face',
                  'face',
                  Array.from({ length: 16 }, (_, i) => 'No. ' + (i + 1)),
                )}
                {option('Hair', 'hair', hairStyles)}
                {option('Mark', 'mark', markings)}
                {color('Skin', 'skin', skinColors)}
                {color('Hair color', 'hairColor')}
                {color('Eyes', 'eyes')}
              </>
            ) : step === 1 ? (
              <>
                <label class="stack tight">
                  Armor style
                  <select value={a.armor} onChange={(e) => patch({ armor: +e.currentTarget.value })}>
                    {armorSkins.map((n, i) => (
                      <option value={i} disabled={!p.cosmetics.includes(i)}>
                        {n}
                        {!p.cosmetics.includes(i) ? ' · Locked' : ''}
                      </option>
                    ))}
                  </select>
                </label>
                {color('Armor dye', 'dye')}
                {color('Trim', 'trim')}
              </>
            ) : (
              <>
                {option('Voice', 'voice', voices)}
                {option('Idle pose', 'idle', poses)}
                {option('Victory', 'celebration', celebrations)}
                {effect('Aura', 'aura')}
                {effect('Trail', 'trail')}
              </>
            )}
          </div>
          <Button accent="bare" class="resetLook" onClick={reset}>
            <RotateCcw />
            Reset look
          </Button>
          {submit}
        </Panel>
      </Stage>
    </main>
  );
}
const hall: [Hall, string][] = [
  ['roster', 'Heroes'],
  ['inventory', 'Inventory'],
  ['skills', 'Skills'],
  ['runes', 'Runes'],
  ['pets', 'Companions'],
];
// Compact layouts share a short 3D viewport with the deck below it.
// Keep the invisible hero selectors off the scenery above their heads
// and off the adjacent controls, even when the hit areas are enlarged.
function heroClip() {
  const box = previewBounds.value;
  if (!box) return;
  const top = box.y + box.height * 0.27;
  return `inset(${top}px calc(100% - ${box.x + box.width}px) calc(100% - ${box.y + box.height}px) ${box.x}px)`;
}

function CampHeader() {
  const p = me();
  const guest = user.value?.isAnonymous;
  return (
    <header class="campChrome">
      <div class="wordmark">
        <Crest />
        <div>
          Relic<small>Defenders</small>
        </div>
      </div>
      <RealmWindow />
      <div class="row rightActions">
        <button
          class="accountBadge"
          aria-label="Account"
          title={guest ? (canLinkAccount.value ? 'Account · Link guest account' : 'Guest save') : 'Account'}
          onClick={() => go('account')}
        >
          <span class="truncate">
            {p.name}
            <small>
              {guest ? 'Guest account' : 'Account'} · {realm.value === 'eternal' ? 'Eternal' : p.season}
            </small>
          </span>
          <ShieldHalf />
          <span class="compactAccount">Account</span>
        </button>
        <HeaderPurse />
        <IconButton title="Settings" onClick={() => go('settings')}>
          <Settings />
        </IconButton>
      </div>
    </header>
  );
}
function campChallenges(p: Profile) {
  return p.pinned.length
    ? p.challenges.filter((c) => p.pinned.includes(c.id))
    : p.challenges.filter((c) => c.category === 'daily');
}
function CampJournal() {
  const p = me();
  const event = featured();
  const tasks = campChallenges(p);
  const ready = tasks.filter((c) => !c.claimed && c.progress >= c.goal).length;
  return (
    <aside class="campJournal">
      <div class="eventTile">
        <Art sheet="lands" n={event} />
        <div class="eventCopy">
          <span class="kicker">
            <Compass />
            Featured region
          </span>
          <h3>{maps[event].name}</h3>
          <span class="honey">+15% loot</span>
        </div>
      </div>
      <button
        class="campTasks"
        aria-label="Challenges"
        data-pinned={!!p.pinned.length}
        onClick={() => go('challenges')}
      >
        <span class="taskTitle">
          <span>{p.pinned.length ? 'Pinned challenges' : 'Daily challenges'}</span>
          {!!ready && <span class="aqua">{ready} ready</span>}
          <ChevronRight />
        </span>
        <span class="taskList">
          {tasks.map((c) => (
            <span class="challenge" title={c.name} key={c.id}>
              <div class="row between full">
                <span>{c.description}</span>
                <b class={c.progress >= c.goal ? 'aqua' : ''}>
                  {c.claimed ? 'Claimed' : c.progress >= c.goal ? 'Ready' : c.progress + ' / ' + c.goal}
                </b>
              </div>
              <Bar val={c.progress} max={c.goal} />
            </span>
          ))}
        </span>
      </button>
    </aside>
  );
}
function CampIdentity({ hero }: { hero: Hero }) {
  const heroClass = classes[hero.classId].name;
  return (
    <>
      <div class="campName">
        <span class="heroName" key={hero.id}>
          {hero.name}
        </span>
        <span class="degree">
          <PrestigeMark rank={hero.prestige} /> {hero.name !== heroClass && heroClass + ' · '}Level{' '}
          {hero.level}
        </span>
      </div>
      {(hero.level === 100 || attributeChoices(hero) > 0) && <PrestigeEntry hero={hero} />}
      <div class="deckRule" title={hero.xp + ' / ' + xpRequired(hero.level) + ' XP'}>
        <Bar val={hero.xp} max={xpRequired(hero.level)} color="gold" />
      </div>
    </>
  );
}
function CampFooter() {
  return (
    <footer class="campFooter">
      <button onClick={() => go('codex')}>
        <BookMarked />
        Codex
      </button>
      <button onClick={() => go('history')}>
        <Clock />
        Run history
      </button>
      <div class="grow" />
      <button onClick={() => go('help')}>
        <BookOpen />
        Field guide
      </button>
    </footer>
  );
}
export function Camp() {
  const p = me(),
    deck = p.deck.map((id) => p.heroes.find((h) => h.id === id)!);
  // A hero inspected in storage need not be equipped in the party.
  const hero = deck.find((h) => h.id === selected.value) ?? deck[0];
  usePatchNotes(p.id);
  const other = previousRoom.value;
  const returningHome = other?.choice.mode === ModeId.Headquarters;
  const q = invitation();
  useScene({
    mode: 'camp',
    heroes: Array.from({ length: 4 }, (_, i) => (deck[i] ? display(p, deck[i]) : null)),
    selected: p.deck.indexOf(hero.id),
  });
  function chooseHero(i: number) {
    const target = deck[i];
    if (target) {
      selected.value = target.id;
      if (target === hero) go('roster');
    } else if (p.heroes.length > deck.length) go('roster');
    else startHero();
  }
  return (
    <main class="shell camp">
      <CampHeader />
      <div class="stage campStage">
        <Preview />
        <div class="campl">
          <button
            class="journey primary"
            aria-label="Play"
            title={returningHome ? 'Rejoin ' + other.host + ' in Headquarters' : 'Enter Headquarters'}
            onClick={() => void headquarters()}
          >
            <span class="playCopy">
              Play
              <small class="truncate">{returningHome ? 'Rejoin ' + other.host : 'Enter Headquarters'}</small>
            </span>
            <ArrowRight />
          </button>
          <nav class="campnav" aria-label="Hero management">
            {hall.map(([k, label]) => (
              <button aria-label={label} onClick={() => go(k)}>
                <Insignia name={k} />
                <span>{label}</span>
                {(k === 'inventory' || k === 'skills') && <kbd>{key(k)}</kbd>}
              </button>
            ))}
          </nav>
          <button class="friendsButton" aria-label="Party & friends" onClick={() => go('party')}>
            <Users />
            Party & friends<kbd>{key('party')}</kbd>
          </button>
        </div>
        <div class="campr">
          <div class="campInvites">
            {other && !returningHome && (
              <Button accent="teal" onClick={() => void join(other.id)}>
                Rejoin {other.host} · {modes[other.choice.mode].name}
              </Button>
            )}
            {q.room && q.room !== other?.id && (
              <Button accent="teal" onClick={() => void join(q.room, q.invite)}>
                Accept party invitation
              </Button>
            )}
          </div>
          <CampJournal />
        </div>
        <div class="campPins" style={{ clipPath: heroClip() }}>
          {deck.map((h, i) => (
            <button
              aria-label={'Select ' + h.name}
              data-pin="camp"
              data-index={i}
              title={h.name}
              onClick={() => chooseHero(i)}
            />
          ))}
        </div>
        <div class="deckStrip">
          <CampIdentity hero={hero} />
          <div class="row" role="group" aria-label="Hero deck">
            {deck.length > 1 &&
              deck.map((h, i) => (
                <button
                  class="deckPortrait"
                  aria-label={'Choose ' + h.name}
                  title={i === 0 ? h.name + ' · Deck leader' : h.name}
                  aria-pressed={hero.id === h.id}
                  onClick={() => chooseHero(i)}
                >
                  <Art sheet="heroes" n={h.classId} />
                  {i === 0 && <Crown aria-hidden="true" />}
                </button>
              ))}
            {deck.length < 4 && (
              <button class="addHero" onClick={() => chooseHero(deck.length)}>
                <Plus />
                Add hero
              </button>
            )}
          </div>
        </div>
      </div>
      <CampFooter />
    </main>
  );
}
/** Open the prestige screen. It glows while there is something to claim. */
function PrestigeEntry({ hero }: { hero: Hero }) {
  const waiting = attributeChoices(hero);
  const ready = hero.level === 100 || waiting > 0;
  return (
    <Button
      class={'prestigeEntry' + (ready ? ' ready' : '')}
      onClick={() => {
        selected.value = hero.id;
        go('prestige');
      }}
    >
      {hero.prestige ? <PrestigeMark rank={hero.prestige} plain /> : <Sparkles />}
      {waiting
        ? 'Choose ' + (waiting === 1 ? 'an attribute' : waiting + ' attributes')
        : hero.level === 100
          ? 'Ready to prestige'
          : hero.prestige
            ? 'Prestige ' + hero.prestige
            : 'Prestige'}
    </Button>
  );
}
function RosterKit({ hero }: { hero: Hero }) {
  const specialty = classes[hero.classId];
  return (
    <div class="rosterKit stack" key={hero.id}>
      <div class="kicker">{specialty.name}</div>
      <p>{specialty.passive}</p>
      <div class="row between">
        <small>Abilities</small>
        <div class="row tight">
          {[...hero.abilities, hero.ultimate].map((id) => (
            <Art sheet="abilities" n={id} title={abilities[id].name} />
          ))}
        </div>
      </div>
      <div class="row between">
        <small>Defenses</small>
        <div class="row tight">
          {hero.defenses.map((id) => (
            <Art sheet="defenses" n={id} title={defenses[id].name} />
          ))}
        </div>
      </div>
    </div>
  );
}
export function Roster() {
  const p = me(),
    h = selectedHero(p),
    idx = p.deck.indexOf(h.id),
    available = p.deck.length < 4;
  useScene({ mode: 'hero', hero: display(p, h) });
  function deck(ids: string[]) {
    void act({ type: 'deck', deck: ids }, 'Deck updated');
  }
  return (
    <Shell title="Hero roster" class="rosterPage" gallery panes={['Heroes', 'Deck & style']}>
      <Panel class="rail" kicker={p.heroes.length + ' / 24 heroes'} title="Your company">
        <div class="scroll stack grow">
          {p.heroes.map((hero) => (
            <button
              class="listrow"
              aria-pressed={hero.id === h.id}
              onClick={() => (selected.value = hero.id)}
            >
              <Art sheet="heroes" n={hero.classId} />
              <div class="grow truncate">
                <h3>
                  <PrestigeMark rank={hero.prestige} /> {hero.name}
                </h3>
                <small>
                  {classes[hero.classId].name} · Lv. {hero.level}
                </small>
              </div>
              {hero.id === p.deck[0] ? (
                <Crown class="honey" aria-label="Deck leader" />
              ) : (
                p.deck.includes(hero.id) && <kbd>{p.deck.indexOf(hero.id) + 1}</kbd>
              )}
            </button>
          ))}
        </div>
        <RosterKit hero={h} />
        <Button class="cta" accent="gold" disabled={p.heroes.length >= 24} onClick={() => startHero()}>
          <Plus />
          Recruit a hero
        </Button>
      </Panel>
      <div class="centerTrack">
        <small>Drag to rotate</small>
      </div>
      <Panel class="wide" title={h.name} kicker={classes[h.classId].name + ' · Level ' + h.level}>
        <small>
          {h.xp} / {xpRequired(h.level)} XP
        </small>
        <Bar val={h.xp} max={xpRequired(h.level)} />
        <PrestigeEntry hero={h} />
        <div class="scroll stack">
          <Rule>Deck · {p.deck.length} / 4</Rule>
          {p.deck.map((id, i) => {
            const entry = p.heroes.find((v) => v.id === id)!;
            return (
              <div class="row rosterMember">
                <kbd>{i + 1}</kbd>
                <Art sheet="heroes" n={entry.classId} />
                <div class="grow">
                  <b class="truncate">{entry.name}</b>
                  <small>
                    {classes[entry.classId].name} · Lv. {entry.level}
                  </small>
                </div>
                {i === 0 && <Crown class="honey" aria-label="Deck leader" />}
                {i === idx ? (
                  <IconButton
                    title="Remove from deck"
                    disabled={p.deck.length === 1}
                    onClick={() => deck(p.deck.filter((j) => j !== h.id))}
                  >
                    −
                  </IconButton>
                ) : (
                  <Button
                    onClick={() => {
                      const next = [...p.deck];
                      next[i] = h.id;
                      if (idx >= 0) next[idx] = entry.id;
                      deck(next);
                    }}
                  >
                    {idx >= 0 ? 'Swap' : 'Replace'}
                  </Button>
                )}
              </div>
            );
          })}
          {idx < 0 && available && <Button onClick={() => deck([...p.deck, h.id])}>Add to deck</Button>}
          <p>
            Your first hero leads. Switch freely in preparation or every 30 seconds in combat. The entire deck
            earns XP.
          </p>
          <h3>Account mastery {p.mastery}</h3>
          <Bar val={p.masteryXp} max={masteryRequired} color="gold" />
          <p>
            Max-level experience builds mastery. Each rank gives {pointRules.mastery} skill points to every
            hero who has reached level 100. Permanent combat bonuses have a cap.
          </p>
        </div>
        <div class="grid">
          <Button onClick={() => go('inventory')}>Inventory</Button>
          <Button onClick={() => go('skills')}>Skills</Button>
        </div>
        <Button accent="teal" onClick={() => startHero(h.id)}>
          <ScanFace /> Customize
        </Button>
      </Panel>
    </Shell>
  );
}
