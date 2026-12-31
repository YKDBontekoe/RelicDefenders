import { SlotId } from '../../../packages/progression/catalog';
import { ElementId } from '../../../packages/content/ids';
import { visitService } from '../play/visits';
import { useState } from 'preact/hooks';
import {
  Check,
  ChevronRight,
  Egg,
  Gem,
  LockKeyhole,
  Plus,
  ShoppingBag,
  Sparkles,
  UnlockKeyhole,
  X,
} from 'lucide-preact';
import { companionOf, elements, formStage, pets, reactions } from '../../../packages/content';
import {
  accessoryCost,
  buyCost,
  canPay,
  codex,
  formatCost,
  formatStats,
  petAccessories,
  petGear,
  petGearCost,
  petPoints,
  petSkills,
  runeCost,
  runeStats,
  runeTypes,
  runeXP,
  socketOf,
  type Gear,
  type Pet,
  type Profile,
  type Rune,
} from '../../../packages/progression';
import { act, ask, go, inventoryItem, me, selectedHero, working } from '../store';
import {
  Art,
  Bar,
  Button,
  CostLine,
  Head,
  HeroChoice,
  IconButton,
  ItemArt,
  Panel,
  Rule,
  Shell,
  Tabs,
  useScene,
} from './common';
import { formTab, PetForms, useFormStudy, type FormStudy } from './companionForms';
import { GearRow, NoItems, SearchFilter, useSource, visitSource } from './buildsCommon';

function RuneSlot({ g, r, p }: { g: Gear; r?: Rune; p: Profile }) {
  const incompatible =
    !!r &&
    runeTypes[r.kind].element > ElementId.Physical &&
    !([SlotId.MainHand, SlotId.RelicI] as number[]).includes(g.slot);
  const attach = (slot: number, id: string | null) => {
    const previous = g.sockets[slot];
    const before = id && socketOf(p, id);
    const apply = () =>
      void act({ type: 'socket', item: g.id, slot, rune: id }, id ? 'Rune socketed' : 'Rune returned');
    if (id && (previous || before))
      ask(
        'Move rune?',
        (before ? 'Remove it from ' + before.name + '. ' : '') +
          'Place it on ' +
          g.name +
          '.' +
          (previous ? ' Return the previous rune to the library.' : ''),
        'Move rune',
        apply,
      );
    else apply();
  };
  return (
    <div class="stack">
      <div class="row">
        <ItemArt gear={g} />
        <div>
          <h3>{g.name}</h3>
          <small>
            {g.sockets.length} unlocked {g.sockets.length === 1 ? 'socket' : 'sockets'}
          </small>
        </div>
      </div>
      {g.sockets.map((id, i) => {
        const existing = p.runes.find((v) => v.id === id);
        return (
          <div class="buildBand row">
            <Gem class={existing ? 'aqua' : 'muted'} />
            <div class="grow">
              <b>
                {existing
                  ? runeTypes[existing.kind].name + ' · ' + existing.level
                  : 'Empty socket ' + (i + 1)}
              </b>
              <small>{existing ? formatStats(runeStats(existing)) : 'Ready for a rune'}</small>
            </div>
            {!!r && r.id !== id && (
              <Button disabled={working.value || incompatible || r.escrow} onClick={() => attach(i, r.id)}>
                {existing ? 'Replace' : 'Socket'}
              </Button>
            )}
            {existing && (
              <IconButton title={'Remove rune ' + (i + 1)} onClick={() => attach(i, null)}>
                <X />
              </IconButton>
            )}
          </div>
        );
      })}
      {incompatible && <p class="warn">Elemental runes need a weapon or defense relic.</p>}
      {!g.sockets.length && <small>Open a socket or ascend this item at the Blacksmith.</small>}
      <Button
        onClick={() => {
          inventoryItem.value = g.id;
          visitService('forge');
        }}
      >
        Open Blacksmith
      </Button>
    </div>
  );
}
function RuneStudy({ r, p }: { r: Rune; p: Profile }) {
  const kind = runeTypes[r.kind],
    placed = socketOf(p, r.id);
  const [id, select] = useState('');
  const choices = p.runes.filter(
    (v) => v !== r && v.kind === r.kind && !v.favorite && !v.escrow && !socketOf(p, v.id),
  );
  const candidate = choices.find((v) => v.id === id) ?? choices[0];
  const fuse = () => {
    if (!candidate) return;
    ask(
      'Fuse ' + kind.name + '?',
      'Consume the level ' + candidate.level + ' duplicate. The selected rune gains at least one level.',
      'Fuse',
      () => void act({ type: 'fuse', rune: r.id, consume: candidate.id }, 'Runes fused'),
    );
  };
  return (
    <div class="stack">
      <div class="row">
        <span class="runeGlyph" style={{ color: runeColor(r.kind) }}>
          <Gem />
        </span>
        <div class="grow">
          <h2>{kind.name}</h2>
          <small>Level {r.level} / 10</small>
        </div>
        <IconButton
          title={r.favorite ? 'Unlock rune' : 'Lock rune'}
          disabled={r.escrow}
          onClick={() => void act({ type: 'favorite', item: r.id })}
        >
          {r.favorite ? <LockKeyhole /> : <UnlockKeyhole />}
        </IconButton>
      </div>
      {r.level < 10 && (
        <>
          <Bar val={r.xp} max={runeXP(r.level)} />
          <small>
            {r.xp} / {runeXP(r.level)} XP · Earn XP in battle while equipped.
          </small>
        </>
      )}
      <b class="aqua">{formatStats(runeStats(r))}</b>
      <small>
        {r.escrow ? 'Reserved for trade' : placed ? 'Socketed in ' + placed.name : 'Available'} ·{' '}
        {kind.element ? elements[kind.element].name + ' · Weapon or relic' : 'Any open socket'}
      </small>
      {r.level < 10 && (
        <>
          <Head>Fuse duplicates</Head>
          {candidate ? (
            <div class="row">
              <select
                class="grow"
                aria-label="Rune to consume"
                value={candidate.id}
                onChange={(e) => select(e.currentTarget.value)}
              >
                {choices.map((v) => (
                  <option value={v.id}>
                    {kind.name} · Lv. {v.level} · {v.xp} XP · {v.id.slice(-4)}
                  </option>
                ))}
              </select>
              <Button accent="teal" disabled={working.value || r.escrow} onClick={fuse}>
                Fuse
              </Button>
            </div>
          ) : (
            <p>Craft another {kind.name} rune or unsocket an unlocked duplicate.</p>
          )}
        </>
      )}
      <Head>Level 10 specialization</Head>
      {kind.specs.map((spec, i) => (
        <button
          type="button"
          class="buildItem"
          aria-pressed={r.spec === i}
          disabled={working.value || r.escrow || r.level < 10}
          onClick={() => void act({ type: 'specialize', rune: r.id, spec: i }, 'Specialization selected')}
        >
          <div class="grow">
            <b>{spec.name}</b>
            <small>{formatStats(spec.stats)}</small>
          </div>
          {r.spec === i ? <Check /> : r.level < 10 ? <LockKeyhole /> : <ChevronRight />}
        </button>
      ))}
    </div>
  );
}
const runeColor = (kind: number) =>
  runeTypes[kind].element
    ? elements[runeTypes[kind].element].color
    : ['#e8c67d', '#b799e7', '#82ede2'][kind % 3];
export function Runes() {
  const p = me(),
    entry = useSource();
  const [id, select] = useState(''),
    [tab, change] = useState(entry ? 1 : 0),
    [kind, pick] = useState(entry?.kind ?? 0),
    [query, filter] = useState('');
  const gear = p.items
    .filter((g) => g.location !== 'escrow')
    .sort((a, b) => b.sockets.length - a.sockets.length);
  const g = gear.find((item) => item.id === inventoryItem.value) ?? gear[0];
  const r = p.runes.find((v) => v.id === id) ?? p.runes[0];
  const cost = runeCost(p);
  const create = () =>
    ask('Craft ' + runeTypes[kind].name + '?', formatCost(cost) + ' for one level 1 rune.', 'Craft', () => {
      void act({ type: 'rune', kind }, 'Rune crafted').then((next) => {
        if (next) {
          select(next.runes.at(-1)!.id);
          change(0);
        }
      });
    });
  return (
    <Shell
      title="Rune Laboratory"
      panes={['Runes', 'Study', 'Sockets']}
      class="dark buildScreen"
      tools={<Button onClick={() => go('inventory')}>Inventory</Button>}
    >
      <div class="buildColumns">
        <Panel>
          <Tabs value={tab} onChange={change} tabs={['My runes', 'Craft', 'Reactions']} />
          {tab === 0 ? (
            <>
              <SearchFilter label="Search runes" value={query} change={filter} />
              <div class="scroll grow stack tight">
                {p.runes
                  .filter((v) => runeTypes[v.kind].name.toLowerCase().includes(query.trim().toLowerCase()))
                  .map((v) => (
                    <button
                      type="button"
                      key={v.id}
                      class="buildItem"
                      data-open-pane="1"
                      aria-pressed={v === r}
                      onClick={() => select(v.id)}
                    >
                      <span class="runeGlyph" style={{ color: runeColor(v.kind) }}>
                        <Gem />
                      </span>
                      <div class="grow">
                        <b>
                          {runeTypes[v.kind].name} · Lv. {v.level}
                        </b>
                        <small>
                          {v.escrow ? 'Reserved' : (socketOf(p, v.id)?.name ?? 'Available')} ·{' '}
                          {v.id.slice(-4)}
                        </small>
                      </div>
                      {v.favorite && <LockKeyhole />}
                    </button>
                  ))}
              </div>
              <Button
                accent="teal"
                onClick={() => {
                  pick(r?.kind ?? 0);
                  change(1);
                }}
              >
                <Plus />
                Craft a rune
              </Button>
            </>
          ) : tab === 1 ? (
            <>
              <div class="scroll stack tight grow">
                {runeTypes.map((v, i) => (
                  <button type="button" class="buildItem" aria-pressed={kind === i} onClick={() => pick(i)}>
                    <Gem style={{ color: runeColor(i) }} />
                    <div>
                      <b>{v.name}</b>
                      <small>{v.description}</small>
                    </div>
                  </button>
                ))}
              </div>
              <CostLine cost={cost} />
              <Button accent="gold" disabled={working.value || !canPay(p, cost)} onClick={create}>
                Craft {runeTypes[kind].name}
              </Button>
            </>
          ) : (
            <div class="scroll grow stack">
              <p>
                Combine elements on the same enemy. Allies and map effects contribute. The first elemental
                rune overrides the item enchantment.
              </p>
              {reactions.map((v) => (
                <div class="buildBand stack tight">
                  <h3>{v.name}</h3>
                  <div class="row">
                    {v.elements.map((id) => (
                      <b style={{ color: elements[id].color }}>{elements[id].name}</b>
                    ))}
                  </div>
                  <p>{v.description}</p>
                </div>
              ))}
              <p>Heavy strikes shatter frozen targets. Electricity chains through wet enemies.</p>
            </div>
          )}
        </Panel>
        <Panel>
          <div class="scroll stack grow">
            {r ? (
              <RuneStudy r={r} p={p} key={r.id} />
            ) : (
              <NoItems title="Rune library empty">
                <Button onClick={() => change(1)}>Craft a rune</Button>
              </NoItems>
            )}
          </div>
        </Panel>
        <Panel>
          <Head>Equipment</Head>
          <div class="scroll stack tight socketList">
            {gear.map((item) => (
              <GearRow
                key={item.id}
                g={item}
                note={
                  item.sockets.filter(Boolean).length +
                  ' / ' +
                  item.sockets.length +
                  ' sockets · ' +
                  item.location
                }
                selected={item === g}
                onClick={() => (inventoryItem.value = item.id)}
              />
            ))}
          </div>
          <Rule />
          <div class="scroll stack grow">{g && <RuneSlot g={g} r={r} p={p} />}</div>
        </Panel>
      </div>
    </Shell>
  );
}
const stageNames = ['Hatchling', 'Young', 'Mature'];
function PetSkills({ pet }: { pet: Pet }) {
  const skills = pet.skills;
  const toggle = (id: number) => {
    const active = skills.includes(id);
    let next = active ? skills.filter((v) => v !== id) : [...skills, id];
    if (active)
      for (let i = 0; i < 3; i++)
        next = next.filter((n) => petSkills[n].parent === -1 || next.includes(petSkills[n].parent));
    void act({ type: 'petSkill', pet: pet.id, skills: next });
  };
  return (
    <>
      <Head
        extra={
          <small>
            {petPoints(pet) - skills.length} {petPoints(pet) - skills.length === 1 ? 'point' : 'points'} free
          </small>
        }
      >
        Companion bond
      </Head>
      <small>Choose a connected path. Removing a skill refunds its branch.</small>
      {petSkills.map((s, i) => {
        const on = skills.includes(i),
          parent = s.parent;
        return (
          <button
            type="button"
            class="buildItem"
            aria-pressed={on}
            disabled={
              working.value ||
              (!on && (skills.length >= petPoints(pet) || (parent >= 0 && !skills.includes(parent))))
            }
            onClick={() => toggle(i)}
          >
            {on ? <Check /> : <Plus />}
            <div class="grow">
              <b>{s.name}</b>
              <small>
                {formatStats(s.stats)}
                {parent >= 0 ? ' · After ' + petSkills[Number(parent)].name : ''}
              </small>
            </div>
          </button>
        );
      })}
    </>
  );
}
function PetTraining({ pet, p, study }: { pet: Pet; p: Profile; study: FormStudy }) {
  const { tab } = study;
  const equip = (accessory: boolean, n: number) => {
    const cost = accessory ? accessoryCost : petGearCost(p);
    const label = accessory ? petAccessories[n] : petGear[n].name;
    const action = () =>
      void act(
        { type: 'petGear', pet: pet.id, ...(accessory ? { accessory: n } : { gear: n }) },
        'Companion updated',
      );
    ask(
      'Equip ' + label + '?',
      (n === 0 ? 'Free' : formatCost(cost)) +
        ' · Replace the current ' +
        (accessory ? 'accessory' : 'collar') +
        '. Previous gear is removed.',
      'Equip',
      action,
    );
  };
  return (
    <>
      <Tabs tabs={['Skills', 'Forms', 'Gear', 'Accessories']} value={tab} onChange={study.change} />
      <div class="scroll grow stack">
        {tab === 0 ? (
          <PetSkills pet={pet} />
        ) : tab === formTab ? (
          <PetForms pet={pet} study={study} />
        ) : tab === 2 ? (
          <>
            <CostLine cost={petGearCost(p)} />
            {petGear.map((g, i) => (
              <button
                class="buildItem"
                type="button"
                aria-pressed={pet.gear === i}
                disabled={working.value || pet.gear === i || (!!i && !canPay(p, petGearCost(p)))}
                onClick={() => equip(false, i)}
              >
                <div class="grow">
                  <b>{g.name}</b>
                  <small>{formatStats(g.stats) || 'No bonus · Free'}</small>
                </div>
                {pet.gear === i && <Check />}
              </button>
            ))}
          </>
        ) : (
          <>
            <CostLine cost={accessoryCost} />
            {petAccessories.map((name, i) => (
              <Button
                aria-pressed={pet.accessory === i}
                disabled={working.value || pet.accessory === i || (!!i && !canPay(p, accessoryCost))}
                onClick={() => equip(true, i)}
              >
                {name}
                {pet.accessory === i && <Check />}
              </Button>
            ))}
            <small>Accessories change appearance only.</small>
          </>
        )}
      </div>
    </>
  );
}
function CompanionList({ p, chosen, select }: { p: Profile; chosen?: string; select: (id: string) => void }) {
  return (
    <>
      {p.pets.map((v) => (
        <button
          type="button"
          class="buildItem"
          data-open-pane="1"
          aria-pressed={v.id === chosen}
          onClick={() => select(v.id)}
        >
          <Art sheet="pets" n={v.kind} />
          <div class="grow">
            <b>{companionOf(v.kind, v.form).name}</b>
            <small>
              {v.stage >= formStage && v.form === undefined ? (
                <span class="honey">Ready to evolve</span>
              ) : (
                stageNames[v.stage]
              )}{' '}
              · {p.heroes.find((t) => t.pet === v.id)?.name ?? 'Resting'}
            </small>
          </div>
          {v.rare && <Sparkles class="honey" />}
        </button>
      ))}
    </>
  );
}
function EggList({ p, chosen, select }: { p: Profile; chosen: number; select: (kind: number) => void }) {
  return (
    <>
      {pets.map((v, i) => (
        <button
          type="button"
          class="buildItem"
          data-open-pane="1"
          aria-pressed={chosen === i}
          onClick={() => select(i)}
        >
          <Art sheet="pets" n={i} />
          <div class="grow">
            <b>{v.name}</b>
            <small>{v.ability}</small>
          </div>
          {!!p.eggs[i] && (
            <b class="honey">
              <Egg /> × {p.eggs[i]}
            </b>
          )}
        </button>
      ))}
    </>
  );
}
function EggHatch({
  p,
  kind,
  shop,
  hatched,
}: {
  p: Profile;
  kind: number;
  shop: () => void;
  hatched: (id: string) => void;
}) {
  const cost = buyCost(p, 'egg', kind);
  return (
    <div class="scroll stack grow">
      <p>
        Find eggs in mission drops and boss chests, or buy from Mira at the Marketplace. Each egg has an 8%
        chance of a rare color.
      </p>
      <h3>
        <Egg /> {p.eggs[kind]} {p.eggs[kind] === 1 ? 'egg' : 'eggs'} available
      </h3>
      <Button
        accent="gold"
        disabled={working.value || !p.eggs[kind]}
        onClick={() =>
          void act({ type: 'hatch', kind }, 'Companion hatched').then((v) => {
            if (v) {
              hatched(v.pets.at(-1)!.id);
            }
          })
        }
      >
        Hatch egg
      </Button>
      <Rule />
      <CostLine cost={cost} />
      <Button onClick={shop}>Visit Mira for eggs</Button>
    </div>
  );
}
function CompanionDetails({
  p,
  pet,
  hero,
  form,
  study,
  assign,
}: {
  p: Profile;
  pet: Pet;
  hero: Profile['heroes'][number];
  form?: number;
  study: FormStudy;
  assign: () => void;
}) {
  return (
    <>
      <div class="row between">
        <b>
          {form === undefined ? stageNames[pet.stage] : pets[pet.kind].name + ' · ' + stageNames[pet.stage]}
          {pet.rare ? ' · Rare color' : ''}
        </b>
        <small>{pet.xp} XP</small>
      </div>
      {pet.stage < 2 && (
        <>
          <Bar val={pet.xp} max={pet.stage ? 3600 : 700} />
          <small>Next growth at {pet.stage ? '3,600' : '700'} XP</small>
        </>
      )}
      <Button accent={pet.id === hero.pet ? 'teal' : 'gold'} disabled={working.value} onClick={assign}>
        {pet.id === hero.pet ? 'Return to sanctuary' : 'Assign to ' + hero.name}
      </Button>
      <PetTraining key={pet.id} pet={pet} p={p} study={study} />
    </>
  );
}
export function Pets() {
  const p = me(),
    h = selectedHero(p),
    entry = useSource();
  const [id, select] = useState(''),
    [kind, pick] = useState(entry?.kind ?? 0),
    [tab, change] = useState(entry ? 1 : 0);
  const pet = p.pets.find((v) => v.id === id) ?? p.pets.find((v) => v.id === h.pet) ?? p.pets[0];
  const { study, form } = useFormStudy(pet);
  const mine = tab === 0 ? pet : undefined,
    look = mine && form;
  const n = mine?.kind ?? kind,
    spec = companionOf(n, look),
    owner = pet ? p.heroes.find((v) => v.pet === pet.id) : undefined;
  useScene({
    mode: 'inspect',
    kind: 'pet',
    id: n,
    stage: look !== undefined ? formStage : (mine?.stage ?? 0),
    form: look,
    rare: mine?.rare,
    variant: mine?.accessory ?? 0,
  });
  const assign = () => {
    if (!pet) return;
    const action = () =>
      void act({ type: 'pet', hero: h.id, pet: owner === h ? null : pet.id }, 'Companion assigned');
    if (owner && owner !== h)
      ask(
        'Move companion?',
        'Move ' + spec.name + ' from ' + owner.name + ' to ' + h.name + '.',
        'Move',
        action,
      );
    else action();
  };
  const shop = () =>
    visitSource(
      'market',
      codex.find((d) => d.category === 'Pets' && d.kind === n)!,
    );
  return (
    <Shell
      title="Pet Sanctuary"
      gallery
      panes={['Sanctuary', tab ? 'Hatch' : 'Training']}
      class="buildScreen"
      tools={<HeroChoice />}
    >
      <Panel class="buildRail">
        <Tabs value={tab} onChange={change} tabs={['Companions', 'Eggs']} />
        <div class="scroll grow stack tight">
          {tab ? (
            <EggList p={p} chosen={kind} select={pick} />
          ) : (
            <CompanionList
              p={p}
              chosen={pet?.id}
              select={(next) => {
                select(next);
                study.reset();
              }}
            />
          )}
        </div>
        <Button onClick={shop}>
          <ShoppingBag />
          Marketplace
        </Button>
      </Panel>
      <div class="centerTrack">
        <small>Drag to rotate</small>
      </div>
      <Panel class="buildSide">
        <div class="row">
          <Art sheet="pets" n={n} />
          <div>
            <h2>{spec.name}</h2>
            <small>
              {spec.ability} · {spec.cooldown}s
            </small>
          </div>
        </div>
        {tab === 0 && pet ? (
          <CompanionDetails key={pet.id} p={p} pet={pet} hero={h} form={form} study={study} assign={assign} />
        ) : (
          <EggHatch
            p={p}
            kind={n}
            shop={shop}
            hatched={(next) => {
              select(next);
              change(0);
            }}
          />
        )}
      </Panel>
    </Shell>
  );
}
