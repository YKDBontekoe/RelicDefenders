import { useMemo } from 'preact/hooks';
import type { Money } from '../../../packages/progression';
import { tiers } from '../../../packages/progression/catalog';
import { rarityShapes } from '../play/emblems';
import { crest, numeral } from '../play/crests';

export function RarityMark({ tier }: { tier: number }) {
  return (
    <svg class="rarityMark" role="img" aria-label={tiers[tier].name} viewBox="0 0 16 16" fill="currentColor">
      <path d={rarityShapes[tier]} fill-rule="evenodd" />
    </svg>
  );
}

const Crest = ({ rank }: { rank: number }) => (
  <svg viewBox="-12 -12 24 24" aria-hidden="true" stroke-linejoin="round">
    {crest(rank).layers.map(({ path, fill = 'none', stroke = 'none', width = 0 }, i) => (
      <path key={i} d={path} fill={fill} stroke={stroke} stroke-width={width} />
    ))}
  </svg>
);
/** Crest of a prestige rank, with its number unless it stands beside one. Draws nothing below rank 1. */
export function PrestigeMark({ rank = 0, plain }: { rank?: number; plain?: boolean }) {
  // Names redraw with every snapshot, so keep the finished drawing.
  const art = useMemo(() => rank > 0 && <Crest rank={rank} />, [rank]);
  if (!rank) return null;
  const { name, color } = crest(rank);
  const label = 'Prestige ' + rank + ' · ' + name;
  return (
    <span class="prestigeMark" role="img" aria-label={label} title={label} style={{ '--crest': color }}>
      {art}
      {!plain && <i>{numeral(rank)}</i>}
    </span>
  );
}

// Keep the silhouettes distinct at the small size used in the wallet.
const coins = {
  gold: (
    <>
      <circle cx="12" cy="12" r="10.4" fill="#76401d" />
      <circle cx="12" cy="11.6" r="8" fill="#c5863c" />
      <path d="M12 5 17 12 12 18 7 12Z" fill="currentColor" />
      <path d="M12 5v13l5-6Z" fill="#995924" />
    </>
  ),
  essence: (
    <>
      <path d="M14 1c2 6-3 7 2 11 1-1 2-3 2-5 9 10-1 16-6 15S0 18 5 9l2 3c0-6 6-7 7-11Z" fill="#6e48bd" />
      <path d="M12 10c0 3-5 5-4 8s5 5 8 1c2-3-3-4-4-9Z" fill="currentColor" />
      <path d="m12 16-1 3 2 1" stroke="#fff1fd" />
    </>
  ),
  crystals: (
    <>
      <path d="m12 1 8 7-3 11-5 4-5-4L4 8Z" fill="#165468" />
      <path d="m12 1 3 7-3 15L9 8Z" fill="currentColor" />
      <path d="M4 8h16l-8-7Z" fill="#4496a3" />
      <path d="m12 1 3 7H9Z" fill="#cbffff" stroke="#dcfff9" />
      <path d="m9 8-2 11m8-11 2 11" />
    </>
  ),
  shards: (
    <>
      <path d="m2 5 5 3 5-6 5 6 5-3-3 11-7 6-7-6Z" fill="#663549" />
      <path d="m12 4 4 6-4 9-4-9Z" fill="#f3b35b" stroke="#ffe0a6" />
      <path d="m12 5 1 5-1 6-3-6Z" fill="#fff3c8" stroke="none" />
    </>
  ),
  valor: (
    <>
      <path d="M12 2C8 5 5 5 2 4l2 10 8 8 8-8 2-10c-4 1-7 1-10-2Z" fill="#8d3037" />
      <path d="M12 3v18l8-8 2-9c-3 1-6 1-10-1Z" fill="#521c2a" />
      <path d="M12 5 8 11 12 17 16 11Z" fill="currentColor" />
      <path d="m12 7-2 4 2 3Z" fill="#fff3bd" stroke="#fff3bd" />
    </>
  ),
} satisfies Record<keyof Money, unknown>;

export const currencies = Object.keys(coins) as (keyof Money)[];
export function CurrencyMark({ coin }: { coin: keyof Money }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round">
      {coins[coin]}
    </svg>
  );
}

const hallMarks = {
  roster: (
    <>
      <path d="M16 4C8 4 5 10 5 15l4 11 5 3V18l-6-4 8 1 8-1-6 4v11l5-3 4-11C27 10 24 4 16 4Z" />
      <path d="m16 2-3 5 3 6 3-6Z" fill="currentColor" />
      <path d="M9 10 1 6l4 9m18-5 8-4-4 9" />
    </>
  ),
  inventory: (
    <>
      <path d="M7 8c0-5 18-5 18 0l3 15-3 4H7l-3-4Z" />
      <path d="m6 11 10 6 10-6M11 5c0-5 10-5 10 0M9 20v7m14-7v7" />
      <path d="M16 13 13 17 16 21 19 17Z" fill="currentColor" />
    </>
  ),
  skills: (
    <>
      <path d="m16 29-8-8 8-8 8 8-8 8Zm0-1V5M11 17 5 11m16 6 6-6" />
      <circle cx="5" cy="11" r="3" />
      <circle cx="27" cy="11" r="3" />
      <path d="m16 1-4 5 4 5 4-5Z" fill="currentColor" />
    </>
  ),
  runes: (
    <>
      <path d="m16 2-12 9v10l12 9 12-9V11Zm0 0v9m0 10v9M4 11l8 5-8 5m24-10-8 5 8 5" />
      <path d="m16 10-5 6 5 6 5-6Z" fill="currentColor" />
    </>
  ),
  pets: (
    <>
      <path d="M7 24C7 20 13 14 16 14s9 6 9 10-5 4-9 2c-4 2-9 2-9-2Z" />
      <ellipse cx="11" cy="7" rx="2.6" ry="4" />
      <ellipse cx="21" cy="7" rx="2.6" ry="4" />
      <ellipse cx="4.5" cy="14" rx="2.3" ry="3" />
      <ellipse cx="27.5" cy="14" rx="2.3" ry="3" />
      <path d="m16 18-2 3 2 2 2-2Z" fill="currentColor" />
    </>
  ),
};
export type Hall = keyof typeof hallMarks;
export function Insignia({ name }: { name: Hall }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" stroke="currentColor" stroke-linejoin="round" fill="none">
      {hallMarks[name]}
    </svg>
  );
}
