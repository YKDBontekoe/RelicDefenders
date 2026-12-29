import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const client = join(import.meta.dirname, '../../apps/client');
const files = globSync(['style.css', 'play/**/*.css', 'ui/**/*.css'], { cwd: client });
const css = (file) => readFileSync(join(client, file), 'utf8');

test('client theme loads first and owns global defaults', () => {
  const tokens = join('ui', 'common', 'tokens.css');
  assert.match(css('style.css'), /^@import ['"]\.\/ui\/common\/tokens\.css['"];/);
  assert.deepEqual(
    files.filter((file) => /^\s*:root\s*\{/m.test(css(file))),
    [tokens],
  );
});

test('shared styles have one owner, with contextual overrides allowed on screens', () => {
  const owners = {
    components: ['btn', 'icon', 'row', 'stack', 'money'],
    lists: ['listrow', 'selectable'],
    map: ['centerTrack', 'mapControls', 'campPins', 'worldPins'],
  };
  // Prettier puts each selector on its own line. Check base classes and
  // variants like .btn.enter, leaving selectors like .hud .btn to the HUD.
  const sources = files.map((file) => ({ file, source: css(file) }));
  for (const [sheet, classes] of Object.entries(owners)) {
    for (const name of classes) {
      const selector = new RegExp(`^\\s*\\.${name}(?=[.:,\\[]|\\s*\\{)`, 'm');
      const matches = sources.filter(({ source }) => selector.test(source)).map(({ file }) => file);
      assert.deepEqual(matches, [join('ui', 'common', sheet + '.css')], '.' + name);
    }
  }
});
