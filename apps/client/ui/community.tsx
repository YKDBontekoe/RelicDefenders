import {
  ShoppingBag,
  Gavel,
  Plus,
  Store,
  ReceiptText,
  RefreshCw,
  ArrowRightLeft,
  Coins,
  Gem,
  Shield,
  LockKeyhole,
} from 'lucide-preact';
import { me, social, updateSocial, fail, refresh } from '../store';
import { useState, useEffect } from 'preact/hooks';
import { type Section, refreshMarket } from './community/offers';
import { Shell, IconButton, Panel, Art, Rule } from './common';
import { RoomId, economy, tradingUnlocked } from '../../../packages/progression';
import { takeStall } from './economy/links';
import { useSource } from './buildsCommon';
import { Personal, DisplayCase, Sell, Swap } from './community/mira';
import { Outfitter } from './community/stock';
import { Publish } from './community/publish';
import { History } from './community/history';
import { Exchange } from './community/exchange';
import './community.css';

export { Friends } from './community/friends';
const sections = [
  ['Personal', 'Mira’s stock', ShoppingBag, 'See the exact gear before buying.'],
  ['Case', 'Display case', Gem, 'Save toward a chosen rarity and slot.'],
  ['Stock', 'Quartermaster', Shield, 'Commission gear, buy eggs or styles.'],
  ['Sell', 'Sell to Mira', Coins, 'Turn spare equipment into gold.'],
  ['Swap', 'Swap materials', ArrowRightLeft, 'Trade surplus regional supplies.'],
  ['Exchange', 'Player exchange', Gavel, 'Buy gear or fill orders from players.'],
  ['Publish', 'New listing', Plus, 'Sell, start an auction or post an order.'],
  ['Shop', 'My shop', Store, 'Manage your listings and bids.'],
  ['History', 'Price history', ReceiptText, 'Review completed sales.'],
] as const;
export function Market() {
  const p = me();
  const entry = useSource();
  const [trip] = useState(takeStall);
  const [section, open] = useState<Section>(entry ? 'Stock' : (trip?.section ?? 'Personal'));
  const locked = !tradingUnlocked(p);
  const fingerprint = (social.value?.listings ?? [])
    .filter((l) => l.owner.id === p.id || l.auction?.bidder?.id === p.id)
    .map((l) => l.id + '-' + l.auction?.bid)
    .join(';');
  useEffect(() => {
    void updateSocial().catch(fail);
  }, []);
  useEffect(() => {
    void refresh().catch(fail);
  }, [fingerprint]);
  return (
    <Shell
      title="Marketplace"
      panes={[
        'Stalls',
        section === 'History' ? 'Items' : section === 'Publish' ? 'Offer' : 'Stock',
        section === 'History' ? 'Prices' : 'Details',
      ]}
      initialPane={1}
      class="dark marketScreen"
      tools={
        <>
          <span class="kicker">{p.realm === 'eternal' ? 'Eternal' : p.season}</span>
          <IconButton title="Refresh listings" onClick={() => void refreshMarket()}>
            <RefreshCw />
          </IconButton>
        </>
      }
    >
      <div class="marketLayout">
        <Panel class="marketNav">
          <div class="marketBanner">
            <Art sheet="lands" n={2} />
            <Store />
          </div>
          <div class="scroll stack tight grow">
            {locked && <small>Win one Campaign mission to trade with players.</small>}
            {sections.map(([key, title, Icon, description]) => (
              <button
                type="button"
                aria-pressed={section === key}
                aria-label={title}
                disabled={locked && (key === 'Publish' || key === 'Exchange')}
                class="marketTab"
                data-open-pane="1"
                onClick={() => open(key)}
              >
                {locked && (key === 'Publish' || key === 'Exchange') ? <LockKeyhole /> : <Icon />}
                <span>
                  {title}
                  <small>{description}</small>
                </span>
              </button>
            ))}
          </div>
          <div class="marketFoot">
            <Rule />
            <small>Marketplace · Rank {p.home.rooms[RoomId.Marketplace]}</small>
            <b class="honey">
              {economy.trade.baseFee - economy.trade.roomFee * p.home.rooms[RoomId.Marketplace]}% sale fee
            </b>
          </div>
        </Panel>
        {section === 'Personal' ? (
          <Personal />
        ) : section === 'Case' ? (
          <DisplayCase />
        ) : section === 'Sell' ? (
          <Sell items={trip?.section === 'Sell' ? trip.items : undefined} />
        ) : section === 'Swap' ? (
          <Swap material={trip?.section === 'Swap' ? trip.material : undefined} />
        ) : section === 'Stock' ? (
          <Outfitter entry={entry} />
        ) : section === 'Publish' ? (
          <Publish open={open} />
        ) : section === 'History' ? (
          <History />
        ) : (
          <Exchange key={section} mine={section === 'Shop'} open={open} />
        )}
      </div>
    </Shell>
  );
}
