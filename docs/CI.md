# Continuous integration

Open a draft pull request to get feedback on a branch. [Code quality](../.github/workflows/quality.yml) runs on pull requests, pushes to `main` and the [owner's deployment workflow](../.github/workflows/deploy.yml). A new commit supersedes an earlier run on the same pull request. Every push to `main` gets its own run. These checks use read-only repository access, disposable services and no production credentials.

## Reading the results

Configure branch protection on `main` to require **Quality gate**. It waits for the change filter and every job below. A failure, cancellation or unexpected skip fails the gate. When a job fails, open that job's log for details.

| Job        | When it runs                                                                                           | What it covers                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Static     | Always                                                                                                 | Release policy, ShellCheck, lint, formatting, architecture, unused exports, types, docs and audio |
| Unit       | All except documentation-only pull requests                                                            | Build and general tests                                                                           |
| Simulation | Same as unit                                                                                           | Combat, complete runs, snapshot patches and golden tests                                          |
| Database   | Same as unit                                                                                           | PostgreSQL, authentication, recovery and Chrome community panels                                  |
| Network    | Same as unit                                                                                           | Build, game server, Redis, multiplayer, reconnects and services                                   |
| Image      | Every push to `main` and pull requests changing root Docker inputs or any package manifest or lockfile | Build game and web targets locally on the runner                                                  |

Only the documentation paths in [the filter](../scripts/quality/gate.mjs) can skip tests. It checks the pull request merge commit against the base, including deletions and both sides of renames. Image inputs are the root `Dockerfile` and `.dockerignore`, plus `package.json` and `package-lock.json` at any depth. A failed diff fails the filter. An empty diff runs everything.

[CodeQL](../.github/workflows/codeql.yml) and [nightly checks](#longer-checks) run separately from the gate. CodeQL scans JavaScript, TypeScript and Python on pull requests and on Tuesdays. Its workflow requests permission to upload security results.

Only the owner's first attempt at a manual deployment on `main` qualifies for [deployment verification](../.github/workflows/deploy.yml). It runs the full test suite and skips the local image job. Only the subsequent production job gets package write and identity token permissions. It checks the current `main` revision, publishes the game image and requests deployment by digest.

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

The static job also checks the release listener and scripts. With Python, venv and ShellCheck installed, run these checks separately from `npm run quality`.

```sh
python3 -m venv .artifacts/receiver
.artifacts/receiver/bin/pip install --only-binary=:all: --require-hashes -r infra/release/requirements.txt
.artifacts/receiver/bin/python -I -B infra/release/test_listener.py
shellcheck infra/release/*.sh
```

Reproduce the image job with `docker build --target game .` and `docker build --target web .`. Both builds stay local.

Add each new test under the existing `npm test` globs. Register service-dependent files in [suites.mjs](../scripts/quality/suites.mjs). Check assignments, skip rules and integration flags with `node --test scripts/quality/*.test.mjs`. For workflow changes, run `actionlint .github/workflows/*.yml` with a version supporting YAML anchors and follow [release validation](Deploy.md).

## Longer checks

[Nightly checks](../.github/workflows/nightly.yml) are scheduled for 03:17 UTC and also accept manual dispatch. To reproduce the independent jobs after setup and build, run `npm run test:raid`, `node --import tsx tests/sim.bench.ts`, `npm audit` and `DEBUG_WEBGPU=1 npm run test:browser`. The debug flag allows a software adapter. Record which adapter actually ran. Use the [performance guide](Performance.md) for measurements on real hardware.
