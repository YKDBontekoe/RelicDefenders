import type { RewardInputs } from '../packages/sim/streams';
import { classes, coreGrade, journeyRules, WareId, WeaponId, weapons } from '../packages/content';
import { approachHeight, layout } from '../packages/content/layout';
import {
  type Config,
  type HeroBuild,
  type Input,
  type PrivateState,
  type Snapshot,
  type Reward,
  Mission,
} from '../packages/sim';
import { geometryOf } from '../packages/sim/arena';
import { dist2 } from '../packages/sim/move';
import type { Intent } from '../packages/contracts';
import { LootRoute, nextDrop } from './loot.driver';

export function basicHero(classId = 2, id = 'hero-' + classId, level = 1): HeroBuild {
  const tools = Array.from({ length: 4 }, (_, slot) => ({ id: classId * 4 + slot }));
  return {
    id,
    classId,
    name: classes[classId].name,
    level,
    weapons: classes[classId].weapons.map((id) => ({ id })),
    defenses: tools,
    abilities: tools.map((t) => ({ ...t })),
    ultimate: { id: 24 + classId },
  };
}
export function config(overrides: Partial<Config> = {}): Config {
  return {
    runId: '184ab23d-17ab-4411-99aa-d48fed25520e',
    seed: 256,
    difficulty: 0,
    map: 0,
    mode: 0,
    modifiers: [],
    ...overrides,
  };
}
export function commands(m: Mission) {
  let index = 0;
  return (id: string, intent: Intent) => m.action(id, { ...intent, requestId: 'request-' + ++index });
}
export interface Driver {
  id: string;
  deck: HeroBuild[];
  style: 'build' | 'gun' | 'support' | 'hybrid' | 'idle';
  extractAt?: number;
  /** Leave boon offers unanswered to measure the run without them. */
  noBoons?: boolean;
  /** Never vote for a stop or deal with anyone on the road. */
  noStops?: boolean;
  risk?: boolean;
  blueprint?: number[];
  guardCore?: boolean;
  kite?: boolean;
  /** Also jump twice, dodge beside enemies and block with a shield, as a player would. */
  brave?: boolean;
  alternate?: boolean;
  /** Charge found cores and seal each once it reaches this grade. */
  greed?: number;
}
export function driver(index: number, style: Driver['style'] = 'hybrid', level = 1): Driver {
  return { id: 'player-' + index, deck: [basicHero(2, 'hero-' + index, level)], style };
}
const offsets: [[number, number], ...[number, number][]] = [
  [3, 3],
  [-3, 3],
  [3, 0],
  [-3, 0],
  [0, 4.2],
  [5, 5],
  [-5, 5],
  [0, -3],
  [3, -3],
  [-3, -3],
  [6, 0],
  [-6, 0],
];
/** A deterministic remote builder. Uses only command validation, no private state changes. */
export function construct(state: Snapshot, pilot: Driver, index: number, send: ReturnType<typeof commands>) {
  if (!['build', 'support', 'hybrid'].includes(pilot.style)) return;
  const p = state.players[index];
  if (!p || p.state === 'extracted' || !state.objectives.length) return;
  const targets = state.objectives;
  const scene = layout(state.map, state.config.seed, state.state, state.config.mode);
  const slots = pilot.blueprint ?? (pilot.style === 'support' ? [3, 0, 1, 2] : [0]);
  let used = 0;
  for (let i = 0; i < offsets.length; i++) {
    for (let n = 0; n < targets.length; n++) {
      const o = targets[(n + index) % targets.length];
      const [x, z] = offsets[(i + index) % offsets.length];
      const spec = slots[used % slots.length];
      if (
        send(p.id, {
          type: 'place',
          slot: spec,
          x: o.x + x,
          y: approachHeight(scene, o.x + x, o.z + z),
          z: o.z + z,
          yaw: 0,
        }) === null
      )
        used++;
      if (used >= 12) break;
    }
    if (used >= 12) break;
  }
  for (const t of state.towers.filter((t) => t.owner === p.id && !t.temporary)) {
    if (t.hp < t.maxHp) send(p.id, { type: 'repair', id: t.id });
    for (let tier = t.tier; tier < 5; tier++) {
      const err = send(p.id, {
        type: 'upgrade',
        id: t.id,
        tier,
        branch: tier === 2 ? 1 : tier === 4 ? 1 : 0,
      });
      if (err) break;
    }
  }
}
/** Slot a found core into the best matching defense and seal it once it reaches the wanted grade. */
function tendCore(
  s: Snapshot,
  id: string,
  { core }: PrivateState,
  greed: number,
  send: ReturnType<typeof commands>,
) {
  const mine = s.towers.filter((t) => t.owner === id && !t.temporary);
  const working = mine.find((t) => t.core !== undefined);
  if (working && coreGrade(working.core!) >= greed) send(id, { type: 'sealCore' });
  const best = mine.filter((t) => t.kind === core?.kind).sort((a, b) => b.kills - a.kills)[0];
  if (core && !core.at && best) send(id, { type: 'slotCore', id: best.id });
}
/** Whether a scripted party still has to vote on its next stop. */
const choosing = (s: Snapshot, drivers: Driver[]) =>
  !!s.journey &&
  s.journey.path.length === (s.wave - 1) % journeyRules.rows &&
  !drivers.every((d) => d.noStops);
/** Bold parties look for boons first. Careful ones mend, stock up and take the safe gate. */
function preferredStop({ journey }: Snapshot, { risk }: Driver) {
  const { stops, path } = journey!;
  const open = path.length ? stops[path.at(-1)!].next : stops.flatMap((s, id) => (s.row ? [] : [id]));
  const order = risk ? [1, 4, 2, 0, 3, 5] : [3, 0, 2, 4, 1, 5];
  const rank = (id: number) => order.indexOf(stops[id].kind) + (risk && stops[id].risky ? -1 : 0);
  return [...open].sort((a, b) => rank(a) - rank(b))[0];
}
/** Spend spare mana on a boon, mend a hurt Heartstone, or take the first offer that can be paid. */
function tradeAtStop(s: Snapshot, info: PrivateState, id: string, send: ReturnType<typeof commands>) {
  const trade = (choice: number) => send(id, { type: 'deal', wave: s.wave, choice });
  if (info.stop?.encounter !== undefined) for (const choice of [1, 0, 2]) if (!trade(choice)) return;
  const purse = s.players.find((p) => p.id === id)!.mana;
  for (const [choice, item] of info.stop?.wares?.entries() ?? [])
    if (
      purse >= item.price + 250 ||
      (item.ware === WareId.Balm && s.objectives.some((o) => o.hp < o.maxHp / 2))
    )
      trade(choice);
}
const focus = new WeakMap<Driver, { id: number; hp: number; since: number }>();
/** Strafe around the initial courtyard. Move through a telegraphed hit with a
 * real dodge, and stop to channel a revive if a teammate falls within reach. */
function survivalMotion(s: Snapshot, index: number, yaw: number) {
  const p = s.players[index];
  if (p.state !== 'alive') return { x: 0, z: 0 };
  const rescue = s.players.some((q) => q.state === 'down' && dist2(p, q) < 7);
  if (rescue) return { x: 0, z: 0, interact: true };
  const dodge =
    p.dodges > 0 &&
    s.effects.some(
      (f) =>
        f.hostile &&
        (f.kind === 'warn' || f.kind === 'wedge') &&
        f.end - s.tick <= 7 &&
        dist2(f.to ?? f, p) < (f.radius + 1) ** 2,
    );
  const theta = s.tick * 0.026 + index * 1.57;
  const dx = 6.2 * Math.sin(theta) - p.x,
    dz = 4.6 * Math.cos(theta) - 10 - p.z;
  const scale = 0.62 / Math.max(1, Math.hypot(dx, dz));
  return {
    x: (dx * Math.cos(yaw) - dz * Math.sin(yaw)) * scale,
    z: (dx * Math.sin(yaw) + dz * Math.cos(yaw)) * scale,
    dodge,
  };
}
/** The moves a careful player adds to a fight. Equal for every hero, so only what they set off differs. */
function bravado(tick: number, near: boolean, weapon: number, alt: boolean) {
  const block = near && weapon === WeaponId.SwordAndShield && tick % 60 < 28;
  return {
    jump: tick % 180 === 0 || tick % 180 === 8,
    dodge: near && tick % 200 === 100,
    alt: alt || block,
    ...(block && { fire: false }),
  };
}
export function drive(
  s: Snapshot,
  pilot: Driver,
  index: number,
  send: ReturnType<typeof commands>,
): Input | undefined {
  const p = s.players[index];
  if (!p || p.state === 'extracted' || pilot.style === 'idle' || pilot.style === 'build') return;
  const hero = p.deck[p.active];
  const colossus = s.enemies.find((e) => e.boss === 5 && e.phase === 2 && e.hp > 0);
  if (colossus && Number(colossus.x > 0) !== s.state) {
    const lever = layout(s.map, s.config.seed, s.state, s.config.mode).switches[0];
    const dx = lever.x - p.x,
      dz = lever.z - p.z,
      close = dist2(lever, p) < 7;
    return {
      seq: s.tick + 1,
      x: 0,
      z: close ? 0 : 1,
      sprint: true,
      yaw: Math.atan2(dx, dz),
      pitch: 0,
      interact: close,
    };
  }
  const targets = s.enemies.filter((e) => !e.hidden && e.hp > 0);
  // A marksman covers the Heartstone even when chasing a target has carried
  // them up a side lane. Survival has no Heartstone, so keep watching nearby foes.
  const survival = s.activity === 1;
  const marksman = pilot.style === 'gun' || pilot.guardCore || survival;
  const core = marksman && s.objectives.length ? s.objectives[index % s.objectives.length] : undefined;
  targets.sort((a, b) => dist2(a, core ?? p) - dist2(b, core ?? p));
  if (survival && p.state === 'down') targets.sort((a, b) => a.hp - b.hp);
  const target =
    targets[survival && p.state === 'down' ? 0 : index % Math.max(1, Math.min(3, targets.length))];
  if (!target) return;
  const aim = geometryOf(target);
  const dx = target.x - p.x,
    dz = target.z - p.z,
    dy = target.y + aim.height * (marksman ? 0.92 : 0.69) - p.y - (p.state === 'down' ? 0.65 : 1.35);
  const yaw = Math.atan2(dx, dz),
    pitch = Math.max(-1.55, Math.min(1.55, Math.atan2(dy, Math.hypot(dx, dz))));
  const weaponId = hero.weapons[hero.weapon];
  const gun = weapons[weaponId];
  // Walk out of cover if a sustained shot cannot reach a siege weapon or elevated target.
  let mark = focus.get(pilot);
  if (!mark || mark.id !== target.id || mark.hp !== target.hp || s.tick < mark.since) {
    mark = { id: target.id, hp: target.hp, since: s.tick };
    focus.set(pilot, mark);
  }
  const blocked = s.tick - mark.since > 38;
  const engage = gun.melee ? gun.range * 0.75 : blocked ? 4 : 34;
  const z = Math.hypot(dx, dz) > engage ? 1 : 0;
  if (!survival && (pilot.style === 'hybrid' || pilot.style === 'support')) {
    for (const slot of [4, 5, 0, 2, 1, 3])
      if (!hero.cooldowns[slot] && (slot !== 4 || hero.charge >= 100) && s.tick % 12 === 0)
        send(p.id, { type: 'cast', slot });
  }
  // The staff's secondary beam can hit weak points and pierce stacked attackers.
  const alt = pilot.alternate ?? (pilot.style === 'gun' && weaponId === 7);
  return {
    seq: s.tick + 1,
    alt,
    ...(survival && (pilot.kite ?? !gun.melee)
      ? survivalMotion(s, index, yaw)
      : { x: 0, z, jump: !!z && s.tick % 48 === 0 }),
    sprint: true,
    yaw,
    pitch,
    fire: pilot.style !== 'support',
    ...(pilot.brave && bravado(s.tick, Math.hypot(dx, dz) < 6, weaponId, alt)),
  };
}
export type Trial = {
  result: Snapshot;
  rewards: Reward[];
  pockets: ReturnType<Mission['privateState']>[];
  waves: number[];
  peak: number;
  ms: number;
  trace: string[];
};
function collect(
  s: Snapshot,
  m: Mission,
  send: ReturnType<typeof commands>,
  route: LootRoute,
  drivers: Driver[],
) {
  let collecting = false;
  for (const [index, p] of s.players.entries()) {
    if (p.state === 'extracted') continue;
    if (s.phase !== 'postmatch' && drivers[index].extractAt !== s.wave) continue;
    const info = m.privateState(p.id);
    const target =
      nextDrop(p, info) ??
      (s.phase === 'prep' && !info.risk.length && !info.secured?.count
        ? nextDrop(p, info, false)
        : undefined);
    if (!target) continue;
    collecting = true;
    if (s.tick - route.start > 30 * 65)
      throw Error(
        'Unable to reach equipment ' +
          JSON.stringify({ map: s.map, from: [p.x, p.y, p.z], to: [target.x, target.y, target.z] }),
      );
    if (info.pickupIds?.includes(target.loot.id)) {
      const error = send(p.id, { type: 'claim', id: target.loot.id });
      if (error) throw Error(error);
    } else m.input(p.id, { seq: s.tick + 1, ...route.approach(p, target, s.tick) });
  }
  return collecting;
}
/** Inputs sent every four fixed steps. No faster movement, damage overrides or privileged rewards. */
export function play(
  config: Config,
  drivers: Driver[],
  limit = 30 * 2200,
  observe?: (s: Snapshot, session: Pick<Mission, 'privateState'>) => void,
  options: Pick<RewardInputs, 'copies' | 'onKill'> & {
    ignoreFloor?: boolean;
    onTick?: (s: Snapshot) => void;
  } = {},
): Trial {
  const m = new Mission(config, 20800, undefined, { copies: options.copies, onKill: options.onKill }),
    send = commands(m);
  drivers.forEach((p) => m.join(p.id, p.id, p.deck));
  const start = performance.now();
  let s = m.snapshot(),
    peak = 0;
  const waves: number[] = [],
    trace: string[] = [];
  const rewards: Reward[] = [];
  let route: LootRoute | undefined;
  while (s.tick < limit && ['prep', 'combat', 'postmatch'].includes(s.phase)) {
    if (s.phase === 'postmatch' || (s.phase === 'prep' && drivers.some((d) => d.extractAt === s.wave)))
      route ??= new LootRoute(s);
    else route = undefined;
    const collecting = !options.ignoreFloor && route && collect(s, m, send, route, drivers);
    if (s.phase === 'prep' && !collecting && choosing(s, drivers)) {
      for (const pilot of drivers) {
        const p = s.players.find((q) => q.id === pilot.id)!;
        if (p.state === 'extracted') continue;
        const stop = preferredStop(s, pilot);
        if (stop !== undefined) send(p.id, { type: 'route', wave: s.wave, stop });
      }
    } else if (s.phase === 'prep' && !collecting) {
      waves.push(s.tick);
      trace.push(
        [
          s.wave,
          s.tick,
          s.map,
          s.objectives.map((o) => o.hp).join('/'),
          s.players.map((p) => p.mana).join('/'),
          s.towers.length,
        ].join(':'),
      );
      drivers.forEach((pilot, index) => {
        const id = pilot.id,
          p = s.players[index];
        if (!p || p.state === 'extracted') return;
        const info = m.privateState(id);
        if (!options.ignoreFloor)
          for (const drop of info.drops)
            if (dist2(p, drop) <= 3.5 ** 2) send(id, { type: 'claim', id: drop.loot.id });
        if (pilot.extractAt === s.wave) {
          send(id, { type: 'extract' });
          return;
        }
        if (info.boonOffer && !pilot.noBoons) send(id, { type: 'boon', boon: info.boonOffer[0] });
        if (info.stop && !pilot.noStops) tradeAtStop(s, info, id, send);
        construct(s, pilot, index, send);
        if (pilot.greed) tendCore(m.snapshot(), id, info, pilot.greed, send);
        send(id, { type: 'ready', wave: s.wave, choice: true });
      });
    } else if (s.phase === 'postmatch' && !collecting) {
      for (const p of s.players)
        if (p.state !== 'extracted')
          send(p.id, { type: 'ready', phase: 'postmatch', wave: s.wave, choice: true });
    } else if (s.phase === 'combat') {
      drivers.forEach((pilot, index) => {
        const frame = drive(s, pilot, index, send);
        if (frame) m.input(pilot.id, frame);
      });
    }
    for (let sub = 0; sub < 4; sub++) {
      m.step();
      options.onTick?.(m.snapshot());
    }
    const previous = s.tick;
    s = m.snapshot();
    observe?.(s, m);
    peak = Math.max(peak, s.enemies.length);
    rewards.push(...m.drainRewards());
    if (s.tick === previous) break;
  }
  const pockets = drivers.map((p) => m.privateState(p.id));
  m.dispose();
  return { result: s, rewards, pockets, waves, peak, trace, ms: performance.now() - start };
}
