# Preserve content IDs across releases

**Status** · In use

## Decision

Keep every published content ID attached to the same meaning. Append entries where catalog position supplies the ID. Preserve explicit skill IDs and string discovery keys. If an identity must change, migrate the stored references and review compatibility with outstanding rewards.

## Why

A [saved loadout](../../packages/progression/types.ts) contains numeric skills, abilities and defenses alongside references to owned gear. In the [catalog baseline](../../tests/golden.ids.json), weapon 0 is the Assault rifle and skill 160 is its Familiar grip. Moving a catalog entry can silently reinterpret an existing save even when every number still passes validation.

The [content revision](../../scripts/revision.ts) lets the server detect incompatible clients at admission. Old profiles and staged grants can outlive that release. Their IDs must still resolve after both peers upgrade.

## Consequences

Review the complete ID diff. Appending a weapon can affect later generated [skill branches](../../packages/progression/skills.ts). Check existing loadouts and boss signatures as well as the new entry. Check [packed impact fields](../../packages/content/impact.ts) for collisions with reserved source values. Any incompatible wire change also needs a protocol update.

Use the [golden test guide](../Golden.md) to review identities and deterministic traces. The [skill path tests](../../tests/skillPaths.test.ts) check reachability and saved builds. A display-name change warrants a focused baseline diff and a check that saved references still resolve.
