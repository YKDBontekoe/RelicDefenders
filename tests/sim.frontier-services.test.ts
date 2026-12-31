import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { initPhysics } from '../packages/sim';
import { originAttack, hit } from '../packages/sim/damage';
import { cores } from '../packages/content/frontier/rules';
import { supplies } from '../packages/content/frontier/services';
import { discover } from '../packages/progression/collection';
import { services } from '../apps/client/play/fieldServices';
import { EnemyId, maps } from '../packages/content';
import { runeCost } from '../packages/progression/catalog';
import type { FrontierIntent } from '../packages/sim/types';
import { found, piece, homestead, fieldConfig } from './frontier.fixture';

await initPhysics();
type Service = Extract<FrontierIntent, { type: 'facility' }>['service'];
function furnish() {
  const h = homestead(2);
  const { action, p, order, seconds, player, castle } = h;
  p.money.gold = 10000;
  action(found);
  for (const core of cores.slice(1, 3)) {
    action({ type: 'upgrade', id: 0 });
    seconds(core.seconds);
  }
  player.x = 1;
  order(
    piece('forge', -5, 0),
    piece('rack', 5, 0),
    piece('market', 6, -6),
    piece('yard', 0, 7),
    piece('store', -7, -7),
  );
  function use(kind: string, service: Service, profile = p.revision) {
    return action({
      type: 'facility',
      id: castle().parts.find((q) => q.kind === kind)!.id,
      service,
      profile,
    });
  }
  return { ...h, use };
}

void test('facility quotes require a nearby finished piece, the right service, current gear and owner', (t) => {
  const { world, p, id, player, seconds, use, castle } = furnish();
  t.after(() => world.dispose());
  const craft = { type: 'rune', kind: 0 } as const;
  const initial = p.runes.length;
  player.x = -3;
  player.z = 0;
  assert.throws(() => use('forge', craft), /completed/);
  seconds(800);
  assert.throws(() => use('forge', craft, 999), /latest/);
  assert.throws(() => use('market', craft), /Approach/);
  const price = runeCost(p).essence!,
    balance = p.money.essence;
  use('forge', craft);
  assert.equal(p.money.essence, balance - price);
  assert.equal(p.runes.length, initial + 1);
  player.x = 3;
  assert.throws(() => use('rack', craft), /crafting/);
  use('rack', { type: 'display', show: true });
  const visible = world.frame(id, fieldConfig).frontier!.holdings[0].parts.find((q) => q.kind === 'rack')!;
  assert.equal(visible.display, player.deck[0].weapons[0]);
  assert.ok(!('imprint' in visible) && !('cost' in visible));
  use('rack', { type: 'display', show: false });
  assert.equal(castle().parts.find((q) => q.kind === 'rack')!.display, undefined);
  player.x = 3;
  player.z = -6;
  const money = p.money.gold,
    materials = p.materials[0];
  use('market', { type: 'supplies', buy: true });
  assert.equal(p.materials[0], materials + 1);
  use('market', { type: 'supplies', buy: false });
  assert.equal(p.money.gold, money - supplies.buy + supplies.sell);
  assert.equal(p.materials[0], materials);
  player.x = -2;
  player.z = -7;
  const item = randomUUID(),
    equipped = p.items.find((q) => q.location === 'equipped')!;
  p.items.push({ ...equipped, id: item, location: 'bag' });
  assert.throws(() => use('store', { type: 'store', item: equipped.id, location: 'vault' }), /bag or vault/);
  use('store', { type: 'store', item, location: 'vault' });
  assert.equal(p.items.at(-1)?.location, 'vault');
  use('store', { type: 'store', item, location: 'bag' });
  assert.equal(p.items.at(-1)?.location, 'bag');
});

void test('a completed training yard streams a practice target which resets without loot or siege credit', (t) => {
  const { world, p, id, player, seconds } = furnish();
  t.after(() => world.dispose());
  seconds(800);
  const a = world.field,
    member = a.members.get(id)!;
  for (let i = 0; i < 15; i++) seconds(1 / 30);
  const dummy = a.foes.find((q) => q.view.kind === EnemyId.TrainingDummy)!;
  assert.ok(dummy);
  const balance = p.money.gold;
  hit(a, originAttack(member, 'weapon', member.build[0].weapons[0], 0, member.view), dummy, 1e9);
  assert.equal(dummy.view.hp, dummy.view.maxHp);
  assert.equal(p.money.gold, balance);
  assert.equal(world.privateState(id).drops.length, 0);
  player.z = -62;
  for (let i = 0; i < 15; i++) seconds(1 / 30);
  assert.equal(a.foes.filter((q) => q.view.kind === EnemyId.TrainingDummy).length, 0);
});

void test('a trophy display shows only a boss secured in this realm and the design survives a full-price rebuild', (t) => {
  const { world, p, id, order, action, estate, player, castle, seconds } = homestead(2);
  t.after(() => world.dispose());
  action(found);
  const boss = 0;
  const place = piece('trophy', 3.35, -5);
  const forged = { ...place, display: boss };
  assert.throws(() => order(forged), /Unrecognized key/);
  order(place);
  const item = () => castle().parts[0];
  const show = (boss: number | null) =>
    action({ type: 'facility', id: item().id, service: { type: 'trophy', boss }, profile: p.revision });
  assert.throws(() => show(boss), /completed/);
  seconds(5);
  assert.throws(() => show(maps.length));
  p.collection = ['Bosses-0'];
  assert.throws(() => show(boss), /Defeat/);
  const menu = () => services(castle(), player, item(), p, world.land.seed).map((q) => q.text);
  assert.deepEqual(menu(), []);
  discover(p, 'Bosses', boss);
  assert.deepEqual(menu(), ['Display ' + maps[boss].boss]);
  player.z = -19;
  assert.throws(() => show(boss), /Approach/);
  player.z = -6;
  show(boss);
  assert.equal(estate().auto?.pieces[0].display, boss);
  const visible = world.frame(id, fieldConfig).frontier!.holdings[0].parts[0];
  assert.equal(visible.display, boss);
  assert.ok(!('discovered' in visible));
  action({ type: 'savePlan', name: 'Great hunt' });
  const plan = estate().plans[0];
  assert.equal(plan.pieces[0].display, boss);
  show(null);
  assert.equal(item().display, undefined);
  assert.equal(estate().auto?.pieces[0].display, undefined);
  const price = item().cost;
  action({ type: 'demolish', id: item().id, confirm: true });
  const money = p.money.gold;
  action({ type: 'rebuild', id: plan.id, confirm: true });
  assert.equal(p.money.gold, money - price);
  seconds(5);
  assert.equal(item().display, boss);
  assert.equal(item().unfinished, undefined);
  assert.throws(() => show(1), /Defeat/);
});
