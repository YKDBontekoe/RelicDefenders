import { terrainSeed } from '../../../../packages/content/frontier/land';
import { Riding } from '../actors/riding';
import { FallingStone } from '../world/castleDamage';
import { CastleSections } from '../world/castleSections';
import { estates } from '../world/estates';
import { siegeSignals } from '../world/siegeSignals';
import { rallyFlares } from '../world/watch';
import { drawCaches } from '../world/landmarks';
import { drawFrontier } from '../world/frontier';
import { arcanistSkill } from './arcanist';
import { levelSurge } from './levelSurge';
import { milestonesBetween } from '../../../../packages/progression/skills';
import { CompanionId, EnemyId, RegionId } from '../../../../packages/content/ids';
import type { GroundPlan } from '../world/ground';
import { Groundwork } from '../world/groundwork';
import { coverage, ground, markers } from './indicators';
import { activationPhase } from '../defenses/defense-motion';
import { EffectPass, enchantment, eventTime } from './effects';
import { gatherCrowd } from './crowd';
import { emptyHand } from './techniques';
import { castLight } from './magic';
import { weaponCue, Ejections, BladeTrails, type Anchor } from '../actors/arms';
import { Discharge } from '../defenses/discharge';
import { abilities, weapons, enemyById, defenses, enemyShape } from '../../../../packages/content';
import { TerrainShift } from '../world/terrain-shift';
import { machines } from '../world/machinery';
import { chamber } from '../world/chamber';
import { fortress } from '../world/fortress';
import { canals } from '../world/crossings';
import { drawEnemy, prepareBestiary, drawFallen, heldEnemy } from '../bestiary/bestiary';
import { drawTower, type TowerSockets } from '../defenses/fortifications';
import { exhibitTower } from '../world/exhibits';
import { suspenders } from '../world/architecture';
import { routeMarkers } from '../world/roads';
import { wayside } from '../world/verges';
import { Wildlife } from '../world/wildlife';
import { skyline } from '../world/skyline';
import { heartstones, interactables } from '../world/shrines';
import { contact, embers } from '../world/ambient';
import { bolt, showers } from '../world/stormScene';
import { groundAt, waterAt } from '../../../../packages/content/layout';
import { nearby } from './footing';
import { drawPet } from '../companions/companions';
import { drawPost, postPlace, postScale } from './companion-posts';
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

// Reject a marching unit only when its whole bounding sphere misses a side
// plane. Room for a stride, weapons and shadows keeps edge crossings smooth.
// Airborne contacts, boss reveals and targets get their full presentation.
function crowdBounds({ fov, width, height, forward, right, up, eye }: Director) {
  const vertical = Math.tan(fov / 2),
    horizontal = (vertical * width) / height;
  const radius = 6,
    marginX = radius * hypot(1, horizontal),
    marginY = radius * hypot(1, vertical);
  return (mob: Pick<Mission['snapshot']['enemies'][number], 'x' | 'y' | 'z'>) => {
    const x = mob.x - eye[0],
      y = mob.y + 1 - eye[1],
      z = mob.z - eye[2];
    const depth = x * forward[0] + y * forward[1] + z * forward[2];
    return (
      depth >= -radius &&
      Math.abs(x * right[0] + y * right[1] + z * right[2]) <= depth * horizontal + marginX &&
      Math.abs(x * up[0] + y * up[1] + z * up[2]) <= depth * vertical + marginY
    );
  };
}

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
  riding?: Riding;
  travel: Traversal;
  release: Discharge;
  trails: BladeTrails;
  lowered: number;
  reloadTicks: number;
  pet?: V;
  petYaw?: number;
  petDistance?: number;
  /** The companion works at a spot of its own, or is still on its way back. */
  petAway?: boolean;
  casting: { ability: number; progress: number };
  ultimatePose: { id: number; progress: number };
}
function trackPeer(state: Motion, p: Player, snap: Mission['snapshot'], e: Environment) {
  state.release.sample(p, snap, e.dt);
  if (hypot(state.x - p.x, state.z - p.z) > travelResetDistance) state.travel = new Traversal();
  state.travel.sample(p, p.yaw, e.dt, !!e.still, snap.remoteTick ?? snap.tick);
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
  readonly combat = this.effects.combat;
  private shifts = new TerrainShift();
  private buildings = new CastleSections();
  private debris = new FallingStone();
  private wildlife = new Wildlife();
  constructor(private readonly groundwork = new Groundwork()) {}
  /** False until there is ground to stand on. Hold the previous picture. */
  prepare(stage: Stage, view: Mission, camera: Director, r: Region, low: boolean) {
    if (view.snapshot.frontier) return true;
    return this.groundwork.prepare(stage, this.ground(view, camera, r, low));
  }
  /** Stop building terrain while a menu is on screen. */
  suspend() {
    this.groundwork.dispose();
  }
  private ground(view: Mission, camera: Director, region: Region, low: boolean): GroundPlan {
    const { map, config } = view.snapshot;
    return {
      run: config.runId,
      key: camera.layoutKey + '/' + region.roof,
      map,
      scene: camera.layout,
      region,
      low,
      overhead: !!view.overhead,
    };
  }
  reset(key: string) {
    this.key = key;
    this.people.clear();
    this.lastTick = -1;
    this.subTick = 0;
    this.ejections = new Ejections();
    this.shifts = new TerrainShift();
    this.buildings = new CastleSections();
    this.debris = new FallingStone();
    this.wildlife = new Wildlife();
  }
  /** Where flocks burst into the air since the last call. */
  flushed() {
    return this.wildlife.flushed();
  }

  private readonly anchors = new Map<string, Anchor>();
  private readonly mounts = new Map<number, TowerSockets>();
  draw(stage: Stage, view: Mission, e: Environment, camera: Director, r: Region) {
    const snap = view.snapshot;
    if (this.key !== snap.config.runId) this.reset(snap.config.runId);
    this.subTick = snap.tick !== this.lastTick ? 0 : min(1.37, this.subTick + 30 * e.dt);
    this.lastTick = snap.tick;
    const tick = snap.tick + this.subTick;

    const pass = this.combat.begin(stage, camera, view, e, tick);
    if (snap.effects.length)
      for (const o of snap.objectives) if (o.hp > 0) pass.protect(o.x, o.y + 1.6, o.z, 1.22, true);
    pass.pause();
    const landscape = snap.frontier && pass.level === 0 && !e.low ? { ...e, low: true } : e;
    if (snap.frontier && !view.overhead)
      camera.shadowExtent = Math.min(camera.shadowExtent, [14, 19, 23][pass.level]);
    this.drawWorld(stage, view, landscape, camera, r);
    this.anchors.clear();
    this.drawParty(stage, view, e, camera, tick);
    this.drawEnemies(stage, view, landscape, camera, tick);
    this.mounts.clear();
    this.drawDefenses(stage, view, landscape, camera, tick);
    markers(stage, camera, view, e);
    this.effects.draw(stage, camera, view, e, tick, this.anchors, this.mounts, pass);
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
    this.drawWildlife(stage, view, e, camera);
  }
  /** The Open World, Headquarters and indoor sieges have their own residents or none. */
  private drawWildlife(stage: Stage, view: Mission, e: Environment, camera: Director) {
    const { snapshot: snap } = view;
    if (snap.frontier || snap.phase === 'fortress' || camera.layout.indoor) return;
    this.wildlife.update(snap, camera.layout, e);
    if (!view.overhead && !camera.entrance) this.wildlife.draw(stage, camera, e, crowdBounds(camera));
  }

  private drawWorld(stage: Stage, view: Mission, e: Environment, camera: Director, r: Region) {
    const snap = view.snapshot,
      t = e.time;
    const scene = camera.layout,
      b = scene.bounds;
    const overhead = !!view.overhead;
    sceneLighting(stage, camera, view, e);
    if (e.weather) {
      showers(stage, camera, e, e.weather);
      bolt(stage, camera, e.weather, e.flash ?? 1);
    }
    // A storm replaces most of the region's drifting particles, so the total does not grow.
    const calm = 1 - 0.7 * (e.weather?.front ?? 0);
    if (snap.frontier) {
      drawFrontier(stage, camera, snap.frontier, e, view.trail);
      estates(stage, camera, e, snap.frontier, this.buildings, view.site, view.threat);
      this.debris.draw(
        stage,
        camera,
        e,
        terrainSeed(snap.frontier.land),
        snap.tick + this.subTick,
        snap.effects,
      );
      rallyFlares(stage, camera, e, snap, view.me);
      siegeSignals(stage, camera, e, snap, view.me);
      if (view.caches) drawCaches(stage, camera, e, view.caches);
      heartstones(stage, camera, snap, e);
      if (!overhead)
        embers(stage, camera, camera.eye, t, 14, Math.round((e.low ? 67 : 188) * calm), r.weather, false);
      return;
    }
    this.groundwork.draw(stage, this.ground(view, camera, r, e.low));
    if (scene.indoor) chamber(stage, camera, r, snap, e, overhead);
    else {
      if (!overhead) {
        wayside(stage, camera, r, snap.map, e.low);
        skyline(stage, r, snap.map, b, e);
      }
      if (!overhead) suspenders(stage, camera, r, snap.map, e);
    }
    if (overhead) tacticalBridges(stage, scene);
    canals(stage, camera, snap, e, overhead);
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
        Math.round((e.low ? 124 : 437) * calm),
        r.weather,
        snap.map === RegionId.Headquarters,
      );
  }
  private drawEnemies(stage: Stage, view: Mission, e: Environment, camera: Director, tick: number) {
    const snap = view.snapshot;
    prepareBestiary(snap, camera, tick, view.me, !!e.still || !!view.overhead);
    const inFrame = crowdBounds(camera);
    const visible = snap.enemies.filter(
      (mob) => mob.boss >= 0 || mob.flying || mob.id === view.focusEnemy || inFrame(mob),
    );
    const crowd = gatherCrowd(visible, camera, e);
    for (const mob of visible) {
      if (camera.entrance && camera.entrance.id !== mob.id) {
        const def = enemyById[mob.kind];
        // Include the articulated wings and outstretched weapons beyond
        // the smaller collision bodies used by the simulation.
        const extent = mob.flying ? 2.26 : (def?.radius ?? 0.67) + 0.317;
        if (camera.coversEntrance(point(mob), extent, def?.height ?? 2)) continue;
      }
      const def = enemyShape(mob);
      if (snap.effects.length && !mob.hidden && mob.hp > 0) {
        this.combat.protect(
          mob.x,
          mob.y + def.height * 0.68,
          mob.z,
          max(def.radius * 1.12, def.height * 0.413),
          mob.id === view.focusEnemy || mob.boss >= 0 || mob.tell > 0,
        );
      }
      const focus = mob.id === view.focusEnemy;
      const opacity = camera.foreground(point(mob), def.radius, def.height, focus ? 'target' : 'foe');
      drawEnemy(cutaway(stage, opacity), heldEnemy(camera, mob), e, camera, {
        gilded: mob.id === snap.carrier,
        focus,
        crowd,
      });
    }
    drawFallen(stage, snap, e, camera);
  }
  private drawDefenses(stage: Stage, view: Mission, e: Environment, camera: Director, tick: number) {
    const snap = view.snapshot,
      overhead = !!view.overhead;
    const visibleArea = snap.frontier && !view.showCoverage && !overhead ? crowdBounds(camera) : undefined;
    for (const tower of snap.towers) {
      if (visibleArea && !visibleArea(tower) && String(view.selectedTower) !== String(tower.id)) continue;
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
      if (sockets) this.mounts.set(tower.id, sockets);
      const focus = String(view.selectedTower) === String(tower.id);
      if (focus || (view.showCoverage && !overhead)) coverage(stage, camera, tower, focus);
    }
  }
  private drawParty(stage: Stage, view: Mission, e: Environment, camera: Director, tick: number) {
    const snap = view.snapshot,
      overhead = !!view.overhead;
    // The authoritative cooldown can be a few ticks behind the input.
    // Keep the muzzle and strike pose responsive while snapshots catch up.
    for (const id of this.people.keys()) {
      if (!snap.players.some((p) => p.id === id)) this.people.delete(id);
    }
    for (const [index, p] of snap.players.entries()) {
      const h = p.deck[p.active];
      if (!h || p.state === 'extracted' || p.state === 'dead') {
        this.people.delete(p.id);
        continue;
      }

      this.drawPlayer(stage, view, e, camera, tick, index, p);
    }
    this.combat.resume();
    this.ejections.draw(
      this.combat.source(0.5),
      camera,
      e,
      !this.combat.level || overhead || !!camera.entrance,
    );
    this.combat.pause();
  }
  private activeCast(
    view: Mission,
    p: Player,
    tick: number,
    state: Motion,
    hero: DisplayHero,
    e: Environment,
  ) {
    const summon = view.snapshot.effects.findLast(
      (f) =>
        f.owner === p.id &&
        f.kind === 'summon' &&
        (f.cueKind === 'ability' || f.ultimate != null) &&
        (f.casterSlot == null || f.casterSlot === p.active) &&
        f.start <= tick &&
        f.end > tick,
    );
    state.casting.progress = state.ultimatePose.progress = 1;
    if (!summon || view.overhead || e.still || p.state !== 'alive') return summon;
    const skill = summon.ultimate ?? summon.ability;
    const ultimate = summon.ultimate != null && summon.ultimate === p.deck[p.active].ultimate;
    if (p.id === view.me && ultimate) e.mood = castLight(e.mood, eventTime(summon, tick), e.flash);
    const progress = clamp((tick - summon.start) / (summon.ultimate == null ? 15 : 24));
    if (
      skill != null &&
      abilities[skill]?.classId === hero.classId &&
      (!abilities[skill].ultimate || (ultimate && arcanistSkill(skill)))
    ) {
      state.casting.ability = skill;
      state.casting.progress = progress;
    } else if (ultimate) {
      state.ultimatePose.id = p.deck[p.active].ultimate;
      state.ultimatePose.progress = progress;
    }
    return summon;
  }
  private drawPlayer(
    stage: Stage,
    view: Mission,
    e: Environment,
    camera: Director,
    tick: number,
    index: number,
    p: Player,
  ) {
    const snap = view.snapshot,
      h = p.deck[p.active],
      scene = camera.layout,
      overhead = !!view.overhead;
    const self = p.id === view.me;
    const hero = displayHero(h),
      spec = weapons[hero.weapon ?? 0];
    const state = this.playerMotion(p, index, snap);
    const release = self ? camera.release : state.release;
    const yaw = self ? (view.yaw ?? p.yaw) : p.yaw;
    if (!self) trackPeer(state, p, snap, e);
    const speed = advanceStride(state, p, yaw, e.dt);
    const reload = this.reloadProgress(state, h.reload, !!spec?.reload);

    if (hiddenByCut(camera, p, self)) return;
    const visible = self ? camera.localOpacity : camera.foreground(point(p), 0.59, 1.926, 'peer');
    const near = self || hypot(...sub(point(p), camera.eye)) < 12;
    const surface = (x: number, z: number) => walkSurface(scene, snap.map, x, z, p.y);
    const level = surface(p.x, p.z);
    const shadow = ground(scene, p, 0.016);
    if (p.grounded) shadow[1] = max(shadow[1] - 0.016, level) + 0.008;
    const feet = p.grounded ? clamp(level - p.y, -0.034, 0.082) : 0;

    lowerWeapon(view, e, state, p, release, self, !!spec?.melee);
    contact(
      stage,
      shadow,
      p.riding != null ? 0.69 : 0.593,
      0.511 / (1 + max(0, p.y - level)),
      p.riding != null ? 1.09 : 0.387,
      yaw,
    );
    const body = cutaway(stage, visible);
    const summon = this.activeCast(view, p, tick, state, hero, e);
    const model = poseHero(
      body,
      view,
      e,
      camera,
      index,
      p,
      state,
      release,
      hero,
      surface,
      feet,
      yaw,
      reload,
      near,
    );
    if (spec?.melee) attachSlam(p, model, release);
    if (summon) model.cast = summon.id;
    this.anchors.set(p.id, model);
    if (!overhead)
      this.drawEquipment(
        stage,
        body,
        visible,
        camera,
        view,
        e,
        index,
        p,
        model,
        hero,
        state,
        release,
        speed,
        yaw,
        near,
      );
  }
  private reloadProgress(state: Motion, ticks: number, canReload: boolean) {
    // Gear can shorten the animation. Measure the actual cooldown from its start.
    state.reloadTicks = ticks ? max(ticks, state.reloadTicks) : 0;
    return canReload && ticks ? clamp(1 - (ticks - this.subTick) / state.reloadTicks) : 0;
  }
  private playerMotion(p: Player, index: number, snap: Mission['snapshot']): Motion {
    const state = this.people.get(p.id) ?? {
      travel: new Traversal(),
      gait: index * 0.63,
      strafe: 0,
      speed: 0,
      release: new Discharge(),
      trails: new BladeTrails(),
      reloadTicks: 0,
      casting: { ability: 0, progress: 1 },
      ultimatePose: { id: 0, progress: 1 },
      lowered: snap.map === RegionId.Headquarters ? 1 : 0,
      x: p.x,
      z: p.z,
    };
    this.people.set(p.id, state);
    return state;
  }
  private drawEquipment(
    stage: Stage,
    body: Stage,
    visible: number,
    camera: Director,
    view: Mission,
    e: Environment,
    index: number,
    p: Player,
    model: Anchor,
    hero: DisplayHero,
    state: Motion,
    release: Discharge,
    speed: number,
    yaw: number,
    near: boolean,
  ) {
    const self = p.id === view.me,
      t = e.time;
    this.combat.resume();
    weaponCue(
      this.combat.source(self ? 0.5 : 0.25, visible, !self),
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
    this.combat.pause();
    if (p.rise && p.state === 'alive')
      levelSurge(
        body,
        camera,
        point(p),
        (view.snapshot.tick + this.subTick - p.rise.tick) / 30,
        p.rise.gains.some((g) => milestonesBetween(g.from, g.to) > 0),
        { low: e.low, still: e.still, clear: self && !!view.aiming },
      );
    if (p.state === 'alive')
      enchantment(
        body,
        camera,
        hero,
        point(p),
        t,
        e.low,
        false,
        speed,
        yaw + state.strafe,
        e.still,
        self && !!view.aiming,
      );
    // A companion keeps working at its spot while its hero is down.
    else if (!p.petPost) return;

    if (hero.pet) {
      const pet = hero.pet;
      const tick = view.snapshot.tick + this.subTick;
      const command = view.snapshot.effects.findLast(
        (f) =>
          f.owner === p.id &&
          f.kind === 'summon' &&
          f.pet === pet.kind &&
          f.casterSlot === p.active &&
          f.start <= tick &&
          f.end > tick,
      );
      model.petCast = p.connected ? command?.id : undefined;
      this.combat.resume();
      const cast = command && p.connected ? eventTime(command, tick) : undefined;
      if (p.petPost) {
        const { petPost: post } = p;
        const spot = visitPost(stage, e, camera, p, post, state, pet, hero, cast, tick);
        model.pet = spot;
        if (tick >= post.start) drawPost(this.combat.traversal(self, post.start), pet.kind, post, tick, spot);
      } else
        model.pet = followHero(
          stage,
          view,
          e,
          camera,
          index,
          p,
          state,
          pet,
          yaw,
          near,
          cast,
          this.combat.source(0.35, 1, !self),
        );
      this.combat.pause();
    }
  }
}
type Player = Mission['snapshot']['players'][number];
type DisplayHero = ReturnType<typeof displayHero>;

function hiddenByCut(camera: Director, p: Player, self: boolean) {
  // Advance the gesture even when the actor is hidden by a camera cut.
  if (camera.entrance && camera.coversEntrance(point(p), 0.66, 1.97)) return true;
  if (camera.dialogueBlend > 0.175 && (self || hypot(...sub(point(p), camera.eye)) < 4.8)) return true;

  return false;
}
function lowerWeapon(
  view: Mission,
  e: Environment,
  state: Motion,
  p: Player,
  release: Discharge,
  self: boolean,
  melee: boolean,
) {
  const snap = view.snapshot,
    h = p.deck[p.active];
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
  else if (melee && !e.still && state.lowered > 0) {
    // Bring the blade in from a walk through town. Even a fast
    // opening attack must have both hands in place by the cut.
    state.lowered = max(0, min(state.lowered - 8 * e.dt, 1 - release.progress / 0.15, 1 - release.guard));
  } else state.lowered = 0;
}
function locomotion(
  state: Motion,
  p: Player,
  view: Mission,
  camera: Director,
  surface: (x: number, z: number) => number,
) {
  const riding = state.riding?.weight;
  const self = p.id === view.me;
  return {
    riding,
    surface: riding ? undefined : surface,
    lowered: riding ? 1 : state.lowered,
    pitch: riding ? 0 : self ? view.pitch : p.pitch,
    speed: riding ? 0 : state.speed,
    travel: riding ? undefined : self ? camera.travel : state.travel,
    jump: !riding && !p.grounded,
    step: state.gait,
    sidestep: riding ? 0 : state.strafe,
  };
}
function poseHero(
  body: Stage,
  view: Mission,
  e: Environment,
  camera: Director,
  index: number,
  p: Player,
  state: Motion,
  release: Discharge,
  hero: DisplayHero,
  surface: (x: number, z: number) => number,
  feet: number,
  yaw: number,
  reload: number,
  near: boolean,
): Anchor {
  const self = p.id === view.me,
    h = p.deck[p.active],
    snap = view.snapshot,
    t = e.time,
    overhead = !!view.overhead;
  if (p.riding != null && !state.riding) state.riding = new Riding();
  const root =
    state.riding?.sample(
      body,
      p,
      yaw,
      feet,
      state.speed,
      e,
      surface,
      near,
      snap.frontier ? terrainSeed(snap.frontier.land) : undefined,
    ) ?? T(p.x, p.y + feet, p.z, yaw);
  if (!state.riding?.weight) state.riding = undefined;
  return actor(body, root, hero, {
    ...locomotion(state, p, view, camera, surface),
    time: t + index * 0.757,
    battle: true,
    cast: state.casting.progress < 1 ? state.casting : undefined,
    ultimate: state.ultimatePose.progress < 1 ? state.ultimatePose : undefined,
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
    empty: emptyHand(p, snap.projectiles),
    down: p.state === 'down',
    detail: near && !e.low && !overhead ? 1 : 0,
  });
}
/** Share of the gap to close this frame. A lost companion snaps back, one that was sent out travels. */
function catchUp(state: Motion, p: Player, e: Environment) {
  if (!state.pet || e.still) return 1;
  const behind = hypot(...sub(state.pet, point(p)));
  if (behind < 2.4 || behind > 60) state.petAway = false;
  if (behind > 3.18 && !state.petAway) return 1;
  return 1 - Math.exp(-e.dt * (state.petAway ? 5.2 : 10.4));
}
function followHero(
  stage: Stage,
  view: Mission,
  e: Environment,
  camera: Director,
  index: number,
  p: Player,
  state: Motion,
  pet: NonNullable<DisplayHero['pet']>,
  yaw: number,
  near: boolean,
  cast: number | undefined,
  accents: Stage,
) {
  const self = p.id === view.me,
    scene = camera.layout,
    b = scene.bounds;
  const side = self && view.shoulder === -1 ? 1 : -1;
  const x = clamp(p.x + side * 0.989 * cos(yaw) - 0.32 * sin(yaw), -b + 0.44, b - 0.44);
  const z = clamp(p.z - side * 0.989 * sin(yaw) - 0.32 * cos(yaw), -b + 0.44, b - 0.44);
  const smooth = catchUp(state, p, e);
  const dest = lerp(state.pet ?? point(p), [x, p.y, z], smooth);
  const floor = groundAt(nearby(scene, dest[0], dest[2]), dest[0], dest[2], p.y + 0.683);
  const water = waterAt(nearby(scene, dest[0], dest[2]), dest[0], dest[2]);
  const height = max(floor, water ? water.y - 0.07 : 0, p.y - 0.339);
  dest[1] = max(floor, (state.pet?.[1] ?? height) + smooth * (height - (state.pet?.[1] ?? height)));
  const direction = state.petYaw ?? yaw;
  state.petYaw = direction + smooth * atan2(sin(yaw - direction), cos(yaw - direction));
  // Measure the smoothed companion, including turns around a stationary
  // player. A snap to a new spawn must not advance a whole stride.
  const travelled = state.pet && smooth < 1 ? hypot(dest[0] - state.pet[0], dest[2] - state.pet[2]) : 0;
  state.petDistance = smooth === 1 ? 0 : (state.petDistance ?? 0) + travelled;
  state.pet = dest;
  if (hypot(...sub(camera.eye, dest)) > 1.514 && !camera.coversEntrance(dest, 0.46, 1.22))
    return drawPet(
      stage,
      camera,
      e,
      dest,
      state.petYaw,
      pet,
      {
        floor: [dest[0], floor, dest[2]],
        scale: 0.731,
        hover: 0.784,
        phase: index * 0.662,
        distance: state.petDistance,
        speed: e.dt > 0 ? travelled / e.dt : 0,
        cast,
        detail: near && !e.low ? 1 : 0,
      },
      accents,
    );
}

/** Bring a companion to the spot it was sent to and keep it at work there. */
function visitPost(
  stage: Stage,
  e: Environment,
  camera: Director,
  p: Player,
  post: NonNullable<Player['petPost']>,
  state: Motion,
  pet: NonNullable<DisplayHero['pet']>,
  hero: DisplayHero,
  cast: number | undefined,
  tick: number,
): V {
  const goal = postPlace(pet.kind, post, e.time, !!e.still);
  const from = state.pet;
  const smooth = !from || e.still || !state.petAway ? 1 : 1 - Math.exp(-e.dt * 7.5);
  // The first frame away starts from the hero's side.
  const dest = from && !state.petAway && !e.still ? from : lerp(from ?? goal, goal, smooth);
  const x = from ? dest[0] - from[0] : 0,
    z = from ? dest[2] - from[2] : 0;
  const travelled = hypot(x, z);
  if (travelled > 0.004) {
    const aim = atan2(x, z),
      yaw = state.petYaw ?? aim;
    state.petYaw = yaw + (1 - Math.exp(-e.dt * 11)) * atan2(sin(aim - yaw), cos(aim - yaw));
  }
  state.petAway = true;
  state.pet = dest;
  state.petDistance = (state.petDistance ?? 0) + travelled;
  const yaw = state.petYaw ?? p.yaw;
  if (hypot(...sub(camera.eye, dest)) < 1.514 || camera.coversEntrance(dest, 0.46, 1.22)) return dest;
  const floor = groundAt(nearby(camera.layout, dest[0], dest[2]), dest[0], dest[2], post.y + 1);
  // The trickster wears its hero's shape once it stands at the spot.
  if (pet.kind === CompanionId.SpiritFox && hypot(...sub(dest, goal)) < 0.7 && tick < post.end - 4) {
    const near = hypot(...sub(camera.eye, dest)) < 12;
    actor(stage, T(...dest, yaw), hero, {
      time: e.time,
      battle: true,
      reducedMotion: !!e.still,
      detail: near && !e.low ? 1 : 0,
    });
    contact(stage, [dest[0], floor + 0.02, dest[2]], 0.593, 0.5, 0.387, yaw);
    return dest;
  }
  drawPet(stage, camera, e, dest, yaw, pet, {
    floor: [dest[0], floor, dest[2]],
    // Grow on the way there, so a small companion fills its new role.
    scale: 0.731 * postScale(pet.kind) ** clamp((tick - post.start) / 12),
    hover: 0.784,
    distance: state.petDistance,
    speed: e.dt > 0 ? travelled / e.dt : 0,
    cast: cast ?? 0.5 * clamp(1 - (post.end - tick) / 8),
    detail: hypot(...sub(camera.eye, dest)) < 14 && !e.low ? 1 : 0,
  });
  return dest;
}

function attachSlam(p: Player, model: Anchor, release: Discharge) {
  if (release.alt && release.progress && p.lastShot?.alt && p.lastShot.weapon === release.weapon)
    model.slam = { tick: p.lastShot.tick, progress: release.progress };
}
