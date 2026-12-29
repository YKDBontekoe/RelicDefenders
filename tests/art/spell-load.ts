/** Synthetic load and limit probes. This uses the real tower, projectile,
 * command and effect paths with stationary targets. No database or live room. */
import assert from 'node:assert/strict';
import { Director } from '../../apps/client/render/core/camera';
import { budgets } from '../../apps/client/render/core/combat-budget';
import { EffectPass } from '../../apps/client/render/core/effects';
import { DAY, type Environment, type Stage } from '../../apps/client/render/core/pipeline';
import { defenses } from '../../packages/content';
import { approachHeight, point } from '../../packages/content/layout';
import { initPhysics } from '../../packages/sim';
import { cast } from '../../packages/sim/abilities';
import { Arena, still } from '../../packages/sim/arena';
import { ageEnemy } from '../../packages/sim/damage';
import { build, runDefenses } from '../../packages/sim/defenses';
import { addPlayer, clockMember } from '../../packages/sim/party';
import { spawn } from '../../packages/sim/spawn';
import { fire, projectiles } from '../../packages/sim/weapons';
import { basicHero, config } from '../sim.fixture';
import { type CombatView, assignCasts, replaySockets } from './spells';

await initPhysics();
const levels = ['low', 'medium', 'high'] as const;
const counters = [
  'instances',
  'particles',
  'debris',
  'lights',
  'triangles',
  'marks',
  'blasts',
  'draws',
  'screen',
] as const;

function cameraProbe(view: CombatView) {
  const camera = new Director();
  const effects = new EffectPass();
  const pass = effects.combat;
  const env: Environment = { camera, time: 0, dt: 1 / 30, mood: DAY, resolution: 1, low: false };
  let warnings = 0;
  const stage: Stage = {
    draw() {},
    light() {},
    field() {
      warnings++;
      return true;
    },
  };
  const anchors = replaySockets(view);
  const mounts = new Map();
  const peaks = Object.fromEntries(counters.map((key) => [key, 0]));
  const costs: number[] = [];
  return {
    render(quality: (typeof levels)[number]) {
      warnings = 0;
      const t = view.snapshot.tick;
      view.effectQuality = quality;
      camera.update(view, 1280, 720, env.dt);
      env.time = t / 30;
      assignCasts(anchors, view);
      pass.begin(stage, camera, view, env, t);
      pass.pause();
      effects.draw(stage, camera, view, env, t, anchors, mounts, pass);
      assert.ok(warnings, 'The hostile warning was lost');
      const s = pass.stats;
      assert.equal(s.quality, quality);
      for (const key of counters) {
        assert.ok(s[key] <= budgets[quality][key], key);
        peaks[key] = Math.max(peaks[key], s[key]);
      }
      assert.ok(s.bufferBytes < budgets[quality].mib * 1024 * 1024);
      costs.push(s.cpuMs);
    },
    results() {
      costs.sort((a, b) => a - b);
      return { frames: costs.length, peaks, p95ms: costs[Math.floor(costs.length * 0.95)] };
    },
  };
}

function stress(trenches: boolean) {
  const arena = new Arena(config(trenches ? { mode: 7, map: 10 } : { mode: 4 }));
  try {
    const party = Array.from({ length: 8 }, (_, i) => {
      const hero = basicHero(trenches ? 0 : 1);
      if (!trenches) {
        hero.weapons[0] = { id: [4, 7, 14, 4][i % 4], element: (i % 4) + 1 };
        hero.pet = { id: i, stage: 1, rare: false, accessory: 0 };
      }
      return addPlayer(arena, 'p' + i, 'Player ' + i, [hero]);
    });
    const origin = party[0].view;
    if (trenches) {
      // Fill the largest supported DU pool with the cheapest defense.
      const count = arena.world.du / defenses[1].du;
      assert.equal(count, 240);
      const step = 2.51;
      for (let r = 1; r < 32 && arena.structures.length < count; r++)
        for (let i = -r; i <= r; i++)
          for (let j = -r; j <= r; j++) {
            if (Math.max(Math.abs(i), Math.abs(j)) !== r || arena.structures.length === count) continue;
            const n = arena.structures.length;
            const x = origin.x + i * step,
              z = origin.z + j * step;
            const at = point(x, z, approachHeight(arena.scene, x, z));
            const err = build(arena, party[n % party.length], {
              type: 'place',
              requestId: 'place-' + n,
              slot: 1,
              yaw: 0,
              ...at,
            });
            if (err) continue;
            // Each training target is in range. Stagger the initial volley.
            spawn(arena, 20, 0, -1, false, at);
            arena.structures[n].due = 100 + (n % defenses[1].interval);
          }
      assert.equal(arena.structures.length, count);
      assert.equal(arena.world.du, 0);
    } else {
      arena.world.phase = 'combat';
      for (const [i, m] of party.entries()) {
        const x = i - 3.5;
        Object.assign(m.view, point(x, -10), { yaw: Math.atan2(-x, 7), pitch: -0.04 });
      }
      for (let i = 0; i < 240; i++) {
        const at = point(((i % 16) - 7.5) * 0.8, -3.5 + Math.floor(i / 16) * 0.79);
        const foe = spawn(arena, 0, 0, -1, false, at);
        foe.view.hp = foe.view.maxHp = 30000;
      }
    }
    assert.equal(arena.foes.length, 240);
    arena.world.tick = 100;
    arena.world.effects.length = 0;
    arena.fx('warn', point(origin.x, origin.z + 3, origin.y), 1.85, 121, { hostile: true });
    const view: CombatView = {
      mode: 'mission',
      snapshot: arena.world,
      me: origin.id,
      distance: 4.7,
      yaw: 0,
      pitch: -0.17,
      fov: 61,
    };
    const probes = [...levels, 'changing'].map(() => cameraProbe({ ...view }));
    let activated = 0,
      commands = 0,
      rejected = 0,
      impacts = 0,
      peakEvents = 0;
    const elements = new Set<number>();
    for (let i = 0; i < 120; i++) {
      arena.world.tick = 100 + i;
      for (const foe of arena.foes) ageEnemy(arena, foe);
      for (const m of party) {
        clockMember(arena, m);
        if (!trenches) {
          fire(arena, m, { ...still(m.view), fire: true });
          if (i % 3 === 0) {
            if (cast(arena, m, 5)) rejected++;
            else commands++;
          }
        }
      }
      runDefenses(arena);
      projectiles(arena);
      for (const entry of arena.delayed) if (entry.at <= arena.tick) entry.run();
      arena.delayed = arena.delayed.filter((d) => d.at > arena.tick);
      arena.sweep();
      for (const f of arena.world.effects)
        if (f.start === arena.tick && f.kind === 'explosion') {
          impacts++;
          elements.add(f.element);
        }
      for (const tower of arena.structures) if (tower.view.activated === arena.tick) activated++;
      peakEvents = Math.max(peakEvents, arena.world.effects.length);
      for (const [j, probe] of probes.entries()) probe.render(levels[j] ?? levels[i % 3]);
    }
    if (trenches) {
      assert.ok(activated >= arena.structures.length * 4);
      assert.ok(arena.structures.every((t) => t.view.activated != null));
    } else {
      assert.equal(commands, party.length);
      assert.equal(rejected, party.length * 39);
      assert.ok(impacts > 8 && elements.size >= 3);
    }
    console.log(
      JSON.stringify({
        name: trenches ? 'training' : 'weapons',
        players: party.length,
        targets: arena.foes.length,
        towers: arena.structures.length,
        activated,
        commands,
        rejected,
        impacts,
        elements: [...elements],
        peakEvents,
        cameras: probes.map((p, i) => ({ quality: levels[i] ?? 'changing', ...p.results() })),
      }),
    );
  } finally {
    arena.dispose();
  }
}
stress(true);
stress(false);
