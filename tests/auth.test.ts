import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Pool } from 'pg';
import Fastify from 'fastify';
import { registerAuth } from '../apps/server/auth';
import { origin } from '../apps/server/config';
import { randomUUID } from 'node:crypto';

await test(
  'Guest session and email handoff issue a single verified identity change',
  { skip: !process.env.INTEGRATION_DATABASE_URL },
  async (t) => {
    const url = process.env.INTEGRATION_DATABASE_URL!;
    assert.ok(new URL(url).pathname.endsWith('_integration'));
    const pool = new Pool({ connectionString: url });
    const app = Fastify();
    t.after(async () => {
      await app.close();
      await pool.end();
    });
    const links: string[][] = [];
    await registerAuth(app, pool, async (a, b) => links.push([a, b]));
    let cookie = '';
    const send = async (path: string, payload?: object) => {
      const r = await app.inject({
        method: payload ? 'POST' : 'GET',
        url: '/api/auth/' + path,
        headers: { cookie, origin },
        payload,
      });
      assert.equal(r.statusCode, 200, r.statusCode !== 200 ? r.body : '');
      const cookies = r.cookies.filter((c) => c.value);
      if (cookies.length) cookie = cookies.map((c) => c.name + '=' + c.value).join('; ');
      return r.json();
    };
    const guest = await send('sign-in/anonymous', {});
    assert.equal((await send('get-session')).user.isAnonymous, true);
    const guestCookie = cookie;
    const address = 'hero.' + randomUUID() + '@example.com';
    const credentials = { email: address, password: randomUUID() };
    const user = await send('sign-up/email', { ...credentials, name: 'Test captain' });
    assert.deepEqual(links, [[guest.user.id, user.user.id]]);
    assert.equal((await send('get-session')).user.id, user.user.id);
    await send('sign-out', {});
    cookie = guestCookie;
    assert.equal(await send('get-session'), null);
    cookie = '';
    await send('sign-in/email', credentials);
    assert.equal((await send('get-session')).user.id, user.user.id);
  },
);
