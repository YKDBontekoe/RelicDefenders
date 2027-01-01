import { PublicBattle } from './publicBattle';
import { repairBalance } from '../../content/frontier/economy';
import { siegeRules } from '../../content/frontier/siege';
import type { Holding, SiegeRecord } from '../../content/frontier/estate';
import { cores } from '../../content/frontier/rules';
import { field } from '../../content/frontier/land';
import { requireRule } from '../../content/rule';
import { type Arena, type Member, active, at, refreshPrivate, within } from '../arena';
import { addPlayer, reconnect } from '../party';
import { recallPet } from '../companions';
import { bodyAt, distance2 } from '../move';
import type { RewardInputs } from '../streams';
import type {
  FrontierIntent,
  FrontierSave,
  Snapshot,
  PrivateState,
  HeroBuild,
  FrontierPocket,
} from '../types';
import { carryInput } from './checkpoint';
import { Siege } from './siege';
import { reinforce, finishSiege } from './stakes';
import type { Settlements } from './settlements';

interface Traveler {
  member: Member;
  party: string;
  arena: Arena;
  blocked: Set<string>;
  combatUntil: number;
  deck: HeroBuild[];
  recent?: FrontierPocket['recent'];
}
function detach(field: Arena, member: Member) {
  recallPet(field, member);
  const id = member.view.id;
  field.members.delete(id);
  field.world.players = field.world.players.filter((p) => p.id !== id);
  delete field.world.reports[id];
}

// An offline defender can return with a reordered or edited deck. Keep the
// selected hero and weapon slots by ID while using the current field builds.
function restoreLoadout(field: Member, defender: Member) {
  const prior = defender.view.deck;
  const hero = active(defender).id;
  field.view.active = Math.max(
    0,
    field.view.deck.findIndex((q) => q.id === hero),
  );
  for (const q of field.view.deck) {
    const source = prior.find((p) => p.id === q.id);
    if (source) {
      q.weapon = source.weapon;
      q.level = Math.max(q.level, source.level);
      if (q.pet >= 0 && q.pet === source.pet) q.cooldowns[5] = source.cooldowns[5];
    }
  }
  refreshPrivate(field);
}

/** A traveler belongs to exactly one damage and input domain. Public views can see other domains. */
export class Sieges {
  readonly owners = new Map<string, Siege>();
  readonly byMember = new Map<string, Siege>();
  private readonly broadcasts = new WeakMap<Siege, PublicBattle>();
  private byRun = new Map<string, Siege>();
  constructor(
    private field: Arena,
    private towns: Settlements,
    private players: Map<string, Traveler>,
    private rewards: RewardInputs,
  ) {}
  load(save: FrontierSave) {
    const b = save.battle,
      prior = this.owners.get(save.owner);
    if (!b) {
      if (prior) this.release(prior, save.estate.history.records[0]);
      return;
    }
    const seated = (id: string) => this.players.get(id)?.member;
    const siege = prior ?? new Siege(this.field, save, this.towns, seated, this.rewards);
    if (prior) {
      siege.rebase(save, seated);
      this.broadcasts.delete(prior);
    }
    this.owners.set(b.owner, siege);
    this.byRun.set(b.id, siege);
    for (const [id, m] of siege.a.members) {
      this.byMember.set(id, siege);
      const player = this.players.get(id);
      if (!player || player.arena === siege.a) continue;
      detach(this.field, player.member);
      player.arena = siege.a;
      player.member = m;
      delete player.recent;
    }
  }
  restore(player: Traveler) {
    const id = player.member.view.id;
    const siege = this.byMember.get(id);
    if (!siege) return;
    detach(this.field, player.member);
    player.arena = siege.a;
    player.member = siege.a.members.get(id)!;
    reconnect(player.member, true);
  }
  leave(player: Traveler) {
    if (player.arena === this.field) detach(this.field, player.member);
    else {
      recallPet(player.arena, player.member);
      reconnect(player.member, false);
    }
  }
  unlock(id: string, plans: FrontierSave['estate']['rewards'], estates: Map<string, FrontierSave>) {
    const save = estates.get(id);
    if (save && plans.length) {
      save.estate.rewards = [...new Set([...save.estate.rewards, ...plans])];
      this.towns.touch(id);
    }
  }
  private release(siege: Siege, record: SiegeRecord) {
    for (const [id, m] of siege.a.members) {
      recallPet(siege.a, m);
      this.byMember.delete(id);
      const player = this.players.get(id);
      if (!player) continue;
      const q = addPlayer(this.field, id, m.view.name, player.deck);
      const p = m.view,
        saved = siege.seat.get(id)!;
      const byRubble = record.lost && within(p, siege.c, 3.8);
      const location =
        p.state === 'alive' && !byRubble
          ? at(p)
          : { ...at(siege.c), z: siege.c.z - (record.lost ? 5.5 : 2.3) };
      Object.assign(q.view, bodyAt(location), {
        yaw: p.yaw,
        pitch: p.pitch,
      });
      restoreLoadout(q, m);
      carryInput(q, m);
      player.member = q;
      player.arena = this.field;
      player.combatUntil = 0;
      const gold = record.lost ? 0 : saved.spoils.gold;
      player.recent = {
        ...record,
        gold,
        ...(!record.lost && saved.spoils.waves ? { received: structuredClone(saved.spoils) } : {}),
        ...(id === siege.b.owner ? {} : { repairs: 0, rebuilt: 0, destroyedValue: undefined }),
        teammates: siege.b.defenders.filter((d) => d.hero.id !== id).map((d) => d.hero.name),
      };
    }
    this.owners.delete(siege.b.owner);
    this.byRun.delete(siege.b.id);
    siege.a.dispose();
  }
  target(id: string, action: FrontierIntent) {
    if (action.type !== 'reinforce') return id;
    const live = this.byRun.get(action.siege);
    requireRule(live, 'That siege has ended.');
    return live.b.owner;
  }
  join(player: Traveler, save: FrontierSave, run: string, known: FrontierSave['estate']['rewards']) {
    const q = player.member.view,
      c = save.estate.castle;
    const owner = this.players.get(save.owner);
    requireRule(
      !this.byMember.has(q.id) && !player.blocked.has(save.owner) && !owner?.blocked.has(q.id),
      'This siege is unavailable.',
    );
    requireRule(
      c && within(q, c, cores[c.level - 1].radius + siegeRules.joinRange),
      'Move closer to the castle.',
    );
    return reinforce(save, player.member, run, known);
  }
  secure(party: string, id: string, revision: number, wave: number, now: number) {
    const player = this.players.get(id),
      siege = this.owners.get(id);
    requireRule(
      player?.party === party && player.member.view.connected && siege,
      'Only the owner can cash out.',
    );
    const save = siege.capture();
    requireRule(save.estate.revision === revision && siege.b.wave === wave, 'The siege has changed.');
    return finishSiege(this.field.config.seed, save, now, false);
  }
  privateState(id: string, state: PrivateState, prior?: PrivateState) {
    const siege = this.byMember.get(id),
      p = state.frontier!;
    if (siege) {
      p.active = siege.b.id;
      const rewards = siege.seat.get(id)!.spoils;
      const last = prior?.frontier;
      p.spoils =
        last?.active === p.active && last?.spoils?.waves === rewards.waves
          ? last.spoils
          : structuredClone(rewards);
      const { b, c } = siege;
      if (!b.combat && id === b.owner) {
        const discounted = repairBalance(c, b.missing);
        p.expenses = { repairs: b.repairs, replacements: b.rebuilt, discounted };
      }
    }
    const recent = this.players.get(id)?.recent;
    if (recent) p.recent = recent;
  }
  observe(player: Traveler, holdings: Holding[], frame: Snapshot, previous?: Snapshot) {
    const p = player.member.view;
    const near = (q: { x: number; z: number }) => distance2(p, q) < field.view ** 2;
    for (const c of holdings) {
      const siege = this.owners.get(c.owner);
      if (!siege || (!within(c, p, cores[c.level - 1].radius + field.view) && player.arena !== siege.a))
        continue;
      const a = siege.a,
        w = a.world;
      let projection = this.broadcasts.get(siege);
      if (!projection) {
        projection = new PublicBattle();
        this.broadcasts.set(siege, projection);
      }
      projection.sample(a);
      const objective = frame.objectives.find((q) => q.x === c.x && q.z === c.z);
      if (objective) objective.hit = w.objectives[0].hit;
      const info = siege.view();
      const participants = info.participants.filter(
        (q) => !player.blocked.has(q.id) && !this.players.get(q.id)?.blocked.has(p.id),
      );
      frame.frontier!.assaults.push(
        participants.length === info.participants.length ? info : { ...info, participants },
      );
      frame.towers = frame.towers.filter((t) => t.owner !== c.owner);
      for (const t of projection.towers) if (near(t)) frame.towers.push(t);
      const old =
        previous && Math.floor(previous.tick / field.farUpdate) === Math.floor(frame.tick / field.farUpdate)
          ? new Map(previous.enemies.map((q) => [q.id, q]))
          : undefined;
      for (const q of projection.enemies)
        if (near(q)) frame.enemies.push((!within(p, q, field.active) && old?.get(q.id)) || q);
      for (const q of projection.effects) if (near(q)) frame.effects.push(q);
      for (const q of projection.shots) if (near(q)) frame.projectiles.push(q);
      a.statusCues(frame, near);
      if (player.arena === a) {
        Object.assign(frame, {
          wave: w.wave,
          phase: w.phase,
          remaining: siege.b.remaining,
          toSpawn: w.toSpawn,
          notice: w.notice,
          // The shared field keeps fighting during a boss's arrival. Retain the
          // portal and counter cue without stealing anyone's camera or controls.
          bossIntro: 0,
        });
        frame.signals.push(
          ...structuredClone(w.signals.filter((q) => this.players.get(q.owner)?.party === player.party)),
        );
      }
    }
  }
  dispose() {
    for (const siege of this.owners.values()) siege.a.dispose();
  }
}
