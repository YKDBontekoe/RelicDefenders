import { type CatalogTable, ClassId, AbilityId, CompanionId, EnemyId } from '../content/ids';
import { abilities, BoonId, boonRules, pets } from '../content';
import type { Point } from '../content/layout';
import {
  type Arena,
  type Member,
  type Attack,
  type Structure,
  type EnemyState,
  at,
  active,
  alive,
  buildOf,
  bonus,
  centerOf,
  close,
  hasBoon,
  inPlay,
} from './arena';
import { area, areaRadius, chain, controlWindow, creditControl, hit, ignite, originAttack } from './damage';
import { accelerate, charge, empower, fortify, grantResource, heal, mend, revive } from './party';
import { direction, HZ, plus, slideBody } from './move';
import { aimPoint, shoot } from './weapons';

/**
 * Pull an eligible ground enemy partway toward a point when the path is clear. Bosses, flying
 * targets and training dummies ignore the displacement.
 */
export function attract(a: Arena, e: EnemyState, dest: Point, fraction = 0.6) {
  if (e.view.boss >= 0 || e.view.flying || e.view.kind === EnemyId.TrainingDummy) return;
  const to = {
    x: e.view.x + (dest.x - e.view.x) * fraction,
    y: e.view.y,
    z: e.view.z + (dest.z - e.view.z) * fraction,
  };
  if (!a.physics.clear(at(e.view, 0.7), at(to, 0.7))) return;
  a.nav.displace(e.view, to.x, to.z);
  e.pulls = 25;
}
/** Taunt for the given ticks and credit extra control time. The same lure can only extend a taunt. */
export function provoke(a: Arena, enemy: EnemyState, lure: Member | Structure, ticks: number) {
  const previous = controlWindow(enemy);
  if (enemy.lure === lure) ticks = Math.max(enemy.taunt, ticks);
  enemy.lure = lure;
  enemy.taunt = ticks;
  creditControl(a, lure, enemy, previous);
}
/** Clear concealment immediately and replace the reveal countdown with the supplied tick count. */
export function reveal(e: EnemyState, ticks: number) {
  e.reveal = ticks;
  e.view.hidden = false;
}
function line(a: Arena, attack: Attack, range: number, width: number, damage: number) {
  const p = attack.owner.view,
    dir = direction(p.yaw);
  const length = a.physics.trace(at(p, 1), dir, range)?.t ?? range;
  a.fx(
    'beam',
    at(p, 1),
    0.3,
    12,
    {
      owner: p.id,
      to: plus(at(p, 1), dir, length),
      element: attack.element,
      width,
      cast: attack.cast,
      ...(attack.source === 'spell' ? { ability: attack.weapon } : { pet: attack.weapon }),
    },
    true,
  );
  for (const e of a.foes) {
    const x = e.view.x - p.x,
      z = e.view.z - p.z,
      forward = x * dir.x + z * dir.z;
    if (forward >= -1 && forward <= length + 1 && Math.abs(x * dir.z - z * dir.x) < width)
      hit(a, attack, e, damage);
  }
}
function barrage(a: Arena, attack: Attack, p: Point, count: number, radius: number, damage: number) {
  const battery = attack.weapon === AbilityId.SkyBattery;
  const source = battery
    ? { ultimate: AbilityId.SkyBattery, cast: attack.cast }
    : { ability: attack.weapon, cast: attack.cast };
  a.fx('mark', p, radius, count * 4 + 10, {
    ...source,
    owner: attack.owner.view.id,
    element: attack.element,
  });
  for (let n = 0; n < count; n++) {
    const dest = n === 0 ? at(p) : plus(p, direction(n * 2.398), radius * (0.21 + 0.53 * a.streams.combat()));
    a.after(10 + n * 4, () => {
      a.fx(
        'beam',
        battery ? at(p, 6) : at(dest, 14),
        0.3,
        7,
        {
          ...source,
          to: dest,
          element: attack.element,
          owner: attack.owner.view.id,
        },
        battery,
      );
      a.fx(
        'explosion',
        dest,
        areaRadius(attack, radius * 0.57),
        12,
        { ...source, element: attack.element, owner: attack.owner.view.id },
        true,
      );
      area(a, attack, dest, radius * 0.57, damage);
    });
  }
}
function pet(a: Arena, m: Member) {
  const tool = buildOf(m).pet;
  if (!tool) return 'Equip a companion first.';
  const p = m.view,
    h = active(m);
  const spec = pets[tool.id];
  if (!spec) return 'Unknown companion.';
  const attack = originAttack(m, 'pet', tool, spec.element, at(p, 1.3));
  const stats = attack.stats;
  const power = bonus(stats, 'petDamage');
  const target = aimPoint(a, m, 24);
  const pack = a.foes.filter((e) => e.view.hp > 0 && close(target, e.view, 8));
  const time = Math.round(150 * bonus(stats, 'duration'));
  h.cooldowns[5] = Math.ceil((spec.cooldown * HZ) / bonus(stats, 'petCooldown'));
  const command = a.fx(
    'summon',
    at(p, 1.8),
    1.2,
    18,
    {
      element: attack.element,
      text: spec.ability,
      cueKind: 'companion',
      owner: p.id,
      pet: tool.id,
      casterSlot: p.active,
    },
    true,
  );
  attack.cast = command.id;
  companions[tool.id]({ a, m, p, attack, power, target, pack, time, stats, command });
  return null;
}
interface PetCommand {
  a: Arena;
  m: Member;
  p: Member['view'];
  attack: Attack;
  command: ReturnType<Arena['fx']>;
  power: number;
  target: Point;
  pack: EnemyState[];
  time: number;
  stats: Attack['stats'];
}
type PetCommandHandler = (args: PetCommand) => void;
const companions: CatalogTable<typeof CompanionId, PetCommandHandler> = {
  [CompanionId.BabyDragon]: ({ a, attack, power }) => {
    line(a, attack, 19, 3.8, 145 * power);
  },
  [CompanionId.MechanicalOwl]: ({ a, attack, power, target, pack, time, command }) => {
    command.to = at(target);
    command.radius = areaRadius(attack, 8);
    for (const e of pack) {
      e.marked = time;
      reveal(e, time);
    }
    area(a, attack, target, 8, 46 * power);
  },
  [CompanionId.SpiritFox]: ({ a, m, p, power }) => {
    if (a.inBattle) p.mana += Math.round(42 * power);
    grantResource(m, 35 * power);
  },
  [CompanionId.StoneGolem]: ({ a, m, p, attack, power, time, command }) => {
    command.radius = areaRadius(attack, 9);
    for (const e of a.foes) if (close(p, e.view, 15)) provoke(a, e, m, time);
    fortify(m, m, time);
    area(a, attack, p, 9, 65 * power);
  },
  [CompanionId.Phoenix]: ({ a, m, power, command }) => {
    const fallen = [...a.members.values()].find((c) => c.view.state === 'down');
    if (fallen) {
      command.to = at(fallen.view);
      revive(a, fallen, m, true);
    } else for (const friend of a.members.values()) if (inPlay(friend)) heal(a, m, friend, 95 * power);
  },
  [CompanionId.Slime]: ({ m, power, time }) => {
    m.ward = Math.ceil(time * power);
  },
  [CompanionId.ThunderWolf]: ({ a, attack, power, pack, command }) => {
    if (pack[0]) {
      const first = centerOf(pack[0].view);
      if (hit(a, attack, pack[0], 176 * power)) command.to = first;
      chain(a, attack, pack[0], 128 * power, 6, 9, 0);
    }
  },
  [CompanionId.Mimic]: ({ a, m, p, power }) => {
    // No scenery or preparation loop can create economic progress.
    if (a.inBattle && m.earned && a.foes.some((e) => e.view.hp > 0)) m.earn.essence += Math.ceil(power * 2);
    p.mana += a.inBattle ? 25 : 0;
  },
  [CompanionId.MossStag]: ({ a, m, p, power, stats, command }) => {
    command.radius = 18;
    for (const c of a.members.values())
      if (close(p, c.view, 18)) heal(a, m, c, 100 * power * bonus(stats, 'healing'));
  },
  [CompanionId.ClockworkBeetle]: ({ a, m, p, power, stats, command }) => {
    command.radius = 18;
    for (const t of a.structures)
      if (close(p, t.view, 18)) mend(a, m, t, 164 * power * bonus(stats, 'repair'));
  },
  [CompanionId.GlassMoth]: ({ a, time }) => {
    for (const e of a.foes) {
      reveal(e, time * 2);
      e.marked = time;
    }
  },
  [CompanionId.TideOtter]: ({ a, p, attack, power, target, pack, time }) => {
    for (const e of pack) e.wet = time;
    a.fx('soak', target, 8, time, { owner: p.id, element: 2, cast: attack.cast, pet: CompanionId.TideOtter });
    area(a, attack, target, 8, 55 * power);
  },
  [CompanionId.EmberLynx]: ({ a, attack, power, target, command }) => {
    command.to = at(target);
    command.radius = areaRadius(attack, 6);
    ignite(a, attack, target);
    for (const z of a.zones) if (z.kind === 'gas') ignite(a, attack, z.effect);
    area(a, attack, target, 6, 132 * power);
  },
  [CompanionId.FrostFinch]: ({ a, attack, power, target, command }) => {
    command.to = at(target);
    command.radius = areaRadius(attack, 6);
    attack.freeze = 54;
    area(a, attack, target, 6, 72 * power);
  },
  [CompanionId.RiftRay]: ({ a, attack, power, target, pack, command }) => {
    command.to = at(target);
    command.radius = areaRadius(attack, 6);
    for (const e of pack) attract(a, e, target, 0.86);
    area(a, attack, target, 6, 108 * power);
  },
};

const CastSlot = { Ultimate: 4, Companion: 5 } as const;
function unavailable(m: Member, slot: number) {
  const h = active(m);
  if (!alive(m) && !(slot === CastSlot.Companion && h.pet === CompanionId.Phoenix && m.view.state === 'down'))
    return 'Recover before casting.';
  if (h.cooldowns[slot] > 0) return 'Recharging.';
  return null;
}
/**
 * Attempt an equipped ability in slots 0–3, the Ultimate in 4 or companion command in 5. Return a
 * rejection message or null on success. A successful cast can schedule delayed hits.
 */
export function cast(a: Arena, m: Member, slot: number): string | null {
  if (a.activity.rules.weaponsOnly) return 'Survival is weapons only.';
  const p = m.view,
    h = active(m);
  if (!a.inBattle && !a.training) return 'Abilities are available during combat.';
  const blocked = unavailable(m, slot);
  if (blocked) return blocked;
  if (slot === CastSlot.Companion) return pet(a, m);
  const ult = slot === CastSlot.Ultimate,
    build = buildOf(m),
    tool = ult ? build.ultimate : build.abilities[slot];
  const skill = abilities[tool.id];
  if (!skill) return 'No skill equipped.';
  const attack = originAttack(m, 'spell', tool, skill.element, at(p, 1.32));
  const stats = attack.stats;
  const cost = ult ? 100 : Math.max(1, Math.ceil(skill.cost / bonus(tool.stats ?? {}, 'resource')));
  if ((ult ? h.charge : h.resource) < cost)
    return ult ? 'Ultimate needs full charge.' : 'Insufficient resource.';
  h.cooldowns[slot] = Math.ceil((skill.cooldown * HZ) / bonus(stats, 'cooldown'));
  if (ult) h.charge = 0;
  else {
    h.resource -= cost;
    charge(a, m, 2, 1.4 * bonus(tool.stats ?? {}, 'ultimate'));
    if (h.classId === ClassId.Arcanist) grantResource(m, 7);
  }
  casts[tool.id](prepareCast(a, m, attack, skill, tool.id, ult));
  // Reward the next shot, not the cast that triggered it.
  if (hasBoon(m, BoonId.BattleRhythm)) {
    h.ammo[h.weapon] = h.capacity[h.weapon];
    h.reload = 0;
    empower(m, m, boonRules.rhythm * HZ);
  }
  return null;
}
function prepareCast(
  a: Arena,
  m: Member,
  attack: Attack,
  skill: (typeof abilities)[number],
  id: number,
  ult: boolean,
) {
  const p = m.view,
    stats = attack.stats;
  const r = skill.radius * bonus(stats, 'range', 0.5, 2);
  const power = skill.power * bonus(stats, 'abilityDamage') * (m.power ? 1.32 : 1);
  if (m.power) attack.powerFrom = m.powerFrom;
  const support = power * bonus(stats, 'elemental');
  // Hit statuses scale once in damage.status. Buffs and direct effects use
  // their scaled duration here, including when a cast has both components.
  const baseDuration = 160,
    duration = Math.ceil(baseDuration * bonus(stats, 'duration'));
  const dest = aimPoint(a, m, 30 * bonus(stats, 'range'));
  const atTarget = a.foes.filter((e) => e.view.hp > 0 && close(e.view, dest, r));
  const near = (friend: Member) => inPlay(friend) && close(friend.view, p, r);
  const dir = direction(p.yaw);
  const friends = [...a.members.values()].filter(near);
  const skillId = ult ? { ultimate: id } : { ability: id };
  // Keep the cast light through the delayed meteor and final orbital strike.
  const lightTicks = id === AbilityId.FallingStar ? 44 : id === AbilityId.SkyBattery ? 58 : 32;
  const root = a.fx(
    'summon',
    at(p, 0.6),
    1,
    ult ? lightTicks : 15,
    {
      ...skillId,
      casterSlot: p.active,
      owner: p.id,
      element: attack.element,
      text: skill.name,
      cueKind: 'ability',
    },
    true,
  );
  attack.cast = root.id;
  const source = { ...skillId, cast: root.id };
  function impact(
    where: Point,
    damage = power,
    kind: 'explosion' | 'freeze' | 'shock' | 'burn' | 'ring' | 'mark' = 'explosion',
  ) {
    a.fx(
      kind,
      where,
      areaRadius(attack, r),
      ult ? 32 : 18,
      { ...source, element: attack.element, owner: p.id },
      true,
    );
    area(a, attack, where, r, damage);
  }
  return {
    a,
    m,
    p,
    attack,
    stats,
    id,
    r,
    power,
    support,
    baseDuration,
    duration,
    dest,
    atTarget,
    dir,
    friends,
    source,
    root,
    impact,
  };
}
type Cast = ReturnType<typeof prepareCast>;
type CastHandler = (args: Cast) => void;
const dash: CastHandler = ({ a, m, p, attack, id, power, dir, impact, source }) => {
  slideBody(p, a.scene, dir.x * 7, dir.z * 7, false, { world: a.world, decor: m.decor });
  a.fx('dash', attack.origin, 1, 13, { ...source, to: p, owner: p.id }, true);
  p.dodgeTicks = 7;
  attack.knockback = id === AbilityId.ShieldRush ? 2.7 : 0;
  attack.stun = id === AbilityId.ShieldRush ? 20 : 9;
  attack.drain = id === AbilityId.ShadeStep ? 15 : 0;
  impact(p, power, 'shock');
};
const bolster: CastHandler = ({
  a,
  m,
  p,
  attack,
  stats,
  id,
  r,
  power,
  support,
  duration,
  friends,
  impact,
  source,
}) => {
  for (const ally of friends) {
    heal(a, m, ally, support * bonus(stats, 'healing'));
    if (id === AbilityId.WarHorn) empower(ally, m, duration);
    else fortify(ally, m, duration);
  }
  a.fx('ring', p, r, 18, { ...source, owner: p.id, element: attack.element || 2 }, true);
  if (attack.element) impact(p, power * 0.3, 'ring');
};
const casts: CatalogTable<typeof AbilityId, CastHandler> = {
  [AbilityId.ShieldRush]: dash,
  [AbilityId.ShadeStep]: dash,
  [AbilityId.IronOath]: ({ a, m, p, r, support, duration, impact }) => {
    fortify(m, m, duration);
    for (const e of a.foes) if (close(p, e.view, r)) provoke(a, e, m, duration);
    impact(p, support, 'ring');
  },
  [AbilityId.WarHorn]: bolster,
  [AbilityId.Elixir]: bolster,
  [AbilityId.Earthsplitter]: ({ a, attack, r, power }) => {
    attack.heavy = true;
    attack.stun = 32;
    line(a, attack, 23, r, power);
  },
  [AbilityId.Hoarfrost]: ({ attack, power, dest, impact }) => {
    attack.freeze = 78;
    impact(dest, power, 'freeze');
  },
  [AbilityId.ForkedSpark]: ({ a, root, attack, r, power, dest, atTarget, impact }) => {
    if (atTarget[0]) {
      const first = centerOf(atTarget[0].view);
      if (hit(a, attack, atTarget[0], power)) root.to = first;
      chain(a, attack, atTarget[0], power, 7, r, 0);
    } else impact(dest, power, 'shock');
  },
  [AbilityId.SunPrism]: ({ a, attack, r, power }) => {
    line(a, attack, 36, r, power);
  },
  [AbilityId.Singularity]: ({ a, source, p, attack, r, power, dest, atTarget, impact }) => {
    for (const e of atTarget) attract(a, e, dest, 0.92);
    attack.root = 48;
    a.fx('pull', dest, r, 40, { ...source, owner: p.id, element: 3 });
    impact(dest, power, 'shock');
  },
  [AbilityId.ScatterCharge]: ({ dest, impact }) => {
    impact(dest);
  },
  [AbilityId.FieldRepair]: ({ a, m, p, attack, stats, r, power, support, friends, impact, source }) => {
    for (const t of a.structures)
      if (close(p, t.view, r)) {
        mend(a, m, t, support * bonus(stats, 'repair'));
        t.view.disabled = 0;
      }
    for (const friend of friends) heal(a, m, friend, support * 0.45 * bonus(stats, 'healing'));
    a.fx('ring', p, r, 18, { ...source, owner: p.id, element: 2 }, true);
    if (attack.element) impact(p, power * 0.25, 'ring');
  },
  [AbilityId.Overclock]: ({ a, m, p, r, power, support, duration, friends, impact, source }) => {
    for (const t of a.structures)
      if (close(p, t.view, r)) accelerate(t, m, Math.ceil((duration * support) / 50));
    for (const friend of friends) accelerate(friend, m, Math.ceil((duration * support) / 50));
    a.fx('ring', p, r, 20, { ...source, owner: p.id, element: 3 }, true);
    impact(p, power, 'shock');
  },
  [AbilityId.Bombardment]: ({ a, attack, r, power, dest }) => {
    barrage(a, attack, dest, 5, r, power);
  },
  [AbilityId.SplitShot]: ({ a, p, attack, r, power, root }) => {
    root.heading = Math.round((p.yaw * 128) / Math.PI) & 255;
    root.width = r;
    for (let i = -3; i <= 3; i++)
      shoot(a, attack, direction(p.yaw + (i * 0.1 * r) / 4, p.pitch), 27, power * 0.74, 1);
  },
  [AbilityId.BriarField]: ({ attack, power, dest, impact }) => {
    attack.root = 105;
    impact(dest, power, 'mark');
  },
  [AbilityId.Quarry]: ({ power, duration, dest, atTarget, impact }) => {
    for (const e of atTarget) {
      e.marked = duration;
      reveal(e, duration);
    }
    impact(dest, power, 'mark');
  },
  [AbilityId.Vault]: ({ a, m, p, attack, power, dest, dir, impact }) => {
    p.vy = 9;
    p.grounded = false;
    slideBody(p, a.scene, -dir.x * 4, -dir.z * 4, false, { world: a.world, decor: m.decor });
    attack.slow = 90;
    impact(dest, power, 'freeze');
  },
  [AbilityId.BloodPrice]: ({ p, attack, power, impact }) => {
    attack.drain = 16;
    impact(p, power, 'ring');
  },
  [AbilityId.GraveChill]: ({ attack, power, baseDuration, dest, impact }) => {
    attack.mark = baseDuration;
    attack.slow = baseDuration;
    impact(dest, power, 'freeze');
  },
  [AbilityId.Harvest]: ({ p, attack, power, impact }) => {
    attack.execute = 35;
    impact(p, power, 'shock');
  },
  [AbilityId.VenomFlask]: ({ power, dest, impact }) => {
    impact(dest, power, 'ring');
  },
  [AbilityId.FlashFire]: ({ a, attack, power, dest, impact }) => {
    ignite(a, attack, dest);
    impact(dest, power, 'burn');
  },
  [AbilityId.StormVial]: ({ a, p, r, power, duration, dest, atTarget, impact, source }) => {
    for (const e of atTarget) e.wet = duration;
    a.fx('soak', dest, r, 30, { ...source, element: 2, owner: p.id });
    impact(dest, power, 'shock');
  },
  [AbilityId.Citadel]: ({ a, m, p, attack, r, power, baseDuration, duration, friends, impact }) => {
    for (const friend of friends) fortify(friend, m, duration * 2);
    for (const e of a.foes) if (close(p, e.view, r)) provoke(a, e, m, duration);
    attack.heavy = true;
    attack.strip = baseDuration;
    attack.stun = 45;
    impact(p, power, 'shock');
  },
  [AbilityId.FallingStar]: ({ source, a, p, attack, r, power, dest, impact }) => {
    area(a, { ...attack, element: 2, freeze: 48 }, dest, r, power * 0.29);
    a.fx('mark', dest, areaRadius(attack, r), 22, { ...source, owner: p.id, element: 1 }, true);
    a.after(22, () => {
      a.fx('beam', at(dest, 18), 1.3, 9, { ...source, to: dest, owner: p.id, element: attack.element }, true);
      attack.heavy = true;
      impact(dest);
    });
  },
  [AbilityId.SkyBattery]: ({ a, attack, r, power, dest }) => {
    barrage(a, attack, dest, 12, r, power);
  },
  [AbilityId.WildHunt]: ({ source, a, p, attack, r, power, baseDuration }) => {
    // Keep a small volley even when the ordinary effect budget is full.
    let arrows = 0;
    attack.mark = baseDuration;
    for (const e of a.foes)
      if (close(p, e.view, r)) {
        a.fx('shot', at(e.view, 10), 0.12, 18, { ...source, to: e.view, owner: p.id }, arrows++ < 8);
        hit(a, attack, e, power);
      }
  },
  [AbilityId.NightParade]: ({ a, m, p, attack, power, friends, impact }) => {
    for (const friend of friends) if (friend.view.state === 'down') revive(a, friend, m);
    attack.drain = 18;
    impact(p, power, 'ring');
  },
  [AbilityId.Transmutation]: ({ source, a, p, attack, r, power, dest }) => {
    for (let i = 0; i < 4; i++)
      a.after(1 + i * 6, () => {
        const element = ((i + attack.element + 3) % 4) + 1;
        area(a, { ...attack, element }, dest, r, power);
        a.fx('explosion', dest, areaRadius(attack, r), 16, { ...source, element, owner: p.id }, true);
      });
  },
};
