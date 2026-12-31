import {
  siegeRules as r,
  siegeBearing,
  scout,
  waveGold,
  siegeMultiplier,
} from '../../content/frontier/siege';
import { anchor } from '../../content/frontier/placement';
import { cores } from '../../content/frontier/rules';
import { Arena, within, type Attack, type Member, type EnemyState } from '../arena';
import { readInput } from '../input';
import { HZ, bodyAt } from '../move';
import { revive } from '../party';
import { runDefenses } from '../defenses';
import { runEnemies } from '../ai';
import { tickZones } from '../encounters';
import { projectiles } from '../weapons';
import { tickPets, recallPet } from '../companions';
import { rollUnique } from '../cores';
import type { RewardInputs } from '../streams';
import type { AssaultView, FrontierSave, DefenderSave } from '../types';
import { advance, cleared } from './stakes';
import { Battlements } from './battlements';
import { dispatch, scaleInvader } from './horde';
import { checkpoint, resume, bindDefender } from './checkpoint';
import { maintenance } from './emergency';
import type { Settlements } from './settlements';

function act(m: Member, d: DefenderSave) {
  const input = m.frame;
  if (!m.view.connected || m.view.state !== 'alive') return;
  if (
    input.fire ||
    input.alt ||
    input.technique ||
    input.interact ||
    input.dodge ||
    Math.hypot(input.x, input.z) > 0.18
  )
    d.active++;
}
function fallen(d: DefenderSave, home: () => ReturnType<typeof bodyAt>) {
  const p = d.hero;
  p.state = 'dead';
  d.lives = Math.max(0, d.lives - 1);
  p.timer = d.lives > 0 ? r.respawn * HZ : -1;
  // Center the eliminated player's view on the keep. Even the far wall of a
  // fully upgraded castle stays in sight without widening a client's interest.
  if (!d.lives) Object.assign(p, home());
}

/** One isolated encounter for each occupied castle. Party membership and observation alone
 * never place an actor in this arena, its damage loops or its pending rewards. */
export class Siege {
  readonly a: Arena;
  readonly walls: Battlements;
  readonly cursor: () => [number, number];
  readonly seat = new Map<string, DefenderSave>();
  pending = false;
  dirty = true;
  instalment = false;
  private savedView?: AssaultView;
  private cachedTick = -1;
  constructor(
    field: Arena,
    private save: FrontierSave,
    towns: Settlements,
    seated: (id: string) => Member | undefined,
    rewards: RewardInputs,
  ) {
    const b = this.b;
    const a = (this.a = new Arena(
      { ...field.config, runId: b.id, difficulty: b.rank },
      undefined,
      undefined,
      rewards,
    ));
    a.nextId = field.nextId;
    a.world.tick = field.tick;
    this.bind(seated);
    this.cursor = resume(a, b);
    this.walls = new Battlements(a, towns, save);
    const risks = b.risks;
    a.frontier = {
      target: (e, hero) => this.walls.breach.target(e, hero),
      candidates: (p, reach) => this.walls.breach.foes.nearby(p, reach),
      allies: (p, reach) => this.walls.breach.allies(p, reach),
      injury: (inside, damage, origin, radius) => this.walls.injury(inside, damage, origin, radius),
      spawned: (e) => {
        this.b.lastSerial = e.serial;
        scaleInvader(e, this.b);
      },
      killed: (e, attack) => this.rewardKill(e, attack),
      fallen: (m) => {
        recallPet(a, m);
        fallen(this.seat.get(m.view.id)!, () => this.home());
      },
      damage: risks.includes('specialists') ? r.structures : 1,
      cooldown: risks.includes('exhaustion') ? r.fatigue : 1,
      healing: risks.includes('recovery') ? r.healing : 1,
      repair: !risks.includes('noRepairs'),
    };
  }
  get b() {
    return this.save.battle!;
  }
  get c() {
    return this.save.estate.castle!;
  }
  get lost() {
    return this.c.hp <= 0;
  }
  private bind(seated: (id: string) => Member | undefined) {
    const b = this.b,
      a = this.a;
    a.world.wave = b.wave;
    a.world.phase = b.combat ? 'combat' : 'prep';
    a.world.toSpawn = b.count - b.spawned;
    for (const d of b.defenders) {
      bindDefender(a, d, seated(d.hero.id));
      this.seat.set(d.hero.id, d);
    }
  }
  rebase(save: FrontierSave, seated: (id: string) => Member | undefined) {
    this.save = save;
    this.bind(seated);
    this.walls.install(save);
    this.cachedTick = -1;
  }
  capture() {
    return checkpoint(this.a, this.save, this.cursor());
  }
  private rewardKill(enemy: EnemyState, attack: Attack) {
    const v = enemy.view;
    this.b.kills++;
    if (v.boss >= 0) {
      this.b.bosses++;
      if (enemy.bonusSpawn) return;
      // Roll once against the fallen boss. Eligibility is decided on the closing kill.
      // Keep finds private and at risk until their owner cashes out.
      for (const d of this.b.defenders) {
        const core = rollUnique(this.a, this.a.members.get(d.hero.id)!, enemy);
        if (core) (d.pendingCores ??= []).push(core);
      }
      delete this.a.world.relic;
    } else {
      const kills = attack.owner.earn.kills;
      kills[v.kind] = (kills[v.kind] ?? 0) + 1;
    }
  }
  private home() {
    return bodyAt(this.a.nav.nearest(anchor(this.a.config.seed, { x: this.c.x, z: this.c.z - 2 })));
  }
  private player(d: DefenderSave) {
    const a = this.a,
      p = d.hero,
      m = a.members.get(p.id)!;
    if (p.connected) readInput(a, m);
    if (p.state === 'dead' && p.timer > 0 && --p.timer === 0) {
      Object.assign(p, this.home());
      revive(a, m, undefined, true);
    }
    if (!within(p, this.c, cores[this.c.level - 1].radius + r.threatRadius)) {
      Object.assign(p, this.home());
      m.queue.length = 0;
      delete m.late;
      a.announce('Stay near the castle during a siege.');
    }
    if (this.b.combat) act(m, d);
  }
  private prepare() {
    const b = this.b;
    const owner = b.defenders[0];
    if (!owner.hero.connected && b.grace > 0) {
      b.grace--;
      return;
    }
    if (--b.remaining > 0) return;
    advance(b, b.wave);
    this.a.world.wave = b.wave;
    this.a.world.phase = 'combat';
    this.dirty = true;
  }
  private combat(now: number) {
    const { a, b, walls } = this;
    dispatch(a, b, this.c);
    walls.breach.index();
    tickZones(a);
    runDefenses(a);
    tickPets(a);
    projectiles(a);
    runEnemies(a);
    const owner = a.members.get(b.owner)!;
    this.instalment = maintenance(b, this.c, owner);
    const parts = this.c.parts.length;
    walls.commit(now);
    if (this.c.parts.length !== parts) this.dirty = true;
    a.sweep();
    if (this.lost) return;
    if (b.spawned >= b.count && !a.foes.length) {
      cleared(a, b);
      this.dirty = true;
    }
  }
  step(tick: number, now: number) {
    if (this.pending || this.lost) return;
    const a = this.a;
    a.world.tick = tick;
    if (a.lastNotice <= tick) a.world.notice = '';
    if (a.world.objectives[0].hit > 0) a.world.objectives[0].hit--;
    this.walls.install(this.save);
    for (const event of a.delayed) if (event.at <= tick) event.run();
    if (a.delayed.length) a.delayed = a.delayed.filter((d) => d.at > tick);
    for (const d of this.b.defenders) this.player(d);
    if (this.b.combat) this.combat(now);
    else {
      this.prepare();
      a.sweep();
    }
  }
  private stragglers() {
    const b = this.b;
    if (!b.combat || b.spawned < b.count || this.a.foes.length > r.flankSignals) return;
    const visible = this.a.foes.filter((q) => q.view.hp > 0 && !q.view.hidden);
    return visible.map(({ view: p }) => ({
      id: p.id,
      bearing: siegeBearing(p.x - this.c.x, p.z - this.c.z),
    }));
  }
  view(): AssaultView {
    const b = this.b;
    if (this.cachedTick === this.a.tick && this.savedView) return this.savedView;
    const participants = b.defenders.map((d) => ({
      id: d.hero.id,
      name: d.hero.name,
      lives: d.lives,
      online: d.hero.connected,
    }));
    const size = 1 + participants.filter((q) => q.id !== b.owner && q.online && q.lives > 0).length;
    const multiplier = siegeMultiplier(b.rank, b.risks);
    const scouting = b.combat ? b.scouting : scout(b.seed, b.wave + 1, b.rank, b.risks, size);
    const channel = b.healing ? { part: b.healing.part, elapsed: b.healing.elapsed } : undefined;
    const chief = this.a.foes.find((q) => q.view.boss >= 0 && q.view.hp > 0 && !q.view.hidden)?.view;
    const lastFoes = this.stragglers();
    this.cachedTick = this.a.tick;
    this.savedView = {
      ...(lastFoes?.length ? { lastFoes } : {}),
      ...(chief ? { leader: { id: chief.id, boss: chief.boss, hp: chief.hp, maxHp: chief.maxHp } } : {}),
      id: b.id,
      owner: b.owner,
      wave: b.wave,
      difficulty: b.rank,
      risks: b.risks,
      combat: b.combat,
      remaining: b.remaining,
      grace: b.grace,
      enemies: this.a.foes.length + (b.count - b.spawned),
      revision: this.save.estate.revision,
      participants,
      multiplier,
      scouting,
      channel,
      destroyed: Object.values(b.deaths).reduce((sum, n) => sum + n, 0),
      nextGold: waveGold(b.wave + 1, multiplier),
      ...(this.lost ? { saving: true } : {}),
    };
    return this.savedView;
  }
}
