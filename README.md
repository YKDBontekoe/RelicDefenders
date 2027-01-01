# Relic Defenders

![An Engineer and companion on the arrival bridge facing the Headquarters castle](docs/images/headquarters.jpg)

[**Play Relic Defenders**](https://relicdefenders.ykdbonte.dev/) · [Player handbook](docs/Players.md) · [Owner deployment](docs/Deploy.md)

Use a browser with WebGPU and hardware acceleration. **Play as guest** lets you start immediately. To keep the same save across devices, open **Account → Link guest account** in the original browser and choose a username and password. You can also create an account before playing and add a passkey later. See [keeping your save](docs/Players.md#keeping-your-save). If the host still shows only guest play, preserve your site data until that server is updated.

An original cooperative action and tower defense game for WebGPU browsers on desktop, phones and tablets. Build defenses on branching roads, fire from the battlements, and switch between four heroes as you protect the Heartstones. Gather a party of up to four for ordinary missions or four to eight for raids.

Missions bring enemies through ground portals and high gates, down staircases and across water. Place towers at intersections and keep a route open for the party. Look for an incoming attack marker, dodge a charge and use the tactical map to spot a flank.

The server resolves hits, validates placement, settles individual rewards and saves progress in PostgreSQL. The browser renders the 3D world, predicts movement at display refresh, and mixes audio. This build requires WebGPU.

Follow the [extension recipes](docs/Extending.md), explore the [browser client](docs/Client.md), explore [Open world and Castle Defense](docs/Frontier.md), follow a [simulation tick](docs/Simulation.md) or trace a [saved reward](docs/Persistence.md). See the [glossary and design decisions](docs/Glossary.md), [CI guide](docs/CI.md), [golden test guide](docs/Golden.md), [security review checklist](docs/Security.md) and [private reporting guidance](SECURITY.md).

## Local game

Use Node.js 24 or later, npm and Docker Compose. Use a browser with WebGPU and hardware acceleration. Localhost is a secure browser context. Other hosts require HTTPS.

```sh
npm ci --include=dev --ignore-scripts
npm run db
npm run build
npm start
```

Open [localhost on port 4210](http://localhost:4210). Choose **Play as guest**, customize your hero and select **Enter camp**. Returning players with a hero go straight to camp. Choose **Play** to enter Headquarters. Explore the fortress, practice against training targets or choose **World map** to start a mission. The first preparation is untimed.

The local server listens on loopback. PostgreSQL and Redis use ports 55473 and 56383. The server applies migrations at startup. Keep the database volume and the local session secret in `.data` between runs. The development defaults in `.env.example` are for a private local machine. Use separate secrets for hosting. Username registration works without a mail service. For local passkeys, use `localhost` in the browser. The public game uses its configured HTTPS origin. Social sign-in providers are optional.

For development run `npm run dev` after the databases start. Restart after shared content or server changes. The client and server compare a build fingerprint before joining. Browser and server must come from the same origin.

## Headquarters

Walk from the arrival bridge, pass under the Heartstone and follow the carpet through the clock tower. Beyond Sera's Armory, the throne hall has two staircases up to a gallery overlooking the courtyard. Press **F** at the throne or tap **Plan an indoor siege** to scout a defense with your party.

The forge and marketplace are run by **Brann Copperhand** and **Mira Goldleaf**. Approach either one and press **F**. For a shortcut, open **Residents & rooms** or press **Tab** and choose a resident. Each of the twelve residents offers a service and two conversation topics. Twenty other visitors patrol, shop, perform or run errands. You can greet them as they pass.

<details>
<summary>See the live 3D camp and the blacksmith</summary>

![The Engineer and a companion at the campfire](docs/images/hearth.jpg)

![Conversing with Brann Copperhand at his workshop](docs/images/workshop.jpg)

</details>

## Open World and Castle Defense

In Eternal, open **Play → Residents & rooms → Rowan → Visit Rowan**. He stands beside Vaelor in the Portal Chamber. Talk to Rowan and choose **Enter Open World**. From the Greenvale crossroads, follow the sign to Hearthcross for a village quest or ride out to find a plot. Press **M** to mount or dismount and **B** on foot to preview your first castle core.

Your castle stays in the world while you are away. Start a siege at the core when you are ready. Other players can defend it with you. **Cash out after a wave to secure rewards. Losing the core destroys your castle and all unclaimed spoils.** Saved designs survive.

Read [the player guide](docs/Players.md#the-outskirts) for builders, travel and siege controls or [the local playthroughs](docs/Frontier.md#local-playthroughs) for reproducible examples.

![A staged view of the buildable gatehouse, watchtowers and rooftop defenses in Greenvale](docs/images/open-world-castle.png)

## First defense

Start with **Play → World map → Campaign → Emberfall Keep**. A victory on any difficulty opens the next chapter and lets you revisit that region in the other modes. In co-op, choose a map everyone has unlocked. Expedition and Raid need three shared clears. [Campaign progress](docs/Players.md#choosing-a-mission) explains guest saves, group access and Daily challenges.

For a shorter battle, **Play → World map → Indoor siege** opens four [indoor maps](docs/Players.md#indoor-siege) immediately. Defend the castle aisle, guard the cloister stairs, hold a waterwheel island or split your team between two crypt vaults. Each takes four waves with a regional boss at the end. Campaign progress is separate.

Select **Scout map** to orbit a region, trace a portal to its Heartstone and preview switch routes. The ten [outdoor battlefields](docs/Environment.md) span 96–160 metres, including outer roads, high approaches, bridges and shortcuts.

![A four-player defense in the lower courtyard of Emberfall Keep](docs/images/emberfall.png)

| Control                       | Action                                     |
| ----------------------------- | ------------------------------------------ |
| Click, mouse                  | Capture the pointer, turn and aim          |
| WASD, Shift, Ctrl, Space, Alt | Move, sprint, slide, jump, dodge           |
| Left and right mouse, R       | Fire, alternate attack, reload             |
| Y, H, L                       | Aim, swap shoulders, lock target           |
| 1–2, Q E C V, Z, X            | Weapons, abilities, ultimate, companion    |
| Tab, B, 1–4                   | Tactical map, construction, defense choice |
| Wheel, G, left click          | Rotate, snap, confirm                      |
| U, T, R, M, Delete            | Upgrade, target, repair, move, sell        |
| Enter, F, F1–F4               | Ready, interact, switch heroes             |
| I, K, O                       | Inventory, skills, radial menu             |
| Middle mouse, P, /, N         | Ping, party, chat, push to talk            |
| Escape                        | Release the pointer or close a menu        |

**See how all 24 defenses work.** Open [Codex → Defenses](docs/Players.md#watch-a-defense-in-action), pick a model and use **Replay** to watch it fire or activate. Use **Preview model** to inspect an undiscovered defense.

**Playing on a phone or tablet?** Turn the device sideways for extra space or stay in portrait. Drag the left stick to walk and drag the right side to look. Press and drag **Fire** to track a target. Tap the minimap and choose **Build** during preparation. See [touch controls](docs/Players.md#touch-controls) for the full layout.

Remap controls in **Settings** for browser-reserved keys, mouse buttons and controllers. During combat the diamond count opens the tactical map. Track an uncollected item to see its direction and height. In reach, press **F** to pick it up. Each player sees their own drops.

Select **Party & friends** to host at headquarters, find a public lobby, or share a room link. Share invite-only links privately. Guests still need to meet the party’s Campaign requirements. A localhost link works on the same machine. Open a separate browser profile to join as a second player. Menus leave the online simulation running.

<details>
<summary>Explore the crossings and the Cinder Marshal encounter</summary>

These captures use the live WebGPU renderer in the mission viewer with the HUD hidden.

![Bridge to a gate in Verdant Ruins](docs/images/verdant-crossing.jpg)

![The Frostveil gate and iced channels](docs/images/frostveil.jpg)

![Cinder Marshal and reinforcements](docs/images/cinder-marshal.jpg)

</details>

## Verification

- `npm run quality` checks lint, formatting, import boundaries, unused exports, TypeScript types, documentation and audio files.
- `npm test` runs the deterministic gameplay and progression tests, including lane traversal, campaign, boss, raid and extraction scenarios. Database and browser fixtures require opt-in test settings.
- `npm run test:integration` creates disposable local databases, runs the test suite with PostgreSQL and checks multiplayer room behavior. Start the databases and build first.
- `npm run test:browser` uses installed Chrome with WebGPU for accounts, co-op, controller input, inventory, trading, headquarters, movement, graphics, combat, screen layouts and multitouch input on a temporary local game.
- `npm run test:mobile` exercises Chrome phone and tablet emulation. `npm run test:graphics` checks the 4× and single-sample rendering paths and texture filtering in a running room.
- `npm run test:motion` measures actual positions drawn between simulation ticks. `npm run test:latency` exercises two network clients with delayed delivery and reconnects.
- `npm run test:campaign` plays an entire first chapter with one Chrome player and three SDK teammates, verifies the next chapter and reopens the unlocked Boss hunt after a reload.
- `npm run test:journey` checks a four-player Boss hunt, rewards and persistence. `npm run test:raid` plays 15 waves with eight SDK clients. These two scenarios provide prerequisite clears in disposable test profiles.
- `npm run bench:browser` measures the rendered game at 1920×1080 and 3840×1080. See [performance notes](docs/Performance.md) for what the samples represent.
- `node --import tsx tests/sim.bench.ts 15` runs the server workload across 1, 4 and 8 defenders with 25 to 200 opponents. This measures simulation and replication work, excluding the network, database and rendering.

## Source

| Path                                  | Contents                                                               |
| ------------------------------------- | ---------------------------------------------------------------------- |
| `apps/client`                         | WebGPU renderer, browser controls, menus, visual and audio assets      |
| `apps/server`                         | Fastify gateway, authentication, Colyseus rooms, metrics               |
| `packages/content`                    | World layouts, encounters, roster and equipment catalogue              |
| `packages/sim`                        | Fixed-step simulation, Rapier collision, AI, abilities and tower logic |
| `packages/contracts`                  | Shared types, admission version and binary patch format                |
| `packages/progression`, `packages/db` | Characters, loot, crafting, economy, seasons and storage               |
| `assets`                              | Art, models, soundtrack and voice generation records                   |

## Documentation

| I want to…                                          | Read                                                                                                                                                                               |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Learn the controls, bosses, classes and progression | [Player handbook](docs/Players.md) and [balance observations](docs/Balance.md)                                                                                                     |
| Contribute a change                                 | [First contribution](CONTRIBUTING.md), [instructions](AGENTS.md), [architecture](docs/Architecture.md) and [checks](docs/CodeQuality.md)                                           |
| Understand how the game runs                        | [Network protocol](docs/Replication.md), [3D rendering](docs/Rendering.md), [model review](docs/Models.md), [mission environments](docs/Environment.md) and [sound](docs/Audio.md) |
| Reproduce the results                               | [Validation](docs/Validation.md) and [performance](docs/Performance.md)                                                                                                            |
| Update the live game or run a separate host         | [Production deployment](docs/Deploy.md) or [standalone hosting and recovery](docs/Operations.md)                                                                                   |

Use the [manual workflow](https://github.com/YKDBontekoe/RelicDefenders/actions/workflows/deploy.yml) for production releases. Pull requests and pushes to `main` run checks only.

Each production build includes `/release-manifest.json` with content hashes, dependency notices at `/licenses/client.md` and font licenses under `/licenses/`.
