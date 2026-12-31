# Join round towers to snapped walls

[Edge snapping](../../apps/client/play/fieldPlacement.ts) puts a wall on the centre of a square footprint. The [round tower](../../apps/client/render/world/castleWalls.ts) narrowed above its base, leaving daylight where the wall ended. Four stone piers now reach the footprint on every storey of both tower sizes. The banners hang between the piers. Wall courses span their full width even when the renderer omits the detailed end blocks.

The [geometry checks](../../tests/art-tower-joins.test.ts) reproduced gaps on both towers and on the coarse wall mesh. They sample contact triangles across the ends of curtain and reinforced walls, on all four tower faces, through damaged and intact variants and at both detail levels used for construction previews and completed pieces. They also check that the tower stays inside its horizontal footprint.
