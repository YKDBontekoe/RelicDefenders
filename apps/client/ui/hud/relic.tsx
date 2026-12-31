import { defenses, maps, novaGrade, twists } from '../../../../packages/content';
import type { Player, Snapshot } from '../../../../packages/sim/types';
import { CoreArt } from '../cores/art';

type Finders = NonNullable<Snapshot['relic']>['finders'];
const names = (finders: Finders, own: string) => {
  const list = finders.map(({ id, name }) => (id === own ? 'You' : name));
  return list.length < 2 ? list[0] : list.slice(0, -1).join(', ') + ' and ' + list.at(-1);
};
/** The whole party sees which named core a boss left behind and who found it. */
export function RelicReveal({ s, p }: { s: Snapshot; p: Player }) {
  const { relic } = s;
  if (!relic) return null;
  const twist = twists[relic.twist];
  return (
    <div class="relicReveal" key={relic.start} role="status">
      <CoreArt core={{ twist: relic.twist, grade: novaGrade }} />
      <small>
        {names(relic.finders, p.id)} found the named core of {maps[twist.boss!].boss}
      </small>
      <h2>{twist.name}</h2>
      <b>{defenses[twist.defense].name}</b>
      <p>{twist.description}</p>
    </div>
  );
}
