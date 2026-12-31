import { useEffect, useState } from 'preact/hooks';
import { BoonId, boons } from '../../../../packages/content';
import type { CatalogTable } from '../../../../packages/content/ids';
import { cancel, draftOpen, draftPick, pickBoon, slotKeys } from '../../play/controls';
import { key } from '../../settings';
import { pocket, snap } from '../../store';
import { Button, Head } from '../common';
import { Dialog } from '../common/dialog';
import { Emblem } from './boonArt';
import './boons.css';

/** Light color of each relic, used by its gem, glow and frame. */
const tints: CatalogTable<typeof BoonId, string> = {
  [BoonId.QuickWinding]: '#ffb45c',
  [BoonId.KeenEdge]: '#ff7d6b',
  [BoonId.SkippingStones]: '#6fd4ff',
  [BoonId.DoubleTrigger]: '#ff9447',
  [BoonId.LiveWire]: '#a99bff',
  [BoonId.BattleRhythm]: '#f58ae0',
  [BoonId.SecondWind]: '#7fe8b0',
  [BoonId.CompoundInterest]: '#5fead8',
  [BoonId.LoadedShot]: '#ff8f5a',
  [BoonId.MasonsBargain]: '#e8c46a',
  [BoonId.HeavyHand]: '#ff6f78',
  [BoonId.Spelltide]: '#5fb8ff',
  [BoonId.TrophyHunter]: '#a8e070',
  [BoonId.RedHarvest]: '#ff4f6a',
};
export const tint = (id: number, order = 0) => ({ '--tint': tints[id], '--order': order });

export function HeldBoons() {
  const held = pocket.value?.boons;
  if (!held?.length) return null;
  return (
    <>
      <Head>Boons</Head>
      {held.map((id) => (
        <div key={id} class="heldBoon" style={tint(id)}>
          <Emblem id={id} />
          <span>
            <b>{boons[id].name}</b>
            <small>{boons[id].description}</small>
          </span>
        </div>
      ))}
    </>
  );
}

function Cards({ offer }: { offer: number[] }) {
  // The server clears the offer before the chosen card has finished playing out.
  const [cards] = useState(offer);
  const picked = draftPick.value;
  return (
    <div class="boonCards">
      {cards.map((id, i) => (
        <button
          key={id}
          class="boonCard"
          style={tint(id, i)}
          data-picked={picked === undefined ? undefined : picked === id}
          onClick={() => pickBoon(i)}
        >
          <span class="boonRelic">
            <Emblem id={id} />
          </span>
          <span class="boonText">
            <b>{boons[id].name}</b>
            <small>{boons[id].description}</small>
          </span>
          <kbd>{key(slotKeys[i])}</kbd>
        </button>
      ))}
    </div>
  );
}

export function BoonDraft() {
  const offer = pocket.value?.boonOffer;
  const open = draftOpen.value;
  const picked = draftPick.value;
  // A teammate can start the wave while this player is still choosing.
  const valid = snap.value?.phase === 'prep' && (!!offer?.length || picked !== undefined);
  useEffect(() => {
    if (open && !valid) draftOpen.value = false;
  }, [open, valid]);
  useEffect(() => {
    if (!open || picked === undefined) return;
    const timer = setTimeout(() => {
      draftOpen.value = false;
    }, 750);
    return () => clearTimeout(timer);
  }, [open, picked]);
  if (!open || !valid) return null;
  return (
    <Dialog
      title="Choose a boon"
      class="boonDraft"
      header={
        <div class="boonTitle">
          <h2>Choose a boon</h2>
          <img src="/flourish.svg" alt="" />
          <p>It lasts until this run ends.</p>
        </div>
      }
    >
      <Cards offer={offer ?? []} />
      <Button class="bare" data-pad-dismiss="" onClick={cancel}>
        Decide later
      </Button>
    </Dialog>
  );
}
