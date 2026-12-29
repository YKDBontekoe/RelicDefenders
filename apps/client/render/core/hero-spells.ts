import { AbilityId as A, ClassId } from '../../../../packages/content/ids';
import { abilities } from '../../../../packages/content/abilities';
import { type Mission, type Spell, flourish, origin, plumeFan, facing } from './spell-kit';
import { shieldRush, oath, warHorn, earthsplitter, citadel } from './vanguard';
import { charge, repair, overclock, bombardment, skyBattery } from './engineer';
import { split, briars, quarry, vault, wildHunt } from './huntress';
import { price, shade, grave, harvest, nightParade } from './reaper';
import { venom, flashFire, storm, elixir, transmutation } from './alchemist';
import { spells, arcaneRune, eddy } from './combat-shapes';
import { element, palette } from './elemental';
import { type CombatBudget } from './combat-budget';

const handlers: Partial<Record<number, Spell>> = {
  [A.ShieldRush]: shieldRush,
  [A.IronOath]: oath,
  [A.WarHorn]: warHorn,
  [A.Earthsplitter]: earthsplitter,
  [A.ScatterCharge]: charge,
  [A.FieldRepair]: repair,
  [A.Overclock]: overclock,
  [A.Bombardment]: bombardment,
  [A.SplitShot]: split,
  [A.BriarField]: briars,
  [A.Quarry]: quarry,
  [A.Vault]: vault,
  [A.BloodPrice]: price,
  [A.ShadeStep]: shade,
  [A.GraveChill]: grave,
  [A.Harvest]: harvest,
  [A.VenomFlask]: venom,
  [A.FlashFire]: flashFire,
  [A.StormVial]: storm,
  [A.Elixir]: elixir,
  [A.Citadel]: citadel,
  [A.SkyBattery]: skyBattery,
  [A.WildHunt]: wildHunt,
  [A.NightParade]: nightParade,
  [A.Transmutation]: transmutation,
};
const signature = [spells.shield, arcaneRune, spells.cog, spells.feather, eddy, spells.flask];
const colors = [palette.holy, palette.arcane, 0x88e4ff, palette.nature, palette.shadow, palette.poison];
export const heroSpell: Spell = (pass, f, k, view, anchor) => {
  const id = f.ultimate ?? f.ability;
  if (id == null || !abilities[id]) return;
  if (f.kind !== 'summon' || id === A.SplitShot || id === A.WildHunt)
    return handlers[id]?.(pass, f, k, view, anchor);
  if (!anchor || f.ultimate != null) return;
  const hero = abilities[id].classId;
  const c = hero === ClassId.Alchemist ? palette[element(f.element, 'nature')] : colors[hero];
  if (id === A.Vault) {
    plumeFan(pass, origin(pass, f), facing(pass), k, 0xa7fbff, 2.4);
    return;
  }
  flourish(pass, anchor.palm ?? anchor.hand, signature[hero], k, c, hero === ClassId.Alchemist ? 0.48 : 0.31);
};

function conditions(pass: CombatBudget, view: Mission) {
  const { rootedUntil, markedUntil, enemies } = view.snapshot;
  if (!rootedUntil && !markedUntil) return;
  pass.source(0.5);
  const yaw = facing(pass);
  let slots = pass.level === 0 ? 8 : 24;
  const turn = pass.quiet ? 0 : pass.tick * 0.067;
  for (const e of enemies) {
    if (e.hidden || e.hp <= 0) continue;
    const root = (rootedUntil?.[e.id] ?? 0) - pass.tick,
      mark = (markedUntil?.[e.id] ?? 0) - pass.tick;
    if ((root <= 0 && mark <= 0) || pass.visibleDepth(e.x, e.y, e.z, 1.8) < 0.3) continue;
    if (root > 0) {
      const r = 0.93 + (e.boss >= 0 ? 0.68 : 0);
      const h = (0.79 + 0.08 * Math.sin(turn + e.id)) * Math.min(1, root / 6);
      pass.put(
        spells.root,
        pass.pose(e.x, e.y, e.z, e.id + 0.22 * Math.sin(turn), 0, 0, r * 1.83, r * h, r * 1.83),
        0xa2fa71,
        0.92,
      );
    }
    if (mark > 0) {
      const y = e.y + (e.flying ? 0.61 : e.boss >= 0 ? 2.77 : 1.83) + 0.06 * Math.sin(turn + e.id);
      pass.put(spells.sight, pass.pose(e.x, y, e.z, yaw, 0, 0, 0.28), 0xffd457, 0.72 * Math.min(1, mark / 6));
    }
    if (!--slots) break;
  }
}

// The server's live buff set is the source of truth for sustained effects.
// It includes recipients of another player's cast and late joiners.
export function sustained(pass: CombatBudget, view: Mission) {
  if (pass.stale) return;
  conditions(pass, view);
  for (const p of view.snapshot.players) {
    if (!p.connected || p.state !== 'alive' || !p.buffKinds?.length) continue;
    const self = p.id === view.me;
    pass.source(self ? 0.5 : 0.35, 1, !self);
    const t = pass.quiet ? 0 : pass.tick / 30;
    for (const buff of p.buffKinds) {
      if (buff === 'absorb') {
        for (let i = 0; i < 3; i++) {
          const a = t * 1.7 + i * 2.0944;
          pass.put(
            spells.shield,
            pass.pose(p.x + Math.sin(a) * 0.82, p.y + 1.12, p.z + Math.cos(a) * 0.82, a, 0, 0, 0.52),
            0x7affa8,
            0.46,
          );
        }
      } else if (buff === 'inspire' || buff === 'fortified' || buff === 'overclock') {
        const speed = buff === 'overclock',
          valor = buff === 'inspire';
        const form = speed ? spells.cog : valor ? spells.feather : spells.shield;
        const angle = p.yaw + (speed ? 1.57 : valor ? -1.57 : 2.68);
        const y = speed ? 1.23 : valor ? 1.36 : 0.71;
        pass.put(
          form,
          pass.pose(
            p.x + Math.sin(angle) * 0.52,
            p.y + y + 0.07 * Math.sin(t * 3),
            p.z + Math.cos(angle) * 0.52,
            facing(pass),
            0,
            speed ? t * 3.1 : 0,
            0.195,
            0.25,
            0.19,
          ),
          speed ? 0x89eaff : 0xffdd85,
          0.76,
        );
      }
    }
  }
}
