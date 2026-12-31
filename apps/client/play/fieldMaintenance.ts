import type { Castle } from '../../../packages/content/frontier/estate';
import { repairQuote, salvage } from '../../../packages/content/frontier/economy';
import { envelope, metres } from '../../../packages/content/frontier/placement';
import { specification, castleRules, cores } from '../../../packages/content/frontier/rules';
import type { Player, AssaultView } from '../../../packages/sim/types';
import type { Projection, LayoutEdit } from './fieldPlacement';
import { focusPart } from './fieldKit';

/** A continuous tool keeps selection, quote and the in-world highlight tied to one saved component. */
export function inspection(
  c: Castle,
  p: Player,
  edit: Pick<LayoutEdit, 'tool' | 'staged'>,
  wallet: number,
  b?: AssaultView,
): Projection {
  const tool = edit.tool!;
  const item = focusPart(c, p);
  const nearCore = metres(c, p) <= castleRules.service;
  const target = item ?? (nearCore ? c : undefined);
  const box = item
    ? envelope(c, item)
    : target
      ? { kind: 'wall' as const, x: c.x, y: c.y, z: c.z, w: 1.9, d: 1.9, h: 2.86 }
      : undefined;
  const id = item?.id ?? 0;
  const name = item ? specification(item).name : nearCore ? 'Castle core' : '';
  const quote = target && repairQuote(target);
  const price = tool === 'demolish' ? (item ? salvage(item) : 0) : (quote?.cost ?? 0);
  function invalid() {
    if (!target) return 'Aim at one of your structures.';
    if (metres(p, c) > cores[c.level - 1].radius) return 'Move inside your territory.';
    if (item?.unfinished || c.jobs.some((job) => job.part === id)) return 'Builders are working here.';
    if (tool === 'demolish') {
      if (b) return 'Demolition is locked during a siege.';
      if (!item) return 'The core cannot be dismantled.';
      return '';
    }
    if (b?.risks.includes('noRepairs')) return 'Repairs are disabled for this siege.';
    if (!quote?.missing) return 'No damage.';
    return price > wallet ? 'Not enough gold.' : '';
  }
  const issue = invalid();
  return {
    core: c,
    level: c.level,
    valid: !issue,
    issue,
    staged: edit.staged,
    cost: price,
    selection: { tool, box, id, name, hp: target?.hp, maxHp: target?.maxHp, duration: quote?.duration ?? 0 },
  };
}

function samePiece(a: Projection['item'], b: Projection['item']) {
  if (!a || !b) return a === b;
  const left = a.defense,
    right = b.defense;
  return (
    a.x === b.x &&
    a.z === b.z &&
    a.y === b.y &&
    a.yaw === b.yaw &&
    a.kind === b.kind &&
    a.variant === b.variant &&
    left?.surface === right?.surface &&
    left?.kind === right?.kind &&
    left?.hero === right?.hero
  );
}
function sameSelection(a: Projection['selection'], b: Projection['selection']) {
  if (!a || !b) return a === b;
  return (
    a.id === b.id &&
    a.tool === b.tool &&
    a.name === b.name &&
    a.hp === b.hp &&
    a.maxHp === b.maxHp &&
    a.duration === b.duration &&
    a.box?.x === b.box?.x &&
    a.box?.y === b.box?.y &&
    a.box?.z === b.box?.z
  );
}
/** Camera input can leave the same preview on screen for many frames. */
export function samePreview(a: Projection | undefined, b: Projection) {
  return (
    a &&
    a.staged === b.staged &&
    a.issue === b.issue &&
    a.level === b.level &&
    a.cost === b.cost &&
    a.flank === b.flank &&
    a.core.x === b.core.x &&
    a.core.y === b.core.y &&
    a.core.z === b.core.z &&
    samePiece(a.item, b.item) &&
    sameSelection(a.selection, b.selection)
  );
}
