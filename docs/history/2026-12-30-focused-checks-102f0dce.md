# Focus local testing on affected behavior

The [local testing rule](../../AGENTS.md#verify-the-affected-behavior) reserves full suites for changes with substantial impact across the game. A single inventory edit can use the two [inventory fixtures](../CodeQuality.md#during-development) and skip unrelated simulations locally. [CI](../CI.md) retains broader coverage. Verify the guide links and commands with `npm run check:docs` and check formatting on the edited files.
