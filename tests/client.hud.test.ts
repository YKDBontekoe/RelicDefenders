import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hudFrame, aspects, defaultHud } from '../apps/client/play/hudLayout';
import { desktopMapFrame, miniLayout } from '../apps/client/play/labelSpace';

const resolutions = [
  [1280, 720],
  [1920, 1080],
  [2560, 1440],
  [3840, 2160],
  [2560, 1080],
  [3440, 1440],
  [3840, 1080],
  [5120, 1440],
];
void test('HUD and minimap stay centred and inside their safe frame at every supported resolution', () => {
  for (const [w, h] of resolutions)
    for (const hudAspect of aspects) {
      for (const hud of [0.7, 1, 1.5])
        for (const safeX of [0, 10])
          for (const safeY of [0, 10]) {
            const { x, y, width, height } = hudFrame(w, h, { ...defaultHud, hudAspect, hud, safeX, safeY });
            assert.equal(x * 2 + width, w);
            assert.equal(y * 2 + height, h);
            const effectiveWidth =
              hudAspect === 'Native' ? w : Math.min(w, (h * (hudAspect === '16:9' ? 16 : 21)) / 9);
            assert.ok(Math.abs(width - effectiveWidth * (1 - safeX / 50)) < 0.001);
            const unit = Math.min(1.5, Math.max(0.81, h / 880)) * hud;
            for (const left of [true, false]) {
              const { cx, cy, radius } = miniLayout(w, h, unit, hud, left, width, y);
              assert.equal(cx < w / 2, left);
              assert.ok(cx - radius - 10 * unit >= x - 0.01 && cx + radius + 10 * unit <= w - x + 0.01);
              assert.ok(
                cy - radius - 10 * unit >= y - 0.01 && cy + radius + 10 * unit < y + height * 0.31 + 0.01,
              );
            }
            const map = desktopMapFrame(w, h, width * 0.48, hud, y)!;
            assert.equal(map.x + map.width / 2, w / 2);
            assert.equal(map.y + map.height / 2, h / 2);
            assert.equal(map.height, height);
          }
    }
});
