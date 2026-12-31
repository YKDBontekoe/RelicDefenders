# Clear plants under furnishings

The Cartographer's table playthrough showed grass coming through a courtyard rug. The [ground cover](../../apps/client/render/world/fieldSurface.ts) now uses the public collision footprints, even across a terrain seam. Skip hidden plants after drawing their random values, so the surrounding garden stays in place. High floors leave plants in the garden below.

The [terrain pass](../../apps/client/render/world/frontier.ts) keys nearby meshes by the actual set of hidden plants and includes the ground in the same mesh. This keeps a fully paved square drawable and lets the renderer reuse the same model across unrelated repair and damage updates. [The regression](../../tests/art-courtyard-ground.test.ts) found 22 grass vertices above the fabric before the change and zero afterward. Removing or raising the rug restores the same blades.
