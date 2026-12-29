import { Crosshair, Gem, Eye, Pickaxe, Check } from 'lucide-preact';
import {
  canonicalSlots,
  slotNames,
  lootRules,
  tiers,
  senses,
  senseEffects,
  treasure,
  economy,
  type Sense,
} from '../../../../packages/progression';
import { me, act, working, ask } from '../../store';
import { Head } from '../common';

const symbols = { keen: Eye, seeker: Crosshair, artisan: Gem, prospector: Pickaxe };
const percent = (f: number) => Number((100 * f).toFixed(2)) + '%';
export function senseText(id: Sense, strength: number) {
  const active = senseEffects(id, strength);
  return {
    keen: percent(active.double) + ' chance to roll rarity twice',
    seeker: percent(active.target) + ' chance to find the target slot',
    artisan: percent(active.pristine) + ' chance of Pristine gear',
    prospector: '+' + percent(active.sides - 1) + ' chance of side rewards',
  }[id];
}
export function TargetSlot() {
  const p = me();
  const { sense, strength } = treasure(p);
  return (
    <label class="stack tight">
      Target equipment
      <select
        value={p.target}
        disabled={working.value}
        onChange={(e) => void act({ type: 'options', target: +e.currentTarget.value }, 'Loot target updated')}
      >
        <option value={-1}>Any slot</option>
        {canonicalSlots.map((slot) => (
          <option value={slot}>
            {slotNames[slot]} · {percent(senseEffects(sense, strength).target)}
          </option>
        ))}
      </select>
      {sense === 'seeker' && p.target < 0 && <small class="warn">Pick a slot to use Seeker.</small>}
    </label>
  );
}
function AutomaticSalvage() {
  const rules = lootRules(me());
  const toggle = (tier: number) => {
    const on = rules.tiers.includes(tier);
    const list = on ? rules.tiers.filter((i) => i !== tier) : [...rules.tiers, tier];
    const confirmTier = !on && tier >= economy.storage.protectFrom ? tier : undefined;
    const save = () =>
      void act({ type: 'lootRules', rules: { ...rules, tiers: list }, confirmTier }, 'Loot rules saved');
    if (confirmTier === undefined) save();
    else
      ask(
        'Salvage incoming ' + tiers[tier].name + ' gear?',
        'This destroys each matching item when secured. You will get crafting supplies and no gold. Possible upgrades and protected items stay safe.',
        'Enable ' + tiers[tier].name,
        save,
      );
  };
  return (
    <>
      <Head extra={<small>{rules.tiers.length ? rules.tiers.length + ' selected' : 'Off'}</small>}>
        Automatic salvage
      </Head>
      <p>Checked rarities become crafting supplies when saved. This applies only to incoming drops.</p>
      <div class="ruleTiers">
        {tiers.map((t, i) => (
          <button
            type="button"
            role="checkbox"
            aria-checked={rules.tiers.includes(i)}
            disabled={working.value}
            onClick={() => toggle(i)}
            style={{ color: t.color }}
          >
            <span>{rules.tiers.includes(i) && <Check />}</span>
            {t.name}
          </button>
        ))}
      </div>
      <small>
        We always keep possible upgrades for your deck, signatures, locked gear, saved loadouts and your
        protected drop.
      </small>
    </>
  );
}
export function LootOptions() {
  const { sense, strength } = treasure(me());
  return (
    <div class="scroll grow stack">
      <Head
        extra={
          <b class="honey">
            {strength} / {economy.sense.maximum}
          </b>
        }
      >
        Treasure Sense
      </Head>
      <p>
        Your strongest deck hero sets the strength. Prestige keeps it at maximum. Changes apply to future
        drops.
      </p>
      <div class="stack tight">
        {(Object.keys(senses) as Sense[]).map((id) => {
          const Icon = symbols[id];
          return (
            <button
              type="button"
              class="buildItem sensePick"
              disabled={working.value}
              aria-pressed={sense === id}
              onClick={() => void act({ type: 'options', sense: id }, senses[id].name + ' selected')}
            >
              <Icon />
              <span class="grow">
                <b>{senses[id].name}</b>
                <small>{senseText(id, strength)}</small>
                {sense === id && <small>{senses[id].description}</small>}
              </span>
              {sense === id && <Check />}
            </button>
          );
        })}
      </div>
      <TargetSlot />
      <AutomaticSalvage />
      <Head>Collecting equipment</Head>
      <p>
        Use Interact near floor gear. Wave chests go straight to your rewards. Risk modes hold them until a
        checkpoint or extraction.
      </p>
      <small>
        Collected gear always arrives. Clear space before the next mission if Overflow reaches{' '}
        {economy.storage.overflow} items.
      </small>
    </div>
  );
}
