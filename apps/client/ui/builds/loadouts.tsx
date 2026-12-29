import {
  type Hero,
  skillPreview,
  skillCost,
  tiers,
  slotNames,
  regions,
} from '../../../../packages/progression';
import { useState } from 'preact/hooks';
import { me, act, working, ask } from '../../store';
import { Button, Head, IconButton, Art, fmt } from '../common';
import { CirclePlus, Trash2 } from 'lucide-preact';
import { defenses } from '../../../../packages/content';

export function Loadouts({ hero: h }: { hero: Hero }) {
  const [name, edit] = useState('');
  const reserved = new Set(
    me()
      .items.filter((g) => g.location === 'escrow')
      .map((g) => g.id),
  );
  const save = (i: number) =>
    void act(
      { type: 'loadout', op: 'save', hero: h.id, index: i, name: name.trim() || undefined },
      'Loadout saved',
    ).then((v) => {
      if (v) edit('');
    });
  return (
    <div class="scroll stack grow">
      <p>
        Save gear, companion, defenses, abilities and skills for {h.name}. Applying a loadout moves its
        equipment from other heroes.
      </p>
      <input
        type="text"
        placeholder="Loadout name"
        aria-label="Loadout name"
        value={name}
        onInput={(e) => edit(e.currentTarget.value)}
        maxLength={24}
      />
      <Button
        accent="teal"
        disabled={h.loadouts.length >= 8 || working.value}
        onClick={() => save(h.loadouts.length)}
      >
        <CirclePlus />
        Save current build
      </Button>
      {h.loadouts.map((l, i) => {
        const issue = l.gear.some((id) => id && reserved.has(id))
          ? 'An item in this loadout is reserved for a listing or a trade.'
          : skillPreview({ ...h, skills: l.skills }, l.skills);
        return (
          <div class="buildBand stack" key={i}>
            <Head
              extra={
                <IconButton
                  title="Delete loadout"
                  onClick={() =>
                    ask(
                      'Delete ' + l.name + '?',
                      'Your items and skills will remain unchanged.',
                      'Delete',
                      () => void act({ type: 'loadout', hero: h.id, op: 'delete', index: i }),
                    )
                  }
                >
                  <Trash2 />
                </IconButton>
              }
            >
              {l.name}
            </Head>
            <small>
              {l.gear.filter(Boolean).length} equipped · {skillCost(l.skills)} points
            </small>
            <div class="row">
              {l.defenses.map((n) => (
                <Art sheet="defenses" n={n} title={defenses[n].name} />
              ))}
            </div>
            {issue && <small class="warn">{issue}</small>}
            <div class="row wrap">
              <Button
                class="grow"
                accent="teal"
                disabled={!!issue || working.value}
                onClick={() =>
                  ask(
                    'Equip ' + l.name + '?',
                    'Apply these skills, move the saved equipment and companion, and replace this hero’s active tools.',
                    'Apply',
                    () => void act({ type: 'loadout', hero: h.id, op: 'apply', index: i }, 'Loadout applied'),
                  )
                }
              >
                Apply
              </Button>
              <Button
                onClick={() =>
                  ask('Replace ' + l.name + '?', 'Save the current build in this slot.', 'Replace', () =>
                    save(i),
                  )
                }
              >
                Overwrite
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
export function LootOptions() {
  const p = me();
  return (
    <div class="scroll grow stack">
      <Head>Pickup rules</Head>
      <label class="inputStack">
        Collect nearby items
        <select
          value={p.pickup}
          onChange={(e) => void act({ type: 'options', pickup: +e.currentTarget.value })}
        >
          {tiers.map((t, i) => (
            <option value={i}>{i === 0 ? 'All rarities' : t.name + ' and up'}</option>
          ))}
          <option value={8}>Only by hand</option>
        </select>
      </label>
      <label class="inputStack">
        Salvage automatically
        <select
          value={p.salvage}
          onChange={(e) => {
            const value = +e.currentTarget.value;
            if (value < 0) void act({ type: 'options', salvage: -1 });
            else
              ask(
                'Salvage incoming gear?',
                'New ' +
                  tiers[value].name +
                  ' and lower items become materials when secured. Unique items are protected.',
                'Enable',
                () => void act({ type: 'options', salvage: value }),
              );
          }}
        >
          <option value={-1}>Off</option>
          {tiers.slice(0, 4).map((t, i) => (
            <option value={i}>{t.name} and lower</option>
          ))}
        </select>
      </label>
      <label class="inputStack">
        Target a slot
        <select
          value={p.target}
          onChange={(e) =>
            void act({ type: 'options', target: +e.currentTarget.value }, 'Loot target updated')
          }
        >
          <option value={-1}>No preference</option>
          {[0, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12].map((i) => (
            <option value={i}>{slotNames[i]}</option>
          ))}
        </select>
      </label>
      <p>55% of ordinary rolls use your chosen slot. Remaining drops can still match.</p>
      <p>
        Secured valuables that miss your bag go to overflow storage. At-risk items follow the mission’s
        banking rules.
      </p>
      <Head>Regional materials</Head>
      {regions.map((name, i) => (
        <div class="row between">
          <span>{name}</span>
          <b class="honey">{fmt(p.materials[i])}</b>
        </div>
      ))}
    </div>
  );
}
