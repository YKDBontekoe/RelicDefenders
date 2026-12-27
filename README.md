# Relic Defenders

![A company of heroes looking out at their fortress](apps/client/public/art/watch.webp)

An original cooperative action and tower defense game for desktop WebGPU browsers. Build defenses on branching roads, fire from the battlements, and switch between four heroes as you protect the Heartstones. Gather a party of up to four for ordinary missions or four to eight for raids.

This is a work in progress. The server runs combat, evaluates placement, settles each player's rewards, and stores the save in PostgreSQL. The browser handles graphics, local movement prediction, aiming, sound, and controls.

## Local game

Use Node.js 24 or later, npm and Docker Compose. Use a desktop browser with WebGPU and hardware acceleration. Localhost is a secure browser context. Other hosts require HTTPS.

```sh
npm ci
npm run db
npm run build
npm start
```

Open [localhost on port 4210](http://localhost:4210). Choose **Play as guest**, pick or customize a hero, enter camp, and select **Play**. The first preparation is untimed. You can also use **Headquarters** to practice.

The local server listens on loopback. PostgreSQL and Redis use ports 55473 and 56383. The server applies migrations at startup. Keep the database volume and the local session secret in `.data` between runs. The development defaults in `.env.example` are for a private local machine. Use separate secrets for hosting. SMTP and social providers require operator configuration.

For development run `npm run dev` after the databases start. Restart after shared content or server changes. The client and server compare a build fingerprint before joining. Browser and server must come from the same origin.

## First defense

| Control                 | Action                                     |
| ----------------------- | ------------------------------------------ |
| Click, mouse            | Capture the pointer, turn and aim          |
| WASD, Shift, Space, Alt | Move, sprint, jump, dodge                  |
| Left and right mouse    | Fire and alternate attack                  |
| 1–2, Q E C V, Z, X      | Weapons, abilities, ultimate, companion    |
| Tab, B, 1–4             | Tactical map, construction, defense choice |
| Wheel, G, left click    | Rotate, snap, confirm                      |
| U, T, R, M, Delete      | Upgrade, target, repair, move, sell        |
| Enter, F, F1–F4         | Ready, interact, switch heroes             |
| P, /, Escape            | Party, chat, release the pointer or cancel |

Select **Party & friends** to host at headquarters, find a public lobby, or share a room link. Private links grant entry to anyone who has the link. A localhost link works on the same machine. Open a separate browser profile to join as a second player. Menus leave the online simulation running.

## Verification

- `npm run typecheck` checks all TypeScript projects.
- `npm test` runs the deterministic gameplay and progression tests, including lane traversal, campaign, boss, raid and extraction scenarios. Database and browser fixtures require opt-in test settings.
- `npm run smoke` uses installed Chrome through Playwright against the running game. Use a separate local test server and database because the browser test creates accounts, characters and missions.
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
| `assets`                              | Original art and soundtrack generation records                         |
