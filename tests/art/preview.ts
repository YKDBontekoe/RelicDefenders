import { createRenderer, type View, type DisplayHero } from '../../apps/client/render/core/index';
import { liftHeight, liftTicks } from '../../packages/content/lifts';
import { indoorSiege } from '../../packages/content/indoor';
import { gearFinish } from '../../packages/progression/catalog';
import { layout, approachHeight, gradient, openingState } from '../../packages/content/layout';
const key = new URLSearchParams(location.search).get('scene') || 'camp';
const canvas = document.querySelector('canvas')!;
const lowEffects = key.includes('low'),
  reducedMotion = key.includes('still');
const yaw = key.includes('back') ? Math.PI - 0.235 : key.includes('side') ? Math.PI * 0.489 : undefined;
function menuRealm(key: string) {
  const index = key.match(/realm([0-5])/);
  if (!index) return;
  const secret = key.match(/secret(\d)?/);
  return {
    index: Number(index[1]),
    slide: key.includes('passage') ? 0.5 : 0,
    x: 0,
    y: 0,
    seed: 39,
    reaction: secret ? { age: 0.53, target: Number(secret[1] ?? 0) } : undefined,
  };
}
async function scene(key: string): Promise<View> {
  const id = Number(key.match(/\d+/)?.[0] ?? 0);
  const prestige = Number(key.match(/prestige(\d+)/)?.[1] ?? 0);
  const hero: DisplayHero = { classId: id % 6, ...(prestige && { prestige }) };
  if (key.startsWith('field')) return (await import('./field')).fieldScene(key, id);
  if (key.startsWith('arena') || key.startsWith('top') || key.startsWith('build') || key.startsWith('aim')) {
    const { initPhysics, Mission } = await import('../../packages/sim');
    const { classes, defenses } = await import('../../packages/content');
    await initPhysics();
    const ultimate = key.match(/ult(\d+)/);
    if (ultimate) {
      const remote = key.includes('remote');
      const snapshot = (await import('./ultimates')).ultimateScene(
        Number(ultimate[1]),
        Number(key.match(/age(\d+)/)?.[1] ?? 7),
        remote,
      );
      return {
        mode: 'mission',
        snapshot,
        me: remote ? 'peer' : 'caster',
        yaw: 0,
        pitch: -0.085,
        distance: 4.7,
        fov: 66,
        overhead: key.startsWith('top'),
      };
    }
    const map = id,
      classId = Number(key.match(/class(\d+)/)?.[1] ?? (key.includes('melee') ? 0 : 2));
    const m = new Mission({
      runId: 'art',
      seed: 714,
      map,
      mode: map === 10 ? 7 : key.includes('indoor') ? indoorSiege : 0,
      difficulty: 0,
      modifiers: [],
    });
    m.join('me', 'Player', [
      {
        id: 'p',
        name: 'Player',
        classId,
        level: 12,
        weapons: classes[classId].weapons.map((id) => ({ id })),
        defenses: [0, 1, 2, 3].map((id) => ({ id })),
        abilities: [0, 1, 2, 3].map((id) => ({ id })),
        ultimate: { id: 24 },
      },
    ]);
    const snapshot = m.snapshot();
    m.dispose();
    const { exhibitEnemy, exhibitTower } = await import('../../apps/client/render/world/exhibits');
    snapshot.state ^= Number(key.includes('alt'));
    const arena = layout(map, 714, snapshot.state, snapshot.config.mode);
    if (key.includes('stress')) {
      // Draw a consistent, intentionally crowded synthetic snapshot. These are
      // visual fixtures, independent of the per-mode caps on enemies and DU.
      const clash = key.includes('clash');
      for (let j = 0; j < 120; j++) {
        const mob = exhibitEnemy(clash ? j % 2 : j % 20, false);
        mob.id = 200 + j;
        mob.x = ((j % 11) - 5) * 1.432 + Math.cos(j * 2.7) * 0.382;
        mob.z = (clash ? -8.471 : -1.73) + Math.floor(j / 11) * (clash ? 1.188 : 1.415);
        mob.y = approachHeight(arena, mob.x, mob.z) + (mob.flying ? 1.39 : 0);
        mob.elite = j % 9 === 1;
        snapshot.enemies.push(mob);
      }
      for (let j = 0; j < 24; j++) {
        const tower = exhibitTower(j, 0, (j % 5) + 1, j % 8);
        tower.x = (j % 2 ? -1 : 1) * (2.9 + ((j >> 1) % 4) * 1.793);
        tower.z = -4.18 + Math.floor(j / 8) * 4.382;
        tower.y = approachHeight(arena, tower.x, tower.z);
        tower.id = 200 + j;
        snapshot.towers.push(tower);
      }
      for (let j = 0; j < 4; j++) {
        const peer = j ? structuredClone(snapshot.players[0]) : snapshot.players[0];
        if (j) {
          peer.id = 'peer' + j;
          peer.x = [0, 3, -2.91, 5.6][j];
          peer.z = -6.581;
          peer.vx = j === 2 ? -2 : 1;
          peer.vz = 4.2;
          snapshot.players.push(peer);
        }
        const actor = peer.deck[0];
        actor.classId = [2, 0, 1, 4][j];
        actor.weapons[0] = classes[actor.classId].weapons[0];
        actor.pet = [2, 0, 3, 7][j];
        actor.stage = j % 3;
      }
      snapshot.phase = 'combat';
      snapshot.tick = 83;
    }
    if (key.includes('horde')) {
      // March hundreds of enemies up the field, thinning out with distance.
      const count = Number(key.match(/horde(\d+)/)?.[1] ?? 300);
      await (await import('../../apps/client/render/core/crowd')).loadSimplifier();
      for (let j = 0; j < count; j++) {
        const mob = exhibitEnemy(j % 20, false, Math.PI);
        mob.id = 200 + j;
        const row = Math.floor(j / 15);
        mob.x = ((j % 15) - 7) * 1.6 + Math.cos(j * 2.7) * 0.5;
        mob.z = -2 + (row * 40) / (count / 15) + Math.sin(j * 1.9) * 0.6;
        mob.y = approachHeight(arena, mob.x, mob.z) + (mob.flying ? 1.39 : 0);
        snapshot.enemies.push(mob);
      }
      snapshot.phase = 'combat';
      snapshot.tick = 83;
    }
    if (key.includes('pack')) {
      for (let j = 0; j < 20; j++) {
        const mob = exhibitEnemy(j, false);
        mob.id = 41 + j;
        mob.x = ((j % 6) - 2.5) * 1.739;
        mob.z = 1.84 + Math.floor(j / 6) * 3.11;
        snapshot.enemies.push(mob);
      }
      for (let j = 0; j < 5; j++) {
        const tower = exhibitTower([0, 2, 6, 9, 13][j], 0, j + 1, j % 2);
        tower.x = (j < 2 ? -1 : 1) * (3.1 + (j % 3) * 1.77);
        tower.z = -3.48;
        tower.id = j + 1;
        snapshot.towers.push(tower);
      }
      snapshot.phase = 'combat';
      snapshot.tick = 83;
      snapshot.effects = [
        {
          id: 34,
          x: 1.41,
          y: 0,
          z: -1.71,
          kind: 'wedge',
          radius: 2.33,
          element: 0,
          start: 60,
          end: 98,
          hostile: true,
          to: { x: 1.71, y: 0, z: -5.28 },
        },
        {
          id: 35,
          x: -2.17,
          y: 0.45,
          z: -2.322,
          kind: 'explosion',
          radius: 1.851,
          element: 1,
          start: 79,
          end: 98,
          hostile: false,
        },
        {
          id: 36,
          x: 4.877,
          y: 1,
          z: -3.48,
          kind: 'bolt',
          radius: 0.114,
          element: 3,
          start: 80,
          end: 92,
          hostile: false,
          to: { x: 4.34, y: 0.76, z: 1.841 },
        },
        {
          id: 37,
          x: 0,
          y: 1.35,
          z: -8,
          kind: 'shot',
          radius: 0.074,
          element: 0,
          start: 82,
          end: 91,
          hostile: false,
          owner: 'me',
          to: { x: 1.68, y: 0.681, z: 2.84 },
        },
      ];
    }
    if (key.includes('intro')) {
      const [gate, next] = arena.lanes[Number(key.match(/lane(\d+)/)?.[1] ?? 0)];
      const yaw = Math.atan2(next.x - gate.x, next.z - gate.z);
      const boss = { ...exhibitEnemy(map, true, yaw), ...gate, id: 133 };
      if (boss.flying) boss.y += 3.2;
      snapshot.enemies.push(boss);
      snapshot.bossIntro = Number(key.match(/intro(\d+)/)?.[1] ?? 58);
      snapshot.phase = 'combat';
      snapshot.tick = 90 - snapshot.bossIntro;
      snapshot.effects.push({
        ...gate,
        id: 134,
        kind: 'portal',
        radius: 3.2,
        element: 0,
        start: 0,
        end: 90,
        hostile: true,
      });
      for (const [j, side] of [0.19, 1.15, -3.38, 4.06].entries()) {
        const x = gate.x + Math.cos(yaw) * side + Math.sin(yaw) * (j + 1.75);
        const z = gate.z - Math.sin(yaw) * side + Math.cos(yaw) * (j + 1.75);
        snapshot.enemies.push({
          ...exhibitEnemy([8, 1, 3, 7][j], false, yaw),
          id: 135 + j,
          x,
          y: approachHeight(arena, x, z),
          z,
        });
      }
    } else if (key.includes('boss')) {
      const mob = exhibitEnemy(map, true);
      mob.id = 133;
      mob.tell = 26;
      mob.x = 1.416;
      mob.z = -1.873;
      snapshot.enemies.push(mob);
      snapshot.phase = 'combat';
    }
    let look = yaw,
      pitch = -0.145;
    const me = snapshot.players[0];
    if (key.includes('horde')) {
      // Look over the front ranks from a wall walk.
      Object.assign(me, { y: 5.5, z: -9 });
      pitch = -0.33;
    }
    if (key.includes('crossfire')) {
      // Another player's rounds pass across the shoulder at about one
      // metre from the lens. The nearest lever is two metres in front of it.
      look = -0.622;
      pitch = 0.086;
      const lever = arena.switches[0];
      const relative = (x: number, y: number, z: number) => ({
        x: lever.x + (x - 0.452) * Math.cos(look!) + (z - 2.016) * Math.sin(look!),
        y,
        z: lever.z + (z - 2.016) * Math.cos(look!) - (x - 0.452) * Math.sin(look!),
      });
      Object.assign(me, relative(-0.87, 0, 4.69));
      me.deck[0].pet = 0;
      snapshot.tick = 83;
      snapshot.phase = 'combat';
      for (const [j, z] of [1.13, 3.98, 7.23].entries()) {
        const y = 1.218 + z * 0.017;
        snapshot.effects.push({
          ...relative(4.213, y, z - 0.477),
          id: 314 + j,
          kind: key.includes('beam') ? 'beam' : 'shot',
          radius: key.includes('beam') ? 0.14 : 0.055,
          element: 0,
          start: 83,
          end: 87,
          hostile: false,
          to: relative(-4.561, y + 0.006, z + 0.538),
        });
      }
    }
    const housing: Partial<Extract<View, { mode: 'mission' }>> = {};
    if (map === 10) {
      if (key.includes('greeting')) {
        me.x = 3.387;
        me.z = -5.87;
        look = 0.033;
        pitch = -0.141;
      }
      const scene = layout(10);
      const room = key.match(/hall(\d+)/)?.[1];
      if (room) {
        const p = scene.npcs[Number(room)];
        if (key.includes('talk')) housing.talkingTo = Number(room);
        look = Math.abs(p.x) > Math.abs(p.z) ? (Math.sign(p.x) * Math.PI) / 2 : p.z < 0 ? Math.PI : 0;
        me.x = p.x - Math.sin(look) * (key.includes('entry') ? -0.31 : 2.319);
        me.z = p.z - Math.cos(look) * (key.includes('entry') ? -0.31 : 2.319);
        pitch = -0.034;
      }
      if (key.includes('gatehouse')) {
        me.z = 10.2;
        pitch = 0.052;
      }
      if (key.includes('throne')) {
        me.z = 38.75;
        pitch = 0.12;
      }
      if (key.includes('gallery')) {
        me.z = 35;
        me.y = 4.85;
        pitch = -0.15;
      }
      const theme = Number(key.match(/theme(\d)/)?.[1] ?? 0),
        light = Number(key.match(/light(\d)/)?.[1] ?? 1);
      const weather = Number(key.match(/weather(\d)/)?.[1] ?? 0);
      const decorated = key.includes('full');
      housing.home = {
        theme,
        light,
        weather,
        music: 0,
        secrets: [],
        rooms: Array.from({ length: 12 }, (_, i) => i % 4),
        decor: decorated
          ? Array.from({ length: 12 }, (_, kind) => ({
              id: String(kind),
              kind,
              x: ((kind % 6) - 2.5) * 2.34,
              y: 0,
              z: kind < 6 ? -4.267 : 0.554,
              yaw: Math.PI,
              variant: kind % 4,
            }))
          : [],
      };
      if (decorated || key.includes('pets')) {
        housing.pets = Array.from({ length: 15 }, (_, kind) => ({
          kind,
          stage: kind % 3,
          rare: kind === 7,
          accessory: kind % 4,
        }));
        housing.residents = Array.from({ length: 16 }, (_, i) => ({ classId: i % 6 }));
      }
      if (key.includes('plot'))
        housing.decorPreview = {
          id: '',
          x: -5,
          y: 0,
          z: 1,
          kind: 4,
          variant: 1,
          yaw: Math.PI,
          valid: !key.includes('bad'),
        };
    }
    if (key.includes('pet')) {
      me.deck[0].pet = Number(key.match(/pet(\d+)/)?.[1] ?? 0);
      me.deck[0].stage = 2;
    }
    const rank = key.match(/prestige(\d+)/)?.[1];
    if (rank) for (const p of snapshot.players) p.deck[0].prestige = Number(rank);
    if (key.includes('run')) me.vz = 8.23;
    if (key.includes('walk')) me.vz = 5.5;
    if (key.includes('attack')) me.deck[0].fire = 5;
    if (key.includes('stairs') || key.includes('upper')) {
      const step = arena.solids.find((s) => s.approach === 'steps') ?? arena.solids.find((s) => s.grade);
      if (!step) throw Error('Missing approach on map ' + map);
      const axis = step.grade?.axis ?? 'z';
      const span = axis === 'x' ? step.w : step.d;
      const sign = Math.sign(gradient(step));
      const upper = key.includes('upper');
      const offset = upper ? span * 0.382 : -span * 0.5 + (key.includes('mid') ? 2.414 : -2.762);
      me.x = step.x;
      me.z = step.z;
      me[axis] += offset * sign;
      me.y = approachHeight(arena, me.x, me.z);
      look = (axis === 'x' ? Math.PI / 2 : 0) + (sign < 0 ? Math.PI : 0) + (upper ? 0.03 : 0.021);
      pitch = upper ? 0.211 : 0.241;
    }
    if (key.includes('bridge')) {
      const span = arena.solids.findLast((s) => s.approach === 'crossing')!;
      me.x = span.x;
      me.z = span.z - span.d * 0.5 - (key.includes('mid') ? -1.447 : 2.688);
      me.y = approachHeight(arena, me.x, me.z);
      look = -0.151;
      pitch = -0.229;
    }
    if (key.includes('water')) {
      me.x = -0.416;
      me.z = -1.38;
      look = 0.331;
      pitch = -0.242;
    }
    if (key.includes('slate')) {
      me.x = 0.211;
      me.z = 10.48;
      look = -0.314;
      pitch = -0.142;
    }
    if (key.includes('ground')) {
      me.x = 0.02;
      me.z = -7.412;
      look = -0.014;
      pitch = -0.621;
    }
    if (key.includes('grade')) {
      const steps = arena.solids.filter((s) => s.grade);
      const n = Number(key.match(/grade(\d+)/)?.[1] ?? 0);
      const q = steps[n];
      if (!q?.grade) throw Error('Grade ' + n + ' is missing from map ' + map);
      const sign = Math.sign(q.grade.high - q.grade.low) * (key.includes('down') ? -1 : 1);
      const dx = q.grade.axis === 'x' ? sign : 0,
        dz = q.grade.axis === 'z' ? sign : 0;
      me.x = q.x - dx * q.w * 0.198;
      me.z = q.z - dz * q.d * 0.198;
      look = Math.atan2(dx, dz);
      pitch = key.includes('down') ? -0.556 : 0.036;
      if (key.includes('sidegrade')) {
        me.x = q.x + dz * (q.w / 2 + 6);
        me.z = q.z - dx * (q.d / 2 + 6);
        look = Math.atan2(-dz, dx);
        pitch = -0.07;
      }
      me.y = approachHeight(arena, me.x, me.z);
    }
    if (key.includes('outpost')) {
      const lane = arena.lanes[Number(key.match(/outpost(\d+)/)?.[1] ?? 0)];
      const target = lane[key.includes('turn') ? Math.floor(lane.length / 4) : 1];
      const p = lane[0];
      const angle = Math.atan2(target.x - p.x, target.z - p.z);
      me.x = p.x + Math.sin(angle) * 2;
      me.z = p.z + Math.cos(angle) * 2;
      me.y = approachHeight(arena, me.x, me.z);
      look = angle;
      pitch = -0.335;
    }
    if (key.includes('vista')) {
      if (map === 4) {
        me.x = 10.6;
        me.z = 19.2;
        me.y = approachHeight(arena, me.x, me.z);
        look = 1.27;
        pitch = -0.349;
      }
      if (map === 3) {
        me.x = -11;
        me.z = -6;
        me.y = 0;
        look = 0.19;
        pitch = 0.296;
      }
      if (map === 6) {
        me.x = 19.33;
        me.z = -10.64;
        me.y = 4.8;
        look = 1.316;
        pitch = -0.263;
      }
    }
    if (key.includes('bank')) {
      const [x, z, facing, tilt] = [
        [-8.5, 4.7, 0.04, 0.038],
        [-5.7, -12, 1.56, 0.092],
        [18, -0.34, 0.005, 0.035],
        [-18.5, 14.4, Math.PI, 0.093],
        [10, 23, -3.05, -0.265],
      ][map];
      me.x = x;
      me.z = z;
      me.y = approachHeight(arena, x, z);
      look = facing;
      pitch = tilt;
    }
    if (key.includes('western')) {
      me.x = -4.89;
      me.z = 13.748;
      me.y = approachHeight(arena, me.x, me.z);
      look = -1.539;
      pitch = -0.162;
    }
    if (key.includes('east')) {
      me.x = 9.417;
      me.z = -4.911;
      look = 1.583;
      pitch = -0.153;
    }
    if (map === 8 && key.includes('cage')) {
      const travel = Number(key.match(/cage(\d+)/)?.[1] ?? 0);
      snapshot.state = 1;
      snapshot.liftStep = Math.min(liftTicks, travel);
      if (key.includes('ride')) {
        Object.assign(me, { x: 10, y: liftHeight(10, snapshot.liftStep), z: -0.2 });
        look = 0.051;
        pitch = -0.156;
      } else {
        Object.assign(me, { x: 3.2, y: 0, z: -8.113 });
        look = 0.77;
        pitch = 0.136;
      }
    }
    if (key.includes('belfry')) {
      Object.assign(me, { x: -3.1, y: 0, z: 8.7 });
      look = 0.438;
      pitch = 0.034;
    }
    if (map !== 10 && key.includes('gatehouse')) {
      Object.assign(me, { x: -16.3, y: 0, z: -6.9 });
      look = -3.094;
      pitch = 0.104;
    }
    if (key.includes('terrace')) {
      Object.assign(me, { x: -11.1, y: 4.55, z: 5.86 });
      look = -0.472;
      pitch = -0.04;
    }
    if (key.includes('reliccourt')) {
      Object.assign(me, { x: 3.8, y: 0, z: -7.3 });
      look = -1.32;
      pitch = 0.016;
    }
    const weapon = Number(key.match(/turret(\d+)/)?.[1] ?? 2);
    const tier = Number(key.match(/tier(\d+)/)?.[1] ?? 1);
    const ghost = key.startsWith('build')
      ? {
          x: -1.1,
          y: 0,
          z: -4.38,
          kind: weapon,
          tier,
          branch: 1,
          evolution: 3,
          yaw: 0.227,
          range: defenses[weapon].range,
          arc: (defenses[weapon].arc * Math.PI) / 180,
          valid: !key.includes('bad'),
        }
      : undefined;
    if (ghost && key.includes('stairs')) {
      ghost.x = me.x + Math.sin(look ?? 0) * 4.452;
      ghost.z = me.z + Math.cos(look ?? 0) * 4.452;
      ghost.y = approachHeight(arena, ghost.x, ghost.z);
    }
    if (ghost && key.includes('bridge')) {
      ghost.x = me.x;
      ghost.z = me.z + 3.711;
      ghost.y = approachHeight(arena, ghost.x, ghost.z);
    }
    return {
      mode: 'mission',
      snapshot,
      ghost,
      me: 'me',
      overhead: key.startsWith('top'),
      aiming: key.startsWith('aim'),
      building: key.startsWith('build'),
      pitch,
      distance: 4.7,
      fov: 66,
      yaw: look,
      ...housing,
    };
  }
  if (key.startsWith('title')) return { mode: 'title', realm: menuRealm(key) };
  if (key.startsWith('campfour'))
    return {
      mode: 'camp',
      realm: menuRealm(key),
      heroes: [{ classId: 2, pet: { kind: 1 } }, { classId: 0 }, { classId: 1 }, { classId: 3 }],
      selected: 0,
    };
  if (key.startsWith('camp'))
    return {
      mode: 'camp',
      realm: menuRealm(key),
      heroes: [id % 6, (id + 1) % 6, (id + 2) % 6, (id + 3) % 6].map((classId, i) =>
        key.includes('solo') && i > 0
          ? null
          : { classId, pet: key.includes('pet') ? { kind: [2, 0, 3, 4][i], stage: i % 3 } : undefined },
      ),
      selected: 0,
    };
  if (key.startsWith('scout'))
    return {
      mode: 'world',
      selected: id,
      yaw,
      scout: {
        activity: key.includes('indoor') ? indoorSiege : 0,
        gate: Number(key.match(/lane(\d+)/)?.[1] ?? -1),
        state: openingState(id) ^ Number(key.includes('alt')),
        survival: key.includes('survival'),
      },
      center: 0.5,
    };
  if (key.startsWith('world')) return { mode: 'world', selected: id, yaw };
  for (const kind of [
    'pet',
    'boss',
    'enemy',
    'defense',
    'weapon',
    'equipment',
    'decor',
    'map',
    'rune',
    'armor',
  ] as const) {
    if (key.startsWith(kind))
      return {
        mode: 'inspect',
        kind,
        id,
        yaw,
        hero,
        tier: Number(key.match(/tier(\d+)/)?.[1] ?? 1),
        variant: Number(key.match(/variant(\d+)/)?.[1] ?? 0),
        stage: key.includes('grown') ? 2 : 0,
        rare: key.includes('rare'),
      };
  }
  const held = key.match(/held(\d+)/);
  if (held) {
    hero.weapon = Number(held[1]);
    hero.finish = gearFinish(Number(key.match(/tier(\d+)/)?.[1] ?? 0));
  }
  if (key.includes('pet')) hero.pet = { kind: Number(key.match(/pet(\d+)/)?.[1] ?? 0) };
  return { mode: 'hero', hero, yaw, closeup: key.includes('portrait') };
}
async function preview() {
  const started = performance.now();
  const p = await createRenderer(canvas, undefined, !key.includes('single'));
  const bootMs = performance.now() - started;
  let n = 0;
  const tour = key.includes('tour')
    ? [
        'title',
        'camp0pet',
        'portrait2',
        'hero5',
        'boss8',
        'armor6',
        'world9',
        'arena0packboss',
        'top0packboss',
        'arena10full',
        'arena10hall9talk',
        'arena10hall1talk',
        'build0',
        'arena0stressboss',
        'camp0solopet',
      ]
    : [key];
  // Use a fixed resolution just above 1 to bypass the renderer's auto
  // supersampling for compact portraits. Capture the warmed, stationary pose.
  const plate = key.includes('stillplate');
  const views = await Promise.all(
    tour.map(async (sceneKey) => ({
      ...(await scene(sceneKey)),
      lowEffects,
      reducedMotion,
      ...(plate && { scale: 1.01 }),
    })),
  );
  const walk = key.includes('walk');
  if (key.includes('shoulder') && views[0].mode === 'mission')
    (await import('./shoulder')).shoulderFixture(views[0], key);
  const fire =
    key.includes('salvo') && views[0].mode === 'mission'
      ? (await import('./firing')).firingSequence(views[0], key)
      : undefined;
  const run =
    views[0].mode === 'mission' && (key.includes('run') || walk)
      ? layout(views[0].snapshot.map, 714, views[0].snapshot.state, views[0].snapshot.config.mode)
      : null;
  const profile = key.includes('measure'),
    resize = key.includes('resize');
  const times: number[] = [],
    cpu: number[] = [],
    gpu: number[] = [];
  let last = 0;
  const stalls: { frame: number; cpu: number; interval: number; batches?: unknown; geometryMB?: unknown }[] =
    [];
  function range(values: number[]) {
    const sorted = values.slice().sort((a, b) => a - b);
    return [0.5, 0.95, 0.99].map((k) => Number((sorted[Math.floor(k * sorted.length)] || 0).toFixed(3)));
  }
  function frame() {
    const view = views[Math.min(views.length - 1, Math.floor(n / 21))];
    if (view.mode === 'mission' && view.snapshot.map === 10) view.snapshot.tick = Math.floor(n / 2);
    if (view.mode === 'mission' && run) {
      const actor = view.snapshot.players[0];
      actor.z += actor.vz / 60;
      actor.y = approachHeight(run, actor.x, actor.z);
      if (walk) view.yaw = Math.sin(n / 27) * 0.81;
    }
    if (resize) {
      const ratio = n < 18 ? 1 : n < 33 ? 0.71 : n < 51 ? 0.94 : 1;
      canvas.style.width = innerWidth * ratio + 'px';
      canvas.style.height = innerHeight * ratio + 'px';
      if (view.mode === 'mission') view.overhead = n > 24 && n < 47;
    }
    fire?.(n);
    const time = performance.now();
    p.frame(view);
    // Terrain arrives from a worker. Count only frames that can show it.
    if (p.loading) return void requestAnimationFrame(frame);
    if (profile && run) {
      const cpu = performance.now() - time;
      if (n > 1 && (cpu > 7 || time - last > 22)) {
        const stats = p.stats();
        stalls.push({
          frame: n,
          cpu: +cpu.toFixed(2),
          interval: +(time - last).toFixed(2),
          batches: 'batches' in stats ? stats.batches : undefined,
          geometryMB: 'geometryMB' in stats ? stats.geometryMB : undefined,
        });
      }
    }
    if (profile && n >= 47) {
      times.push(time - last);
      cpu.push(performance.now() - time);
      gpu.push(p.stats().gpuMs);
    }
    last = time;
    if (++n === (profile ? 227 : resize ? 76 : plate ? 3 : views.length * 21 + (fire?.extraFrames ?? 0))) {
      const result = { ...p.stats(), bootMs: Math.round(bootMs) };
      if (profile)
        console.log(
          'METRICS',
          JSON.stringify({
            samples: times.length,
            frameMs: range(times),
            cpuMs: range(cpu),
            gpuMs: range(gpu),
            stalls,
            fps: Math.round((1000 * times.length) / times.reduce((a, b) => a + b, 0)),
          }),
        );
      if (resize && (result.width !== innerWidth || result.height !== innerHeight))
        throw Error('Unexpected game surface size after resize');
      if (key.includes('fallback') && (result.model !== 'generated' || result.surface !== 'generated'))
        throw Error('Missing local asset fallback');
      if (!key.includes('fallback') && (result.model !== 'meshopt' || result.surface !== 'ktx2'))
        throw Error('Compressed assets failed to load');
      // A software adapter leaves the page's own screenshot black.
      (window as { plate?: string }).plate = canvas.toDataURL('image/png').split(',')[1];
      console.log('READY', JSON.stringify(result));
      if (fire || plate) return;
      const pins = view.mode === 'camp' ? p.campPins() : view.mode === 'world' ? p.worldPins() : null;
      if (pins)
        console.log(
          'PINS',
          JSON.stringify(
            pins.map((q) => [Math.round((q.x / innerWidth) * 100), Math.round((q.y / innerHeight) * 100)]),
          ),
        );
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
if (key.startsWith('cast-')) await import('./cast');
else if (key.startsWith('row') || key.startsWith('close')) await import('./actors');
else if (key.startsWith('zoo')) await import('./gallery');
else if (key.startsWith('models')) await import('./models');
else if (key.startsWith('fortifications')) await import('./defenses');
else if (key.startsWith('bestiary')) await import('../sim.gallery');
else await preview();
