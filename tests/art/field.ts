import type { View } from '../../apps/client/render/core';
import { field, elevation, sitesNear, villageTrail } from '../../packages/content/frontier/land';
import { circuitPost, circuitRules, circuitGates } from '../../packages/content/frontier/circuits';
import { emptyEstate } from '../../packages/content/frontier/estate';
import { traveling, roadRules } from '../../packages/content/frontier/roads';
import { tales } from '../../packages/content/frontier/tales';
import { hit, originAttack } from '../../packages/sim/damage';
import { within } from '../../packages/sim/arena';
import { initPhysics } from '../../packages/sim';
import { FrontierWorld } from '../../packages/sim/frontier/world';
import { ModeId } from '../../packages/content/ids';
import { buildings, millRace } from '../../packages/content/frontier/locations';
import { marketLane } from '../../packages/content/frontier/geography';
import { districtWaysides } from '../../apps/client/render/world/waysides';
import { onLand, rite, wardenAt } from '../../packages/content/frontier/trails';
import { galleryEstate, victoryCourt } from '../frontier.gallery';
import { config, basicHero } from '../sim.fixture';

const locations = [
  [-51, -102, -0.019],
  [-81, -49, 0.143],
  [-98, 37, 0.073],
  [-122, 53, 0.176],
  [-12, 65, 1.3],
  [121, -39, 0.194],
];

/** Fixed seed and actual field admission so staged views exercise collision and streamed scenery. */
export async function fieldScene(key: string, biome: number): Promise<View> {
  await initPhysics();
  const seed = 47213;
  if (key.includes('keep')) return (await import('./keep')).keepScene(key, seed + biome);
  const settings = config({ seed, mode: ModeId.Frontier });
  const fieldWorld = new FrontierWorld({ seed, version: field.version }, settings.runId);
  const me = 'cartographer';
  try {
    const towns = sitesNear(seed, field.spawn, 950);
    const village = towns.find((q) => q.name === tales[biome].home)!;
    const { shrine, hunt } = villageTrail(seed, village);
    const rune = key.match(/rune([0-2])/);
    const stone = rune && rite(seed, shrine).find((q) => q.stone === Number(rune[1]));
    const altar = key.includes('shrine') && key.includes('awake');
    const [u, v, a] = locations[biome];
    const honours = key.includes('honours');
    const desk = key.includes('mapdesk');
    const gallery = honours || desk || key.includes('gallery');
    const estate = gallery
      ? (honours ? victoryCourt : galleryEstate)(seed, me, fieldWorld.now - 24000, desk)
      : emptyEstate();
    let yaw = a;
    if (!gallery) estate.position = { x: village.x - 14 + u, z: village.z + 166 + v };
    const marker = key.match(/find([0-5])/);
    const find = marker
      ? (towns
          .filter((q) => q.seal === Number(marker[1]))
          .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))
          .find((q) => q.biome === biome) ?? towns.find((q) => q.seal === Number(marker[1])))
      : undefined;
    if (find) {
      estate.position = { x: find.x - 1, z: find.z - 6 };
      yaw = 0.217;
      if (key.includes('opened')) estate.searched[find.id] = Date.UTC(2026, 11, 30, 18, 29);
    }
    if (key.includes('town')) {
      estate.position = { x: village.x, z: village.z - 18 };
      yaw = 0;
    }
    if (key.includes('fair')) {
      estate.position = onLand(seed, village, 0.9, -11.9);
      yaw = 0.726;
    }
    if (key.includes('crossroads')) {
      estate.position = { ...field.spawn };
      yaw = 0;
    }
    let animal: { x: number; y: number; z: number; key: string; distance: number } | undefined;
    if (key.includes('fold')) {
      const fold = districtWaysides(seed, 0, 0).find((q) => q.kind === 'fold')!;
      estate.position = { x: fold.x + 6.12, z: fold.z - 5.62 };
      yaw = -0.716;
      if (key.includes('close')) {
        yaw = -0.192;
        animal = {
          x: fold.x,
          y: elevation(seed, fold.x, fold.z) + 1.405,
          z: fold.z,
          key: 'fold',
          distance: 6.615,
        };
      }
    }
    if (key.includes('wayside') || key.includes('wildlife')) {
      const a = Math.round(village.x / field.districts);
      const b = Math.round(village.z / field.districts);
      const wild = key.includes('wildlife');
      const q = districtWaysides(seed, a, b).find(
        (site) => site.kind === (wild ? 'wildlife' : 'trade') && site.biome === biome,
      );
      if (!q) throw Error('Missing roadside stop for ' + key);
      const offset = wild ? 3.64 : 6.46;
      estate.position = { x: q.x + offset * Math.sin(q.yaw), z: q.z + offset * Math.cos(q.yaw) };
      yaw = q.yaw + Math.PI + 0.12;
      if (key.includes('close')) {
        yaw = q.yaw + Math.PI - 0.102;
        animal = {
          x: q.x,
          y: elevation(seed, q.x, q.z) + (biome === 4 ? 2.667 : 1.291),
          z: q.z,
          key: 'work',
          distance: biome === 4 ? 7.53 : 5.883,
        };
      }
      if (wild)
        animal = {
          key: 'wildlife',
          x: q.x,
          y: elevation(seed, q.x, q.z) + (biome === 5 ? 0.745 : 0.527),
          z: q.z,
          distance: 5.34,
        };
    }
    const street = key.includes('street');
    if (street) {
      const along = key.includes('early') ? 73 : 34;
      estate.position = onLand(seed, village, marketLane(biome, along), along);
      yaw = Math.atan2(marketLane(biome, along - 18) - marketLane(biome, along), -18);
    }
    const prize = key.includes('heirloom') ? onLand(seed, village, -5.22, -5.213) : undefined;
    if (prize) {
      estate.position = onLand(seed, village, -4.32, -12.19);
      yaw = -0.26;
      if (key.includes('earned')) estate.rewards.push(tales[biome].relic);
    }
    const mill = key.includes('millrace')
      ? buildings(seed, village).find((p) => p.form === 'watermill')
      : undefined;
    if (mill) {
      estate.position = onLand(seed, village, -4.32, -12.19);
      yaw = -0.36;
    }
    if (key.includes('porter')) {
      estate.position = onLand(seed, village, -8, -2.36);
      yaw = Math.PI * 0.48;
    }
    if (stone || key.includes('shrine') || key.includes('lair')) {
      const site = stone || key.includes('shrine') ? shrine : hunt;
      estate.position = { x: site.x - 3, z: site.z - (site === hunt ? 18 : 8) };
      yaw = stone?.stone === 1 ? Math.PI + 0.148 : 0.232;
    }
    const glade = towns.find(
      (q) => q.kind === 'hollow' && q.biome === biome && (biome !== 0 || q.x === -166),
    )!;
    if (key.includes('glade')) {
      estate.position = { x: glade.x - 2.02, z: glade.z - (key.includes('approach') ? 25 : 5.7) };
      yaw = key.includes('approach') ? 0.104 : 0.161;
      if (key.includes('opened')) estate.searched[glade.id] = Date.UTC(2026, 11, 30, 18, 29);
    }
    fieldWorld.now = Date.UTC(2026, 11, 30, 17, 29);
    const storm = key.includes('storm')
      ? traveling(seed, { x: village.x - 14, z: village.z + 166 }, fieldWorld.now, 196).find(
          (q) => q.kind === 'rift',
        )
      : undefined;
    if (storm) {
      estate.position = { x: storm.x - 3, z: storm.z - 9 };
      yaw = 0.316;
    }
    if (key.includes('ambush')) {
      for (let sec = 0; sec < roadRules.caravanSeconds; sec += 15) {
        const cart = traveling(seed, village, fieldWorld.now, 202).find((q) => q.signal === 'distress');
        if (cart) {
          estate.position = { x: cart.x - 12, z: cart.z - 6 };
          yaw = 1.16;
          break;
        }
        fieldWorld.now += 15000;
      }
    }
    const racing = key.includes('circuit');
    if (racing) {
      const post = circuitPost(seed, village);
      const gates = circuitGates(seed, village);
      estate.position = post;
      yaw = Math.atan2(gates[0].x - post.x, gates[0].z - post.z);
    }
    fieldWorld.load({ owner: me, name: 'Hazel', estate });
    fieldWorld.join(settings.runId, me, 'Hazel', [basicHero(0)], []);
    const member = fieldWorld.explorers.get(me)!.member;
    member.view.yaw = yaw;
    if (key.includes('ride')) member.view.riding = biome % 3;
    if (racing)
      fieldWorld.travel(settings.runId, me, {
        action: { type: 'circuit', site: village.id, mount: biome % 3 },
        request: 'art',
        revision: 0,
      });
    if (key.includes('unicorn')) member.view.riding = circuitRules.mount;
    for (let i = 0; i < 13; i++) fieldWorld.step(fieldWorld.now + 1000 / 30);
    if (storm && key.includes('sealed')) {
      const field = fieldWorld.field;
      const shot = originAttack(member, 'weapon', member.build[0].weapons[0], 0, member.view);
      for (const enemy of field.foes) if (within(enemy.view, storm, 7)) hit(field, shot, enemy, 1e7);
      for (let i = 0; i < 78; i++) fieldWorld.step(fieldWorld.now + 1000 / 30);
    }
    const snapshot = structuredClone(fieldWorld.frame(me, settings));
    if (prize || mill || find || stone || altar || animal)
      snapshot.players.find((p) => p.id === me)!.state = 'dead';
    if (gallery) {
      const c = estate.castle!;
      const p = snapshot.players.find((p) => p.id === me)!;
      p.state = 'dead';
      p.z = c.z - 5;
      return {
        mode: 'mission',
        snapshot,
        me,
        yaw: honours ? 0.018 : desk ? 0.294 : -0.056,
        pitch: honours ? 0.048 : desk ? -0.374 : 0.105,
        distance: 5.75,
        fov: 66,
        shoulder: 1,
        smoothing: 0,
        watching: desk
          ? { key: 'mapdesk', distance: 2.91, x: c.x, y: c.y + 1.04, z: c.z + 10 }
          : honours
            ? {
                key: 'honours',
                distance: key.includes('near') ? 7 : 12.33,
                x: c.x,
                y: c.y + (key.includes('near') ? 1.505 : 2.44),
                z: c.z - 20.4,
              }
            : { key: 'gallery', distance: 5.93, x: c.x + 0.29, y: c.y + 1.06, z: c.z + 10 },
      };
    }
    return {
      mode: 'mission',
      snapshot,
      caches: fieldWorld.privateState(me).frontier?.caches,
      // Follow the first rider as a peer, so turning the lens leaves their pose alone.
      me: key.includes('unicorn') ? 'observer' : me,
      yaw: key.includes('unicorn') ? yaw + 2.13 : yaw,
      trail: {
        origin: member.view,
        ...(stone || altar ? { lights: { site: shrine.id, lit: 3 } } : {}),
        ...(street && key.includes('lights') ? { village, destination: wardenAt(seed, village) } : {}),
        searched: estate.searched,
        rewards: estate.rewards,
        circuit: fieldWorld.privateState(me).frontier?.circuit,
      },
      watching:
        animal ??
        (stone
          ? { key: 'rune', x: stone.x, y: stone.y + 1.196, z: stone.z, distance: 2.52 }
          : altar
            ? { key: 'shrine', x: shrine.x, y: shrine.y + 1.04, z: shrine.z, distance: 8.26 }
            : find
              ? { key: 'find', x: find.x, y: find.y + 0.814, z: find.z, distance: 3.871 }
              : mill
                ? { key: 'millrace', x: mill.x, y: mill.y + 2.36, z: mill.z + millRace.z, distance: 7.044 }
                : prize && {
                    key: 'heirloom',
                    x: prize.x,
                    y: prize.y + (biome === 5 ? 0.94 : 1.27),
                    z: prize.z,
                    distance: biome === 5 ? 3.42 : 3.75,
                  }),
      pitch: stone
        ? 0.08
        : altar
          ? -0.119
          : find
            ? -0.186
            : prize || mill
              ? -0.06
              : key.includes('glade')
                ? -0.174
                : -0.112,
      distance: key.includes('unicorn') ? 3.95 : 5.5,
      fov: 66,
      shoulder: 1,
      smoothing: 0,
    };
  } finally {
    fieldWorld.dispose();
  }
}
