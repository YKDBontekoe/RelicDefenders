import { overflowLock } from '../../packages/progression/recycle';
import { ModeId } from '../../packages/content/ids';
import { randomInt, randomUUID } from 'node:crypto';
import { matchMaker } from '@colyseus/core';
import { daily } from '../../packages/content';
import { z } from 'zod';
import type { Admission } from '../../packages/contracts';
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
/** A single world uses each player's permanent wallet and deck, never a seasonal save. */
export function worldLock(service: Service, realm: Realm, config: Config) {
  if (config.mode !== ModeId.Frontier) return '';
  if (!service.frontier) return 'The Open World is closed on this server.';
  if (realm !== 'eternal') return 'Switch to Eternal to enter the Open World.';
  return '';
}
/** Match public profile name rules. Blank is the automatic leader-based name. */
export const partySettings = z.strictObject({
  visibility: z.enum(['public', 'friends', 'private']).optional(),
  name: z
    .string()
    .trim()
    .max(24)
    .regex(/^[\p{L}\p{M}\p{N} _.'’–-]*$/u)
    .optional(),
});
type Selection = Omit<Admission, 'realm' | 'content' | 'version'>;
function available(service: Service, playerId: string, realm: Realm, { room, from }: Selection) {
  const current = active.get(playerId);
  if (service.draining() && (!current || current.roomId !== room))
    throw new RuleError('Server is restarting. Try again shortly.', 503, 'RESTART');
  if (from) {
    if (!room || !current || current.roomId === room) throw new RuleError('The current party changed.');
    current.checkTransfer(playerId, realm, from);
  } else if (current && (current.roomId !== room || current.members.get(playerId)?.client)) {
    throw new RuleError('You already have an active connection.');
  }
}
/** Reserve a short-lived seat for an authenticated player after checking the current roster, campaign access and pending rewards. Revalidate on socket entry. */
export async function admit(
  service: Service,
  authId: string,
  playerId: string,
  realm: Realm,
  args: Selection,
) {
  available(service, playerId, realm, args);
  await service.settlements.wait(
    playerId,
    realm,
    !args.from && !!active.get(playerId)?.members.has(playerId),
  );
  const profile = await service.store.profile(playerId, realm);
  if (!profile.deck.length) throw new RuleError('Recruit a hero before leaving camp.');
  const ticket: Ticket = {
    playerId,
    authId,
    realm,
    expires: Date.now() + 14000,
    invite: args.invite,
    from: args.from,
  };
  if (args.room) {
    const room = rooms.get(args.room);
    if (!room || !room.members.size || room.host.realm !== realm)
      throw new RuleError('Party expired or in a different realm.', 400, 'PARTY_GONE');
    if (!room.members.has(playerId)) {
      const social = await service.store.social(playerId, realm);
      room.checkEntry(ticket, social);
      room.checkCampaign(profile);
    }
    available(service, playerId, realm, args);
    return matchMaker.joinById(args.room, ticket);
  }
  available(service, playerId, realm, args);
  const host: Host = {
    owner: playerId,
    realm,
    visibility: args.visibility || 'private',
    name: args.name || undefined,
    config: validateChoice(args.choice),
  };
  const locked =
    worldLock(service, realm, host.config) ||
    campaignLock(campaignAccess(profile), host.config) ||
    overflowLock(profile, host.config.mode);
  if (locked) throw new RuleError(locked);
  if (host.config.mode === ModeId.Frontier)
    throw new RuleError('Visit Rowan in the Outskirts at Headquarters.');
  return matchMaker.create('siege', { ...ticket, host });
}
