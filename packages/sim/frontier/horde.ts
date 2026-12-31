import { rank } from '../../content/assault';
import { EnemyId } from '../../content';
import { castleRules, cores } from '../../content/frontier/rules';
import { siegeRules as rules } from '../../content/frontier/siege';
import type { Castle } from '../../content/frontier/estate';
import { elevation, landSeed } from '../../content/frontier/land';
import { random } from '../../content/random';
import { HZ } from '../move';
import { spawn } from '../spawn';
import { hostileArea } from '../damage';
import { at, toward, type Arena, type EnemyState } from '../arena';
import type { BattleSave } from '../types';

function perimeter(c: Castle, seed: number, angle: number, offset: number) {
  const radius = cores[c.level - 1].radius + offset;
  const x = c.x + Math.sin(angle) * radius,
    z = c.z + Math.cos(angle) * radius;
  return { x, z, y: elevation(seed, x, z) };
}
function arrive(a: Arena, b: BattleSave, c: Castle, serial: number) {
  const { boss, bearings, types, count, elite } = b.scouting;
  const leader = serial === Math.floor(count * 0.42) && boss >= 0;
  const draw = random(landSeed(b.seed, b.wave, serial + 387));
  const bearing = (bearings[Math.floor(draw() * bearings.length)] * Math.PI) / 4;
  const diversion = serial % 5 === 0;
  const angle = diversion ? draw() * Math.PI * 2 : bearing + (draw() - 0.5) * rules.approachSpread;
  const point = perimeter(c, a.config.seed, angle, 9 + (castleRules.approach - 10) * draw());
  const kind = draw() < 0.45 ? EnemyId.Grunt : types[Math.floor(draw() * types.length)];
  const enemy = spawn(
    a,
    leader ? EnemyId.Grunt : kind,
    0,
    leader ? boss : -1,
    !leader && draw() < elite,
    point,
    false,
    false,
    leader ? undefined : rank(b.rank),
  );
  enemy.view.yaw = toward(point, c);
}
function storm(a: Arena, b: BattleSave, c: Castle) {
  if (b.lightning && b.lightning.end <= a.tick) {
    const target = at(b.lightning);
    delete b.lightning;
    a.fx('bolt', at(target, 25), 0.34, 12, { hostile: true, to: target, element: 3 });
    hostileArea(a, target, 3.8, 38 + Math.floor(b.wave * 1.1));
  }
  if (b.waveTicks % (5 * HZ) || !(b.risks.includes('storm') || b.risks.includes('harsh'))) return;
  const defenders = b.defenders.filter((d) => d.hero.state === 'alive' && d.hero.connected);
  const recipient = defenders[Math.floor(a.streams.combat() * defenders.length)];
  const target = at(recipient?.hero ?? c);
  b.lightning = a.fx('warn', target, 3.8, 40, { hostile: true, element: 3, text: 'Thunderstrike' });
}

/** Use existing enemy and boss growth, with no party multipliers on damage or health. */
export function scaleInvader(e: EnemyState, b: BattleSave) {
  const v = e.view;
  const hp =
    (b.risks.includes('reinforced') ? rules.health : 1) *
    (v.boss >= 0 && b.scouting.major ? rules.majorHealth : 1);
  v.maxHp = v.hp = Math.ceil(v.maxHp * hp);
  v.maxPart = v.part = Math.ceil(v.maxPart * hp);
  e.attack = Math.ceil(
    e.attack *
      (b.risks.includes('brutality') ? rules.damage : 1) *
      (v.boss >= 0 && b.scouting.major ? rules.majorDamage : 1),
  );
  if (b.risks.includes('frenzy')) e.speed *= rules.speed;
}

/** Lazily dispatch formations. Count remains the original total when active pressure saturates. */
export function dispatch(a: Arena, b: BattleSave, c: Castle) {
  b.waveTicks++;
  b.ticks++;
  a.battleTime = b.ticks;
  a.waveTime = b.waveTicks;
  const count = Math.floor(rules.initialPack + (b.count * b.waveTicks) / (b.scouting.seconds * HZ));
  const capacity = rules.maxActive - a.foes.length;
  const target = Math.min(b.count, count, b.spawned + Math.max(0, Math.min(capacity, 18)));
  while (b.spawned < target) arrive(a, b, c, b.spawned++);
  a.world.toSpawn = b.count - b.spawned;
  if (a.world.bossIntro > 0) a.world.bossIntro--;
  storm(a, b, c);
}
