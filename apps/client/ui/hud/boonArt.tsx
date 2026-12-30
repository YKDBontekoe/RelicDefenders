import type { ComponentChildren } from 'preact';
import { useId } from 'preact/hooks';
import { BoonId } from '../../../../packages/content';
import type { CatalogTable } from '../../../../packages/content/ids';

/** Points of a regular ring around the emblem's center, alternating between the given radii. */
function ring(count: number, radii: number[], turn = 0) {
  return Array.from({ length: count * radii.length }, (_, i) => {
    const angle = (i / (count * radii.length)) * 2 * Math.PI + turn - Math.PI / 2;
    const r = radii[i % radii.length];
    return (60 + r * Math.cos(angle)).toFixed(1) + ' ' + (60 + r * Math.sin(angle)).toFixed(1);
  }).join('L');
}
const gear = 'M' + ring(12, [38, 38, 31, 31], -0.12) + 'Z';
const jaw = (r: number) => 'M' + ring(14, [r, r - 9]) + 'Z';

// Each drawing points these at its own gradients, so two copies can carry different colors.
const gold = 'var(--boon-gold)';
const gem = 'var(--boon-gem)';
const dark = '#0b1220';

function Stone({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${r / 10})`}>
      <path style={{ fill: gem, stroke: gold }} d="M0-10 9-3 6 8H-6L-9-3Z" stroke-width="1.6" />
      <path d="M0-10-3.5-2-6 8-9-3ZM0-10 3.5-2-3.5-2Z" fill="#fff" opacity=".5" />
      <path d="M3.5-2 9-3 6 8Z" fill={dark} opacity=".3" />
    </g>
  );
}

const emblems: CatalogTable<typeof BoonId, ComponentChildren> = {
  [BoonId.QuickWinding]: (
    <>
      <path d={gear} style={{ fill: gold }} stroke={dark} />
      <circle cx="60" cy="60" r="25" fill={dark} stroke="#7b5326" stroke-width="2" />
      <path
        d="M60 38v5m0 34v5M38 60h5m34 0h5M44.5 44.5l3 3m25 25 3 3m0-31-3 3m-25 25-3 3"
        style={{ stroke: gold }}
        stroke-width="2"
      />
      <path d="M57 62 60 41l3 21Z" style={{ fill: gem }} />
      <path d="m58 58 17 9-18-4Z" style={{ fill: gold }} />
      <circle style={{ fill: gem, stroke: gold }} cx="60" cy="60" r="4.5" stroke-width="1.5" />
      <path d="M12 72A50 50 0 0 1 31 19M108 48a50 50 0 0 1-19 53" style={{ stroke: gem }} stroke-width="4" />
      <path d="m24 14 15-1-7 13ZM96 106l-15 1 7-13Z" style={{ fill: gem }} />
    </>
  ),
  [BoonId.KeenEdge]: (
    <>
      <g transform="rotate(38 60 60)">
        <path style={{ fill: gem, stroke: gold }} d="M60-4 69 20v51H51V20Z" stroke-width="1.8" />
        <path d="M60-4v75h-9V20Z" fill="#fff" opacity=".55" />
        <path d="M60 14v52" stroke={dark} opacity=".45" stroke-width="1.5" />
        <path
          d="M34 68c8 4 14 3 26 3s18 1 26-3c-1 9-8 12-17 12H51c-9 0-16-3-17-12Z"
          style={{ fill: gold }}
          stroke={dark}
        />
        <path d="M55 80h10v21H55Z" fill="#59362a" style={{ stroke: gold }} stroke-width="1.5" />
        <path d="m55 85 10 4m-10 2 10 4" style={{ stroke: gold }} stroke-width="1.5" />
        <circle cx="60" cy="107" r="7" style={{ fill: gold }} stroke={dark} />
        <circle cx="60" cy="107" r="3" style={{ fill: gem }} />
      </g>
      <path d="m91 10 3 13 13 3-13 3-3 13-3-13-13-3 13-3Z" fill="#fffbe8" />
      <path d="m28 34 1.5 7 7 1.5-7 1.5-1.5 7-1.5-7-7-1.5 7-1.500Z" fill="#fffbe8" opacity=".8" />
    </>
  ),
  [BoonId.SkippingStones]: (
    <>
      <path
        d="M6 88Q16 40 34 79 48 18 70 66 82 14 101 32"
        style={{ stroke: gem }}
        stroke-width="3"
        stroke-dasharray="1 6"
      />
      <ellipse cx="34" cy="92" rx="20" ry="5" style={{ stroke: gold }} stroke-width="2" />
      <ellipse cx="34" cy="92" rx="30" ry="9" style={{ stroke: gold }} opacity=".45" />
      <ellipse cx="72" cy="83" rx="17" ry="4.5" style={{ stroke: gold }} stroke-width="2" />
      <ellipse cx="72" cy="83" rx="27" ry="8" style={{ stroke: gold }} opacity=".45" />
      <Stone x={33} y={78} r={11} />
      <Stone x={70} y={65} r={15} />
      <Stone x={94} y={34} r={20} />
    </>
  ),
  [BoonId.DoubleTrigger]: (
    <>
      <circle cx="60" cy="60" r="50" style={{ stroke: gold }} stroke-width="5" />
      <path d={jaw(48)} style={{ fill: gold }} stroke={dark} fill-rule="evenodd" />
      <circle cx="60" cy="60" r="35" fill={dark} />
      <circle cx="60" cy="60" r="32" style={{ stroke: gem }} stroke-width="3.5" />
      <path d={jaw(31)} style={{ fill: gem }} opacity=".9" />
      <circle cx="60" cy="60" r="19" fill={dark} style={{ stroke: gold }} stroke-width="2" />
      <path style={{ fill: gem, stroke: gold }} d="m60 45 11 15-11 15-11-15Z" stroke-width="1.5" />
      <path d="M60 45v30L49 60Z" fill="#fff" opacity=".45" />
      <path d="M3 54h13v12H3ZM104 54h13v12h-13Z" style={{ fill: gold }} stroke={dark} />
    </>
  ),
  [BoonId.LiveWire]: (
    <>
      <path d="M22 108h76l-8-13H30Z" style={{ fill: gold }} stroke={dark} />
      <path d="M40 95h40l-5-44H45Z" fill={dark} style={{ stroke: gold }} stroke-width="2" />
      {[60, 71, 82].map((y) => (
        <ellipse key={y} cx="60" cy={y} rx={12 + y / 6} ry="4.5" style={{ stroke: gold }} stroke-width="4" />
      ))}
      <circle style={{ fill: gem, stroke: gold }} cx="60" cy="36" r="20" stroke-width="2.5" />
      <path d="M45 30a16 16 0 0 1 17-10c-7 2-12 6-13 13Z" fill="#fff" opacity=".7" />
      <path d="m70 6-22 32h13l-9 26 27-35H65Z" fill="#fffbe8" stroke={dark} stroke-width="1.5" />
      <path
        d="M39 26 25 20l3 10-17-4M81 26l14-9-1 11 16-7M38 46l-12 8-2-8-11 10M82 46l13 7 1-8 12 9"
        style={{ stroke: gem }}
        stroke-width="2.5"
      />
    </>
  ),
  [BoonId.BattleRhythm]: (
    <>
      <path d="M17 45A45 45 0 0 1 99 38M103 75a45 45 0 0 1-82 7" style={{ stroke: gold }} stroke-width="6" />
      <path d="m108 25-2 22-19-10ZM12 95l2-22 19 10Z" style={{ fill: gold }} stroke={dark} />
      {[38, 60, 82].map((x, i) => (
        <g key={x} transform={`translate(${x} ${i === 1 ? 55 : 61})`}>
          <path
            style={{ fill: gem, stroke: gold }}
            d="M-8-8C-8-22-3-28 0-32c3 4 8 10 8 24Z"
            stroke-width="1.5"
          />
          <path d="M-8-8C-8-22-3-28 0-32v24Z" fill="#fff" opacity=".5" />
          <path d="M-8-8H8v32H-8Z" style={{ fill: gold }} stroke={dark} />
          <path d="M-10 24h20v5h-20Z" style={{ fill: gold }} stroke={dark} />
          <path d="M-4-6v28" stroke="#fff6cf" stroke-width="2" opacity=".6" />
        </g>
      ))}
    </>
  ),
  [BoonId.SecondWind]: (
    <>
      {['', 'translate(120) scale(-1 1)'].map((side) => (
        <g key={side} transform={side} style={{ fill: gold }} stroke={dark}>
          <path d="M48 58C31 55 16 40 6 16c-3 25 6 43 22 51Z" />
          <path d="M48 66C34 67 20 60 9 47c2 20 14 31 30 33Z" />
          <path d="M50 74c-9 4-20 3-30-3 6 14 18 20 32 17Z" />
        </g>
      ))}
      <path
        style={{ fill: gem, stroke: gold }}
        d="M60 101C34 81 29 68 31 56c2-14 20-20 29-6 9-14 27-8 29 6 2 12-3 25-29 45Z"
        stroke-width="2.5"
      />
      <path d="M60 101C34 81 29 68 31 56c2-14 20-20 29-6L47 66Z" fill="#fff" opacity=".35" />
      <path d="m60 58 3 11 11 3-11 3-3 11-3-11-11-3 11-3Z" fill="#fffbe8" />
      <path d="m60 12 3 11 9 3-9 3-3 11-3-11-9-3 9-3Z" style={{ fill: gem }} />
    </>
  ),
  [BoonId.CompoundInterest]: (
    <>
      {[
        [30, 100, 2],
        [60, 104, 4],
        [90, 100, 6],
      ].map(([x, y, count]) =>
        Array.from({ length: count }, (_, i) => (
          <g key={x + '-' + i} transform={`translate(${x} ${y - i * 8.5})`}>
            <path d="M-17 0v5c0 8 34 8 34 0V0Z" fill="#a56f33" stroke={dark} />
            <ellipse rx="17" ry="6" style={{ fill: gold }} stroke={dark} />
            <ellipse rx="10" ry="3" stroke="#8c5c28" stroke-width="1.5" />
          </g>
        )),
      )}
      <path d="M12 80C36 74 58 58 76 24" style={{ stroke: gem }} stroke-width="4" stroke-dasharray="2 7" />
      <Stone x={84} y={24} r={18} />
      <Stone x={56} y={48} r={9} />
      <Stone x={29} y={72} r={7} />
    </>
  ),
};

/** Original vector emblem. The gem gradient follows the surrounding boon color. */
export function Emblem({ id }: { id: number }) {
  const own = useId();
  return (
    <svg
      class="boonEmblem"
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
      style={{ '--boon-gold': `url(#${own}-gold)`, '--boon-gem': `url(#${own}-gem)` }}
    >
      <defs>
        <linearGradient id={own + '-gold'} x2=".3" y2="1">
          <stop stop-color="#fff5c9" />
          <stop offset=".38" stop-color="#d7a860" />
          <stop offset=".62" stop-color="#ffe4a0" />
          <stop offset="1" stop-color="#94602b" />
        </linearGradient>
        <linearGradient id={own + '-gem'} x2=".4" y2="1">
          <stop class="gemLight" />
          <stop class="gemTint" offset=".45" />
          <stop class="gemDeep" offset="1" />
        </linearGradient>
      </defs>
      <g stroke-linecap="round" stroke-linejoin="round">
        {emblems[id]}
      </g>
    </svg>
  );
}
