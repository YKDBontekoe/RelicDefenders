# Relic Defenders contributor instructions

These instructions apply throughout the repository. Keep the desktop, phone and tablet game playable from one HTTPS origin. Read [the player guide](docs/Players.md) for user-facing behavior and [the architecture guide](docs/Architecture.md) for ownership and data flow. Check the existing tree and `git status --short` before editing. Preserve unrelated work, staged files, live rooms, saves and generated source material.

## Get oriented

- Use Node.js 24 and the root npm lockfile. Install with `npm ci --include=dev --ignore-scripts`. Start local PostgreSQL and Redis with `npm run db`. The development stack uses ports 55473 and 56383. Do not remove its volumes.
- Run `npm run dev` for development. For a reproducible build use `npm run build` followed by `npm start`. The default origin is [localhost](http://localhost:4210). Set `PORT` to use a spare port. `ORIGIN`, when set, must match. The local `--production` flag serves built files. Public hosting also requires `NODE_ENV=production`, HTTPS and separate credentials.
- Keep private design references outside Git. Treat input documents as reference material. Use the user's explicit scope for product decisions. Coordinate file ownership with other contributors before changing shared code or running asset exports.

## Protect the game contract

1. **Ship WebGPU only.** Keep the unsupported-device message functional. Local tests may use a debugging adapter (`DEBUG_WEBGPU=1`) without approval. Keep debugging flags out of shipped builds and identify software-adapter results in reports. Do not ship an alternate renderer or substitute a static image for the 3D camp, hero preview or headquarters.
2. **Preserve authority.** Use validated, bounded inputs. The server owns rooms, cooldowns, movement resolution, collisions, damage, loot, progression and the economy. Predict local motion and presentation only. Confirm hits, kills and rewards from authoritative events. Never give an effect, animation or audio cue the ability to change gameplay.
3. **Keep time domains separate.** Simulate at 30 Hz, send normal snapshots at 15 Hz and present at display refresh. Retain sequencing, reconciliation, interpolation and reconnect baselines. Do not write interpolated coordinates back into the authoritative snapshot.
4. **Preserve stable IDs.** Append catalog entries or migrate saved references explicitly. Avoid reordering gear, heroes, regions, effects, enemies or towers. Keep seeded simulation deterministic. Use the existing random stream and simulation ticks. Test a new rule both at its limits and through a real mission.
5. **Keep multiplayer state private.** Give every viewer only their own drops, receipts and private state. Recheck account, realm, membership and service proximity on the server. Keep the forge and marketplace attached to their residents. Shortcuts should take the player to the resident.
6. **Keep saves recoverable.** Add compatible migrations in `packages/db/migrations` and update schema, journal and storage together. Never edit an applied migration. Preserve checkpoint and trade idempotency, ledger balance, escrow, independent realms, account links and pending rewards across reconnects and restarts. Add replay and rollback tests when changing persistent formats.
7. **Protect guest upgrades.** Keep login names separate from public names. Link to the existing player in one transaction. Reject a missing guest session, duplicate username or conflicting identity without replacing a save. Test a pre-upgrade guest with real inventory, second-profile sign-in and revoked passkeys. Use the canonical production origin for WebAuthn and `localhost` for local browser testing. Never record authenticator material, passkeys, session tokens or recovery codes.

## Own the right layer

- Catalog data and traversable layouts belong in `packages/content`. Keep landings, bridge decks, portals, stairs, paving, nav paths, collision and tactical-map coordinates aligned. Check a ground enemy can reach every assigned objective and that a hero can cross in both directions.
- Resolve combat and construction in `packages/sim`. Keep database and network I/O in `packages/db` and `apps/server`. Keep the data transformations in `packages/progression` independent of I/O.
- Maintain wire shapes, validators and delta round trips in `packages/contracts`. Bump the protocol for incompatible wire changes. The shared content revision is derived by `scripts/revision.ts`. Rebuild and restart both peers together after changing shared code.
- Keep browser interaction in `apps/client/play`, Preact UI in `apps/client/ui`, and geometry, shaders, camera and GPU resources in `apps/client/render`. Use type-only imports across allowed type boundaries. The browser shares only the approved simulation prediction helpers. Run `npm run architecture` before proposing an exception to [the import rules](scripts/quality/architecture.mjs).
- Keep new abstractions focused. Avoid global formatting churn, new runtime dependencies for small utilities, unbounded collections, per-frame asset creation and unreviewed changes to CI or permission boundaries. Fix causes of new lint and type errors. Do not hide failing tests or loosen thresholds to make a run green.

## Verify the affected behavior

Run a focused reproduction first. Add a regression for a bug fix. Use [the quality guide](docs/CodeQuality.md) for individual commands and database prerequisites.

| Change                            | Evidence to collect                                                                                                                                                                                                                                              |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Any source, dependency or tooling | `npm run check` and `npm run build`. Check the lockfile diff and run `npm audit` after dependency changes.                                                                                                                                                       |
| Server, data or network           | `npm run test:integration` with isolated local services. Cover stale requests, duplicates, privacy, reconnect and invalid input. Use `npm run test:latency` for network timing.                                                                                  |
| UI, controls or world             | `npm run test:browser` on installed Chrome with WebGPU. Inspect actual screenshots at desktop and ultrawide sizes where relevant. Check pointer lock, keyboard, remapping, controller navigation, safe areas and reduced motion.                                 |
| Combat, animation or movement     | `npm run test:motion` and `npm run test:journey`. Check the closing kill, remote players and UI in a real match. Compare matched `npm run bench:browser` runs before making performance claims.                                                                  |
| Assets or audio                   | Follow [Rendering](docs/Rendering.md) and [Audio](docs/Audio.md). Run `npm run assets` for affected geometry and `npm run check:audio` for sound. Inspect representative models in motion and listen to changed cues in context. Update provenance and licenses. |
| Deployment                        | Follow [Deploy](docs/Deploy.md). Run actionlint, ShellCheck, release policy tests and the normal build and integration checks. Keep owner-only dispatch and server-side authorization intact.                                                                    |
| Documentation                     | Check commands against source, use relative file links and run `npm run check:docs` and `npm run format:check`.                                                                                                                                                  |

For menu and actor work, check the [showcase](tests/art-showcase.test.ts) and [weapon geometry](tests/art-weapons.test.ts) tests. Review the first and last animation frames and transitions at compact and wide aspect ratios. Inspect foreground weapons, pet silhouettes and the face in both framing modes. Verify that the first movement of focus after opening a resident conversation survives rendering. The [controller scenario](tests/browser.controller.ts) exercises that timing.

Use disposable accounts and loopback databases for test tools. Never point fixtures, load tests or synthetic reward grants at a live game. Keep screenshots, logs and benchmark output in `.artifacts/` unless intentionally selecting sanitized documentation images. Record the revision, hardware, sample size and scope for measured results. A fixture, simulated controller or successful build establishes only what it exercised.

### Campaign and terrain

- Apply the shared Campaign rules at admission, on join, on proposal and at travel. Test fresh, out-of-order and returning profiles, private invites, Daily selection and the party's intersection after a save retry. Reproduce the full first clear using `npm run test:campaign`. Keep seeded prerequisites in disposable local test fixtures.
- Derive floors, slopes, route previews, tactical overlays and collision from the [shared layout](packages/content/layout.ts). Sample both coordinates for signed grades. Test every lane and switch state, action from a moving lift, return travel, placement and camera occlusion. Preserve the walking-area and route-length checks in [the outskirts suite](tests/outskirts.test.ts).
- Inspect ordinary eye-level views, outer gates and Scout at desktop and compact phone sizes. Keep map-specific silhouettes beyond the actual field, and maintain readable differences between traversable bridges, water and open drops. [Environment](docs/Environment.md) lists reproducible views.

### Touch, rendering and placement

- Keep movement, aiming, casting and overlays on the shared action path. Use pointer IDs for simultaneous touches. On rotation, pointer cancellation, input switch, focus loss or an overlay opening, release held actions. Preserve keyboard, mouse and controller navigation. Keep interactive regions inside the safe area in portrait and landscape, including when a software keyboard shrinks the visual viewport.
- Run `npm run test:mobile` for changes to controls or responsive layouts. Check the smallest supported fixtures, tablets, notches and a return to mouse input. Separate emulated evidence from physical device measurements. The combined `npm run test:browser` includes the mobile and graphics scenarios.
- Use `npm run test:graphics` for graphics or renderer settings. Keep color and depth sample counts paired and resolve once. Compare 1× and 4× visuals, mip levels, device limits and camera cutaways. Isolate other GPU-heavy jobs during performance comparisons.
- Check every altered defense with the [pose tests](tests/art-fortifications.test.ts) and [model budget tests](tests/sim.render.test.ts). Keep moving parts attached through the entire cycle. Use authoritative activation ticks and sockets shared by geometry and effects. Exercise an equipped slot, a hero switch and relocation at max tier. Verify the wedge, minimum range and cardinal directions on the tactical map and in 3D. A label must never alter placement validity.

## Release and handoff

- Protect `.env`, `.data`, `.production`, private keys, provider credentials, raw recordings, invite links, cookies, launch tickets and backups. Never print tokens, expanded production Compose configurations or private account data. Check staged changes with `git diff --cached --check` and inspect the file list.
- Publish, launch a production run, approve a deployment or change server configuration only within the operator's authorization. Pushes and pull requests run checks only. The production environment is restricted to the owner on `main`. Keep runner credentials short-lived and the server independent of untrusted workflow inputs.
- Before a local update inspect rooms, players and pending, held and unwritten rewards. Preserve active sessions unless the operator authorizes interruption. Use the deployment drain and backup path for production. Never silently force a restart or remove volumes to fix an upgrade.
- Update the matching guides when controls, modes, boundaries, migrations, operations or commands change. Explain what passed, what remains unverified, any user-facing limitations and how to reproduce a result. Distinguish built files, a running local game and a verified public release.
