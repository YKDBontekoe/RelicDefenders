import assert from 'node:assert/strict';
import test from 'node:test';
import { ClassId, DefenseId, defenses, classes } from '../packages/content';
import { formationSeed, scout, waveGold } from '../packages/content/frontier/siege';
import { type Design, castleRules } from '../packages/content/frontier/rules';
import { kit } from '../apps/client/play/fieldKit';
import { editLayout, projection, turnedHeading } from '../apps/client/play/fieldPlacement';
import { geometryOf } from '../packages/sim/arena';
import { initPhysics, HZ } from '../packages/sim';
import { fieldConfig, found, homestead } from './frontier.fixture';

await initPhysics();

function beginner(hero: number, kind: number) {
  const guest = homestead(hero, 'gate-guard-' + hero);
  const { action, world, p, id, estate, player } = guest;
  action(found);
  const item = kit(p, estate())
    .flat()
    .find((q) => q.defense?.kind === kind)!;
  assert.ok(item, defenses[kind].name);
  const edit = editLayout('order', p, item);
  const field = world.frame(id, fieldConfig).frontier!;
  function aim(yaw = 0, distance = 6) {
    const at = { ...player, x: -Math.sin(yaw) * distance, z: -Math.cos(yaw) * distance };
    return projection(field, estate(), at, edit, { yaw, pitch: -0.12 }, p.money.gold);
  }
  function stage(yaw = 0) {
    const r = aim(yaw);
    assert.ok(r.valid && r.item && r.flank, r.issue);
    assert.equal(r.ghost?.yaw, r.item.yaw);
    edit.staged = [...edit.staged, r.item];
    return r.item;
  }
  return { ...guest, field, edit, aim, stage };
}

function covers(part: Design, bearing: number) {
  const a = (Math.PI * bearing) / 4;
  const target = Math.atan2(14 * Math.sin(a) - part.x, 14 * Math.cos(a) - part.z);
  const delta = Math.acos(Math.cos(part.yaw - target));
  return delta < (Math.PI * defenses[part.defense!.kind].arc) / 360;
}

void test('a core flank pair covers both announced approaches from every side of the keep', (t) => {
  const { world, field, estate, castle, edit, stage } = beginner(ClassId.Huntress, DefenseId.Ballista);
  t.after(() => world.dispose());
  const seen = new Set<number>();
  for (let i = 0; i < 256 && seen.size < 8; i++) {
    const seed = formationSeed(field.land.seed, castle(), i);
    const { bearings } = scout(seed, 1, 0, [], 1);
    if (seen.has(bearings[0])) continue;
    seen.add(bearings[0]);
    estate().history.started = i;
    for (let side = 0; side < 8; side++) {
      edit.staged = [];
      const left = stage((Math.PI * side) / 4);
      const right = stage((Math.PI * side) / 4);
      assert.ok(left.x * right.x + left.z * right.z < 0, 'use opposite sides even at the reserved arrival');
      assert.equal(left.y, 0);
      assert.equal(right.y, 0);
      for (const bearing of bearings) {
        assert.ok(
          covers(left, bearing) || covers(right, bearing),
          'unguarded sector ' + bearing + ' from side ' + side,
        );
      }
    }
  }
  assert.equal(seen.size, 8);
});

void test('manual turns start on the visible barrel and override assistance, even when rotated back to zero', (t) => {
  const { world, aim, edit, field, action, id } = beginner(ClassId.Vanguard, DefenseId.SiegeCannon);
  t.after(() => world.dispose());
  const first = aim().item!;
  assert.notEqual(first.yaw, 0);
  const turned = turnedHeading(edit, 1, first.yaw);
  assert.ok(Math.abs(Math.cos(turned - first.yaw) - Math.cos(Math.PI / 12)) < 1e-8);
  edit.aim = { ...edit.aim, yaw: turned, manual: true };
  assert.equal(aim().item?.yaw, turned);
  edit.aim.yaw = 0;
  assert.equal(aim().item?.yaw, 0);
  delete edit.aim.manual;
  edit.aim.align = 'Free';
  assert.equal(aim().item?.yaw, 0);
  edit.aim.align = 'Grid';
  edit.moving = 9;
  assert.equal(aim().item?.yaw, 0);
  edit.moving = undefined;
  assert.equal(aim(0, 11).item?.yaw, 0);
  assert.equal(aim().item?.yaw, first.yaw);
  action({ type: 'siege', difficulty: 0, risks: [], confirm: true });
  const siege = world.sieges.owners.get(id)!.view();
  const next = { ...siege, combat: false, scouting: { ...siege.scouting, bearings: [2, 6] } };
  field.assaults = [{ ...siege, owner: 'next door' }, next];
  assert.equal(aim().item?.yaw, -Math.PI / 2);
  assert.equal(edit.selected?.yaw, 0);
});

const openings = [
  [ClassId.Vanguard, DefenseId.SiegeCannon],
  [ClassId.Arcanist, DefenseId.LightningSpire],
  [ClassId.Engineer, DefenseId.BoltTurret],
  [ClassId.Huntress, DefenseId.Ballista],
  [ClassId.Reaper, DefenseId.SoulLantern],
  [ClassId.Alchemist, DefenseId.PoisonVent],
] as const;

for (const [hero, kind] of openings) {
  void test(
    'a fresh ' + classes[hero].name + ' can buy a pair of flanking defenses and clear wave one',
    (t) => {
      const { world, id, order, p, action, seconds, stage, edit, estate, castle } = beginner(hero, kind);
      t.after(() => world.dispose());
      const pieces = [stage(), stage()];
      const gold = p.money.gold;
      order(
        ...pieces.map(({ x, y, z, yaw, defense }) => ({
          kind: 'defense' as const,
          x,
          y,
          z,
          yaw,
          defense: { hero: defense!.hero, kind, surface: defense!.surface },
        })),
      );
      assert.equal(p.money.gold, gold - 2 * edit.unit);
      seconds(castleRules.defenseSeconds * 2 + 1);
      assert.ok(castle().parts.every((q) => !q.unfinished));
      action({ type: 'siege', confirm: true, difficulty: 0, risks: [] });
      const battle = world.sieges.owners.get(id)!;
      assert.deepEqual(
        battle.a.structures.map((t) => t.view.yaw),
        pieces.map((q) => q.yaw),
      );
      const melee = hero === ClassId.Vanguard || hero === ClassId.Reaper;
      for (let seq = 1; battle.b.combat && !battle.lost && seq <= 120 * HZ; seq++) {
        const me = battle.a.members.get(id)!.view;
        const foe = battle.a.foes
          .map((q) => q.view)
          .filter((q) => !q.hidden && q.hp > 0)
          .sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];
        if (!foe) world.input(id, { seq, x: 0, z: 0, pitch: 0, yaw: 0, reload: true });
        else {
          const dx = foe.x - me.x,
            dz = foe.z - me.z,
            distance = Math.hypot(dx, dz);
          const dy = foe.y + geometryOf(foe).height * 0.64 - me.y - 1.35;
          // Stay near the core. A melee defender chases threats that have entered the courtyard.
          const approach = melee && distance > 1.65 && Math.hypot(foe.x, foe.z) < 11;
          world.input(id, {
            seq,
            x: 0,
            z: approach ? 1 : 0,
            pitch: Math.atan2(dy, distance),
            yaw: Math.atan2(dx, dz),
            fire: true,
          });
        }
        world.step(world.now + 1000 / HZ);
      }
      assert.equal(battle.lost, false);
      assert.equal(battle.b.combat, false);
      assert.equal(p.money.gold, gold - 2 * edit.unit);
      const result = world.sieges.secure(fieldConfig.runId, id, estate().revision, 1, world.now);
      assert.equal(result.record.gold, waveGold(1, 1));
      t.diagnostic(
        defenses[kind].name +
          ' pair cost ' +
          2 * edit.unit +
          ' gold. Core ' +
          castle().hp +
          '/' +
          castle().maxHp +
          '.',
      );
    },
  );
}
