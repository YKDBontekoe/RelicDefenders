import { inField } from '../content/footprint';
import { canPause } from './build';
import { type Arena, type Member, active, alive, inPlay, playerCount, still } from './arena';
import { cast } from './abilities';
import { chooseBoon } from './boons';
import { dropLate } from './catchup';
import { slotCore } from './cores';
import { build, repairAll } from './defenses';
import { interactions } from './interactions';
import { HZ, bodyAt } from './move';
import { changeHero } from './party';
import { claim, protect, sealCore, settle } from './rewards';
import { training } from './spawn';
import { actionSchema, type Action } from './schemas';
import { chooseStop } from './route';
import { deal } from './stops';
import { finish, prepare, syncCountdown, voters } from './waves';

/** Parse one discrete command from a connected seat. Replay the cached outcome for a duplicate request ID. */
export function submitAction(a: Arena, id: string, command: Action): string | null {
  const m = a.members.get(id);
  if (!m || !m.view.connected) return 'Reconnect first.';
  const incoming = actionSchema.safeParse(command);
  if (!incoming.success) return 'Invalid command.';
  const key = incoming.data.requestId;
  if (m.requests.has(key)) return m.requests.get(key)!;
  const result = act(a, m, incoming.data);
  m.requests.set(key, result);
  if (m.requests.size > 4096) m.requests.delete(m.requests.keys().next().value!);
  return result;
}
function act(a: Arena, m: Member, c: Action): string | null {
  const w = a.world;
  if (!inPlay(m) || w.phase === 'defeat' || w.phase === 'victory') return 'This run has ended.';
  if (c.type === 'pause') return pause(a, m, c.paused);
  // Acting is as clear a signal as closing the menu.
  delete w.paused;
  switch (c.type) {
    case 'switch':
      return changeHero(a, m, c.slot);
    case 'weapon':
      return switchWeapon(m, c.slot);
    case 'cast':
      if (w.phase === 'postmatch') return 'Combat has ended.';
      return cast(a, m, c.slot);
    case 'place':
    case 'move':
    case 'sell':
    case 'upgrade':
    case 'target':
    case 'repair':
      return build(a, m, c);
    case 'repairAll':
      return repairAll(a, m);
    case 'claim':
      if (!alive(m)) return 'Recover before collecting loot.';
      return claim(a, m, c.id, c.nearby);
    case 'protect':
      return protect(a, m, c.id);
    case 'ping':
    case 'draw':
      return signal(a, m, c);
    case 'boon':
      return chooseBoon(a, m, c.boon);
    case 'visit':
    case 'train':
    case 'dismiss':
      return headquarters(a, m, c);
    default:
      return waveCommand(a, m, c);
  }
}
function pause(a: Arena, m: Member, hold: boolean) {
  if (!hold) {
    delete a.world.paused;
    return null;
  }
  if (!canPause(a.world)) return 'Only a solo wave can be paused.';
  a.world.paused = true;
  // Input still in flight belongs to the moment before the menu opened.
  m.queue.length = 0;
  m.view.ack = m.seq;
  m.frame = still(m.view);
  dropLate(m);
  return null;
}
type Command<K extends Action['type']> = Extract<Action, { type: K }>;
function waveCommand(
  a: Arena,
  m: Member,
  c: Command<'ready' | 'route' | 'deal' | 'extract' | 'skip' | 'slotCore' | 'sealCore'>,
): string | null {
  const w = a.world,
    p = m.view;
  switch (c.type) {
    case 'slotCore':
      return slotCore(a, m, c.id);
    case 'sealCore':
      return sealCore(a, m);
    case 'ready':
      if (w.phase !== (c.phase ?? 'prep') || w.wave !== c.wave) return 'Vote expired.';
      if (c.choice && w.phase === 'prep' && w.wave === 1 && voters(a).length < a.activity.min)
        return 'Raids need four defenders to start.';
      p.ready = c.choice;
      syncCountdown(a);
      return null;
    case 'route':
      if (w.phase !== 'prep' || w.wave !== c.wave) return 'The party has already moved on.';
      return chooseStop(a, m, c.stop);
    case 'deal':
      if (w.phase !== 'prep' || w.wave !== c.wave) return 'This stop is behind you.';
      return deal(a, m, c.choice);
    case 'skip':
      if (!w.bossIntro) return 'No entrance to skip.';
      w.bossIntro = 0;
      return null;
    case 'extract':
      if (!a.risk || w.phase !== 'prep' || w.wave === 1)
        return 'Extract between waves in a high-risk activity.';
      settle(a, m, 'extract');
      p.state = 'extracted';
      p.ready = false;
      syncCountdown(a);
      prepare(a);
      if (!playerCount(a)) finish(a, true);
      return null;
  }
}
function headquarters(a: Arena, m: Member, c: Command<'visit' | 'dismiss' | 'train'>): string | null {
  const w = a.world,
    p = m.view;
  switch (c.type) {
    case 'visit': {
      const q = a.scene.visits[c.facility];
      if (!a.training || w.phase !== 'fortress' || !q || !alive(m))
        return 'Travel between rooms inside headquarters.';
      // Discard input captured at the old location, including any held Use.
      // Only a new interaction at the destination can authorize a service.
      Object.assign(p, bodyAt(q), { yaw: q.yaw, ack: m.seq });
      active(m).draw = 0;
      m.cadence = undefined;
      active(m).block = false;
      m.queue.length = 0;
      m.frame = still(p);
      m.lastInput = a.tick;
      delete m.consumedAt;
      dropLate(m);
      m.slam = false;
      delete m.data.talkingTo;
      interactions(a, m, false);
      if (a.tick - m.lastVisit >= 9) {
        a.fx('portal', p, 1.1, 14, { owner: p.id });
        m.lastVisit = a.tick;
      }
      return null;
    }
    case 'dismiss':
      if (!a.training) return 'Visit headquarters first.';
      delete m.data.talkingTo;
      interactions(a, m, false);
      return null;
    case 'train':
      if (!a.training) return 'Visit the Training Grounds first.';
      if (a.tick - m.lastPing < 9) return 'Wait before resetting targets.';
      m.lastPing = a.tick;
      return training(a, c.kind);
  }
}

function switchWeapon(m: Member, slot: number) {
  const h = active(m);
  if (!alive(m)) return 'Recover before switching weapons.';
  if (h.weapon !== slot) {
    m.cadence = undefined;
    h.weapon = slot;
    h.draw = 0;
    h.block = false;
    h.reload = 0;
    h.fire = Math.max(6, h.fire);
  }
  return null;
}
function signal(a: Arena, m: Member, c: Command<'ping' | 'draw'>) {
  const w = a.world,
    p = m.view;
  if (a.tick - m.lastPing < 9) return 'Wait before signaling again.';
  const points = c.type === 'ping' ? [{ x: c.x, z: c.z }] : c.points;
  if (points.some((q) => !inField(a.scene, q.x, q.z))) return 'Signal outside arena.';
  m.lastPing = a.tick;
  w.signals.push({ owner: p.id, points, end: a.tick + 5 * HZ });
  if (w.signals.length > 40) w.signals.shift();
  return null;
}
