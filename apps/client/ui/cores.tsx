import { useState } from 'preact/hooks';
import { Check, Dices, Gem, Hammer, Sparkles, Trash2, Unplug } from 'lucide-preact';
import {
  FacilityId,
  bonusValue,
  coreBonuses,
  coreGrades,
  defenses,
  difficulties,
  drawbackText,
  isUnique,
  maps,
  perfectQuality,
  twistForce,
  twists,
  twistsOf,
  uniqueFrom,
  uniques,
} from '../../../packages/content';
import {
  coreDefense,
  coreFitted,
  coreScrap,
  coreTool,
  coreVault,
  isPerfect,
  ownedUnique,
  rankCores,
  rerollCost,
  rollCap,
  type Core,
  type Profile,
} from '../../../packages/progression';
import { approachResident } from '../play/visits';
import { act, ask, coreFocus, go, me, pocket, working } from '../store';
import { Art, Button, Head, Panel, Shell } from './common';
import { CoreArt, coreTint, TwistGlyph } from './cores/art';
import './cores.css';

const gradeName = (core: Core) => {
  const name = isUnique(core.twist) ? 'Named core' : coreGrades[core.grade - 1];
  return isPerfect(core) ? 'Perfect ' + name.toLowerCase() : name;
};
/** Harder difficulties also count, so name the easiest one that has them. */
const uniqueRank = () => difficulties[uniqueFrom].name;
const atWorkshop = () => pocket.value?.talkingTo === FacilityId.DefenseWorkshop;
const coresOf = (p: Profile, defense: number) =>
  coreVault(p)
    .list.filter((c) => coreDefense(c) === defense)
    .sort((a, b) => Number(!!a.rolls) - Number(!!b.rolls) || rankCores(a, b));

function DefenseList({ p, selected, pick }: { p: Profile; selected: number; pick: (id: number) => void }) {
  return (
    <div class="scroll grow stack tight">
      {defenses.map((d, id) => {
        const cores = coresOf(p, id);
        const worn = cores.find((c) => coreFitted(p, c));
        const sealed = cores.filter((c) => !c.rolls).length;
        return (
          <button
            key={id}
            type="button"
            class="listrow coreDefense"
            data-open-pane="1"
            aria-pressed={id === selected}
            onClick={() => pick(id)}
          >
            <Art sheet="defenses" n={id} />
            <div class="grow">
              <h3>{d.name}</h3>
              <small class={worn ? 'honey' : ''}>
                {worn
                  ? gradeName(worn) + ' · ' + twists[worn.twist].name
                  : cores.length
                    ? cores.length + (cores.length === 1 ? ' core' : ' cores')
                    : 'No cores yet'}
              </small>
            </div>
            {sealed > 0 && <b class="coreNew">{sealed} to open</b>}
          </button>
        );
      })}
    </div>
  );
}
function CoreRow({
  p,
  core,
  selected,
  pick,
}: {
  p: Profile;
  core: Core;
  selected: boolean;
  pick: () => void;
}) {
  return (
    <button
      type="button"
      class="listrow coreRow"
      data-core={core.id}
      data-open-pane="2"
      aria-pressed={selected}
      onClick={pick}
    >
      <CoreArt core={core} />
      <div class="grow">
        <h3>{core.rolls || isUnique(core.twist) ? twists[core.twist].name : 'Sealed core'}</h3>
        <small style={{ color: coreTint(core) }}>{gradeName(core)}</small>
      </div>
      {coreFitted(p, core) && <b class="honey">Equipped</b>}
    </button>
  );
}
/** The weak and sealed-off cores a player rarely wants to keep. */
function BreakSpares({ p }: { p: Profile }) {
  const spares = coreVault(p).list.filter((c) => c.grade <= 2 && c.rolls && !coreFitted(p, c));
  if (!spares.length || !atWorkshop()) return null;
  const shards = spares.reduce((sum, c) => sum + coreScrap(c), 0);
  return (
    <Button
      disabled={working.value}
      onClick={() =>
        ask(
          'Break down ' + spares.length + ' cores?',
          'Every opened Spark and Ember core you have not equipped becomes ' + shards + ' shards.',
          'Break down',
          () => void act({ type: 'breakCores', ids: spares.map((c) => c.id) }, shards + ' shards gained'),
        )
      }
    >
      <Trash2 /> Break down spare Sparks and Embers ({spares.length})
    </Button>
  );
}
function Rolls({ p, core }: { p: Profile; core: Core }) {
  const cost = rerollCost(core);
  const { shards } = coreVault(p);
  return (
    <ul class="coreRolls">
      {core.rolls!.map(({ kind, quality }, i) => {
        const best = quality >= rollCap(core);
        const { name, text } = coreBonuses[kind];
        return (
          <li key={kind} class={quality >= perfectQuality ? 'flawless' : ''} style={{ '--order': i }}>
            <div class="grow">
              <div class="row between">
                <b>{name}</b>
                <span>{text(bonusValue(kind, quality))}</span>
              </div>
              <span class="coreQuality" role="img" aria-label={'Quality ' + quality + ' of 100'}>
                <i style={{ width: quality + '%' }} />
              </span>
            </div>
            {atWorkshop() && (
              <Button
                aria-label={'Reroll ' + name + ' for ' + cost + ' shards'}
                title={best ? 'As good as this grade gets' : 'Keeps the better roll'}
                disabled={working.value || best || shards < cost}
                onClick={() => void act({ type: 'rerollCore', id: core.id, roll: i })}
              >
                <Dices /> {best ? 'Best' : cost}
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
function OpenRow({ core }: { core: Core }) {
  return (
    <>
      {isUnique(core.twist) ? (
        <p>
          {maps[twists[core.twist].boss!].boss} left it behind. There is only one, and it is yours. Crack it
          open to see its bonuses.
        </p>
      ) : (
        <p>
          It charged to <b style={{ color: coreTint(core) }}>{coreGrades[core.grade - 1]}</b> in your{' '}
          {defenses[coreDefense(core)].name}. Crack it open to see its bonuses.
        </p>
      )}
      {atWorkshop() ? (
        <Button
          accent="gold"
          disabled={working.value}
          onClick={() => void act({ type: 'openCore', id: core.id })}
        >
          <Sparkles /> Open this core
        </Button>
      ) : (
        <Button onClick={() => approachResident(FacilityId.DefenseWorkshop)}>
          <Hammer /> Open it at the Defense Workshop
        </Button>
      )}
    </>
  );
}
function CoreDetail({ p, core }: { p: Profile; core: Core }) {
  const twist = twists[core.twist];
  const worn = coreFitted(p, core);
  if (!core.rolls)
    return (
      <article class="coreCard" data-state="sealed" style={{ '--grade': coreTint(core) }}>
        <CoreArt core={core} />
        <h2>{isUnique(core.twist) ? twist.name : 'Sealed ' + defenses[twist.defense].name + ' core'}</h2>
        {isUnique(core.twist) && <p>{twist.description}</p>}
        <OpenRow core={core} />
      </article>
    );
  const tool = coreTool(core).twist;
  return (
    <article
      key={core.id}
      class={'coreCard' + (isPerfect(core) ? ' perfect' : '')}
      data-state="open"
      style={{ '--grade': coreTint(core) }}
    >
      <CoreArt core={core} />
      <h2>{twist.name}</h2>
      <b class="coreGrade">
        {gradeName(core)} · {defenses[twist.defense].name}
      </b>
      <p>{twist.description}</p>
      <dl class="coreFacts">
        <div>
          <dt>Effect strength</dt>
          <dd>{Math.round(100 * twistForce(tool))}%</dd>
        </div>
        <div>
          <dt>Drawback</dt>
          <dd>{drawbackText(core.twist, core.grade, tool.steady)}</dd>
        </div>
      </dl>
      <Rolls p={p} core={core} />
      {!atWorkshop() && (
        <Button accent="bare" onClick={() => approachResident(FacilityId.DefenseWorkshop)}>
          <Hammer /> Reroll at the Defense Workshop
        </Button>
      )}
      <Button
        accent={worn ? '' : 'gold'}
        disabled={working.value}
        onClick={() =>
          void act(
            { type: 'fitCore', defense: twist.defense, id: worn ? null : core.id },
            twist.name + (worn ? ' removed' : ' equipped'),
          )
        }
      >
        {worn ? <Unplug /> : <Check />} {worn ? 'Remove' : 'Equip'} core
      </Button>
      {atWorkshop() && !worn && !isUnique(core.twist) && (
        <Button
          disabled={working.value}
          onClick={() =>
            ask(
              'Break down this ' + gradeName(core) + ' core?',
              twist.name + ' becomes ' + coreScrap(core) + ' shards. This cannot be undone.',
              'Break down',
              () => void act({ type: 'breakCores', ids: [core.id] }, coreScrap(core) + ' shards gained'),
            )
          }
        >
          <Trash2 /> Break down for {coreScrap(core)} shards
        </Button>
      )}
    </article>
  );
}
/** Every named core, who carries it and which ones are already home. */
function NamedCores({ p, defense }: { p: Profile; defense: number }) {
  const vault = coreVault(p);
  const found = uniques.filter((t) => ownedUnique(vault, t.id)).length;
  // The one for this defense leads the list.
  const list = [...uniques].sort((a, b) => Number(b.defense === defense) - Number(a.defense === defense));
  return (
    <>
      <Head extra={<small>{found + ' of ' + uniques.length}</small>}>Named cores</Head>
      <small>
        One of a kind. A boss can leave its own on {uniqueRank()} and harder, fully charged and yours at once.
      </small>
      {list.map((t) => (
        <div key={t.id} class={'corePower named' + (ownedUnique(vault, t.id) ? ' found' : '')}>
          <TwistGlyph id={t.id} />
          <span>
            <b>{t.name}</b>
            {ownedUnique(vault, t.id) && <Check aria-label="Found" />}
            <small class="honey">
              {defenses[t.defense].name} · {maps[t.boss!].boss}
            </small>
            <small>
              {t.description} {drawbackText(t.id, 5)}.
            </small>
          </span>
        </div>
      ))}
    </>
  );
}
/** What the cores of one defense can do, and how to charge one. */
function Guide({ p, defense }: { p: Profile; defense: number }) {
  return (
    <div class="scroll grow stack">
      <Head>Powers of the {defenses[defense].name}</Head>
      {twistsOf(defense).map((t) => (
        <div key={t.id} class="corePower">
          <TwistGlyph id={t.id} />
          <span>
            <b>{t.name}</b>
            <small>
              {t.description} {drawbackText(t.id, 1)} as a Spark, {drawbackText(t.id, 5)} as a Nova.
            </small>
          </span>
        </div>
      ))}
      <Head>Charging a core</Head>
      <ol class="coreSteps">
        <li>Bosses, elites and cleared waves can drop a sealed core for a defense in your deck.</li>
        <li>Slot it into one of those defenses. It wakes up and grows with every enemy that falls there.</li>
        <li>Elites leave their lane to tear that defense down, and rifts open beside it.</li>
        <li>Between waves you can seal the core and keep it, or leave it in for more.</li>
        <li>If the defense falls or the battle is lost, the core shatters into a few shards.</li>
      </ol>
      <small>
        Flame is the best grade on Normal, Blaze on Hard and Nova from Nightmare up. A Nova core whose bonuses
        all reach {perfectQuality}% quality is perfect and changes how the defense looks.
      </small>
      <NamedCores p={p} defense={defense} />
    </div>
  );
}
/** Defense cores: open, compare, equip, reroll and break down. */
export function Cores() {
  const p = me();
  const [defense, select] = useState(() => {
    const target = coreFocus.peek();
    coreFocus.value = undefined;
    if (target !== undefined) return target;
    const sealed = defenses.findIndex((_, id) => coresOf(p, id).some((c) => !c.rolls));
    return sealed >= 0 ? sealed : (p.heroes.find((h) => p.deck.includes(h.id))?.defenses[0] ?? 0);
  });
  const [chosen, choose] = useState(() => coresOf(p, defense).find((c) => !c.rolls)?.id);
  const cores = coresOf(p, defense);
  const core = cores.find((c) => c.id === chosen);
  const { shards, list } = coreVault(p);
  return (
    <Shell
      title="Defense cores"
      panes={['Defenses', 'Cores', 'Details']}
      initialPane={1}
      class="dark buildScreen coreScreen"
      tools={
        <>
          <span class="coreShards" title="Core shards pay for rerolls">
            <Gem /> {shards}
            <small>shards</small>
          </span>
          <Button onClick={() => go('inventory')}>Inventory</Button>
        </>
      }
    >
      <div class="buildColumns">
        <Panel class="buildLibrary">
          <Head extra={<small>{list.length} cores</small>}>Defenses</Head>
          <DefenseList
            p={p}
            selected={defense}
            pick={(id) => {
              select(id);
              choose(undefined);
            }}
          />
        </Panel>
        <Panel>
          <Head>{defenses[defense].name} cores</Head>
          <div class="scroll grow stack tight">
            {cores.map((c) => (
              <CoreRow key={c.id} p={p} core={c} selected={c.id === chosen} pick={() => choose(c.id)} />
            ))}
            {!cores.length && (
              <p class="coreEmpty">
                No {defenses[defense].name} cores yet. Bring this defense into battle and charge one.
              </p>
            )}
            <small>
              An equipped core works in every {defenses[defense].name} you build, for all your heroes. Swap it
              for free.
            </small>
          </div>
          <BreakSpares p={p} />
        </Panel>
        <Panel>
          {core ? (
            <div class="scroll grow">
              <CoreDetail p={p} core={core} />
            </div>
          ) : (
            <Guide p={p} defense={defense} />
          )}
        </Panel>
      </div>
    </Shell>
  );
}
