import { type WorldSetup, patch } from './setup';
import { Head, Button } from '../common';
import {
  regions,
  styleReward,
  uniques,
  uniqueChance,
  economy,
  forecastLoot,
  senseEffects,
  treasure,
  senses,
  balance,
  crownShards,
  chestCounts,
  tiers,
} from '../../../../packages/progression';
import { CircleCheck, LockKeyhole, Users } from 'lucide-preact';
import { ModeId } from '../../../../packages/content/ids';
import { TargetSlot, senseText } from '../builds/rules';
import { go } from '../../store';
import { VisibilityPicker } from '../party/browser';
import { PowerInfo } from '../powers';
import type { RunChoice } from '../../../../packages/contracts';

export function Loot({ model }: { model: WorldSetup }) {
  const { bonus, map, hasBossStyle, zone, p, actual, limit, d, activity } = model;
  const difficulty = d.difficulty;
  const { strength, sense } = treasure(p);
  const effects = senseEffects(sense, strength);
  const group = Math.max(activity.min, limit);
  const forecast = (grade: number) =>
    forecastLoot(actual, map, difficulty, group, grade, d.modifiers, bonus, effects.double, effects.carrier);
  const { odds, total, waves, fights, chests } = forecast(2);
  const shards = crownShards(difficulty);
  const rank = balance(difficulty);
  const range = [0, 1, 2].map((grade) =>
    Number(
      chestCounts(difficulty, grade)
        .reduce((a, b) => a + b)
        .toFixed(2),
    ),
  );
  const survival = actual === ModeId.Survival;
  return (
    <>
      <Head extra={<span class="honey">+{bonus}% loot</span>}>
        {regions[map]} · {zone.name}
      </Head>
      <div class="lootForecast stack tight">
        <h2>
          ≈ {Math.round(forecast(0).total)}–{Math.round(total)} items
        </h2>
        <small>
          Per hero · {group} {group === 1 ? 'player' : 'players'} · {waves} waves
        </small>
        <p>Bronze to Gold averages with a captured carrier. Collect floor gear by hand.</p>
        <b>
          {chests} wave chests · {range.join(' / ')} drops on average
        </b>
        <small>
          {survival
            ? 'Finish for Bronze. Stay up for Silver and take no damage for Gold.'
            : 'Finish for Bronze. Stay up or protect the Heartstone for Silver. Do both for Gold.'}
        </small>
        <small>Silver adds Uncommon or better. Gold adds Rare or better.</small>
        <p>
          Gilded carrier · {Number((economy.carrier.count * rank.density * effects.carrier).toFixed(2))}{' '}
          Uncommon+ on average
        </p>
        <p>
          Each boss · {economy.boss.count} Rare+{' '}
          {activity.rules.waves !== 0 && '· Victory · ' + economy.chest.victory + ' Uncommon+'}
        </p>
        <b class="honey">
          {fights * shards} Crown Shards · {shards} per boss fight
        </b>
        <small>{shards ? 'Twins count as one fight.' : 'Earn Crown Shards on Chaos or higher.'}</small>
      </div>
      <div class="row honey">
        {hasBossStyle ? <CircleCheck /> : <LockKeyhole />}
        {styleReward(map + 1)} · {hasBossStyle ? 'Unlocked' : 'Defeat ' + zone.boss}
      </div>
      <p>
        {zone.boss} can drop <b class="honey">{uniques[map].name}</b> ·{' '}
        {uniqueChance(p, map, bonus + (actual === ModeId.BossHunt ? economy.boss.hunt : 0))}% chance.
        Guaranteed by the {economy.boss.pity}th eligible drop. {p.pity[map]} misses.
      </p>
      <PowerInfo boss={map} brief />
      <Head
        extra={
          <b class="aqua">
            {strength} / {economy.sense.maximum}
          </b>
        }
      >
        {senses[sense].name}
      </Head>
      <p>
        {senseText(sense, strength)} · {rank.floor * 100}% roll floor ·{' '}
        {difficulty >= economy.gear.betterSocketsFrom ? 'Better of two socket rolls' : 'One socket roll'}
      </p>
      <TargetSlot />
      <div class="kicker">Gold chest run · ordinary drops</div>
      <small>Includes your Sense and guaranteed tiers. Signature finds come on top.</small>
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
        <VisibilityPicker />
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
