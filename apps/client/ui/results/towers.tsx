import type { Report, Snapshot, Player } from '../../../../packages/sim/types';
import { fmt, Art, Panel, Head, Bar } from '../common';
import { defenses, battlefield } from '../../../../packages/content';
import { useState } from 'preact/hooks';
import { Field } from './battlefield';
import { me } from '../../store';
import { Heart } from 'lucide-preact';

export function TowerTable({ r, kind, choose }: { r: Report; kind?: number; choose?: (n: number) => void }) {
  const rows = (r.deployments ?? []).slice().sort((a, b) => b.damage - a.damage);
  if (!rows.length) return <p>No defenses were built by this player.</p>;
  return (
    <div class="stack tight">
      {rows.map((t) => {
        const contributions = [
          t.healing && fmt(t.healing) + ' healing',
          t.repairs && fmt(t.repairs) + ' repairs',
          t.assists && fmt(t.assists) + ' damage added or prevented',
          t.control && (t.control / 30).toFixed(1) + ' s of control',
        ].filter(Boolean);
        const content = (
          <>
            <Art sheet="defenses" n={t.kind} />
            <div class="grow stack tight">
              <div class="row between wrap">
                <h3>
                  {defenses[t.kind].name} ×{t.placed}
                </h3>
                <b class="aqua">{fmt(t.damage)} dmg</b>
              </div>
              <small>
                {fmt(t.spent)} mana · {t.kills} kills · {t.spent ? fmt(t.damage / t.spent) : '—'} dmg / mana
              </small>
              {contributions.length > 0 && <small class="leaf">{contributions.join(' · ')}</small>}
            </div>
          </>
        );
        return choose ? (
          <button
            key={t.kind}
            class="listrow rdHero"
            aria-pressed={kind === t.kind}
            onClick={() => choose(t.kind)}
          >
            {content}
          </button>
        ) : (
          <div class="row rdArchivedTower rdHero" key={t.kind}>
            {content}
          </div>
        );
      })}
    </div>
  );
}
export function FieldReport({
  s,
  player,
  change,
}: {
  s: Snapshot;
  player: Player;
  change: (id: string) => void;
}) {
  const stages = [...(s.previousMaps ?? []), { map: s.map, state: s.state, heat: s.heat }];
  const [stage, setStage] = useState(stages.length - 1);
  const [kind, pick] = useState<number | undefined>();
  const current = stages[stage];
  const stats = s.reports[player.id];
  return (
    <>
      <Panel class="grow rdFieldPanel">
        <div class="row between">
          <h2>Kill density</h2>
          {stages.length > 1 ? (
            <select aria-label="Stage" value={stage} onChange={(e) => setStage(+e.currentTarget.value)}>
              {stages.map((v, i) => (
                <option key={i} value={i}>
                  {battlefield(v.map, s.config.mode).name}
                </option>
              ))}
            </select>
          ) : (
            <span class="honey">{battlefield(s.map, s.config.mode).name}</span>
          )}
        </div>
        <div class="rdFieldHolder grow">
          <Field s={s} stage={current} pick={player.id} kind={kind} />
        </div>
        <div class="row center wrap rdKey">
          <span>
            <i class="rdScale" /> Low to high
          </span>
          <span class="warn">■ Gate</span>
          <span class="aqua">◆ Heartstone</span>
          {stage === stages.length - 1 && <span class="aqua">● Defense</span>}
        </div>
      </Panel>
      <Panel class="rdTowers">
        <Head extra={<small>{fmt(stats.defenseDamage)} damage</small>}>Defense efficiency</Head>
        <select
          aria-label="Builder"
          value={player.id}
          onChange={(e) => {
            change(e.currentTarget.value);
            pick(undefined);
          }}
        >
          {s.players.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.id === me().id ? ' · You' : ''}
            </option>
          ))}
        </select>
        <small>
          Totals include sold and destroyed defenses across the run. Select a type to see remaining coverage
          in the final region.
        </small>
        <div class="scroll grow">
          <TowerTable r={stats} kind={kind} choose={(n) => pick(n === kind ? undefined : n)} />
        </div>
        {s.objectives.length > 0 && (
          <>
            <Head>Final Heartstones</Head>
            {s.objectives.map((o, i) => (
              <div key={i} class="row rdHealth">
                <Heart class={o.hp ? 'aqua' : 'warn'} />
                <div class="grow">
                  <Bar val={o.hp} max={o.maxHp} />
                </div>
                <b>
                  {fmt(o.hp)} / {fmt(o.maxHp)}
                </b>
              </div>
            ))}
          </>
        )}
      </Panel>
    </>
  );
}
