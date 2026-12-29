import { salePrices } from './prices';
import { useState } from 'preact/hooks';
import { social } from '../../store';
import { searchMatch, SearchBox, gold, Empty, money } from './offers';
import { Panel, Head, Button } from '../common';

export function History() {
  const [term, filter] = useState('');
  const entries = (social.value?.history ?? []).filter((v) => searchMatch(v.name, term));
  const prices = salePrices(entries.map((e) => e.price));
  return (
    <>
      <Panel class="marketStock">
        <Head extra={<small>{entries.length} sales</small>}>Recent sales</Head>
        <SearchBox label="Search sold goods" value={term} change={filter} />
        <div class="scroll grow stack tight">
          {entries.length ? (
            entries.map((e) => (
              <button type="button" class="marketCard" data-open-pane="2" onClick={() => filter(e.name)}>
                <div class="grow">
                  <b>{e.name}</b>
                  <small>{new Date(e.time).toLocaleString()}</small>
                </div>
                {gold(e.price)}
              </button>
            ))
          ) : (
            <Empty title="No sales yet">
              <p>Completed market sales will appear here.</p>
            </Empty>
          )}
        </div>
      </Panel>
      <Panel class="marketSide">
        <Head>Price history</Head>
        <p>Up to 100 recent sales for the current realm. Select a sale to narrow the results.</p>
        <div class="scroll grow stack">
          <div class="marketFacts">
            <p>High</p>
            {gold(prices.high)}
            <p>Average</p>
            {gold(prices.average)}
            <p>Low</p>
            {gold(prices.low)}
          </div>
          {!!entries.length && (
            <>
              <div class="marketBars">
                {[...entries].reverse().map((e) => (
                  <i style={{ height: prices.height(e.price) }} title={e.name + ' · ' + money(e.price)} />
                ))}
              </div>
              <div class="row between">
                <small>Oldest</small>
                <small>Latest</small>
              </div>
            </>
          )}
        </div>
        <Button onClick={() => filter('')}>Clear filter</Button>
      </Panel>
    </>
  );
}
