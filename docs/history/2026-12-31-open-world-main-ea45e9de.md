# Shared features in the Open World

The Open World uses the same [resident controls](../../tests/browser.controller.ts), [local movement sounds](../../apps/client/play/sound.ts) and [combat labels](../../apps/client/play/labels.ts) as the rest of the game. The field keeps its own terrain material after the new explosion materials in the [renderer](../../apps/client/render/core/sculpt.ts). The generated model index includes both sets.

[Castle placement](../../apps/client/play/fieldPlacement.ts) previews the fitted defense core that will be saved with the build. The [existing reward list](../../apps/client/ui/castle/decision.tsx) groups named cores with the recipient's other drops before and after cash-out. The [player guide](../Players.md#the-outskirts) explains the risk. The model export, [companion tests](../../tests/sim.companions.test.ts) and [siege tests](../../tests/sim.frontier-siege.test.ts) cover these shared paths.
