import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { soundFile } from '../apps/client/play/soundFile';
import { soundHashes } from '../scripts/soundFiles';

void test('a sound changes its built address only when its bytes change', () => {
  const root = mkdtempSync(join(tmpdir(), 'sounds-'));
  try {
    mkdirSync(join(root, 'audio/effects'), { recursive: true });
    mkdirSync(join(root, 'voices'));
    writeFileSync(join(root, 'audio/effects/rifle-0.mp3'), 'first');
    writeFileSync(join(root, 'voices/hero0-0.mp3'), 'hello');
    const before = soundHashes(root);
    assert.deepEqual(Object.keys(before), ['audio/effects/rifle-0.mp3', 'voices/hero0-0.mp3']);
    const hash = createHash('sha256').update('first').digest('base64url').slice(0, 8);
    const rifle = 'audio/effects/rifle-0.mp3';
    assert.equal(soundFile(rifle, before), `/assets/audio/effects/rifle-0.${hash}.mp3`);
    writeFileSync(join(root, rifle), 'second');
    const after = soundHashes(root);
    assert.notEqual(soundFile(rifle, after), soundFile(rifle, before));
    assert.equal(soundFile('voices/hero0-0.mp3', after), soundFile('voices/hero0-0.mp3', before));
  } finally {
    rmSync(root, { recursive: true });
  }
});

void test('development keeps plain names and no client code skips the lookup', () => {
  assert.equal(soundFile('audio/hearth.mp3'), '/audio/hearth.mp3');
  // The built game has no /audio or /voices folder, so a direct address would be silent there.
  const direct = globSync('apps/client/{*,{play,render,ui}/**/*}.{ts,tsx}').filter((file) =>
    /['"`]\/(?:audio|voices)\//.test(readFileSync(file, 'utf8')),
  );
  assert.deepEqual(direct, []);
});
