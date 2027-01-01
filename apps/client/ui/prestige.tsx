import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import {
  BookOpen,
  Check,
  Crosshair,
  HeartPulse,
  LockKeyhole,
  PawPrint,
  ShieldHalf,
  Sparkles,
  Sword,
  Wind,
  WandSparkles,
} from 'lucide-preact';
import { classes } from '../../../packages/content';
import {
  attributeCap,
  attributeChoices,
  attributeRank,
  attributes,
  pointRules,
  prestigePreview,
  xpRequired,
  type Hero,
} from '../../../packages/progression';
import { act, ask, display, me, selectedHero, snap, working } from '../store';
import { settings } from '../settings';
import { crest, crestCount } from '../play/crests';
import { prestigeSound } from '../play/sound';
import { Bar, Button, Head, HeroChoice, Panel, Rule, Shell, useScene } from './common';
import { PrestigeMark } from './insignia';
import './prestige.css';

const icons = [Sword, HeartPulse, Wind, Crosshair, WandSparkles, ShieldHalf, PawPrint, BookOpen];
const looks = [
  'A sunburst at your feet and rising embers',
  'A second sunburst that turns the other way',
  'Three lights that circle your shoulders',
  'A sun behind your shoulders',
  'A double sun behind your shoulders',
];
/** Prestige is only possible away from a mission. */
const away = () => !snap.value || snap.value.phase === 'fortress';

function Attributes({
  hero,
  pick,
  choose,
  open,
}: {
  hero: Hero;
  pick?: number;
  choose: (id: number) => void;
  open: boolean;
}) {
  return (
    <div class="scroll grow attributeList">
      {attributes.map(({ name, description }, id) => {
        const rank = attributeRank(hero, id),
          full = rank >= attributeCap;
        const Icon = icons[id];
        return (
          <button
            type="button"
            class="attribute"
            key={id}
            aria-pressed={pick === id}
            disabled={full || !open}
            data-owned={rank > 0 || undefined}
            onClick={() => choose(id)}
          >
            <span class="attributeIcon">
              <Icon />
            </span>
            <span class="grow">
              <b>{name}</b>
              <small>{description}</small>
            </span>
            <span class="attributePips" role="img" aria-label={'Rank ' + rank + ' of ' + attributeCap}>
              {Array.from({ length: attributeCap }, (_, i) => (
                <i
                  key={i}
                  data-on={i < rank || undefined}
                  data-next={(pick === id && i === rank) || undefined}
                />
              ))}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Ladder({ rank, shown, show }: { rank: number; shown: number; show: (rank: number) => void }) {
  return (
    <div class="crestLadder" role="group" aria-label="Preview a rank">
      {Array.from({ length: crestCount }, (_, i) => i + 1).map((step) => (
        <button
          type="button"
          key={step}
          aria-pressed={Math.min(shown, crestCount) === step}
          aria-label={'Preview prestige ' + step + ' · ' + crest(step).name}
          data-locked={step > rank || undefined}
          onClick={() => show(step)}
        >
          <PrestigeMark rank={step} />
        </button>
      ))}
    </div>
  );
}

type Moment = { rank: number; hero: string; attribute?: number };
const ceremonyMs = 5200;
/** The rank rises over the hero in the new light. Any press ends it early. */
function Ceremony({ rank, hero, attribute, close }: Moment & { close: () => void }) {
  const still = settings.value.reducedMotion;
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    prestigeSound(true);
    panel.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    // Without motion nothing signals the end, so the player closes it.
    if (still) return;
    const timer = setTimeout(close, ceremonyMs);
    return () => clearTimeout(timer);
  }, [close, still]);
  return (
    <div
      class={'ascension' + (still ? ' still' : '')}
      style={{ '--crest': crest(rank).color }}
      ref={panel}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={hero + ' reached prestige ' + rank}
      onClick={close}
      onKeyDown={(event) => {
        if (['Enter', 'Escape', 'Space'].includes(event.code)) {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }}
    >
      <div class="ascensionRays" aria-hidden="true" />
      <div class="ascensionFlash" aria-hidden="true" />
      <div class="ascensionTitle">
        <PrestigeMark rank={rank} plain />
        <small>{crest(rank).name}</small>
        <h1>Prestige {rank}</h1>
        <p>
          {hero} rises again
          {attribute !== undefined && (
            <>
              {' '}
              with <b>{attributes[attribute].name}</b>
            </>
          )}
        </p>
        <Button accent="gold" onClick={close}>
          Continue
        </Button>
      </div>
    </div>
  );
}

function Rewards({ hero, next }: { hero: Hero; next: number }) {
  return (
    <ul class="prestigeRewards">
      <li>
        <PrestigeMark rank={next} plain />
        <span>
          <b>{crest(next).name} crest</b>
          <small>Beside your name in missions, the party and results</small>
        </span>
      </li>
      <li>
        <Sparkles />
        <span>
          <b>{next > crestCount ? 'The Eternal Sun stays' : 'New light on your hero'}</b>
          <small>{looks[Math.min(next, crestCount) - 1]}</small>
        </span>
      </li>
      <li>
        <Check />
        <span>
          <b>{pointRules.prestige} skill points for good</b>
          <small>
            {hero.prestige
              ? 'On top of the ' + hero.prestige * pointRules.prestige + ' you have'
              : 'And the Sunfire skin'}
          </small>
        </span>
      </li>
    </ul>
  );
}

const focusChoice = () =>
  document.querySelector<HTMLElement>('.attribute:not(:disabled)')?.focus({ preventScroll: true });

/** Confirm a choice the hero already earned. */
const askAttribute = (h: Hero, id: number, saved: () => void) => {
  const { name, description } = attributes[id];
  ask(
    'Choose ' + name + '?',
    description + '\nThis choice is permanent for ' + h.name + '.',
    'Choose ' + name,
    () =>
      void act({ type: 'attribute', hero: h.id, attribute: id }, h.name + ' gained ' + name).then(
        (ok) => ok && saved(),
      ),
  );
};
const askPrestige = (h: Hero, id: number | undefined, saved: () => void) => {
  const choice =
    id === undefined
      ? ''
      : 'Permanent attribute: ' + attributes[id].name + ', ' + attributes[id].description + '.\n\n';
  ask(
    'Prestige ' + h.name + '?',
    choice + prestigePreview,
    'Prestige',
    () =>
      void act({
        type: 'prestige',
        hero: h.id,
        confirm: true,
        ...(id !== undefined && { attribute: id }),
      }).then((ok) => ok && saved()),
  );
};

interface RankProps {
  hero: Hero;
  shown: number;
  show: (rank: number) => void;
  /** An attribute has to be picked before the button can prestige. */
  choosing: boolean;
  label: string;
  proceed: () => void;
}
function RankPanel({ hero: h, shown, show, choosing, label, proceed }: RankProps) {
  const ready = h.level === 100;
  return (
    <Panel class="buildRail prestigeRank">
      <div class="prestigeCrest">
        {h.prestige ? (
          <PrestigeMark rank={h.prestige} plain />
        ) : (
          <span class="crestSeat" aria-hidden="true" />
        )}
        <div>
          <div class="kicker">{h.prestige ? crest(h.prestige).name : classes[h.classId].name}</div>
          <h2>{h.prestige ? 'Prestige ' + h.prestige : 'Not yet prestiged'}</h2>
          <small>
            {h.name} · Lv. {h.level}
          </small>
        </div>
      </div>
      <Ladder rank={h.prestige} shown={shown} show={show} />
      <div class="scroll grow stack">
        <Rule>Prestige {h.prestige + 1}</Rule>
        <Rewards hero={h} next={h.prestige + 1} />
        <p>
          Your hero starts over at level 1 with their skills refunded. Gear, companions, attributes and
          mastery stay.
        </p>
      </div>
      {!ready && (
        <div class="stack tight">
          <div class="row between">
            <small>Level {h.level} / 100</small>
            <small>
              {h.xp} / {xpRequired(h.level)} XP
            </small>
          </div>
          <Bar val={h.level + h.xp / xpRequired(h.level)} max={100} color="gold" />
        </div>
      )}
      <Button
        class="cta"
        accent="gold"
        data-open-pane={choosing ? '1' : undefined}
        disabled={!ready || !away() || working.value}
        onClick={proceed}
      >
        {ready ? <Sparkles /> : <LockKeyhole />}
        {label}
      </Button>
      {!away() && <small>Finish or leave your mission first.</small>}
    </Panel>
  );
}

const rankLabel = (ready: boolean, waiting: number, choosing: boolean, name: string) => {
  if (!ready) return 'Reach level 100';
  if (waiting) return 'Choose your open attributes first';
  return choosing ? 'Choose an attribute' : 'Prestige' + (name && ' with ' + name);
};
const choicePrompt = (waiting: number, earning: boolean) => {
  if (waiting) return waiting + (waiting === 1 ? ' attribute to choose' : ' attributes to choose');
  return earning ? 'Choose one to keep forever' : 'One more at every prestige';
};

export function Prestige() {
  const p = me(),
    h = selectedHero(p);
  const [draft, setDraft] = useState<{ hero: string; id: number }>();
  const [look, setLook] = useState<{ hero: string; rank: number }>();
  const [moment, celebrate] = useState<Moment>();
  const waiting = attributeChoices(h);
  const ready = h.level === 100;
  // Every attribute is full only after many ranks. Prestige then still pays its other rewards.
  const nextChoice = attributeChoices({ ...h, prestige: h.prestige + 1 }) > waiting;
  const open = away() && (waiting > 0 || (ready && nextChoice));
  const pick =
    open && draft?.hero === h.id && attributeRank(h, draft.id) < attributeCap ? draft.id : undefined;
  const shown = moment ? moment.rank : look?.hero === h.id ? look.rank : h.prestige;
  useScene({ mode: 'hero', hero: { ...display(p, h), prestige: shown }, celebrate: !!moment });
  const name = pick === undefined ? '' : attributes[pick].name;
  const closeMoment = useCallback(() => celebrate(undefined), []);
  const ascend = () =>
    askPrestige(h, pick, () => {
      setDraft(undefined);
      setLook(undefined);
      celebrate({ rank: h.prestige + 1, hero: h.name, attribute: pick });
    });
  // Open choices come first, then every prestige needs one until all attributes are full.
  const choosing = ready && (waiting > 0 || (nextChoice && pick === undefined));
  const prompt = choicePrompt(waiting, ready && nextChoice);
  return (
    <>
      <Shell
        title="Prestige"
        class="dark buildScreen prestigePage"
        gallery
        panes={['Prestige', 'Attributes']}
        tools={<HeroChoice />}
      >
        <RankPanel
          hero={h}
          shown={shown}
          show={(rank) => setLook({ hero: h.id, rank })}
          choosing={choosing}
          label={rankLabel(ready, waiting, choosing, name)}
          proceed={choosing ? focusChoice : ascend}
        />
        <div class="heroFit grow">
          <small class="rotateBuild">Drag to rotate</small>
        </div>
        <Panel class="buildSide">
          <Head extra={<small class={open ? 'honey' : ''}>{prompt}</small>}>Attributes</Head>
          <Attributes hero={h} pick={pick} open={open} choose={(id) => setDraft({ hero: h.id, id })} />
          {waiting > 0 ? (
            <Button
              class="cta"
              accent="gold"
              disabled={pick === undefined || working.value}
              onClick={() => askAttribute(h, pick!, () => setDraft(undefined))}
            >
              <Sparkles />
              {pick === undefined ? 'Choose an attribute' : 'Choose ' + name}
            </Button>
          ) : (
            ready &&
            pick !== undefined && (
              <Button class="cta besideChoice" accent="gold" disabled={working.value} onClick={ascend}>
                <Sparkles />
                Prestige with {name}
              </Button>
            )
          )}
          <small>
            Attributes belong to this hero, last forever and stack up to {attributeCap} times each.
          </small>
        </Panel>
      </Shell>
      {moment && <Ceremony {...moment} close={closeMoment} />}
    </>
  );
}
