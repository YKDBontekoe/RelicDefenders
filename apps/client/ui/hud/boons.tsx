import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import { Coins, Crosshair, Heart, RefreshCw, Repeat, Timer, Waypoints, Zap } from 'lucide-preact';
import { BoonId, boons } from '../../../../packages/content';
import type { CatalogTable } from '../../../../packages/content/ids';
import { cancel, draftOpen, pickBoon, slotKeys } from '../../play/controls';
import { key } from '../../settings';
import { pocket, snap } from '../../store';
import { Button, Head } from '../common';
import { Dialog } from '../common/dialog';
import './boons.css';

const marks: CatalogTable<typeof BoonId, ComponentChildren> = {
  [BoonId.QuickWinding]: <Timer />,
  [BoonId.KeenEdge]: <Crosshair />,
  [BoonId.SkippingStones]: <Waypoints />,
  [BoonId.DoubleTrigger]: <Repeat />,
  [BoonId.LiveWire]: <Zap />,
  [BoonId.BattleRhythm]: <RefreshCw />,
  [BoonId.SecondWind]: <Heart />,
  [BoonId.CompoundInterest]: <Coins />,
};
function Boon({ id }: { id: number }) {
  return (
    <span class="boon">
      <span class="boonMark" aria-hidden="true">
        {marks[id]}
      </span>
      <span>
        <b>{boons[id].name}</b>
        <small>{boons[id].description}</small>
      </span>
    </span>
  );
}

export function HeldBoons() {
  const held = pocket.value?.boons;
  if (!held?.length) return null;
  return (
    <>
      <Head>Boons</Head>
      {held.map((id) => (
        <Boon key={id} id={id} />
      ))}
    </>
  );
}

export function BoonDraft() {
  const offer = pocket.value?.boonOffer;
  const valid = snap.value?.phase === 'prep' && !!offer?.length;
  const open = draftOpen.value;
  // A teammate can start the wave while this player is still choosing.
  useEffect(() => {
    if (open && !valid) draftOpen.value = false;
  }, [open, valid]);
  if (!open || !valid) return null;
  return (
    <Dialog title="Choose a boon">
      <p>It lasts until this run ends.</p>
      {offer.map((id, i) => (
        <Button key={id} class="boonChoice" onClick={() => pickBoon(i)}>
          <Boon id={id} />
          <kbd>{key(slotKeys[i])}</kbd>
        </Button>
      ))}
      <Button data-pad-dismiss="" onClick={cancel}>
        Decide later
      </Button>
    </Dialog>
  );
}
