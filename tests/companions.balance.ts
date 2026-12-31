/**
 * Compare every companion form with the plain mature companion in scripted battles.
 * Run with node --import tsx tests/companions.balance.ts [pet or *] [seeds] [difficulty] [style].
 * One defender builds, shoots and commands the companion as soon as it is ready. The script never
 * dodges, so Shadowpaw and Wildheart only show their command here.
 */
import { petForms, pets } from '../packages/content';
import type { FormId } from '../packages/content/forms';
import { initPhysics } from '../packages/sim';
import { config, driver, play, type Driver } from './sim.fixture';

await initPhysics();
const [only = '*', seeds = '4', difficulty = '3', style = 'hybrid'] = process.argv.slice(2);
function battle(pet: number, form: FormId | undefined, seed: number) {
  const pilot = { ...driver(0, style as Driver['style'], 85), blueprint: [0, 1], guardCore: true };
  if (pet >= 0) pilot.deck[0].pet = { id: pet, stage: 2, rare: false, accessory: 0, form };
  const { result } = play(config({ difficulty: Number(difficulty), seed }), [pilot]);
  const { damage, control, support, repairs } = result.reports[pilot.id];
  const won = Number(result.phase === 'victory');
  return { won, wave: result.wave, damage, control, service: support + repairs };
}
function row(name: string, pet: number, form?: FormId) {
  const runs = Array.from({ length: Number(seeds) }, (_, i) => battle(pet, form, i + 1));
  const mean = (key: keyof (typeof runs)[number]) => runs.reduce((sum, r) => sum + r[key], 0) / runs.length;
  const cells = [name.padEnd(16), 'won ' + runs.filter((r) => r.won).length + '/' + runs.length];
  for (const key of ['wave', 'damage', 'control', 'service'] as const)
    cells.push(key + ' ' + mean(key).toFixed(key === 'wave' ? 1 : 0));
  console.log(cells.join('\t'));
}
if (only === '*') row('No companion', -1);
for (const [id, { name }] of pets.entries()) {
  if (only !== '*' && !only.split(',').map(Number).includes(id)) continue;
  row(name, id);
  for (const form of [0, 1] as const) row('  ' + petForms[id][form].name, id, form);
}
