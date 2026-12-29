import { type Hero, type Profile, slots, fits } from '../../../../packages/progression';
import { SlotId } from '../../../../packages/progression/catalog';
import { defenses, weapons, classes } from '../../../../packages/content';
import { inventoryItem, toast } from '../../store';
import { ItemArt, Art } from '../common';

const compactSlot: Record<string, string> = {
  'Main hand': 'Main',
  'Off hand': 'Off',
  Necklace: 'Neck',
  'Left ring': 'Ring L',
  'Right ring': 'Ring R',
};
export function Equipped({ h, p, pick }: { h: Hero; p: Profile; pick: (id: string, slot?: number) => void }) {
  return (
    <div class="gearRack">
      {[0, 8].map((start) => (
        <div class="rackColumn">
          {slots.slice(start, start + 8).map((name, i) => {
            const slot = start + i,
              g = p.items.find((item) => item.id === h.gear[slot]);
            const label = slot >= SlotId.RelicI ? defenses[h.defenses[slot - 12]].name : name;
            return (
              <button
                type="button"
                aria-label={label + (g ? ' · ' + g.name : ' · Empty')}
                title={label + (g ? ' · ' + g.name : ' · Find gear')}
                class="rackSlot"
                data-open-pane="1"
                aria-pressed={!!g && inventoryItem.value === g.id}
                onClick={(event) => {
                  if (g) pick(g.id);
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
                  <>
                    <Art
                      sheet="equipment"
                      n={
                        slot < SlotId.Helm
                          ? weapons[classes[h.classId].weapons[slot]].icon
                          : [0, 0, 15, 16, 17, 18, 19, 20, 21, 21, 22, 23, 24, 24, 24, 24][slot]
                      }
                    />
                  </>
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
