import test from 'node:test';
import assert from 'node:assert/strict';
import { courtyard } from './frontier.courtyard';
import type { Profile } from '../packages/progression/types';
import { fieldFocus, focusPart } from '../apps/client/play/fieldKit';
import { inspection, samePreview } from '../apps/client/play/fieldMaintenance';
import { repairQuote, salvage } from '../packages/content/frontier/economy';
import { claimNearby, projection, type LayoutEdit } from '../apps/client/play/fieldPlacement';
import { emptyEstate } from '../packages/content/frontier/estate';
import { field } from '../packages/content/frontier/land';
import type { Player, FrontierView, AssaultView } from '../packages/sim/types';

void test('the central gate keeps focus from arrival through the first camera update, then yields to the rack', () => {
  const castle = courtyard(1301, 'keeper', 200000000).castle!;
  const p = { x: 0, z: -22, y: 3, yaw: 0, pitch: 0 } as Player;
  for (const pitch of [0, -0.12, -0.15]) {
    p.pitch = pitch;
    for (const z of [-22, -19, -16, -13]) {
      p.z = z;
      assert.equal(focusPart(castle, p)?.kind, 'gatehouse');
    }
  }
  p.z = -22;
  p.yaw = Math.atan2(1.35, 9);
  assert.equal(focusPart(castle, p)?.kind, 'light');
  p.yaw = 0;
  p.z = -0.75;
  assert.equal(focusPart(castle, p)?.kind, 'rack');
});

void test('the starting meadow permits a core and protected village streets suppress the founding prompt', () => {
  const w: FrontierView = {
    land: { version: field.version, seed: 1301 },
    sites: [],
    group: [],
    now: 1,
    holdings: [],
    assaults: [],
    geometry: 0,
  };
  const e = emptyEstate(),
    p = { x: 0, y: 3, z: -6, yaw: 0 } as Player;
  assert.ok(claimNearby(w, e, p));
  p.x = 14;
  p.z = -172;
  assert.equal(claimNearby(w, e, p), false);
  p.x = 0;
  p.z = -6;
  e.ruins = { owner: 'keeper', x: 112, z: 21, y: 4, id: 'home', level: 1, ruinsUntil: 3000 };
  assert.equal(claimNearby(w, e, p), false);
});

void test('repair and demolition stay on the outlined piece, quoting restored health and salvage separately', () => {
  const c = courtyard(1301, 'keeper', 200000000).castle!;
  const p = { x: 0, z: -16, y: 3, yaw: 0, pitch: 0 } as Player;
  const gate = c.parts.find((q) => q.kind === 'gatehouse')!;
  const edit: Pick<LayoutEdit, 'tool' | 'staged'> = { tool: 'repair', staged: [] };
  const inspect = (money = 10000) => inspection(c, p, edit, money);
  assert.equal(inspect().valid, false);
  gate.hp = Math.floor(gate.maxHp * 0.257);
  const first = inspect();
  assert.equal(first.selection?.id, gate.id);
  assert.equal(first.selection?.name, 'Gatehouse');
  assert.deepEqual(first.cost, repairQuote(gate).cost);
  assert.ok(first.valid && samePreview(first, inspect()));
  assert.ok(!inspect(first.cost - 1).valid);
  edit.tool = 'demolish';
  const second = inspect();
  assert.ok(second.valid && !samePreview(first, second));
  assert.equal(second.cost, salvage(gate));
  assert.equal(second.selection?.id, first.selection?.id);
  c.parts = [];
  p.z = c.z - 4;
  assert.match(inspect().issue, /core cannot/);
  c.hp--;
  edit.tool = 'repair';
  assert.ok(inspect().valid);
});

void test('surface snapping furnishes the current floor of a keep without jumping through a ceiling', () => {
  const seed = 1301;
  const estate = courtyard(seed, 'keeper', 200000000),
    c = estate.castle!;
  const world = { land: { version: field.version, seed } } as FrontierView;
  const p = { x: 5, z: c.z - 4, y: c.y, yaw: 0 } as Player;
  const edit: LayoutEdit = {
    task: 'order',
    selected: { kind: 'chair', x: 0, y: 0, z: 0, tier: 1, yaw: 0 },
    aim: { align: 'Grid', height: 0, surface: true, yaw: 0 },
    line: false,
    staged: [],
    unit: 4,
  };
  const base = { ...c.parts[0], x: 5, z: 7, yaw: 0 };
  c.parts = [
    { ...base, kind: 'floor', y: 0 },
    { ...base, kind: 'floor', y: 3.2 },
    { ...base, kind: 'floor', y: 6.4 },
  ];
  const snap = () => projection(world, estate, p, edit, { pitch: -0.12, yaw: 0 }, 400);
  for (const level of [0, 3.2, 6.4]) {
    p.y = c.y + level + 0.24;
    const plan = snap();
    assert.ok(plan.valid, plan.issue);
    assert.ok(
      Math.abs(plan.item!.y - level - 0.24) < 0.001,
      'expected ' + (level + 0.24) + 'm, got ' + plan.item!.y + 'm',
    );
  }
  p.y = c.y;
  c.parts = [{ ...base, kind: 'lumber', y: 0 }];
  assert.equal(snap().item?.y, 5);
});

void test('the repair action stays on the channelled piece when the owner looks away', () => {
  const e = courtyard(1301, 'keeper', 200000000);
  const gate = e.castle!.parts.find((q) => q.kind === 'gatehouse')!;
  const p = { id: 'keeper', state: 'alive', x: 0, y: 3, z: -13, yaw: Math.PI, pitch: 0 } as Player;
  const b = {
    id: 'battle',
    owner: p.id,
    combat: true,
    channel: { part: gate.id, elapsed: 12 },
  } as AssaultView;
  const w = { assaults: [b] } as FrontierView;
  const focus = fieldFocus(w, p, e, {} as Profile, b.id);
  assert.equal(focus?.target?.id, gate.id);
  assert.deepEqual(focus?.list, [{ text: 'Stop repair', action: { type: 'emergency', part: null } }]);
  assert.equal(fieldFocus(w, { ...p, id: 'helper' }, e, {} as Profile, b.id), undefined);
});

void test('the drawbridge gets the first action from outside and gives the gate back on the crossing', () => {
  const c = courtyard(1301, 'keeper', 200000000, 'raised').castle!;
  const bridge = c.parts.find((q) => q.kind === 'drawbridge')!;
  const p = { x: 0, z: -22, y: c.y, yaw: 0, pitch: 0 } as Player;
  for (const pitch of [0, -0.12, -0.15, 0.12]) {
    p.pitch = pitch;
    for (const raised of [true, false]) {
      bridge.open = raised || undefined;
      for (const z of [-23, -22, -21]) {
        p.z = z;
        assert.equal(
          focusPart(c, p)?.kind,
          'drawbridge',
          'raised ' + raised + ' at ' + z + ' pitch ' + pitch,
        );
      }
    }
    for (const z of [-19, -17, -14]) {
      p.z = z;
      assert.equal(focusPart(c, p)?.kind, 'gatehouse', 'on crossing at ' + z + ' pitch ' + pitch);
    }
  }
});
