# Browser client

Start with [main.tsx](../apps/client/main.tsx) for screen selection. It starts [boot](../apps/client/boot.ts), the [display loop](../apps/client/frames.ts) and [social polling](../apps/client/polling.ts). [Graphics recovery](../apps/client/graphics.ts) handles device replacement. The [store](../apps/client/store.ts) re-exports [signals](../apps/client/state.ts), [navigation](../apps/client/navigation.ts) and [HTTP operations](../apps/client/api.ts). [net.ts](../apps/client/net.ts) owns the live room connection. Use [Architecture](Architecture.md) for server ownership and [Rendering](Rendering.md) for GPU resources.

## From the title screen to camp

1. Boot checks the secure context and WebGPU, requests a high-performance adapter and probes a temporary device. An unsupported browser gets an explanation and a retry button.
2. [Boot](../apps/client/boot.ts) overlaps the WebGPU probe with the renderer download and `GET /api/auth/get-session`. The [release watcher](../apps/client/maintenance.ts) polls `GET /api/release` with one request in flight. Once validation finishes, boot retries a failed session lookup and checks the content revision and protocol. A signed-out visitor sees the title. A valid session, including a guest session, proceeds directly to the saved realm without displaying sign-in controls.
3. Manual sign-in verifies the session again. Both paths use the invitation's realm or the browser's saved realm and call `POST /api/session` for the profile and room reservation. A session that expired during startup returns to sign-in. A player with heroes goes to camp. An empty roster opens creation with access to Account. An existing session opened from an invitation link requires explicit acceptance before admission.
4. The visible tab polls `POST /api/status` for social changes, presence and newer profile data. Polling slows outside the party and market screens. A response for a different viewer or realm is discarded. A newer local social result takes precedence over an outstanding poll.

`user` describes the account. `profile` represents a player in one realm. Use the player ID to find the local actor. For the same player and realm, `apply` ignores older profile revisions. Both progression and social actions retry a network `TypeError` once with the same request ID, realm and action. A service rejection ends the request. Read [Persistence](Persistence.md) before changing retry behavior.

[Play](../apps/client/ui/camp.tsx) opens Headquarters through the [existing admission path](../apps/client/net.ts). It rechecks a reserved Headquarters seat. A mission reservation has a separate Rejoin action. From Headquarters, the [World map](../apps/client/navigation.ts) starts with the party’s next Campaign chapter. A preview launched from outside a room keeps its planned setup until the player opens the map or returns to camp. The server still checks every proposal and resolves travel.

### Code that loads after the title

[Deferred loading](../apps/client/deferred.ts) keeps every screen except the title out of the startup download. Add a new screen to [screens.ts](../apps/client/screens.ts), never to `main.tsx`. Entering camp waits for the screens. Opening Settings, Account or the field guide early shows **Loading…** until they arrive. Admission loads the connection libraries before reserving a seat. A failed download is [forgotten](../apps/client/retryable.ts), so **Try again** or the next action requests it again.

List every stylesheet in [styles.ts](../apps/client/styles.ts), including those a screen imports. This keeps the phone and touch overrides last. The [deferral test](../tests/client.deferred.test.ts) checks both rules and the [browser check](../tests/browser.startup.ts) blocks the downloads and recovers.

## Reading previous runs

The latest record includes all report details. Older records keep their summaries for local filtering. [SavedReport](../apps/client/ui/savedReport.tsx) requests one full record from `GET /api/report` by realm and run ID. It discards responses after the viewer or selection changes. Retry a failed load in the panel. Only the authenticated owner can retrieve the record.

## Receive and publish state

The browser posts a choice or room reference, realm, protocol and content revision to `/api/admit`. It consumes the returned Colyseus reservation on the page's origin, registers listeners and requests a fresh baseline. Successful admission removes invitation parameters from the address bar. Keep invitations and account material out of diagnostics.

| Signal         | Producer                         | Purpose                                                                                               |
| -------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `party`        | Room control message             | Membership summary, travel vote, voice peers, shared Campaign access and visible headquarters details |
| `snap`         | Public frames `s` and `d`        | Last authoritative snapshot, shared across the party                                                  |
| `pocket`       | Private frames `p` and `q`       | This player's personal drops, costs, mobility and resident interaction                                |
| `receipts`     | Private receipt messages         | Reward feedback deduplicated by key                                                                   |
| `page`, `view` | Navigation and screen components | Active UI and presentation outside the mission view                                                   |

Typed run and wave callbacks reset input directly before publishing a snapshot. The first public snapshot of a run clears the prior receipts, records the starting profile, resets prediction and opens play. A change to victory or defeat opens results. A wave transition closes the tactical map. An open menu stops the server clock only in a [solo pause](../apps/client/play/soloPause.ts). The client asks and the [simulation](../packages/sim/build.ts) decides, so parties and the Daily challenge keep running.

[Control validators](../apps/client/validate.ts) check session, release, party and chat data. A signed-out session is JSON `null`. Invalid sessions raise an error, invalid releases trigger another poll and invalid party or chat messages are ignored. These checks cover selected fields. The generic `request<T>` annotation supplies no runtime validation. Review the [server's account response projections](../apps/server/auth-routes.ts) and each consuming screen together. Keep authorization and eligibility checks on the server.

Distinguish Colyseus control messages from binary snapshots. The [room](../apps/server/rooms.ts) uses `send` for controls and `sendBytes` for the four frame types. The current Colyseus codec preserves `undefined` in controls. The binary frame codec encodes an explicit `undefined` as `null`. Check both absent and null values wherever the wire permits them. Preserve the difference between a maintenance notice with no deadline and a countdown at zero.

Public deltas identify their source tick. Private deltas rely on the same player's previous state and ordered delivery. A failed decode, missing baseline or rejected patch suspends deltas on that stream until a full frame arrives. The client limits recovery requests to one per 300 ms across both streams. Successful decoding alone cannot establish that every nested field is valid. See [Replication](Replication.md) for patch semantics.

## From input to a visible frame

[Controls](../apps/client/play/controls.ts) combine keyboard, pointer, [gamepad](../apps/client/play/pad.ts) and [touch](../apps/client/play/touchControls.ts) actions. [Keyboard and mouse](../apps/client/play/keyboard.ts) and [gamepad layers](../apps/client/play/gamepad.ts) use [dispatch](../apps/client/play/dispatch.ts) and [building](../apps/client/play/building.ts). [Input priorities](../apps/client/play/inputPriority.ts) define which layer closes first and when firing places a defense instead of pinging. Keep binding changes in [settings](../apps/client/settings.ts). Blur and tab hiding release held input. When a dialog, conversation, chat or the tactical map suppresses movement, the input frame carries zero movement and the camera angles. Discrete commands such as switching heroes use `send` with a fresh request ID.

- **Simulation input.** At 30 Hz, `input` assigns a sequence number through [prediction](../apps/client/play/prediction.ts) and sends the command. A slow display frame advances at most three input ticks. A fractional preview uses a temporary pose and consumes no extra press.
- **Reconciliation.** Normal public updates arrive at 15 Hz. The client discards acknowledged commands and replays the remaining inputs on a copy of the authoritative local player. While input is late, the room guesses ahead and sends the body it last confirmed as `Player.confirmed`. Replay starts from that body because [late input replaces the guess](Simulation.md#late-input). The queue retains up to 45 commands. Small corrections decay over display frames. A large correction snaps to the reconciled pose.
- **Remote motion.** The [remote clock](../apps/client/play/remoteClock.ts) targets a four-tick delay within up to nine snapshots. Jitter raises the delay to at most seven ticks, and it eases back over several calm seconds. After a short stall, playback runs up to 2.5 times faster to catch up. Beyond 16 ticks it cuts to the present. It clamps playback to available samples. Players, enemies and projectiles interpolate by ID. Moving lifts and grounded passengers share the displayed platform position.
- **Presentation.** Each visible animation frame calls `controlsFrame` and passes a display view to the [renderer](../apps/client/render/core/api.ts). Keep interpolated poses out of the network baseline. A local trigger can animate immediately. [Trigger prediction](../apps/client/play/trigger.ts) uses the hero and equipped weapon reload bonuses for both manual and empty-magazine reloads. See [the slot-switch regression](../tests/client.reload.test.ts). Hits, kills, spending and reward grants require server confirmation.

## Screens and controls

The Preact entry points in [apps/client/ui](../apps/client/ui) compose sections from a directory with the same name. Start at the entry point when changing page navigation, panel order or a key that resets a view. Keep the form or selection state in the nearest component shared by its readers.

| Screen                                       | Where to make changes                                                                                                                                                                                                                          |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Login](../apps/client/ui/login.tsx)         | [Session actions](../apps/client/ui/login/session.ts) handle sign-in, guest linking and authenticator steps. Keep credentials local to the form.                                                                                               |
| [World](../apps/client/ui/world.tsx)         | [Mission setup](../apps/client/ui/world/setup.ts) connects the selected destination, party progression and scout preview. [Destination helpers](../apps/client/ui/world/destinations.ts) filter maps and measure lanes from the shared layout. |
| [HUD](../apps/client/ui/hud.tsx)             | [Context](../apps/client/ui/hud/context.tsx) selects the tactical, courtyard or combat view. [Interactions](../apps/client/ui/hud/interaction.tsx) display actions, chat and upgrades.                                                         |
| [Builds](../apps/client/ui/builds.tsx)       | [Gear filters](../apps/client/ui/builds/filter.ts) serve both inventory and forge. [Crafting](../apps/client/ui/builds/forge.tsx) previews the action before requesting it.                                                                    |
| [Journal](../apps/client/ui/journal.tsx)     | [Search](../apps/client/ui/journal/filter.ts) masks undiscovered hidden achievements. [Preview](../apps/client/ui/journal/preview.tsx) selects models. [Challenges](../apps/client/ui/journal/challenges.tsx) owns progress and rewards.       |
| [Community](../apps/client/ui/community.tsx) | [Exchange](../apps/client/ui/community/exchange.tsx) and [publication](../apps/client/ui/community/publish.tsx) handle listings. [Friends](../apps/client/ui/community/friends.tsx) connects contacts, messages and trading.                   |
| [Results](../apps/client/ui/results.tsx)     | [History](../apps/client/ui/results/history.tsx) loads a saved report on demand. [Damage bars](../apps/client/ui/results/timeline.ts) group ten-second samples into at most 100 intervals.                                                     |

Mark modal cancel and vote decline buttons with `data-pad-dismiss`. The controller uses that attribute to choose the safe default in a modal and to route the Back button.

Use [Dialog](../apps/client/ui/common/dialog.tsx) for modal panels. Its title provides the accessible name. It moves focus inside on mount, cycles Tab and Shift+Tab through available controls and restores focus to the trigger if it still exists. Supply `dismiss` only when a backdrop click should close the panel. [Tabs](../apps/client/ui/common/tabs.tsx) and the compact panel switcher share buttons with a pressed state. [Search fields and empty lists](../apps/client/ui/common/list.tsx) accept screen-specific labels and content. [Password fields](../apps/client/ui/common/password.tsx) share the visibility control and autocomplete attributes.

Run `node --import tsx --test tests/client.screens.test.ts` for filtering, mission selection, route length, price history and damage graph examples. Use `npm run test:browser` for live navigation and input checks.

### Changing screens

Always change screens with [`go` or `back`](../apps/client/navigation.ts). [Transitions](../apps/client/transitions.ts) fade a picture of the old screen over the new one. `page` changes at once, but rendering waits up to 250 ms for that picture, so never read the new screen's elements in the same step. Pass `arrive` when a new battlefield opens, because it has its own presentation. Reduced motion, a return to play on touch and browsers without view transitions change at once. Run `node --import tsx --test tests/client.transitions.test.ts` after editing the hold.

### Client styles

Camp and Settings leave the 3D scene visible around the controls. Use the serif face for screen titles and large navigation choices, Manrope for controls and values, and the gold star for the current choice. Shared glass surfaces use `--pane` or `--glass-fill` with `--frost` and `--glass-light`. Group related controls with spacing. Use `--surface-control`, `--surface-hover` and `--surface-active` for interactive fills, and keep a visible keyboard focus outline.

[style.css](../apps/client/style.css) loads the [theme](../apps/client/ui/common/tokens.css) first. Use its colors, font families, type sizes and spacing variables for shared values. A spacing step is 0.25rem. Keep local measurements and responsive overrides with the component that uses them. Compare screenshots before replacing one shade with another.

Start in [ui/common](../apps/client/ui/common). The base sheet covers elements and typography. The components sheet owns buttons, rows, panels, tabs and currency. Lists and map controls each have a separate sheet. For a change that only affects one screen, scope the rule to that screen, for example `.hud .btn`. The [style checks](../scripts/quality/styles.test.mjs) guard theme order and shared class ownership.

For builds, community, HUD, journal, login, results and world, edit section styles in the matching folder under [ui](../apps/client/ui). The screen stylesheet imports the sections in cascade order. Login loads from the main stylesheet. Check the mobile stylesheets for narrow layouts and touch overrides.

Before removing a selector, check generated names. Lucide emits `.lucide-lock-keyhole` and marketplace art builds names such as `.style12` and `.style14` from product IDs.

## Open World controls

The standard resident conversation starts the trip through Rowan. [Field controls](../apps/client/play/frontier.ts) dispatch world actions through the same bindings and acknowledgement path for mouse, touch and controller. [Interaction priority](../apps/client/play/fieldKit.ts) favors what the player can use over nearby decorations. Shortcuts place the current action next to the view. The optional [records drawer](../apps/client/ui/castle/management.tsx) holds details and bulk operations.

[Placement](../apps/client/play/fieldPlacement.ts) previews relative designs and server prices. The network sends a bounded command, an operation ID and an estate revision. A matching [receipt](../apps/client/validate.ts) releases the pending action. Only the server can settle an order. The private guide, construction ghosts, damaged masonry, [spectator view](../apps/client/play/fieldSpectator.ts) and light trail never write to snapshots or change gameplay. See [Open World checks](Frontier.md#local-playthroughs) for touch, controller and desktop coverage.

## Recovery limits

- **Screen failure.** Each [screen boundary](../apps/client/recovery.tsx) covers one screen and its overlays, including the match HUD. It releases held controls. **Try again** remounts the screen and keeps the existing connection. The match clock continues. **Return to camp** leaves the room explicitly when a hero is available. Unhandled browser errors and rejected promises show a generic notice. No crash reports are sent.

- **Leaving a party.** Camp opens immediately. A new admission waits for the previous socket to close and the session refresh to finish. Only the latest refresh can change the Rejoin button. The [party scenario](../tests/browser.party.ts) delays the departure packet while opening Headquarters again.
- **Connection loss.** The client stops voice and requests new admissions to the same room, with up to 24 attempts and a delay capped at three seconds between attempts. From the fourth failed attempt, `PARTY_GONE` and `SIGN_IN` [service errors](../apps/client/serviceError.ts) stop retries. The [server grace period](../apps/server/config.ts) defaults to 75 seconds. A deliberate leave or server shutdown can release the seat immediately. Rejoining requires a live room and valid session.
- **Reload or tab crash.** Return with the same browser session and realm. Camp offers **Rejoin** if the server still reports an active room. Settings are stored locally. In-memory prediction, menu state and unsubmitted input disappear on reload. A server restart ends the mission. Check the refreshed profile for durable progress and allow pending saves to recover before retrying an operation.
- **Graphics failure.** On [device loss](../apps/client/render/core/pipeline.ts) the client releases pointer lock, disposes of the renderer and tries to recreate it. If 4× multisampling fails, creation retries with single sampling. If recovery fails, **Graphics interrupted** offers a page reload. A draw exception is logged and shown once per consecutive sequence of failures. The loop schedules another frame. This cannot repair corrupt application state or recover every UI exception.
- **Release change.** A healthy open release with a different recognized build can reload the page when the client is idle. A session storage marker prevents repeated reloads for that build. If the marker already exists or storage is unavailable, the UI asks for a manual refresh. Persistent invalid release responses can leave startup waiting.

## Verify a change

Run `node --import tsx --test tests/client.motion.test.ts tests/touch.test.ts tests/patch.test.ts tests/security.test.ts` for focused checks. Follow [Code quality](CodeQuality.md) for local services, the build and Chrome. Use `npm run test:latency` for corrections and reconnects, `npm run test:browser:accounts` for account and party changes, `npm run test:mobile` for touch and `npm run test:graphics` for graphics settings. Verify device loss and recovery separately when changing that path.
