import { EnemyId, RegionId } from '../../../packages/content/ids';
import {
  FacilityId,
  battlefield,
  defenses,
  enemyById,
  residentRoomName,
  maps,
  npcs,
} from '../../../packages/content';
import { aimCenter } from './targeting';
import { castle } from '../../../packages/content/castle';
import { type Point } from '../../../packages/content/layout';
import { visibleGear, markerFor, dropDistance, trackedLoot, selectedLoot } from './lootMap';
import { tiers } from '../../../packages/progression';
import { dropBounds, type Renderer, type Projection } from '../render/core/api';
import type { Snapshot, Player, Enemy } from '../../../packages/sim/types';
import { clamp, distance2 } from '../../../packages/sim/move';
import { graphics, localPlayer, mapView, me, page, pocket } from '../store';
import { settings, padActive, hudBounds } from '../settings';
import {
  aiming,
  selectTower,
  moveTower,
  placementPreview,
  building,
  cursor,
  heatmap,
  locked,
  stroke,
  coverage,
  decor,
  training,
  practicingUntil,
} from './controls';
import { gateBadge, mapReticle, pathMarkers, reachMarker, towerBadge } from './tacticalMarkers';
import { fieldPaths } from './fieldDrawing';
import { hitFeedback, contact } from './feedback';
import { caption, gauge, nameplate, setLabelDensity, stamp, type Plate, type Sprite } from './nameplates';
import type { Emblem } from './emblems';
import { drawReticle, shotNumber } from './reticle';
import { scene } from './prediction';
import { allyStatus, lowHealth } from './ally';
import { risen } from './rises';
import { compass, type Cue } from './compass';
import {
  LabelSpace,
  gateBadgeDiameter,
  targetLabel,
  attentionOrder,
  radarFrame,
  combineHit,
  miniLayout,
  type FloatHit,
} from './labelSpace';
import { touchMapFrame, touchMini } from './touch';
import { safeInsets, touchUI } from './touchViewport';

type Project = (v: Point, height?: number) => Projection;
const colors = ['#ffd499', '#fd8767', '#70dafe', '#cd9bff', '#c6ff8c'];
const teal = '#69fff5',
  red = '#ff765d',
  cream = '#fff0cd',
  gold = '#ffd483';
// The engine and the HUD share a single per-frame list of this player's drops.
export function ratedDrops(s: Snapshot) {
  const info = pocket.peek();
  if (!info?.drops.length) return [];
  return visibleGear(me(), info.drops, s.config.difficulty, selectedLoot(info), info.pickupIds);
}
type RatedDrops = ReturnType<typeof ratedDrops>;
const labels = document.createElement('canvas');
labels.id = 'floating';
document.body.insertBefore(labels, document.getElementById('app'));
const ctx = labels.getContext('2d')!;
function labelFont(size: number) {
  return '620 ' + Math.max(11, size * 0.87) + 'px Manrope, sans-serif';
}
function text(str: string, x: number, y: number, color = cream, size = 14) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = labelFont(size);
  ctx.lineWidth = 2.75;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#050916ec';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
// Reserve the full label area before drawing. Raise an occluded name by one
// line at a time so map controls, switches and gates never print into each other.
const space = new LabelSpace();
type GateSpot = { northbound: boolean; frame?: ReturnType<typeof touchMapFrame> };
function plate(spec: Plate, x: number, y: number, gate?: GateSpot) {
  const sprite = nameplate({ ...spec, size: Math.max(spec.size, 12) });
  const { width: w, height: h } = sprite;
  x = clamp(x, w / 2 + 6, innerWidth - w / 2 - 6);
  y = Math.min(y, innerHeight - h / 2 - 3);
  const free = gate ? space.gate(x, y, w, h, gate.northbound, gate.frame) : space.place(x, y, w, h, 4 * h);
  if (free == null) {
    // A tight gap can still hold the name without its medallion.
    if (spec.emblem) plate({ ...spec, emblem: undefined }, x, y, gate);
    return;
  }
  stamp(ctx, sprite, x, free);
  tail(x, free + ((free > y ? -h : h) / 2) * 1.02, spec.color);
}
/** A small cut stone hangs from the edge that faces the object. */
function tail(x: number, y: number, color: string) {
  ctx.beginPath();
  ctx.moveTo(x, y - 4);
  ctx.lineTo(x + 3.4, y);
  ctx.lineTo(x, y + 4);
  ctx.lineTo(x - 3.4, y);
  ctx.closePath();
  ctx.strokeStyle = '#2d1a12';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
}
function bar(x: number, y: number, w: number, h: number, n: number, color: string) {
  gauge(ctx, x, y, w, h, n, color);
}
function dot(x: number, y: number, r: number, color: string, square = false) {
  ctx.fillStyle = color;
  ctx.strokeStyle = '#0c1123';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (square) ctx.rect(x - r, y - r, r * 2, r * 2);
  else ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fill();
}
let oldW = 0,
  oldH = 0,
  oldScale = 0;
export function clearLabels() {
  if (!labels.hidden) labels.hidden = true;
}
function positionPin(pin: HTMLElement, a: { visible: boolean; x: number; y: number }) {
  pin.style.visibility = a.visible ? 'visible' : 'hidden';
  pin.style.left = Math.round(a.x) + 'px';
  pin.style.top = Math.round(a.y) + 'px';
}
function residentHeight(id: number) {
  return id === FacilityId.Blacksmith || id === FacilityId.TrophyHall ? 2.4 : 2.72;
}
export function drawLabels(s: Snapshot, drops: RatedDrops) {
  const r = graphics.peek(),
    p = localPlayer(s);
  if (page.peek() !== 'play' || !r || !p || (s.phase === 'fortress' && pocket.peek()?.talkingTo != null)) {
    clearLabels();
    return;
  }
  if (hideForIntro(s) || (s.frontier && mapView.peek())) {
    clearLabels();
    return;
  }
  labels.hidden = false;
  const W = innerWidth,
    H = innerHeight,
    // Small lettering needs the extra pixels on a phone, where they cost little.
    scale = Math.min(devicePixelRatio, W * H < 600000 ? 2 : 1.5);
  space.reset(W, H);
  if (W !== oldW || H !== oldH || scale !== oldScale) {
    labels.width = W * scale;
    labels.height = H * scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    setLabelDensity(scale);
    oldW = W;
    oldH = H;
    oldScale = scale;
  }
  ctx.clearRect(0, 0, W, H);
  const pref = settings.peek(),
    layout = scene(s),
    map = mapView.peek(),
    cfg = settings.peek();
  const hq = s.phase === 'fortress',
    unit = clamp(H / 880, 0.81, 1.5) * pref.hud;
  const point = (v: Point, h = 0) => r.project(v.x, v.y + h, v.z);
  const d = layout.bounds;
  const now = performance.now();
  hitFeedback.ingest(s, p.id, now);
  reserveHud(s, p, point, W, H, map, hq, unit, pref);
  drawTacticalOverlay(s, p, r, point, H, map, layout, d);
  drawSignalsAndObjectives(s, p, r, point, map, unit);
  drawResidents(p, point, map, hq, unit, layout);
  drawRoutes(s, point, W, H, map, unit, layout);
  drawTargets(s, p, r, point, W, H, map, hq, unit);
  drawPartyLabels(s, p, point, map, hq, unit);

  const tracked = markerFor(drops);
  drawDrops(p, point, map, unit, drops, tracked);
  drawCoreLabel(p, point, unit);

  if (map) pathMarkers(ctx, layout.lanes, point, touchUI.peek() || H < 600, space);
  drawHitNumbers(s, p, point, map, unit, pref, cfg, now);

  if (!map) {
    if (!s.frontier) drawMini(s, W, H, unit, drops);
    if (showReticle(s, p, hq))
      drawReticle(ctx, p, now, unit, pref.reducedMotion || pref.steady, cfg.motionNumbers);
    if (!building.peek()) {
      const cues = compass(
        s,
        p,
        touchUI.peek() ? W : hudBounds.peek().width,
        touchUI.peek() ? H : hudBounds.peek().height,
        unit,
        (target, h) => point(target, h).visible,
        tracked,
      );
      for (const cue of cues) drawCue(cue, W, H, unit);
    }
  }
}
function drawCue(cue: Cue, w: number, h: number, u: number) {
  const color = cue.kind === 'danger' ? red : cue.kind === 'home' ? teal : gold;
  const x = w / 2 + cue.x,
    y = h / 2 + cue.y;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(u, u);
  ctx.rotate(cue.angle);
  ctx.shadowColor = '#080c13';
  ctx.shadowBlur = 5;
  ctx.strokeStyle = '#060e19db';
  ctx.lineWidth = 2;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(-7, -11);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-7, 11);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.restore();
  stamp(
    ctx,
    caption(cue.label, color, 15 * u),
    x - 43 * u * Math.cos(cue.angle),
    y - 23 * u * Math.sin(cue.angle),
  );
}
function lootDiamond(x: number, y: number, r: number, c: string, pinned: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI * 0.25);
  dot(0, 0, r, c, true);
  if (pinned) {
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = cream;
    ctx.strokeRect(-2 * r, -2 * r, 4 * r, 4 * r);
  }
  ctx.restore();
}
function castleRoute(radar: ReturnType<typeof radarFrame>, yaw: number, outside: boolean) {
  const { scale, crownZ, icon } = radar;
  const width = Math.max(3, scale * 3.2);
  const length = (castle.foot - castle.entry) * scale;
  ctx.save();
  ctx.fillStyle = '#ffdb87cb';
  ctx.fillRect(-width / 2, -castle.foot * scale, width, length);
  ctx.fillStyle = '#2c68a7';
  ctx.fillRect(-width * 0.29, -castle.foot * scale, width * 0.58, length);
  if (outside) {
    ctx.translate(0, -crownZ * scale);
    ctx.rotate(yaw);
    ctx.scale(icon, icon);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#050d1c';
    ctx.lineWidth = 2.4;
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.moveTo(-6, -3.4);
    ctx.lineTo(-2.2, -0.5);
    ctx.lineTo(0, -4.5);
    ctx.lineTo(2.2, -0.5);
    ctx.lineTo(6, -3.4);
    ctx.lineTo(4.5, 3.3);
    ctx.lineTo(-4.5, 3.3);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.fillStyle = '#b15b2c';
    ctx.fillRect(-4.5, 1.4, 9, 0.86);
  }
  ctx.restore();
}
function drawMini(s: Snapshot, w: number, h: number, u: number, drops: RatedDrops) {
  const p = localPlayer(s)!,
    l = scene(s),
    me = settings.peek();
  const { cx, cy, radius } = touchUI.peek()
    ? touchMini(w, h, me.minimapLeft, safeInsets)
    : miniLayout(w, h, u, me.hud, me.minimapLeft, hudBounds.peek().width, hudBounds.peek().y);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#d5bc8dd4';
  ctx.lineWidth = 1.1 * u;
  ctx.shadowColor = '#111422a0';
  ctx.shadowBlur = 7 * u;
  ctx.beginPath();
  ctx.arc(0, 0, radius + 4 * u, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.beginPath();
  for (let n = 0; n < 64; n++) {
    const phi = (n * Math.PI) / 32,
      cos = Math.cos(phi),
      sin = Math.sin(phi),
      r = radius + (n % 8 === 0 ? 10 : n % 4 === 0 ? 7 : 4) * u;
    ctx.moveTo(cos * (radius + 1), sin * (radius + 1));
    ctx.lineTo(cos * r, sin * r);
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, 2 * Math.PI);
  ctx.fillStyle = '#091624d1';
  ctx.fill();
  ctx.strokeStyle = '#f9dfa6d4';
  ctx.lineWidth = 1.3 * u;
  ctx.stroke();
  ctx.clip();
  const radar = radarFrame(radius, s.map, l, u);
  const f = radar.scale;
  drawRadarTerrain(s, l, p, radar, u, f);
  for (const t of s.towers) dot(t.x * f, -t.z * f, 2 * u, teal, true);
  for (const e of s.enemies)
    if (!e.hidden) {
      if (e.id === s.carrier) lootDiamond(e.x * f, -e.z * f, 4 * u, gold, true);
      else dot(e.x * f, -e.z * f, (e.boss >= 0 ? 5 : 2.4) * u, e.elite ? gold : red);
    }
  for (const o of s.objectives) {
    dot(o.x * f, -o.z * f, 5.6 * u, o.hit > 0 ? red : teal, true);
    if (o.hit > 0) {
      ctx.strokeStyle = red;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(o.x * f, -o.z * f, 10 + Math.sin(s.tick * 0.5) * 3, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  for (const a of s.players)
    if (a.id !== p.id) dot(a.x * f, -a.z * f, 4 * u, a.state === 'down' ? red : '#97afff');
  for (const d of drops)
    lootDiamond(d.x * f, -d.z * f, 2.38 * u, tiers[d.rarity].color, d.loot.id === trackedLoot.peek());
  for (const sig of s.signals) {
    const q = sig.points[0];
    dot(q.x * f, -q.z * f, 5 * u, gold);
    ctx.strokeStyle = gold;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (const v of sig.points) ctx.lineTo(v.x * f, -v.z * f);
    ctx.stroke();
  }
  ctx.translate(p.x * f, -p.z * f);
  ctx.rotate(p.yaw);
  ctx.beginPath();
  ctx.moveTo(0, -9 * u);
  ctx.lineTo(6 * u, 5 * u);
  ctx.lineTo(0, 3 * u);
  ctx.lineTo(-6 * u, 5 * u);
  ctx.closePath();
  ctx.strokeStyle = '#060b1e';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = 'white';
  ctx.fill();
  ctx.restore();
  // Set north on the rim so it cannot hide a gate on a short approach.
  const { north, badge } = radar;
  const x = cx - Math.sin(p.yaw) * north,
    y = cy - Math.cos(p.yaw) * north;
  ctx.beginPath();
  ctx.arc(x, y, badge, 0, 2 * Math.PI);
  ctx.strokeStyle = '#d5bc8d';
  ctx.lineWidth = 1;
  ctx.fillStyle = '#0c182b';
  ctx.fill();
  ctx.stroke();
  text('N', x, y, gold, 12 * radar.mark);
}

function reserveHud(
  s: Snapshot,
  p: Player,
  point: Project,
  W: number,
  H: number,
  map: boolean,
  hq: boolean,
  unit: number,
  pref: typeof settings.value,
) {
  if (!map) {
    const mobile = touchUI.peek();
    const { cx, cy, radius } = mobile
      ? touchMini(W, H, pref.minimapLeft, safeInsets)
      : miniLayout(W, H, unit, pref.hud, pref.minimapLeft, hudBounds.peek().width, hudBounds.peek().y);
    space.reserve(cx, cy, radius * 2 + 16, radius * 2 + 16);
    space.reserve(W / 2, H / 2, 54 * unit, 52 * unit);
    const { x: edge, y: inset, width } = hudBounds.peek();
    const statusX = pref.minimapLeft ? W - edge - 151 * unit : edge + 151 * unit;
    const allies = s.players.length - 1;
    const side = hq ? 159 * unit : (allies * (allies > 3 ? 58 : 67) + 79) * unit;
    const statusWidth = Math.min(width * 0.248, 327 * unit);
    if (mobile) reserveMobile(W, H, pref, allies, cx, cy, radius);
    else space.reserve(statusX, side / 2 + inset, statusWidth, side);
    if (!hq) {
      const boss = s.enemies.some((e) => e.boss >= 0);
      // Portrait stacks the wave below the hero. Landscape keeps it between the corner panels.
      const top = mobile
        ? safeInsets.top +
          (W <= H ? (s.phase === 'prep' && W > 340 ? 218 : 202) : boss || s.phase === 'prep' ? 96 : 60)
        : (s.phase === 'prep' ? 153 : boss ? 185 : 111) * unit;
      space.reserve(W / 2, top / 2 + (mobile ? 0 : inset), Math.min(width * 0.44, 624 * unit), top);
      space.reserve(W / 2, H - 52 * unit - (mobile ? 0 : inset), mobile ? W : width, 104 * unit);
      if (p.state === 'alive' || p.state === 'down') {
        const feet = point(p),
          head = point(p, p.slideTicks > 0 || p.state === 'down' ? 1.1 : 2.04);
        if (head.depth > 0.9 && feet.depth > 0.9) {
          const high = Math.min(H * 0.6, Math.abs(feet.y - head.y));
          space.reserve((feet.x + head.x) / 2, (feet.y + head.y) / 2, high * 0.51, high);
        }
      }
    }
  }
}
function drawTacticalOverlay(
  s: Snapshot,
  p: Player,
  r: Renderer,
  point: Project,
  H: number,
  map: boolean,
  layout: ReturnType<typeof scene>,
  d: ReturnType<typeof scene>['bounds'],
) {
  if (map) {
    if (heatmap.peek()) {
      ctx.save();
      const transform = ctx.getTransform();
      const center = r.project(0, 0.1, 0);
      const ne = r.project(d, 0.1, d);
      ctx.translate(center.x, center.y);
      ctx.scale((ne.x - center.x) / d, (center.y - ne.y) / d);
      ctx.clip(fieldPaths(layout).floor);
      ctx.setTransform(transform);
      const peak = Math.max(1, ...s.heat);
      s.heat.forEach((value, i) => {
        if (!value) return;
        const x = (((i % 16) - 8) * d) / 8,
          z = ((Math.floor(i / 16) - 8) * d) / 8;
        const a = r.project(x, 0.1, z),
          b = r.project(x + d / 8, 0.1, z + d / 8);
        ctx.fillStyle = 'rgba(255,73,28,' + Math.min(0.8, 0.16 + (value / peak) * 0.62) + ')';
        ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
        text(String(value), (a.x + b.x) / 2, (a.y + b.y) / 2, cream, 12);
      });
      ctx.restore();
    }
    const compact = touchUI.peek() || H < 600;
    const ghost = placementPreview();
    const selected = selectTower.peek();
    const scaleAt = (q: Point, a: { x: number }) => Math.abs(r.project(q.x + 1, q.y, q.z).x - a.x);
    if (coverage.peek())
      for (const t of s.towers) {
        if (t.id === selected || t.id === moveTower.peek()) continue;
        const a = point(t);
        reachMarker(ctx, t, a, scaleAt(t, a), false);
      }
    for (const t of s.towers) {
      const a = point(t);
      if (!a.visible) continue;
      const focus = t.id === selected;
      if (focus) reachMarker(ctx, t, a, scaleAt(t, a), true);
      towerBadge(ctx, t, a, t.owner === p.id, focus, compact);
      space.reserve(a.x, a.y, focus ? 34 : 18, focus ? 34 : 18);
      if (heatmap.peek()) text(Math.round(t.damage) + ' dmg', a.x, a.y + 17, cream, 13);
    }
    if (ghost) {
      const a = point(ghost);
      reachMarker(ctx, ghost, a, scaleAt(ghost, a), true);
      towerBadge(ctx, ghost, a, true, true, compact);
      space.reserve(a.x, a.y, 42, 42);
    }
    for (const sig of [...s.signals, { points: stroke }]) {
      if (!sig.points.length) continue;
      ctx.strokeStyle = gold;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (const q of sig.points) {
        const a = r.project(q.x, 0.3, q.z);
        ctx.lineTo(a.x, a.y);
      }
      ctx.stroke();
    }
    if (padActive.peek() || (touchUI.peek() && (building.peek() || decor.peek())))
      mapReticle(ctx, cursor, !!ghost || selected != null);
  }
}
function drawSignalsAndObjectives(
  s: Snapshot,
  p: Player,
  r: Renderer,
  point: Project,
  map: boolean,
  unit: number,
) {
  if (map)
    for (const ally of s.players) {
      const a = point(ally);
      space.reserve(a.x, a.y, 17, 17);
    }
  for (const sig of s.signals) {
    const q = sig.points[0],
      a = r.project(q.x, 1.4, q.z);
    if (a.visible) {
      dot(a.x, a.y, 8, gold);
      text('!', a.x, a.y, cream, 14);
    }
  }
  for (const [index, o] of s.objectives.entries()) {
    if (s.frontier && o.hp >= o.maxHp) continue;
    const a = point(o, map ? 0.45 : 3.85);
    if (!a.visible) continue;
    const dist = Math.sqrt(distance2(o, p));
    if (!map && dist < 4) continue;
    const letter = s.objectives.length > 1 ? String.fromCharCode(index + 65) : '';
    const tint = o.hit > 0 ? red : teal;
    const sprite = nameplate({
      title: map ? letter : (s.frontier ? 'Castle core' : 'Heartstone') + (letter && ' ' + letter),
      aside: map ? Math.ceil((o.hp / o.maxHp) * 100) + '%' : Math.round(dist) + ' m',
      color: tint,
      size: map ? Math.max(11, 12 * unit) : Math.max(12.5, 15 * unit),
      emblem: { kind: 'heartstone' },
      meter: true,
      rank: 1,
    });
    const mid = space.objective(a.x, a.y, unit, map, sprite);
    if (mid == null) continue;
    stamp(ctx, sprite, a.x, mid);
    const { meter } = sprite;
    if (meter) gauge(ctx, a.x + meter.x, mid + meter.y, meter.width, meter.height, o.hp / o.maxHp, tint);
  }
}
function drawCastleName(p: Player, point: Project, map: boolean, unit: number) {
  if (map) {
    const hall = point({ x: 0, y: 0, z: (castle.balcony + castle.foot) / 2 });
    if (hall.visible)
      plate(
        { title: 'Castle', line: 'Indoor siege', color: gold, size: 13, emblem: { kind: 'castle' } },
        hall.x,
        hall.y,
      );
  } else if (settings.peek().hints && p.z >= castle.hall && p.y < 3 && !pocket.peek()?.promptKind) {
    const crown = point(castle.throne, 3.58);
    if (crown.visible && crown.depth > 7)
      plate(
        { title: 'Indoor siege', color: gold, size: 14 * unit, emblem: { kind: 'castle' } },
        crown.x,
        crown.y,
      );
  }
}
function drawResidents(
  p: Player,
  point: Project,
  map: boolean,
  hq: boolean,
  unit: number,
  layout: ReturnType<typeof scene>,
) {
  if (hq) {
    const pins = map ? document.querySelectorAll<HTMLElement>('.residentPin') : null;
    drawCastleName(p, point, map, unit);
    for (const [i, q] of layout.npcs.entries()) {
      // The map presents the two Portal Chamber portraits as a pair over the doorway.
      const anchor = map && i === FacilityId.Outskirts ? layout.npcs[FacilityId.PortalChamber] : q;
      const a = point(anchor, map ? 0.6 : residentHeight(i));
      const pin = pins?.[i];
      if (pin) {
        positionPin(pin, a);
        continue;
      }
      if (
        !a.visible ||
        (!map && (p.z >= castle.hall !== (i === FacilityId.CursedMerchant) || a.depth > 27 || a.depth < 3.6))
      )
        continue;
      const size = map ? 14 : clamp(20 - a.depth * 0.28, 13, 18) * unit;
      plate(
        {
          title: map ? residentRoomName(i) : npcs[i].name,
          line: !map && a.depth < 16 ? npcs[i].role : '',
          color: '#ffe1a0',
          size,
          emblem: map ? undefined : { kind: 'resident', id: i },
        },
        a.x,
        a.y,
      );
    }
  }
}
function drawRoutes(
  s: Snapshot,
  point: Project,
  W: number,
  H: number,
  map: boolean,
  unit: number,
  layout: ReturnType<typeof scene>,
) {
  for (const [i, q] of layout.switches.entries()) {
    const a = point(q, map ? 0.4 : 2.55);
    if (!a.visible) continue;
    if (map || a.depth < 16 || s.phase === 'prep')
      plate(
        {
          title: battlefield(s.map, s.config.mode)?.choices[((s.state >> i) & 1) ^ 1] || 'Switch',
          color: gold,
          size: 13 * unit,
          emblem: map ? undefined : { kind: 'switch' },
        },
        a.x,
        a.y,
      );
  }
  if (s.phase === 'prep' || map) {
    const frame =
      map && touchUI.peek() ? touchMapFrame(W, H, safeInsets, building.peek() || !!decor.peek()) : undefined;
    const pins = layout.lanes.map(([gate]) => point(gate, map ? 0.5 : 4.15));
    const size = Math.max(12, 14 * unit);
    const diameter = map ? gateBadgeDiameter(pins, size) : 0;
    for (const [i, lane] of layout.lanes.entries()) {
      const a = pins[i];
      if (!a.visible) continue;
      const northbound = lane[1].z > lane[0].z;
      if (diameter) {
        const mid = space.gate(a.x, a.y, diameter, diameter, northbound, frame);
        if (mid != null) gateBadge(ctx, a.x, mid, diameter / 2 - 1, i + 1, lane[0].y > 0);
      } else
        plate(
          {
            title: (lane[0].y > 0 ? 'High gate ' : 'Gate ') + (i + 1),
            color: '#ffc3a3',
            size,
            emblem: map ? undefined : { kind: lane[0].y > 0 ? 'highGate' : 'gate' },
          },
          a.x,
          a.y,
          map ? { northbound, frame } : undefined,
        );
    }
  }
}
function carrierMark(a: Projection, unit: number, map: boolean) {
  lootDiamond(a.x, a.y, 6 * unit, gold, true);
  plate(
    { title: 'Treasure carrier', color: gold, size: 14 * unit, emblem: { kind: 'treasure' }, rank: 1 },
    a.x,
    a.y - 23 * unit,
  );
  return map;
}
function drawTargets(
  s: Snapshot,
  p: Player,
  renderer: Renderer,
  point: Project,
  W: number,
  H: number,
  map: boolean,
  hq: boolean,
  unit: number,
) {
  const targets = [];
  const selected = locked.peek();
  const eye = s.frontier ? renderer.ray().origin : undefined;
  const visible = eye ? (foe: Enemy) => renderer.lineOfSight(eye, aimCenter(foe)) : undefined;
  for (const enemy of s.enemies) {
    if (enemy.hidden || (hq && !map && enemy.kind === EnemyId.TrainingDummy && distance2(p, enemy) > 128))
      continue;
    const boss = enemy.boss >= 0;
    const def = boss ? maps[enemy.boss] : enemyById[enemy.kind];
    const a = point(enemy, map ? 0.5 : (def?.height || 1.8) + 0.31);
    if (!a.visible) continue;
    if (enemy.id === s.carrier && carrierMark(a, unit, map)) continue;
    if (map) {
      dot(a.x, a.y, boss ? 8 : enemy.elite ? 5 : 3.8, enemy.elite ? gold : red);
      continue;
    }
    const distance = Math.hypot(a.x - W / 2, a.y - H / 2);
    const focused = enemy.id === selected;
    const near = distance < Math.max(145, 164 * unit);
    if (!targetLabel(enemy, focused, near, a.depth, !!s.frontier, visible)) continue;
    targets.push({
      enemy,
      boss,
      a,
      near,
      focused,
      priority: attentionOrder(enemy, selected, distance, a.depth),
    });
  }
  targets.sort((a, b) => a.priority - b.priority);
  drawRankedTargets(targets, unit, H);
}
function allyTitle(ally: Player, compact: boolean, raised: boolean) {
  if (compact) return (ally.connected ? '' : '↺ ') + ally.name;
  return (raised ? 'Level up! ' : 'Lv. ') + ally.deck[ally.active].level + ' · ' + ally.name;
}
function drawPartyLabels(s: Snapshot, p: Player, point: Project, map: boolean, hq: boolean, unit: number) {
  for (const ally of s.players) {
    const a = point(ally, map ? 0 : 2.62);
    if (!a.visible) continue;
    if (map) dot(a.x, a.y, 7, ally.id === p.id ? gold : teal);
    if (ally.id === p.id) continue;
    const hero = ally.deck[ally.active],
      down = ally.state === 'down';
    const compact = map || hq;
    const raised = !compact && !down && risen(ally, s.tick);
    const name = allyTitle(ally, compact, raised);
    const size = compact ? unit : Math.max(0.9, unit);
    const font = (compact ? 16 : 17) * size;
    const width = (compact ? 58 : 116) * size;
    const tint = down ? red : raised ? gold : teal;
    const label = caption(name, tint, font, false, hero.prestige);
    const y = space.place(
      a.x,
      a.y - 9 * size,
      Math.max(width, label.width) + 6,
      (compact ? 24 : 34) * size,
      (down ? 65 : 36) * size,
    );
    if (y == null) continue;
    stamp(ctx, label, a.x, y - (compact ? 5 : 8) * size);
    const health = hero.hp / hero.maxHp;
    if (compact) {
      bar(a.x, y + 6 * size, width, 4 * size, health, tint);
    } else {
      const status = allyStatus(ally);
      if (status) text(status, a.x, y + 9 * size, down ? red : cream, 15 * size);
      else {
        bar(a.x - 19 * size, y + 6 * size, width - 38 * size, 6 * size, health, lowHealth(hero) ? red : teal);
        text(Math.ceil(health * 100) + '%', a.x + 41 * size, y + 9 * size, cream, 15 * size);
      }
    }
  }
  drawTowerLabels(s, point, map, unit);
}
/** Rarity decides how ornate a loot label is. Ordinary pieces only show a
 * mark when several share a pile. */
function lootPlates(d: RatedDrops[number], size: number): { full: Sprite; mark: Sprite } {
  const tier = tiers[d.rarity];
  const emblem: Emblem = { kind: 'rarity', tier: d.rarity };
  const rank = d.rarity >= 5 ? 2 : d.rarity >= 3 ? 1 : 0;
  const base = { aside: d.count > 1 ? '×' + d.count : '', color: tier.color, emblem, rank, size };
  const mark = nameplate({ ...base, title: '' });
  return { mark, full: d.rarity < 3 ? mark : nameplate({ ...base, title: tier.name }) };
}
function drawDrops(
  p: Player,
  point: Project,
  map: boolean,
  unit: number,
  drops: RatedDrops,
  tracked: ReturnType<typeof markerFor>,
) {
  let remaining = touchUI.peek() ? 4 : 9;
  const draw = (d: RatedDrops[number]) => {
    const scale = d.targeted ? dropBounds.focusScale : 1;
    const a = point(d, map ? 1.05 : dropBounds.hover * scale + 0.1);
    if (!a.visible) return;
    // The mesh tilts up toward the lens. Project its radius in the image
    // plane so even a steep downward view leaves the top of the item clear.
    if (!map) {
      const margin = (d.targeted ? 16 : 10) * unit;
      a.y = Math.max(margin, a.y - (dropBounds.radius * scale + 0.09) * a.pixelsPerMeter - margin);
    }
    const tier = tiers[d.rarity];
    if (map) {
      lootDiamond(a.x, a.y, unit * 5.2, tier.color, d === tracked);
    } else if (d.targeted) {
      lootDiamond(a.x, a.y, unit * 5, tier.color, true);
      space.reserve(a.x, a.y, 30 * unit, 30 * unit);
      // Touch screens already show the name on a bar close to the item.
      if (d !== tracked && !touchUI.peek())
        plate({ title: d.name, color: tier.color, size: 14 * unit, rank: 1 }, a.x, a.y - 27 * unit);
    } else if (d !== tracked && a.depth < (d.rarity >= 4 ? 30 : 14) && remaining > 0) {
      if (d.rarity < 3 && d.count < 2) return;
      const size = Math.max(11.5, clamp(15.4 - a.depth * 0.13, 12, 14.5) * unit);
      const { full, mark } = lootPlates(d, size);
      const free = space.loot(a.x, a.y, unit, full, d.rarity < 4 ? undefined : mark);
      if (free) {
        stamp(ctx, free.compact ? mark : full, a.x, free.y);
        remaining--;
      }
    }
    if (d === tracked) {
      const offset = map ? 22 : 14;
      plate(
        {
          title: 'Loot',
          aside: dropDistance(p, d),
          color: tier.color,
          size: 14 * unit,
          emblem: { kind: 'rarity', tier: d.rarity },
          rank: 1,
        },
        a.x,
        a.y - offset * unit,
      );
    }
  };
  // The selected item may be less rare than an adjacent one. Reserve
  // its marker first while preserving the map's normal drawing order.
  const focus = map ? undefined : drops.find((d) => d.targeted);
  if (focus) draw(focus);
  for (const d of drops) if (d !== focus) draw(d);
}
function drawCoreLabel(p: Player, point: Project, unit: number) {
  const core = pocket.peek()?.core;
  if (!core?.at) return;
  const a = point(core.at, 2);
  if (!a.visible) return;
  plate(
    {
      title: 'Sealed ' + defenses[core.kind].name + ' core',
      aside: dropDistance(p, core.at),
      color: gold,
      size: 14 * unit,
      emblem: { kind: 'treasure' },
      rank: 1,
    },
    a.x,
    a.y - 14 * unit,
  );
}
function drawHitNumbers(
  s: Snapshot,
  p: Player,
  point: Project,
  map: boolean,
  unit: number,
  pref: typeof settings.value,
  cfg: typeof settings.value,
  now: number,
) {
  if (!map && cfg.motionNumbers) {
    for (const hit of hitFeedback.strikes.slice(-10).reverse()) {
      const a = point(hit.point);
      if (a.visible) shotNumber(ctx, space, hit, a.x, a.y, now, unit, pref.reducedMotion);
    }
    const hits: FloatHit[] = [];
    for (const fx of s.effects) {
      if (!fx.amount || fx.hostile || fx.owner !== p.id || (fx.victim != null && contact(fx))) continue;
      const age = clamp((s.tick - fx.start) / Math.max(1, fx.end - fx.start), 0, 1);
      const a = point(fx, 1.65 + (pref.reducedMotion ? 0 : age * 0.58));
      if (!a.visible) continue;
      combineHit(
        hits,
        {
          x: a.x,
          y: a.y - 23,
          amount: fx.amount,
          age,
          color: fx.crit ? gold : colors[fx.element] || cream,
          crit: !!fx.crit,
        },
        unit,
      );
    }
    for (const hit of hits) {
      const font = (hit.crit ? 24 : 17) * unit;
      const caption = (hit.crit ? '✦ ' : '') + Math.round(hit.amount);
      const y = space.place(hit.x, hit.y, (caption.length + 1) * font * 0.63, font * 1.06, 72 * unit);
      if (y == null) continue;
      ctx.globalAlpha = clamp((1 - hit.age) * 3.1, 0, 1);
      text(caption, hit.x, y, hit.color, font);
      ctx.globalAlpha = 1;
    }
  }
}
function hideForIntro(s: Snapshot) {
  return (
    s.bossIntro > 0 &&
    !mapView.peek() &&
    !building.peek() &&
    !settings.peek().fixed &&
    !settings.peek().reducedMotion
  );
}

function reserveMobile(
  W: number,
  H: number,
  pref: typeof settings.value,
  allies: number,
  cx: number,
  cy: number,
  radius: number,
) {
  const tablet = W > H && H >= 768 && !building.peek();
  const height = safeInsets.top + (tablet ? 155 + 48 * allies : H <= 334 ? 96 : 120);
  const width = (tablet ? 226 : 180) + (pref.minimapLeft ? safeInsets.right : safeInsets.left);
  space.reserve(pref.minimapLeft ? W - width / 2 : width / 2, height / 2, width, height);
  space.reserve(cx, cy + radius + 25, radius * 2 + 20, 24);
  space.reserve(80, H - 86 - safeInsets.bottom, 162, 163);
  space.reserve(W - 90, H - 86 - safeInsets.bottom, 180, 163);
}

function drawRadarTerrain(
  s: Snapshot,
  l: ReturnType<typeof scene>,
  p: Player,
  radar: ReturnType<typeof radarFrame>,
  u: number,
  f: number,
) {
  ctx.rotate(-p.yaw);
  if (radar.centerZ) ctx.translate(0, radar.centerZ * f);
  const shore = fieldPaths(l);
  ctx.save();
  ctx.scale(f, f);
  ctx.fillStyle = '#2942589e';
  ctx.fill(shore.floor);
  ctx.lineWidth = (1.08 * u) / f;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#accee599';
  ctx.stroke(shore.edge);
  ctx.restore();
  for (const q of l.water) {
    ctx.fillStyle = '#3987afaa';
    ctx.fillRect((q.x - q.w / 2) * f, (-q.z - q.d / 2) * f, q.w * f, q.d * f);
  }
  for (const q of l.solids) {
    if ((q.castle && q.y >= 4.3) || (q.indoor && q.kind === 'roof')) continue;
    ctx.fillStyle = q.approach === 'crossing' ? '#ffdabca3' : q.approach ? '#c0886480' : '#b8c7d229';
    ctx.fillRect((q.x - q.w / 2) * f, (-q.z - q.d / 2) * f, q.w * f, q.d * f);
  }
  for (const path of l.lanes) {
    ctx.beginPath();
    ctx.strokeStyle = '#f59b72a6';
    ctx.lineWidth = 2.3 * u;
    for (const q of path) ctx.lineTo(q.x * f, -q.z * f);
    ctx.stroke();
    const gate = path[0];
    if (gate.y > 0) {
      // As on the tactical map, a peak marks a raised gate. Keep it
      // upright and centered on the breach at every compass heading.
      ctx.save();
      ctx.translate(gate.x * f, -gate.z * f);
      ctx.rotate(p.yaw);
      ctx.scale(radar.mark, radar.mark);
      ctx.beginPath();
      ctx.moveTo(0, -5.8);
      ctx.lineTo(-5.3, 4);
      ctx.lineTo(5.3, 4);
      ctx.closePath();
      ctx.strokeStyle = '#0c1123';
      ctx.lineWidth = 1.8;
      ctx.fillStyle = red;
      ctx.stroke();
      ctx.fill();
      ctx.restore();
    } else dot(gate.x * f, -gate.z * f, 3.8 * radar.mark, red, true);
  }
  if (s.map === RegionId.Headquarters) castleRoute(radar, p.yaw, p.z < castle.entry);
  for (const q of l.npcs) {
    ctx.save();
    ctx.translate(q.x * f, -q.z * f);
    ctx.rotate(Math.PI / 4);
    dot(0, 0, 3.1 * radar.mark, '#f9d999', true);
    ctx.restore();
  }
  for (const q of l.switches) dot(q.x * f, -q.z * f, 3.6 * u, gold, true);
}

function drawTowerLabels(s: Snapshot, point: Project, map: boolean, unit: number) {
  if (!map)
    for (const t of s.towers) {
      const a = point(t, t.surface === 'ceiling' ? -1.5 : 2.1);
      if (!a.visible || a.depth > 33) continue;
      if (building.peek() || t.hp < t.maxHp * 0.92 || t.disabled > 0) {
        const y = space.place(a.x, a.y - 7, (t.disabled ? 83 : 54) * unit, 24 * unit, 33 * unit);
        if (y == null) continue;
        stamp(
          ctx,
          caption(t.disabled > 0 ? 'DISABLED' : '◆ ' + t.tier, t.disabled > 0 ? red : teal, 14 * unit),
          a.x,
          y - 4,
        );
        bar(a.x, y + 6, 48 * unit, 3 * unit, t.hp / t.maxHp, teal);
      }
    }
}

type TargetLabel = {
  enemy: Enemy;
  boss: boolean;
  a: Projection;
  near: boolean;
  focused: boolean;
  priority: number;
};
function drawRankedTargets(targets: TargetLabel[], unit: number, H: number) {
  let named = 0;
  for (const { enemy: e, boss, a, near, focused } of targets) {
    const sz = clamp(1.38 - a.depth * 0.026, 0.65, 1.1) * unit;
    const type = targetName(e, boss),
      tint = targetTint(e);
    const show = e.tell > 0 || boss || e.elite || focused || (near && named < 2);
    const w = (boss ? 110 : 52) * sz;
    const name = (e.tell ? '! ' : '') + (e.elite ? 'ELITE ' : '') + (e.shield ? '▱ ' : '') + type;
    const font = Math.max(13, 15 * sz);
    const anchor = focused ? Math.min(H / 2 - 22 * unit, a.y) : a.y;
    let y: number | undefined;
    if (show) {
      const label = caption(name, tint, font, boss);
      const free = space.place(
        a.x,
        anchor - 0.54 * font,
        Math.max(w, label.width) + 6,
        1.66 * font,
        focused || boss || e.tell ? 64 * unit : 14 * unit,
      );
      if (free != null) {
        y = free + 0.54 * font;
        stamp(ctx, label, a.x, y - 0.87 * font);
        named++;
      }
    }
    y ??= space.place(a.x, anchor, w + 3, 7 * sz);
    if (y == null) continue;
    bar(a.x, y, w, 4.5 * sz, e.hp / e.maxHp, tint);
    if (focused) {
      // Small brackets leave the reticle and the exposed weak point clear.
      ctx.strokeStyle = cream;
      ctx.lineWidth = Math.max(1, unit * 1.6);
      for (const d of [-1, 1]) {
        const end = a.x + d * (w / 2 + 4 * unit);
        ctx.beginPath();
        ctx.moveTo(end - d * 4 * unit, y - 3 * unit);
        ctx.lineTo(end, y - 3 * unit);
        ctx.lineTo(end, y + 7 * unit);
        ctx.lineTo(end - d * 4 * unit, y + 7 * unit);
        ctx.stroke();
      }
    }
  }
}

function targetName(e: Enemy, boss: boolean) {
  return boss ? maps[e.boss].boss : enemyById[e.kind]?.name || 'Target';
}
function targetTint(e: Enemy) {
  return e.frozen ? '#86eaff' : e.shield ? '#b8c5ff' : e.elite ? '#ffc869' : red;
}

function showReticle(s: Snapshot, p: Player, hq: boolean) {
  if (
    s.frontier &&
    s.phase !== 'combat' &&
    !aiming() &&
    locked.peek() == null &&
    !pocket.peek()?.frontier?.combat &&
    !p.deck[p.active].fire
  )
    return false;
  return (
    !building.peek() &&
    !decor.peek() &&
    (p.state === 'alive' || p.state === 'down') &&
    (!hq || training.peek() || practicingUntil.peek() >= s.tick || locked.peek() != null || aiming())
  );
}
