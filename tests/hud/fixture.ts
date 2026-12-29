import { FacilityId } from '../../packages/content/facilities';
import { RegionId, ModeId } from '../../packages/content/ids';
import { previewLoot, sealQuote, toLoadout, unseal } from '../../packages/progression';
import { Mission } from '../../packages/sim';
import { basicHero, config } from '../sim.fixture';
import { drop, fixture } from '../progress.fixture';
import { target } from '../client.fixture';

const seats = ['Finn', 'Rose', 'Sky', 'Lyn', 'Corvus', 'Oak', 'Robin'];
/** Snapshot fixtures use real raid and HQ seats, decks and gear rolls. Frame
 * counts, enemies and drops are pinned here for repeatable display checks. */
export function raidHud() {
  const { p: owner } = fixture();
  const match = new Mission(config({ mode: ModeId.Raid }));
  try {
    match.join(owner.id, owner.name, toLoadout(owner));
    for (const [i, name] of seats.entries()) match.join('peer-' + i, name, [basicHero(i % 6)]);
    const state = structuredClone(match.snapshot());
    const info = structuredClone(match.privateState(owner.id));
    const hero = state.players[0];
    const tiers = new Set<number>();
    for (let n = 1; n < 10000 && tiers.size < 6; n++) {
      const loot = drop(owner, {
        seed: n * 7027,
        id: 'gear-' + n,
        bonus: 180,
        roll: { level: 32, target: -1, pity: 0 },
      });
      const gear = previewLoot(owner, loot, state.config.difficulty);
      if (tiers.has(gear.tier)) continue;
      tiers.add(gear.tier);
      info.drops.push({ x: hero.x, y: hero.y, z: hero.z + 2.7, loot });
    }
    info.drops.sort((a, b) => previewLoot(owner, b.loot, 0).tier - previewLoot(owner, a.loot, 0).tier);
    info.drops.forEach((v, i) => {
      v.x += (i % 2 === 0 ? 1 : -1) * Math.ceil(i * 0.5) * 1.24;
    });
    info.pickupIds = info.drops.slice(0, 3).map((d) => d.loot.id);
    info.prompt = 'Collect loot';
    info.promptKind = 'loot';
    state.players.slice(1).forEach((p, i) => {
      p.z = hero.z + 6 + 2 * Math.floor(i / 2);
      p.x = hero.x + (i % 2 === 0 ? -1 : 1) * (2 + i * 0.55);
    });
    state.wave = 5;
    state.remaining = 30 * 27;
    state.notice = '';
    const combat = {
      ...state,
      phase: 'combat' as const,
      enemies: [0, 1].map((boss, i) =>
        target({ id: 15 + i, boss, x: hero.x + (i === 0 ? -2 : 2), y: hero.y, z: hero.z + 15 }),
      ),
    };
    const postmatch = { ...state, phase: 'postmatch' as const, wave: state.waves };
    return {
      prep: { state, info, owner },
      combat: { state: combat, info, owner },
      postmatch: { state: postmatch, info, owner },
    };
  } finally {
    match.dispose();
  }
}

export function merchantHud() {
  const { p: owner, ctx } = fixture();
  const castle = new Mission(config({ mode: ModeId.Headquarters, map: RegionId.Headquarters }));
  try {
    const facility = FacilityId.CursedMerchant;
    castle.join(owner.id, owner.name, toLoadout(owner));
    castle.action(owner.id, { type: 'visit', facility, requestId: ctx.uuid() });
    const approach = {
      state: structuredClone(castle.snapshot()),
      info: structuredClone(castle.privateState(owner.id)),
      owner,
    };
    castle.input(owner.id, { seq: 1, x: 0, z: 0, pitch: 0, yaw: 0, interact: true });
    castle.step();
    const conversation = {
      state: structuredClone(castle.snapshot()),
      info: structuredClone(castle.privateState(owner.id)),
      owner,
    };
    if (conversation.info.talkingTo !== facility) throw Error('Missing Vesper conversation');
    const buyer = structuredClone(owner);
    // One deterministic Forbidden roll so rare curse details are always visible in this fixture.
    const roll = ctx.merchant;
    let first = true;
    unseal(buyer, sealQuote(buyer, 1, 0).request, {
      ...ctx,
      merchant: () => {
        if (!first) return roll();
        first = false;
        return 0.99;
      },
    });
    return { approach, conversation, revealed: { ...conversation, owner: buyer } };
  } finally {
    castle.dispose();
  }
}
