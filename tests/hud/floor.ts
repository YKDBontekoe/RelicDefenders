import { random } from '../../packages/content/random';
import { drop } from '../progress.fixture';
import { target } from '../client.fixture';
import { raidHud } from './fixture';

// Match an eight-seat Raid keyframe. Include full-length eligibility IDs
// on every receipt. Drop groups are distributed in front of the player.
export function fullFloor(count: number) {
  const { state, info, owner } = raidHud().combat;
  const rand = random(85999);
  const hero = state.players[0];
  const party = state.players.map(
    (_, i) => '4e5576c3-dda7-45e8-a68e-' + (i + 1).toString().padStart(12, '0'),
  );
  party[0] = owner.id;
  state.wave = state.waves;
  state.config.difficulty = 6;
  state.carrier = 46;
  state.enemies.push(target({ id: 46, x: hero.x + 1.6, y: hero.y, z: hero.z + 8 }));
  const gear = Array.from({ length: count }, (_, i) => {
    const cluster = i % 72;
    const dx = cluster === 0 ? 0 : ((cluster % 9) - 4) * 2;
    const dz = cluster === 0 ? 2 : 4 + Math.floor(cluster / 9) * 2;
    const loot = drop(owner, {
      id: '15de481a-ab09-4917-9c79-' + (i + 1).toString().padStart(12, '0'),
      seed: Math.floor(rand() * 2 ** 32),
      secondarySeed: Math.floor(rand() * 2 ** 32),
      source: 'enemy',
      party,
      wave: 1 + Math.floor((i * 15) / count),
      bonus: 0,
      roll: { level: 100, target: 0, pity: 0, sense: 'keen', strength: 100 },
    });
    return { x: hero.x + dx + rand() * 0.45, y: hero.y, z: hero.z + dz + rand() * 0.45, loot };
  });
  info.drops = gear;
  if (count) info.pickupIds = gear.filter((_, i) => i % 72 === 0).map((g) => g.loot.id);
  else {
    delete info.pickupIds;
    delete info.promptKind;
    info.prompt = '';
  }
  return { state, info, owner };
}
