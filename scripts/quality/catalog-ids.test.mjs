import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import tseslint from 'typescript-eslint';
import { catalogIds } from './catalog-ids.mjs';

function flagged(code) {
  const messages = new Linter().verify(
    code,
    {
      files: ['**/*.tsx'],
      languageOptions: { parser: tseslint.parser },
      plugins: { relic: { rules: { 'catalog-ids': catalogIds } } },
      rules: { 'relic/catalog-ids': 'error' },
    },
    { filename: 'fixture.tsx' },
  );
  return messages.map(({ line, column, endColumn, messageId, message }) => {
    assert.equal(messageId, 'named', message);
    return code.split('\n')[line - 1].slice(column - 1, endColumn - 1);
  });
}

test('flags both comparison directions, including typed TSX, optional and computed accesses', () => {
  assert.deepEqual(
    flagged(`
    const raid = <button disabled={party?.choice.mode !== 4} />;
    if (0 === hero['classId'] || (attack.element as number) == 1) act();
    if (weapon! != 0x7 || (fx.ultimate ?? -1) >= 24 || 29 < fx.ultimate) fire();
    if (regionId <= 3 || boss > 0) enter();
  `),
    ['4', '0', '1', '0x7', '24', '29', '3', '0'],
  );
});

test('covers named ID fields across world, loadout and progression catalogs', () => {
  const fields = [
    'map',
    'modifier',
    'enemyId',
    'defenseId',
    'ability',
    'companion',
    'pet',
    'facility',
    'species',
    'cosmeticId',
    'roomId',
    'decorationId',
    'skillId',
    'effectId',
  ];
  const checks = fields.map((name, i) => `state.${name} === ${i};`);
  assert.deepEqual(
    flagged(checks.join('\n')),
    fields.map((_, i) => String(i)),
  );
});

test('flags only unnamed IDs in mixed membership lists and switches', () => {
  assert.deepEqual(
    flagged(`
    [Modes.Survival, 6].includes(r.mode);
    ([0, Slots.Relic] as const).indexOf(item.slot);
    new Set([1, 13, Defenses.Well]).has(attack.tower.view.kind);
    switch (enemy.kind) {
      case 2:
      case Enemies.Runner:
      case 7 as const: break;
      default: break;
    }
  `),
    ['6', '0', '1', '13', '2', '7'],
  );
});

test('leaves named IDs, sentinel checks, live entity IDs and non-catalog numbers alone', () => {
  assert.deepEqual(
    flagged(`
    if (mode === Modes.Campaign && room.choice.mode !== Modes.Daily) open();
    if (config.map < 0 || boss >= 0 || 0 > pet || 0 <= modifier || gear.weapon === -1) returnHome();
    if (kind === 1 || enemy.id === 0 || map % 2 === 0 || attack.power > 7) act();
    if (input[key] === 3 || input[mode] === 4 || mode === 'menu') quit();
    [1, 2].includes(index);
    [Weapons.Bow].includes(weapon, 0);
    switch (error.statusCode) { case 400: break; }
    switch (fx.kind) { case 'blast': break; }
  `),
    [],
  );
});
