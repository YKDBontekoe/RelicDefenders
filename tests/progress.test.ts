import { canonical } from '../packages/progression/catalog';
import { registerActions } from '../packages/progression/dispatch';
import test from 'node:test';
import assert from 'node:assert/strict';
import { classes, maps, ModeId, pets, weapons } from '../packages/content';
import {
  applyReward,
  bindEquipped,
  buildHero,
  canTrade,
  capacity,
  codex,
  collectionPercent,
  defaultAppearance,
  dropOdds,
  formatStats,
  formatCost,
  inspection,
  itemStats,
  masteryRequired,
  petPoints,
  previewCraft,
  previewLoot,
  proficiency,
  proficiencyXP,
  quality,
  refreshChallenges,
  resolvedElement,
  rollItem,
  rollQuality,
  runeStats,
  runeTypes,
  skillCost,
  skillPoints,
  skillPreview,
  skillRoute,
  skillTree,
  socketOf,
  styleEffects,
  styleReward,
  styleUnlocked,
  tiers,
  toLoadout,
  tradeRule,
  uniqueChance,
  uniques,
  updateCollection,
  validateProgression,
  xpRequired,
} from '../packages/progression';
import type { Appearance, CraftAction } from '../packages/progression';
import { parseAction, parseSocial, requiredStation } from '../packages/db/validation';
import { drop, fixture, reward } from './progress.fixture';

void test('all skill paths are reachable and alter the active build in their scope', () => {
  validateProgression();
  assert.equal(skillTree.length, 1258);
  const f = fixture(),
    { p, h } = f;
  h.level = 100;
  for (const node of skillTree) {
    h.classId = node.tree === 'class' ? node.subject : 2;
    h.skills = [];
    const selected = skillRoute(h, [], node);
    assert.equal(skillPreview(h, selected, skillPoints(p, h)), '', node.branch + ' ' + node.name);
    if (node.tree === 'ability') {
      if (node.subject >= 24) h.ultimate = node.subject;
      else h.abilities[0] = node.subject;
    }
    if (node.tree === 'defense') h.defenses[0] = node.subject;
    if (node.weapon !== undefined) p.items[0].weapon = node.weapon;
    h.skills = selected.slice(0, -1);
    const previous = buildHero(p, h);
    h.skills = selected;
    assert.notDeepEqual(buildHero(p, h), previous, node.branch + ' ' + node.name);
  }
  assert.equal(skillPoints(p, h), 125);
  assert.ok(skillCost(skillTree.map((n) => n.id)) > skillPoints(p, h));
  assert.match(skillPreview(h, [8], skillPoints(p, h)), /Connect/);
  assert.match(skillPreview(h, [0, 0], skillPoints(p, h)), /only/);
  assert.match(skillPreview(h, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], skillPoints(p, h)), /keystone/);
  assert.deepEqual(
    new Set(skillTree.filter((n) => n.mobility).map((n) => n.mobility)),
    new Set(['airDash', 'wallRun', 'glide', 'grapple', 'slam', 'teleport']),
  );
});

void test('cross-class disciplines unlock and refund abilities, defenses and ultimates safely', () => {
  const { p, act, h } = fixture(0);
  h.level = 100;
  for (const [kind, id] of [
    ['defense', 8],
    ['ability', 7],
    ['ultimate', 26],
  ] as const) {
    const command = { type: 'tool', hero: h.id, slot: 0, kind, id } as const;
    assert.throws(() => act(command), /Learn/);
    const node = skillTree.find(
      (n) => n.tree === (kind === 'defense' ? 'defense' : 'ability') && n.subject === id && n.unlock,
    )!;
    assert.throws(() => act({ type: 'skills', hero: h.id, skills: [node.id] }), /Connect/);
    act({ type: 'skills', hero: h.id, skills: skillRoute(h, h.skills, node) });
    act(command);
  }
  let build = toLoadout(p)[0];
  assert.equal(build.defenses[0].id, 8);
  assert.equal(build.abilities[0].id, 7);
  assert.equal(build.ultimate.id, 26);
  act({ type: 'skills', hero: h.id, skills: [] });
  build = toLoadout(p)[0];
  assert.deepEqual(
    build.abilities.map((a) => a.id),
    [0, 1, 2, 3],
  );
  assert.deepEqual(
    build.defenses.map((a) => a.id),
    [0, 1, 2, 3],
  );
  assert.equal(build.ultimate.id, 24);
});

void test('all classes, duplicates, four-hero deck, reserve roster, private inspection and prestige', () => {
  const { p, act, h, ctx } = fixture(0);
  for (let i = 0; i < 6; i++) act({ type: 'create', classId: i, name: 'Hero ' + i });
  assert.equal(p.heroes.length, 7);
  assert.equal(p.deck.length, 4);
  assert.equal(new Set(p.heroes.map((v) => v.classId)).size, 6);
  assert.equal(new Set(classes.map((_, i) => JSON.stringify(defaultAppearance(i)))).size, 6);
  assert.throws(() => act({ type: 'deck', deck: [h.id, h.id] }));
  const roster = p.heroes.slice(3).map((v) => v.id);
  act({ type: 'deck', deck: roster });
  const publicView = inspection(p);
  assert.equal(publicView.display.length, 3);
  assert.equal(JSON.stringify(publicView).includes(p.items[6].id), false);
  assert.equal(JSON.stringify(publicView).includes(p.runes[0].id), false);
  applyReward(p, reward(p, { xp: 150 }), ctx);
  assert.equal(h.level, 1);
  assert.deepEqual(
    p.heroes.slice(3).map((hero) => hero.level),
    [2, 2, 2, 2],
  );
  act({ type: 'deck', deck: [h.id] });
  h.level = 99;
  const equipment = [...h.gear];
  applyReward(p, reward(p, { xp: xpRequired(99) + masteryRequired * 2 + 10 }), ctx);
  assert.equal(h.level, 100);
  assert.equal(p.mastery, 2);
  assert.equal(p.masteryXp, 10);
  act({ type: 'prestige', hero: h.id, confirm: true });
  assert.deepEqual([h.level, h.xp, h.prestige], [1, 0, 1]);
  assert.deepEqual(h.gear, equipment);
  assert.ok(p.cosmetics.includes(12));
  assert.equal(proficiency(proficiencyXP(50) * 4), 50);
});

void test('each boss unlocks one aura or trail for both new and existing heroes', () => {
  const { p, act, h, ctx } = fixture();
  const change = (appearance: Partial<Appearance>) => act({ type: 'appearance', hero: h.id, appearance });
  const create = (appearance: Partial<Appearance>) =>
    act({ type: 'create', classId: 0, name: 'Rook', appearance });
  for (const kind of ['aura', 'trail'] as const) {
    assert.equal(h.appearance[kind], 0);
    for (let id = 1; id < styleEffects.length; id++) {
      assert.throws(() => create({ [kind]: id }), /locked/);
      assert.throws(() => change({ [kind]: id }), /locked/);
    }
  }
  assert.equal(p.heroes.length, 1);
  assert.deepEqual(h.appearance, defaultAppearance(h.classId));
  applyReward(p, reward(p, { bosses: [0, 1], loot: [] }), ctx);
  change({ aura: 1, trail: 4 });
  assert.throws(() => change({ trail: 1 }), /trail is locked/);
  create({ aura: 1, trail: 4 });
  for (const hero of toLoadout(p)) {
    assert.equal(hero.appearance?.aura, 1);
    assert.equal(hero.appearance?.trail, 4);
  }
  change({ aura: 0, trail: 0 });
  assert.deepEqual(h.appearance, defaultAppearance(h.classId));
});

void test('a visiting Rift boss is discovered without revealing its home region', () => {
  const { p, ctx } = fixture();
  const base = reward(p, { bosses: [4], loot: [] });
  applyReward(p, { ...base, config: { ...base.config, map: 0, mode: ModeId.EndlessRift } }, ctx);
  assert.ok(p.discovered.includes('Bosses-4'));
  assert.ok(p.discovered.includes('Maps-0'));
  assert.ok(!p.discovered.includes('Maps-4'));
});

void test('every regional boss grants exactly its advertised effect, even out of order', () => {
  const rewards = new Set<string>();
  for (const boss of maps.keys()) {
    const { p, ctx } = fixture();
    applyReward(p, reward(p, { bosses: [boss], loot: [] }), ctx);
    const unlocked: string[] = [];
    for (const kind of ['aura', 'trail'] as const)
      for (const [id, effect] of styleEffects.entries())
        if (id && styleUnlocked(p, kind, id)) unlocked.push(effect.name + ' ' + kind);
    assert.deepEqual(unlocked, [styleReward(boss + 1)]);
    rewards.add(unlocked[0]);
  }
  assert.equal(rewards.size, 2 * (styleEffects.length - 1));
});

void test('old selections stay hidden until earned and never block other appearance edits', () => {
  const { p, act, h, ctx } = fixture();
  h.appearance.aura = 1;
  h.appearance.trail = 1;
  assert.deepEqual(inspection(p).deck[0].appearance, defaultAppearance(h.classId));
  applyReward(p, reward(p), ctx);
  assert.deepEqual(toLoadout(p)[0].appearance, { ...defaultAppearance(h.classId), aura: 1 });
  act({ type: 'appearance', hero: h.id, appearance: { hair: 3 } });
  assert.deepEqual(h.appearance, { ...defaultAppearance(h.classId), aura: 1, hair: 3 });
});

void test('each rarity, gear slot, weapon and boss has a valid roll and published source', () => {
  const { p, ctx, h, act } = fixture();
  const chance = dropOdds(5);
  for (let i = 0; i < tiers.length; i++) {
    assert.ok(Math.abs(tiers[i].chance - chance[i]) < 1e-10);
    for (let w = 0; w < weapons.length; w++) {
      const item = rollItem(ctx.uuid(), ctx.rand, 0, w, i, 100, 0);
      assert.equal(item.affixes.length, tiers[i].affixes);
      assert.equal(item.effects.length, tiers[i].effects);
      assert.ok(item.sockets.length <= tiers[i].sockets);
      assert.ok(item.affixes.every((a) => a.min <= a.value && a.value <= a.max));
      assert.equal(new Set(item.affixes.map((a) => a.stat)).size, item.affixes.length);
      assert.ok(rollQuality(item) >= 0 && rollQuality(item) <= 100);
      assert.ok(formatStats(itemStats(p, item)).length);
    }
  }
  for (let d = 0; d < 15; d++)
    for (let bonus = 0; bonus < 250; bonus += 25) {
      const odds = dropOdds(d, bonus);
      assert.equal(odds.length, 8);
      assert.ok(odds.every((n) => n > 0));
      assert.ok(Math.abs(odds.reduce((a, b) => a + b) - 100) < 1e-8);
    }
  const discount = { stat: 'towerCost', min: -5, max: -1, locked: false, masterwork: 0 } as const;
  assert.equal(quality({ ...discount, value: -5 }), 100);
  assert.equal(quality({ ...discount, value: -1 }), 0);
  maps.forEach((map, i) => {
    p.pity[i] = 14;
    assert.equal(uniqueChance(p, i), 100);
    const item = previewLoot(p, drop(p, { boss: i, map: i }), 6);
    assert.equal(item.name, uniques[i].name);
    assert.equal(item.unique, i);
    assert.equal(item.effects[0], 12 + i);
    assert.ok(item.tier >= 4);
    assert.ok(codex.find((c) => c.id === 'Uniques-' + i)?.source.includes(map.boss));
    applyReward(p, reward(p, { loot: [drop(p, { boss: i, map: i })] }), ctx);
    assert.equal(p.pity[i], 0);
  });
  for (let slot = 0; slot < 16; slot++) {
    const gear = rollItem(ctx.uuid(), ctx.rand, slot, 2, 5, 32, 1);
    p.items.push(gear);
    act({ type: 'equip', hero: h.id, slot, item: gear.id });
    assert.equal(h.gear[slot], gear.id);
    assert.ok(gear.bound);
  }
  assert.equal(inspection(p).gear[0].length, 16);
});

void test('gear eligibility, party binding, favorite protection and mixed six-piece sets', () => {
  const { p, ctx, h, act } = fixture();
  const item = rollItem(ctx.uuid(), ctx.rand, 0, 1, 7, 1, 0, -1, [p.id, 'friend']);
  assert.equal(tradeRule(item), 'party');
  assert.equal(canTrade(item), false);
  assert.equal(canTrade(item, 'friend'), true);
  assert.equal(canTrade(item, 'stranger'), false);
  item.favorite = true;
  assert.equal(canTrade(item, 'friend'), false);
  const restricted = rollItem(ctx.uuid(), ctx.rand, 0, 1, 6, 1, 0);
  assert.equal(canTrade(restricted), true);
  bindEquipped(restricted);
  assert.equal(canTrade(restricted), false);
  for (const [n, slot] of [0, 2, 3, 7, 8, 12].entries()) {
    const piece = rollItem(ctx.uuid(), ctx.rand, slot, 1, 0, 2, 0);
    piece.set = 0;
    p.items.push(piece);
    act({ type: 'equip', hero: h.id, slot, item: piece.id });
    const stats = buildHero(p, h).stats!;
    if (n === 1) assert.ok((stats.damage ?? 0) >= 8);
    assert.equal(!!stats.chainOnCrit, n >= 3);
    assert.equal(!!stats.summonOnCrit, n >= 5);
  }
});

void test('ascension previews predict binding and party eligibility at the destination rarity', () => {
  const { p, ctx, h, act } = fixture();
  p.money = { gold: 400000, essence: 10000, crystals: 1000, valor: 100, shards: 30 };
  p.materials.fill(300);
  for (const tier of [3, 4, 5, 6]) {
    const item = rollItem(ctx.uuid(), ctx.rand, 0, 1, tier, 1, 0, -1, [p.id, 'friend']);
    p.items.push(item);
    const action: CraftAction = { type: 'craft', item: item.id, op: 'ascend' };
    const { description } = previewCraft(p, action);
    act(action);
    assert.equal(item.tier, tier + 1);
    assert.equal(description.includes('Party trade only'), tradeRule(item) === 'party');
    bindEquipped(item);
    assert.equal(description.includes('Binds on equip'), item.bound);
  }
  const worn = rollItem(ctx.uuid(), ctx.rand, 0, 1, 4, 1, 0);
  p.items.push(worn);
  act({ type: 'equip', hero: h.id, slot: 0, item: worn.id });
  const action: CraftAction = { type: 'craft', item: worn.id, op: 'ascend' };
  assert.match(previewCraft(p, action).description, /Binds immediately/);
  act(action);
  assert.equal(worn.bound, true);
  assert.match(previewCraft(p, action).description, /Remains bound/);
  const unique = rollItem(ctx.uuid(), ctx.rand, 0, 1, 4, 1, 0, 0);
  p.items.push(unique);
  assert.match(
    previewCraft(p, { ...action, item: unique.id }).description,
    /Party trade only. Binds on equip/,
  );
});

void test('eleven forge services preview costs, preserve locks and remove sacrifices once', () => {
  const { p, ctx, act } = fixture();
  p.money = { gold: 100000, essence: 10000, crystals: 1000, valor: 100 };
  p.materials.fill(100);
  const gear = rollItem(ctx.uuid(), ctx.rand, 0, 1, 3, 1, 0);
  gear.sockets = [];
  const sacrifice = rollItem(ctx.uuid(), ctx.rand, 0, 2, 3, 31, 0);
  p.items.push(gear, sacrifice);
  const perform = (op: CraftAction['op'], option?: number, target = gear) => {
    const action: CraftAction = {
      type: 'craft',
      item: target.id,
      op,
      option,
      sacrifice: sacrifice.id,
      confirmTier: target.tier,
    };
    const preview = previewCraft(p, action);
    assert.ok(formatCost(preview.cost).length && preview.description.length);
    const gold = p.money.gold;
    act(action);
    if (preview.cost.gold) assert.equal(p.money.gold, gold - preview.cost.gold);
  };
  act({ type: 'favorite', item: gear.id });
  assert.throws(() => perform('salvage'), /Unlock/);
  act({ type: 'favorite', item: gear.id });
  perform('upgrade');
  assert.equal(gear.level, 2);
  act({ type: 'lock', item: gear.id, affix: 0 });
  const old = gear.affixes[0].value;
  perform('reforge');
  assert.equal(gear.affixes[0].value, old);
  perform('ascend');
  assert.equal(gear.tier, 4);
  assert.equal(gear.effects.length, 1);
  perform('enchant', gear.element === 3 ? 4 : 3);
  assert.ok(gear.element >= 3);
  perform('unlock');
  assert.equal(gear.sockets.length, 1);
  const previous = rollQuality(gear);
  perform('infuse');
  assert.equal(gear.level, 31);
  assert.equal(previous, rollQuality(gear));
  assert.ok(!p.items.includes(sacrifice));
  perform('transmog', gear.skin === 2 ? 3 : 2);
  const copy = rollItem(ctx.uuid(), ctx.rand, 0, 1, 4, 1, 0);
  copy.effects = [gear.effects[0] === 2 ? 3 : 2];
  p.items.push(copy);
  perform('extract', 0, copy);
  assert.ok(!p.items.includes(copy));
  assert.equal(p.effects[copy.effects[0]], 1);
  perform('imprint', copy.effects[0]);
  assert.deepEqual(gear.effects, copy.effects);
  assert.equal(p.effects[copy.effects[0]], 0);
  perform('masterwork', 1);
  assert.ok(gear.bound);
  assert.equal(gear.affixes[1].masterwork, 1);
  act({ type: 'socket', item: gear.id, slot: 0, rune: p.runes[0].id });
  perform('salvage');
  assert.ok(!p.items.includes(gear));
  assert.equal(socketOf(p, p.runes[0].id), undefined);
  assert.equal(p.discovered.filter((k) => k.startsWith('Recipes-')).length, 11);
});

void test('every rune can be made, fused, socketed, moved, leveled and specialized', () => {
  const { p, h, act, ctx } = fixture();
  p.money.essence = 5000;
  const gear = rollItem(ctx.uuid(), ctx.rand, 12, -1, 2, 1, 0);
  p.items.push(gear);
  act({ type: 'equip', hero: h.id, slot: 12, item: gear.id });
  for (const [kind, type] of runeTypes.entries()) {
    act({ type: 'rune', kind });
    const rune = p.runes.at(-1)!;
    act({ type: 'rune', kind });
    const duplicate = p.runes.at(-1)!;
    act({ type: 'fuse', rune: rune.id, consume: duplicate.id });
    assert.equal(rune.level, 2);
    assert.equal(p.runes.includes(duplicate), false);
    act({ type: 'socket', item: h.gear[0]!, slot: 0, rune: rune.id });
    assert.equal(socketOf(p, rune.id)?.id, h.gear[0]);
    act({ type: 'socket', item: gear.id, slot: 0, rune: rune.id });
    assert.equal(socketOf(p, rune.id)?.id, gear.id);
    if (type.element) assert.equal(resolvedElement(p, gear), type.element);
    applyReward(p, reward(p, { xp: 12000, loot: [] }), ctx);
    assert.equal(rune.level, 10);
    const base = structuredClone(runeStats(rune));
    for (let spec = 0; spec < 4; spec++) {
      act({ type: 'specialize', rune: rune.id, spec });
      assert.notDeepEqual(base, runeStats(rune));
    }
    act({ type: 'socket', item: gear.id, slot: 0, rune: null });
  }
});

void test('all companions grow in three stages, unlock branches and wear gear', () => {
  const { p, h, act, ctx } = fixture();
  p.money = { gold: 5000, essence: 5000, crystals: 50, valor: 500 };
  for (let i = 0; i < pets.length; i++) {
    act({ type: 'buy', kind: 'egg', id: i });
    act({ type: 'hatch', kind: i });
    const pet = p.pets.at(-1)!;
    act({ type: 'pet', hero: h.id, pet: pet.id });
    assert.equal(buildHero(p, h).pet?.id, i);
    assert.equal(pet.stage, 0);
    applyReward(p, reward(p, { xp: 900, loot: [] }), ctx);
    assert.equal(pet.stage, 1);
    applyReward(p, reward(p, { xp: 3000, loot: [] }), ctx);
    assert.equal(pet.stage, 2);
    assert.equal(petPoints(pet), 5);
    assert.throws(() => act({ type: 'petSkill', pet: pet.id, skills: [4] }));
    act({ type: 'petSkill', pet: pet.id, skills: [0, 1, 2, 3, 6] });
    act({ type: 'petGear', pet: pet.id, gear: 2, accessory: 1 });
    assert.equal(buildHero(p, h).pet?.accessory, 1);
  }
  assert.equal(p.discovered.filter((k) => k.startsWith('Pets-')).length, pets.length);
});

void test('a mature companion takes a form and changes it freely', () => {
  const { p, act, h } = fixture();
  const pet = p.pets[0];
  act({ type: 'pet', hero: h.id, pet: pet.id });
  pet.stage = 1;
  assert.throws(() => act({ type: 'petForm', pet: pet.id, form: 0 }), /Mature/);
  assert.equal('form' in buildHero(p, h).pet!, false);
  pet.stage = 2;
  const before = structuredClone(p.money);
  for (const form of [1, 0] as const) {
    act({ type: 'petForm', pet: pet.id, form });
    assert.equal(buildHero(p, h).pet?.form, form);
  }
  assert.deepEqual(p.money, before);
  assert.throws(() => parseAction({ type: 'petForm', pet: pet.id, form: 2 }));
  assert.deepEqual(parseAction({ type: 'petForm', pet: pet.id, form: 1 }), {
    type: 'petForm',
    pet: pet.id,
    form: 1,
  });
  assert.throws(() => act({ type: 'petForm', pet: 'someone-elses', form: 1 }));
  // Visitors see the form of a companion that roams the castle.
  act({ type: 'pet', hero: h.id, pet: null });
  assert.equal(inspection(p).pets.find((roaming) => roaming.kind === pet.kind)?.form, 0);
});

void test('explicit protection overrides automatic salvage for that drop only', () => {
  const { p, act, ctx } = fixture();
  act({ type: 'options', salvage: 3 });
  const keep = drop(p, { seed: 7 }),
    dismantle = drop(p, { id: ctx.uuid(), seed: 7 });
  assert.equal(previewLoot(p, keep, 1).tier, 0);
  // Neither roll is an upgrade. Empty slots have an independent keep rule.
  for (const id of p.heroes[0].gear) if (id) p.items.find((x) => x.id === id)!.level = 100;
  const slot = previewLoot(p, keep, 1).slot;
  for (const [index, id] of p.heroes[0].gear.entries())
    if (!id && canonical(index) === slot) {
      const worn = rollItem(ctx.uuid(), ctx.rand, slot, 0, 3, 100, 0);
      p.items.push(worn);
      act({ type: 'equip', hero: p.deck[0], slot: index, item: worn.id });
    }
  const initial = p.items.length;
  applyReward(p, reward(p, { result: 'checkpoint', protectedId: keep.id, loot: [keep, dismantle] }), ctx);
  assert.equal(p.items.length, initial + 1);
  assert.equal(p.items.at(-1)?.sourceDrop, keep.id);
  assert.ok(!p.items.some((i) => i.sourceDrop === dismantle.id));
});

void test('challenge rerolls, UTC turnover, accumulating weeklies, completion awards and private overflow', () => {
  const { p, act, ctx } = fixture();
  const daily = p.challenges.filter((c) => c.category === 'daily');
  const weekly = p.challenges.find((c) => c.category === 'weekly')!;
  assert.equal(daily.length, 3);
  act({ type: 'challenge', op: 'reroll', id: daily[0].id });
  assert.throws(() => act({ type: 'challenge', op: 'reroll', id: daily[1].id }));
  const missed = p.challenges.find((c) => c.category === 'daily')!;
  act({ type: 'challenge', op: 'pin', id: missed.id });
  ctx.now += 7 * 86400000;
  refreshChallenges(p, ctx.now);
  assert.equal(p.pinned.length, 0);
  assert.ok(p.challenges.includes(weekly));
  assert.equal(p.challenges.filter((c) => c.category === 'weekly').length, 2);
  const c = p.challenges.find((c) => c.metric === 'heroes')!;
  act({ type: 'challenge', op: 'claim', id: c.id });
  assert.throws(() => act({ type: 'challenge', op: 'claim', id: c.id }));
  for (let i = 0; i < capacity(p); i++) p.items.push(rollItem(ctx.uuid(), ctx.rand, 0, 0, 1, 1, 0));
  applyReward(p, reward(p), ctx);
  assert.equal(p.items.at(-1)!.location, 'overflow');
  p.discovered = codex.map((c) => c.id);
  updateCollection(p);
  assert.equal(collectionPercent(p), 100);
  assert.ok(p.cosmetics.includes(15) && p.cosmetics.includes(11));
});

void test('loadouts track actual IDs, are invalidated on loss and reject unavailable equipment', () => {
  const { act, h } = fixture();
  act({ type: 'loadout', hero: h.id, op: 'save', index: 0, name: 'Relay' });
  const saved = h.gear[0]!;
  act({ type: 'equip', hero: h.id, slot: 0, item: null });
  act({ type: 'loadout', hero: h.id, op: 'apply', index: 0 });
  assert.equal(h.gear[0], saved);
  act({ type: 'equip', hero: h.id, slot: 0, item: null });
  act({ type: 'craft', item: saved, op: 'salvage' });
  assert.equal(h.loadouts.length, 0);
});

void test('strict request validation rejects arbitrary identity, credit, negative quantity and invalid decoration data', () => {
  for (const raw of [
    { type: 'reward', gold: 1000 },
    { type: 'name', name: 'Mira', money: { gold: 900 } },
    { type: 'create', name: 'Bad', classId: 6 },
    { type: 'create', name: 'Bad', classId: 0, appearance: { armor: 18 } },
    { type: 'create', name: 'Bad', classId: 0, appearance: { aura: 6 } },
    { type: 'create', name: 'Bad', classId: 0, appearance: { trail: -1 } },
    { type: 'equip', hero: 'none', slot: 0, item: null },
    { type: 'options', salvage: 7 },
    { type: 'decorate', decor: { kind: 1, x: Infinity, y: 0, z: 0, yaw: 0, variant: 0 } },
    { type: 'shop', name: '<script>' },
  ])
    assert.throws(() => parseAction(raw));
  for (const raw of [
    { type: 'order', order: { kind: 'rune', id: 0 }, price: 0 },
    { type: 'list', offer: { material: 0, quantity: -10 }, price: 42 },
  ])
    assert.throws(() => parseSocial(raw));
});

void test('station rules follow the validated routes, including portable salvage', () => {
  for (const type of ['lock', 'craft']) assert.equal(requiredStation('act', { type }), 'smith');
  assert.equal(requiredStation('act', { type: 'craft', op: 'salvage' }), undefined);
  for (const type of ['buy', 'shop']) assert.equal(requiredStation('act', { type }), 'market');
  for (const type of ['list', 'bid', 'order', 'purchase', 'withdraw'])
    assert.equal(requiredStation('social', { type }), 'market');
  for (const type of ['trade', 'confirm', 'cancel', 'message', 'offer'])
    assert.equal(requiredStation('social', { type }), undefined);
  for (const type of ['toString', '__proto__', 'constructor', 'unknown']) {
    assert.throws(() => parseAction({ type }));
    assert.throws(() => parseSocial({ type }));
  }
});

void test('action dispatch accepts only own registrations before mutating a profile', () => {
  const handlers: Record<string, () => number> = { listed: () => 1 };
  const actionHandler = registerActions(handlers);
  assert.equal(actionHandler('listed')(), 1);
  const { act, p } = fixture();
  const before = structuredClone(p);
  for (const type of ['toString', '__proto__', 'constructor', 'unknown']) {
    assert.throws(() => actionHandler(type), /Unknown action/);
    // Exercise the runtime check independently of the strict request parser.
    assert.throws(() => act({ type } as Parameters<typeof act>[0]), /Unknown action/);
  }
  assert.deepEqual(p, before);
});
