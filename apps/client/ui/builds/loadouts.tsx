import { type Hero, skillPoints, skillPreview, skillCost } from '../../../../packages/progression';
import { useState } from 'preact/hooks';
import { me, act, working, ask } from '../../store';
import { Button, Head, IconButton, Art } from '../common';
import { CirclePlus, Trash2 } from 'lucide-preact';
import { defenses } from '../../../../packages/content';

export function Loadouts({ hero: h }: { hero: Hero }) {
  const [name, edit] = useState('');
  const p = me();
  const reserved = new Set(p.items.filter((g) => g.location === 'escrow').map((g) => g.id));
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
          : skillPreview({ ...h, skills: l.skills }, l.skills, skillPoints(p, h));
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
