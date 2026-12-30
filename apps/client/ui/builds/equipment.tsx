import type { GearDrag } from './gearDrag';
import { type Gear, type Hero, type Profile, slots, fits } from '../../../../packages/progression';
import { SlotId } from '../../../../packages/progression/catalog';
import { equipmentIcon } from '../equipmentArt';
import { defenses, classes } from '../../../../packages/content';
import { inventoryItem, toast } from '../../store';
import { ItemArt, Art } from '../common';

const compactSlot: Record<string, string> = {
  'Main hand': 'Main',
  'Off hand': 'Off',
  Necklace: 'Neck',
  'Left ring': 'Ring L',
  'Right ring': 'Ring R',
};
export function Equipped({
  h,
  p,
  pick,
  drag,
  selected,
  equip,
}: {
  selected?: Gear;
  equip: (gear: Gear, slot: number, remove: boolean) => void;
  drag: GearDrag;
  h: Hero;
  p: Profile;
  pick: (id: string, slot?: number) => void;
}) {
  const current = drag.active.value;
  return (
    <div
      class="gearRack"
      {...drag.handlers}
      data-return={current?.worn ? (current.over === 'storage' ? 'target' : 'available') : undefined}
    >
      {[0, 8].map((start) => (
        <div class="rackColumn">
          {slots.slice(start, start + 8).map((name, i) => {
            const slot = start + i,
              g = p.items.find((item) => item.id === h.gear[slot]);
            const accepts = current && fits(current.gear, slot) && current.gear !== g;
            const label = slot >= SlotId.RelicI ? defenses[h.defenses[slot - 12]].name : name;
            return (
              <button
                type="button"
                aria-label={label + (g ? ' · ' + g.name : ' · Empty')}
                title={label + (g ? ' · ' + g.name : ' · Find gear')}
                class="rackSlot"
                data-gear={g?.id}
                data-gear-slot={slot}
                data-drop={accepts ? (current.over === slot ? 'target' : 'available') : undefined}
                data-open-pane="1"
                aria-pressed={!!g && inventoryItem.value === g.id}
                onClick={(event) => {
                  if (
                    selected &&
                    selected.location !== 'escrow' &&
                    fits(selected, slot) &&
                    (selected === g || !h.gear.includes(selected.id))
                  ) {
                    equip(selected, slot, selected === g);
                  } else if (g) pick(g.id);
                  else {
                    const candidate = p.items.find(
                      (i) => fits(i, slot) && i.location !== 'escrow' && i.location !== 'equipped',
                    );
                    if (candidate) pick(candidate.id, slot);
                    else {
                      event.stopPropagation();
                      toast(label + ' is empty. Choose a loot target or visit the Marketplace.');
                    }
                  }
                }}
              >
                {g ? (
                  <ItemArt gear={g} />
                ) : (
                  <Art
                    sheet="equipment"
                    n={equipmentIcon(slot, slot < SlotId.Helm ? classes[h.classId].weapons[slot] : -1)}
                  />
                )}
                <span data-short={compactSlot[name]}>{name}</span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
