import {
  type Discovery,
  type Profile,
  proficiency,
  runeTypes,
  formatStats,
  regions,
  uniques,
  effects,
  slotNames,
  uniqueChance,
  milestones,
  recipes,
} from '../../../../packages/progression';
import {
  elements,
  weapons,
  pets,
  enemyById,
  maps,
  indoorMaps,
  featured,
  defenses,
  classes,
} from '../../../../packages/content';
import { Art, Head, Button, Bar, fmt, Purse } from '../common';
import { openMap } from '../../store';
import { MoveInfo } from '../techniques';
import { PowerInfo } from '../powers';
import { serviceNotes, title } from './entries';
import { secret } from './filter';
import { reachText } from '../../play/defensePlacement';

const field = (label: string, value: string | number) => (
  <div class="fact">
    <span>{label}</span>
    <b>{value}</b>
  </div>
);
const element = (i: number) => (
  <div class="fact">
    <span>Element</span>
    <b style={{ color: elements[i].color }}>{elements[i].name}</b>
  </div>
);
function EquipmentFacts({ d, p }: { d: Discovery; p: Profile }) {
  const n = d.kind;
  switch (d.category) {
    case 'Weapons': {
      const w = weapons[n];
      return (
        <>
          {field('Primary', w.primary)}
          {field('Alternate', w.alternate)}
          {field('Base hit', w.damage)}
          {field('Reach', w.range + ' m')}
          {element(w.element)}
          {w.ammo > 0 && field('Magazine', w.ammo)}
          {field('Proficiency', proficiency(p.weapons[n]) + ' / 50')}
          <MoveInfo weapon={n} p={p} />
        </>
      );
    }
    case 'Armor':
      return (
        <>
          <p>
            {n === 12
              ? 'A relic boosts the defense in its matching slot. Elemental runes and enchantments can change its attacks.'
              : n === 8
                ? 'Wear two rings at once. Their effects and set bonuses add together.'
                : 'Applies its bonuses to the whole build. Wear two, four or six pieces of one set to activate its bonuses.'}
          </p>
          {field('Pieces owned', p.items.filter((g) => g.slot === n).length)}
        </>
      );
    case 'Runes': {
      const r = runeTypes[n];
      return (
        <>
          <p>{r.description}</p>
          {r.element ? element(r.element) : <small>Fits any gear with an open socket.</small>}
          {field('Runes owned', p.runes.filter((x) => x.kind === n).length)}
          <h3>At level 10</h3>
          {r.specs.map((s) => (
            <div>
              <b>{s.name}</b>
              <small>{formatStats(s.stats)}</small>
            </div>
          ))}
        </>
      );
    }
  }
  return null;
}
function Habitats({ enemy }: { enemy: number }) {
  return (
    <>
      <Head>Habitats</Head>
      <div class="grid">
        {maps.map((m, i) =>
          m.roster.includes(enemy) ? (
            <Button class="codexHabitat" onClick={() => openMap(i)}>
              <Art sheet="lands" n={i} />
              <span>{m.name}</span>
            </Button>
          ) : null,
        )}
      </div>
    </>
  );
}
export function EntryInfo({ entry: d, p }: { entry: Discovery; p: Profile }) {
  const n = d.kind;
  switch (d.category) {
    case 'Weapons':
    case 'Armor':
    case 'Runes':
      return <EquipmentFacts d={d} p={p} />;
    case 'Pets':
      return (
        <>
          {field('Ability', pets[n].ability)}
          {field('Cooldown', pets[n].cooldown + 's')}
          {element(pets[n].element)}
          {field('Hatched', p.pets.filter((x) => x.kind === n).length)}
          {field('Eggs', p.eggs[n])}
          <p>Grows at 700 and 3,600 XP. An egg has an 8% chance of a rare color.</p>
        </>
      );
    case 'Bestiary': {
      const enemy = enemyById[n];
      return (
        <>
          <p>{enemy.counter}</p>
          {field('Base health', enemy.hp)}
          {field('Base hit', enemy.damage)}
          {field('Reach', enemy.reach + ' m')}
          {field('Speed', enemy.speed + ' m/s')}
          <Habitats enemy={n} />
        </>
      );
    }
    case 'Bosses':
    case 'Maps': {
      const region = maps[n];
      return (
        <>
          {d.category === 'Maps' && (
            <>
              <p>{region.mechanic}</p>
              {field('Weather', region.weather)}
              {field('Gates', region.gates)}
              {field('Objectives', region.objectives)}
              <small>{region.roster.map((i) => enemyById[i].name).join(' · ')}</small>
              <h3>{region.boss}</h3>
            </>
          )}
          <p>{region.counter}</p>
          {indoorMaps[n] && field('Indoor siege', indoorMaps[n].name)}
          {field('Local material', regions[n])}
          {field('Boss unique', uniques[n].name)}
          <PowerInfo boss={n} brief />
        </>
      );
    }
    case 'Uniques': {
      const u = uniques[n],
        special = effects[u.signature];
      return (
        <>
          {field('Type', u.weapon >= 0 ? weapons[u.weapon].name : slotNames[u.slot])}
          {element(u.element)}
          <PowerInfo boss={n} />
          <h3 class="honey">{special.name}</h3>
          <p>{special.description}</p>
          <small>
            Only members of the original party can receive this in a trade. A bound item stays with its owner.
          </small>
          {field('Boss hunt chance', uniqueChance(p, n, 20 + (featured() === n ? 15 : 0)) + '%')}
          <Bar val={p.pity[n]} max={14} color="gold" />
          <small>{p.pity[n]} misses · Guaranteed by drop 15. Additional modifiers raise the chance.</small>
        </>
      );
    }
    case 'Cosmetics':
      return (
        <p>
          Change your armor in the hero editor or apply this style at the Blacksmith. Unlocks carry over
          between realms.
        </p>
      );
    case 'Achievements': {
      const record = p.challenges.find((x) => x.id === milestones[n].id)!;
      return secret(p, d) ? (
        <p>Discover this hidden achievement through play.</p>
      ) : (
        <>
          <p>{record.description}</p>
          <Bar val={record.progress} max={record.goal} />
          {field('This realm', fmt(record.progress) + ' / ' + fmt(record.goal))}
          <Purse balances={record.reward} />
        </>
      );
    }
    case 'Recipes':
      return <p>{serviceNotes[recipes[n].op]}</p>;
    case 'Defenses': {
      const tower = defenses[n];
      return (
        <>
          <p>{tower.description}</p>
          {field('Class', classes[tower.classId].name)}
          {field('Build cost', tower.cost + ' mana · ' + tower.du + ' DU')}
          {field('Surface', title(tower.surface))}
          {field('Base coverage', reachText({ kind: n, range: tower.range }))}
          {element(tower.element)}
          {field('Proficiency', proficiency(p.defenses[n]) + ' / 50')}
        </>
      );
    }
  }
}
