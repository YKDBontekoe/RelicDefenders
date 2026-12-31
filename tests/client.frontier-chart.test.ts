import assert from 'node:assert/strict';
import test from 'node:test';
import { chartLabels, chartPoint } from '../apps/client/play/fieldChart';
import { field } from '../packages/content/frontier/land';

const hero = { x: 0, z: 6 };
const coffer = { x: -28, z: 16, name: 'Buried coffer' };
const shrine = { x: 29, z: 32, name: 'Sunken shrine' };
function labelOffset(value: string) {
  return parseFloat(value) * 3.36;
}

void test('the near coffer and shrine leave the centre arrow clear on the Greenvale road', () => {
  const labels = chartLabels(hero, [coffer, shrine], []);
  assert.equal(labels.size, 2);
  for (const site of [coffer, shrine]) {
    const label = labels.get(site)!;
    const dx = ((site.x - hero.x) * 168) / field.view + labelOffset(label.marginLeft);
    const dy = ((hero.z - site.z) * 168) / field.view + labelOffset(label.marginTop);
    assert.ok(Math.abs(dx) > labelOffset(label.maxWidth) / 2 + 13 || Math.abs(dy) > 21);
  }
  assert.equal(chartPoint(hero, { x: hero.x, z: hero.z + field.view }).top, '0%');
  assert.equal(chartPoint(hero, { x: hero.x + field.view, z: hero.z }).left, '100%');
});

void test('pin text avoids visible attackers and gives way to nearby players without moving the marker', () => {
  const group = Array.from({ length: 10 }, (_, i) => ({ ...shrine, name: 'Visitor ' + i }));
  const labels = chartLabels(hero, group, [{ ...shrine, z: shrine.z + 18 }]);
  assert.ok(labels.size > 0 && labels.size < group.length);
  assert.ok(labels.has(group[0]));
  const positions = new Set<string>();
  for (const [pin, label] of labels) {
    const shift = label.marginLeft + ':' + label.marginTop;
    assert.ok(!positions.has(shift));
    positions.add(shift);
    assert.ok(labelOffset(label.marginTop) > -20);
    assert.deepEqual(chartPoint(hero, pin), chartPoint(hero, shrine));
  }
});
