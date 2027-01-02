import type { Page } from 'playwright-core';
import { groundAt, layout } from '../../packages/content/layout';
import { previewLoot } from '../../packages/progression';
import { target } from '../client.fixture';
import { drop } from '../progress.fixture';
import { merchantHud, raidHud } from './fixture';

type Scene = ReturnType<typeof raidHud>['prep'];
type Spot = { x: number; z: number; yaw: number };

function stand({ state }: Scene, { x, z, yaw }: Spot) {
  const hero = state.players[0];
  Object.assign(hero, { x, z, yaw, y: groundAt(layout(state.map), x, z) });
  return hero;
}
function clearPrompt({ info }: Scene) {
  delete info.pickupIds;
  delete info.promptKind;
  info.prompt = '';
}

/** One spaced piece of every rarity, so each name can be read on its own. */
function everyTier({ state, owner }: Scene) {
  const found = new Map<number, ReturnType<typeof drop>>();
  for (let n = 1; n < 60000 && found.size < 8; n++) {
    const loot = drop(owner, {
      seed: n * 7027,
      id: 'label-' + n,
      bonus: 180,
      roll: { level: 32, target: -1, pity: 0 },
    });
    const { tier } = previewLoot(owner, loot, state.config.difficulty);
    if (!found.has(tier)) found.set(tier, loot);
  }
  return [...found].sort(([a], [b]) => b - a);
}

/** Real positions on the first map and in Headquarters, seen at play height. */
export function labelScenes() {
  const field = raidHud();
  const heartstone = field.prep;
  heartstone.state.players.length = 1;
  clearPrompt(heartstone);
  stand(heartstone, { x: 1.5, z: 3, yaw: Math.PI });

  const loot = structuredClone(heartstone);
  const hero = stand(loot, { x: 0.8, z: -1, yaw: Math.PI });
  loot.info.drops = everyTier(loot).map(([, gear], i) => {
    const x = hero.x - ((i % 4) - 1.5) * 2.5,
      z = hero.z - 5 - Math.floor(i / 4) * 3.5;
    return { x, y: groundAt(layout(0), x, z), z, loot: gear };
  });

  // Keep the Heartstone under attack in this view, and stack one shared pile.
  Object.assign(loot.state.objectives[0], { hp: 1200, hit: 5 });
  loot.info.drops.push({ ...loot.info.drops[1], loot: { ...loot.info.drops[1].loot, id: 'label-pile' } });

  // A boss haul at the hero's feet, laid out as the server spreads it.
  const reach = structuredClone(heartstone);
  const finder = stand(reach, { x: 0.8, z: -1, yaw: Math.PI });
  reach.info.drops = everyTier(reach).map(([, gear], i) => {
    const far = 0.85 * Math.sqrt(i);
    const x = finder.x + far * Math.sin(i * 2.4),
      z = finder.z - 1.6 + far * Math.cos(i * 2.4);
    return { x, y: groundAt(layout(0), x, z), z, loot: gear };
  });
  reach.info.pickupIds = reach.info.drops
    .filter((d) => Math.hypot(d.x - finder.x, d.z - finder.z) < 3.5)
    .map((d) => d.loot.id);
  reach.info.promptKind = 'loot';
  reach.info.prompt = 'Collect loot';

  const gate = structuredClone(heartstone);
  stand(gate, { x: 33, z: 4, yaw: Math.PI / 2 });
  gate.info.drops = [];

  const combat = structuredClone(raidHud().combat);
  clearPrompt(combat);
  combat.state.players.length = 3;
  stand(combat, { x: 0, z: -8, yaw: 0 });
  combat.info.drops = [];
  combat.state.carrier = 22;
  combat.state.enemies = [
    target({ id: 21, boss: 0, x: 0, z: 12, hp: 70 }),
    target({ id: 22, kind: 0, x: -5, z: 3, hp: 60 }),
    target({ id: 23, kind: 1, elite: true, x: 4, z: 4, hp: 80 }),
  ];

  const castle = merchantHud().approach;
  clearPrompt(castle);
  stand(castle, { x: 13, z: 2, yaw: Math.PI * 0.55 });
  return { heartstone, loot, reach, gate, combat, castle };
}

export async function captureLabels(p: Page, out: string, mobile: boolean) {
  const sizes = mobile
    ? [
        ['portrait', 390, 844],
        ['landscape', 844, 390],
        ['small', 320, 568],
      ]
    : [['desktop', 1440, 810]];
  for (const [size, width, height] of sizes as [string, number, number][]) {
    await p.setViewportSize({ width, height });
    for (const [name, scene] of Object.entries(labelScenes())) {
      // Name a scene to capture it alone, as in LABEL_SCENE=reach.
      if (process.env.LABEL_SCENE && process.env.LABEL_SCENE !== name) continue;
      for (const map of name === 'heartstone' || name === 'castle' ? [false, true] : [false]) {
        await p.evaluate(([scene, map]) => window.hudChecks.showLabels(scene, map), [scene, map] as const);
        // The second frame includes portraits that arrived after the first.
        for (let i = 0; i < 2; i++) {
          await p.evaluate(() => window.hudChecks.paint(1, false));
          await p.waitForLoadState('networkidle');
        }
        const file = 'labels-' + name + (map ? '-map' : '') + '-' + size;
        await p.screenshot({ path: out + '/' + file + '.png', animations: 'disabled' });
        console.log('Captured', file);
      }
    }
  }
}
