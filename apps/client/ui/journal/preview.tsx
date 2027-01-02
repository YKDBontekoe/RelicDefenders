import { type Profile, type Discovery, runeTypes, uniques } from '../../../../packages/progression';
import type { View } from '../../render/core/api';
import { display, selectedHero, working, act } from '../../store';
import { defenseModels } from '../../play/defensePlacement';
import { tiers } from '../../../../packages/progression/catalog';
import { icons } from './entries';
import { isKnown, secret } from './filter';
import { useState } from 'preact/hooks';
import { settings } from '../../settings';
import { useScene, Button, IconButton, Panel, Head, Rule } from '../common';
import { Eye, ChevronLeft, Play, ChevronRight, Bookmark, BadgeCheck, LockKeyhole } from 'lucide-preact';
import { EntryInfo } from './facts';
import { EntryActions } from './actions';

// Keep the preview independent of the player's discovery and equipment state.
const finishTiers = [0, 4, 5, 6, 7];
const finishNames = finishTiers.map((tier) => (tier ? tiers[tier].name : 'Standard'));
function model(p: Profile, entry: Discovery, step: number, replay: number): View {
  const { kind: id, category } = entry;
  const hero = display(p, selectedHero(p));
  const base = { mode: 'inspect', center: 0.497 } as const;
  switch (category) {
    case 'Weapons':
      return { ...base, kind: 'weapon', id, tier: finishTiers[step] };
    case 'Armor':
      return { ...base, kind: 'equipment', id, tier: finishTiers[step] };
    case 'Runes':
      return { ...base, kind: 'rune', id: runeTypes[id].element, variant: id };
    case 'Pets':
      return { ...base, kind: 'pet', id, stage: step % 3, rare: step >= 3 };
    case 'Bestiary':
      return { ...base, kind: 'enemy', id };
    case 'Bosses':
      return { ...base, kind: 'boss', id };
    case 'Maps':
      return { ...base, kind: 'map', id };
    case 'Defenses': {
      const { tier, variant } = defenseModels[id][step];
      return { ...base, kind: 'defense', id, tier, variant, replay };
    }
    case 'Cosmetics':
      return { ...base, kind: 'armor', id, hero };
    case 'Achievements':
      return { ...base, kind: 'decor', id: 8 };
    case 'Recipes':
      return { ...base, kind: 'weapon', id: 12 };
    case 'Uniques': {
      const data = uniques[id];
      if (data.weapon >= 0)
        return { ...base, kind: 'weapon', id: data.weapon, element: data.element, variant: 5, tier: 5 };
      return { ...base, kind: 'equipment', id: data.slot, tier: 5 };
    }
  }
}
function EntryDetails({ d, p, known }: { d: Discovery; p: Profile; known: boolean }) {
  const hidden = secret(p, d);
  const tracked = p.tracked.includes(d.id);
  const Icon = icons[d.category];
  return (
    <Panel class="buildSide codexEntry">
      <Head
        extra={
          <IconButton
            title={tracked ? 'Stop tracking' : 'Track entry'}
            aria-pressed={tracked}
            disabled={working.value || (!tracked && p.tracked.length >= 12)}
            onClick={() =>
              void act({ type: 'track', id: d.id }, tracked ? 'Removed from tracking' : 'Entry tracked')
            }
          >
            <Bookmark fill={tracked ? 'currentColor' : 'none'} />
          </IconButton>
        }
      >
        <span class="kicker">
          <Icon /> {d.category}
        </span>
      </Head>
      <h2>{hidden ? 'Hidden achievement' : d.name}</h2>
      <b class={known ? 'leaf' : 'muted'}>
        {known ? (
          <>
            <BadgeCheck /> Discovered
          </>
        ) : (
          <>
            <LockKeyhole /> Undiscovered
          </>
        )}
      </b>
      <div class="scroll codexFacts" key={d.id}>
        <EntryInfo entry={d} p={p} />
        {!hidden && d.category !== 'Achievements' && (
          <>
            <Rule />
            <Head>Source</Head>
            <p>{d.source}</p>
            {d.category === 'Weapons' && (
              <small>Targeting increases the chance of a weapon. The weapon type is rolled separately.</small>
            )}
            {d.category === 'Armor' && (
              <small>Target this slot for 55% of regular rolls. Other rolls may still match.</small>
            )}
          </>
        )}
      </div>
      <EntryActions entry={d} p={p} />
    </Panel>
  );
}
export function CodexPreview({
  entry: d,
  p,
  select,
  amount,
}: {
  entry: Discovery;
  p: Profile;
  select: (step: number) => void;
  amount: number;
}) {
  const known = isKnown(p, d);
  const [reveal, show] = useState(false),
    [step, change] = useState(0),
    [replay, restart] = useState(0);
  const motion = d.category === 'Defenses' && !settings.value.reducedMotion;
  const options =
    d.category === 'Pets'
      ? ['Hatchling', 'Young', 'Mature', 'Rare hatchling', 'Rare young', 'Rare mature']
      : d.category === 'Defenses'
        ? defenseModels[d.kind].map((v) => v.name)
        : d.category === 'Weapons' || d.category === 'Armor'
          ? finishNames
          : [];
  useScene(model(p, d, step, replay));
  return (
    <>
      <div
        class={
          'centerTrack journalPreview ' +
          (d.category === 'Defenses' ? 'defensePreview ' : '') +
          (!reveal && !known ? 'silhouette' : '')
        }
      >
        {!reveal && !known && (
          <Button
            onClick={() => {
              show(true);
              if (motion) restart((r) => r + 1);
            }}
          >
            <Eye />
            Preview model
          </Button>
        )}
        {options.length > 0 && (reveal || known) && (
          <select
            aria-label="Model variant"
            value={step}
            onChange={(e) => {
              change(+e.currentTarget.value);
              if (motion) restart((r) => r + 1);
            }}
          >
            {options.map((name, i) => (
              <option value={i}>{name}</option>
            ))}
          </select>
        )}
        <div class="row">
          <IconButton title="Previous entry" disabled={amount < 2} onClick={() => select(-1)}>
            <ChevronLeft />
          </IconButton>
          {motion && (known || reveal) ? (
            <button
              type="button"
              class="replayDefense"
              aria-label="Replay activation"
              title="Replay activation · Drag the model to rotate"
              onClick={() => restart((r) => r + 1)}
            >
              <Play aria-hidden="true" size={16} /> <span>Replay</span>
            </button>
          ) : (
            <span>Drag to rotate</span>
          )}
          <IconButton title="Next entry" disabled={amount < 2} onClick={() => select(1)}>
            <ChevronRight />
          </IconButton>
        </div>
      </div>
      <EntryDetails d={d} p={p} known={known} />
    </>
  );
}
