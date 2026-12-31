# Join wall ends to round towers on the building grid

The half-metre grid could leave a visible gap next to a Watchtower or Defense tower. [Placement](../../apps/client/play/fieldPlacement.ts) now centres a nearby Curtain wall, Reinforced wall or Half wall on the tower face that matches its rotation. The same check works when placing the tower last. The [site index](../../packages/content/frontier/placement.ts) retains the component kind so another object of similar size cannot attract the wall.

The assist only moves a Grid preview up to 1.15 metres. It respects the chosen storey, reach, blockers and server placement rules. Continuous rows keep an off-grid tower's centreline. Free mode still allows a deliberate gap.

The [join tests](../../tests/client.frontier-joins.test.ts) exercise both construction orders on all four faces, blocked positions, different storeys and a continuous row. A paid wall order also checks that the finished piece meets the Watchtower exactly where the preview showed it.
