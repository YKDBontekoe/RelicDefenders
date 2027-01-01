import { landing, travel } from './traversal';
import { wake } from './wake';
import { glory } from './glory';
import { powerEffect } from './powers';
import { techniqueEffect, thrownWeapon } from './techniques';
import { commandEffect } from './companion-commands';
import { pets } from '../../../../packages/content/pets';
import { shellLoft } from '../../../../packages/content/defenses';
import { heroSpell, sustained } from './hero-spells';
import { arcanist, arcanistSkill } from './arcanist';
import { CombatBudget, intensity } from './combat-budget';
import { collapse, drawTrails } from './fireball';
import { detonate, gasCloud, towerPulse, weaponAction } from './detonation';
import { drawResidue } from './surface-response';
import { lightning } from './elemental';
import { tracer } from './ribbons';
export { tracer } from './ribbons';
import { WeaponId, DefenseId, AbilityId } from '../../../../packages/content/ids';
import { abilities } from '../../../../packages/content/abilities';
import type { TowerSockets } from '../defenses/fortifications';
import type { Director } from './camera';
import type { Stage, Environment } from './pipeline';
import type { View, DisplayHero } from './api';
import type { Effect, Player, Projectile } from '../../../../packages/sim/types';
import { ultimateEffect } from './ultimates';
import { confirmedContacts, surfaceDust } from './impacts';
import { type Anchor, shotTone, haze } from '../actors/arms';
import { drawCoreDrop, drawEquipment, drawRelic } from './drops';
import { type Point } from '../../../../packages/content/layout';
import {
  type M,
  type V,
  type Sculpt,
  Mat,
  T,
  PI,
  TAU,
  O,
  UP,
  sin,
  cos,
  min,
  max,
  abs,
  hypot,
  sides,
  unit,
  scale,
  cross,
  dot,
  sum,
  sub,
  random,
  point,
  lerp,
  clamp,
  blend,
  atan2,
} from './sculpt';
import { arc, brass, cream, wood, steel, iron, ember, elements } from '../actors/weapons';
import { halo, band, mote, line } from '../world/ambient';
import { chest } from '../world/shrines';
import { decal, ground, telegraph, warning, white } from './indicators';

type Mission = Extract<View, { mode: 'mission' }>;
const glows = [0, 0xff6531, 0x68d4ff, 0xbf81ff, 0xa2ed75, 0xffc247];
const distance = (a: Point, b: Point, h = 0) => hypot(a.x - b.x, a.y - b.y - h, a.z - b.z);
const near = ({ eye }: Director, p: V, r = 22) =>
  (p[0] - eye[0]) ** 2 + (p[1] - eye[1]) ** 2 + (p[2] - eye[2]) ** 2 < r * r;

export function enchantment(
  stage: Stage,
  lens: Director,
  hero: DisplayHero,
  p: V,
  t: number,
  low: boolean,
  preview = false,
  speed = 0,
  yaw = 0,
  still = false,
  clear = false,
) {
  if (hero.prestige) glory(stage, lens, hero.prestige, p, t, low, yaw, still, clear);
  const a = hero.appearance;
  if (!a) return;
  const aura = glows[a.aura ?? 0],
    trail = glows[a.trail ?? 0];
  if (aura) {
    const u = sum(p, [0, 0.056, 0]);
    band(stage, u, 0.539, aura, 0.664);
    stage.draw(
      'radiant sigil',
      (s) => {
        for (let j = 0; j < 7; j++) {
          const q = (j * TAU) / 7;
          s.ring(O, 0.444, 0.016, white, Mat.Mark, 8, q, q + 0.541);
          s.group(T(0, 0, 0, q), () =>
            s.quad(
              [0.106, 0, 0.397],
              [0.036, 0, 0.481],
              [-0.103, 0, 0.28],
              [0.017, 0, 0.329],
              white,
              Mat.Mark,
            ),
          );
        }
      },
      T(...u, t * 0.624),
      aura,
      0.57,
      'add',
    );
    for (let i = 0, n = low ? 4 : 12; i < n; i++) {
      const k = (i * 0.687 + t * 0.464) % 1;
      const q = i * 3.47 + t * 0.916;
      const v = sum(p, [0.447 * sin(q), 0.061 + k * 0.792, 0.452 * cos(q)]);
      mote(stage, v, 0.015, aura, 0.863 * (1 - k), 2.047, i, 0.141);
    }
    halo(stage, lens, sum(p, [0, 0.181, 0]), 0.647, aura, 0.247);
  }
  if (trail && (speed > 0.14 || preview)) {
    for (let j = 0; j < (low ? 2 : 4); j++) {
      let prev = p;
      for (let i = 0; i < 8; i++) {
        const k = i / 7;
        const q = t * 4.476 + i * 0.431 + j * 1.654;
        const d = k * min(1.861, 0.18 * speed + 0.217);
        const v = sum(
          p,
          preview
            ? [0.644 * sin(q), 0.561 + k * 0.721, 0.451 * cos(q)]
            : [
                0.241 * sin(q) - sin(yaw) * d,
                0.327 + 0.129 * cos(q) + k * 0.25,
                0.178 * cos(q) - cos(yaw) * d,
              ],
        );
        if (i > 0) line(stage, prev, v, 0.014 * (1 - 0.59 * k), trail, 0.789 * (1 - k * 0.863));
        prev = v;
      }
    }
  }
}
function arcTrail(stage: Stage, p: V, yaw: number, reach: number, k: number, c: number) {
  const r = clamp(reach * 0.641, 0.887, 2.978);
  stage.draw(
    'weapon slash',
    (s) => {
      s.patch(
        24,
        2,
        (u, v) => {
          const a = (u - 0.5) * 1.967;
          const radius = 1 - v * 0.151 * sin(PI * u);
          return [sin(a) * radius, 0.122 * Math.sin(a), cos(a) * radius];
        },
        (_u, v) => blend(white, 0xffc88e, v),
        Mat.Mark,
      );
    },
    T(...p, yaw + (k - 0.437) * 2.138, -0.096, 0.284, r),
    c,
    0.705 * sin(PI * k),
    'add',
  );
}
function arcBolt(
  stage: Stage,
  lens: Director,
  a: V,
  b: V,
  time: number,
  width: number,
  c: number,
  alpha: number,
  low = false,
) {
  const v = sub(b, a),
    d = hypot(...v),
    u = unit(v);
  const x = unit(cross(u, abs(u[1]) > 0.96 ? [1, 0, 0] : UP)),
    y = cross(u, x);
  const n = low ? 5 : min(18, Math.ceil(d * 1.752) + 2);
  const energy = min(0.44, d * 0.141);
  let prev = a;
  for (let i = 1; i <= n; i++) {
    const t = i / n,
      s = sin(t * PI) * energy;
    const next = sum(
      lerp(a, b, t),
      sum(scale(x, s * cos(i * 4.823 + time * 24.417)), scale(y, s * 0.852 * sin(9 * i + time * 13.837))),
    );
    tracer(stage, lens, prev, next, width, c, alpha, true);
    prev = next;
  }
}
function sparks(stage: Stage, p: V, c: number, k: number, size: number, count: number, seed: number) {
  const r = random(seed * 4417);
  for (let i = 0; i < count; i++) {
    const a = TAU * r(),
      speed = size * (0.243 + r() * 0.746);
    const x = speed * sin(a),
      z = speed * cos(a),
      h = size * (0.356 + r() * 0.836);
    function at(t: number): V {
      return [p[0] + x * t, p[1] + h * t - size * t * t * 0.719, p[2] + z * t];
    }
    const v = at(k);
    line(stage, at(max(0, k - 0.122)), v, max(0.007, size * 0.014), i % 4 ? c : 0xffdc83, 1 - k * 0.812);
    if (i % 3 === 0) mote(stage, v, max(0.014, size * 0.031), c, 1 - k, 1.618, a, a + 3 * k);
  }
}
function arrow(s: Sculpt) {
  s.rod([0, 0, -0.7], [0, 0, 0.046], 0.024, wood, Mat.Wood, 0.024, 6);
  s.rod([0, 0, -0.052], [0, 0, 0.156], 0.065, steel, Mat.Metal, 0.004, 4);
  for (const side of sides)
    s.tri([0, 0, -0.494], [side * 0.068, 0, -0.735], [0, 0, -0.657], cream, Mat.Cloth);
}
/** Iron ball for the Siege cannon and Mortar, still glowing where the charge heated it. */
function cannonball(s: Sculpt) {
  s.oval(O, [0.27, 0.27, 0.27], iron, Mat.Metal, 12, 9);
  s.cylinder([0, -0.03, 0], 0.276, 0.06, ember, Mat.Light, 12);
}
/** A tumbling ball leaves a line of smoke that thins behind it. */
function heavyShot(stage: Stage, lens: Director, p: V, dir: V, c: number, t: number, plain: boolean) {
  if (dot(sub(p, lens.eye), lens.forward) <= 0.169) return;
  stage.draw('cannonball', cannonball, T(...p, atan2(dir[0], dir[2]), t * 5.3, 0));
  halo(stage, lens, p, 0.62, c, 0.42);
  if (plain) return;
  for (let i = 0; i < 5; i++) {
    const k = (i * 0.2 + t * 1.9) % 1;
    const q = sum(p, scale(dir, -0.3 - 2.3 * k));
    q[1] += k * 0.24;
    haze(stage, lens, q, 0.2 + 0.36 * k, 0x8d7a6e, 0.85 * (1 - k));
  }
}
function missile(stage: Stage, kind: Projectile['kind'], q: M, c: number) {
  if (kind === 'arrow') {
    stage.draw('arrow-flight', arrow, q);
  } else if (kind === 'rocket') {
    stage.draw(
      'rocket-flight',
      (s) => {
        s.rod([0, 0, -0.359], [0, 0, 0.052], 0.092, iron, Mat.Metal, 0.116, 9);
        s.rod([0, 0, 0.034], [0, 0, 0.273], 0.124, brass, Mat.Brass, 0.03, 9);
        for (let i = 0; i < 4; i++)
          s.group(T(0, 0, 0, 0, 0, i * PI * 0.5), () =>
            s.tri([0.066, 0, -0.052], [0.188, 0, -0.366], [0.064, 0, -0.312], ember, Mat.Metal),
          );
        s.rod([0, 0, -0.323], [0, 0, -0.587], 0.081, 0xff8736, Mat.Hot, 0.014, 7);
      },
      q,
    );
  } else if (kind === 'grenade') {
    stage.draw(
      'grenade-flight',
      (s) => {
        s.oval(O, [0.131, 0.168, 0.132], iron, Mat.Metal, 8, 7);
        s.cylinder([0, 0.159, 0], 0.066, 0.064, brass, Mat.Brass, 8);
        s.cylinder(O, 0.144, 0.048, ember, Mat.Light, 9);
      },
      q,
    );
  } else if (kind === 'orb') {
    stage.draw(
      'spell core',
      (s) => {
        s.oval(O, [0.103, 0.106, 0.179], white, Mat.Hot, 8, 6);
        for (const side of sides) {
          s.group(T(0, 0, 0, side * 0.74, PI / 2), () => s.hoop(O, 0.218, 0.012, white, Mat.Light, 15, 4));
        }
      },
      q,
      c,
    );
  } else {
    stage.draw('orb-flight', (s) => s.oval(O, [0.146, 0.146, 0.146], white, Mat.Hot, 10, 7), q, c);
  }
}
function embersBehind(
  stage: Stage,
  lens: Director,
  kind: Projectile['kind'],
  p: V,
  dir: V,
  tail: V,
  c: number,
  t: number,
) {
  for (let i = 0; i < 3; i++) {
    const k = (i * 0.318 + t * 2.675) % 1;
    if (kind === 'rocket') {
      const q = sum(p, scale(dir, -0.46 - 1.277 * k));
      q[1] += k * 0.202;
      haze(stage, lens, q, 0.124 + 0.262 * k, 0x80675c, 0.749 * (1 - k));
    } else if (kind === 'orb') {
      const ang = TAU * k + t * 4.835;
      const radius = 0.211 * (1 - k);
      const swirl = sum(scale(lens.right, radius * cos(ang)), scale(lens.up, radius * sin(ang)));
      mote(stage, sum(lerp(p, tail, k), swirl), 0.047, c, 1 - k, 1.547, 0.569, ang);
    } else
      mote(stage, sum(lerp(p, tail, k), [0.049 * cos(i), 0.123 * k * sin(t * 6 + i), 0]), 0.024, c, 1 - k);
  }
}
function projectile(stage: Stage, lens: Director, s: Projectile, t: number, low: boolean, thrower?: Player) {
  const thrown = s.technique != null && thrownWeapon(stage, s, thrower, t, low);
  if (thrown && hypot(s.vx, s.vy, s.vz) < 1) return;
  const guided = s.technique === WeaponId.RocketLauncher;
  const kind = guided ? 'rocket' : s.kind;
  const p = point(s),
    dir = unit([s.vx, s.vy, s.vz]);
  if (s.kind === 'shell' && !s.hostile) {
    heavyShot(stage, lens, p, dir, elements[s.element] || ember, t, low || !near(lens, p, 38));
    return;
  }
  const c = s.hostile ? warning : elements[s.element] || arc;
  const yaw = atan2(dir[0], dir[2]),
    pitch = -atan2(dir[1], hypot(dir[0], dir[2]));
  const depth = dot(sub(p, lens.eye), lens.forward);
  if (depth <= 0.169) return;
  const size = clamp(depth * 0.667, 0.153, 1) * (guided ? 1.9 : s.technique != null ? 1.4 : 1);
  const q = T(...p, yaw, pitch, s.kind === 'arrow' ? 0 : t * 4.187, size);
  // A thrown weapon is drawn already and only needs the trail below.
  if (!thrown) missile(stage, kind, q, c);
  const tail = sum(p, scale(dir, s.kind === 'arrow' ? -1.251 : -0.843));
  tracer(
    stage,
    lens,
    tail,
    p,
    s.kind === 'shell' ? 0.094 : s.kind === 'arrow' ? 0.021 : 0.056,
    c,
    0.692,
    s.hostile,
  );
  halo(stage, lens, p, size * (s.hostile ? 0.601 : s.kind === 'arrow' ? 0.169 : 0.437), c, 0.673);
  if (!low && near(lens, p) && depth > 1.3)
    embersBehind(stage, lens, thrown ? 'arrow' : kind, p, dir, tail, c, t);
}
function anchor(stage: Stage, lens: Director, q: V, f: Effect, _k: number, t: number, low: boolean) {
  const c = elements[f.element] || 0xb068ff;
  const p = sum(q, [0, 0.82 + 0.07 * sin(t * 3), 0]);
  if (f.cueKind === 'burnRoots') {
    stage.draw(
      'root prison',
      (s) => {
        for (let i = 0; i < 8; i++) {
          const a = (TAU * i) / 8;
          s.group(T(0, 0, 0, a), () => {
            s.rod([0, 0.034, 0.883], [0.12, 0.421, 0.38], 0.133, 0x70442f, Mat.Wood, 0.187, 6);
            s.rod([0.12, 0.421, 0.38], [0.036, 1.128, 0.261], 0.189, 0x825632, Mat.Wood, 0.052, 6);
            s.rod([0.09, 0.651, 0.322], [0.16, 0.877, 0.569], 0.086, 0xd18c52, Mat.Wood, 0.014, 5);
          });
        }
      },
      T(...q),
    );
  } else {
    stage.draw(
      'ward anchor',
      (s) => {
        s.lathe(
          O,
          [
            [0, 0.646],
            [0.174, 0.539],
            [0.295, 0.616],
            [0.352, 0.441],
          ],
          iron,
          Mat.Stone,
          8,
        );
        for (let i = 0; i < 5; i++) {
          const a = (i * TAU) / 5;
          s.rod(
            [sin(a) * 0.411, 0.18, cos(a) * 0.411],
            [sin(a) * 0.721, 0.879, cos(a) * 0.721],
            0.166,
            steel,
            Mat.Metal,
            0.036,
          );
        }
      },
      T(...q),
    );
  }
  stage.draw('anchor gem', (s) => s.crystal(O, 0.313, 1.057, white, Mat.Crystal), T(...p, t * 0.88), c);
  halo(stage, lens, p, 1.136, c, 0.389);
  if (f.to) arcBolt(stage, lens, p, point(f.to), t, 0.046, c, 0.813, low);
  band(stage, q, f.radius, warning, 0.839, true, true);
}
function wave(stage: Stage, q: V, r: number, c: number, k: number, opacity: number) {
  const radius = max(0.103, r * (1 - (1 - k) ** 2));
  band(stage, q, radius, c, opacity * (1 - k), true);
  stage.draw(
    'wave shell',
    (s) =>
      s.lathe(
        O,
        [
          [0, 1.015],
          [0.423, 0.869],
          [1, 0.893],
        ],
        white,
        Mat.Mark,
        28,
        false,
        false,
      ),
    T(...q, 0, 0, 0, radius, 0.278 * (1 - k) + 0.113, radius),
    c,
    0.115 * opacity * (1 - k),
    'add',
  );
}
/** A heavy stroke throws a low crest across the ground. Keep the hammer
 * inside its forward sector while the Greatsword expands on all sides. */
function heavyCrest(s: Sculpt, hammer: boolean) {
  const span = hammer ? 0.46 : PI;
  const n = hammer ? 24 : 72;
  s.ring(O, 1, 0.023, white, Mat.Mark, n, -span, span);
  s.ring(O, 0.962, 0.062, 0x986842, Mat.Mark, n, -span, span);
  for (let i = 0; i < n; i += 3) {
    const a = span * ((2 * i) / n - 1);
    s.ring(O, 0.827, 0.014, 0xffc787, Mat.Mark, 2, a, a + (span * 3) / n);
  }
  if (!hammer) return;
  // Keep the leading edge visible across steps and low parapets.
  // The streaks taper back towards the point of impact.
  for (let i = -4; i <= 4; i++) {
    const yaw = i * 0.109;
    const height = i % 2 ? 0.57 : 1;
    s.patch(
      2,
      4,
      (u, v) => {
        const a = yaw + (u - 0.5) * 0.038 * (1 - v);
        const radius = 1 - v * (0.37 + height * 0.38);
        return [radius * sin(a), height * (1 - v) ** 2, radius * cos(a)];
      },
      (u, v) => blend(u === 0.5 ? white : 0xb14718, 0x160300, v),
      Mat.Mark,
    );
  }
}
export function eventTime(f: Effect, tick: number) {
  return clamp((tick - f.start) / max(1, f.end - f.start));
}

/** A ballistic arc through the replicated impact point. The visual
 * trajectory never moves the target or controls impact timing. */
export function shellPosition(from: V, to: V, t: number, lift: number): V {
  return sum(lerp(from, to, t), [0, 4 * t * (1 - t) * lift, 0]);
}
function portal(
  stage: Stage,
  lens: Director,
  q: V,
  r: number,
  c: number,
  pulse: number,
  time: number,
  k: number,
  spire: boolean,
) {
  const v = sum(q, [0, 0.035, 0]);
  band(stage, v, r, c, pulse, true, true);
  stage.draw(
    'rift bloom',
    (s) => {
      s.ring(O, 1, 0.42, white, Mat.Rune, 32);
      for (let i = 0; i < 6; i++)
        s.ring(O, 0.526, 0.063, white, Mat.Mark, 6, (i * PI) / 3, (i * PI) / 3 + 0.724);
    },
    T(...v, time * 0.99, 0, 0, r),
    c,
    0.345 * pulse,
    'translucent',
  );
  if (spire) {
    const power = clamp(sin(PI * k) * 3);
    const v = sum(q, [0, 0.682, 0]);
    stage.draw(
      'rift spire',
      (s) =>
        s.lathe(
          O,
          [
            [0, 1],
            [0.372, 0.59],
            [0.791, 0.396],
            [1, 0.02],
          ],
          white,
          Mat.Mark,
          13,
          false,
          false,
        ),
      T(...q, 0, 0, 0, r, (lens.entrance ? 0.576 : 2.669) * power, r),
      0xbb62ff,
      0.131 * power,
      'add',
    );
    halo(stage, lens, v, r * 1.487, 0xa06eef, 0.336 * power);
  }
}

function movementCue(f: Effect) {
  return f.weapon == null && (f.mobility === 'slam' || f.kind === 'jump' || f.kind === 'dash');
}
function blastCue(f: Effect) {
  // Each Transmutation pulse uses the Alchemist’s elemental runes.
  return (
    (f.kind === 'explosion' && f.ultimate !== AbilityId.Transmutation) ||
    (f.kind === 'shock' && f.cueKind != null) ||
    (f.kind === 'freeze' && f.hostile)
  );
}
// Defeated enemies always carry a packed contact. A broken defense has none.
function broken(f: Effect) {
  return f.kind === 'death' && f.impact == null;
}
function confirmedHit(f: Effect) {
  return (f.kind === 'spark' || f.kind === 'death') && f.impact != null;
}
function directed(f: Effect) {
  if (f.hostile) return blastCue(f);
  return (
    f.technique != null ||
    f.power != null ||
    f.kind === 'explosion' ||
    broken(f) ||
    f.kind === 'gas' ||
    (f.kind === 'shock' && f.mobility === 'slam') ||
    f.kind === 'jump' ||
    f.kind === 'dash' ||
    (f.ultimate != null && !!abilities[f.ultimate]?.ultimate) ||
    (f.pet != null && !!pets[f.pet]) ||
    (f.ability != null && !!abilities[f.ability] && !abilities[f.ability].ultimate) ||
    (f.kind === 'shock' && f.cueKind != null) ||
    (f.weapon != null && (f.kind === 'shield' || f.kind === 'mark'))
  );
}
/** Clouds, mastery moves and boss powers need nothing but their own event. */
function standalone(pass: CombatBudget, f: Effect, k: number, anchors: Map<string, Anchor>) {
  if (f.kind === 'gas') gasCloud(pass.source(0.5), f, k);
  else if (f.power != null) powerEffect(pass.source(0.5), f, k);
  else if (f.technique != null)
    techniqueEffect(pass.source(0.5), f, k, f.owner ? anchors.get(f.owner) : undefined);
  else return false;
  return true;
}
function critical(f: Effect) {
  return (
    f.hostile ||
    f.kind === 'warn' ||
    f.kind === 'wedge' ||
    f.kind === 'anchor' ||
    f.kind === 'portal' ||
    f.kind === 'loot' ||
    f.kind === 'mana' ||
    f.kind === 'revive' ||
    f.kind === 'tether'
  );
}

/** Effects consume replicated lifetimes. Predicted feedback is restricted to the
 * local muzzle, recoil and pose. Damage, explosions and hits always originate
 * from the simulation, including in an offline run. */
export class EffectPass {
  readonly combat = new CombatBudget();
  private readonly volleys = new Map<string, number>();
  private dust = 0;
  private arrows = 0;
  private weight = 0;
  private inspect = false;
  private stage!: Stage;
  private lens!: Director;
  private view!: Mission;
  private e!: Environment;
  private anchors!: Map<string, Anchor>;
  private time = 0;
  private low = false;

  // Reuse the current event's projected points. All handlers finish synchronously.
  private a!: V;
  private b?: V;
  private mount?: TowerSockets;
  private c = 0;
  private r = 0;
  private pulse = 0;
  private fade = 0;
  private detail = false;
  draw(
    stage: Stage,
    lens: Director,
    view: Mission,
    e: Environment,
    tick: number,
    anchors: Map<string, Anchor>,
    mounts: Map<number, TowerSockets>,
    prepared?: CombatBudget,
  ) {
    const snap = view.snapshot;
    const pass = prepared ?? this.combat.begin(stage, lens, view, e, tick);
    if (prepared) pass.resume();
    const low = pass.level === 0;
    const time = e.time;
    pass.source(0.5);
    drawResidue(pass);
    // A volley can end with hundreds of contacts and elemental reactions.
    // Avoid classifying that tail twice when only the warning needs a second pass.
    let remaining = 0;
    for (let i = 0; i < snap.effects.length; i++) {
      const f = snap.effects[i];
      if (confirmedHit(f)) continue;
      if (!directed(f)) {
        remaining = i + 1;
        continue;
      }
      // The replicated pull owns the full gravity effect. Its simultaneous
      // damage pulse must not take up a second density slot.
      if (f.kind === 'shock' && f.ability === AbilityId.Singularity) continue;
      pass.queue(f, view.me);
    }

    this.dust = this.arrows = this.weight = 0;
    this.volleys.clear();
    this.stage = stage;
    this.lens = lens;
    this.view = view;
    this.e = e;
    this.anchors = anchors;
    this.time = time;
    this.low = low;
    travel(pass, view, anchors, true);
    wake(pass, view, true);
    this.drawPrioritized(pass, tick);
    drawTrails(pass.source(0.5));
    travel(pass, view, anchors, false);
    wake(pass, view, false);
    sustained(pass, view);
    this.projectiles(pass, stage);
    confirmedContacts(pass, lens, e, tick, snap.effects, view.me, !!view.overhead);
    for (let i = 0; i < remaining; i++) {
      const f = snap.effects[i];
      if (confirmedHit(f) || directed(f) || tick < f.start || tick >= f.end) continue;
      const k = eventTime(f, tick);
      if (critical(f)) this.stage = stage;
      else {
        this.stage = pass.source(intensity(f, view.me), 1, f.owner !== view.me || f.tower != null);
        if (f.kind === 'ring' && f.tower != null) {
          towerPulse(pass, f, k);
          continue;
        }
      }
      this.prepare(f, k, mounts);
      this.event(f, k);
    }
    pass.finish();
    if (view.drops?.length) drawEquipment(stage, lens, e, view.drops, low);
    if (view.coreDrop) drawCoreDrop(stage, lens, e, view.coreDrop);
    if (view.snapshot.relic) drawRelic(stage, lens, e, view.snapshot.relic, tick);
  }
  private projectiles(pass: CombatBudget, parent: Stage) {
    const { lens, view, e, time, low } = this;
    const snap = view.snapshot;
    for (const s of snap.projectiles)
      projectile(
        s.hostile ? parent : pass.source(s.owner === view.me ? 0.5 : 0.25, 1, s.owner !== view.me),
        lens,
        s,
        time,
        low || !!e.still,
        s.technique == null ? undefined : snap.players.find((p) => p.id === s.owner),
      );
  }
  private drawPrioritized(pass: CombatBudget, tick: number) {
    const { view, anchors } = this;
    const count = pass.sort();
    for (let i = 0; i < count; i++) {
      const f = pass.select(i);
      if (!f) continue;
      const k = eventTime(f, tick);
      if (standalone(pass, f, k, anchors)) continue;
      const ability = f.ultimate ?? f.ability;
      const root = f.kind === 'summon' ? f.id : f.cast;
      const owner = f.owner && (root != null || f.pet != null) ? anchors.get(f.owner) : undefined;
      const anchor = root != null && owner?.cast === root ? owner : undefined;
      if (f.pet != null && pets[f.pet]) {
        commandEffect(pass.source(0.5), f, k, view, owner);
      } else if (arcanistSkill(ability)) {
        arcanist(pass.source(0.5), f, k, anchor);
        if (f.ultimate === AbilityId.FallingStar && f.kind === 'summon') this.accents(pass, f, k, tick);
      } else if (f.ability != null && abilities[f.ability]) {
        heroSpell(pass.source(0.5), f, k, view, anchor);
      } else if (blastCue(f)) {
        detonate(pass.source(0.5), f, k);
      } else if (broken(f)) {
        collapse(pass.source(0.5), f, k);
      } else if (f.ultimate != null && abilities[f.ultimate]?.ultimate) {
        heroSpell(pass.source(0.5), f, k, view, anchor);
        this.accents(pass, f, k, tick);
      } else if (movementCue(f)) {
        landing(pass.source(0.5), view, f, k);
      } else weaponAction(pass.source(0.5), f, k);
    }
  }
  // Primary, timed silhouettes are submitted first. For many simultaneous
  // casts spare the optional swirls, clouds and release particles on peers.
  private accents(pass: CombatBudget, f: Effect, k: number, tick: number) {
    if (pass.simplified(f) && f.kind !== 'shot') return;
    const opacity = f.ultimate === AbilityId.Transmutation && f.kind === 'explosion' ? 0.59 : 1;
    this.stage = pass.source(0.5 * pass.strength * opacity);
    this.ultimate(f, k, tick);
  }
  private ultimate(f: Effect, k: number, tick: number) {
    const { stage, lens, view, e, anchors, low } = this;
    const snap = view.snapshot;
    if (tick < f.start) return;
    if (f.kind === 'shot' && f.to) {
      const offset = sub(point(f.to), lens.eye);
      const d = dot(offset, lens.forward);
      if (
        d < 1.2 ||
        abs(dot(offset, lens.right)) > (d * Math.tan(lens.fov / 2) * lens.width) / lens.height + 2.4
      )
        return;
      if (++this.arrows > (low ? 12 : 32)) return;
    }
    const p = ground(lens.layout, f, 0.09);
    const detail = !low && !e.still && near(lens, p, 38) && (!this.combat.crowded || f.owner === view.me);
    const actor = f.kind === 'summon' && f.owner ? anchors.get(f.owner) : undefined;
    const caster = actor?.cast === f.id ? actor : undefined;
    const yaw =
      caster && f.ultimate === AbilityId.Citadel
        ? ((f.owner === view.me ? view.yaw : undefined) ?? snap.players.find((p) => p.id === f.owner)?.yaw)
        : undefined;
    ultimateEffect(
      {
        stage,
        lens,
        p,
        f,
        k,
        caster,
        yaw,
        sparse: this.combat.crowded && this.combat.level < 2,
        detail: detail && (f.kind !== 'shot' || this.arrows <= 10),
      },
      !!e.still || !!view.overhead,
    );
  }
  private prepare(f: Effect, k: number, mounts: Map<number, TowerSockets>) {
    const { lens, time, low, e } = this;
    const emitter = f.tower == null ? undefined : mounts.get(f.tower);
    const mount =
      emitter && f.owner === emitter.owner && f.weapon == null && !f.hostile ? emitter : undefined;
    const pulse = 0.686 + 0.228 * sin(time * 6.112 + f.id * 0.412);
    const a = this.combat.point(f.x, f.y, f.z),
      b = f.to ? this.combat.point(f.to.x, f.to.y, f.to.z) : undefined;
    const c = f.hostile
      ? warning
      : f.kind === 'heal' || f.kind === 'revive'
        ? 0x71ee87
        : elements[f.element] || arc;
    const r = max(f.radius, 0.12),
      fade = 1 - k;
    const inspect = near(lens, a, 24);
    const detail =
      inspect &&
      !low &&
      !e.still &&
      this.weight < 132 &&
      (!this.combat.crowded || f.hostile || f.owner === this.view.me);
    this.weight += inspect ? 1 : 0.249;

    this.mount = mount;
    this.pulse = pulse;
    this.a = a;
    this.b = b;
    this.c = c;
    this.r = r;
    this.fade = fade;
    this.detail = detail;
    this.inspect = inspect;
  }
  // A ray, spark or flying pickup never needs a terrain intersection.
  private floor(f: Effect) {
    return ground(this.lens.layout, f, 0.062);
  }
  private event(f: Effect, k: number) {
    const { stage, lens, r, c, pulse, time, detail, low } = this;
    if (f.kind === 'warn' || f.kind === 'wedge') {
      telegraph(stage, lens, f, k, time);
      return;
    }
    if (f.kind === 'anchor' || (f.kind === 'tether' && f.cueKind === 'breakTether')) {
      anchor(stage, lens, this.floor(f), f, k, time, low);
      return;
    }
    if (f.kind === 'portal') {
      portal(
        stage,
        lens,
        this.floor(f),
        r,
        c,
        pulse,
        time,
        k,
        f.cueKind === 'portal' || f.cueKind === 'unstableRoute' || detail,
      );
      return;
    }
    if (f.kind === 'shot' || f.kind === 'beam' || f.kind === 'bolt' || f.kind === 'tether') {
      return this.ray(f, k);
    }
    if (this.movement(f, k)) return;
    this.impact(f, k);
  }
  private movement(f: Effect, k: number) {
    const { stage, lens, view, anchors, a, b, r, c, pulse, time, detail, fade } = this;
    if (f.kind === 'loot') {
      const q = this.floor(f);
      if (f.hostile) {
        stage.draw('false hoard', (s) => chest(s, 0x713e2d), T(...q, time * 0.461, 0, 0, 0.766));
        band(stage, q, 0.743, 0xffcb58, pulse, true);
      } else {
        band(stage, q, 0.53 + 0.4 * k, brass, fade, true);
        halo(stage, lens, sum(q, [0, 0.36, 0]), 0.416, brass, 0.352 * fade);
      }
      return true;
    }
    if (f.kind === 'mana' && b) {
      const v = sum(lerp(a, b, k), [0, 1.14 * sin(k * PI), 0]);
      mote(stage, v, 0.143, arc, 0.94, 1.33, time, 0.561);
      halo(stage, lens, v, 0.478, arc, 0.584);
      line(stage, v, lerp(v, a, 0.173), 0.028, arc, 0.798);
      return true;
    }
    if (f.kind === 'strike') {
      // Weapon arcs attach to the presented blade. The end of the range
      // vector is not evidence that a target was hit.
      if (f.weapon != null && f.owner && anchors.has(f.owner)) return true;
      if (b) {
        const yaw = atan2(b[0] - a[0], b[2] - a[2]);
        if (f.owner !== view.me) arcTrail(stage, a, yaw, r, k, c);
        if (detail && f.weapon == null) sparks(stage, b, c, k, 0.918, 7, f.id);
      } else wave(stage, this.floor(f), r, c, k, 0.924);
      return true;
    }
    return false;
  }
  private impact(f: Effect, k: number) {
    const { stage, lens, e, a, b, c, detail, fade, low, inspect } = this;
    if (
      f.kind === 'shock' &&
      (f.weapon === WeaponId.Greatsword || f.weapon === WeaponId.Hammer) &&
      b &&
      !f.hostile
    ) {
      return this.slam(f, k, b, f.weapon);
    }
    if (f.kind === 'shock') return this.discharge(f, k);
    if (f.kind === 'spark') {
      const hit = f.crit ? 0xffbe47 : f.element || f.hostile ? c : 0xffdba4;
      if (!low || inspect) halo(stage, lens, a, f.crit ? 0.772 : 0.473, hit, fade * 0.714);
      if (!e.still) sparks(stage, a, hit, k, f.crit ? 1.321 : 0.774, detail ? 8 : 3, f.id);
      return;
    }
    this.field(f, k);
  }
  private field(f: Effect, k: number) {
    const { stage, time, a, r, c, fade } = this;
    if (
      f.kind === 'gas' ||
      f.kind === 'soak' ||
      f.kind === 'burn' ||
      f.kind === 'mark' ||
      f.kind === 'freeze' ||
      f.kind === 'pull'
    ) {
      return this.area(f, k);
    }
    if (f.kind === 'shield') {
      const m = T(a[0], max(a[1], this.floor(f)[1] + 0.782), a[2], time, 0, 0, r);
      stage.draw(
        'barrier',
        (s) => s.oval(O, [1, 1, 1], white, Mat.Mark, 15, 8),
        m,
        c,
        0.066 * fade,
        'translucent',
      );
      stage.draw(
        'barrier hoops',
        (s) => {
          for (let i = 0; i < 3; i++)
            s.group(T(0, 0, 0, (i * PI) / 3, PI / 2), () => s.hoop(O, 0.999, 0.013, white, Mat.Mark, 24, 4));
        },
        m,
        c,
        0.477 * fade,
        'add',
      );
      return;
    }
    this.status(f, k);
  }
  private ray(f: Effect, k: number) {
    const { stage, lens, view, anchors, a, b, c, time, pulse, detail, fade, mount } = this;
    const snap = view.snapshot;
    if (!b) {
      if (f.kind === 'shot') this.muzzle(k);
      return;
    }
    const player = f.weapon != null && f.owner ? snap.players.find((p) => p.id === f.owner) : undefined;
    const actor =
      player &&
      f.weapon != null &&
      player.deck[player.active]?.weapons[player.deck[player.active].weapon] === f.weapon &&
      distance(f, player, 1.35) < 1.76
        ? anchors.get(player.id)
        : undefined;
    const socket = mount?.exits[mount.next++ % mount.exits.length];
    const p = actor?.muzzle ?? socket ?? (f.kind === 'tether' ? sum(a, [0, 0.819, 0]) : a);
    const v = f.kind === 'tether' ? sum(b, [0, 0.672, 0]) : b;
    if (f.kind === 'shot') {
      return this.shot(f, k, p, v);
    } else if (f.kind === 'bolt') {
      if (stage instanceof CombatBudget && stage.crowded)
        lightning(stage, p, v, f.id, k, min(0.048, 0.511 * f.radius), c, clamp(2 * fade), false);
      else arcBolt(stage, lens, p, v, time, 0.511 * f.radius, c, clamp(2 * fade), !detail);
    } else if (f.kind === 'beam') {
      return this.beam(f, k, p, v);
    } else {
      const heal = f.cueKind === 'heal';
      const tone = heal ? 0x5dff93 : c;
      tracer(stage, lens, p, v, max(0.022, min(0.061, f.radius * 0.47)), tone, pulse, true);
      if (detail)
        for (let i = 0; i < 4; i++) {
          const progress = (time * 1.683 + 0.243 * i) % 1;
          const q = lerp(p, v, progress);
          mote(stage, q, 0.126, tone, 0.851, 1, time * 0.59, 0.52);
        }
      band(stage, ground(lens.layout, f.to!), 0.766, tone, pulse, true);
    }
  }
  /** Flash and smoke at the mouth of a cannon. The ball itself is a server projectile. */
  private muzzle(k: number) {
    const { stage, lens, mount, detail, fade } = this;
    for (const tip of mount?.exits ?? []) {
      halo(stage, lens, tip, 0.5 + 0.7 * k, 0xffb35c, 0.9 * clamp(1 - k * 2.2));
      if (!detail) continue;
      for (let i = 0; i < 3; i++)
        haze(
          stage,
          lens,
          sum(tip, [0.16 * sin(i * 2.1), 0.12 + 0.5 * k, 0.16 * cos(i * 2.1)]),
          0.2 + 0.45 * k,
          0x80675c,
          0.55 * fade,
        );
    }
  }
  /** A bolt from a defense crosses the field over the whole event and lands as it ends. */
  private bolt(k: number, p: V, v: V, tone: number, bow: boolean, radius: number) {
    const { stage, lens, e } = this;
    const dir = unit(sub(v, p));
    const dest = lerp(p, v, k);
    const length = min(bow ? 2.2 : 1.6, hypot(...sub(dest, p)));
    if (bow)
      stage.draw(
        'arrow-flight',
        arrow,
        T(...dest, atan2(dir[0], dir[2]), -atan2(dir[1], hypot(dir[0], dir[2])), 0, 1.9),
      );
    tracer(
      stage,
      lens,
      sum(dest, scale(dir, -length)),
      dest,
      (bow ? 0.5 : 0.75) * radius,
      tone,
      (bow ? 0.8 : 1) * (e.still ? 0.7 : 1),
      true,
    );
    if (!bow) halo(stage, lens, dest, 0.32, tone, 0.8);
  }
  private volleyStrength(f: Effect) {
    const { low, volleys } = this;
    let strength = 1;
    if (f.weapon != null && f.owner) {
      const key = f.owner + '/' + f.start;
      const count = volleys.get(key) ?? 0;
      if (count >= (low ? 3 : 9)) return 0;
      volleys.set(key, count + 1);
      // Keep the spread legible without stacking a full-alpha tracer at the sight.
      if (count) strength = f.weapon === WeaponId.Shotgun ? 0.443 : 0.287;
    }
    return strength;
  }
  private shot(f: Effect, k: number, p: V, v: V) {
    const { stage, lens, e, view, mount, detail, fade, c } = this;
    const bow = usesArrow(f, mount);
    if (f.tower != null && mount?.kind !== DefenseId.CeilingVolley) {
      if (f.radius <= 0.141) return this.bolt(k, p, v, shotTone(0, f.element), bow, f.radius);
      const loft = mount?.kind === DefenseId.SiegeCannon ? 0 : shellLoft((f.end - f.start) / 30);
      const dest = shellPosition(p, v, k, loft);
      const heading = unit(sub(shellPosition(p, v, k + 0.02, loft), dest));
      heavyShot(stage, lens, dest, heading, elements[f.element] || ember, this.time, !detail || !!e.still);
      return;
    }
    const wand = f.weapon === WeaponId.Wand;
    const strength = this.volleyStrength(f);
    if (!strength) return;
    const distanceToHit = hypot(...sub(v, p));
    // Hitscan impacts still appear immediately. Limit the visible trail
    // to the last few metres of its flight, including for crossfire.
    const head = min(1, (bow ? 0.181 : 0.294) + (bow ? 1.39 : 2.527) * k);
    const dest = lerp(p, v, head);
    const tail = max(k * 0.872, head - 6.718 / max(0.01, distanceToHit));
    const source = lerp(p, v, tail);
    const tone = f.hostile ? c : shotTone(f.weapon ?? 0, f.element);
    this.trail(tone, p, v, head, dest, bow, wand, strength);
    tracer(
      stage,
      lens,
      source,
      dest,
      min(0.092, (f.weapon === WeaponId.SniperRifle ? 0.717 : bow ? 0.357 : 0.522) * f.radius),
      tone,
      clamp(fade * 1.9) * 0.918 * strength * (e.still ? 0.53 : 1),
      f.hostile,
    );
    if (detail && f.owner === view.me && f.weapon != null && this.dust < 4 && head >= 1) {
      surfaceDust(stage, lens, v, k, f.id);
      this.dust++;
    }
  }
  private trail(
    tone: number,
    p: V,
    v: V,
    head: number,
    dest: V,
    bow: boolean,
    wand: boolean,
    strength: number,
  ) {
    const { stage, lens, e, low, time } = this;
    if (bow && head < 1 && !low && !e.still) {
      const delta = unit(sub(v, p));
      stage.draw(
        'arrow-flight',
        arrow,
        T(...dest, atan2(delta[0], delta[2]), -atan2(delta[1], hypot(delta[0], delta[2])), 0, 0.87),
      );
    }
    if (wand && head < 1 && !e.still) {
      mote(stage, dest, 0.087, tone, strength, 1.376, time * 3.86, 0.393);
      halo(stage, lens, dest, 0.279, tone, 0.568 * strength);
    }
  }
  private beam(f: Effect, k: number, p: V, v: V) {
    const { stage, lens, e, c, detail, fade } = this;
    const beamTone = f.weapon != null ? shotTone(f.weapon, f.element) : c;
    tracer(
      stage,
      lens,
      p,
      v,
      f.radius * 0.411,
      beamTone,
      clamp(fade * 3) * (e.still && !f.hostile ? 0.591 : 1),
      true,
    );
    if (detail) {
      if (f.weapon === WeaponId.Staff) {
        const d = unit(sub(v, p));
        const across = unit(cross(d, UP));
        const up = cross(d, across);
        for (let i = 0; i < 5; i++) {
          const u = (i * 0.2 + k * 1.713) % 1;
          const a = TAU * (u * 1.513 - k * 1.233);
          const pos = sum(lerp(p, v, u), sum(scale(across, 0.086 * cos(a)), scale(up, 0.086 * sin(a))));
          if (dot(sub(pos, lens.eye), lens.forward) > 2.1) mote(stage, pos, 0.031, beamTone, fade * 0.746);
        }
      } else if (dot(sub(v, lens.eye), lens.forward) > 2.1) {
        halo(stage, lens, v, min(1.073, f.radius * 2.444 + 0.417), beamTone, 0.611 * fade);
        if (f.weapon == null) sparks(stage, v, c, k, min(1.896, 0.817 + f.radius), 4, f.id);
      }
    }
  }
  private slam(f: Effect, k: number, b: V, weapon: number) {
    const { stage, lens, e, anchors, a, r, detail, fade } = this;
    // Only a replicated shock can start the front. Let the blade lead
    // it on the way down, catching up before the event expires even if
    // a snapshot was late. Hit markers and reactions are independent.
    const slam = f.owner ? anchors.get(f.owner)?.slam : undefined;
    const progress = slam?.tick === f.start ? slam.progress : 1;
    const u = e.still ? k : max((k - 0.59) / 0.41, min(k, (progress - 0.33) / 0.196));
    if (!e.still && u <= 0) return;
    if (stage instanceof CombatBudget) weaponAction(stage, f, u);
    const yaw = atan2(b[0] - a[0], b[2] - a[2]);
    const hammer = f.weapon === WeaponId.Hammer;
    const reach = e.still ? r : max(0.1, r * (1 - (1 - u) ** 1.55));
    const tone = shotTone(weapon, f.element);
    stage.draw(
      hammer ? 'hammer shockwave' : 'ground slam',
      (s) => heavyCrest(s, hammer),
      T(...this.floor(f), yaw, 0, 0, reach, min(0.69, 0.198 * reach), reach),
      tone,
      e.still ? 0.42 * fade : clamp(1.7 * (1 - u)),
      'add',
    );
    if (detail) {
      const p = ground(lens.layout, { x: f.x + 1.23 * sin(yaw), y: f.y, z: f.z + 1.23 * cos(yaw) }, 0.093);
      sparks(stage, p, tone, u, 1.23, 11, f.id);
      halo(stage, lens, p, 0.829, tone, 0.68 * (1 - u));
      stage.light(p, tone, 2.71, 1.45 * (1 - u));
    }
  }
  /** Discharges without a weapon, spell or reaction of their own. */
  private discharge(f: Effect, k: number) {
    const { stage, lens, e, a, c, r, detail, fade, time, inspect, low } = this;
    const core = sum(a, [0, 0.293, 0]);
    const radius = min(3.774, r);
    wave(stage, this.floor(f), r, c, k, 0.972);
    const size = radius * (0.285 + 0.625 * sin(PI * k));
    if (detail) {
      for (let j = 0; j < 5; j++) {
        const a = (TAU * j) / 5 + k;
        const v: V = sum(core, [sin(a) * size, 0.413, cos(a) * size]);
        arcBolt(stage, lens, core, v, time, 0.027, c, fade, true);
      }
    }
    if (!e.still && (inspect || !low)) sparks(stage, core, c, k, radius * 1.191, detail ? 13 : 4, f.id);
  }
  private area(f: Effect, k: number) {
    const { stage, lens, b, c, r, mount, pulse, time, detail, fade } = this;
    const shade =
      f.kind === 'gas'
        ? 0x9fe947
        : f.kind === 'burn'
          ? 0xff612f
          : f.kind === 'soak' || f.kind === 'freeze'
            ? 0x65c8ff
            : c;
    if (f.kind === 'burn' && mount?.kind === DefenseId.FlameJet && b) {
      return this.flame(f, k, b, mount);
    }
    const q = this.floor(f);
    const pull = f.kind === 'pull';
    const power = clamp(fade * 5);
    band(stage, q, r, shade, pulse * power, true, f.hostile);
    decal(stage, q, r, shade, 0.075 * power);
    if (pull) band(stage, q, r * (1 - ((time * 1.45) % 1)), shade, pulse * 0.682);
    if (f.kind === 'mark') return;
    for (let i = 0; i < (detail ? 14 : 4); i++) {
      const progress = (i * 0.618 + taper(f.kind) * time) % 1;
      const ang = i * 1.487 + time * (pull ? 4.615 : 0.438);
      const d = r * (pull ? 1 - progress : 0.533 + 0.384 * sin(i * 3.976));
      const h = f.kind === 'freeze' ? 0.343 : progress * 0.917;
      const v = sum(q, [d * sin(ang), h, d * cos(ang)]);
      if (f.kind === 'gas') halo(stage, lens, v, min(r, 1.572), shade, power * (1 - progress) * 0.346);
      if (f.kind === 'freeze')
        stage.draw(
          'ice splinter',
          (s) => s.crystal(O, 0.187, 0.957, white, Mat.Crystal),
          T(...v, ang, 0.374, 0, power),
          shade,
        );
      else
        mote(
          stage,
          v,
          pull ? 0.058 : 0.041,
          shade,
          power * (1 - progress),
          pull ? 3.469 : 1.829,
          ang,
          pull ? PI / 2 : 0.037,
        );
    }
  }
  private flame(f: Effect, k: number, b: V, mount: TowerSockets) {
    const { stage, lens, detail, fade } = this;
    const target = sum(b, [0, 0.64, 0]);
    for (const tip of mount.exits) {
      const forward = unit(sub(target, tip));
      const axis = unit(cross(forward, abs(forward[1]) > 0.98 ? [1, 0, 0] : UP));
      const width = min(1.2, hypot(...sub(target, tip)) * 0.21);
      const n = detail ? 13 : 5;
      for (let j = 0; j < n; j++) {
        const t = (k * 2 + j / n) % 1;
        const fire = sum(lerp(tip, target, t), scale(axis, width * t * sin(j * 4.74 + f.id)));
        fire[1] += 0.13 * t + 0.241 * t * sin(j * 13.39 + k * 7);
        const flame = t < 0.21 ? 0xffdb82 : t < 0.53 ? 0xff8832 : 0xff4222;
        halo(stage, lens, fire, 0.291 + 0.516 * t, flame, 0.514 * fade * (1 - 0.65 * t));
        if (detail) mote(stage, fire, 0.063 + 0.087 * t, flame, fade * (1 - t), 1.9);
      }
    }
  }
  private status(f: Effect, k: number) {
    const { stage, lens, time, r, c, fade, detail } = this;
    const q = this.floor(f);
    const tone = f.kind === 'mana' ? arc : f.kind === 'revive' || f.kind === 'heal' ? 0x61ff91 : c;
    const p = sum(q, [0, 0.614 + k * 0.618, 0]);
    band(stage, q, min(r, 1.779), tone, 0.788 * fade, true);
    for (let i = 0; i < (detail ? 9 : 4); i++) {
      const k = i * 2.399 + time * 1.651;
      const v = sum(p, [0.521 * sin(k), 0.411 * cos(k * 2), 0.521 * cos(k)]);
      if (f.kind === 'heal' || f.kind === 'revive') {
        line(stage, sum(v, [-0.093, 0, 0]), sum(v, [0.093, 0, 0]), 0.028, tone, fade);
        line(stage, sum(v, [0, -0.093, 0]), sum(v, [0, 0.093, 0]), 0.028, tone, fade);
      } else mote(stage, v, 0.048, tone, fade, 2.343, k);
    }
    halo(stage, lens, p, 0.97, tone, 0.36 * fade);
  }
}
function taper(kind: Effect['kind']) {
  return kind === 'pull' ? 0.986 : kind === 'burn' ? 1.43 : 0.562;
}

function usesArrow(f: Effect, mount?: TowerSockets) {
  return (
    f.weapon === WeaponId.Bow ||
    f.weapon === WeaponId.Crossbow ||
    mount?.kind === DefenseId.Ballista ||
    mount?.kind === DefenseId.CeilingVolley
  );
}
