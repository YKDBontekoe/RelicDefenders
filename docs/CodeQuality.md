# Code quality

Run these commands from the repository root with Node.js 24 or newer. The lockfile covers the game, its private workspaces and the developer tools.

Install dependencies with `npm ci --include=dev --ignore-scripts`. Follow the [local testing rule](../AGENTS.md#verify-the-affected-behavior) to choose checks for the affected behavior. Run `npm run check` only for changes with substantial impact across the game.

`check` runs the static checks followed by the default test suite. PostgreSQL, account and Chrome fixtures report skips unless their test environments are configured. The integration command below enables all three and exercises a live two-player room.

## During development

| Command                     | What it checks                                                                             |
| --------------------------- | ------------------------------------------------------------------------------------------ |
| `npm run lint`              | ESLint for JavaScript, TypeScript and TSX. Warnings fail the run.                          |
| `npm run format:check`      | Prettier across the source tree, configuration and documentation.                          |
| `npm run architecture`      | Package direction, browser dependencies and runtime cycles.                                |
| `npm run check:exports`     | Unconsumed exports in application and package code, including type-only exports.           |
| `npm run typecheck`         | Four strict TypeScript projects, without emitted files.                                    |
| `npm run check:docs`        | Guide links, anchors, npm commands and JSDoc on package and server exports.                |
| `npm run check:audio`       | All music, ambience and speech assets, including duration, levels and cue boundaries.      |
| `npm run quality`           | Lint, formatting, architecture, unused exports, types, documentation and audio validation. |
| `npm test`                  | Gameplay, progression, rendering logic, architecture and enabled integration fixtures.     |
| `npm run test:architecture` | Small positive and negative module graphs in temporary directories.                        |
| `npm run build`             | Typecheck, produce the Vite build, emit dependency notices and hash all release files.     |

Use `npm run lint:fix` and `npm run format` for repository-wide edits. Review the diff before committing, especially removal of unused imports. Use an explicit side-effect import for modules that must run at startup. For a smaller change, scope the tools directly.

```sh
npx eslint --fix packages/progression
npx prettier --write packages/progression
node --import tsx --test tests/progress.test.ts
```

The lint rules check unused values, unobserved promises, promise-returning callbacks, invalid `await`, hooks, and errors such as deleting an array element or using an implicit numeric sort. Handle rejected work at a boundary that can report failure. Use `void` for intentional fire-and-forget work with its own error handling or for top-level registration with the Node test runner. Prefix an intentionally unused callback parameter with an underscore. The rule flags a parameter that keeps this prefix after it becomes used.

TypeScript 7 checks and builds the game. The ESLint parser and the architecture checker use TypeScript 6's JavaScript compiler API in `scripts/quality`. Keep the parser, its TypeScript peer and `ts-api-utils` together when upgrading. The root npm override keeps that dependency on the supported compiler API. A separate override aligns the legacy `@esbuild-kit/core-utils` loader with the esbuild version used by Drizzle Kit. Check `npm ls esbuild`, `npm audit` and `node_modules/.bin/drizzle-kit check --config packages/db/drizzle.config.ts` after upgrading the database tools. Test dependency changes with a clean `npm ci` and both `npm run lint` and `npm run typecheck`.

Prettier follows `.prettierrc`. Generated output, dependency directories, Drizzle migration artifacts, the lockfile and supplied design documents are excluded from automated formatting.

## Document public APIs

Use a `/** ... */` block on each exported declaration in `packages/*` and `apps/server`. Describe why a caller uses it, including units, ownership, failure conditions and retry semantics where relevant. A paragraph can cover a group of closely related constants or function overloads. For a re-export, document the original declaration. The [API checker](../scripts/quality/api-docs.mjs) reports missing prose by file and line. Empty blocks, ordinary line comments and tags without a description do not count. Reviewers still need to verify the meaning against the implementation.

## Keep changes small

ESLint checks application and package functions against a complexity limit of 25 and 120 lines of code, excluding blank lines and comments. [Existing exceptions](../scripts/quality/budgets.json) identify the source, rule, function and maximum value. A second occurrence needs its own entry. Split long functions at a clear responsibility boundary. When improving an existing exception, lower its value or remove the entry. Never regenerate the baseline to clear a failing check. A move should carry only the corresponding entries, preserving or reducing the limits.

The [export check](../scripts/quality/exports.mjs) follows named imports, including test consumers, through barrels and aliases. A re-export alone does not count. Namespace and dynamic imports count conservatively as consumers of the whole module. Confirm a candidate against any generated code before removing it. Keep symbols private unless another module needs them.

## Type environments and dependencies

The [shared project](../tsconfig.shared.json) sees ECMAScript and the common `structuredClone` operation. The [server](../tsconfig.server.json) also sees Node and includes database code. The [client](../tsconfig.client.json) gets DOM, WebGPU and Vite declarations. Its narrowly typed browser QR encoder prevents a transitive reference from `@types/qrcode` bringing Node globals into the client. The [tests and tools](../tsconfig.tools.json) exercise both environments and the upstream QR declaration. All projects reject accidental switch fallthrough and require explicit method overrides. Run an individual project with `npx tsc -p tsconfig.server.json`.

A trial of `npx tsc --noUncheckedIndexedAccess` on `445bb96` using TypeScript 7.1.2 reported 4,914 diagnostics across 247 files. This option remains off. Add guards or prove index bounds locally before enabling it. Avoid bulk assertions.

Declare dependencies in the workspace that imports them. Keep test and authoring tools in development dependencies. The [game image](../Dockerfile) installs only the server workspace and its production dependencies. To check this in a disposable checkout, run `npm ci --workspace @relic/server --omit=dev --ignore-scripts`. The client build runs separately with development dependencies. Vite 8.4.6 translates the [JSX options](../apps/client/vite.config.ts) from `esbuild` into Oxc’s automatic runtime and Preact import source. Verify this translation or move the settings to Oxc when upgrading.

## Module boundaries

Local imports stay inside their layer or point to the dependencies below. Contracts, content and progression are shared with the browser. The simulation owns combat authority. The database layer owns persistence.

| Layer       | Runtime imports from other layers                                            | Additional type imports          |
| ----------- | ---------------------------------------------------------------------------- | -------------------------------- |
| Content     | None                                                                         | None                             |
| Contracts   | None                                                                         | Progression and simulation types |
| Progression | Content                                                                      | Simulation types                 |
| Simulation  | Content and isolated economy rules for arena and rewards                     | Progression types                |
| Database    | Content and progression                                                      | Simulation types                 |
| Server      | All game packages and the revision helper                                    | None                             |
| Browser     | Content, contracts, progression, renderer, simulation movement and placement | Simulation types                 |
| Renderer    | Content and progression                                                      | Simulation types                 |

The simulation imports only the pure [economy rules](../packages/progression/economy.ts) at runtime from progression. The boundary test limits that module to content and types and prevents importing profile actions.

Use `import type` or `export type` for the extra edges in the table. Each points to the corresponding package's `types.ts`. Mixed imports containing a value count as runtime edges. Type-only imports still obey layer boundaries. Shared movement and placement code cannot bring in authoritative physics or simulation code through another import. The rendering layer receives display state through its API and stays independent of browser UI and network modules.

The architecture script parses the source syntax tree, resolves local imports with TypeScript, and checks runtime dependencies across entrypoints, re-exports, literal lazy imports and CommonJS calls. Computed module paths fail the check. A cycle report includes its closing line and complete chain. Extract shared data into a lower layer or pass state into a callback to break a cycle. For a new runtime dependency, update the layer policy in `scripts/quality/architecture.mjs` and add a fixture that exercises the boundary.

## Full local verification

Install desktop Chrome for the headless panel tests. The default local services are PostgreSQL 17 on port 55473 and Redis 7 on port 56383. The Chrome panel fixture uses loopback port 5394. The multiplayer test server chooses a free loopback port.

```sh
npm run db
npm run quality
npm run build
npm run test:integration
```

The integration command creates randomly named test databases, runs `npm test` with authentication, PostgreSQL and the two-browser fixture enabled, then starts the built game and runs `npm run test:network`. Two simulated players test private admission, input checks, placement ownership, readiness and reconnects. A separate player visits the blacksmith and merchant, opens a listing and checks that service access ends on dismissal or disconnection. Three players verify private outbid refunds, buyout settlement and balance updates through the room and HTTP endpoints. A successful readiness response requires working PostgreSQL and Redis connections.

Only the databases created by this invocation are dropped during cleanup. The browser test uses synthetic players and writes screenshots under `.artifacts`. The role needs permission to create test databases. Use a disposable local service. The helper ignores the game's database connection variables and disables external sign-in integrations. Set `TEST_POSTGRES_URL` and `TEST_REDIS_URL` to override the local service addresses. Only loopback URLs without query parameters are accepted. Redis uses logical database 13 by default. Override `ASSET_DIR` when testing a build in an alternate directory.

For an existing local test game, `TEST_ORIGIN=http://127.0.0.1:4210 npm run test:network` exercises only the room protocol. That command creates accounts and missions on the target server. Use `npm run smoke` separately to test the full game with a WebGPU-capable browser.

Use `node scripts/quality/integration.mjs --spells` for [eight networked Arcanists](../tests/browser.spells.ts) at headquarters. The clients retry their cast, attempt another during cooldown, compare confirmed impact IDs and ticks and rejoin during a pull. Set `VFX_LATENCY=1` to route one client through the two-way loopback delay fixture with 80 ms of delay and 22 ms of jitter per direction. The script uses the SDK without Chrome.

## Browser checks for accounts and parties

Run `npm run test:hud` in Chrome to measure the real HUD components at eight desktop resolutions. The check covers saved settings, fullscreen, overlapping drops, maximized party size, both minimap sides, wave countdowns, combat, placement and the results vote. It uses deterministic scene inputs. Run `npm run test:hud -- --touch` to check the pickup controls in portrait and landscape with touch emulation and safe insets. Use `npm run test:hud -- --briefing` to verify solo and eight-player opening counts and Heartstone health at seven screen sizes. Use `npm run test:hud -- --gpu` for WebGPU stills from the same fixtures, including Vesper’s shop. Add `--labels` to capture the names over the Heartstone, loot, gates, fighters and residents in the field and on the tactical map. Add `--briefing` to capture the world map instead. The files are written to `.artifacts/hud`. `CHROME_EXECUTABLE_PATH` selects an installed Chrome executable when the default channel is unavailable. For headless debugging only, `DEBUG_WEBGPU=swiftshader` requests a software adapter. Report that setting with the results.

Run `npm run test:hud -- --inventory` to check gear comparison, saved filters, storage and salvage. Use `--codex` for discovery badges, `--reconnect` for the party timer, `--upgrades` for defense previews, `--rooms` for Headquarters restoration `--rankings` for Daily rankings, `--playtime` for the playtime totals, `--cores` for defense cores, `--companions` for companion forms, `--boons` for the Endless Rift draft, `--journey` for the Expedition map, wagon and encounters and `--abilities` for each hero’s hotbar and build bar and the matching Codex art. These twelve flags can run together. Run `npm run test:hud -- --patches` to exercise the title and settings links, automatic patch notes, account switches, rejoin and reload with a simulated release. Add `--touch` to each command for phone layouts.

Use `npm run test:hud -- --equipment` to check the inventory at desktop and ultrawide sizes. Add `--touch` for compact portrait, landscape and tablet layouts. Both check all 25 item families and five finishes, including atlas loading and separation of the level, rarity and status marks. Add `--gpu` to include the equipped hero in each screenshot under `.artifacts/hud/` with 4× MSAA on desktop and a single sample for touch. The desktop GPU run also captures five seeded weapon drops beside the pickup card. Running `npm run test:hud -- --gpu` without `--equipment` covers the raid drops and the merchant reveal.

With the same local services, a current client build and WebGPU-enabled Chrome, run `npm run test:browser:accounts`. The command starts a temporary server on a free loopback port and creates its own database. It serves the production client on `localhost` so Chrome can use a domain for the WebAuthn relying party. Third-party sign-ins stay disabled. It uses fresh headless profiles and removes the database on exit. The scenarios log named steps only. They never save screenshots, credentials, QR images, session tokens or message content.

- `node scripts/quality/integration.mjs --account` checks guest conversion across a reload, duplicate usernames, case-insensitive sign-in, session rotation, password changes, authenticator enrollment, recovery codes, realm isolation and saved settings. [The passkey scenario](../tests/browser.passkey.ts) uses Chrome virtual authenticators in two clean profiles. It covers registration, rename, user verification, sign-in with the same inventory, removal and refusal of the revoked credential. The phone fixture also exercises password sign-in without WebAuthn.
- `node scripts/quality/integration.mjs --party` checks friendship, inspection, a private invitation, direct and party chat, simultaneous resident conversations, all 13 map shortcuts and resident services, host-controlled scaling, declined and unanimous travel votes, and restoration after both a dropped socket and a page reload. It also checks browser filters, visibility changes, direct switching and leadership transfer between headquarters.

Rebuild after a shared content change. The client and server compare revisions before accepting a new session. These browser journeys require WebGPU and run separately from the standard CI checks. Use physical devices for release measurements.

The full browser suite (`npm run test:browser`) runs ten scenarios covering accounts, parties, controllers, collections, headquarters, movement, graphics, combat, screen layouts and touch input. The collection scenario uses two new accounts to buy, sell, trade, restore a room and check the Seasonal switch. A synthetic late-game checkpoint supplies high-tier materials for the crafting and equipment tests. The browser scenario does not need a developer account or changes to a saved player.

- `npm run test:graphics` observes the real WebGPU color targets and samplers. It checks four samples, one sample and four again in the same room, all nine brush levels and anisotropic filtering.
- `npm run test:opening` watches the mission opening from loading to control, then skips it with Ready, a controller button and a tap. Set `OPENING_STEP` to `watch`, `key`, `pad` or `tap` to run one part.
- `npm run test:mobile` uses native Chrome touch events with phone and tablet viewports. It replays a Codex defense, rotates the viewport with a held stick, exercises remote construction and a tier-five move, combines movement with firing and casting, then returns to mouse and touch. Physical-device checks remain separate. See [the player guide](Players.md#touch-controls) for the expected controls.

`npm run test:campaign` plays all five opening waves with a fresh browser player and three SDK teammates. It earns a real Campaign victory, checks the next chapter and the locked hunt there, reloads the same profile and starts the now-accessible hunt at Emberfall Keep.

`npm run test:raid` runs a full three-region, eight-player raid with local SDK clients. The [fixture](../tests/campaign.fixture.ts) settles just the prerequisite victories in isolated test profiles for Raid, the Boss hunt and benchmark workloads. It checks the test environment and disposable database name. It grants no starter equipment upgrades. Keep fixtures away from player databases.

`npm run test:journey` exercises a full real-time Boss Hunt with a browser player and three SDK clients. Compare `hunt-last-reveal.png` and `hunt-return.png` to check both sides of the camera cut. Every reward comes from the live encounter. The scenario collects drops, toggles the victory countdown, votes to return to headquarters and checks that all four players arrive together. It then reloads, reopens history and checks the same run and equipment in the account. `npm run test:motion` isolates display cadence. `npm run test:latency` checks input acknowledgments and reconnection with loopback delay. Gameplay screenshots and benchmark logs stay under `.artifacts`.

For a local software WebGPU check, run `DEBUG_WEBGPU=swiftshader BENCH_LOW=1 npm run test:journey`. The disposable gameplay tab uses half-scale rendering, low effects and single sampling. The same optional preset works for the other browser scenarios. The graphics attachment check always starts at native resolution with four samples. The SwiftShader flag extends the locator wait during shader compilation. Gameplay and frame-time checks keep their original thresholds. Label software-adapter captures separately when reporting results.

Run `npm run bench:browser` on the same setup to measure WebGPU, the HUD, Web Audio, room bandwidth and server step times with one, four and eight players. [Performance](Performance.md) describes the workloads, parameters and measurement limits.

## Continuous integration

The [quality workflow](CI.md) runs on pushes to `main` and pull requests with read-only repository access. Open a draft PR for feedback on a branch. It uses Node.js 24, locked npm dependencies and disposable PostgreSQL and Redis services. The Quality gate checks static analysis and all jobs required by the changed paths. Production dispatch calls the same checks before requesting owner approval. Both paths validate the deployment policy with an offline test issuer and run ShellCheck. Use `actionlint .github/workflows/*.yml` and `shellcheck infra/release/*.sh` locally when editing them. The [deployment runbook](Deploy.md) covers the isolated Python dependency lock and local policy tests.
