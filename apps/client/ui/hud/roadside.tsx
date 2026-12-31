import { Diamond } from 'lucide-preact';
import { boons } from '../../../../packages/content';
import { FacilityId } from '../../../../packages/content/facilities';
import { burdens, encounters, offerText, wares, WareId } from '../../../../packages/content/journey';
import { npcs } from '../../../../packages/content/npcs';
import type { PrivateState } from '../../../../packages/sim/types';
import { closeRoute, openDraft, routeView, slotKeys, trade } from '../../play/controls';
import { key } from '../../settings';
import { localPlayer, pocket, snap } from '../../store';
import { Art, Button, fmt, Head } from '../common';
import { Dialog } from '../common/dialog';
import { Emblem } from './boonArt';
import { tint } from './boons';
import { WareEmblem } from './journeyArt';

type Visit = NonNullable<PrivateState['stop']>;
const wareTint = { [WareId.Boon]: '#c07bff', [WareId.Balm]: '#6ff0c0', [WareId.Storm]: '#6fb4ff' };

export function HeldBurdens() {
  const held = pocket.value?.burdens;
  if (!held?.length) return null;
  return (
    <>
      <Head>Burdens</Head>
      {held.map((id) => (
        <div key={id} class="heldBurden">
          <b>{burdens[id].name}</b>
          <small>{burdens[id].description}</small>
        </div>
      ))}
    </>
  );
}

const Price = ({ mana }: { mana: number }) => (
  <span class="manaPrice">
    <Diamond aria-hidden="true" /> {mana} mana
  </span>
);

function Wagon({
  goods,
  mana,
  info,
}: {
  goods: NonNullable<Visit['wares']>;
  mana: number;
  info: PrivateState;
}) {
  const hurt = snap.value!.objectives.some((o) => o.hp < o.maxHp);
  return (
    <div class="goods">
      {goods.map(({ ware, boon, price, sold }, i) => {
        const { name, description } = boon === undefined ? wares[ware] : boons[boon];
        const held = boon !== undefined && !!info.boons?.includes(boon);
        const useless = ware === WareId.Balm && !hurt;
        return (
          <button
            key={i}
            class="good"
            style={boon === undefined ? { '--tint': wareTint[ware as keyof typeof wareTint] } : tint(boon)}
            disabled={sold || held || useless || mana < price}
            onClick={() => trade(i)}
          >
            {boon === undefined ? <WareEmblem ware={ware} /> : <Emblem id={boon} />}
            <span class="goodText">
              <b>{name}</b>
              <small>{description}</small>
            </span>
            <span class="goodPrice">
              {sold ? 'Sold' : held ? 'Already yours' : useless ? 'Full health' : <Price mana={price} />}
              {!sold && !held && !useless && mana >= price && <kbd>{key(slotKeys[i])}</kbd>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function outcome({ encounter, taken, won, boon, burden }: Visit) {
  const offer = encounters[encounter!].offers[taken!];
  const got = won === false ? (offer.loss ?? {}) : offer.gain;
  const lines = [];
  if (won === false) lines.push('Luck was not with you.');
  if (got.mana) lines.push(`You gained ${got.mana} mana.`);
  if (got.ultimate) lines.push('Every Ultimate in your deck is charged.');
  if (got.boon === 'choose') lines.push('A boon is waiting for you.');
  if (boon !== undefined) lines.push(`You gained ${boons[boon].name}. ${boons[boon].description}`);
  if (burden !== undefined) lines.push(`You carry ${burdens[burden].name}. ${burdens[burden].description}`);
  return lines;
}
function Offers({ visit, mana, info }: { visit: Visit; mana: number; info: PrivateState }) {
  if (visit.taken !== undefined)
    return (
      <div class="outcome" role="status">
        {visit.boon !== undefined && (
          <span style={tint(visit.boon)}>
            <Emblem id={visit.boon} />
          </span>
        )}
        <div>
          {outcome(visit).map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
        {!!info.boonOffer?.length && (
          <Button
            accent="gold"
            onClick={() => {
              closeRoute();
              openDraft();
            }}
          >
            Choose a boon
          </Button>
        )}
      </div>
    );
  return (
    <div class="offers">
      {encounters[visit.encounter!].offers.map((offer, i) => (
        <button key={i} class="offer" disabled={mana < (offer.cost ?? 0)} onClick={() => trade(i)}>
          <kbd>{key(slotKeys[i])}</kbd>
          <span>
            <b>{offer.label}</b>
            <small>{offerText(offer)}</small>
          </span>
        </button>
      ))}
    </div>
  );
}

/** Vesper's wagon or a resident met on the road. Every answer is private to this player. */
export function Roadside() {
  const s = snap.value;
  const me = localPlayer(s);
  const info = pocket.value;
  const visit = info?.stop;
  if (routeView.value !== 'roadside' || s?.phase !== 'prep' || !me || !visit) return null;
  const met = visit.encounter === undefined ? undefined : encounters[visit.encounter];
  const host = met?.host ?? FacilityId.CursedMerchant;
  const title = met?.name ?? 'Vesper’s wagon';
  return (
    <Dialog title={title} class={'roadside' + (met ? '' : ' wagon')} dismiss={closeRoute} header={<></>}>
      <Art sheet="lands" n={s.map} class="roadsideView" />
      <figure>
        <Art sheet="residents" n={host} />
        <figcaption>
          <b>{npcs[host].name}</b>
          <span>{npcs[host].role}</span>
        </figcaption>
      </figure>
      <div class="roadsideTalk">
        <div class="row between">
          <h2>{title}</h2>
          <span class="purse">
            <Diamond aria-hidden="true" /> {fmt(me.mana)} mana
          </span>
        </div>
        <q>
          {met?.line ?? 'The road takes its toll. I merely take mana. Everything on the cart works, mostly.'}
        </q>
        {visit.wares ? (
          <Wagon goods={visit.wares} mana={me.mana} info={info} />
        ) : (
          <Offers visit={visit} mana={me.mana} info={info} />
        )}
        <Button class="bare" data-pad-dismiss="" onClick={closeRoute}>
          {met && visit.taken === undefined ? 'Decide later' : 'Back to the battlefield'}
        </Button>
      </div>
    </Dialog>
  );
}
