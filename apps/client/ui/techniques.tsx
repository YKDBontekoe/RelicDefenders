import { techniqueRank, techniqueRanks, techniques } from '../../../packages/content';
import type { Player } from '../../../packages/sim/types';
import { proficiency } from '../../../packages/progression';
import { building } from '../play/controls';
import { touchUI } from '../play/touchViewport';
import { key } from '../settings';
import { profile } from '../store';
import { Art } from './common';
import './techniques.css';

/** What the mastery move of the weapon in hand is doing right now. */
function moveState(p: Player) {
  const h = p.deck[p.active],
    weapon = h.weapons[h.weapon];
  const { name, cooldown, charge } = techniques[weapon];
  const rank = h.techniques?.[h.weapon] ?? 0;
  const rest = h.rest?.[h.weapon] ?? 0;
  const held = (p.held & 128) > 0;
  return {
    weapon,
    name,
    rank,
    again: h.again ?? 0,
    rest: rest / 30,
    cooling: Math.min(1, rest / (cooldown * 30)),
    charging: rank && charge && held && !rest ? Math.min(1, h.draw / charge) : 0,
  };
}

function MoveArt({ state }: { state: ReturnType<typeof moveState> }) {
  const { cooling, charging, again } = state;
  return (
    <span class="moveArt">
      <Art sheet="techniques" n={state.weapon} />
      {cooling > 0 && !again && <i class="cooling" style={{ height: cooling * 100 + '%' }} />}
      {charging > 0 && <i class="charging" style={{ height: charging * 100 + '%' }} />}
      {cooling > 0 && !again && <b>{Math.ceil(state.rest)}</b>}
    </span>
  );
}
const stateClass = ({ rank, again, rest, charging }: ReturnType<typeof moveState>) =>
  !rank ? ' locked' : again ? ' again' : rest ? ' resting' : charging === 1 ? ' full' : ' primed';

/** The move beside the weapon that owns it. */
export function MoveHud({ p }: { p: Player }) {
  // Touch has a button of its own beside the trigger.
  if (touchUI.value || building.value) return null;
  const state = moveState(p);
  const trained = proficiency(profile.value?.weapons[state.weapon] ?? 0);
  return (
    <div class={'move' + stateClass(state)} title={techniques[state.weapon].description}>
      <MoveArt state={state} />
      <div class="grow">
        <b>{state.name}</b>
        <small>
          {!state.rank
            ? `Proficiency ${trained} / ${techniqueRanks[0]}`
            : state.again
              ? 'Press again'
              : 'Mastery move'}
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

/** Explain a weapon's move and what is still locked. */
export function MoveInfo({ weapon, trained }: { weapon: number; trained: number }) {
  const { name, description, mastered, cooldown } = techniques[weapon];
  const rank = techniqueRank(trained);
  return (
    <div class="moveInfo">
      <div class="row">
        <Art sheet="techniques" n={weapon} class={rank ? '' : 'locked'} />
        <div>
          <b>{name}</b>
          <small>Mastery move · {cooldown}s cooldown</small>
        </div>
      </div>
      {[description, mastered].map((text, i) => (
        <p class={rank > i ? '' : 'muted'}>
          <b class={rank > i ? 'leaf' : 'honey'}>
            {rank > i ? '✓ ' : ''}Proficiency {techniqueRanks[i]}
          </b>
          {text}
        </p>
      ))}
    </div>
  );
}
