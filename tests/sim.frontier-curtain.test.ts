import assert from 'node:assert/strict';
import test from 'node:test';
import { footprint } from '../packages/content/frontier/placement';
import { courtyard } from './frontier.courtyard';

void test('the built courtyard meets both tower centres and seals every course on all four sides', () => {
  const c = courtyard(47213, 'keeper', 200000000).castle!;
  const blocks = c.parts
    .filter((q) => ['watch', 'bastion', 'reinforced', 'wall', 'gatehouse', 'half'].includes(q.kind))
    .map((q) => ({ ...footprint(c, q), piece: q.kind }));
  const front = blocks.find((q) => q.piece === 'bastion' && q.x > c.x)!;
  const rear = blocks.find((q) => q.piece === 'watch' && q.x > c.x)!;
  assert.equal(front.x, rear.x, 'the side walls run down the centre of both towers');
  function course(axis: 'x' | 'z', line: number, above: number) {
    const cross = axis === 'x' ? 'z' : 'x';
    const width = axis === 'x' ? 'w' : 'd';
    const row = blocks
      .filter((q) => q[cross] === line && q.y < c.y + above && q.y + q.h > c.y + above)
      .sort((a, b) => a[axis] - b[axis]);
    assert.ok(row.length > 2, 'missing a curtain between towers');
    assert.match(row[0].piece, /^(bastion|watch)$/);
    assert.match(row.at(-1)!.piece, /^(bastion|watch)$/);
    for (let i = 1; i < row.length; i++) {
      const left = row[i - 1],
        right = row[i];
      assert.equal(
        left[axis] + left[width] / 2,
        right[axis] - right[width] / 2,
        `${left.piece} should meet ${right.piece} on ${cross}=${line} at ${above}m`,
      );
    }
  }
  for (const height of [0.8, 2.4]) {
    course('x', front.z, height);
    course('x', rear.z, height);
    course('z', front.x, height);
    course('z', 2 * c.x - front.x, height);
  }
  course('x', front.z, 4.8);
});
