import assert from 'node:assert/strict';
import type { Anchor } from '../../apps/client/render/actors/arms';
import { Director } from '../../apps/client/render/core/camera';
import { budgets } from '../../apps/client/render/core/combat-budget';
import { EffectPass } from '../../apps/client/render/core/effects';
import { DAY, type Environment, type Stage } from '../../apps/client/render/core/pipeline';
import { ID, type M } from '../../apps/client/render/core/sculpt';
import type { CombatView } from './spells';

export function recorder() {
  const lens = new Director();
  const effects = new EffectPass();
  const pass = effects.combat;
  const rows: { key: string; m: M; color: number; alpha: number }[] = [];
  let lights = 0;
  let fields = 0;
  const stage: Stage = {
    draw(key, _model, m = ID, color = 0xffffff, alpha = 1) {
      assert.ok(m.every(Number.isFinite) && Number.isFinite(alpha) && Number.isFinite(color), key);
      rows.push({ key, m: [...m], color, alpha });
    },
    light(p, c, r, b = 1) {
      assert.ok([...p, c, r, b].every(Number.isFinite));
      lights++;
    },
    field() {
      fields++;
      return true;
    },
  };
  const env: Environment = { time: 0, camera: lens, dt: 1 / 30, mood: DAY, resolution: 1, low: false };
  function render(
    view: CombatView,
    width = 1280,
    height = 720,
    inside = false,
    anchors = new Map<string, Anchor>(),
  ) {
    env.low = !!view.lowEffects;
    env.still = view.reducedMotion;
    const t = view.snapshot.tick;
    lens.update(view, width, height, env.dt);
    if (inside) lens.eye = [2, 0.87, -3.4];
    rows.length = lights = fields = 0;
    pass.begin(stage, lens, view, env, t);
    effects.draw(stage, lens, view, env, t, anchors, new Map(), pass);
    const s = pass.stats,
      limit = budgets[s.quality];
    for (const key of [
      'instances',
      'lights',
      'particles',
      'debris',
      'triangles',
      'screen',
      'marks',
      'blasts',
      'draws',
    ] as const)
      assert.ok(s[key] <= limit[key], key + ' exceeded at ' + t);
    assert.ok(s.bufferBytes < limit.mib * 1024 * 1024);
    assert.equal(s.lights, lights);
    return { rows: rows.slice(), fields, stats: { ...s } };
  }
  return { render, pass, stage, env, lens };
}
