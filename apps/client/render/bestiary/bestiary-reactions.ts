import { WeaponId, EnemyId, BossId } from '../../../../packages/content/ids';
import type { Effect, Enemy, Snapshot } from '../../../../packages/sim/types';
import { impactOf, type Impact } from '../../../../packages/content/impact';
import { EnemyHolds, hitWeight } from '../core/heavyHit';
import { groundAt } from '../../../../packages/content/layout';
import { nearby } from '../core/footing';
import type { Director } from '../core/camera';
import type { Environment, Model, Stage } from '../core/pipeline';
import { contact } from '../world/ambient';
import { type M, type V, T, PI, at, sin, cos, multiply, sides, min, max, clamp, blend } from '../core/sculpt';
import { Joint as J } from './bestiary-sculpt';
import { limb } from './bestiary-raiders';
import { beastLeg, onFourLegs } from './bestiary-hounds';

interface Pose {
  x: number;
  y: number;
  z: number;
  root: M;
  joints: (M | undefined)[];
  yaw: number;
  key: string;
  body: Model;
  tint: number;
  detail: number;
  height: number;
  radius: number;
  tick: number;
  frame: number;
}
interface Contact {
  effect: Effect;
  impact: Impact;
  value: number;
  /** How heavy the local player's own hit should feel. Zero for everyone else's. */
  weight: number;
}
interface Reactions {
  run: string;
  map: number;
  sample: number;
  tick: number;
  frame: number;
  poses: Map<number, Pose>;
  hits: Map<number, Contact>;
  deaths: Contact[];
  holds: EnemyHolds;
}

/** The longest a stagger can play, including the freeze before it. */
const staggerTicks = 16;

const scenes = new WeakMap<Director, Reactions>();

/** One pass per simulation sample. Volley pellets on one tick flinch the
 * target once, choosing a guard break or weak point over a glancing blow. */
export function prepareBestiary(snapshot: Snapshot, camera: Director, tick: number, me = '', still = false) {
  let scene = scenes.get(camera);
  if (
    !scene ||
    scene.run !== snapshot.config.runId ||
    scene.map !== snapshot.map ||
    snapshot.tick < scene.sample
  ) {
    scene = {
      run: snapshot.config.runId,
      map: snapshot.map,
      sample: -1,
      tick,
      frame: 0,
      poses: new Map(),
      hits: new Map(),
      deaths: [],
      holds: new EnemyHolds(),
    };
    scenes.set(camera, scene);
  }
  scene.tick = tick;
  scene.frame++;
  if (scene.sample === snapshot.tick) return;
  scene.sample = snapshot.tick;
  // A heavy stagger outlasts the replicated effect. Keep it until it has played out.
  for (const [id, c] of scene.hits) if (tick - c.effect.start > staggerTicks) scene.hits.delete(id);
  scene.deaths.length = 0;
  scene.holds.prune(tick);
  for (const [id, pose] of scene.poses) if (tick - pose.tick > 22) scene.poses.delete(id);
  for (const effect of snapshot.effects) {
    if (effect.victim == null || effect.impact == null) continue;
    const impact = impactOf(effect)!;
    const weight = me ? hitWeight(effect, me) : 0;
    if (weight && !still && tick - effect.start <= 6) {
      const pose = scene.poses.get(effect.victim);
      if (pose) scene.holds.strike(effect.victim, weight, tick, pose);
    }
    if (effect.kind === 'death') {
      scene.deaths.push({ effect, impact, value: 0, weight });
      continue;
    }
    const value =
      Number(impact.broken || impact.interrupt) * 3 +
      Number(!!effect.crit) * 1.1 +
      Number(impact.weak) +
      min(0.9, (effect.amount ?? 0) * 0.003);
    const old = scene.hits.get(effect.victim);
    if (!old || old.effect.start + old.value <= effect.start + value) {
      scene.hits.set(effect.victim, { effect, impact, value, weight });
    }
  }
}

export function reactionFor(camera: Director, mob: Enemy) {
  const scene = scenes.get(camera);
  const c = scene?.hits.get(mob.id);
  if (!scene || !c) return;
  const { impact: hit, effect, weight: force } = c;
  const span = 8 + 4 * force;
  const age = scene.tick - c.effect.start - scene.holds.delay(mob.id, scene.tick);
  if (age < 0 || age > max(10, span)) return;
  const strong = hit.broken || hit.interrupt;
  const bulky = ([WeaponId.Shotgun, WeaponId.Greatsword, WeaponId.Hammer] as number[]).includes(hit.weapon);
  const weight =
    mob.boss >= 0
      ? 0.45
      : ([EnemyId.Brute, EnemyId.SiegeBeast, EnemyId.Golem] as number[]).includes(mob.kind)
        ? 0.73
        : 1;
  const amount = min(1, (effect.amount ?? 0) / max(1, mob.maxHp * 0.36));
  const strength = strong
    ? 0.395
    : hit.guard
      ? 0.076
      : 0.117 + (bulky ? 0.041 : 0) + (effect.crit || hit.weak ? 0.063 : 0) + amount * 0.072 + 0.24 * force;
  // A sharp impulse followed by a much smaller correcting movement.
  const k = clamp((age + 0.38) / max(strong ? 10 : 8, span));
  const pulse = sin(PI * (k * 1.26 + 0.04)) * (1 - k) * 1.52;
  // Shiver at the point of impact while the blow holds the enemy in place.
  const shiver = scene.holds.frozen(mob.id, scene.tick) ? 0.035 * force * sin(scene.tick * 8.4) : 0;
  const power = weight * strength * (pulse + shiver);
  const dir = hit.yaw - mob.yaw;
  const reach = 0.45 + cos(hit.pitch) * 0.55;
  return {
    power,
    side: sin(dir) * power * reach,
    forward: cos(dir) * power * reach,
    rise: sin(hit.pitch) * power,
    guard: hit.guard,
    interrupt: hit.interrupt,
    head: hit.weak ? 1.28 : 0.39,
    flash: clamp(1 - age / 4.7) * (strong ? 0.5 : hit.guard ? 0.135 : effect.crit ? 0.435 : 0.312),
  };
}

/** Where to draw an enemy that a heavy hit may be holding in place. Never use it for aim or damage. */
export function heldEnemy(camera: Director, mob: Enemy) {
  const scene = scenes.get(camera);
  return scene && mob.hp > 0 ? scene.holds.place(mob, scene.tick) : mob;
}

/** Retain references to rendered matrices, without rebuilding a pose at death.
 * A victim never seen by this client produces particles only. */
export function rememberPose(
  camera: Director,
  mob: Enemy,
  root: M,
  joints: (M | undefined)[],
  key: string,
  body: Model,
  tint: number,
  detail: number,
  height: number,
  radius: number,
) {
  const scene = scenes.get(camera);
  if (!scene || mob.kind === EnemyId.TrainingDummy || mob.hidden) return;
  const old = scene.poses.get(mob.id);
  if (!old) {
    scene.poses.set(mob.id, {
      ...{ x: mob.x, y: mob.y, z: mob.z },
      root,
      joints,
      yaw: mob.yaw,
      key,
      body,
      tint,
      detail,
      height,
      radius,
      tick: scene.tick,
      frame: scene.frame,
    });
    return;
  }
  old.root = root;
  old.x = mob.x;
  old.y = mob.y;
  old.z = mob.z;
  old.joints = joints;
  old.yaw = mob.yaw;
  old.key = key;
  old.body = body;
  old.tint = tint;
  old.detail = detail;
  old.height = height;
  old.radius = radius;
  old.tick = scene.tick;
  old.frame = scene.frame;
}

/** Rotate a whole limb in the current pose, preserving its joint attachments. */
function bend(joints: (M | undefined)[], ids: number[], pivot: V, yaw: number, pitch: number, roll: number) {
  const joint = joints[ids[0]];
  if (!joint) return;
  const p = at(joint, pivot);
  const m = multiply(T(...p, yaw, pitch, roll), multiply(T(0, 0, 0, -yaw), T(-p[0], -p[1], -p[2])));
  for (const i of ids) {
    const source = joints[i];
    if (source) joints[i] = multiply(m, source);
  }
}
function collapse(p: Pose, hit: Impact, t: number, spin: number) {
  const joints = p.joints.slice();
  const beast = onFourLegs(hit.kind, hit.boss);
  const winged = hit.kind === EnemyId.Wyvern || hit.boss === BossId.TempestRoc;
  const reach = sin(PI * clamp(t * 1.12));
  // The head and wrists carry on after the centre of mass hits the floor.
  const recoil = sin(PI * clamp((t - 0.42) / 0.38));
  const turn = cos(hit.yaw - p.yaw);
  const tuck = clamp(t * 1.83);
  bend(
    joints,
    hit.kind === EnemyId.Leech || hit.kind === EnemyId.MirrorWisp ? [J.head, J.jaw] : [J.head, J.jaw, J.gaze],
    [0, 1.37, beast ? 0.633 : 0],
    p.yaw,
    turn * (0.26 * reach - 0.17 * tuck + 0.114 * recoil),
    spin * 0.132 * tuck,
  );
  for (let i = 0; i < 2; i++) {
    const side = sides[i];
    if (beast) {
      for (const hind of [false, true]) {
        const { hip, knee } = beastLeg(hit.kind === EnemyId.AshRunner, side, hind);
        const first = (hind ? J.hind : J.leg) + i;
        const second = (hind ? J.elbow : J.knee) + i;
        const foot = (hind ? J.palm : J.ankle) + i;
        const dir = hind ? -1 : 1;
        bend(joints, [first, second, foot], hip, p.yaw, dir * 0.517 * tuck, side * 0.174 * reach);
        bend(joints, [second, foot], knee, p.yaw, -dir * 0.774 * tuck, 0);
      }
    } else if (winged) {
      bend(
        joints,
        [J.wing + i, J.wrist + i],
        [side * 0.275, 1.242, 0],
        p.yaw,
        0.237 * tuck,
        side * (0.248 * reach - 1.067 * tuck),
      );
    } else {
      const giant =
        hit.kind === EnemyId.Golem || hit.boss === BossId.Millbreaker || hit.boss === BossId.MoltenColossus;
      const { shoulder, hip, knee } = limb(giant ? 1 : hit.kind, side);
      const hand = [J.arm + i, J.elbow + i, J.palm + i];
      if (i === 0 && (hit.kind === EnemyId.Shieldbearer || hit.boss === BossId.CinderMarshal))
        hand.push(J.guard);
      bend(joints, hand, shoulder, p.yaw, -turn * reach * (0.62 + side * spin * 0.27), side * 0.397 * reach);
      if (joints[J.palm + i]) {
        const { hand: grip } = limb(giant ? 1 : hit.kind, side);
        bend(joints, [J.palm + i], grip, p.yaw, 0.294 * recoil, -side * 0.163 * recoil);
      }
      if (joints[J.ankle + i]) {
        bend(
          joints,
          [J.leg + i, J.knee + i, J.ankle + i],
          hip,
          p.yaw,
          -(0.27 + side * spin * 0.09) * tuck,
          side * 0.106 * reach,
        );
        bend(joints, [J.knee + i, J.ankle + i], knee, p.yaw, 0.539 * tuck, 0);
      }
    }
  }
  return joints;
}

export function drawFallen(stage: Stage, _snapshot: Snapshot, e: Environment, camera: Director) {
  const scene = scenes.get(camera);
  if (!scene?.deaths.length) return;
  let budget = e.low ? 6 : 16;
  for (const { effect: f, impact: hit } of scene.deaths) {
    const p = scene.poses.get(f.victim!);
    if (!p || p.frame === scene.frame || p.tick < f.start - 6) continue;
    const boss = hit.boss >= 0;
    const life = boss ? 20.5 : e.low || e.still ? 10.1 : f.crit ? 16.8 : 14.8;
    const elapsed = scene.tick - f.start;
    if (elapsed < 0 || elapsed >= life || elapsed >= f.end - f.start) continue;
    // After a freeze the body falls a little faster, so it still fades out in time.
    const wait = scene.holds.delay(f.victim!, scene.tick);
    const age = max(0, elapsed - wait) * (life / (life - wait));
    const distance = (camera.eye[0] - f.x) ** 2 + (camera.eye[2] - f.z) ** 2;
    if (!boss && (distance > (e.low ? 324 : 900) || budget <= 0)) continue;
    if (camera.entrance && camera.coversEntrance([f.x, f.y, f.z], p.radius, p.height * 2)) continue;
    budget--;
    const t = age / life;
    const spin = f.id % 2 ? 1 : -1;
    const motion = e.still ? 0.055 : 1;
    const beast = onFourLegs(hit.kind, hit.boss);
    const flight = clamp(t / 0.72);
    const arc = 1 - (1 - flight) ** 2;
    const strong =
      !!f.crit ||
      hit.weak ||
      (
        [
          WeaponId.Shotgun,
          WeaponId.RocketLauncher,
          WeaponId.Greatsword,
          WeaponId.Hammer,
          WeaponId.GrenadeLauncher,
        ] as number[]
      ).includes(hit.weapon);
    const push = arc * motion * (boss ? 0.515 : strong ? 1.248 : 0.842) * (0.547 + 0.453 * cos(hit.pitch));
    const angle = motion * (boss ? 0.93 : beast ? 1.013 : 1.482) * flight * (1.46 - 0.46 * flight);
    const c = at(p.root, [0, 0.86, 0]);
    const x = c[0] + sin(hit.yaw) * push;
    const z = c[2] + cos(hit.yaw) * push;
    const floor = groundAt(nearby(camera.layout, x, z), x, z, f.y - 0.3);
    const gravity = (boss ? 18 : 13.8) * (age / 30) ** 2;
    const lift = (strong ? 2.67 : 1.74) + 0.64 * sin(hit.pitch);
    const free = c[1] + motion * ((lift * age) / 30 - gravity);
    const rest = floor + p.height * 0.86 * cos(angle) + p.radius * (beast ? 0.71 : 0.384) * sin(angle);
    const y = max(rest, free);
    const fade = clamp((t - (e.still ? 0.09 : 0.337)) / (e.still ? 0.91 : 0.663));
    const move = multiply(
      T(x, y, z, hit.yaw + spin * 0.284 * arc * motion, angle),
      multiply(T(0, 0, 0, -hit.yaw), T(-c[0], -c[1], -c[2])),
    );
    const pose = p.detail && !e.still ? collapse(p, hit, t, spin) : p.joints;
    const rig = pose.map((m) => m && multiply(move, m));
    const root = multiply(move, p.root);
    const color = blend(p.tint, 0xff8844, clamp(fade * 0.224));
    stage.draw(
      p.key,
      p.body,
      root,
      color,
      fade > 0 ? -fade : e.still ? 1 : 1 + 0.321 * clamp(1 - age / 4),
      'opaque',
      rig,
      p.detail,
    );
    const shadow = clamp(1 - (y - rest) / 1.364);
    if (shadow > 0.12)
      contact(
        stage,
        [x, floor + 0.031, z],
        p.radius * 0.731,
        (1 - fade) * shadow * 0.59,
        p.radius * 0.591 + p.height * 0.48 * sin(angle),
        hit.yaw,
      );
  }
}
