import { WeaponId } from '../../../packages/content/ids';
import { weapons } from '../../../packages/content';
import { clamp } from '../../../packages/sim/move';
import type { Player } from '../../../packages/sim/types';
import type { LabelSpace } from './labelSpace';
import { hitFeedback, type Contact, type Strike } from './feedback';

const feedbackTint: Record<Contact, string> = {
  hit: '#fffff0',
  guard: '#9ee6ff',
  weak: '#ffd987',
  critical: '#ffca54',
  break: '#76fff4',
  interrupt: '#78ecff',
  kill: '#ff8a63',
};
const tags: Partial<Record<Contact, string>> = {
  weak: 'Weak point',
  guard: 'Guarded',
  break: 'Guard broken',
  interrupt: 'Interrupted',
};
const ink = '#070b1bee';
const tau = 2 * Math.PI;

/** Short diagonal wedges confirm contact. The center stays open and recoil only
 * moves the arms of the sight. Health, collision and aim remain authoritative. */
export function drawReticle(
  ctx: CanvasRenderingContext2D,
  p: Player,
  now: number,
  unit: number,
  still: boolean,
  numbers: boolean,
) {
  const h = p.deck[p.active],
    weapon = h.weapons[h.weapon];
  const gun = weapons[weapon],
    impact = hitFeedback.current(now),
    ring = weapon === WeaponId.Staff || weapon === WeaponId.Wand;
  const kick = still ? 0 : hitFeedback.recoil(now);
  const extended = weapon === WeaponId.Shotgun ? 4 : weapon === WeaponId.SniperRifle ? -2 : 0;
  const gap = (ring ? 8 : 6.25) + kick + extended;
  ctx.save();
  ctx.translate(innerWidth / 2, innerHeight / 2);
  ctx.scale(unit, unit);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  function line(color: string, width = 1.6) {
    ctx.lineWidth = width + 2.35;
    ctx.strokeStyle = ink;
    ctx.stroke();
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  ctx.beginPath();
  const base = h.reload > 0 ? '#cbc6c2' : ring ? '#d7faff' : '#fff8df';
  const arms = gun.melee ? 3 : 4;
  for (let i = 0; i < arms; i++) {
    if (ring) ctx.arc(0, 0, gap + 1, -0.41, 0.41);
    else {
      ctx.moveTo(0, -gap);
      ctx.lineTo(0, -gap - (gun.melee ? 4.4 : 5.85));
    }
    ctx.rotate(tau / arms);
    ctx.moveTo((gap + 1) * Math.cos(0.41), -(gap + 1) * Math.sin(0.41));
  }
  ctx.globalAlpha = impact ? 0.56 : 0.94;
  line(base);
  if (h.reload > 0 || (h.draw > 0 && ([WeaponId.AssaultRifle, WeaponId.Bow] as number[]).includes(weapon))) {
    const t =
      h.reload > 0 ? 1 - h.reload / Math.max(1, gun.reload) : h.draw / (weapon === WeaponId.Bow ? 22 : 14);
    ctx.beginPath();
    ctx.arc(0, 0, 20, -Math.PI / 2, tau * clamp(t, 0, 1) - Math.PI / 2);
    line(h.reload > 0 ? '#ffd88f' : '#88fff1', 2.2);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = base;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 1.8, 0, tau);
  ctx.stroke();
  ctx.fill();
  if (impact) {
    const { age, kind, combo } = impact;
    const final = kind === 'kill',
      special = kind !== 'hit',
      tint = feedbackTint[kind];
    const radius = 7.6 + (still ? 0 : Math.pow(1 - age, 4) * (final ? 10 : 4));
    const length = final ? 12 : special ? 9 : 6.5;
    ctx.globalAlpha = clamp((1 - age) * 2.5, 0, 1);
    ctx.save();
    ctx.rotate(Math.PI * 0.25);
    for (let i = 0; i < 4; i++) {
      if (kind === 'guard') {
        ctx.beginPath();
        ctx.arc(0, 0, radius + 4, -0.55, 0.55);
        line(tint, 2.4);
      } else {
        ctx.beginPath();
        ctx.moveTo(radius - 0.8, 0);
        ctx.lineTo(radius + length, special ? 2.1 : 1.55);
        ctx.lineTo(radius + length, special ? -2.1 : -1.55);
        ctx.closePath();
        ctx.lineWidth = 2.1;
        ctx.strokeStyle = ink;
        ctx.stroke();
        ctx.fillStyle = tint;
        ctx.fill();
        if (final || kind === 'critical' || kind === 'break') {
          ctx.beginPath();
          ctx.moveTo(radius + length + 4, -1.7);
          ctx.lineTo(radius + length + 4, 1.7);
          line(final ? '#ffe9a7' : tint, 1.65);
        }
      }
      ctx.rotate(Math.PI / 2);
    }
    ctx.restore();
    const tag = final && combo > 1 ? '×' + combo : tags[kind];
    if (tag && numbers) {
      ctx.font = '650 13px Manrope';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.1;
      ctx.strokeStyle = ink;
      ctx.strokeText(tag, 0, 35);
      ctx.fillStyle = tint;
      ctx.fillText(tag, 0, 35);
    }
  }
  ctx.restore();
}
export function shotNumber(
  ctx: CanvasRenderingContext2D,
  space: LabelSpace,
  hit: Strike,
  x: number,
  y: number,
  now: number,
  u: number,
  still: boolean,
) {
  const age = clamp((now - hit.at) / 640, 0, 1),
    tint = feedbackTint[hit.kind];
  if (age >= 1 || hit.amount <= 0) return;
  const big = ['weak', 'critical', 'break', 'kill'].includes(hit.kind);
  const side = hit.victim % 2 ? 1 : -1;
  const pop = still ? 0 : Math.max(0, 1 - age * 4) ** 2;
  const size = Math.max(15, (big ? 25 : 20) * u);
  const word = (hit.kind === 'critical' ? '✦ ' : '') + Math.round(hit.amount);
  const width = word.length * size * 0.66 + 10;
  x += side * ((32 + (still ? 0 : 10 * age)) * u + width / 2);
  y -= (26 + (still ? 0 : 54 * age - 16 * age ** 2)) * u;
  const open = space.place(x, y, width, size * 1.3, 68 * u);
  if (open == null) return;
  ctx.save();
  ctx.translate(x, open);
  ctx.scale(1 + pop * 0.34, 1 + pop * 0.34);
  ctx.globalAlpha = clamp((1 - age) * 3, 0, 1);
  ctx.font = '700 ' + size + 'px "Barlow Condensed", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3.8;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ink;
  ctx.strokeText(word, 0, 0);
  ctx.fillStyle = tint;
  ctx.fillText(word, 0, 0);
  ctx.restore();
}
