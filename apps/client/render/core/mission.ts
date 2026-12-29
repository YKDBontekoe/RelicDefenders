import { EnemyId, RegionId } from '../../../../packages/content/ids';
import { vistas, hasVista } from '../world/vistas';
import { coverage, ground, markers } from './indicators';
import { activationPhase } from '../defenses/defense-motion';
import { EffectPass, enchantment, eventTime } from './effects';
import { castLight } from './magic';
import { weaponCue, Ejections, BladeTrails, type Anchor } from '../actors/arms';
import { Discharge } from '../defenses/discharge';
import { weapons, enemies, defenses, maps } from '../../../../packages/content';
import { TerrainShift } from '../world/terrain-shift';
import { machines } from '../world/machinery';
import { chamber } from '../world/chamber';
import { fortress } from '../world/fortress';
import { canals } from '../world/crossings';
import { drawEnemy, prepareBestiary, drawFallen } from '../bestiary/bestiary';
import { drawTower, type TowerSockets } from '../defenses/fortifications';
import { exhibitTower } from '../world/exhibits';
import { structures, boundary, suspenders } from '../world/architecture';
import { courtyard, routeMarkers } from '../world/roads';
import { wayside } from '../world/verges';
import { skyline } from '../world/skyline';
import { heartstones, interactables } from '../world/shrines';
import { contact, embers } from '../world/ambient';
import { horizon } from '../world/landscape';
import { groundAt, waterAt } from '../../../../packages/content/layout';
import { drawPet } from '../companions/companions';
import type { View } from './api';
import type { Environment, Stage } from './pipeline';
import type { Director } from './camera';
import type { Region } from '../world/regions';
import { type V, T, Mat, PI, point, hypot, atan2, clamp, sin, cos, min, max, sub, lerp } from './sculpt';
import { displayHero, actor } from '../actors/actors';
import {
  advanceStride,
  Traversal,
  travelResetDistance,
  walkSurface,
  type Stride,
} from '../actors/locomotion';
type Mission = Extract<View, { mode: 'mission' }>;
/** Apply one visibility threshold to the entire articulated model, its
 * weapon and attachments. Game cues and targeting stay independent. */
function cutaway(stage: Stage, visible: number): Stage {
  if (visible >= 1) return stage;
  return {
    light: stage.light,
    field: stage.field,
    draw(key, model, root, tint, opacity, layer, joints, detail, upgrade) {
      stage.draw(key, model, root, tint, opacity, layer, joints, detail, upgrade, visible);
    },
  };
}
interface Motion extends Stride {
  travel: Traversal;
  release: Discharge;
  trails: BladeTrails;
  lowered: number;
  reloadTicks: number;
  pet?: V;
  petYaw?: number;
}
function sceneLighting(stage: Stage, camera: Director, view: Mission, e: Environment) {
  if (camera.entrance) {
    const { height } = camera.entrance;
    const [x, y, z] = camera.shadowOrigin;
    const [dx, , dz] = camera.right;
    const [fx, , fz] = camera.forward;
    stage.light(
      [x + height * (dx * 0.42 - fx * 0.48), y + height * 0.59, z + height * (dz * 0.42 - fz * 0.48)],
      0xffddaa,
      height * 1.43,
      1.52,
    );
    stage.light(
      [x - height * (dx * 0.61 - fx * 0.29), y + height * 0.39, z - height * (dz * 0.61 - fz * 0.29)],
      0xa597ff,
      height * 1.19,
      1.87,
    );
  } else if (!view.overhead && !e.low && camera.dialogueBlend < 0.06) {
    const local = view.snapshot.players.find((p) => p.id === view.me);
    if (local) {
      const yaw = view.yaw ?? local.yaw;
      const x = local.x - 0.511 * cos(yaw) - 1.061 * sin(yaw);
      const z = local.z + 0.511 * sin(yaw) - 1.061 * cos(yaw);
      stage.light([x, local.y + 2.096, z], 0xffe6c6, 2.866, 0.386);
    }
  }
}

function tacticalBridges(stage: Stage, scene: Director['layout']) {
  for (const obj of scene.solids)
    if (obj.kind === 'bridge' && !obj.approach) {
      const { w, d, x, y, z, h } = obj;
      const long = Math.max(w, d),
        wide = Math.min(w, d);
      const frame = T(x, y + h + 0.006, z, w > d ? 0 : PI / 2);
      stage.draw(
        'tactical-deck/' + long + '/' + wide,
        (s) => {
          const n = Math.ceil(long / 0.83),
            span = long / n,
            k = wide * 0.5;
          for (let i = 0; i < n; i++) {
            const a = i * span - long * 0.5,
              b = a + 0.92 * span;
            s.quad([a, 0, -k], [b, 0, -k], [b, 0, k], [a, 0, k], i % 2 === 0 ? 0xa67746 : 0x9c6a37, Mat.Mark);
          }
        },
        frame,
        0xffffff,
        0.213,
        'translucent',
      );
      stage.draw(
        'tactical-edges/' + long + '/' + wide,
        (s) => {
          const n = Math.ceil(long / 0.964),
            span = long / n;
          for (const dir of [-1, 1])
            for (let i = 0; i < n; i++) {
              const a = i * span - long * 0.5,
                b = a + 0.631 * span,
                z = dir * wide * 0.5;
              s.quad(
                [a, 0.01, z - 0.046],
                [b, 0.01, z - 0.046],
                [b, 0.01, z + 0.046],
                [a, 0.01, z + 0.046],
                0xffda8c,
                Mat.Mark,
              );
            }
        },
        frame,
        0xffffff,
        0.821,
        'translucent',
      );
    }
}

export class MissionScene {
  private key = '';
  private people = new Map<string, Motion>();
  private lastTick = -1;
  private subTick = 0;
  private ejections = new Ejections();
  private effects = new EffectPass();
  private shifts = new TerrainShift();
  reset(key: string) {
    this.key = key;
    this.people.clear();
    this.lastTick = -1;
    this.subTick = 0;
    this.ejections = new Ejections();
    this.shifts = new TerrainShift();
  }
  draw(stage: Stage, view: Mission, e: Environment, camera: Director, r: Region) {
    const snap = view.snapshot;
    const t = e.time;
    if (this.key !== snap.config.runId) this.reset(snap.config.runId);
    this.subTick = snap.tick !== this.lastTick ? 0 : min(1.37, this.subTick + 30 * e.dt);
    this.lastTick = snap.tick;
    const tick = snap.tick + this.subTick;
    const scene = camera.layout,
      b = scene.bounds;
    const overhead = !!view.overhead;
    const key = camera.layoutKey + '/' + r.roof;
    sceneLighting(stage, camera, view, e);
    stage.draw(
      'court/' + key,
      (s) => s.terrain(() => courtyard(s, r, scene, snap.map)),
      undefined,
      0xffffff,
      1,
      'opaque',
      undefined,
      e.low ? 0 : 1,
    );
    if (!scene.indoor)
      stage.draw(
        'walls/' + key + '/' + overhead,
        (s) => s.terrain(() => structures(s, scene, r, snap.map, overhead)),
        undefined,
        0xffffff,
        1,
        'opaque',
        undefined,
        e.low ? 0 : 1,
      );
    if (scene.indoor) chamber(stage, camera, r, snap, e, overhead);
    else {
      if (!overhead) {
        wayside(stage, camera, r, snap.map, e.low);
        skyline(stage, r, snap.map, b, e);
        if (hasVista(snap.map)) vistas(stage, r, snap.map, b);
        else horizon(stage, r, snap.map, b);
      }
      boundary(stage, r, scene, snap.map, e.low, overhead);
      if (!overhead) suspenders(stage, camera, r, snap.map, e);
    }
    if (overhead) tacticalBridges(stage, scene);
    canals(stage, camera, r, snap, e, overhead);
    const closure = this.shifts.sample(snap, scene, e.dt, overhead || !!e.still);
    machines(stage, camera, e, r, snap, overhead, closure);
    this.shifts.draw(stage, e.low);
    if (snap.map === RegionId.Headquarters) fortress(stage, camera, e, r, view);
    heartstones(stage, camera, snap, e);
    interactables(stage, camera, snap, e);
    if (snap.phase === 'prep' || view.building || overhead)
      routeMarkers(stage, camera, scene, e, !!view.building, overhead);
    if (!overhead)
      embers(
        stage,
        camera,
        camera.eye,
        t,
        14,
        e.low ? 124 : 437,
        r.weather,
        snap.map === RegionId.Headquarters,
      );
    // The authoritative cooldown can be a few ticks behind the input.
    // Keep the muzzle and strike pose responsive while snapshots catch up.
    const anchors = new Map<string, Anchor>();
    for (const id of this.people.keys()) {
      if (!snap.players.some((p) => p.id === id)) this.people.delete(id);
    }
    for (const [index, p] of snap.players.entries()) {
      const h = p.deck[p.active];
      if (!h || p.state === 'extracted' || p.state === 'dead') {
        this.people.delete(p.id);
        continue;
      }
      const self = p.id === view.me;
      const hero = displayHero(h),
        spec = weapons[hero.weapon ?? 0];
      const state = this.people.get(p.id) ?? {
        travel: new Traversal(),
        gait: index * 0.63,
        strafe: 0,
        speed: 0,
        release: new Discharge(),
        trails: new BladeTrails(),
        reloadTicks: 0,
        lowered: snap.map === RegionId.Headquarters ? 1 : 0,
        x: p.x,
        z: p.z,
      };
      this.people.set(p.id, state);
      const release = self ? camera.release : state.release;
      const yaw = self ? (view.yaw ?? p.yaw) : p.yaw;
      if (!self) {
        release.sample(p, snap, e.dt);
        if (hypot(state.x - p.x, state.z - p.z) > travelResetDistance) state.travel = new Traversal();
        state.travel.sample(p, yaw, e.dt, !!e.still);
      }
      const speed = advanceStride(state, p, yaw, e.dt);
      // The actual reload can be shorter than the catalogue animation
      // when gear grants speed. Follow the remaining ticks from its start.
      state.reloadTicks = h.reload ? max(h.reload, state.reloadTicks) : 0;
      const reload = spec?.reload && h.reload ? clamp(1 - (h.reload - this.subTick) / state.reloadTicks) : 0;
      // Advance the gesture even when the actor is hidden by a camera cut.
      if (camera.entrance && camera.coversEntrance(point(p), 0.66, 1.97)) continue;
      if (camera.dialogueBlend > 0.175 && (self || hypot(...sub(point(p), camera.eye)) < 4.8)) continue;
      const visible = self ? camera.localOpacity : camera.foreground(point(p), 0.59, 1.926, 'peer');
      const near = self || hypot(...sub(point(p), camera.eye)) < 12;
      const surface = (x: number, z: number) => walkSurface(scene, snap.map, x, z, p.y);
      const level = surface(p.x, p.z);
      const shadow = ground(scene, p, 0.016);
      if (p.grounded) shadow[1] = max(shadow[1] - 0.016, level) + 0.008;
      const feet = p.grounded ? clamp(level - p.y, -0.034, 0.082) : 0;
      // The practice dummies are always present in town. Only a live opponent
      // or a deliberate attack, block or lock-on should put heroes on guard.
      const peaceful =
        snap.map === RegionId.Headquarters &&
        !snap.enemies.some((enemy) => enemy.kind !== EnemyId.TrainingDummy && enemy.hp > 0) &&
        !h.block &&
        !h.draw &&
        !h.reload &&
        !h.fire &&
        release.age > 0.961 &&
        !(self && (view.aiming || view.firing || view.focusEnemy != null));
      if (peaceful) state.lowered = e.still ? 1 : 1 - (1 - state.lowered) * Math.exp(-e.dt * 7.53);
      else if (spec?.melee && !e.still && state.lowered > 0) {
        // Bring the blade in from a walk through town. Even a fast
        // opening attack must have both hands in place by the cut.
        state.lowered = max(0, min(state.lowered - 8 * e.dt, 1 - release.progress / 0.15, 1 - release.guard));
      } else state.lowered = 0;
      contact(stage, shadow, 0.593, 0.511 / (1 + max(0, p.y - level)), 0.387, yaw);
      const body = cutaway(stage, visible);
      const summon = snap.effects.findLast(
        (f) => f.owner === p.id && f.kind === 'summon' && f.start <= tick && f.end > tick,
      );
      const cast = summon ? clamp((tick - summon.start) / (summon.ultimate == null ? 15 : 24)) : 0;
      const ultimate = summon?.ultimate === h.ultimate && !overhead && !e.still && p.state === 'alive';
      if (self && ultimate) e.mood = castLight(r.mood, eventTime(summon, tick));
      const model: Anchor = actor(body, T(p.x, p.y + feet, p.z, yaw), hero, {
        surface,
        time: t + index * 0.757,
        battle: true,
        ultimate: ultimate && cast < 1 ? { id: h.ultimate, progress: cast } : undefined,
        lowered: state.lowered,
        pitch: self ? view.pitch : p.pitch,
        speed: state.speed,
        travel: self ? camera.travel : state.travel,
        jump: !p.grounded,
        step: state.gait,
        sidestep: state.strafe,
        strike: release.progress,
        combo: release.combo,
        carry: release.carry,
        guard: e.still ? Number(h.block) : release.guard,
        parry: e.still ? 0 : release.parry,
        reducedMotion: e.still,
        shotAge: e.still ? undefined : release.age,
        rotor: e.still ? 0 : release.rotor,
        ready: release.ready,
        charge: release.charge,
        kick: e.still ? 0 : release.kick,
        alt: release.alt,
        reload,
        celebrate: snap.phase === 'victory' && !release.progress,
        aim: self && view.aiming,
        draw: !h.block && release.age > 0.104 ? h.draw : 0,
        block: h.block,
        down: p.state === 'down',
        detail: near && !e.low && !overhead ? 1 : 0,
      });
      if (
        spec?.melee &&
        release.alt &&
        release.progress &&
        p.lastShot?.alt &&
        p.lastShot.weapon === release.weapon
      )
        model.slam = { tick: p.lastShot.tick, progress: release.progress };
      anchors.set(p.id, model);
      if (!overhead) {
        weaponCue(
          body,
          camera,
          p,
          model,
          yaw,
          self ? (view.pitch ?? p.pitch) : p.pitch,
          release,
          e,
          self,
          this.ejections,
          state.trails,
        );
        if (p.state !== 'alive') continue;
        enchantment(body, camera, hero, point(p), t, e.low, false, speed, yaw + state.strafe);
        if (hero.pet) {
          const side = self && view.shoulder === -1 ? 1 : -1;
          const x = clamp(p.x + side * 0.989 * cos(yaw) - 0.32 * sin(yaw), -b + 0.44, b - 0.44);
          const z = clamp(p.z - side * 0.989 * sin(yaw) - 0.32 * cos(yaw), -b + 0.44, b - 0.44);
          const smooth =
            !state.pet || e.still || hypot(...sub(state.pet, point(p))) > 3.18
              ? 1
              : 1 - Math.exp(-e.dt * 10.4);
          const dest = lerp(state.pet ?? point(p), [x, p.y, z], smooth);
          const floor = groundAt(scene, dest[0], dest[2], p.y + 0.683);
          const water = waterAt(scene, dest[0], dest[2]);
          const height = max(floor, water ? water.y - 0.07 : 0, p.y - 0.339);
          dest[1] = max(floor, (state.pet?.[1] ?? height) + smooth * (height - (state.pet?.[1] ?? height)));
          const direction = state.petYaw ?? yaw;
          state.petYaw = direction + smooth * atan2(sin(yaw - direction), cos(yaw - direction));
          state.pet = dest;
          if (hypot(...sub(camera.eye, dest)) > 1.514 && !camera.coversEntrance(dest, 0.46, 1.22))
            drawPet(stage, camera, e, dest, state.petYaw, hero.pet, {
              floor: [dest[0], floor, dest[2]],
              scale: 0.731,
              hover: 0.784,
              phase: index * 0.662,
              speed: state.speed,
              cast,
              detail: near && !e.low ? 1 : 0,
            });
        }
      }
    }
    this.ejections.draw(stage, camera, e, e.low || overhead || !!camera.entrance);
    prepareBestiary(snap, camera, tick);
    for (const mob of snap.enemies) {
      if (camera.entrance && camera.entrance.id !== mob.id) {
        const def = enemies[mob.kind];
        // Include the articulated wings and outstretched weapons beyond
        // the smaller collision bodies used by the simulation.
        const extent = mob.flying ? 2.26 : (def?.radius ?? 0.67) + 0.317;
        if (camera.coversEntrance(point(mob), extent, def?.height ?? 2)) continue;
      }
      const def = mob.boss >= 0 ? maps[mob.boss] : enemies[mob.kind];
      const visible = camera.foreground(
        point(mob),
        def?.radius ?? 0.5,
        def?.height ?? 1.8,
        mob.id === view.focusEnemy ? 'target' : 'foe',
      );
      drawEnemy(cutaway(stage, visible), mob, e, camera);
    }
    drawFallen(stage, snap, e, camera);
    const mounts = new Map<number, TowerSockets>();
    for (const tower of snap.towers) {
      if (camera.entrance && camera.coversEntrance(point(tower), defenses[tower.kind]?.radius ?? 0.77, 2.69))
        continue;
      const anchor = point(tower);
      if (tower.surface === 'ceiling') anchor[1] -= 1.79;
      else if (tower.surface === 'wall') anchor[1] -= 0.87;
      const visible = camera.foreground(anchor, defenses[tower.kind]?.radius ?? 0.77, 1.96, 'tower');
      const sockets = drawTower(cutaway(stage, visible), tower, e, camera, {
        attack:
          tower.activated == null || tick - tower.activated > 32 ? undefined : activationPhase(tower, tick),
      });
      if (sockets) mounts.set(tower.id, sockets);
      const focus = String(view.selectedTower) === String(tower.id);
      if (focus || (view.showCoverage && !overhead)) coverage(stage, camera, tower, focus);
    }
    markers(stage, camera, view, e);
    this.effects.draw(stage, camera, view, e, tick, anchors, mounts);
    if (view.ghost) {
      const g = view.ghost;
      const variant = Math.max(0, g.branch ?? 0) + 2 * Math.max(0, g.evolution ?? 0);
      const tower = exhibitTower(g.kind, g.yaw, g.tier, variant, g.element);
      tower.x = g.x;
      tower.y = g.y;
      tower.z = g.z;
      if (g.surface === 'ceiling' || g.surface === 'wall') tower.surface = g.surface;
      coverage(stage, camera, g, true, true);
      drawTower(stage, tower, e, camera, { ghost: true, valid: g.valid });
    }
  }
}
