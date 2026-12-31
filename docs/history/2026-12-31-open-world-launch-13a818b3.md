# Opening the shared world in Eternal

The [official host](../../infra/release/host.yaml) enables Rowan’s route. Some installations receive only the game image. The [server](../../apps/server/config.ts) recognizes the exact official origin when the setting is absent, honors an explicit shutdown and leaves other production installations opt-in. The [public release check](../../infra/release/verify.mjs) reports the running switch so operators can distinguish an intentional closure from an old build.

The [configuration regression](../../tests/server.open-world.test.ts) reproduced a closed road at the official origin and passed with the new default, both overrides, a lookalike origin and local development. The [Compose checks](../../infra/check-open-world.mjs) cover both templates. The build, release policy tests, actionlint and ShellCheck passed.
