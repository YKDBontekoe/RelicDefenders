import { ModeId } from '../../packages/content/ids';
import { randomInt, randomUUID } from 'node:crypto';
import { matchMaker } from '@colyseus/core';
import { daily } from '../../packages/content';
import type { RunChoice, Visibility } from '../../packages/contracts';
import { campaignAccess, campaignLock, type Realm } from '../../packages/progression';
import { RuleError } from '../../packages/progression/loot';
import { configSchema, type Config } from '../../packages/sim/types';
import { active, rooms, type Host, type Ticket, type Service } from './registry';

/** Validate the requested run and assign server randomness. Daily runs share the UTC day seed, map and modifiers. */
export function validateChoice(c: unknown): Config {
  const cfg = configSchema.parse({ ...(c as object), runId: randomUUID(), seed: randomInt(0xffffffff) });
  if (cfg.mode === ModeId.DailyChallenge) {
    cfg.seed = Math.floor(Date.now() / 86400000);
    const { map, modifiers } = daily(cfg.seed);
    Object.assign(cfg, { map, modifiers });
  }
  return cfg;
}
function available(service: Service, playerId: string, room?: string) {
  const current = active.get(playerId);
  if (current && current.roomId !== room)
    throw new RuleError('Return to camp before entering another party.');
  if (current?.members.get(playerId)?.client) throw new RuleError('You already have an active connection.');
  if (service.draining() && (!current || current.roomId !== room))
    throw new RuleError('Server is restarting. Try again shortly.', 503, 'RESTART');
}
/** Reserve a short-lived seat for an authenticated player after checking the current roster, campaign access and pending rewards. Revalidate on socket entry. */
export async function admit(
  service: Service,
  authId: string,
  playerId: string,
  realm: Realm,
  args: { room?: string; visibility?: Visibility; choice?: RunChoice; invite?: string },
) {
  available(service, playerId, args.room);
  await service.settlements.wait(playerId, realm, !!active.get(playerId)?.members.has(playerId));
  const profile = await service.store.profile(playerId, realm);
  if (!profile.deck.length) throw new RuleError('Recruit a hero before leaving camp.');
  const ticket: Ticket = { playerId, authId, realm, expires: Date.now() + 14000, invite: args.invite };
  if (args.room) {
    const room = rooms.get(args.room);
    if (!room || !room.members.size || room.host.realm !== realm)
      throw new RuleError('Party expired or in a different realm.', 400, 'PARTY_GONE');
    if (!room.members.has(playerId)) {
      const social = await service.store.social(playerId, realm);
      room.checkEntry(ticket, social);
      room.checkCampaign(profile);
    }
    available(service, playerId, args.room);
    return matchMaker.joinById(args.room, ticket);
  }
  available(service, playerId);
  const host: Host = {
    owner: playerId,
    realm,
    visibility: args.visibility || 'private',
    config: validateChoice(args.choice),
  };
  const locked = campaignLock(campaignAccess(profile), host.config);
  if (locked) throw new RuleError(locked);
  return matchMaker.create('siege', { ...ticket, host });
}
