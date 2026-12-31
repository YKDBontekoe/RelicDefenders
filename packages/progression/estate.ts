import { supplies } from '../content/frontier/services';
import { hasBossTrophy } from './collection';
import { castleTool } from './build';
import { regions, runeTypes } from './catalog';
import { pay, requireRule } from './loot';
import { applyAction, type Source } from './profile';
import type { Profile, EstateAccount } from './types';

/** Bind a bounded set of castle actions to one transaction-local profile. The simulation owns
 * proximity, prices and completion checks. Only progression mutates inventory and balances. */
export function estateAccount(p: Profile, source?: Source): EstateAccount {
  return {
    id: p.id,
    realm: p.realm,
    get gold() {
      return p.money.gold;
    },
    regions: p.materials.length,
    spend(gold) {
      pay(p, { gold });
    },
    credit({ gold = 0, crystals = 0, essence = 0, region, quantity = 0 }) {
      for (const value of [gold, crystals, essence, quantity])
        requireRule(Number.isSafeInteger(value) && value >= 0, 'Invalid castle payment.');
      p.money.gold += gold;
      p.money.crystals += crystals;
      p.money.essence += essence;
      if (region != null) p.materials[region] += quantity;
    },
    material: (region) => regions[region],
    trophy: (boss) => hasBossTrophy(p, boss),
    tool: (owner, defense) => castleTool(p, owner, defense),
    trade(region, buy, caravan) {
      if (buy) {
        pay(p, { gold: caravan ? supplies.caravanPrice : supplies.buy });
        p.materials[region]++;
        return '+1 ' + regions[region] + ' material';
      }
      pay(p, { material: region, quantity: 1 });
      p.money.gold += supplies.sell;
      return '+' + supplies.sell + ' gold';
    },
    use(revision, action) {
      requireRule(source && p.revision === revision, 'Check the latest inventory first.');
      if (action.type === 'store') {
        const item = p.items.find((q) => q.id === action.item);
        requireRule(
          item && (item.location === 'bag' || item.location === 'vault') && item.location !== action.location,
          'Choose a bag or vault item.',
        );
        applyAction(p, action, source);
        return item.name + (action.location === 'vault' ? ' stored in the vault.' : ' moved to your bag.');
      }
      applyAction(p, action, source);
      return runeTypes[action.kind].name + ' rune crafted.';
    },
  };
}
