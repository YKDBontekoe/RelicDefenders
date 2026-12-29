import { clearPrompt, type PromptKind } from './cues';
import { castle } from '../content/castle';
import { npcs } from '../content';
import { type Arena, type Member, active, at, close } from './arena';
import { controlText, useControl } from './encounters';
import { cageAt } from './lifts';
import { claim, foundSecret } from './rewards';
import { spawn } from './spawn';
import { echoBoss, prepare } from './waves';

/** Check proximity in metres and uninterrupted eye-level line of sight to the requested resident. */
export function canTalk(a: Arena, m: Member, i: number, radius: number) {
  const q = a.scene.npcs[i];
  return !!q && close(m.view, q, radius) && a.physics.clear(at(m.view, 1.35), at(q, 1.35));
}
function offer(data: Member['data'], kind: PromptKind, text: string) {
  data.promptKind = kind;
  data.prompt = text;
}
const throneFront = { ...castle.throne, z: castle.throne.z - 1.1 };
/** Offer one prompt in priority order. A press can operate only the current contextual target. */
export function interactions(a: Arena, m: Member, pressed: boolean) {
  const p = m.view,
    data = m.data;
  clearPrompt(data);
  if (data.talkingTo != null) {
    if (canTalk(a, m, data.talkingTo, 4)) return;
    delete data.talkingTo;
  }
  const ally = [...a.members.values()].find((c) => c !== m && c.view.state === 'down' && close(c.view, p, 3));
  if (ally) {
    offer(data, 'revive', 'Hold to revive ' + ally.view.name);
    return;
  }
  const nearby = data.drops.find((d) => close(p, d, 3.5));
  if (nearby) {
    offer(data, 'loot', 'Collect loot');
    if (pressed) claim(a, m, nearby.loot.id);
    return;
  }
  const cage = p.grounded && cageAt(a, p);
  if (cage) {
    if (a.world.liftStep == null) {
      offer(data, 'lift', cage.h < 1 ? 'Ride up to the skyway' : 'Descend to the prison');
      if (pressed) useControl(a, m, 0, { x: cage.x, y: cage.h, z: cage.z });
    }
    return;
  }
  const i = a.scene.switches.findIndex((q) => close(p, q, 3));
  if (i >= 0 && a.world.liftStep == null) {
    offer(data, 'control', controlText(a, i));
    if (pressed) useControl(a, m, i);
    return;
  }
  const index = a.scene.secrets.findIndex((q) => close(p, q, 1.9));
  if (index >= 0 && !m.secrets.has(a.training ? index : a.world.map * 10 + index)) {
    offer(data, 'secret', a.training ? 'Explore hidden room' : 'Unseal cache and summon an echo');
    if (pressed && foundSecret(a, m, index)) {
      if (a.training) a.announce('Hidden room discovered.');
      else if (a.inBattle) spawn(a, -1, 0, echoBoss(a.world.map), false, undefined, false, true);
      else {
        a.bonusSummoned = true;
        prepare(a);
      }
    }
    return;
  }
  if (a.training) headquarters(a, m, pressed);
}
function headquarters(a: Arena, m: Member, pressed: boolean) {
  const p = m.view,
    data = m.data;
  // The throne opens the ordinary mission picker. Travel still requires
  // the same validated proposal and party vote as the map at camp.
  if (close(p, throneFront, 3.15) && a.physics.clear(at(p, 1.35), at(throneFront, 1.35))) {
    offer(data, 'siege', castle.siegePrompt);
    return;
  }
  const facility = a.scene.npcs.findIndex((_, n) => canTalk(a, m, n, 3.2));
  if (facility >= 0) {
    const npc = npcs[facility];
    if (pressed) {
      active(m).draw = 0;
      active(m).block = false;
      data.talkingTo = facility;
    } else {
      offer(data, 'talk', 'Talk to ' + npc.name + ' · ' + npc.role);
      data.promptResident = facility;
    }
  }
}
