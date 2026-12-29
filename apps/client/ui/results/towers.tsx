import type { Report } from '../../../../packages/sim/types';
import { fmt, Art } from '../common';
import { defenses } from '../../../../packages/content';

type TowerProps = {
  r: Report;
  kind?: number;
  choose?: (kind: number) => void;
};

export function TowerTable({ r, kind, choose }: TowerProps) {
  const rows = (r.deployments ?? []).slice().sort((a, b) => b.damage - a.damage);
  if (!rows.length) return <p>No defenses were built by this player.</p>;
  return (
    <div class="scrollX rdTowers">
      <table class="rdTable" aria-label="Defense efficiency">
        <thead>
          <tr>
            <th>Type</th>
            <th>Built</th>
            <th>Mana</th>
            <th>Kills</th>
            <th>Damage</th>
            <th title="Damage per mana">Dmg / mana</th>
          </tr>
        </thead>
        {rows.map((t) => {
          const contributions = [
            t.healing && fmt(t.healing) + ' healing',
            t.repairs && fmt(t.repairs) + ' repairs',
            t.assists && fmt(t.assists) + ' damage added or prevented',
            t.control && (t.control / 30).toFixed(1) + ' s of control',
          ].filter(Boolean);
          const title = defenses[t.kind].name;
          const name = (
            <>
              <Art sheet="defenses" n={t.kind} />
              <span>{title}</span>
            </>
          );
          return (
            <tbody key={t.kind}>
              <tr>
                <th scope="row">
                  {choose ? (
                    <button class="rdChoose" aria-pressed={kind === t.kind} onClick={() => choose(t.kind)}>
                      {name}
                    </button>
                  ) : (
                    <span class="rdChoose">{name}</span>
                  )}
                </th>
                <td>{fmt(t.placed)}</td>
                <td>{fmt(t.spent)}</td>
                <td>{fmt(t.kills)}</td>
                <td>{fmt(t.damage)}</td>
                <td>{t.spent ? (t.damage / t.spent).toFixed(1) : '—'}</td>
              </tr>
              {!!contributions.length && (
                <tr class="rdAid">
                  <td colSpan={6}>{contributions.join(' · ')}</td>
                </tr>
              )}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}
