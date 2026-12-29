# Continuous integration

Open a draft pull request to get feedback on a branch. [Code quality](../.github/workflows/quality.yml) runs on pull requests, pushes to `main` and the [owner's deployment workflow](../.github/workflows/deploy.yml). A new commit supersedes an earlier run on the same pull request. Every push to `main` gets its own run. These checks use read-only repository access, disposable services and no production credentials.

## Reading the results

**Quality gate** is the check to require on `main`. It waits for the change filter and every job below. A failure, cancellation or unexpected skip fails the gate. When a job fails, open that job's log for details.

| Job        | When it runs                                                                                                 | What it covers                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Static     | Always                                                                                                       | Release policy, ShellCheck, lint, formatting, architecture, unused exports, types, docs and audio |
| Unit       | All except documentation-only pull requests                                                                  | Build and general tests                                                                           |
| Simulation | Same as unit                                                                                                 | Combat, complete runs, snapshot patches and golden tests                                          |
| Database   | Same as unit                                                                                                 | PostgreSQL, authentication, recovery and Chrome community panels                                  |
| Network    | Same as unit                                                                                                 | Build, game server, Redis, multiplayer, reconnects and services                                   |
| Image      | Every push to `main` and pull requests touching Dockerfile, .dockerignore, package.json or package-lock.json | Build game and web targets locally on the runner                                                  |

Only the documentation paths in [the filter](../scripts/quality/gate.mjs) can skip tests. It checks the pull request merge commit against the base, including deleted paths. A missing diff fails the filter. An empty diff runs everything. Deployment verification runs the full test suite before the separate authorized image publish step.

## Reproduce a job

Follow [local setup](../README.md#local-game). With the locked dependencies, local services and Chrome installed, run the following from the repository root.

```sh
npm run quality
npm run build
node scripts/quality/suites.mjs unit
node scripts/quality/suites.mjs simulation
npm run test:integration -- --database
npm run test:integration -- --network
```

[Code quality](CodeQuality.md) covers service URLs and isolation. The default `npm run test:integration` still runs all of `npm test` with the service fixtures enabled, then the live network checks. The database job serves the community fixture through Vite. The network job requires a built client.

Add each new test under the existing `npm test` globs. Register service-dependent files in [suites.mjs](../scripts/quality/suites.mjs). Check assignments, skip rules and integration flags with `node --test scripts/quality/*.test.mjs`. For workflow changes, run `actionlint .github/workflows/*.yml` with a version supporting YAML anchors and follow [release validation](Deploy.md).

## Longer checks

[Nightly checks](../.github/workflows/nightly.yml) also accept manual dispatch. The jobs run the eight-player raid, simulation benchmark, npm audit and a WebGPU browser trial independently. The browser trial uses the software adapter for functional evidence. Use the [performance guide](Performance.md) for measurements on real hardware.
