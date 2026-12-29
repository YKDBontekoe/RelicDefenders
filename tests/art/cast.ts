/** Matched turnarounds and motion samples using the actual game rigs.
 * e.g. cast-hero0-count3, cast-pet2-run-t60, cast-staff1-face-side.
 * t is in sixtieths of a second. Stop on the requested frame for capture. */
import { enemyById, maps } from '../../packages/content';
import { actor } from '../../apps/client/render/actors/actors';
import { bodyScale } from '../../apps/client/render/actors/costumes';
import { SpeciesId, defaultAppearance } from '../../packages/progression/catalog';
import { staff } from '../../apps/client/render/actors/portraits';
import { staffModel } from '../../apps/client/render/actors/uniforms';
import { drawEnemy } from '../../apps/client/render/bestiary/bestiary';
import { drawPet } from '../../apps/client/render/companions/companions';
import { Director } from '../../apps/client/render/core/camera';
import { makePipeline, DAY, type Stage } from '../../apps/client/render/core/pipeline';
import { cross, Mat, PI, T, unit } from '../../apps/client/render/core/sculpt';
import { visitorPose } from '../../apps/client/render/world/errands';
import { exhibitEnemy } from '../../apps/client/render/world/exhibits';
import { staffPose } from '../../apps/client/render/world/people';
import { cast, visitorModel } from '../../apps/client/render/world/trades';

const key = new URLSearchParams(location.search).get('scene')!;
const [, kind, index] = key.match(/^cast-(hero|pet|foe|boss|staff|visitor)(\d+)/)!;
const count = Number(key.match(/count(\d+)/)?.[1] ?? 1);
const still = key.includes('still');
const time = Number(key.match(/-t(\d+)/)?.[1] ?? 96) / 60;
const run = key.includes('run');
const low = key.includes('low');
const close = key.includes('face');
const room = key.includes('wide');
const strike = Number(key.match(/-strike(\d+)/)?.[1] ?? 0) / 100;
const angle = key.includes('front')
  ? PI - 0.087
  : key.includes('back')
    ? 0.26
    : key.includes('side')
      ? PI / 2
      : PI - 0.29;
const canvas = document.querySelector('canvas')!;
const stage = await makePipeline(canvas, undefined, key.includes('msaa'));
const camera = new Director();
const aspect = innerWidth / innerHeight;
const beast = kind === 'boss' || kind === 'foe';
const eyes = key.includes('-eyes');
const spacing = eyes
  ? 0.387
  : close
    ? room
      ? 0.728
      : 0.54
    : beast
      ? key.includes('spread')
        ? 4.12
        : 2.45
      : kind === 'pet'
        ? 2.66
        : room
          ? 2.056
          : 1.53;
const span = Math.max(
  eyes ? 0.382 : close ? (room ? 0.632 : 0.53) : beast ? 2.88 : room ? 2.61 : 2.34,
  (count * spacing) / aspect,
);
const focus = close ? 1.636 : room ? 1.157 : kind === 'pet' ? 0.86 : 1.02;
const distance = Math.max(2.4, span * 2.1, count * spacing * 1.31);
camera.eye = [0, focus + distance * 0.094, -distance];
camera.forward = unit([0, -0.094, 1]);
camera.up = cross(camera.forward, camera.right);
camera.fov = 2 * Math.atan((0.5 * span) / distance);
camera.width = innerWidth;
camera.height = innerHeight;
camera.shadowExtent = Math.max(2, count * spacing * 0.6);
camera.shadowOrigin = [0, focus, 0];
const env = {
  camera,
  time,
  dt: 1 / 60,
  low,
  still,
  resolution: 1,
  mood: {
    ...DAY,
    sun: unit([-0.65, 0.77, -0.57]),
    key: [1.01, 0.81, 0.65] as [number, number, number],
    horizon: [0.115, 0.146, 0.233] as [number, number, number],
    zenith: [0.022, 0.037, 0.093] as [number, number, number],
    near: 30,
    clouds: 0,
  },
};
// Isolate the head in portrait sheets so a neighbour's bow or sword
// cannot cross the face. Full body and in-game scenes include equipment.
const portrait: Stage = {
  light: stage.light,
  draw(key, ...args) {
    if (key.startsWith('hero')) stage.draw(key, ...args);
  },
};
function pose(id: number, x: number) {
  const scale = 1.156;
  const yaw = angle + Math.atan2(x, distance);
  const detail = low ? 0 : kind === 'visitor' ? 1 : 2;
  if (kind === 'hero') {
    const appearance = defaultAppearance(id);
    const ancestry = key.match(/species(\d+)/);
    if (ancestry) appearance.species = Number(ancestry[1]);
    const cut = key.match(/-hair(\d+)/);
    if (cut) appearance.hair = Number(cut[1]);
    const y = close
      ? focus * (1 - bodyScale(appearance, id).height) -
        (room ? (appearance.species === SpeciesId.Beastfolk ? 0.054 : 0.014) : 0)
      : 0;
    actor(
      close ? portrait : stage,
      T(x, y, 0, yaw),
      { classId: id, appearance },
      {
        time,
        battle: run || !!strike,
        strike,
        kick: strike,
        jump: key.includes('jump'),
        celebrate: key.includes('cheer'),
        reducedMotion: still,
        speed: run ? 6.4 : 0,
        step: time * 10,
        detail,
      },
    );
  } else if (kind === 'pet') {
    drawPet(
      stage,
      camera,
      env,
      [x, 0, 0],
      yaw,
      {
        kind: id,
        stage: Number(key.match(/age(\d)/)?.[1] ?? 2),
        rare: key.includes('rare'),
        accessory: Number(key.match(/-gear(\d+)/)?.[1] ?? 0),
      },
      { scale, hover: 0.23, speed: run ? 4 : 0, cast: strike, detail },
    );
  } else if (beast) {
    const boss = kind === 'boss';
    const mob = exhibitEnemy(id, boss, yaw);
    mob.x = x;
    if (key.includes('tell') || run) mob.id = id + 1;
    const tell = key.includes('tell');
    mob.tell = tell ? 18 : 0;
    mob.phase = Number(key.match(/phase(\d+)/)?.[1] ?? 0);
    const template = boss ? maps[id] : enemyById[id];
    const options = {
      inspect: !(low || run || tell || mob.phase),
      scale: 1.77 / (template?.height ?? 1.8),
      step: run ? time * 6 : undefined,
    };
    if (tell) {
      // The wind-up is integrated over successive observations of the same
      // opponent. Warm the pose cache without submitting the intermediate mesh.
      const warmup: Stage = { draw() {}, light() {} };
      for (let i = 12; i > 0; i--)
        drawEnemy(warmup, mob, { ...env, time: time - i * env.dt }, camera, options);
    }
    drawEnemy(stage, mob, env, camera, options);
  } else {
    const visitor = kind === 'visitor';
    const a = visitor ? cast[id] : staff[id];
    const y = close ? focus * (1 - a.height) : 0;
    const root = T(x, y, 0, yaw, 0, 0, a.width, a.height, a.depth);
    const body = { id, x, z: 0, yaw, speed: run ? 1.3 : 0, distance: run ? 1.3 * time : 0, rest: 0 };
    const joints = visitor
      ? visitorPose(body, root, time, undefined, still)
      : staffPose(root, a, time, close ? 1 : 0, still).matrices;
    stage.draw(
      kind + id,
      (s) => (visitor ? visitorModel(s, id) : staffModel(s, a)),
      root,
      0xffffff,
      1,
      'opaque',
      joints,
      detail,
    );
  }
}
stage.reset(env);
stage.draw('plinth/' + spacing + '/' + count, (s) =>
  s.cylinder([0, -0.11, 0], count * spacing * 0.68 + 0.58, 0.22, 0x35384a, Mat.Stone, 48),
);
for (let i = 0; i < count; i++) {
  const x = (i - (count - 1) * 0.5) * spacing;
  stage.light([x + 0.8, 1.97, 1.13], 0x64beff, 2.1, 1.48);
  pose(Number(index) + i, x);
}
stage.submit();
requestAnimationFrame(() => console.log('READY', JSON.stringify(stage.stats())));
