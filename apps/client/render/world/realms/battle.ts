import { BossId, ClassId, DefenseId, EnemyId, RegionId, WeaponId } from '../../../../../packages/content/ids';
import { classes, weapons } from '../../../../../packages/content';
import { actor } from '../../actors/actors';
import { drawEnemy } from '../../bestiary/bestiary';
import { drawTower } from '../../defenses/fortifications';
import { type V, type Sculpt, T, O, Mat, PI, sin, cos, sides, clamp, lerp } from '../../core/sculpt';
import { regions } from '../regions';
import { banner, castle, parapet, turret, rockSpire, pine } from '../landscape';
import { exhibitEnemy, exhibitTower } from '../exhibits';
import { fire, halo, line, mote } from '../ambient';
import { type Realm, type Landscape, burst, ledge, mountains, occasion, bolt } from './common';

const keep = { ...regions[RegionId.EmberfallKeep], stone: 0x9b7369, roof: 0x633744, trim: 0xc19665 };
const magic = 0x75eeff;
const hot = 0xff9949;
const interval = 1.743;
const ground = -1.908;

function rampart(s: Sculpt) {
  ledge(s, 0x76504e);
  for (const d of sides) {
    s.group(T(5.18 * d, 0, 1.44, d * 0.369), () => {
      parapet(s, keep, 2.447, 1.21, 0.896, false);
      s.rod([0, 0.44, 0], [0, 3.874, 0], 0.057, 0x432732, Mat.Wood, 0.038);
      banner(s, [0, 3.731, -0.09], PI, 0xa32626, 2.145, 1.147);
    });
  }
}

function causeway(s: Sculpt) {
  const arch = 3.326;
  const z = -3.916;
  const color = 0x744451;
  s.box([0, ground - 0.183, 2.38], [41, 0.349, 12.531], 0x835847, Mat.Masonry, 0.069);
  for (let i = -6; i <= 6; i++) {
    const x = i * arch;
    s.box([x, ground - 4.913, z + 0.741], [0.722, 9.341, 1.193], color, Mat.Masonry, 0.069);
    s.box([x, ground - 2.057, z + 0.198], [0.686, 4.137, 0.715], 0x8d665a, Mat.Masonry, 0.064);
    for (const y of [-0.243, -2.16, -3.928])
      s.box([x, ground + y, z + 0.124], [0.841, 0.182, 0.871], 0xbc8169, Mat.Stone, 0.036);
    if (i % 2 === 0) banner(s, [x, ground - 0.377, z - 0.388], PI, 0x84252a, 1.634, 0.596);
    else {
      s.rod([x, ground - 1.304, z - 0.243], [x, ground - 0.731, z - 0.513], 0.064, 0x593140, Mat.Wood);
      s.crystal([x, ground - 0.53, z - 0.514], 0.106, 0.439, hot, Mat.Hot);
    }
    if (i === 6) break;
    const point = (u: number, v: number): V => [
      x + arch / 2 + 1.358 * cos(PI * u),
      ground - 0.318 + (-1.91 + 1.563 * sin(PI * u)) * v,
      z + 0.413,
    ];
    s.patch(16, 3, point, color, Mat.Masonry);
    for (let k = 0; k < 11; k++) {
      const u = (k + 0.5) / 11;
      const p = point(u, 1);
      s.group(T(p[0], p[1], z + 0.376, 0, 0, PI * u), () => {
        s.box(O, [k === 5 ? 0.548 : 0.31, 0.425, 0.541], k === 5 ? 0xc68a62 : 0xa0776b, Mat.Stone, 0.028);
      });
    }
  }
  for (let i = 0; i < 36; i++) {
    const x = (i - 17.5) * 1.411;
    const y = -11.711 + sin(i * 4.116);
    rockSpire(s, [x, y, 1.437 * sin(i * 1.381)], 2.588, 5.318 + 0.913 * cos(i), 0x782c39, false, 299 + i);
    if (i % 2)
      s.group(T(x, y + 3.263, 1.472 * cos(i), i), () =>
        pine(s, 2.031 + cos(i), 0x5a3536, false, 174 + i, true),
      );
  }
}

function citadel(s: Sculpt) {
  s.group(T(-5.84, -2.61, 8.38, 0.286, 0, 0, 0.678), () => castle(s, keep, 243, false));
  for (let i = 0; i < 9; i++) {
    s.group(T(-15.089 + 4.32 * i, -2.76, 9.221, 0.027), () => {
      parapet(s, keep, 4.59, 2.801, 0.842, false);
      if (i % 2 === 0) turret(s, keep, 3.319, 0.726, false);
    });
  }
  causeway(s);
  s.box([0, ground - 0.108, -1.648], [36, 0.223, 3.924], 0x967064, Mat.Masonry, 0.067);
  for (let i = -9; i < 10; i++) {
    s.box([i * 1.951, ground - 0.073, -3.754], [1.91, 0.212, 0.479], 0xbb9178, Mat.Masonry, 0.051);
    s.rod(
      [i * 1.951, ground - 0.227, -3.63],
      [i * 1.951 + 0.281, ground + 0.438, -3.72],
      0.074,
      0x4c302b,
      Mat.Wood,
      0.018,
    );
  }
  s.cylinder([0, ground + 0.175, 0], 1.393, 0.426, keep.trim, Mat.Stone, 11, 1.28);
}

function enemies(land: Landscape, time: number) {
  const { stage, env, lens, low } = land;
  const phase = (time % interval) / interval;
  const count = low ? 5 : 10;
  for (let i = 0; i < count; i++) {
    const lane = i % 2;
    const slot = Math.floor(i / 2);
    const index = Math.floor(time / interval) + slot + lane;
    // Keep an attacker's stride and walk history when its predecessor
    // falls and it becomes the next figure at the front of the line.
    const identity = (index % 6) * 2 + lane;
    const mob = exhibitEnemy(index % 3 === 0 ? EnemyId.Brute : EnemyId.Grunt, false, -PI / 2);
    const x = 2.12 + (1 - phase + slot) * 1.84 + lane * 0.72;
    Object.assign(mob, {
      id: -31 - identity,
      x,
      y: ground,
      z: -1.892 + lane * 1.251 + 0.114 * sin(time * 2.914 + identity),
    });
    drawEnemy(stage, mob, env, lens, { scale: lane ? 0.726 : 0.811, step: time * 6.66 + identity });
  }
  const boss = occasion(land, 43, 12.4, 231);
  if (boss >= 0) {
    const chief = exhibitEnemy(BossId.CinderMarshal, true, -PI / 2);
    Object.assign(chief, {
      id: -60,
      x: 16.42 - 22.67 * boss,
      y: ground,
      z: 3.47,
      tell: boss > 0.63 && boss < 0.7 ? 24 : 0,
    });
    drawEnemy(stage, chief, env, lens, { scale: 0.783, step: time * 3.166 });
  }
}

function shell(land: Landscape, start: V, end: V, progress: number, c: number) {
  if (progress < 0 || progress >= 1) return;
  const arc = (f: number) => {
    const p = lerp(start, end, f);
    p[1] += 1.069 * sin(PI * f);
    return p;
  };
  const tip = arc(progress);
  line(land.stage, arc(Math.max(progress - 0.211, 0)), tip, 0.057, c);
  halo(land.stage, land.lens, tip, 0.391, c, 0.98);
  mote(land.stage, tip, 0.116, 0xfffcdb);
}

function artillery(land: Landscape, time: number, lane: number) {
  const { stage, env, lens, reaction, still } = land;
  const age = time % interval;
  const c = lane ? magic : hot;
  const gun = exhibitTower(lane ? DefenseId.LightningSpire : DefenseId.SiegeCannon, 2.19, 3);
  const x = lane ? -3.93 : 0;
  Object.assign(gun, { id: -71 - lane, x, y: ground + (lane ? 0 : 0.382), z: lane ? 0.275 : 0 });
  const impact: V = lane ? [4.64, ground + 0.76, -0.61] : [2.12, ground + 0.63, -1.892];
  gun.aim = Math.atan2(impact[0] - x, impact[2] - gun.z);
  const flight = (age + 0.461 - interval) / 0.461;
  const active = reaction?.target === lane ? reaction.age : -1;
  const attack = !still && active >= 0 && active < 0.607 ? clamp(active * 1.648) : clamp(flight);
  const muzzle = drawTower(stage, gun, env, lens, { scale: lane ? 1 : 1.161, attack })?.exits[0];
  const target: V = [x, gun.y + 1.092, gun.z];
  land.target(target, 1.208);
  if (!muzzle) return;
  if (lane && age < 0.226 && !still) bolt(land, muzzle, impact, 0.029, c, Math.floor(age * 25));
  if (!lane) shell(land, muzzle, impact, flight, c);
  burst(land, impact, age / 0.693, lane ? 0.579 : 0.822, c);
  if (active < 0) return;
  halo(stage, lens, target, 1.942, magic, 1 - clamp(active / 2.5));
  if (still) return;
  if (active < 0.607) bolt(land, muzzle, impact, 0.133, magic, Math.floor(active * 22));
  for (let k = 0; k < 4; k++) {
    const p: V = [impact[0] + k * 1.27, impact[1], impact[2] - 0.41 * cos(k)];
    burst(land, p, (active - 0.22 * k) / 1.369, 1.61, k % 2 ? hot : magic);
  }
}

function defenders(land: Landscape, time: number) {
  const hero = land.hero ?? { classId: ClassId.Engineer, weapon: WeaponId.AssaultRifle };
  const weapon = hero.weapon ?? classes[hero.classId].weapons[0];
  const age = time % 1.38;
  const melee = weapons[weapon].melee;
  const shot = actor(land.stage, T(melee ? 1.13 : -2.42, ground, -2.637, 1.375, 0, 0, 0.89), hero, {
    time,
    battle: true,
    detail: 0,
    aim: !melee,
    shotAge: age,
    kick: Math.max(0, 1 - age * 4),
    strike: melee ? clamp(age / 0.89) : 0,
  });
  if (!melee) shell(land, shot.muzzle, [3.2, ground + 0.831, -1.95], age / 0.471, magic);
  if (!land.low)
    actor(
      land.stage,
      T(1.47, ground, -0.287, 1.649, 0, 0, 0.844),
      { classId: ClassId.Vanguard },
      { time, battle: true, detail: 0, strike: (time % 1.211) / 1.211 },
    );
}

export const battle: Realm = {
  mood: {
    ...keep.mood,
    sun: [0.294, 0.152, 0.93],
    key: [1.526, 0.681, 0.328],
    horizon: [1.76, 0.54, 0.249],
    zenith: [0.136, 0.063, 0.241],
    ambient: [0.326, 0.222, 0.38],
    fog: [0.537, 0.182, 0.204],
    density: 0.017,
    near: 11,
    shafts: 0.19,
  },
  dust: hot,
  frame: rampart,
  draw(land) {
    const time = land.time + 1.424;
    mountains(land.horizon, 'siege', 0x69364b);
    land.stage.draw('realm/last-stand', citadel);
    fire(land.stage, land.lens, [5.73, ground, 2.79], land.time, 1.422, land.low);
    artillery(land, time, 0);
    artillery(land, time + 0.67, 1);
    defenders(land, time);
    enemies(land, time);
  },
};
