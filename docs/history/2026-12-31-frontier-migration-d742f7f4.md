# Keep castles when upgrading to playtime

[Playtime](../../packages/db/migrations/0004_playtime.sql) and the original Open World preview each used migration 0004. The [estate migration](../../packages/db/migrations/0005_frontier.sql) now follows playtime. Drizzle can apply both migrations to a preview database because the preview timestamp predates playtime. Inline owner keys let existing tables keep their data and constraints. The upgrade assumes those tables match the preview schema.

An isolated PostgreSQL upgrade reproduced the duplicate table failure. Upgrades from Daily scores, playtime and a populated preview now pass on repeat runs. The [recovery test](../../tests/frontier.postgres.test.ts) checks that the estate, siege checkpoint and playtime survive before two defenders resume the siege.
