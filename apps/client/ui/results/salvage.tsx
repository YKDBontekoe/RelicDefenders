import { maps } from '../../../../packages/content';
import { type Profile, regions, salvageAmounts, tiers } from '../../../../packages/progression';
import { fmt, Head } from '../common';

export function SalvageReport({ report }: { report: NonNullable<Profile['recycled']> }) {
  return (
    <div class="scroll grow stack">
      <Head>Automatic salvage</Head>
      <p>These incoming drops matched the rules saved when you secured them.</p>
      {report.items.map((r) => {
        const y = salvageAmounts(r.tier);
        const n = r.count;
        return (
          <div class="recycled stack tight">
            <b style={{ color: tiers[r.tier].color }}>
              {r.name} {r.level > 0 && ' · Lv. ' + r.level} {n > 1 && ' × ' + fmt(n)}
            </b>
            <small>
              Matched {r.reason} · {maps[r.region].name}
            </small>
            <strong class="aqua">
              {[
                n * y.essence + ' Essence',
                y.crystals ? n * y.crystals + ' Rift Crystals' : '',
                y.quantity ? n * y.quantity + ' ' + regions[r.region] : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </strong>
          </div>
        );
      })}
    </div>
  );
}
