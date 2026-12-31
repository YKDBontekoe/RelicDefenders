import { terrainSeed } from '../../../packages/content/frontier/land';
import { projectRebuild } from './fieldPlans';
import { cycleView, viewpoints } from './fieldSpectator';
import { inspection, samePreview } from './fieldMaintenance';
import { findTreasure, followRoad, surveyed, dismissGuide, seekingLand } from './wayfinding';
import { signal, batch } from '@preact/signals';
import { castleRules, cores, specification, type Design } from '../../../packages/content/frontier/rules';
import { absolute, metres } from '../../../packages/content/frontier/placement';
import type { FrontierIntent, Player, Snapshot } from '../../../packages/sim/types';
import {
  adjustRank,
  approve,
  castOff,
  clearActions,
  finishWave,
  optionIndex,
  prepareSiege,
  promptAt,
  review,
  reviewOrder,
  scouting,
  switchOption,
  ride,
} from './fieldActions';
import { cyclePiece, kit, newPiece, type FieldFocus, type FieldOption } from './fieldKit';
import { mapView, me, pocket, snap, toast, localPlayer } from '../store';
import { frontier, fieldPending } from '../net';
import { padActive, type Binding } from '../settings';
import { camera, locked, release } from './inputState';
import {
  aligns,
  turnedHeading,
  editLayout,
  clearSite,
  projection,
  type LayoutEdit,
  type Projection,
} from './fieldPlacement';

export const fieldTabs = [
  'Overview',
  'Construction',
  'Defenses',
  'Builders',
  'Production',
  'Repairs',
  'Blueprints',
  'Upgrades',
  'Siege',
  'History',
  'Travel',
] as const;
export type FieldTab = (typeof fieldTabs)[number];
export const fieldTab = signal<FieldTab | undefined>(undefined);
export const construction = signal<LayoutEdit | undefined>(undefined);
export const sitePreview = signal<Projection | undefined>(undefined);
export function resetField() {
  clearSite();
  clearActions();
  batch(() => {
    fieldTab.value = undefined;
    construction.value = undefined;
    sitePreview.value = undefined;
  });
}
export function showField(next?: FieldTab) {
  if (next) release();
  reviewOrder.value = undefined;
  locked.value = undefined;
  fieldTab.value = next;
  mapView.value = !!next;
}
export function fieldMap() {
  release();
  if (mapView.peek()) {
    showField();
    return;
  }
  fieldTab.value = undefined;
  mapView.value = true;
}
export function startSite(task: LayoutEdit['task'], item?: Design, moving?: number) {
  const c = pocket.peek()?.frontier?.estate.castle;
  const p = localPlayer();
  if (p?.riding != null) return toast('Dismount before building.');
  if (item && (!c || !p || metres(c, p) > cores[c.level - 1].radius))
    return toast('Stand inside your territory to build.', true);
  const edit = editLayout(task, me(), item, moving);
  if (moving && item?.defense) {
    const t = snap.peek()?.towers.find((t) => t.owner === p?.id && t.component === moving);
    if (t) edit.tower = { range: t.range, arc: t.arc, element: t.element };
  }
  clearActions();
  showField();
  camera.pitch = -0.12;
  construction.value = edit;
  const frame = snap.peek();
  if (frame?.frontier && p) fieldPreview(frame, p);
}
function checkHorn(p: Player) {
  if (!scouting.peek()) return;
  const view = pocket.peek()?.frontier;
  const c = view?.estate.castle;
  if (
    !c ||
    p.riding != null ||
    view.active ||
    Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) > castleRules.service
  )
    scouting.value = false;
}
export function fieldPreview(s: Snapshot, p: Player) {
  const edit = construction.peek(),
    info = pocket.peek()?.frontier;
  if (!info || !s.frontier) return;
  if (info.combat && (edit || scouting.peek() || reviewOrder.peek())) return resetField();
  checkHorn(p);
  if (!edit || mapView.peek()) return;
  const b = s.frontier.assaults.find((q) => q.id === info.active);
  const e = info.estate;
  if (b?.combat || (edit.task === 'claim') === !!e.castle || p.riding != null || p.state !== 'alive')
    return resetField();
  const gold = me().money.gold;
  const next =
    edit.tool && e.castle
      ? inspection(e.castle, p, edit, gold, b)
      : projection(s.frontier, e, p, edit, camera, gold);
  if (!samePreview(sitePreview.peek(), next)) sitePreview.value = next;
}
export function amendSite(change: Partial<LayoutEdit>) {
  const edit = construction.peek();
  if (edit) construction.value = { ...edit, ...change };
  const s = snap.peek(),
    p = localPlayer();
  if (s?.frontier && p) fieldPreview(s, p);
}
function aim(update: Partial<LayoutEdit['aim']>) {
  const edit = construction.peek();
  if (edit) amendSite({ aim: { ...edit.aim, ...update }, chain: undefined });
}
export function turnSite(direction: number) {
  const edit = construction.peek();
  if (edit) aim({ yaw: turnedHeading(edit, direction, sitePreview.peek()?.item?.yaw), manual: true });
}
export function cycleAlign() {
  const edit = construction.peek();
  if (edit) aim({ align: aligns[(aligns.indexOf(edit.aim.align) + 1) % aligns.length] });
}
export function raiseSite(delta: number) {
  const edit = construction.peek();
  if (edit) aim({ height: Math.min(45, Math.max(-45, Math.round((edit.aim.height + delta) * 100) / 100)) });
}
export function addSite() {
  const edit = construction.peek(),
    quote = sitePreview.peek();
  if (!edit || !quote || fieldPending.peek()) return;
  if (quote.issue) return toast(quote.issue, true);
  if (quote.selection) return confirmSite();
  const item = quote.item;
  if (!item || edit.moving) return confirmSite();
  if (edit.staged.length >= castleRules.queueBatch) return toast('Confirm the order to continue.');
  const stride = Math.ceil(specification(item).w * 2) / 2;
  const chain = edit.line
    ? absolute(quote.core, {
        x: item.x + Math.cos(item.yaw) * stride,
        y: item.y,
        z: item.z - Math.sin(item.yaw) * stride,
      })
    : undefined;
  amendSite({ staged: [...edit.staged, item], chain });
}
export function undoSite() {
  const edit = construction.peek();
  if (edit) amendSite({ staged: edit.staged.slice(0, -1), chain: undefined });
}
export function cancelSite() {
  if (reviewOrder.peek()) {
    reviewOrder.value = undefined;
    return true;
  }
  if (!mapView.peek() && scouting.peek()) {
    scouting.value = false;
    return true;
  }
  const edit = construction.peek();
  if (!edit || mapView.peek()) return false;
  if (edit.staged.length) undoSite();
  else resetField();
  return true;
}
type OrderItem = Extract<FrontierIntent, { type: 'order' }>['pieces'][number];
function ordered({ kind, x, y, z, yaw, defense, variant }: Design): OrderItem {
  return {
    kind,
    x,
    y,
    z,
    yaw,
    ...(variant != null ? { variant } : {}),
    ...(defense ? { defense: { kind: defense.kind, hero: defense.hero, surface: defense.surface } } : {}),
  };
}
export function confirmSite() {
  const edit = construction.peek(),
    quote = sitePreview.peek();
  if (!edit || !quote || fieldPending.peek()) return;
  const { x, z } = quote.core;
  if (!edit.staged.length && quote.issue) return toast(quote.issue, true);
  if (quote.selection) {
    const { id, tool, name } = quote.selection;
    if (tool === 'repair') return frontier({ type: 'repair', ids: [id], confirm: true, limit: quote.cost });
    const refund = quote.cost;
    return review(
      'Dismantle ' + name + '?',
      'Remove this piece permanently and recover ' + refund + ' gold.',
      'Demolish',
      () => frontier({ type: 'demolish', id, confirm: true }),
    );
  }
  if (edit.task === 'claim') {
    frontier({ type: 'claim', x, z }, resetField);
  } else if (edit.task === 'relocate') {
    review(
      'Relocate the entire castle?',
      'Pay ' +
        quote.cost +
        ' gold to move everything here. Your old land will be released. You can move again in ' +
        castleRules.moveCooldown / 3600000 +
        ' hours.',
      'Relocate',
      () => frontier({ type: 'relocate', x, z, confirm: true }, resetField),
    );
  } else if (quote.item && edit.moving) {
    const { x, y, z, yaw } = quote.item;
    frontier({ type: 'move', id: edit.moving, x, y, z, yaw }, resetField);
  } else if (quote.item) {
    const pieces = (edit.staged.length ? edit.staged : [quote.item]).map(ordered);
    frontier({ type: 'order', pieces }, resetField);
  }
}

export function findLand() {
  const world = snap.peek()?.frontier,
    p = localPlayer();
  if (!world || !p) return;
  if (seekingLand(p.id)) {
    dismissGuide();
    return showField();
  }
  frontier({ type: 'survey' }, ({ plot }) => {
    if (!plot) return;
    surveyed(p.id, terrainSeed(world.land), plot);
    resetField();
    showField();
  });
}
export function beginFieldBuild() {
  const info = pocket.peek()?.frontier;
  const b = snap.peek()?.frontier?.assaults.find((q) => q.id === info?.active);
  if (!info) return;
  if (info.combat) return toast('Leave combat before building.');
  if (b && (b.combat || b.owner !== localPlayer()?.id || b.risks.includes('noBuilding')))
    return toast('Construction is unavailable in this fight.');
  if (localPlayer()?.riding != null) return toast('Dismount before building.');
  if (construction.peek()) return resetField();
  if (info.estate.castle) startSite('order', newPiece('wall'));
  else startSite('claim');
}
export function maintainSite(tool?: LayoutEdit['tool']) {
  const edit = construction.peek();
  if (!edit || edit.task !== 'order' || edit.moving) return;
  if (edit.staged.length) return toast('Place or undo the current row first.');
  amendSite({ tool: tool !== edit.tool ? tool : undefined, chain: undefined });
}
function cycleTool() {
  const edit = construction.peek();
  if (edit?.staged.length) return undoSite();
  maintainSite(edit?.tool === 'repair' ? 'demolish' : edit?.tool ? undefined : 'repair');
}
export function changePiece(step: number, group = false) {
  const edit = construction.peek(),
    e = pocket.peek()?.frontier?.estate;
  if (!e || !edit?.selected || edit.moving) return;
  if (edit.staged.length) return toast('Place or undo the current row first.');
  if (edit.tool) return maintainSite(edit.tool === 'repair' ? 'demolish' : 'repair');
  const item = cyclePiece(kit(me(), e), edit.selected, step, group);
  item.variant = edit.selected.variant;
  const next = editLayout(edit.task, me(), item);
  amendSite({ ...next, aim: { ...edit.aim, yaw: item.yaw, manual: undefined } });
}
export function continuous() {
  const edit = construction.peek();
  if (edit) amendSite({ line: !edit.line, chain: undefined });
}
function previewRecovery() {
  const p = localPlayer(),
    w = snap.peek()?.frontier,
    info = pocket.peek()?.frontier;
  if (!w || !p || !info || info.active) return;
  const preview = projectRebuild(terrainSeed(w.land), info.estate, p, me());
  if (!preview) return;
  const n = preview.staged.length;
  const cost = preview.cost;
  review(
    'Before the siege · ' + n + (n === 1 ? ' piece' : ' pieces'),
    preview.issue || 'Builders will reconstruct the layout at full price.',
    cost ? 'Rebuild · ' + cost.toLocaleString('en-US') + ' gold' : 'Rebuild',
    () => frontier({ type: 'rebuild', id: preview.planId, limit: cost, confirm: true }),
    preview,
  );
}
function selectionAction(q: FieldFocus, k: FieldOption) {
  const t = q.target;
  if (k.action) {
    const action = k.action;
    if (k.warning) return review(k.text, k.warning, k.text, () => frontier(action));
    return frontier(action);
  }
  switch (k.tool) {
    case 'rebuild':
      previewRecovery();
      break;
    case 'reclaim':
      beginFieldBuild();
      break;
    case 'survey':
      findLand();
      break;
    case 'treasure':
      toast(findTreasure(snap.peek()?.frontier, localPlayer(), pocket.peek()?.frontier?.estate));
      break;
    case 'guide':
      toast(followRoad(snap.peek()?.frontier, localPlayer(), k.route));
      break;
    case 'move':
      if (t) startSite('move', t, t.id);
      break;
    case 'copy':
      if (t) startSite('order', newPiece(t.kind, t.variant, t.defense));
      break;
    case 'siege':
      prepareSiege();
      break;
    case 'builders':
      showField('Builders');
      break;
    case 'records':
      showField('Overview');
      break;
    case 'travel':
      showField('Travel');
      break;
    case 'production':
      showField('Production');
      break;
  }
}
export function chooseAction(key: Binding = 'use') {
  const q = promptAt();
  if (!q || !q.list.length || fieldPending.peek()) return false;
  const k =
    key === 'use'
      ? q.list[optionIndex(q)]
      : q.list.find((x) =>
          key === 'relocate'
            ? x.tool === 'move'
            : key === 'sell'
              ? x.action?.type === 'demolish'
              : key === 'upgrade' && x.action?.type === 'upgrade',
        );
  if (!k) return false;
  selectionAction(q, k);
  return true;
}
export function fieldWheel(dir: number) {
  if (mapView.peek() || !dir || reviewOrder.peek()) return false;
  if (construction.peek()) changePiece(dir);
  else if (scouting.peek()) adjustRank(dir);
  else return switchOption(dir);
  return true;
}
const siteShortcuts: Partial<Record<Binding, () => void>> = {
  fire: addSite,
  use: addSite,
  ready: confirmSite,
  alt: cancelSite,
  rotate: () => turnSite(1),
  snap: cycleAlign,
  one: () => raiseSite(-0.2),
  two: () => raiseSite(0.2),
  three: cycleTool,
  four: () => turnSite(-1),
  upgrade: () => maintainSite('repair'),
  sell: () => maintainSite('demolish'),
  skill1: () => changePiece(-1),
  skill2: () => changePiece(1),
  reload: () => changePiece(1, true),
  target: continuous,
  shoulder: () => {
    const edit = construction.peek();
    if (edit) amendSite({ aim: { ...edit.aim, surface: !edit.aim.surface } });
  },
};
function constructionKey(key: Binding) {
  const handler = siteShortcuts[key];
  if (handler) {
    handler();
    return true;
  }
  return key.startsWith('skill') || key.startsWith('hero') || key === 'pet' || key === 'ultimate';
}
function planKey(key: Binding) {
  if (key === 'ready') castOff();
  else if (key === 'skill1' || key === 'skill2') adjustRank(key === 'skill1' ? -1 : 1);
  else if (key === 'target') showField('Siege');
  else if (key === 'alt' || key === 'use') scouting.value = false;
  else return false;
  return true;
}
export function fieldKey(key: Binding, s: Snapshot) {
  if (reviewOrder.peek()) {
    if (key === 'ready') approve();
    else if (key === 'alt') reviewOrder.value = undefined;
    else if (['left', 'right', 'back', 'forward'].includes(key)) reviewOrder.value = undefined;
    return true;
  }
  if (mapView.peek()) {
    if (['map', 'build', 'target', 'forward', 'back', 'left', 'right'].includes(key)) showField();
    return true;
  }
  if (
    (key === 'skill1' || key === 'skill2') &&
    cycleView(viewpoints(s, localPlayer(s), pocket.peek()?.frontier?.active), key === 'skill1' ? -1 : 1)
  )
    return true;
  if (key === 'build') {
    beginFieldBuild();
    return true;
  }
  if (construction.peek()) return constructionKey(key);
  if (scouting.peek() && planKey(key)) return true;
  return travelKey(key, s);
}
function travelKey(key: Binding, s: Snapshot) {
  const info = pocket.peek()?.frontier;
  const b = s.frontier?.assaults.find((q) => q.id === info?.active);
  if (key === 'target') {
    showField(b ? 'Siege' : 'Overview');
    return true;
  }
  if (!b && (key === 'relocate' || (key === 'ready' && padActive.peek()))) {
    ride();
    return true;
  }
  if (key === 'cycleLoot' && !pocket.peek()?.drops.length) return switchOption(1);
  if (
    (key === 'use' || key === 'sell' || key === 'relocate' || key === 'upgrade') &&
    !pocket.peek()?.promptKind &&
    chooseAction(key)
  )
    return true;
  if (key === 'ready' || key === 'rotate') {
    if (b && !b.combat) finishWave(key === 'ready');
    else if (key === 'ready') showField(b ? 'Siege' : 'Overview');
    return true;
  }
  return false;
}
