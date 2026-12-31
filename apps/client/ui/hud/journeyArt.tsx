import type { ComponentChildren } from 'preact';
import type { CatalogTable } from '../../../../packages/content/ids';
import { StopId, WareId } from '../../../../packages/content/journey';
import { dark, EmblemFrame, gem, gold, Stone } from './boonArt';

/** Light color of each stop, used by its gem, rim and glow. */
export const stopTints: CatalogTable<typeof StopId, string> = {
  [StopId.Supplies]: '#6fd4ff',
  [StopId.Warband]: '#ff6b5e',
  [StopId.Merchant]: '#c07bff',
  [StopId.Shrine]: '#6ff0c0',
  [StopId.Encounter]: '#ffc861',
  [StopId.Gate]: '#ff8f4d',
};

const stops: CatalogTable<typeof StopId, ComponentChildren> = {
  [StopId.Supplies]: (
    <>
      <path d="M14 56h92v46H14Z" fill="#6b4128" style={{ stroke: gold }} stroke-width="4" />
      <path
        d="M14 56C14 26 28 18 60 18s46 8 46 38Z"
        fill="#8a5531"
        style={{ stroke: gold }}
        stroke-width="4"
      />
      <path d="M34 22v80M86 22v80" style={{ stroke: gold }} stroke-width="7" />
      <path d="M22 50c4-14 12-20 26-23" stroke="#fff" opacity=".35" stroke-width="3" />
      <path d="M14 58h92" stroke={dark} stroke-width="3" />
      <path d="M47 46h26v28H47Z" style={{ fill: gold }} stroke={dark} />
      <Stone x={60} y={61} r={12} />
    </>
  ),
  [StopId.Warband]: (
    <>
      <path d="M22 112 86 20M98 112 34 20" stroke="#59362a" stroke-width="8" />
      <path d="M22 112 86 20M98 112 34 20" style={{ stroke: gold }} stroke-width="2.5" />
      <path d="M72 14C92 6 110 16 114 38 100 32 92 34 84 44Z" style={{ fill: gold }} stroke={dark} />
      <path d="M48 14C28 6 10 16 6 38c14-6 22-4 30 6Z" style={{ fill: gold }} stroke={dark} />
      <path d="M36 54c0-24 48-24 48 0v14l-8 6v14H44V74l-8-6Z" fill="#f6e3bd" stroke={dark} stroke-width="2" />
      <path d="M36 54c0-24 48-24 48 0l-24-8Z" style={{ fill: gold }} stroke={dark} />
      <path d="m42 58 14 5-10 8Zm36 0-14 5 10 8Z" style={{ fill: gem }} stroke={dark} />
      <path d="M52 88V78m8 10V78m8 10V78" stroke={dark} stroke-width="3" />
    </>
  ),
  [StopId.Merchant]: (
    <>
      <circle cx="32" cy="98" r="14" fill={dark} style={{ stroke: gold }} stroke-width="4" />
      <circle cx="88" cy="98" r="14" fill={dark} style={{ stroke: gold }} stroke-width="4" />
      <path d="M32 86v24M20 98h24m44-12v24M76 98h24" style={{ stroke: gold }} stroke-width="2" />
      <path d="M12 72h96l-6 20H18Z" fill="#59362a" style={{ stroke: gold }} stroke-width="3" />
      <path d="M16 72C10 30 34 12 60 12s50 18 44 60Z" style={{ fill: gem, stroke: gold }} stroke-width="3" />
      <path d="M36 72C32 40 42 18 58 12 34 14 12 32 16 72Z" fill="#fff" opacity=".25" />
      <path d="M44 72c0-34 32-34 32 0Z" fill={dark} style={{ stroke: gold }} stroke-width="2" />
      <path d="M60 30v18" style={{ stroke: gold }} stroke-width="2" />
      <Stone x={60} y={59} r={9} />
    </>
  ),
  [StopId.Shrine]: (
    <>
      <path d="M18 108h84l-8-12H26ZM32 96h56l-6-12H38Z" style={{ fill: gold }} stroke={dark} />
      <path d="M60 4 82 34 60 82 38 34Z" style={{ fill: gem, stroke: gold }} stroke-width="3" />
      <path d="M60 4v78L38 34Z" fill="#fff" opacity=".45" />
      <path d="M38 34h44" stroke="#fff" opacity=".6" stroke-width="2" />
      <path d="M22 84C10 64 12 44 24 30M98 84c12-20 10-40-2-54" style={{ stroke: gold }} stroke-width="5" />
      <path d="m24 30-10 4m10-4 4 11M96 30l10 4m-10-4-4 11" style={{ stroke: gold }} stroke-width="4" />
    </>
  ),
  [StopId.Encounter]: (
    <>
      <path d="M94 116V34" stroke="#59362a" stroke-width="7" />
      <path d="M94 38c0-16-22-16-22-2" style={{ stroke: gold }} stroke-width="4" />
      <path d="M62 38h20l4 24H58Z" style={{ fill: gem, stroke: gold }} stroke-width="2.5" />
      <path d="M72 42c6 8 5 14 0 16-5-2-6-8 0-16Z" fill="#fffbe8" />
      <path
        d="M8 116c0-34 8-50 24-60 20 10 34 26 34 60Z"
        fill="#2b2c4a"
        style={{ stroke: gold }}
        stroke-width="3"
      />
      <path
        d="M16 62c-2-26 6-42 22-48 14 8 22 26 18 50-10 12-30 12-40-2Z"
        fill="#3b3d63"
        style={{ stroke: gold }}
        stroke-width="3"
      />
      <path d="M24 58c0-14 5-24 13-29 8 6 12 16 11 29-6 8-18 8-24 0Z" fill={dark} />
      <path d="m30 50 5 2m9-2-5 2" style={{ stroke: gem }} stroke-width="3.5" />
    </>
  ),
  [StopId.Gate]: (
    <>
      <path
        d="M12 112V52C12 20 36 6 60 6s48 14 48 46v60H84V56c0-16-10-24-24-24S36 40 36 56v56Z"
        style={{ fill: gold }}
        stroke={dark}
        stroke-width="2"
      />
      <path d="M36 112V56c0-16 10-24 24-24s24 8 24 24v56Z" style={{ fill: gem }} />
      <path d="M46 112V38m14 74V32m14 80V38M36 60h48M36 80h48M36 100h48" stroke={dark} stroke-width="4" />
      <path d="M48 18c0-14 24-14 24 0v8l-4 3v6H52v-6l-4-3Z" fill="#f6e3bd" stroke={dark} />
      <path d="m52 20 6 2-4 4Zm16 0-6 2 4 4Z" fill={dark} />
    </>
  ),
};
export const StopEmblem = ({ kind }: { kind: number }) => <EmblemFrame>{stops[kind]}</EmblemFrame>;

const bottle = 'M48 10h24v20c20 8 32 24 32 44 0 24-18 38-44 38S16 98 16 74c0-20 12-36 32-44Z';
/** The balm glows like a shrine. The storm is trapped behind glass. */
export function WareEmblem({ ware }: { ware: number }) {
  return (
    <EmblemFrame>
      <path d={bottle} fill="#101a35" style={{ stroke: gold }} stroke-width="4" />
      <path d="M22 72c10-8 24 6 38 0s26-8 38 0c2 20-14 34-38 34S20 92 22 72Z" style={{ fill: gem }} />
      {ware === WareId.Storm ? (
        <path d="M66 42 42 78h16l-8 26 30-38H64l12-24Z" fill="#fffbe8" stroke={dark} stroke-width="1.5" />
      ) : (
        <path
          d="M60 100C36 82 36 62 48 60c6-1 10 4 12 8 2-4 6-9 12-8 12 2 12 22-12 40Z"
          fill="#fffbe8"
          stroke={dark}
        />
      )}
      <path d="M28 66c4-14 12-22 24-26" stroke="#fff" opacity=".6" stroke-width="4" />
      <path d="M44 4h32v12H44Z" style={{ fill: gold }} stroke={dark} />
    </EmblemFrame>
  );
}
