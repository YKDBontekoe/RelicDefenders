import { type Profile, type Gear, regions, salvageTotal } from '../../../../packages/progression';
import { fmt } from '../common';

export function SalvagePreview({ p, items }: { p: Profile; items: Gear[] }) {
  const total = salvageTotal(items);
  const rows = [
    { name: 'Essence', before: p.money.essence, gain: total.essence },
    { name: 'Rift Crystals', before: p.money.crystals, gain: total.crystals },
    ...Object.entries(total.materials).map(([id, gain]) => ({
      name: regions[+id],
      before: p.materials[+id],
      gain,
    })),
  ].filter((row) => row.gain > 0);
  const runes = items.reduce((sum, item) => sum + item.sockets.filter(Boolean).length, 0);
  return (
    <section class="salvagePreview" aria-label="Salvage preview">
      {!rows.length && <small>No materials returned</small>}
      {rows.map(({ name, before, gain }) => (
        <div key={name}>
          <span>{name}</span>
          <b class="leaf">+{fmt(gain)}</b>
          <span>
            {fmt(before)} → {fmt(before + gain)}
          </span>
        </div>
      ))}
      {runes > 0 && (
        <small class="aqua">
          {runes} socketed {runes === 1 ? 'rune' : 'runes'} returned
        </small>
      )}
    </section>
  );
}
