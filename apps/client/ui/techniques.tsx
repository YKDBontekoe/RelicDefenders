import {
  MasteryRank,
  masterySteps,
  moveUses,
  stepText,
  techniqueRank,
  techniques,
} from '../../../packages/content';
import type { Player } from '../../../packages/sim/types';
import type { Profile } from '../../../packages/progression';
import { building } from '../play/controls';
import { touchUI } from '../play/touchViewport';
import { key } from '../settings';
import { profile } from '../store';
import { Art, Bar, fmt } from './common';
import './techniques.css';

/** What the mastery move of the weapon in hand is doing right now. */
function moveState(p: Player) {
  const h = p.deck[p.active],
    weapon = h.weapons[h.weapon];
  const { name, cooldown, charge } = techniques[weapon];
  const rank = h.techniques?.[h.weapon] ?? 0;
  const total = h.rest?.[h.weapon] ?? 0,
    uses = moveUses(weapon, rank, total);
  // Two uses rest one after the other. Show the one that comes back next.
  const rest = total > cooldown * 30 ? total - cooldown * 30 : total;
  const held = (p.held & 128) > 0;
  return {
    weapon,
    name,
    rank,
    uses,
    again: h.again ?? 0,
    rest: rest / 30,
    cooling: Math.min(1, rest / (cooldown * 30)),
    charging: uses && charge && held ? Math.min(1, h.draw / charge) : 0,
  };
}

function MoveArt({ state }: { state: ReturnType<typeof moveState> }) {
  const { cooling, charging, again, uses } = state;
  return (
    <span class="moveArt">
      <Art sheet="techniques" n={state.weapon} />
      {cooling > 0 && !again && <i class="cooling" style={{ height: cooling * 100 + '%' }} />}
      {charging > 0 && <i class="charging" style={{ height: charging * 100 + '%' }} />}
      {cooling > 0 && !again && !uses && <b>{Math.ceil(state.rest)}</b>}
      {state.rank === MasteryRank.Mastered && !!uses && <em>{uses}</em>}
    </span>
  );
}
const stateClass = ({ rank, again, uses, charging }: ReturnType<typeof moveState>) =>
  !rank ? ' locked' : again ? ' again' : !uses ? ' resting' : charging === 1 ? ' full' : ' primed';

/** The move beside the weapon that owns it. */
export function MoveHud({ p }: { p: Player }) {
  // Touch has a button of its own beside the trigger.
  if (touchUI.value || building.value) return null;
  const state = moveState(p);
  const learned = (profile.value?.practice?.[state.weapon] ?? 0) / masterySteps[0].practice;
  return (
    <div class={'move' + stateClass(state)} title={techniques[state.weapon].description}>
      <MoveArt state={state} />
      <div class="grow">
        <b>{state.name}</b>
        <small>
          {!state.rank
            ? `Learning · ${Math.floor(learned * 100)}%`
            : state.again
              ? 'Press again'
              : `Mastery ${state.rank} / ${masterySteps.length}`}
        </small>
      </div>
      {state.rank > 0 && <kbd>{key('technique')}</kbd>}
    </div>
  );
}
/** The same state inside a round touch button. */
export function MoveTouch({ p }: { p: Player }) {
  const state = moveState(p);
  return (
    <span class={'moveTouch' + stateClass(state)}>
      <MoveArt state={state} />
    </span>
  );
}

/** Explain a weapon's move, what each step adds and how far the next one is. */
export function MoveInfo({ weapon, p }: { weapon: number; p: Profile }) {
  const { name, cooldown } = techniques[weapon];
  const practice = p.practice?.[weapon] ?? 0;
  const rank = techniqueRank(practice);
  return (
    <div class="moveInfo">
      <div class="row">
        <Art sheet="techniques" n={weapon} class={rank ? '' : 'locked'} />
        <div>
          <b>{name}</b>
          <small>
            Mastery {rank} / {masterySteps.length} · {cooldown}s cooldown
          </small>
        </div>
      </div>
      <Practice weapon={weapon} practice={practice} />
      {masterySteps.map((step) => (
        <p class={rank >= step.rank ? '' : 'muted'} key={step.rank}>
          <b class={rank >= step.rank ? 'leaf' : 'honey'}>
            {rank >= step.rank ? '✓' : step.rank + '.'} {step.name}
          </b>
          {stepText(weapon, step.rank)}
        </p>
      ))}
      {!rank && <small>Clear waves while fighting with this weapon. A full mission earns about 100.</small>}
    </div>
  );
}
/** Bar toward the next step. */
function Practice({ weapon, practice }: { weapon: number; practice: number }) {
  const rank = techniqueRank(practice);
  const next = masterySteps.at(rank);
  if (!next) return <small class="honey">{techniques[weapon].name} is fully mastered.</small>;
  const start = rank ? masterySteps[rank - 1].practice : 0;
  const label = `${fmt(practice - start)} / ${fmt(next.practice - start)} to ${next.name}`;
  return (
    <div role="img" aria-label={label}>
      <small>{label}</small>
      <Bar val={practice - start} max={next.practice - start} color="gold" />
    </div>
  );
}
