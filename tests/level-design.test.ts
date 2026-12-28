import test from 'node:test';
import assert from 'node:assert/strict';
import { maps } from '../packages/content';
import {
  beneath,
  floorAt,
  groundAt,
  layout,
  point,
  waterAt,
  type Footprint,
  type Layout,
} from '../packages/content/layout';
import { fieldEdges, floorSections, inField } from '../packages/content/footprint';
import { initPhysics } from '../packages/sim';
import { Arena } from '../packages/sim/arena';
import { validatePlacement } from '../packages/sim/build';
import { bodyAt, move, slideBody } from '../packages/sim/move';
import { Navigation } from '../packages/sim/navigation';
import { addPlayer, spawnPlayer } from '../packages/sim/party';
import { landing } from '../packages/sim/rewards';
import { setState } from '../packages/sim/encounters';
import { basicHero, config } from './sim.fixture';

await initPhysics();

function variants(check: (scene: Layout, name: string) => void) {
  for (const [map, region] of maps.entries()) {
    for (const state of map === 9 ? [0, 1, 2, 3] : [0, 1])
      check(layout(map, 714, state), region.name + ' / ' + state);
  }
}
function overlap(a: Footprint, b: Footprint) {
  return Math.abs(a.x - b.x) < (a.w + b.w) * 0.5 - 0.0001 && Math.abs(a.z - b.z) < (a.d + b.d) * 0.5 - 0.0001;
}

void test('The physical field and its inward edges follow each authored bay without overlaps or gaps', () => {
  const outlines = new Set<string>();
  for (const [map, region] of maps.entries()) {
    const scene = layout(map);
    const floor = floorSections(scene);
    const tiles = [...floor, ...scene.cutouts];
    const area = tiles.reduce((v, q) => v + q.w * q.d, 0);
    assert.ok(Math.abs(area - 4 * scene.bounds ** 2) < 1e-5, region.name);
    for (const [i, tile] of tiles.entries()) {
      assert.ok(
        tile.w > 0 &&
          tile.d > 0 &&
          Math.abs(tile.x) + tile.w * 0.5 <= scene.bounds &&
          Math.abs(tile.z) + tile.d * 0.5 <= scene.bounds,
        region.name,
      );
      assert.ok(
        tiles.slice(0, i).every((q) => !overlap(tile, q)),
        region.name,
      );
    }
    const edges = fieldEdges(scene);
    outlines.add(JSON.stringify(edges.map((q) => [q.x / scene.bounds, q.z / scene.bounds])));
    for (const { x, z, length, yaw } of edges) {
      assert.ok(length > 0);
      const dx = Math.sin(yaw),
        dz = Math.cos(yaw);
      for (const delta of [-0.414, 0, 0.414]) {
        const u = x + dz * length * delta,
          v = z - dx * length * delta;
        assert.ok(inField(scene, u + dx * 0.036, v + dz * 0.036), region.name + ' interior ' + u + ',' + v);
        assert.ok(!inField(scene, u - dx * 0.036, v - dz * 0.036), region.name + ' exterior ' + u + ',' + v);
      }
    }
  }
  assert.ok(outlines.size >= 9, 'Only the walled keep and sluice city share a rectangular outline');
});

void test('Launch pads, stairs, portals and controls have usable approaches in every state', () => {
  variants((scene, name) => {
    const nav = new Navigation(scene);
    for (const q of [...scene.pads, ...scene.switches, ...scene.secrets, ...scene.objectives]) {
      const r = scene.pads.includes(q) ? 1.21 : scene.objectives.includes(q) ? 1.96 : 0.664;
      assert.ok(inField(scene, q.x, q.z, r), name);
      for (let i = 0; i < 16; i++) {
        const x = q.x + r * Math.sin((i * Math.PI) / 8),
          z = q.z + r * Math.cos((i * Math.PI) / 8);
        assert.equal(groundAt(scene, x, z, q.y + 1.86), q.y, name + ' ground ' + [x, z]);
        assert.ok(
          !scene.solids.some((s) => beneath(s, x, z) && s.y < q.y + 1.78 && floorAt(s, x, z) > q.y + 0.02),
          name + ' clearance ' + [x, z],
        );
      }
    }
    for (const pad of scene.pads) {
      const body = bodyAt(pad);
      for (let i = 0; i < 14; i++) move(body, { seq: i, x: 0, z: 0, pitch: 0, yaw: 0 }, scene);
      assert.ok(body.y > pad.y + 5, name + ' launch');
    }
    for (const path of scene.lanes)
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1],
          b = path[i];
        for (let j = 0; j <= 50; j++) {
          const x = a.x + ((b.x - a.x) * j) / 50,
            z = a.z + ((b.z - a.z) * j) / 50;
          assert.ok(inField(scene, x, z) && !nav.blocked(x, z), name + ' lane ' + [x, z]);
          const water = waterAt(scene, x, z);
          assert.ok(!water || nav.height(x, z) > water.y, name + ' submerged path');
        }
      }
  });
});

void test('Every open metre in the ground navigation grid belongs to one connected component', () => {
  variants((scene, name) => {
    const nav = new Navigation(scene);
    const b = scene.bounds;
    const width = b * 2 + 1;
    const id = (x: number, z: number) => x + b + (z + b) * width;
    const open = new Set<number>();
    for (let z = -b; z <= b; z++) for (let x = -b; x <= b; x++) if (!nav.blocked(x, z)) open.add(id(x, z));
    const core = scene.objectives[0];
    const todo = [nav.nearest(point(Math.round(core.x), Math.round(core.z), core.y))];
    open.delete(id(todo[0].x, todo[0].z));
    for (let i = 0; i < todo.length; i++) {
      const p = todo[i];
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const x = p.x + dx,
          z = p.z + dz;
        if (Math.max(Math.abs(x), Math.abs(z)) > b || !open.has(id(x, z)) || !nav.canWalk(p, x, z)) continue;
        open.delete(id(x, z));
        todo.push(point(x, z, nav.height(x, z)));
      }
    }
    const first = open.values().next().value ?? 0;
    assert.equal(
      open.size,
      0,
      name + ' unreachable at ' + [(first % width) - b, Math.floor(first / width) - b],
    );
  });
});

void test('Cutouts reject builds, project drops to land and stop diagonal dodges even in mid-air', () => {
  for (const [map, region] of maps.entries()) {
    const a = new Arena(config({ map }));
    try {
      const member = addPlayer(a, 'test', 'Scout', [basicHero()]);
      a.world.phase = 'prep';
      const scene = a.scene;
      for (const q of scene.cutouts) {
        const p = point(q.x, q.z);
        assert.equal(a.physics.trace(point(p.x, p.z, 27), point(0, 0, -1), 33), null, region.name);
        assert.equal(
          validatePlacement(scene, a.world, member.view, { ...p, slot: 0, yaw: 0 }),
          'Outside the build area.',
        );
        const drop = landing(a, { ...p, y: 24 });
        assert.ok(inField(scene, drop.x, drop.z) && !a.nav.blocked(drop.x, drop.z), region.name + ' drop');
      }
      for (const edge of fieldEdges(scene)) {
        const dx = Math.sin(edge.yaw),
          dz = Math.cos(edge.yaw);
        for (const lateral of [-1, 0, 1]) {
          const x = edge.x + dx,
            z = edge.z + dz;
          if (!inField(scene, x, z, 0.41)) continue;
          const p = bodyAt(point(x, z, 22));
          p.grounded = false;
          slideBody(p, scene, 3 * lateral * dz - 7 * dx, -3 * lateral * dx - 7 * dz);
          assert.ok(Math.hypot(p.x - x, p.z - z) > 0.3, region.name + ' immobile dash');
          assert.ok(inField(scene, p.x, p.z, 0.409), region.name + ' dash ' + [x, z]);
        }
      }
    } finally {
      a.dispose();
    }
  }
});

void test('Eight simultaneous arrivals and the respawn position stand on real surfaces', () => {
  for (const [map, region] of maps.entries()) {
    const a = new Arena(config({ map, mode: 4 }));
    try {
      for (const state of map === 9 ? [0, 1, 2, 3] : [0, 1]) {
        setState(a, state);
        const scene = a.scene;
        const occupied = new Set<string>();
        for (let i = 0; i < 8; i++) {
          const p = spawnPlayer(a, i);
          occupied.add(p.x + ',' + p.z);
          assert.ok(inField(scene, p.x, p.z, 0.41), region.name);
          assert.equal(groundAt(scene, p.x, p.z, p.y + 0.5), p.y, region.name);
          const hit = a.physics.trace(point(p.x, p.z, p.y + 1.74), point(0, 0, -1), 1.85);
          assert.ok(hit && Math.abs(hit.point.y - p.y) < 0.001, region.name + ' arrival ' + i);
          const body = bodyAt(p);
          move(body, { seq: 1, x: 0, z: 0, pitch: 0, yaw: 0 }, scene);
          assert.ok(body.grounded && Math.abs(body.y - p.y) < 1e-6, region.name);
        }
        assert.equal(occupied.size, 8);
      }
    } finally {
      a.dispose();
    }
  }
});

void test('Every high walkway reaches another span, a landing or the socket of a movable lift at either end', () => {
  variants((scene, name) => {
    for (const q of scene.solids) {
      if (q.kind !== 'bridge' || q.approach) continue;
      if (q.landmark === 'terrace') {
        assert.ok(
          scene.solids.some((s) => s !== q && beneath(s, q.x, q.z) && s.y < q.y && s.y + s.h >= q.y),
          name + ' unsupported lookout',
        );
        continue;
      }
      const along = q.w >= q.d;
      for (const sign of [-1, 1]) {
        const end = {
          x: q.x + (along ? (sign * q.w) / 2 : 0),
          z: q.z + (along ? 0 : (sign * q.d) / 2),
          w: along ? 0.02 : q.w + 0.02,
          d: along ? q.d + 0.02 : 0.02,
        };
        assert.ok(
          scene.solids.some(
            (s) =>
              s !== q &&
              overlap(s, end) &&
              (s.kind === 'lift' || (s.y < q.y + q.h && s.y + s.h >= q.y + q.h - 0.46)),
          ),
          name + ' unsupported deck end at ' + [end.x, end.z],
        );
      }
    }
  });
});

void test('Heroes can walk the grades both ways along the same surface the physics engine sees', () => {
  for (const [map, region] of maps.entries()) {
    const a = new Arena(config({ map }));
    try {
      for (const state of map === 9 ? [0, 1, 2, 3] : [0, 1]) {
        setState(a, state);
        const { scene } = a;
        for (const slope of scene.solids) {
          if (!slope.grade) continue;
          const { axis } = slope.grade;
          const span = axis === 'x' ? slope.w : slope.d;
          const name = region.name + ' slope at ' + [slope.x, slope.z] + ' state ' + state;
          assert.ok(span > 1.3, name);
          for (const direction of [-1, 1]) {
            const p = point(slope.x, slope.z);
            const radius = span * 0.5 - 0.52;
            p[axis] -= radius * direction;
            p.y = floorAt(slope, p.x, p.z);
            const body = bodyAt(p);
            for (let seq = 0; seq < span * 12; seq++) {
              const hit = a.physics.trace(point(body.x, body.z, body.y + 0.37), point(0, 0, -1), 0.6);
              assert.ok(
                hit && Math.abs(hit.point.y - body.y) < 0.001,
                name + ' floor mismatch ' + JSON.stringify(body),
              );
              const frame = { seq, x: 0, z: 0, pitch: 0, yaw: 0 };
              frame[axis] = direction;
              move(body, frame, scene);
              assert.ok(body.grounded, name + ' lost footing');
              if ((body[axis] - slope[axis]) * direction >= radius) break;
            }
            assert.ok((body[axis] - slope[axis]) * direction >= radius, name + ' stopped at ' + body[axis]);
          }
        }
      }
    } finally {
      a.dispose();
    }
  }
});
