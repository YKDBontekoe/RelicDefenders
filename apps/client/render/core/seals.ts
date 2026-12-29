import { WeaponId } from '../../../../packages/content/ids';
import { gearFinish, SlotId, tiers } from '../../../../packages/progression/catalog';
import { equipment } from '../actors/equipment';
import { brass, edge } from '../actors/weapons';
import { band, halo, line, mote } from '../world/ambient';
import { forbiddenSmoke, inscription } from '../world/cursed-stall';
import type { Director } from './camera';
import type { Stage, Environment } from './pipeline';
import { type V, type Sculpt, Mat, O, PI, T, TAU, color, cos, sin } from './sculpt';

/** The client may present a sealed category without knowing a final item.
 * Only committed gear supplies a rarity and the actual weapon silhouette. */
export interface SealDisplay {
  phase: 'closed' | 'opening' | 'cracked' | 'revealed';
  slot: number;
  weapon?: number;
  element?: number;
  skin?: number;
  tier?: number;
  outcome?: number;
  cursed?: boolean;
}

const violet = 0xcc66ff,
  shadow = 0x291937;
function cover(s: Sculpt, slot: number) {
  // A random seal hides even its category. The other silhouettes are
  // generic representatives, entirely coated in dark enamel.
  if (slot < 0) {
    s.group(T(0, 0, 0, 0.28, 0.26, 0.267), () => {
      s.box(O, [0.495, 0.495, 0.495], shadow, Mat.Metal, 0.074);
      for (const d of [-1, 1])
        for (const q of [-1, 1]) {
          s.box([0.184 * d, 0.184 * q, 0], [0.024, 0.024, 0.457], brass, Mat.Brass);
          s.box([0.184 * d, 0, 0.184 * q], [0.024, 0.457, 0.024], brass, Mat.Brass);
          s.box([0, 0.184 * d, 0.184 * q], [0.457, 0.024, 0.024], brass, Mat.Brass);
        }
    });
  } else
    s.cast(shadow, Mat.Metal, violet, () =>
      equipment(s, slot, slot === SlotId.MainHand ? WeaponId.Greatsword : -1),
    );
}

function fractures(stage: Stage, y: number, t: number, c: number) {
  for (let i = 0; i < 6; i++) {
    const a = (TAU * i) / 6 + t * 0.216;
    let last: V = [0, y, -0.747];
    for (let k = 1; k <= 5; k++) {
      const r = 0.153 * k,
        angle = a + 0.207 * sin(k * 2.9 + i);
      const p: V = [r * sin(angle), y + r * cos(angle), -0.747 + 0.444 * r * r];
      line(stage, last, p, 0.021 - 0.0018 * k, c, 0.913);
      last = p;
    }
  }
}

function magic(stage: Stage, lens: Director, q: V, t: number, c: number, amount: number) {
  const count = amount * 3 + 5;
  for (let i = 0; i < count; i++) {
    const a = i * 2.399 + t * 0.8,
      k = (i * 0.397 + t * 0.384) % 1,
      r = 0.819 + 0.239 * sin(a * 3);
    const p: V = [r * sin(a), 0.218 + 1.846 * k, r * cos(a)];
    mote(stage, p, 0.023 + 0.027 * k, i % 3 ? c : edge, sin(PI * k), 1.86, a);
  }
  halo(stage, lens, q, 1.64, c, 0.166 + amount * 0.042);
  band(stage, [0, 0.137, 0], 0.624 + 0.142 * cos(t * 2.1), c, 0.682, true, true);
}

function revealedItem(stage: Stage, seal: SealDisplay, q: V, turn: number) {
  const { slot, weapon = -1, tier } = seal;
  const finish = gearFinish(tier);
  stage.draw(
    'unsealed/' + [slot, weapon, finish, seal.element ?? 0, seal.skin ?? 0].join('/'),
    (s) => equipment(s, slot, weapon, finish, seal.element, seal.skin),
    T(...q, turn, 0.071, 0, 2.218),
  );
}

/** Reveal uses the same item meshes as the field. Time drives only the
 * effects. Reduced motion skips the cracking and orbit phases entirely. */
export function showSeal(stage: Stage, lens: Director, e: Environment, seal: SealDisplay, yaw: number) {
  const { slot, phase, cursed, outcome = 0, tier = 0 } = seal;
  const open = phase === 'revealed',
    breaking = phase === 'cracked';
  const t = e.still ? 0 : e.time;
  const y = 1.173 + 0.064 * cos(t * 2.2);
  const c = open || breaking ? color(tiers[tier].color) : violet;
  const q: V = [0, y, 0];
  const turn = yaw + 0.294 * sin(t * 0.838);
  if (open) {
    revealedItem(stage, seal, q, turn);
    stage.light([0, 1.789, -0.644], c, 2.7, 0.716 + outcome * 0.082);
  } else {
    stage.draw('sealed/' + slot, (s) => cover(s, slot), T(...q, turn, 0.064, 0, 1.66));
    stage.draw(
      'ward',
      (s) => {
        s.hoop(O, 0.86, 0.021, brass, Mat.Brass, 12, 5);
        s.hoop(O, 0.909, 0.007, edge, Mat.Brass, 24, 4);
        for (let i = 0; i < 8; i++)
          s.group(T(0, 0, 0, (i * TAU) / 8), () =>
            s.crystal([0, 0, 0.86], 0.047, 0.149, violet, Mat.Crystal),
          );
      },
      T(...q, t * 0.39, 1.142),
    );
    stage.draw(
      'binding',
      (s) => s.oval(O, [0.739, 0.762, 0.739], shadow, Mat.Crystal, 12, 7, false),
      T(...q, turn),
      violet,
      breaking ? 0.14 : 0.297,
      'translucent',
    );
    if (breaking) fractures(stage, y, t, c);
  }
  if (!open || outcome >= 3)
    stage.draw(
      'vesper/runes',
      inscription,
      T(...q, 0, PI / 2, -t * (breaking ? 2 : 0.366), 1.091),
      c,
      open ? 0.69 : 0.424,
      'add',
    );
  if (cursed || phase === 'opening' || breaking)
    forbiddenSmoke(stage, lens, T(0, 0.063, 0, 0, 0, 0, 1.26), t, e.low);
  if (open && outcome >= 5) {
    const forbidden = outcome === 5;
    const aura = forbidden ? 0xff417e : 0xffe185;
    stage.draw('vesper/runes', inscription, T(...q, 0, PI / 2, t * 0.407, 1.249), aura, 0.8, 'add');
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8 + t * 0.407;
      const p: V = [sin(a) * 1.25, y + cos(a) * 1.25, 0];
      mote(stage, p, 0.073, aura, 0.936, forbidden ? 1.77 : 3.09, a);
    }
  }
  if (!e.low) magic(stage, lens, q, t, c, open ? outcome : breaking ? 6 : 1);
}
