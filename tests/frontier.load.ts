import { randomUUID } from 'node:crypto';
import { DefenseId, EnemyId } from '../packages/content';
import { cores, parts } from '../packages/content/frontier/rules';
import { emptyEstate, type Castle, type Component } from '../packages/content/frontier/estate';
import { anchor } from '../packages/content/frontier/placement';
import { scout } from '../packages/content/frontier/siege';
import { estateAccount } from '../packages/progression/estate';
import { spawn } from '../packages/sim/spawn';
import type { Siege } from '../packages/sim/frontier/siege';
import { fieldConfig, homestead, found, piece, land } from './frontier.fixture';

export interface Load {
  parts: number;
  weapons: number;
  foes: number;
  battles?: number;
  observers?: number;
}

/** Fixture only. Copy an actual fully paid chassis onto a flat grid of matching footprints.
 * There is no runtime grant or shortcut for buying components. */
function fill(c: Castle, gun: Component, options: Load) {
  const level = options.parts > 500 ? 5 : 3;
  c.level = level;
  c.maxHp = c.hp = cores[level - 1].hp;
  c.parts = [];
  const cells = [];
  for (let z = -116; z <= 116; z += 4)
    for (let x = -116; x <= 116; x += 4) {
      const radius = Math.hypot(x, z);
      if (radius >= 8 && radius <= cores[level - 1].radius - 3) cells.push({ x, z, radius });
    }
  cells.sort((p, q) => p.radius - q.radius);
  for (const { x, z } of cells.slice(0, options.parts)) {
    const id = c.parts.length + 1;
    const { y } = anchor(land.seed, { x: c.x + x, z: c.z + z });
    const p: Component =
      id <= options.weapons
        ? structuredClone(gun)
        : {
            kind: 'wall',
            id,
            x,
            z,
            y,
            yaw: 0,
            tier: 1,
            hp: parts.wall.hp,
            maxHp: parts.wall.hp,
            cost: parts.wall.cost,
          };
    c.parts.push({
      ...p,
      id,
      x,
      z,
      y: y - c.y,
      yaw: p.kind === 'defense' ? Math.atan2(x, z) : Math.abs(x) > Math.abs(z) ? Math.PI / 2 : 0,
    });
  }
}

function pressure(s: Siege, options: Load) {
  const a = s.a,
    b = s.b;
  a.world.wave = b.wave = options.foes >= 300 ? 211 : 23;
  b.scouting = scout(b.seed, b.wave, b.rank, b.risks, 1);
  b.count = b.scouting.count;
  const troops = [
    EnemyId.Grunt,
    EnemyId.Shieldbearer,
    EnemyId.Brute,
    EnemyId.Grunt,
    EnemyId.AshRunner,
    EnemyId.Wyvern,
  ];
  for (let i = 0; i < options.foes; i++) {
    const angle = i * 2.39996323;
    const radius = 12 + (i % 29);
    const at = anchor(land.seed, {
      x: s.c.x + Math.sin(angle) * radius,
      z: s.c.z + Math.cos(angle) * radius,
    });
    spawn(a, troops[i % troops.length], 0, -1, false, at);
    b.spawned++;
  }
  a.members.get(b.owner)!.invuln = 60000;
}

/** One real world, multiple independent owners and a local audience per battle. Stress
 * setup is intentionally dense. It bypasses waiting days for builders and horde dispatch. */
export function battlefield(options: Load) {
  const h = homestead(2);
  const { world } = h;
  h.action(found);
  const defense = { hero: h.p.heroes[0].id, kind: DefenseId.BoltTurret, surface: 'ground' as const };
  h.order({ ...piece('defense', -4, 0), defense });
  h.seconds(110);
  const template = structuredClone(world.estates.get(h.id)!);
  const deck = world.explorers.get(h.id)!.deck;
  const viewers: string[] = [];
  for (let n = 0; n < (options.battles ?? 1); n++) {
    const copy = structuredClone(template);
    const id = n ? randomUUID() : h.id,
      party = n ? randomUUID() : fieldConfig.runId;
    const c = copy.estate.castle!;
    c.id = randomUUID();
    c.owner = copy.owner = id;
    Object.assign(c, anchor(land.seed, { x: n * 480, z: 0 }));
    fill(c, c.parts[0], options);
    copy.estate.knowledge = c.level;
    copy.estate.position = { x: c.x, z: c.z - 5 };
    copy.estate.next = c.parts.length + 2;
    copy.estate.revision++;
    world.load(copy);
    if (n) world.join(party, id, copy.name, structuredClone(deck), []);
    const { save } = world.change(
      party,
      id,
      {
        request: randomUUID(),
        revision: copy.estate.revision,
        action: { type: 'siege', confirm: true, difficulty: 0, risks: [] },
      },
      estateAccount({ ...h.p, id }),
      world.now,
    );
    save.estate.revision++;
    world.load(save);
    pressure(world.sieges.owners.get(id)!, options);
    viewers.push(id);
    for (let j = 0; j < (options.observers ?? 0); j++) {
      const observer = randomUUID();
      world.load({
        owner: observer,
        name: 'Visitor',
        estate: { ...emptyEstate(), position: { x: c.x + 1, z: c.z - 5 } },
      });
      world.join(randomUUID(), observer, 'Visitor', structuredClone(deck), []);
      viewers.push(observer);
    }
  }
  return { world, viewers, first: world.sieges.owners.get(h.id)! };
}
