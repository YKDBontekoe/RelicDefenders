import { requireRule } from '../../content/rule';
import { atService, localMaterial, yardMark } from '../../content/frontier/services';
import { absolute } from '../../content/frontier/placement';
import type { Castle } from '../../content/frontier/estate';
import { EnemyId, weapons, maps } from '../../content';
import { spawn } from '../spawn';
import { type Arena, type EnemyState, within } from '../arena';
import type { FrontierIntent } from '../types';
import type { BuildContext } from './construction';

type Service = Extract<FrontierIntent, { type: 'facility' }>;
/** The locked profile, live occupant and current piece must agree before moving inventory. */
export function facility(ctx: BuildContext, c: Castle, action: Service) {
  const { profile, actor } = ctx,
    part = c.parts.find((q) => q.id === action.id);
  requireRule(
    !ctx.save.battle && part && atService(c, part, actor),
    'Approach a completed facility outside a siege.',
  );
  const op = action.service;
  if (op.type === 'supplies') {
    requireRule(part.kind === 'market', 'Visit your merchant stall.');
    return profile.trade(localMaterial(ctx.seed, absolute(c, part)), op.buy, false);
  }
  if (op.type === 'trophy') {
    requireRule(part.kind === 'trophy', 'Visit your trophy display.');
    if (op.boss == null) {
      delete part.display;
      return 'Trophy returned to your collection.';
    }
    requireRule(profile.trophy(op.boss), 'Defeat this boss to display its trophy.');
    part.display = op.boss;
    return 'Displaying ' + maps[op.boss].boss;
  }
  if (op.type === 'display') {
    requireRule(part.kind === 'rack', 'Visit your equipment stand.');
    const hero = actor.deck[actor.active];
    const id = hero.weapons[hero.weapon];
    part.display = op.show ? id : undefined;
    return op.show ? 'Displaying ' + weapons[id].name : 'Display cleared.';
  }
  if (op.type === 'store')
    requireRule(part.kind === 'store' || part.kind === 'chest', 'Visit your storehouse or trunk.');
  else requireRule(part.kind === 'forge', 'Visit your crafting bench.');
  return profile.use(action.profile, op);
}

/** Keep one real practice target per occupied yard. Dormant targets have no skeleton, AI or rewards. */
export class PracticeYards {
  private readonly active = new Map<string, EnemyState>();
  step(a: Arena, castles: Iterable<Castle>) {
    const keep = new Set<string>();
    for (const c of castles) {
      for (const p of c.parts) {
        if (p.kind !== 'yard' || p.unfinished || p.hp <= 0) continue;
        const where = yardMark(c, p);
        let nearby = false;
        for (const m of a.members.values())
          if (m.view.connected && within(m.view, where, 28)) {
            nearby = true;
            break;
          }
        if (!nearby) continue;
        const id = c.id + '/' + p.id;
        keep.add(id);
        let dummy = this.active.get(id);
        if (!dummy) {
          dummy = spawn(a, EnemyId.TrainingDummy, 0, -1, false, where);
          this.active.set(id, dummy);
        }
        Object.assign(dummy.view, where, { yaw: p.yaw });
      }
    }
    for (const [id, dummy] of this.active)
      if (!keep.has(id)) {
        dummy.view.hp = 0;
        this.active.delete(id);
      }
  }
}
