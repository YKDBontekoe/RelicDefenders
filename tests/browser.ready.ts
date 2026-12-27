import assert from 'node:assert/strict';
import { base, browser, button, createPage, faults } from './browser.driver';
const p = await createPage('release');
try {
  const r = await p.request.get(base + '/ready');
  assert.equal(r.status(), 200);
  const release = await p.request.get(base + '/api/release');
  assert.equal(release.status(), 200);
  const { content, protocol } = await release.json();
  await p.goto(base);
  const play = button(p, /Play as guest/);
  await play.waitFor();
  assert.ok(await play.isEnabled());
  assert.equal(await p.getByText('Realm online').count(), 1);
  assert.deepEqual(faults, []);
  console.log(base, content, protocol, 'WebGPU, session, and realm ready');
} finally {
  await browser.close();
}
