import assert from 'node:assert/strict';
import test from 'node:test';
import { availablePlans, projectRebuild } from '../apps/client/play/fieldPlans';
import { fieldFocus } from '../apps/client/play/fieldKit';
import { parts, cores } from '../packages/content/frontier/rules';
import { HZ, initPhysics } from '../packages/sim';
import { hostileArea } from '../packages/sim/damage';
import { finishSiege } from '../packages/sim/frontier/stakes';
import { found, homestead, piece, fieldConfig, land } from './frontier.fixture';

await initPhysics();

function recovered(withTurret = false) {
  const guest = homestead();
  const { world, id, action, order, seconds, player, estate, p } = guest;
  action(found);
  order(piece('wall', -3, 5), piece('wall', 3, 5));
  seconds(30);
  if (withTurret) {
    guest.act({ type: 'create', classId: 2, name: 'Mason' });
    p.deck = [p.heroes[0].id];
    const hero = p.heroes[1];
    order({
      ...piece('defense', -4.5, 0),
      defense: { hero: hero.id, surface: 'ground', kind: hero.defenses[0] },
    });
    seconds(30);
  }
  action({ type: 'savePlan', name: 'Two wings' });
  const message = loseAndReclaim(guest);
  const focus = () => fieldFocus(world.frame(id, fieldConfig).frontier!, player, estate(), p);
  return { ...guest, focus, message };
}

function loseAndReclaim({ world, id, action }: ReturnType<typeof homestead>) {
  action({ type: 'siege', difficulty: 0, risks: [], confirm: true });
  const battle = world.sieges.owners.get(id)!;
  hostileArea(battle.a, battle.c, 1, 100000);
  world.step(world.now + 1000 / HZ);
  const { save } = finishSiege(land.seed, battle.capture(), world.now, true);
  save.estate.revision++;
  world.load(save);
  world.step(world.now + 1000 / HZ);
  return action(found);
}

void test('a repurchased foundation goes back under its surviving wall before a lost castle rebuild', (t) => {
  const guest = homestead();
  const { world, action, order, seconds, castle, p, player, estate } = guest;
  t.after(() => world.dispose());
  action(found);
  const footing = piece('foundation', 0, 5);
  order(footing, piece('wall', 0, 5, 0.4));
  seconds(15);
  action({ type: 'demolish', id: castle().parts[0].id, confirm: true });
  order(footing);
  seconds(15);
  loseAndReclaim(guest);
  const saved = estate().beforeSiege!;
  const original = structuredClone(saved);
  assert.deepEqual(
    saved.pieces.map((q) => q.kind),
    ['wall', 'foundation'],
  );
  const preview = projectRebuild(land.seed, estate(), player, p)!;
  const balance = p.money.gold;
  action({ type: 'rebuild', id: 'preSiege', limit: preview.cost, confirm: true });
  assert.ok(preview.valid, preview.issue);
  assert.equal(preview.cost, parts.wall.cost + parts.foundation.cost);
  assert.equal(p.money.gold, balance - preview.cost);
  assert.deepEqual(
    castle().parts.map((q) => q.kind),
    ['foundation', 'wall'],
  );
  assert.deepEqual(
    castle().jobs.map((j) => j.part),
    castle().parts.map((q) => q.id),
  );
  assert.deepEqual(estate().beforeSiege, original);
});

void test('two floating floor edges cannot support one another during a rebuild', (t) => {
  const guest = homestead();
  const { world, action, order, seconds, castle, p, player, estate } = guest;
  t.after(() => world.dispose());
  action(found);
  order(piece('foundation', 0, 5), piece('floor', 0, 5, 0.4), piece('floor', 4, 5, 0.4));
  seconds(15);
  action({ type: 'demolish', id: castle().parts[0].id, confirm: true });
  loseAndReclaim(guest);
  const balance = p.money.gold;
  const preview = projectRebuild(land.seed, estate(), player, p)!;
  assert.ok(!preview.valid);
  assert.match(preview.issue, /supporting edge/);
  assert.throws(() => action({ type: 'rebuild', id: 'preSiege', confirm: true }), /supporting edge/);
  assert.equal(p.money.gold, balance);
  assert.equal(castle().parts.length, 0);
  assert.equal(castle().jobs.length, 0);
});

void test('reclaiming a built castle offers the lost layout at its core, before risking a new siege', (t) => {
  const { world, focus, estate, p, message, player } = recovered();
  t.after(() => world.dispose());
  assert.equal(focus()?.list[0].text, 'Preview lost castle');
  assert.equal(focus()?.list[1].tool, 'siege');
  assert.match(message, /Core reclaimed/);
  const reloaded = JSON.parse(JSON.stringify(estate())) as ReturnType<typeof estate>;
  assert.deepEqual(
    availablePlans(reloaded).map((q) => q.name),
    ['Before the siege', 'Two wings'],
  );
  const preview = projectRebuild(land.seed, reloaded, player, p)!;
  assert.ok(preview.valid, preview.issue);
  assert.equal(preview.cost, 2 * parts.wall.cost);
  assert.equal(preview.planId, 'preSiege');
  assert.equal(preview.staged.length, 2);
  assert.equal(preview.rebuilding, true);
  assert.deepEqual(
    preview.staged.map((q) => [q.x, q.z]),
    [
      [-3, 5],
      [3, 5],
    ],
  );
  assert.match(projectRebuild(land.seed, reloaded, { x: 3, y: 3, z: 5 }, p)!.issue, /footprint/);
  assert.match(
    projectRebuild(land.seed, reloaded, player, { ...p, money: { ...p.money, gold: preview.cost - 1 } })!
      .issue,
    /gold/,
  );
  reloaded.beforeSiege!.level++;
  assert.match(projectRebuild(land.seed, reloaded, player, p)!.issue, /level 2/);
  reloaded.history.records[0].lost = false;
  assert.equal(projectRebuild(land.seed, reloaded, player, p), undefined);
  const win = fieldFocus(world.frame(player.id, fieldConfig).frontier!, player, reloaded, p);
  assert.equal(win?.list[0].tool, 'siege');
  assert.equal(estate().castle!.parts.length, 0);
  assert.equal(p.money.gold, 400 - 2 * cores[0].cost - 2 * parts.wall.cost);
});

void test('a second loss with only the reclaimed core keeps the last design through leveling', (t) => {
  const guest = homestead();
  const { world, action, order, estate, castle, player, p, seconds } = guest;
  t.after(() => world.dispose());
  p.money.gold = 5000;
  const levelUp = () => {
    action({ type: 'upgrade', id: 0 });
    seconds(cores[1].seconds + 1);
    assert.equal(castle().level, 2);
  };
  action(found);
  levelUp();
  order(piece('wall', -3, 5), piece('wall', 3, 5));
  seconds(30);
  action({ type: 'savePlan', name: 'North gate' });
  const named = structuredClone(estate().plans);
  loseAndReclaim(guest);
  const design = structuredClone(estate().beforeSiege!);
  assert.equal(design.pieces.length, 2);
  assert.match(loseAndReclaim(guest), /Preview your lost castle/);
  assert.equal(estate().beforeSiege!.pieces.length, 0);
  assert.deepEqual(availablePlans(estate()), [design, ...named]);
  const preview = () => projectRebuild(land.seed, estate(), player, p)!;
  assert.match(preview().issue, /level 2/);
  levelUp();
  const quote = preview();
  assert.equal(quote.planId, 0);
  assert.ok(quote.valid, quote.issue);
  assert.equal(quote.cost, 2 * parts.wall.cost);
  const balance = p.money.gold;
  action({ type: 'rebuild', id: quote.planId, limit: quote.cost, confirm: true });
  assert.equal(p.money.gold, balance - quote.cost);
  assert.equal(castle().jobs.length, 2);
  assert.deepEqual(estate().plans, named);
  assert.equal(preview(), undefined);
});

void test('a rebuild above the quoted price is refused before any builders or gold are committed', (t) => {
  const { world, focus, estate, action, p, castle, player } = recovered();
  t.after(() => world.dispose());
  const balance = p.money.gold;
  const price = parts.wall.cost * 2;
  const rebuild = { type: 'rebuild', id: 'preSiege', confirm: true } as const;
  assert.throws(() => action({ ...rebuild, limit: price - 1 }), /price/);
  assert.equal(p.money.gold, balance);
  assert.equal(castle().parts.length, 0);
  assert.equal(castle().jobs.length, 0);
  action({ ...rebuild, limit: price });
  assert.equal(p.money.gold, balance - price);
  assert.equal(estate().history.rebuilt, cores[0].cost + price);
  assert.equal(castle().parts.length, 2);
  assert.equal(castle().jobs.length, 2);
  assert.equal(projectRebuild(land.seed, estate(), player, p), undefined);
  assert.deepEqual(
    availablePlans(estate()).map((q) => q.name),
    ['Before the siege', 'Current layout', 'Two wings'],
  );
  assert.equal(
    focus()?.list.some((q) => q.text === 'Preview lost castle'),
    false,
  );
});

void test('a missing builder blocks the entire rebuild and never quotes a partial price for the walls', (t) => {
  const { world, p, estate, player, action, castle } = recovered(true);
  t.after(() => world.dispose());
  const preview = () => projectRebuild(land.seed, estate(), player, p)!;
  const price = preview().cost;
  assert.ok(preview().valid, preview().issue);
  assert.equal(price, 2 * parts.wall.cost + 35);
  const gold = p.money.gold;
  const builder = p.heroes.pop()!;
  const missing = preview();
  assert.equal(missing.valid, false);
  assert.match(missing.issue, /Bolt turret/);
  assert.equal(missing.cost, 0);
  assert.equal(missing.staged.length, 3);
  const recover = () => action({ type: 'rebuild', id: 'preSiege', limit: price, confirm: true });
  assert.throws(recover, /source hero/);
  assert.equal(p.money.gold, gold);
  assert.equal(castle().jobs.length, 0);
  p.heroes.push(builder);
  recover();
  assert.equal(p.money.gold, gold - price);
  assert.equal(castle().parts[2].defense?.hero, builder.id);
});
