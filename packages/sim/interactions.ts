import { clearPrompt, type PromptKind } from './cues';
import { castle } from '../content/castle';
import { coreGrades, defenses, npcs } from '../content';
import { coreStation, slotCore } from './cores';
import { dist2, HZ } from './move';
import { type Arena, type Member, active, at, close } from './arena';
import { controlText, useControl } from './encounters';
import { cageAt } from './lifts';
import { claim, foundSecret, reachableDrop, sealCore } from './rewards';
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
  if (offerLoot(a, m, pressed)) return;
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
  // Levers win a crowded spot. A battle can depend on them, and a core can wait.
  if (offerCore(a, m, pressed)) return;
  // Keep lifts and bridges usable for collecting gear. Sealed caches summon new enemies.
  if (a.world.phase === 'postmatch') return;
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
  // Neighbours can share a doorway. Use the same nearest visible resident
  // for both the prompt and the interaction, with stable order on a tie.
  let facility = -1,
    nearest = Infinity;
  for (const [i, npc] of a.scene.npcs.entries()) {
    if (!canTalk(a, m, i, 3.2)) continue;
    const distance = dist2(p, npc);
    if (distance < nearest) {
      nearest = distance;
      facility = i;
    }
  }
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

/** Slot a held core with one press. Sealing is final, so it takes a held button. */
function offerCore(a: Arena, m: Member, pressed: boolean) {
  const tower = coreStation(a, m);
  const { core } = m;
  if (!tower || !core) {
    m.sealing = 0;
    return false;
  }
  if (!core.tower) {
    offer(m.data, 'core', 'Slot the core into this ' + defenses[core.kind].name);
    if (pressed) slotCore(a, m, tower.view.id);
    return true;
  }
  offer(m.data, 'core', 'Hold to seal the ' + coreGrades[core.grade - 1] + ' core');
  m.sealing = m.frame.interact ? m.sealing + 1 : 0;
  if (m.sealing < HZ) return true;
  m.sealing = 0;
  sealCore(a, m);
  return true;
}
function offerLoot(a: Arena, m: Member, pressed: boolean) {
  const { data, view: p } = m;
  if (!data.drops.length) return pressed && !!m.frame.pickupId;
  const nearby = data.drops.filter((d) => reachableDrop(a, m, d));
  if (!nearby.length) return pressed && !!m.frame.pickupId;
  // Nearest to the reticle first. Distance breaks ties along the ray.
  if (nearby.length > 1) {
    const ax = Math.sin(p.yaw) * Math.cos(p.pitch),
      az = Math.cos(p.yaw) * Math.cos(p.pitch);
    const ay = Math.sin(p.pitch);
    const score = (d: (typeof nearby)[number]) => {
      const dx = d.x - p.x,
        dz = d.z - p.z,
        dy = d.y - p.y - 0.77;
      const distance = Math.hypot(dx, dy, dz);
      return distance - (4 * (ax * dx + ay * dy + az * dz)) / Math.max(distance, 0.1);
    };
    nearby.sort((l, r) => score(l) - score(r));
  }
  data.pickupIds = nearby.map((d) => d.loot.id);
  offer(data, 'loot', 'Collect loot');
  if (pressed) claim(a, m, m.frame.pickupId ?? data.pickupIds[0]);
  return true;
}
