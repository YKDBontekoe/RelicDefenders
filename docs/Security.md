# Security review

## Boundaries

The browser is untrusted. A session cookie identifies an account, and the database links that identity to a player. A private party invitation grants neither ownership of the seat nor permission to spend. [Room admission](../apps/server/rooms.ts) checks membership, realm, campaign access and blocks. Socket authentication compares the short-lived reservation with the current cookie and player. Refresh these checks when entering a service or changing parties. Voice is optional and direct. Other participants may see a network address.

The game process is the only writer of gameplay results. PostgreSQL owns account links, profiles, receipts, pending grants, trades and listings. Redis carries ephemeral presence. Before writing, take the season fence, the market lock when needed and player rows in stable order. [Status](../packages/db/index.ts) probes the expiry indexes under the season fence. A positive result requires the market lock and a fresh expiry query. The unlocked social read is advisory. Every purchase, bid, trade or withdrawal rechecks the current record in a transaction.

## Review a change

- **HTTP.** Register the path and method explicitly. Require a canonical Origin for production POSTs, JSON, a bounded body, a strict schema and a rate limit. Keep GET requests free of gameplay mutations. [Account routes](../apps/server/auth-routes.ts) declare access and body contracts together. Require a linked identity for account management and recent authentication for passkey changes. Keep WebAuthn verification in the provider. Only return approved fields. Never expose a database exception or log submitted data.
- **Room.** Add a channel to [the budget table](../apps/server/security.ts). Check the sending socket still owns the seat. Bound size and frequency before relaying. Check blocks and consent in both directions. Keep private state and reconnect baselines per viewer. The transport caps frames at 16 KiB and 100 messages per second. Never use UI text as authorization.
- **Economy.** Validate the action before loading items. Recheck owner, realm, resident, trade revision, escrow and balance. Reuse the operation ID across retries. A repeated request must return the original outcome without spending twice. An account may have 50 outgoing invitations and send 30 direct messages per rolling minute.
- **Hosting.** Keep internal routes off the gateway. Only room-shaped paths may upgrade. Check both [self-hosted](../infra/Caddyfile) and [release](../infra/release/Caddyfile) routes. The [static web policy](../infra/Webfile) must match the game server for the same public host. Test the built client with HTTPS and inspect browser policy violations. Never grant a PR production secrets or an identity token.

Repeated username sign-ins incur a delay of 125 ms to one second. A successful response clears it. Entries expire logically after one minute and the in-process table holds at most 4,096 names. The provider also applies IP limits. These controls assume one game process.

## Evidence and operator actions

Run `node --import tsx --test tests/security.test.ts tests/server.rooms.test.ts` for error redaction, request schemas, origin, control messages, throttling and seat ownership. Run `npm run build` then `npm run test:integration` for [market races](../tests/progress.postgres.test.ts), real account linking and HTTP checks. Use `npm run test:browser:accounts` and `npm run test:mobile` for the player journeys.

Enable Dependabot alerts and private vulnerability reporting in repository settings. The [reporting policy](../SECURITY.md) explains the fallback. Configure off-host encrypted backups and alert delivery separately. No CI job changes those settings.
