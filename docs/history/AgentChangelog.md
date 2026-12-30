# Agent changelog

Browse [dated entries](./) for recent changes and the archive below for earlier decisions. Keep this guide and archive unchanged when recording new work. The directory listing serves as the index.

Create one Markdown file per change directly in `docs/history/`. Use the UTC date, a short lowercase topic and a fresh eight-character ID, as in `2026-12-30-camp-loading-a12bc345.md`. Generate the ID with `node -p "crypto.randomUUID().slice(0, 8)"`. Each agent generates its own ID even when working on the same feature. If the filename exists, generate another ID.

Start with a feature heading. Briefly explain the decision, why it matters, any trade-offs and how you verified it. Link the relevant code or tests. If an older branch added an entry to this archive, move only that branch’s new entry into its own file when syncing with main.

Everyone with repository access can read this file. Keep secrets, player data, raw prompts and transcripts out of Git. Follow the [contributor instructions](../../AGENTS.md#write-patch-notes-as-you-work) for separate [player notes](../../patch-notes).

## 30 December 2026

### Agent changelog

The [contributor instructions](../../AGENTS.md) now point to this file for entry guidelines and history. The distinct filename makes it easier to tell the two files apart. The [release tests](../../scripts/quality/release.test.mjs) check that internal entries stay out of player notes.

### Menus and connection code after the title

The title screen used to wait for every menu and the room connection libraries. [Deferred loading](../../apps/client/deferred.ts) fetches them once the title is usable, which cuts the entry script from 390 to 221 KB gzip. All [screens](../../apps/client/screens.ts) share one download so moving between menus never pauses. Splitting each screen would save little more and add a wait to every first visit. [Stylesheets](../../apps/client/styles.ts) still load at startup because their order decides the phone and touch overrides. The built stylesheet is byte-identical. The connection loads before a seat is reserved so a slow download cannot let the reservation expire. The [deferral test](../../tests/client.deferred.test.ts) guards the split, the [browser check](../../tests/browser.startup.ts) covers a lost download and the [measurements](Performance.md#startup-download-30-december-2026) list the limits.

### Nightly browser startup

The [nightly job](../../.github/workflows/nightly.yml) allowed a software adapter but left the guest click on the 15.5-second hardware wait. The [SwiftShader preset](../../tests/browser.chrome.ts) gives shader compilation time and reduces rendering work. Disabling Chrome GPU compositing let the local Chrome 159 run enter camp, dismiss the patch notes and save a public name. The graphics scenario keeps its native targets and gameplay timing checks are unchanged. The [account check](../../tests/browser.account.ts) toggles reduced effects from either starting value and verifies it after reload. [Runner tests](../../scripts/quality/integration.test.mjs) guard the preset. [Failure reports](../../tests/browser.session.ts) include helper line numbers without printing browser input.

### Local floor lookups

Every foot, contact shadow, marker and impact scanned each solid on the map to find its floor, several times per actor per frame. [Footing](../../apps/client/render/core/footing.ts) keeps three-metre tiles holding only the solids and pools that can contain a point. The shared floor functions still do the arithmetic, so there is one definition of height. Tiles depend on footprints alone and share the solid objects, which keeps moving lifts live. Simulation code and the content revision are unchanged. [Footing tests](../../tests/art-footing.test.ts) compare every map and arena with a full scan. See the [measurements](Performance.md#floor-lookups-30-december-2026).

### Weapon swap freezes

A hero's hand shape was part of the costume mesh, so the first swap to a different grip rebuilt the whole figure during combat. The [hands](../../apps/client/render/actors/costumes.ts) are now a small mesh of their own that follows the same two joints. The trade-off is one more draw per visible hero in each geometry pass. In Node on a Xeon container the median rebuild across the six classes fell from 39 ms to 1.5 ms over 12 swaps. No GPU or phone was measured. The [hand tests](../../tests/art-hands.test.ts) check that one costume serves every weapon and that both parts add up to the complete figure.

### Overlapping startup requests

Startup waited for a test graphics device before it asked who was signed in or fetched the renderer, and the renderer waited for its own device before fetching textures. [Boot](../../apps/client/boot.ts) now starts these together and still checks the results in the original order, so a version mismatch or missing WebGPU shows the same message. If the server refuses the early account lookup while it validates an update, boot repeats it afterwards. The trade-off is that a browser whose adapter check fails downloads the renderer for nothing. In Chrome with GPU work stubbed out and the network throttled to 10 Mbps and 80 ms, the median time to a usable title screen fell from 3.0–3.1 s to about 2.55 s over two sets of seven loads. With software rendering included, the difference was within noise. The [startup tests](../../tests/client.startup.test.ts) cover reuse and a failed prefetch.

### Terrain built away from the display loop

Arriving on a map used to freeze the page while its paving, buildings and shoreline were tessellated. Pulling a switch did the same in the middle of a fight. [Groundwork](../../apps/client/render/world/groundwork.ts) sends the exact layout and palette to a worker and uploads the finished meshes together. A switch keeps drawing the old road until the new one is ready, because a stale road for a moment is better than a stalled fight. Collision and enemy routes change at once as before. A new map has nothing to show, so the last picture is held behind a loading message. A failed or missing worker, or one silent for eight seconds, falls back to building in the frame. Heroes, enemies and gate machinery are still built on demand. [Ground tests](../../tests/art-ground.test.ts) compare the worker's meshes with the direct build and cover late, failed and repeated requests. See the [browser measurements](Performance.md#terrain-worker-30-december-2026).

### Faster mission ground

Arriving on a map, or pulling a switch that reroutes a lane, tessellates the whole paved ground in one frame. Every sample measured its distance to every road on the map, up to 287 segments. [Road distances](../../apps/client/render/world/paving.ts) now come from three-metre tiles that remember only the roads able to win there. Cells wholly inside one paving layer skip the clipper. The mesh is byte-for-byte the same, so pigments, seams and foot placement cannot shift. The work still runs on the main thread. [Paving tests](../../tests/art-paving.test.ts) compare the lookup with a full scan, and the [scene benchmark](../../tests/client.scene-bench.ts) times first frames and steady poses without a GPU. See the [measurements](Performance.md#mission-ground-30-december-2026).

### Endless Rift boon drafts

Repeated Rift runs played alike because only the numbers grew. After every fifth wave each defender now [drafts one of three boons](../../packages/sim/boons.ts) for the rest of the run. The [catalog](../../packages/content/boons.ts) starts with eight so the feel can be judged before it grows. Offers use the live run's secret [reward stream](../../packages/sim/streams.ts), stay in private state and queue if unanswered, so a teammate starting the wave never costs a choice. The pick itself is announced to the party. Boons never reach a save. No boon can hurt a teammate, which ruled out ideas such as pooling Heartstone health. The [boss schedule](../../packages/sim/waves.ts) opens locally, then visits the other nine regions once in a seeded order. It ignores Campaign locks, as cache echoes already do. Beating a visitor earns its usual rewards but does not [discover its region](../../packages/progression/profile.ts). The new fields are omitted when absent and golden traces are unchanged. The content revision separates old and new peers, so the protocol number stays. [Simulation tests](../../tests/sim.boons.test.ts) cover each boon, queued offers, privacy, retries, reconnects and all 100 boss and region pairings. The draft is the high point of a run, so it uses [relic cards](../../apps/client/ui/hud/boons.tsx) instead of the plain choice list. The [emblems](../../apps/client/ui/hud/boonArt.tsx) are original vector drawings that take each boon's color and need no download. Cards deal in and the pick plays out for 0.75 seconds. Reduced motion skips both. The [panel check](../../tests/hud/boons.ts) covers all eight cards with mouse, touch, portrait and landscape. [Balance](../Balance.md#boon-drafts) records a small comparison.

### Daily rankings

The Daily already gives everyone the same seed, map and modifiers, so it is the first activity with a [leaderboard](../../packages/db/rankings.ts). Orin hosts it because he already keeps challenges and trophies. A new resident would have split them. Scores commit with the [reward settlement](../../packages/db/settlement.ts), which makes retries harmless. Every Daily activity is finite, so boards rank by combat time. Boards separate party sizes because enemy counts scale. The simulation tracks the [largest group in combat](../../packages/sim/waves.ts) so helpers cannot leave before the finale to create a solo record. That field is omitted when it matches the final size, which leaves the golden traces unchanged. Hero level and scaling are not separated, so strong builds have an advantage. Rank gives no reward, which keeps the economy out of it. Guests stay off the public board until they link an account. The [database suite](../../tests/rankings.postgres.test.ts), [route tests](../../tests/rankings.test.ts), [party size test](../../tests/sim.partySize.test.ts) and [screen checks](../../tests/hud/rankings.ts) cover these rules. A physical board in the Trophy Hall is left for a later change.

### Rubber-banding during connection stalls

Late input used to stack on top of steps the server had already guessed, which pushed heroes off their predicted path. The room now [replaces the guess](../../packages/sim/catchup.ts) with the real steering. This supersedes the replay threshold described under movement and shot timing. Rewinds stop at 20 ticks and spend only guessed ticks, so lag cannot add speed. The trade-off is that a teammate watching a lagging hero may see a small path change, and a modified client could repeat a few dodge ticks. Input sent below the tick rate keeps the old behavior, which leaves every golden trace unchanged. The [remote clock](../../apps/client/play/remoteClock.ts) adds up to 100 ms of delay for enemies and teammates under jitter in exchange for fewer freezes. [Delivery](../../apps/server/delivery.ts) withholds updates from a socket that has not drained. It cannot see data queued in the operating system or the network. [Connection tests](../../tests/connection.test.ts), [input tests](../../tests/input.jitter.test.ts) and [room tests](../../tests/server.rooms.test.ts) cover these cases.

### Returning to camp

[Party admission](../../apps/client/net.ts) waits for an in-progress departure so a fast second join can use the released seat. Camp remains interactive. The [session refresh](../../apps/client/api.ts) ignores superseded room information. A [browser test](../../tests/browser.party.ts) holds the leave packet and attempts a fresh Headquarters visit before releasing it. The same suite checks that Headquarters reclaims a reserved seat after a reload without bypassing admission checks.

### Movement and shot timing

The [input queue](../../packages/sim/input.ts) keeps a short buffer for jitter and drops redundant movement after stalls. Clearing small bursts or dropping a spare input mid-run caused more corrections during turns. Replay now uses the same four-step stall threshold as the queue. Timeouts stop motion while preserving button edges. [Replay tests](../../tests/input.jitter.test.ts) cover held jump, intentional double jump, burst recovery and delta timing. Between snapshots, [delivery](../../apps/server/delivery.ts) sends confirmed weapon sparks only to the shooter. The extra message saves up to one tick of waiting. [Room](../../tests/server.rooms.test.ts) and [HUD](../../tests/client.feedback.test.ts) tests check a closing kill, privacy and duplicate suppression.

### Release history and player prompts

The [release script](../../scripts/quality/release.mjs) numbers builds by first-parent depth so retries agree across CI jobs. Only explicit player notes can open a new prompt. Scanning the public directory’s Git history keeps internal commits from pushing updates out of the game. Reusing the same feature file keeps the checkout small while Git preserves what each build said. The [release tests](../../scripts/quality/release.test.mjs) cover merges, history limits, internal changes and links that could expose this record. The [CI guide](../CI.md#versioning-and-patch-notes) lists the limits.

A [transactional claim](../Persistence.md#claim-patch-notes) stores one sequence per player so two devices cannot both claim the same update. A disconnect after the claim can interrupt the automatic prompt. The title screen and Settings always let the player reopen it. The [browser checks](../../tests/hud/patchNotes.ts) exercise rejoining, switching accounts and reopening the dialog.

### Defense and room upgrades

The simulation [projects each upgrade](../../packages/sim/defenses.ts) on a copy and caches the public result per tower tier. This avoids repeating calculations every frame and keeps builder gear private. Base ratings omit temporary combat effects. The [defense tests](../../tests/sim.upgradePreview.test.ts) compare projected and applied upgrades. [Room previews](../../apps/client/ui/roomUpgrade.ts) reuse progression rules so both halls contribute to the same decoration limit. See the [room tests](../../tests/client.roomUpgrade.test.ts).

### Inventory, salvage and discoveries

[Inventory views](../../apps/client/ui/builds/filter.ts) keep separate filters by player, realm and view. Opening an item from a shortcut temporarily reveals it without overwriting those filters. The [Codex baseline](../../apps/client/preferences.ts) follows the shared collection across realms so existing discoveries do not all appear new. See the [inventory](../../tests/client.inventory.test.ts) and [Codex](../../tests/client.codex.test.ts) checks.

[Compare deck](../../apps/client/ui/deckComparison.tsx) and [salvage previews](../../apps/client/ui/economy/salvage.tsx) show consequences before the player commits. The 90% capacity warnings use the same bag and overflow limits as progression, excluding season mail. [Inventory checks](../../tests/hud/inventory.ts) cover these actions on desktop and phone.

### Party reservations and graphics settings

The [room](../../apps/server/rooms.ts) sends the remaining reservation time only to party members. The [countdown](../../apps/client/ui/reconnecting.tsx) uses elapsed time since receipt so clocks need not agree. The room still owns expiry. See the [reconnect checks](../../tests/hud/reconnect.ts).

[Frame selection](../../apps/client/frames.ts) keeps the active battlefield visible while Settings is open. This lets players judge graphics changes in the current scene. The [graphics scenario](../../tests/browser.graphics.ts) exercises the mission view.
