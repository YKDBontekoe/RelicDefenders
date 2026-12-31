import { construction, fieldMap, beginFieldBuild, turnSite } from './frontier';
import { RegionId, ModeId } from '../../../packages/content/ids';
import { defenses, priorities } from '../../../packages/content';
import { decorationIssue, type Decoration } from '../../../packages/progression';
import { clamp } from '../../../packages/sim/move';
import {
  mountPoint,
  validatePlacement,
  type Placement,
  validateOperation,
  improveCost,
  repairCost,
  repairQueue,
  sellValue,
} from '../../../packages/sim/build';
import { type Player, type Snapshot, type Tower } from '../../../packages/sim/types';
import { placementProfile, upgrades } from './defensePlacement';
import { type Ghost } from '../render/core/api';
import {
  act,
  ask,
  escapeToPlay,
  graphics,
  localPlayer,
  mapView,
  me,
  party,
  pocket,
  snap,
  toast,
} from '../store';
import { settings, adjust, type Binding } from '../settings';
import { resetTouch } from './touchControls';
import { touchUI } from './touchViewport';
import { send } from '../net';
import { scene } from './prediction';
import {
  building,
  buildSlot,
  snapGrid,
  selectTower,
  moveTower,
  upgradeId,
  reason,
  drawing,
  decor,
  locked,
  camera,
  cursor,
  release,
  pointAtCursor,
  clearStroke,
} from './inputState';
let yaw = 0;
let ghost: Ghost | undefined, spot: Placement | undefined;
export let decorPoint: Decoration | undefined;
export function setBuild(on: boolean) {
  const s = snap.peek();
  if (on && s?.frontier) return beginFieldBuild();
  if (on && s?.phase === 'postmatch') {
    toast('Victory secured. Collect remaining gear before finishing.');
    return;
  }
  if (on && (s?.activity ?? s?.config.mode) === ModeId.Survival) {
    toast('Survival is weapons only.', true);
    return;
  }
  if (building.peek() !== on && touchUI.peek()) {
    resetTouch();
    clearStroke();
    drawing.value = false;
  }
  building.value = on;
  upgradeId.value = undefined;
  ghost = spot = undefined;
  selectTower.value = moveTower.value = undefined;
  if (on) {
    yaw = camera.yaw;
    decor.value = undefined;
    locked.value = undefined;
  }
  reason.value = '';
}
export function toggleMap() {
  if (snap.peek()?.frontier) return fieldMap();
  release();
  mapView.value = !mapView.peek();
  drawing.value = false;
  clearStroke();
  cursor.x = innerWidth * 0.5;
  cursor.y = innerHeight * 0.5;
  if (mapView.peek() && snap.peek()?.phase === 'combat') setBuild(false);
}
export function slot(n: number) {
  if (building.peek()) {
    buildSlot.value = n;
    moveTower.value = selectTower.value = undefined;
    return;
  }
  if (n < 2) send({ type: 'weapon', slot: n });
}
/** Quote what the player can afford, in the order the room will repair. */
export function repairQuote(s: Snapshot, p: Player) {
  const free = s.phase === 'fortress';
  const queue = repairQueue(s, p);
  let cost = 0,
    count = 0;
  for (const t of queue) {
    const price = free ? 0 : repairCost(t, p);
    if (cost + price > p.mana) continue;
    cost += price;
    count++;
  }
  return { damaged: queue.length, count, cost };
}
export function repairAll(s: Snapshot, p: Player) {
  const { damaged, count } = repairQuote(s, p);
  if (!damaged)
    return toast(
      s.phase === 'combat' ? 'No damaged defenses within 10 m.' : 'Every defense is at full health.',
    );
  if (!count) return toast('Not enough mana.', true);
  send({ type: 'repairAll' });
  toast(
    count < damaged
      ? 'Repairing ' + count + ' of ' + damaged + ' defenses. Not enough mana for the rest.'
      : 'Repairing ' + count + (count === 1 ? ' defense' : ' defenses'),
  );
}
/** Run a build command. Repair without a target covers every defense in reach. */
export function operation(key: Binding) {
  const s = snap.peek(),
    p = localPlayer(s);
  const aimed = selectTower.peek() != null || moveTower.peek() != null;
  if (key === 'reload' && !aimed && s && p) repairAll(s, p);
  else manageSelected(key);
}
function manageSelected(key: Binding) {
  const s = snap.peek(),
    p = localPlayer(s);
  const t = s?.towers.find((t) => t.id === selectTower.peek());
  if (!t || !p || !s) {
    toast('Point at a defense first.');
    return;
  }
  const error = validateOperation(s, p, t, key === 'sell' ? 'sell' : 'manage');
  if (error) {
    toast(error, true);
    return;
  }
  const id = t.id;
  if (key === 'upgrade' || key === 'reload') {
    const cost = key === 'upgrade' ? improveCost(t) : repairCost(t, p);
    if (key === 'upgrade' && t.tier >= 5) return toast('Already at maximum level.', true);
    if (!cost) return toast('Already at full health.', true);
    if (s.phase !== 'fortress' && p.mana < cost) return toast('Not enough mana.', true);
  }
  if (key === 'reload') send({ type: 'repair', id });
  if (key === 'target') send({ type: 'target', id, priority: (t.priority + 1) % priorities.length });
  if (key === 'sell')
    ask(
      'Sell ' + defenses[t.kind].name + '?',
      'Recover ' +
        sellValue(t) +
        ' mana and ' +
        defenses[t.kind].du +
        ' DU.' +
        (t.allySpent ? ' Allies receive their own upgrade refunds.' : ''),
      'Sell',
      () => send({ type: 'sell', id }),
    );
  if (key === 'relocate') {
    moveTower.value = id;
    selectTower.value = undefined;
    yaw = t.yaw;
  }
  if (key === 'upgrade') {
    if (t.tier === 2 || t.tier === 4) {
      release();
      upgradeId.value = { id, tier: t.tier };
    } else send({ type: 'upgrade', id, tier: t.tier });
  }
}
export function placeDecoration(kind: number, variant: number, id?: string) {
  setBuild(false);
  yaw = id ? (me().home.decor.find((d) => d.id === id)?.yaw ?? 0) : 0;
  escapeToPlay();
  decor.value = { kind, variant, id };
  if (!mapView.peek()) toggleMap();
}
export function place() {
  if (reason.peek()) {
    toast(reason.peek(), true);
    return;
  }
  if (decor.peek()) {
    if (!decorPoint) return;
    const { id, ...rest } = decorPoint;
    void act({ type: 'decorate', decor: id ? { id, ...rest } : rest }, 'Decoration placed').then((result) => {
      if (result) decor.value = undefined;
    });
    return;
  }
  if (selectTower.peek() != null) {
    operation('upgrade');
    return;
  }
  if (!spot) return;
  const { x, y, z, surface } = spot;
  if (spot.id != null) {
    send({ type: 'move', id: spot.id, x, y, z, yaw: spot.yaw, surface });
    moveTower.value = undefined;
  } else send({ type: 'place', x, y, z, slot: spot.slot, yaw: spot.yaw, surface });
}
export function rotate(dir: number) {
  if (construction.peek()) return turnSite(dir);
  if (building.peek() || decor.peek()) yaw += dir * (snapGrid.peek() ? Math.PI / 4 : Math.PI / 12);
  else adjust({ distance: clamp(settings.peek().distance + dir * 0.4, 1.8, 9.5) });
}
export function branch(i: number) {
  const quote = upgradeId.peek();
  const t = snap.peek()?.towers.find((t) => t.id === quote?.id);
  if (!t || t.tier !== quote?.tier) toast('Defense changed. Check this defense again.', true);
  else if (i < upgrades(t).length) send({ type: 'upgrade', id: t.id, tier: quote.tier, branch: i });
  upgradeId.value = undefined;
}
export const placementPreview = () => ghost;
function pointedTower(s: Snapshot, map: boolean) {
  const r = graphics.peek()!;
  const x = map ? cursor.x : innerWidth / 2,
    y = map ? cursor.y : innerHeight / 2;
  let selected: Tower | undefined;
  let best = map ? (touchUI.peek() ? 12 : 18) : touchUI.peek() ? 24 : 38;
  if (!decor.peek() && moveTower.peek() == null)
    for (const t of s.towers) {
      const q = r.project(t.x, t.y + (map ? 0 : 0.85), t.z);
      const distance = Math.hypot(q.x - x, q.y - y);
      if (q.visible && distance < best) {
        best = distance;
        selected = t;
      }
    }
  return selected;
}
export function preview(s: Snapshot, p: Player) {
  ghost = undefined;
  spot = undefined;
  decorPoint = undefined;
  if (!building.peek() && !decor.peek()) return;
  const map = mapView.peek(),
    hit = pointAtCursor();
  const selected = pointedTower(s, map);
  selectTower.value = selected?.id;
  if (selected) {
    reason.value = validateOperation(s, p, selected) || '';
    return;
  }
  if (!hit) {
    reason.value = 'Aim at a building surface';
    return;
  }
  const placement = mountPoint(scene(s), hit, yaw, snapGrid.peek());
  const d = decor.peek();
  if (d) {
    decorPoint = { ...d, id: d.id ?? '', ...placement, yaw };
    reason.value = decorationIssue(me(), decorPoint);
    return;
  }
  const slot = buildSlot.peek();
  const move = moveTower.peek();
  const moving = move == null ? undefined : s.towers.find((t) => t.id === move);
  const kind = moving?.kind ?? p.deck[p.active].defenses[slot];
  spot = { ...placement, slot, surface: hit.surface, id: move };
  const furnishings = s.map === RegionId.Headquarters ? party.peek()?.home?.home.decor : undefined;
  reason.value = validatePlacement(scene(s), s, p, spot, pocket.peek()?.costs, furnishings) || '';
  const def = defenses[kind];
  if (def)
    ghost = {
      ...placement,
      ...placementProfile(kind, pocket.peek()?.placement?.[slot], moving),
      valid: !reason.peek(),
      surface: hit.surface,
    };
}
