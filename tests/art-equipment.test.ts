import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { canonicalSlots, gearFinish, SlotId, tiers } from '../packages/progression/catalog';
import { weapons, WeaponId } from '../packages/content';
import { equipmentGrid, equipmentIcon, equipmentSheet } from '../apps/client/ui/equipmentArt';
import { actor } from '../apps/client/render/actors/actors';
import { ID } from '../apps/client/render/core/sculpt';

void test('all equipment families have distinct, padded icons at every finish', async () => {
  const icons = [
    ...weapons.map((_, id) => equipmentIcon(SlotId.MainHand, id)),
    ...canonicalSlots.slice(1).map((slot) => equipmentIcon(slot)),
  ];
  assert.deepEqual(
    icons.sort((a, b) => a - b),
    Array.from({ length: equipmentGrid ** 2 }, (_, i) => i),
  );
  assert.equal(equipmentIcon(SlotId.OffHand, 1), equipmentIcon(SlotId.MainHand, 1));
  assert.equal(equipmentIcon(SlotId.LeftRing), equipmentIcon(SlotId.RightRing));
  for (let i = SlotId.RelicI; i <= SlotId.RelicIv; i++)
    assert.equal(equipmentIcon(i), equipmentIcon(SlotId.RelicI));

  const cells = new Set<string>();
  for (const style of new Set(tiers.map((_, tier) => gearFinish(tier)))) {
    const file = 'apps/client/public/art/' + equipmentSheet(style);
    const { info, data } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const size = info.width / equipmentGrid;
    assert.equal(info.height, info.width);
    assert.ok(Number.isInteger(size) && size >= 96);
    for (const n of icons) {
      const x = (n % equipmentGrid) * size,
        y = Math.floor(n / equipmentGrid) * size;
      let lit = 0;
      const tile = Buffer.alloc(size * size * 3);
      for (let j = 0; j < size; j++) {
        const start = ((y + j) * info.width + x) * 3;
        data.copy(tile, j * size * 3, start, start + size * 3);
        for (let i = 0; i < size; i++) {
          const k = start + i * 3;
          if (Math.max(data[k], data[k + 1], data[k + 2]) < 158) continue;
          assert.ok(Math.min(i, j, size - 1 - i, size - 1 - j) >= 2, 'bleed at ' + file + ' / ' + n);
          lit++;
        }
      }
      assert.ok(lit > size * size * 0.024, 'empty icon ' + file + ' / ' + n);
      cells.add(tile.toString('latin1'));
    }
  }
  assert.equal(cells.size, icons.length * 5);
});

void test('both hands use the equipped finish, element and skin at every held detail level', () => {
  for (const [id] of weapons.entries()) {
    for (const detail of [0, 1, 2]) {
      const keys: string[] = [];
      actor(
        {
          light() {},
          draw(key) {
            if (key.startsWith('weapon/') || key.startsWith('guard/')) keys.push(key);
          },
        },
        ID,
        { classId: 2, weapon: id, finish: 4, skin: 2, element: 3 },
        { battle: true, time: 0.57, detail },
      );
      const primary = 'weapon/' + id + '/3/2/4';
      assert.equal(keys[0], primary);
      if (id === WeaponId.DualDaggers) assert.deepEqual(keys, [primary, primary]);
      else if (id === WeaponId.SwordAndShield) assert.match(keys[1], /^guard\/.+\/3\/4$/);
      else assert.equal(keys.length, 1);
    }
  }
});
