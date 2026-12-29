# Contributing to Relic Defenders

Start with one change you can describe from a player's point of view. Check the [player handbook](docs/Players.md) for the intended behavior, [architecture](docs/Architecture.md) for the owning package and [repository instructions](AGENTS.md) for its review requirements. The [extension recipes](docs/Extending.md) walk through adding content, a save field or a wire message. For a suspected security issue, [report privately](SECURITY.md) before opening a public issue or pull request.

## Start a branch

Run `git status --short` in your clone. Preserve any local work before switching branches. These examples assume `origin` points to the main repository. With a fork, use the main repository's remote (often `upstream`) for pulls and push to your fork.

```sh
git switch main
git pull --ff-only origin main
git switch -c fix-campaign-selection
```

Choose a branch name that describes your change. Without a local `main`, use `git fetch origin` and `git switch --no-track -c fix-campaign-selection origin/main`. To resume an existing feature branch, run `git pull --no-rebase origin main` there and resolve any conflicts before editing.

## Run locally

Use Node.js 24, npm and Docker Compose. From the repository root, install the locked dependencies and start the development services.

```sh
npm ci --include=dev --ignore-scripts
npm run db
npm run dev
```

Open [localhost](http://localhost:4210) in a WebGPU browser and choose **Play as guest**. Use `localhost` for passkeys. The server applies migrations at startup. PostgreSQL uses port 55473 and Redis uses 56383. Keep their volumes and the session secret in `.data` between runs.

Use local defaults from [.env.example](.env.example) and disposable accounts. Check your shell and local configuration for inherited database or service overrides before starting. Never point development, fixtures or benchmarks at production. Keep secrets, account data, invitations, backups, `.env`, `.data` and `.production` out of commits and review material. Store local captures in `.artifacts/` and inspect anything you intend to share.

## Make the change and check compatibility

Reproduce the problem locally. Add a focused regression test that fails for the same reason, then make the smallest change that resolves it. For example, run `node --import tsx --test tests/progress.test.ts` to check progression rules without starting a browser. Update the matching guide when behavior or setup changes.

- **Content and simulation.** Compare [saved identities](tests/golden.ids.json) before and after extending a catalog. Check that old saves still resolve to the same skills, parents, branches, weapons and effects. Adding a normal ability must preserve existing Ultimate classifications and adding an effect must preserve boss signatures. Check validation bounds and equipped items. Preserve tick timing and seeded random draws. Test limits and a complete mission. Investigate the first differing frame in the [golden tests](docs/Golden.md) before proposing a baseline change.
- **Saves and economy.** Follow a write through [persistence](docs/Persistence.md). For a table change, add a compatible [SQL migration](packages/db/migrations) and update the schema, journal and storage together. For a change to stored JSON, check whether you need a [save upgrade](packages/db/upgrades.ts) and verify that every affected row is rewritten. Leave applied migrations intact. Test replay, rollback, concurrent requests and recovery after interruption. Check that a retry credits a reward once and that both sides of a trade balance.
- **Wire changes.** Trace [bounded inputs](packages/sim/schemas.ts) and [frame types](packages/sim/views.ts) through [contracts](packages/contracts) and the [browser validators](apps/client/validate.ts). Use [stable cues](packages/content/cues.ts) for decisions that survive a display label change. Test [delta round trips](tests/patch.test.ts), stale requests, reconnect baselines and what a second player can see. The server owns gameplay decisions. Bump the protocol for incompatible changes. Rebuild and restart both local peers together after shared changes so their [revisions](scripts/revision.ts) agree.
- **Accounts.** Follow the [security checklist](docs/Security.md). Confirm that linking a guest keeps the original player and inventory. Test a missing guest session, duplicate username, sign-in from another browser profile and revoked credentials. Verify that private login names and other players' rewards stay out of public views.

## Verify the result

For source, dependency or tooling changes, run both commands from the root.

```sh
npm run check
npm run build
```

The first runs static checks and the default tests. Some tests skip without services. After the build, use `npm start` to try the built client on a free local port. Stop your development server first if it occupies that port.

- For server, database or network changes, install desktop Chrome and run `npm run test:integration` with local services running. The runner creates temporary PostgreSQL databases. See [service configuration](docs/CodeQuality.md) before overriding its defaults.
- For UI and controls, run `npm run test:browser` with Chrome and WebGPU. For account flows, use `npm run test:browser:accounts`. Review the screenshots and verify the affected input methods. Label software adapters and emulated devices in your results.
- For dependency changes, inspect the lockfile diff and run `npm audit`. For documentation, check relative links and commands, then run `npm run check:docs` and `npm run format:check`.

## Open a pull request

1. Stage only the intended files. Review `git diff --cached --stat`, `git diff --cached` and `git diff --cached --check`. Commit with a subject describing the change.
2. Push the branch to your writable remote, for example `git push -u origin fix-campaign-selection`. On GitHub choose **Compare & pull request**, select the main repository's `main` as the base and verify **Files changed**. Open a draft for early checks.
3. Describe the problem, reproduction, expected outcome and reason for the fix. Flag any saved ID, migration, protocol, permission or privacy impact. List the checks you ran, their results and any gaps. Include sanitized before-and-after views for visible changes.
4. Open **Checks** on the latest commit. If **Quality gate** fails, open the failed job and find the first failing step. Use the [CI guide](docs/CI.md) to repeat that job locally. For example, run `node scripts/quality/suites.mjs simulation` for simulation failures. Compare your revision and environment with the log. Fix the cause and push to the same branch. Preserve existing limits and explain any intentional change to expected results.
5. Mark the pull request ready for review once you have checked the diff and results. Respond to feedback on the same branch. Pull requests and pushes to `main` run checks. After a maintainer merges the change, check the run on `main` and confirm the intended commit is present before updating your local branch. [Production deployment](docs/Deploy.md) is a separate owner action.
