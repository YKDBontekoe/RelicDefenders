import { type Gear, categories, currencies, curses, outcomes, tiers } from '../../../packages/progression';
import type { GameStore } from '../../../packages/db';
import type { EconomyObserver } from '../../../packages/db/economy';
import { measure } from './measurements';

for (const { name: category } of categories)
  for (const { name: outcome } of outcomes) measure.merchant.initialize({ category, outcome });
for (const { name: modifier } of curses) measure.curses.initialize({ modifier });
for (const source of ['unseal', 'vend', 'reward', 'progression']) {
  for (const currency of currencies)
    for (const direction of ['earned', 'spent']) measure.currency.initialize({ currency, source, direction });
  for (const { name: rarity } of tiers) measure.gear.initialize({ source, rarity });
}
for (const reason of ['sold', 'consumed']) measure.disposals.initialize({ reason });

const flows: Record<string, string> = {
  'castle.claim': 'construction',
  'castle.order': 'construction',
  'castle.upgrade': 'construction',
  'castle.hire': 'construction',
  'castle.secure': 'siege',
  'castle.repair': 'repair',
  'castle.emergency': 'repair',
  'castle.demolish': 'salvage',
  'castle.queue': 'cancel',
  'castle.rebuild': 'rebuild',
  'castle.replace': 'rebuild',
  'castle.relocate': 'relocate',
  'castle.collect': 'production',
  'castle.warden': 'explore',
  'castle.finishCircuit': 'explore',
  'castle.attune': 'explore',
  'castle.plunder': 'explore',
  'castle.search': 'explore',
  'castle.facility': 'facilities',
  'castle.supplies': 'trade',
};
function fieldMoney(flow: string, currency: string, delta: number) {
  measure.castleMoney.record(Math.abs(delta), { flow, currency, direction: delta > 0 ? 'earned' : 'spent' });
  if (flow === 'rebuild' && currency === 'gold' && delta < 0)
    measure.castleGold.record(-delta, { kind: 'rebuild' });
}

function purchase(merchant: NonNullable<Gear['merchant']>) {
  const category = categories[merchant.category]?.name ?? 'other';
  const outcome = outcomes[merchant.outcome]?.name ?? 'other';
  measure.merchant.record(1, { category, outcome });
  for (const id of merchant.curses) measure.curses.record(1, { modifier: curses[id]?.name ?? 'other' });
}

function currencyChanges(...[before, after, kind]: Parameters<EconomyObserver>) {
  const flow = Object.hasOwn(flows, kind) ? flows[kind] : undefined;
  const source = kind === 'unseal' || kind === 'vend' || kind === 'reward' ? kind : 'progression';
  for (const currency of currencies) {
    const delta = (after.money[currency] ?? 0) - (before.money[currency] ?? 0);
    if (!delta) continue;
    if (flow) fieldMoney(flow, currency, delta);
    measure.currency.record(Math.abs(delta), { currency, source, direction: delta > 0 ? 'earned' : 'spent' });
  }
  if (flow) {
    const materials = after.materials.reduce((sum, n, i) => sum + n - (before.materials[i] ?? 0), 0);
    if (materials) fieldMoney(flow, 'materials', materials);
  }
  return source;
}

/** Count permanent changes after a successful, non-duplicate transaction.
 * Moves between equipment, bag, vault and escrow keep their existing IDs. */
export const economy: EconomyObserver = (before, after, kind) => {
  const source = currencyChanges(before, after, kind);
  const old = new Set(before.items.map((item) => item.id));
  for (const { id, tier, merchant } of after.items) {
    if (old.delete(id)) continue;
    const rarity = tiers[tier]?.name ?? 'other';
    measure.gear.record(1, { source, rarity });
    if (source === 'unseal' && merchant) purchase(merchant);
  }
  if (!old.size) return;
  for (const { id, merchant } of before.items) {
    if (!merchant || !old.has(id)) continue;
    measure.disposals.record(1, { reason: kind === 'vend' ? 'sold' : 'consumed' });
    if (kind === 'vend') measure.resale.record(after.money.gold - before.money.gold);
  }
};

/** Absolute, audited counts complement short-window purchase and disposal rates. */
export let inventory: Record<string, number> = {};

/** An optional read-only background audit never delays a request, readiness or a scrape. */
export function audit(store: Pick<GameStore, 'merchantTotals'>) {
  let stopped = false;
  let timer: NodeJS.Timeout;
  async function sample() {
    try {
      inventory = {
        ...(await store.merchantTotals()),
        merchant_audit_seconds: Math.floor(Date.now() / 1000),
      };
    } catch {
      measure.dbFailure.record(1, { stage: 'audit' });
    }
    if (!stopped) timer = setTimeout(() => void sample(), 15 * 60_000).unref();
  }
  if (process.env.RELIC_TELEMETRY_EXPORT === 'true') void sample();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
