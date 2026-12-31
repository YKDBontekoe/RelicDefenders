import { BossId, EnemyId } from '../../../../packages/content/ids';
import type { Enemy } from '../../../../packages/sim/types';
import { enemyById, maps } from '../../../../packages/content';
import { groundAt } from '../../../../packages/content/layout';
import { nearby } from '../core/footing';
import type { Environment, Stage } from '../core/pipeline';
import type { Director } from '../core/camera';
import {
  type V,
  type M,
  type Sculpt,
  type Material,
  Mat,
  T,
  PI,
  TAU,
  O,
  sides,
  point,
  multiply,
  pivot,
  at,
  sin,
  cos,
  min,
  max,
  abs,
  hypot,
  tint,
  clamp,
} from '../core/sculpt';
import { blinkAt } from '../core/blink';
import { contact, halo, mote } from '../world/ambient';
import { brass, cream, edge, steel, iron, wood, cog, elements } from '../actors/weapons';
import { raider, ashClan, limb, faceSpace } from './bestiary-raiders';
import { Joint, sweep, stud, fang, fieryEye, belt, bronze, leather, ochre, black } from './bestiary-sculpt';
import { colossus, millEngine } from './bestiary-giants';
import { occult } from './bestiary-occult';
import { thornRegent, gildedVeil } from './bestiary-ancients';
import { burrower, leech, wispHeart, falseChest, marquetry } from './bestiary-oddities';
import { hound, onFourLegs } from './bestiary-hounds';
import { flyingBeast } from './bestiary-wings';
import { knight, armored } from './bestiary-knights';
import {
  attackStroke,
  march,
  marchPivot,
  fitRoadRamp,
  roadContact,
  roadHeight,
  shadowFeet,
  stepLength,
  stepSpan,
} from './bestiary-motion';
import { reactionFor, rememberPose } from './bestiary-reactions';
import { canSimplify, roughen, type Crowd } from '../core/crowd';
export { prepareBestiary, drawFallen, heldEnemy } from './bestiary-reactions';

type EnemyOptions = {
  inspect?: boolean;
  scale?: number;
  step?: number;
  gilded?: boolean;
  /** Always wear the full model up close, however crowded the field is. */
  focus?: boolean;
  crowd?: Crowd;
};
type Reaction = ReturnType<typeof reactionFor>;
const flare = 0xff4c1d,
  sun = 0xffbe53,
  bone = 0xefd7a7,
  coal = 0x251d31,
  deep = 0x141528,
  red = 0xbc3735,
  violet = 0x683f9a,
  lilac = 0xd698ff,
  jade = 0x8bee72,
  frost = 0x93e9ff,
  bark = 0x70402f,
  rust = 0xa95a37,
  sage = 0x6e9a64;
const {
  CinderMarshal: cinder,
  ThornRegent: thorn,
  Millbreaker: mill,
  QuartzMaw: quartz,
  RimeMatron: rime,
  MoltenColossus: molten,
  TempestRoc: roc,
  PaleAstronomer: astronomer,
  ChainSovereign: sovereign,
  RiftArchitect: architect,
} = BossId;

// Models use two units from foot to crown. The final rig scales to the simulation
// hit volume. Every joint is stored in this shared bind space for instanced skinning.
const Torso = 1,
  Head = 2,
  Arm = 3,
  Leg = 5,
  Shin = 7,
  Wing = 9,
  Orbit = 11,
  Wheel = 12,
  Jaw = 13,
  Hind = 14,
  Guard = 16,
  Tail = 17,
  Palm = 18;
function both(s: Sculpt, first: number, f: (d: number, i: number) => void) {
  for (const [i, d] of sides.entries()) s.bind(first + i, () => f(d, i));
}
function arcTube(s: Sculpt, path: V[], r: number, c: number, mat: Material = Mat.Metal, n = 6) {
  for (let i = 1; i < path.length; i++) {
    const t = (i - 1) / (path.length - 1);
    s.rod(
      path[i - 1],
      path[i],
      r * (1 - t),
      tint(c, 0.73 + t * 0.45),
      mat,
      r * (1 - i / (path.length - 1)),
      n,
    );
  }
}
function tooth(s: Sculpt, base: V, tip: V, width: number, c = bone) {
  s.rod(base, tip, width, c, Mat.Stone, 0, 5);
}
function crest(s: Sculpt, p: V, r: number, c: number, metal = brass) {
  s.group(T(...p, 0, PI / 2), () => {
    s.cylinder(O, r, r * 0.18, metal, Mat.Brass, 4);
    s.cylinder([0, 0.09 * r, 0], r * 0.72, r * 0.2, deep, Mat.Metal, 4);
    s.crystal([0, 0.26 * r, 0], r * 0.52, r * 0.46, c, Mat.Light, 4);
  });
}
function plate(s: Sculpt, p: V, r: number, h: number, c: number, trim = brass) {
  const z = r * 0.94;
  s.lathe(
    p,
    [
      [-0.56 * h, r, z],
      [0.1 * h, r * 1.12, z * 1.12],
      [0.45 * h, r * 0.67, z * 0.67],
    ],
    c,
    Mat.Metal,
    8,
    false,
    true,
    tint(c, 1.3),
  );
  if (s.detail) s.cylinder([p[0], p[1] - h * 0.47, p[2]], r * 1.045, h * 0.17, trim, Mat.Brass, 8);
}
type Motion = {
  time: number;
  clock: number;
  ambient: number;
  yaw: number;
  bank: number;
  speed: number;
  span: number;
  x: number;
  z: number;
  step: number;
  stride: number;
  winding: boolean;
  wind: number;
  release: number;
  hit: number;
};
// Clear out motions of enemies that left once the cache outgrows a usual wave.
// Never drop one still on the field, or it restarts its stride on every frame.
const crowdSize = 520,
  retired = 0.6;
const tracked = new WeakMap<Director, { motions: Map<number, Motion>; swept: number }>();
function retire(cache: { motions: Map<number, Motion>; swept: number }, now: number) {
  if (cache.motions.size <= crowdSize || Math.abs(now - cache.swept) < retired) return;
  cache.swept = now;
  for (const [id, motion] of cache.motions)
    if (Math.abs(now - motion.time) > retired) cache.motions.delete(id);
}
function track(
  camera: Director,
  m: Enemy,
  e: Environment,
  options: EnemyOptions,
  r: number,
  walking: boolean,
  reaction: Reaction,
) {
  const idle = options.inspect || m.kind === EnemyId.TrainingDummy;
  let cache = tracked.get(camera);
  if (!cache) {
    cache = { motions: new Map(), swept: e.time };
    tracked.set(camera, cache);
  }
  let s = cache.motions.get(m.id);
  if (!s || s.time > e.time || e.time - s.time > 0.55 || idle) {
    s = {
      time: e.time,
      clock: 0,
      ambient: e.time,
      yaw: m.yaw,
      bank: 0,
      speed: 0,
      span: stepLength,
      x: m.x,
      z: m.z,
      step: options.step ?? m.id * 1.41,
      stride: 0,
      winding: false,
      wind: 0,
      release: -20,
      hit: 0,
    };
    if (!idle) {
      retire(cache, e.time);
      cache.motions.set(m.id, s);
    }
  }
  const dt = e.still ? e.dt : max(0, e.time - s.time);
  const distance = min(dt * 7, hypot(m.x - s.x, m.z - s.z));
  const turn = m.yaw - s.yaw;
  s.time = e.time;
  s.yaw = m.yaw;
  s.x = m.x;
  s.z = m.z;
  if (m.frozen) {
    // An interrupted tell can end while the actor is immobilized. Don't
    // manufacture a release when the frozen pose begins moving again.
    if (!m.tell) s.winding = false;
    return s;
  }
  s.clock += dt;
  if (!e.still) s.ambient += dt;
  const speed = m.tell || idle || !dt ? 0 : distance / dt;
  const response = 1 - Math.exp(-dt * 18);
  s.speed += response * (speed - s.speed);
  s.stride += response * (clamp(speed / 0.96) - s.stride);
  if (options.step !== undefined && !idle) s.stride = 1;
  s.bank =
    e.still || idle
      ? 0
      : clamp(s.bank * Math.exp(-dt * 8) + Math.atan2(sin(turn), cos(turn)) * s.stride, -1, 1);
  s.span = stepSpan(s.speed, r);
  s.step = options.step ?? s.step + distance * (walking ? PI / (s.span * r) : m.boss >= 0 ? 2.16 : 3.85);
  if (m.tell > 0 && !idle) {
    s.wind += (1 - s.wind) * (1 - Math.exp(-max(dt, s.winding ? 0 : e.dt) * 12));
    s.winding = true;
  } else {
    if (s.winding && !reaction?.interrupt) s.release = s.clock;
    if (reaction?.interrupt) s.release = -20;
    s.winding = false;
    s.wind = max(0, s.wind - dt * (reaction?.interrupt ? 13 : 9));
  }
  s.hit = m.hit > 0 ? clamp(m.hit / 5) : max(0, s.hit - dt * 8);
  return s;
}
const spellcasters: readonly number[] = [
  EnemyId.Shaman,
  EnemyId.Necromancer,
  EnemyId.RiftMage,
  EnemyId.FrostHerald,
];
const spellcastingBosses: readonly number[] = [rime, architect, astronomer];
type PoseJoint = (joint: number, parent: M, p: V, yaw?: number, pitch?: number, roll?: number) => M;

// Most eyes follow the skull. The floating wisp and leech carry theirs
// on the trunk, and the mimic's eyes rotate with the open lid.
function gaze(m: Enemy, head: M, body: M, t: number, wind: number, still: boolean) {
  const { kind, boss } = m;
  const trunk = kind === EnemyId.Leech || kind === EnemyId.MirrorWisp;
  const parent = trunk ? body : head;
  if (still) return parent;
  const blink = blinkAt(m.id, t * (boss >= 0 ? 0.77 : 0.938)) * (1 - wind);
  if (!blink) return parent;
  const depth =
    kind === EnemyId.MirrorWisp
      ? 0.078
      : kind === EnemyId.Mimic
        ? 0.05
        : kind === EnemyId.Saboteur
          ? 0.021
          : boss === mill
            ? 0.094
            : 0.034;
  return multiply(parent, T(0, kind === EnemyId.Mimic ? -0.036 * blink : 0, -depth * blink));
}

function animateEquipment(
  m: Enemy,
  root: M,
  body: M,
  joints: (M | undefined)[],
  pose: PoseJoint,
  t: number,
  wind: number,
  strike: number,
  brace: number,
) {
  const { kind, boss } = m;
  if (m.maxPart > 0 && m.part <= 0) joints[Guard] = multiply(root, T(0, 0.63, 0, 0, 0, 0, 0.0001));
  else if (boss === cinder || kind === EnemyId.Shieldbearer) {
    // Lower the shield enough to keep the visor readable until the charge.
    const offset = multiply(
      body,
      T(
        -0.153 + 0.147 * wind,
        -0.092 + 0.189 * wind + 0.091 * strike,
        0.072 + 0.126 * strike - brace * 1.563,
      ),
    );
    pose(Guard, offset, [-0.27, 1, 0.362], -0.18 + 0.126 * wind - brace, 0.133 * strike - brace * 1.3);
  } else joints[Guard] = body;
  if (kind === EnemyId.SiegeBeast) pose(Orbit, body, [0, 1.39, -0.16], 0, -wind * 0.362 + strike * 0.269);
  else if (
    kind === EnemyId.RiftMage ||
    kind === EnemyId.MirrorWisp ||
    boss === astronomer ||
    boss === architect
  )
    pose(Orbit, body, [0, 1, 0], t * 0.741 + wind * 0.628);
  if (
    kind === EnemyId.MirrorWisp ||
    boss === mill ||
    boss === rime ||
    boss === astronomer ||
    boss === architect
  ) {
    const y = boss === architect || boss === mill ? 1.18 : kind === EnemyId.MirrorWisp ? 1 : 1.332;
    const speed = boss === mill ? 1.199 : boss === rime ? 0.171 : 0.381;
    pose(Wheel, body, [0, y, 0], 0, 0, t * speed + wind * (boss === mill ? TAU : PI * 0.5));
  }
}

function animateWing(
  m: Enemy,
  pose: PoseJoint,
  body: M,
  i: number,
  still: boolean | undefined,
  inspect: boolean,
  beat: number,
  wind: number,
  strike: number,
  kick: number,
  side: number,
) {
  const d = sides[i];

  const flap = inspect || still ? 0.017 : m.flying ? 0.469 * sin(beat) + 0.071 * sin(beat * 2.091) : -0.48;
  if (!inspect)
    pose(
      Leg + i,
      body,
      [d * 0.179, 0.906, 0.041],
      d * 0.098,
      m.flying ? 0.159 + 0.131 * wind - 0.229 * strike + 0.07 * sin(beat * 0.5 + d) : 0,
    );
  const wing = pose(
    Wing + i,
    body,
    [d * 0.275, 1.242, 0],
    d * (wind * 0.366 + (inspect || still ? 0 : 0.091 * cos(beat))),
    wind * 0.142 + (inspect || still ? 0 : 0.094 * cos(beat)),
    d * (flap + 0.417 * wind - 0.323 * strike - 0.72 * kick) + side,
  );
  // The wrist trails the elbow through the downbeat and folds on recovery.
  if (still || inspect) {
    pose(Joint.wrist + i, wing, O);
    return;
  }
  const flex =
    (m.flying ? 0.212 * cos(beat - 0.44) + 0.063 * sin(2 * beat) : -0.141) - 0.248 * wind + 0.219 * strike;
  const wrist: V = m.boss === roc ? [d * 0.954, 1.437, 0.19] : [d * 0.894, 1.633, 0.271];
  pose(Joint.wrist + i, wing, wrist, -d * (0.288 * flex), 0.173 * flex, -d * flex);
}

// Only numeric samples are shared between the synchronous rig stages. Each
// enemy retains its own tracked motion and its own output joint matrices.
class EnemyRig {
  private beast = false;
  private caster = false;
  private giant = false;
  private walking = false;
  private flyer = false;
  private floating = false;
  private heavy = false;
  private t = 0;
  private strike = 0;
  private swing = 0;
  private beat = 0;
  private kick = 0;
  private stagger = 0;
  private side = 0;
  private rise = 0;
  private brace = 0;
  private breathe = 0;
  private gather = 0;
  private recover = 0;
  private glance = 0;
  private tilt = 0;
  private attention(m: Enemy, s: Motion, inactive: boolean) {
    const k = inactive ? 0 : 1;
    const phase = m.boss < 0 ? 0 : clamp((m.phase - 1) * 0.5);
    const age = s.clock - s.release;
    const tempo = this.heavy ? 0.449 : 0.268;
    // Drive the silhouette from the recorded wind-up and release. Interrupts
    // remove the recovery along with the strike. Feet stay on their march clock.
    this.gather = k * s.wind * (1 + 0.269 * phase);
    this.recover = k * sin(PI * clamp((age - tempo * 0.641) / tempo)) * (this.heavy ? 1 : 0.697);
    const idle = k * (1 - s.stride) * (1 - s.wind) * (1 - this.strike);
    const scan = 0.84 * sin(this.t * 1.173) + 0.16 * cos(this.t * 2.319);
    this.glance = idle * scan * (this.beast || this.flyer ? 0.144 : this.heavy ? 0.037 : 0.088);
    this.tilt = idle * (this.beast ? 0.042 * sin(3.441 * this.t) : 0.018 * cos(this.t * 1.371));
  }

  private classify({ kind, boss }: Enemy) {
    this.beast = onFourLegs(kind, boss);
    this.caster =
      kind === EnemyId.Shaman ||
      kind === EnemyId.Necromancer ||
      kind === EnemyId.RiftMage ||
      boss === rime ||
      boss === astronomer;
    this.giant = kind === EnemyId.Golem || boss === molten || boss === mill;
    this.walking = kind === EnemyId.Assassin || ashClan(kind) || armored(kind, boss) || this.beast;
    this.flyer = kind === EnemyId.Wyvern || boss === roc;
    this.floating =
      kind === EnemyId.MirrorWisp || kind === EnemyId.Leech || boss === architect || boss === astronomer;
    this.heavy = this.giant || kind === EnemyId.Brute || boss === sovereign;
  }
  private sample(m: Enemy, s: Motion, options: EnemyOptions, e: Environment, reaction: Reaction) {
    const t = (this.t = s.ambient + m.id * 0.422);
    this.strike = attackStroke(s.clock - s.release, this.heavy);
    this.attention(m, s, !!(e.still || options.inspect || m.kind === EnemyId.TrainingDummy));
    this.swing = sin(s.step) * s.stride;
    this.beat = t * (m.boss === roc ? 3.48 : 7.54);
    const still = options.inspect || m.frozen || e.still;
    const kick = (this.kick = still ? 0 : (reaction?.power ?? s.hit * (m.boss >= 0 ? 0.042 : 0.104)));
    this.stagger = still ? 0 : (reaction?.forward ?? -kick);
    this.side = still ? 0 : (reaction?.side ?? 0);
    this.rise = still ? 0 : (reaction?.rise ?? 0);
    this.brace = reaction?.guard ? kick : 0;
    this.breathe = options.inspect || e.still ? 0 : 0.027 * sin(t * (this.heavy ? 2.13 : 3.24));
  }

  private bob(m: Enemy, e: Environment, options: EnemyOptions) {
    const { walking, giant, floating, flyer, beat, t, swing } = this;
    return options.inspect || e.still || walking || giant
      ? 0
      : m.flying || floating
        ? flyer
          ? -0.084 * sin(beat - 0.64)
          : 0.093 * sin(t * 3.1)
        : 0.051 * abs(swing);
  }
  private torso({ kind, boss }: Enemy, s: Motion, pose: PoseJoint, root: M) {
    const { beast, walking, heavy, flyer, strike, swing, side, stagger, breathe, rise } = this;
    const { wind, bank } = s;
    const lean = beast
      ? wind * 0.16 - strike * 0.17
      : kind === EnemyId.Brute || kind === EnemyId.Golem || boss === molten
        ? -wind * 0.19 + strike * 0.362
        : wind * 0.091 + strike * 0.157;
    return pose(
      Torso,
      root,
      [0, 0.64, 0],
      side * 0.713 +
        (this.caster ? 0.152 : -0.058) * this.gather +
        0.075 * this.recover +
        (walking
          ? 0.119 * cos(s.step) * s.stride + (kind === EnemyId.Brute ? 0.06 : 0.172) * wind - 0.269 * strike
          : 0.094 * swing),
      lean +
        (this.heavy ? -0.106 : beast ? 0.076 : -0.037) * this.gather -
        0.063 * this.recover +
        stagger +
        breathe -
        rise * 0.376 +
        (beast
          ? 0.061 * cos(s.step * 2 - 0.54)
          : heavy
            ? 0.044
            : kind === EnemyId.Assassin
              ? 0.194
              : walking
                ? 0.079
                : 0) *
          s.stride,
      swing * (heavy ? 0.089 : walking ? 0.058 : 0.031) - side - bank * (flyer ? 0.39 : 0.134),
    );
  }
  private head({ kind }: Enemy, s: Motion, pose: PoseJoint, body: M, reaction: Reaction) {
    const { flyer, beast, swing, side, strike, breathe, kick, stagger, rise } = this;
    const { wind, bank } = s;
    const headImpact = reaction?.head ?? 0.59;
    return pose(
      Head,
      body,
      kind === EnemyId.Mimic ? [0, 1.04, -0.42] : flyer ? [0, 1.221, 0.471] : [0, 1.37, beast ? 0.633 : 0],
      this.glance - swing * 0.064 - side * headImpact * 0.593 + bank * 0.172,
      kind === EnemyId.Mimic
        ? -0.361 * wind + 0.291 * strike + breathe * 3 - kick * 0.67
        : -0.114 * wind +
            0.142 * strike +
            (stagger - rise) * headImpact -
            breathe +
            this.tilt +
            0.126 * this.recover,
      -side * headImpact + bank * 0.104 - this.glance * 0.432,
    );
  }
  private features(
    m: Enemy,
    e: Environment,
    s: Motion,
    options: EnemyOptions,
    pose: PoseJoint,
    root: M,
    body: M,
    head: M,
  ) {
    const { kind } = m;
    const { wind, bank } = s;
    const { caster, swing, breathe, strike, kick, t, beast, flyer, beat } = this;
    if (caster)
      pose(
        Joint.robe,
        root,
        [0, 1.403, -0.141],
        0.083 * swing - bank * 0.34,
        -0.139 * s.stride - 0.038 * breathe - 0.061 * this.gather + 0.043 * this.recover,
        0.037 * swing,
      );
    if (ashClan(kind)) {
      pose(
        Jaw,
        head,
        at(faceSpace(kind), [0, -0.071, 0.038]),
        0,
        0.045 + 0.363 * wind + 0.171 * strike + breathe + 0.47 * kick,
      );
    }
    if (kind === EnemyId.Mimic) pose(Jaw, body, [0, 0.997, 0.385], sin(t * 3.9) * 0.088, 0.078 * wind);
    if (beast || flyer)
      pose(Jaw, head, [0, beast ? 1.029 : 1.291, 0.896], 0, breathe + 0.47 * wind + 0.082 * this.recover);
    if (kind === EnemyId.Leech) pose(Tail, body, [0, 0.707, 0], 0.399 * sin(t * 3.1), 0.213 * cos(t * 4.3));
    if (flyer || beast)
      pose(
        Tail,
        body,
        [0, 0.995, -0.51],
        0.197 * sin(t * 3.21) + 0.43 * bank - 0.138 * swing - 0.316 * this.glance,
        0.132 * sin(t * 2.02) +
          (flyer && m.flying && !options.inspect && !e.still ? 0.155 * sin(beat - 1.18) : 0),
      );
  }
  private legs(
    kind: number,
    s: Motion,
    pose: PoseJoint,
    root: M,
    i: number,
    joints: (M | undefined)[],
    pivotStep: M | undefined,
    ramp: ReturnType<typeof fitRoadRamp>,
    detail: number,
  ) {
    const { beast, walking, giant, floating, swing } = this;
    const { wind } = s;
    const d = sides[i];
    if (beast) {
      march(kind, i, s.step, s.stride, pivotStep![7], root, joints, false, s.span, ramp);
      march(kind, i, s.step, s.stride, pivotStep![7], root, joints, true, s.span, ramp);
    } else if (walking || giant)
      march(
        giant ? EnemyId.Brute : kind,
        i,
        s.step,
        s.stride,
        pivotStep![7],
        root,
        joints,
        undefined,
        s.span,
        ramp,
      );
    else if (!floating) {
      const shift = d * swing;
      const front = pose(
        Leg + i,
        root,
        [0, beast ? 0.962 : 0.733, beast ? 0.362 : 0],
        0,
        shift * 0.502 + wind * 0.091,
        0,
      );
      if (beast) pose(Hind + i, root, [0, 0.91, -0.584], 0, -shift * 0.437, 0);
      if (detail && !beast) pose(Shin + i, front, [0, 0.393, 0.068], 0, abs(shift) * 0.301);
    }
  }
  private arm(m: Enemy, s: Motion, pose: PoseJoint, body: M, i: number) {
    const { kind, boss } = m;
    const { beast, flyer, strike, t, walking, caster, swing, breathe, stagger, kick } = this;
    const { wind } = s;
    const d = sides[i];
    if (
      !beast &&
      !flyer &&
      kind !== EnemyId.Mimic &&
      kind !== EnemyId.MirrorWisp &&
      kind !== EnemyId.TrainingDummy
    ) {
      let lift = 0.131 * wind - 0.34 * strike,
        spread = 0;
      if (kind === EnemyId.Brute || kind === EnemyId.Golem || boss === molten || boss === mill) {
        lift = -2.21 * wind - 0.83 * strike;
        spread = d * 0.394 * wind;
      } else if (kind === EnemyId.StormDrummer) {
        lift = 0.69 * wind - 0.65 * strike + 0.374 * d * sin(t * 6.28);
      } else if (kind === EnemyId.Leech || boss === thorn) {
        lift = 0.54 * wind - 1.42 * strike + 0.201 * sin(t * 4.43 + d);
        spread = d * 0.256 * wind;
      } else if (spellcasters.includes(kind) || spellcastingBosses.includes(boss)) {
        lift = -0.47 - 0.999 * wind + 0.51 * strike;
        spread = d * (0.419 + 0.824 * wind);
      } else if (boss === sovereign) {
        lift = -1.172 * wind + 0.527 * strike;
        spread = d * (0.321 + 0.683 * wind);
      } else if (i === 1) {
        lift = 0.864 * wind - 1.254 * strike;
        spread = d * 0.511 * wind;
      }

      if (walking || caster) this.bentArm(m, s, pose, body, i, lift);
      else {
        const arm = pose(
          Arm + i,
          body,
          [d * 0.371, 1.236, 0],
          d * 0.049,
          lift - d * swing * 0.317 + breathe + stagger * 0.621,
          spread + d * kick * 0.443,
        );
        if (boss === mill) pose(Palm + i, arm, [d * 0.657, 0.716, 0.367], 0, 0, d * (t * 2.88 + TAU * wind));
        else pose(Palm + i, arm, [d * 0.451, 0.791, 0.234], 0, -0.157 * wind);
      }
    }
  }
  private bentArm(m: Enemy, s: Motion, pose: PoseJoint, body: M, i: number, lift: number) {
    const { kind, boss } = m;
    const { strike, caster, brace, breathe, stagger, kick } = this;
    const { wind } = s;
    const d = sides[i];
    const { shoulder, elbow, hand } = limb(kind, d);
    const brute = kind === EnemyId.Brute,
      drumming = kind === EnemyId.StormDrummer;
    const carry = caster
      ? (d > 0 ? -0.098 : -0.487) - 0.744 * wind + 0.347 * strike
      : boss === sovereign
        ? -0.12 - 1.482 * wind - 0.63 * strike
        : drumming
          ? lift
          : brute
            ? -0.052 - (2.22 + d * 0.19) * wind - 0.231 * strike
            : d > 0
              ? -0.112 - 1.773 * wind - 0.838 * strike
              : -0.11 + 0.081 * wind - 0.622 * strike;
    const spreadArm = caster
      ? d * (0.102 + 0.464 * wind)
      : boss === sovereign
        ? d * (0.192 + 0.423 * wind)
        : brute
          ? d * (0.083 + wind * 0.45 - strike * 0.102)
          : d * (0.081 + wind * 0.262 - strike * 0.168);
    const braced = d < 0 && (boss === cinder || kind === EnemyId.Shieldbearer) && m.part > 0;
    const upper = pose(
      Arm + i,
      body,
      shoulder,
      d * (0.018 - 0.118 * wind),
      braced
        ? -0.229 - 0.308 * wind + brace * 0.79
        : carry + d * cos(s.step) * s.stride * (caster ? 0.118 : 0.378) + breathe + stagger * 0.831,
      braced ? 0.012 : spreadArm + d * kick * 0.713,
    );
    const flex = braced || drumming || caster ? 0 : (0.5 - 0.5 * d * cos(s.step - 0.51)) * s.stride;
    const fore = pose(
      Joint.elbow + i,
      upper,
      elbow,
      0,
      -0.153 * wind + 0.217 * strike - 0.176 * this.recover - flex * (brute ? 0.159 : 0.382),
    );
    pose(
      Palm + i,
      fore,
      hand,
      0,
      brute ? 0.127 * wind + 0.383 * strike : -0.226 * wind + 0.81 * strike,
      d * 0.17 * wind,
    );
  }
  animate(
    m: Enemy,
    e: Environment,
    camera: Director,
    options: EnemyOptions,
    r: number,
    h: number,
    detail: number,
    reaction: Reaction,
  ) {
    this.classify(m);
    const { walking, giant, beast, flyer } = this;
    const { kind } = m;
    const s = track(camera, m, e, options, r, walking || giant, reaction);

    this.sample(m, s, options, e, reaction);
    const { wind } = s;
    const { t, strike, beat, kick, side, brace } = this;
    const bob = this.bob(m, e, options);
    const hide = m.hidden && kind === EnemyId.Mimic;
    const origin = T(m.x, m.y + h * bob, m.z, m.yaw, 0, 0, r, h, r);
    const pivotStep = walking || giant ? marchPivot(s.step, s.stride, wind, strike, s.span) : undefined;
    const ramp =
      pivotStep && !options.inspect ? fitRoadRamp(camera.layout, origin, pivotStep, beast) : undefined;
    const root = pivotStep ? multiply(origin, pivotStep) : origin;
    const joints: (M | undefined)[] = [];
    const pose = (joint: number, parent: M, p: V, yaw = 0, pitch = 0, roll = 0) => {
      const m = multiply(parent, pivot(p, yaw, pitch, roll));
      joints[joint] = m;
      return m;
    };
    if (hide) return { root, joints, ramp };
    // The target pivots from its hips. Legs stay planted during a flinch.
    // Preserve a small fallback for status ticks without contact metadata.

    const body = this.torso(m, s, pose, root);
    const head = this.head(m, s, pose, body, reaction);
    if (detail) joints[Joint.gaze] = gaze(m, head, body, t, wind, !!(options.inspect || e.still));
    this.features(m, e, s, options, pose, root, body, head);
    for (let i = 0; i < 2; i++) {
      this.legs(kind, s, pose, root, i, joints, pivotStep, ramp, detail);
      if (flyer) animateWing(m, pose, body, i, e.still, !!options.inspect, beat, wind, strike, kick, side);

      this.arm(m, s, pose, body, i);
    }
    animateEquipment(m, root, body, joints, pose, t, wind, strike, brace);
    return { root, joints, ramp };
  }
}
const enemyRig = new EnemyRig();

function drawStatus(stage: Stage, mob: Enemy, root: M, t: number) {
  const { kind: k, boss: b } = mob;
  if (mob.elite) {
    const color = elements[mob.element] ?? sun;
    stage.draw(
      'elite-crown',
      (s) => {
        for (let i = 0; i < 5; i++)
          s.group(T(0, 0, 0, (TAU * i) / 5), () =>
            s.crystal([0, 0, 0.212], 0.052, 0.228, 0xffffff, Mat.Light, 4),
          );
      },
      multiply(root, T(0, 2.073 + 0.032 * sin(t * 4), 0, t)),
      color,
    );
  }
  if (mob.shield && k !== EnemyId.Shieldbearer && b !== cinder) {
    stage.draw(
      'foe-barrier',
      (s) => s.oval([0, 1, 0], [0.857, 1.157, 0.882], 0xffffff, Mat.Crystal, 12, 8, false),
      root,
      k === EnemyId.MirrorWisp ? lilac : sun,
      0.187 + 0.052 * sin(t * 6),
      'translucent',
    );
  }
  if (mob.frozen) {
    stage.draw(
      'foe-ice',
      (s) => {
        for (let j = 0; j < 5; j++)
          s.group(T(0, 0, 0, (TAU * j) / 5, 0.274), () =>
            s.crystal([0, 0.398, 0.401], 0.147, 0.937 + (j % 3) * 0.214, frost),
          );
      },
      root,
      0xffffff,
      0.82,
      'translucent',
    );
  }
}

/** Assemble the same rig for the field, boss entrance and codex turntable. */
function enemyLook(k: number, b: number, style: number, hidden: boolean, gilded = false, rough = false) {
  const name = b >= 0 ? 'boss' + b : k === EnemyId.Mimic && hidden ? 'cache' : k;
  const key = 'foe/' + name + (style ? '/' + style : '') + (gilded ? '/gold' : '');
  const body = (s: Sculpt) => {
    const draw = () => enemyBody(s, k, b, hidden, style);
    if (!gilded) {
      draw();
      return;
    }
    s.cast(0xffbe4c, Mat.Brass, 0xffffa7, draw);
    // The diadem follows the existing head joint, including hits and falls.
    s.bind(Head, () => {
      s.ring([0, 2.025, 0], 0.238, 0.033, 0xffdb72, Mat.Brass, 12);
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6;
        s.crystal([0.22 * sin(a), 2.074, 0.22 * cos(a)], 0.054, i % 2 ? 0.18 : 0.125, 0xffec94, Mat.Light, 4);
      }
    });
  };
  return rough ? { key: key + '/rough', body: roughen(body) } : { key, body };
}
/** Choose between the full model, its usual distant mesh and a rough figure. Bosses never turn rough. */
function fidelity(
  { inspect, focus, crowd }: EnemyOptions,
  boss: number,
  distance: number,
  height: number,
  { low }: Environment,
) {
  if (inspect) return { detail: 1, rough: false };
  if (boss >= 0) return { detail: Number(distance < 42), rough: false };
  const near = distance < (low ? 7.5 : 15);
  if (focus || !crowd) return { detail: Number(near), rough: false };
  if (near && distance < crowd.closeUp) return { detail: 1, rough: false };
  return { detail: 0, rough: crowd.rough(distance, height) && canSimplify() };
}
/** The backdrop shares the opaque material and skips the shadow map. */
const bodyLayer = ({ crowd }: EnemyOptions, mob: Enemy) =>
  crowd && !crowd.shadow(mob) ? 'backdrop' : 'opaque';
export function drawEnemy(
  stage: Stage,
  mob: Enemy,
  e: Environment,
  camera: Director,
  options: EnemyOptions = {},
) {
  const b = mob.boss,
    k = mob.kind;
  const template = b >= 0 ? maps[b] : enemyById[k];
  const scale = options.scale ?? 1;
  const varied = !options.inspect && k >= 0 && k !== EnemyId.TrainingDummy;
  const pattern = varied ? Math.imul(mob.id + 17, 0x65b82931) >>> 0 : 0;
  const h = (template?.height ?? 1.8) * 0.5 * scale * (varied ? 0.975 + (pattern & 7) * 0.006 : 1);
  const r =
    (template?.radius ?? 0.52) *
    (k === EnemyId.Wyvern ? 1.36 : b === roc ? 1.39 : 1.62) *
    scale *
    (varied ? 0.952 + ((pattern >>> 4) & 7) * 0.013 : 1);
  const p = point(mob);
  const distance = hypot(camera.eye[0] - p[0], camera.eye[1] - p[1] - h, camera.eye[2] - p[2]);
  const { detail, rough } = fidelity(options, b, distance, h * 2, e);
  const hidden = !!mob.hidden && !options.inspect;
  const t = e.time + mob.id * 0.437;
  const reaction = !options.inspect && !hidden ? reactionFor(camera, mob) : undefined;
  const pose =
    hidden && k === EnemyId.Burrower
      ? undefined
      : enemyRig.animate(mob, e, camera, options, r, h, detail, reaction);
  if (!options.inspect) {
    // Contact patches remain beneath flyers and follow elevated routes.
    const level = mob.flying
      ? groundAt(nearby(camera.layout, mob.x, mob.z), mob.x, mob.z, mob.y + 0.12)
      : pose?.ramp
        ? roadHeight(pose.ramp, mob.x, mob.z)
        : mob.y;
    const foot: V = [mob.x, level + 0.038, mob.z];
    roadContact(stage, pose?.ramp, foot, r * 0.73, mob.flying ? 0.29 : 0.62, r * 0.569);
    if (!pose) {
      for (let i = 0; i < 2; i++) {
        const v = (t * 1.23 + i * 0.5) % 1;
        stage.draw(
          'tunnel',
          (s) => s.ring(O, 1, 0.099, 0xffd69a, Mat.Mark, 17),
          T(foot[0], foot[1] + 0.034, foot[2], 0, 0, 0, r * (0.39 + v * 0.78)),
          0xffaa61,
          0.59 * (1 - v),
          'translucent',
        );
      }
    }
  }
  if (!pose) return;
  const { root, joints, ramp } = pose;
  if ((k === EnemyId.Golem || b === molten || b === mill) && detail)
    shadowFeet(stage, camera, joints, EnemyId.Brute, r, mob.yaw, mob.y, !!options.inspect, false, ramp);
  if ((k === EnemyId.Assassin || ashClan(k) || armored(k, b) || onFourLegs(k, b)) && detail)
    shadowFeet(stage, camera, joints, k, r, mob.yaw, mob.y, !!options.inspect, onFourLegs(k, b), ramp);
  if (options.inspect && !mob.flying)
    contact(stage, [mob.x, mob.y + 0.019, mob.z], r * 0.72, 0.57, r * 0.511, mob.yaw);
  const style = detail && (k === EnemyId.Grunt || k === EnemyId.Brute) ? (pattern >>> 17) % 3 : 0;
  const { key, body } = enemyLook(k, b, style, hidden, options.gilded, rough);
  const fx = !options.inspect;
  const lit = fx && (mob.hit > 0 || (reaction?.flash ?? 0) > 0);
  const faded = hidden && k !== EnemyId.Mimic;
  const tintColor = mob.frozen
    ? 0x79cbff
    : mob.elite
      ? 0xffd7a1
      : [0xffffff, 0xedeaff, 0xffefe3, 0xeafffb][pattern >>> 30];
  const contactTint = reaction?.guard ? 0x96edff : 0xffc399;
  // The opaque shader reads values above one as flash intensity. Every
  // simultaneous hit can share the original mesh and its pose stream.
  const flash =
    lit && detail && !e.still ? (reaction?.flash ?? 0.294 * clamp(mob.hit / 5)) * (e.flash ?? 1) : 0;
  stage.draw(
    key,
    body,
    root,
    lit && !mob.frozen ? contactTint : tintColor,
    faded ? 0.15 + 0.055 * sin(t * 13) : 1 + flash,
    faded ? 'translucent' : bodyLayer(options, mob),
    joints,
    detail,
  );
  if (!fx || hidden) return;
  rememberPose(camera, mob, root, joints, key, body, tintColor, detail, h, r);
  drawStatus(stage, mob, root, t);
  if (mob.tell > 0) {
    const heat = 1 - clamp(mob.tell / (b >= 0 ? 59 : 27));
    const center = at(joints[Torso] ?? root, [0, 1.187, 0.28]);
    halo(stage, camera, center, h * (0.58 + 0.527 * heat), flare, 0.241 + 0.158 * heat);
    if ((detail || b >= 0) && !e.low)
      for (let i = 0; i < 3; i++) {
        const a = (TAU * i) / 3 + t * 4;
        mote(
          stage,
          at(root, [sin(a) * 0.658, 1 + 0.315 * sin(t + 2 * i), cos(a) * 0.673]),
          0.072 * r,
          sun,
          0.846,
          1.9,
          -a,
          0.096,
        );
      }
  }
  if (b >= 0 && mob.phase === 3 && !e.low) {
    const core = at(root, [0, 1.19, 0.376]);
    halo(stage, camera, core, 0.672 * h, flare, 0.296 + 0.083 * sin(t * 5));
    for (let j = 0; j < 5; j++) {
      const a = (TAU * j) / 5 + t * 0.91;
      mote(stage, at(root, [sin(a) * 0.732, (t + j * 0.474) % 2.1, cos(a) * 0.732]), r * 0.034, sun, 0.69, 2);
    }
  }
}
function staff(s: Sculpt, p: V, c: number, style: 'fern' | 'moon' | 'sickle' | 'glass') {
  s.group(T(...p, 0, -0.082, -0.16), () => {
    const root = style === 'fern',
      ice = style === 'glass',
      death = style === 'sickle';
    const trim = ice ? edge : death ? bone : brass;
    sweep(
      s,
      [
        [0.019, -0.769, 0.023, 0.011],
        [0, -0.644, 0, 0.043],
        [root ? 0.062 : 0, -0.393, 0, 0.032],
        [0, 0, 0, 0.036],
        [root ? -0.041 : 0, 0.321, 0.017, 0.041],
        [0, 0.58, 0, 0.039],
        [0, 0.742, 0, 0.055],
      ],
      root ? bark : iron,
      root ? Mat.Wood : Mat.Metal,
      9,
      root ? wood : steel,
    );
    s.cylinder([0, 0.649, 0], 0.068, 0.102, trim, Mat.Brass, 10, 0.083, true);
    if (s.detail) {
      for (const y of [-0.658, -0.599, 0.113, 0.211, 0.544, 0.597])
        s.cylinder([root ? -0.024 * sin(y * 5) : 0, y, 0.009], 0.051, 0.027, trim, Mat.Brass, 8, 0.051, true);
      if (root || death)
        for (const d of sides) {
          sweep(
            s,
            [
              [0, 0.437, 0.018, 0.014],
              [d * 0.039, 0.566, 0.049, 0.021],
              [d * 0.121, 0.672, 0.043, 0.017],
              [d * 0.113, 0.772, 0.028, 0],
            ],
            wood,
            Mat.Wood,
            6,
            trim,
          );
          fang(
            s,
            [d * 0.064, 0.609, 0.017],
            [d * 0.124, 0.706, 0.021],
            [d * 0.222, 0.761, 0.016],
            0.023,
            trim,
          );
        }
    }
    if (style === 'sickle') {
      s.lathe(
        O,
        [
          [0.659, 0.057, 0.032],
          [0.796, 0.154, 0.038, -0.052],
          [0.947, 0.168, 0.044, 0.069],
          [0.999, 0.088, 0.03, 0.264],
        ],
        steel,
        Mat.Metal,
        6,
      );
      s.rod([0.241, 0.959, 0], [0.408, 0.73, 0], 0.088, cream, Mat.Metal, 0, 5);
      s.rod([0, 0.832, 0.066], [0.225, 0.94, 0.06], 0.025, c, Mat.Light, 0.014);
    } else if (style === 'fern') {
      for (const d of sides) {
        arcTube(
          s,
          [
            [0, 0.61, 0],
            [d * 0.202, 0.879, 0],
            [d * 0.142, 1.111, 0],
          ],
          0.073,
          wood,
          Mat.Wood,
        );
        s.rod([d * 0.153, 0.852, 0], [d * 0.316, 0.945, -0.034], 0.083, sage, Mat.Leaf, 0, 4);
      }
    } else if (style === 'glass') {
      for (const d of sides) s.crystal([d * 0.123, 0.858, 0], 0.061, 0.406, c, Mat.Crystal);
    } else {
      s.group(T(0, 0.945, 0, 0, PI / 2), () => s.hoop(O, 0.197, 0.028, brass, Mat.Brass, 14, 4));
    }
    s.crystal([0, 0.922, 0], 0.094, 0.31, c, Mat.Light);
  });
}
function powderCharge(s: Sculpt) {
  s.rod([0, -0.153, 0], [0, 0.242, 0], 0.042, wood, Mat.Wood, 0.039, 7);
  s.oval([0, 0.259, 0], [0.153, 0.177, 0.153], black, Mat.Metal, 11, 7, true, steel);
  s.cylinder([0, 0.431, 0], 0.051, 0.053, bronze, Mat.Brass, 7);
  sweep(
    s,
    [
      [0, 0.432, 0, 0.019],
      [0.024, 0.51, 0, 0.015],
      [0.088, 0.528, 0, 0.013],
    ],
    ochre,
    Mat.Cloth,
    6,
    black,
  );
  s.crystal([0.088, 0.534, 0], 0.034, 0.089, sun, Mat.Light, 4);
  if (!s.detail) return;
  for (const d of sides) {
    belt(s, [0, 0.259 + d * 0.059, 0], 0.148, 0.148, 0.033, bronze, Mat.Brass);
    stud(s, [d * 0.091, 0.201, 0.119], 0.011);
  }
  s.cylinder([0, -0.163, 0], 0.047, 0.064, iron, Mat.Metal, 8);
  for (let i = 0; i < 4; i++) {
    const a = 1.898 * i;
    s.rod(
      [0.088 + 0.034 * sin(a), 0.545 + 0.029 * cos(a), 0.033],
      [0.088 + 0.089 * sin(a), 0.547 + 0.079 * cos(a), 0.039],
      0.011,
      flare,
      Mat.Light,
      0,
      4,
    );
  }
}
function flasks(s: Sculpt) {
  for (let i = 0; i < 3; i++) {
    s.group(T(-0.057 + i * 0.075, 1.067 + i * 0.067, 0.223 + i * 0.049, 0, 0.39, -0.68), () => {
      s.cylinder(O, 0.043, 0.184, 0x922b1e, Mat.Metal, 8, 0.041, true);
      for (const d of sides) s.cylinder([0, d * 0.079, 0], 0.044, 0.042, bronze, Mat.Brass, 8);
      s.cylinder([0, 0.107, 0], 0.021, 0.039, iron, Mat.Metal, 6);
      s.cylinder([0, -0.028, 0], 0.045, 0.054, leather, Mat.Cloth, 8);
    });
  }
}
/** A missing tooth and the hot crack through the jaw identify the saboteur.
 * The wrench stays raised next to its target while the disable tether winds up. */
function brokenSpanner(s: Sculpt) {
  s.rod([0, -0.208, 0], [0, 0.462, 0], 0.037, iron, Mat.Metal, 0.057, 8, true);
  if (s.detail) {
    for (const y of [-0.172, 0.139, 0.394]) s.cylinder([0, y, 0], 0.063, 0.059, bronze, Mat.Brass, 8);
    s.cylinder([0, 0.273, 0], 0.052, 0.169, leather, Mat.Cloth, 9);
  }
  s.group(T(0, 0.544, 0, 0, -0.5 * PI, 0), () => {
    const n = s.detail ? 15 : 9;
    const edgeAt = (i: number, r: number, h: number): V => {
      const a = 0.483 + ((TAU - 1.11) * i) / n;
      return [r * sin(a), h, r * cos(a)];
    };
    for (let i = 0; i < n; i++) {
      for (const d of sides) {
        const h = d * 0.042;
        s.quad(
          edgeAt(i, 0.159, h),
          edgeAt(i + 1, 0.159, h),
          edgeAt(i + 1, 0.093, h),
          edgeAt(i, 0.093, h),
          steel,
          Mat.Metal,
        );
      }
      for (const r of [0.159, 0.093]) {
        s.quad(
          edgeAt(i, r, -0.042),
          edgeAt(i + 1, r, -0.042),
          edgeAt(i + 1, r, 0.042),
          edgeAt(i, r, 0.042),
          iron,
          Mat.Metal,
        );
      }
    }
    for (const i of [0, n]) {
      s.quad(
        edgeAt(i, 0.159, -0.042),
        edgeAt(i, 0.093, -0.042),
        edgeAt(i, 0.093, 0.042),
        edgeAt(i, 0.159, 0.042),
        edge,
        Mat.Metal,
      );
    }
    for (let j = 1; j < 8; j++) {
      s.group(T(0, 0, 0, (j * TAU) / 8), () =>
        s.box([0, 0, 0.173], [0.069, 0.082, 0.063], bronze, Mat.Brass),
      );
    }
    s.line(
      [
        [-0.091, -0.044, -0.118],
        [0.026, -0.044, 0.016],
        [-0.021, -0.044, 0.013],
        [0.11, -0.044, 0.117],
      ],
      0.015,
      flare,
      Mat.Light,
      5,
    );
  });
}
function drummer(s: Sculpt) {
  s.bind(Torso, () => {
    s.group(T(0, 0.781, 0.321, 0, 0.46), () => {
      s.cylinder(O, 0.325, 0.396, 0x563750, Mat.Wood, 12, 0.354);
      for (const d of sides) s.cylinder([0, d * 0.198, 0], 0.369, 0.064, brass, Mat.Brass, 12);
      s.cylinder([0, 0.227, 0], 0.324, 0.02, cream, Mat.Cloth, 14);
      s.ring([0, 0.242, 0], 0.216, 0.026, lilac, Mat.Light);
      if (s.detail)
        for (let i = 0; i < 12; i++) {
          const a = (i * TAU) / 12,
            b = a + TAU / 12;
          s.rod(
            [0.37 * sin(a), 0.171, 0.37 * cos(a)],
            [0.347 * sin(b), -0.174, 0.347 * cos(b)],
            0.016,
            edge,
            Mat.Brass,
          );
        }
    });
  });
  both(s, Palm, (d) => {
    s.rod([d * 0.56, 0.721, 0.184], [d * 0.188, 1.224, 0.563], 0.026, wood, Mat.Wood);
    s.oval([d * 0.188, 1.224, 0.563], [0.056, 0.067, 0.054], lilac, Mat.Light, 6, 4);
  });
}
/** The Saboteur's insulated spanner and coil sit above opposite shoulders.
 * Both remain on the torso so the broken hand tool can swing independently. */
function toolRack(s: Sculpt) {
  const coil = 0x55e6ef;
  s.box([0, 1.179, -0.286], [0.573, 0.515, 0.267], leather, Mat.Cloth, 0.049);
  for (const d of sides) {
    s.rod([d * 0.098, 0.976, -0.326], [d * 0.398, 1.561, -0.353], 0.067, iron, Mat.Metal, 0.092, 7);
    s.cylinder([d * 0.187, 1.319, -0.4], 0.13, 0.613, 0x2a6478, Mat.Metal, 8, 0.127, true);
    if (s.detail) {
      for (const y of [1.046, 1.553]) s.cylinder([d * 0.187, y, -0.4], 0.143, 0.059, bronze, Mat.Brass, 8);
      s.cylinder([d * 0.187, 1.602, -0.4], 0.085, 0.126, steel, Mat.Metal, 8, 0.052);
      s.cylinder([d * 0.187, 1.432, -0.4], 0.135, 0.029, coil, Mat.Light, 8);
      sweep(
        s,
        [
          [d * 0.187, 1.655, -0.4, 0.032],
          [d * 0.259, 1.736, -0.374, 0.029],
          [d * 0.397, 1.58, -0.364, 0.023],
        ],
        iron,
        Mat.Metal,
        6,
        bronze,
      );
      s.box([d * 0.21, 0.919, 0.11], [0.134, 0.143, 0.095], leather, Mat.Wood, 0.019);
      stud(s, [d * 0.21, 0.943, 0.163], 0.021, bronze);
    }
  }
  // An open fork on the left and a luminous coil on the right read at lane distance.
  s.group(T(-0.381, 1.524, -0.351, 0, 0.078, 0.494), () => {
    s.cylinder([0, 0.113, 0], 0.06, 0.331, bronze, Mat.Brass, 7);
    s.box([0, 0.285, 0], [0.243, 0.115, 0.125], iron, Mat.Metal, 0.026);
    for (const d of sides)
      s.rod([d * 0.083, 0.29, 0], [d * 0.103, 0.461, 0], 0.066, steel, Mat.Metal, 0.041, 5, true);
    if (s.detail) s.crystal([0, 0.296, 0], 0.087, 0.132, coil, Mat.Light, 4);
  });
  s.group(T(0.362, 1.493, -0.345, 0, 0.078, -0.367), () => {
    s.cylinder([0, 0.183, 0], 0.066, 0.449, coil, Mat.Light, 8);
    for (const y of s.detail ? [0.086, 0.204, 0.32] : [0.12, 0.32])
      s.cylinder([0, y, 0], 0.117, 0.058, bronze, Mat.Brass, 8, 0.094);
    if (s.detail) s.crystal([0, 0.424, 0], 0.071, 0.176, steel, Mat.Metal, 5);
  });
  if (!s.detail) return;
  flasks(s);
  s.group(T(0, 1.205, -0.531, PI, PI / 2), () => {
    cog(s, O, 0.154, bronze, 8, 0.061);
    s.cylinder([0, 0.042, 0], 0.049, 0.027, coil, Mat.Light, 7);
  });
}

/** Raise the powder pack and lead its fuse clear of the ears. Bright side
 * charges stay visible from the front when the throwing arm is lowered. */
function fusePack(s: Sculpt) {
  s.oval([0, 1.316, -0.516], [0.478, 0.482, 0.369], black, Mat.Metal, 14, 9, true, steel);
  s.cylinder([0, 1.768, -0.516], 0.136, 0.151, brass, Mat.Brass, 8, 0.104);
  sweep(
    s,
    [
      [0, 1.831, -0.516, 0.039],
      [0.119, 1.993, -0.484, 0.034],
      [0.344, 2.084, -0.361, 0.029],
      [0.492, 2.042, -0.302, 0.022],
    ],
    ochre,
    Mat.Cloth,
    8,
    black,
  );
  s.crystal([0.497, 2.032, -0.288], 0.071, 0.167, sun, Mat.Light, 5);
  for (const d of sides) {
    s.group(T(d * 0.381, 1.448, -0.418, 0, 0.167, -d * 0.423), () => {
      s.cylinder(O, 0.143, 0.614, red, Mat.Paint, 8, 0.137);
      for (const y of s.detail ? [-0.191, 0.223] : [0.223])
        s.cylinder([0, y, 0], 0.151, 0.072, bronze, Mat.Brass, 8);
      s.cylinder([0, 0.311, 0], 0.112, 0.066, flare, Mat.Light, 8, 0.093);
      if (s.detail) {
        s.cylinder([0, 0.363, 0], 0.077, 0.052, coal, Mat.Metal, 7);
        s.cylinder([0, -0.029, 0], 0.152, 0.114, leather, Mat.Cloth, 8);
      }
    });
    if (!s.detail) continue;
    belt(s, [0, 1.316 + d * 0.134, -0.516], 0.469, 0.363, 0.059, bronze, Mat.Brass);
    s.rod(
      [0.491 + d * 0.031, 2.055, -0.282],
      [0.491 + d * 0.104, 2.133, -0.278],
      0.023,
      flare,
      Mat.Light,
      0,
      5,
    );
    sweep(
      s,
      [
        [d * 0.236, 1.518, -0.484, 0.063],
        [d * 0.178, 1.448, -0.061, 0.059],
        [d * 0.203, 1.327, 0.228, 0.061],
        [d * 0.121, 1.166, 0.27, 0.056],
        [d * 0.162, 0.986, 0.132, 0.053],
        [d * 0.258, 0.958, -0.335, 0.053],
      ],
      leather,
      Mat.Cloth,
      8,
      wood,
    );
  }
  s.group(T(0, 1.194, 0.241, 0, 0, PI / 4), () => s.box(O, [0.192, 0.192, 0.123], iron, Mat.Metal, 0.013));
  crest(s, [0, 1.194, 0.307], 0.122, flare, bronze);
  if (s.detail) s.group(T(0, 1.316, -0.889, PI), () => crest(s, O, 0.186, flare));
}

function infantry(s: Sculpt, id: number, style: number) {
  if (armored(id, -1))
    return knight(
      s,
      id === EnemyId.Shieldbearer ? 'guard' : id === EnemyId.FrostHerald ? 'frost' : 'standard',
    );
  if (ashClan(id)) raider(s, id, style);
  switch (id) {
    case EnemyId.Assassin:
      return occult(s, 'shade');
    case EnemyId.Shaman:
    case EnemyId.Necromancer:
    case EnemyId.RiftMage:
      occult(s, id === EnemyId.Shaman ? 'shaman' : id === EnemyId.Necromancer ? 'necromancer' : 'rift');
      s.bind(Palm + 1, () =>
        staff(
          s,
          [0.457, 0.806, 0.289],
          id === EnemyId.Shaman ? jade : lilac,
          id === EnemyId.Shaman ? 'fern' : id === EnemyId.Necromancer ? 'sickle' : 'moon',
        ),
      );
      break;
    case EnemyId.Saboteur:
      s.bind(Torso, () => toolRack(s));
      s.bind(Palm + 1, () => s.group(T(...limb(id, 1).hand, 0, 0.041, -0.35), () => brokenSpanner(s)));
      break;
    case EnemyId.Sapper:
      s.bind(Torso, () => fusePack(s));
      s.bind(Palm + 1, () => s.group(T(...limb(id, 1).hand, 0, 0.051, -0.411), () => powderCharge(s)));
      break;
    case EnemyId.StormDrummer:
      drummer(s);
      break;
  }
}
function mimic(s: Sculpt, hidden: boolean) {
  const base = hidden ? 0.024 : 0.357;
  const wood = 0x9b4432;
  s.bind(Torso, () => {
    s.box([0, base + 0.344, 0], [1.284, 0.681, 0.935], wood, Mat.Wood, 0.071);
    for (const y of [base + 0.049, base + 0.655])
      s.box([0, y, 0], [1.31, 0.11, 0.963], brass, Mat.Brass, 0.031);
    for (const d of sides) s.box([d * 0.485, base + 0.34, 0], [0.128, 0.655, 0.96], brass, Mat.Brass, 0.023);
    if (s.detail) marquetry(s, base, hidden ? 0x5ff6ed : flare);
    if (hidden) s.box([0, base + 0.573, 0.488], [0.33, 0.293, 0.074], brass, Mat.Brass, 0.021);
    crest(s, [0, base + (hidden ? 0.572 : 0.301), 0.54], 0.182, hidden ? 0x5ff6ed : flare);
    if (!hidden) s.box([0, base + 0.708, 0], [1.14, 0.058, 0.758], deep, Mat.Paint);
  });
  if (!hidden) falseChest(s, base);
  if (s.detail)
    s.bind(Torso, () => {
      for (const d of sides)
        for (let studIndex = 0; studIndex < 4; studIndex++) {
          const y = base + 0.094 + 0.159 * studIndex;
          stud(s, [d * 0.483, y, 0.487], 0.031, brass);
          if (studIndex > 0) s.rod([-0.559, y, 0.469], [0.559, y, 0.469], 0.009, coal, Mat.Wood, 0.008, 5);
        }
    });
  s.bind(Head, () => {
    s.group(T(0, base + 0.675, -0.421, 0, hidden ? 0 : -0.612), () => {
      s.lathe(
        [0, 0, 0.423],
        [
          [0, 0.682, 0.498],
          [0.198, 0.667, 0.469],
          [0.368, 0.618, 0.381],
          [0.469, 0.568, 0.146],
        ],
        wood,
        Mat.Wood,
        8,
      );
      s.box([0, 0.035, 0.426], [1.326, 0.115, 0.981], brass, Mat.Brass, 0.021);
      for (const d of sides) {
        s.line(
          [
            [d * 0.481, 0.051, -0.041],
            [d * 0.481, 0.3, 0.035],
            [d * 0.481, 0.438, 0.23],
            [d * 0.481, 0.456, 0.555],
            [d * 0.481, 0.335, 0.768],
            [d * 0.481, 0.055, 0.902],
          ],
          0.062,
          brass,
          Mat.Brass,
          5,
        );
        if (!hidden) {
          fieryEye(s, [d * 0.226, 0.197, 0.844], 0.118, 0.046, d, flare, 0.212, 0.256);
          sweep(
            s,
            [
              [d * 0.046, 0.237, 0.891, 0.029],
              [d * 0.231, 0.287, 0.828, 0.046],
              [d * 0.451, 0.319, 0.674, 0],
            ],
            wood,
            Mat.Wood,
            8,
            brass,
          );
          for (let tooth = 0; tooth < 4; tooth++) {
            const x = d * (0.061 + 0.139 * tooth);
            fang(
              s,
              [x, 0.032, 0.799],
              [x, -0.124, 0.835],
              [x * 0.944, -0.249 + 0.033 * sin(tooth * 2), 0.79],
              0.063,
              bone,
              wood,
            );
          }
        }
      }
    });
  });
}
function wisp(s: Sculpt) {
  wispHeart(s);
  s.bind(Orbit, () => {
    for (let i = 0; i < 6; i++)
      s.group(T(0, 1, 0, (TAU * i) / 6), () => {
        s.crystal([0, 0, 0.618], 0.096, i % 2 ? 0.674 : 0.453, i % 2 ? frost : lilac, Mat.Crystal, 4);
        if (s.detail) s.crystal([0, 0, 0.707], 0.042, 0.289, cream, Mat.Light);
      });
  });
  s.bind(Wheel, () => {
    s.group(T(0, 1, 0, 0, 0.263), () => {
      s.hoop(O, 0.784, 0.033, brass, Mat.Brass, 18, 4);
      if (s.detail) s.hoop(O, 0.869, 0.014, lilac, Mat.Light, 16, 3);
    });
  });
}
function strawHat(s: Sculpt) {
  belt(s, [0, 1.918, 0], 0.201, 0.202, 0.066, red, Mat.Cloth);
  s.hoop([0, 1.855, 0], 0.344, 0.016, ochre, Mat.Cloth, 22, 6);
  for (let i = 0; i < 13; i++) {
    const a = TAU * (i / 13);
    const x = sin(a),
      z = cos(a);
    const t = 0.243 + 0.066 * cos(i * 2.7);
    sweep(
      s,
      [
        [0.18 * x, 1.839, 0.18 * z, 0.018],
        [0.229 * x, 1.76, 0.229 * z, 0.03],
        [t * x, 1.714 + 0.061 * z, t * z, 0.017],
        [(t + 0.026) * x, 1.646 + 0.138 * z, (t + 0.026) * z, 0],
      ],
      wood,
      Mat.Hair,
      5,
      ochre,
    );
  }
  for (const d of sides) {
    for (let i = 0; i < 5; i++) {
      const x = d * (0.024 + 0.029 * i);
      const y = 1.545 + 0.021 * i;
      const z = 0.208 - 0.004 * i;
      s.rod(
        [x - 0.006 * d, y + 0.012, z],
        [x + 0.009 * d, y - 0.013, z + 0.009],
        0.005,
        coal,
        Mat.Cloth,
        0.005,
        5,
      );
    }
  }
  crest(s, [0.109, 1.922, 0.177], 0.051, sun);
}
function dummy(s: Sculpt) {
  s.cylinder([0, 0.065, 0], 0.431, 0.128, iron, Mat.Metal);
  s.cylinder([0, 0.75, 0], 0.114, 1.48, wood, Mat.Wood);
  s.bind(Torso, () => {
    s.rod([-0.594, 1.258, 0], [0.594, 1.258, 0], 0.08, wood, Mat.Wood);
    for (const k of sides) s.oval([k * 0.53, 1.262, 0], [0.16, 0.194, 0.151], 0xa26639, Mat.Cloth);
    s.group(T(0, 0.973, 0.13, 0, PI / 2), () => {
      s.cylinder(O, 0.44, 0.102, wood, Mat.Wood, 18);
      for (let i = 0; i < 5; i++)
        s.cylinder([0, 0.06 + i * 0.016, 0], 0.412 - i * 0.084, 0.024, i % 2 ? cream : red, Mat.Cloth, 22);
    });
  });
  s.bind(Head, () => {
    if (s.detail) strawHat(s);
    s.oval([0, 1.674, 0], [0.257, 0.276, 0.231], 0xc88d54, Mat.Cloth, 14, 9, true, 0xe6b074);
    s.cylinder([0, 1.859, 0], 0.351, 0.061, wood, Mat.Wood, 12);
    s.cylinder([0, 1.935, 0], 0.207, 0.13, 0x985e3b, Mat.Wood, 10, 0.136);
    for (const d of sides)
      for (const k of sides)
        s.rod(
          [d * 0.094 - 0.037, 1.691 + k * 0.042, 0.221],
          [d * 0.094 + 0.037, 1.691 - k * 0.042, 0.221],
          0.015,
          coal,
        );
    s.line(
      [
        [-0.109, 1.612, 0.211],
        [0, 1.543, 0.212],
        [0.109, 1.612, 0.211],
      ],
      0.016,
      red,
    );
  });
}
function prisoner(s: Sculpt, p: V, yaw: number, side: number) {
  s.group(T(...p, yaw), () => {
    s.cylinder(O, 0.205, 0.211, iron, Mat.Metal, 9);
    for (const d of sides) s.cylinder([0, d * 0.089, 0], 0.218, 0.044, brass, Mat.Brass, 9);
    const count = s.detail ? 7 : 4;
    for (let j = 0; j < count; j++) {
      const t = (j + 0.5) / count;
      const tangent = side * 0.151 * PI * cos(t * PI);
      s.group(
        T(
          side * (0.141 + 0.151 * sin(t * PI)),
          -0.465 * t,
          0.143 + 0.257 * t,
          Math.atan2(tangent, 0.257),
          Math.atan2(0.465, hypot(tangent, 0.257)),
          (j * PI) / 2 + 0.31,
          0.663,
          1,
          s.detail ? 1.006 : 1.591,
        ),
        () => {
          s.hoop(O, 0.066, 0.018, j % 2 ? steel : brass, Mat.Metal, s.detail ? 10 : 7, 4);
        },
      );
    }
    s.oval([side * 0.161, -0.447, 0.393], [0.18, 0.18, 0.18], coal, Mat.Metal, 8, 6, false);
    s.crystal([side * 0.161, -0.447, 0.534], 0.064, 0.152, flare, Mat.Light);
    for (let j = 0; j < 5; j++) {
      const a = (TAU * j) / 5;
      tooth(
        s,
        [side * 0.161 + sin(a) * 0.114, -0.447 + cos(a) * 0.114, 0.397],
        [side * 0.161 + sin(a) * 0.275, -0.447 + cos(a) * 0.275, 0.415],
        0.077,
        steel,
      );
    }
  });
}
function warlord(s: Sculpt, chain: boolean) {
  knight(s, chain ? 'king' : 'marshal');
  const glow = 0xea80ff;
  if (chain) {
    both(s, Palm, (d) => prisoner(s, [d * 0.472, 0.812, 0.308], d * 0.108, d));
    s.bind(Guard, () => {
      s.group(T(0, 1.105, 0.298, 0, PI / 2), () => s.hoop(O, 0.166, 0.035, brass, Mat.Brass, 12, 4));
      s.box([0, 1.048, 0.348], [0.291, 0.239, 0.133], iron, Mat.Metal, 0.029);
      crest(s, [0, 1.047, 0.424], 0.105, glow);
    });
    s.bind(Torso, () => {
      for (const d of sides)
        for (let link = 0; link < 6; link++) {
          s.group(
            T(
              (0.135 + link * 0.084) * d,
              1.028 + link * 0.058,
              0.259 - link * 0.026,
              0,
              PI / 2 + (link % 2) * 1.31,
              -0.749 * d,
            ),
            () => {
              s.hoop(O, 0.069, 0.015, steel, Mat.Metal, 8, 4);
            },
          );
        }
    });
  }
}
function waterWheel(s: Sculpt) {
  s.bind(Wheel, () => {
    s.group(T(0, 1.18, -0.226, 0, PI / 2), () => {
      for (const z of [-0.093, 0.093]) {
        s.hoop([0, z, 0], 0.664, 0.057, wood, Mat.Wood, 20, 5);
        s.hoop([0, z, 0], 0.714, 0.024, brass, Mat.Brass, 20, 4);
      }
      for (let i = 0; i < 12; i++) {
        s.group(T(0, 0, 0, (i * TAU) / 12), () => {
          s.box([0, 0, 0.719], [0.127, 0.268, 0.181], rust, Mat.Wood, 0.021);
          s.box([0, 0, 0.81], [0.14, 0.287, 0.024], brass, Mat.Brass);
          if (i % 2 === 0) s.rod([0, 0, 0.126], [0, 0, 0.675], 0.054, wood, Mat.Wood);
        });
      }
      cog(s, O, 0.324, brass, 10, 0.239);
    });
  });
  millEngine(s);
  s.bind(Guard, () =>
    s.group(T(0, 1.019, 0.357, 0, PI / 2), () => {
      cog(s, O, 0.249, brass, 9, 0.071);
      s.cylinder([0, 0.052, 0], 0.083, 0.028, frost, Mat.Light, 9);
    }),
  );
  both(s, Arm, (d) => {
    s.rod([d * 0.363, 1.315, 0], [d * 0.669, 1.12, -0.06], 0.183, iron, Mat.Metal, 0.108);
    s.rod([d * 0.669, 1.12, -0.06], [d * 0.615, 0.762, 0.31], 0.134, brass, Mat.Brass, 0.197);
    plate(s, [d * 0.477, 1.311, 0.038], 0.217, 0.264, rust);
    if (s.detail) {
      for (let i = 0; i < 4; i++) {
        const a = i * 0.594;
        stud(s, [d * (0.468 + 0.197 * cos(a)), 1.294, 0.051 + 0.211 * sin(a)], 0.023, brass);
      }
      for (let j = 0; j < 3; j++) {
        const h = 0.857 + 0.096 * j;
        s.group(T(d * 0.638, h, 0.254 - j * 0.086, 0, -0.737), () =>
          s.hoop(O, 0.177 - j * 0.014, 0.016, iron, Mat.Metal, 14, 5),
        );
      }
    }
    s.bind(Palm + (d > 0 ? 1 : 0), () =>
      s.group(T(d * 0.657, 0.716, 0.367, 0, PI / 2), () => {
        cog(s, O, 0.317, steel, 10, 0.289);
        s.cylinder([0, 0.177, 0], 0.143, 0.106, rust, Mat.Brass, 8);
        s.cylinder([0, 0.24, 0], 0.087, 0.049, flare, Mat.Light, 8);
        if (s.detail) {
          s.hoop([0, 0.161, 0], 0.19, 0.02, brass, Mat.Gilt, 16, 5);
          for (let j = 0; j < 10; j++) {
            const a = (j * TAU) / 10;
            stud(s, [0.231 * sin(a), 0.146, 0.231 * cos(a)], 0.02, cream);
          }
        }
      }),
    );
  });
}
function oracle(s: Sculpt, moon: boolean) {
  const trim = moon ? brass : 0xadd7f7;
  const glow = moon ? lilac : frost;
  occult(s, moon ? 'astronomer' : 'queen');
  s.bind(Head, () => {
    if (moon) {
      s.oval([0, 1.593, 0.067], [0.183, 0.232, 0.183], deep, Mat.Crystal, 12, 8);
      fieryEye(s, [0, 1.629, 0.249], 0.106, 0.054, 0, cream);
      for (let i = 0; i < 3; i++)
        s.group(T(0, 1.59, 0, 0, -0.05 + i * 0.395), () => {
          s.hoop(O, 0.227, 0.018, brass, Mat.Brass, 16, 5);
        });
      s.crystal([0, 1.863, 0.066], 0.063, 0.231, lilac, Mat.Light);
    }
  });
  s.bind(Guard, () => {
    s.group(T(0, 1.332, -0.19, 0, PI / 2), () => {
      s.hoop(O, 0.63, 0.03, trim, Mat.Brass, 28, 5);
      if (s.detail) s.hoop(O, 0.574, 0.012, glow, Mat.Light, 28, 4);
    });
  });
  s.bind(Wheel, () => {
    for (let i = 0; i < 12; i++) {
      const a = (TAU * i) / 12;
      s.group(T(sin(a) * 0.675, 1.332 + cos(a) * 0.675, -0.175, 0, 0, -a), () => {
        if (moon) {
          s.oval(O, [0.045, 0.045, 0.045], i % 3 ? cream : lilac, Mat.Light, 6, 4);
          if (i % 3 === 0) crest(s, [0, 0.111, 0], 0.086, lilac);
        } else s.crystal(O, 0.056, i % 2 ? 0.198 : 0.317, frost);
      });
    }
  });
  s.bind(Orbit, () => {
    if (moon) {
      for (let i = 0; i < 3; i++)
        s.group(T(0, 0.878, 0, (i * TAU) / 3, 0.192 + i * 0.293), () => {
          s.hoop(O, 0.614 + i * 0.052, 0.016, brass, Mat.Brass, 26, 4);
          s.oval([0.622 + i * 0.049, 0, 0], [0.061, 0.061, 0.061], i % 2 ? frost : lilac, Mat.Crystal, 8, 5);
        });
    }
  });
  s.bind(Palm + 1, () => staff(s, [0.455, 0.797, 0.288], glow, moon ? 'moon' : 'glass'));
}
function portalMaster(s: Sculpt) {
  gildedVeil(s);
  s.bind(Torso, () => {
    s.lathe(
      O,
      [
        [0.146, 0.074, 0.095],
        [0.598, 0.257, 0.197],
        [0.901, 0.246, 0.226],
        [1.194, 0.367, 0.247],
        [1.43, 0.123, 0.164],
      ],
      coal,
      Mat.Crystal,
      7,
      false,
      true,
      0x814bab,
    );
    for (const d of sides) {
      for (let i = 0; i < 4; i++) {
        s.group(T(d * (0.231 + i * 0.039), 0.689 - 0.081 * i, -0.041, 0, -0.164, d * 0.243), () => {
          s.lathe(
            O,
            [
              [-0.362, 0, 0],
              [0.016, 0.087, 0.146],
              [0.409, 0.049, 0.097],
            ],
            i % 2 ? iron : violet,
            Mat.Metal,
            4,
            false,
            true,
            brass,
          );
        });
      }
      s.rod([d * 0.113, 0.935, 0.229], [d * 0.421, 1.41, 0], 0.043, brass, Mat.Brass, 0.083);
      s.crystal([d * 0.369, 1.359, 0.013], 0.168, 0.49, 0x7142b9);
    }
  });
  s.bind(Head, () => {
    s.oval([0, 1.574, 0.042], [0.184, 0.244, 0.234], deep, Mat.Crystal, 10, 7);
    if (!s.detail) s.crystal([0, 1.613, 0.253], 0.067, 0.226, 0xf788ff, Mat.Light, 4);
    for (const d of sides) {
      s.group(T(d * 0.159, 1.63, 0.143, 0, -0.131, -d * 0.325), () => {
        s.lathe(
          O,
          [
            [-0.213, 0, 0],
            [0.079, 0.104, 0.123],
            [0.436, 0.018, 0.02],
          ],
          0x6841a4,
          Mat.Metal,
          5,
          false,
          true,
          edge,
        );
        s.crystal([0, 0.081, 0.099], 0.03, 0.315, lilac, Mat.Light, 4);
      });
    }
  });
  s.bind(Guard, () => crest(s, [0, 1.098, 0.298], 0.213, 0xff58a4));
  both(s, Arm, (d) => {
    plate(s, [d * 0.559, 1.271, 0.017], 0.163, 0.251, violet);
    s.rod([d * 0.563, 1.172, 0.026], [d * 0.638, 0.902, 0.186], 0.048, lilac, Mat.Light, 0.069);
    s.oval([d * 0.641, 0.824, 0.188], [0.128, 0.168, 0.135], iron, Mat.Metal, 8, 6, false);
    s.cylinder([d * 0.641, 0.923, 0.188], 0.146, 0.071, brass, Mat.Brass, 8);
    for (let j = 0; j < 4; j++)
      arcTube(
        s,
        [
          [d * (0.537 + j * 0.063), 0.743, 0.194],
          [d * (0.537 + j * 0.073), 0.589, 0.332],
          [d * (0.538 + j * 0.068), 0.681, 0.443],
        ],
        0.047,
        brass,
      );
    s.crystal([d * 0.641, 0.793, 0.456], 0.094, 0.263, d < 0 ? frost : lilac, Mat.Light);
  });
  s.bind(Orbit, () => {
    for (let i = 0; i < 4; i++) {
      const a = (TAU * i) / 4;
      s.group(T(0.698 * sin(a), 0.871, 0.652 * cos(a), a, -0.134), () => {
        s.crystal(O, 0.099, 0.399, i % 2 ? frost : 0xff68da, Mat.Crystal, 4);
      });
    }
  });
  s.bind(Wheel, () => {
    s.group(T(0, 1.18, -0.286, 0, PI / 2), () => {
      s.hoop(O, 0.794, 0.044, 0x9951ec, Mat.Light, 24, 5);
      s.hoop(O, 0.693, 0.019, brass, Mat.Brass, 24, 4);
      for (let i = 0; i < 10; i++) {
        s.group(T(0, 0, 0, (TAU * i) / 10), () => {
          s.box([0, 0, 0.808], [0.293, 0.167, 0.199], iron, Mat.Metal, 0.038);
          s.box([0, 0, 0.902], [0.252, 0.184, 0.04], brass, Mat.Brass, 0.018);
          s.crystal([0, 0.087, 0.801], 0.089, 0.125, i % 2 ? frost : lilac, Mat.Light, 4);
        });
      }
    });
  });
}
function enemyBody(s: Sculpt, id: number, boss: number, hidden: boolean, style: number) {
  switch (boss) {
    case cinder:
      return warlord(s, false);
    case thorn:
      return thornRegent(s);
    case mill:
      return waterWheel(s);
    case quartz:
      return hound(s, 'maw');
    case rime:
      return oracle(s, false);
    case molten:
      return colossus(s, true);
    case roc:
      return flyingBeast(s, true);
    case astronomer:
      return oracle(s, true);
    case sovereign:
      return warlord(s, true);
    case architect:
      return portalMaster(s);
  }
  switch (id) {
    case EnemyId.Burrower:
      return burrower(s);
    case EnemyId.Wyvern:
      return flyingBeast(s, false);
    case EnemyId.Mimic:
      return mimic(s, hidden);
    case EnemyId.SiegeBeast:
      return hound(s, 'siege');
    case EnemyId.AshRunner:
      return hound(s, 'runner');
    case EnemyId.MirrorWisp:
      return wisp(s);
    case EnemyId.Golem:
      return colossus(s, false);
    case EnemyId.Leech:
      return leech(s);
    case EnemyId.TrainingDummy:
      return dummy(s);
    default:
      return infantry(s, id, style);
  }
}
