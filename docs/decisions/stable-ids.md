# Preserve content IDs across releases

**Status** · In use

## Decision

Keep every published content ID attached to the same meaning. [Named constants](../../packages/content/ids.ts) preserve the numeric values in rules. Append catalog rows and retain their original ordering. Pin every released skill branch independently of catalog lengths and reference boss effects explicitly. If an identity must change, migrate stored references and review compatibility with outstanding rewards.

## Why

A [saved loadout](../../packages/progression/types.ts) contains numeric skills, abilities and defenses alongside references to owned gear. In the [catalog baseline](../../tests/golden.ids.json), weapon 0 is the Assault rifle and skill 160 is its Familiar grip. Moving a catalog entry can silently reinterpret an existing save even when every number still passes validation.

The [content revision](../../scripts/revision.ts) lets the server detect incompatible clients at admission. Old profiles and staged grants can outlive that release. Their IDs must still resolve after both peers upgrade.

## Consequences

Review the complete ID diff. The [skill table](../../packages/progression/skills.ts) gives each branch a starting ID. A weapon adds ten nodes, an ability or defense twelve. Allocate new blocks after the last published node across all categories. Unpinned blocks are provisional. The web attaches new branches to its outer ring, preserving the prerequisites of earlier branches.

Append ordinary effects at the end of the [gear catalog](../../packages/progression/catalog.ts). A boss template points directly to its signature, so a later ordinary effect remains eligible for extraction. Class ownership and Ultimate status come from the [ability record](../../packages/content/abilities.ts).

Check [packed hit fields](../../packages/content/impact.ts) and reserved IDs before expanding a catalog. Enemy IDs skip training dummy 20. New enemies use kinds 21–52 with the extended hit flag. Headquarters still reserves outdoor region ID 10. An incompatible wire change needs a protocol update.

Use the [golden test guide](../Golden.md) to review identities and deterministic traces. The [skill path tests](../../tests/skillPaths.test.ts) check reachability and saved builds. A display-name change warrants a focused baseline diff and a check that saved references still resolve.
