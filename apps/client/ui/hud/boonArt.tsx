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
export const gold = 'var(--boon-gold)';
export const gem = 'var(--boon-gem)';
export const dark = '#0b1220';

export function Stone({ x, y, r }: { x: number; y: number; r: number }) {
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
  [BoonId.LoadedShot]: (
    <>
      <path d="M14 96 74 36l20 20-60 60Z" style={{ fill: gold }} stroke={dark} />
      <path d="m26 84 20 20M50 60l20 20" stroke={dark} stroke-width="5" opacity=".55" />
      <ellipse
        cx="84"
        cy="46"
        rx="16"
        ry="9"
        transform="rotate(45 84 46)"
        fill={dark}
        style={{ stroke: gold }}
        stroke-width="3"
      />
      <circle style={{ fill: gem, stroke: gold }} cx="92" cy="30" r="17" stroke-width="2.5" />
      <path d="M80 25a13 13 0 0 1 14-8c-6 2-9 5-10 11Z" fill="#fff" opacity=".7" />
      <path d="m62 24-12-9m17 0L61 3m43 47 12 5m-17 5 7 12" style={{ stroke: gem }} stroke-width="4" />
      <circle cx="30" cy="100" r="13" fill={dark} style={{ stroke: gold }} stroke-width="4" />
    </>
  ),
  [BoonId.MasonsBargain]: (
    <>
      {[
        [14, 84, 42],
        [60, 84, 46],
        [34, 62, 46],
        [14, 62, 16],
        [84, 62, 22],
      ].map(([x, y, w]) => (
        <path
          key={x + '-' + y}
          d={`M${x} ${y}h${w}v18h${-w}Z`}
          style={{ fill: gold }}
          stroke={dark}
          stroke-width="2"
        />
      ))}
      <path d="M12 106h96" style={{ stroke: gem }} stroke-width="4" />
      <g transform="rotate(-32 62 38)">
        <path d="M57 34h10v40H57Z" fill="#59362a" style={{ stroke: gold }} stroke-width="1.5" />
        <path d="M36 14h52v22H36Z" style={{ fill: gem, stroke: gold }} stroke-width="2.5" />
        <path d="M36 14h52l-6 8H42Z" fill="#fff" opacity=".45" />
      </g>
    </>
  ),
  [BoonId.HeavyHand]: (
    <>
      <path
        d="M30 116V78l-10-18V40l12-8 6 8V24l14-6 6 8 12-8 8 9 12-3 6 10v36L86 84v32Z"
        style={{ fill: gold }}
        stroke={dark}
        stroke-width="2"
      />
      <path d="M38 40v22m20-36v32m20-32v32M32 88h52" stroke={dark} stroke-width="4" opacity=".55" />
      <path d="M60 64 76 78 60 104 44 78Z" style={{ fill: gem, stroke: gold }} stroke-width="2" />
      <path d="M60 64v40L44 78Z" fill="#fff" opacity=".45" />
      <path d="M8 24 20 32M4 52h11M112 24l-12 8m16 20h-11" style={{ stroke: gem }} stroke-width="4" />
    </>
  ),
  [BoonId.Spelltide]: (
    <>
      <circle cx="60" cy="60" r="50" style={{ stroke: gold }} stroke-width="5" />
      <path
        d="M14 70c10-28 32-42 54-34 12 5 14 20 3 23-8 2-13-5-9-11-14 3-16 18-6 26 14 11 36 6 48-8a46 46 0 0 1-90 4Z"
        style={{ fill: gem, stroke: gold }}
        stroke-width="2"
      />
      <path
        d="M18 72c10-22 26-34 44-34-18 6-24 26-12 40 8 9 24 12 38 8-24 14-60 10-70-14Z"
        fill="#fff"
        opacity=".3"
      />
      <path d="m88 14 4 13 13 4-13 4-4 13-4-13-13-4 13-4Z" fill="#fffbe8" />
      <circle cx="30" cy="30" r="4" style={{ fill: gem }} />
    </>
  ),
  [BoonId.TrophyHunter]: (
    <>
      <path d="M60 112 26 96V52h68v44Z" fill="#59362a" style={{ stroke: gold }} stroke-width="4" />
      <path
        d="M44 48C22 46 12 30 14 6c8 16 18 22 34 24M76 48c22-2 32-18 30-42-8 16-18 22-34 24"
        style={{ fill: gold }}
        stroke={dark}
        stroke-width="1.5"
      />
      <path
        d="M36 44c0-22 48-22 48 0 0 14-6 18-8 26l-6 14H50l-6-14c-2-8-8-12-8-26Z"
        fill="#fff1d0"
        stroke={dark}
        stroke-width="1.5"
      />
      <path d="m42 48 14 6-8 9Zm36 0-14 6 8 9Z" style={{ fill: gem }} stroke={dark} />
      <path d="m60 64 5 9H55ZM54 84v-7m6 7v-7m6 7v-7" stroke={dark} stroke-width="2.5" />
      <Stone x={60} y={98} r={9} />
    </>
  ),
  [BoonId.RedHarvest]: (
    <>
      <path d="M22 112 78 34l8 6-54 78Z" fill="#59362a" style={{ stroke: gold }} stroke-width="2" />
      <path
        d="M92 40C78 14 46 2 10 18c30 0 50 10 62 32Z"
        style={{ fill: gold }}
        stroke={dark}
        stroke-width="1.5"
      />
      <path d="M10 18c30 0 50 10 62 32l5-3C66 24 42 12 10 18Z" fill="#fff" opacity=".6" />
      <path
        d="M84 62c12 16 18 24 18 34a18 18 0 0 1-36 0c0-10 6-18 18-34Z"
        style={{ fill: gem, stroke: gold }}
        stroke-width="2.5"
      />
      <path d="M84 62c-12 16-18 24-18 34 0 6 3 11 7 14-3-16 1-28 11-48Z" fill="#fff" opacity=".45" />
      <path d="M36 44c5 7 8 11 8 15a8 8 0 0 1-16 0c0-4 3-8 8-15Z" style={{ fill: gem }} />
    </>
  ),
};

/** Original vector emblem. The gem gradient follows the surrounding `--tint`. */
export function EmblemFrame({ children }: { children: ComponentChildren }) {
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
        {children}
      </g>
    </svg>
  );
}
export const Emblem = ({ id }: { id: number }) => <EmblemFrame>{emblems[id]}</EmblemFrame>;
