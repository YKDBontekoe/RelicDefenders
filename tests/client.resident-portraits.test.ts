import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { drawEmblem, residentPortraits } from '../apps/client/play/emblems';
import { facilities, FacilityId } from '../packages/content/facilities';

void test('every resident badge samples inside its own portrait, including Vesper and Rowan', async () => {
  const sizes = new Map<string, { width: number; height: number }>();
  const sources = ['/art/residents.webp'];
  for (const { src, badge } of residentPortraits.values()) {
    sources.push(src);
    if (badge) sources.push(badge);
  }
  for (const src of sources) {
    const { width, height } = await sharp('apps/client/public' + src).metadata();
    sizes.set(src, { width, height });
  }
  class Portrait {
    complete = true;
    src = '';
    get naturalWidth() {
      const size = sizes.get(this.src);
      assert.ok(size, 'Missing portrait asset ' + this.src);
      return size.width;
    }
  }
  Object.assign(globalThis, { Image: Portrait });
  const seen: string[] = [];
  const canvas = {
    save() {},
    restore() {},
    beginPath() {},
    arc() {},
    clip() {},
    drawImage({ src }: Portrait, x: number, y: number, w: number, h: number) {
      const { width, height } = sizes.get(src)!;
      assert.ok(
        x >= 0 && y >= 0 && w > 0 && w === h && x + w <= width && y + h <= height,
        src + ' at ' + seen.length,
      );
      seen.push(src);
    },
  } as unknown as CanvasRenderingContext2D;
  for (const id of facilities.keys()) drawEmblem(canvas, { kind: 'resident', id }, 10, '', () => {});
  assert.equal(seen.length, facilities.length);
  assert.equal(seen[FacilityId.PortalChamber], '/art/residents.webp');
  assert.equal(residentPortraits.get(FacilityId.CursedMerchant)?.src, '/art/vesper.webp');
  assert.equal(seen[FacilityId.CursedMerchant], '/art/vesper-badge.webp');
  assert.equal(seen[FacilityId.Outskirts], '/art/rowan.webp');
});
