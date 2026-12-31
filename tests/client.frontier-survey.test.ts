import test from 'node:test';
import assert from 'node:assert/strict';
import type { Profile } from '../packages/progression/types';
import { courtyard } from './frontier.courtyard';
import { fieldFocus } from '../apps/client/play/fieldKit';
import { anchor, landProblem, metres } from '../packages/content/frontier/placement';
import { field } from '../packages/content/frontier/land';
import { openLand, surveyRules } from '../packages/content/frontier/survey';
import { signpost } from '../packages/content/frontier/trails';
import { emptyEstate, type Holding } from '../packages/content/frontier/estate';
import { cores, castleRules } from '../packages/content/frontier/rules';
import type { FrontierPocket, FrontierView, Player } from '../packages/sim/types';
import { isFrontierReceipt } from '../apps/client/validate';
import { dismissGuide, junction, surveyed, seekingLand, wayfinding } from '../apps/client/play/wayfinding';
const seed = 47213;
const origin = field.spawn;
const taken: Holding = {
  ...anchor(seed, { x: 0, z: 0 }),
  name: 'Neighbor',
  id: 'fortress',
  owner: 'peer',
  hp: 2200,
  maxHp: 2200,
  geometry: 1,
  parts: [],
  level: 1,
};

void test('the starting sign stays in the safe strip when another player owns Greenvale', (t) => {
  t.after(dismissGuide);
  const frame = { land: { seed, version: field.version }, holdings: [taken] } as FrontierView;
  const p = { ...origin, id: 'explorer', y: 3 } as Player;
  const info = { estate: emptyEstate(), combat: 0 } as FrontierPocket;
  const { post, hidden } = signpost(seed, p, [taken]);
  assert.equal(hidden, false);
  assert.ok(Math.abs(post.x - origin.x) < 2 && Math.abs(post.z - origin.z) < 2);
  assert.equal(junction(frame, p, true)?.list[0].tool, 'survey');
  assert.equal(junction(frame, p, false)?.list[0].tool, 'guide');
  const plot = openLand(seed, origin, [taken])!;
  assert.ok(plot);
  surveyed(p.id, seed, plot);
  assert.ok(seekingLand(p.id));
  assert.deepEqual(wayfinding(frame, p, info, false)?.destination, anchor(seed, plot));
  assert.equal(wayfinding(frame, p, info, true)?.destination, undefined);
  assert.equal(wayfinding(frame, p, { ...info, combat: 1 }, false)?.destination, undefined);
  assert.equal(wayfinding(frame, { ...p, id: 'other' }, info, false)?.destination, undefined);
  frame.holdings.push({ ...taken, ...plot, owner: 'someone' });
  assert.equal(wayfinding(frame, p, info, false)?.destination, undefined);
  assert.ok(!seekingLand(p.id));
});

void test('a survey suggests a flat legal site away from neighbors without reserving it or leaking coordinates of others', () => {
  for (const seed of [0, 19, 372, 0xffffffff]) {
    const claims = [taken];
    for (let i = 0; i < 9; i++) {
      const result = openLand(seed, origin, claims);
      assert.ok(result);
      assert.deepEqual(result, openLand(seed, origin, claims));
      const site = anchor(seed, result);
      assert.equal(landProblem(seed, site, claims), '');
      assert.ok(claims.every((q) => metres(site, q) >= castleRules.reserve * 2 + surveyRules.margin));
      claims.push({ ...taken, ...site, id: String(i) });
    }
  }
  const reply = { request: 'survey', revision: 7, ok: true, message: 'Follow the lights' };
  assert.ok(isFrontierReceipt({ ...reply, plot: { x: -7, z: 4 } }));
  assert.ok(!isFrontierReceipt({ ...reply, plot: { x: 7, z: Infinity } }));
  assert.ok(!isFrontierReceipt({ ...reply, plot: { x: 7 } }));
});

void test('claiming Greenvale keeps village directions on the core without displacing Prepare siege', () => {
  const e = courtyard(seed, 'keeper', 200000000);
  const c = e.castle!;
  c.z = 0;
  c.parts = [];
  const w: FrontierView = {
    land: { seed, version: field.version },
    holdings: [{ ...taken, owner: c.owner }],
    now: 1,
    sites: [],
    assaults: [],
    group: [],
    geometry: 0,
  };
  const p = { ...origin, id: c.owner, state: 'alive', y: 3, yaw: 0, pitch: -0.112 } as Player;
  const actions = fieldFocus(w, p, e, {} as Profile)?.list;
  assert.equal(actions?.[0].tool, 'siege');
  assert.equal(actions?.find((q) => q.tool === 'guide')?.text, 'Find Hearthcross');
  p.z = -6.44;
  assert.equal(fieldFocus(w, p, e, {} as Profile)?.list[0].tool, 'guide');
});

void test('the owner can start a priced reclaim preview at the rubble without losing the crossroads guide', () => {
  const e = emptyEstate();
  const ruins = { ...taken, owner: 'owner', hp: 0, ruinsUntil: 1 + castleRules.ruinsLifetime };
  e.ruins = ruins;
  const w: FrontierView = {
    land: { seed, version: field.version },
    holdings: [ruins],
    now: 1,
    sites: [],
    assaults: [],
    group: [],
    geometry: 0,
  };
  const p = { ...origin, id: 'owner', state: 'alive', y: 3, yaw: 0, pitch: -0.112 } as Player;
  const focus = () => fieldFocus(w, p, e, {} as Profile);
  assert.deepEqual(focus()?.list[0], { text: 'Reclaim ruins', tool: 'reclaim', cost: cores[0].cost });
  assert.equal(focus()?.list[1].tool, 'guide');
  assert.match(focus()!.name, /7 days/);
  w.now = ruins.ruinsUntil - 30001;
  assert.match(focus()!.name, /1 min/);
  assert.equal(fieldFocus(w, { ...p, id: 'other' }, emptyEstate(), {} as Profile)?.list[0].tool, 'survey');
  p.z = -castleRules.reach - 0.01;
  assert.notEqual(focus()?.list[0].tool, 'reclaim');
  p.z = -6;
  p.riding = 0;
  assert.notEqual(focus()?.list[0].tool, 'reclaim');
  delete p.riding;
  w.now = ruins.ruinsUntil;
  assert.notEqual(focus()?.list[0].tool, 'reclaim');
});
