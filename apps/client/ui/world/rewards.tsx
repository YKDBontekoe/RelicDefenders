import { type WorldSetup, patch } from './setup';
import { Head, Button } from '../common';
import {
  regions,
  styleReward,
  uniques,
  uniqueChance,
  canonicalSlots,
  slotNames,
  tiers,
} from '../../../../packages/progression';
import { CircleCheck, LockKeyhole, Users } from 'lucide-preact';
import { ModeId } from '../../../../packages/content/ids';
import { act, party, privacy, go } from '../../store';
import type { Visibility, RunChoice } from '../../../../packages/contracts';

export function Loot({ model }: { model: WorldSetup }) {
  const { bonus, map, hasBossStyle, zone, p, actual, odds } = model;
  return (
    <>
      <Head extra={<span class="honey">+{bonus}% loot</span>}>{regions[map]}</Head>
      <div class="row honey">
        {hasBossStyle ? <CircleCheck /> : <LockKeyhole />}
        {styleReward(map + 1)} · {hasBossStyle ? 'Unlocked' : 'Defeat ' + zone.boss}
      </div>
      <p>
        {zone.boss} can drop <b class="honey">{uniques[map].name}</b> ·{' '}
        {uniqueChance(p, map, bonus + (actual === ModeId.BossHunt ? 20 : 0))}% chance. Guaranteed by the 15th
        eligible drop. {p.pity[map]} misses.
      </p>
      <label class="stack tight">
        Target equipment
        <select
          value={p.target}
          onChange={(e) => void act({ type: 'options', target: +e.currentTarget.value })}
        >
          <option value={-1}>Any slot</option>
          {canonicalSlots.map((slot) => (
            <option value={slot}>{slotNames[slot]}</option>
          ))}
        </select>
      </label>
      <div class="kicker">Standard drop odds</div>
      {tiers.map((t, i) => (
        <div class="row between">
          <b style={{ color: t.color }}>
            {t.icon} {t.name}
          </b>
          <span>{Number(odds[i].toPrecision(3))}%</span>
        </div>
      ))}
    </>
  );
}
export function PartyOptions({ model }: { model: WorldSetup }) {
  const { limit, mode, canScale, d } = model;
  return (
    <>
      <Head>
        Party · {limit} / {mode.max}
      </Head>
      <label class="stack tight">
        Visibility
        <select
          value={party.value?.visibility ?? privacy.value}
          disabled={!!party.value}
          onChange={(e) => (privacy.value = e.currentTarget.value as Visibility)}
        >
          <option value="private">Invite only</option>
          <option value="public">Public</option>
          <option value="friends">Friends only</option>
        </select>
      </label>
      <label class="stack tight">
        Hero scaling
        <select
          disabled={!canScale}
          value={d.scaling}
          onChange={(e) => patch({ scaling: e.currentTarget.value as RunChoice['scaling'] })}
        >
          <option value="open">Unrestricted</option>
          <option value="sync">Synchronized</option>
          <option value="mentor">Mentor</option>
        </select>
      </label>
      <p>
        {!canScale && 'The party leader sets hero scaling. '}
        {d.scaling === 'open'
          ? 'Use each hero’s full build.'
          : d.scaling === 'sync'
            ? 'Scale all core stats to the encounter. Unique effects stay active.'
            : 'Higher-level heroes scale down to the encounter level.'}
      </p>
      <p>
        Share the party link from the party menu during setup.{' '}
        {d.mode === ModeId.Raid ? 'Raids need four players to start.' : ''}
      </p>
      <Button onClick={() => go('party')}>
        <Users />
        Lobby browser
      </Button>
    </>
  );
}
