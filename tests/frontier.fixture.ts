import { field } from '../packages/content/frontier/land';
import { estateAccount } from '../packages/progression/estate';
import { randomUUID } from 'node:crypto';
import { emptyEstate } from '../packages/content/frontier/estate';
import { buildHero } from '../packages/progression/build';
import { ModeId } from '../packages/content/ids';
import { FrontierWorld } from '../packages/sim/frontier/world';
import { frontierSchema } from '../packages/sim/frontier/schema';
import type { FrontierIntent } from '../packages/sim/types';
import { fixture } from './progress.fixture';
import { config } from './sim.fixture';

export const land = { seed: 123923, version: field.version };
export const fieldConfig = config({ mode: ModeId.Frontier, seed: land.seed });
export const found = { type: 'claim', x: 0, z: 0 } as const;
export type Piece = Extract<FrontierIntent, { type: 'order' }>['pieces'][number];
export function piece(kind: Piece['kind'], x: number, z: number, y = 0, yaw = 0): Piece {
  return { kind, x, y, z, yaw };
}

/** Disposable owner and transaction copies for simulation tests that also exercise the wire schema. */
export function homestead(classId = 0, owner?: string) {
  const { ctx, p, act } = fixture(classId);
  if (owner) p.id = owner;
  const world = new FrontierWorld(land, fieldConfig.runId);
  const id = p.id,
    party = fieldConfig.runId;
  world.now = ctx.now;
  world.load({ owner: id, name: p.name, estate: emptyEstate() });
  world.join(party, id, p.name, [buildHero(p, p.heroes[0])], []);
  const estate = () => world.estates.get(id)!.estate;
  const player = world.explorers.get(id)!.member.view;
  function action(action: FrontierIntent, revision = estate().revision) {
    const profile = structuredClone(p);
    const command = frontierSchema.parse({ action, request: randomUUID(), revision });
    const { save, message } = world.change(
      party,
      id,
      command,
      estateAccount(profile, { ...ctx, now: world.now }),
      world.now,
      command.request,
    );
    save.estate.revision++;
    Object.assign(p, profile);
    world.load(save);
    world.step(world.now);
    return message;
  }
  function seconds(n: number) {
    world.step(world.now + n * 1000);
  }
  return {
    p,
    ctx,
    act,
    world,
    id,
    estate,
    player,
    action,
    seconds,
    order: (...pieces: Piece[]) => action({ type: 'order', pieces }),
    castle: () => estate().castle!,
  };
}
