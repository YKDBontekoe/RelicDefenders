import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sceneSource } from '../apps/client/render/core/shaders';
import { surfaceScale } from '../apps/client/render/core/resolution';

await test('Render density follows screen density without changing desktop CSS pixels', () => {
  assert.equal(surfaceScale(1280, 720, 1, 1, false, false, false, true), 1);
  assert.equal(surfaceScale(1280, 720, 1, 2, false, false, false, true), 1.6);
  assert.equal(surfaceScale(1280, 720, 1, 1, false, true, false, true), 1.6);
  assert.equal(surfaceScale(1280, 720, 1, 2, false, true, true, true), 1);
  assert.equal(surfaceScale(844, 390, 1, 3, true, false, false, true), 2);
  assert.equal(surfaceScale(390, 844, 1, 3, true, false, false, true), 2);
  assert.equal(surfaceScale(844, 390, 0.75, 3, true, true, false, true), 0.75);
  assert.equal(surfaceScale(844, 390, 1.05, 3, true, true, false, true), 1.05);
});

await test('WebGPU render targets remain bounded at 4K, tablet, ultrawide and extreme zoom', () => {
  for (const [w, h] of [
    [844, 390],
    [1024, 1366],
    [3840, 1080],
    [3840, 2160],
    [7680, 2160],
    [12800, 720],
  ]) {
    for (const touch of [false, true])
      for (const msaa of [false, true]) {
        const budget = touch ? (msaa ? 2100000 : 4200000) : msaa ? 8300000 : 12500000;
        const scale = surfaceScale(w, h, 2, 3, touch, false, false, msaa);
        assert.ok(scale > 0 && scale <= 2);
        assert.ok(w * h * scale * scale <= budget + 0.01);
        assert.ok(w * scale <= 8192 && h * scale <= 8192);
        assert.equal(surfaceScale(h, w, 2, 3, touch, false, false, msaa), scale);
      }
  }
});

await test('Opaque instance opacity stays exact across triangles in both scene passes', () => {
  for (const masked of [false, true])
    assert.match(sceneSource(masked), /@interpolate\(flat\)\s+tint:\s*vec4f/);
});

await test('Thin MSAA silhouettes keep vertex pigment in the UNORM range before lighting', () => {
  for (const masked of [false, true]) assert.match(sceneSource(masked), /saturate\(f\.surface\.rgb\)/);
});

await test('The opaque shader permits early depth rejection while the masked path clips cutaways and dissolves', () => {
  const count = (masked: boolean) =>
    (
      sceneSource(masked)
        .replace(/\/\/[^\n]*/g, '')
        .match(/\bdiscard\s*;/g) ?? []
    ).length;
  assert.equal(count(false), 0);
  assert.equal(count(true), 2);
  const mask = sceneSource(true);
  assert.doesNotMatch(sceneSource(false), /u\.passage|threshold\s*>=\s*f\.coverage/);
  assert.match(mask, /var hidden\s*=\s*threshold\s*>=\s*f\.coverage/);
  assert.match(mask, /hidden\s*=\s*entering\s*!=\s*\(f\.coverage\s*>\s*2\.5\)/);
  assert.match(mask, /if\(hidden\)\s*\{discard;/);
  assert.match(mask, /if\(margin<0\.\)\s*\{discard;/);
});
