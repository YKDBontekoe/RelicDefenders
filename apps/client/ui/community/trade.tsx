import {
  type Trade,
  tradingUnlocked,
  describeGoods,
  type Offer,
  regions,
  type Social,
} from '../../../../packages/progression';
import { me, interact, working, ask, toast, inspect, snap } from '../../store';
import {
  money,
  gold,
  AssetDetail,
  tradables,
  validGold,
  assetId,
  assetLabel,
  numberInput,
  maxGold,
  timeLeft,
  agentName,
  Empty,
} from './offers';
import { useState } from 'preact/hooks';
import { fmt, Button } from '../common';
import { loadoutWarning } from '../buildsCommon';
import { Eye, Pencil, Check, Handshake } from 'lucide-preact';

export function tradePeer(t: Trade) {
  return t.parties[t.parties[0].id === me().id ? 1 : 0];
}
function describeSide(t: Trade, n: number) {
  return (
    [t.offers[n].gold ? money(t.offers[n].gold) : null, ...t.preview[n].map(describeGoods)]
      .filter(Boolean)
      .join(', ') || 'Nothing'
  );
}
function OfferSide({ trade, n }: { trade: Trade; n: number }) {
  const mine = trade.parties[n].id === me().id;
  const coins = trade.offers[n].gold ?? 0;
  return (
    <div class="offerSide stack tight">
      <div class="row between">
        <b>{mine ? 'You give' : 'You receive'}</b>
        <small class={trade.confirmed[n] ? 'leaf' : 'muted'}>
          {trade.confirmed[n] ? 'Confirmed' : 'Reviewing'}
        </small>
      </div>
      {gold(coins)}
      {trade.preview[n].map((asset) => (
        <details>
          <summary>{describeGoods(asset)}</summary>
          <AssetDetail asset={asset} />
        </details>
      ))}
      {!trade.preview[n].length && <small>No items</small>}
    </div>
  );
}
function OfferEditor({ trade, meIndex, close }: { trade: Trade; meIndex: number; close: () => void }) {
  const p = me(),
    other = tradePeer(trade),
    prior = trade.offers[meIndex];
  const [offer, edit] = useState<Offer>({ ...prior });
  const goods = [...tradables(p, other.id), ...trade.preview[meIndex].filter((v) => v.kind !== 'material')];
  const metals = p.materials.map((q, i) => q + (i === prior.material ? (prior.quantity ?? 1) : 0));
  const max = p.money.gold + (prior.gold ?? 0);
  const canSend =
    (offer.gold ?? 0) <= max &&
    Number.isInteger(offer.gold ?? 0) &&
    (offer.gold ?? 0) >= 0 &&
    (offer.material === undefined ||
      (validGold(offer.quantity ?? 1) && (offer.quantity ?? 1) <= metals[offer.material]));
  const applyOffer = () => {
    void interact({ type: 'offer', trade: trade.id, revision: trade.revision, offer }, 'Offer updated').then(
      (v) => {
        if (v) close();
      },
    );
  };
  return (
    <div class="stack tradeEdit">
      <h3>Offer to {other.name}</h3>
      <div class="grid">
        {(['gear', 'rune'] as const).map((kind) => {
          const field = kind === 'gear' ? 'item' : 'rune';
          return (
            <label class="marketField">
              {kind === 'gear' ? 'Equipment' : 'Rune'}
              <select
                value={offer[field] ?? ''}
                onChange={(e) => edit({ ...offer, [field]: e.currentTarget.value || undefined })}
              >
                <option value="">None</option>
                {goods
                  .filter((g) => g.kind === kind)
                  .map((asset) => (
                    <option value={assetId(asset)}>{assetLabel(asset)}</option>
                  ))}
              </select>
            </label>
          );
        })}
        <label class="marketField">
          Material
          <select
            value={offer.material ?? -1}
            onChange={(e) => {
              const index = +e.currentTarget.value;
              edit({
                ...offer,
                material: index < 0 ? undefined : index,
                quantity: index < 0 ? undefined : 1,
              });
            }}
          >
            <option value={-1}>None</option>
            {metals.map(
              (q, i) =>
                q > 0 && (
                  <option value={i}>
                    {regions[i]} · {q}
                  </option>
                ),
            )}
          </select>
        </label>
        {numberInput(
          offer.gold ?? 0,
          (n) => edit({ ...offer, gold: n }),
          'Gold · ' + fmt(max) + ' available',
          Math.min(max, maxGold),
          0,
        )}
        {offer.material !== undefined &&
          numberInput(
            offer.quantity ?? 1,
            (n) => edit({ ...offer, quantity: n }),
            'Quantity',
            metals[offer.material],
          )}
      </div>
      <small>
        Posting an offer reserves its contents and clears both confirmations. Unequip and unlock gear, then
        remove its runes. Eligible party items can be traded here.
      </small>
      <div class="row end">
        <Button data-sound="back" onClick={close}>
          Back
        </Button>
        <Button accent="teal" disabled={!canSend || working.value} onClick={applyOffer}>
          Update offer
        </Button>
      </div>
    </div>
  );
}
function TradeDetails({ trade }: { trade: Trade }) {
  const n = trade.parties[0].id === me().id ? 0 : 1,
    peer = tradePeer(trade);
  const [editing, edit] = useState(false);
  const cancel = () => {
    ask(
      'Cancel trade?',
      'Your reserved goods and gold will be returned to you.',
      'Cancel trade',
      () => void interact({ type: 'cancel', trade: trade.id, revision: trade.revision }, 'Trade canceled'),
    );
  };
  const confirm = () => {
    const warning = loadoutWarning(trade.offers[n].item);
    ask(
      'Trade with ' + peer.name + '?',
      'You give ' +
        describeSide(trade, n) +
        '.\nYou receive ' +
        describeSide(trade, 1 - n) +
        '.\n\nThis transfer is final when both players confirm.' +
        (warning ? '\n\n' + warning : ''),
      'Confirm trade',
      () => {
        void interact({ type: 'confirm', trade: trade.id, revision: trade.revision }).then((v) => {
          if (v)
            toast(
              v.social.trades.some((t) => t.id === trade.id) ? 'Waiting for ' + peer.name : 'Trade complete',
            );
        });
      },
    );
  };
  const empty = !trade.preview.some((items) => items.length) && !trade.offers.some((o) => o.gold);
  return (
    <>
      <div class="row between">
        <small>
          Offer {trade.revision} · {timeLeft(trade.expires)} left
        </small>
        <Button accent="bare" onClick={() => void inspect(peer.id)}>
          <Eye />
          Inspect {peer.name}
        </Button>
      </div>
      {editing ? (
        <OfferEditor trade={trade} meIndex={n} close={() => edit(false)} />
      ) : (
        <>
          <div class="grid">
            <OfferSide trade={trade} n={n} />
            <OfferSide trade={trade} n={1 - n} />
          </div>
          <p>Both players must confirm the same offer. An edit clears both confirmations.</p>
          <div class="row wrap between">
            <Button accent="red" onClick={cancel}>
              Cancel trade
            </Button>
            <div class="row wrap">
              <Button onClick={() => edit(true)}>
                <Pencil />
                Edit offer
              </Button>
              <Button accent="gold" disabled={empty || working.value || trade.confirmed[n]} onClick={confirm}>
                <Check />
                {trade.confirmed[n] ? 'Confirmed' : 'Confirm'}
              </Button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
export function Trades({
  data,
  selected,
  change,
  start,
}: {
  data: Social;
  selected: string;
  change: (id: string) => void;
  start: (id: string) => void;
}) {
  const pick = data.trades.find((t) => tradePeer(t).id === selected) ?? data.trades[0];
  const people = new Map<string, string>(data.friends.map((f) => [f.id, agentName(f)]));
  for (const p of snap.value?.players ?? [])
    if (p.id !== me().id && !people.has(p.id)) people.set(p.id, p.name + ' · Party');
  for (const f of data.trades) people.delete(tradePeer(f).id);
  const [candidate, choose] = useState('');
  const player = people.has(candidate) ? candidate : [...people.keys()][0];
  return (
    <div class="scroll stack grow">
      {!tradingUnlocked(me()) && <p class="warn">Both players need a Campaign win before trading.</p>}
      {people.size > 0 && (
        <div class="row">
          <select
            aria-label="New trade partner"
            class="grow"
            value={player}
            onChange={(e) => choose(e.currentTarget.value)}
          >
            {[...people].map(([id, name]) => (
              <option value={id}>{name}</option>
            ))}
          </select>
          <Button disabled={!tradingUnlocked(me())} onClick={() => start(player)}>
            <Handshake />
            New trade
          </Button>
        </div>
      )}
      {!pick ? (
        <Empty title="No open trades">
          <p>Trade with a friend or a current party member. Invitations close after 15 minutes.</p>
        </Empty>
      ) : (
        <>
          <label class="marketField">
            Open trades
            <select value={tradePeer(pick).id} onChange={(e) => change(e.currentTarget.value)}>
              {data.trades.map((t) => (
                <option value={tradePeer(t).id}>
                  {agentName(tradePeer(t))} · {timeLeft(t.expires)}
                </option>
              ))}
            </select>
          </label>
          <TradeDetails trade={pick} key={pick.id} />
        </>
      )}
    </div>
  );
}
