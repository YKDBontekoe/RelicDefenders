import { wireProfile } from '../../../packages/db/profiles';
import { ModeId } from '../../../packages/content/ids';
import { RuleError } from '../../../packages/progression/loot';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { fromNodeHeaders } from 'better-auth/node';
import { z } from 'zod';
import { protocol } from '../../../packages/contracts';
import type { GameStore } from '../../../packages/db';
import type { Action, Realm, SocialAction } from '../../../packages/progression';
import { identifyRequest } from '../observability/tracing';
import { content } from '../config';
import type { Availability } from '../availability';
import { requireStation } from '../stations';
import { admit, partySettings } from '../admission';
import { active, rooms, type Service } from '../registry';
import type { PlaytimeLog } from '../playtime';

type Dependencies = {
  store: GameStore;
  session: (
    headers: Headers,
  ) => Promise<{ user: { id: string; name: string; isAnonymous?: boolean | null } } | null>;
  redis: {
    set(key: string, value: string, options: { EX: number }): Promise<unknown>;
    mGet(keys: string[]): Promise<unknown[]>;
  };
  state: Availability;
  game: Service;
  playtime?: Pick<PlaytimeLog, 'report'>;
};
function failure(msg: string, status = 400) {
  return new RuleError(msg, status, status === 401 ? 'SIGN_IN' : status === 409 ? 'REFRESH' : 'RULE');
}
const realm = z.enum(['eternal', 'seasonal']);
const common = z.object({ realm });
const report = z.strictObject({ realm, run: z.uuid() });
const count = (min: number, max: number) =>
  z
    .string()
    .regex(/^\d{1,6}$/)
    .transform(Number)
    .pipe(z.int().min(min).max(max));
/** A finished run finds its own board. Otherwise browse today's or yesterday's. */
const board = z.union([
  z.strictObject({ realm, run: z.uuid() }),
  z.strictObject({
    realm,
    day: count(0, 999999).optional(),
    difficulty: count(0, 10005).optional(),
    party: count(1, 4).optional(),
  }),
]);
const buildId = z.string().regex(/^[0-9a-f]{40}$/);
const patchNotes = z.strictObject({ player: z.uuid(), build: buildId });
const patchRelease = z.object({
  RELIC_BUILD: buildId,
  RELIC_PATCH: z
    .string()
    .regex(/^[1-9]\d{0,9}$/)
    .transform(Number)
    .pipe(z.int32().positive()),
});
const action = common.extend({
  request: z.uuid(),
  action: z.looseObject({ type: z.string().min(1).max(28) }),
});
const admission = common.extend({
  version: z.number(),
  content: z.string(),
  choice: z
    .object({
      mode: z.int(),
      map: z.int(),
      modifiers: z.array(z.int()),
      difficulty: z.int(),
      scaling: z.enum(['sync', 'mentor', 'open']).optional(),
    })
    .optional(),
  room: z.string().max(80).optional(),
  ...partySettings.shape,
  from: z
    .strictObject({
      room: z.string().min(1).max(80),
      seat: z.string().min(1).max(80).optional(),
    })
    .optional(),
  invite: z.string().max(80).optional(),
});

function patchClaim(body: unknown) {
  const { player, build } = patchNotes.parse(body);
  const release = patchRelease.safeParse(process.env);
  if (!release.success) throw failure('Patch notes unavailable.', 503);
  if (build !== release.data.RELIC_BUILD) throw failure('The game has changed. Refresh this page.', 409);
  return { player, sequence: release.data.RELIC_PATCH };
}

async function presence(
  redis: Dependencies['redis'],
  id: string,
  r: Realm,
  friends: string[],
  blocked: string[],
) {
  const available = [...rooms.values()]
    .filter((s) => s.visibleTo(id, blocked))
    .map((s) => s.info(id))
    .filter(
      (room) =>
        room.size &&
        room.realm === r &&
        (room.visibility === 'public' || (room.visibility === 'friends' && friends.includes(room.leader))),
    );
  const online = friends.length ? await redis.mGet(friends.map((f) => 'here:' + f)) : [];
  return { rooms: available, online: friends.filter((f, i) => online[i] || active.has(f)) };
}

/** Rankings and playtime are readable anywhere. Neither query accepts a player ID. */
function registerBoards(
  api: FastifyInstance,
  { store, playtime }: Dependencies,
  identity: (req: FastifyRequest) => Promise<{ id: string }>,
) {
  api.get('/daily', async (req) => {
    const { id } = await identity(req);
    const { realm, ...query } = board.parse(req.query);
    return store.dailyRankings(id, realm, query);
  });
  api.get('/playtime', async (req) => {
    const { id } = await identity(req);
    if (!playtime) throw failure('Playtime unavailable.', 503);
    return playtime.report(id);
  });
}

/** Resolve identity from the cookie on every protected request. Share room and settlement dependencies with socket admission. */
export function registerGameRoutes(app: FastifyInstance, dependencies: Dependencies) {
  const { store, session, redis, state, game } = dependencies;
  const { settlements } = game;
  async function signedIn(req: FastifyRequest) {
    const who = await session(fromNodeHeaders(req.headers));
    if (!who) throw failure('Sign in to continue.', 401);
    identifyRequest(who.user.id);
    return who.user;
  }
  async function identity(req: FastifyRequest) {
    const { id: authId, name, isAnonymous } = await signedIn(req);
    const id = await store.identify(authId, name, isAnonymous === false || isAnonymous === null);
    return { id, authId };
  }
  const heartbeat = (id: string) => redis.set('here:' + id, '1', { EX: 65 });
  app.register(
    async (api) => {
      api.addHook('onRequest', app.rateLimit());
      api.post('/patch-notes', async (req) => {
        const { id: authId } = await signedIn(req);
        const { player, sequence } = patchClaim(req.body);
        const seen = await state.mutate(() => store.claimPatch(authId, player, sequence));
        return { seen };
      });
      api.get('/report', async (req) => {
        const { id } = await identity(req);
        const { realm, run } = report.parse(req.query);
        return store.report(id, realm, run);
      });
      registerBoards(api, dependencies, identity);
      api.post('/session', async (req) => {
        const { id } = await identity(req);
        const { realm } = common.parse(req.body);
        await settlements.wait(id, realm, true);
        const p = await store.profile(id, realm);
        await heartbeat(id);
        return {
          profile: wireProfile(p),
          active: active.get(id)?.info(),
          settlementPending: settlements.blocked(id, realm),
        };
      });
      api.post('/status', async (req) => {
        const { id } = await identity(req);
        await heartbeat(id);
        const { realm, revision } = common
          .extend({ revision: z.int().nonnegative().optional() })
          .parse(req.body);
        const { social, profile } = await store.status(id, realm, revision);
        return {
          social,
          profile: profile && wireProfile(profile),
          ...(await presence(
            redis,
            id,
            realm,
            social.friends.map((p) => p.id),
            social.blocked.map((p) => p.id),
          )),
        };
      });
      api.post('/act', async (req) => {
        const { id } = await identity(req);
        const data = action.parse(req.body);
        await settlements.wait(id, data.realm);
        requireStation(id, data.realm, 'act', data.action);
        const room = active.get(id);
        if (
          room &&
          room.host.realm === data.realm &&
          room.host.config.mode !== ModeId.Headquarters &&
          !(data.action.type === 'equip' && room.canEquipAfterVictory(id)) &&
          ['equip', 'deck', 'skills', 'pet', 'tool', 'prestige', 'attribute', 'loadout', 'create'].includes(
            data.action.type,
          )
        )
          throw failure('Change the active deck at camp or headquarters.');
        const profile = await state.mutate(() =>
          store.act(id, data.realm, data.request, data.action as Action),
        );
        active.get(id)?.refresh(profile);
        return wireProfile(profile);
      });
      api.post('/social', async (req) => {
        const { id } = await identity(req);
        const data = action.parse(req.body);
        requireStation(id, data.realm, 'social', data.action);
        const social = await state.mutate(() =>
          store.interact(id, data.realm, data.request, data.action as SocialAction),
        );
        active.get(id)?.updateBlocks(
          id,
          social.blocked.map((p) => p.id),
        );
        const profile = await store.profile(id, data.realm);
        active.get(id)?.refresh(profile);
        return { social, profile: wireProfile(profile) };
      });
      api.post('/inspect', async (req) => {
        const { id } = await identity(req);
        const { realm, player } = common.extend({ player: z.uuid() }).parse(req.body);
        return store.inspect(id, realm, player);
      });
      api.post('/admit', async (req) => {
        const opts = admission.parse(req.body);
        if (opts.version !== protocol || opts.content !== content)
          throw failure('The game has changed. Refresh this page.', 409);
        const { id, authId } = await identity(req);
        if (state.draining && (!opts.room || active.get(id)?.roomId !== opts.room))
          throw failure('Server is restarting. Try again shortly.', 503);
        await heartbeat(id);
        return admit(game, authId, id, opts.realm, opts);
      });
    },
    { prefix: '/api' },
  );
}
