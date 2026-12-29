import { ShoppingBag, Gavel, Plus, Store, ReceiptText, RefreshCw } from 'lucide-preact';
import { me, social, updateSocial, fail, refresh } from '../store';
import { useState, useEffect } from 'preact/hooks';
import { type Section, refreshMarket } from './community/offers';
import { Shell, IconButton, Panel, Art, Rule } from './common';
import { RoomId } from '../../../packages/progression/catalog';
import { Outfitter } from './community/stock';
import { Publish } from './community/publish';
import { History } from './community/history';
import { Exchange } from './community/exchange';
import './community.css';

export { Friends } from './community/friends';
const sections = [
  ['Stock', 'Quartermaster', ShoppingBag],
  ['Exchange', 'Player exchange', Gavel],
  ['Publish', 'New listing', Plus],
  ['Shop', 'My shop', Store],
  ['History', 'Price history', ReceiptText],
] as const;
export function Market() {
  const p = me(),
    [section, open] = useState<Section>('Stock');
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
            {sections.map(([key, title, Icon]) => (
              <button
                type="button"
                aria-pressed={section === key}
                class="marketTab"
                data-open-pane="1"
                onClick={() => open(key)}
              >
                <Icon />
                <span>{title}</span>
              </button>
            ))}
          </div>
          <div class="marketFoot">
            <Rule />
            <small>Marketplace · Rank {p.home.rooms[RoomId.Marketplace]}</small>
            <b class="honey">{5 - p.home.rooms[RoomId.Marketplace]}% sale fee</b>
          </div>
        </Panel>
        {section === 'Stock' ? (
          <Outfitter />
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
