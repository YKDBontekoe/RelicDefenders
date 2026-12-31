# Reclaim from the wreckage

A guest lost the core and saw directions to Hearthcross. [The owner’s first action](../../apps/client/play/fieldKit.ts) now previews the full core price at the ruins. The guide moves one place along the same row. The [broken plinth](../../apps/client/render/world/castleRuins.ts) gives way to the placement preview. During the first attack the [siege strip](../../apps/client/ui/castle/combat.tsx) warns about the castle even when no gold is pending.

[Reclaim](../../packages/sim/frontier/construction.ts) adds the paid core to lifetime rebuilding. This changes neither the balance nor prior records. A [repeated-loss test](../../tests/sim.frontier-stress.test.ts) initially counted only 616 gold for the walls. It now counts 2,856 for 28 replacement cores and walls. The [interaction test](../../tests/client.frontier-survey.test.ts) checks proximity, expiry and visitors. The [model test](../../tests/art-castle-ruins.test.ts) checks the footprint and preview.
