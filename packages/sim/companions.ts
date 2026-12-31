import { type CatalogTable, CompanionId, ElementId, EnemyId } from '../content/ids';
import { FormId, formRules, pets, trapAt } from '../content';
import { groundAt, type Point } from '../content/layout';
import {
  type Arena,
  type Attack,
  type EnemyState,
  type Member,
  type Post,
  type Shell,
  type Structure,
  active,
  alive,
  at,
  bonus,
  buildOf,
  centerOf,
  close,
  toward,
  within,
} from './arena';
import {
  area,
  areaRadius,
  chain,
  control,
  controlWindow,
  creditControl,
  hit,
  originAttack,
  retreat,
} from './damage';
import { attract, reveal } from './crowd';
import { petReactions } from './reactions';
import { accelerate, heal, mend, revive } from './party';
import { dist2, distance2, HZ } from './move';

const seconds = (value: number) => Math.round(value * HZ);
const traveling = (a: Arena, m: Member) => !!a.frontier && (!m.view.connected || m.view.riding != null);
/** Species of the active companion when it has this form and may act. */
function species(a: Arena, m: Member, form: number) {
  if (traveling(a, m)) return;
  const pet = buildOf(m).pet;
  if (pet?.form !== form || a.activity.rules.weaponsOnly || !(a.inBattle || a.training)) return;
  return pet.id;
}
/** A partner of this species that has finished its pause. */
const partner = (a: Arena, m: Member, kind: number) =>
  m.petReady <= a.tick && alive(m) && species(a, m, FormId.Partner) === kind;
/** Start the pause before a partner acts again. Pet cooldown bonuses shorten it. */
function rest(a: Arena, m: Member, gap: number) {
  m.petReady = a.tick + Math.ceil((gap * HZ) / bonus(buildOf(m).stats ?? {}, 'petCooldown'));
}
function strikeFrom(m: Member, kind: number, origin: Point): Attack {
  return originAttack(m, 'pet', buildOf(m).pet ?? { id: kind }, pets[kind].element, origin);
}
const strength = (m: Member) => bonus(buildOf(m).stats ?? {}, 'petDamage');
const living = (e: EnemyState) => e.view.hp > 0;
/** Living foes within a radius in metres, nearest first. Ties keep arena order. */
function nearby(a: Arena, p: Point, radius: number, fits: (e: EnemyState) => boolean = living) {
  const best = radius * radius;
  return a.foes
    .filter((e) => living(e) && dist2(e.view, p) <= best && fits(e))
    .sort((x, y) => dist2(x.view, p) - dist2(y.view, p));
}
const grounded = (e: EnemyState) =>
  !e.view.flying && e.view.boss < 0 && e.view.kind !== EnemyId.TrainingDummy;
const bolt = (a: Arena, m: Member, from: Point, to: Point, element: number) =>
  a.fx('bolt', from, 0.12, 9, { to, owner: m.view.id, element });

/** Answer a hero's own weapon hit. Runs after damage, so the target may already be dead. */
function petOnHit(a: Arena, m: Member, e: EnemyState, amount: number, sharp: boolean) {
  if (m.petReady > a.tick || !alive(m)) return;
  const kind = species(a, m, FormId.Partner);
  if (kind !== undefined) onHit[kind]?.(a, m, e, amount, sharp);
}
type HitAnswer = (a: Arena, m: Member, e: EnemyState, amount: number, sharp: boolean) => void;
const onHit: Partial<Record<number, HitAnswer>> = {
  [CompanionId.BabyDragon]: (a, m, e) => {
    const { gap, range, width, power } = formRules.breath;
    const p = m.view;
    if (!close(p, e.view, range)) return;
    rest(a, m, gap);
    const from = at(p, 1),
      yaw = toward(p, e.view);
    const dir = { x: Math.sin(yaw), y: 0, z: Math.cos(yaw) };
    const reach = Math.max(4, Math.sqrt(distance2(p, e.view)) + 2);
    const attack = strikeFrom(m, CompanionId.BabyDragon, from);
    const to = { x: p.x + dir.x * reach, y: e.view.y + 0.7, z: p.z + dir.z * reach };
    a.fx('beam', from, 0.3, 12, {
      owner: p.id,
      to,
      element: attack.element,
      width,
      pet: CompanionId.BabyDragon,
    });
    for (const foe of a.foes) {
      const x = foe.view.x - p.x,
        z = foe.view.z - p.z,
        forward = x * dir.x + z * dir.z;
      if (forward >= 0 && forward <= reach + 1 && Math.abs(x * dir.z - z * dir.x) < width)
        hit(a, attack, foe, power * strength(m));
    }
  },
  [CompanionId.MechanicalOwl]: (a, m, e) => {
    if (e.marked > 0 || !living(e)) return;
    rest(a, m, formRules.mark.gap);
    mark(a, m, at(m.view, 1.7), e);
  },
  [CompanionId.ThunderWolf]: (a, m, e, _amount, sharp) => {
    if (!sharp || !living(e)) return;
    const { gap, power, stun } = formRules.leap;
    rest(a, m, gap);
    const attack = strikeFrom(m, CompanionId.ThunderWolf, at(m.view, 1));
    attack.stun = seconds(stun);
    bolt(a, m, at(m.view, 0.8), centerOf(e.view), attack.element);
    hit(a, attack, e, power * strength(m));
  },
  [CompanionId.GlassMoth]: (a, m, e, amount) => {
    if (e.marked <= 0) return;
    const { gap, share, max, targets, range } = formRules.split;
    rest(a, m, gap);
    const attack = strikeFrom(m, CompanionId.GlassMoth, centerOf(e.view));
    chain(a, attack, e, Math.min(amount * share, max) * strength(m), targets, range);
  },
  [CompanionId.FrostFinch]: (a, m, e) => {
    if (!living(e) || e.view.frozen) return;
    const { gap, freeze, power } = formRules.chill;
    rest(a, m, gap);
    const attack = strikeFrom(m, CompanionId.FrostFinch, at(m.view, 1.4));
    attack.freeze = seconds(freeze);
    a.fx('freeze', e.view, 1.6, 16, { owner: m.view.id, element: ElementId.Ice });
    hit(a, attack, e, power * strength(m));
  },
  [CompanionId.RiftRay]: (a, m, e) => {
    const { gap, radius, pull } = formRules.knot;
    const pack = nearby(a, e.view, radius, (foe) => foe !== e && grounded(foe));
    if (!pack.length) return;
    rest(a, m, gap);
    a.fx('pull', e.view, radius, 22, { owner: m.view.id, element: ElementId.Electricity });
    for (const foe of pack) attract(a, foe, e.view, pull);
  },
};
function mark(a: Arena, m: Member, from: Point, e: EnemyState) {
  const ticks = seconds(formRules.mark.time);
  e.marked = Math.max(e.marked, ticks);
  reveal(e, ticks);
  bolt(a, m, from, centerOf(e.view), ElementId.Physical);
}

/** Answer a death. The mark hops for the killer's owl, and posts near the body take their share. */
function petOnKill(a: Arena, m: Member, e: EnemyState) {
  // A jump needs no pause, so a chain of kills can carry one mark through a wave.
  if (e.marked > 0 && alive(m) && species(a, m, FormId.Partner) === CompanionId.MechanicalOwl) {
    const { jump, targets } = formRules.mark;
    for (const foe of nearby(a, e.view, jump, (n) => n !== e && n.marked <= 0).slice(0, targets))
      mark(a, m, centerOf(e.view), foe);
  }
  for (const post of a.posts)
    if (within(post.view, e.view, post.view.radius)) {
      if (post.kind === CompanionId.Phoenix) warm(a, post, e);
      if (post.kind === CompanionId.Slime)
        post.view.radius = Math.min(formRules.bog.max, post.view.radius + formRules.bog.grow);
    }
}
/** Send the flame of a burned foe to whoever is hurt most, or else to the most damaged defense. */
function warm(a: Arena, post: Post, e: EnemyState) {
  const { heal: amount, reach } = formRules.pyre;
  const m = post.owner;
  let hero: Member | undefined,
    worst = 1;
  for (const friend of a.members.values()) {
    const h = active(friend),
      share = h.hp / h.maxHp;
    if (alive(friend) && share < worst && close(friend.view, post.view, reach)) {
      hero = friend;
      worst = share;
    }
  }
  const tower = hero ? undefined : damaged(a, post.view, reach);
  if (hero) heal(a, m, hero, amount * post.power);
  else if (tower) mend(a, m, tower, amount * post.power);
  else return;
  a.fx('bolt', centerOf(e.view), 0.12, 12, {
    to: at((hero ?? tower!).view, 1),
    owner: m.view.id,
    element: ElementId.Fire,
  });
}
/** Defense missing the largest share of its health within reach. */
function damaged(a: Arena, p: Point, reach: number) {
  let pick: Structure | undefined,
    worst = 0.995;
  for (const t of a.structures) {
    const share = t.view.hp / t.view.maxHp;
    if (t.view.hp > 0 && !t.view.temporary && share < worst && close(t.view, p, reach)) {
      pick = t;
      worst = share;
    }
  }
  return pick;
}

/** Return true when a guardian takes the whole blow for its hero. */
function petGuards(a: Arena, m: Member, damage: number) {
  const h = active(m);
  const { gap, health, radius, power } = formRules.guard;
  if (h.hp - damage >= h.maxHp * health || !partner(a, m, CompanionId.StoneGolem)) return false;
  rest(a, m, gap);
  const attack = strikeFrom(m, CompanionId.StoneGolem, m.view);
  attack.knockback = 2.5;
  attack.stun = seconds(0.6);
  a.fx('shield', at(m.view, 1), 1.7, 26, { owner: m.view.id });
  a.fx('shock', m.view, areaRadius(attack, radius), 14, { owner: m.view.id }, true);
  area(a, attack, m.view, radius, power * strength(m));
  // One heavy volley lands over several ticks. The guard covers all of it.
  m.invuln = Math.max(m.invuln, 15);
  return true;
}
/** Answer damage that reached the hero. */
function petOnHurt(a: Arena, m: Member, origin: Point) {
  if (!partner(a, m, CompanionId.TideOtter)) return;
  const { gap, radius, stun, wet } = formRules.bubble;
  if (!close(m.view, origin, radius)) return;
  const foe = nearby(a, origin, 2, (e) => e.view.boss < 0)[0];
  if (!foe) return;
  rest(a, m, gap);
  foe.wet = Math.max(foe.wet, seconds(wet));
  control(a, strikeFrom(m, CompanionId.TideOtter, m.view), foe, seconds(stun));
  a.fx('shield', centerOf(foe.view), 1.4, seconds(stun), { owner: m.view.id, element: ElementId.Ice });
}
/** Return true when an everflame catches its falling hero. */
function petCatches(a: Arena, m: Member) {
  const h = active(m);
  if (h.cooldowns[5] > 0 || species(a, m, FormId.Partner) !== CompanionId.Phoenix) return false;
  const { radius, power } = formRules.catch;
  const attack = strikeFrom(m, CompanionId.Phoenix, at(m.view, 1));
  h.cooldowns[5] = Math.ceil((pets[CompanionId.Phoenix].cooldown * HZ) / bonus(attack.stats, 'petCooldown'));
  revive(a, m);
  a.fx('explosion', at(m.view, 0.5), areaRadius(attack, radius), 20, {
    owner: m.view.id,
    element: ElementId.Fire,
  });
  area(a, attack, m.view, radius, power * strength(m));
  return true;
}
/** Answer a dodge at the place where the hero left. */
export function petOnDodge(a: Arena, m: Member) {
  if (partner(a, m, CompanionId.EmberLynx)) {
    const { gap, range, radius, power } = formRules.pounce;
    const foe = nearby(a, m.view, range)[0];
    if (!foe) return;
    rest(a, m, gap);
    const attack = strikeFrom(m, CompanionId.EmberLynx, m.view);
    a.fx('explosion', at(foe.view, 0.4), areaRadius(attack, radius), 15, {
      owner: m.view.id,
      element: ElementId.Fire,
    });
    area(a, attack, foe.view, radius, power * strength(m));
  } else if (partner(a, m, CompanionId.MossStag)) {
    const { gap, radius, pulses, heal: amount } = formRules.trail;
    rest(a, m, gap);
    const spot = at(m.view),
      power = amount * strength(m) * bonus(buildOf(m).stats ?? {}, 'healing');
    a.fx('soak', spot, radius, pulses * HZ, {
      owner: m.view.id,
      element: ElementId.Poison,
      pet: CompanionId.MossStag,
    });
    for (let i = 1; i <= pulses; i++)
      a.after(i * HZ - 1, () => {
        for (const friend of a.members.values())
          if (close(friend.view, spot, radius)) heal(a, m, friend, power);
      });
  }
}
/** Refund every third ability for a dreamtail. */
export function petOnCast(a: Arena, m: Member, slot: number, cost: number) {
  if (species(a, m, FormId.Partner) !== CompanionId.SpiritFox) return;
  const { casts, cooldown } = formRules.dream;
  if (++m.petCasts < casts) return;
  m.petCasts = 0;
  const h = active(m);
  h.cooldowns[slot] = Math.min(h.cooldowns[slot], seconds(cooldown));
  h.resource = Math.min(100, h.resource + cost);
  a.fx('mana', at(m.view, 1.5), 0.8, 18, { owner: m.view.id });
}
/** Return the member whose slime swallows this hostile shot without a command. */
export function petSwallows(a: Arena, p: Point) {
  for (const m of a.members.values())
    if (partner(a, m, CompanionId.Slime) && close(p, at(m.view, 1), 3.2)) {
      rest(a, m, formRules.spit.gap);
      return m;
    }
}
/** Spit a swallowed shot at the nearest foe. */
export function petSpits(a: Arena, m: Member, shell: Shell) {
  if (species(a, m, FormId.Partner) !== CompanionId.Slime) return;
  const { range, radius, power } = formRules.spit;
  const foe = nearby(a, m.view, range)[0];
  if (!foe) return;
  const attack = strikeFrom(m, CompanionId.Slime, at(m.view, 0.8));
  a.fx('beam', at(m.view, 0.8), 0.18, 10, {
    owner: m.view.id,
    to: centerOf(foe.view),
    element: ElementId.Poison,
  });
  a.fx('shock', foe.view, areaRadius(attack, radius), 12, {
    owner: m.view.id,
    element: ElementId.Poison,
  });
  area(a, attack, foe.view, radius, (power + shell.damage) * strength(m));
}

/** Send a ranger to the aimed spot. Its command replaces the one of its species. */
export function dispatchPet(a: Arena, m: Member, target: Point, cast: number, attack: Attack) {
  recallPet(a, m);
  const kind = buildOf(m).pet!.id;
  const spec = ranks[kind];
  const p = {
    x: target.x,
    y: groundAt(a.scene, target.x, target.z, target.y + 1.5),
    z: target.z,
  };
  const post: Post = {
    owner: m,
    hero: m.view.active,
    kind,
    cast,
    power: bonus(attack.stats, 'petDamage'),
    due: a.tick + 12,
    tally: 0,
    met: new Map(),
    view: {
      ...p,
      radius: spec.radius,
      start: a.tick,
      end: a.tick + 12 + Math.round(seconds(spec.life) * Math.min(1.5, bonus(attack.stats, 'duration'))),
    },
  };
  spec.settle?.(a, post);
  m.view.petPost = post.view;
  a.posts.push(post);
}
/** Call a companion back without its closing act. */
export function recallPet(a: Arena, m: Member) {
  delete m.view.petPost;
  const index = a.posts.findIndex((post) => post.owner === m);
  if (index < 0) return;
  release(a.posts[index]);
  a.posts.splice(index, 1);
}
function release(post: Post) {
  // A foe drops the chase on its next step.
  if (post.double) post.double.view.hp = 0;
}
/** Advance partners that act alone and every companion away from its hero. */
export function tickPets(a: Arena) {
  for (const m of a.members.values()) if (m.petReady <= a.tick) idle(a, m);
  for (let i = a.posts.length - 1; i >= 0; i--) {
    const post = a.posts[i],
      m = post.owner;
    if (
      a.members.get(m.view.id) !== m ||
      traveling(a, m) ||
      m.view.active !== post.hero ||
      !['alive', 'down'].includes(m.view.state)
    ) {
      recallPet(a, m);
      continue;
    }
    const spec = ranks[post.kind];
    if (a.tick >= post.view.end) {
      spec.leave?.(a, post);
      recallPet(a, m);
      continue;
    }
    // Everyone has a moment to see the companion land.
    if (a.tick < post.view.start + 12) continue;
    spec.step?.(a, post);
    if (spec.pulse && a.tick >= post.due) {
      post.due = a.tick + spec.gap;
      spec.pulse(a, post);
    }
  }
}
function idle(a: Arena, m: Member) {
  if (!alive(m)) return;
  const kind = species(a, m, FormId.Partner);
  if (kind === CompanionId.Mimic) eat(a, m);
  if (kind === CompanionId.ClockworkBeetle && a.tick % HZ === 0) {
    const { radius, repair } = formRules.foreman;
    for (const t of a.structures)
      if (t.view.hp > 0 && close(t.view, m.view, radius)) {
        accelerate(t, m, HZ + 4);
        mend(a, m, t, repair * strength(m) * bonus(buildOf(m).stats ?? {}, 'repair'));
      }
  }
}
function eat(a: Arena, m: Member) {
  const { gap, radius, health, elite, mana } = formRules.eat;
  const foe = nearby(
    a,
    m.view,
    radius,
    (e) =>
      e.view.boss < 0 &&
      e.view.kind !== EnemyId.TrainingDummy &&
      e.view.hp <= e.view.maxHp * (e.view.elite ? elite : health),
  )[0];
  if (!foe) return;
  rest(a, m, gap);
  a.fx('pull', at(foe.view, 0.7), 1, 12, { to: at(m.view, 0.6), owner: m.view.id });
  // Armor and shields cannot save a foe that is already in the box.
  hit(a, strikeFrom(m, CompanionId.Mimic, m.view), foe, foe.view.maxHp * 40);
  if (!living(foe) && a.inBattle) m.view.mana += mana;
}

interface Rank {
  life: number;
  radius: number;
  /** Ticks between pulses. */
  gap: number;
  settle?: (a: Arena, post: Post) => void;
  pulse?: (a: Arena, post: Post) => void;
  /** Runs every tick for movement that must look continuous. */
  step?: (a: Arena, post: Post) => void;
  leave?: (a: Arena, post: Post) => void;
}
const attackAt = (post: Post, dy = 0.6) => strikeFrom(post.owner, post.kind, at(post.view, dy));
function lureTo(a: Arena, post: Post, radius: number, targets: number) {
  const { x, y, z } = post.view;
  post.double ??= { view: { id: 'pet-' + post.owner.view.id, x, y, z, hp: 1 } };
  for (const e of nearby(a, post.view, radius, grounded).slice(0, targets)) {
    const previous = controlWindow(e);
    e.lure = post.double;
    e.taunt = Math.max(e.taunt, 24);
    creditControl(a, post.owner, e, previous);
  }
}
function move(a: Arena, post: Post, to: Point) {
  post.view.x = to.x;
  post.view.z = to.z;
  post.view.y = groundAt(a.scene, to.x, to.z, to.y + 1.5);
}
const {
  bomb,
  watch,
  double,
  rampart,
  pyre,
  bog,
  hunt,
  chest,
  grove,
  rounds,
  daze,
  wave,
  traps,
  storm,
  rift,
} = formRules;
const ranks: CatalogTable<typeof CompanionId, Rank> = {
  [CompanionId.BabyDragon]: {
    ...bomb,
    gap: seconds(bomb.gap),
    pulse: (a, post) => {
      const foe = nearby(a, post.view, bomb.radius)[0];
      if (!foe) return;
      const attack = attackAt(post, 6);
      const p = at(foe.view),
        owner = post.owner.view.id;
      a.fx('beam', at(p, 6), 0.3, 8, { to: at(p, 0.3), owner, element: ElementId.Fire });
      a.after(7, () => {
        a.fx('explosion', at(p, 0.4), areaRadius(attack, bomb.blast), 15, { owner, element: ElementId.Fire });
        area(a, attack, p, bomb.blast, bomb.power * post.power);
      });
    },
  },
  [CompanionId.MechanicalOwl]: {
    ...watch,
    gap: 15,
    pulse: (a, post) => {
      const seen = nearby(a, post.view, watch.radius);
      for (const e of seen) reveal(e, 30);
      const strongest = seen.reduce<EnemyState | undefined>(
        (best, e) => (!best || e.view.hp > best.view.hp ? e : best),
        undefined,
      );
      if (strongest) strongest.marked = Math.max(strongest.marked, 24);
      for (const t of a.structures)
        if (t.view.hp > 0 && close(t.view, post.view, watch.defenses)) accelerate(t, post.owner, 24);
    },
  },
  [CompanionId.SpiritFox]: {
    ...double,
    gap: 12,
    pulse: (a, post) => {
      lureTo(a, post, double.radius, double.targets);
    },
  },
  [CompanionId.StoneGolem]: {
    ...rampart,
    gap: 15,
    pulse: (a, post) => {
      const attack = attackAt(post);
      const pack = nearby(
        a,
        post.view,
        rampart.radius,
        (e) => grounded(e) && (post.met.get(e) ?? 0) < seconds(rampart.hold) * (e.view.elite ? 0.5 : 1),
      );
      for (const e of pack.slice(0, rampart.targets)) {
        post.met.set(e, (post.met.get(e) ?? 0) + 15);
        const previous = controlWindow(e);
        e.rooted = Math.max(e.rooted, 17);
        creditControl(a, post.owner, e, previous);
        hit(a, attack, e, rampart.power * post.power, 1);
      }
      if (pack.length) a.fx('shock', post.view, rampart.radius, 12, { owner: post.owner.view.id });
    },
  },
  [CompanionId.Phoenix]: {
    ...pyre,
    gap: 20,
    pulse: (a, post) => {
      area(a, attackAt(post), post.view, pyre.radius, pyre.power * post.power, 1);
    },
  },
  [CompanionId.Slime]: {
    ...bog,
    gap: 15,
    pulse: (a, post) => {
      const attack = attackAt(post);
      attack.slow = 24;
      for (const e of nearby(a, post.view, post.view.radius, (n) => !n.view.flying))
        hit(a, attack, e, bog.power * post.power, 1);
    },
  },
  [CompanionId.ThunderWolf]: {
    ...hunt,
    gap: seconds(hunt.gap),
    pulse: (a, post) => {
      // Prefer fresh prey. A lone boss is struck again and again.
      const pack = nearby(a, post.view, hunt.radius);
      const foe = pack.sort((x, y) => (post.met.get(x) ?? 0) - (post.met.get(y) ?? 0))[0];
      if (!foe) return;
      post.met.set(foe, (post.met.get(foe) ?? 0) + 1);
      const attack = attackAt(post);
      bolt(a, post.owner, at(post.view, 0.6), centerOf(foe.view), attack.element);
      move(a, post, foe.view);
      hit(a, attack, foe, hunt.power * post.power);
    },
  },
  [CompanionId.Mimic]: {
    ...chest,
    gap: 12,
    pulse: (a, post) => {
      lureTo(a, post, chest.radius, chest.targets);
    },
    leave: (a, post) => {
      const attack = attackAt(post);
      attack.stun = 24;
      a.fx('shock', post.view, areaRadius(attack, chest.bite), 18, { owner: post.owner.view.id }, true);
      area(a, attack, post.view, chest.bite, chest.power * post.power);
    },
  },
  [CompanionId.MossStag]: {
    ...grove,
    gap: HZ,
    pulse: (a, post) => {
      const m = post.owner,
        stats = buildOf(m).stats ?? {};
      for (const friend of a.members.values())
        if (close(friend.view, post.view, grove.radius))
          heal(a, m, friend, grove.heal * post.power * bonus(stats, 'healing'));
      for (const t of a.structures)
        if (close(t.view, post.view, grove.radius))
          mend(a, m, t, grove.heal * post.power * bonus(stats, 'repair'));
    },
  },
  [CompanionId.ClockworkBeetle]: {
    ...rounds,
    radius: 1.5,
    gap: seconds(rounds.gap),
    pulse: (a, post) => {
      const t = damaged(a, post.view, rounds.reach);
      if (!t) return;
      if (t.view.surface === 'ground') move(a, post, t.view);
      mend(a, post.owner, t, rounds.repair * post.power * bonus(buildOf(post.owner).stats ?? {}, 'repair'));
    },
  },
  [CompanionId.GlassMoth]: {
    ...daze,
    gap: seconds(daze.gap),
    pulse: (a, post) => {
      const fresh = nearby(a, post.view, daze.radius, (e) => grounded(e) && !post.met.has(e));
      for (const e of fresh.slice(0, daze.targets)) {
        post.met.set(e, a.tick + Math.round(seconds(daze.time) * (e.view.elite ? 0.5 : 1)));
        a.fx('mark', centerOf(e.view), 0.8, 18, { owner: post.owner.view.id });
      }
    },
    step: (a, post) => {
      for (const [e, until] of post.met) if (until > a.tick && living(e)) drift(a, post, e, daze.speed / HZ);
    },
  },
  [CompanionId.TideOtter]: {
    ...wave,
    gap: 1,
    settle: rideRoad,
    step: ride,
  },
  [CompanionId.EmberLynx]: {
    ...traps,
    radius: traps.ring + traps.trigger,
    gap: 3,
    settle: (_a, post) => {
      post.view.traps = 2 ** traps.count - 1;
    },
    pulse: (a, post) => {
      for (let i = 0; i < traps.count; i++) {
        if (!(post.view.traps! & (1 << i))) continue;
        const offset = trapAt(i);
        const p = { x: post.view.x + offset.x, y: post.view.y, z: post.view.z + offset.z };
        if (!nearby(a, p, traps.trigger, (e) => !e.view.flying).length) continue;
        post.view.traps! &= ~(1 << i);
        const attack = strikeFrom(post.owner, post.kind, p);
        a.fx('explosion', at(p, 0.3), areaRadius(attack, traps.radius), 16, {
          owner: post.owner.view.id,
          element: ElementId.Fire,
        });
        area(a, attack, p, traps.radius, traps.power * post.power);
      }
      if (!post.view.traps) post.view.end = a.tick;
    },
  },
  [CompanionId.FrostFinch]: {
    ...storm,
    gap: seconds(storm.gap),
    pulse: (a, post) => {
      // A first contact keeps the cold between pulses, so three of them freeze.
      area(a, attackAt(post, 3), post.view, storm.radius, storm.power * post.power);
    },
  },
  [CompanionId.RiftRay]: {
    ...rift,
    gap: 20,
    pulse: (a, post) => {
      for (const e of nearby(a, post.view, rift.radius, grounded)) attract(a, e, post.view, rift.pull);
    },
    leave: (a, post) => {
      const attack = attackAt(post, 1);
      a.fx(
        'explosion',
        at(post.view, 0.8),
        areaRadius(attack, rift.radius),
        20,
        { owner: post.owner.view.id, element: ElementId.Electricity },
        true,
      );
      area(a, attack, post.view, rift.radius, Math.min(rift.max, rift.base + post.tally) * post.power);
    },
  },
};
/** Turn a foe around and carry it back up its road without counting as a stagger on bosses. */
function drift(a: Arena, post: Post, e: EnemyState, metres: number) {
  const previous = controlWindow(e);
  e.stunned = Math.max(e.stunned, 2);
  creditControl(a, post.owner, e, previous);
  const { x, z } = e.view;
  retreat(a, e, metres, post.heading ?? toward(post.view, e.view));
  if (x !== e.view.x || z !== e.view.z) e.view.yaw = toward({ x, y: 0, z }, e.view);
}
/** Follow the cast bearing in the frontier. Otherwise snap to the nearest road towards the gate. */
function rideRoad(a: Arena, post: Post) {
  if (a.frontier && !a.scene.lanes.length) {
    post.heading = post.owner.view.yaw;
    return;
  }
  let best = Infinity;
  for (const [index, lane] of a.scene.lanes.entries())
    for (let i = 1; i < lane.length; i++) {
      const from = lane[i - 1],
        to = lane[i];
      const x = to.x - from.x,
        z = to.z - from.z;
      const length = x * x + z * z;
      const t = length
        ? Math.max(0, Math.min(1, ((post.view.x - from.x) * x + (post.view.z - from.z) * z) / length))
        : 0;
      const p = { x: from.x + x * t, y: post.view.y, z: from.z + z * t };
      const d = distance2(p, post.view);
      if (d >= best) continue;
      best = d;
      post.route = { lane: index, next: i - 1 };
      post.road = p;
    }
}
function advanceWave(a: Arena, post: Post) {
  if (post.heading != null) {
    if (!a.nav.push(post.view, post.heading, wave.speed / HZ)) post.view.end = a.tick;
    return true;
  }
  const { route, road } = post;
  if (!route || !road) return false;
  const lane = a.scene.lanes[route.lane];
  let left = wave.speed / HZ;
  while (left > 0 && route.next >= 0) {
    const to = lane[route.next];
    const gap = Math.hypot(to.x - road.x, to.z - road.z);
    const part = Math.min(1, left / Math.max(0.001, gap));
    road.x += (to.x - road.x) * part;
    road.z += (to.z - road.z) * part;
    road.y += (to.y - road.y) * part;
    left -= gap * part;
    if (part < 1) break;
    route.next--;
  }
  move(a, post, road);
  if (route.next < 0) post.view.end = a.tick;
  return true;
}
function ride(a: Arena, post: Post) {
  if (!advanceWave(a, post)) return;
  for (const e of nearby(a, post.view, wave.radius, (n) => !n.view.flying)) {
    const carried = post.met.get(e);
    if (carried === undefined) {
      post.met.set(e, 0);
      e.wet = Math.max(e.wet, seconds(5));
      hit(a, attackAt(post), e, wave.power * post.power);
    } else if (grounded(e) && carried < wave.carry * (e.view.elite ? 0.5 : 1)) {
      post.met.set(e, carried + (wave.speed * 0.9) / HZ);
      drift(a, post, e, (wave.speed * 0.9) / HZ);
    }
  }
}
/** Store party damage dealt inside an open rift. */
function petStores(a: Arena, attack: Attack, e: EnemyState, amount: number) {
  for (const post of a.posts)
    if (
      post.kind === CompanionId.RiftRay &&
      attack.source !== 'pet' &&
      within(post.view, e.view, post.view.radius)
    )
      post.tally += amount * rift.share;
}
Object.assign(petReactions, {
  hit: petOnHit,
  kill: petOnKill,
  damage: petStores,
  hurt: petOnHurt,
  guard: petGuards,
  fall: petCatches,
  recall: recallPet,
} satisfies typeof petReactions);
