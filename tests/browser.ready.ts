import assert from 'node:assert/strict';
import { base, browser, button, createPage, faults } from './browser.driver';
const p = await createPage('release');
try {
  const r = await p.request.get(base + '/ready');
  assert.equal(r.status(), 200);
  const release = await p.request.get(base + '/api/release');
  assert.equal(release.status(), 200);
  const { content, protocol } = await release.json();
  const [session, clientRelease] = await Promise.all([
    p.waitForResponse((response) => new URL(response.url()).pathname === '/api/auth/get-session'),
    p.waitForResponse((response) => new URL(response.url()).pathname === '/api/release'),
    p.goto(base),
  ]);
  assert.equal(session.status(), 200);
  assert.equal(clientRelease.status(), 200);
  const loaded = await clientRelease.json();
  assert.equal(loaded.content, content);
  assert.equal(loaded.protocol, protocol);
  const play = button(p, /Play as guest/);
  await play.waitFor();
  assert.ok(await play.isEnabled());
  await p.waitForFunction(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#world');
    return (
      canvas &&
      canvas.width >= canvas.clientWidth &&
      canvas.height >= canvas.clientHeight &&
      canvas.getContext('webgpu')?.getConfiguration()?.device != null
    );
  });
  assert.deepEqual(faults, []);
  console.log(base, content, protocol, 'WebGPU, session, and realm ready');
} finally {
  await browser.close();
}
