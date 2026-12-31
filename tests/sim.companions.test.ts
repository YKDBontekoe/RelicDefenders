import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CompanionId as Pet, ModeId } from '../packages/content/ids';
import { FormId, formOf, formRules, petForms, pets } from '../packages/content';
import { point } from '../packages/content/layout';
import { cast } from '../packages/sim/abilities';
import { Arena, active, type EnemyState, type Member } from '../packages/sim/arena';
import { petOnDodge, tickPets } from '../packages/sim/companions';
import { ageEnemy, hit, originAttack, shoveBack } from '../packages/sim/damage';
import { runEnemies } from '../packages/sim/ai';
import { runDefenses, build } from '../packages/sim/defenses';
import { addPlayer, changeHero, clockMember, hurt, resetHeroes } from '../packages/sim/party';
import { initPhysics } from '../packages/sim/physics';
import { spawn } from '../packages/sim/spawn';
import { projectiles } from '../packages/sim/weapons';
import type { FormId as Form } from '../packages/content/forms';
import { basicHero, config } from './sim.fixture';

await initPhysics();

function hero(kind: number, form?: Form, id = 'hero-2') {
  const build = basicHero(2, id);
  build.pet = { id: kind, stage: 2, rare: false, accessory: 0, form };
  return build;
}
function scene(kind: number, form: Form, run: (a: Arena, m: Member) => void, mode: number = ModeId.Campaign) {
  const a = new Arena(config({ mode }), 20800);
  if (mode === ModeId.Frontier)
    a.frontier = { target: () => undefined, candidates: () => [...a.foes], allies: () => [...a.structures] };
  try {
    const m = addPlayer(a, 'owner', 'Owner', [hero(kind, form), hero(kind, undefined, 'reserve')]);
    a.world.phase = 'combat';
    Object.assign(m.view, point(0, -8));
    m.view.pitch = -0.085;
    run(a, m);
  } finally {
    a.dispose();
  }
}
function foe(a: Arena, x = 0, z = -3, hp = 20000, kind = 0) {
  const e = spawn(a, kind, 0, -1, false, point(x, z));
  e.view.hp = e.view.maxHp = hp;
  return e;
}
function run(a: Arena, seconds: number, ai = false, each?: () => void) {
  for (let i = 0; i < seconds * 30; i++) {
    a.world.tick++;
    for (const entry of a.delayed) if (entry.at <= a.tick) entry.run();
    a.delayed = a.delayed.filter((d) => d.at > a.tick);
    for (const m of a.members.values()) clockMember(a, m);
    runDefenses(a);
    tickPets(a);
    projectiles(a);
    if (ai) runEnemies(a);
    else for (const e of a.foes) if (e.view.hp > 0) ageEnemy(a, e);
    each?.();
    a.sweep();
  }
}
function shoot(a: Arena, m: Member, e: EnemyState, power = 20, weak = false) {
  return hit(a, originAttack(m, 'weapon', { id: 0 }, 0, m.view), e, power, 0, weak);
}
function tower(a: Arena, m: Member, x = 0, z = -5) {
  m.view.mana = 9999;
  const site = { x, y: 0, z, yaw: 0, surface: 'ground' as const };
  assert.equal(build(a, m, { type: 'place', requestId: 'p' + x + z, slot: 0, ...site }), null);
  return a.structures.at(-1)!;
}
const damaged = (e: EnemyState) => e.view.maxHp - e.view.hp;

void test('every species has two named forms and only the ranger replaces its command', () => {
  const names = pets.flatMap((_, id) => petForms[id].map((form) => form.name));
  assert.equal(new Set(names).size, pets.length * 2);
  for (const id of pets.keys()) {
    assert.equal(petForms[id][FormId.Partner].command, undefined);
    assert.ok(petForms[id][FormId.Ranger].command!.cooldown > 0);
    for (const form of petForms[id]) assert.ok(form.text.length < 100, form.name);
  }
  assert.equal(formOf(0), undefined);
});

void test('a form needs a mature companion and a known choice', () => {
  const a = new Arena(config(), 20800);
  try {
    const young = hero(0, FormId.Partner);
    young.pet!.stage = 1;
    assert.throws(() => addPlayer(a, 'young', 'Young', [young]), /Invalid loadout/);
    assert.throws(() => addPlayer(a, 'odd', 'Odd', [hero(0, 2 as Form)]), /Invalid loadout/);
  } finally {
    a.dispose();
  }
});

const partners: Record<number, (a: Arena, m: Member) => void> = {
  [Pet.BabyDragon]: (a, m) => {
    const e = foe(a),
      beside = foe(a, 1, -4);
    shoot(a, m, e);
    assert.ok(damaged(beside) > 40);
    const before = damaged(beside);
    shoot(a, m, e);
    assert.equal(damaged(beside), before, 'the breath rests between uses');
  },
  [Pet.MechanicalOwl]: (a, m) => {
    const e = foe(a, 0, -3, 60),
      near = foe(a, 2, -3),
      far = foe(a, 0, 14);
    shoot(a, m, e, 10);
    assert.ok(e.marked > 0);
    shoot(a, m, e, 500);
    assert.ok(near.marked > 0);
    assert.equal(far.marked, 0);
  },
  [Pet.SpiritFox]: (a, m) => {
    foe(a);
    const h = active(m);
    for (const slot of [0, 1, 2]) {
      h.resource = 100;
      assert.equal(cast(a, m, slot), null);
      if (slot < 2) assert.ok(h.cooldowns[slot] > 30 && h.resource < 100);
      else assert.ok(h.cooldowns[slot] <= 15 && h.resource === 100);
    }
  },
  [Pet.StoneGolem]: (a, m) => {
    const e = foe(a, 0, -7),
      h = active(m);
    hurt(a, m, h.maxHp * 0.9, e.view);
    assert.equal(h.hp, h.maxHp);
    assert.ok(e.stunned > 0);
    m.invuln = 0;
    hurt(a, m, h.maxHp * 0.9, e.view);
    assert.ok(h.hp < h.maxHp * 0.3);
  },
  [Pet.Phoenix]: (a, m) => {
    const e = foe(a, 0, -7),
      h = active(m);
    hurt(a, m, 9999, e.view);
    assert.equal(m.view.state, 'alive');
    assert.ok(h.cooldowns[5] > 60 * 30);
    assert.ok(damaged(e) > 0 && e.burn > 0);
    m.invuln = 0;
    hurt(a, m, 9999, e.view);
    assert.equal(m.view.state, 'down');
  },
  [Pet.Slime]: (a, m) => {
    const e = foe(a);
    const throwAt = () => {
      a.addShot({
        view: {
          id: a.uid(),
          kind: 'orb',
          x: 0,
          y: 1,
          z: -5,
          vx: 0,
          vy: 0,
          vz: -30,
          element: 1,
          hostile: true,
        },
        damage: 40,
        radius: 1,
        age: 0,
        duration: 60,
        bounces: 0,
        remote: false,
      });
    };
    throwAt();
    run(a, 0.3);
    assert.equal(active(m).hp, active(m).maxHp);
    assert.ok(damaged(e) > 80);
    throwAt();
    run(a, 0.3);
    assert.ok(active(m).hp < active(m).maxHp, 'the second shot lands while the slime is full');
  },
  [Pet.ThunderWolf]: (a, m) => {
    const e = foe(a);
    shoot(a, m, e, 1, true);
    assert.ok(damaged(e) > 60 && e.stunned > 0);
  },
  [Pet.Mimic]: (a, m) => {
    const weak = foe(a, 0, -6, 1000),
      strong = foe(a, 1, -6, 1000),
      boss = spawn(a, -1, 0, 0, false, point(-2, -6));
    weak.view.hp = 200;
    boss.view.hp = 100;
    const { mana } = m.view;
    run(a, 0.1);
    assert.ok(!a.foes.includes(weak));
    assert.equal(damaged(strong), 0);
    assert.equal(boss.view.hp, 100);
    assert.ok(m.view.mana >= mana + formRules.eat.mana);
  },
  [Pet.MossStag]: (a, m) => {
    active(m).hp -= 100;
    const { hp } = active(m);
    petOnDodge(a, m);
    run(a, 5);
    assert.ok(active(m).hp > hp + 90);
  },
  [Pet.ClockworkBeetle]: (a, m) => {
    const t = tower(a, m);
    t.view.hp -= 100;
    const { hp } = t.view;
    run(a, 2.1);
    assert.ok(t.view.hp > hp && t.boost > 0);
  },
  [Pet.GlassMoth]: (a, m) => {
    const e = foe(a),
      other = foe(a, 3, -3);
    shoot(a, m, e, 100);
    assert.equal(damaged(other), 0);
    e.marked = 60;
    shoot(a, m, e, 100);
    assert.ok(damaged(other) > 0);
  },
  [Pet.TideOtter]: (a, m) => {
    const e = foe(a, 0, -6);
    hurt(a, m, 5, e.view);
    assert.ok(e.stunned > 30 && e.wet > 0);
  },
  [Pet.EmberLynx]: (a, m) => {
    const e = foe(a, 0, -5);
    petOnDodge(a, m);
    assert.ok(damaged(e) > 90);
  },
  [Pet.FrostFinch]: (a, m) => {
    const e = foe(a);
    shoot(a, m, e);
    assert.ok(e.view.frozen && e.stunned > 0);
  },
  [Pet.RiftRay]: (a, m) => {
    const e = foe(a),
      other = foe(a, 4, -3);
    shoot(a, m, e);
    assert.ok(other.view.x < 2);
  },
};
void test('each partner answers what its hero does and then rests', () => {
  const failures: unknown[] = [];
  for (const [id, spec] of pets.entries())
    scene(id, FormId.Partner, (a, m) => {
      try {
        partners[id](a, m);
      } catch (error) {
        failures.push([spec.name, error]);
      }
    });
  assert.deepEqual(failures, []);
});

/** Send the companion to the middle of a small group. */
function send(a: Arena, m: Member) {
  assert.equal(cast(a, m, 5), null);
  assert.ok(m.view.petPost);
  return m.view.petPost;
}

void test('frontier companions wait while mounted or disconnected and return on foot', () => {
  scene(
    Pet.Mimic,
    FormId.Partner,
    (a, m) => {
      const weak = foe(a, 0, -6, 1000);
      weak.view.hp = 200;
      m.view.riding = 0;
      tickPets(a);
      assert.equal(weak.view.hp, 200);
      delete m.view.riding;
      m.view.connected = false;
      tickPets(a);
      assert.equal(weak.view.hp, 200);
      m.view.connected = true;
      tickPets(a);
      assert.ok(weak.view.hp <= 0);
    },
    ModeId.Frontier,
  );
  scene(
    Pet.RiftRay,
    FormId.Ranger,
    (a, m) => {
      send(a, m);
      m.view.riding = 1;
      tickPets(a);
      assert.equal(a.posts.length, 0);
      assert.equal(m.view.petPost, undefined);
    },
    ModeId.Frontier,
  );
});

void test('Tidecaller carries foes along the cast direction in a field without lanes', () => {
  scene(
    Pet.TideOtter,
    FormId.Ranger,
    (a, m) => {
      const e = foe(a);
      m.view.yaw = 0;
      const post = send(a, m);
      const start = point(post.x, post.z, post.y);
      Object.assign(e.view, start);
      m.view.yaw = Math.PI;
      run(a, 1.2);
      assert.ok(damaged(e) > 60 && e.wet > 0);
      assert.ok(e.view.z - start.z > 3 && post.z - start.z > 4);
      assert.equal(post.x, start.x);
      e.view.yaw = 0;
      const before = e.view.z;
      assert.ok(shoveBack(a, e, 2));
      assert.ok(e.view.z < before - 1.9);
      assert.equal(shoveBack(a, e, 2), false);
    },
    ModeId.Frontier,
  );
});

const rangers: Record<number, (a: Arena, m: Member) => void> = {
  [Pet.BabyDragon]: (a, m) => {
    const e = foe(a);
    send(a, m);
    run(a, 3);
    assert.ok(damaged(e) > 100 && e.burn > 0);
  },
  [Pet.MechanicalOwl]: (a, m) => {
    const e = foe(a);
    const t = tower(a, m);
    send(a, m);
    e.view.hidden = true;
    run(a, 1);
    assert.ok(!e.view.hidden && e.marked > 0 && t.boost > 0);
  },
  [Pet.SpiritFox]: (a, m) => {
    const e = foe(a);
    send(a, m);
    run(a, 1);
    const { double } = a.posts[0];
    assert.ok(e.taunt > 0 && e.lure === double);
    changeHero(a, m, 1);
    assert.equal(double!.view.hp, 0, 'foes lose interest once the fox leaves');
  },
  [Pet.StoneGolem]: (a, m) => {
    const e = foe(a);
    send(a, m);
    let held = 0;
    run(a, 9, false, () => {
      if (e.rooted) held++;
    });
    assert.ok(held > 100 && held < 150, 'one foe is held for about four seconds, held ' + held);
  },
  [Pet.Phoenix]: (a, m) => {
    const e = foe(a);
    active(m).hp -= 90;
    send(a, m);
    run(a, 1);
    const { hp } = active(m);
    assert.ok(damaged(e) > 0);
    shoot(a, m, e, 1e6);
    assert.ok(active(m).hp > hp + 30);
  },
  [Pet.Slime]: (a, m) => {
    const e = foe(a),
      other = foe(a, 1, -3);
    const post = send(a, m);
    run(a, 1);
    assert.ok(other.slow > 0);
    const { radius } = post;
    shoot(a, m, e, 1e6);
    assert.ok(post.radius > radius);
  },
  [Pet.ThunderWolf]: (a, m) => {
    const pack = [foe(a), foe(a, 4, -3), foe(a, 8, -3)];
    send(a, m);
    run(a, 4);
    for (const e of pack) assert.ok(damaged(e) > 50);
  },
  [Pet.Mimic]: (a, m) => {
    const e = foe(a, 0.5, -3);
    send(a, m);
    run(a, 2);
    assert.ok(e.taunt > 0 && !damaged(e));
    run(a, 6);
    assert.ok(damaged(e) > 200);
  },
  [Pet.MossStag]: (a, m) => {
    foe(a, 0, -6);
    const t = tower(a, m);
    t.view.hp -= 200;
    active(m).hp -= 100;
    const before = [t.view.hp, active(m).hp];
    send(a, m);
    run(a, 4);
    assert.ok(t.view.hp > before[0] + 60 && active(m).hp > before[1] + 60);
  },
  [Pet.ClockworkBeetle]: (a, m) => {
    const near = tower(a, m, 3, -5),
      far = tower(a, m, -4, -5);
    near.view.hp -= 60;
    far.view.hp -= 150;
    const post = send(a, m);
    run(a, 1);
    assert.ok(Math.abs(post.x + 4) < 0.1, 'the worst damage comes first');
    run(a, 5);
    assert.equal(near.view.hp, near.view.maxHp);
    assert.equal(far.view.hp, far.view.maxHp);
  },
  [Pet.GlassMoth]: (a, m) => {
    const lane = a.scene.lanes[0];
    const e = foe(a, lane[4].x, lane[4].z);
    e.waypoint = 5;
    a.posts.length = 0;
    Object.assign(m.view, { x: e.view.x, z: e.view.z - 6, y: e.view.y });
    m.view.yaw = 0;
    send(a, m);
    const start = { ...e.view };
    run(a, 3);
    const moved = Math.hypot(e.view.x - start.x, e.view.z - start.z);
    assert.ok(moved > 2 && moved < 6, 'walked ' + moved);
  },
  [Pet.TideOtter]: (a, m) => {
    const lane = a.scene.lanes[0];
    const e = foe(a, lane[4].x, lane[4].z);
    e.waypoint = 5;
    Object.assign(m.view, { x: e.view.x, z: e.view.z - 6, y: e.view.y });
    m.view.yaw = 0;
    const post = send(a, m);
    const start = { ...post };
    run(a, 3);
    assert.ok(damaged(e) > 60 && e.wet > 0);
    assert.ok(Math.hypot(e.view.x - start.x, e.view.z - start.z) > 3);
    assert.ok(Math.hypot(post.x - start.x, post.z - start.z) > 8);
  },
  [Pet.EmberLynx]: (a, m) => {
    const e = foe(a);
    const post = send(a, m);
    run(a, 1);
    assert.equal(post.traps, 31);
    e.view.x = post.x;
    e.view.z = post.z + formRules.traps.ring;
    run(a, 0.2);
    assert.equal(post.traps, 30);
    assert.ok(damaged(e) > 80);
  },
  [Pet.FrostFinch]: (a, m) => {
    const e = foe(a);
    send(a, m);
    let frozen = false;
    run(a, 4, false, () => (frozen ||= e.view.frozen));
    assert.ok(frozen);
  },
  [Pet.RiftRay]: (a, m) => {
    const e = foe(a),
      other = foe(a, 1, -3);
    send(a, m);
    run(a, 1);
    shoot(a, m, e, 2000);
    assert.equal(damaged(other), 0);
    run(a, 8);
    assert.ok(damaged(other) > 200);
  },
};
void test('each ranger leaves for the aimed spot, works there and comes back', () => {
  const failures: unknown[] = [];
  for (const [id, spec] of pets.entries())
    scene(id, FormId.Ranger, (a, m) => {
      try {
        rangers[id](a, m);
        run(a, 25);
        assert.equal(m.view.petPost, undefined);
        assert.equal(a.posts.length, 0);
      } catch (error) {
        failures.push([spec.name, error]);
      }
    });
  assert.deepEqual(failures, []);
});

void test('a hero switch, a new wave and a fallen owner call a ranger back', () => {
  for (const recall of [
    (a: Arena, m: Member) => void changeHero(a, m, 1),
    resetHeroes,
    (a: Arena, m: Member) => {
      m.view.state = 'dead';
      run(a, 0.1);
    },
  ])
    scene(Pet.RiftRay, FormId.Ranger, (a, m) => {
      const e = foe(a);
      send(a, m);
      recall(a, m);
      assert.equal(m.view.petPost, undefined);
      assert.equal(a.posts.length, 0);
      assert.equal(damaged(e), 0);
    });
});

void test('forms stay idle in Survival and between waves', () => {
  scene(Pet.EmberLynx, FormId.Partner, (a, m) => {
    a.world.phase = 'prep';
    const e = foe(a, 0, -6);
    petOnDodge(a, m);
    assert.equal(damaged(e), 0);
  });
  const survival = new Arena(config({ mode: 1 }), 20800);
  try {
    const m = addPlayer(survival, 'owner', 'Owner', [hero(Pet.FrostFinch, FormId.Partner)]);
    survival.world.phase = 'combat';
    const e = foe(survival);
    shoot(survival, m, e);
    assert.equal(e.view.frozen, false);
  } finally {
    survival.dispose();
  }
});
