import { ModeId } from '../../../../packages/content';
import { destination, go, me } from '../../store';
import { visitService } from '../../play/visits';

let focus: string | undefined;
export function openResources(name: string) {
  focus = name;
  go('inventory');
}
export function takeResource() {
  const name = focus;
  focus = undefined;
  return name;
}
export function openRegion(map?: number, difficulty?: number) {
  const current = destination.peek();
  destination.value = {
    ...current,
    mode: ModeId.Campaign,
    map: map ?? 0,
    difficulty: difficulty ?? current.difficulty,
    modifiers: [],
  };
  go('world');
}

type Visit =
  { section: 'Sell'; items: string[] } | { section: 'Swap'; material: number } | { section: 'Case' };
let shop: { id: string; realm: string; target: Visit } | undefined;
// A shortcut only preselects a page. Arrival and a second confirmation at
// the stall are required even if the player selected the gear on a report.
export function openStall(target: Visit) {
  const { id, realm } = me();
  shop = { id, realm, target };
  visitService('market');
}
export function takeStall() {
  const trip = shop;
  shop = undefined;
  const { id, realm } = me();
  return trip?.id === id && trip.realm === realm ? trip.target : undefined;
}
